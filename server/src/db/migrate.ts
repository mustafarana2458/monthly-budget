// Applies the SQL migrations in server/drizzle/. Run with: npm run db:migrate (after npm run build)
import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { db, pool } from './index.js'

const folder = fileURLToPath(new URL('../../drizzle', import.meta.url))
await migrate(db, { migrationsFolder: folder })
console.log('[db] migrations applied')
await pool.end()
