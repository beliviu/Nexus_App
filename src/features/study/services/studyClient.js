import { getSupabaseClient, supabaseConfigState } from '../../../services/supabase/client.js'

export const studyAvailable = supabaseConfigState === 'configured'

export async function studyDb() {
  if (!studyAvailable) {
    throw new Error('NEXUS Study needs a connected, signed-in Supabase account.')
  }
  const client = await getSupabaseClient()
  if (!client) throw new Error('Supabase is not configured. Check your environment settings.')
  return client
}

export class StudyError extends Error {
  constructor(message, code) {
    super(message)
    this.name = 'StudyError'
    this.code = code
  }
}

// Turns a Supabase/Postgres error into a sentence a student can act on.
export function raise(error, operation) {
  if (!error) return
  const known = {
    '42P01': 'The Study tables are missing. Apply the latest database migration, then refresh.',
    '23505': 'That already exists.',
    '23503': 'That item no longer exists. Refresh and try again.',
    '23514': error.message,
    '42501': 'You do not have access to that item.',
  }
  throw new StudyError(known[error.code] ?? `${operation} failed: ${error.message}`, error.code)
}

export function requireUser(userId) {
  if (!userId) throw new Error('Sign in before using NEXUS Study.')
}
