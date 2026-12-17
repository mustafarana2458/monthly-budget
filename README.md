# Paisa — Personal Monthly Budget

Plan → Track → Compare. A budget app (React + Vite + TypeScript + Tailwind) with accounts and cloud sync (Node + Fastify + Better Auth + Drizzle + Postgres in `server/`). Each device keeps a local copy, so it works offline and syncs in the background. Installable as an app on Android and iPhone.

## Run

```bash
npm install
npm run dev        # http://localhost:5173 (also shown on your LAN IP for phone testing); /api is proxied to 127.0.0.1:4100
npm run build      # type-check + production build into dist/ (includes the service worker)
npm run preview    # serve the production build
```

The service worker only runs in the production build (`npm run build` + `npm run preview`, or the deployed site), not in `npm run dev`.

Login is required, so the API must be running too: see "Local development" in [`deploy/README.md`](deploy/README.md).

## Deploy

Production runs on our Ubuntu server at https://paisa.celaris.cloud (Caddy + systemd + a Postgres container just for Paisa). Step-by-step commands: [`deploy/README.md`](deploy/README.md). After the first setup, every update is `git pull` + `sudo ./deploy/deploy.sh`.

## Install as an app

- **Android (Chrome):** Settings → *Install Paisa* → **Install app**, or the browser menu ⋮ → *Install app*.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**. Settings shows these steps on iOS.
- When a new version is deployed, the app shows a *"A new version of Paisa is ready"* banner; tap **Reload**.

Installing needs HTTPS, so test it on the deployed site (localhost also works on a computer).

## Security note

The app lock hides Paisa's screens (PIN, fingerprint / Face ID, blur in the app switcher). The local copy in browser storage is not encrypted, so the phone's own screen lock still matters. Logging out removes the account's data from the device. On the server every sync query is scoped to the signed-in user's id; sessions are httpOnly, Secure cookies; auth routes are rate-limited.

## Structure

- `src/lib/types.ts`: data model
- `src/lib/storage.ts`: the only module touching localStorage (versioned, migrations, backup/restore)
- `src/lib/defaults.ts`: default buckets, categories, presets
- `src/lib/calc.ts`: auto-calculated fields (investments, loans, installments, committees, net worth)
- `src/lib/month.ts`, `src/lib/plan.ts`: dashboard and plan-vs-actual calculations
- `src/lib/reports.ts`: yearly report (monthly plan, category year)
- `src/lib/exportXlsx.ts`: Excel export (loaded on demand)
- `src/lib/demo.ts`: demo data generator
- `src/lib/monthEnd.ts`, `src/lib/shareImage.ts`: month-end summary, celebration and share image
- `src/store/AppStore.tsx`: app state + actions
- `src/components/QuickAdd.tsx`: the + button sheet (add/edit transactions)
- `src/pwa/`: install helper and update prompt
- `src/lock/`: app lock (PBKDF2 PIN hash, WebAuthn fingerprint / Face ID, lock screen). Lock settings live under their own storage key and are not part of backups
- `src/reminders/`: reminder model, `.ics` calendar export and delivery channels (browser notifications today; add a server push channel by implementing `ReminderChannel`)
- `src/account/`: API client, auth state (cached for offline use), login / sign-up / reset screens, Settings → Account
- `src/sync/`: sync engine (per-record fingerprints, pull since cursor, push dirty records, last write wins), first-login upload prompt, status pill
- `src/appearance/`: accent palette, ready-made themes, font size, corners, reduce motion (CSS variables on `<html>`)
- `server/`: API (Fastify, Better Auth, Drizzle, Nodemailer). `src/emails/templates/` holds the editable email texts; `npm run email:preview` renders them
- `deploy/`: server setup guide, systemd unit, Caddyfile block, `deploy.sh`
- `src/screens/`: Onboarding, Home, Transactions, Budget, Goals & Wealth, Reports, Settings (each lazy-loaded)
- `public/`: icons (`pwa-*.png`, `maskable-512x512.png`, `apple-touch-icon.png`, favicons)
