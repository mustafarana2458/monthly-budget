import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import Fastify from 'fastify'
import { auth } from './auth.js'
import { pool } from './db/index.js'
import { allowedOrigins, env, isProd } from './env.js'
import { verifySmtp } from './mailer.js'
import { accountRoutes } from './routes/account.js'
import { syncRoutes } from './routes/sync.js'

const app = Fastify({
  // Caddy on the same machine is the only client; trust its X-Forwarded-* headers.
  trustProxy: '127.0.0.1',
  bodyLimit: 8 * 1024 * 1024,
  logger: { level: isProd ? 'info' : 'debug', redact: ['req.headers.cookie', 'req.headers.authorization'] },
})

await app.register(helmet, {
  contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  crossOriginResourcePolicy: { policy: 'same-origin' },
})
await app.register(cors, {
  origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)),
  credentials: true,
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
})
await app.register(rateLimit, { global: true, max: 300, timeWindow: '1 minute' })

// Better Auth handles everything under /api/auth/*. Fastify parses the body; we hand
// Better Auth a standard Request and copy its Response back.
app.route({
  method: ['GET', 'POST'],
  url: '/api/auth/*',
  config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  async handler(req, reply) {
    const url = new URL(req.url, env.APP_URL)
    const headers = new Headers()
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.append(k, Array.isArray(v) ? v.join(', ') : String(v))
    const request = new Request(url, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.body === undefined ? undefined : JSON.stringify(req.body),
    })
    const res = await auth.handler(request)
    reply.status(res.status)
    res.headers.forEach((value, key) => {
      if (key.toLowerCase() !== 'set-cookie') reply.header(key, value)
    })
    const cookies = res.headers.getSetCookie()
    if (cookies.length) reply.header('set-cookie', cookies)
    reply.header('cache-control', 'no-store')
    return reply.send(res.body ? Buffer.from(await res.arrayBuffer()) : null)
  },
})

await app.register(accountRoutes)
await app.register(syncRoutes)

const close = async () => {
  await app.close()
  await pool.end()
  process.exit(0)
}
process.on('SIGTERM', close)
process.on('SIGINT', close)

await app.listen({ host: env.HOST, port: env.PORT })
void verifySmtp()
