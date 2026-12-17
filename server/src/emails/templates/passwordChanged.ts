// "Password changed" — security notice after a change or reset. Edit the text freely.
import { renderLayout, type Brand } from '../layout.js'

export function passwordChangedEmail(brand: Brand, d: { name: string; when: Date }) {
  const when = d.when.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' })
  return renderLayout(brand, 'Your Paisa password was changed', {
    preheader: 'A security notice about your Paisa account.',
    heading: 'Your password was changed',
    intro: [
      `Hi ${d.name || 'there'}, the password for your Paisa account was changed on **${when}** (Pakistan time).`,
      'If this was you, there is nothing else to do.',
      "**If this wasn't you**, reset your password right away and check your account.",
    ],
    button: { label: 'Reset my password', url: `${brand.appUrl}/forgot-password` },
    outro: ['We send this notice every time your password changes, to help keep your account safe.'],
  })
}
