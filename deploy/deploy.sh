#!/usr/bin/env bash
# Rebuild and redeploy Paisa (frontend + API) on the server.
# Run after `git pull`:   cd /opt/paisa/app && sudo ./deploy/deploy.sh
#
# Builds run as the owner of the repo folder (not root); only copying the site and
# restarting the service use root.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_ROOT="${WEB_ROOT:-/var/www/paisa}"
SERVICE="${SERVICE:-paisa-api}"
API_PORT="${API_PORT:-4100}"
APP_USER="$(stat -c '%U' "$REPO")"

if [[ $EUID -ne 0 ]]; then
  echo "Please run with sudo: sudo $0" >&2
  exit 1
fi

as_app() { sudo -u "$APP_USER" -H bash -c "cd '$1' && $2"; }

echo "==> [1/5] Frontend: install + build (as $APP_USER)"
as_app "$REPO" "npm ci --no-audit --no-fund && npm run build"

echo "==> [2/5] API: install + build"
as_app "$REPO/server" "npm ci --no-audit --no-fund && npm run build"

echo "==> [3/5] Database migrations"
as_app "$REPO/server" "npm run db:migrate"

echo "==> [4/5] Publish site to $WEB_ROOT"
mkdir -p "$WEB_ROOT"
rsync -a --delete --chmod=D755,F644 "$REPO/dist/" "$WEB_ROOT/"

echo "==> [5/5] Restart API ($SERVICE)"
systemctl restart "$SERVICE"
for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${API_PORT}/api/health" >/dev/null 2>&1; then
    echo "    API is up."
    break
  fi
  sleep 0.5
  if [[ $i -eq 20 ]]; then
    echo "    API did not answer. Check: journalctl -u $SERVICE -n 50 --no-pager" >&2
    exit 1
  fi
done

# Caddy only needs a reload when the Caddyfile changed: RELOAD_CADDY=1 sudo -E ./deploy.sh
if [[ "${RELOAD_CADDY:-0}" == "1" ]]; then
  echo "==> Validating and reloading Caddy"
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
  systemctl reload caddy
fi

echo "Done. https://paisa.celaris.cloud"
