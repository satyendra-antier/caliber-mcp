variable "project_name" { type = string }
variable "vpc_id" { type = string }
variable "public_subnet_ids" { type = list(string) }
variable "private_subnet_ids" { type = list(string) }
variable "alb_security_group_id" { type = string }
variable "ecs_security_group_id" { type = string }
variable "acm_certificate_arn" {
  type = string
  validation {
    condition     = can(regex("^arn:aws:acm:", var.acm_certificate_arn))
    error_message = "acm_certificate_arn must be an ACM ARN."
  }
}
variable "container_image" { type = string }
variable "container_port" { type = number }
variable "api_cpu" { type = number }
variable "api_memory" { type = number }
variable "use_fargate_spot" { type = bool }
variable "rds_secret_arn" { type = string }
variable "rds_address" { type = string }
variable "rds_port" { type = number }
variable "db_name" { type = string }
variable "account_id" { type = string }
