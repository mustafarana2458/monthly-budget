// npm run email:preview — writes every email as HTML (and .txt) into server/email-preview/.
// Needs no .env: it uses sample data.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Brand } from './layout.js'
import { passwordChangedEmail } from './templates/passwordChanged.js'
import { resetPasswordEmail } from './templates/reset.js'
import { verifyEmail } from './templates/verify.js'
import { welcomeEmail } from './templates/welcome.js'

const brand: Brand = { appUrl: process.env.APP_URL || 'https://paisa.celaris.cloud', appName: 'Paisa' }
const out = fileURLToPath(new URL('../../email-preview/', import.meta.url))
mkdirSync(out, { recursive: true })

const emails = {
  '1-verify': verifyEmail(brand, { name: 'Ayesha', url: `${brand.appUrl}/api/auth/verify-email?token=sample` }),
  '2-welcome': welcomeEmail(brand, { name: 'Ayesha', trialDays: 30 }),
  '3-reset-password': resetPasswordEmail(brand, { name: 'Ayesha', url: `${brand.appUrl}/api/auth/reset-password/sample` }),
  '4-password-changed': passwordChangedEmail(brand, { name: 'Ayesha', when: new Date() }),
}

const links: string[] = []
for (const [name, e] of Object.entries(emails)) {
  writeFileSync(`${out}${name}.html`, e.html)
  writeFileSync(`${out}${name}.txt`, `Subject: ${e.subject}\n\n${e.text}`)
  links.push(`<li><a href="${name}.html">${e.subject}</a> · <a href="${name}.txt">plain text</a></li>`)
}
writeFileSync(`${out}index.html`, `<!DOCTYPE html><meta charset="utf-8"><title>Paisa emails</title><body style="font-family:sans-serif;padding:24px"><h1>Paisa email previews</h1><ul>${links.join('')}</ul></body>`)
console.log(`Wrote ${Object.keys(emails).length} emails to ${out}  (open index.html)`)
