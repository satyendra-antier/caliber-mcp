# Live Defense — IaC production env (type these)

Stay on the tab. 60% pack + 40% these answers.

## Q1 conceptual — init / plan / apply / destroy + why the lock

```
init: download providers, configure the S3 backend, create the lock table client.
plan: refresh state vs AWS, show a diff. No changes. Read this before apply.
apply: take the DynamoDB lock, write resources, write state to S3, release lock.
destroy: reverse graph (ALB/ECS before RDS ENIs, NAT after private routes).

Why S3+DynamoDB: two engineers applying at once would overwrite state and double-create (or orphan) RDS. LockID is a mutex. State has resource IDs and the RDS secret ARN — encrypt the bucket; never commit *.tfstate.

Backend block cannot take variables. That is why bootstrap/ uses local state once, then backend.hcl is passed to terraform init -backend-config.
```

## Q2 design — task role vs execution role, and why Secrets Manager

```
Execution role: the ECS agent (pull image, put logs, fetch secrets into the container env). The process inside the container cannot assume this role.
Task role: the application runtime (AWS SDK). Ours only ListBucket/Get/Put/Delete on the one assets bucket.

If we attached AmazonECSTaskExecutionRolePolicy to the task role, the app could push logs and pull any ECR image — extra blast radius after RCE.

Password: manage_master_user_password = true. No variable "db_password", so it cannot leak in terraform.tfvars or CI logs. ECS secrets valueFrom arn:password::. /ready in the API is 503 until DB_PASSWORD is present — same contract as the Docker lab.

HTTPS cert is an ARN input because Terraform should not generate a public cert without DNS proof. HTTP listener is 301 to 443, not a second app entrypoint.
```

## Q3 edge — $150, single-AZ RTO, Spot, one NAT

```
Multi-AZ db.t3.small ≈ $50 compute + second NAT $32 + ALB + Fargate exceeds $150. We implemented:
- db.t4g.micro, multi_az = false, 7-day backup
- nat_gateway_count = 1
- Fargate Spot weight 2 with on-demand weight 1

If the RDS AZ dies: no failover. Restore PITR to a new instance in another AZ, then bounce ECS. 20GB restore typically 15–25 min + 5–10 min cutover → expect ~25–40 minutes downtime. RPO 5 min if PITR is healthy, else last snapshot (up to ~24h).

Compounding (say this): NAT lives in AZ-a only. If RDS was also in AZ-a, that AZ outage kills the database AND private-subnet egress. ECS in AZ-b cannot pull ECR or GetSecretValue until NAT is recreated (~10 min). 25–40 min is the RDS restore lower bound; full recovery is ~40–60 min (NAT + PITR + task replace). deletion_protection=true so terraform destroy cannot drop RDS until you flip that flag.

If NAT AZ dies alone: private ECS cannot pull ECR or refresh secrets. Tasks already running may still serve /health until they need AWS.

Spot: SIGTERM, we server.close. desired_count=1 → brief 503. If Spot is dry, Fargate on-demand saves availability and can blow that month's budget — that is the remaining risk inside the cap.

RDS stays in private subnets, publicly_accessible=false, SG only from ECS. Opening 5432 to 0.0.0.0/0 would "make the app work from a laptop" and fail the spec.
```
