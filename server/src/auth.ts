// Accounts, sessions and sign-in, handled by Better Auth (no hand-rolled crypto).
// Passwords are hashed by Better Auth (scrypt); sessions live in httpOnly, Secure cookies.
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { createAuthMiddleware } from 'better-auth/api'
import { db, schema } from './db/index.js'
import { allowedOrigins, env, googleEnabled, isProd } from './env.js'
import { brand, passwordChangedEmail, resetPasswordEmail, verifyEmail, welcomeEmail } from './emails/index.js'
import { sendMail } from './mailer.js'

const DAY = 24 * 60 * 60

export const auth = betterAuth({
  appName: 'Paisa',
  baseURL: env.APP_URL,
  basePath: '/api/auth',
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: allowedOrigins,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      void sendMail(user.email, resetPasswordEmail(brand(), { name: user.name, url }))
    },
    onPasswordReset: async ({ user }) => {
      void sendMail(user.email, passwordChangedEmail(brand(), { name: user.name, when: new Date() }))
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true, // signing in unverified re-sends the link
    autoSignInAfterVerification: true,
    expiresIn: DAY,
    sendVerificationEmail: async ({ user, url }) => {
      void sendMail(user.email, verifyEmail(brand(), { name: user.name, url }))
    },
    afterEmailVerification: async (user) => {
      void sendMail(user.email, welcomeEmail(brand(), { name: user.name, trialDays: env.TRIAL_DAYS }))
    },
  },

  socialProviders: googleEnabled
    ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: 'select_account' } }
    : {},

  account: {
    accountLinking: { enabled: true, trustedProviders: ['google'] },
  },

  user: {
    additionalFields: {
      // input: false = the browser can never set these; only the server does.
      plan: { type: 'string', required: false, defaultValue: 'trial', input: false },
      trialEndsAt: { type: 'date', required: false, input: false },
    },
    changeEmail: { enabled: false },
    deleteUser: { enabled: true }, // all data rows cascade-delete with the user
  },

  session: {
    expiresIn: 30 * DAY,
    updateAge: DAY,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (u) => ({
          data: { ...u, plan: 'trial', trialEndsAt: new Date(Date.now() + env.TRIAL_DAYS * DAY * 1000) },
        }),
        // Google sign-ups arrive already verified, so they get the welcome email straight away.
        after: async (u) => {
          if (u.emailVerified) void sendMail(u.email, welcomeEmail(brand(), { name: u.name, trialDays: env.TRIAL_DAYS }))
        },
      },
    },
  },

  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/change-password') return
      const returned = ctx.context.returned as { user?: { email: string; name: string } } | Error | undefined
      if (!returned || returned instanceof Error) return
      const u = returned.user ?? ctx.context.session?.user
      if (u) void sendMail(u.email, passwordChangedEmail(brand(), { name: u.name, when: new Date() }))
    }),
  },

  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 10 },
      '/sign-up/email': { window: 60, max: 5 },
      '/request-password-reset': { window: 300, max: 5 },
      '/send-verification-email': { window: 300, max: 5 },
      '/change-password': { window: 60, max: 5 },
    },
  },

  advanced: {
    useSecureCookies: isProd,
    cookiePrefix: 'paisa',
    ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
    defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', secure: isProd },
  },
})

export type Session = typeof auth.$Infer.Session
