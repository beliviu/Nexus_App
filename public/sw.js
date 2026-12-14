// Push notifications, and the app's own files kept for opening without a
// connection. Pages are asked from the network first, so a new deploy is never
// held back. The build writes the file list in front of this script.
const files = self.__NEXUS_FILES ?? []
const shell = self.__NEXUS_VERSION ? `nexus-shell-${self.__NEXUS_VERSION}` : null

self.addEventListener('install', (event) => {
  self.skipWaiting()
  if (!shell) return
  event.waitUntil(caches.open(shell).then((cache) =>
    // One file that fails must not lose the rest.
    Promise.all(files.map((file) => cache.add(file).catch(() => {}))),
  ))
})

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const names = await caches.keys()
  await Promise.all(names.filter((name) => name.startsWith('nexus-shell-') && name !== shell).map((name) => caches.delete(name)))
  await self.clients.claim()
})()))

// A server may send `Vary: Origin`; the saved file is the same either way.
const anyOrigin = { ignoreVary: true }

async function fromNetworkFirst(request, fallback) {
  try {
    return await fetch(request)
  } catch (error) {
    const saved = await caches.match(fallback ?? request, anyOrigin)
    if (saved) return saved
    throw error
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (!shell || request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(fromNetworkFirst(request, '/index.html'))
  } else if (url.pathname.startsWith('/assets/')) {
    // Built files carry a hash in their name, so a saved one is never stale.
    event.respondWith(caches.match(request, anyOrigin).then((saved) => saved ?? fetch(request)))
  } else if (files.includes(url.pathname)) {
    event.respondWith(fromNetworkFirst(request))
  }
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data?.json() ?? {}
  } catch {
    data = { body: event.data?.text() }
  }
  // Buttons ("Done", "Tomorrow") come with a signed token that lets them act
  // without a login; Android shows at most two.
  const actions = Array.isArray(data.actions) && data.actions.length && data.actionToken && data.actionUrl
    ? data.actions.slice(0, 2).map(({ action, title }) => ({ action: String(action), title: String(title) }))
    : undefined
  event.waitUntil(self.registration.showNotification(data.title || 'NEXUS', {
    body: data.body || '',
    tag: data.tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    actions,
    data: { url: data.url || '/', tag: data.tag, actionToken: actions ? data.actionToken : undefined, actionUrl: actions ? data.actionUrl : undefined },
  }))
})

// Runs a pressed button on the server and says how it went in a short-lived
// notification, since there is no page open to show it.
async function runButton(notification, action) {
  const { actionToken, actionUrl, url, tag } = notification.data ?? {}
  let text = 'Belum bisa. Ketuk buat buka NEXUS.'
  try {
    const endpoint = new URL(actionUrl)
    if (endpoint.protocol !== 'https:') throw new Error('Not secure')
    // text/plain keeps this a simple request, so the browser sends no preflight.
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: actionToken, action }),
    })
    const result = await response.json().catch(() => ({}))
    text = response.ok && result.text ? result.text : result.error || text
  } catch {
    text = 'Nggak ada koneksi. Ketuk buat buka NEXUS.'
  }
  const resultTag = `${tag || 'nexus'}:result`
  await self.registration.showNotification('NEXUS', {
    body: text,
    tag: resultTag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    silent: true,
    data: { url: url || '/' },
  })
  // Nobody needs to dismiss a confirmation.
  await new Promise((resolve) => setTimeout(resolve, 6000))
  const shown = await self.registration.getNotifications({ tag: resultTag })
  shown.forEach((item) => item.close())
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  if (event.action && event.notification.data?.actionToken) {
    event.waitUntil(runButton(event.notification, event.action))
    return
  }
  const target = new URL(event.notification.data?.url || '/', self.location.origin)
  // Never follow a link away from the app.
  const url = target.origin === self.location.origin ? target.href : self.location.origin
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = windows.find((client) => 'navigate' in client)
    if (open) {
      await open.focus()
      return open.navigate(url).catch(() => self.clients.openWindow(url))
    }
    return self.clients.openWindow(url)
  })())
})
