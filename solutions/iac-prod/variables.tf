variable "project_name" {
  type        = string
  description = "Prefix for resource names."
  default     = "caliber-api"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,30}$", var.project_name))
    error_message = "project_name must be a lowercase DNS-ish prefix (letters, digits, hyphen)."
  }
}

variable "aws_region" {
  type        = string
  description = "AWS region. Pricing notes in NOTES.md assume us-east-1."
  default     = "us-east-1"

  validation {
    condition     = can(regex("^[a-z]{2}-[a-z]+-[0-9]$", var.aws_region))
    error_message = "aws_region must look like us-east-1."
  }
}

variable "acm_certificate_arn" {
  type        = string
  description = "Existing ACM cert in this region (ALB HTTPS). Do not commit a cert body."

  validation {
    condition     = can(regex("^arn:aws:acm:[a-z0-9-]+:[0-9]{12}:certificate/.+", var.acm_certificate_arn))
    error_message = "acm_certificate_arn must be an ACM certificate ARN in this account/region. Terraform does not mint certs."
  }
}

variable "container_image" {
  type        = string
  description = "ECR image URI for the API (built from ./app). No secrets in the image."

  validation {
    condition     = length(var.container_image) > 8 && can(regex("\\.dkr\\.ecr\\.", var.container_image))
    error_message = "container_image must be an ECR URI (account.dkr.ecr.region.amazonaws.com/repo:tag)."
  }
}

variable "db_name" {
  type    = string
  default = "appdb"

  validation {
    condition     = can(regex("^[a-z][a-z0-9_]{0,62}$", var.db_name))
    error_message = "db_name must be a Postgres identifier starting with a letter."
  }
}

variable "db_username" {
  type    = string
  default = "appuser"

  validation {
    condition     = can(regex("^[a-z][a-z0-9_]{0,30}$", var.db_username))
    error_message = "db_username must be a Postgres role name, not a secret."
  }
}

variable "api_cpu" {
  type        = number
  description = "Fargate CPU units. 256 = 0.25 vCPU — budget choice."
  default     = 256

  validation {
    condition     = contains([256, 512, 1024, 2048, 4096], var.api_cpu)
    error_message = "api_cpu must be a Fargate CPU value: 256, 512, 1024, 2048, or 4096."
  }
}

variable "api_memory" {
  type        = number
  description = "Fargate MiB. 512 with 256 CPU is the smallest legal pair."
  default     = 512

  validation {
    condition     = var.api_memory >= 512 && var.api_memory <= 30720
    error_message = "api_memory must be within the Fargate range (512–30720 MiB)."
  }
}

variable "vpc_cidr" {
  type        = string
  description = "VPC CIDR. Passed to the networking module."
  default     = "10.0.0.0/16"

  validation {
    condition     = can(cidrnetmask(var.vpc_cidr))
    error_message = "vpc_cidr must be a valid IPv4 CIDR (e.g. 10.0.0.0/16)."
  }
}
