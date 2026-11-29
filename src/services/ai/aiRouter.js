import { supabaseConfigState } from '../supabase/client.js'
import { sendGeminiMessage } from './geminiProvider.js'

const providers = {
  gemini: sendGeminiMessage,
}

const activeProvider = 'gemini'

export function sendAssistantMessage(input) {
  if (supabaseConfigState !== 'configured') {
    throw new Error('Connect and sign in to Supabase before sending a request to Gemini.')
  }
  return providers[activeProvider](input)
}
