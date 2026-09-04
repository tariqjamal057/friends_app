# Friend Live — Seed/Demo Credentials

Do not use these in production. They are demo accounts created by
`apps/api/prisma/seed.ts` for local development and the VPS staging deploy.

## Login accounts

| Role | Email | Password | App |
|------|-------|----------|-----|
| Admin | `admin@friendlive.dev` | `admin12345` | admin |
| Creator | `creator1@friendlive.dev` | `creator12345` | studio |
| Creator | `creator2@friendlive.dev` | `creator12345` | studio |
| Creator | `creator3@friendlive.dev` | `creator12345` | studio |
| Viewer | `viewer1@friendlive.dev` | `viewer12345` | web |
| Viewer | `viewer2@friendlive.dev` | `viewer12345` | web |
| Viewer | `viewer3@friendlive.dev` | `viewer12345` | web |

All accounts above are seeded with `emailVerified = true`, so they can log in
directly without OTP.

## OTP (verification codes)

Registration, login on a new device, and 2FA all use `OTP_PROVIDER=console` —
the one-time codes are printed to the API process logs (not emailed/SMS'd):

```bash
docker logs -f friend-live-api
```

## Database (internal Postgres)

| Item | Value |
|------|-------|
| Host | `postgres` (compose service; internal only) |
| Port | `5432` |
| User | `friendlive` |
| Password | `friendlive` |
| Database | `friendlive` |

Connection string (inside the compose network):
`postgresql://friendlive:friendlive@postgres:5432/friendlive?schema=public`

## Redis (internal)

`redis://redis:6379` (internal only).

## TURN / media

| Item | Value |
|------|-------|
| TURN URL | `turn:103.178.160.210:3478` |
| TURN username | `turn` |
| TURN secret | see encrypted `deploy/ansible/group_vars/all/vault.yml` |

## Ansible Vault

Secrets (JWT/TURN) are encrypted in `deploy/ansible/group_vars/all/vault.yml`.
Run playbooks with `--ask-vault-pass`.
