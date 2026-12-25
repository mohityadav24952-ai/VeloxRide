// Opens the app without a connection, and shows notifications while it is closed.
const CACHE = 'veloxride-1'
const MAX_FILES = 80
const PATIENCE_MS = 4000

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add('/')).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(name => name !== CACHE).map(name => caches.delete(name))))
    .then(() => self.clients.claim()))
})

// Page: from the network, or the saved copy when offline or while the server wakes up
async function page(request) {
  const cache = await caches.open(CACHE)
  const saved = await cache.match('/')
  const fresh = fetch(request).then(async response => {
    // Data opened in a tab, such as /health, is not a page of the app
    if (response.ok && !response.headers.get('content-type')?.includes('text/html')) return response
    // While a free server starts, its host answers with a page of its own. That is not the app.
    if (!response.ok || !(await response.clone().text()).includes('id="root"')) return saved || response
    await cache.put('/', response.clone())
    return response
  })
  if (!saved) return fresh
  fresh.catch(() => {})
  const slow = new Promise(resolve => setTimeout(resolve, PATIENCE_MS, saved))
  return Promise.race([fresh, slow]).catch(() => saved)
}

// Files in /assets have a hash in their name, so a saved copy is never out of date
async function asset(request) {
  const cache = await caches.open(CACHE)
  const saved = await cache.match(request)
  if (saved) return saved
  const response = await fetch(request)
  if (response.ok) {
    await cache.put(request, response.clone())
    const files = (await cache.keys()).filter(({ url }) => url.includes('/assets/'))
    await Promise.all(files.slice(0, -MAX_FILES).map(file => cache.delete(file)))
  }
  return response
}

// Everything else, such as rides and accounts, is never saved
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') event.respondWith(page(request))
  else if (url.pathname.startsWith('/assets/')) event.respondWith(asset(request))
})

self.addEventListener('push', event => {
  const { title, body, tag, url } = event.data.json()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    // The app itself already shows it
    if (windows.some(client => client.focused && new URL(client.url).pathname === url)) return undefined
    return self.registration.showNotification(title, {
      body, tag, renotify: true, icon: '/icon-192.png', badge: '/badge-96.png', vibrate: [200, 100, 200], data: { url },
    })
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const { url } = event.notification.data
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(windows => {
    const open = windows.find(client => new URL(client.url).pathname === url)
    return open ? open.focus() : self.clients.openWindow(url)
  }))
})
