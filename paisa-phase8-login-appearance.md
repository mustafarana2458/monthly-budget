# Phase 8: Accounts, Login, Email, Cloud Sync + Appearance Settings

The app is now live at https://paisa.celaris.cloud (static files served by Caddy from /var/www/paisa on our Ubuntu server). Until now all data lived in the browser (localStorage). Now we add real user accounts with cloud sync, welcome/verification emails, and a full Appearance settings section.

Plan the work first, show me the plan, then build. Stop at the end and tell me exactly what to test and what I must set up on the server myself. Commit and push to main with my authorship only — no Co-Authored-By or any AI attribution.

## Server facts (do not break anything already running)
- Ubuntu server, Node 20 installed, Caddy is the reverse proxy on ports 80/443 (auto HTTPS). Caddyfile: /etc/caddy/Caddyfile
- Already running and must NOT be touched: Celaris (Next.js on port 3000), a self-hosted Supabase (Kong on 8000, Postgres on 5432/6543), n8n (5678), an Ollama endpoint (11434).
- **Do not use the existing Supabase for this app.** It belongs to Celaris; its auth users and email templates are shared, so Paisa signups and emails would mix with Celaris. Paisa gets its own backend and its own database.

## 1. Backend (new)
- Folder `server/` in this repo: Node 20 + TypeScript, Fastify (or Hono), Drizzle ORM.
- Database: a **separate PostgreSQL 16 container just for Paisa**, via a `server/docker-compose.yml`, bound to 127.0.0.1 only on a free port (e.g. 5440), with a named volume. Never expose it publicly.
- API runs on 127.0.0.1:4100 under pm2 or a systemd service (provide the unit file). Caddy will route `paisa.celaris.cloud/api/*` to it — give me the exact Caddyfile block to replace the current one, keeping the static file serving and SPA fallback for everything else.
- All secrets in `server/.env` (gitignored) with a committed `server/.env.example`.
- Security: helmet-style headers, CORS locked to https://paisa.celaris.cloud, rate limiting on auth routes, input validation (zod), passwords hashed with argon2 (or use Better Auth which handles this).

## 2. Login & accounts
- Use **Better Auth** (or an equally solid library) — no hand-rolled crypto.
- Sign up with name, email, password. Email verification required before the account is fully active.
- Log in, log out, "Forgot password" → reset link by email, change password and change name in Settings, delete account (deletes all their data).
- "Continue with Google" — build it so it works once I add Google OAuth keys to .env; hide the button if keys are missing.
- Sessions via secure httpOnly cookies.
- Nice login / signup / forgot-password screens in the same design style as the app (animated, dark/light aware, mobile-first).

## 3. Emails (HTML)
- Send through any SMTP provider configured in .env (host, port, user, pass, from name, from address) using Nodemailer. Must work with Brevo, Resend SMTP or a Gmail app password.
- Beautiful, responsive HTML email templates (with plain-text fallback), in the app's brand style (emerald accent, logo, rounded card, big button):
  1. **Verify your email** (sent on signup)
  2. **Welcome to Paisa** (sent after verification — short intro of the main features + "Open Paisa" button)
  3. **Reset your password**
  4. **Password changed** (security notice)
- Templates as separate files so I can edit the text easily. Add a script `npm run email:preview` that writes the rendered HTML files to a folder so I can open them in a browser.

## 4. Cloud sync
- Every user's data (settings, categories, transactions, budgets, goals, investments, loans, installments, committees, insurance, recurring items, reminders) is stored in Postgres, scoped by user id. A user can never read another user's data — enforce it in every query.
- Keep the app fast and offline-capable: keep the local copy as a cache, sync changes to the server in the background, and sync again when coming back online. Show a small sync status (Synced / Syncing / Offline).
- Last-write-wins per record using updated_at is fine for now.
- **Existing local data migration:** after a user logs in for the first time on a device that already has local data, ask "Upload the data on this device to your account?" — Upload / Start fresh. Never silently delete local data.
- Backup/Restore and Excel export keep working.
- Store a `trial_ends_at` (signup + 30 days) and `plan` field on the user now — we will build subscriptions and payments later, so just store and show "Free trial: X days left" in Settings. Do not lock anything yet.

## 5. Appearance settings (new section in Settings)
- **Theme:** Light / Dark / System (already exists — move it here).
- **Accent color:** 8–10 preset colors (emerald, blue, violet, pink, orange, red, teal, gold…) plus a custom color picker. The accent drives buttons, rings, active nav, charts highlight, and the + button everywhere. Make sure text on the accent always stays readable (auto-pick white or black text based on contrast).
- **Ready-made themes:** a few full presets (e.g. "Emerald" default, "Ocean", "Sunset", "Midnight" (true black for OLED), "Rose") that set accent + background tint together.
- **Font size:** Small / Default / Large.
- **Corner style:** Rounded / Soft / Sharp.
- **Reduce motion** toggle (turns off big animations and confetti).
- Live preview card while choosing. Saved per user and synced to the account.
- Implement with CSS variables so every screen follows the choice, and check every screen in light and dark mode with each preset.

## 6. Deployment
- Add `deploy/README.md` with exact step-by-step server commands for me: start the Postgres container, install server deps, run migrations, set up .env, start the API service, update the Caddyfile, rebuild the frontend and copy `dist/` to /var/www/paisa, and reload Caddy (always `caddy validate` before reload).
- Add a `deploy/deploy.sh` script that I can run on the server after `git pull` to rebuild and redeploy both frontend and backend.

## 7. Prepare for later (do not build yet, just keep the code ready)
- Web Push notifications for reminders (the server will send them on schedule).
- Subscriptions and payments (likely Safepay or PayFast, since Stripe doesn't support Pakistani merchants).
