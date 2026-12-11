# Paisa — Personal Monthly Budget

Plan → Track → Compare. A browser-only budget app (React + Vite + TypeScript + Tailwind). Data is stored in `localStorage` only.

## Run

```bash
npm install
npm run dev        # http://localhost:5173 (also shown on your LAN IP for phone testing)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

## Structure

- `src/lib/types.ts`: data model
- `src/lib/storage.ts`: the only module touching localStorage (versioned, migrations)
- `src/lib/defaults.ts`: default buckets, categories, presets
- `src/lib/calc.ts`: auto-calculated fields (investments, loans, installments, committees, net worth)
- `src/store/AppStore.tsx`: app state + actions
- `src/components/QuickAdd.tsx`: the + button sheet (add/edit transactions)
- `src/lib/month.ts`, `src/lib/plan.ts`: dashboard and plan-vs-actual calculations
- `src/screens/`: Onboarding, Home (dashboard), Transactions, Budget, Settings (more screens arrive in later phases)
