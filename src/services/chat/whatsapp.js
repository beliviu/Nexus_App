import { getSupabaseClient } from '../supabase/client.js'

// The WhatsApp number of the NEXUS bot, digits only with country code
// (for example 6281234567890). Public by nature; it is only used to open a
// chat with the bot.
export const botNumber = (import.meta.env.VITE_WHATSAPP_NUMBER ?? '').replace(/\D/g, '')

async function requireClient() {
  const client = await getSupabaseClient()
  if (!client) throw new Error('WhatsApp needs a connected Supabase account.')
  return client
}

function check(error, operation) {
  if (error) {
    throw new Error(`${operation} failed: ${error.message}. If this is new, apply the latest database migrations.`)
  }
}

// A link opens WhatsApp with the message already typed, so linking is one tap.
export function chatLinkUrl(code) {
  if (!botNumber) return ''
  return `https://wa.me/${botNumber}?text=${encodeURIComponent(`LINK ${code}`)}`
}

export function maskNumber(waId) {
  if (!waId || waId.length < 7) return 'your number'
  return `+${waId.slice(0, 2)} ••• ${waId.slice(-4)}`
}

export async function loadWhatsAppLink() {
  const client = await requireClient()
  const { data, error } = await client.from('chat_links').select('wa_id,last_inbound_at,created_at').maybeSingle()
  check(error, 'Loading the WhatsApp link')
  return data
}

// A one-time code that expires after 15 minutes; the user sends it to the bot.
export async function createLinkCode() {
  const client = await requireClient()
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta'
  const { data, error } = await client.rpc('create_chat_link_code', { p_timezone: timeZone })
  check(error, 'Creating the link code')
  return data
}

export async function unlinkWhatsApp(userId) {
  const client = await requireClient()
  const { error } = await client.from('chat_links').delete().eq('user_id', userId)
  check(error, 'Unlinking WhatsApp')
}
