// "Welcome to Paisa" — sent once the email is verified. Edit the text freely.
import { renderLayout, type Brand } from '../layout.js'

export function welcomeEmail(brand: Brand, d: { name: string; trialDays: number }) {
  return renderLayout(brand, 'Welcome to Paisa 🎉', {
    preheader: 'Your account is ready. Here is what you can do with Paisa.',
    heading: `You're all set, ${d.name || 'friend'}!`,
    intro: [
      'Your email is verified and your Paisa account is ready. Everything you add is saved on your device and synced to your account, so it is there on your phone and your laptop.',
      `You have a **${d.trialDays}-day free trial** with every feature unlocked.`,
    ],
    button: { label: 'Open Paisa', url: brand.appUrl },
    list: [
      { icon: '💼', title: 'Plan your salary', text: 'Split each pay into needs, wants, savings, investments and debt.' },
      { icon: '🧾', title: 'Track every rupee', text: 'Add an expense in two taps, even offline.' },
      { icon: '🎯', title: 'Goals & wealth', text: 'Savings goals, committees, loans, installments, investments and insurance in one place.' },
      { icon: '📊', title: 'See how you are doing', text: 'Monthly reports, Excel export and a month-end summary.' },
    ],
    outro: ['Questions or ideas? Just reply to this email.'],
  })
}
