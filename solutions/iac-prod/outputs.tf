output "alb_dns_name" {
  value       = module.compute.alb_dns_name
  description = "HTTPS URL host. Point a CNAME at this after ACM validation."
}

output "vpc_id" {
  value = module.networking.vpc_id
}

output "rds_address" {
  value       = module.database.rds_address
  description = "Private DNS name. Not publicly resolvable from the internet."
}

output "rds_secret_arn" {
  value       = module.database.master_user_secret_arn
  description = "Secrets Manager ARN for the RDS master user. Password is never an output."
}

output "assets_bucket" {
  value = module.compute.assets_bucket
}

output "ecr_repository_url" {
  value = module.compute.ecr_repository_url
}
