# GitHub Actions CI for a Node TypeScript API

Workflow file: `.github/workflows/ci.yml`. Validated with PyYAML locally. Not run on GitHub Actions in this submit.

## Triggers and fail-fast

`on.pull_request` and `on.push.branches: [main]`. Jobs are chained with `needs`: **type-check → lint → test → build → publish**. If `tsc --noEmit` fails, lint/test never start. `strategy.fail-fast: true` on the Node matrix so one version failing aborts the sibling matrix leg.

## Cache

`actions/cache@v4` on `~/.npm`. Key: `${{ runner.os }}-node-${{ node-version }}-${{ hashFiles('package-lock.json') }}`. Restore-keys drop the lock hash, then the version. Install is `npm ci` (lockfile required). Not `setup-node` cache: the spec asked for `actions/cache` explicitly.

## Matrix

Node **20 and 22** on type-check and stable tests. Lint/build/publish stay on 20.

## Publish (main only)

`if: github.event_name == 'push' && github.ref == 'refs/heads/main'`. PRs never hit GHCR. Login uses `${{ secrets.GITHUB_TOKEN }}` and `${{ github.actor }}` — no PAT in the YAML. Image name lowercased for GHCR. Dockerfile is multi-stage (`npm ci` + `tsc` in build stage) because **publish is a fresh runner** and cannot see `dist/` from the build job without artifacts.

## Flaky test policy: capped retry, still blocking

File: `tests/checkout.integration.test.ts` (here `.cjs` so `node --test` runs without a TS test runner). Known 1-in-6 timing flake. Job `test-checkout-integration` runs **only that file**, up to **3 attempts**, `exit 1` if all fail. `build` `needs` this job, so it still **blocks merges**.

| Policy | Why not (or why) |
|---|---|
| **Block with no retry** | ~16% of PRs red on a known timing bug. Pipeline cannot go live today. |
| **Quarantine / `continue-on-error`** | A **real** capture regression in that file would merge. Checkout is money path. |
| **Retry ×3, still required** | P(three independent 1/6 flakes) ≈ 0.5%. Always-red test still fails the pipeline. Chosen. |

Retries are **not** applied to unit tests. Do not `continue-on-error: true` on this job.

## Full YAML

See `.github/workflows/ci.yml` (also uploaded as code).
