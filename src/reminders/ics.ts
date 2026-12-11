// "Add to Calendar": an iCalendar (.ics) file per reminder. The phone's calendar then repeats the
// event and fires the alarm on its own, even when Paisa is closed.

import { formatMoney } from '../lib/currency'
import { downloadBlob } from '../lib/download'
import type { Reminder } from './model'

const ALARM_HOUR = 9 // alarm time on the reminder day, local time

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** Fold lines longer than 75 octets (RFC 5545 §3.1). */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const parts: string[] = []
  let cur = ''
  let curLen = 0
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length
    if (curLen + n > (parts.length ? 74 : 75)) {
      parts.push(cur)
      cur = ''
      curLen = 0
    }
    cur += ch
    curLen += n
  }
  parts.push(cur)
  return parts.join('\r\n ')
}

const ymd = (iso: string) => iso.replaceAll('-', '')
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** RRULE for the reminder's schedule. Days 29–31 use the month's last valid day in short months. */
export function rrule(r: Reminder): string | null {
  if (!r.repeat || r.repeat.count === 1) return null
  const parts = [`FREQ=${r.repeat.freq}`]
  if (r.repeat.interval > 1) parts.push(`INTERVAL=${r.repeat.interval}`)
  const day = Number(r.dueDate.slice(8, 10))
  if (r.repeat.freq === 'MONTHLY' && day > 28) {
    parts.push(`BYMONTHDAY=${Array.from({ length: day - 27 }, (_, i) => 28 + i).join(',')}`, 'BYSETPOS=-1')
  }
  if (r.repeat.count) parts.push(`COUNT=${r.repeat.count}`)
  return `RRULE:${parts.join(';')}`
}

/** Alarm trigger relative to the all-day event's start (midnight): `offset` days before, at 9 AM. */
export function alarmTrigger(offsetDays: number): string {
  const hours = offsetDays * 24 - ALARM_HOUR
  return hours <= 0 ? `TRIGGER:PT${-hours}H` : `TRIGGER:-PT${hours}H`
}

export function buildIcs(r: Reminder, currency: string, now = new Date()): string {
  const end = new Date(Number(r.dueDate.slice(0, 4)), Number(r.dueDate.slice(5, 7)) - 1, Number(r.dueDate.slice(8, 10)) + 1)
  const endIso = `${end.getFullYear()}${String(end.getMonth() + 1).padStart(2, '0')}${String(end.getDate()).padStart(2, '0')}`
  const amount = formatMoney(r.amount, currency)
  const verb = r.direction === 'in' ? 'Expect' : 'Pay'
  const description = [`${verb} ${amount}`, r.detail, r.repeat ? `Repeats: ${r.repeat.label}` : '', 'Added from Paisa'].filter(Boolean).join('\n')
  const rule = rrule(r)

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Paisa//Budget reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${r.seriesId}@paisa.app`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART;VALUE=DATE:${ymd(r.dueDate)}`,
    `DTEND;VALUE=DATE:${endIso}`,
    ...(rule ? [rule] : []),
    `SUMMARY:${esc(`${r.emoji} ${r.title} · ${amount}`)}`,
    `DESCRIPTION:${esc(description)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(`${r.title}: ${verb.toLowerCase()} ${amount}`)}`,
    alarmTrigger(r.offset),
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function downloadIcs(r: Reminder, currency: string) {
  const slug = r.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'reminder'
  downloadBlob(new Blob([buildIcs(r, currency)], { type: 'text/calendar;charset=utf-8' }), `paisa-${slug}.ics`)
}
