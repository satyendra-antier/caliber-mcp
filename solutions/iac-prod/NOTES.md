# Infrastructure as Code — production VPC / ECS / RDS / ALB / S3

Caliber L2 DevOps sprint. Terraform on AWS. **`terraform apply` was not run against a real AWS account** (no credentials here). Evidence: three modules, `node --test`, `terraform validate` with `-backend=false`.

**GitHub:** no public remote in this environment (`gh` is not installed; no push was requested). Spec asked for a repo link; fabricating one would be a worse failure than omitting it. The uploaded `filePaths` are the source. `terraform.tfvars.example` + `bootstrap/` are in this pack (they were missing from the first submit's file list).

## What is provisioned (one `terraform apply` after bootstrap)

| Piece | Where | Constraint |
|---|---|---|
| VPC, 2 public + 2 private subnets, IGW, **one** NAT | `modules/networking` | NAT count is the cost knob |
| ALB HTTPS:443 + HTTP→HTTPS 301, ECS Fargate in **private** subnets | `modules/compute` | cert ARN is a variable with validation |
| RDS PostgreSQL 16, **private**, `publicly_accessible = false` | `modules/database` | SG: 5432 from ECS SG only |
| S3 assets bucket, public access block, **TLS-only bucket policy** | `modules/compute` | Deny `aws:SecureTransport=false` |
| Remote state | `backend.tf` + `bootstrap/` | S3 encrypt + DynamoDB `LockID` + TLS deny |

## $150/month cap — implemented trade-offs

List prices, **us-east-1, Aug 2026 public calculator-style**, not a Cost Explorer bill.

Would blow the cap: Multi-AZ `db.t3.small` Postgres ≈ **$0.068/hr ≈ $50** compute alone, plus a second NAT (**+$32**) and still ALB/Fargate → **well over $150**.

What `main.tf` locals actually set:

| Choice | Why | Approx $/mo |
|---|---|---|
| `db.t4g.micro` **single-AZ** (`rds_multi_az = false`) | Graviton, no standby | ~$12 + ~$2.30 gp3 20GB |
| **1 NAT Gateway** (both private AZs hairpin through AZ-a) | Dual NAT ≈ $65 | ~$32.40 + 1 EIP ~$3.65 |
| Fargate **Spot** weight 2, on-demand weight 1, 0.25 vCPU / 512 MiB, desired_count 1 | Spot ~50–70% off | ~$8–12 typical |
| ALB | Required for HTTPS | ~$16 + LCUs |
| Secrets Manager (RDS-managed) | No password in git/tfvars | ~$0.40 |
| S3 + 14-day logs | | ~$1–5 |

Steady-state **~$80–110**. Headroom for transfer and a Spot→on-demand month. **Not** Multi-AZ RDS.

### Operational consequence (requirement 5) — including the NAT compound

**If the AZ hosting RDS fails, there is no automatic failover.** RDS backups still go to regional S3 (`backup_retention_period = 7`, PITR on). Restore is a **new** instance in a healthy AZ:

1. `aws rds restore-db-instance-to-point-in-time ... --availability-zone <healthy-az>`
2. Wait for `available` (20GB gp3 typically **15–25 minutes**).
3. Point ECS at the new endpoint; bounce service **~5–10 minutes**.

**RDS-only lower bound: ~25–40 minutes.** That number is incomplete if the dead AZ is also the NAT AZ (it is: `aws_nat_gateway` is always `public[0]`).

**Compounding failure (single NAT + single-AZ RDS):** private ECS in the surviving AZ loses egress at the same moment RDS dies. Tasks cannot pull ECR, `GetSecretValue`, or talk to S3 until a NAT exists in a healthy public subnet. A restore that cannot pull the image does not bring the API back.

Full recovery in that AZ:

1. Recreate NAT in a healthy public subnet (`terraform apply` after the NAT subnet is back, or a targeted replace) **~10 minutes**.
2. PITR RDS into the healthy AZ **15–25 minutes** (can overlap once NAT exists for operator tooling; ECS still needs the new endpoint).
3. ECS service replace **~5–10 minutes**.

**Expect ~40–60 minutes if RDS AZ = NAT AZ.** The 25–40 min figure is only the database restore+cutover, not the blast radius we actually bought with `nat_gateway_count = 1`.

Other budget consequences:

- **NAT AZ-a dies, RDS still up:** private subnets lose egress. Running tasks keep serving until they need AWS APIs. New deploys fail until NAT is recreated (~10 minutes).
- **Fargate Spot SIGTERM:** `server.close` on SIGTERM (~10s drain). `desired_count = 1` → brief 503 during replacement. If Spot is dry, on-demand Fargate fills (that month's bill can jump). `deployment_minimum_healthy_percent = 100` with one task still replaces via `max_percent = 200` (a second task starts first).
- **`deletion_protection = true`** with `skip_final_snapshot = false`: `terraform destroy` will **refuse** the RDS delete until you set protection false in a prior apply. That matches the backup story; a final snapshot is not a substitute for a lockout on accidental destroy.

## Least privilege / secrets

- **No `db_password` variable.** `manage_master_user_password = true`. ECS injects `DB_PASSWORD` / `DB_USER` via `valueFrom = arn:password::`.
- **Execution role** ≠ **task role**. Exec: ECR auth + pull **this** repo, logs on **this** log group, `GetSecretValue` on **this** secret ARN. Task: `s3:ListBucket` + object R/W on `bucket/*`. No `s3:*`, no `rds:*`, no `AmazonECSTaskExecutionRolePolicy`.
- AWS keys: env/`AWS_PROFILE` only. `.gitignore` drops `*.tfvars`, `backend.hcl`, state.

## HTTPS

`var.acm_certificate_arn` is **required** and validated as an ACM ARN. We do not mint a fake certificate. Request ACM (DNS validation) **before** apply. Listener `ELBSecurityPolicy-TLS13-1-2-2021-06`. Port 80 is redirect-only.

## Runbook — new engineer

Configure **first** (before any apply):

1. AWS credentials in the environment (`AWS_PROFILE` or `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`) — **never** commit them.
2. An ACM certificate in `var.aws_region` for the API hostname; copy the ARN.
3. A globally unique state bucket name.
4. `cp terraform.tfvars.example terraform.tfvars` and fill `acm_certificate_arn` + `container_image`.

Then:

```bash
git clone <this-tree>
cd solutions/iac-prod

# 0. One-time remote state (local backend on purpose — S3 cannot store itself)
cd bootstrap
terraform init
terraform apply -var="state_bucket_name=YOUR_ACCOUNT-caliber-tfstate"
# copy the backend_hcl output → ../backend.hcl
cd ..

# 1. Image (ECS cannot start without a pullable tag)
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin "$ACCOUNT.dkr.ecr.us-east-1.amazonaws.com"

# 2. Environment — this is the single apply for VPC/ECS/RDS/ALB/S3
terraform init -backend-config=backend.hcl
terraform plan
terraform apply

# 3. Tear down — RDS will fail destroy until deletion_protection is flipped
terraform apply -replace=...   # or set deletion_protection=false in a dedicated apply
terraform destroy
```

Workflow: **init → plan → apply → destroy**. DynamoDB lock: a crashed apply leaves `LockID`; `terraform force-unlock <id>` only after you confirm no other engineer holds it.

## Honesty

- Invariants: `npm test`.
- `terraform init -backend=false` + `terraform validate` (hashicorp/aws 5.x). `terraform fmt -recursive`.
- `terraform apply` / Cost Explorer bill: **not executed here**.
- GitHub URL: **none** — do not invent one.
