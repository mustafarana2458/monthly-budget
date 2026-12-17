// "Reset your password" — sent from "Forgot password". Edit the text freely.
import { renderLayout, type Brand } from '../layout.js'

export function resetPasswordEmail(brand: Brand, d: { name: string; url: string }) {
  return renderLayout(brand, 'Reset your Paisa password', {
    preheader: 'Use this link to choose a new password.',
    heading: 'Reset your password',
    intro: [
      `Hi ${d.name || 'there'}, we received a request to reset the password for your Paisa account.`,
      'Tap the button below to choose a new one.',
    ],
    button: { label: 'Choose a new password', url: d.url },
    outro: [
      'This link works for 1 hour and can be used once.',
      "Didn't ask for this? Ignore this email and your password stays the same.",
    ],
  })
}
