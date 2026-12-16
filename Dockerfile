# syntax=docker/dockerfile:1.7
# Xuanyu Open-Source Community Edition — Local-First Static Web + Browser WASM Self-Host Image

FROM node:26-bookworm-slim AS web-builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@12.18.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY web/package.json ./web/package.json
COPY site/package.json ./site/package.json

RUN pnpm install --frozen-lockfile --ignore-scripts

COPY shared ./shared
COPY scripts/audit/gen-tokens.mjs ./scripts/audit/gen-tokens.mjs
COPY web ./web
COPY site ./site

ENV VITE_XUANYU_EDITION=oss \
    VITE_CLOUD_ACCOUNT_ENABLED=false \
    VITE_COMMUNITY_ENABLED=false \
    VITE_COMMERCIAL_ENABLED=false \
    VITE_HOSTED_CLOUD_AI_ENABLED=false \
    VITE_CLOUD_ARCHIVES_ENABLED=false \
    VITE_CLOUD_CONVERSATION_SYNC_ENABLED=false \
    VITE_CLOUD_LEGACY_JOBS_ENABLED=false

RUN node scripts/audit/gen-tokens.mjs \
 && pnpm --dir web build \
 && pnpm --filter xuanyu-site build

FROM nginx:1.27-alpine AS runtime
COPY deploy/oss/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-builder /app/site/dist /usr/share/nginx/html
COPY --from=web-builder /app/web/dist /usr/share/nginx/html/app

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/app/ >/dev/null || exit 1
