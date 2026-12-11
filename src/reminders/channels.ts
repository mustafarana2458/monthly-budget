// Delivery channels. Each channel decides how a due reminder reaches the user. Today: a browser
// notification when the app opens. Later, a server push channel can implement the same interface
// (e.g. register the reminders with our server) without touching the reminder model or the UI.

import { loadJSON, saveJSON } from '../lib/storage'
import type { Reminder } from './model'
import { reminderWhen } from './model'

export interface ReminderChannel {
  id: string
  /** Can this channel deliver on this device right now (supported and permitted)? */
  available(): boolean
  deliver(reminders: Reminder[]): Promise<void>
}

// ---------- Browser notifications ----------

export const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window

export function notificationPermission(): NotificationPermission | 'unsupported' {
  return notificationsSupported() ? Notification.permission : 'unsupported'
}

/** Must be called from a user gesture (iOS requires it, and it is good manners everywhere). */
export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported'
  return Notification.requestPermission()
}

async function show(title: string, body: string, tag: string) {
  const options: NotificationOptions = { body, tag, icon: '/pwa-192x192.png', badge: '/pwa-192x192.png', data: { url: '/' } }
  // Android Chrome only allows notifications through the service worker.
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
  if (reg) await reg.showNotification(title, options)
  else new Notification(title, options)
}

export const browserNotificationChannel: ReminderChannel = {
  id: 'browser-notification',
  available: () => notificationPermission() === 'granted',
  async deliver(reminders) {
    if (reminders.length === 0) return
    // Amounts are left out on purpose: notifications can show on the phone's lock screen.
    if (reminders.length === 1) {
      const r = reminders[0]
      await show(`${r.emoji} ${r.title}`, `${reminderWhen(r)} · ${r.detail}`, r.id)
    } else {
      const overdue = reminders.filter((r) => r.status === 'overdue').length
      await show(
        `${reminders.length} payments need attention`,
        `${reminders.slice(0, 3).map((r) => r.title).join(', ')}${reminders.length > 3 ? '…' : ''}${overdue ? ` · ${overdue} overdue` : ''}`,
        'paisa-reminders',
      )
    }
  },
}

// ---------- Dispatch ----------

const DELIVERED_KEY = 'paisa:reminders:delivered'

/** Send each due reminder once per day per channel. */
export async function deliverDue(reminders: Reminder[], channels: ReminderChannel[], today: string) {
  const log = loadJSON<Record<string, string>>(DELIVERED_KEY) ?? {}
  // Forget entries from other days so the log stays small.
  for (const k of Object.keys(log)) if (log[k] !== today) delete log[k]
  for (const ch of channels) {
    if (!ch.available()) continue
    const fresh = reminders.filter((r) => log[`${ch.id}|${r.id}`] !== today)
    if (fresh.length === 0) continue
    try {
      await ch.deliver(fresh)
      for (const r of fresh) log[`${ch.id}|${r.id}`] = today
    } catch (err) {
      console.error(`[reminders] ${ch.id} failed`, err)
    }
  }
  saveJSON(DELIVERED_KEY, log)
}
