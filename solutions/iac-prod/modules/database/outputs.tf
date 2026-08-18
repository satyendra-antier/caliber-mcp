output "rds_address" { value = aws_db_instance.this.address }
output "rds_port" { value = aws_db_instance.this.port }
output "master_user_secret_arn" {
  value = aws_db_instance.this.master_user_secret[0].secret_arn
}
output "rds_identifier" { value = aws_db_instance.this.identifier }
