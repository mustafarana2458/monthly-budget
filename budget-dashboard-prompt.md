# Build: "Paisa" — Personal Monthly Budget Dashboard (Web App / PWA)

You are building a personal finance web app that replaces an Excel "Personal Finance Planner". The goal: tracking money should feel **fun, fast and satisfying** — not like filling a spreadsheet. Build it in phases (listed at the end) and **stop after each phase** so I can test before you continue.

## Tech stack
- React + Vite + TypeScript
- Tailwind CSS
- Recharts for charts
- Framer Motion for small animations (number count-ups, progress bars filling, card transitions)
- lucide-react for icons
- SheetJS (`xlsx`) for Excel export
- **Data storage: browser only (localStorage)** — no backend, no login. Wrap all storage reads/writes in a single `storage.ts` module with try/catch, and keep a `version` field in the saved data for future migrations.
- PWA: installable on phone (manifest + service worker via `vite-plugin-pwa`), works offline
- Deployable to Netlify as a static site

## General rules
- All UI text in English
- Currency: PKR by default (format like `Rs 1,25,000` style with thousands separators; make currency configurable in Settings)
- Mobile-first design, but must also look great on desktop (sidebar on desktop, bottom nav on mobile)
- Dark mode + light mode toggle
- Every money number animates when it changes
- No placeholder/lorem data in the final app — but add a "Load demo data" button in Settings so the app can be shown off
- Do not add any AI / Claude attribution anywhere (no "Co-Authored-By" lines in commits, no "built with AI" text in the UI). Commits should be authored by Mustafa Rana only.

## Core concept (same as the Excel planner)
**Plan → Track → Compare.**
1. User plans where the salary goes (budget)
2. User logs actual income/expenses (transactions)
3. App shows the difference (variance) and whether they are on track

## Data model
- **Settings**: name, currency, opening cash balance, monthly salary, salary day (e.g. 1st), emergency fund target, theme
- **Salary Split Plan**: buckets with % of salary — default: Needs 50%, Wants 20%, Savings 15%, Investment 10%, Debt 5% (user can edit; must total 100%, show a live warning if not)
- **Categories**: each belongs to a bucket, has an emoji/icon, color, and monthly limit. Defaults: Household, Groceries, Utilities, Rent, Transport, Fuel, Education, Health, Mobile/Internet, Eating Out, Shopping, Entertainment, Family/Gifts, Insurance, Other
- **Transactions**: id, date, type (Income / Expense / Saving / Investment / Debt Payment), category, amount, payment method (Cash / Bank / JazzCash / Easypaisa / Card), note
- **Recurring Items**: name, type, category, amount, frequency (Monthly / Quarterly / Half-yearly / Yearly), next due date — with a "Mark paid" button that creates the transaction and moves the due date forward
- **Savings Goals**: name, target, saved so far, deadline, emoji (Emergency Fund is a built-in goal linked to the settings target)
- **Investments**: type (Stocks / Mutual Fund / ETF / Gold / Bonds / Other), name/symbol, units, buy price, fees, current price → auto total cost, current value, gain/loss, return %
- **Loans**: person/institution, direction (Given / Taken), date, principal, amount repaid, monthly payment, next due date, status → auto outstanding balance
- **Installments**: item, total amount, down payment, number of installments, paid installments → auto installment amount, balance, next due
- **Committees (BC)**: name, monthly contribution, members/months, start date, my turn month, paid months → auto total pot, amount paid, remaining, and a highlight when it's "my turn" month

## Screens

### 1. Onboarding (first launch only)
A 3-step friendly wizard: (1) name + currency, (2) monthly salary + opening balance, (3) choose a salary split preset (50/30/20, 60/20/20, or Custom) with a live donut preview. Ends with a confetti animation.

### 2. Home / Dashboard (the hero screen)
- Greeting + current month selector (swipe or arrows between months)
- **Big "Left to spend this month" number** with a progress ring (green → yellow → red as budget is used)
- "Safe to spend per day" = remaining budget ÷ days left in month
- 4 stat cards: Income, Spent, Saved + Invested, Net Worth (cash + investments + assets + loans given − loans taken − installment balances)
- Donut chart: spending by category (tap a slice to filter transactions)
- Bar list: each category's spent vs limit with colored progress bars
- Line/area chart: daily spending this month vs ideal pace line
- Upcoming bills/installments/committee payments in the next 7 days
- Smart alerts strip, e.g. "Eating Out is at 92% of its limit", "Electricity bill due in 2 days", "You're Rs 4,200 under budget — nice!"

### 3. Quick Add (the most important interaction — must be super fast)
- Floating "+" button on every screen
- Opens a bottom sheet: big number keypad for amount → tap a category chip (emoji grid) → optional note → Save
- Defaults: type = Expense, date = today, method = last used
- Type switcher at the top (Expense / Income / Saving / Investment / Debt)
- After saving: small success animation + the dashboard numbers animate to new values
- Target: logging an expense takes under 5 seconds

### 4. Transactions
- List grouped by day with daily totals
- Search, filter by type/category/method/month
- Swipe (mobile) or hover actions (desktop) to edit/delete, with undo toast

### 5. Budget Plan
- Salary split editor (sliders per bucket, live donut, amounts shown in PKR)
- Category limits per month (with "copy last month's limits" button)
- Plan vs Actual table for the selected month: Budget, Actual, Variance, Status (On track / Warning / Over)

### 6. Goals & Wealth
Tabs: Savings Goals | Investments | Loans | Installments | Committees
- Goals as cards with progress bars and "Add money" button
- Investments table with total portfolio value + gain/loss
- Each other tab as clean cards with the auto-calculated fields above

### 7. Reports (yearly view)
- 12-month cash flow chart: planned net vs actual net
- Monthly table: Income, Expense, Savings, Investment, Debt, Net Cash Flow, Variance vs Plan, Closing Cash, Net Worth (same logic as the Excel "Monthly Plan": closing cash = previous closing cash + this month's net; first month starts from opening balance)
- Category annual budget vs actual

### 8. Settings
- Edit profile, currency, salary, emergency fund target, theme
- Manage categories (add/edit/delete, emoji, color, bucket)
- **Export to Excel** (.xlsx with sheets: Transactions, Monthly Plan, Category Budget, Investments, Loans, Installments, Committees, Goals)
- **Backup / Restore** as JSON file
- Load demo data / Reset all data (with confirmation)

## Fun / delight details
- Streak counter: "You've logged expenses 6 days in a row 🔥"
- Confetti when a savings goal hits 100% or a month ends under budget
- Month-end summary card: "December: you saved 18% of your income" (shareable as an image)
- Smooth transitions between screens, skeleton loaders, nice empty states with a hint ("No expenses yet — tap + to add your first one")

## Design direction
Clean, modern fintech look (think a polished banking app): rounded cards, soft shadows, one strong accent color (emerald green) with category colors for charts, generous spacing, large readable numbers, Inter or similar font.

## Build phases — stop after each one for my review
1. **Phase 1:** Project setup, storage layer, data model, onboarding, Settings basics
2. **Phase 2:** Quick Add + Transactions screen
3. **Phase 3:** Dashboard with charts, alerts, safe-to-spend
4. **Phase 4:** Budget Plan (salary split + category limits + plan vs actual)
5. **Phase 5:** Goals & Wealth tabs (goals, investments, loans, installments, committees) + recurring items
6. **Phase 6:** Reports, Excel export, backup/restore, demo data
7. **Phase 7:** PWA setup, polish, animations, dark mode check, Netlify deploy config

At the end of each phase, tell me what to test and how to run it (`npm run dev`).
