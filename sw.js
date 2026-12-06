const C='jonny-v57';
const SHELL=['./','./index.html','./manifest.json','./icon-192.png?v=41','./icon-512.png?v=41','./apple-touch-icon.png?v=41','./favicon-32.png?v=41','./assets/botanical-fractal.webp','./assets/light-cannabis.svg','./assets/tent-fabric-homebox.jpg','./assets/tent-fabric-silver.jpg'];
const CDN=/(^|\.)cdnjs\.cloudflare\.com$|(^|\.)cdn\.jsdelivr\.net$/;
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('jonny-')&&k!==C).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const url=new URL(r.url);
  // Cloud-Anfragen (Supabase) nie zwischenspeichern – nur App-Dateien und Bibliotheken
  if(url.origin!==self.location.origin&&!CDN.test(url.hostname))return;
  // App-Seite: zuerst Netz (Updates kommen sofort an), offline aus dem Cache
  if(r.mode==='navigate'){
    e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{if(!res.ok)return caches.match('./index.html').then(hit=>hit||res);const cl=res.clone();caches.open(C).then(c=>c.put('./index.html',cl));return res}).catch(()=>caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(r).then(hit=>{
    const net=fetch(r).then(res=>{if(res&&(res.ok||res.type==='opaque')){const cl=res.clone();caches.open(C).then(c=>c.put(r,cl))}return res}).catch(()=>hit);
    return hit||net;
  }));
});
