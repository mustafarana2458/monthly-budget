// "Load demo data": a realistic six months of activity ending today, covering every screen.
// Everything is generated relative to today so the demo always looks current, and the registers
// (installments paid, loan repayments, committee months) are derived from the generated
// transactions so every screen agrees with every other.

import { addMonths, daysInMonth, parseISODate, toISODate, todayISO } from './dates'
import { createInitialData, emergencyGoal } from './defaults'
import { uid } from './id'
import { committeeDefaultEnd } from './calc'
import type { AppData, Committee, InsurancePolicy, Installment, Investment, Loan, PaymentMethod, RecurringItem, SavingsGoal, Transaction, TxType } from './types'

/** Small deterministic PRNG so the demo looks the same every time it is loaded on a given day. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const MONTHS_BACK = 5 // five full months + the current one

const LIMITS: Record<string, number> = {
  rent: 38000,
  groceries: 22000,
  utilities: 14000,
  household: 5000,
  transport: 3000,
  fuel: 9000,
  health: 3000,
  mobile: 3500,
  'eating-out': 9000,
  shopping: 10000,
  entertainment: 4000,
  family: 6000,
  other: 3000,
  gym: 4000,
  insurance: 5000,
}

export function buildDemoData(current: AppData): AppData {
  const base = createInitialData()
  const today = todayISO()
  const now = parseISODate(today)
  const thisMonthStart = toISODate(new Date(now.getFullYear(), now.getMonth(), 1))
  const rand = rng(Number(today.split('-').join('')))
  const between = (lo: number, hi: number, step = 50) => Math.round((lo + rand() * (hi - lo)) / step) * step

  /** Date for day `d` of the month `offset` months from now (clamped to the month length). */
  const dayOf = (offset: number, d: number) => {
    const start = parseISODate(addMonths(thisMonthStart, offset))
    const day = Math.min(d, daysInMonth(start.getFullYear(), start.getMonth()))
    return toISODate(new Date(start.getFullYear(), start.getMonth(), day))
  }

  const txs: Transaction[] = []
  const add = (date: string, type: TxType, categoryId: string | null, amount: number, method: PaymentMethod, note: string) => {
    if (date > today || amount <= 0) return
    txs.push({ id: uid(), date, type, categoryId, amount, method, note, createdAt: `${date}T12:00:00.000Z` })
  }

  // Registers created up front; their progress is filled in from the transactions below.
  const phone: Installment = { id: uid(), item: 'Smartphone', totalAmount: 120000, downPayment: 20000, count: 12, paid: 0, startDate: dayOf(-MONTHS_BACK, 5), reminder: 1 }
  const fridge: Installment = { id: uid(), item: 'Refrigerator', totalAmount: 90000, downPayment: 15000, count: 6, paid: 0, startDate: dayOf(-2, 14), reminder: 3 }
  const committee = (c: Omit<Committee, 'endDate'>): Committee => ({ ...c, endDate: committeeDefaultEnd(c) })
  const office = committee({ id: uid(), name: 'Office committee', monthlyContribution: 10000, members: 10, startDate: dayOf(-MONTHS_BACK, 1), dueDay: 2, myTurnMonth: MONTHS_BACK + 1, paidMonths: 0, potReceivedDate: null, reminder: 1 })
  const family = committee({ id: uid(), name: 'Family BC', monthlyContribution: 5000, members: 8, startDate: dayOf(-3, 1), dueDay: 3, myTurnMonth: 8, paidMonths: 0, potReceivedDate: null, reminder: null })
  const lent: Loan = { id: uid(), party: 'Bilal (cousin)', direction: 'given', date: dayOf(-4, 15), principal: 50000, repaid: 0, monthlyPayment: 10000, nextDueDate: null, status: 'active', cashMoved: true }
  const borrowed: Loan = { id: uid(), party: 'Hamza (brother)', direction: 'taken', date: dayOf(-3, 10), principal: 100000, repaid: 0, monthlyPayment: 8000, nextDueDate: null, status: 'active', cashMoved: true, reminder: 7 }
  let fundInvested = 0

  for (let off = -MONTHS_BACK; off <= 0; off++) {
    const d = (n: number) => dayOf(off, n)
    const calMonth = parseISODate(d(1)).getMonth() // 0–11, for seasonal bills
    const summer = calMonth >= 4 && calMonth <= 8
    const isCurrent = off === 0

    // Income
    add(d(1), 'income', 'salary', 200000, 'Bank', 'Salary')
    if (off === -4) add(d(20), 'income', 'freelance', 35000, 'Bank', 'Logo design project')
    if (off === -1) add(d(22), 'income', 'freelance', 42000, 'Bank', 'Website for a client')

    // Fixed bills
    add(d(1), 'expense', 'rent', 38000, 'Bank', 'House rent')
    add(d(12), 'expense', 'utilities', summer ? between(14500, 19000) : between(6000, 8500), 'JazzCash', 'Electricity bill')
    add(d(14), 'expense', 'utilities', summer ? between(900, 1500) : between(2500, 4200), 'JazzCash', 'Gas bill')
    add(d(8), 'expense', 'mobile', 1000, 'Easypaisa', 'Mobile package')
    add(d(15), 'expense', 'mobile', 2500, 'Bank', 'Home internet')
    add(d(7), 'expense', 'gym', 3500, 'Card', 'Gym membership')
    add(d(10), 'expense', 'insurance', 4500, 'Bank', 'Premium: Family health plan (Crescent Takaful)')
    if (off % 2 === 0) add(d(between(8, 24, 1)), 'expense', 'gym', between(600, 1400), 'Cash', 'Protein & supplements')
    add(d(18), 'expense', 'entertainment', 1100, 'Card', 'Netflix')

    // Day-to-day spending
    for (const day of [3, 9, 16, 22, 28]) add(d(day), 'expense', 'groceries', between(3200, 6200), day === 3 ? 'Card' : 'Cash', ['Monthly grocery run', 'Vegetables & fruit', 'Grocery top-up', 'Meat & dairy', 'Grocery top-up'][[3, 9, 16, 22, 28].indexOf(day)])
    for (const day of [4, 12, 20, 27]) add(d(day), 'expense', 'fuel', between(2000, 2600), 'Cash', 'Petrol')
    add(d(between(5, 25, 1)), 'expense', 'household', between(1500, 2800), 'Cash', 'Cleaning supplies')
    add(d(between(5, 25, 1)), 'expense', 'household', between(800, 1800), 'Cash', 'Kitchen items')
    add(d(between(2, 26, 1)), 'expense', 'transport', between(600, 1400), 'Easypaisa', 'Careem rides')
    if (off % 2 === 0) add(d(between(3, 25, 1)), 'expense', 'health', between(1200, 3200), 'Cash', 'Pharmacy')
    add(d(between(5, 26, 1)), 'expense', 'family', between(2500, 5500), 'Cash', 'Gift for a family dinner')
    add(d(between(5, 26, 1)), 'expense', 'other', between(500, 1800), 'Cash', 'Misc')
    add(d(between(6, 26, 1)), 'expense', 'entertainment', between(1500, 2600), 'Card', 'Cinema')
    if (off === -3) add(d(11), 'expense', 'shopping', 16500, 'Card', 'Eid clothes & shoes') // one month over the shopping limit
    else {
      add(d(between(4, 14, 1)), 'expense', 'shopping', between(2500, 5000), 'Card', 'Clothes')
      add(d(between(15, 27, 1)), 'expense', 'shopping', between(1200, 3500), 'Card', 'Online order')
    }
    if (!isCurrent) {
      for (let i = 0; i < 6; i++) add(d(between(2, 28, 1)), 'expense', 'eating-out', between(800, 2200), i % 2 ? 'Card' : 'Cash', ['Biryani takeaway', 'Dinner with friends', 'Pizza night', 'Chai & paratha', 'Burger', 'Family lunch'][i])
    }

    // Savings: emergency fund + committees (contributions are savings; the pot comes back)
    add(d(2), 'saving', null, 15000, 'Bank', 'Goal: Emergency Fund')
    if (d(2) <= today) {
      add(d(2), 'saving', null, office.monthlyContribution, 'Cash', `Committee: ${office.name} (${office.paidMonths + 1}/${office.members})`)
      office.paidMonths++
    }
    if (off >= -3 && d(3) <= today) {
      add(d(3), 'saving', null, family.monthlyContribution, 'Cash', `Committee: ${family.name} (${family.paidMonths + 1}/${family.members})`)
      family.paidMonths++
    }

    // Investments: a monthly mutual fund top-up, and one stock purchase
    if (d(6) <= today) {
      add(d(6), 'investment', null, 15000, 'Bank', 'Bought Islamic Income Fund')
      fundInvested += 15000
    }
    if (off === -3) add(d(21), 'investment', null, 63450, 'Bank', 'Bought MEBL')

    // Debt payments: installments and the loan from my brother
    if (d(5) <= today) {
      add(d(5), 'debt', null, 8333.33, 'Bank', `Installment: ${phone.item} (${phone.paid + 1}/${phone.count})`)
      phone.paid++
    }
    if (off >= -2 && d(14) <= today) {
      add(d(14), 'debt', null, 12500, 'Bank', `Installment: ${fridge.item} (${fridge.paid + 1}/${fridge.count})`)
      fridge.paid++
    }
    if (off >= -2 && d(17) <= today) {
      add(d(17), 'debt', null, borrowed.monthlyPayment, 'Bank', `Loan repayment to ${borrowed.party}`)
      borrowed.repaid += borrowed.monthlyPayment
    }
    // Repayments from my cousin
    if (off >= -2 && d(15) <= today) {
      add(d(15), 'income', 'other-income', lent.monthlyPayment, 'JazzCash', `Loan repayment from ${lent.party}`)
      lent.repaid += lent.monthlyPayment
    }
  }

  // This month: Eating Out close to its limit (shows a smart alert), and something logged every
  // day for the last week so the streak counter shows up.
  const dayNum = now.getDate()
  const meals = ['Biryani takeaway', 'Dinner with friends', 'Pizza night', 'Burger', 'Family lunch']
  const shares = [0.24, 0.22, 0.2, 0.18, 0.16]
  shares.forEach((share, i) => {
    const day = Math.max(1, Math.round(((i + 1) * dayNum) / shares.length))
    add(dayOf(0, day), 'expense', 'eating-out', Math.round((8300 * share) / 10) * 10, i % 2 ? 'Card' : 'Cash', meals[i])
  })
  for (let back = 0; back < 7; back++) {
    const date = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back))
    add(date, 'expense', back % 2 ? 'transport' : 'groceries', back % 2 ? 300 : 350, 'Cash', back % 2 ? 'Rickshaw' : 'Milk & bread')
  }

  // Next due dates follow from what was paid.
  const nextLoanDue = (l: Loan, day: number) => {
    let due = dayOf(-2, day)
    while (due <= today) due = addMonths(due, 1)
    return l.repaid >= l.principal ? null : due
  }
  lent.nextDueDate = nextLoanDue(lent, 15)
  borrowed.nextDueDate = nextLoanDue(borrowed, 17)

  const in_ = (days: number) => toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days))
  const recurring: RecurringItem[] = [
    { id: uid(), name: 'Salary', type: 'income', categoryId: 'salary', amount: 200000, frequency: 'monthly', nextDueDate: dayOf(1, 1), method: 'Bank' },
    { id: uid(), name: 'House rent', type: 'expense', categoryId: 'rent', amount: 38000, frequency: 'monthly', nextDueDate: dayOf(1, 1), method: 'Bank', reminder: 1 },
    { id: uid(), name: 'Electricity bill', type: 'expense', categoryId: 'utilities', amount: 8000, frequency: 'monthly', nextDueDate: in_(2), method: 'JazzCash', reminder: 3 },
    { id: uid(), name: 'Home internet', type: 'expense', categoryId: 'mobile', amount: 2500, frequency: 'monthly', nextDueDate: in_(4), method: 'Bank', reminder: 1 },
    { id: uid(), name: 'Netflix', type: 'expense', categoryId: 'entertainment', amount: 1100, frequency: 'monthly', nextDueDate: in_(6), method: 'Card' },
    { id: uid(), name: 'Emergency fund transfer', type: 'saving', categoryId: null, amount: 15000, frequency: 'monthly', nextDueDate: dayOf(1, 2), method: 'Bank' },
  ]

  const goals: SavingsGoal[] = [
    { ...emergencyGoal(600000), saved: 210000 },
    { id: uid(), name: 'Umrah', target: 650000, saved: 145000, deadline: dayOf(10, 1), emoji: '🕋' },
    { id: uid(), name: 'New laptop', target: 250000, saved: 238000, deadline: dayOf(2, 1), emoji: '💻' },
    { id: uid(), name: 'Wedding gift for sister', target: 80000, saved: 30000, deadline: dayOf(5, 1), emoji: '🎁' },
  ]

  let healthDue = dayOf(-1, 10)
  while (healthDue <= today) healthDue = addMonths(healthDue, 1)
  const insurance: InsurancePolicy[] = [
    { id: uid(), name: 'Family health plan', insurer: 'Crescent Takaful', policyNumber: 'CT-HL-58213', type: 'Takaful', coverage: 1000000, premium: 4500, frequency: 'monthly', startDate: dayOf(-14, 10), nextDueDate: healthDue, nominee: 'Spouse', status: 'active', notes: 'Covers 4 family members. Hospital panel list in the email from the agent.', reminder: 3 },
    { id: uid(), name: 'Car insurance', insurer: 'Metro General', policyNumber: 'MG-AUTO-2291-884', type: 'Car', coverage: 2800000, premium: 36000, frequency: 'yearly', startDate: dayOf(-9, 1), nextDueDate: in_(80), nominee: '', status: 'active', notes: 'Comprehensive cover, tracker included.', reminder: 7 },
    { id: uid(), name: 'Term life cover', insurer: 'Indus Life', policyNumber: 'IL-TL-100457', type: 'Life', coverage: 5000000, premium: 60000, frequency: 'yearly', startDate: dayOf(-20, 15), nextDueDate: dayOf(4, 15), nominee: 'Zainab (sister)', status: 'active', notes: '', reminder: 7 },
    { id: uid(), name: 'Old motorbike cover', insurer: 'Metro General', policyNumber: 'MG-BK-7710', type: 'Car', coverage: 150000, premium: 6000, frequency: 'yearly', startDate: dayOf(-30, 1), nextDueDate: null, nominee: '', status: 'lapsed', notes: 'Bike sold, not renewed.', reminder: null },
  ]

  const fundUnits = Math.round((fundInvested / 56.25) * 100) / 100
  const investments: Investment[] = [
    { id: uid(), type: 'Mutual Fund', name: 'Islamic Income Fund', units: fundUnits, buyPrice: 56.25, fees: 0, currentPrice: 58.4 },
    { id: uid(), type: 'Stocks', name: 'MEBL', units: 300, buyPrice: 210, fees: 450, currentPrice: 268 },
    { id: uid(), type: 'Stocks', name: 'OGDC', units: 500, buyPrice: 182, fees: 600, currentPrice: 171.5 },
    { id: uid(), type: 'Gold', name: '24K gold (grams)', units: 10, buyPrice: 23500, fees: 0, currentPrice: 25800 },
  ]

  return {
    ...base,
    settings: {
      ...base.settings,
      name: current.settings.name || 'Ayesha',
      currency: 'PKR',
      openingBalance: 85000,
      monthlySalary: 200000,
      salaryDay: 1,
      emergencyFundTarget: 600000,
      theme: current.settings.theme,
      onboarded: true,
      createdAt: `${dayOf(-MONTHS_BACK, 1)}T09:00:00.000Z`,
    },
    categories: base.categories.map((c) => (c.kind === 'expense' ? { ...c, monthlyLimit: LIMITS[c.id] ?? 0 } : c)),
    transactions: txs.sort((a, b) => a.date.localeCompare(b.date)),
    recurring,
    goals,
    investments,
    loans: [lent, borrowed],
    installments: [phone, fridge],
    committees: [office, family],
    insurance,
    meta: { lastMethod: 'Cash' },
  }
}
