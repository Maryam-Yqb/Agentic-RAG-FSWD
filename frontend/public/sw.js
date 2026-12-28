// Keeps the app shell available offline. API answers are private and are never cached.
const CACHE = "study-chat-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add("/")));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api")) return;

  const remember = (key) => (response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(key, copy));
    }
    return response;
  };

  if (request.mode === "navigate") {
    // newest page when online, the saved shell when not
    event.respondWith(fetch(request).then(remember("/")).catch(() => caches.match("/")));
  } else if (url.pathname.startsWith("/assets/")) {
    // built files have a hash in their name, so a saved copy is never stale
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then(remember(request))));
  }
});
