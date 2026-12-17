// Subscription groundwork. Payments (Safepay / PayFast) come later; for now we only
// store the plan and trial end date and report them. Nothing is locked.
//
// Later: add a `subscriptions` table (user_id, provider, provider_ref, status,
// current_period_end), a POST /api/billing/checkout route that creates a hosted checkout
// with the provider, and a POST /api/billing/webhook route that verifies the provider's
// signature and updates user.plan. Gate features with hasAccess() below.

export type Plan = 'trial' | 'free' | 'pro'

export function billingSummary(user: { plan?: string | null; trialEndsAt?: Date | string | null }) {
  const plan = (user.plan ?? 'trial') as Plan
  const ends = user.trialEndsAt ? new Date(user.trialEndsAt) : null
  const trialDaysLeft = ends ? Math.max(0, Math.ceil((ends.getTime() - Date.now()) / 86_400_000)) : 0
  return { plan, trialEndsAt: ends?.toISOString() ?? null, trialDaysLeft }
}

/** Not enforced anywhere yet. */
export function hasAccess(user: Parameters<typeof billingSummary>[0]) {
  const s = billingSummary(user)
  return s.plan === 'pro' || (s.plan === 'trial' && s.trialDaysLeft > 0)
}
