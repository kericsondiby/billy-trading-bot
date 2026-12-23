// Billy : service worker minimal de la PWA.
// - Navigations : réseau d'abord ; hors ligne, la dernière coquille de l'appli (même index.html pour
//   toutes les routes de l'appli ; /plan, page du serveur, n'est pas gardée).
// - /assets (noms à empreinte) et /icons : cache d'abord.
// - L'API n'est jamais mise en cache : des chiffres de trading anciens ne doivent pas passer pour frais.
const SHELL = 'billy-shell-v1'
const STATIC = 'billy-static-v1'
const MAX_STATIC = 80

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key !== SHELL && key !== STATIC) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

async function trim(cache) {
  const keys = await cache.keys()
  for (const request of keys.slice(0, Math.max(0, keys.length - MAX_STATIC))) await cache.delete(request)
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws') return

  if (request.mode === 'navigate') {
    if (url.pathname.startsWith('/plan') || url.pathname.startsWith('/img/')) return
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request)
          if (response.ok) await (await caches.open(SHELL)).put('/shell', response.clone())
          return response
        } catch {
          return (await caches.match('/shell')) ?? Response.error()
        }
      })(),
    )
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC)
        const hit = await cache.match(request)
        if (hit) return hit
        const response = await fetch(request)
        if (response.ok) {
          await cache.put(request, response.clone())
          void trim(cache)
        }
        return response
      })(),
    )
  }
})
