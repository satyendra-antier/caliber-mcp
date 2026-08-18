locals {
  # One strategy object, used by both the cluster default and the service.
  capacity_provider_strategy = var.use_fargate_spot ? [
    { capacity_provider = "FARGATE_SPOT", weight = 2, base = 0 },
    { capacity_provider = "FARGATE", weight = 1, base = 0 },
    ] : [
    { capacity_provider = "FARGATE", weight = 1, base = 1 },
  ]

  # Same file the Dockerfile HEALTHCHECK runs: app/src/healthcheck.js
  healthcheck_command = ["CMD-SHELL", "node src/healthcheck.js"]
}
