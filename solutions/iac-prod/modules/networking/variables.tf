variable "project_name" { type = string }
variable "vpc_cidr" {
  type = string
  validation {
    condition     = can(cidrnetmask(var.vpc_cidr))
    error_message = "vpc_cidr must be a valid IPv4 CIDR."
  }
}
variable "nat_gateway_count" {
  type        = number
  description = "1 = budget (private AZ-b egress hairpins through AZ-a NAT). 2 would double NAT cost."
  validation {
    condition     = contains([1, 2], var.nat_gateway_count)
    error_message = "nat_gateway_count must be 1 (budget) or 2 (one NAT per AZ)."
  }
}
variable "container_port" {
  type = number
  validation {
    condition     = var.container_port >= 1 && var.container_port <= 65535
    error_message = "container_port must be a TCP port."
  }
}
