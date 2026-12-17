// Sends mail through whatever SMTP provider is set in .env (Brevo, Resend, Gmail app password…).
// With no SMTP_HOST the email is printed to the log instead (handy in development).
import nodemailer from 'nodemailer'
import { env } from './env.js'
import type { RenderedEmail } from './emails/layout.js'

const transport = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465, // 465 = TLS from the start, 587 = STARTTLS
      requireTLS: env.SMTP_PORT !== 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null

export async function verifySmtp() {
  if (!transport) {
    console.warn('[mail] SMTP_HOST is empty: emails will be printed to the log, not sent')
    return
  }
  try {
    await transport.verify()
    console.log(`[mail] SMTP ready (${env.SMTP_HOST}:${env.SMTP_PORT})`)
  } catch (err) {
    console.error('[mail] SMTP login failed. Check SMTP_* in .env:', (err as Error).message)
  }
}

/** Sends in the background; a mail failure is logged but never breaks the request. */
export function sendMail(to: string, email: RenderedEmail): Promise<void> {
  const job = async () => {
    if (!transport) {
      console.log(`[mail:dev] to=${to} subject="${email.subject}"\n${email.text}\n`)
      return
    }
    await transport.sendMail({
      from: { name: env.MAIL_FROM_NAME, address: env.MAIL_FROM_ADDRESS },
      to,
      subject: email.subject,
      html: email.html,
      text: email.text,
    })
  }
  return job().catch((err) => console.error(`[mail] could not send "${email.subject}" to ${to}:`, (err as Error).message))
}
