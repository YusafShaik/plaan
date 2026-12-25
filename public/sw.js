const CACHE_PREFIX = 'plaan-kiosk-'
const CACHE_NAME = `${CACHE_PREFIX}v4`
const SHELL_URLS = [
  '/',
  '/kiosk',
  '/manifest.webmanifest',
  '/favicon.svg?v=2',
  '/brand/mark-black.svg',
  '/brand/app-icon-black.svg',
  '/brand/app-icon-white.svg',
  '/brand/app-icon-black-180.png',
  '/brand/app-icon-black-192.png',
  '/brand/app-icon-black-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).catch(() => {})
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  const isNavigation = request.mode === 'navigate' && ['/', '/kiosk'].includes(url.pathname)
  const isVersionedAsset = url.pathname.startsWith('/assets/')
  if (!isNavigation && !isVersionedAsset) return

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME)
    const key = isNavigation ? url.pathname : request
    if (isVersionedAsset) {
      const cached = await cache.match(key)
      if (cached) return cached
    }
    try {
      const response = await fetch(request)
      if (response.ok) {
        await cache.put(key, response.clone()).catch(() => {})
      }
      return response
    } catch {
      return (await cache.match(key)) ?? Response.error()
    }
  })())
})
