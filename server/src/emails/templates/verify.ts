// "Verify your email" — sent right after sign-up. Edit the text freely.
import { renderLayout, type Brand } from '../layout.js'

export function verifyEmail(brand: Brand, d: { name: string; url: string }) {
  return renderLayout(brand, 'Verify your email for Paisa', {
    preheader: 'One tap to confirm your email and start using Paisa.',
    heading: `Welcome aboard, ${d.name || 'friend'}!`,
    intro: [
      'Thanks for signing up for **Paisa**. Please confirm this is your email address so we can keep your account safe and your budget synced across your devices.',
    ],
    button: { label: 'Verify my email', url: d.url },
    outro: [
      'This link works for 24 hours.',
      "Didn't create a Paisa account? You can safely ignore this email.",
    ],
  })
}
