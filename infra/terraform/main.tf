terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.0"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.0"
    }
  }

  backend "s3" {
    bucket         = "nexamind-terraform-state"
    key            = "production/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "nexamind-terraform-locks"
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = "nexamind"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

# ─── VPC ───────────────────────────────────────────────────────────────────────

module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.0"

  name = "nexamind-${var.environment}"
  cidr = "10.0.0.0/16"

  azs              = ["${var.aws_region}a", "${var.aws_region}b", "${var.aws_region}c"]
  private_subnets  = ["10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]
  public_subnets   = ["10.0.101.0/24", "10.0.102.0/24", "10.0.103.0/24"]
  database_subnets = ["10.0.201.0/24", "10.0.202.0/24", "10.0.203.0/24"]

  enable_nat_gateway     = true
  single_nat_gateway     = var.environment == "production" ? false : true
  enable_dns_hostnames   = true
  enable_dns_support     = true
  create_database_subnet_group = true

  public_subnet_tags = {
    "kubernetes.io/role/elb" = "1"
  }
  private_subnet_tags = {
    "kubernetes.io/role/internal-elb" = "1"
  }
}

# ─── EKS ───────────────────────────────────────────────────────────────────────

module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "~> 20.0"

  cluster_name    = "nexamind-${var.environment}"
  cluster_version = "1.29"

  vpc_id                         = module.vpc.vpc_id
  subnet_ids                     = module.vpc.private_subnets
  cluster_endpoint_public_access = true

  cluster_addons = {
    coredns                = { most_recent = true }
    kube-proxy             = { most_recent = true }
    vpc-cni                = { most_recent = true }
    aws-ebs-csi-driver     = { most_recent = true }
  }

  eks_managed_node_groups = {
    # General workloads
    general = {
      name           = "nexamind-general"
      instance_types = ["t3.large"]
      min_size       = 2
      max_size       = 10
      desired_size   = 3

      labels = { workload = "general" }
    }

    # AI/ML workloads (more memory)
    ai_agents = {
      name           = "nexamind-ai"
      instance_types = ["m5.xlarge"]
      min_size       = 1
      max_size       = 6
      desired_size   = 2

      labels = { workload = "ai-agents" }
      taints = [{
        key    = "workload"
        value  = "ai-agents"
        effect = "NO_SCHEDULE"
      }]
    }
  }

  tags = {
    Name = "nexamind-${var.environment}"
  }
}

# ─── RDS PostgreSQL ────────────────────────────────────────────────────────────

module "rds" {
  source = "./modules/rds"

  identifier        = "nexamind-${var.environment}"
  engine_version    = "16.2"
  instance_class    = var.environment == "production" ? "db.t3.large" : "db.t3.small"
  allocated_storage = var.environment == "production" ? 100 : 20
  multi_az          = var.environment == "production"

  db_name  = "nexamind"
  username = "nexamind"

  vpc_id             = module.vpc.vpc_id
  subnet_ids         = module.vpc.database_subnets
  security_group_ids = [aws_security_group.rds.id]

  backup_retention_period = var.environment == "production" ? 7 : 1
  deletion_protection     = var.environment == "production"

  parameter_group_family = "postgres16"
  parameters = [
    { name = "shared_preload_libraries", value = "pg_stat_statements,pgvector" },
    { name = "log_min_duration_statement", value = "1000" },
  ]
}

# ─── ElastiCache Redis ─────────────────────────────────────────────────────────

module "redis" {
  source = "./modules/redis"

  cluster_id     = "nexamind-${var.environment}"
  node_type      = var.environment == "production" ? "cache.t3.medium" : "cache.t3.micro"
  num_cache_nodes = var.environment == "production" ? 2 : 1

  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets
}

# ─── MSK Kafka ─────────────────────────────────────────────────────────────────

module "kafka" {
  source = "./modules/kafka"

  cluster_name   = "nexamind-${var.environment}"
  kafka_version  = "3.6.0"
  instance_type  = var.environment == "production" ? "kafka.t3.small" : "kafka.t3.small"
  broker_count   = var.environment == "production" ? 3 : 1

  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets
}

# ─── S3 Buckets ────────────────────────────────────────────────────────────────

resource "aws_s3_bucket" "session_replays" {
  bucket = "nexamind-session-replays-${var.environment}-${random_id.bucket_suffix.hex}"
}

resource "aws_s3_bucket" "heatmaps" {
  bucket = "nexamind-heatmaps-${var.environment}-${random_id.bucket_suffix.hex}"
}

resource "aws_s3_bucket_versioning" "session_replays" {
  bucket = aws_s3_bucket.session_replays.id
  versioning_configuration {
    status = "Disabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "session_replays" {
  bucket = aws_s3_bucket.session_replays.id

  rule {
    id     = "expire-old-replays"
    status = "Enabled"
    expiration {
      days = 90
    }
    filter {
      prefix = "replays/"
    }
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "session_replays" {
  bucket = aws_s3_bucket.session_replays.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "random_id" "bucket_suffix" {
  byte_length = 4
}

# ─── Security Groups ───────────────────────────────────────────────────────────

resource "aws_security_group" "rds" {
  name        = "nexamind-rds-${var.environment}"
  description = "Allow PostgreSQL from EKS nodes"
  vpc_id      = module.vpc.vpc_id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [module.eks.node_security_group_id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# ─── Cloudflare DNS ────────────────────────────────────────────────────────────

module "cloudflare" {
  source = "./modules/cloudflare"

  zone_id    = var.cloudflare_zone_id
  app_target = module.eks.cluster_endpoint
}

# ─── Outputs ───────────────────────────────────────────────────────────────────

output "eks_cluster_endpoint" {
  value = module.eks.cluster_endpoint
}

output "eks_cluster_name" {
  value = module.eks.cluster_name
}

output "rds_endpoint" {
  value     = module.rds.endpoint
  sensitive = true
}

output "redis_endpoint" {
  value     = module.redis.endpoint
  sensitive = true
}

output "kafka_bootstrap_brokers" {
  value     = module.kafka.bootstrap_brokers
  sensitive = true
}

output "session_replays_bucket" {
  value = aws_s3_bucket.session_replays.bucket
}
