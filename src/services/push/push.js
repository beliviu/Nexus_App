import { getSupabaseClient } from '../supabase/client.js'

const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim() ?? ''

export const defaultReminderSettings = {
  morning_enabled: true,
  morning_time: '07:00',
  event_enabled: true,
  deadline_enabled: true,
  habit_enabled: true,
  habit_time: '19:00',
  // NEXUS Core insights (migration 12)
  conflict_enabled: true,
  money_enabled: true,
  weekly_enabled: true,
  weekly_day: 0,
  weekly_time: '19:00',
  insight_limit: 3,
  quiet_start: '22:00',
  quiet_end: '07:00',
}

export const pushConfigured = Boolean(publicKey)

export function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  navigator.serviceWorker.register('/sw.js').catch((error) => {
    console.warn('Service worker registration failed:', error.message)
  })
}

function decodeKey(value) {
  const base64 = `${value}${'='.repeat((4 - (value.length % 4)) % 4)}`.replaceAll('-', '+').replaceAll('_', '/')
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))
}

// A subscription made with an earlier VAPID key looks valid in the browser,
// but the push service rejects every message signed with the current key.
function matchesCurrentKey(subscription) {
  const current = subscription.options?.applicationServerKey
  if (!current || !publicKey) return true
  const expected = decodeKey(publicKey)
  const actual = new Uint8Array(current)
  return actual.length === expected.length && actual.every((byte, index) => byte === expected[index])
}

async function requireClient() {
  const client = await getSupabaseClient()
  if (!client) throw new Error('Reminders need a connected Supabase account.')
  return client
}

function check(error, operation) {
  if (error) {
    throw new Error(`${operation} failed: ${error.message}. If this is new, apply the latest database migrations.`)
  }
}

async function currentSubscription() {
  if (!pushSupported()) return null
  const registration = await navigator.serviceWorker.getRegistration('/')
  return registration?.pushManager.getSubscription() ?? null
}

// Whether this device is subscribed, plus the saved preferences.
export async function loadReminderState(userId) {
  const client = await requireClient()
  const { data, error } = await client.from('reminder_settings').select('*').eq('user_id', userId).maybeSingle()
  check(error, 'Loading reminder settings')
  const subscription = await currentSubscription()
  let enabled = false
  // A stale subscription counts as off, so turning reminders on replaces it.
  if (subscription && matchesCurrentKey(subscription)) {
    const result = await client.from('push_subscriptions').select('id').eq('endpoint', subscription.endpoint).maybeSingle()
    check(result.error, 'Checking this device')
    enabled = Boolean(result.data)
  }
  const settings = { ...defaultReminderSettings }
  if (data) {
    Object.keys(settings).forEach((key) => {
      const value = data[key]
      // A database without migration 12 lacks the insight columns.
      if (value === undefined || value === null) return
      settings[key] = typeof value === 'string' && /^\d{2}:\d{2}:\d{2}/.test(value) ? value.slice(0, 5) : value
    })
  }
  return { enabled, settings }
}

export async function saveReminderSettings(userId, settings) {
  const client = await requireClient()
  const { error } = await client.from('reminder_settings').upsert({
    ...settings,
    user_id: userId,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  })
  check(error, 'Saving reminder settings')
}

export async function enableReminders(userId, settings) {
  if (!pushSupported()) throw new Error('This browser does not support push notifications.')
  if (!pushConfigured) throw new Error('Reminders are not set up for this deployment yet.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Notifications are blocked. Allow them for this site in your browser settings.')
  }
  await navigator.serviceWorker.register('/sw.js')
  const registration = await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()
  if (subscription && !matchesCurrentKey(subscription)) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeKey(publicKey),
  })
  await saveReminderSettings(userId, settings)
  const { keys, endpoint } = subscription.toJSON()
  const client = await requireClient()
  const { error } = await client.rpc('claim_push_subscription', {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
  })
  check(error, 'Registering this device')
}

// Unsubscribing the browser stops delivery even if the row cannot be removed.
export async function disableReminders() {
  const subscription = await currentSubscription()
  if (!subscription) return
  const { endpoint } = subscription
  await subscription.unsubscribe()
  const client = await requireClient()
  const { error } = await client.from('push_subscriptions').delete().eq('endpoint', endpoint)
  check(error, 'Removing this device')
}

// Asks the server to push one notification to this account's devices now.
// Resolves to { devices, delivered, statuses } with the push service's
// HTTP status for each device.
export async function sendTestReminder() {
  const client = await requireClient()
  const { data, error } = await client.functions.invoke('send-reminders', { body: { test: true } })
  if (!error) return data
  const status = error.context?.status
  let message = ''
  try {
    message = (await error.context.json()).error ?? ''
  } catch {
    // The body was not JSON; fall back to the status below.
  }
  // A function deployed before the test path existed rejects the call
  // (401 without a cron secret, or a failed CORS preflight).
  if (error.name === 'FunctionsFetchError' || (status === 401 && message === 'Unauthorized.')) {
    throw new Error('The reminder service on Supabase is an older version. Deploy send-reminders again, then retry.')
  }
  throw new Error(message || `The test could not be sent (${status ?? error.message}).`)
}
