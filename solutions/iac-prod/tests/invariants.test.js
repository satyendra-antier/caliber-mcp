import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(rel) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) throw new Error(`Missing expected file: ${rel}`);
  return fs.readFileSync(p, "utf8");
}

function walkTf(dir, acc = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === ".terraform" || ent.name === "node_modules") continue;
      walkTf(p, acc);
    } else if (ent.name.endsWith(".tf") || ent.name.endsWith(".hcl.example")) {
      acc.push(p);
    }
  }
  return acc;
}

const allTf = walkTf(root)
  .map((p) => fs.readFileSync(p, "utf8"))
  .join("\n");

test("three required modules exist with variables.tf and outputs.tf", () => {
  for (const m of ["networking", "compute", "database"]) {
    for (const f of ["main.tf", "variables.tf", "outputs.tf"]) {
      assert.ok(fs.existsSync(path.join(root, "modules", m, f)), `missing modules/${m}/${f}`);
    }
  }
});

test("root wires modules, does not flatten resources", () => {
  const main = read("main.tf");
  assert.match(main, /module "networking"/);
  assert.match(main, /module "compute"/);
  assert.match(main, /module "database"/);
  assert.doesNotMatch(main, /resource "aws_vpc"/);
  assert.doesNotMatch(main, /resource "aws_db_instance"/);
  assert.doesNotMatch(main, /resource "aws_ecs_service"/);
});

test("RDS is private, single-AZ, encrypted, password in Secrets Manager, destroy-protected", () => {
  const db = read("modules/database/main.tf");
  assert.match(db, /publicly_accessible\s*=\s*false/);
  assert.match(db, /multi_az\s*=\s*var\.multi_az/);
  assert.match(db, /manage_master_user_password\s*=\s*true/);
  assert.match(db, /storage_encrypted\s*=\s*true/);
  assert.match(db, /deletion_protection\s*=\s*true/);
  assert.match(db, /skip_final_snapshot\s*=\s*false/);
  assert.match(db, /security_groups\s*=\s*\[var\.ecs_security_group_id\]/);
  assert.doesNotMatch(db, /cidr_blocks\s*=\s*\["0\.0\.0\.0\/0"\]/);
  assert.doesNotMatch(db, /^\s*password\s*=/m);
});

test("budget locals pin the $150 trade-offs", () => {
  const main = read("main.tf");
  assert.match(main, /rds_instance_class\s*=\s*"db\.t4g\.micro"/);
  assert.match(main, /rds_multi_az\s*=\s*false/);
  assert.match(main, /nat_gateway_count\s*=\s*1/);
  assert.match(main, /use_fargate_spot\s*=\s*true/);
});

test("remote state is S3 + DynamoDB lock plus bootstrap TLS", () => {
  assert.match(read("backend.tf"), /backend "s3"/);
  assert.match(read("backend.hcl.example"), /dynamodb_table/);
  const boot = read("bootstrap/main.tf");
  assert.match(boot, /aws_dynamodb_table/);
  assert.match(boot, /hash_key\s*=\s*"LockID"/);
  assert.match(boot, /DenyInsecureTransport/);
});

test("ECS task is non-root, least-privilege, one capacity-provider local", () => {
  const compute = read("modules/compute/main.tf");
  const localsTf = read("modules/compute/locals.tf");
  assert.match(compute, /user\s*=\s*"1000:1000"/);
  assert.match(compute, /aws_iam_role" "execution"/);
  assert.match(compute, /aws_iam_role" "task"/);
  assert.match(compute, /assign_public_ip\s*=\s*false/);
  assert.match(compute, /DenyInsecureTransport/);
  assert.match(localsTf, /capacity_provider_strategy/);
  assert.match(localsTf, /healthcheck_command/);
  assert.match(compute, /local\.capacity_provider_strategy/);
  assert.match(compute, /local\.healthcheck_command/);
  assert.doesNotMatch(compute, /AmazonECSTaskExecutionRolePolicy/);
  assert.doesNotMatch(read("modules/compute/main.tf"), /"s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:\*"/);
});

test("ALB terminates HTTPS and redirects HTTP", () => {
  const compute = read("modules/compute/main.tf");
  assert.match(compute, /protocol\s*=\s*"HTTPS"/);
  assert.match(compute, /certificate_arn\s*=\s*var\.acm_certificate_arn/);
  assert.match(compute, /status_code\s*=\s*"HTTP_301"/);
});

test("health probe is one file; container is non-root; no baked secrets", () => {
  assert.match(read("app/src/healthcheck.js"), /\/health/);
  const df = read("app/Dockerfile");
  assert.match(df, /USER 1000:1000/);
  assert.match(df, /node src\/healthcheck.js/);
  assert.doesNotMatch(df, /ENV DB_PASSWORD/);
});

test("root variables validate ACM ARN, CIDR, and Fargate CPU", () => {
  const vars = read("variables.tf");
  assert.match(vars, /validation \{/);
  assert.match(vars, /arn:aws:acm:/);
  assert.match(vars, /cidrnetmask/);
  assert.match(read("main.tf"), /check "fargate_cpu_memory_pair"/);
  assert.ok(fs.existsSync(path.join(root, "terraform.tfvars.example")));
});

test("no hardcoded AWS keys or db_password variable", () => {
  assert.doesNotMatch(allTf, /AKIA[0-9A-Z]{16}/);
  assert.doesNotMatch(allTf, /variable "db_password"/);
  assert.doesNotMatch(read("variables.tf"), /variable "db_password"/);
});

test("runbook states AZ-failure RTO and NAT compounding", () => {
  const notes = read("NOTES.md");
  assert.match(notes, /25–40 minutes|25-40 minutes/);
  assert.match(notes, /40–60 minutes|40-60 minutes/);
  assert.match(notes, /\$150/);
  assert.match(notes, /terraform apply/);
  assert.match(notes, /clone/);
  assert.match(notes, /terraform.tfvars.example/);
});
