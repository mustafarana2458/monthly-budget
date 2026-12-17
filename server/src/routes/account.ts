import type { FastifyInstance } from 'fastify'
import { googleEnabled } from '../env.js'
import { billingSummary } from '../billing/plan.js'
import { requireUser } from './session.js'

export async function accountRoutes(app: FastifyInstance) {
  app.get('/api/health', async () => ({ ok: true }))

  /** Public: which sign-in options the login screen should show. */
  app.get('/api/config', async () => ({ google: googleEnabled }))

  /** The signed-in user's plan and trial. */
  app.get('/api/me', async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return
    reply.header('cache-control', 'no-store')
    return { id: user.id, name: user.name, email: user.email, ...billingSummary(user) }
  })
}
