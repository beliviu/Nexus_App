import { supabaseConfigState } from '../supabase/client.js'
import { sendGeminiCapture, sendGeminiMessage } from './geminiProvider.js'

const providers = {
  gemini: sendGeminiMessage,
}

const activeProvider = 'gemini'

export function sendCaptureMessage(input) {
  if (supabaseConfigState !== 'configured') {
    throw new Error('Quick capture uses Gemini, so it needs a signed-in Supabase account.')
  }
  return sendGeminiCapture(input)
}

export function sendAssistantMessage(input) {
  if (supabaseConfigState !== 'configured') {
    throw new Error('Connect and sign in to Supabase before sending a request to Gemini.')
  }
  return providers[activeProvider](input)
}
