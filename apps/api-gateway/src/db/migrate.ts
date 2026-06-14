import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { db } from './client'

async function runMigrations() {
  console.log('Running migrations...')
  await migrate(db, { migrationsFolder: './drizzle' })
  console.log('Migrations complete.')
  process.exit(0)
}

void runMigrations()
