# Paisa — Personal Monthly Budget

Plan → Track → Compare. A browser-only budget app (React + Vite + TypeScript + Tailwind). Data is stored in `localStorage` only: no backend, no login. Installable as an app on Android and iPhone, and works offline.

## Run

```bash
npm install
npm run dev        # http://localhost:5173 (also shown on your LAN IP for phone testing)
npm run build      # type-check + production build into dist/ (includes the service worker)
npm run preview    # serve the production build
```

The service worker only runs in the production build (`npm run build` + `npm run preview`, or the deployed site), not in `npm run dev`.

## Deploy (Vercel)

Import the GitHub repo in Vercel. `vercel.json` already sets the Vite build (`npm run build` → `dist/`), rewrites every route to `index.html` so refreshing any page works, and sets cache headers (hashed assets cached for a year; `sw.js`, the manifest and `index.html` always revalidated so updates arrive).

## Install as an app

- **Android (Chrome):** Settings → *Install Paisa* → **Install app**, or the browser menu ⋮ → *Install app*.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**. Settings shows these steps on iOS.
- When a new version is deployed, the app shows a *"A new version of Paisa is ready"* banner; tap **Reload**.

Installing needs HTTPS, so test it on the deployed site (localhost also works on a computer).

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
- `src/screens/`: Onboarding, Home, Transactions, Budget, Goals & Wealth, Reports, Settings (each lazy-loaded)
- `public/`: icons (`pwa-*.png`, `maskable-512x512.png`, `apple-touch-icon.png`, favicons)
