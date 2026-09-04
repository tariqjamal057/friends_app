# Friend Live — VPS Deployment

Deploy the full platform (React SPAs + NestJS API + mediasoup SFU + Postgres/Redis/coturn)
to a single VPS using **Docker** (compose) with **Caddy** for automatic HTTPS, orchestrated
with **Ansible**.

## Architecture

```
Browser ──► Caddy (80/443, auto TLS)
               app.example.com    → web    (nginx: static + /api + /socket.io → api)
               studio.example.com → studio (nginx: static + /api + /socket.io → api)
               admin.example.com  → admin  (nginx: static + /api + /socket.io → api)
           Browser ──► media :3002 + 10000-10100 udp/tcp  (mediasoup WebRTC, direct)
           coturn :3478 + 49160-49200/udp                  (TURN relay, host network)
           ── internal only: postgres :5432, redis :6379
```

- The three SPAs are served by `nginx:alpine` which proxies `/api/*` and `/socket.io/*`
  to the API container on the internal network, so the SPA default `VITE_API_BASE=/api/v1`
  works unchanged (no CORS pain).
- `media` (mediasoup) is reached **directly by browsers** for WebRTC; it announces the VPS
  public IP and publishes its RTP port range.
- **Optional** standalone Postgres (`docker-compose.postgres.yml`) bind-mounts its data to
  `/home/<user>/db` on the host and can be started/stopped independently.

## Prerequisites

- Control machine: Python 3 + Ansible (`ansible-core`), `rsync`, and the
  `community.docker` collection.
- VPS: Ubuntu 22.04/24.04, root SSH access, public IP.
- Open firewall ports (TCP 80/443, 3002, 10000-10100 udp+tcp, 3478 udp+tcp, 49160-49200 udp).

## Setup

```bash
# 1. On the control machine, install deps
pip install ansible  # or use a venv
ansible-galaxy collection install -r deploy/ansible/requirements.yml

# 2. Configure
edit deploy/ansible/inventory                      # VPS host/IP/user
edit deploy/ansible/group_vars/all/vars.yml        # domains, IP, feature flags

# 3. Secrets via Ansible Vault
ansible-vault encrypt deploy/ansible/group_vars/all/vault.yml
ansible-vault edit deploy/ansible/group_vars/all/vault.yml   # set real JWT/TURN secrets

# 4. Deploy
ansible-playbook -i deploy/ansible/inventory \
  deploy/ansible/playbooks/site.yml --ask-vault-pass
```

## Playbooks

| Playbook | Purpose |
|----------|---------|
| `site.yml` | Install Docker + deploy the full stack (provision) |
| `deploy.yml` | Rebuild apps + run migrations (subsequent releases) |
| `postgres.yml` | Start the **optional** standalone Postgres on demand |
| `site-with-db.yml` | Provision + deploy + start standalone Postgres |

## Optional standalone Postgres (`home/db`)

Not part of the main stack. Starts a host-level `postgres:16-alpine` whose data lives in
`/home/<user>/db` (see `host_db_data_dir` in `vars.yml`, default `/home/root/db`).

```bash
# via Ansible
ansible-playbook -i deploy/ansible/inventory deploy/ansible/playbooks/postgres.yml --ask-vault-pass

# or directly on the VPS
cd /opt/friend-live/deploy
DB_DATA_DIR=/home/root/db docker compose -f docker-compose.postgres.yml up -d
```

To point the **API** at this DB instead of the internal one, set `DATABASE_URL` in
`deploy/.env` to `postgresql://friendlive:friendlive@<vps-ip>:5432/friendlive?schema=public`
and restart `api`.

## Ops notes

- **Migrations** run as a one-shot `migrate` compose service (`prisma migrate deploy`).
- **Seeding** (optional, dev demo data): `pnpm db:seed` locally, or exec into the api container.
- **Payments** default to dummy (`PAYMENT_ENABLED=false`); **OTP** defaults to console.
  Flip both in `vars.yml`/`.env` when going live.
- Media `ANNOUNCED_IP` must equal the VPS public IP for WebRTC to work over the internet.
- Caddy auto-manages Let's Encrypt certs; replace `app.example.com` etc. with real domains
  (and a valid `caddy_acme_email`) before the first real HTTPS deploy.
