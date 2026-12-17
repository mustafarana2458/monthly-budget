# Web Push (prepared, not built)

The `push_subscriptions` table already exists (see `src/db/schema.ts`).

To finish:
1. `npm i web-push`, generate VAPID keys (`npx web-push generate-vapid-keys`) and add
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:you@…` to `.env`.
2. Routes: `POST /api/push/subscribe` and `DELETE /api/push/subscribe` (scoped to the session user).
3. A scheduler (setInterval every 15 min, or a systemd timer) that reads each user's synced
   `recurring`, `loans`, `installments`, `committees` and `insurance` records, works out what is due
   (same rules as `src/reminders/model.ts` in the app) and sends a push.
4. In the app: subscribe with `registration.pushManager.subscribe({ applicationServerKey })`; the
   service worker already opens the app when a notification is tapped (`public/sw-notifications.js`).
