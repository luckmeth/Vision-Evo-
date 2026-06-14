variable "cluster_name"  { type = string }
variable "kafka_version" { type = string }
variable "instance_type" { type = string }
variable "broker_count"  { type = number }
variable "vpc_id"        { type = string }
variable "subnet_ids"    { type = list(string) }

resource "random_password" "kafka_password" {
  length  = 24
  special = false
}

resource "aws_security_group" "kafka" {
  name        = "${var.cluster_name}-kafka-sg"
  description = "MSK Kafka security group"
  vpc_id      = var.vpc_id

  ingress {
    from_port   = 9096
    to_port     = 9096
    protocol    = "tcp"
    cidr_blocks = ["10.0.0.0/16"]
    description = "SASL/TLS broker"
  }

  ingress {
    from_port   = 2181
    to_port     = 2181
    protocol    = "tcp"
    cidr_blocks = ["10.0.0.0/16"]
    description = "ZooKeeper"
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_msk_configuration" "this" {
  name              = "${var.cluster_name}-config"
  kafka_versions    = [var.kafka_version]
  server_properties = <<-EOT
    auto.create.topics.enable=false
    default.replication.factor=3
    min.insync.replicas=2
    num.partitions=6
    log.retention.hours=168
    log.retention.bytes=107374182400
    compression.type=lz4
  EOT
}

resource "aws_msk_cluster" "this" {
  cluster_name           = var.cluster_name
  kafka_version          = var.kafka_version
  number_of_broker_nodes = var.broker_count

  broker_node_group_info {
    instance_type   = var.instance_type
    client_subnets  = slice(var.subnet_ids, 0, min(var.broker_count, length(var.subnet_ids)))
    security_groups = [aws_security_group.kafka.id]

    storage_info {
      ebs_storage_info {
        volume_size = 100
      }
    }
  }

  configuration_info {
    arn      = aws_msk_configuration.this.arn
    revision = aws_msk_configuration.this.latest_revision
  }

  client_authentication {
    sasl {
      scram = true
    }
    tls {}
  }

  encryption_info {
    encryption_in_transit {
      client_broker = "TLS"
      in_cluster    = true
    }
  }

  open_monitoring {
    prometheus {
      jmx_exporter  { enabled_in_broker = true }
      node_exporter { enabled_in_broker = true }
    }
  }

  logging_info {
    broker_logs {
      cloudwatch_logs {
        enabled   = true
        log_group = aws_cloudwatch_log_group.kafka.name
      }
    }
  }
}

resource "aws_cloudwatch_log_group" "kafka" {
  name              = "/msk/${var.cluster_name}"
  retention_in_days = 7
}

resource "aws_msk_scram_secret_association" "this" {
  cluster_arn     = aws_msk_cluster.this.arn
  secret_arn_list = [aws_secretsmanager_secret.kafka_creds.arn]
  depends_on      = [aws_secretsmanager_secret_version.kafka_creds]
}

resource "aws_secretsmanager_secret" "kafka_creds" {
  name                    = "AmazonMSK_${var.cluster_name}_creds"
  recovery_window_in_days = 7

  kms_key_id = aws_kms_key.kafka.id
}

resource "aws_secretsmanager_secret_version" "kafka_creds" {
  secret_id = aws_secretsmanager_secret.kafka_creds.id
  secret_string = jsonencode({
    username = "nexamind"
    password = random_password.kafka_password.result
  })
}

resource "aws_kms_key" "kafka" {
  description             = "MSK SCRAM secret encryption key"
  deletion_window_in_days = 7
}

output "bootstrap_brokers" {
  value     = aws_msk_cluster.this.bootstrap_brokers_sasl_scram
  sensitive = true
}

output "cluster_arn" {
  value = aws_msk_cluster.this.arn
}

output "secret_arn" {
  value = aws_secretsmanager_secret.kafka_creds.arn
}
