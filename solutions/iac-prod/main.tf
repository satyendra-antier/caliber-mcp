# Budget locals — the $150 cap is implemented here, not in a comment-only README.
# See NOTES.md for the arithmetic vs Multi-AZ RDS + dual NAT.
locals {
  rds_instance_class    = "db.t4g.micro"
  rds_multi_az          = false
  rds_allocated_storage = 20
  rds_backup_retention  = 7
  nat_gateway_count     = 1
  use_fargate_spot      = true
  container_port        = 3000
}

data "aws_caller_identity" "current" {}

module "networking" {
  source = "./modules/networking"

  project_name      = var.project_name
  vpc_cidr          = var.vpc_cidr
  nat_gateway_count = local.nat_gateway_count
  container_port    = local.container_port
}

module "database" {
  source = "./modules/database"

  project_name          = var.project_name
  vpc_id                = module.networking.vpc_id
  private_subnet_ids    = module.networking.private_subnet_ids
  ecs_security_group_id = module.networking.ecs_security_group_id
  instance_class        = local.rds_instance_class
  multi_az              = local.rds_multi_az
  allocated_storage     = local.rds_allocated_storage
  backup_retention      = local.rds_backup_retention
  db_name               = var.db_name
  db_username           = var.db_username
}

module "compute" {
  source = "./modules/compute"

  project_name          = var.project_name
  vpc_id                = module.networking.vpc_id
  public_subnet_ids     = module.networking.public_subnet_ids
  private_subnet_ids    = module.networking.private_subnet_ids
  alb_security_group_id = module.networking.alb_security_group_id
  ecs_security_group_id = module.networking.ecs_security_group_id
  acm_certificate_arn   = var.acm_certificate_arn
  container_image       = var.container_image
  container_port        = local.container_port
  api_cpu               = var.api_cpu
  api_memory            = var.api_memory
  use_fargate_spot      = local.use_fargate_spot
  rds_secret_arn        = module.database.master_user_secret_arn
  rds_address           = module.database.rds_address
  rds_port              = module.database.rds_port
  db_name               = var.db_name
  account_id            = data.aws_caller_identity.current.account_id
}

# Cross-variable Fargate table (a single variable validation cannot see api_cpu AND api_memory).
check "fargate_cpu_memory_pair" {
  assert {
    condition = (
      (var.api_cpu == 256 && contains([512, 1024, 2048], var.api_memory)) ||
      (var.api_cpu == 512 && contains([1024, 2048, 3072, 4096], var.api_memory)) ||
      (var.api_cpu == 1024 && var.api_memory >= 2048 && var.api_memory <= 8192 && var.api_memory % 1024 == 0) ||
      (var.api_cpu == 2048 && var.api_memory >= 4096 && var.api_memory <= 16384 && var.api_memory % 1024 == 0) ||
      (var.api_cpu == 4096 && var.api_memory >= 8192 && var.api_memory <= 30720 && var.api_memory % 1024 == 0)
    )
    error_message = "api_cpu/api_memory is not a valid Fargate pair. 256 CPU allows 512/1024/2048 MiB only."
  }
}
