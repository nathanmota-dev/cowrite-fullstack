import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { VEnv } from '../config/env'
import * as VSchema from './schema'

export const VSql = postgres(VEnv.DATABASE_URL)
export const VDb = drizzle(VSql, { schema: VSchema })
