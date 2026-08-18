resource "aws_security_group" "rds" {
  name        = "${var.project_name}-rds"
  description = "Postgres only from ECS tasks"
  vpc_id      = var.vpc_id

  ingress {
    description     = "Postgres from ECS SG"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [var.ecs_security_group_id]
  }

  # No ingress from 0.0.0.0/0.
  # Replace AWS default allow-all egress: Postgres does not need the internet
  # (no extension downloads, no logical-replication to an external target).
  egress {
    description = "Self-only. Do not leave the AWS default 0.0.0.0/0 egress on RDS."
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    self        = true
  }
}

resource "aws_db_subnet_group" "this" {
  name       = "${var.project_name}-db"
  subnet_ids = var.private_subnet_ids
  tags       = { Name = "${var.project_name}-db-subnets" }
}

resource "aws_db_instance" "this" {
  identifier     = "${var.project_name}-pg"
  engine         = "postgres"
  engine_version = "16"
  instance_class = var.instance_class

  db_name  = var.db_name
  username = var.db_username

  # Password never in Terraform variables or outputs. AWS stores it in Secrets Manager.
  manage_master_user_password = true

  allocated_storage     = var.allocated_storage
  max_allocated_storage = 50
  storage_type          = "gp3"
  storage_encrypted     = true

  multi_az               = var.multi_az
  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  publicly_accessible    = false
  port                   = 5432

  backup_retention_period   = var.backup_retention
  backup_window             = "03:00-04:00"
  maintenance_window        = "mon:04:00-mon:05:00"
  copy_tags_to_snapshot     = true
  # skip_final_snapshot=false is meaningless if terraform destroy can delete
  # immediately. deletion_protection=true matches the backup story: destroy
  # must flip this off in a separate apply first.
  deletion_protection       = true
  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.project_name}-pg-final"

  performance_insights_enabled = false
  auto_minor_version_upgrade   = true

  tags = { Name = "${var.project_name}-pg" }
}
