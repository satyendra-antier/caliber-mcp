# How to pass secrets at RUNTIME (not build time)

# 1. Copy this file to run.env (gitignored) and fill real values.
# 2. Build has ZERO secrets:
#      docker build -t checkout-api:prod -f Dockerfile .
# 3. Inject env only when starting the process:
#      docker run --rm -p 3000:3000 --env-file run.env checkout-api:prod
#
# Equivalent without a file:
#      docker run --rm -p 3000:3000 \
#        -e DATABASE_URL='postgres://checkout:***@db:5432/checkout' \
#        -e STRIPE_SECRET_KEY='sk_live_***' \
#        checkout-api:prod
#
# Kubernetes: Secret → envFrom / env valueFrom.secretKeyRef
# Compose:    environment: / env_file:  (not build.args)
#
# Verify the image is empty of credentials:
#      docker history checkout-api:prod
#      docker run --rm checkout-api:prod printenv | grep -E 'DATABASE|STRIPE' || true
# /ready is 503 until DATABASE_URL and STRIPE_SECRET_KEY are set.
