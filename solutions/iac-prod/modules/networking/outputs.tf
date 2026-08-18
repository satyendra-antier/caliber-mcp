output "vpc_id" { value = aws_vpc.this.id }
output "public_subnet_ids" { value = aws_subnet.public[*].id }
output "private_subnet_ids" { value = aws_subnet.private[*].id }
output "alb_security_group_id" { value = aws_security_group.alb.id }
output "ecs_security_group_id" { value = aws_security_group.ecs.id }
output "nat_gateway_az" {
  value       = aws_subnet.public[0].availability_zone
  description = "AZ that hosts the single NAT. An outage here also kills private egress in the other AZ."
}
