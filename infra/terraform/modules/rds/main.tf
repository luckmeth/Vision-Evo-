variable "identifier"              { type = string }
variable "engine_version"           { type = string }
variable "instance_class"           { type = string }
variable "allocated_storage"        { type = number }
variable "multi_az"                 { type = bool }
variable "db_name"                  { type = string }
variable "username"                 { type = string }
variable "vpc_id"                   { type = string }
variable "subnet_ids"               { type = list(string) }
variable "security_group_ids"       { type = list(string) }
variable "backup_retention_period"  { type = number }
variable "deletion_protection"      { type = bool }
variable "parameter_group_family"   { type = string }
variable "parameters"               { type = list(object({ name = string, value = string })) }

resource "random_password" "db" {
  length  = 32
  special = false
}

resource "aws_db_parameter_group" "this" {
  name   = "${var.identifier}-pg"
  family = var.parameter_group_family

  dynamic "parameter" {
    for_each = var.parameters
    content {
      name  = parameter.value.name
      value = parameter.value.value
    }
  }
}

resource "aws_db_subnet_group" "this" {
  name       = "${var.identifier}-subnet-group"
  subnet_ids = var.subnet_ids
}

resource "aws_db_instance" "this" {
  identifier        = var.identifier
  engine            = "postgres"
  engine_version    = var.engine_version
  instance_class    = var.instance_class
  allocated_storage = var.allocated_storage
  storage_type      = "gp3"
  storage_encrypted = true

  db_name  = var.db_name
  username = var.username
  password = random_password.db.result

  multi_az               = var.multi_az
  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = var.security_group_ids
  parameter_group_name   = aws_db_parameter_group.this.name

  backup_retention_period   = var.backup_retention_period
  backup_window             = "03:00-04:00"
  maintenance_window        = "sun:05:00-sun:06:00"
  auto_minor_version_upgrade = true
  deletion_protection       = var.deletion_protection

  performance_insights_enabled          = true
  performance_insights_retention_period = 7

  enabled_cloudwatch_logs_exports = ["postgresql", "upgrade"]

  skip_final_snapshot       = !var.deletion_protection
  final_snapshot_identifier = var.deletion_protection ? "${var.identifier}-final" : null
}

resource "aws_secretsmanager_secret" "db_password" {
  name                    = "${var.identifier}/db-password"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "db_password" {
  secret_id = aws_secretsmanager_secret.db_password.id
  secret_string = jsonencode({
    username = var.username
    password = random_password.db.result
    host     = aws_db_instance.this.address
    port     = aws_db_instance.this.port
    dbname   = var.db_name
    url      = "postgresql://${var.username}:${random_password.db.result}@${aws_db_instance.this.address}:${aws_db_instance.this.port}/${var.db_name}"
  })
}

output "endpoint"           { value = aws_db_instance.this.address }
output "port"               { value = aws_db_instance.this.port }
output "secret_arn"         { value = aws_secretsmanager_secret.db_password.arn }
output "connection_string"  {
  value     = "postgresql://${var.username}:${random_password.db.result}@${aws_db_instance.this.address}:${aws_db_instance.this.port}/${var.db_name}"
  sensitive = true
}
