# Follow-ups — GHA CI

## Q1 fail-fast
needs: typecheck → lint → test → build. Matrix fail-fast. Tests do not run if tsc fails.

## Q2 cache key
os + node version + hashFiles(package-lock.json). Restore without hash then without version. npm ci.

## Q3 flake
Retry x3 blocking, not quarantine. continue-on-error would ship a broken checkout. Publish only push to main + GITHUB_TOKEN.
