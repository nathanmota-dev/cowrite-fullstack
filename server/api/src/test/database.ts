import { VSql } from '../db'

/**
 * Empties every table, so each test starts from a clean database.
 */
export async function FResetDatabase(): Promise<void> {
  await VSql`truncate table "user", "verification" cascade`
}
