# Friend Live — Deployment Guide

How the platform is deployed to the VPS using Docker + Ansible, with Caddy for
automatic HTTPS.

## Target environment

| Item | Value |
|------|-------|
| VPS IP | `103.178.160.210` |
| OS | Ubuntu 22.04 LTS (x86_64, 8 GB RAM, 4 cores) |
| Domains | `app.leadsdoctor.duckdns.org` (Viewer) · `studio.leadsdoctor.duckdns.org` (Studio) · `admin.leadsdoctor.duckdns.org` (Admin) |
| Deployment root on VPS | `/opt/friend-live` |
| SSH | `root@103.178.160.210` (key `~/.ssh/friendlive_deploy`) |

## Architecture

```
Browser ──► Caddy (80/443, Let's Encrypt )
               app...leadsdoctor.duckdns.org    → web    (nginx: static + /api + /socket.io → api)
               studio...leadsdoctor.duckdns.org → studio (nginx: static + /api + /socket.io → api)
               admin...leadsdoctor.duckdns.org  → admin  (nginx: static + /api + /socket.io → api)
           Browser ──► media :3002 + 10000-10100 udp/tcp   (mediasoup WebRTC, direct)
           coturn :3478 + 49160-49200/udp                   (TURN relay, host network)
           ── internal only: postgres :5432, redis :6379
```

- The three SPAs are served by `nginx:alpine`, which proxies `/api/*` and
  `/socket.io/*` to the API container, so the SPA default `VITE_API_BASE=/api/v1`
  works unchanged (no CORS pain).
- `media` (mediasoup) is reached directly by browsers for WebRTC; `ANNOUNCED_IP`
  is the VPS public IP and the RTP port range is published.
- **Optional** standalone Postgres (`docker-compose.postgres.yml`) bind-mounts its
  data to `/home/root/db` on the host.

## Key build decisions (why these choices)

- **Base image `node:22-slim`** (not alpine/node:20): pnpm 11.10 requires Node ≥ 22.13,
  and glibc is required for native modules (bcrypt, prisma, mediasoup).
- **mediasoup worker compiled from source**: mediasoup 3.24.2 ships prebuilt workers
  only for kernel 6/7; the VPS runs kernel 5.15, so the media image compiles the
  worker from source (Python + `g++` + `libssl-dev` toolchain added to the deps stage).
- **Prisma binary targets**: `schema.prisma` sets
  `binaryTargets = ["native", "debian-openssl-3.0.x"]` so the client matches the
  Debian/OpenSSL 3 runtime.
