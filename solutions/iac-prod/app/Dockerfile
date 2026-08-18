# API image. Secrets are not ARG/ENV here — ECS injects them from Secrets Manager.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app
RUN addgroup -S app && adduser -S -G app -u 1000 app

COPY --from=deps --chown=app:app /app/node_modules ./node_modules
COPY --chown=app:app package.json package-lock.json ./
COPY --chown=app:app src ./src

ENV NODE_ENV=production
ENV PORT=3000

USER 1000:1000
EXPOSE 3000

# Same probe as ECS healthCheck: node src/healthcheck.js
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node src/healthcheck.js

CMD ["node", "src/server.js"]
