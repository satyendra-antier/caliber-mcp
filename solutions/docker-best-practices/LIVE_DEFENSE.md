# Live Defense — Docker (type these)

Stay on the tab. 60% pack + 40% these answers.

## Q1 conceptual — why COPY package.json before src?

```
Docker caches by instruction + checksum of copied files.
If COPY . . is first, editing server.js busts the npm install layer every time.
Correct order: COPY package.json package-lock.json → npm ci → COPY src.
Lockfile unchanged → reused node_modules layer. Only the src layer rebuilds.
```

## Q2 design — non-root + secrets

```
USER app after adduser: a RCE is not uid 0, cannot apt/apk or rewrite most of the filesystem.
Do not use USER node only as a comment — we create app:app so the spec "create a non-privileged user" is explicit.

Secrets: never ENV in Dockerfile, never COPY .env.
docker run -e DATABASE_URL=... or k8s Secret as env.
Proof in src/server.js: /ready returns 503 if DATABASE_URL missing — the image itself has no DB URL.
docker history on the bad file shows sk_live_ and postgres://admin.
```

## Q3 tradeoff — alpine vs distroless vs debian slim

```
We shipped alpine runtime, not distroless.
Alpine: small, has a shell for debugging, musl quirks possible with some native addons.
Distroless: smaller, no shell, harder to exec in; would need a matching node distroless base and still copy node_modules.
Debian slim: larger than alpine, fewer musl surprises.
Size claim is 1.2GB → ~150–250MB, not 20MB, because the node binary + express tree still exist.

npm ci --omit=dev vs copying from a builder that ran npm ci (with dev) then pruning: omit=dev is enough when we do not compile native addons. If we needed node-gyp, we would add a builder stage with python/make, then copy only the compiled node_modules into alpine — still no compilers in the final image.
```
