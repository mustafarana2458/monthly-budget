// Reads and checks server/.env once at start-up. A missing or wrong value stops the
// server with a clear message instead of failing later on a request.
import { z } from 'zod'

const csv = z
  .string()
  .optional()
  .transform((v) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean))

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(4100),
  APP_URL: z.url().default('http://localhost:5173'),
  EXTRA_ORIGINS: csv,
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters (openssl rand -base64 32)'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM_NAME: z.string().default('Paisa'),
  MAIL_FROM_ADDRESS: z.string().default('no-reply@example.com'),
  TRIAL_DAYS: z.coerce.number().int().min(0).default(30),
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  console.error('[env] server/.env is incomplete:')
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`)
  process.exit(1)
}

export const env = {
  ...parsed.data,
  APP_URL: parsed.data.APP_URL.replace(/\/+$/, ''),
}

export const isProd = env.NODE_ENV === 'production'
export const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
export const allowedOrigins = [env.APP_URL, ...env.EXTRA_ORIGINS]
