# Deploying Paisa on the Ubuntu server

What runs where:

| Piece | Where | Port |
|---|---|---|
| App (static files) | `/var/www/paisa`, served by Caddy | 443 |
| Paisa API (Node, systemd `paisa-api`) | `/opt/paisa/app/server` | 127.0.0.1:4100 |
| Paisa database (Postgres 16, Docker `paisa-db`) | volume `paisa_pgdata` | 127.0.0.1:5440 |

Nothing here touches Celaris (3000), Supabase (8000 / 5432 / 6543), n8n (5678) or Ollama (11434).
Paisa uses its **own** Postgres container and its own users table.

Run the commands below as your normal admin user (the one with `sudo`).

---

## First-time setup

### 1. Check what's already there

```bash
node -v                 # needs v20.6 or newer (for --env-file)
docker --version && docker compose version
sudo ss -ltnp | grep -E ':(4100|5440)\b' || echo "4100 and 5440 are free"
```

If 4100 or 5440 is taken, pick other ports and use them everywhere below (`PORT`, `POSTGRES_PORT`,
`DATABASE_URL`, the Caddyfile and `API_PORT=… sudo -E deploy.sh`).

### 2. A user and folder for Paisa

```bash
sudo adduser --system --group --home /opt/paisa --shell /usr/sbin/nologin paisa
sudo apt-get install -y rsync git
sudo -u paisa git clone https://github.com/mustafarana2458/monthly-budget.git /opt/paisa/app
```

> The repo lives in `/opt/paisa/app`; `deploy/paisa-api.service` expects that path.

### 3. Secrets: `server/.env`

```bash
cd /opt/paisa/app/server
sudo -u paisa cp .env.example .env
sudo chmod 600 .env
echo "DB password:   $(openssl rand -hex 24)"
echo "Auth secret:   $(openssl rand -base64 32)"
sudo -u paisa nano .env
```

Fill in:

- `NODE_ENV=production`, `APP_URL=https://paisa.celaris.cloud`
- `POSTGRES_PASSWORD=` the DB password above, **and the same password inside `DATABASE_URL`**
  (`postgres://paisa:<password>@127.0.0.1:5440/paisa`). The hex password needs no URL-escaping.
