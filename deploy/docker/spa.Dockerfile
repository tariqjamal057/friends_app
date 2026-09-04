# syntax=docker/dockerfile:1.7
# Build context is the monorepo ROOT. Argument: app dir (web|studio|admin)
ARG APP=web
FROM node:22-slim AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/media/package.json apps/media/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/studio/package.json apps/studio/package.json
COPY apps/admin/package.json apps/admin/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/ui/package.json packages/ui/package.json
ARG APP=web
RUN pnpm install --frozen-lockfile --filter @friend-live/${APP}...

FROM deps AS build
ARG APP=web
COPY . .
RUN pnpm --filter @friend-live/${APP} build

FROM nginx:alpine AS runner
ARG APP=web
COPY --from=build /app/apps/${APP}/dist /usr/share/nginx/html
COPY deploy/nginx/default.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 80