- **Filtered installs**: `api` and the SPAs use `pnpm install --filter <pkg>...` to
  skip the mediasoup server (they don't need it); only `media` installs it.
- **Docker build context = repo root** (`context: ..` in compose), because
  `packages/*` are consumed as TS source.

## Directory layout

```
deploy/
  ansible/
    ansible.cfg
    inventory                     # VPS host + SSH key
    playbooks/
      site.yml                    # provision (docker) + deploy
      deploy.yml                  # redeploy (rebuild + migrate)
      postgres.yml                # start optional standalone Postgres
      site-with-db.yml            # provision + deploy + standalone postgres
    group_vars/all/
      vars.yml                    # domains, IP, feature flags
      vault.yml                   # ENCRYPTED secrets (jwt, turn)
    roles/
      docker/tasks/main.yml       # install docker-ce + compose
      deploy/tasks/main.yml       # sync, render env/Caddyfile, compose up, migrate, seed
      db/tasks/main.yml           # optional standalone Postgres
  docker/
    api.Dockerfile
    media.Dockerfile
    spa.Dockerfile                # ARG APP=web|studio|admin
  nginx/default.conf.template
  caddy/Caddyfile
  docker-compose.prod.yml
  docker-compose.postgres.yml
  .env.example
.dockerignore
```

## Prerequisites

- Control machine: Python 3 + `ansible-core`, `rsync`, `sshpass`, and the
  `community.docker` collection.
- VPS: Ubuntu, root SSH, public IP, Docker (installed by the playbook).
- Firewall ports open on the cloud/VPS:
  - TCP 80/443 (Caddy)
  - TCP 3002 (media signaling)
  - TCP + UDP 10000–10100 (mediasoup RTP)
  - UDP + TCP 3478, UDP 49160–49200 (TURN)

## Setup (first time)

```bash
# 1. Install control-machine deps
pip install ansible
ansible-galaxy collection install -r deploy/ansible/requirements.yml

# 2. Configure
#    - deploy/ansible/inventory            → VPS IP + SSH key
#    - deploy/ansible/group_vars/all/vars.yml → domains, IP, flags

# 3. Secrets (Ansible Vault)
ansible-vault encrypt deploy/ansible/group_vars/all/vault.yml
ansible-vault edit    deploy/ansible/group_vars/all/vault.yml

# 4. Deploy
ansible-playbook -i deploy/ansible/inventory deploy/ansible/playbooks/site.yml --ask-vault-pass
```

## Deploy / redeploy

```bash
# Full provision + deploy
ansible-playbook -i deploy/ansible/inventory deploy/ansible/playbooks/site.yml --ask-vault-pass

# Redeploy (rebuild images + run migrations) — for new code releases
ansible-playbook -i deploy/ansible/inventory deploy/ansible/playbooks/deploy.yml --ask-vault-pass
```

The `deploy` role, in order:

1. Sync the repo to `/opt/friend-live` (rsync, excluding `node_modules`, `.git`,
   `dist`, `.env`).
2. Render `deploy/.env` from vars + vault (`env.j2`).
3. Render `deploy/caddy/Caddyfile` (`Caddyfile.j2`).
4. `docker compose -f docker-compose.prod.yml up -d --build`.
5. Apply Prisma migrations (one-off container from the `friend-live-api` image).
6. Restart api.

## Seed demo data (optional)

```bash
ssh -i ~/.ssh/friendlive_deploy root@103.178.160.210 '
cd /opt/friend-live
docker run --rm --network friend-live_app \
  -e DATABASE_URL="postgresql://friendlive:friendlive@postgres:5432/friendlive?schema=public" \
  -w /app/apps/api \
  --entrypoint /bin/sh friend-live-api -c "npx tsx prisma/seed.ts"
'
```

Seeds: 5 categories, 4 token packages, 6 gifts, admin + 3 creators + 3 viewers,
plus Phase 3 demo data (reports, support ticket, payout, schedules).

## Optional standalone Postgres (`home/db`)

Not part of the main stack. Runs a host-level `postgres:16-alpine` with data in
`/home/root/db` (see `host_db_data_dir` in `vars.yml`).

```bash
ansible-playbook -i deploy/ansible/inventory deploy/ansible/playbooks/postgres.yml --ask-vault-pass

# or directly on the VPS
cd /opt/friend-live/deploy
DB_DATA_DIR=/home/root/db docker compose -f docker-compose.postgres.yml up -d
```

To point the API at this DB instead of the internal one, set `DATABASE_URL` in
`deploy/.env` and restart `api`.

## Ops notes

- **Migrations** run as a one-off container (`npx prisma migrate deploy`) from the
  api image (which carries openssl + generated client).
- **OTP** is `console`-only (`OTP_PROVIDER=console`) — codes appear in the API logs:
  `docker logs -f friend-live-api`.
- **Payments** are dummy (`PAYMENT_ENABLED=false`).
- **Caddy** auto-issues and renews Let's Encrypt certs; `caddy_tls_mode` in
  `vars.yml` (`email` = Let's Encrypt, `internal` = self-signed).
- Change domains/email by editing `vars.yml` (`cors_origins`, `caddy_acme_email`)
  and the `Caddyfile.j2` site blocks, then redeploy.



docker compose -f deploy/docker-compose.prod.yml up -d --build
docker compose -f deploy/docker-compose.prod.yml exec api npx prisma migrate deploy
docker compose -f deploy/docker-compose.prod.yml ps
docker logs -f friend-live-api
