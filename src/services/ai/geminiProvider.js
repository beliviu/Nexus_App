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

export async function sendGeminiMessage({ message, conversationId }) {
  const client = await getSupabaseClient()
  if (!client) throw new Error('Supabase is not configured for the AI assistant.')

  const { data, error } = await client.functions.invoke('ai-assistant', {
    body: {
      message,
      conversationId: conversationId ?? undefined,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    },
  })

  if (error) throw new Error(await getFunctionError(error))
  if (!data || typeof data.answer !== 'string' || typeof data.conversationId !== 'string') {
    throw new Error('The assistant endpoint returned an invalid response.')
  }
  return data
}
