// Excel export. Imported on demand (see Reports/Settings) so SheetJS stays out of the main bundle.
// Sheets mirror the original planner: Transactions, Monthly Plan, Category Budget, Investments,
// Loans, Installments, Committees, Insurance, Goals. Numbers stay numbers and dates stay real dates.

import * as XLSX from 'xlsx'
import { committeeCalc, installmentCalc, investmentCalc, loanOutstanding } from './calc'
import { todayISO } from './dates'
import { limitFor } from './month'
import { reportYears, yearReport } from './reports'
import { TX_META } from './txMeta'
import type { AppData } from './types'
import { FREQUENCY_LABEL, FREQUENCY_MONTHS } from './wealth'

type Cell = string | number | null
type Kind = 'text' | 'money' | 'num' | 'pct' | 'date'

interface Col {
  header: string
  kind?: Kind
  width?: number
}

const FORMAT: Partial<Record<Kind, string>> = { money: '#,##0', num: 'General', pct: '0.0%', date: 'yyyy-mm-dd' }

/** A calendar date as an Excel serial day number (no time zone involved), shown via a date format. */
const date = (s: string | null | undefined): number | null => {
  if (!s) return null
  const [y, m, d] = s.split('-').map(Number)
  return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000
}

function sheet(cols: Col[], rows: Cell[][]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet([cols.map((c) => c.header), ...rows])
  ws['!cols'] = cols.map((c) => ({ wch: c.width ?? Math.max(12, c.header.length + 2) }))
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(rows.length, 1), c: cols.length - 1 } }) }
  rows.forEach((row, r) =>
    row.forEach((_, c) => {
      const fmt = FORMAT[cols[c].kind ?? 'text']
      const cell = ws[XLSX.utils.encode_cell({ r: r + 1, c })]
      if (fmt && cell) cell.z = fmt
    }),
  )
  return ws
}

