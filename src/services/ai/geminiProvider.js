import { announceAiUse } from './aiEvents.js'
import { getSupabaseClient } from '../supabase/client.js'

async function getFunctionError(error) {
  const response = error.context
  if (response instanceof Response) {
    try {
      const body = await response.clone().json()
      if (body?.error?.message) return body.error.message
    } catch {
      return error.message
    }
  }
  return error.message
}

async function invokeAssistant(body) {
  const client = await getSupabaseClient()
  if (!client) throw new Error('Supabase is not configured for the AI assistant.')

  const { data, error } = await client.functions.invoke('ai-assistant', {
    body: { ...body, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
  })
  announceAiUse()

  if (error) throw new Error(await getFunctionError(error))
  return data
}

export async function sendGeminiCapture({ message }) {
  const data = await invokeAssistant({ message, mode: 'capture' })
  // An older function ignores the mode and returns no proposals list.
  if (!data || !Array.isArray(data.actions) || typeof data.reply !== 'string') {
    throw new Error('Quick capture needs the latest assistant function. Run: npx supabase functions deploy ai-assistant')
  }
  return data
}

export async function sendGeminiMessage({ message, conversationId, modules, focus, noteId }) {
  const data = await invokeAssistant({
    message,
    conversationId: conversationId ?? undefined,
    modules,
    focus: focus ?? undefined,
    noteId: noteId ?? undefined,
  })
  if (!data || typeof data.answer !== 'string' || typeof data.conversationId !== 'string') {
    throw new Error('The assistant endpoint returned an invalid response.')
  }
  return data
}
