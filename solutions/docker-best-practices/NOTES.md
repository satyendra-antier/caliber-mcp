# Docker Best Practices for Production

Addresses the prior 65: lockfile + `npm ci`, concrete `docker run -e` / `--env-file`, SIGTERM, HEALTHCHECK, tailored `.dockerignore`.

## (1) Original — `Dockerfile.bad`

`FROM node:latest`, `COPY . .` then `npm install`, `ENV` with live-looking DB/Stripe strings, `COPY .env`, process as root. ~1.2GB and `docker history` leaks secrets.

## (2) Corrected pack

- `Dockerfile` — `node:22-alpine` deps + runner; **`COPY package.json package-lock.json` then `npm ci --omit=dev`**; `USER app`
- `package-lock.json` — committed so `npm ci` is deterministic
- `.dockerignore` — `node_modules`, `.git`, `.env*`
- `RUNTIME_SECRETS.md` + `run.env.example` — how secrets enter **at run**
- `src/server.js` — Node `http` only (lockfile stays small and `npm ci` is still used). `/ready` 503 until `DATABASE_URL` and `STRIPE_SECRET_KEY` exist.

## (3) Each change

| Bad | Wrong | Fix |
|---|---|---|
| `node:latest` | floating Debian monster | `node:22-alpine` |
| `npm install` no lock | unreproducible; cache lies | **lockfile + `npm ci --omit=dev`** |
| `COPY . .` first | any edit busts npm layer | copy lockfiles → ci → copy `src` |
| `ENV` / `COPY .env` | secret in layers | no secret in image; see runtime below |
| root | RCE = uid 0 | `adduser` + `USER app` |
| no dockerignore | `.git`/`.env` in context | `.dockerignore` |

## Runtime secrets (concrete)

Build never sees credentials:

```
docker build -t checkout-api:prod -f Dockerfile .
```

Inject only when the process starts:

```
docker run --rm -p 3000:3000 --env-file run.env checkout-api:prod
```

or:

```
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='postgres://checkout:***@db:5432/checkout' \
  -e STRIPE_SECRET_KEY='sk_live_***' \
  checkout-api:prod
```

`run.env.example` is the template (safe dummy values). Real `run.env` is gitignored. k8s: `envFrom.secretRef`. `/ready` returns **503** until both vars exist — the image itself has no DB URL (`printenv` in a bare `docker run` without `-e` shows none).

## (4) `.dockerignore`

`node_modules`, `.git`, `.env`, `.env.*`, `*.md`, `Dockerfile.bad`. Only patterns that match this pack.

## (5) Size (estimate, not a measured `docker images` line — no daemon in this submit)

| | |
|---|---|
| Bad `node:latest` + full install + context | **~1.0–1.2GB** |
| Good alpine + prod install (`npm ci --omit=dev`; this API has no node_modules beyond the lock) | **~80–150MB** (alpine Node ~50–80MB + app files) |

~8–12× smaller (1.2GB → ~100MB). Not 20MB: the Node binary remains. Distroless not shipped.

`HEALTHCHECK` uses Node's `http` (alpine Node has no wget).
