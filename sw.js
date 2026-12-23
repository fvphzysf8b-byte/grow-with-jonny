const C='jonny-v159',BUILD=C.slice(7);
const SHELL=["./coco.js?v=159","./assets/leaves/tips.svg","./assets/leaves/between.svg","./assets/leaves/young.svg","./assets/leaves/spots.svg","./assets/leaves/even.svg","./assets/leaves/droop.svg","./mixing.js?v=159","./mixing.css?v=159","./knowledge.js?v=159","./knowledge.css?v=159","./pest-data.js?v=159","./assets/pests/spiderMites.svg","./assets/pests/thrips.svg","./assets/pests/aphids.svg","./assets/pests/fungusGnats.svg","./assets/pests/whitefly.svg","./assets/pests/broadMites.svg","./assets/pests/rootAphids.svg","./assets/pests/mildew.svg","./assets/pests/edges.svg","./beneficials.js?v=159","./beneficials.css?v=159","./dome.js?v=159","./dome.css?v=159","./assets/icons/prices.webp","./assets/icons/stockOut.webp","./assets/icons/today.webp","./assets/icons/device.webp","./harvest-runs.js?v=159","./room-equipment.js?v=159","./assets/icons/airPurifier.webp","./assets/icons/electricPump.webp","./assets/icons/meter.webp","./room-climate.js?v=159","./assets/icons/roomClimate.webp","./assets/icons/microscope.webp","./assets/icons/imageCompare.webp","./microscopy.js?v=159","./microscopy.css?v=159","./stock-editor.js?v=159","./room-log.js?v=159","./room-hints.js?v=159","./prices.js?v=159","./product-icons.js?v=159","./assets/icons/yellowTrap.webp","./assets/icons/blueTrap.webp","./assets/icons/cocoBag.webp","./assets/icons/distilledWater.webp","./assets/icons/phDown.webp","./assets/icons/shopping.webp","./assets/icons/roomTodo.webp","./assets/icons/stockIn.webp","./assets/icons/stock.webp","./assets/icons/stockPlace.webp","./assets/icons/clean.webp","./assets/icons/substrate.webp","./assets/icons/reorder.webp","./assets/icons/stockTransfer.webp","./assets/icons/tidy.webp","./room-todos.js?v=159","./maintenance.js?v=159","./inventory.js?v=159","./inventory.css?v=159","./","./index.html","./manifest.json","./assets/vendor/chart.umd.min.js","./assets/vendor/supabase.js","./icon-192.png?v=41","./icon-512.png?v=41","./apple-touch-icon.png?v=41","./favicon-32.png?v=41","./assets/botanical-fractal.webp","./assets/header-botanical-v75.webp","./assets/tent-view-header.webp","./assets/today-canopy.webp","./assets/today-leaf-shadow.webp","./assets/today-leaf-detail.webp","./assets/light-cannabis.svg","./assets/tent-overview-oxford.webp","./assets/tent-detail-lining.webp","./assets/tent-fabric-homebox.webp","./assets/tent-fabric-silver.webp","./assets/icons/tent.webp","./assets/icons/dryingTent.webp","./assets/icons/enzyme.webp","./assets/icons/lightOff.webp","./assets/icons/action.webp","./assets/icons/defense.webp","./assets/icons/pestTraps.webp","./assets/icons/pestGarlic.webp","./assets/icons/pestNeem.webp","./assets/icons/pestSulfur.webp","./assets/icons/pestNicotine.webp","./assets/icons/pestPurolyte.webp","./assets/icons/phase.webp","./assets/icons/transplant.webp","./assets/icons/training.webp","./assets/icons/feed.webp","./assets/icons/water.webp","./assets/icons/climate-thermometer.webp","./assets/icons/photo.webp","./assets/icons/note.webp","./assets/icons/reminder.webp","./assets/icons/measure.webp","./assets/icons/prune.webp","./assets/icons/net.webp","./assets/icons/germination.webp","./assets/icons/seedling.webp","./assets/icons/veg.webp","./assets/icons/flower.webp","./assets/icons/drying.webp","./assets/icons/curing.webp","./assets/icons/harvest.webp","./assets/icons/problem.webp","./assets/icons/calendar.webp","./assets/icons/strains.webp","./assets/icons/plan.webp","./assets/icons/archive.webp","./assets/icons/export.webp","./assets/icons/import.webp","./assets/icons/delete.webp","./assets/icons/sync.webp","./assets/icons/fan.webp","./assets/icons/circ.webp","./assets/icons/filter.webp","./assets/icons/hum.webp","./assets/icons/dehum.webp","./assets/icons/heat.webp","./assets/icons/ac.webp","./assets/icons/lightOn.webp","./assets/icons/light-on-sun.webp","./assets/icons/irrig.webp","./assets/icons/ctrl.webp","./assets/icons/tools.webp","./assets/icons/inspect.webp","./assets/icons/repeat.webp","./assets/icons/offline.webp"];
// Zuerst im eigenen Stand suchen: Kurz nach einem Update liegt der alte Cache noch daneben
const cached=async key=>await (await caches.open(C)).match(key)||caches.match(key);
const CDN=/(^|\.)cdnjs\.cloudflare\.com$|(^|\.)cdn\.jsdelivr\.net$/;
// cache:'reload' umgeht den HTTP-Cache (GitHub Pages: 10 Min.), damit eine neue Version nicht alte Module übernimmt
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('jonny-')&&k!==C).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const url=new URL(r.url);
  // Cloud-Anfragen (Supabase) nie zwischenspeichern – nur App-Dateien und Bibliotheken
  if(url.origin!==self.location.origin&&!CDN.test(url.hostname))return;
  // App-Seite: zuerst Netz (Updates kommen sofort an), offline aus dem Cache. Eine neuere Seite nicht zu den alten Modulen legen.
  if(r.mode==='navigate'){
    e.respondWith(fetch(r,{cache:'no-cache'}).then(async res=>{if(!res.ok)return await cached('./index.html')||res;
      const copy=res.clone();copy.clone().text().then(html=>html.includes('.js?v='+BUILD+'"')&&caches.open(C).then(c=>c.put('./index.html',copy)));return res}).catch(()=>cached('./index.html')));
    return;
  }
  // Module tragen die Build-Nummer der Seite (?v=…). Passt sie, kommt das Modul aus dem Cache. Sonst muss es zur neueren Seite passen: Netz zuerst.
  const v=url.searchParams.get('v');
  if(v&&/\.(js|css)$/.test(url.pathname)){
    const older=()=>caches.match(r,{ignoreSearch:true});
    e.respondWith(v===BUILD?cached(r).then(hit=>hit||fetch(r)):fetch(r).then(res=>res.ok?res:older().then(hit=>hit||res)).catch(()=>older().then(hit=>hit||Response.error())));
    return;
  }
  e.respondWith(cached(r).then(hit=>{
    const net=fetch(r).then(res=>{if(res&&(res.ok||res.type==='opaque')){const cl=res.clone();caches.open(C).then(c=>c.put(r,cl))}return res}).catch(()=>hit);
    return hit||net;
  }));
});
