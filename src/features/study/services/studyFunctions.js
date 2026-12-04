// Calling the Study AI functions and turning their failures into sentences.

import { announceAiUse } from '../../../services/ai/aiEvents.js'
import { StudyError, studyDb } from './studyClient.js'

const notDeployed = (name) => `This NEXUS Core feature isn’t deployed yet. Run: npx supabase functions deploy ${name}`

async function functionError(error, name) {
  const response = error?.context
  const body = await response?.clone?.().json().catch(() => null)
  if (body?.error?.message) return new StudyError(body.error.message, body.error.code)
  if (response?.status === 404) return new StudyError(notDeployed(name), 'not_deployed')
  // An undeployed function fails its CORS preflight, which looks like no network.
  if (error?.name === 'FunctionsFetchError') {
    return new StudyError(
      navigator.onLine === false ? 'You are offline. Try again with a connection.' : 'NEXUS Core could not be reached. Try again shortly.',
      'unreachable',
    )
  }
  return new StudyError('NEXUS Core could not finish this request. Try again.', 'unknown')
}

export async function invokeStudyFunction(name, body) {
  const db = await studyDb()
  try {
    const { data, error } = await db.functions.invoke(name, { body })
    if (error) throw await functionError(error, name)
    return data
  } finally {
    announceAiUse()
  }
}
