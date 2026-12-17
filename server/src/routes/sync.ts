// Cloud sync. Every query is scoped to the signed-in user's id; there is no way to name
// another user's id in a request.
//
//   GET  /api/sync?since=<seq>   → changes after <seq> (paged)
//   POST /api/sync               → push local changes; the newer updatedAt wins per record
import { and, asc, eq, gt, sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { db, schema } from '../db/index.js'
import { requireUser } from './session.js'

export const COLLECTIONS = [
  'settings',
  'meta',
  'monthlyLimits',
  'buckets',
  'categories',
  'transactions',
  'recurring',
  'goals',
  'investments',
  'loans',
  'installments',
  'committees',
  'insurance',
  'assets',
] as const

const MAX_RECORD_BYTES = 64 * 1024
const PAGE = 2000

const change = z
  .object({
    collection: z.enum(COLLECTIONS),
    id: z.string().min(1).max(128),
    updatedAt: z.number().int().nonnegative(),
    deleted: z.boolean(),
    data: z.unknown().optional(),
  })
  .refine((c) => c.deleted || (typeof c.data === 'object' && c.data !== null), { message: 'data is required unless deleted' })
  .refine((c) => c.deleted || JSON.stringify(c.data).length <= MAX_RECORD_BYTES, { message: 'record too large' })

const pushBody = z.object({ changes: z.array(change).max(5000) })
const pullQuery = z.object({ since: z.coerce.number().int().nonnegative().default(0) })

export async function syncRoutes(app: FastifyInstance) {
  app.get('/api/sync', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return
    const q = pullQuery.safeParse(req.query)
    if (!q.success) return reply.code(400).send({ error: 'Bad query' })

    const r = schema.records
    const rows = await db
      .select({ collection: r.collection, id: r.id, data: r.data, deleted: r.deleted, updatedAt: r.updatedAt, seq: r.seq })
      .from(r)
      .where(and(eq(r.userId, user.id), gt(r.seq, q.data.since)))
      .orderBy(asc(r.seq))
      .limit(PAGE + 1)

    const more = rows.length > PAGE
    const page = more ? rows.slice(0, PAGE) : rows
    const cursor = page.length ? page[page.length - 1].seq : q.data.since
    reply.header('cache-control', 'no-store')
    return { changes: page.map(({ seq: _s, ...c }) => c), cursor, more }
  })

  app.post('/api/sync', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (req, reply) => {
    const user = await requireUser(req, reply)
    if (!user) return
    const body = pushBody.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'Invalid changes', issues: body.error.issues.slice(0, 5) })

    const r = schema.records
    let applied = 0
    await db.transaction(async (tx) => {
      // One writer per user at a time, so sequence numbers become visible in order and a
      // device pulling in between can never skip a change.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}))`)
      for (const c of body.data.changes) {
        // Last write wins: the row is only replaced if this change is newer.
        const res = await tx
          .insert(r)
          .values({
            userId: user.id,
            collection: c.collection,
            id: c.id,
            data: c.deleted ? null : (c.data as object),
            deleted: c.deleted,
            updatedAt: c.updatedAt,
            seq: sql`nextval('sync_seq')`,
          })
          .onConflictDoUpdate({
            target: [r.userId, r.collection, r.id],
            set: {
              data: sql`excluded.data`,
              deleted: sql`excluded.deleted`,
              updatedAt: sql`excluded.updated_at`,
              seq: sql`excluded.seq`,
            },
            setWhere: sql`${r.updatedAt} < excluded.updated_at`,
          })
        applied += res.rowCount ?? 0
      }
    })
    return { ok: true, applied }
  })
}
