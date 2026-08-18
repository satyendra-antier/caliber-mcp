To: Engineering Manager  
From: Backend Engineer  
Subject: Why we should stop SSH deploys and adopt CI/CD

## The problem with SSH deploys today

Right now we ship by logging into a server and running commands by hand. That feels fast until something goes wrong. One engineer’s laptop has a different Node version than production. A hotfix works on staging because someone forgot a migration. Nobody can answer “what exactly is running in production?” without SSH’ing in again. If that person is on leave, we wait. CI/CD (Continuous Integration / Continuous Delivery) fixes this by making every change follow the same automated path: build, test, package a known file, then deploy that file — not “whatever happened to be on my machine.”

## Plain definitions (CI vs Continuous Delivery vs Continuous Deployment)

- **Continuous Integration (CI):** every push or pull request automatically builds and runs tests so broken code is caught in minutes, not after someone already shipped it.
- **Continuous Delivery:** main is always in a releasable state. Promoting to production is a deliberate, usually one-click or approved step — but a human still decides when.
- **Continuous Deployment:** every change that passes the gates goes to production automatically, with no manual promote step.

For our backend API, I recommend Continuous Delivery first (auto-build/test/package; human approve production). Continuous Deployment can come later once tests and rollback are boringly reliable.

## Minimum viable pipeline for our backend API

These stages run in order. Each stage has a trigger, an action, and a **block** that stops the next stage if something is wrong.

1. **Source** — Trigger: push or open PR. Action: start the pipeline. Block: none (always starts).
2. **Build** — Trigger: source succeeded. Action: `npm ci`, compile/bundle. Block: build errors → no artifact.
3. **Automated tests** — Trigger: build succeeded. Action: unit + API smoke tests. Block: any failing test → stop.
4. **Package artifact** — Trigger: tests green. Action: `docker build` tagged with git SHA; push to registry. Block: build/push failure → no deployable image.
5. **Deploy staging** — Trigger: artifact in registry. Action: roll that SHA onto staging; smoke GET /health. Block: smoke fail → do not promote.
6. **Deploy production (approved)** — Trigger: approval after staging healthy. Action: roll the **same** SHA to production. Block: health fail → automatic rollback to previous SHA.

The accompanying workflow file implements these jobs (test → package → staging → production-with-approval → rollback helper notes).

## Our north-star metric: deployment failure rate

**Our north-star metric: deployment failure rate** (failed production deploys ÷ total production deploys, rolling 30 days). One number. If SSH stays, this stays high and opaque. If the pipeline owns deploys, we can see the rate drop and prove the change worked.

## If deploy fails halfway

Imagine production has three instances and the new version reaches only one before the health check fails. We now have a **partial state**: mixed versions, possible schema mismatch, confused users. The fix is not more SSH. We **roll back** by redeploying the previous known-good artifact (the last green SHA). Because we deploy immutable artifacts, rollback is “run the old image again,” not “remember what I typed last Tuesday.”

## Build artifact vs deployment

A **build artifact** is the packaged output of a green pipeline — for us, the container image tagged with a git SHA in the registry. A **deployment** is putting that artifact onto an environment and pointing traffic at it. Same artifact goes to staging, then production. We never rebuild on the server; we only move a known artifact.

## Why automated tests are a prerequisite

Without automated tests, a green pipeline only means “the code compiled.” That is not meaningful CI/CD — it is a fancy way to ship bugs faster. Tests are the gate that makes “green” mean “safe enough to package.” If we skip them, we recreate SSH risk inside automation.

## Ask

Approve a two-week pilot: protect `main`, require green CI on every PR, package SHA-tagged images, deploy staging automatically, and require one approval for production. We will report weekly on **deployment failure rate** and time-to-recover from a failed halfway deploy. If those improve, we retire SSH as a normal path and keep it only for break-glass emergencies.
