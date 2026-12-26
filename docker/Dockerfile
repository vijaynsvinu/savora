# Savora app image: the API server plus the built web app, in one container.
# Build from the repo root:  docker build -f docker/Dockerfile -t savora .

ARG NODE_VERSION=24.24.0

# ---- build ----
FROM node:${NODE_VERSION}-bookworm-slim AS build
# Build tools for better-sqlite3 when no prebuilt binary fits.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /repo
COPY . .
# Install only what the server and web app need (the Expo app is skipped).
RUN pnpm install --frozen-lockfile --filter=savora --filter=@savora/server... --filter=@savora/web...
RUN pnpm turbo run build --filter=@savora/server --filter=@savora/web
# Copy the server with production dependencies only into /out, then add the web build.
RUN pnpm --filter=@savora/server deploy --prod --legacy /out \
  && cp -r apps/web/dist /out/public

# ---- run ----
FROM node:${NODE_VERSION}-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data && chown node:node /data
WORKDIR /app
COPY --from=build --chown=node:node /out ./

ARG APP_VERSION=0.0.0
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    CERT_DIR=/data/cert \
    DATABASE_URL=file:/data/savora.db \
    MEDIA_DIR=/data/media \
    WEB_DIST_DIR=/app/public \
    APP_VERSION=${APP_VERSION}

USER node
VOLUME ["/data"]
EXPOSE 3000 3443
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Apply any new database migrations, then start the server.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && node dist/index.js"]
