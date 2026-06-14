variable "cluster_id"      { type = string }
variable "node_type"       { type = string }
variable "num_cache_nodes" { type = number }
variable "vpc_id"          { type = string }
variable "subnet_ids"      { type = list(string) }

resource "random_password" "redis" {
  length  = 32
  special = false
}

resource "aws_security_group" "redis" {
  name        = "${var.cluster_id}-redis-sg"
  description = "ElastiCache Redis security group"
  vpc_id      = var.vpc_id

  ingress {
    from_port   = 6379
    to_port     = 6379
    protocol    = "tcp"
    cidr_blocks = ["10.0.0.0/16"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_elasticache_subnet_group" "this" {
  name       = "${var.cluster_id}-subnet-group"
  subnet_ids = var.subnet_ids
}

resource "aws_elasticache_replication_group" "this" {
  replication_group_id = var.cluster_id
  description          = "NexaMind Redis cluster"

  engine               = "redis"
  engine_version       = "7.2"
  node_type            = var.node_type
  num_cache_clusters   = var.num_cache_nodes
  port                 = 6379

  subnet_group_name          = aws_elasticache_subnet_group.this.name
  security_group_ids         = [aws_security_group.redis.id]

  auth_token                 = random_password.redis.result
  transit_encryption_enabled = true
  at_rest_encryption_enabled = true

  automatic_failover_enabled = var.num_cache_nodes > 1
  multi_az_enabled           = var.num_cache_nodes > 1

  snapshot_retention_limit = 1
  snapshot_window          = "04:00-05:00"
  maintenance_window       = "sun:05:00-sun:06:00"

  auto_minor_version_upgrade = true

  log_delivery_configuration {
    destination      = aws_cloudwatch_log_group.redis.name
    destination_type = "cloudwatch-logs"
    log_format       = "text"
    log_type         = "slow-log"
  }
}

resource "aws_cloudwatch_log_group" "redis" {
  name              = "/elasticache/${var.cluster_id}"
  retention_in_days = 7
}

resource "aws_secretsmanager_secret" "redis" {
  name                    = "${var.cluster_id}/redis-url"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "redis" {
  secret_id = aws_secretsmanager_secret.redis.id
  secret_string = jsonencode({
    url      = "rediss://default:${random_password.redis.result}@${aws_elasticache_replication_group.this.primary_endpoint_address}:6379"
    host     = aws_elasticache_replication_group.this.primary_endpoint_address
    port     = 6379
    password = random_password.redis.result
  })
}

output "endpoint"   { value = aws_elasticache_replication_group.this.primary_endpoint_address }
output "port"       { value = 6379 }
output "secret_arn" { value = aws_secretsmanager_secret.redis.arn }
output "redis_url" {
  value     = "rediss://default:${random_password.redis.result}@${aws_elasticache_replication_group.this.primary_endpoint_address}:6379"
  sensitive = true
}
