import type { FastifyReply, FastifyRequest } from 'fastify'
import { fromNodeHeaders } from 'better-auth/node'
import { auth } from '../auth.js'

/** The signed-in user for this request, or a 401 reply (and null). */
export async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
  if (!session) {
    reply.code(401).send({ error: 'Not signed in' })
    return null
  }
  if (!session.user.emailVerified) {
    reply.code(403).send({ error: 'Email not verified' })
    return null
  }
  return session.user
}
