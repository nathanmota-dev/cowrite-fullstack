import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import type { TestProject } from 'vitest/node'

/**
 * Creates the test database when it is missing and applies the migrations, once per run.
 * Reads `DATABASE_URL` from the `test.env` of the vitest config, which points at `cowrite_test`.
 */
export default async function FSetup(VProject: TestProject) {
  const VUrl = new URL(VProject.config.env.DATABASE_URL ?? '')
  const VDatabase = VUrl.pathname.slice(1)

  const VAdminUrl = new URL(VUrl)
  VAdminUrl.pathname = '/postgres'
  const VAdminSql = postgres(VAdminUrl.toString(), { max: 1, onnotice: () => {} })
  try {
    const VRows = await VAdminSql`select 1 from pg_database where datname = ${VDatabase}`
    if (VRows.length === 0) await VAdminSql.unsafe(`create database "${VDatabase}"`)
  } finally {
    await VAdminSql.end()
  }

  const VSql = postgres(VUrl.toString(), { max: 1, onnotice: () => {} })
  try {
    await migrate(drizzle(VSql), { migrationsFolder: './drizzle' })
  } finally {
    await VSql.end()
  }
}