export function buildWorkbook(data: AppData): XLSX.WorkBook {
  const wb = XLSX.utils.book_new()
  const catName = (id: string | null) => data.categories.find((c) => c.id === id)?.name ?? ''
  const bucketName = (id: string) => data.buckets.find((b) => b.id === id)?.name ?? ''

  // Transactions
  const txs = [...data.transactions].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [{ header: 'Date', kind: 'date' }, { header: 'Type' }, { header: 'Category', width: 18 }, { header: 'Amount', kind: 'money' }, { header: 'Method' }, { header: 'Note', width: 36 }],
      txs.map((t) => [date(t.date), TX_META[t.type].label, catName(t.categoryId), t.amount, t.method, t.note]),
    ),
    'Transactions',
  )

  // Monthly Plan (every tracked year)
  const planRows: Cell[][] = []
  for (const year of reportYears(data)) {
    for (const r of yearReport(data, year).rows) {
      const actual = r.tracked && r.status !== 'future'
      const a = (n: number) => (actual ? n : null)
      planRows.push([
        date(`${r.month}-01`),
        r.planIncome, r.planExpense, r.planSavings, r.planInvestment, r.planDebt, r.planNet,
        a(r.income), a(r.expense), a(r.savings), a(r.investment), a(r.debt), a(r.net), a(r.variance),
        actual ? r.closingCash : null,
        actual ? r.netWorth : null,
      ])
    }
  }
  const m = (header: string): Col => ({ header, kind: 'money' })
  const planSheet = sheet(
    [
      { header: 'Month', kind: 'date' },
      m('Income Budget'), m('Expense Budget'), m('Savings Budget'), m('Investment Budget'), m('Debt Payment Budget'), m('Planned Net'),
      m('Actual Income'), m('Actual Expense'), m('Actual Savings'), m('Actual Investment'), m('Actual Debt Payment'),
      m('Net Cash Flow'), m('Variance vs Plan'), m('Closing Cash'), m('Net Worth'),
    ],
    planRows,
  )
  planRows.forEach((_, r) => {
    const cell = planSheet[XLSX.utils.encode_cell({ r: r + 1, c: 0 })]
    if (cell) cell.z = 'mmm yyyy'
  })
  XLSX.utils.book_append_sheet(wb, planSheet, 'Monthly Plan')

  // Category Budget (per year: monthly limits, annual budget, actual, variance)
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const catRows: Cell[][] = []
  const expenseCats = data.categories.filter((c) => c.kind === 'expense')
  for (const year of reportYears(data)) {
    for (const c of expenseCats) {
      const limits = MONTHS.map((_, i) => limitFor(data, c, `${year}-${String(i + 1).padStart(2, '0')}`))
      const budget = limits.reduce((s, n) => s + n, 0)
      const actual = data.transactions.filter((t) => t.type === 'expense' && t.categoryId === c.id && t.date.startsWith(`${year}-`)).reduce((s, t) => s + t.amount, 0)
      catRows.push([year, c.name, bucketName(c.bucketId), ...limits, budget, actual, budget - actual])
    }
  }
  XLSX.utils.book_append_sheet(
    wb,
    sheet([{ header: 'Year', width: 8 }, { header: 'Category', width: 18 }, { header: 'Bucket' }, ...MONTHS.map((h) => m(h)), m('Annual Budget'), m('Actual Expenses'), m('Variance')], catRows),
    'Category Budget',
  )

  // Investments
  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [{ header: 'Type' }, { header: 'Name / Symbol', width: 22 }, { header: 'Units', kind: 'num' }, m('Buy Price'), m('Fees'), m('Total Cost'), m('Current Price'), m('Current Value'), m('Gain / Loss'), { header: 'Return %', kind: 'pct' }],
      data.investments.map((i) => {
        const k = investmentCalc(i)
        return [i.type, i.name, i.units, i.buyPrice, i.fees, k.totalCost, i.currentPrice, k.currentValue, k.gainLoss, k.returnPct / 100]
      }),
    ),
    'Investments',
  )

  // Loans
  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [{ header: 'Person / Institution', width: 22 }, { header: 'Direction' }, { header: 'Loan Date', kind: 'date' }, m('Principal'), m('Amount Repaid'), m('Outstanding Balance'), m('Monthly Payment'), { header: 'Next Due Date', kind: 'date' }, { header: 'Status' }],
      data.loans.map((l) => [l.party, l.direction === 'given' ? 'Given' : 'Taken', date(l.date), l.principal, l.repaid, loanOutstanding(l), l.monthlyPayment, date(l.nextDueDate), l.status === 'closed' ? 'Closed' : 'Active']),
    ),
    'Loans',
  )

  // Installments
  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [{ header: 'Item', width: 22 }, { header: 'Start Date', kind: 'date' }, m('Total Amount'), m('Down Payment'), { header: 'No. of Installments', kind: 'num' }, m('Installment Amount'), { header: 'Paid Installments', kind: 'num' }, m('Paid Amount'), m('Balance'), { header: 'Next Due Date', kind: 'date' }, { header: 'Status' }],
      data.installments.map((i) => {
        const k = installmentCalc(i)
        return [i.item, date(i.startDate), i.totalAmount, i.downPayment, i.count, k.installmentAmount, i.paid, k.installmentAmount * i.paid, k.balance, date(k.nextDue), k.remainingCount > 0 ? 'Active' : 'Completed']
      }),
    ),
    'Installments',
  )

  // Committees
  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        { header: 'Committee Name', width: 22 }, { header: 'Start Date', kind: 'date' }, { header: 'End Date', kind: 'date' }, { header: 'Due Day', kind: 'num' }, m('Monthly Contribution'),
        { header: 'Members / Months', kind: 'num' }, m('Total Pot'), { header: 'Your Turn Month', kind: 'num' }, { header: 'Your Turn Date', kind: 'date' }, { header: 'Paid Months', kind: 'num' },
        { header: 'Remaining Months', kind: 'num' }, m('Amount Paid'), m('Remaining Contributions'), { header: 'Next Payment', kind: 'date' }, { header: 'Pot Received', kind: 'date' }, { header: 'Status' },
      ],
      data.committees.map((c) => {
        const k = committeeCalc(c)
        return [c.name, date(c.startDate), date(k.endDate), c.dueDay, c.monthlyContribution, c.members, k.totalPot, c.myTurnMonth, date(k.myTurnDate), c.paidMonths, k.remainingMonths, k.amountPaid, k.remaining, date(k.nextDue), date(c.potReceivedDate), c.paidMonths >= c.members ? 'Completed' : 'Active']
      }),
    ),
    'Committees',
  )

  // Insurance
  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        { header: 'Policy', width: 24 }, { header: 'Insurer', width: 18 }, { header: 'Policy No.', width: 16 }, { header: 'Type' }, m('Coverage Amount'), m('Premium'), { header: 'Frequency' },
        m('Yearly Premium'), { header: 'Start Date', kind: 'date' }, { header: 'Next Premium / Renewal', kind: 'date' }, { header: 'Nominee', width: 16 }, { header: 'Status' }, { header: 'Notes', width: 36 },
      ],
      data.insurance.map((p) => [
        p.name, p.insurer, p.policyNumber, p.type, p.coverage, p.premium, FREQUENCY_LABEL[p.frequency],
        p.premium * (12 / FREQUENCY_MONTHS[p.frequency]), date(p.startDate), date(p.nextDueDate), p.nominee, p.status[0].toUpperCase() + p.status.slice(1), p.notes,
      ]),
    ),
    'Insurance',
  )

  // Goals
  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [{ header: 'Goal', width: 22 }, m('Target'), m('Saved'), m('Remaining'), { header: 'Progress', kind: 'pct' }, { header: 'Deadline', kind: 'date' }],
      data.goals.map((g) => [`${g.emoji} ${g.name}`, g.target, g.saved, Math.max(0, g.target - g.saved), g.target > 0 ? Math.min(g.saved / g.target, 1) : 0, date(g.deadline)]),
    ),
    'Goals',
  )

  return wb
}

/** Build the workbook and download it. Returns the file name. */
export async function exportToExcel(data: AppData): Promise<string> {
  const name = `Paisa_${todayISO()}.xlsx`
  XLSX.writeFile(buildWorkbook(data), name, { compression: true })
  return name
}
