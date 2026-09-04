# syntax=docker/dockerfile:1.7
# Build context is the monorepo ROOT.
#
# mediasoup ships prebuilt workers only for newer kernels; this VPS runs an older
# kernel, so the worker is compiled from source at install time (needs Python +
# C++/openssl toolchain in the deps stage).

FROM node:22-slim AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
# mediasoup worker source build toolchain
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-setuptools \
    make \
    g++ \
    pkg-config \
    libssl-dev \
  && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/media/package.json apps/media/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/studio/package.json apps/studio/package.json
COPY apps/admin/package.json apps/admin/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN pnpm install --frozen-lockfile --filter @friend-live/media...

FROM deps AS build
COPY . .
RUN pnpm --filter @friend-live/media build

FROM node:22-slim AS runner
RUN corepack enable \
  && apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/media/node_modules ./apps/media/node_modules
COPY --from=build /app/apps/media/dist ./apps/media/dist
COPY --from=build /app/apps/media/package.json ./apps/media/package.json
COPY --from=build /app/packages ./packages
COPY --from=build /app/pnpm-workspace.yaml ./
WORKDIR /app/apps/media
EXPOSE 3002
EXPOSE 10000-10100/udp
EXPOSE 10000-10100/tcp
CMD ["node", "dist/index.js"]
