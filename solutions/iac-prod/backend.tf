# Partial backend: real bucket/table names come from backend.hcl at init.
# Variables cannot be interpolated here — that is a Terraform constraint, not an oversight.
terraform {
  backend "s3" {
    encrypt = true
  }
}
