output "backend_hcl" {
  value = <<-EOT
    bucket         = "${aws_s3_bucket.state.bucket}"
    key            = "prod/terraform.tfstate"
    region         = "${var.aws_region}"
    dynamodb_table = "${aws_dynamodb_table.lock.name}"
    encrypt        = true
  EOT
}
