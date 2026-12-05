const CACHE_NAME = "bihar-crop-helper-v8";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./matcher.js",
  "./app.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./data/crops.json",
  "./data/symptoms.json",
  "./data/problems.json",
  "./data/stage_guidance.json",
  "./data/escalation.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((cacheName) => cacheName.startsWith("bihar-crop-helper-") && cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  if (
    request.method !== "GET" ||
    requestUrl.origin !== self.location.origin ||
    requestUrl.pathname.startsWith("/.netlify/functions/")
  ) {
    return;
  }

  if (requestUrl.pathname.startsWith("/data/")) {
    const cachedResponse = caches.match(request);
    const networkResponse = fetch(request)
      .then(async (response) => {
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      })
      .catch(() => null);
    event.waitUntil(networkResponse.then(() => undefined));
    event.respondWith(
      cachedResponse.then(async (cached) => {
        if (cached) {
          return cached;
        }
        const fresh = await networkResponse;
        return fresh || new Response("Crop data is not available offline.", { status: 503 });
      })
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .catch(async () => {
          const cachedPage = await caches.match(request);
          return cachedPage || caches.match("./index.html");
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(async (cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    })
  );
});
