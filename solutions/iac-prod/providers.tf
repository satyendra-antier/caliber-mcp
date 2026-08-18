provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = var.project_name
      Environment = "prod"
      CostCapUSD  = "150"
      ManagedBy   = "terraform"
    }
  }
}
