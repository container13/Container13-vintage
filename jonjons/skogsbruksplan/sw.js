'use strict';
// Upgrade the version when publishing any application asset in this directory.
const CACHE='jonjons-skogsbruksplan-v3.8.6';
const ROOT=new URL(self.registration.scope);
const files=['index.html','manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png','topo-00.bin','topo-01.bin','topo-02.bin','topo-03.bin','topo-04.bin','topo-05.bin','topo-06.bin','topo-07.bin','topo-08.bin','parcel-import.js','jordbruk-2025.js'];
const urls=files.map(p=>new URL(p,ROOT).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const id of await caches.keys())if(id.startsWith('jonjons-skogsbruksplan-')&&id!==CACHE)await caches.delete(id);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET')return;
 const url=new URL(request.url);if(url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname))return;
 let key;
 if(request.mode==='navigate'&&(url.pathname===ROOT.pathname||url.pathname===ROOT.pathname+'index.html'))key=urls[0];
 else if(urls.includes(url.href))key=url.href;
 if(!key)return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);if(request.mode==='navigate'){try{const fresh=await fetch(request,{cache:'no-store'});if(fresh.ok){await cache.put(key,fresh.clone());return fresh}}catch{}}const cached=await cache.match(key);return cached||fetch(request)})());
});

