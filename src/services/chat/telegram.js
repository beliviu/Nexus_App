import { getSupabaseClient } from '../supabase/client.js'

async function requireClient() {
  const client = await getSupabaseClient()
  if (!client) throw new Error('Telegram needs a connected Supabase account.')
  return client
}

function check(error, operation) {
  if (error) {
    throw new Error(`${operation} failed: ${error.message}. If this is new, apply the latest database migrations.`)
  }
}

// Asks the bot function for the bot's username; the same call registers the
// Telegram webhook, so there is no separate setup step.
export async function loadBot() {
  const client = await requireClient()
  const { data, error } = await client.functions.invoke('telegram-bot', { method: 'GET' })
  if (error || !data?.username) {
    throw new Error('The Telegram bot is not ready yet. Check that telegram-bot is deployed and TELEGRAM_BOT_TOKEN is set.')
  }
  return data.username
}

// The link opens the bot with the code attached, so linking is one tap on Start.
export function chatLinkUrl(username, code) {
  return `https://t.me/${username}?start=${code}`
}

export async function loadTelegramLink() {
  const client = await requireClient()
  const { data, error } = await client.from('chat_links').select('chat_id,created_at').maybeSingle()
  check(error, 'Loading the Telegram link')
  return data
}

// A one-time code that expires after 15 minutes; the bot receives it when the user presses Start.
export async function createLinkCode() {
  const client = await requireClient()
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta'
  const { data, error } = await client.rpc('create_chat_link_code', { p_timezone: timeZone })
  check(error, 'Creating the link code')
  return data
}

export async function unlinkTelegram(userId) {
  const client = await requireClient()
  const { error } = await client.from('chat_links').delete().eq('user_id', userId)
  check(error, 'Unlinking Telegram')
}
