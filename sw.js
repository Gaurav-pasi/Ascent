const cacheName="ascent-"+'d6e64c43d1894146';
const assets=[".","index.html","gate.js","gate.css","manifest.webmanifest","world.bin","assets/gear.webp","assets/horizons.webp","assets/icon-180.png","assets/icon-192.png","assets/icon-512.png","assets/outfit-latin-wght-normal.woff2","assets/summit.webp"];
self.addEventListener("install",e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(assets.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith("ascent-") && k!==cacheName) await caches.delete(k);
  await clients.claim();
})()));
self.addEventListener("fetch",e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
 e.respondWith((async()=>{
   const cache=await caches.open(cacheName);
   const hit=await cache.match(e.request,{ignoreSearch:true});
   return hit||fetch(e.request);
 })());
});