- `BETTER_AUTH_SECRET=` the auth secret above. Never change it later, or everyone is logged out.
- `SMTP_*` and `MAIL_FROM_*`: see **Email** below.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`: optional, see **Google sign-in** below.

### 4. Start the database

```bash
cd /opt/paisa/app/server
sudo docker compose --env-file .env up -d
sudo docker compose ps          # paisa-db should become "healthy"
sudo ss -ltnp | grep 5440       # must show 127.0.0.1:5440, never 0.0.0.0
```

### 5. Build the app and the API, then create the tables

```bash
cd /opt/paisa/app
sudo -u paisa -H npm ci && sudo -u paisa -H npm run build
cd server
sudo -u paisa -H npm ci && sudo -u paisa -H npm run build
sudo -u paisa -H npm run db:migrate          # prints "[db] migrations applied"
```

### 6. Start the API as a service

```bash
which node      # if this is not /usr/bin/node, edit ExecStart in the unit file first
sudo cp /opt/paisa/app/deploy/paisa-api.service /etc/systemd/system/paisa-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now paisa-api
sudo systemctl status paisa-api --no-pager
curl -s http://127.0.0.1:4100/api/health     # {"ok":true}
journalctl -u paisa-api -n 30 --no-pager      # look for "SMTP ready"
```

> If Node was installed with nvm (inside a home folder), the service can't see it because of
> `ProtectHome=true`. Install Node 20 system-wide (NodeSource) or remove that line.

### 7. Publish the app

```bash
sudo mkdir -p /var/www/paisa
sudo rsync -a --delete --chmod=D755,F644 /opt/paisa/app/dist/ /var/www/paisa/
```

### 8. Caddy

Back up, then replace **only** the `paisa.celaris.cloud { … }` block in `/etc/caddy/Caddyfile` with the
contents of [`deploy/Caddyfile.paisa`](Caddyfile.paisa). Leave all other sites alone.

```bash
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak.$(date +%F)
sudo nano /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile   # must say "Valid configuration"
sudo systemctl reload caddy
curl -s https://paisa.celaris.cloud/api/health                            # {"ok":true}
```

If validation fails, fix it or restore the backup. Never reload an invalid file.

---

## Every update after that

```bash
cd /opt/paisa/app
sudo -u paisa git pull
sudo ./deploy/deploy.sh
```

`deploy.sh` builds the app and API (as the `paisa` user), runs migrations, copies `dist/` to
`/var/www/paisa`, restarts `paisa-api` and checks `/api/health`. If you also changed the Caddyfile:
`sudo RELOAD_CADDY=1 ./deploy/deploy.sh` (it validates before reloading).

---

## Email (SMTP)

Any provider works; set these in `server/.env`, then `sudo systemctl restart paisa-api` and look for
`[mail] SMTP ready` in `journalctl -u paisa-api`.

| Provider | SMTP_HOST | SMTP_PORT | SMTP_USER | SMTP_PASS |
|---|---|---|---|---|
| Brevo | smtp-relay.brevo.com | 587 | your Brevo SMTP login | SMTP key |
| Resend | smtp.resend.com | 465 | `resend` | API key |
| Gmail | smtp.gmail.com | 465 | you@gmail.com | 16-letter app password |

`MAIL_FROM_ADDRESS` must be an address or domain you verified with the provider (for Brevo/Resend add
their SPF/DKIM DNS records for `celaris.cloud`, or mail lands in spam). With Gmail it must be the Gmail
address itself.

Preview or edit the emails: the text lives in `server/src/emails/templates/*.ts`. On your PC run
`cd server && npm run email:preview` and open `server/email-preview/index.html`.

## Google sign-in (optional)

1. Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID →
   Web application.
2. Authorized JavaScript origin: `https://paisa.celaris.cloud`
3. Authorized redirect URI: `https://paisa.celaris.cloud/api/auth/callback/google`
4. OAuth consent screen: app name Paisa, your support email; publish it (otherwise only test users can sign in).
5. Put the ID and secret in `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, then `sudo systemctl restart paisa-api`.
   The "Continue with Google" button appears by itself once both are set.

## Useful commands

```bash
journalctl -u paisa-api -f                       # API logs
sudo systemctl restart paisa-api
sudo docker exec -it paisa-db psql -U paisa paisa   # SQL shell (\dt, select email, created_at from "user";)
# Backup the database
sudo docker exec paisa-db pg_dump -U paisa -Fc paisa > ~/paisa-$(date +%F).dump
# Restore
sudo docker exec -i paisa-db pg_restore -U paisa -d paisa --clean < ~/paisa-YYYY-MM-DD.dump
```

## Local development

```bash
# Terminal 1: database (needs Docker) + API
cd server && cp .env.example .env    # set NODE_ENV=development, APP_URL=http://localhost:5173,
                                     # DATABASE_URL, BETTER_AUTH_SECRET; leave SMTP empty to print emails to the console
docker compose --env-file .env up -d
npm install && npm run build && npm run db:migrate && npm run dev
# Terminal 2: app (Vite proxies /api to 127.0.0.1:4100)
npm install && npm run dev
```

With `SMTP_HOST` empty, verification and reset links are printed in the API's console; copy them into the browser.

## Prepared for later

- **Web Push reminders**: `push_subscriptions` table exists; steps in `server/src/push/README.md`.
- **Subscriptions** (Safepay / PayFast): `user.plan` and `user.trial_ends_at` are stored;
  `server/src/billing/plan.ts` describes the checkout + webhook routes to add. Nothing is locked yet.
