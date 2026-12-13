const C='jonny-v113';
const SHELL=["./assets/icons/shopping.webp", "./assets/icons/roomTodo.webp", "./assets/icons/stockIn.webp", "./assets/icons/stock.webp", "./assets/icons/stockPlace.webp", "./assets/icons/clean.webp", "./assets/icons/substrate.webp", "./assets/icons/reorder.webp", "./assets/icons/stockTransfer.webp", "./assets/icons/tidy.webp", "./room-todos.js", "./storage.js", "./maintenance.js", "./inventory.js", "./inventory.css", "./", "./index.html", "./manifest.json", "./assets/vendor/chart.umd.min.js", "./icon-192.png?v=41", "./icon-512.png?v=41", "./apple-touch-icon.png?v=41", "./favicon-32.png?v=41", "./assets/botanical-fractal.webp", "./assets/header-botanical-v75.webp", "./assets/tent-view-header.webp", "./assets/today-canopy.webp", "./assets/today-leaf-shadow.webp", "./assets/today-leaf-detail.webp", "./assets/light-cannabis.svg", "./assets/tent-overview-oxford.webp", "./assets/tent-detail-lining.webp", "./assets/tent-fabric-homebox.webp", "./assets/tent-fabric-silver.webp", "./assets/icons/tent.webp", "./assets/icons/dryingTent.webp", "./assets/icons/enzyme.webp", "./assets/icons/lightOff.webp", "./assets/icons/action.webp", "./assets/icons/defense.webp", "./assets/icons/pestTraps.webp", "./assets/icons/pestGarlic.webp", "./assets/icons/pestNeem.webp", "./assets/icons/pestSulfur.webp", "./assets/icons/pestNicotine.webp", "./assets/icons/pestPurolyte.webp", "./assets/icons/phase.webp", "./assets/icons/transplant.webp", "./assets/icons/training.webp", "./assets/icons/feed.webp", "./assets/icons/water.webp", "./assets/icons/climate-thermometer.webp", "./assets/icons/photo.webp", "./assets/icons/note.webp", "./assets/icons/reminder.webp", "./assets/icons/measure.webp", "./assets/icons/prune.webp", "./assets/icons/net.webp", "./assets/icons/germination.webp", "./assets/icons/seedling.webp", "./assets/icons/veg.webp", "./assets/icons/flower.webp", "./assets/icons/drying.webp", "./assets/icons/curing.webp", "./assets/icons/harvest.webp", "./assets/icons/problem.webp", "./assets/icons/calendar.webp", "./assets/icons/strains.webp", "./assets/icons/plan.webp", "./assets/icons/archive.webp", "./assets/icons/export.webp", "./assets/icons/import.webp", "./assets/icons/delete.webp", "./assets/icons/sync.webp", "./assets/icons/fan.webp", "./assets/icons/circ.webp", "./assets/icons/filter.webp", "./assets/icons/hum.webp", "./assets/icons/dehum.webp", "./assets/icons/heat.webp", "./assets/icons/ac.webp", "./assets/icons/lightOn.webp", "./assets/icons/light-on-sun.webp", "./assets/icons/irrig.webp", "./assets/icons/ctrl.webp", "./assets/icons/tools.webp", "./assets/icons/inspect.webp", "./assets/icons/repeat.webp", "./assets/icons/offline.webp"];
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
