const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tests = [];
const test = (name, run) => { if (!process.env.TEST_FILTER || name.includes(process.env.TEST_FILTER)) tests.push({ name, run }); };
let browser;
async function isolated(run, { cloudLib = false, hasTouch = false, timezoneId, startErrors = false } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true, hasTouch, ...(timezoneId ? { timezoneId } : {}) });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin !== 'http://jonny.test') return route.abort();
    // Supabase liegt lokal; ohne cloudLib laufen die Tests wie bisher ohne Cloud-Bibliothek (kein Anmelde-Hinweis)
    if (!cloudLib && url.pathname === '/assets/vendor/supabase.js') return route.fulfill({ status: 404 });
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const localPath = path.join(root, file);
    if (!localPath.startsWith(root + path.sep) || !fs.existsSync(localPath)) return route.fulfill({ status: 404 });
    const contentType = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : file.endsWith('.html') ? 'text/html' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.webp') ? 'image/webp' : 'application/octet-stream';
    return route.fulfill({ contentType, body: fs.readFileSync(localPath) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto('http://jonny.test/');
    await page.locator('.tabbar').waitFor();
    await page.evaluate(async () => {
      await put({ id: 'a', type: 'env', kind: 'grow', name: 'Zelt A', schedule: '18/6' });
      await put({ id: 'b', type: 'env', kind: 'grow', name: 'Zelt B', schedule: '12/12' });
      await put({ id: 'dry', type: 'env', kind: 'dry', name: 'Trockenzelt' });
      await put({ id: 'plant', type: 'plant', name: 'Testpflanze', envId: 'a', phases: { veg: addDays(ymd(), -20) }, created: nowLocal() });
      await put({ id: 'jar', type: 'plant', name: 'Im Glas', envId: null, phases: { curing: addDays(ymd(), -2) }, created: nowLocal() });
      await put({ id: 'log', type: 'log', envId: 'a', plantIds: ['plant'], date: nowLocal(), acts: [], note: 'Testnotiz', photos: [] });
      render();
    });
    await run(page, context);
    if (!startErrors) assert.deepEqual(errors, [], 'Keine unbehandelten Browserfehler');
  } finally { await context.close(); }
}

/* Seit 2.19 ist die 3D-Ansicht auf schmalen Bildschirmen zunächst zugeklappt */
async function openScene(page){const button=page.locator('.sim-scene-toggle');if(await button.getAttribute('aria-expanded')==='false')await button.click();}
async function saveSheet(page){await page.locator('.overlay [data-s]').click();await page.locator('.overlay').waitFor({state:'hidden'});}
async function answerDialog(page,key){await page.locator(`.dlgbg [data-k=${key}]`).click();await page.locator('.dlgbg').waitFor({state:'detached'});}

// Parse every inline script as well as the service worker before browser work.
test('JavaScript syntax', async () => {
  for (const script of appSource.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(script[1]);
  new vm.Script(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'));
  new vm.Script(fs.readFileSync(path.join(root, 'inventory.js'), 'utf8'));
  for(const name of ['harvest-runs.js','maintenance.js','room-todos.js','product-icons.js','prices.js','room-log.js','room-hints.js','action-hints.js','room-equipment.js','room-climate.js','stock-editor.js','dome.js','pest-data.js','compat.js','beneficials.js','mixing.js','coco.js','leaves.js','guides.js','knowledge.js','tutorials.js','ai-share.js','trichomes.js','microscopy.js','pot3d-model.js','pot3d-data.js','pot3d-tent.js','tent-plants.js','pot3d-scene.js','view3d.js','light3d-model.js','light3d-scene.js','light3d.js','pot3d.js','tent3d-air-model.js','tent3d-air-tent.js','tent3d-air-worker.js','tent3d-air-scene.js','tent3d-air.js','room3d-model.js','room3d.js'])new vm.Script(fs.readFileSync(path.join(root,name),'utf8'));
});
test('Navigation, views and light/dark layouts', () => isolated(async page => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ['light', 'dark']) {
      for (const route of [{ v: 'today' }, { v: 'garden' }, { v: 'gallery' }, { v: 'more' }, { v: 'cal' }, { v: 'mixes' }, { v: 'strains' }, { v: 'pests' }, { v: 'beneficials' }, { v: 'mildew' }, { v: 'compat' }, { v: 'tutorials' }, { v: 'simulation' }, { v: 'simulation', sim: 'light' }, { v: 'knowledge' }, { v: 'knowledge', id: 'duengervergleich' }, { v: 'knowledge', id: 'mischen' }, ...['coco', 'coco-rhythmus', 'coco-topf', 'coco-blaetter', 'coco-ernte', 'dome', 'messgeraete', 'trichome', 'blatt-mikroskop', 'mikroskop-mac'].map(id => ({ v: 'knowledge', id })), { v: 'archive' }, ...['plants', 'log', 'charts', 'gallery', 'equip'].map(tab => ({ v: 'env', id: 'a', tab })), ...['log', 'charts', 'gallery', 'info'].map(tab => ({ v: 'plant', id: 'plant', tab }))]) {
        await page.evaluate(({ theme, route }) => { setTheme(theme); go(route); }, { theme, route });
        assert.equal(await page.locator('.tabbar').count(), 1);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${theme} ${width} ${route.v}/${route.tab || ''}: kein horizontaler Überlauf`);
      }
    }
  }
}));
test('Create/edit/reload tents and plants', () => isolated(async page => {
  await page.evaluate(() => editEnv());
  await page.locator('.overlay [name=name]').fill('Neues Zelt <A>');
  await saveSheet(page);
  const eid = await page.evaluate(() => envs().find(e => e.name === 'Neues Zelt <A>').id);
  await page.evaluate(id => editPlant(null, id), eid);
  await page.locator('.overlay [name=name]').fill('Neue Pflanze');
  await saveSheet(page);
  await page.reload();
  await page.locator('.tabbar').waitFor();
  assert.ok(await page.evaluate(id => all('plant').some(p => p.name === 'Neue Pflanze' && p.envId === id), eid));
}));
test('Changing a task tent clears its old plant scope', () => isolated(async page => {
  await page.evaluate(async () => { await put({ id: 'task', type: 'task', title: 'Kontrolle', envId: 'a', plantIds: ['plant'], done: false }); editTask(get('task')); });
  await page.locator('.overlay [name=env]').selectOption('b');
  await saveSheet(page);
  assert.equal(await page.evaluate(() => get('task').envId), 'b');
  assert.ok(await page.evaluate(() => !get('task').plantIds?.length), 'Alte Pflanzenauswahl darf nicht im neuen Zelt verbleiben');
}));
test('Editing a curing plant keeps its location', () => isolated(async page => {
  await page.evaluate(() => editPlant(get('jar')));
  await page.locator('.overlay [name=notes]').fill('Neue Notiz');
  await saveSheet(page);
  assert.equal(await page.evaluate(() => get('jar').envId), null, 'Bearbeiten darf keine Pflanze aus den Gläsern in ein Zelt verschieben');
}));
test('Curing notes keep their plant and no-tent context', () => isolated(async page => {
  await page.evaluate(() => editLog({ envId: null, plantIds: ['jar'] }));
  await page.locator('.overlay [name=note]').fill('Curing-Kontrolle');
  await saveSheet(page);
  assert.deepEqual(await page.evaluate(() => { const l = all('log').find(l => l.note === 'Curing-Kontrolle'); return [l.envId, l.plantIds]; }), [null, ['jar']]);
}));
test('Quick feeding opens a prefilled form and saves only on confirmation', () => isolated(async page => {
 await page.evaluate(async () => {
  await put({id:'lastfeed',type:'log',envId:'a',plantIds:['plant'],date:nowLocal(),
   acts:['water','feed'],nutrients:[{name:'Testmix',dose:2,unit:'ml/L'}],mixName:'Letzter Mix',photos:[]});
  go({v:'env',id:'a',tab:'plants'});
 });
 const button=page.locator('.tent-actions [data-action=feed]');
 const count=()=>page.evaluate(() => all('log').filter(l=>l.acts.includes('feed')).length);
 await button.click();
 assert.equal(await page.locator('.overlay [name=nname]').inputValue(),'Testmix');
 assert.equal(await count(),1);
 await page.locator('.overlay [data-x]').click();
 assert.equal(await count(),1);
 await button.click();
 await saveSheet(page);
 assert.equal(await count(),2);
}));
test('Feeding editor preserves the configured measurements, the amount stays optional', () => isolated(async page => {
  await page.evaluate(() => editLog({ envId: 'a', acts: ['feed'] }));
  assert.equal(await page.locator('.overlay [name=w_amount]').inputValue(), '', 'Die Gießmenge ist nie vorbelegt');
  assert.equal(await page.locator('.overlay [name=w_ph]').inputValue(), '5.8');
  assert.equal(await page.locator('.overlay [name=w_ecin]').inputValue(), '500');
  await page.locator('.overlay [name=nname]').fill('Testdünger');
  await page.locator('.overlay [name=ndose]').fill('2');
  await page.locator('.overlay [name=w_ec]').fill('1400');
  await saveSheet(page);
  await page.reload(); await page.locator('.tabbar').waitFor();
  assert.deepEqual(await page.evaluate(() => { const l = all('log').find(l => l.acts.includes('feed')); return [l.water.ph, l.water.ec, l.nutrients[0].dose, 'amount' in l.water]; }), [5.8, 1400, 2, false]);
}));
test('Failed task actions stay pending', () => isolated(async page => {
  await page.evaluate(async () => { await put({ id: 'task', type: 'task', title: 'Düngen', act: 'feed', envId: 'b', done: false, due: ymd(), repeat: 7 }); toggleTask('task'); });
  assert.equal(await page.evaluate(() => get('task').done), false, 'Ein fehlgeschlagener Eintrag darf die Erinnerung nicht erledigen');
  assert.equal(await page.evaluate(() => all('task').length), 1);
}));
test('Task editor cancellation, completion, repetition and undo', () => isolated(async page => {
  await page.evaluate(async () => { await put({ id: 'task', type: 'task', title: 'Düngen', act: 'feed', envId: 'a', done: false, due: ymd(), repeat: 7 }); toggleTask('task'); });
  await page.locator('.overlay').waitFor();
  await page.locator('.overlay [data-x]').click();
  assert.equal(await page.evaluate(() => get('task').done), false, 'Abbrechen darf die Erinnerung nicht erledigen');
  assert.equal(await page.evaluate(() => all('task').length), 1);
  await page.evaluate(() => toggleTask('task'));
  await page.locator('.overlay [name=nname]').fill('Testdünger');
  await page.locator('.overlay [name=ndose]').fill('2');
  await saveSheet(page);
  assert.ok(await page.evaluate(() => { const t = get('task'); return t.done && get(t.logId)?.acts.includes('feed') && get(t.nextId)?.due === addDays(t.due, 7); }));
  await page.evaluate(() => { toggleTask('task'); });
  await answerDialog(page, 'drop');
  await page.waitForFunction(()=>!get('task').done);
  assert.equal(await page.evaluate(() => all('task').length), 1);
  assert.equal(await page.evaluate(() => all('log').filter(l => l.acts.includes('feed')).length), 0);
}));
test('Direct task actions and plain reminders can complete and undo', () => isolated(async page => {
  await page.evaluate(async () => {
    await put({ id: 'mix', type: 'mix', name: 'Testmix', items: [{ name: 'Testdünger', dose: 2, unit: 'ml/L' }] });
    await put({ id: 'direct', type: 'task', title: 'Düngen', act: 'feed', envId: 'a', mixId: 'mix', done: false });
    await put({ id: 'plain', type: 'task', title: 'Kontrolle', done: false, due: ymd(), repeat: 1 });
    await toggleTask('direct'); await toggleTask('plain');
  });
  assert.ok(await page.evaluate(() => get('direct').done && get(get('direct').logId)?.mixName === 'Testmix'));
  assert.ok(await page.evaluate(() => get('plain').done && get(get('plain').nextId)?.due === addDays(ymd(), 1)));
  await page.evaluate(() => { toggleTask('plain'); toggleTask('direct'); });
  await answerDialog(page, 'drop');
  await page.waitForFunction(()=>!get('plain').done&&!get('direct').done);
  assert.equal(await page.evaluate(() => all('task').length), 2);
  assert.equal(await page.evaluate(() => all('log').length), 1);
}));
test('Climate reminders finish only after saving their tent', () => isolated(async page => {
  await page.evaluate(async () => { await put({ id: 'task', type: 'task', title: 'Klima', act: 'env', envId: 'a', done: false }); toggleTask('task'); });
  await page.locator('.overlay').waitFor(); await page.locator('.overlay [data-x]').click();
  assert.equal(await page.evaluate(() => get('task').done), false);
  await page.evaluate(() => toggleTask('task'));
  await page.locator('.overlay [name=t]').fill('24');
  await page.locator('.overlay [name=h]').fill('60');
  await saveSheet(page);
  assert.ok(await page.evaluate(() => get('task').done && get(get('task').logId)?.env?.temp === 24));
}));
test('Climate reminder rolls back both records on storage failure and saves once on retry', () => isolated(async page => {
  await page.evaluate(async () => {
    await putFormItems([{id:'task',type:'task',title:'Klimakontrolle',act:'env',envId:'a',done:false}]);
    const transaction=idb.transaction.bind(idb);
    window.restoreTransactions=()=>{idb.transaction=transaction};
    idb.transaction=(stores,mode)=>{
      const tx=transaction(stores,mode);
      if(mode==='readwrite'&&stores.includes('items')&&stores.includes('outbox'))queueMicrotask(()=>tx.abort());
      return tx;
    };
    toggleTask('task');
  });
  await page.locator('.overlay [name=t]').fill('24');
  await page.locator('.overlay [name=h]').fill('60');
  await page.locator('.overlay [data-s]').click();
  await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();
  assert.equal(await page.locator('.overlay [name=t]').inputValue(),'24');
  assert.deepEqual(await page.evaluate(()=>[get('task').done, all('log').filter(l=>l.env?.temp===24).length]),[false,0]);
  await page.evaluate(()=>window.restoreTransactions());
  await saveSheet(page);
  await page.reload();await page.locator('.tabbar').waitFor();
  assert.deepEqual(await page.evaluate(()=>[get('task').done,get(get('task').logId)?.env?.temp,all('log').filter(l=>l.env?.temp===24).length]),[true,24,1]);
}));
test('Backup round-trip includes separately uploaded cover photos', () => isolated(async page => {
  await page.evaluate(async () => { const blob = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="green"/></svg>'], { type: 'image/svg+xml' }); await putPhoto(blob, 'cover-only'); const e = get('a'); e.cover = 'cover-only'; await put(e); });
  const downloadPromise = page.waitForEvent('download');
  await page.evaluate(() => exportData());
  const download = await downloadPromise;
  const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  assert.ok(backup.photos['cover-only'], 'Titelbilder ohne Tagebucheintrag müssen im Backup enthalten sein');
  await page.evaluate(async json => { await clearLocal(); window.importPromise = importData(new File([json], 'backup.json', { type: 'application/json' })); }, JSON.stringify(backup));
  await page.locator('.dlgbg [data-k=ok]').click();
  await page.evaluate(() => window.importPromise);
  assert.ok(await page.evaluate(async () => get('a').cover === 'cover-only' && (await getPhoto('cover-only'))?.size > 0));
}));
test('Removing a log photo preserves an explicitly selected cover', () => isolated(async page => {
  await page.evaluate(async () => { await putPhoto(new Blob(['cover'],{type:'image/png'}),'cover'); const e=get('a');e.cover='cover';await put(e);const l=get('log');l.photos=['cover'];await put(l);editLog(l); });
  await page.locator('.overlay .photos .x').click();
  await saveSheet(page);
  assert.ok(await page.evaluate(async()=>!!(await getPhoto(get('a').cover))), 'Das Titelbild darf nicht mit dem Tagebuchfoto verschwinden');
}));
test('Replacing an imported photo invalidates its displayed URL', () => isolated(async page => {
  assert.ok(await page.evaluate(async()=>{await putPhoto(new Blob(['old']),'same-photo');const first=await photoURL('same-photo');await putPhoto(new Blob(['new']),'same-photo');return first!==await photoURL('same-photo');}), 'Ein ersetztes Foto muss ohne Neuladen aktualisiert werden');
}));
test('Service worker activation preserves unrelated caches', async () => {
  const listeners={},deleted=[];
  const self={addEventListener:(k,f)=>listeners[k]=f,skipWaiting(){},clients:{claim(){}}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),{self,caches:{keys:async()=>['jonny-v1','another-app-cache'],delete:async k=>deleted.push(k)}});
  let done;listeners.activate({waitUntil:p=>done=p});await done;assert.deepEqual(deleted,['jonny-v1']);
});
test('IndexedDB promises reject an aborted transaction', () => isolated(async page => {
  const rejected = await page.evaluate(async () => {
    try { await req('items', 'readwrite', store => { const request = store.put({ id: 'abort-test', type: 'env' }); request.addEventListener('success', () => store.transaction.abort()); return request; }); return false; }
    catch { return true; }
  });
  assert.equal(rejected, true, 'Ein erfolgreicher Request ist noch keine erfolgreich abgeschlossene Transaktion');
}));
test('Service worker keeps a valid offline page after an HTTP error', async () => {
  const listeners = {}; const writes = [];
  const fallback = new Response('offline app', { status: 200 });
  const worker = { addEventListener: (name, cb) => listeners[name] = cb, skipWaiting() {}, clients: { claim() {} }, location: { origin: 'https://jonny.test', href: 'https://jonny.test/app/sw.js' } };
  const context = { self: worker, URL, Promise, caches: { open: async () => ({ put: async (...args) => writes.push(args), match: async () => undefined }), match: async () => fallback }, fetch: async () => new Response('Service unavailable', { status: 503 }) };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), context);
  let response;
  listeners.fetch({ request: { method: 'GET', mode: 'navigate', url: 'https://jonny.test/' }, respondWith: p => response = p });
  await response;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(writes.length, 0, 'HTTP-Fehler dürfen die funktionierende Offline-Seite nicht überschreiben');
  context.fetch = async () => { throw new Error('offline'); };
  listeners.fetch({ request: { method: 'GET', mode: 'navigate', url: 'https://jonny.test/' }, respondWith: p => response = p });
  assert.equal(await response, fallback);
});

test('Update 1.0.73: page and modules always belong to the same build', async () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), build = html.match(/const APP_BUILD=(\d+)/)[1];
  const files = [...html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"/]+\.(?:js|css))(\?v=\d+)?"/g)];
  assert.ok(files.length > 20);
  for (const [, file, version] of files) { assert.equal(version, '?v=' + build, file + ' braucht die Build-Nummer'); assert.ok(sw.includes(`"./${file}?v=${build}"`), file + ' fehlt offline'); }
  const listeners = {}, writes = [], stored = { ['./mixing.js?v=' + build]: 'altes Modul', './index.html': 'alte Seite' };
  const find = async (key, { ignoreSearch } = {}) => { const wanted = key.url ? './' + key.url.split('/app/')[1] : key, plain = name => ignoreSearch ? name.split('?')[0] : name; return stored[Object.keys(stored).find(name => plain(name) === plain(wanted))]; };
  let online = true;
  const worker = { addEventListener: (name, cb) => listeners[name] = cb, skipWaiting() {}, clients: { claim() {} }, location: { origin: 'https://jonny.test', href: 'https://jonny.test/app/sw.js' } };
  const page = v => new Response(`<script src="mixing.js?v=${v}"></script>`), next = Number(build) + 1;
  let served = page(build);
  vm.runInNewContext(sw, { self: worker, URL, Response, caches: { open: async () => ({ match: find, put: async key => writes.push(key) }), match: find }, fetch: async r => { if (!online) throw new Error('offline'); return r.mode === 'navigate' ? served : new Response('vom Server'); } });
  const load = async (url, mode) => { let result; listeners.fetch({ request: { method: 'GET', mode, url: 'https://jonny.test/app/' + url }, respondWith: p => result = p }); const r = await result; await new Promise(done => setTimeout(done, 20)); return r; };
  assert.equal(await load('mixing.js?v=' + build), 'altes Modul', 'Gleicher Stand: ohne Netz aus dem Cache');
  assert.equal(await (await load('mixing.js?v=' + next)).text(), 'vom Server', 'Neuere Seite bekommt nie ein altes Modul');
  await load('', 'navigate'); assert.deepEqual(writes, ['./index.html']);
  served = page(next); await load('', 'navigate'); assert.equal(writes.length, 1, 'Eine neuere Seite nicht neben die alten Module legen');
  online = false;
  assert.equal(await load('mixing.js?v=' + next), 'altes Modul'); assert.equal(await load('', 'navigate'), 'alte Seite');
});
test('Update 1.0.73: a failed start reloads once and then explains itself', () => isolated(async (page, context) => {
  await context.route('**/maintenance.js*', route => route.abort());
  await page.goto('http://jonny.test/').catch(() => {});
  await page.locator('.start-problem').waitFor({ timeout: 12000 });
  assert.match(await page.locator('.start-problem').innerText(), /Deine Daten sind noch da/);
  await context.unroute('**/maintenance.js*');
  await page.locator('.start-problem button').click(); await page.locator('.tabbar').waitFor();
  assert.equal(await page.evaluate(() => get('a').name), 'Zelt A');
}, { startErrors: true }));
test('Tiefenprüfung 1.0.73: saving waits for photos that are still being processed', () => isolated(async page => {
  const files = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 20; const real = shrink; window.shrink = async (...a) => { await new Promise(r => setTimeout(r, 120)); return real(...a); }; return c.toDataURL('image/png').split(',')[1]; });
  const pick = n => page.locator('.overlay #phs input[type=file]').setInputFiles(Array.from({ length: n }, (_, i) => ({ name: i + '.png', mimeType: 'image/png', buffer: Buffer.from(files, 'base64') })));
  const stored = () => page.evaluate(async () => (await req('photos', 'readonly', s => s.getAllKeys())).length);
  await page.evaluate(() => editLog({ envId: 'a', acts: [] })); await pick(4); await page.locator('.overlay [name=note]').fill('Vier Fotos'); await saveSheet(page);
  assert.deepEqual(await page.evaluate(async () => { const l = all('log').find(l => l.note === 'Vier Fotos'); return [l.photos.length, (await req('items', 'readonly', s => s.get(l.id))).photos.length]; }), [4, 4], 'Alle gewählten Fotos gehören zum Eintrag');
  assert.equal(await stored(), 4);
  await page.evaluate(() => editLog({ envId: 'a', acts: [] })); await pick(3); await page.waitForTimeout(150); await page.locator('.overlay [data-x]').click(); await page.waitForTimeout(500);
  assert.equal(await stored(), 4, 'Nach dem Abbrechen bleibt kein Foto zurück');
}));
test('Tiefenprüfung 1.0.73: cloud data does not interrupt typing', () => isolated(async page => {
  await page.evaluate(() => go({ v: 'inventory', tab: 'stock' }));
  const field = page.locator('[data-inventory-search]'); await field.click(); await page.keyboard.type('Co');
  await page.evaluate(async () => { await localPut({ id: 'neu', type: 'stockProduct', name: 'Coco neu', unit: 'Stück', updated: 5 }); renderCloud(); });
  await page.keyboard.type('co'); assert.equal(await field.inputValue(), 'Coco'); assert.ok(await field.evaluate(n => n === document.activeElement));
  await page.evaluate(() => { go({ v: 'addon', id: 'x' }); });
  await page.evaluate(async () => { await put({ id: 'z', type: 'addon', name: 'Zusatz', interval: 7, tank: 40, phases: [], options: [{ name: 'A', dose: 2 }] }); go({ v: 'addon', id: 'z' }); });
  const calc = page.locator('.calcrow input'); await calc.click(); await calc.fill('2');
  await page.evaluate(async () => { await localPut({ ...get('z'), name: 'Vom anderen Gerät' }); renderCloud(); });
  await page.keyboard.type('5'); assert.equal(await calc.inputValue(), '25'); await page.keyboard.press('Tab');
  await page.locator('.header-title:has-text("Vom anderen Gerät")').waitFor(); assert.equal(await page.evaluate(() => calcL()), 25);
}));
test('Tiefenprüfung 1.0.73: a changed light date shows the setting of that day', () => isolated(async page => {
  await page.evaluate(async () => { const lamp = { id: 'l', name: 'LED', maxWatt: 720, dimmable: true, percent: 100, enabled: true, started: '', measuredWatt: null }; await put({ ...get('a'), lamps: [lamp], lightingBase: [lamp] }); await putFormItems(lightingRecords(get('a'), [{ ...lamp, percent: 60 }], addDays(ymd(), -3) + 'T10:00', [], '')); editLighting('a'); });
  const percent = page.locator('.overlay [data-lamp-percent]'), date = page.locator('.overlay [data-light-date]'), day = n => page.evaluate(n => addDays(ymd(), n) + 'T10:00', n);
  assert.equal(await percent.inputValue(), '60'); await date.fill(await day(-10)); await date.dispatchEvent('change'); assert.equal(await percent.inputValue(), '100', 'Damals galten 100 %');
  await percent.fill('80'); await date.fill(await day(-1)); await date.dispatchEvent('change'); assert.equal(await percent.inputValue(), '80', 'Eigene Eingaben bleiben stehen');
}));
test('Tiefenprüfung 1.0.73: deleting a plant or tent is all or nothing', () => isolated(async page => {
  await page.evaluate(async () => { const photo = await putPhoto(new Blob(['x'], { type: 'image/jpeg' })); await put({ id: 'only', type: 'log', envId: 'a', plantIds: ['plant'], date: nowLocal(), acts: [], note: 'Nur diese', photos: [photo] }); await put({ id: 'climate', type: 'log', envId: 'b', plantIds: [], date: nowLocal(), acts: ['env'], env: { temp: 22, rh: 50 }, photos: [] }); await put({ id: 'tb', type: 'task', title: 'Prüfen', envId: 'b', due: ymd(), done: false }); window.kept = photo; window.realSave = putFormItems; });
  const remove = async route => { await page.evaluate(route => { go(route); (route.v === 'env' ? envMenu : plantMenu)(); }, route); await page.locator('.dlgbg [data-k=del]').click(); await answerDialog(page, 'ok'); };
  await page.evaluate(() => { window.putFormItems = async () => { throw new Error('voll'); }; });
  await remove({ v: 'plant', id: 'plant', tab: 'log' }); await page.locator('.toast:has-text("Speichern fehlgeschlagen")').waitFor();
  assert.deepEqual(await page.evaluate(async () => [!!get('plant'), get('only').plantIds, !!(await getPhoto(kept))]), [true, ['plant'], true]);
  await remove({ v: 'env', id: 'b', tab: 'plants' }); await page.waitForTimeout(50); assert.deepEqual(await page.evaluate(() => [!!get('b'), !!get('climate'), get('tb').envId]), [true, true, 'b']);
  await page.evaluate(() => { window.putFormItems = realSave; });
  await remove({ v: 'plant', id: 'plant', tab: 'log' }); await page.waitForFunction(() => !get('plant')); await page.waitForTimeout(50);
  assert.deepEqual(await page.evaluate(async () => [!!get('only'), !!get('log'), !!(await req('photos', 'readonly', s => s.get(kept)))]), [false, false, false]);
  await remove({ v: 'env', id: 'b', tab: 'plants' }); await page.waitForFunction(() => !get('b')); assert.deepEqual(await page.evaluate(() => [!!get('climate'), get('tb').envId]), [false, null]);
}));
test('Tiefenprüfung 1.0.73: add-on plans from creation to deletion', () => isolated(async page => {
  await page.evaluate(() => { go({ v: 'plans' }); editAddon(); });
  await page.locator('.overlay [name=aname]').fill('Wurzelbooster'); await page.locator('.overlay [data-s]').click(); await page.locator('.toast:has-text("mindestens ein Produkt")').waitFor();
  await page.locator('.overlay [name=oname]').fill('A'); await page.locator('.overlay [name=odose]').fill('2.5'); await page.locator('.overlay [data-addo]').click(); await page.locator('.overlay [data-rmo]').nth(1).click(); await page.locator('.overlay [data-ph=flower]').click(); await saveSheet(page);
  const id = await page.evaluate(() => R.id); assert.deepEqual(await page.evaluate(id => [get(id).options, get(id).phases], id), [[{ name: 'A', dose: 2.5 }], ['seedling', 'veg']]);
  await page.locator('.chips .chip:has-text("Zelt A")').click(); assert.equal(await page.evaluate(id => get('a').addonIds.includes(id) && addonStatus(get('a'), get(id)).due, id), true);
  await page.evaluate(() => { addonMenu(); }); await page.locator('.dlgbg [data-k=del]').click(); await answerDialog(page, 'ok');
  assert.deepEqual(await page.evaluate(id => [!!get(id), get('a').addonIds, R.v], id), [false, [], 'plans']);
}));
test('Tiefenprüfung 1.0.73: calendar years, colour mode and strain library', () => isolated(async page => {
  await page.evaluate(() => { go({ v: 'cal' }); R.month = '2026-12'; render(); });
  await page.getByLabel('Nächster Monat').click(); assert.match(await page.locator('.calhead').innerText(), /Januar 2027/); await page.getByLabel('Vorheriger Monat').click(); assert.match(await page.locator('.calhead').innerText(), /Dezember 2026/);
  await page.emulateMedia({ colorScheme: 'light' }); await page.evaluate(() => setTheme('auto')); const mode = () => page.evaluate(() => document.documentElement.dataset.theme);
  assert.equal(await mode(), 'light'); await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await page.evaluate(async () => { await put({ ...get('plant'), strain: ' Northern Lights ' }); await put({ ...get('jar'), strain: 'northern lights' }); go({ v: 'strains' }); importStrains(); });
  assert.deepEqual(await page.evaluate(() => strains().map(s => s.name)), ['Northern Lights'], 'Groß- und Kleinschreibung ergibt eine Sorte');
  await page.evaluate(() => editStrain(strains()[0])); await page.locator('.overlay [name=name]').fill('NL 5'); await saveSheet(page); assert.deepEqual(await page.evaluate(() => [get('plant').strain, get('jar').strain]), ['NL 5', 'NL 5']);
  await page.evaluate(() => editStrain(strains()[0])); await page.locator('.overlay [data-delst]').click(); await answerDialog(page, 'ok'); assert.deepEqual(await page.evaluate(() => [strains().length, get('plant').strain]), [0, 'NL 5']);
}));
test('Tagebuch und Galerie laden seitenweise nach', () => isolated(async page => {
  await page.evaluate(async () => {
    for (let i = 0; i < 150; i++) await put({ id: 'big' + i, type: 'log', envId: 'a', plantIds: ['plant'], date: addDays(ymd(), -i) + 'T08:00', acts: [], note: 'E' + i, photos: [] });
    R = { v: 'plant', id: 'plant', tab: 'log' };
    render();
  });
  const entries = () => page.locator('.log-entry').count();
  assert.equal(await entries(), 60, 'Erste Seite zeigt 60 Einträge');
  const more = page.locator('button:has-text("Weitere Einträge anzeigen")');
  assert.equal(await more.count(), 1, 'Nachladen wird angeboten');
  await more.click();
  assert.equal(await entries(), 120, 'Nachladen zeigt die nächsten 60');
  await more.click();
  assert.equal(await entries(), 151, 'Letzte Seite zeigt alle Einträge');
  assert.equal(await more.count(), 0, 'Am Ende verschwindet der Knopf');
  await page.locator('.lfbar .chip').first().click();
  assert.equal(await page.evaluate(() => R.lim), 0, 'Ein Filterwechsel beginnt wieder auf Seite 1');
  await page.evaluate(() => { R.lim = 120; render(); });
  await page.locator('.tabs .tab:has-text("Galerie")').click();
  assert.equal(await page.evaluate(() => R.lim), 0, 'Ein Reiterwechsel beginnt wieder auf Seite 1');
}));

test('Wiederholte Erinnerungen rücken in die Zukunft', () => isolated(async page => {
  const next = await page.evaluate(async () => {
    await put({ id: 'rep', type: 'task', title: 'Enzyme', done: false, due: addDays(ymd(), -30), repeat: 7, created: nowLocal() });
    await toggleTask('rep');
    const created = all('task').find(t => t.id !== 'rep');
    return { due: created && created.due, today: ymd() };
  });
  assert.ok(next.due > next.today, `Nächste Fälligkeit ${next.due} muss nach ${next.today} liegen`);
}));

test('Klima speichert nur Temperatur und Luftfeuchte', () => isolated(async page => {
  const saved = await page.evaluate(async () => {
    quickClimate('a');
    await new Promise(r => setTimeout(r, 200));
    const overlay = document.querySelector('.overlay');
    overlay.querySelector('[name=t]').value = '24';
    overlay.querySelector('[name=h]').value = '55';
    overlay.querySelector('[data-s]').click();
    await new Promise(r => setTimeout(r, 300));
    const log = all('log').filter(l => l.env).sort((x, y) => y.date.localeCompare(x.date))[0];
    return log.env;
  });
  assert.deepEqual(saved, { temp: 24, rh: 55 }, 'Keine PPFD-, CO₂- oder DLI-Werte mehr');
}));

test('Messwerte alter Einträge bleiben beim Bearbeiten erhalten', () => isolated(async page => {
  const kept = await page.evaluate(async () => {
    await put({ id: 'alt', type: 'log', envId: 'a', plantIds: [], date: ymd() + 'T10:00', acts: ['env'], env: { temp: 20, rh: 50, ppfd: 600, co2: 900, dli: 25 }, photos: [] });
    editLog(get('alt'));
    await new Promise(r => setTimeout(r, 250));
    const overlay = document.querySelector('.overlay');
    overlay.querySelector('[name=v_temp]').value = '21';
    overlay.querySelector('[data-s]').click();
    await new Promise(r => setTimeout(r, 350));
    return get('alt').env;
  });
  assert.deepEqual(kept, { temp: 21, rh: 50, ppfd: 600, co2: 900, dli: 25 }, 'Alte Zusatzwerte werden nicht stillschweigend gelöscht');
}));

test('Farbrollen greifen auch in neu geöffneten Fenstern', () => isolated(async page => {
  const colored = await page.evaluate(async () => {
    editLog({ envId: 'a' });
    await new Promise(r => setTimeout(r, 250));
    const sections = [...document.querySelectorAll('.overlay .sec')].filter(x => x.dataset.color).length;
    const buttons = [...document.querySelectorAll('.overlay button[data-act]')].filter(x => x.dataset.color).length;
    return { sections, buttons };
  });
  assert.ok(colored.sections > 0 && colored.buttons > 0, `Abschnitte und Aktionen bekommen ihre Farbe: ${JSON.stringify(colored)}`);
}));

test('Ein älterer Stand aus der Cloud überschreibt keine neueren Daten', () => isolated(async page => {
  const result = await page.evaluate(async () => {
    const zelt = { id: 'a', type: 'env', kind: 'grow', name: 'Zelt A', schedule: '18/6', lightOn: '17:00', lightOff: '05:00', planId: 'plan_x', updated: 5000 };
    await localPut(zelt);
    outbox.clear();
    const alt = { id: 'a', type: 'env', kind: 'grow', name: 'Zelt A', schedule: '18/6', updated: 3000 };
    const uebernommen = await applyRow({ id: 'a', type: 'env', data: alt, deleted: false });
    return { uebernommen, zelt: get('a'), erneutGemeldet: outbox.has('i:a') };
  });
  assert.equal(result.uebernommen, false, 'Der ältere Datensatz wird nicht angewendet');
  assert.equal(result.zelt.lightOn, '17:00', 'Die Lichtzeiten bleiben erhalten');
  assert.equal(result.zelt.lightOff, '05:00', 'Die Lichtzeiten bleiben erhalten');
  assert.equal(result.zelt.planId, 'plan_x', 'Der zugeordnete Düngeplan bleibt erhalten');
  assert.equal(result.zelt.updated, 5000, 'Der neuere Zeitstempel bleibt stehen');
  assert.ok(result.erneutGemeldet, 'Der neuere lokale Stand wird erneut zum Hochladen vorgemerkt');
}));

test('Ein neuerer Stand aus der Cloud wird weiterhin übernommen', () => isolated(async page => {
  const result = await page.evaluate(async () => {
    await localPut({ id: 'a', type: 'env', kind: 'grow', name: 'Zelt A', schedule: '18/6', updated: 3000 });
    outbox.clear();
    const neu = { id: 'a', type: 'env', kind: 'grow', name: 'Zelt A neu', schedule: '12/12', lightOn: '17:00', updated: 7000 };
    const uebernommen = await applyRow({ id: 'a', type: 'env', data: neu, deleted: false });
    return { uebernommen, zelt: get('a') };
  });
  assert.equal(result.uebernommen, true, 'Der neuere Datensatz wird angewendet');
  assert.equal(result.zelt.name, 'Zelt A neu');
  assert.equal(result.zelt.lightOn, '17:00');
}));

test('Zeltfarben werden erst nach dem ersten Cloud-Abruf gesichert', () => isolated(async page => {
  const result = await page.evaluate(async () => {
    const ohneAbruf = (() => {
      cloudReady = false;
      outbox.clear();
      envs().forEach(e => { delete e.colorTone; });
      render();
      return { gespeichert: envs().some(e => e.colorTone), gemeldet: outbox.size };
    })();
    cloudReady = true;
    render();
    return { ohneAbruf, danach: envs().every(e => e.colorTone), gemeldetDanach: outbox.size };
  });
  assert.equal(result.ohneAbruf.gespeichert, false, 'Vor dem ersten Abruf wird keine Farbe geschrieben');
  assert.equal(result.ohneAbruf.gemeldet, 0, 'Vor dem ersten Abruf geht nichts in die Cloud');
  assert.equal(result.danach, true, 'Nach dem Abruf bekommt jedes Zelt seine Farbe');
  assert.ok(result.gemeldetDanach > 0, 'Nach dem Abruf werden die Farben hochgeladen');
}));

test('Ohne Cloud-Anmeldung bleiben die Zeltfarben trotzdem erhalten', () => isolated(async page => {
  const bereit = await page.evaluate(() => cloudReady);
  assert.equal(bereit, true, 'Ohne Cloud wartet die App nicht auf einen Abruf');
}));

// ---- Sync zwischen Geräten: gespielte Cloud im Browser ----
async function withCloud(page, rows, offset = 0) {
  await page.evaluate(({ rows, offset }) => {
    const now = () => new Date(Date.now() + offset).toISOString();
    const copy = v => JSON.parse(JSON.stringify(v));
    const table = new Map(rows.map(r => [r.id, { type: (r.data && r.data.type) || 'x', deleted: false, ...copy(r), updated_at: now() }]));
    const log = { upserts: [] };
    function builder() {
      const st = { filters: [] };
      const b = {
        select(cols, o) { st.head = !!(o && o.head); return b; },
        eq(c, v) { st.filters.push(r => String(r[c]) === String(v)); return b; },
        in(c, vs) { st.filters.push(r => vs.includes(r[c])); return b; },
        gt(c, v) { st.filters.push(r => r[c] > v); return b; },
        order() { return b; },
        range(a, z) { st.range = [a, z]; return b; },
        upsert(rs) { st.up = rs; return b; },
        then(res, rej) { try { res(run()); } catch (e) { rej(e); } },
      };
      function run() {
        if (st.up) return { error: null, data: st.up.map(r => { const row = { ...copy(r), updated_at: now() }; table.set(r.id, row); log.upserts.push(row); return { updated_at: row.updated_at }; }) };
        let list = [...table.values()].filter(r => st.filters.every(f => f(r))).sort((x, y) => (x.updated_at < y.updated_at ? -1 : 1));
        if (st.head) return { count: list.filter(r => !r.deleted).length, data: null, error: null };
        if (st.range) list = list.slice(st.range[0], st.range[1] + 1);
        return { data: copy(list), error: null };
      }
      return b;
    }
    window.cloud = { table, log };
    sb = {
      from: () => builder(),
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({ error: null }), download: async () => ({ data: null, error: 'x' }) }) },
      auth: {},
    };
    session = { user: { id: 'u1' } };
    outbox.clear();
  }, { rows, offset });
}
const settle = page => page.evaluate(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await wait(1600);
  while (syncing) await wait(50);
});

test('Erneutes Anmelden lädt keinen alten Gerätestand hoch', () => isolated(async page => {
  await withCloud(page, [{ id: 'a', data: { id: 'a', type: 'env', kind: 'grow', name: 'Zelt A (Mac)', colorTone: 'teal', planId: 'plan_neu', updated: Date.now() + 1000 } }]);
  await page.evaluate(async () => {
    await localPut({ ...get('a'), name: 'Zelt A (iPhone, alt)', planId: null, updated: Date.now() - 7 * 864e5 });
    ls.set('gwj.syncedUser', 'u1');
    await afterLogin();
  });
  await settle(page);
  const r = await page.evaluate(() => ({ hoch: cloud.log.upserts.map(x => x.id), cloud: cloud.table.get('a').data, lokal: get('a') }));
  assert.deepEqual(r.hoch, [], 'Beim erneuten Anmelden wird nichts pauschal hochgeladen');
  assert.equal(r.cloud.name, 'Zelt A (Mac)', 'Die neueren Mac-Daten bleiben in der Cloud');
  assert.equal(r.lokal.name, 'Zelt A (Mac)', 'Das iPhone übernimmt den neueren Stand');
  assert.equal(r.lokal.planId, 'plan_neu');
}));

test('Eine ältere Änderung aus der Warteschlange überschreibt keinen neueren Cloud-Stand', () => isolated(async page => {
  await withCloud(page, [{ id: 'a', data: { id: 'a', type: 'env', kind: 'grow', name: 'Neu aus der Cloud', colorTone: 'teal', updated: Date.now() + 5000 } }]);
  const r = await page.evaluate(async () => {
    await localPut({ ...get('a'), name: 'Alt vom Gerät', updated: Date.now() - 60000 });
    enqueue({ key: 'i:a', k: 'i', id: 'a' });
    await syncNow();
    return { hoch: cloud.log.upserts.map(x => x.id), cloud: cloud.table.get('a').data.name, lokal: get('a').name, wartend: [...outbox.keys()] };
  });
  assert.deepEqual(r.hoch, [], 'Der ältere Stand wird nicht hochgeladen');
  assert.equal(r.cloud, 'Neu aus der Cloud');
  assert.equal(r.lokal, 'Neu aus der Cloud', 'Das Gerät übernimmt den neueren Cloud-Stand');
  assert.deepEqual(r.wartend, [], 'Die Warteschlange ist danach leer');
}));

test('Eine neuere lokale Änderung wird weiterhin hochgeladen', () => isolated(async page => {
  await withCloud(page, [{ id: 'a', data: { id: 'a', type: 'env', kind: 'grow', name: 'Alt in der Cloud', updated: 3000 } }]);
  const r = await page.evaluate(async () => {
    const e = get('a'); e.name = 'Neu vom Gerät'; await put(e);
    await syncNow();
    return { cloud: cloud.table.get('a').data.name, lokal: get('a').name };
  });
  assert.equal(r.cloud, 'Neu vom Gerät');
  assert.equal(r.lokal, 'Neu vom Gerät');
}));

test('Löschen auf einem veralteten Gerät entfernt keinen neueren Cloud-Stand', () => isolated(async page => {
  await withCloud(page, [
    { id: 'a', data: { id: 'a', type: 'env', kind: 'grow', name: 'Später bearbeitet', updated: Date.now() + 60000 } },
    { id: 'b', data: { id: 'b', type: 'env', kind: 'grow', name: 'Zelt B', updated: 1000 } },
  ]);
  const r = await page.evaluate(async () => {
    await localPut({ ...get('a'), updated: 1000 });
    await localPut({ ...get('b'), updated: 1000 });
    await del('a'); await del('b');
    await syncNow();
    return { a: get('a') && get('a').name, aCloud: cloud.table.get('a').deleted, b: !!get('b'), bCloud: cloud.table.get('b') };
  });
  assert.equal(r.a, 'Später bearbeitet', 'Der neuere Stand kommt zurück');
  assert.equal(r.aCloud, false, 'In der Cloud wird nichts gelöscht');
  assert.equal(r.b, false, 'Eine normale Löschung bleibt gelöscht');
  assert.equal(r.bCloud.deleted, true);
  assert.ok(r.bCloud.data.updated > 1000, 'Die Löschung trägt einen Zeitstempel');
}));

test('Backup-Import überschreibt keine neueren Einträge und behält die Zeitstempel', () => isolated(async page => {
  const backup = await page.evaluate(() => {
    const e = get('a'); e.name = 'Neu auf dem Gerät'; put(e);
    return JSON.stringify({ app: 'growbuch', version: 2, items: [
      { id: 'a', type: 'env', kind: 'grow', name: 'Alt aus dem Backup', updated: 1000 },
      { id: 'x', type: 'plant', name: 'Nur im Backup', envId: 'a', phases: {}, updated: 2000 },
    ], photos: {} });
  });
  await page.evaluate(json => { outbox.clear(); window.importPromise = importData(new File([json], 'backup.json', { type: 'application/json' })); }, backup);
  await page.locator('.dlgbg [data-k=ok]').click();
  const r = await page.evaluate(async () => { await window.importPromise; return { a: get('a').name, x: get('x'), aWartet: outbox.has('i:a'), xWartet: outbox.has('i:x') }; });
  assert.equal(r.a, 'Neu auf dem Gerät', 'Der neuere Eintrag bleibt erhalten');
  assert.equal(r.aWartet, false, 'Der übersprungene Eintrag geht nicht in die Cloud');
  assert.equal(r.x.updated, 2000, 'Importierte Einträge behalten ihren Zeitstempel');
  assert.ok(r.xWartet, 'Neue Einträge aus dem Backup werden hochgeladen');
}));

test('Backup bringt Gelöschtes zurück, überschreibt aber keinen neueren Cloud-Stand', () => isolated(async page => {
  await withCloud(page, [
    { id: 'x', deleted: true, data: { id: 'x', updated: 5000 } },
    { id: 'y', data: { id: 'y', type: 'plant', name: 'Neuer in der Cloud', envId: 'a', phases: {}, updated: 9000 } },
  ]);
  const backup = JSON.stringify({ app: 'growbuch', version: 2, items: [
    { id: 'x', type: 'plant', name: 'Gelöscht, aus Backup', envId: 'a', phases: {}, updated: 2000 },
    { id: 'y', type: 'plant', name: 'Alt aus dem Backup', envId: 'a', phases: {}, updated: 2000 },
  ], photos: {} });
  await page.evaluate(json => { window.importPromise = importData(new File([json], 'backup.json', { type: 'application/json' })); }, backup);
  await page.locator('.dlgbg [data-k=ok]').click();
  const r = await page.evaluate(async () => {
    await window.importPromise; await syncNow();
    return { x: get('x') && get('x').name, xCloud: cloud.table.get('x').deleted, y: get('y').name, yCloud: cloud.table.get('y').data.name };
  });
  assert.equal(r.x, 'Gelöscht, aus Backup');
  assert.equal(r.xCloud, false, 'Der gelöschte Eintrag ist wiederhergestellt');
  assert.equal(r.yCloud, 'Neuer in der Cloud', 'Der neuere Cloud-Stand bleibt');
  assert.equal(r.y, 'Neuer in der Cloud', 'Das Gerät übernimmt den neueren Cloud-Stand');
}));

test('Eine Änderung schlägt immer den Stand, auf dem sie beruht, auch wenn die Uhr nachgeht', () => isolated(async page => {
  const r = await page.evaluate(async () => {
    const vorgehend = Date.now() + 3600e3;
    await localPut({ ...get('a'), updated: vorgehend });
    const e = get('a'); e.name = 'Bearbeitet'; await put(e);
    await del('b');
    return { neu: get('a').updated, vorgehend, loeschung: outbox.get('i:b').at, b: 0 };
  });
  assert.ok(r.neu > r.vorgehend, 'Die Bearbeitung ist neuer als der Stand vom Gerät mit vorgehender Uhr');
  assert.ok(r.loeschung > 0);
}));

test('Die Geräteuhr wird mit der Serverzeit abgeglichen', () => isolated(async page => {
  await withCloud(page, [], 2 * 3600e3);
  const r = await page.evaluate(async () => {
    const e = get('a'); e.name = 'x'; await put(e); await syncNow();
    const b = get('b'); b.name = 'y'; await put(b);
    return { abweichung: get('b').updated - Date.now(), gespeichert: +ls.get('gwj.skew') };
  });
  assert.ok(Math.abs(r.abweichung - 2 * 3600e3) < 5000, `Zeitstempel in Serverzeit (Abweichung ${r.abweichung} ms)`);
  assert.ok(Math.abs(r.gespeichert - 2 * 3600e3) < 5000, 'Der Uhrabgleich bleibt gespeichert');
}));

test('Zeltfarben warten nach dem Anmelden auf den ersten Abruf', () => isolated(async page => {
  await withCloud(page, [{ id: 'a', data: { id: 'a', type: 'env', kind: 'grow', name: 'Zelt A (Cloud)', colorTone: 'indigo', planId: 'plan_neu', updated: Date.now() + 1000 } }]);
  await page.evaluate(async () => {
    const alt = { ...get('a'), name: 'Zelt A (alt)', updated: Date.now() - 864e5 }; delete alt.colorTone;
    await localPut(alt);
    cloudReady = true;
    ls.set('gwj.syncedUser', 'u1');
    await afterLogin();
  });
  await settle(page);
  const r = await page.evaluate(() => ({ cloud: cloud.table.get('a').data, lokal: get('a'), hoch: cloud.log.upserts.map(x => x.id) }));
  assert.ok(!r.hoch.includes('a'), 'Das veraltete Zelt wird nicht hochgeladen');
  assert.equal(r.cloud.name, 'Zelt A (Cloud)');
  assert.equal(r.lokal.name, 'Zelt A (Cloud)');
  assert.equal(r.lokal.colorTone, 'indigo', 'Die Zeltfarbe kommt aus der Cloud');
}));


test('Messwerte, Nährstoffe und Beleuchtung behalten unterscheidbare Symbole', () => isolated(async page => {
  await page.evaluate(async () => {
    await put({ ...get('a'), schedule: '12/12', lightOn: clockPlus(nowTime(), 23), lightOff: clockPlus(nowTime(), 11), equipment: [{ id: 'led', type: 'light', name: 'Zusatzlicht' }, { id: 'humidifier', type: 'hum', name: 'Befeuchter' }] });
    await put({ id: 'symbol-log', type: 'log', envId: 'a', plantIds: ['plant'], date: nowLocal(), acts: ['water', 'feed'], water: { ph: 5.8, ec: 1400 }, nutrients: [{ name: 'Testmix', dose: 2, unit: 'ml/L' }], note: 'Symbolprüfung', photos: [] });
    setTheme('light'); go({ v: 'today' });
  });
  const entry = page.locator('.log-entry').filter({ hasText: 'Symbolprüfung' });
  await entry.locator('.eicons [data-symbol=water]').waitFor();
  assert.deepEqual(await entry.locator('.eicons img').evaluateAll(imgs => imgs.map(img => img.dataset.symbol)), ['water', 'feed', 'note'], 'Wassertropfen und Düngerflasche sind verschieden');
  assert.ok(await entry.locator('[data-symbol=water]').count() >= 2, 'Auch die pH-/EC-Zeile zeigt den Tropfen');
  assert.match(await page.locator('.ecard .clim [data-symbol=climate]').first().getAttribute('src'), /climate-thermometer\.webp$/);
  assert.equal(await page.locator('.ecard .clim [data-symbol=humidity]').count(), await page.locator('.ecard .clim [data-symbol=climate]').count(), 'Jedes Thermometer hat einen sichtbaren Luftfeuchte-Tropfen');
  assert.match(await page.locator('.ehead [data-symbol=lightOn]').first().getAttribute('src'), /light-on-sun\.webp$/);
  await page.evaluate(() => go({ v: 'env', id: 'a', tab: 'equip' }));
  await page.locator('.eqrow [data-symbol=growLight]').waitFor();
  assert.match(await page.locator('.eqrow [data-symbol=growLight]').getAttribute('src'), /lightOn\.webp$/, 'Zusatzlicht bleibt ein LED-Panel');
  assert.equal(await page.locator('.eqrow [data-symbol=hum]').count(), 1, 'Luftbefeuchter bleibt ein eigenes Gerät');
}));


test('Phasenauswahl zeigt Bildsymbole und speichert erst beim Sichern', () => isolated(async page => {
  await page.evaluate(() => { setTheme('dark'); editLog({ envId: 'a', plantIds: ['plant'], acts: ['phase'] }); });
  const dropdown = page.locator('.overlay [data-sec=phase] .phase-dropdown');
  await dropdown.locator('.phase-trigger').waitFor();
  await dropdown.locator('.phase-trigger').click();
  assert.equal(await dropdown.locator('[role=option] img').count(), 6);
  assert.equal(await dropdown.locator('[role=option][data-value=flower] [data-symbol=flower]').count(), 1);
  await page.keyboard.press('End'); await page.keyboard.press('Enter');
  assert.equal(await page.locator('.overlay [name=phase]').inputValue(), 'curing');
  assert.equal(await page.evaluate(() => !!get('plant').phases.curing), false, 'Auswählen allein ändert keine Pflanzendaten');
  await dropdown.locator('.phase-trigger').click();
  await dropdown.locator('[role=option][data-value=flower] img').click();
  assert.equal(await page.locator('.overlay [name=phase]').inputValue(), 'flower');
  assert.equal(await dropdown.locator('.phase-trigger').getAttribute('aria-expanded'), 'false');
  await saveSheet(page);
  assert.equal(await page.evaluate(() => all('log').find(l => l.acts.includes('phase')).phase), 'flower');
  assert.ok(await page.evaluate(() => get('plant').phases.flower));
}));


test('Form save waits for commit and ignores duplicate clicks', () => isolated(async page => {
  await page.evaluate(() => {window.originalFormPut=putFormItems;putFormItems=async items=>{await new Promise(resolve=>window.releaseFormSave=resolve);return originalFormPut(items)};editLog({envId:'a'});});
  await page.locator('.overlay [name=note]').fill('Commit-Probe');
  await page.locator('.overlay [data-s]').click();
  assert.equal(await page.locator('.overlay [data-s]').isDisabled(),true);
  assert.equal(await page.evaluate(()=>all('log').some(l=>l.note==='Commit-Probe')),false);
  await page.evaluate(()=>{document.querySelector('.overlay [data-s]').click();window.releaseFormSave();});
  await page.locator('.overlay').waitFor({state:'hidden'});
  await page.reload();await page.locator('.tabbar').waitFor();
  assert.equal(await page.evaluate(()=>all('log').filter(l=>l.note==='Commit-Probe').length),1);
}));
test('Failed form transaction preserves editor, records and sync queue', () => isolated(async page => {
  await page.evaluate(()=>{window.originalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('items')&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;};editLog({envId:'a',plantIds:['plant'],acts:['phase']});});
  const old=await page.evaluate(()=>JSON.stringify(get('plant')));
  await page.locator('.overlay .phase-trigger').click();
  await page.locator('.overlay [role=option][data-value=flower]').click();
  await page.locator('.overlay [name=note]').fill('Darf nicht gespeichert sein');
  await page.locator('.overlay [data-s]').click();
  await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();
  assert.equal(await page.locator('.overlay').count(),1);
  assert.equal(await page.locator('.overlay [name=note]').inputValue(),'Darf nicht gespeichert sein');
  assert.equal(await page.evaluate(()=>JSON.stringify(get('plant'))),old);
  assert.equal(await page.evaluate(()=>all('log').some(l=>l.note==='Darf nicht gespeichert sein')),false);
  await page.evaluate(()=>{idb.transaction=originalTransaction;});
  const disk=await page.evaluate(async()=>({plant:JSON.stringify(await req('items','readonly',s=>s.get('plant'))),logs:(await req('items','readonly',s=>s.getAll())).filter(l=>l.note==='Darf nicht gespeichert sein').length}));
  assert.equal(disk.plant,old);assert.equal(disk.logs,0);
  await saveSheet(page);
  assert.equal(await page.evaluate(()=>all('log').filter(l=>l.note==='Darf nicht gespeichert sein').length),1);
}));
test('Climate editors reject humidity outside 0–100 percent', () => isolated(async page => {
  for(const quick of [true,false]){
    await page.evaluate(q=>q?quickClimate('a'):editLog({envId:'a',acts:['env']}),quick);
    await page.locator(quick?'.overlay [name=h]':'.overlay [name=v_rh]').fill('150');
    await page.locator('.overlay [data-s]').click();
    await page.getByText('Luftfeuchte muss zwischen 0 und 100 % liegen',{exact:true}).waitFor();
    assert.equal(await page.locator('.overlay').count(),1);
    assert.equal(await page.evaluate(()=>all('log').some(l=>l.env?.rh===150)),false);
    await page.locator(quick?'.overlay [name=h]':'.overlay [name=v_rh]').fill('100');
    await saveSheet(page);
  }
}));
async function nurseryFixture(page){
  await page.evaluate(async()=>{
    await put({id:'nursery',type:'env',kind:'grow',name:'Anzuchtzelt',schedule:'18/6'});
    for(const id of ['a','b'])await put({...get(id),name:id==='a'?'Blütezelt 1':'Blütezelt 2'});
    await put({...get('plant'),envId:'nursery',cover:'nursery-photo'});
    await put({id:'stay',type:'plant',name:'Bleibt in der Anzucht',envId:'nursery',phases:{veg:ymd()},archived:false});
    await put({...get('log'),envId:'nursery',plantIds:['plant','stay'],photos:['nursery-photo'],note:'Gemeinsame Anzuchtnotiz'});
    await put({id:'nursery-climate',type:'log',envId:'nursery',plantIds:[],date:nowLocal(),acts:['env'],env:{temp:24,rh:65},photos:[]});
    await putPhoto(new Blob(['photo'],{type:'image/jpeg'}),'nursery-photo');
    editLog({envId:'nursery'});
  });
}
test('Nursery phase can change to growth without moving the plant',()=>isolated(async page=>{
  await nurseryFixture(page);
  await page.evaluate(async()=>{await put({...get('plant'),phases:{seedling:addDays(ymd(),-1)}});});
  await page.locator('.overlay [data-x]').click();
  await page.evaluate(()=>{go({v:'plant',id:'plant',tab:'log'});plusMenu();});
  assert.equal(await page.locator('.dlgbg [data-k=move]').count(),1);
  await page.locator('.dlgbg [data-k=phase]').click();
  const field=page.locator('.overlay [name=phase]');
  assert.deepEqual(await field.locator('option').evaluateAll(options=>options.map(o=>o.value)),['germination','seedling','veg']);
  await page.locator('.overlay [data-sec=phase] .phase-trigger').click();
  await page.locator('.overlay [data-sec=phase] [role=option][data-value=veg]').click();
  await saveSheet(page);
  assert.deepEqual(await page.evaluate(()=>[get('plant').envId,curPhase(get('plant')).k]),['nursery','veg']);
}));
for(const target of ['a','b'])test(`Nursery transfer to ${target} keeps selection, phase, shared history and photos`,()=>isolated(async page=>{
  await nurseryFixture(page);
  assert.equal(await page.locator('.overlay [data-act=phase]').count(),1);
  await page.locator('.overlay [data-act=move]').click();
  assert.deepEqual(await page.locator('.overlay [name=moveTo] option').evaluateAll(os=>os.map(o=>o.value)),['','a','b']);
  await page.locator('.overlay [name=moveTo]').selectOption(target);
  await page.locator('.overlay [data-pid=stay]').click();
  const before=await page.evaluate(()=>({phases:get('plant').phases,history:get('log')}));
  await saveSheet(page);
  const state=await page.evaluate(target=>({where:get('plant').envId,stay:get('stay').envId,phases:get('plant').phases,cover:get('plant').cover,history:get('log'),logs:logsOfEnv(target,true).map(l=>l.id),climate:lastClimate(get(target)),transfer:all('log').find(l=>l.move),outbox:[...outbox.keys()]}),target);
  assert.equal(state.where,target);assert.equal(state.stay,'nursery');assert.deepEqual(state.phases,before.phases);assert.deepEqual(state.history,before.history);
  assert.equal(state.cover,'nursery-photo');assert.ok(state.logs.includes('log'));assert.ok(!state.logs.includes('nursery-climate'));assert.equal(state.climate,undefined);
  assert.deepEqual(state.transfer.plantIds,['plant']);assert.equal(state.transfer.move.from,'nursery');assert.equal(state.transfer.move.to,target);assert.ok(!state.transfer.acts.includes('phase'));
  assert.ok(state.outbox.includes('i:plant')&&state.outbox.includes('i:'+state.transfer.id));
  await page.evaluate(target=>go({v:'env',id:target,tab:'log'}),target);
  assert.ok(await page.getByText('Gemeinsame Anzuchtnotiz',{exact:true}).isVisible());
  await page.evaluate(target=>go({v:'env',id:target,tab:'gallery'}),target);
  assert.equal(await page.locator('.gallery button').count(),1);
  await page.evaluate(target=>go({v:'gallery',gf:{env:target,plant:'',ph:''}}),target);
  assert.equal(await page.locator('.gallery button').count(),1,'Galerie-Zeltfilter zeigt mitgezogene Pflanzenfotos');
  await page.reload();await page.locator('.tabbar').waitFor();
  assert.equal(await page.evaluate(()=>get('plant').envId),target);
  // Editing an old transfer must not move a plant again or reset a later phase.
  await page.evaluate(async({id,target})=>{await put({...get('plant'),envId:target==='a'?'b':'a',phases:{flower:ymd()}});editLog(get(id));},{id:state.transfer.id,target});
  assert.ok(await page.locator('.overlay [name=moveTo]').isDisabled());
  await page.locator('.overlay [name=note]').fill('Umzug notiert');await saveSheet(page);
  assert.equal(await page.evaluate(()=>get('plant').envId),target==='a'?'b':'a');
  assert.deepEqual(await page.evaluate(()=>get('plant').phases),{flower:await page.evaluate(()=>ymd())});
}));
test('Nursery transfer validates destination and selection and supports cancel',()=>isolated(async page=>{
  await nurseryFixture(page);await page.locator('.overlay [data-act=move]').click();
  await page.locator('.overlay [data-s]').click();
  await page.getByText('Bitte ein Growzelt als Ziel auswählen',{exact:true}).waitFor();
  await page.locator('.overlay [name=moveTo]').selectOption('b');await page.locator('.overlay [data-all]').click();
  await page.locator('.overlay [data-s]').click();await page.getByText('Bitte mindestens eine Pflanze auswählen',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>get('plant').envId),'nursery');
  await page.locator('.overlay [data-all]').click();await page.locator('.overlay [data-x]').click();
  assert.equal(await page.evaluate(()=>all('log').filter(l=>l.move).length),0);
  await page.evaluate(()=>editLog({envId:'a'}));assert.equal(await page.locator('.overlay [data-act=phase]').count(),1);
  await page.locator('.overlay [data-env=nursery]').click();assert.equal(await page.locator('.overlay [data-act=phase]').count(),1);
  await page.locator('.overlay [data-act=move]').click();await page.locator('.overlay [data-env=b]').click();
  assert.equal(await page.locator('.overlay [data-act=move]').count(),0);assert.equal(await page.locator('.overlay [data-act=phase]').count(),1);
  assert.equal(await page.locator('.overlay [data-sec=move]').isVisible(),false);
}));
test('Nursery plant phase shortcut opens transfer and explicit nursery kind survives renaming',()=>isolated(async page=>{
  await nurseryFixture(page);await page.locator('.overlay [data-x]').click();
  await page.evaluate(async()=>{await put({...get('nursery'),kind:'nursery',name:'Junge Pflanzen'});go({v:'plant',id:'plant',tab:'log'});});
  assert.equal(await page.getByText('Weiter zu „Blüte“',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Ins Zelt verschieben',exact:true}).click();
  assert.equal(await page.locator('.overlay [data-act=move].on').count(),1);
  assert.equal(await page.locator('.overlay [data-pid=plant].on').count(),1);
  assert.equal(await page.locator('.overlay [data-pid=stay].on').count(),0);
  await page.locator('.overlay [data-x]').click();await page.evaluate(()=>nextPhase('plant'));
  assert.equal(await page.locator('.overlay [data-act=move].on').count(),1);
  assert.equal(await page.evaluate(()=>get('plant').phases.flower),undefined);
  await page.locator('.overlay [data-x]').click();
  await page.evaluate(async()=>{for(const id of ['a','b'])await put({...get(id),kind:'nursery'});editLog({envId:'nursery',acts:['move']});});
  assert.equal(await page.locator('.overlay [name=moveTo] option').count(),1,'Trockenzelt und andere Anzuchtzelte sind keine Ziele');
  await page.locator('.overlay [data-s]').click();await page.getByText('Bitte ein Growzelt als Ziel auswählen',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>get('plant').envId),'nursery');
}));
test('Nursery transfer is atomic on storage failure and retry moves all selected plants',()=>isolated(async page=>{
  await nurseryFixture(page);await page.locator('.overlay [data-act=move]').click();await page.locator('.overlay [name=moveTo]').selectOption('a');
  await page.evaluate(()=>{window.originalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('items')&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;}});
  await page.locator('.overlay [data-s]').click();await page.waitForFunction(()=>!document.querySelector('.overlay').dataset.saving);
  assert.deepEqual(await page.evaluate(()=>[get('plant').envId,get('stay').envId,all('log').filter(l=>l.move).length]),['nursery','nursery',0]);
  assert.equal(await page.locator('.overlay [name=moveTo]').inputValue(),'a');
  await page.evaluate(()=>{idb.transaction=originalTransaction;});await saveSheet(page);
  await page.reload();await page.locator('.tabbar').waitFor();
  assert.deepEqual(await page.evaluate(()=>[get('plant').envId,get('stay').envId,all('log').filter(l=>l.move).length]),['a','a',1]);
}));

async function lampFixture(page){await page.evaluate(async()=>{await put({...get('a'),kind:'nursery',name:'Anzuchtzelt',light:'LED',watt:540});});}
test('Lamp defaults preserve unknown dimming and legacy data',()=>isolated(async page=>{
 await lampFixture(page);
 const result=await page.evaluate(()=>({nursery:configuredLamps(get('a')),bloom:configuredLamps({id:'bloom',name:'Blühzelt 2',kind:'grow',light:'LED',watt:700}),legacy:get('a').watt,total:lampTotal(effectiveLamps(get('a')))}));
 assert.deepEqual(result.nursery.map(l=>[l.maxWatt,l.dimmable,l.percent]),[[240,false,100],[300,true,null]]);
 assert.deepEqual(result.bloom.map(l=>[l.maxWatt,l.dimmable,l.percent]),[[720,true,null]]);assert.equal(result.legacy,540);assert.equal(result.total,null);
 await page.evaluate(()=>editEnv(get('a')));await page.locator('.overlay [name=name]').fill('Umbenannte Anzucht');await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('log').filter(l=>l.lighting).length),0);
 assert.deepEqual(await page.evaluate(()=>configuredLamps(get('a')).map(l=>l.maxWatt)),[240,300]);
}));
test('Tent lamp fields save two lamps and plant phase markers atomically',()=>isolated(async page=>{
 await lampFixture(page);await page.evaluate(()=>editEnv(get('a')));
 assert.equal(await page.locator('.overlay [data-lamp-id]').count(),2);
 await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-percent]').fill('50');await saveSheet(page);
 const result=await page.evaluate(()=>{const l=lightingEvents(get('a'))[0];return {total:lampTotal(effectiveLamps(get('a'))),ids:l.plantIds,stages:l.lighting.plants,log:l.id}});
 assert.equal(result.total,390);assert.deepEqual(result.ids,['plant']);assert.equal(result.stages[0].phase,'veg');assert.equal(result.stages[0].day,21);
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),390);
 await page.evaluate(()=>editLighting('a'));await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-percent]').fill('75');await saveSheet(page);
 assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),465);
 assert.equal(await page.evaluate(id=>lampTotal(get(id).lighting.after),result.log),390);
 await page.evaluate(async()=>{await putFormItems([{...get('plant'),envId:'b'}]);go({v:'plant',id:'plant',tab:'log'});});
 assert.ok(await page.locator('.log-entry .eline-content').filter({hasText:'390 W'}).count());
 await page.evaluate(id=>editLog(get(id)),result.log);
 assert.equal(await page.locator('.overlay [name=date]').isDisabled(),true);assert.equal(await page.locator('.overlay [data-pid=plant]').isDisabled(),true);
 await page.locator('.overlay [name=note]').fill('Historische Lichtnotiz');await saveSheet(page);
 assert.equal(await page.evaluate(id=>lampTotal(get(id).lighting.after),result.log),390);
 assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),465);
}));
test('Backdated and future lighting snapshots do not overwrite the current setting',()=>isolated(async page=>{
 await lampFixture(page);
 const result=await page.evaluate(async()=>{const e=get('a'),lamps=configuredLamps(e);lamps[1].percent=25;await putFormItems(lightingRecords(e,lamps,addDays(ymd(),-2)+'T12:00',['plant']));
 const newer=effectiveLamps(get('a'));newer[1].percent=60;await putFormItems(lightingRecords(get('a'),newer,addDays(ymd(),-1)+'T12:00',['plant']));
 const future=effectiveLamps(get('a'));future[1].percent=100;await putFormItems(lightingRecords(get('a'),future,addDays(ymd(),1)+'T12:00',['plant']));
 const back=effectiveLamps(get('a'),addDays(ymd(),-3)+'T12:00');back[1].percent=10;await putFormItems(lightingRecords(get('a'),back,addDays(ymd(),-3)+'T12:00',['plant']));
 return [lampTotal(effectiveLamps(get('a'))),lampTotal(effectiveLamps(get('a'),addDays(ymd(),2)+'T12:00')),lampTotal(get('a').lamps)];});
 assert.deepEqual(result,[420,540,420],'Gespeicherte Zeltlampen bleiben beim heutigen Stand');
}));
test('Measured watts override estimates and are cleared when dimming changes',()=>isolated(async page=>{
 await lampFixture(page);await page.evaluate(()=>editLighting('a'));const second=page.locator('.overlay [data-lamp-id]').nth(1);
 await second.locator('[data-lamp-percent]').fill('50');await second.locator('[data-lamp-measured]').fill('160');await saveSheet(page);
 assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),400);
 await page.evaluate(()=>editLighting('a'));await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-percent]').fill('75');
 assert.equal(await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-measured]').inputValue(),'');
 await saveSheet(page);assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),465);
 await page.evaluate(()=>editLighting('a'));await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-enabled]').uncheck();await saveSheet(page);
 assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),240);
}));
test('Lighting validates dimming, retains input after storage abort and prevents partial markers',()=>isolated(async page=>{
 await lampFixture(page);await page.evaluate(()=>editLighting('a'));const dim=page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-percent]');
 await dim.fill('101');await page.locator('.overlay [data-s]').click();await page.getByText('Bitte Dimmung zwischen 0 und 100 % angeben',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>all('log').filter(l=>l.lighting).length),0);await dim.fill('50');
 await page.evaluate(()=>{window.originalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('items')&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;};});
 await page.locator('.overlay [data-s]').click();await page.waitForFunction(()=>!document.querySelector('.overlay').dataset.saving);
 assert.equal(await dim.inputValue(),'50');assert.equal(await page.evaluate(()=>get('a').lamps),undefined);assert.equal(await page.evaluate(()=>all('log').filter(l=>l.lighting).length),0);
 await page.evaluate(()=>{idb.transaction=originalTransaction;});await saveSheet(page);assert.equal(await page.evaluate(()=>lightingEvents(get('a')).length),1);
}));
test('Backdated plant selection follows recorded moves and lamp deletion restores the prior state',()=>isolated(async page=>{
 await lampFixture(page);await page.evaluate(async()=>{const yesterday=addDays(ymd(),-1)+'T12:00';await putFormItems([{...get('plant'),envId:'b'},{id:'recorded-move',type:'log',date:nowLocal(),envId:'a',plantIds:['plant'],acts:['move'],move:{from:'a',to:'b'},photos:[]}]);const lamps=configuredLamps(get('a'));lamps[1].percent=50;await putFormItems(lightingRecords(get('a'),lamps,yesterday,['plant']));});
 assert.deepEqual(await page.evaluate(()=>plantsAtLightingDate(get('a'),addDays(ymd(),-1)+'T12:00')),['plant']);
 const id=await page.evaluate(()=>lightingEvents(get('a'))[0].id);await page.evaluate(async id=>{await del(id);},id);
 assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),null);
}));
test('Lamp editor and lighting action fit narrow screens in both themes',()=>isolated(async page=>{
 await lampFixture(page);
 for(const width of [320,390,665,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:844});await page.evaluate(t=>{setTheme(t);go({v:'today'});},theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Lamp card fits '+width+' '+theme);
  for(const editor of ['tent','light']){
   await page.evaluate(k=>k==='tent'?editEnv(get('a')):editLighting('a'),editor);
   assert.ok(await page.locator('.sbody').evaluate(n=>n.scrollWidth<=n.clientWidth),'Lamp editor fits '+width+' '+theme+' '+editor);
   await page.locator('.overlay [data-x]').click();
  }
 }
}));

test('All individually disabled lamps override an active common schedule',()=>isolated(async page=>{
 await lampFixture(page);
 const result=await page.evaluate(async()=>{const e={...get('a'),lightOn:'00:00',lightOff:'23:59'},lamps=configuredLamps(e);lamps.forEach(l=>{l.enabled=false});await putFormItems(lightingRecords(e,lamps,ymd()+'T00:00',[]));return [lightAt(get('a'),ymd()+'T12:00'),lightAt(get('a'),addDays(ymd(),-1)+'T12:00')];});
 assert.deepEqual(result,['off','on']);
}));
test('Backdated lighting permits manually selecting plants without complete move records',()=>isolated(async page=>{
 await lampFixture(page);
 await page.evaluate(async()=>{await put({...get('plant'),envId:'dry',phases:{veg:addDays(ymd(),-20),flower:addDays(ymd(),-15),drying:addDays(ymd(),-2)}});editLighting('a');});
 const date=await page.evaluate(()=>addDays(ymd(),-5)+'T12:00');
 await page.locator('.overlay [data-light-date]').fill(date);await page.locator('.overlay [data-light-date]').dispatchEvent('change');
 assert.equal(await page.locator('.overlay [data-light-plant=plant]').count(),1,'Pflanze muss auch ohne rekonstruierbaren Umzug manuell auswählbar sein');
 assert.equal(await page.locator('.overlay [data-light-plant=plant]').isChecked(),false);
 await page.locator('.overlay details').filter({has:page.locator('[data-light-plant=plant]')}).locator('summary').click();
 await page.locator('.overlay [data-light-plant=plant]').check();await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-percent]').fill('50');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>lightingEvents(get('a'))[0].plantIds),['plant']);
}));
test('Open lighting editor rejects a newer setting received while editing',()=>isolated(async page=>{
 await lampFixture(page);await page.evaluate(async()=>{const lamps=configuredLamps(get('a'));lamps[1].percent=50;await putFormItems(lightingRecords(get('a'),lamps,nowLocal(),['plant']));editLighting('a');});
 await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-percent]').fill('60');
 await page.evaluate(async()=>{const lamps=effectiveLamps(get('a'));lamps[1].percent=75;await putFormItems(lightingRecords(get('a'),lamps,nowLocal(),['plant']));});
 await page.locator('.overlay [data-s]').click();await page.waitForFunction(()=>!document.querySelector('.overlay')?.dataset.saving);
 assert.equal(await page.locator('.overlay').count(),1,'Veraltete Bearbeitung muss offen bleiben');
 assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),465,'Die neuere Einstellung darf nicht überschrieben werden');
 assert.equal(await page.evaluate(()=>lightingEvents(get('a')).length),2);
}));


test('Tent lamp editor rejects newer lighting without overwriting other form input',()=>isolated(async page=>{
 await lampFixture(page);await page.evaluate(async()=>{const lamps=configuredLamps(get('a'));lamps[1].percent=50;await putFormItems(lightingRecords(get('a'),lamps,nowLocal(),['plant']));editEnv(get('a'));});
 await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-percent]').fill('60');await page.locator('.overlay [name=name]').fill('Meine Eingabe');
 await page.evaluate(async()=>{const lamps=effectiveLamps(get('a'));lamps[1].percent=75;await putFormItems(lightingRecords(get('a'),lamps,nowLocal(),['plant']));});
 await page.locator('.overlay [data-s]').click();await page.waitForFunction(()=>!document.querySelector('.overlay')?.dataset.saving);
 assert.equal(await page.locator('.overlay').count(),1);assert.equal(await page.locator('.overlay [name=name]').inputValue(),'Meine Eingabe');
 assert.equal(await page.evaluate(()=>get('a').name),'Anzuchtzelt');assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),465);
}));
test('Lighting save preserves unrelated tent updates received while editing',()=>isolated(async page=>{
 await lampFixture(page);await page.evaluate(()=>editLighting('a'));await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-percent]').fill('50');
 await page.evaluate(async()=>{await putFormItems([{...get('a'),notes:'Aktualisierte Zeltnotiz'}]);});await saveSheet(page);
 assert.equal(await page.evaluate(()=>get('a').notes),'Aktualisierte Zeltnotiz');assert.equal(await page.evaluate(()=>lampTotal(effectiveLamps(get('a')))),390);
}));
test('Lighting save rejects plant IDs removed after opening the editor',()=>isolated(async page=>{
 await lampFixture(page);await page.evaluate(()=>editLighting('a'));await page.locator('.overlay [data-lamp-id]').nth(1).locator('[data-lamp-percent]').fill('50');
 await page.evaluate(async()=>{await del('plant');});await page.locator('.overlay [data-s]').click();await page.waitForFunction(()=>!document.querySelector('.overlay')?.dataset.saving);
 assert.equal(await page.locator('.overlay').count(),1);assert.equal(await page.evaluate(()=>lightingEvents(get('a')).length),0);
 await page.locator('.overlay [data-light-plant=plant]').uncheck();await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>lightingEvents(get('a'))[0].plantIds),[]);
}));

test('Flower duration uses plant override, strain weeks or 60-day default',()=>isolated(async page=>{
 const result=await page.evaluate(async()=>{
  await put({id:'s9',type:'strain',name:'Long Flower',flowerWeeks:9});await put({id:'s85',type:'strain',name:'Half Week',flowerWeeks:8.5});await put({id:'sBad',type:'strain',name:'Invalid',flowerWeeks:-2});
  return [flowerDuration({}),flowerDuration({strain:' long flower '}),flowerDuration({strain:'Half Week'}),flowerDuration({strain:'Long Flower',flowerDays:55}),flowerDuration({strain:'Long Flower',flowerDays:0}),flowerDuration({strain:'Invalid'})];
 });
 assert.deepEqual(result.map(x=>x.days),[60,63,60,55,63,60]);assert.deepEqual(result.map(x=>x.source),['Standard','Sortenangabe','Sortenangabe','Pflanzenangabe','Sortenangabe','Standard']);
}));
test('Flower target date follows day-one counting across year, leap day and DST',()=>isolated(async page=>{
 const result=await page.evaluate(()=>{
  const target=(start,days,today)=>flowerTarget({phases:{flower:start},flowerDays:days},today);
  return {example:target('2026-11-15',60,'2026-12-07'),leap:target('2024-02-01',29,'2024-02-02'),dst:target('2026-03-20',20,'2026-03-22'),one:target('2026-12-07',1,'2026-12-07'),format:fmtFlowerTarget('2027-01-13','2026-12-07')};
 });
 assert.equal(result.example.day,23);assert.equal(result.example.date,'2027-01-13');assert.equal(result.leap.date,'2024-02-29');assert.equal(result.dst.date,'2026-04-08');assert.equal(result.one.date,'2026-12-07');assert.equal(result.one.reached,true);assert.match(result.format,/2027/);
}));
test('Shared flower starts group by target duration without changing phase dates',()=>isolated(async page=>{
 const result=await page.evaluate(async()=>{await put({id:'s9',type:'strain',name:'Long Flower',flowerWeeks:9});const start=addDays(ymd(),-22),ps=[{id:'one',phases:{flower:start}},{id:'two',phases:{flower:start}},{id:'three',strain:'Long Flower',phases:{flower:start}}],before=JSON.stringify(ps),root=document.createElement('div');root.innerHTML=tentGroups(phaseGroups(ps));return {count:root.querySelectorAll('.tent-goal').length,texts:[...root.querySelectorAll('.tent-phase')].map(n=>n.textContent),dates:[...root.querySelectorAll('time')].map(n=>n.dateTime),unchanged:JSON.stringify(ps)===before,expected:[addDays(start,59),addDays(start,62)]};});
 assert.equal(result.count,2);assert.match(result.texts[0],/2× Blüte · T23\/60/);assert.match(result.texts[1],/1× Blüte · T23\/63/);assert.deepEqual(result.dates,result.expected);assert.equal(result.unchanged,true);
}));
test('Flower target is only shown during active flowering and never harvests automatically',()=>isolated(async page=>{
 const result=await page.evaluate(async()=>{
  const phases={flower:'2026-11-15',drying:'2026-12-10'};
  const before=flowerTarget({phases},'2026-12-07'),after=flowerTarget({phases},'2026-12-10'),archived=flowerTarget({phases:{flower:'2026-11-15'},archived:true},'2026-12-07'),veg=flowerTarget({phases:{veg:'2026-11-15'}},'2026-12-07');
  const p={...get('plant'),phases:{flower:addDays(ymd(),-80)}};await put(p);const saved=JSON.stringify(get('plant'));go({v:'today'});
  return {before:!!before,after,archived,veg,reached:flowerTarget(get('plant')).reached,unchanged:JSON.stringify(get('plant'))===saved,harvest:all('log').some(l=>l.harvest)};
 });
 assert.equal(result.before,true);assert.equal(result.after,null);assert.equal(result.archived,null);assert.equal(result.veg,null);assert.equal(result.reached,true);assert.equal(result.unchanged,true);assert.equal(result.harvest,false);
}));
test('Optional plant flowering days persist and clearing restores the strain duration',()=>isolated(async page=>{
 await page.evaluate(async()=>{await put({id:'s9',type:'strain',name:'Long Flower',flowerWeeks:9});await put({...get('plant'),strain:'Long Flower'});editPlant(get('plant'));});
 await page.locator('.overlay [name=flowerDays]').fill('55');await saveSheet(page);await page.reload();await page.locator('.tabbar').waitFor();
 assert.equal(await page.evaluate(()=>flowerDuration(get('plant')).days),55);
 await page.evaluate(()=>editPlant(get('plant')));await page.locator('.overlay [name=flowerDays]').fill('');await saveSheet(page);
 assert.equal(await page.evaluate(()=>flowerDuration(get('plant')).days),63);
 await page.evaluate(()=>editPlant(get('plant')));await page.locator('.overlay [name=flowerDays]').fill('0');await page.locator('.overlay [data-s]').click();await page.getByText('Bitte eine positive ganze Anzahl Blütetage angeben oder das Feld leer lassen',{exact:true}).waitFor();
 assert.equal(await page.locator('.overlay').count(),1);assert.equal(await page.evaluate(()=>flowerDuration(get('plant')).days),63);
}));
test('Flower target badges and plant details show dates without countdown on mobile and desktop',()=>isolated(async page=>{
 await page.evaluate(async()=>{await put({...get('plant'),phases:{flower:addDays(ymd(),-22)}});});
 for(const width of [320,390,665,899,900,1280])for(const theme of ['light','dark'])for(const route of [{v:'today'},{v:'garden',gt:'envs'},{v:'env',id:'a',tab:'plants'}]){
  await page.setViewportSize({width,height:844});await page.evaluate(({theme,route})=>{setTheme(theme);go(route);},{theme,route});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Flower badge fits '+width+' '+theme+' '+route.v);
  /* Im geöffneten Zelt stehen Blütetag und Ziel schon im Seitenkopf */
  if(route.v!=='env'){
   assert.match(await page.locator('.ecard .ehead').first().innerText(),/T23\/60/);assert.equal(await page.locator('.tent-goal time').first().getAttribute('datetime'),await page.evaluate(()=>addDays(ymd(),37)));
   assert.equal(await page.locator('.ecard .ehead').first().innerText().then(s=>/verbleibend|bis zum|in \d+ Tagen/.test(s)),false);
  }
  if(route.v==='today'&&[390,665].includes(width)){await page.locator('.ui-symbol').evaluateAll(ns=>Promise.all(ns.map(n=>n.decode().catch(()=>{}))));await page.screenshot({path:require('node:os').tmpdir()+'/flower-'+theme+'-'+width+'.png'});}
 }
 await page.evaluate(()=>go({v:'plant',id:'plant',tab:'info'}));assert.ok(await page.locator('.plant-flower-target time').count());assert.equal(await page.locator('.plant-flower-target').innerText().then(s=>/in \d+ Tagen/.test(s)),false);
}));

async function headerGoalsFixture(page){await page.evaluate(async()=>{await put({...get('plant'),phases:{flower:addDays(ymd(),-22)}});await put({id:'goal2',type:'plant',name:'Zweite Pflanze',envId:'b',flowerDays:55,phases:{flower:addDays(ymd(),-22)},created:nowLocal()});go({v:'today'});});}
test('Today header counts flowering plants and links the nearest goal to its tent',()=>isolated(async page=>{
 await headerGoalsFixture(page);
 await page.evaluate(async()=>{await put({id:'archived-goal',type:'plant',name:'Archiviert',envId:'a',archived:true,phases:{flower:addDays(ymd(),-50)}});await put({id:'dry-goal',type:'plant',name:'Im Trockenzelt',envId:'dry',phases:{flower:addDays(ymd(),-40)}});await put({id:'due-header',type:'task',title:'Kontrolle',due:ymd(),done:false});render();});
 const header=page.locator('.page-header'),values=await header.locator('.header-fact strong').allTextContents();
 assert.equal(values[0],'1');assert.equal(values[1],'2');assert.match(values[2],/^ca\./);assert.match(await header.locator('.header-subtitle').innerText(),/3 Zelte · 4 Pflanzen/);
 assert.equal(await header.locator('.header-fact-detail').innerText(),'Zelt B');await header.locator('button.header-fact').click();
 assert.equal(await page.evaluate(()=>R.id),'b');assert.match(await page.locator('.page-header').innerText(),/T23\/55/);
}));
test('Tent header shows flowering day and grouped goals without repeating temperature',()=>isolated(async page=>{
 await headerGoalsFixture(page);await page.evaluate(async()=>{await put({...get('goal2'),envId:'a',flowerDays:63});await put({id:'header-climate',type:'log',envId:'a',plantIds:[],date:nowLocal(),acts:['env'],env:{temp:24,rh:45},photos:[]});go({v:'env',id:'a',tab:'plants'});});
 const header=page.locator('.page-header');assert.deepEqual((await header.locator('.header-fact strong').allTextContents()).slice(0,2),['2','T23']);assert.match(await header.innerText(),/2 Blüteziele/);assert.doesNotMatch(await header.innerText(),/24 °C/);
 await header.locator('button.header-fact').click();assert.equal(await page.locator('.overlay .goal-header-row').count(),2);assert.match(await page.locator('.overlay').innerText(),/T23\/60/);assert.match(await page.locator('.overlay').innerText(),/T23\/63/);
 await page.locator('.overlay .goal-header-row').first().click();assert.equal(await page.locator('.overlay').count(),0);assert.equal(await page.evaluate(()=>R.id),'a');
}));
test('Empty flowering tents show lights off and restore the climate display when occupied',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([
   {...get('a'),name:'Blühzelt 1',schedule:'12/12',lightOn:'00:00',lightOff:'00:00'},
   {...get('plant'),archived:true},
   {id:'old-climate',type:'log',envId:'a',date:nowLocal(),acts:['env'],env:{temp:23,rh:48}},
   {id:'nursery-test',type:'env',kind:'nursery',name:'Anzuchtzelt'}
  ]);
  tab('today');
 });
 const tent=page.locator('.ecard').filter({hasText:'Blühzelt 1'});
 assert.match(await tent.innerText(),/Zelt leer · Licht aus/);
 assert.equal(await tent.locator('.clim,.lamp-summary').count(),0);
 assert.equal(await page.locator('.ecard').filter({hasText:'Anzuchtzelt'}).locator('.clim').count(),1);
 await page.evaluate(()=>tab('garden'));
 await page.getByRole('button',{name:/Umgebungen/}).click();
 assert.match(await tent.innerText(),/Zelt leer · Licht aus/);
 await tent.locator('.ehead').click();
 assert.match(await page.locator('.tent-info').innerText(),/Zelt leer · Licht aus/);
 assert.equal(await page.locator('.tent-info .clim,.tent-info .lamp-summary').count(),0);
 await page.evaluate(async()=>{await put({...get('plant'),archived:false});render()});
 assert.equal(await page.locator('.tent-info .clim').count(),1);
 assert.match(await page.locator('.tent-info .clim').innerText(),/23/);
 assert.equal(await page.locator('.tent-info .lamp-summary').count(),1);
 assert.equal(await page.evaluate(()=>get('a').lightOn),'00:00');
}));

test('Empty drying tents hide current climate and drying details until occupied',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await put({id:'dry-old-climate',type:'log',envId:'dry',date:nowLocal(),acts:['env'],env:{temp:19,rh:56}});
  tab('today');
 });
 const tent=page.locator('.ecard[data-tent-kind="dry"]');
 assert.match(await tent.innerText(),/Zelt leer/);
 assert.equal(await tent.locator('.clim').count(),0);
 await tent.locator('.ehead').click();
 assert.match(await page.locator('.page-header').innerText(),/Zelt leer/);
 assert.doesNotMatch(await page.locator('.page-header').innerText(),/Startdatum|Trockengewicht/);
 assert.equal(await page.locator('.tent-info .clim').count(),0);
 assert.equal(await page.locator('.dry-tent-actions button').count(),4);
 await page.evaluate(async()=>{await put({...get('plant'),envId:'dry',phases:{drying:ymd()}});render()});
 assert.match(await page.locator('.page-header').innerText(),/Startdatum/);
 assert.match(await page.locator('.tent-info .clim').innerText(),/19/);
 assert.equal(await page.evaluate(()=>get('dry-old-climate').env.rh),56);
}));

test('Headers handle empty goals, nursery phases and actual drying information',()=>isolated(async page=>{
 await page.evaluate(()=>go({v:'today'}));assert.deepEqual((await page.locator('.header-fact strong').allTextContents()).slice(1),['0','—']);
 await page.evaluate(async()=>{await put({...get('a'),kind:'nursery',name:'Anzuchtzelt'});go({v:'env',id:'a'});});assert.match(await page.locator('.page-header').innerText(),/Wachstum/);assert.match(await page.locator('.page-header').innerText(),/T21/);assert.doesNotMatch(await page.locator('.page-header').innerText(),/Blüteziel/);
 await page.evaluate(async()=>{await put({...get('plant'),envId:'dry',phases:{flower:addDays(ymd(),-40),drying:addDays(ymd(),-4)}});go({v:'env',id:'dry'});});
 assert.match(await page.locator('.page-header').innerText(),/T5/);assert.match(await page.locator('.page-header').innerText(),/Startdatum/);assert.doesNotMatch(await page.locator('.page-header').innerText(),/Blüteziel|Trockengewicht/);
 await page.evaluate(async()=>{await put({id:'actual-dry-weight',type:'log',envId:'dry',plantIds:['plant'],date:nowLocal(),acts:['harvest'],harvest:{dry:123,n:1},photos:[]});render();});assert.match(await page.locator('.page-header').innerText(),/123 g/);assert.match(await page.locator('.page-header').innerText(),/Trockengewicht/);
}));
test('Reached flowering goals stay visible without automatically harvesting',()=>isolated(async page=>{
 await headerGoalsFixture(page);await page.evaluate(async()=>{await put({...get('goal2'),flowerDays:10});render();});assert.match(await page.locator('.page-header').innerText(),/Blüteziel erreicht/);assert.equal(await page.evaluate(()=>get('goal2').phases.drying),undefined);assert.equal(await page.evaluate(()=>get('goal2').archived),undefined);
}));
test('Goal headers and clickable goal lists fit mobile and desktop in both themes',()=>isolated(async page=>{
 await headerGoalsFixture(page);
 for(const width of [320,390,665,899,900,1280])for(const theme of ['light','dark'])for(const route of [{v:'today'},{v:'env',id:'a'},{v:'env',id:'dry'}]){
  await page.setViewportSize({width,height:610});await page.evaluate(({theme,route})=>{setTheme(theme);go(route);},{theme,route});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Goal header fits '+width+' '+theme+' '+route.v);
  if([390,665].includes(width)&&route.id!=='dry'){await page.locator('.ui-symbol').evaluateAll(ns=>Promise.all(ns.map(n=>n.decode().catch(()=>{}))));await page.screenshot({path:require('node:os').tmpdir()+'/goal-header-'+theme+'-'+width+'-'+route.v+'.png'});}
 }
 await page.setViewportSize({width:320,height:610});await page.evaluate(()=>showFlowerGoals());assert.ok(await page.locator('.sbody').evaluate(n=>n.scrollWidth<=n.clientWidth));
}));


async function upcomingHeaderFixture(page){
 await page.evaluate(async()=>{
  for(const [id,title,repeat] of [['inspect','🔍 Schädlingskontrolle',3],['leaves','✂️ Entlauben',0],['nettask','Netz spannen',0]])
   await put({id,type:'task',title,envId:id==='inspect'?null:'a',due:addDays(ymd(),1),repeat,done:false});
  go({v:'today'});
 });
}
test('Today places due and upcoming tasks in its header without duplicates',()=>isolated(async page=>{
 await upcomingHeaderFixture(page);
 await page.evaluate(async()=>{
  await put({id:'due-now',type:'task',title:'Heute prüfen',due:ymd(),done:false});
  await put({id:'late-task',type:'task',title:'Überfällige Kontrolle',due:addDays(ymd(),-1),done:false});
  await put({id:'later-task',type:'task',title:'Erst nächste Woche',due:addDays(ymd(),7),done:false});
  await put({id:'done-task',type:'task',title:'Bereits erledigt',due:ymd(),done:true});render();
 });
 const header=page.locator('.page-header');
 assert.equal(await header.locator('.task').count(),5);assert.equal(await page.locator('.wrap .task').count(),0);
 const titles=(await header.locator('.task .tt').allTextContents()).map(t=>t.trim());assert.deepEqual(titles.slice(0,2),['Überfällige Kontrolle','Heute prüfen']);
 assert.deepEqual(await header.locator('.header-task-period h3').allTextContents(),['Jetzt fällig','Demnächst']);assert.equal(await header.locator('.header-fact strong').first().innerText(),'2');
 assert.equal(await header.getByRole('heading',{name:'Heute',exact:true}).count(),1);
 assert.equal(await header.locator('.header-title').evaluate(n=>n.getBoundingClientRect().height),1);
}));
test('Header artwork loads locally and stays available in the offline shell',()=>isolated(async page=>{
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 const config=vm.runInNewContext(sw+';({cache:C,shell:SHELL})',{self:{addEventListener(){}}});
 const build=appSource.match(/const APP_BUILD=(\d+)/)[1];assert.equal(config.cache,'jonny-v'+build);
 const images = ['header-botanical-v75.webp', 'today-canopy.webp', 'today-leaf-shadow.webp', 'today-leaf-detail.webp', 'tent-view-header.webp'];
 for (const file of images) assert.ok(config.shell.includes('./assets/'+file), file);
 await page.evaluate(async files => {
  await Promise.all(files.map(async file => {
   const image = new Image();
   image.src = 'assets/'+file;
   await image.decode();
  }));
  setTheme('light');
  go({v:'today'});
 }, images);
 const header = page.locator('.page-header');
 assert.match(await header.evaluate(n=>getComputedStyle(n,'::before').backgroundImage),/today-canopy\.webp/);
 assert.match(await header.evaluate(n=>getComputedStyle(n,'::after').backgroundImage),/today-leaf-shadow\.webp/);
 assert.equal(await header.evaluate(n=>getComputedStyle(n,'::after').pointerEvents),'none');
 assert.match(await page.locator('.ecard .ehead').first().evaluate(n=>getComputedStyle(n).backgroundImage),/today-leaf-detail\.webp/);
 await page.evaluate(()=>setTheme('dark'));
 assert.match(await header.evaluate(n=>getComputedStyle(n,'::before').backgroundImage),/header-botanical-v75\.webp/);
 await page.evaluate(()=>{setTheme('light');go({v:'garden',gt:'envs'})});
 assert.match(await header.evaluate(n=>getComputedStyle(n,'::before').backgroundImage),/header-botanical-v75\.webp/);
 assert.equal(await header.evaluate(n=>getComputedStyle(n,'::before').pointerEvents),'none');
 assert.equal(await page.locator('.ecard .ehead').first().evaluate(n=>getComputedStyle(n).backgroundImage),'none');
 await page.evaluate(()=>go({v:'env',id:'a',tab:'plants'}));
 assert.match(await header.evaluate(n=>getComputedStyle(n,'::before').backgroundImage),/tent-view-header\.webp/);
 await page.evaluate(()=>setTheme('dark'));
 assert.match(await header.evaluate(n=>getComputedStyle(n,'::before').backgroundImage),/tent-view-header\.webp/);
 await page.evaluate(()=>{setTheme('light');go({v:'plant',id:'plant'})});
 assert.match(await header.evaluate(n=>getComputedStyle(n,'::before').backgroundImage),/header-botanical-v75\.webp/);
}));
test('Header reminders remain editable and repeating tasks advance after completion',()=>isolated(async page=>{
 await upcomingHeaderFixture(page);const row=()=>page.locator('.header-task-panel .task').filter({hasText:'Schädlingskontrolle'});
 await row().locator('.grow1').click();assert.equal(await page.locator('.overlay [name=title]').inputValue(),'🔍 Schädlingskontrolle');
 await page.locator('.overlay [data-x]').click();await row().locator('.chk').click();
 await page.waitForFunction(()=>get('inspect').done===true);
 assert.ok(await page.evaluate(()=>{const t=get(get('inspect').nextId);return t&&!t.done&&t.due===addDays(ymd(),4)}));
 assert.equal(await row().count(),0,'The repeat lies beyond the three-day upcoming window');
 await page.locator('.header-task-heading button').click();assert.match(await page.locator('.overlay .shead').innerText(),/Neue Erinnerung/);
 await page.locator('.overlay [name=title]').fill('Neue Kopf-Erinnerung');await saveSheet(page);
 assert.equal(await page.locator('.header-task-panel .task').filter({hasText:'Neue Kopf-Erinnerung'}).count(),1);
}));
test('Header retains automatic addon reminders and the feeding editor',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await put({id:'due-addon',type:'addon',name:'Test-Enzyme',interval:7,options:[{name:'Test-Enzyme',dose:1}]});
  await put({...get('a'),addonIds:['due-addon']});render();
 });
 assert.match(await page.locator('.header-task-panel').innerText(),/Test-Enzyme geben/);
 assert.equal(await page.locator('.header-fact strong').first().innerText(),'1');
 await page.locator('.header-task-panel .chk').click();assert.equal(await page.locator('.overlay .sec[data-sec=feed]').count(),1);
}));
test('Empty Today is compact and onboarding keeps its visible title',()=>isolated(async page=>{
 assert.equal(await page.locator('.header-tasks-clear').innerText(),'✓ Heute ist nichts fällig.');
 assert.equal(await page.locator('.header-task-list').count(),0);
 await page.evaluate(async()=>{for(const e of envs())await del(e.id);render();});
 assert.equal(await page.locator('.header-task-panel').count(),0);assert.equal(await page.locator('.header-title').evaluate(n=>n.getBoundingClientRect().height>10),true);
 assert.equal(await page.getByRole('button',{name:'3 Zelte + Trockenzelt anlegen'}).count(),1);
}));
test('Compact task header fits both themes and keeps long lists accessible',()=>isolated(async page=>{
 await upcomingHeaderFixture(page);
 for(const width of [320,390,665,899,900,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:610});await page.evaluate(theme=>{setTheme(theme);go({v:'today'});},theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Task header fits '+width+' '+theme);
  assert.ok(await page.locator('.header-task-panel .chk').first().evaluate(n=>{const r=n.getBoundingClientRect();return r.width>=32&&r.height>=32}));
  if(width===665){assert.ok((await page.locator('.ecard').first().boundingBox()).y<330,'Slim task rows bring tents higher than the former 375px position');}
  if([390,665].includes(width)){await page.locator('.ui-symbol').evaluateAll(ns=>Promise.all(ns.map(n=>n.decode().catch(()=>{}))));await page.screenshot({path:require('node:os').tmpdir()+'/tasks-header-'+theme+'-'+width+'.png'});}
 }
 await page.evaluate(async()=>{for(let i=0;i<30;i++)await put({id:'many'+i,type:'task',title:'Eine längere Kontrolle mit Zusatzinformationen '+i,due:ymd(),done:false});render();});
 const list=page.locator('.header-task-list');assert.equal(await list.locator('.task').count(),33);
 assert.ok(await list.evaluate(n=>n.scrollHeight>n.clientHeight));await list.locator('.task').last().locator('.grow1').click();
 assert.match(await page.locator('.overlay [name=title]').inputValue(),/Netz spannen/);
}));


async function calendarFixture(page){
 await page.evaluate(async()=>{
  await put({...get('plant'),phases:{veg:addDays(ymd(),-40),flower:addDays(ymd(),-22)}});
  await put({id:'cal-flower',type:'plant',name:'Zweite Blüte',envId:'a',phases:{flower:addDays(ymd(),-22)}});
  go({v:'cal'});
 });
}
test('Calendar groups harvest planning, jumps to its month and opens the affected plants',()=>isolated(async page=>{
 await calendarFixture(page);const target=await page.evaluate(()=>flowerTarget(get('plant')).date);
 assert.equal(await page.evaluate(()=>calendarPlantDates().find(e=>e.kind==='goal').plantIds.length),2);
 await page.locator('.calendar-next-goal').click();assert.equal(await page.evaluate(()=>R.sel),target);assert.equal(await page.evaluate(()=>R.month),target.slice(0,7));
 assert.equal(await page.locator(`[data-calendar-date="${target}"] .cal-dot-goal`).count(),1);
 assert.match(await page.locator(`[data-calendar-date="${target}"]`).getAttribute('aria-label'),/Ungefähres Blüteziel für 2 Pflanzen/);
 assert.equal(await page.locator('[data-calendar-kind=goal]').count(),1);assert.doesNotMatch(await page.locator('.calwrap').innerText(),/Nichts an diesem Tag/);
 await page.locator('[data-calendar-kind=goal]').click();assert.equal(await page.locator('[data-calendar-plant]').count(),2);
 assert.match(await page.locator('.overlay').innerText(),/keine automatische Ernte/);
 await page.locator('[data-calendar-plant="plant"]').click();assert.equal(await page.evaluate(()=>R.id),'plant');
 assert.equal(await page.evaluate(()=>get('plant').phases.drying),undefined);
}));
test('Calendar respects strain and plant goals and stops planning after drying or archive',()=>isolated(async page=>{
 await calendarFixture(page);await page.evaluate(async()=>{
  await put({id:'cal-strain',type:'strain',name:'Kalendersorte',flowerWeeks:9});
  await put({...get('plant'),strain:'Kalendersorte'});await put({...get('cal-flower'),flowerDays:55});render();
 });
 assert.deepEqual(await page.evaluate(()=>calendarPlantDates().filter(e=>e.kind==='goal').map(e=>e.detail).sort()),['Zelt A · 55 Blütetage','Zelt A · 63 Blütetage']);
 await page.evaluate(async()=>{await put({...get('plant'),phases:{...get('plant').phases,drying:ymd()}});await put({...get('cal-flower'),archived:true});render();});
 assert.equal(await page.locator('.calendar-next-goal').count(),0);assert.equal(await page.evaluate(()=>calendarPlantDates().filter(e=>e.kind==='goal').length),0);
 assert.match(await page.locator('.calendar-event').innerText(),/Trocknungsstart/);
}));
test('Calendar shows recorded phase and important changes without Curing milestones',()=>isolated(async page=>{
 await calendarFixture(page);await page.evaluate(async()=>{
  await put({...get('plant'),phases:{flower:addDays(ymd(),-22),drying:ymd(),curing:addDays(ymd(),1)}});
  await put({id:'cal-light',type:'log',date:nowLocal(),envId:'a',acts:['light'],plantIds:['plant'],note:'Lampe geändert',photos:[]});
  await put({id:'cal-move',type:'log',date:nowLocal(),envId:'a',acts:['move'],plantIds:['plant'],note:'Zelt gewechselt',photos:[]});
  await put({id:'cal-curing-log',type:'log',date:addDays(ymd(),1)+'T12:00',envId:'a',acts:['harvest','phase'],phase:'curing',plantIds:['plant'],photos:[]});
  selectCalendarDate(ymd());
 });
 assert.match(await page.locator('.calwrap').innerText(),/Trocknungsstart/);assert.match(await page.locator('.calwrap').innerText(),/Lampe geändert/);assert.match(await page.locator('.calwrap').innerText(),/Zelt gewechselt/);
 assert.equal(await page.locator('.cal-dot-phase').count()>0,true);
 assert.equal(await page.evaluate(()=>calendarPlantDates().some(e=>e.title.includes('Curing'))),false);
 await page.evaluate(()=>selectCalendarDate(addDays(ymd(),1)));assert.equal(await page.locator('.calendar-event').count(),0);assert.equal(await page.locator('.cal button.sel .cal-dot-phase').count(),0);
}));
test('Calendar milestones fit both themes and narrow screens, including a busy day',()=>isolated(async page=>{
 await calendarFixture(page);await page.evaluate(async()=>{const d=flowerTarget(get('plant')).date;await put({id:'cal-task',type:'task',title:'Kontrolle',due:d});await put({id:'cal-note',type:'log',date:d+'T12:00',envId:'a',acts:[],note:'Kontrolle',photos:[]});await put({id:'cal-dry',type:'plant',name:'Trocknung',envId:'dry',phases:{drying:d}});selectCalendarDate(d);});
 for(const width of [320,390,665,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);render()},theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Calendar fits '+width+' '+theme);
  assert.equal(await page.locator('.cal button.sel .dots i').count(),4);
  if(width===665)await page.screenshot({path:require('node:os').tmpdir()+'/calendar-milestones-'+theme+'.png',fullPage:true});
 }
}));


test('UI audit: all Picsart symbols decode and are bundled for offline use',()=>isolated(async page=>{
 await page.evaluate(()=>openOverlay('<div class="shead"><button data-x>Schließen</button><b>Symbole</b></div><div class="sbody">'+Object.keys(PICSART_ICONS).map(k=>'<div>'+picsartIcon(k)+' '+PICSART_ICONS[k]+'</div>').join('')+'</div>'));
 const icons=page.locator('.overlay .ui-symbol');await icons.evaluateAll(ns=>Promise.all(ns.map(n=>n.decode().catch(()=>{}))));
 assert.equal(await icons.count(),await page.evaluate(()=>Object.keys(PICSART_ICONS).length+1));assert.ok(await icons.evaluateAll(ns=>ns.every(n=>n.naturalWidth>0)));
 const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');for(const src of await icons.evaluateAll(ns=>[...new Set(ns.map(n=>'./'+new URL(n.src).pathname.slice(1)))]))assert.ok(sw.includes('"'+src+'"'),'Offline symbol '+src);
}));
test('UI audit: new symbols appear in Today, inventory and theme controls',()=>isolated(async page=>{
 await page.evaluate(()=>put({id:'test-stock',type:'stockProduct',name:'Testartikel',unit:'Stück'}));
 for(const [width,theme] of [[320,'dark'],[390,'light'],[1280,'dark'],[1280,'light']]){
  await page.setViewportSize({width,height:844});
  await page.evaluate(theme=>{setTheme(theme);tab('today')},theme);
  const nav=page.locator('.tabbar').getByRole('button',{name:'Heute',exact:true});
  assert.equal(await nav.locator('[data-symbol=today]').count(),1);
  assert.equal(await page.locator('.page-header .header-crumb [data-symbol=today]').count(),1);

  await page.evaluate(()=>go({v:'inventory',tab:'shopping'}));
  const prices=page.getByRole('button',{name:'Preise',exact:true});
  assert.equal(await prices.locator('[data-symbol=prices]').count(),1);
  await prices.click();
  await page.getByRole('button',{name:/^Lagerbestand/}).click();
  assert.equal(await page.getByRole('button',{name:'− Verbrauch',exact:true}).locator('[data-symbol=stockOut]').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

  await page.evaluate(()=>tab('more'));
  const systemTheme=page.getByRole('button',{name:'Wie iPhone/Mac',exact:true});
  assert.equal(await systemTheme.locator('[data-symbol=device]').count(),1);
  await systemTheme.click();
  assert.equal(await page.evaluate(()=>themePref()),'auto');
 }
 await page.evaluate(async()=>{for(const env of envs())await del(env.id);tab('today')});
 assert.equal(await page.locator('.page-header h1 [data-symbol=today]').count(),1);
}));
test('Tabs 1.0.59: selected tab stays visible on phones and stock buttons keep one line',()=>isolated(async page=>{
 await page.evaluate(()=>put({id:'test-stock',type:'stockProduct',name:'Testartikel',unit:'Stück'}));
 const visible=()=>page.evaluate(()=>{const bar=document.querySelector('#app .tabs'),a=bar.getBoundingClientRect(),b=bar.querySelector('.tab.on').getBoundingClientRect();return b.left>=a.left-1&&b.right<=a.right+1});
 for(const width of [320,375,390]){
  await page.setViewportSize({width,height:844});
  await page.evaluate(()=>go({v:'env',id:'a',tab:'plants'}));
  await page.locator('#app .tabs .tab').last().click();assert.ok(await visible(),'Zelt '+width);
  await page.locator('#app .tabs .tab').first().click();assert.ok(await visible(),'Zelt erster Reiter '+width);
  await page.evaluate(()=>go({v:'inventory',tab:'shopping'}));
  await page.getByRole('button',{name:'Preise',exact:true}).click();assert.ok(await visible(),'Preise '+width);
  assert.equal(await page.locator('.page-header h1 [data-symbol=prices]').count(),1);
  await page.evaluate(()=>go({v:'inventory',tab:'stock'}));
  const use=page.getByRole('button',{name:'− Verbrauch',exact:true}).locator('span');
  assert.ok(await use.evaluate(n=>n.getClientRects().length===1&&n.getBoundingClientRect().height<30&&n.getBoundingClientRect().right<=n.parentElement.getBoundingClientRect().right),'Verbrauch '+width);
 }
}));
test('UI audit: compact action menus and editor columns fit narrow and wide layouts',()=>isolated(async page=>{
 for(const width of [320,390,665,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:610});await page.evaluate(t=>{setTheme(t);go({v:'env',id:'a'});plusMenu()},theme);
  await page.locator('.pgrid').waitFor();await page.evaluate(()=>document.getAnimations().forEach(a=>a.finish()));
  assert.ok(await page.locator('.dlg').evaluate(n=>n.scrollWidth<=n.clientWidth));
  assert.equal(await page.locator('.pgrid button[data-color]').count(),15);
  await page.locator('.pgrid [data-k=feed]').click();await page.locator('.overlay').waitFor();
  assert.ok(await page.locator('.sbody').evaluate(n=>n.scrollWidth<=n.clientWidth));
  assert.ok(await page.locator('.acts .act').evaluateAll(ns=>ns.every(n=>Math.round(n.getBoundingClientRect().height*100)/100>=44)));
  if(width===665)assert.ok(await page.locator('.acts').evaluate(n=>n.getBoundingClientRect().height<200),'Action grid uses less height');
  await page.locator('.overlay [data-x]').click();
 }
}));
test('UI audit: keyboard stays in menus, Escape closes only the phase picker first',()=>isolated(async page=>{
 await page.evaluate(()=>{go({v:'env',id:'a'});document.querySelector('.header-actions button').focus();editLog({envId:'a',acts:['phase']})});
 const overlay=page.locator('.overlay');assert.equal(await overlay.getAttribute('role'),'dialog');assert.equal(await overlay.getAttribute('aria-modal'),'true');
 const first=overlay.locator('[data-x]');await first.focus();await page.keyboard.press('Shift+Tab');assert.ok(await page.evaluate(()=>document.activeElement.closest('.overlay')!==null));
 const trigger=overlay.locator('.phase-trigger');await trigger.click();await page.keyboard.press('Escape');assert.equal(await overlay.count(),1);assert.equal(await trigger.getAttribute('aria-expanded'),'false');
 await page.keyboard.press('Escape');assert.equal(await overlay.count(),0);assert.ok(await page.evaluate(()=>document.activeElement.closest('.header-actions')!==null));
}));
test('UI audit: tent heading shows light plan and power in one line, lamp settings stay in the open tent',()=>isolated(async page=>{
 await page.evaluate(async()=>{await put({...get('a'),size:'120x240x200',medium:'Coco',lightOn:'17:00',lightOff:'05:00',lamps:[{id:'led',name:'LED 720',maxWatt:720,dimmable:true,percent:100,enabled:true}]});go({v:'today'});});
 const card=page.locator('.ecard').first(),meta=await card.locator('.ehead').innerText();assert.doesNotMatch(meta,/120x240x200|Coco|Lampe/);assert.match(meta,/18\/6 · 17:00–05:00 · ~720 W/);assert.equal(await card.locator('.lamp-summary').count(),0);
 await card.locator('.ehead').click();assert.match(await page.locator('.lamp-summary').innerText(),/720/);assert.equal(await page.locator('.lamp-summary button').count(),1);
}));

test('UI audit: lamp panel collapses, remembers its state and still opens the lighting editor',()=>isolated(async page=>{
 await page.evaluate(async()=>{await put({...get('a'),lamps:[{id:'one',maxWatt:240,enabled:true,dimmable:false},{id:'two',maxWatt:300,enabled:false,dimmable:true,percent:100}]});go({v:'env',id:'a',tab:'plants'});});const panel=()=>page.locator('.lamp-summary').first();
 assert.equal(await panel().getAttribute('open'),null);assert.equal(await panel().locator('button').isVisible(),false);
 await panel().locator('summary').click();await page.waitForFunction(()=>expandedLampPanels.has('a'));assert.equal(await panel().locator('button').isVisible(),true);
 await page.evaluate(()=>render());assert.equal(await panel().locator('button').isVisible(),true);
 await panel().locator('button').click();assert.match(await page.locator('.overlay .shead').innerText(),/Licht einstellen/);
 await page.locator('.overlay [data-x]').click();await panel().locator('summary').focus();await page.keyboard.press('Enter');
 assert.equal(await panel().locator('button').isVisible(),false);
}));


test('Pest icons: names map to distinct designs and unknown products keep a safe fallback',()=>isolated(async page=>{
 assert.deepEqual(await page.evaluate(()=>['Gelbtafeln & Blautafeln','Knoblauchsud','Neemöl','Netzschwefel','Nikotin','Purolyte','Neues Mittel'].map(pestSymbolKey)),['pestTraps','pestGarlic','pestNeem','pestSulfur','pestNicotine','pestPurolyte','defense']);
 assert.equal(await page.evaluate(()=>pestSymbolKey({name:' NEEMÖL biologisch '})),'pestNeem');assert.equal(await page.evaluate(()=>pestSymbolKey(null)),'defense');
}));
test('Pest icons: list and editor preserve names, notes and product settings',()=>isolated(async page=>{
 await page.evaluate(async()=>{for(const [i,name] of ['Gelbtafeln & Blautafeln','Knoblauchsud','Neemöl','Netzschwefel','Nikotin','Purolyte'].entries())await put({id:'pest-'+i,type:'pestp',name,method:'Sprühen',dose:2,unit:'ml/L',notes:'Notiz 🐞 <b>literal</b>'});go({v:'pests'});});
 assert.equal(await page.locator('.pest-product-name>.ui-symbol').count(),7,'Sechs eigene Mittel und Spruzit');assert.match(await page.locator('.wrap').innerText(),/Notiz 🐞 <b>literal<\/b>/);
 await page.locator('.entry').filter({hasText:'Neemöl'}).click();assert.equal(await page.locator('.overlay [name=name]').inputValue(),'Neemöl');
 await page.locator('.overlay [name=name]').fill('Knoblauchsud');assert.equal(await page.locator('[data-product-preview]').innerText(),'Knoblauchsud');
 await page.locator('.overlay [data-x]').click();assert.equal(await page.evaluate(()=>get('pest-2').name),'Neemöl');
}));
test('Pest icons: selected product preview and saved historical entry retain original measurements',()=>isolated(async page=>{
 await page.evaluate(async()=>{await put({id:'pest-product',type:'pestp',name:'Neemöl',dose:2,unit:'ml/L',method:'Sprühen'});editLog({envId:'a',acts:['pest']});});
 await page.locator('.overlay [data-pestp]').selectOption('pest-product');assert.equal(await page.locator('[data-log-pest-preview]').innerText(),'Neemöl');await saveSheet(page);
 const saved=await page.evaluate(()=>all('log').find(l=>l.pest?.name==='Neemöl'));assert.equal(saved.pest.dose,2);assert.equal(saved.pest.method,'Sprühen');
 await page.evaluate(async()=>{await put({...get('pest-product'),name:'Knoblauchsud'});});assert.equal(await page.evaluate(l=>pestSymbolKey(l.pest),saved),'pestNeem');
}));


test('Pest icons: six images stay distinct across themes, lists, reminders and historical logs',()=>isolated(async page=>{
 await page.evaluate(async()=>{for(const [i,name] of ['Gelbtafeln & Blautafeln','Knoblauchsud','Neemöl','Netzschwefel','Nikotin','Purolyte'].entries())await put({id:'symbol-pest-'+i,type:'pestp',name});});
 for(const width of [320,390,665,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:610});await page.evaluate(theme=>{setTheme(theme);go({v:'pests'})},theme);
  const icons=page.locator('.pest-product-name>.ui-symbol');await icons.evaluateAll(ns=>Promise.all(ns.map(n=>n.decode().catch(()=>{}))));
  assert.equal(new Set(await icons.evaluateAll(ns=>ns.map(n=>n.dataset.symbol).filter(key=>key!=='defense'))).size,7);assert.ok(await icons.evaluateAll(ns=>ns.every(n=>n.naturalWidth===128)));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(width===665)await page.screenshot({path:require('node:os').tmpdir()+'/gwj-pest-icons-'+theme+'.png',fullPage:true});
 }
 await page.evaluate(async()=>{await put({id:'pest-reminder',type:'task',title:'🐞 Neemöl prüfen',act:'pest',pestId:'symbol-pest-2',due:ymd(),done:false});go({v:'today'});});
 assert.equal(await page.locator('.header-task-panel .tt>.ui-symbol').getAttribute('data-symbol'),'pestNeem');assert.equal(await page.evaluate(()=>get('pest-reminder').title),'🐞 Neemöl prüfen');
 const icons=await page.evaluate(()=>{const l={pest:{name:'Neemöl'}};return [logActionIcon(l,'pest'),logLines(l).join('')]});for(const html of icons)assert.match(html,/data-symbol="pestNeem"/);
}));


test('Reminder options: new actions and title suggestions match the requested choices',()=>isolated(async page=>{
 await page.evaluate(()=>editTask());assert.deepEqual(await page.locator('#tact [data-a]').evaluateAll(ns=>ns.map(n=>n.dataset.a)),['','inspect','pest','prune','env','transplant']);
 const sug=await page.locator('[data-sug]').evaluateAll(ns=>ns.map(n=>n.dataset.sug));assert.deepEqual(sug,['✂️ Entlauben','🔍 Schädlingskontrolle','🪴 Umtopfen','🕸️ Netz spannen']);
 await page.locator('[data-sug]').filter({hasText:'Netz spannen'}).click();assert.equal(await page.locator('[name=title]').inputValue(),'🕸️ Netz spannen');await saveSheet(page);
 const t=await page.evaluate(()=>all('task').find(t=>t.title==='🕸️ Netz spannen'));assert.equal(t.act,null);
}));
test('Reminder options: inspection logs only an inspection and supports editing and undo',()=>isolated(async page=>{
 await page.evaluate(()=>editTask());await page.locator('#tact [data-a=inspect]').click();await page.locator('[name=env]').selectOption('a');await saveSheet(page);
 const id=await page.evaluate(()=>all('task').find(t=>t.act==='inspect').id);await page.evaluate(id=>{toggleTask(id)},id);await answerDialog(page,'none');await page.waitForFunction(id=>get(id).done,id);
 const data=await page.evaluate(id=>{const t=get(id),l=get(t.logId);return{done:t.done,log:l,label:logLabel(l),icon:logActionIcon(l,'inspect')}},id);
 assert.equal(data.done,true);assert.deepEqual(data.log.acts,['inspect']);assert.equal(data.log.pest,undefined);assert.equal(data.label,'Schädlingskontrolle (Nichts gefunden)');assert.match(data.icon,/data-symbol="inspect"/);
 await page.evaluate(id=>editLog(get(get(id).logId)),id);await page.locator('[name=note]').fill('Kontrolle dokumentiert');await saveSheet(page);
 assert.deepEqual(await page.evaluate(id=>get(get(id).logId).acts,id),['inspect']);await page.evaluate(id=>{toggleTask(id)},id);await answerDialog(page,'drop');await page.waitForFunction(id=>!get(id).done,id);assert.equal(await page.evaluate(id=>get(id).done,id),false);assert.equal(await page.evaluate(id=>get(id),data.log.id),undefined);
}));
test('Reminder options: repotting stays pending until the new pot is saved',()=>isolated(async page=>{
 await page.evaluate(()=>editTask());await page.locator('#tact [data-a=transplant]').click();await page.locator('[name=env]').selectOption('a');await saveSheet(page);
 const id=await page.evaluate(()=>all('task').find(t=>t.act==='transplant').id);await page.evaluate(id=>toggleTask(id),id);
 assert.equal(await page.evaluate(id=>get(id).done,id),false);await page.locator('.overlay [data-x]').click();assert.equal(await page.evaluate(id=>get(id).done,id),false);
 await page.evaluate(id=>toggleTask(id),id);await page.locator('.overlay [name=pot]').fill('11 L Stofftopf');await saveSheet(page);
 const data=await page.evaluate(id=>{const t=get(id);return{task:t,log:get(t.logId),pot:get('plant').pot}},id);assert.equal(data.task.done,true);assert.deepEqual(data.log.acts,['transplant']);assert.equal(data.log.pot,'11 L Stofftopf');assert.equal(data.pot,'11 L Stofftopf');
}));
test('View cache speeds up rendering without serving stale data',()=>isolated(async page=>{
 await page.evaluate(()=>go({v:'garden'}));
 const r=await page.evaluate(async()=>{const out={idle:viewCache===null};
  const before=logsOfPlant('plant').length;await put({id:'fresh',type:'log',envId:'a',plantIds:['plant','plant'],date:nowLocal(),acts:['note'],note:'neu',photos:[]});
  out.direct=logsOfPlant('plant').length-before;
  let inView=null;const orig=vGarden;vGarden=function(){const a=logsOfPlant('plant').length;localPut({...get('fresh'),plantIds:[]});const b=logsOfPlant('plant').length;inView=[a,b,viewCache===null];return orig()};
  go({v:'garden'});vGarden=orig;out.inView=inView;out.after=viewCache===null;
  const list=all('plant');list.sort(()=>0);list.length=0;out.copy=all('plant').length>0;
  out.sorted=[{name:'P10'},{name:'p2'},{name:'Ä1'},{name:'P1'}].sort(byName).map(x=>x.name).join(',');
  out.dates=[fmtDay('2026-12-09'),fmtN(1400.25,1),fmtN(5.8)];
  return out});
 assert.equal(r.idle,true);assert.equal(r.direct,1,'Neuer Eintrag sofort sichtbar, doppelte Pflanzen-ID zählt einmal');
 assert.deepEqual(r.inView,[ r.inView[0], r.inView[0]-1, true ],'Schreiben während des Aufbaus verwirft den Zwischenspeicher');
 assert.equal(r.after,true);assert.equal(r.copy,true,'Aufrufer erhalten Kopien');
 assert.equal(r.sorted,'Ä1,P1,p2,P10');assert.equal(r.dates[1],'1.400,3');assert.equal(r.dates[2],'5,8');
}));
test('Unticking a completed reminder asks before deleting its linked entry',()=>isolated(async page=>{
 await page.evaluate(async()=>{await put({id:'rt',type:'task',title:'Umtopfen',act:'transplant',envId:'a',plantIds:['plant'],done:false,due:ymd()});toggleTask('rt')});
 await page.locator('.overlay [name=pot]').fill('11 L Stofftopf');await page.locator('.overlay [name=note]').fill('Wurzeln gesund');await saveSheet(page);
 const logId=await page.evaluate(async()=>{const l=structuredClone(get(get('rt').logId));const blob=new Blob(['x'],{type:'image/jpeg'});l.photos=[await putPhoto(blob,'rt-photo')];await put(l);return l.id});
 await page.evaluate(()=>{toggleTask('rt')});await page.locator('.dlgbg').waitFor();
 const text=await page.locator('.dlgbg').innerText();assert.match(text,/Erinnerung wieder öffnen/);assert.match(text,/1 Foto/);
 await answerDialog(page,'no');
 assert.deepEqual(await page.evaluate(id=>({done:get('rt').done,log:!!get(id)}),logId),{done:true,log:true},'Abbrechen ändert nichts');
 await page.evaluate(()=>{toggleTask('rt')});await answerDialog(page,'keep');await page.waitForFunction(()=>!get('rt').done);
 assert.deepEqual(await page.evaluate(id=>({done:get('rt').done,logId:get('rt').logId,note:get(id)?.note,photo:mem.photos.has('rt-photo')}),logId),{done:false,logId:null,note:'Wurzeln gesund',photo:true},'Eintrag behalten lässt Eintrag und Foto stehen');
 await page.evaluate(()=>{toggleTask('rt')});await page.locator('.overlay [name=pot]').fill('15 L Stofftopf');await saveSheet(page);
 const second=await page.evaluate(async()=>{const l=structuredClone(get(get('rt').logId));l.photos=[await putPhoto(new Blob(['y'],{type:'image/jpeg'}),'rt-photo-2')];await put(l);return l.id});
 await page.evaluate(()=>{toggleTask('rt')});await answerDialog(page,'drop');await page.waitForFunction(()=>!get('rt').done&&!mem.photos.has('rt-photo-2'));
 assert.deepEqual(await page.evaluate(([a,b])=>({done:get('rt').done,first:!!get(a),second:!!get(b),photo:mem.photos.has('rt-photo-2')}),[logId,second]),{done:false,first:true,second:false,photo:false},'Löschen entfernt nur den verknüpften Eintrag samt Fotos');
}));
test('Reminder options: editing existing nutrient and light reminders preserves their action',()=>isolated(async page=>{
 for(const act of ['feed','light']){
  await page.evaluate(async act=>{await put({id:'old-'+act,type:'task',title:'Bestehende Erinnerung',act,envId:'a',mixId:act==='feed'?'saved-mix':null});editTask(get('old-'+act))},act);
  assert.equal(await page.locator('#tact .on').getAttribute('data-a'),act);await page.locator('[name=title]').fill('Geänderte Erinnerung');await saveSheet(page);
  assert.equal(await page.evaluate(act=>get('old-'+act).act,act),act);
 }
}));
test('Reminder options: new choices fit both themes and narrow displays',()=>isolated(async page=>{
 for(const width of [320,390,665,986])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:610});await page.evaluate(theme=>{setTheme(theme);editTask()},theme);
  assert.ok(await page.locator('.sbody').evaluate(n=>n.scrollWidth<=n.clientWidth));
  await page.locator('.ui-symbol').evaluateAll(ns=>Promise.all(ns.map(n=>n.decode().catch(()=>{}))));
  if(width===986)await page.screenshot({path:require('node:os').tmpdir()+'/reminder-options-'+theme+'.png'});
  await page.locator('.overlay [data-x]').click();
 }
}));


async function chartDashboardFixture(page){await page.evaluate(async()=>{
 await put({...get('a'),name:'Blühzelt 1',lightOn:'17:00',lightOff:'05:00'});
 await put({...get('plant'),phases:{flower:addDays(ymd(),-23)}});
 for(const [id,date,temp,rh] of [['climate-off',addDays(ymd(),-2)+'T06:00',20,55],['climate-on',addDays(ymd(),-2)+'T18:00',24,45]])await put({id,type:'log',envId:'a',plantIds:[],date,acts:['env'],env:{temp,rh},photos:[]});
 await put({id:'feed-history',type:'log',envId:'a',plantIds:['plant'],date:addDays(ymd(),-1)+'T12:00',acts:['water','feed'],water:{ph:5.8,ec:1400,rph:6.1,rec:1800,amount:2.5},photos:[]});
 await put({id:'feed-missing',type:'log',envId:'a',plantIds:['plant'],date:nowLocal(),acts:['water','feed'],water:{ph:5.9,ec:1500},photos:[]});
 const actions=[['transplant',{pot:'11 L'}],['train',{training:['Entlauben']}],['train',{training:['LST']}],['net',{}],['inspect',{}],['pest',{pest:{name:'Neemöl'}}]];
 for(const [i,[act,fields]]of actions.entries())await put({id:'care-chart-'+i,type:'log',envId:'a',plantIds:['plant'],date:addDays(ymd(),-2)+'T'+String(10+i).padStart(2,'0')+':00',acts:[act],photos:[],...fields});
 go({v:'env',id:'a',tab:'charts'});
});}
test('Chart dashboard: one area, one real chart and light-state measurement details',()=>isolated(async page=>{
 await chartDashboardFixture(page);assert.equal(await page.locator('.chart-areas button').count(),4);assert.equal(await page.locator('.chart-main canvas').count(),1);
 assert.equal(await page.evaluate(()=>charts[0].constructor.version),'4.4.1');
 const data=await page.evaluate(()=>window._cd[0].sets[0].data);assert.equal(data.length,2);assert.equal(data.find(p=>p.logId==='climate-on').y,24);assert.match(data.find(p=>p.logId==='climate-off').light,/Licht aus/);
 await page.locator('#ch0').scrollIntoViewIfNeeded();const point=await page.evaluate(()=>{const c=charts[0],i=c.data.datasets[0].data.findIndex(p=>p.logId==='climate-on'),p=c.getDatasetMeta(0).data[i],r=c.canvas.getBoundingClientRect();return{x:r.x+p.x,y:r.y+p.y}});await page.mouse.click(point.x,point.y);
 assert.match(await page.locator('.overlay').innerText(),/Licht an/);assert.match(await page.locator('.overlay').innerText(),/24/);await page.locator('.overlay [data-x]').click();
 await page.getByLabel('Verlaufsmesswert').selectOption('vpd');assert.match(await page.locator('.chart-main h3').innerText(),/VPD/);assert.equal(await page.evaluate(()=>window._cd[0].sets[0].data[0].y===vpd(20,55)),true);
}));
test('Chart dashboard: feeding compares solution and runoff without invented missing values',()=>isolated(async page=>{
 await chartDashboardFixture(page);await page.getByRole('button',{name:'Düngung',exact:true}).click();
 let sets=await page.evaluate(()=>window._cd[0].sets);assert.deepEqual(sets.map(s=>s.label),['Nährlösung','Runoff']);assert.equal(sets[0].data.length,2);assert.equal(sets[1].data.length,1);
 await page.getByLabel('Verlaufsmesswert').selectOption('ec');sets=await page.evaluate(()=>window._cd[0].sets);assert.equal(sets[0].data[0].y,1400);assert.equal(sets[1].data[0].y,1800);assert.equal(sets[1].data.length,1);
 assert.match(await page.locator('.chart-main h3').innerText(),/µS\/cm/);assert.equal(await page.locator('.chart-main canvas').count(),1);
 await page.locator('.chart-data summary').click();assert.match(await page.locator('.chart-data').innerText(),/1.800/);assert.match(await page.locator('.chart-data').innerText(),/—/);
}));
test('Chart dashboard: plant climate follows recorded moves and tent measurements stay at source',()=>isolated(async page=>{
 await chartDashboardFixture(page);await page.evaluate(async()=>{
  await put({...get('plant'),envId:'b'});await put({id:'chart-move',type:'log',envId:'a',plantIds:['plant'],date:addDays(ymd(),-1)+'T09:00',acts:['move'],move:{from:'a',to:'b'},photos:[]});
  await put({id:'after-in-b',type:'log',envId:'b',plantIds:[],date:nowLocal(),acts:['env'],env:{temp:23,rh:48}});
  await put({id:'after-in-a',type:'log',envId:'a',plantIds:[],date:nowLocal(),acts:['env'],env:{temp:26,rh:50}});
  go({v:'plant',id:'plant',tab:'charts'});
 });
 let ids=await page.evaluate(()=>window._cd[0].sets[0].data.map(p=>p.logId));assert.ok(ids.includes('climate-on'));assert.ok(ids.includes('after-in-b'));assert.ok(!ids.includes('after-in-a'));
 await page.locator('.chart-data summary').click();
 assert.match(await page.locator('.chart-data').innerText(),/Blühzelt 1/);
 assert.match(await page.locator('.chart-data').innerText(),/Zelt B/);
 await page.locator('.chart-data button').filter({hasText:'Zelt B'}).click();
 assert.match(await page.locator('.overlay').innerText(),/Zelt B/);
 await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>go({v:'env',id:'a',tab:'charts'}));ids=await page.evaluate(()=>window._cd[0].sets[0].data.map(p=>p.logId));assert.ok(ids.includes('after-in-a'));assert.ok(!ids.includes('after-in-b'));
}));

test('Chart dashboard: saved light and tent remain consistent after schedule changes and note edits',()=>isolated(async page=>{
 await chartDashboardFixture(page);
 await page.evaluate(async()=>{
  await put({...get('a'),lightOn:'00:00',lightOff:'00:00'});
  quickClimate('a');
 });
 await page.locator('.overlay [name=t]').fill('23.5');
 await saveSheet(page);
 const measurement=await page.evaluate(()=>all('log').find(l=>l.env?.temp===23.5));
 assert.equal(measurement.env.lightState,'on');
 assert.equal(measurement.env.lightStateSource,'schedule');
 assert.equal(measurement.envName,'Blühzelt 1');
 await page.evaluate(async()=>{
  await put({...get('a'),name:'Umbenanntes Zelt',lightOn:'06:00',lightOff:'16:00',lamps:[{id:'off',name:'Aus',maxWatt:100,enabled:false}]});
  showChartMeasurement(all('log').find(l=>l.env?.temp===23.5).id);
 });
 const detail=page.locator('.overlay');
 assert.match(await detail.innerText(),/Licht an · laut Lichtplan bei Erfassung/);
 assert.match(await detail.innerText(),/Blühzelt 1/);
 assert.doesNotMatch(await detail.innerText(),/Licht aus/);
 await detail.getByRole('button',{name:'Eintrag öffnen'}).click();
 await detail.locator('[name=note]').fill('Ergänzt');
 await saveSheet(page);
 assert.deepEqual(await page.evaluate(id=>[get(id).env.lightState,get(id).envName],measurement.id),['on','Blühzelt 1']);
 await page.evaluate(()=>showChartMeasurement('climate-on'));
 assert.match(await detail.innerText(),/Licht aus · laut aktuellem Lichtplan/);
}));

test('Chart dashboard: mobile history starts above the fold and quick periods keep focus',()=>isolated(async page=>{
 await chartDashboardFixture(page);
 await page.setViewportSize({width:390,height:844});
 for(const [view,id] of [['env','a'],['plant','plant']]){
  await page.evaluate(([v,id])=>go({v,id}),[view,id]);
  await page.locator('[data-tab=charts]').click();
  await page.waitForFunction(()=>window.scrollY===0);
  const chart=await page.locator('#ch0').boundingBox();
  assert.ok(chart.y<650,'Chart begins on the first mobile screen');
  const periods=page.getByRole('group',{name:'Zeitraum',exact:true});
  assert.deepEqual(await periods.getByRole('button').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label'))),
   ['24 Stunden','7 Tage','30 Tage','Gesamter Verlauf']);
  const day=periods.getByRole('button',{name:'24 Stunden'});
  await day.click();
  assert.equal(await day.getAttribute('aria-pressed'),'true');
  assert.equal(await day.evaluate(node=>document.activeElement===node),true);
  assert.match(await page.locator('.chart-empty').innerText(),/Keine Messwerte/);
  await periods.getByRole('button',{name:'7 Tage'}).click();
  assert.equal(await page.locator('#ch0').count(),1);
 }
}));

test('Chart dashboard: blank canvas taps stay idle and taps near a measurement open it',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await chartDashboardFixture(page);
 await page.locator('#ch0').scrollIntoViewIfNeeded();
 const {empty,near}=await page.evaluate(()=>{
  const chart=charts[0],r=chart.canvas.getBoundingClientRect(),point=chart.getDatasetMeta(0).data[0];
  return {empty:{x:r.x+chart.chartArea.left+10,y:r.y+chart.chartArea.top+10},
   near:{x:r.x+point.x-8,y:r.y+point.y}};
 });
 await page.touchscreen.tap(empty.x,empty.y);
 assert.equal(await page.locator('.overlay').count(),0);
 await page.touchscreen.tap(near.x,near.y);
 await page.locator('.overlay').waitFor();
 assert.match(await page.locator('.overlay').innerText(),/20 °C/);
},{hasTouch:true}));
test('Chart dashboard: flower starts, day and estimated goals follow existing duration rules',()=>isolated(async page=>{
 await chartDashboardFixture(page);await page.evaluate(async()=>{await put({id:'chart-strain',type:'strain',name:'Sortenziel',flowerWeeks:9});await put({...get('plant'),strain:'Sortenziel'});setChartArea('flower')});
 assert.match(await page.locator('.chart-flower-row').innerText(),/T24\/63/);assert.match(await page.locator('.chart-flower-row').innerText(),/Start/);assert.match(await page.locator('.chart-flower-row').innerText(),/Ziel ca\./);assert.equal(await page.locator('canvas').count(),0);
 await page.locator('.chart-flower-row').click();assert.match(await page.locator('.overlay').innerText(),/Testpflanze/);await page.locator('.overlay [data-x]').click();
 await page.evaluate(async()=>{await put({...get('plant'),flowerDays:55});render()});assert.match(await page.locator('.chart-flower-row').innerText(),/T24\/55/);
 assert.equal(await page.evaluate(()=>get('plant').phases.drying),undefined);assert.equal(await page.evaluate(()=>get('plant').archived),undefined);
}));
test('Chart dashboard: care markers open actual actions and the compact list expands',()=>isolated(async page=>{
 await chartDashboardFixture(page);assert.equal(await page.evaluate(()=>window._cd[0].events.length),1);assert.equal(await page.evaluate(()=>window._cd[0].events[0].logIds.length),6);
 await page.locator('#ch0').scrollIntoViewIfNeeded();const point=await page.evaluate(()=>{const c=charts[0],i=c.data.datasets.findIndex(d=>d.isCare),p=c.getDatasetMeta(i).data[0],r=c.canvas.getBoundingClientRect();return{x:r.x+p.x,y:r.y+p.y}});await page.mouse.click(point.x,point.y);
 await page.locator('.overlay .chart-event-row').first().waitFor();assert.equal(await page.locator('.overlay .chart-event-row').count(),6);await page.locator('.overlay .chart-event-row').filter({hasText:'Umtopfen'}).click();assert.equal(await page.locator('.overlay').count(),1);assert.equal(await page.locator('.overlay [name=pot]').inputValue(),'11 L');await page.locator('.overlay [data-x]').click();await page.getByRole('button',{name:'Pflege',exact:true}).click();assert.equal(await page.locator('.chart-care-list .chart-event-row').count(),5);
 await page.getByRole('button',{name:'Weitere 1 anzeigen',exact:true}).click();assert.equal(await page.locator('.chart-care-list .chart-event-row').count(),6);assert.match(await page.locator('.chart-care-list').innerText(),/Netz spannen/);
 await page.locator('.chart-care-list .chart-event-row').filter({hasText:'Umtopfen'}).click();assert.equal(await page.locator('.overlay [name=pot]').inputValue(),'11 L');
}));
test('Chart dashboard: periods, zero readings, gaps and offline values remain honest',()=>isolated(async page=>{
 await chartDashboardFixture(page);await page.evaluate(async()=>{await put({id:'chart-zero',type:'log',envId:'a',date:nowLocal(),plantIds:[],acts:['env'],env:{temp:0,rh:0}});await put({id:'chart-old',type:'log',envId:'a',date:addDays(ymd(),-40)+'T10:00',plantIds:[],acts:['env'],env:{temp:18,rh:60}});render()});
 assert.ok(await page.evaluate(()=>window._cd[0].sets[0].data.some(p=>p.y===0)));assert.ok(!await page.evaluate(()=>window._cd[0].sets[0].data.some(p=>p.logId==='chart-old')));
 await page.getByRole('button',{name:'Gesamter Verlauf',exact:true}).click();assert.ok(await page.evaluate(()=>window._cd[0].sets[0].data.some(p=>p.logId==='chart-old')));assert.ok(await page.evaluate(()=>charts[0].data.datasets[0].data.some(p=>p.y===null)));
 await page.evaluate(()=>{window.Chart=undefined;render()});assert.equal(await page.locator('.chart-data').count(),1);await page.locator('.chart-data summary').click();assert.match(await page.locator('.chart-data').innerText(),/18/);
}));
test('Chart dashboard: measurement-only histories and drying tents render without care markers',()=>isolated(async page=>{
 await chartDashboardFixture(page);await page.evaluate(async()=>{for(const l of all('log').filter(l=>chartCareActions(l).length))await del(l.id);render()});
 for(const area of ['climate','feed']){
  await page.evaluate(area=>setChartArea(area),area);
  const metrics=await page.getByLabel('Verlaufsmesswert').locator('option').evaluateAll(ns=>ns.map(n=>n.value));
  for(const metric of metrics){await page.getByLabel('Verlaufsmesswert').selectOption(metric);assert.equal(await page.evaluate(()=>charts.length),1);assert.equal(await page.evaluate(()=>charts[0].data.datasets.some(d=>d.isCare)),false);}
 }
 await page.evaluate(async()=>{await put({id:'dry-climate',type:'log',envId:'dry',plantIds:[],date:nowLocal(),acts:['env'],env:{temp:19,rh:58}});go({v:'env',id:'dry',tab:'charts'})});
 assert.deepEqual(await page.getByLabel('Verlaufsmesswert').locator('option').evaluateAll(ns=>ns.map(n=>n.value)),['temp','rh']);await page.getByLabel('Verlaufsmesswert').selectOption('rh');assert.equal(await page.evaluate(()=>window._cd[0].sets[0].data[0].y),58);
 await page.evaluate(()=>go({v:'plant',id:'jar',tab:'charts'}));assert.match(await page.locator('.chart-empty').innerText(),/Keine Messwerte/);
}));
test('Chart dashboard: selected areas fit mobile and desktop in both themes',()=>isolated(async page=>{
 await chartDashboardFixture(page);
 for(const width of [320,390,665,986,1280])for(const theme of ['light','dark'])for(const area of ['climate','feed','flower','care']){
  await page.setViewportSize({width,height:844});await page.evaluate(({theme,area})=>{setTheme(theme);setChartArea(area)},{theme,area});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Chart fits '+width+' '+theme+' '+area);assert.ok(await page.locator('.chart-main canvas').count()<=1);
  if(width===665&&area==='climate'){await page.locator('.chart-dashboard').scrollIntoViewIfNeeded();await page.screenshot({path:require('node:os').tmpdir()+'/chart-dashboard-'+theme+'.png',animations:'disabled'});}
 }
}));

test('Chart dashboard: axes follow each measurement and stay readable with sparse data',()=>isolated(async page=>{
 await chartDashboardFixture(page);
 const scale=()=>page.evaluate(()=>{const {x,y}=charts[0].scales;return {
  min:y.min,max:y.max,labels:x.ticks.map(t=>String(t.label)),values:window._cd[0].sets.flatMap(s=>s.data.map(p=>p.y))
 }});
 const temperature=await scale();
 assert.deepEqual([temperature.min,temperature.max],[15,30],'Temperaturachse fest 15–30 °C');
 await page.getByLabel('Verlaufsmesswert').selectOption('rh');
 const humidity=await scale();
 assert.ok(humidity.min<45&&humidity.max>55&&humidity.max-humidity.min<30);
 await page.getByRole('button',{name:'Düngung',exact:true}).click();
 await page.getByLabel('Verlaufsmesswert').selectOption('ec');
 const ec=await scale();
 assert.deepEqual(ec.values,[1400,1500,1800]);
 assert.ok(ec.min<1400&&ec.max>1800&&ec.max-ec.min<1000);
 await page.evaluate(async()=>{
  await put({id:'sparse-test',type:'log',envId:'dry',date:nowLocal(),acts:['env'],env:{temp:19,rh:100}});
  go({v:'env',id:'dry',tab:'charts',chartDays:0});
 });
 await page.getByLabel('Verlaufsmesswert').selectOption('rh');
 const single=await scale();
 assert.deepEqual(single.values,[100]);
 assert.equal(single.max,100);
 assert.ok(single.min<=90&&single.min>=85);
 assert.ok(single.labels.length>=2&&new Set(single.labels).size===single.labels.length);
}));

test('Review 20.12: temperature 15–30 °C, later entries of today, local ticks and finishing curing plants',()=>isolated(async page=>{
 await chartDashboardFixture(page);
 const r=await page.evaluate(async()=>{
  const now=new Date(),later=new Date(now.getTime()+60*6e4),out={};
  const stamp=d=>ymd(d)+'T'+z2(d.getHours())+':'+z2(d.getMinutes());
  await put({id:'hot',type:'log',envId:'a',plantIds:[],date:stamp(new Date(now.getTime()-2*36e5)),acts:['env'],env:{temp:33,rh:50}});
  if(ymd(later)===ymd())await put({id:'later-today',type:'log',envId:'a',plantIds:[],date:stamp(later),acts:['env'],env:{temp:24,rh:50}});
  out.laterPossible=ymd(later)===ymd();
  for(const days of [1,7,30]){
   go({v:'env',id:'a',tab:'charts',chartDays:days});await new Promise(r=>setTimeout(r,100));
   const ids=window._cd[0].sets[0].data.map(p=>p.logId);
   out['d'+days]={axis:[charts[0].scales.y.min,charts[0].scales.y.max],step:charts[0].options.scales.y.ticks.stepSize,later:ids.includes('later-today'),hot:ids.includes('hot'),
    ticks:charts[0].scales.x.ticks.map(t=>{const d=new Date(t.value*864e5);return [d.getHours(),d.getMinutes()]})};
  }
  await put({id:'dryroom',type:'env',name:'Trocken 2',kind:'dry'});
  await put({id:'cured',type:'plant',name:'Glas-Test',envId:'dryroom',phases:{germination:addDays(ymd(),-120),veg:addDays(ymd(),-100),flower:addDays(ymd(),-60),drying:addDays(ymd(),-10),curing:addDays(ymd(),-2)}});
  go({v:'plant',id:'cured'});out.finish=[...document.querySelectorAll('#app button')].some(b=>/Abschließen/.test(b.textContent));
  return out;
 });
 for(const k of ['d1','d7','d30']){
  assert.deepEqual(r[k].axis,[15,35],k+': 33 °C erweitert die Achse bis 35 °C');assert.equal(r[k].step,5);assert.ok(r[k].hot);
  if(r.laterPossible)assert.ok(r[k].later,k+': späterer Eintrag von heute bleibt sichtbar');
 }
 assert.ok(r.d1.ticks.length>=2&&r.d1.ticks.every(([h,m])=>m===0&&h%6===0),'24 Std.: Ticks auf vollen Ortszeit-Stunden '+JSON.stringify(r.d1.ticks));
 assert.ok(r.d7.ticks.every(([h,m])=>h===0&&m===0),'7 Tage: Ticks um Mitternacht Ortszeit '+JSON.stringify(r.d7.ticks));
 assert.ok(r.finish,'Curing-Pflanze im Trockenzelt kann abgeschlossen werden');
},{timezoneId:'Europe/Berlin'}));

test('Recent activity starts with the latest 30 entries across tents', () => isolated(async page => {
 await page.evaluate(async () => {
  for(let i=1;i<=30;i++)await put({id:'recent'+i,type:'log',envId:i===2?'dry':'a',
   date:ymd()+'T18:'+String(i).padStart(2,'0'),acts:[],photos:[],note:'Eintrag '+i});
  tab('today');
 });
 const recent=page.locator('.recent-activity');
 assert.match(await recent.innerText(),/30 von 31 Einträgen/);
 assert.equal(await recent.locator('.log-entry').count(),30);
 assert.equal(await recent.locator('.tent-col[aria-label="Trockenzelt"] .log-entry').count(),1);
 await recent.getByRole('button',{name:'Weitere 1 anzeigen'}).click();
 assert.equal(await recent.locator('.log-entry').count(),31);
 await recent.getByRole('button',{name:'7 Tage',exact:true}).click();
 assert.equal(await recent.locator('.log-entry').count(),30);
}));

test('Recent entries: thumbnails open the selected photo and entry text still opens editing',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{
  const picture=width=>{
   const canvas=document.createElement('canvas');
   canvas.width=width;canvas.height=20;
   return new Promise(resolve=>canvas.toBlob(resolve));
  };
  await putFormItems([{id:'photos-log',type:'log',envId:'a',plantIds:['plant'],date:nowLocal(),acts:[],
   note:'Eintrag mit zwei Fotos',photos:['photo-first','photo-second']}],
   [['photo-first',await picture(40)],['photo-second',await picture(60)]]);
  render();
 });
 const entry=page.locator('.recent-activity .log-entry').filter({hasText:'Eintrag mit zwei Fotos'});
 const photo=entry.getByRole('button',{name:'Foto 2 vergrößern'});
 await photo.click();
 const viewer=page.getByRole('dialog',{name:'Fotoansicht'});
 await viewer.waitFor();
 await page.waitForFunction(()=>document.querySelector('.lb img')?.naturalWidth===60);
 assert.equal(await page.locator('.overlay').count(),0);
 await viewer.getByRole('button',{name:/Zurück/}).click();
 await page.waitForFunction(()=>document.querySelector('.lb img')?.naturalWidth===40);
 await page.keyboard.press('Escape');
 await viewer.waitFor({state:'hidden'});
 assert.ok(await photo.evaluate(button=>button===document.activeElement));
 await entry.getByText('Eintrag mit zwei Fotos').click();
 await page.locator('.overlay [name=note]').fill('Bearbeitete Notiz');
 await saveSheet(page);
 const saved=page.locator('.recent-activity .log-entry').filter({hasText:'Bearbeitete Notiz'});
 assert.equal(await saved.getByRole('button',{name:/Foto \d vergrößern/}).count(),2);
}));

test('Design 09.12: recent entries in tent columns, wording, temperature range, focus and feed rows',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{const d=ymd();
  await put({id:'cg1',type:'log',envId:'a',plantIds:[],date:d+'T07:00',acts:['env'],env:{temp:22,rh:55},photos:[]});
  await put({id:'cg2',type:'log',envId:'b',plantIds:[],date:d+'T07:05',acts:['env'],env:{temp:24.5,rh:50},photos:[]});
  await put({id:'cg3',type:'log',envId:'dry',plantIds:[],date:d+'T07:10',acts:['env'],env:{temp:18,rh:60},photos:[]});
  await put({id:'cg4',type:'log',envId:'a',plantIds:[],date:d+'T07:20',acts:['env'],env:{temp:23,rh:52},note:'Abluft lauter gestellt',photos:[]});
  await put({id:'cg5',type:'log',envId:'a',plantIds:[],date:addDays(d,-1)+'T07:00',acts:['env'],env:{temp:21,rh:54},photos:[]});
  go({v:'today'})});
 await page.evaluate(async()=>{await put({id:'cg6',type:'log',envId:'b',plantIds:[],date:ymd()+'T07:30',acts:['env'],env:{temp:24,rh:51},photos:[]});R.recentLimit=15;render()});
 const days=page.locator('.recent-activity .tent-cols');assert.equal(await days.count(),2,'Pro Tag eine Spaltenreihe');
 const heads=async i=>days.nth(i).locator('.tent-col-head').allInnerTexts();
 assert.deepEqual((await heads(0)).map(t=>t.trim()),['Zelt A','Zelt B','Trockenzelt'],'Spalten in Zeltreihenfolge');
 assert.deepEqual(await heads(1),await heads(0),'Jeder Tag hat dieselben Zeltspalten');
 const colA=days.nth(0).locator('.tent-col').nth(0),colB=days.nth(0).locator('.tent-col').nth(1),colDry=days.nth(0).locator('.tent-col').nth(2);
 assert.equal(await colA.locator('.climate-day-row').count(),1);assert.match(await colA.innerText(),/Abluft lauter gestellt/,'Klima mit Notiz bleibt eigener Eintrag');assert.match(await colA.innerText(),/Testnotiz/);
 assert.equal(await colB.locator('.climate-day-row').count(),2);assert.match(await colB.innerText(),/2 Messungen/);
 assert.doesNotMatch(await colDry.innerText(),/VPD/,'Trockenzelt ohne VPD');assert.equal(await page.locator('.recent-activity .climate-day-row .pill').count(),0,'Zeltname steht im Spaltenkopf');
 assert.match(await days.nth(1).locator('.tent-col').nth(1).innerText(),/Keine Einträge/);
 await colB.locator('.climate-day-row',{hasText:'07:05'}).click();await page.locator('.overlay').waitFor();assert.equal(await page.evaluate(()=>document.querySelector('.overlay [name=v_temp]')?.value),'24.5','Zeile öffnet die einzelne Messung');
 assert.equal(await page.evaluate(()=>document.activeElement?.closest('.shead')?!!document.activeElement.matches('b'):false),true,'Startfokus auf dem Titel, nicht auf Abbrechen');
 await page.keyboard.press('Escape');await page.locator('.overlay').waitFor({state:'hidden'});
 const swiped=await page.evaluate(async()=>{const rows=[...document.querySelectorAll('.recent-activity .tent-cols')];rows[0].scrollLeft=rows[0].clientWidth;rows[0].dispatchEvent(new Event('scroll'));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const x=rows[0].scrollLeft,others=rows.slice(1).map(r=>r.scrollLeft);render();await new Promise(r=>requestAnimationFrame(r));return {x,others,after:[...document.querySelectorAll('.recent-activity .tent-cols')].map(r=>r.scrollLeft)}});
 assert.ok(swiped.x>0);assert.deepEqual(swiped.others,swiped.others.map(()=>swiped.x),'Wischen verschiebt alle Tage gemeinsam');assert.deepEqual(swiped.after,swiped.after.map(()=>swiped.x),'Position bleibt nach Neuaufbau');
 await page.evaluate(()=>go({v:'plant',id:'plant',tab:'log'}));const plantText=await page.locator('#app').innerText();
 assert.match(plantText,/Abwehrmittel/);assert.match(plantText,/Düngen/);assert.doesNotMatch(plantText,/Pflanzenlog\b/);assert.equal(await page.locator('.phaselabels .ui-symbol, .phaselabels [role=listitem]').count()>0,true);
 await page.evaluate(()=>{editLog({envId:'a',plantIds:['plant'],acts:['water','feed']})});await page.locator('.overlay .nrow').first().waitFor();
 const dose=await page.locator('.overlay .nrow [name=ndose]').first().boundingBox();assert.ok(dose.width>=90,'Feld Menge breit genug: '+dose.width);
 assert.match(await page.locator('.overlay').innerText(),/Abwehrmittel/);await page.keyboard.press('Escape');
 await page.evaluate(()=>go({v:'env',id:'a',tab:'charts'}));await page.evaluate(()=>setChartArea('climate'));
 assert.deepEqual(await page.evaluate(()=>[charts[0].scales.y.min,charts[0].scales.y.max]),[15,30],'Temperaturachse 15–30 °C');
}));
test('Ertrag pro Watt mit Dimmung und Sortenbewertung', () => isolated(async page => {
 await page.evaluate(async()=>{const lamp=pct=>[{id:'L1',name:'LED 720',enabled:true,maxWatt:720,dimmable:true,percent:pct,started:'',measuredWatt:null}];
  await put({id:'bz',type:'env',kind:'grow',name:'Blühzelt 1',schedule:'12/12',lightingBase:lamp(null),lamps:lamp(50)});
  await put({id:'ll',type:'log',envId:'bz',plantIds:[],date:'2026-09-30T20:00',acts:['light'],lighting:{before:lamp(null),after:lamp(50)},photos:[]});
  for(const i of [1,2,3,4])await put({id:'gp'+i,type:'plant',name:'GP'+i,strain:'Gelato',envId:'bz',phases:{veg:'2026-08-01',flower:'2026-09-01'},created:'2026-08-01T10:00'});
  await put({id:'gs',type:'strain',name:'Gelato'});render()});
 await page.evaluate(()=>stageFlow('drying',{envId:'bz'}));await page.locator('.overlay [name=date]').fill('2026-10-31');await saveSheet(page);
 assert.deepEqual((await page.evaluate(()=>all('log').find(l=>l.phase==='drying'))).fromEnvs,{bz:['gp1','gp2','gp3','gp4']},'Ernte merkt sich das Blütezelt');
 await page.evaluate(()=>stageFlow('curing',{envId:'dry'}));await page.locator('.overlay [name=date]').fill('2026-11-14');await page.locator('.overlay [name=total]').fill('600');await saveSheet(page);
 await page.evaluate(async()=>{for(const i of [1,2,3,4])await put({...get('gp'+i),archived:true});render()});
 const x=await page.evaluate(()=>yieldPerWatt(['gp1','gp2','gp3','gp4'].map(get)));
 assert.equal(x.days,240);assert.equal(x.assumed,120,'Tage ohne erfasste Dimmung mit voller Leistung angenommen');assert.ok(Math.abs(x.gpw-600/540)<1e-9,'600 g bei Ø 540 W');
 await page.evaluate(()=>go({v:'archive'}));const t=await page.locator('#app').innerText();assert.match(t,/1,11 g\/W/);assert.match(t,/volle Lampenleistung angenommen/);
 await page.evaluate(()=>go({v:'strains'}));await page.locator('.entry',{hasText:'Gelato'}).click();await page.locator('.overlay .star-field').first().waitFor();
 await page.locator('.overlay [data-stars]').first().locator('label').nth(4).click();await page.locator('.overlay select[name=again]').selectOption('ja');await saveSheet(page);
 const st=await page.evaluate(()=>get('gs'));assert.equal(st.rating,4);assert.equal(st.rSmell,null);assert.equal(st.again,'ja');
 const card=await page.locator('.entry',{hasText:'Gelato'}).innerText();assert.match(card,/★★★★☆/);assert.match(card,/1,11 g\/W/);assert.match(card,/Wieder anbauen: Ja/);
}));
test('Anzuchtdome: create, sow, record germination and move with photos and history',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{await putFormItems([{id:'nursery',type:'env',kind:'nursery',name:'Anzuchtzelt'}]);go({v:'garden',gt:'envs'})});
 await page.getByRole('button',{name:'+ Anzuchtdome hinzufügen',exact:true}).click();
 await saveSheet(page);
 const dome=await page.evaluate(()=>R.id);
 await page.getByRole('button',{name:'Samen einsetzen',exact:true}).click();
 await page.locator('.overlay [name=strain]').fill('Test-Sorte');
 await page.locator('.overlay [name=count]').fill('3');
 await saveSheet(page);
 const ids=await page.evaluate(dome=>plantsIn(dome).map(p=>p.id),dome);
 assert.equal(ids.length,3);
 assert.deepEqual(await page.evaluate(ids=>ids.map(id=>curPhase(get(id)).k),ids),['germination','germination','germination']);
 await page.getByRole('button',{name:'Keimung erfassen',exact:true}).click();
 await page.locator('.overlay [name=plant]').nth(0).check();
 await page.locator('.overlay [name=plant]').nth(1).check();
 await saveSheet(page);
 const snapshot=await page.evaluate(async({dome,ids})=>{
  const p=get(ids[0]);await putFormItems([{...p,cover:'dome-photo'},{id:'dome-photo-entry',type:'log',envId:dome,plantIds:[p.id],date:nowLocal(),acts:[],photos:['dome-photo'],note:'Testfoto'}],[['dome-photo',new Blob(['test'],{type:'image/png'})]]);
  return ids.map(id=>get(id).phases);
 },{dome,ids});
 await page.getByRole('button',{name:'Klima',exact:true}).click();
 await page.locator('.overlay [name=t]').fill('23.4');
 await page.locator('.overlay [name=h]').fill('76');
 await saveSheet(page);
 assert.match(await page.locator('.dome-climate').innerText(),/76 %/);
 await page.getByRole('button',{name:'Ins Anzuchtzelt umziehen',exact:true}).click();
 assert.match(await page.locator('.dome-destination').innerText(),/Anzuchtzelt/);
 await page.locator('.overlay [name=plant]').nth(0).check();
 await page.locator('.overlay [name=plant]').nth(1).check();
 await saveSheet(page);
 await page.reload();
 await page.locator('.tabbar').waitFor();
 const state=await page.evaluate(async({dome,ids})=>({
   locations:ids.map(id=>get(id).envId),phases:ids.map(id=>get(id).phases),cover:get(ids[0]).cover,
   photo:!!await getPhoto('dome-photo'),history:logsOfPlant(ids[0]).map(l=>l.id),
   nursery:logsOfEnv('nursery',true).map(l=>l.id),move:all('log').find(l=>l.move?.from===dome),
   eligible:moveTargets('nursery').map(e=>e.id),filter:filterTents().map(e=>e.id)
 }),{dome,ids});
 assert.deepEqual(state.locations,['nursery','nursery',dome]);
 assert.deepEqual(state.phases,snapshot);
 assert.equal(state.cover,'dome-photo');assert.equal(state.photo,true);
 assert.ok(state.history.includes('dome-photo-entry'));assert.ok(state.nursery.includes('dome-photo-entry'));
 assert.deepEqual(state.move.plantIds,ids.slice(0,2));assert.equal(state.move.move.to,'nursery');
 assert.ok(!state.eligible.includes(dome));assert.ok(!state.filter.includes(dome));
}));
test('Anzuchtdome: compact cutting dome stays attached until selected cuttings root',()=>isolated(async page=>{
 await page.setViewportSize({width:320,height:760});
 await page.evaluate(async()=>{
  await putFormItems([{id:'nursery-a',type:'env',kind:'nursery',name:'Anzuchtzelt A'},
    {id:'nursery-b',type:'env',kind:'nursery',name:'Anzuchtzelt B'},
    {id:'seed-dome',type:'env',kind:'dome',name:'Dome für Samen'}]);
  go({v:'env',id:'nursery-a',tab:'plants'});
 });
 await page.getByRole('button',{name:'Stecklingsdome anhängen'}).click();
 assert.equal(await page.locator('.overlay [name=parentEnvId]').inputValue(),'nursery-a');
 await saveSheet(page);
 const attachment=page.locator('[data-attached-dome]');
 const dome=await attachment.getAttribute('data-attached-dome');
 assert.match(await attachment.innerText(),/0 Stecklinge/);
 await page.evaluate(()=>go({v:'garden',gt:'envs'}));
 assert.equal(await page.locator('[data-dome-card]').count(),1);
 assert.equal(await page.locator('[data-dome-card]').getAttribute('data-dome-card'),'seed-dome');
 assert.equal(await page.locator('.ecard [data-attached-dome]').count(),1);
 await attachment.click();
 assert.equal(await page.getByRole('button',{name:'Samen einsetzen',exact:true}).count(),0);
 await page.getByRole('button',{name:'Stecklinge einsetzen',exact:true}).click();
 await page.locator('.overlay [name=strain]').fill('Klon-Test');
 await page.locator('.overlay [name=count]').fill('3');
 await saveSheet(page);
 const snapshots=await page.evaluate(dome=>plantsIn(dome).map(p=>({id:p.id,phase:p.phases})),dome);
 assert.equal(snapshots.length,3);
 await page.getByRole('button',{name:'Bewurzelt · aus dem Dome',exact:true}).click();
 assert.match(await page.locator('.dome-destination').innerText(),/Anzuchtzelt A/);
 assert.equal(await page.locator('.overlay [name=to]').count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator('.overlay [name=plant]').nth(1).check();
 await saveSheet(page);
 await page.reload();
 await page.locator('.tabbar').waitFor();
 const state=await page.evaluate(({dome,snapshots})=>{
   const plants=snapshots.map(p=>get(p.id));
   return {where:plants.map(p=>p.envId),phases:plants.map(p=>p.phases),type:plants.map(p=>p.ptype),
     rooted:plants.map(p=>lastLog(p,'domeRooted')?.date.slice(0,10)??null),today:ymd(),
     moves:logsOfEnv(dome).filter(l=>l.acts.includes('domeRooted')),
     origin:logsOfPlant(plants[1].id).some(l=>l.acts.includes('domeCutting'))};
 },{dome,snapshots});
 assert.deepEqual(state.where,[dome,'nursery-a',dome]);
 assert.deepEqual(state.phases,snapshots.map(p=>p.phase));
 assert.deepEqual(state.type,Array(3).fill('Steckling / Klon'));
 assert.deepEqual(state.rooted,[null,state.today,null]);
 assert.equal(state.moves.length,1);
 assert.deepEqual(state.moves[0].plantIds,[snapshots[1].id]);
 assert.equal(state.moves[0].move.to,'nursery-a');
 assert.equal(state.origin,true);
}));

test('Anzuchtdome: controls, multiple destinations and changed selection',()=>isolated(async page=>{
 await page.setViewportSize({width:320,height:760});
 await page.evaluate(async()=>{
  await putFormItems([{id:'dome',type:'env',name:'Dome',kind:'dome'},{id:'nursery-a',type:'env',name:'Anzuchtzelt A',kind:'nursery'},
   {id:'nursery-b',type:'env',name:'Anzuchtzelt B',kind:'nursery'},
   {id:'dome-seed',type:'plant',name:'Langer Keimlingsname im Anzuchtdome',envId:'dome',phases:{germination:ymd()}}]);
  go({v:'env',id:'dome'});
 });
 for(const [button,act] of [['Befeuchten','domeMoisten'],['Lüften','domeAir']]){
  await page.locator('.dome-quick').getByRole('button',{name:new RegExp(button)}).click();
  await page.waitForFunction(act=>all('log').some(l=>l.acts.includes(act)),act);assert.equal(await page.locator('.overlay').count(),0,'Ein Tipp genügt');
  assert.equal(await page.evaluate(act=>all('log').filter(l=>l.envId==='dome'&&l.acts.includes(act)).length,act),1);
 }
 await page.getByRole('button',{name:'Ins Anzuchtzelt umziehen'}).click();
 await page.locator('.overlay [name=plant]').check();
 await page.locator('.overlay [name=to]').selectOption('nursery-b');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.evaluate(async()=>await putFormItems([{...get('dome-seed'),envId:'nursery-a'}]));
 await page.locator('.overlay [data-s]').click();
 await page.getByText('Die Pflanzenauswahl hat sich geändert. Bitte neu öffnen',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>get('dome-seed').envId),'nursery-a');
 assert.equal(await page.evaluate(()=>all('log').filter(l=>l.move).length),0);
}));

test('Domes: mother plants label batches and legacy cuttings across moves',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'nur',type:'env',kind:'nursery',name:'Anzuchtzelt'},
   {id:'seed',type:'env',kind:'dome',name:'Samendome'},
   {id:'cut',type:'env',kind:'dome',domeMode:'cutting',parentEnvId:'nur',name:'Stecklingsdome'},
   {id:'mom',type:'plant',name:'Mutti A',strain:'Sorte A',envId:'nur',phases:{veg:addDays(ymd(),-20)}},
   {id:'old-cut',type:'plant',name:'Älterer Steckling',ptype:'Steckling / Klon',envId:'cut',phases:{seedling:ymd()}}]);
  go({v:'env',id:'nur',tab:'plants'});
 });
 await page.getByRole('button',{name:'Mutterpflanze auswählen'}).click();
 await page.locator('.overlay [name=plantId]').selectOption('mom');
 await saveSheet(page);
 assert.match(await page.locator('[data-mother-section]').innerText(),/Mutti A.*0 aktive Stecklinge/s);
 await page.evaluate(()=>go({v:'env',id:'cut',tab:'plants'}));
 await page.getByRole('button',{name:'Stecklinge einsetzen',exact:true}).click();
 await page.locator('.overlay [name=motherId]').selectOption('mom');
 assert.equal(await page.locator('.overlay [name=strain]').inputValue(),'Sorte A');
 await page.locator('.overlay [name=count]').fill('2');
 await saveSheet(page);
 assert.equal(await page.locator('.dome-list').getByText('Mutti: Mutti A').count(),2);
 const child=await page.evaluate(()=>plantsIn('cut').find(p=>p.motherId==='mom').id);
 await page.evaluate(id=>editDomeSelection('cut','moveDome',id),child);
 await page.locator('.overlay [name=to]').selectOption('seed');
 await saveSheet(page);
 await page.reload();await page.locator('.tabbar').waitFor();
 assert.deepEqual(await page.evaluate(id=>[get(id).envId,get(id).motherId,get(id).strain,lastLog(get(id),'domeCutting').note],child),
  ['seed','mom','Sorte A','Mutti: Mutti A']);
 await page.evaluate(()=>{go({v:'plant',id:'old-cut'});editCuttingMother('old-cut')});
 await page.locator('.overlay [name=motherId]').selectOption('mom');
 await saveSheet(page);
 await page.evaluate(()=>go({v:'plant',id:'mom'}));
 assert.match(await page.locator('[data-plant-lineage]').innerText(),/Stecklinge \(3\).*Älterer Steckling/is);
}));

test('Domes: seedlings move into and out of the cutting dome without changing phase',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'nur',type:'env',kind:'nursery',name:'Anzuchtzelt'},
   {id:'seed',type:'env',kind:'dome',name:'Samendome'},
   {id:'cut',type:'env',kind:'dome',domeMode:'cutting',parentEnvId:'nur',name:'Stecklingsdome'},
   {id:'sprout',type:'plant',name:'Keimling',envId:'seed',ptype:'Autoflower',phases:{seedling:ymd()}},
   {id:'clone',type:'plant',name:'Klon',envId:'cut',ptype:'Steckling / Klon',phases:{seedling:ymd()}}]);
  go({v:'env',id:'seed',tab:'plants'});
 });
 const phases=await page.evaluate(()=>get('sprout').phases);
 const transfer=async to=>{
  await page.getByRole('button',{name:'In anderen Dome umziehen',exact:true}).click();
  await page.locator('.overlay [name=to]').selectOption(to);
  await page.locator('.overlay [name=plant][value=sprout]').check();
  await saveSheet(page);
 };
 await transfer('cut');
 await page.evaluate(()=>go({v:'env',id:'cut',tab:'plants'}));
 assert.match(await page.locator('.dome-list').innerText(),/Keimling/);
 assert.deepEqual(await page.evaluate(()=>[domeClone(get('sprout')),get('sprout').domeOrigin,get('sprout').ptype,domeClone({id:'legacy',envId:'cut',phases:{seedling:ymd()}})]),[false,'seed','Autoflower',false]);

 await transfer('seed');
 await page.evaluate(()=>go({v:'env',id:'seed',tab:'plants'}));
 await transfer('cut');
 await page.evaluate(()=>go({v:'env',id:'cut',tab:'plants'}));
 await page.getByRole('button',{name:'Ins Anzuchtzelt umziehen',exact:true}).click();
 assert.equal(await page.locator('.overlay [name=plant][value=clone]').count(),0);
 await page.locator('.overlay [name=plant][value=sprout]').check();
 await saveSheet(page);
 const result=await page.evaluate(()=>({where:get('sprout').envId, phases:get('sprout').phases,
  clone:get('clone').envId, moves:logsOfPlant('sprout').filter(l=>l.move).length, rooted:!!lastLog(get('sprout'),'domeRooted')}));
 assert.deepEqual(result,{where:'nur',phases,clone:'cut',moves:4,rooted:false});
}));

test('Domes: Klimaziele und Licht folgen Bewurzelungstag und Keimung, ohne VPD',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 const targets=await page.evaluate(async()=>{const d=n=>addDays(ymd(),n),out={};
  await putFormItems([{id:'nur',type:'env',kind:'nursery',name:'Anzuchtzelt',schedule:'18/6',lightOn:'06:00',lightOff:'00:00'},{id:'cut',type:'env',kind:'dome',domeMode:'cutting',parentEnvId:'nur',name:'Stecklingsdome'},{id:'seed',type:'env',kind:'dome',name:'Anzuchtdome'},
   {id:'c1',type:'plant',name:'C1',envId:'cut',ptype:'Steckling / Klon',phases:{seedling:ymd()}},{id:'s1',type:'plant',name:'S1',envId:'seed',phases:{germination:d(-3)}}]);
  const pick=c=>[c.l,...c.t,...c.h];
  for(const day of [1,4,5,8,9,20]){await putFormItems([{...get('c1'),phases:{seedling:d(1-day)}}]);out['T'+day]=pick(climateTarget(get('cut')))}
  await putFormItems([{id:'c2',type:'plant',name:'C2',envId:'cut',domeOrigin:'cutting',phases:{seedling:ymd()}}]);out.jung=pick(climateTarget(get('cut')));
  out.samen=pick(climateTarget(get('seed')));out.samenLicht=domeCare(get('seed')).light;
  await putFormItems([{...get('s1'),phases:{germination:d(-3),seedling:ymd()}}]);out.keimling=pick(climateTarget(get('seed')));out.gestern=pick(climateTarget(get('seed'),d(-1)));
  out.ok=climateCheck(24,90,climateTarget(get('cut')));return out});
 const fresh=['Stecklinge Tag 1–4',22,26,85,95],rooting=['Stecklinge Tag 5–8',22,26,75,85],weaning=['Stecklinge ab Tag 9',22,26,60,75];
 assert.deepEqual([targets.T1,targets.T4,targets.T5,targets.T8,targets.T9,targets.T20],[fresh,fresh,rooting,rooting,weaning,weaning]);
 assert.deepEqual(targets.jung,fresh,'Jüngster Steckling bestimmt das Ziel');
 assert.deepEqual(targets.samen,['Samen',22,28,70,80]);assert.match(targets.samenLicht,/Noch keins/);
 assert.deepEqual(targets.keimling,['Keimlinge',22,26,65,80]);assert.deepEqual(targets.gestern,targets.samen,'Vergangene Messung nutzt das damalige Ziel');
 await page.evaluate(async()=>{await putFormItems([{id:'k1',type:'log',envId:'cut',date:nowLocal(),acts:['env'],env:{temp:24,rh:90},photos:[]}]);go({v:'env',id:'cut',tab:'plants'})});
 const card=await page.locator('.dome-climate').innerText();assert.match(card,/90 %/);assert.match(card,/85–95 %/);assert.match(card,/Ab Tag 1 schwach/);assert.doesNotMatch(card,/VPD|PPFD|zu hoch/);
 await page.getByRole('button',{name:'Verlauf',exact:true}).click();assert.doesNotMatch(await page.locator('.chart-view').innerText(),/VPD/);
}));
test('Domes: Menüs passen zum Dome, Phasendaten bleiben, vorgewachsene Pflanzen können umziehen',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{await putFormItems([{id:'nur',type:'env',kind:'nursery',name:'Anzuchtzelt'},{id:'seed',type:'env',kind:'dome',name:'Anzuchtdome'},
  {id:'s1',type:'plant',name:'S1',envId:'seed',phases:{germination:addDays(ymd(),-12),seedling:addDays(ymd(),-9),veg:addDays(ymd(),-1)}},
  {id:'t1',type:'task',title:'Haube wischen',envId:'seed',due:ymd(),done:false}]);go({v:'env',id:'seed',tab:'plants'})});
 assert.match(await page.locator('.dome-view').innerText(),/Haube wischen/,'Erinnerung steht auf der Dome-Seite');
 assert.match(await page.locator('#app').innerText(),/1\s*gekeimt/);
 await page.getByRole('button',{name:'Weitere Aktionen'}).click();
 const menu=await page.locator('.dlgbg').innerText();assert.match(menu,/Befeuchten/);assert.doesNotMatch(menu,/Düngen|Ernten|Licht|Phase|Beschneiden/);
 await page.keyboard.press('Escape');await page.locator('.dlgbg').waitFor({state:'detached'});
 await page.evaluate(()=>editLog({acts:['env'],envId:'seed'}));assert.equal(await page.locator('.overlay [data-act=phase],.overlay [data-act=feed]').count(),0);await page.locator('.overlay [data-x]').click();
 await page.getByRole('button',{name:'Ins Anzuchtzelt umziehen',exact:true}).click();await page.locator('.overlay [name=plant]').check();
 await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>addDays(ymd(),-2)));await saveSheet(page);
 const moved=await page.evaluate(()=>({env:get('s1').envId,phases:get('s1').phases,date:all('log').find(l=>l.move)?.date.slice(0,10),want:[addDays(ymd(),-12),addDays(ymd(),-9),addDays(ymd(),-1),addDays(ymd(),-2)]}));
 assert.equal(moved.env,'nur');assert.deepEqual([moved.phases.germination,moved.phases.seedling,moved.phases.veg,moved.date],moved.want);
}));
test('Domes: 3D shows attached and standalone plants by stage',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{...get('a'),kind:'nursery',size:'120x120x200'},
    {id:'mixdome',type:'env',kind:'dome',domeMode:'cutting',parentEnvId:'a',name:'Dome',simPlacement:{parent:'a',x:10,z:15,y:25,w:40,d:25,h:20}},
    ...[['seed','germination','seed'],['sprout','seedling','seed'],['clone','seedling','cutting']].map(([id,phase,domeOrigin])=>({id,type:'plant',name:id,envId:'mixdome',phases:{[phase]:ymd()},domeOrigin}))]);
  go({v:'env',id:'mixdome',tab:'plants'});
 });
 await page.getByRole('button',{name:'Dome in 3D ansehen'}).click();
 await page.locator('.dome-view-stage canvas[aria-label]').waitFor({timeout:20000});
 const models=await page.evaluate(async()=>{
  const solo=tentPreviewModel(get('mixdome')), attached=tentPreviewModel(get('a')).domes[0];
  await PotScene.load();
  const group=new THREE.Group();
  SceneDetails.propagationDomes(THREE,group,solo.domes);
  const cuts=group.children.filter(child=>child.geometry?.type==='CylinderGeometry').length;
  return {solo:solo.domeOnly,states:[...solo.domes[0].plants].sort(),attached:attached.plants.length,y:attached.y,cuts};
 });
 assert.deepEqual(models,{solo:true,states:['cutting','seed','seedling'],attached:3,y:25,cuts:5});
 await page.evaluate(()=>put({...get('clone'),envId:'a'}));
 assert.equal(await page.evaluate(()=>tentPreviewModel(get('a')).domes[0].plants.length),2);
}));
test('Domes: placement validates bounds and persists to the tent model',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{...get('a'),kind:'nursery',size:'120x120x200'},
   {id:'cut',type:'env',kind:'dome',domeMode:'cutting',parentEnvId:'a',name:'Stecklingsdome'}]);
  editTentPlants('a');
 });
 await page.getByRole('button',{name:'Dome positionieren'}).click();
 const form=page.locator('.overlay').last(), field=name=>form.locator(`[name=${name}]`);
 await field('x').fill('0'); await form.locator('[data-s]').click();
 assert.equal(await page.evaluate(()=>get('cut').simPlacement),undefined);
 await field('x').fill('90'); await field('z').fill('40'); await field('y').fill('25');
 await form.locator('[data-s]').click();
 await page.waitForFunction(()=>get('cut').simPlacement?.x===30);
 await page.reload();await page.locator('.tabbar').waitFor();
 assert.deepEqual(await page.evaluate(()=>tentPreviewModel(get('a')).domes.map(({x,z,y})=>[x,z,y])),[[30,20,25]]);
 assert.equal(await page.evaluate(()=>get('cut').parentEnvId),'a');
}));

test('Domes: eigene Symbole, Farbe des Anzuchtzelts und Lichtmarker für Stecklinge',()=>isolated(async page=>{
 const state=await page.evaluate(async()=>{await putFormItems([{id:'nur',type:'env',kind:'nursery',name:'Anzuchtzelt',schedule:'18/6',lightOn:'06:00',lightOff:'00:00'},{id:'cut',type:'env',kind:'dome',domeMode:'cutting',parentEnvId:'nur',name:'Stecklingsdome'},{id:'seed',type:'env',kind:'dome',name:'Anzuchtdome'},
   {id:'c1',type:'plant',name:'C1',envId:'cut',phases:{seedling:addDays(ymd(),-2)}},{id:'s1',type:'plant',name:'S1',envId:'seed',phases:{germination:addDays(ymd(),-2)}},{id:'v1',type:'plant',name:'V1',envId:'nur',phases:{veg:addDays(ymd(),-2)}}]);
  return {icons:['nur','cut','seed'].map(id=>envIcon(get(id))),tone:envTone(get('cut'))===envTone(get('nur')),light:plantsAtLightingDate(get('nur'),nowLocal()).sort()}});
 assert.deepEqual(state.icons,['⛺','🌱','🫘']);assert.equal(state.tone,true);assert.deepEqual(state.light,['c1','v1'],'Stecklinge unter der Zeltlampe zählen mit, Samendome nicht');
}));
test('Bestellliste und Lager: Mengen umrechnen, keine Doppeleinträge, Gruppen und Suche',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{const c=n=>new Date(Date.now()-n*1000).toISOString();await putFormItems([
  {id:'core',type:'stockProduct',name:'Core',unit:'g',minStock:500,created:c(9)},{id:'coco',type:'stockProduct',name:'Coco',unit:'L',created:c(9)},{id:'alt',type:'stockProduct',name:'Alt',unit:'L',archived:true,created:c(9)},
  {id:'m1',type:'stockMove',productId:'core',amount:800,unit:'g',place:'',reason:'in',created:c(9)},
  {id:'b1',type:'shopping',name:' core',quantity:1,unit:'kg',bought:true,created:c(8)},{id:'b2',type:'shopping',name:'Coco',productId:'coco',quantity:2,unit:'Säcke',bought:true,created:c(7)},
  {id:'b3',type:'shopping',name:'Reiniger',quantity:1,unit:'Kanister',bought:true,archived:true,created:c(6)},{id:'b4',type:'shopping',name:'Core',productId:'core',quantity:1,unit:'kg',created:c(5)}]);go({v:'inventory'})});
 const amount=page.locator('.overlay [name=amount]');
 await page.evaluate(()=>receivePurchase('b1'));assert.equal(await page.locator('.overlay [name=product]').inputValue(),'core');assert.equal(await amount.inputValue(),'1000');
 await page.locator('.overlay [name=product]').selectOption('');assert.equal(await amount.inputValue(),'1');await page.locator('.overlay [name=product]').selectOption('core');await amount.fill('950');
 await page.locator('.overlay [name=product]').selectOption('');assert.equal(await amount.inputValue(),'950','Eigene Eingabe bleibt stehen');await page.locator('.overlay [data-x]').click();
 await page.locator('[data-buy-group=bought] summary').click();await page.locator('[data-buy-id=b2] [data-receive]').click();
 assert.equal(await amount.inputValue(),'','Säcke werden nicht in Liter geraten');assert.match(await page.locator('[data-receive-unit]').innerText(),/Von „Säcke“ kann die App nicht/);
 await amount.fill('100');await saveSheet(page);assert.equal(await page.evaluate(()=>stockBalance('coco')),100);
 assert.equal(await page.locator('[data-buy-group=bought]').evaluate(el=>el.open),true,'Gruppe bleibt nach dem Buchen offen');
 await page.locator('[data-inventory-search]').fill('kanister');await page.locator('[data-buy-group=archived] [data-buy-id=b3]').waitFor();assert.equal(await page.locator('[data-buy-group=archived] summary').innerText(),'Archiv · 1');assert.equal(await page.locator('[data-buy-group=bought]').count(),0);
 await page.getByRole('button',{name:'Wiederherstellen',exact:true}).click();await page.waitForFunction(()=>!get('b3').archived);assert.deepEqual(await page.evaluate(()=>[get('b3').archived,openBuyItems().map(x=>x.id)]),[false,['b4']]);
 assert.match(await page.evaluate(()=>shoppingText(shopGroups(openBuyItems()))),/fehlen für 1 Position$/);
 await page.evaluate(()=>inventoryTab('stock'));const core=page.locator('[data-product-id=core]');await core.locator('[data-stock-listed]').waitFor();
 await core.locator('[data-stock-list]').click();assert.equal(await page.locator('.overlay [name=quantity]').inputValue(),'1');await saveSheet(page);assert.equal(await page.evaluate(()=>openBuyItems().length),1,'Vorhandener Einkauf wird geöffnet, nicht verdoppelt');
 await page.evaluate(()=>{R.stockArchived=true;render()});assert.doesNotMatch(await page.locator('[data-product-id=alt]').evaluate(el=>el.textContent),/Bestand korrigieren/);
 assert.equal(await page.evaluate(()=>{const n=stack.length;openReorderList();return stack.length-n}),0,'Kein zusätzlicher Zurück-Schritt');
}));
test('Formulare: unlesbare Zahl löscht keinen gespeicherten Wert, Sorten zählen ohne Groß/Klein',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'core',type:'stockProduct',name:'Core',unit:'g',minStock:500}]);go({v:'inventory',tab:'stock'});editStockProduct('core')});
 const min=page.locator('.overlay [name=minStock]');await min.fill('');await min.pressSequentially('5e');await page.locator('.overlay [data-s]').click();
 await page.getByText(/Bitte eine gültige Zahl eintragen: Mindestbestand/).waitFor();assert.equal(await page.evaluate(()=>get('core').minStock),500);
 await min.fill('');await saveSheet(page);assert.equal(await page.evaluate(()=>get('core').minStock),null,'Bewusst geleert bleibt möglich');
 const list=await page.evaluate(async()=>{await putFormItems([{id:'x1',type:'plant',name:'A',strain:'WB',archived:true,phases:{done:ymd()}},{id:'x2',type:'plant',name:'B',strain:'wb ',archived:true,phases:{done:ymd()}},{id:'h',type:'log',date:nowLocal(),plantIds:['x1','x2'],acts:['harvest','phase'],phase:'curing',harvest:{dry:100,n:2},photos:[]}]);return strainYield(['x1','x2'].map(get)).map(([k,v])=>[k,v.n,v.g])});
 assert.deepEqual(list,[['WB',2,100]]);
}));

test('Code-Prüfung 09.12: Bearbeiten erhält alte Plan-/Phasendaten, Löschen fragt nach, Licht-Erinnerung und Pflanzenreste',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{const d=n=>addDays(ymd(),n);
  await put({id:'pl',type:'plan',name:'Plan',tank:40,products:['Core'],stages:[{key:'s1',name:'Blüte',phases:['flower'],from:1,to:null,amounts:{Core:[24,26]},ec:[1300,1500],ph:[5.8,6]},{key:'s2',name:'Wachstum',phases:['veg'],from:1,to:null,amounts:{Core:[20,22]},ec:[1100,1300],ph:[5.8,6]}]});
  const a=get('a');a.planId='pl';a.planPct=80;await put(a);
  await put({id:'mixlog',type:'log',envId:'a',plantIds:['plant'],date:d(-30)+'T09:00',acts:['water','feed'],water:{ph:6.1},nutrients:[{name:'Peters',dose:1.5,unit:'g/L'}],mixName:'Peters Bloom',photos:[]});
  await put({id:'planlog',type:'log',envId:'a',plantIds:['plant'],date:d(-5)+'T09:00',acts:['water','feed'],water:{ec:1400},nutrients:[{name:'Core',dose:25,unit:'g/Tank'}],planStage:{planId:'pl',key:'s2',name:'Wachstum',ec:[1100,1300],ph:[5.8,6],pct:100},photos:[]});
  await put({id:'phaselog',type:'log',envId:'a',plantIds:['plant'],date:d(-20)+'T10:00',acts:['phase'],phase:'veg',photos:[]});
  const p=get('plant');p.phases.veg=d(-18);await put(p);
  await put({id:'mx',type:'mix',name:'Peters Bloom',items:[]});await put({id:'pp',type:'pestp',name:'Neemöl'});
 });
 const editNote=async(id,text)=>{await page.evaluate(id=>editLog(get(id)),id);await page.locator('.overlay [name=note]').fill(text);await saveSheet(page)};
 await editNote('mixlog','nur Notiz');assert.equal(await page.evaluate(()=>get('mixlog').planStage),undefined,'Alter Mix-Eintrag bekommt keine heutige Planstufe');
 await editNote('planlog','nur Notiz');assert.deepEqual(await page.evaluate(()=>get('planlog').planStage),{planId:'pl',key:'s2',name:'Wachstum',ec:[1100,1300],ph:[5.8,6],pct:100},'Damalige Stufe und Stärke bleiben');
 const fixed=await page.evaluate(()=>get('plant').phases.veg);await editNote('phaselog','nur Notiz');
 assert.equal(await page.evaluate(()=>get('plant').phases.veg),fixed,'Korrigiertes Phasendatum bleibt beim Notiz-Ändern');
 await page.evaluate(()=>editLog(get('phaselog')));await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>addDays(ymd(),-25)+'T10:00'));await saveSheet(page);
 assert.equal(await page.evaluate(()=>get('plant').phases.veg),await page.evaluate(()=>addDays(ymd(),-25)),'Geändertes Eintragsdatum setzt die Phase weiterhin');
 for(const [open,label] of [["editMix(get('mx'))",'Mix'],["editPest(get('pp'))",'Mittel']]){await page.evaluate(open);await page.locator('.overlay [data-del]').click();await page.locator('.dlgbg').waitFor();await answerDialog(page,'no');assert.ok(await page.evaluate(l=>l==='Mix'?!!get('mx'):!!get('pp'),label),label+' bleibt nach Abbrechen');await page.keyboard.press('Escape');await page.locator('.overlay').waitFor({state:'hidden'})}
 await page.evaluate(async()=>{await put({id:'gone',type:'env',kind:'grow',name:'Weg',order:7});await put({id:'ap',type:'plant',name:'Archiviert',envId:'gone',archived:true,phases:{veg:addDays(ymd(),-5),done:ymd()}});del('gone');restorePlant('ap')});
 assert.equal(await page.evaluate(()=>get('ap').envId),null,'Zurückgeholte Pflanze ohne gelöschtes Zelt');assert.ok(await page.evaluate(()=>jarPlants().some(p=>p.id==='ap')));
 await page.evaluate(()=>put({id:'lt',type:'task',title:'Licht',act:'light',envId:'b',due:ymd(),done:false}));const before=await page.evaluate(()=>all('log').length);
 await page.evaluate(()=>toggleTask('lt'));await page.locator('.overlay [data-light-editor]').waitFor();assert.equal(await page.evaluate(()=>all('log').length),before,'Kein leerer Eintrag');
 await page.locator('.overlay [data-light-note]').fill('Zweite Lampe');await saveSheet(page);
 assert.equal(await page.evaluate(()=>get('lt').done),true);assert.ok(await page.evaluate(()=>all('log').some(l=>l.lighting&&l.note==='Zweite Lampe')));
 await page.evaluate(async()=>{await put({id:'tp',type:'plant',name:'Kurz',envId:'a',phases:{veg:ymd()}});await put({id:'tk',type:'task',title:'Kontrolle',act:'inspect',envId:'a',plantIds:['tp'],due:ymd(),done:false});go({v:'plant',id:'tp',tab:'log'})});
 await page.evaluate(()=>{plantMenu()});await page.locator('.dlgbg [data-k=del]').click();await page.locator('.dlgbg [data-k=ok]').click();await page.waitForFunction(()=>!get('tp'));
 assert.equal(await page.evaluate(()=>get('tk').plantIds),null,'Erinnerung verweist nicht mehr auf gelöschte Pflanze');
 await page.evaluate(()=>{const e=get('a');e.lamps=[{id:'l1',name:'LED 720',maxWatt:720,dimmable:true,percent:null,enabled:true,started:'',measuredWatt:null}];put(e);editLighting('a')});
 const range=page.locator('.overlay [data-lamp-range]').first();assert.equal(await range.getAttribute('data-unset'),'','Offene Dimmung erkennbar');await page.locator('.overlay [data-lamp-unset]').waitFor();
 await range.fill('40');assert.equal(await page.locator('.overlay [data-lamp-percent]').first().inputValue(),'40');assert.equal(await page.locator('.overlay [data-lamp-unset]').count(),0);
}));
test('Harvest cleanup is tent-scoped and waits for the last plant', () => isolated(async page => {
 const harvest = async (id, destination = 'dry') => {
  await page.evaluate(id => stageFlow('drying', { plantIds: [id] }), id);
  await page.locator('.overlay [name=to]').selectOption(destination);
  await saveSheet(page);
 };
 await page.evaluate(async () => {
  for (const [id, envId] of [['flower1','b'],['flower2','b'],['flower3','a']]) {
   await put({ id, envId, type:'plant', name:id, phases:{ flower:addDays(ymd(),-20) } });
  }
 });
 await harvest('flower1');
 assert.equal(await page.evaluate(() => all('task').filter(t => t.act === 'clean').length), 0);
 await harvest('flower2');
 const task = await page.evaluate(() => all('task').find(t => t.act === 'clean'));
 assert.equal(task.envId, 'b');
 assert.equal(task.due, await page.evaluate(() => ymd()));
 assert.equal(await page.evaluate(() => plantsIn('b').length), 0);
 await page.locator('.task').filter({ hasText: 'Gründliche Reinigung' }).getByRole('button', { name: 'Erledigt' }).click();
 await page.waitForFunction(id => get(id).done, task.id);
 assert.deepEqual(await page.evaluate(id => {
  const log = get(get(id).logId);
  return [log.acts, log.envId, log.plantIds];
 }, task.id), [['clean'], 'b', []]);
 await harvest('flower3');
 assert.equal(await page.evaluate(() => all('task').filter(t => t.act === 'clean').length), 1, 'Eine weitere Pflanze ist noch in Zelt A');
 await page.evaluate(async () => {
  await put({ id:'next', envId:'b', type:'plant', name:'Neuer Run', phases:{ flower:addDays(ymd(),-15) } });
 });
 await harvest('next', '');
 assert.equal(await page.evaluate(() => all('task').filter(t => t.act === 'clean').length), 1, 'Beim Trocknen im Blühzelt bleibt es belegt');
 await page.evaluate(() => stageFlow('curing', { plantIds:['next'] }));
 await saveSheet(page);
 assert.equal(await page.evaluate(() => all('task').filter(t => t.act === 'clean' && t.envId === 'b').length), 2);
}));

test('Drying tent actions offer climate, jars, photo and note on cards and in tent context', () => isolated(async page => {
 await page.setViewportSize({width:320,height:760});
 const card=page.locator('.ecard[data-tent-kind="dry"] .eqa');
 const jar={name:/Pflanzen ins Glas/},climate={name:/Klima/};
 const assertActions=async group=>{
  assert.equal(await group.getByRole('button').count(),4);
  assert.equal(await group.getByRole('button',climate).count(),1);
  assert.equal(await group.getByRole('button',jar).count(),1);
  assert.equal(await group.getByRole('button',{name:'Foto',exact:true}).count(),1);
  assert.equal(await group.getByRole('button',{name:'Notiz',exact:true}).count(),1);
  assert.ok(await group.evaluate(el=>el.scrollWidth<=el.clientWidth));
 };
 await assertActions(card);
 assert.equal(await card.getByRole('button',jar).isEnabled(),false);
 await page.evaluate(async()=>{
  await put({...get('plant'),envId:'dry',phases:{drying:addDays(ymd(),-2)}});
  render();
 });
 assert.equal(await card.getByRole('button',jar).isEnabled(),true);
 await card.getByRole('button',climate).click();
 assert.equal(await page.locator('.overlay [data-env="dry"].on').count(),1);
 await page.locator('.overlay [data-x]').click();
 for(const route of [{v:'env',id:'dry'},{v:'plant',id:'plant'}]){
  await page.evaluate(route=>go(route),route);
  await assertActions(page.locator('.eqa.dry-tent-actions'));
  await page.locator('.tbplus').click();
  await assertActions(page.locator('.pgrid'));
  await page.locator('.pgrid').getByRole('button',jar).click();
  assert.equal(await page.locator('.overlay .hrow[data-pid="plant"] .chk.on').count(),1);
  await page.locator('.overlay [data-x]').click();
 }
 await page.locator('.tbplus').click();
 await page.locator('.pgrid [data-k=note]').click();
 const note=page.locator('.overlay [name=note]');
 await page.waitForFunction(()=>document.activeElement?.name==='note');
 await note.fill('Kontrollnotiz im Trockenzelt');
 await saveSheet(page);
 const png=await page.evaluate(()=>document.createElement('canvas').toDataURL('image/png').split(',')[1]);
 await page.evaluate(()=>go({v:'env',id:'dry'}));
 await page.locator('.eqa.dry-tent-actions [data-action=photo]').click();
 assert.equal(await page.locator('.overlay [data-pid="plant"].on').count(),1);
 await page.locator('.overlay #phs input[type=file]').setInputFiles({name:'trockenzelt.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await page.locator('.overlay #phs .ph').waitFor();
 await saveSheet(page);
 const entries=await page.evaluate(()=>logsOfEnv('dry').map(l=>({plantIds:l.plantIds,note:l.note,photos:l.photos.length})));
 assert.ok(entries.some(l=>l.note==='Kontrollnotiz im Trockenzelt'&&l.plantIds.includes('plant')));
 assert.ok(entries.some(l=>l.photos===1&&l.plantIds.includes('plant')));
}));

test('Harvest cleanup in a drying tent waits for the last plant going into jars', () => isolated(async page => {
 await page.evaluate(async () => {
  await put({ id:'dry2', type:'env', kind:'dry', name:'Zweites Trockenzelt' });
  for (const [id, envId] of [['drying1','dry'],['drying2','dry'],['drying3','dry2']]) {
   await put({ id, envId, type:'plant', name:id, phases:{ drying:addDays(ymd(),-5) } });
  }
  go({v:'env',id:'dry',tab:'plants'});
 });
 await page.getByRole('button',{name:/Pflanzen ins Glas/}).click();
 assert.equal(await page.locator('.overlay .hrow[data-pid="drying3"]').count(),0);
 await page.locator('.hrow[data-pid="drying2"] .chk').click();
 await saveSheet(page);
 assert.equal(await page.evaluate(() => get('drying1').envId), null);
 assert.equal(await page.evaluate(() => get('drying2').envId), 'dry');
 assert.equal(await page.evaluate(() => all('task').filter(t => t.act === 'clean').length), 0);
 await page.getByRole('button',{name:/Pflanzen ins Glas/}).click();
 await saveSheet(page);
 assert.deepEqual(await page.evaluate(() => all('task').filter(t => t.act === 'clean').map(t => [t.envId,t.due,t.done])),
  [['dry',await page.evaluate(() => ymd()),false]]);
 assert.equal(await page.evaluate(() => get('drying3').envId), 'dry2');
 await page.evaluate(() => tab('today'));
 await page.locator('.task').filter({ hasText:'Gründliche Reinigung' }).getByRole('button',{name:'Erledigt'}).click();
 await page.waitForFunction(() => all('task').some(t => t.act === 'clean' && t.done));
 await page.reload();
 await page.locator('.tabbar').waitFor();
 for (const [id, count] of [['dry',1],['dry2',0],['b',0]]) {
  await page.evaluate(id => go({v:'env',id,tab:'plants'}), id);
  await page.getByRole('button',{name:'Tagebuch',exact:true}).click();
  assert.equal(await page.locator('.log-entry').filter({hasText:'Gründliche Reinigung'}).count(),count);
 }
}));

test('Harvest audit: partial harvest, multi-tent curing, reminders, run totals and archive reload',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'dry2',type:'env',kind:'dry',name:'Zweites Trockenzelt'},
   ...[['one','b','Sorte A'],['two','b','Sorte A'],['three','a','Sorte B']].map(([id,envId,strain])=>({id,type:'plant',name:id,envId,strain,phases:{flower:addDays(ymd(),-40)}}))]);
  go({v:'env',id:'b',tab:'plants'});
 });
 await page.getByRole('button',{name:/Ernten/}).click();
 await page.locator('.hrow[data-pid="two"] .chk').click();await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('tentRun').length),0);
 await page.getByRole('button',{name:/Ernten/}).click();await saveSheet(page);
 const firstRun=await page.evaluate(()=>all('tentRun').find(r=>r.envId==='b'));
 assert.deepEqual(firstRun.plantIds.sort(),['one','two']);assert.equal(firstRun.harvestLogIds.length,2);
 await page.evaluate(()=>go({v:'env',id:'a',tab:'plants'}));
 await page.getByRole('button',{name:/Ernten/}).click();await page.locator('.overlay [name=to]').selectOption('dry2');await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('tentRun').length),2);
 // Source tents still show the same harvest event, and cleaning is scoped.
 await page.evaluate(()=>tab('today'));
 await page.locator('.task').filter({hasText:'Gründliche Reinigung'}).getByRole('button',{name:'Erledigt'}).click();
 await page.waitForFunction(()=>all('task').some(t=>t.envId==='b'&&t.done));
 await page.evaluate(()=>go({v:'env',id:'dry',tab:'plants'}));
 await page.getByRole('button',{name:/ins Glas/i}).click();
 await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>stageFlow('curing',{plantIds:['one','two','three']}));
 await page.locator('.overlay [name=total]').fill('150');
 await page.locator('.overlay [name=curingDays]').fill('2');
 await saveSheet(page);
 const saved=await page.evaluate(()=>{
  const l=all('log').find(l=>l.phase==='curing'),task=all('task').find(t=>t.curingReminder);
  return {id:l.id,logCount:all('log').filter(l=>l.phase==='curing').length,source:l.fromEnvs,task,expected:addDays(ymd(),2),shares:['one','two','three'].map(id=>plantShare(get(id),'dry').v)};
 });
 assert.deepEqual(saved.source,{dry:['one','two'],dry2:['three']});
 assert.equal(saved.logCount,1);assert.equal(saved.task.due,saved.expected);assert.deepEqual(saved.shares,[50,50,50]);
 for(const id of ['dry','dry2']){
  await page.evaluate(id=>go({v:'env',id,tab:'plants'}),id);
  await page.getByRole('button',{name:'Tagebuch',exact:true}).click();
  assert.equal(await page.locator('.log-entry').filter({hasText:'Gesamtbuchung mehrerer Zelte'}).count(),1);
  assert.equal(await page.evaluate(id=>logsOfEnv(id).filter(l=>l.phase==='curing').length,id),1);
 }
 await page.evaluate(()=>tab('today'));
 assert.equal(await page.getByText('Curing prüfen · 3 Pfl.',{exact:false}).count(),1);
 const cleanRows=page.locator('.task').filter({hasText:'Gründliche Reinigung'});
 assert.equal(await cleanRows.count(),2);
 for(const expected of [1,0]){await cleanRows.first().getByRole('button',{name:'Erledigt'}).click();await page.waitForFunction(count=>[...document.querySelectorAll('.header-task-panel .task')].filter(el=>el.textContent.includes('Gründliche Reinigung')).length===count,expected)}
 await page.evaluate(()=>go({v:'plant',id:'one',tab:'log'}));
 await page.getByRole('button',{name:/Curing-Erinnerung/}).click();
 await page.locator('.overlay [name=due]').fill(await page.evaluate(()=>ymd()));await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('task').filter(t=>t.curingReminder).length),1);
 await page.evaluate(()=>tab('today'));
 await page.locator('.task').filter({hasText:'Curing prüfen'}).getByRole('button',{name:'Erledigt'}).click();
 await page.waitForFunction(()=>all('task').find(t=>t.curingReminder).done);
 assert.equal(await page.evaluate(()=>curPhase(get('one')).k),'curing');
 await page.evaluate(()=>toggleTask(all('task').find(t=>t.curingReminder).id));
 assert.equal(await page.evaluate(()=>all('task').find(t=>t.curingReminder).done),false);
 await page.evaluate(()=>go({v:'plant',id:'one',tab:'log'}));
 await page.getByRole('button',{name:/Abschließen/}).click();await saveSheet(page);
 // No artificial wait for IndexedDB: the overlay is hidden only after commit.
 await page.reload();await page.locator('.tabbar').waitFor();
 await page.evaluate(()=>go({v:'archive'}));
 assert.equal(await page.evaluate(()=>batchWeight(all('plant').filter(p=>p.archived),'dry')),50);
 assert.match(await page.locator('.tiles').first().innerText(),/50 g/);
 assert.equal(await page.evaluate(()=>archiveOf('one').yield.dry.v),50);
 assert.equal(await page.evaluate(()=>all('task').find(t=>t.curingReminder).done),false);
 await page.getByRole('button',{name:/Run-Zusammenfassungen/}).click();
 const b=page.locator('[data-run-summary="run:b:1"]'),a=page.locator('[data-run-summary="run:a:1"]');
 await b.locator('summary').click();await a.locator('summary').click();
 assert.match(await b.innerText(),/100 g/);assert.match(await b.innerText(),/1 von 2 archiviert/);assert.match(await a.innerText(),/50 g/);
 for(const id of ['two','three']){
  await page.evaluate(id=>go({v:'plant',id,tab:'log'}),id);
  await page.getByRole('button',{name:/Abschließen/}).click();await saveSheet(page);
 }
 await page.reload();await page.locator('.tabbar').waitFor();
 await page.evaluate(()=>go({v:'archive'}));
 assert.equal(await page.evaluate(()=>batchWeight(all('plant').filter(p=>p.archived),'dry')),150);
 assert.equal(await page.evaluate(()=>all('harvestArchive').length),3);
 assert.equal(await page.evaluate(()=>all('task').find(t=>t.curingReminder).done),true);
 assert.equal(await page.evaluate(()=>all('log').filter(l=>l.acts.includes('clean')).length),3);
 assert.match(await page.locator('.tiles').first().innerText(),/150 g/);
 await page.locator('[name=run]').selectOption('run:b:1');
 await page.getByRole('button',{name:'Filtern',exact:true}).click();
 assert.equal(await page.locator('.micro-archive-card').count(),2);
 for(const width of [390,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:844});
  await page.evaluate(theme=>{setTheme(theme);go({v:'runs',runEnv:'b'})},theme);
  await page.locator('[data-run-summary] summary').click();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Run-Zusammenfassung bleibt im sichtbaren Bereich');
 }
}));

test('Harvest audit: bad weights and invalid Curing duration never commit, zero stays valid',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'bad',type:'plant',name:'Prüfpflanze',envId:'dry',phases:{drying:addDays(ymd(),-2)}}]);stageFlow('curing',{plantIds:['bad']});});
 await page.locator('.overlay [name=total]').fill('-15');
 await page.locator('.overlay [data-s]').click();
 await page.getByText('Bitte ein Trockengewicht ab 0 g eingeben',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>get('bad').envId),'dry');
 await page.locator('.overlay [name=total]').fill('0');await page.locator('.overlay [name=curingDays]').fill('1.5');
 await page.locator('.overlay [data-s]').click();
 await page.getByText('Bitte eine positive ganze Tageszahl für die Erinnerung eingeben',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>all('task').length),0);
 await page.locator('.overlay [name=curingDays]').fill('');
 await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>plantShare(get('bad'),'dry')),{v:0,avg:true});
 assert.equal(await page.evaluate(()=>all('task').some(t=>t.curingReminder)),false);
 await page.evaluate(()=>go({v:'plant',id:'bad',tab:'log'}));
 await page.getByRole('button',{name:/Curing-Erinnerung planen/}).click();
 await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('task').filter(t=>t.curingReminder).length),1);
}));

test('Harvest audit: aborted archive commit leaves plant and reminder open; retry survives reload',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'curing-x',type:'plant',name:'Curing X',envId:null,phases:{curing:ymd()}},makeCuringReminder(null,['curing-x'],ymd())]);
  go({v:'plant',id:'curing-x',tab:'log'});
  window.originalTransaction=idb.transaction.bind(idb);
  idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx};
 });
 await page.getByRole('button',{name:/Abschließen/}).click();
 await page.locator('.overlay [data-s]').click();await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>[!!get('curing-x').archived,!!archiveOf('curing-x'),get('curing-task:curing-x').done]),[false,false,false]);
 await page.evaluate(()=>{idb.transaction=originalTransaction});
 await saveSheet(page);await page.reload();await page.locator('.tabbar').waitFor();
 assert.deepEqual(await page.evaluate(()=>[!!get('curing-x').archived,!!archiveOf('curing-x'),get('curing-task:curing-x').done]),[true,true,true]);
}));

test('Harvest audit: legacy run summary and archived shares preserve original batch count',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const d=n=>addDays(ymd(),n);
  await putFormItems([{id:'old-p',type:'plant',name:'Archivpflanze',strain:'Sorte Alt',archived:true,phases:{flower:d(-40),drying:d(-10),curing:d(-4),done:d(-1)}},
   {id:'old-q',type:'plant',name:'Noch aktiv',strain:'Sorte Alt',envId:null,phases:{flower:d(-40),drying:d(-8),curing:d(-4)}},
   {id:'old-h1',type:'log',envId:'dry',date:d(-10)+'T12:00',acts:['harvest','phase'],phase:'drying',plantIds:['old-p'],fromEnvs:{b:['old-p']}},
   {id:'old-h2',type:'log',envId:'dry',date:d(-8)+'T12:00',acts:['harvest','phase'],phase:'drying',plantIds:['old-q'],fromEnvs:{b:['old-q']}},
   {id:'old-curing',type:'log',envId:'dry',date:d(-4)+'T12:00',acts:['harvest','phase'],phase:'curing',plantIds:['old-p','old-q'],harvest:{dry:150,n:3}},
   {id:'run:b:1',type:'tentRun',envId:'b',sequence:1,date:d(-8)+'T12:00',logId:'old-h2'}]);
  go({v:'runs'});
 });
 await page.locator('[data-run-summary="run:b:1"] summary').click();
 assert.match(await page.locator('[data-run-summary="run:b:1"]').innerText(),/100 g/);
 assert.match(await page.locator('[data-run-summary="run:b:1"]').innerText(),/Älterer Run/);
 assert.equal(await page.evaluate(()=>batchWeight(all('plant').filter(p=>p.archived),'dry')),50);
}));
test('Harvest review opens after saving and remains per harvest in the strain library', () => isolated(async page => {
 await page.evaluate(async () => {
  await put({ id:'bloom', type:'plant', name:'F1', strain:'Test-Sorte', envId:'b', phases:{ flower:addDays(ymd(),-25) } });
  await put({ id:'previous', type:'log', envId:'dry', date:addDays(ymd(),-10)+'T12:00', acts:['harvest','phase'], phase:'drying', plantIds:['bloom'] });
  stageFlow('drying', { envId:'b' });
 });
 await saveSheet(page);
 await page.locator('.toast').getByRole('button',{ name:'Ernte bewerten' }).click();
 for(const [field,score] of [['rSmell',4],['rTaste',5],['rEffect',3]]) {
  await page.locator(`.overlay label:has(input[name=${field}][value="${score}"])`).click();
 }
 await page.locator('.overlay [name=again]').selectOption('ja');
 await saveSheet(page);
 await page.reload();
 await page.locator('.tabbar').waitFor();
 await page.evaluate(() => go({v:'strains'}));
 const card=page.locator('.entry',{hasText:'Test-Sorte'});
 assert.match(await card.innerText(),/Geruch 4\/5 · Geschmack 5\/5 · Wirkung 3\/5 · Wieder anbauen: Ja/);
 await card.click();
 await page.getByText('Erntebewertungen (2)',{ exact:true }).click();
 await page.locator('[data-harvest-review="1"]').click();
 await page.locator('.overlay label:has(input[name=rSmell][value="2"])').click();
 await saveSheet(page);
 assert.deepEqual(await page.evaluate(() => all('harvestReview').map(r => r.rSmell).sort()),[2,4]);
 assert.match(await card.innerText(),/Geruch 4\/5/);
}));
test('Gallery photo: offscreen images wait and the viewer copies the selected image as PNG',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{
  const canvas=document.createElement('canvas');
  canvas.width=42;canvas.height=25;
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
  getPhoto=async()=>blob;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{async write([item]){window.copiedPhoto=await item.getType('image/png')}}});
  window.ClipboardItem=class{constructor(items){this.items=items}getType(type){return this.items[type]}};
  await putFormItems([{id:'lazy-gallery',type:'log',envId:'a',date:nowLocal(),acts:['photo'],
   photos:Array.from({length:60},(_,i)=>'lazy-photo-'+i)}]);
  tab('gallery');
 });
 const photos=page.locator('.gallery button');
 await page.waitForFunction(()=>document.querySelector('.gallery img')?.naturalWidth===42);
 assert.equal(await photos.last().locator('img').getAttribute('src'),null);
 await photos.last().scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>[...document.querySelectorAll('.gallery img')].at(-1)?.naturalWidth===42);
 await photos.last().click();
 await page.getByRole('button',{name:'Kopieren',exact:true}).click();
 await page.getByText('Foto in die Zwischenablage kopiert',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(async()=>{
  const bitmap=await createImageBitmap(window.copiedPhoto);
  try{return [window.copiedPhoto.type,bitmap.width,bitmap.height]}finally{bitmap.close()}
 }),['image/png',42,25]);
}));

test('Code-Prüfung 10.12: Galerie lädt seitenweise, verwaiste Titelbilder werden entfernt', () => isolated(async page => {
  await page.evaluate(async () => {
    for (let i = 0; i < 70; i++) await put({ id: 'gl' + i, type: 'log', envId: 'a', plantIds: ['plant'], date: addDays(ymd(), -i) + 'T08:00', acts: [], note: '', photos: ['gp' + i] });
    tab('gallery');
  });
  const tiles = () => page.locator('.gallery > button').count();
  assert.equal(await tiles(), 60, 'Galerie zeigt zuerst 60 Fotos');
  assert.equal(await page.evaluate(() => window._lb.length), 60, 'Bildbetrachter kennt nur die gezeigten Fotos');
  await page.locator('button:has-text("Weitere Fotos anzeigen")').click();
  assert.equal(await tiles(), 70, 'Nachladen zeigt den Rest');
  assert.equal(await page.locator('button:has-text("Weitere Fotos anzeigen")').count(), 0);
  await page.locator('.chips .chip').nth(1).click();
  assert.equal(await page.evaluate(() => R.glim), 0, 'Filterwechsel beginnt wieder auf Seite 1');
  const r = await page.evaluate(async () => {
    const blob = () => new Blob(['x'], { type: 'image/jpeg' });
    await putPhoto(blob(), 'cov1'); await putPhoto(blob(), 'cov2'); await putPhoto(blob(), 'logpic');
    await put({ id: 'p2', type: 'plant', name: 'Mit Titelbild', envId: 'a', cover: 'cov1', created: nowLocal() });
    await put({ id: 'l2', type: 'log', envId: 'a', plantIds: ['plant'], date: nowLocal(), acts: [], photos: ['logpic'] });
    await put({ id: 'p3', type: 'plant', name: 'Log als Titel', envId: 'a', cover: 'logpic', created: nowLocal() });
    const out = {};
    await releasePhoto('cov1'); out.inUse = mem.photos.has('cov1');
    const p2 = get('p2'), old = p2.cover; p2.cover = 'cov2'; put(p2); await releasePhoto(old); out.replaced = mem.photos.has('cov1');
    const cv = get('p2').cover; del('p2'); await releasePhoto(cv); out.deleted = mem.photos.has('cov2');
    del('p3'); await releasePhoto('logpic'); out.logKept = mem.photos.has('logpic');
    out.queued = outbox.has('p:cov1') && outbox.get('p:cov1').del === true;
    return out;
  });
  assert.equal(r.inUse, true, 'Genutztes Titelbild bleibt');
  assert.equal(r.replaced, false, 'Ersetztes Titelbild wird gelöscht');
  assert.equal(r.deleted, false, 'Titelbild einer gelöschten Pflanze wird gelöscht');
  assert.equal(r.logKept, true, 'Foto, das noch in einem Eintrag steckt, bleibt');
  assert.equal(r.queued, true, 'Löschung wird auch für die Cloud vorgemerkt');
}));
test('Inventory shopping works without stock, receives once and survives reload/backup',()=>isolated(async page=>{
  await page.evaluate(()=>tab('more'));await page.locator('[data-inventory-link]').click();
  await page.getByRole('button',{name:'+ Artikel zur Bestellliste',exact:true}).click();
  await page.locator('.overlay [name=name]').fill('Coco <A>');await page.locator('.overlay [name=quantity]').fill('2');
  await page.locator('.overlay [name=unit]').fill('Säcke');await page.locator('.overlay [name=shop]').fill('Baumarkt');await page.locator('.overlay [name=note]').fill('Je 50 L');await saveSheet(page);
  assert.equal(await page.evaluate(()=>stockProducts().length),0);
  const id=await page.evaluate(()=>buyItems()[0].id);await page.locator('[data-buy-check]').click();
  await page.locator('.inventory-group summary').first().click();await page.locator('[data-receive]').click();
  await saveSheet(page);
  assert.deepEqual(await page.evaluate(id=>({qty:stockBalance(stockReceipt(id).productId),place:stockReceipt(id).place,count:stockProducts().length}),id),{qty:2,place:'',count:1});
  await page.evaluate(id=>receivePurchase(id),id);assert.equal(await page.locator('.overlay').count(),0);
  await page.reload();await page.locator('.tabbar').waitFor();
  assert.equal(await page.evaluate(id=>stockBalance(stockReceipt(id).productId),id),2);
  const download=page.waitForEvent('download');await page.evaluate(()=>exportData());const data=JSON.parse(fs.readFileSync(await(await download).path(),'utf8'));
  assert.ok(['shopping','stockProduct','stockMove'].every(t=>data.items.some(x=>x.type===t)));
  await page.evaluate(async json=>{await clearLocal();window.importPromise=importData(new File([json],'backup.json',{type:'application/json'}));},JSON.stringify(data));
  await page.locator('.dlgbg [data-k=ok]').click();await page.evaluate(()=>window.importPromise);
  assert.equal(await page.evaluate(id=>stockBalance(stockReceipt(id).productId),id),2);
}));
test('Prüfung 13.12: Lager-Index rechnet wie vorher, lange Listen erst beim Aufklappen, Bereichs-Chip bleibt',()=>isolated(async page=>{
 const r=await page.evaluate(async()=>{const places=['','Regal A','place:schwerlast-1','place:x'],moves=[];let seed=7;const rnd=n=>{seed=(seed*16807)%2147483647;return seed%n};
  for(let i=0;i<300;i++){const t=rnd(4),productId='p'+rnd(5),place=places[rnd(4)];moves.push(t===0?{id:'m'+i,type:'stockMove',productId,reason:'transfer',amount:+(rnd(30)/10+0.1).toFixed(1),place,toPlace:places[rnd(4)],created:'2026-12-0'+(1+rnd(9))+'T10:00:00Z'}:{id:'m'+i,type:'stockMove',productId,reason:t===1?'out':'in',amount:t===1?-(rnd(20)/10):+(rnd(50)/10).toFixed(1),place,created:'2026-12-0'+(1+rnd(9))+'T10:00:00Z'})}
  await putFormItems([...[0,1,2,3,4].map(i=>({id:'p'+i,type:'stockProduct',name:'Artikel '+i,unit:'L',category:'Sonstiges'})),...moves]);
  const ref=(id,place)=>stockRound(moves.filter(m=>m.productId===id).reduce((n,m)=>n+(m.reason==='transfer'?(place===undefined?0:((m.toPlace||'')===place?m.amount:0)-((m.place||'')===place?m.amount:0)):(place===undefined||(m.place||'')===place?m.amount:0)),0));
  const refPlaces=id=>[...new Set(moves.filter(m=>m.productId===id).flatMap(m=>[m.place||'',...(m.reason==='transfer'?[m.toPlace||'']:[])]))].sort();
  const bad=[];const check=()=>{for(const i of [0,1,2,3,4,9]){const id='p'+i;if(stockBalance(id)!==ref(id))bad.push(['total',id]);if(JSON.stringify(stockPlaces(id))!==JSON.stringify(refPlaces(id)))bad.push(['places',id]);for(const pl of places)if(stockBalance(id,pl)!==ref(id,pl))bad.push([id,pl]);if(stockMoves(id).length!==moves.filter(m=>m.productId===id).length)bad.push(['moves',id])}};
  check();viewCache=new Map();try{check()}finally{viewCache=null}return bad});
 assert.deepEqual(r,[],'Index-Bestände weichen ab');
 await page.evaluate(()=>go({v:'inventory',tab:'stock'}));const card=page.locator('[data-product-id=p0]');
 assert.equal(await card.locator('.inventory-booking').count(),0,'Buchungen erst beim Aufklappen');
 await card.locator('details summary').click();await card.locator('.inventory-booking').first().waitFor();
 assert.equal(await card.locator('.inventory-booking').count(),await page.evaluate(()=>stockMoves('p0').length));
 assert.equal(await card.locator('details > :last-child').textContent(),'Bestand korrigieren');
 await page.evaluate(async()=>{await putFormItems([{id:'k1',type:'shopping',name:'Gekauft A',quantity:1,unit:'Stück',bought:true,created:'2026-12-01T10:00:00Z'},{id:'k2',type:'shopping',name:'Archiviert B',quantity:1,unit:'Stück',archived:true,created:'2026-12-01T10:00:00Z'}]);go({v:'inventory',tab:'shopping'})});
 assert.equal(await page.locator('[data-buy-id]').count(),0,'Gruppen sind zunächst leer');
 await page.locator('.inventory-group summary').first().click();await page.locator('[data-buy-id=k1] [data-receive]').waitFor();
 await page.locator('.inventory-group summary').nth(1).click();await page.locator('[data-buy-id=k2]').waitFor();
 await page.evaluate(()=>{R.search='gekauft';render()});assert.equal(await page.locator('[data-buy-id=k1]').count(),1,'Suche öffnet und füllt die Gruppe');
 await page.evaluate(async()=>{await putFormItems([{id:'ra',type:'roomTodo',title:'A',category:'Montage',done:false,archived:false},{id:'rb',type:'roomTodo',title:'B',category:'Ordnung',done:false,archived:false},{id:'rc',type:'roomTodo',title:'C',category:'Ordnung',done:true,archived:false}]);go({v:'roomTodos',todoCat:'Montage',todoFilter:'done'})});
 assert.equal(await page.locator('[data-room-cat=Montage].on').count(),1,'gewählter Bereich bleibt als Chip sichtbar');
}));
test('Optimierung 13.12: Supabase wird lokal und offline geladen, nicht vom CDN',()=>isolated(async page=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 assert.doesNotMatch(html,/<script[^>]+cdn\.jsdelivr\.net/,'Keine Bibliothek mehr vom CDN');assert.ok(sw.includes('"./assets/vendor/supabase.js"'),'Supabase im Offline-Paket');
 assert.ok(fs.existsSync(path.join(root,'assets/vendor/Supabase-js-LICENSE.txt')),'MIT-Lizenz liegt bei');
 await page.waitForFunction(()=>typeof sb!=='undefined'&&sb&&cloudReady);
 assert.equal(await page.evaluate(()=>typeof window.supabase.createClient),'function');
 assert.match(await page.locator('#app').innerText(),/Cloud-Sync ist aus/,'Ohne Anmeldung erscheint wie live der Anmelde-Hinweis');
},{cloudLib:true}));
test('Optimierung 13.12: Pflanzen je Zelt und Tag zählen wie die frühere Einzelzählung',()=>isolated(async page=>{
 const r=await page.evaluate(async()=>{const d=n=>addDays(ymd(),n),items=[{id:'z1',type:'env',kind:'grow',name:'Z1',order:5},{id:'z2',type:'env',kind:'grow',name:'Z2',order:6},{id:'zd',type:'env',kind:'dry',name:'T',order:7}];
  for(let i=0;i<12;i++)items.push({id:'q'+i,type:'plant',name:'Q'+i,strain:'X',envId:i%3?'z1':'z2',archived:i<4,phases:i<4?{veg:d(-140+i*5),flower:d(-100+i*5),drying:d(-40+i),done:d(-25)}:{veg:d(-90+i),flower:d(-50+i)}});
  items.push({id:'qm',type:'log',envId:'z2',plantIds:['q5','q6'],date:d(-30)+'T10:00',acts:['move'],move:{from:'z1',to:'z2'},photos:[]});
  await putFormItems(items);
  const old=(eid,day,memo)=>all('plant').filter(p=>{const ph=p.phases||{},end=ph.drying||ph.done;return plantStart(p)<=day&&(!end||day<end)&&plantEnvOn(p,day,memo)===eid}).length;
  const memo=gpwMemo(),ref=gpwMemo(),bad=[];let total=0;
  for(let k=-150;k<=0;k++)for(const eid of ['z1','z2','zd',null]){const day=d(k),a=plantsInEnvOn(eid,day,memo),b=old(eid,day,ref);total+=a;if(a!==b)bad.push([day,eid,a,b])}
  return{bad,total}});
 assert.deepEqual(r.bad,[]);assert.ok(r.total>0,'Prüfung enthält belegte Tage');
}));
test('Prüfung 13.12: Sorte öffnen nutzt gesammelte Umzüge und rechnet den Standort wie vorher',()=>isolated(async page=>{
 const r=await page.evaluate(async()=>{const d=n=>addDays(ymd(),n);
  await putFormItems([{id:'g1',type:'env',kind:'grow',name:'G1',order:5},{id:'g2',type:'env',kind:'grow',name:'G2',order:6},{id:'g3',type:'env',kind:'grow',name:'G3',order:7},
   {id:'pm',type:'plant',name:'Umzug',strain:'X',envId:'g3',phases:{veg:d(-120),flower:d(-80),drying:d(-10)}},
   {id:'mv1',type:'log',envId:'g2',plantIds:['pm'],date:d(-100)+'T10:00',acts:['move'],move:{from:'g1',to:'g2'},photos:[]},
   {id:'mv2',type:'log',envId:'g3',plantIds:['pm'],date:d(-60)+'T10:00',acts:['move'],move:{from:'g2',to:'g3'},photos:[]},
   {id:'mv3',type:'log',envId:'g3',plantIds:['pm'],date:d(-5)+'T10:00',acts:['move'],move:{from:'g3',to:'g1'},photos:[]}]);
  const p=get('pm'),ref=day=>{const end=p.phases.drying;let envId=plantGrowEnvAtHarvest(p);for(const l of logsOfPlant(p.id))if(l.move&&l.date.slice(0,10)>day&&(!end||l.date.slice(0,10)<=end))envId=l.move.from;return envId};
  const bad=[];const memo=gpwMemo();for(let k=-130;k<=0;k++){const day=d(k);if(plantEnvOn(p,day,memo)!==ref(day)||plantEnvOn(p,day)!==ref(day))bad.push(day)}
  return{bad,sample:[plantEnvOn(p,d(-110)),plantEnvOn(p,d(-70)),plantEnvOn(p,d(-20))],cacheOff:(editStrain(strains()[0]||{id:'sx',name:'X'}),viewCache===null)}});
 assert.deepEqual(r.bad,[]);assert.deepEqual(r.sample,['g1','g2','g3']);assert.equal(r.cacheOff,true,'Zwischenspeicher nach dem Sortenformular wieder aus');
}));
async function seedStock(page){await page.evaluate(async()=>{
 await putFormItems([{id:'stock',type:'stockProduct',name:'Enzyme',unit:'ml',category:'Zusätze'},
 {id:'opening',type:'stockMove',productId:'stock',amount:500,place:'Schrank',reason:'in',created:new Date().toISOString()},
 {id:'buy',type:'shopping',name:'Enzyme',unit:'Flaschen',quantity:1,bought:true,created:new Date().toISOString()}]);go({v:'inventory',tab:'stock'});
});}
test('Inventory receipts confirm units and two open forms cannot count the same purchase twice',()=>isolated(async page=>{
 await seedStock(page);await page.evaluate(()=>{receivePurchase('buy');receivePurchase('buy')});
 const sheet=page.locator('.overlay').last();await sheet.locator('[name=product]').selectOption('stock');await sheet.locator('[name=amount]').fill('1000');await sheet.locator('[data-s]').click();
 await page.waitForFunction(()=>document.querySelectorAll('.overlay').length===1);
 await page.locator('.overlay [data-s]').click();await page.getByText('Dieser Einkauf wurde inzwischen geändert oder bereits übernommen',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>stockBalance('stock')),1500);
 assert.equal(await page.evaluate(()=>all('stockMove').filter(m=>m.purchaseId==='buy').length),1);
}));
test('Inventory stock movements use the total, reject excessive use and guard stale corrections',()=>isolated(async page=>{
 await seedStock(page);await page.evaluate(()=>editStockMove('stock','out'));
 await page.locator('.overlay [name=amount]').fill('600');await page.locator('.overlay [data-s]').click();
 await page.getByText('Die Menge ist größer als der Gesamtbestand',{exact:true}).waitFor();
 await page.locator('.overlay [name=amount]').fill('100');await saveSheet(page);assert.equal(await page.evaluate(()=>stockBalance('stock')),400);
 await page.evaluate(()=>editStockMove('stock','in'));await page.locator('.overlay [name=amount]').fill('50');await saveSheet(page);
 assert.equal(await page.evaluate(()=>stockBalance('stock')),450);
 await page.evaluate(()=>editStockMove('stock','correction'));
 await page.evaluate(()=>putFormItems([{id:'other-device',type:'stockMove',productId:'stock',amount:-20,place:'Schrank',created:new Date().toISOString()}]));
 await page.locator('.overlay [name=amount]').fill('300');await page.locator('.overlay [data-s]').click();await page.getByText('Der Bestand wurde inzwischen geändert. Bitte neu öffnen',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>stockBalance('stock')),430);
 await page.locator('.overlay [data-x]').click();await page.evaluate(()=>editStockProduct('stock'));assert.ok(await page.locator('.overlay [name=unit]').isEditable());
}));
test('Inventory receipt transaction failure keeps purchase and form intact for retry',()=>isolated(async page=>{
 await seedStock(page);await page.evaluate(()=>{window.originalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('items')&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;};receivePurchase('buy')});
 await page.locator('.overlay [data-s]').click();
 await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();
 assert.equal(await page.locator('.overlay [name=productName]').inputValue(),'Enzyme');assert.equal(await page.evaluate(()=>stockReceipt('buy')),undefined);assert.equal(await page.evaluate(()=>stockProducts().length),1);
 await page.evaluate(()=>{idb.transaction=originalTransaction});await saveSheet(page);
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>stockBalance('product:buy')),1);
}));
test('Inventory archive and stale article edits preserve newer list changes',()=>isolated(async page=>{
 await page.evaluate(()=>go({v:'inventory'}));await page.evaluate(()=>editBuyItem());await page.locator('.overlay [name=name]').fill('Klebeband');await saveSheet(page);
 const id=await page.evaluate(()=>buyItems()[0].id);await page.evaluate(id=>editBuyItem(id),id);
 await page.evaluate(id=>putFormItems([{...get(id),name:'Neuer Name vom anderen Gerät'}]),id);
 await page.locator('.overlay [name=name]').fill('Alter Stand');await page.locator('.overlay [data-s]').click();await page.getByText('Dieser Artikel wurde inzwischen geändert. Bitte neu öffnen',{exact:true}).waitFor();
 await page.locator('.overlay [data-x]').click();await page.evaluate(id=>archiveBuy(id,true),id);assert.ok(await page.evaluate(id=>get(id).archived,id));
 await page.evaluate(id=>archiveBuy(id,false),id);assert.equal(await page.locator('[data-buy-id]').count(),1);
 assert.equal(await page.evaluate(id=>get(id).name,id),'Neuer Name vom anderen Gerät');
}));
test('Inventory mobile/dark layouts, search and additive cloud records',()=>isolated(async page=>{
 await seedStock(page);
 await page.evaluate(async()=>{for(const id of ['device-a','device-b'])await applyRow({id,data:{id,type:'stockMove',productId:'stock',amount:-10,place:'Schrank',created:new Date().toISOString(),updated:Date.now()},type:'stockMove',deleted:false});});
 assert.equal(await page.evaluate(()=>stockBalance('stock')),480);
 for(const width of [390,1280])for(const theme of ['light','dark'])for(const tab of ['stock','shopping']){
  await page.setViewportSize({width,height:844});await page.evaluate(({theme,tab})=>{setTheme(theme);go({v:'inventory',tab})},{theme,tab});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await page.evaluate(()=>inventoryTab('stock'));await page.locator('[data-inventory-search]').fill('Enzyme');assert.equal(await page.locator('[data-product-id]').count(),1);
 await page.locator('[data-inventory-search]').fill('Nichts');assert.equal(await page.locator('[data-product-id]').count(),0);
}));
test('Lager 13.12: Mindestbestand schlägt Nachkaufen vor, verknüpft den Einkauf und erinnert nur einmal',()=>isolated(async page=>{
 await seedStock(page);await page.evaluate(()=>editStockProduct('stock'));
 await page.locator('.overlay [name=minStock]').fill('-1');await page.locator('.overlay [data-s]').click();await page.getByText('Bitte einen Mindestbestand ab 0 eintragen oder das Feld leer lassen',{exact:true}).waitFor();
 await page.locator('.overlay [name=minStock]').fill('600');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[get('stock').minStock,stockReorder().map(p=>p.id)]),[600,['stock']]);
 assert.ok(await page.locator('[data-product-id=stock] [data-stock-min]').isVisible());
 await page.evaluate(()=>tab('today'));assert.equal(await page.locator('.page-header [data-stock-reminder]').count(),1);
 await page.locator('[data-stock-reminder] .grow1').click();assert.deepEqual(await page.evaluate(()=>[R.v,R.tab,R.lowOnly]),['inventory','stock',true]);
 await page.locator('[data-reorder]').click();
 assert.deepEqual(await page.evaluate(()=>['name','quantity','unit'].map(n=>document.querySelector('.overlay [name='+n+']').value)),['Enzyme','1800','ml'],'Dreifacher Mindestbestand');
 await saveSheet(page);
 const buy=await page.evaluate(()=>openBuyItems()[0]);assert.equal(buy.productId,'stock');
 assert.equal(await page.evaluate(()=>stockReorder().length),0);assert.ok(await page.locator('[data-stock-listed]').isVisible());assert.equal(await page.locator('[data-reorder]').count(),0);
 await page.evaluate(()=>tab('today'));assert.equal(await page.locator('[data-stock-reminder]').count(),0);
 await page.evaluate(id=>putFormItems([{...get(id),bought:true}]),buy.id);await page.evaluate(id=>receivePurchase(id),buy.id);
 assert.equal(await page.locator('.overlay [name=product]').inputValue(),'stock');await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>editStockProduct('stock'));await page.locator('.overlay [name=minStock]').fill('');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[get('stock').minStock,stockLow(get('stock'))]),[null,false]);
 await page.evaluate(()=>{editStockProduct('stock')});await page.locator('.overlay [name=minStock]').fill('0');await saveSheet(page);assert.equal(await page.evaluate(()=>stockLow(get('stock'))),false,'Mindestbestand 0 meldet erst bei leerem Lager');
}));
test('Lager 13.12: Bestellliste nach Shop gruppiert und als Text teilbar',()=>isolated(async page=>{
 await page.evaluate(async()=>{const t=Date.now();await putFormItems([{id:'s1',type:'shopping',name:'Coco',quantity:2,unit:'Säcke',shop:'Baumarkt',note:'Je 50 L',created:new Date(t-3000).toISOString()},{id:'s2',type:'shopping',name:'Enzyme',quantity:1,unit:'Flaschen',shop:'Growshop',created:new Date(t-2000).toISOString()},{id:'s3',type:'shopping',name:'Klebeband',quantity:1,unit:'Stück',created:new Date(t-1000).toISOString()},{id:'s4',type:'shopping',name:'Töpfe',quantity:5,unit:'Stück',shop:' baumarkt ',created:new Date(t).toISOString()}]);
  Object.defineProperty(navigator,'share',{configurable:true,value:async d=>{window.shared=d}});go({v:'inventory'})});
 assert.deepEqual(await page.locator('[data-shop-group] .inventory-shop-head b').allTextContents(),['baumarkt · 2','Growshop · 1','Ohne Shop · 1']);
 await page.locator('[data-share-list]').click();const text=await page.evaluate(()=>window.shared.text);
 assert.ok(text.startsWith('Bestellliste · '));assert.ok(text.includes('baumarkt\n• Töpfe · 5 Stück\n• Coco · 2 Säcke · Je 50 L'));assert.ok(text.includes('Ohne Shop\n• Klebeband · 1 Stück'));
 await page.locator('[data-shop-group=growshop] [data-share-shop]').click();assert.ok(!(await page.evaluate(()=>window.shared.text)).includes('Coco'));
 await page.evaluate(()=>{Object.defineProperty(navigator,'share',{configurable:true,value:undefined});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('blockiert'))}});});
 await page.locator('[data-share-list]').click();assert.ok((await page.locator('.overlay [data-share-text]').inputValue()).includes('Growshop\n• Enzyme · 1 Flasche'));await page.locator('.overlay [data-x]').click();
 await page.evaluate(async()=>{for(const id of ['s1','s2','s4'])await putFormItems([{...get(id),bought:true}]);render()});assert.equal(await page.locator('[data-shop-group]').count(),0,'Ohne Shopangaben keine Gruppenköpfe');
 for(const width of [390,1280])for(const theme of ['light','dark']){await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);go({v:'inventory'})},theme);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
}));
test('Filter 13.12: Granulat-Vorwarnung bei 2/3 Runs und optionale Abbuchung der eingetragenen Menge',()=>isolated(async page=>{
 await page.evaluate(()=>editFilterService('b','adjust'));await page.locator('.overlay [name=runs]').fill('2');await saveSheet(page);
 await page.evaluate(()=>tab('today'));assert.equal(await page.locator('.page-header [data-filter-soon=b]').count(),1);assert.equal(await page.locator('[data-filter-env=b]').count(),0);
 assert.match(await page.locator('[data-filter-soon=b]').textContent(),/Aktivkohle-Granulat besorgen/);
 await page.evaluate(()=>putFormItems([{id:'spare',type:'stockProduct',name:'Aktivkohle-Granulat',unit:'kg',category:'Zubehör'},{id:'spare-in',type:'stockMove',productId:'spare',amount:5,place:'Regal',reason:'in',created:new Date().toISOString()},{id:'tape',type:'stockProduct',name:'Klebeband',unit:'Stück'},{id:'tape-in',type:'stockMove',productId:'tape',amount:1,place:'',reason:'in',created:new Date().toISOString()}]));
 await page.evaluate(()=>render());assert.equal(await page.locator('[data-filter-soon]').count(),0,'Granulat im Lager: keine Vorwarnung');
 await page.evaluate(()=>go({v:'env',id:'b',tab:'equip'}));assert.match(await page.locator('[data-filter-spare]').textContent(),/Granulat im Lager: Aktivkohle-Granulat · 5 kg/);
 assert.ok(await page.getByRole('button',{name:'Granulat gewechselt',exact:true}).isVisible());
 await page.evaluate(()=>editFilterService('b','replace'));
 assert.equal(await page.locator('.overlay [name=spare]').inputValue(),JSON.stringify(['spare','']));assert.match(await page.locator('.overlay [data-spare-amount]').textContent(),/Verbrauchte Menge \(kg\)/);
 await page.locator('.overlay [data-s]').click();await page.getByText('Bitte die verbrauchte Granulatmenge eintragen oder „Nicht abbuchen“ wählen',{exact:true}).waitFor();
 await page.locator('.overlay [name=spareAmount]').fill('6');await page.locator('.overlay [data-s]').click();await page.getByText('So viel ist nicht mehr vorrätig. Bitte Menge oder Gesamtbestand prüfen',{exact:true}).waitFor();
 await page.locator('.overlay [name=spareAmount]').fill('1.5');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[filterState('b').count,stockBalance('spare'),all('stockMove').filter(m=>m.filterServiceId).length]),[0,3.5,1]);
 await page.evaluate(()=>editFilterService('b','replace'));assert.equal(await page.locator('.overlay [name=spareAmount]').inputValue(),'1.5','Letzte Menge dieses Zelts vorbelegt');
 await page.locator('.overlay [name=spare]').selectOption('');assert.ok(!(await page.locator('.overlay [data-spare-amount]').isVisible()));await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[stockBalance('spare'),all('filterService').length]),[3.5,3]);
 await page.evaluate(()=>editFilterService('b','replace'));
 await page.evaluate(()=>putFormItems([{id:'other-device',type:'stockMove',productId:'spare',amount:-3,place:'Regal',reason:'out',created:new Date().toISOString()}]));
 await page.locator('.overlay [data-s]').click();await page.getByText('So viel ist nicht mehr vorrätig. Bitte Menge oder Gesamtbestand prüfen',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>[stockBalance('spare'),all('filterService').length]),[0.5,3]);await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>putFormItems([{id:'empty',type:'stockMove',productId:'spare',amount:-0.5,place:'Regal',reason:'out',created:new Date().toISOString()}]));
 await page.evaluate(()=>editFilterService('b','adjust'));await page.locator('.overlay [name=runs]').fill('2');await saveSheet(page);
 await page.evaluate(()=>tab('today'));assert.equal(await page.locator('[data-filter-soon=b]').count(),1);
 await page.locator('[data-filter-soon=b] .grow1').click();assert.deepEqual(await page.evaluate(()=>['name','unit'].map(n=>document.querySelector('.overlay [name='+n+']').value)),['Aktivkohle-Granulat','kg']);await saveSheet(page);
 assert.equal(await page.locator('[data-filter-soon]').count(),0,'Granulat auf der Bestellliste: keine Vorwarnung');
}));
test('Filter runs: third complete run reminds only its tent and confirmed change resets',()=>isolated(async page=>{
 await page.evaluate(()=>editFilterService('b','adjust'));await page.locator('.overlay [name=runs]').fill('2');await saveSheet(page);
 await page.evaluate(async()=>{for(const id of ['flower-one','flower-two'])await putFormItems([{id,type:'plant',name:id,envId:'b',phases:{flower:addDays(ymd(),-30)}}]);await putFormItems([{id:'young',type:'plant',name:'Bleibt vegetativ',envId:'b',phases:{veg:ymd()}}]);stageFlow('drying',{plantIds:['flower-one']});});
 await saveSheet(page);assert.equal(await page.evaluate(()=>filterState('b').count),2);assert.equal(await page.evaluate(()=>all('tentRun').length),0);
 await page.evaluate(()=>stageFlow('drying',{plantIds:['flower-two']}));await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[filterState('b').count,filterState('a').count,get('young').envId,all('tentRun').length]),[3,0,'b',1]);
 await page.evaluate(()=>tab('today'));assert.equal(await page.locator('[data-filter-env=b]').count(),1);
 await page.locator('[data-filter-env=b]').getByRole('button',{name:'Granulatwechsel erfassen'}).click();await page.locator('.overlay [data-x]').click();assert.ok(await page.evaluate(()=>filterState('b').due));
 await page.evaluate(()=>editFilterService('b','replace'));await saveSheet(page);assert.equal(await page.evaluate(()=>filterState('b').count),0);
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>filterDueTents().length),0);
 await page.evaluate(async()=>{await putFormItems([{id:'next-run',type:'plant',name:'Nächster Run',envId:'b',phases:{flower:addDays(ymd(),-20)}}]);stageFlow('drying',{plantIds:['next-run']});});await saveSheet(page);
 assert.equal(await page.evaluate(()=>filterState('b').count),1);
 await page.evaluate(()=>stageFlow('curing',{plantIds:['flower-one','flower-two','next-run']}));await saveSheet(page);assert.equal(await page.evaluate(()=>filterState('b').count),1);assert.equal(await page.evaluate(()=>filterState('dry').count),0);
}));
test('Filter runs: no completion while staying in tent, nursery excluded and multi-tent harvest scoped',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'flower',type:'plant',name:'F',envId:'a',phases:{flower:ymd()}}]);stageFlow('drying',{plantIds:['flower']});});await page.locator('.overlay [name=to]').selectOption('');await saveSheet(page);assert.equal(await page.evaluate(()=>all('tentRun').length),0);
 await page.evaluate(async()=>{await putFormItems([{id:'nursery',type:'env',kind:'nursery',name:'Anzuchtzelt'},...['a','b','nursery'].map(envId=>({id:'f-'+envId,type:'plant',name:envId,envId,phases:{flower:ymd()}}))]);stageFlow('drying',{plantIds:['f-a','f-b','f-nursery']});});await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>all('tentRun').map(r=>r.envId).sort()),['a','b']);
 const logId=await page.evaluate(()=>all('tentRun')[0].logId);await page.evaluate(id=>editLog(get(id)),logId);await page.locator('.overlay [name=note]').fill('Notiz zur Ernte');await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('tentRun').length),2);
}));
test('Filter runs: failed harvest save writes neither completion nor plants; counter rejects invalid values',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'flower',type:'plant',name:'F',envId:'b',phases:{flower:ymd()}}]);window.originalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;};stageFlow('drying',{plantIds:['flower']});});
 await page.locator('.overlay [data-s]').click();await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();assert.deepEqual(await page.evaluate(()=>[get('flower').envId,all('tentRun').length]),['b',0]);
 await page.evaluate(()=>{idb.transaction=originalTransaction});await saveSheet(page);assert.equal(await page.evaluate(()=>filterState('b').count),1);
 await page.evaluate(()=>editFilterService('b','adjust'));await page.locator('.overlay [name=runs]').fill('1.5');await page.locator('.overlay [data-s]').click();await page.getByText('Bitte eine ganze Run-Anzahl ab 0 eintragen',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>all('filterService').length),0);
}));
test('Filter runs: offline devices share the same run number and log deletion retains maintenance history',async()=>{
 let first;
 for(let device=0;device<2;device++)await isolated(async page=>{
  await page.evaluate(async()=>{await putFormItems([{id:'bloom',type:'plant',name:'Blüte',envId:'b',phases:{flower:ymd()}}]);stageFlow('drying',{plantIds:['bloom']});});await saveSheet(page);
  const run=await page.evaluate(()=>all('tentRun')[0]);assert.equal(run.sequence,1);
  if(!first){first=run;return}assert.equal(run.id,first.id);
  await page.evaluate(async first=>{await unqueue(outbox.get('i:'+first.id));await applyRow({id:first.id,type:'tentRun',data:{...first,updated:Date.now()+1000},deleted:false});},first);
  assert.equal(await page.evaluate(()=>filterState('b').count),1);
  await page.evaluate(async()=>{for(const r of all('tentRun'))if(get(r.logId))await del(r.logId)});
  assert.equal(await page.evaluate(()=>filterState('b').count),1);
 });
});
test('Growroom: suggestions create only on save; todos complete and reopen without tent logs',()=>isolated(async page=>{
 await page.evaluate(()=>tab('more'));await page.locator('[data-room-link]').click();assert.equal(await page.evaluate(()=>roomTodos().length),0);
 await page.getByRole('button',{name:'Belüftung montieren',exact:true}).click();assert.equal(await page.locator('.overlay [name=title]').inputValue(),'Belüftung montieren');await page.locator('.overlay [data-x]').click();assert.equal(await page.evaluate(()=>roomTodos().length),0);
 await page.getByRole('button',{name:'Sortieren',exact:true}).click();await page.locator('.overlay [name=note]').fill('Kisten und Werkzeug sortieren');await saveSheet(page);
 const todo=await page.evaluate(()=>roomTodos()[0]);assert.equal(todo.category,'Ordnung');assert.equal(todo.due,null);assert.equal(todo.envId,undefined);
 const before=await page.evaluate(()=>all('log').length);await page.locator('[data-room-id] .chk').click();await page.waitForFunction(()=>roomTodos()[0].done);assert.equal(await page.locator('[data-room-id]').count(),0);
 await page.getByRole('button',{name:'Erledigt · 1',exact:true}).click();await page.locator('[data-room-id] .chk').click();await page.waitForFunction(()=>!roomTodos()[0].done);
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>roomTodos()[0].done),false);assert.equal(await page.evaluate(()=>all('log').length),before);
}));
test('Growroom: due todos appear in Today/calendar; undated and later tasks stay in the room list',()=>isolated(async page=>{
 await page.evaluate(async()=>{for(const [id,due]of [['overdue',addDays(ymd(),-1)],['today',ymd()],['soon',addDays(ymd(),2)],['later',addDays(ymd(),8)],['undated',null]])await putFormItems([{id:'room-'+id,type:'roomTodo',title:'Raum '+id,due,done:false,archived:false,category:'Reinigung'}]);tab('today')});
 assert.deepEqual((await page.locator('.page-header [data-room-id]').evaluateAll(ns=>ns.map(n=>n.dataset.roomId))).sort(),['room-overdue','room-soon','room-today']);
 assert.equal(await page.locator('.header-fact strong').first().innerText(),'2');
 await page.evaluate(()=>go({v:'plant',id:'plant',tab:'log'}));assert.equal(await page.locator('[data-room-id]').count(),0);
 await page.evaluate(()=>go({v:'cal',sel:ymd(),month:ymd().slice(0,7)}));assert.equal(await page.locator('[data-room-id=room-today]').count(),1);
 await page.locator('[data-room-id=room-today] .room-todo-title').click();assert.equal(await page.locator('.overlay [name=title]').inputValue(),'Raum today');await page.locator('.overlay [name=note]').fill('Montage planen');await saveSheet(page);
 assert.equal(await page.evaluate(()=>get('room-today').note),'Montage planen');
}));
test('Growroom: failed saves and duplicate clicks preserve a single task',()=>isolated(async page=>{
 await page.evaluate(()=>{go({v:'roomTodos'});window.originalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;};editRoomTodo()});
 await page.locator('.overlay [name=title]').fill('Growraum reinigen');await page.locator('.overlay [data-s]').click();await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>roomTodos().length),0);assert.equal(await page.locator('.overlay [name=title]').inputValue(),'Growraum reinigen');
 await page.evaluate(()=>{idb.transaction=originalTransaction;window.originalPut=putFormItems;putFormItems=async records=>{await new Promise(r=>window.finishRoomSave=r);return originalPut(records)}});
 await page.locator('.overlay [data-s]').click();await page.waitForFunction(()=>!!window.finishRoomSave);await page.evaluate(()=>document.querySelector('.overlay [data-s]').click());await page.evaluate(()=>{finishRoomSave();putFormItems=originalPut});await page.locator('.overlay').waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>roomTodos().length),1);
 await page.evaluate(()=>{idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;}});
 await page.locator('[data-room-id] .chk').click();await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>roomTodos()[0].done),false);
}));
test('Growroom: stale edits and reversible archives preserve newer task information',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'room',type:'roomTodo',title:'Belüftung prüfen',due:ymd(),done:false,archived:false}]);go({v:'roomTodos'});editRoomTodo('room')});
 await page.evaluate(()=>putFormItems([{...get('room'),note:'Anderes Gerät'}]));await page.locator('.overlay [name=title]').fill('Alter Stand');await page.locator('.overlay [data-s]').click();await page.getByText('Diese Aufgabe wurde inzwischen geändert. Bitte neu öffnen',{exact:true}).waitFor();await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>editRoomTodo('room'));await page.getByRole('button',{name:'Ins Archiv legen',exact:true}).click();await page.locator('.overlay').waitFor({state:'hidden'});await page.evaluate(()=>tab('today'));assert.equal(await page.locator('[data-room-id]').count(),0);
 await page.evaluate(()=>go({v:'roomTodos',todoFilter:'archive'}));await page.getByRole('button',{name:'Aus Archiv holen',exact:true}).click();await page.waitForFunction(()=>!get('room').archived);assert.equal(await page.evaluate(()=>get('room').archived),false);assert.equal(await page.evaluate(()=>get('room').note),'Anderes Gerät');
}));
test('Growroom: backup, cloud rows and completed status retain independent room records',()=>isolated(async page=>{
 await page.evaluate(()=>putFormItems([{id:'room',type:'roomTodo',title:'Sortieren',note:'Werkzeug',done:true,doneAt:new Date().toISOString(),archived:false}]));
 const download=page.waitForEvent('download');await page.evaluate(()=>exportData());const data=JSON.parse(fs.readFileSync(await(await download).path(),'utf8'));assert.ok(data.items.some(x=>x.type==='roomTodo'&&x.done));
 await page.evaluate(async json=>{await clearLocal();window.importPromise=importData(new File([json],'backup.json',{type:'application/json'}));},JSON.stringify(data));await page.locator('.dlgbg [data-k=ok]').click();await page.evaluate(()=>window.importPromise);assert.equal(await page.evaluate(()=>get('room').done),true);
 await page.evaluate(()=>applyRow({id:'another-room',type:'roomTodo',data:{id:'another-room',type:'roomTodo',title:'Abluft montieren',done:false,updated:Date.now()},deleted:false}));assert.equal(await page.evaluate(()=>roomTodos().length),2);
}));
test('Growroom 1.0.65: suggestions follow flower target, equipment, room climate and own rhythm',()=>isolated(async page=>{
 const keys=()=>page.evaluate(()=>roomHints().map(h=>h.key));
 await page.evaluate(()=>go({v:'roomTodos'}));assert.deepEqual(await keys(),[]);assert.equal(await page.locator('.room-hints').count(),0);
 await page.evaluate(async()=>{const T=ymd(),done=(id,title,back,extra={})=>({id,type:'roomLog',title,category:'Ordnung',date:addDays(T,-back)+'T10:00',...extra});
  await putFormItems([{id:'bloom',type:'plant',name:'Blüte',envId:'b',flowerDays:60,phases:{flower:addDays(T,-52)}},{id:'hang',type:'plant',name:'Hängt',envId:'dry',phases:{drying:addDays(T,-3)}},
   {id:'pen',type:'roomEquipment',category:'meter',name:'pH-Stift'},{id:'old-cal',...done('old-cal','pH-Stift kalibriert',31)},
   {id:'rc1',type:'roomClimate',date:addDays(T,-1)+'T10:00',temp:24,rh:63},{id:'rc2',type:'roomClimate',date:addDays(T,-2)+'T10:00',temp:24,rh:61},
   done('t1','Aufräumen',40),done('t2','aufräumen ',30),done('t3','Aufräumen',20),done('x1','Sortieren',30),done('x2','Sortieren',20),done('y','Aufräumen',1,{cancelled:true})]);render()});
 assert.deepEqual(await keys(),['harvest:b:'+await page.evaluate(()=>addDays(ymd(),-52)),'climate','equipment:meter','rhythm:aufräumen']);
 assert.equal(await page.locator('.room-hint:visible').count(),2);await page.locator('.room-hints summary').click();const text=await page.locator('.room-hints').innerText();assert.match(text,/Zelt B: Blüteziel ca\..*Im Trockenzelt hängt noch 1 Pflanze/);assert.match(text,/zuletzt 63 % Luftfeuchte/);assert.match(text,/Zuletzt vor 31 Tagen, Richtwert etwa alle 30 Tage/);
 assert.match(await page.locator('[data-room-hint="rhythm:aufräumen"]').innerText(),/Zuletzt vor 20 Tagen, bei dir sonst etwa alle 10 Tage/);
 assert.equal(await page.evaluate(()=>roomTodos().length),0,'Vorschläge legen nichts an');
 await page.evaluate(()=>putFormItems([{id:'clean',type:'task',title:CLEAN_TITLE,act:'clean',envId:'dry',done:false}]));assert.ok(!(await keys())[0].startsWith('harvest'),'offene Zeltreinigung nicht doppelt vorschlagen');
}));
test('Growroom 1.0.65: suggestions become a todo, a log entry or stay hidden',()=>isolated(async page=>{
 const keys=()=>page.evaluate(()=>roomHints().map(h=>h.key)),hint=key=>page.locator(`[data-room-hint="${key}"]`);
 await page.evaluate(async()=>{await putFormItems([...['meter','airPurifier','dehum'].map(c=>({id:'eq-'+c,type:'roomEquipment',category:c,name:c}))]);go({v:'roomTodos'})});
 assert.deepEqual(await keys(),['equipment:meter','equipment:airPurifier','equipment:dehum']);
 await hint('equipment:meter').locator('[data-hint-plan]').click();assert.equal(await page.locator('.overlay [name=due]').inputValue(),await page.evaluate(()=>ymd()));await page.locator('.overlay [data-x]').click();assert.equal((await keys()).length,3);
 await hint('equipment:meter').locator('[data-hint-plan]').click();await page.locator('.overlay [name=title]').fill('Stifte prüfen');await saveSheet(page);assert.deepEqual(await keys(),['equipment:airPurifier','equipment:dehum']);
 await page.locator('[data-room-id] .chk').click();await page.waitForFunction(()=>roomTodos()[0].done);assert.deepEqual(await keys(),['equipment:airPurifier','equipment:dehum'],'erledigt zählt trotz geändertem Titel');
 await hint('equipment:airPurifier').locator('[data-hint-done]').click();assert.equal(await page.locator('.overlay [name=title]').inputValue(),'Raumluftfilter reinigen');assert.equal(await page.locator('.room-log-actions').count(),0);
 await page.getByRole('button',{name:'Vor 3 Tagen',exact:true}).click();await saveSheet(page);assert.deepEqual(await keys(),['equipment:dehum']);
 assert.equal(await page.evaluate(()=>all('roomLog').find(l=>l.source==='manual').date.slice(0,10)===addDays(ymd(),-3)),true);
 await hint('equipment:dehum').locator('[data-hint-hide]').click();await page.locator('[data-hints-restore]').waitFor();assert.deepEqual(await keys(),[]);
 await page.reload();await page.locator('.tabbar').waitFor();assert.deepEqual(await keys(),[]);await page.evaluate(()=>go({v:'roomTodos'}));
 await page.locator('[data-hints-restore]').click();await hint('equipment:dehum').waitFor();
}));
test('Growroom 1.0.65: past and frequent actions can be logged with a few taps',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([1,2].map(n=>({id:'w'+n,type:'roomLog',title:'Boden <b>wischen</b>',category:'Reinigung',date:addDays(ymd(),-n)+'T09:00'})));go({v:'roomTodos'})});
 await page.locator('[data-room-log-add]').click();await page.locator('.room-log-actions .chip',{hasText:'Messgeräte kalibrieren'}).click();assert.equal(await page.locator('.overlay [name=category]').inputValue(),'Messgeräte');const first=page.locator('.room-log-actions .chip').first();assert.match(await first.innerText(),/Boden <b>wischen<\/b>/);await first.click();
 assert.equal(await page.locator('.overlay [name=category]').inputValue(),'Reinigung');await page.getByRole('button',{name:'Vor 1 Woche',exact:true}).click();await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('roomLog').filter(l=>l.title==='Boden <b>wischen</b>'&&l.date.slice(0,10)===addDays(ymd(),-7)).length),1);assert.equal(await page.evaluate(()=>roomTodos().length),0);
 await page.evaluate(()=>editRoomLog('w1'));assert.equal(await page.locator('.room-log-days,.room-log-actions').count(),0);await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>putFormItems(['meter','airPurifier','dehum'].map(c=>({id:'eq-'+c,type:'roomEquipment',category:c,name:c}))));
 for(const width of [320,390,1280])for(const theme of ['light','dark']){await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);go({v:'roomTodos'})},theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.room-hint-actions .btn')].every(b=>b.scrollWidth<=b.clientWidth+1&&b.offsetHeight>=44)),`${width} ${theme}`)}
}));
test('Growroom 13.12: Gruppen, Bereichsfilter, kompakte Heute-Zeile und Material auf die Bestellliste',()=>isolated(async page=>{
 await page.evaluate(async()=>{const T=[['r-late','Abluft montieren','Montage',addDays(ymd(),-2),'Lange Notiz','Schlauch 125 mm\nSchellen'],['r-today','Aufräumen','Ordnung',ymd(),'',''],['r-week','Wanne putzen','Reinigung',addDays(ymd(),5),'',''],['r-later','Regal montieren','Montage',addDays(ymd(),20),'',''],['r-none','Kabel sortieren','Ordnung',null,'','']];
  await putFormItems(T.map(([id,title,category,due,note,material])=>({id,type:'roomTodo',title,category,due,note,material,priority:'normal',done:false,archived:false,created:new Date().toISOString()})));go({v:'roomTodos'})});
 assert.deepEqual(await page.locator('[data-room-group] > .h2').allTextContents(),['Überfällig & heute · 2','Nächste 7 Tage · 1','Später · 1','Ohne Datum · 1']);
 assert.ok(!(await page.locator('[data-room-id=r-today] .room-todo-title span').textContent()).includes('Growraum'),'Liste ohne doppeltes Growraum');
 await page.locator('[data-room-cat=Montage]').click();assert.deepEqual(await page.locator('[data-room-id]').evaluateAll(ns=>ns.map(n=>n.dataset.roomId)),['r-late','r-later']);
 await page.locator('.room-cats .chip').first().click();assert.equal(await page.locator('[data-room-id]').count(),5);
 await page.evaluate(()=>tab('today'));const row=page.locator('.page-header [data-room-id=r-late]');
 assert.equal(await row.locator('.room-todo-title span').textContent(),'Growraum · Montage · Überfällig');assert.equal(await row.locator('.room-todo-note,.room-material').count(),0);
 await page.evaluate(()=>go({v:'roomTodos'}));const card=page.locator('[data-room-id=r-late]');assert.equal(await card.locator('[data-material-buy]').count(),2);
 await card.locator('.room-material-row').first().locator('[data-material-buy]').click();
 assert.deepEqual(await page.evaluate(()=>['name','note'].map(n=>document.querySelector('.overlay [name='+n+']').value)),['Schlauch 125 mm','Für: Abluft montieren']);await saveSheet(page);
 assert.equal(await page.evaluate(()=>openBuyItems()[0].roomTodoId),'r-late');assert.equal(await card.locator('[data-material-listed]').count(),1);assert.equal(await card.locator('[data-material-buy]').count(),1);
 await page.evaluate(()=>editRoomTodo('r-week'));await page.locator('.overlay [name=material]').fill('  Schwamm \n\n Eimer ');await saveSheet(page);assert.equal(await page.evaluate(()=>get('r-week').material),'Schwamm\nEimer');
 await page.getByRole('button',{name:'Erledigt · 0',exact:true}).click();assert.equal(await page.locator('.room-cats').count(),0);
 for(const width of [390,1280])for(const theme of ['light','dark'])for(const route of [{v:'roomTodos'},{v:'today'}]){await page.setViewportSize({width,height:844});await page.evaluate(({theme,route})=>{setTheme(theme);go(route)},{theme,route});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
}));
test('Growroom: independent of tents and readable on mobile/dark layouts',()=>isolated(async page=>{
 await page.evaluate(async()=>{await clearLocal();await putFormItems([{id:'room',type:'roomTodo',title:'Belüftung montieren',note:'Lange Notiz '.repeat(20)+'🌱',category:'Montage',priority:'high',due:ymd(),done:false,archived:false}]);tab('today')});
 assert.equal(await page.locator('.page-header [data-room-id]').count(),1);
 for(const width of [390,1280])for(const theme of ['light','dark'])for(const route of [{v:'roomTodos'},{v:'today'},{v:'cal',sel:await page.evaluate(()=>ymd())}]){
  await page.setViewportSize({width,height:844});await page.evaluate(({theme,route})=>{setTheme(theme);go(route)},{theme,route});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.locator('[data-room-id] .room-todo-note img').count(),0);
 }
}));

test('Product symbols: names, manual overrides and safe expandable fallback',()=>isolated(async page=>{
 const names=['Gelbtafeln','Blautafeln','Gelbtafeln & Blautafeln','Plagron Coco 50 L','Dünger','CANNAZYM','PowerZyme','Destilliertes Wasser','pH Down','pH-Minus','pH Senker','pH-','Neues Produkt'];
 assert.deepEqual(await page.evaluate(names=>names.map(n=>productSymbolKey(n)),names),['yellowTrap','blueTrap','pestTraps','cocoBag','feed','enzyme','enzyme','distilledWater','phDown','phDown','phDown','phDown','note']);
 assert.equal(await page.evaluate(()=>productSymbolKey({name:'Gelbtafeln',iconKey:'blueTrap'})),'blueTrap');
 assert.equal(await page.evaluate(()=>productSymbolKey({name:'Gelbtafeln',iconKey:'../../bad'})),'yellowTrap');
 await page.evaluate(async()=>{await putFormItems([{id:'special',type:'stockProduct',name:'Eigener Zusatz',category:'Zusätze',unit:'ml',iconKey:'enzyme'}]);});
 assert.equal(await page.evaluate(()=>productSymbolKey({name:'Eigener Zusatz'})),'enzyme');
 assert.equal(await page.evaluate(()=>productSymbolKey({name:'Andere Bezeichnung',productId:'special'})),'enzyme');
 assert.deepEqual(await page.evaluate(()=>[PICSART_EMOJI['📋'],PICSART_EMOJI['🔧'],PICSART_EMOJI['📥']]),['plan','tools','import']);
 assert.deepEqual(await page.evaluate(()=>['Gelbtafeln','Blautafeln','Gelbtafeln & Blautafeln'].map(pestSymbolKey)),['yellowTrap','blueTrap','pestTraps']);
}));
test('Product symbols: shopping selection survives receipt, reload and reorder',()=>isolated(async page=>{
 await page.evaluate(()=>{go({v:'inventory'});editBuyItem()});
 await page.locator('.overlay [name=name]').fill('Mein neues Produkt');
 await page.locator('.overlay [name=iconKey]').selectOption('phDown');
 assert.equal(await page.locator('[data-product-preview] img').getAttribute('data-symbol'),'phDown');
 await saveSheet(page);
 const id=await page.evaluate(()=>buyItems()[0].id);assert.equal(await page.evaluate(id=>get(id).iconKey,id),'phDown');
 await page.locator('[data-buy-check]').click();await page.locator('.inventory-group').first().locator('summary').click();await page.locator('[data-receive]').waitFor();await page.locator('[data-receive]').click();await saveSheet(page);
 const pid=await page.evaluate(id=>stockReceipt(id).productId,id);assert.equal(await page.evaluate(id=>get(id).iconKey,pid),'phDown');
 await page.reload();await page.locator('.tabbar').waitFor();
 await page.evaluate(id=>{go({v:'inventory',tab:'stock'});reorderStock(id)},pid);
 assert.equal(await page.locator('.overlay [name=iconKey]').inputValue(),'phDown');await page.locator('.overlay [data-x]').click();
 await page.evaluate(id=>editStockProduct(id),pid);await page.locator('.overlay [name=iconKey]').selectOption('distilledWater');await saveSheet(page);
 assert.equal(await page.locator(`[data-product-id="${pid}"] .inventory-title b img`).getAttribute('data-symbol'),'distilledWater');
 assert.equal(await page.evaluate(id=>stockBalance(id),pid),1);
 assert.equal(await page.evaluate(id=>get(id).iconKey,pid),'distilledWater');
 assert.equal(await page.evaluate(id=>all('stockProduct').find(x=>x.id===id).iconKey,pid),'distilledWater');
}));
test('Product symbols: nutrient picker preserves amounts and works across small and dark layouts',()=>isolated(async page=>{
 await page.evaluate(()=>editLog({envId:'a',plantIds:['plant'],acts:['feed']}));
 const row=page.locator('#nrows .nrow').first();await row.locator('[name=nname]').fill('Unbekannter Zusatz');await row.locator('[name=ndose]').fill('0');
 await row.locator('[data-nsymbol]').click();await page.locator('[data-symbol-choice=phDown]').click();
 assert.equal(await row.locator('[data-nsymbol] img').getAttribute('data-symbol'),'phDown');
 await row.locator('[data-nsymbol]').click();await page.locator('.overlay').last().locator('[data-x]').click();
 assert.deepEqual(await page.evaluate(()=>readRows(document.querySelector('.overlay'))),[{name:'Unbekannter Zusatz',dose:0,unit:'ml/L',iconKey:'phDown'}]);
 for(const width of [320,390,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:844});await page.evaluate(t=>{document.documentElement.dataset.theme=t},theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No page overflow');
  const a=await row.locator('[name=nname]').boundingBox(),b=await row.locator('[data-nsymbol]').boundingBox();assert.ok(a.width>100&&b.width>=44);
  if(width===390)await page.screenshot({path:'/tmp/product-nutrient-'+theme+'.png',fullPage:true});
 }
 await saveSheet(page);const saved=await page.evaluate(()=>all('log').find(l=>l.nutrients?.some(n=>n.name==='Unbekannter Zusatz')));
 assert.deepEqual(saved.nutrients,[{name:'Unbekannter Zusatz',dose:0,unit:'ml/L',iconKey:'phDown'}]);
 await page.evaluate(id=>editLog(get(id)),saved.id);assert.equal(await page.locator('#nrows [data-nsymbol] img').first().getAttribute('data-symbol'),'phDown');await page.locator('.overlay [data-x]').click();
 for(const route of [{v:'inventory'},{v:'inventory',tab:'stock'},{v:'inventory',tab:'places'}])for(const width of [320,390,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:844});await page.evaluate(({route,theme})=>{setTheme(theme);go(route);editBuyItem(null,{name:'Plagron Coco 50 L'})},{route,theme});
  assert.equal(await page.locator('[data-product-preview] img').getAttribute('data-symbol'),'cocoBag');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.evaluate(()=>document.getAnimations().forEach(a=>a.finish()));if(width===390&&route.tab==='stock')await page.screenshot({path:'/tmp/product-form-'+theme+'.png',fullPage:true});await page.locator('.overlay [data-x]').click();
 }
}));


async function seedPrices(page){await page.evaluate(async()=>{
 await putFormItems([
 {id:'pcoco',type:'stockProduct',name:'Plagron Coco',unit:'Säcke',category:'Substrat'},
 {id:'buy-price',type:'shopping',name:'Plagron Coco',productId:'pcoco',quantity:2,unit:'Säcke',shop:'Growshop',created:new Date().toISOString(),bought:false},
 {id:'buy-unknown',type:'shopping',name:'Unbekannt',quantity:1,unit:'Stück',shop:'Growshop',created:new Date().toISOString(),bought:false},
 {id:'price-coco',type:'productPrice',productId:'pcoco',name:'Plagron Coco',cents:1999,quantity:1,unit:'Säcke',pack:'50-L-Sack',shop:'Growshop',date:addDays(ymd(),-2),created:new Date().toISOString(),archived:false}
 ]);go({v:'inventory'})
})}
test('Prices: cents, metric units, shop and package ambiguity never invent totals',()=>isolated(async page=>{
 await seedPrices(page);
 assert.deepEqual(await page.evaluate(()=>['19,99','0','0.01','1,234','-1','1e3','1.000,00',''].map(priceCents)),[1999,0,1,null,null,null,100000,null]);
 assert.deepEqual(await page.evaluate(()=>['1.299,00','1.299','1 299,00','1,299.00','12,99 €','1.234.567,89','1..299','1.2999','12,'].map(priceCents)),[129900,129900,129900,129900,1299,123456789,null,null,null],'Tausenderpunkt und €-Zeichen werden akzeptiert, Mehrdeutiges nicht');
 assert.equal(await page.evaluate(()=>livePurchasePrice(get('buy-price')).totalCents),3998);
 assert.equal(await page.evaluate(()=>livePurchasePrice({...get('buy-price'),unit:'L'}).reason),'missing');
 await page.evaluate(async()=>{await putFormItems([
 {id:'pwater',type:'productPrice',name:'Destilliertes Wasser',cents:125,quantity:1,unit:'L',shop:'',date:ymd()},
 {id:'pcents',type:'productPrice',name:'Cents',cents:10,quantity:1,unit:'Stück',shop:'',date:ymd()},
 {id:'pfree',type:'productPrice',name:'Gratis',cents:0,quantity:1,unit:'Stück',shop:'',date:ymd()},
 {id:'pother',type:'productPrice',productId:'pcoco',name:'Coco',cents:1800,quantity:1,unit:'Säcke',pack:'50-L-Sack',shop:'Anderer Shop',date:ymd()}
 ])});
 assert.equal(await page.evaluate(()=>livePurchasePrice({name:'Destilliertes Wasser',quantity:500,unit:'ml'}).totalCents),63);
 assert.equal(await page.evaluate(()=>livePurchasePrice({name:'Cents',quantity:3,unit:'Stück'}).totalCents),30);
 assert.equal(await page.evaluate(()=>livePurchasePrice({name:'Gratis',quantity:2,unit:'Stück'}).totalCents),0);
 assert.equal(await page.evaluate(()=>livePurchasePrice({...get('buy-price'),shop:''}).reason),'choice');
 assert.equal(await page.evaluate(()=>livePurchasePrice({...get('buy-price'),shop:'Falscher Shop'}).reason),'missing');
 assert.equal(await page.evaluate(()=>livePurchasePrice({...get('buy-price'),priceId:'pwater'}).reason),'unavailable');
 await page.evaluate(async()=>{await putFormItems([{id:'psmall',type:'productPrice',productId:'pcoco',name:'Coco',cents:900,quantity:1,unit:'Säcke',pack:'25-L-Sack',shop:'Growshop',date:ymd()}])});
 assert.equal(await page.evaluate(()=>livePurchasePrice(get('buy-price')).reason),'choice');
 assert.equal(await page.evaluate(()=>livePurchasePrice({...get('buy-price'),priceId:'psmall'}).totalCents),1800);
 assert.equal(await page.evaluate(()=>livePurchasePrice({...get('buy-price'),priceId:'none'}).reason),'disabled');
 await page.evaluate(()=>editBuyItem('buy-price'));await page.locator('.overlay [name=name]').fill('Andere Ware');assert.match(await page.locator('[data-live-price]').textContent(),/Noch kein passender Preis/);await saveSheet(page);assert.equal(await page.evaluate(()=>get('buy-price').productId),undefined);
}));
test('Prices: manual form, live preview, position totals and partial shopping sums',()=>isolated(async page=>{
 await page.evaluate(()=>{go({v:'inventory',tab:'prices'});editProductPrice()});
 await page.locator('.overlay [name=name]').fill('Mein Produkt');await page.locator('.overlay [name=amount]').fill('12,50');await page.locator('.overlay [name=quantity]').fill('2');await page.locator('.overlay [name=unit]').fill('Flaschen');await page.locator('.overlay [name=pack]').fill('1-L-Flasche');await page.locator('.overlay [name=shop]').fill('Laden');await saveSheet(page);
 assert.equal(await page.evaluate(()=>priceEntries()[0].cents),1250);
 await page.evaluate(()=>editBuyItem(null,{name:'Mein Produkt',unit:'Flaschen',shop:'Laden',quantity:4}));
 assert.match(await page.locator('[data-live-price]').textContent(),/25,00/);await saveSheet(page);
 const id=await page.evaluate(()=>buyItems()[0].id);await page.evaluate(()=>go({v:'inventory'}));
 assert.match(await page.locator('[data-position-price]').textContent(),/25,00/);
 assert.match(await page.locator('.inventory>[data-price-summary] strong').textContent(),/Gesamt: 25,00/);
 await page.evaluate(async()=>{await putFormItems([{id:'missing-price',type:'shopping',name:'Ohne Preis',quantity:1,unit:'Stück',bought:false,created:new Date().toISOString()}]);render()});
 assert.match(await page.locator('.inventory>[data-price-summary]').textContent(),/Zwischensumme: 25,00/);assert.match(await page.locator('.inventory>[data-price-summary] [data-price-missing]').textContent(),/1 Position/);
 await page.evaluate(id=>editBuyItem(id),id);await page.locator('.overlay [name=quantity]').fill('6');assert.match(await page.locator('[data-live-price]').textContent(),/37,50/);await page.locator('.overlay [data-x]').click();assert.equal(await page.evaluate(id=>get(id).quantity,id),4);
}));
test('Prices: purchased snapshots and note edits retain historical prices across newer entries',()=>isolated(async page=>{
 await seedPrices(page);await page.evaluate(()=>toggleBuy('buy-price'));
 assert.equal(await page.evaluate(()=>get('buy-price').priceSnapshot.totalCents),3998);
 await page.evaluate(async()=>{await putFormItems([{id:'price-new',type:'productPrice',productId:'pcoco',name:'Plagron Coco',cents:1000,quantity:1,unit:'Säcke',pack:'50-L-Sack',shop:'Growshop',date:ymd()}]);editBuyItem('buy-price')});
 await page.locator('.overlay [name=note]').fill('Alte Rechnung');await saveSheet(page);
 assert.equal(await page.evaluate(()=>purchasePrice(get('buy-price')).totalCents),3998);
 assert.equal(await page.evaluate(()=>livePurchasePrice({...get('buy-price'),bought:false}).totalCents),2000);
 await page.evaluate(async()=>{await putFormItems([{...get('buy-price'),priceId:'price-coco'},{...get('price-coco'),archived:true}]);editBuyItem('buy-price')});assert.equal(await page.locator('.overlay [name=priceId]').inputValue(),'price-coco');assert.match(await page.locator('[data-live-price]').textContent(),/Erfasster Kaufpreis: 39,98/);await page.locator('.overlay [name=note]').fill('Archivierter Preis bleibt');await saveSheet(page);assert.equal(await page.evaluate(()=>get('buy-price').priceSnapshot.totalCents),3998);await page.evaluate(async()=>{await putFormItems([{...get('buy-price'),priceId:''}])});
 await page.evaluate(()=>{go({v:'inventory'});document.querySelector('.inventory-group').open=true});await page.locator('[data-buy-id=buy-price]').waitFor();await page.evaluate(()=>toggleBuy('buy-price'));
 assert.equal(await page.evaluate(()=>purchasePrice(get('buy-price')).totalCents),2000);
 await page.evaluate(async()=>{await putFormItems([{id:'old-purchase',type:'shopping',name:'Plagron Coco',productId:'pcoco',quantity:2,unit:'Säcke',bought:true,created:new Date().toISOString()}])});
 assert.equal(await page.evaluate(()=>purchasePrice(get('old-purchase')).reason),'historical');
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>priceEntries().length),2);
}));
test('Prices: nested price editor refreshes choices, failures and stale edits preserve data',()=>isolated(async page=>{
 await page.evaluate(()=>{go({v:'inventory'});editBuyItem(null,{name:'Neu',quantity:2,unit:'Stück'})});await page.locator('[data-edit-prices]').click();await page.locator('[data-add-price]').click();
 await page.locator('.overlay').last().locator('[name=amount]').fill('9,99');await page.locator('.overlay').last().locator('[data-s]').click();await page.waitForFunction(()=>document.querySelectorAll('.overlay').length===2);
 await page.locator('.overlay').last().locator('[data-x]').click();assert.match(await page.locator('[data-live-price]').textContent(),/19,98/);await page.locator('.overlay [data-x]').click();assert.equal(await page.evaluate(()=>buyItems().length),0);
 const id=await page.evaluate(()=>priceEntries()[0].id);
 await page.evaluate(id=>{window.originalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;};editProductPrice({},id)},id);
 await page.locator('.overlay [name=amount]').fill('8,50');await page.locator('.overlay [data-s]').click();await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();assert.equal(await page.locator('.overlay [name=amount]').inputValue(),'8,50');assert.equal(await page.evaluate(id=>get(id).cents,id),999);
 await page.evaluate(()=>{idb.transaction=originalTransaction});await saveSheet(page);assert.equal(await page.evaluate(id=>get(id).cents,id),850);
 await page.evaluate(id=>editProductPrice({},id),id);await page.evaluate(async id=>{await putFormItems([{...get(id),cents:777}])},id);await page.locator('.overlay [data-s]').click();await page.getByText('Dieser Preis wurde inzwischen geändert. Bitte neu öffnen',{exact:true}).waitFor();assert.equal(await page.evaluate(id=>get(id).cents,id),777);await page.locator('.overlay [data-x]').click();
}));
test('Prices: free purchase history joins new stock and follows renaming without changing balances',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'freebuy',type:'shopping',name:'Freies Produkt',quantity:2,unit:'Packungen',bought:true,created:new Date().toISOString()},{id:'freeprice',type:'productPrice',name:'Freies Produkt',cents:500,quantity:1,unit:'Packungen',shop:'',date:ymd()}]);receivePurchase('freebuy')});await saveSheet(page);
 assert.equal(await page.evaluate(()=>get('freeprice').productId),'product:freebuy');assert.equal(await page.evaluate(()=>stockBalance('product:freebuy')),2);
 await page.evaluate(async()=>{await putFormItems([{...get('product:freebuy'),name:'Umbenannt'}])});assert.equal(await page.evaluate(()=>pricesFor(get('product:freebuy')).length),1);
 await page.evaluate(()=>openProductPrices(get('product:freebuy')));await page.locator('[data-price-archive]').click();await page.getByRole('button',{name:'Reaktivieren',exact:true}).waitFor();assert.equal(await page.evaluate(()=>get('freeprice').archived),true);await page.locator('[data-price-archive]').click();await page.waitForFunction(()=>get('freeprice').archived===false);assert.equal(await page.evaluate(()=>get('freeprice').archived),false);await page.locator('.overlay [data-x]').click();
 assert.equal(await page.evaluate(()=>stockBalance('product:freebuy')),2);
}));
test('Prices: sharing and mobile light/dark layouts include honest totals',()=>isolated(async page=>{
 await seedPrices(page);const text=await page.evaluate(()=>shoppingText(shopGroups(openBuyItems())));assert.match(text,/39,98/);assert.match(text,/Zwischensumme/);assert.match(text,/Preise fehlen für 1/);
 for(const width of [320,390,1280])for(const theme of ['light','dark'])for(const tab of ['shopping','stock','prices']){
  await page.setViewportSize({width,height:844});await page.evaluate(({theme,tab})=>{setTheme(theme);go({v:'inventory',tab})},{theme,tab});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Fits '+width+theme+tab);
  if(width===390&&tab==='shopping')await page.screenshot({path:'/tmp/prices-shopping-'+theme+'.png',fullPage:true});
  await page.evaluate(()=>openProductPrices(get('pcoco')));await page.evaluate(()=>document.getAnimations().forEach(a=>a.finish()));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));if(width===390&&tab==='prices')await page.screenshot({path:'/tmp/prices-list-'+theme+'.png',fullPage:true});await page.locator('.overlay [data-x]').click();
 }
}));


test('Room log: completion snapshots, reopening and repeated completion stay independent of plants',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'tidy',type:'roomTodo',title:'Aufräumen',category:'Ordnung',note:'Regal sortiert',done:false,archived:false}]);go({v:'roomTodos'})});
 const plantLogs=await page.evaluate(()=>all('log').length);await page.locator('[data-room-id=tidy] .chk').click();await page.waitForFunction(()=>get('tidy').done);
 assert.equal(await page.evaluate(()=>all('roomLog').length),1);assert.equal(await page.evaluate(()=>all('roomLog')[0].title),'Aufräumen');assert.equal(await page.evaluate(()=>all('log').length),plantLogs);
 await page.evaluate(async()=>{await putFormItems([{...get('tidy'),title:'Neuer Titel'}]);R.todoFilter='done';render()});await page.locator('[data-room-id=tidy] .chk').click();await page.waitForFunction(()=>!get('tidy').done);
 assert.equal(await page.evaluate(()=>all('roomLog')[0].cancelled),true);assert.equal(await page.evaluate(()=>all('roomLog')[0].title),'Aufräumen');
 await page.evaluate(()=>{R.todoFilter='open';render()});await page.locator('[data-room-id=tidy] .chk').click();await page.waitForFunction(()=>get('tidy').done);
 assert.equal(await page.evaluate(()=>all('roomLog').length),2);assert.equal(await page.evaluate(()=>get('tidy').roomLogCycle),2);
 await page.locator('[data-room-log-link]').click();assert.equal(await page.locator('.header-title').textContent(),'Growraum-Logbuch');assert.equal(await page.locator('[data-room-log]').count(),2);assert.equal(await page.getByText('Zurückgenommen',{exact:true}).count(),1);
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>all('roomLog').length),2);
}));
test('Room log: manual entry, editing and reversible archive do not create tasks',()=>isolated(async page=>{
 await page.evaluate(()=>{go({v:'roomTodos',todoFilter:'log'});editRoomLog()});await page.locator('.overlay [name=title]').fill('Belüftung montiert');await page.locator('.overlay [name=category]').selectOption('Montage');await page.locator('.overlay [name=note]').fill('Schlauch befestigt 🌱');await saveSheet(page);
 const id=await page.evaluate(()=>all('roomLog')[0].id);assert.equal(await page.evaluate(()=>roomTodos().length),0);assert.equal(await page.locator('[data-room-log] .room-todo-note img').count(),0);
 await page.evaluate(id=>editRoomLog(id),id);await page.locator('.overlay [name=note]').fill('Montage geprüft');await saveSheet(page);assert.equal(await page.evaluate(id=>get(id).note,id),'Montage geprüft');
 await page.evaluate(id=>editRoomLog(id),id);await page.getByRole('button',{name:'Eintrag archivieren',exact:true}).click();await page.locator('.overlay').waitFor({state:'hidden'});assert.equal(await page.locator('[data-room-log]').count(),0);
 await page.locator('[data-room-log-archive]').click();assert.equal(await page.locator('[data-room-log]').count(),1);await page.evaluate(id=>editRoomLog(id),id);await page.getByRole('button',{name:'Eintrag wiederherstellen',exact:true}).click();await page.locator('.overlay').waitFor({state:'hidden'});await page.locator('[data-room-log-archive]').click();assert.equal(await page.locator('[data-room-log]').count(),1);
}));
test('Room calibration: links meters, preserves history, and works without equipment',()=>isolated(async page=>{
 await page.setViewportSize({width:320,height:760});
 await page.evaluate(async()=>{
  await putFormItems([{id:'meter',type:'roomEquipment',name:'Handmessgerät',category:'meter'}]);
  go({v:'roomTodos',todoFilter:'equipment'});
 });
 const add=page.getByRole('button',{name:'Kalibrierung eintragen',exact:true});
 const form=page.locator('.overlay');
 await add.click();
 assert.equal(await form.locator('[name=method]').inputValue(),'ph');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await form.locator('[name=method]').selectOption('both');
 await form.locator('[name=deviceId]').selectOption('meter');
 await form.locator('[name=date]').fill('2026-12-01T10:15');
 await form.locator('[name=reference]').fill('Zwei Referenzlösungen');
 await form.locator('[name=note]').fill('Kontrollmessung abgeschlossen');
 await saveSheet(page);
 const card=page.locator('[data-room-log]');
 assert.match(await card.innerText(),/pH und EC-Kalibrierung/);
 assert.match(await card.innerText(),/Handmessgerät/);
 assert.match(await card.innerText(),/Zwei Referenzlösungen/);
 assert.match(await card.innerText(),/10:15/);
 await page.getByRole('button',{name:'Ausrüstung',exact:true}).click();
 const device=page.locator('[data-room-equipment="meter"]');
 assert.match(await device.innerText(),/pH und EC-Kalibrierung/);
 await device.click();
 await form.getByRole('button',{name:'Gerät archivieren',exact:true}).click();
 await form.waitFor({state:'hidden'});

 await page.reload();
 await page.locator('.tabbar').waitFor();
 await page.evaluate(()=>go({v:'roomTodos',todoFilter:'log'}));
 assert.match(await card.innerText(),/Handmessgerät/);
 await card.getByRole('button',{name:'Eintrag bearbeiten',exact:true}).click();
 assert.equal(await form.locator('[name=deviceId]').inputValue(),'meter');
 await form.locator('[name=note]').fill('Nachtrag zur Kontrollmessung');
 await saveSheet(page);
 assert.match(await card.innerText(),/Nachtrag zur Kontrollmessung/);
 await add.click();
 await form.locator('[name=method]').selectOption('ec');
 await saveSheet(page);
 const records=await page.evaluate(()=>all('roomLog').map(log=>({
  title:log.title,deviceId:log.equipmentService.deviceId,pendingSync:outbox.has('i:'+log.id)
 })));
 assert.deepEqual(records.sort((a,b)=>a.title.localeCompare(b.title)),[
  {title:'EC-Kalibrierung',deviceId:null,pendingSync:true},
  {title:'pH und EC-Kalibrierung',deviceId:'meter',pendingSync:true}
 ]);
}));
test('Room pump cleaning: records Purolyt, lists only pumps and stays in the room log',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'pump',type:'roomEquipment',name:'Wasserpumpe',category:'electricPump'},
                      {id:'meter',type:'roomEquipment',name:'Messgerät',category:'meter'}]);
  go({v:'roomTodos',todoFilter:'equipment'});
 });
 await page.getByRole('button',{name:'Pumpenreinigung mit Purolyt eintragen',exact:true}).click();
 const form=page.locator('.overlay');
 assert.deepEqual(await form.locator('[name=deviceId] option').allTextContents(),['Ohne Gerätezuordnung','Wasserpumpe']);
 assert.equal(await form.locator('[name=method]').count(),0);
 await form.locator('[name=deviceId]').selectOption('pump');
 await form.locator('[name=note]').fill('Pumpe überprüft');
 await saveSheet(page);
 const card=page.locator('[data-room-log]');
 assert.match(await card.innerText(),/Pumpenreinigung mit Purolyt/);
 assert.match(await card.innerText(),/Wasserpumpe/);
 assert.match(await card.innerText(),/Pumpe überprüft/);
 assert.equal(await page.evaluate(()=>all('log').some(log=>log.note==='Pumpe überprüft')),false);
 await page.getByRole('button',{name:'Ausrüstung',exact:true}).click();
 assert.match(await page.locator('[data-room-equipment="pump"]').innerText(),/Pumpenreinigung mit Purolyt/);
}));
test('Room log: failed completion is atomic and duplicate clicks create one history record',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'atomic-room',type:'roomTodo',title:'Reinigen',category:'Reinigung',done:false,archived:false}]);go({v:'roomTodos'});window.roomOriginalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=roomOriginalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;}});
 await page.locator('[data-room-id=atomic-room] .chk').click();await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>get('atomic-room').done),false);assert.equal(await page.evaluate(()=>all('roomLog').length),0);
 await page.evaluate(()=>{idb.transaction=roomOriginalTransaction;window.roomOriginalPut=putFormItems;putFormItems=async records=>{await new Promise(r=>window.finishRoomLog=r);return roomOriginalPut(records)}});
 await page.locator('[data-room-id=atomic-room] .chk').click();await page.waitForFunction(()=>!!window.finishRoomLog);await page.locator('[data-room-id=atomic-room] .chk').click();await page.evaluate(()=>{finishRoomLog();putFormItems=roomOriginalPut});await page.waitForFunction(()=>get('atomic-room').done);assert.equal(await page.evaluate(()=>all('roomLog').length),1);
}));
test('Room log: old completed tasks are read-only history and layouts fit light/dark mobile',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'old-room',type:'roomTodo',title:'Früher aufgeräumt',category:'Ordnung',done:true,doneAt:nowLocal(),archived:true,note:'Alte Notiz'}]);go({v:'roomTodos',todoFilter:'log'})});assert.equal(await page.locator('[data-room-log]').count(),1);assert.equal(await page.evaluate(()=>all('roomLog').length),0);
 for(const width of [320,390,665,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});await page.evaluate(theme=>{setTheme(theme);go({v:'roomTodos',todoFilter:'log'})},theme);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));if(width===665)await page.screenshot({path:'/tmp/room-log-'+theme+'.png',fullPage:true});
 }
}));


test('Room equipment: navigation, editing, reload and archive keep devices in the grow room',()=>isolated(async page=>{
 await page.setViewportSize({width:320,height:760});
 const openEquipment=async()=>{
  await page.evaluate(()=>tab('more'));
  await page.locator('[data-room-link]').click();
  await page.getByRole('button',{name:'Ausrüstung',exact:true}).click();
 };
 await openEquipment();
 assert.match(await page.locator('.page-header h1').innerText(),/Growraum-Ausrüstung/);
 await page.getByRole('button',{name:'+ Gerät hinzufügen',exact:true}).click();
 const form=page.locator('.overlay');
 await form.locator('[name=name]').fill('Entfeuchter');
 await form.locator('[name=category]').selectOption('dehum');
 await form.locator('[name=model]').fill('Modell 200');
 await form.locator('[name=location]').fill('Neben der Tür');
 await form.locator('[name=note]').fill('Kondensatbehälter wöchentlich leeren');
 await saveSheet(page);
 const row=page.locator('[data-room-equipment]');
 assert.match(await row.innerText(),/Modell 200.*Neben der Tür/);
 assert.match(await row.innerText(),/Kondensatbehälter/);
 assert.equal(await row.locator('[data-symbol="dehum"]').count(),1);
 assert.equal(await page.evaluate(()=>get('a').equipment),undefined);
 assert.equal(await page.evaluate(()=>outbox.has('i:'+roomEquipment()[0].id)),true);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.reload();
 await openEquipment();
 await row.click();
 await form.locator('[name=location]').fill('An der Rückwand');
 await saveSheet(page);
 assert.match(await row.innerText(),/An der Rückwand/);
 await row.click();
 await form.getByRole('button',{name:'Gerät archivieren'}).click();
 await form.waitFor({state:'hidden'});
 assert.equal(await row.count(),0);
 await page.locator('[data-room-equipment-archive]').click();
 await row.click();
 await form.getByRole('button',{name:'Gerät wiederherstellen'}).click();
 await form.waitFor({state:'hidden'});
 await page.locator('[data-room-equipment-archive]').click();
 assert.match(await row.innerText(),/An der Rückwand/);
 assert.match(fs.readFileSync(path.join(root,'sw.js'),'utf8'),/"\.\/room-equipment\.js\?v=\d+"/);
}));

test('Room equipment: climate shortcut opens the room list with the three new equipment icons',()=>isolated(async page=>{
 await page.setViewportSize({width:320,height:760});
 await page.locator('.header-room-climate').click();
 await page.locator('.room-climate-actions').getByRole('button',{name:'Ausrüstung',exact:true}).click();
 assert.match(await page.locator('.page-header h1').innerText(),/Growraum-Ausrüstung/);
 for(const [category,label] of [['airPurifier','Raumluftfilter'],['electricPump','Elektrische Wasserpumpe'],['meter','Messgeräte']]){
  await page.getByRole('button',{name:'+ Gerät hinzufügen',exact:true}).click();
  await page.locator('.overlay [name=name]').fill(label);
  await page.locator('.overlay [name=category]').selectOption({label});
  await saveSheet(page);
  const icon=page.locator(`[data-room-equipment] [data-symbol="${category}"]`);
  assert.equal(await icon.evaluate(async img=>{await img.decode();return img.naturalWidth}),128);
 }
 await page.getByRole('button',{name:'Zurück',exact:true}).first().click();
 assert.equal(await page.locator('.room-climate').count(),1);
}));

test('Room climate: header opens manual measurements, validates input and survives reload',()=>isolated(async page=>{
 const header=page.locator('.page-header .header-room-climate');
 assert.match(await header.getAttribute('aria-label'),/Noch keine Messung/);
 await header.click();
 await page.locator('[data-new-room-measurement]').click();
 const form=page.locator('.overlay');
 await form.locator('[name=temp]').fill('22.5');
 await form.locator('[name=rh]').fill('101');
 await form.locator('[data-s]').click();
 await page.getByText('Luftfeuchte muss zwischen 0 und 100 % liegen',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>all('roomClimate').length),0);
 await form.locator('[name=rh]').fill('0');
 await form.locator('[name=note]').fill('Manuell abgelesen');
 await saveSheet(page);
 const measurement=page.locator('[data-room-measurement]');
 assert.match(await measurement.innerText(),/22,5 °C · 0 %/);
 assert.match(await measurement.innerText(),/Manuell abgelesen/);
 const stored=await page.evaluate(()=>{const m=all('roomClimate')[0];return {temp:m.temp,rh:m.rh,queued:outbox.has('i:'+m.id),logs:all('log').length}});
 assert.deepEqual(stored,{temp:22.5,rh:0,queued:true,logs:1});
 await measurement.getByRole('button',{name:'Bearbeiten'}).click();
 await form.locator('[name=rh]').fill('55');
 await saveSheet(page);
 assert.equal(await measurement.count(),1);
 await page.reload();
 await header.waitFor();
 assert.match(await header.getAttribute('aria-label'),/22,5 °C · 55 %/);
}));

test('Room climate: rolling periods, room log events and compact layouts',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const timestamp=hours=>{const d=new Date(Date.now()-hours*36e5);return ymd(d)+'T'+z2(d.getHours())+':'+z2(d.getMinutes())};
  await putFormItems([
   {id:'today-room',type:'roomClimate',date:timestamp(2),temp:25,rh:40},
   {id:'week-room',type:'roomClimate',date:timestamp(50),temp:18,rh:65},
   {id:'old-room',type:'roomClimate',date:timestamp(200),temp:17,rh:60},
   {id:'older-room',type:'roomClimate',date:timestamp(800),temp:16,rh:62},
   {id:'ventilation',type:'roomLog',date:timestamp(1),title:'Belüftung geprüft',category:'Belüftung'},
   {id:'cancelled-room',type:'roomLog',date:timestamp(1),title:'Storniert',cancelled:true},
   {id:'tent-climate',type:'log',date:timestamp(1),envId:'a',env:{temp:31,rh:95}}
  ]);
  render();
 });
 const header=page.locator('.page-header .header-room-climate');
 for(const width of [320,390,665,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});
  await page.evaluate(theme=>{setTheme(theme);tab('today')},theme);
  assert.ok(await header.evaluate(b=>b.scrollWidth<=b.clientWidth&&b.getBoundingClientRect().height>=44&&getComputedStyle(b).backgroundColor==='rgba(0, 0, 0, 0)'));
  await header.click();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 const period=name=>page.getByRole('group',{name:'Zeitraum',exact:true}).getByRole('button',{name,exact:true});
 assert.equal(await page.locator('[data-chart-period="7"]').getAttribute('aria-pressed'),'true','One measurement in 24 hours opens the week');
 await period('24 Stunden').click();
 assert.equal(await page.locator('[data-room-measurement]').count(),1);
 assert.match(await page.locator('.room-climate-ranges').innerText(),/^Temperatur\s+25 °C/);
 const ticks=await page.evaluate(()=>charts[0].scales.x.ticks.map(tick=>String(tick.label)));
 assert.ok(ticks.length>=2&&new Set(ticks).size===ticks.length,'The 24-hour chart distinguishes the start and end dates');
 assert.equal(await page.locator('[data-room-climate-event]').count(),1);
 assert.match(await page.locator('[data-room-climate-event]').innerText(),/Belüftung geprüft/);
 await period('7 Tage').click();
 assert.equal(await page.locator('[data-room-measurement]').count(),2);
 assert.match(await page.locator('.room-climate-ranges').innerText(),/18 bis 25 °C/);
 await page.getByLabel('Messwert',{exact:true}).selectOption('rh');
 await page.waitForFunction(()=>charts[0]?.data.datasets[0].data.length===2);
 assert.deepEqual(await page.evaluate(()=>charts[0].data.datasets[0].data.map(p=>p.y)),[65,40]);
 await period('30 Tage').click();
 assert.equal(await page.locator('[data-room-measurement]').count(),3);
 await period('Gesamter Verlauf').click();
 assert.equal(await page.locator('[data-room-measurement]').count(),4);
}));

test('Room climate: opens with a readable trend and draws points at the edges completely',()=>isolated(async page=>{
 const opened=hours=>page.evaluate(async hours=>{
  const old=all('roomClimate').map(m=>m.id);
  await putFormItems(hours.map((h,i)=>{const d=new Date(Date.now()-h*36e5);return {id:'edge'+i,type:'roomClimate',date:ymd(d)+'T'+z2(d.getHours())+':'+z2(d.getMinutes()),temp:20+i,rh:60}}),[],old.filter(id=>+id.slice(4)>=hours.length));
  go({v:'roomClimate'});return $('[data-chart-period][aria-pressed=true]').dataset.chartPeriod;
 },hours);
 assert.equal(await opened([]),'1');
 assert.equal(await opened([2]),'1');
 assert.equal(await opened([2,5]),'1');
 assert.equal(await opened([2,50]),'7');
 assert.equal(await opened([2,300]),'30');
 assert.equal(await opened([2000]),'0');
 assert.equal(await opened([2,2000]),'0');
 // The oldest measurement sits exactly on the left edge; its left half must be painted too.
 const alpha=await page.evaluate(()=>{const c=charts[0],p=c.getDatasetMeta(0).data[0],r=c.currentDevicePixelRatio;return [p.x-c.chartArea.left,c.ctx.getImageData(Math.round((p.x-2)*r),Math.round(p.y*r),1,1).data[3]]});
 assert.ok(Math.abs(alpha[0])<1&&alpha[1]===255,JSON.stringify(alpha));
}));

test('Unified stock: legacy locations aggregate without migration and old routes show one inventory',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'u',type:'stockProduct',name:'Coco',unit:'Säcke',category:'Substrat'},
 {id:'ua',type:'stockMove',productId:'u',amount:3,place:'Regal A',reason:'in',created:new Date().toISOString()},
 {id:'ub',type:'stockMove',productId:'u',amount:5,place:'Regal B',reason:'in',created:new Date().toISOString()},
 {id:'ut',type:'stockMove',productId:'u',amount:2,place:'Regal A',toPlace:'Regal B',reason:'transfer',created:new Date().toISOString()},
 {id:'uc',type:'stockMove',productId:'u',amount:-1,place:'Regal B',reason:'out',created:new Date().toISOString()},
 {id:'legacy-place',type:'stockPlace',key:'Regal A',name:'Altes Regal',archived:true}]);go({v:'inventory',tab:'places',placeFilter:'Regal A'})});
 assert.equal(await page.evaluate(()=>stockBalance('u')),7);assert.equal(await page.locator('.storage-card,[data-place-filter]').count(),0);assert.equal(await page.getByRole('button',{name:'Lagerplätze',exact:true}).count(),0);
 assert.equal(await page.evaluate(()=>R.tab),'stock');assert.equal(await page.evaluate(()=>get('ua').place),'Regal A');assert.equal(await page.evaluate(()=>all('stockMove').length),4);
 assert.match(await page.locator('[data-product-id=u] .inventory-balance').textContent(),/7 Säcke/);
 await page.evaluate(()=>editStockMove('u','out'));assert.equal(await page.locator('.overlay [name=place]').count(),0);await page.locator('.overlay [name=amount]').fill('6');await saveSheet(page);assert.equal(await page.evaluate(()=>stockBalance('u')),1);
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>stockBalance('u')),1);
}));
test('Unified stock: edit all product settings and convert units while preserving history and prices',()=>isolated(async page=>{
 await seedStock(page);await page.evaluate(async()=>{await putFormItems([{id:'up',type:'productPrice',productId:'stock',name:'Enzyme',cents:1000,quantity:1000,unit:'ml',date:ymd()}]);editStockProduct('stock')});
 await page.locator('.overlay [name=name]').fill('Meine Enzyme');await page.locator('.overlay [name=category]').fill('Eigene Kategorie');await page.locator('.overlay [name=minStock]').fill('100');await page.locator('.overlay [name=unit]').fill('L');await page.locator('.overlay [name=note]').click();
 assert.equal(await page.locator('.overlay [name=balance]').inputValue(),'0.5');assert.equal(await page.locator('.overlay [name=minStock]').inputValue(),'0.1');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[get('stock').name,get('stock').category,get('stock').unit,stockBalance('stock'),get('stock').minStock]),['Meine Enzyme','Eigene Kategorie','L',0.5,0.1]);
 assert.equal(await page.evaluate(()=>stockMoveUnit(get('opening'),get('stock'))),'ml');assert.equal(await page.evaluate(()=>get('opening').amount),500);
 assert.equal(await page.evaluate(()=>livePurchasePrice({name:'Meine Enzyme',productId:'stock',unit:'L',quantity:1}).totalCents),1000);
 await page.evaluate(()=>editStockMove('stock','in'));await page.locator('.overlay [name=amount]').fill('0.2');await saveSheet(page);assert.equal(await page.evaluate(()=>stockBalance('stock')),0.7);
 await page.evaluate(()=>editStockProduct('stock'));await page.locator('.overlay [name=unit]').fill('Flaschen');await page.locator('.overlay [name=note]').click();assert.equal(await page.locator('.overlay [name=balance]').inputValue(),'');await page.locator('.overlay [name=balance]').fill('2');await saveSheet(page);assert.equal(await page.evaluate(()=>stockBalance('stock')),2);assert.equal(await page.evaluate(()=>get('stock').unit),'Flaschen');
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>stockBalance('stock')),2);assert.equal(await page.evaluate(()=>get('up').unit),'ml');
}));
test('Unified stock: starting stock, correction, custom fields and reversible product archive',()=>isolated(async page=>{
 await page.evaluate(()=>{go({v:'inventory',tab:'stock'});editStockProduct()});await page.locator('.overlay [name=name]').fill('Erde');await page.locator('.overlay [name=unit]').fill('Beutel');await page.locator('.overlay [name=category]').fill('Eigene Erde');await page.locator('.overlay [name=balance]').fill('3');await page.locator('.overlay [name=minStock]').fill('1');await saveSheet(page);
 const id=await page.evaluate(()=>stockProducts()[0].id);assert.equal(await page.evaluate(id=>stockBalance(id),id),3);
 await page.evaluate(id=>editStockProduct(id),id);await page.locator('.overlay [name=balance]').fill('5');await saveSheet(page);assert.equal(await page.evaluate(id=>stockBalance(id),id),5);
 await page.evaluate(id=>editStockProduct(id),id);await page.locator('.overlay [data-stock-archive]').click();await page.locator('.overlay').waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>stockProducts().length),0);assert.equal(await page.evaluate(id=>stockBalance(id),id),5);
 await page.locator('[data-stock-archive-filter]').click();await page.evaluate(id=>editStockProduct(id),id);await page.locator('.overlay [data-stock-archive]').click();await page.locator('.overlay').waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>stockProducts().length),1);
}));
test('Unified stock: failed combined save and concurrent changes cannot overwrite the balance',()=>isolated(async page=>{
 await seedStock(page);await page.evaluate(()=>{window.originalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx;};editStockProduct('stock')});
 await page.locator('.overlay [name=balance]').fill('800');await page.locator('.overlay [name=name]').fill('Neuer Name');await page.locator('.overlay [data-s]').click();await page.getByText('Speichern fehlgeschlagen',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>stockBalance('stock')),500);assert.equal(await page.evaluate(()=>get('stock').name),'Enzyme');
 await page.evaluate(()=>{idb.transaction=originalTransaction});await saveSheet(page);assert.equal(await page.evaluate(()=>stockBalance('stock')),800);
 await page.evaluate(()=>editStockProduct('stock'));await page.evaluate(()=>putFormItems([{...stockMoveRecord(get('stock'),-10,'out'),id:'elsewhere'}]));await page.locator('.overlay [data-s]').click();await page.getByText('Der Bestand wurde inzwischen geändert. Bitte neu öffnen',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>stockBalance('stock')),790);await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>receivePurchase('buy'));await page.locator('.overlay [name=product]').selectOption('stock');await page.evaluate(async()=>{const p=get('stock'),revision='remote-revision';await putFormItems([{...p,unit:'L',stockRevision:revision,stockUnitHistory:{legacy:'ml'}},{id:'remote-start',type:'stockMove',productId:p.id,amount:0.79,unit:'L',stockRevision:revision,place:'',reason:'unitChange',created:new Date().toISOString()}])});await page.locator('.overlay [data-s]').click();await page.getByText('Die Bestandseinheit wurde inzwischen geändert. Bitte neu öffnen',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>stockReceipt('buy')),undefined);
}));
test('Unified stock: mobile layouts, category search and filter consumption use the total',()=>isolated(async page=>{
 await seedStock(page);await page.evaluate(async()=>{await putFormItems([{id:'coal',type:'stockProduct',name:'Aktivkohle-Granulat',unit:'kg',category:'Filter'},{id:'ca',type:'stockMove',productId:'coal',amount:2,place:'Regal 1',created:new Date().toISOString()},{id:'cb',type:'stockMove',productId:'coal',amount:3,place:'Regal 2',created:new Date().toISOString()}]);});
 assert.equal(await page.evaluate(()=>filterStockOptions().find(x=>x.p.id==='coal').qty),5);assert.equal(await page.evaluate(()=>filterStockOptions().filter(x=>x.p.id==='coal').length),1);
 await page.evaluate(()=>editFilterService('b','replace'));assert.equal(await page.locator('.overlay [name=spare]').inputValue(),JSON.stringify(['coal','']));await page.locator('.overlay [name=spareAmount]').fill('4');await saveSheet(page);assert.equal(await page.evaluate(()=>stockBalance('coal')),1);
 for(const width of [320,390,665,1280])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});await page.evaluate(theme=>{setTheme(theme);go({v:'inventory',tab:'stock'})},theme);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.locator('[data-place-filter],.storage-card').count(),0);
  if(width===665)await page.screenshot({path:'/tmp/general-stock-'+theme+'.png',fullPage:true});
  await page.evaluate(()=>editStockProduct('stock'));await page.evaluate(()=>document.getAnimations().forEach(a=>a.finish()));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));if(width===390)await page.screenshot({path:'/tmp/general-stock-editor-'+theme+'.png',fullPage:true});await page.locator('.overlay [data-x]').click();
 }
}));

test('Archive photo history: batch keeps original and preview of shared microscope images and individual photos',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const first={...get('plant'),envId:null,phases:{curing:ymd()}};
  const second={...first,id:'archive-mate',name:'Zweite Pflanze'};
  const canvas=document.createElement('canvas');
  const blob=await new Promise(resolve=>canvas.toBlob(resolve));
  await putFormItems([first,second,
   {id:'archive-photo-log',type:'log',envId:'a',plantIds:[first.id],date:nowLocal(),acts:['photo'],photos:['archive-photo']},
   {id:'archive-scope-log',type:'microscopy',plantIds:[first.id,second.id],captured:nowLocal(),created:new Date().toISOString(),
    original:'archive-micro',thumb:'archive-thumb',photos:['archive-micro','archive-thumb']}
  ],['archive-photo','archive-micro','archive-thumb'].map(id=>[id,blob]));
  archiveCuringBatch([first.id,second.id]);
 });
 await saveSheet(page);
 const archives=await page.evaluate(()=>[archiveOf('plant'),archiveOf('archive-mate')].map(a=>a.photos.sort()));
 assert.deepEqual(archives,[['archive-micro','archive-photo','archive-thumb'],['archive-micro','archive-thumb']]);
 await page.evaluate(async()=>{
  await del('archive-scope-log');await del('archive-photo-log');
  await Promise.all(['archive-photo','archive-micro','archive-thumb'].map(releasePhoto));
 });
 await page.reload();
 await page.locator('.tabbar').waitFor();
 await page.evaluate(()=>go({v:'plant',id:'plant',tab:'archiveDetails'}));
 assert.equal(await page.getByRole('button',{name:'Pflanzenaufnahme vergrößern'}).count(),1);
 const micro=page.getByRole('button',{name:'Mikroskopische Abschlussaufnahme vergrößern'});
 await micro.click();
 await page.waitForFunction(()=>document.querySelector('.micro-viewport img')?.naturalWidth>0);
 assert.equal(await page.locator('.micro-viewport img').getAttribute('data-ph'),'archive-micro');
}));

test('Microscopy archive: original fidelity, comparison, finish and reload',()=>isolated(async page=>{
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1800;c.height=1200;c.getContext('2d').fillRect(0,0,1800,1200);return c.toDataURL('image/png').split(',')[1]});
 const buffer=Buffer.from(png,'base64'),file={name:'mikroskop.png',mimeType:'image/png',buffer};
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(()=>go({v:'plant',id:'plant',tab:'micro'}));
 await page.getByRole('button',{name:'+ Aufnahmen',exact:true}).click();
 await page.locator('[name=files]').setInputFiles([file,{...file,name:'zweite.png'}]);
 await page.locator('[name=magnification]').fill('60×');
 await page.locator('.overlay [name=note]').fill('Beobachtung');
 await saveSheet(page);
 assert.equal(await page.locator('.micro-card').count(),2);
 const record=await page.evaluate(()=>microscopyOf('plant')[0]);
 assert.equal(await page.evaluate(async id=>{const b=await getPhoto(id);return (await blobToB64(b)).split(',')[1]},record.original),png);
 assert.equal(await page.evaluate(()=>microscopyOf('jar').length),0);
 for(const box of await page.locator('[data-micro-select]').all())await box.check();
 await page.getByRole('button',{name:'Zwei Bilder vergleichen'}).click();
 assert.equal(await page.locator('.micro-viewport').count(),2);
 await page.locator('.micro-viewport img').first().evaluate(img=>img.decode());
 assert.equal(await page.locator('.micro-viewport img').first().evaluate(img=>img.naturalWidth),1800);
 await page.getByRole('button',{name:'Vergrößern',exact:true}).first().click();
 assert.match(await page.locator('.micro-viewport img').first().evaluate(img=>img.style.transform),/scale\(1.5\)/);
 await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>finishPlant('plant'));
 await page.locator('[name=plantFile]').setInputFiles(file);
 await page.locator('[data-pick=micro]').nth(1).click();
 await saveSheet(page);
 assert.equal(await page.evaluate(()=>archiveOf('plant').incomplete),false);
 assert.equal(await page.evaluate(()=>get('plant').archived),true);
 assert.equal(await page.evaluate(()=>all('log').length),1);
 await page.reload();await page.locator('.tabbar').waitFor();
 await page.evaluate(()=>go({v:'archive'}));
 await page.getByRole('button',{name:'Details anzeigen',exact:true}).click();
 assert.equal(await page.locator('.micro-card').count(),2);
 assert.match(await page.locator('#app').textContent(),/Testnotiz/);
 const firstMain=await page.evaluate(()=>archiveOf('plant').plantImage.original);
 await page.getByRole('button',{name:'Abschlussdokumentation bearbeiten'}).click();
 await page.locator('[name=plantFile]').setInputFiles({...file,name:'abschluss-neu.png'});
 await saveSheet(page);
 assert.equal(await page.evaluate(id=>archiveOf('plant').imageHistory.plant.some(m=>m.original===id),firstMain),true);
 assert.equal(await page.evaluate(()=>archiveOf('plant').imageHistory.plant.length),2);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.evaluate(()=>go({v:'archive'}));
 await page.locator('[name=search]').fill('Nicht vorhanden');
 await page.getByRole('button',{name:'Filtern',exact:true}).click();
 assert.equal(await page.locator('.micro-archive-card').count(),0);
 await page.evaluate(()=>finishPlant('jar'));await saveSheet(page);
 assert.equal(await page.evaluate(()=>archiveOf('jar').incomplete),true);
}));

test('Microscopy tent: one upload per strain applies to its current plants',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const p=get('plant');
  await putFormItems([{...p,strain:'Coco'},{...p,id:'second',name:'Zweite',strain:' coco '},{...p,id:'other',name:'Andere',strain:'Andere Sorte'}]);
  go({v:'env',id:'a'});
 });
 await page.getByRole('button',{name:'Mikroskopie'}).click();
 const group=page.locator('section.micro-section').filter({has:page.getByRole('heading',{name:'Coco',exact:true})});
 assert.match(await group.textContent(),/2 aktive Pflanzen/);
 await group.getByRole('button',{name:'+ Aufnahmen'}).click();
 const png=await page.evaluate(()=>document.createElement('canvas').toDataURL('image/png').split(',')[1]);
 const file={name:'mikroskop.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
 await page.locator('[name=files]').setInputFiles([file,file]);
 await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[all('microscopy').length,microscopyOf('plant').length,microscopyOf('second').length,microscopyOf('other').length]),[2,2,2,0]);
 for(const checkbox of await group.locator('[data-micro-select]').all())await checkbox.check();
 await group.getByRole('button',{name:'Zwei Bilder vergleichen'}).click();
 assert.equal(await page.locator('.micro-viewport').count(),2);
 await page.locator('.overlay [data-x]').click();
 await page.evaluate(async()=>{await putFormItems([{...get('a'),kind:'nursery',name:'Anzuchtzelt'}]);go({v:'env',id:'a',tab:'micro'})});
 assert.equal(await page.locator('.micro-entry').count(),0);
 assert.equal(await page.locator('.micro-section').count(),0);
 assert.equal(await page.evaluate(()=>microscopyOf('plant').length),2);

}));
test('Microscopy sync: individual photo failures hold archive records and allow retry',()=>isolated(async page=>{
 await withCloud(page,[]);
 const result=await page.evaluate(async()=>{
  const files=new Map();
  const blocked=new Set(['micro-original','plant-photo']);
  sb.storage.from=()=>({
   async upload(path,blob){if(blocked.has(path.split('/').at(-1).slice(0,-4)))return {error:new Error('Test: Speicherlimit')};files.set(path,blob);return {error:null}},
   async download(path){return {data:files.get(path),error:null}}
  });
  await putPhoto(new Blob(['plant-bytes'],{type:'image/jpeg'}),'plant-photo');
  const a={id:'harvest-archive:plant',type:'harvestArchive',plantId:'plant',photos:['micro-original','micro-thumb','plant-photo']};
  await putFormItems([a,{...get('plant'),archived:true,harvestArchiveId:a.id},{id:'independent',type:'roomLog'}],[
   ['micro-original',new Blob(['original-bytes'],{type:'image/png'})],
   ['micro-thumb',new Blob(['preview-bytes'],{type:'image/jpeg'})]
  ]);
  const firstFlush=()=>flush().then(()=>false,()=>!cloud.table.has(a.id)&&!cloud.table.has('plant')&&cloud.table.has('independent'));
  const held=await firstFlush();
  blocked.delete('micro-original');
  const heldByPlantPhoto=await firstFlush();
  blocked.clear();await flush();
  mem.photos.delete('micro-original');
  await req('photos','readwrite',store=>store.delete('micro-original'));
  const restored=await getPhoto('micro-original');
  session=null;
  return {held,heldByPlantPhoto,published:cloud.table.has(a.id)&&cloud.table.has('plant'),mime:restored.type,bytes:await restored.text(),paths:[...files.keys()].sort()};
 });
 assert.deepEqual(result,{held:true,heldByPlantPhoto:true,published:true,mime:'image/png',bytes:'original-bytes',paths:['u1/micro-original.jpg','u1/micro-thumb.jpg','u1/plant-photo.jpg']});
}));

const bmp4=()=>{const w=4,h=4,row=w*3,size=54+row*h,b=Buffer.alloc(size);b.write('BM',0);b.writeUInt32LE(size,2);b.writeUInt32LE(54,10);b.writeUInt32LE(40,14);b.writeInt32LE(w,18);b.writeInt32LE(h,22);b.writeUInt16LE(1,26);b.writeUInt16LE(24,28);b.writeUInt32LE(row*h,34);for(let i=54;i<size;i+=3){b[i]=40;b[i+1]=160;b[i+2]=90}return b};
test('Microscopy 17.12: unsupported formats are stored as cloud-safe JPEG, supported originals stay untouched',()=>isolated(async page=>{
 await page.evaluate(()=>go({v:'plant',id:'plant',tab:'micro'}));
 await page.getByRole('button',{name:'+ Aufnahmen',exact:true}).click();
 await page.locator('[name=files]').setInputFiles([{name:'usb-mikroskop.bmp',mimeType:'image/bmp',buffer:bmp4()}]);
 await saveSheet(page);
 const r=await page.evaluate(async()=>{const m=microscopyOf('plant')[0],b=await getPhoto(m.original);return {type:b.type,name:m.filename,ok:photoCloudSafe(b),same:await cloudSafeBlob(new Blob(['x'],{type:'image/png'})).then(x=>x.type)}});
 assert.deepEqual(r,{type:'image/jpeg',name:'usb-mikroskop.jpg',ok:true,same:'image/png'});
}));
test('Sync 17.12: a photo that cannot be uploaded no longer blocks pulling cloud changes',()=>isolated(async page=>{
 await withCloud(page,[{id:'remote',type:'roomLog',data:{id:'remote',type:'roomLog',title:'Vom anderen Gerät',updated:Date.now()}}]);
 const r=await page.evaluate(async()=>{
  const uploads=[];sb.storage.from=()=>({async upload(path,blob){uploads.push(blob.type);return {error:new Error('Test: abgelehnt')}},async remove(){return {error:null}}});
  await putFormItems([{id:'m-bad',type:'microscopy',plantId:'plant',captured:nowLocal(),created:new Date().toISOString(),original:'bad-orig',thumb:'bad-thumb',photos:['bad-orig','bad-thumb']}],[['bad-orig',new Blob(['a'],{type:'image/jpeg'})],['bad-thumb',new Blob(['b'],{type:'image/jpeg'})]]);
  clearTimeout(syncTimer);await syncNow();const res={remote:!!get('remote'),err:!!syncErr,held:!cloud.table.has('m-bad'),queued:outbox.has('i:m-bad')};session=null;return res});
 assert.deepEqual(r,{remote:true,err:true,held:true,queued:true});
}));
test('Sync 17.12: queued photos in unsupported formats are converted before upload',()=>isolated(async page=>{
 await withCloud(page,[]);
 const bmp=bmp4().toString('base64');
 const r=await page.evaluate(async bmp=>{
  const types=[];sb.storage.from=()=>({async upload(path,blob,o){types.push(o.contentType);return {error:null}}});
  const blob=await (await fetch('data:image/bmp;base64,'+bmp)).blob();
  await putFormItems([{id:'m-bmp',type:'microscopy',plantId:'plant',captured:nowLocal(),created:new Date().toISOString(),original:'bmp-orig',thumb:'bmp-orig',photos:['bmp-orig']}],[['bmp-orig',blob]]);
  await flush();const local=await getPhoto('bmp-orig');session=null;return {types,local:local.type,synced:cloud.table.has('m-bmp')}},bmp);
 assert.deepEqual(r,{types:['image/jpeg'],local:'image/jpeg',synced:true});
}));
test('Microscopy 17.12: deleting a plant removes its own microscopy and archive, deleting a shot asks first',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'mate',type:'plant',name:'Nachbar',envId:'a',phases:{veg:ymd()}},
   {id:'m-own',type:'microscopy',plantId:'plant',captured:nowLocal(),created:'1',original:'own-o',thumb:'own-t',photos:['own-o','own-t']},
   {id:'m-group',type:'microscopy',plantIds:['mate','plant'],envId:'a',strainKey:'x',strain:'X',captured:nowLocal(),created:'2',original:'grp-o',thumb:'grp-t',photos:['grp-o','grp-t']},
   {id:'m-solo',type:'microscopy',plantId:'mate',captured:nowLocal(),created:'3',original:'solo-o',thumb:'solo-t',photos:['solo-o','solo-t']},
   {id:'harvest-archive:plant',type:'harvestArchive',plantId:'plant',photos:['own-o','arch-o']}],
   ['own-o','own-t','grp-o','grp-t','solo-o','solo-t','arch-o'].map(id=>[id,new Blob([id],{type:'image/jpeg'})]));
  go({v:'plant',id:'plant',tab:'log'})});
 await page.evaluate(()=>{plantMenu()});await page.locator('.dlgbg [data-k=del]').click();await page.locator('.dlgbg [data-k=ok]').click();await page.locator('.dlgbg').waitFor({state:'detached'});
 const after=await page.evaluate(async()=>{await new Promise(r=>setTimeout(r,200));return {own:!!get('m-own'),arch:!!get('harvest-archive:plant'),group:get('m-group')?.plantIds,ownPhoto:!!(await getPhoto('own-o')),archPhoto:!!(await getPhoto('arch-o')),grpPhoto:!!(await getPhoto('grp-o'))}});
 assert.deepEqual(after,{own:false,arch:false,group:['mate'],ownPhoto:false,archPhoto:false,grpPhoto:true});
 await page.evaluate(()=>go({v:'plant',id:'mate',tab:'micro'}));
 assert.equal(await page.locator('.micro-card').count(),2);
 await page.locator('.micro-card').filter({hasText:'Sorte: X'}).locator('[data-micro-del]').click();await page.locator('.dlgbg [data-k=no]').click();await page.locator('.dlgbg').waitFor({state:'detached'});
 assert.equal(await page.locator('.micro-card').count(),2,'Abbrechen löscht nichts');
 await page.locator('.micro-card').filter({hasText:'Sorte: X'}).locator('[data-micro-del]').click();
 assert.match(await page.locator('.dlgbg').textContent(),/Aufnahme vom .* löschen\?/);
 await page.locator('.dlgbg [data-k=ok]').click();await page.locator('.dlgbg').waitFor({state:'detached'});
 assert.equal(await page.locator('.micro-card').count(),1);
 assert.equal(await page.evaluate(async()=>{await new Promise(r=>setTimeout(r,200));return !!(await getPhoto('grp-o'))}),false);
}));

test('Code-Prüfung 20.12: reminders save atomically on the current state', () => isolated(async page => {
  // Wiederholung: Erledigt-Stand und nächste Erinnerung entstehen gemeinsam oder gar nicht
  const failed = await page.evaluate(async () => {
    await put({ id: 'rep', type: 'task', title: 'Kontrolle', done: false, due: ymd(), repeat: 7 });
    const real = window.putFormItems; window.putFormItems = async () => { throw new Error('Quota'); };
    try { await toggleTask('rep'); } finally { window.putFormItems = real; }
    return { done: get('rep').done, nextId: get('rep').nextId || null, tasks: all('task').length };
  });
  assert.deepEqual(failed, { done: false, nextId: null, tasks: 1 }, 'Fehlgeschlagenes Speichern verändert die Erinnerung nicht');
  const ok = await page.evaluate(async () => { await toggleTask('rep'); const t = get('rep'); return { done: t.done, nextOk: get(t.nextId)?.due === addDays(ymd(), 7), tasks: all('task').length }; });
  assert.deepEqual(ok, { done: true, nextOk: true, tasks: 2 });
  // Formular baut auf dem aktuellen Stand auf: auf einem anderen Gerät erledigt bleibt erledigt
  await page.evaluate(async () => { await put({ id: 'edit', type: 'task', title: 'Alt', done: false, due: ymd() }); editTask(get('edit')); });
  await page.locator('.overlay [name=title]').fill('Neu');
  await page.evaluate(async () => { await put({ ...get('edit'), done: true, logId: null }); });
  await saveSheet(page);
  assert.deepEqual(await page.evaluate(() => ({ title: get('edit').title, done: get('edit').done })), { title: 'Neu', done: true });
  // Während das Formular offen ist gelöscht: nichts wiederherstellen, Formular bleibt offen
  await page.evaluate(async () => { await put({ id: 'gone', type: 'task', title: 'Weg', done: false }); editTask(get('gone')); await del('gone'); });
  await page.locator('.overlay [data-s]').click();
  await page.locator('.toast:has-text("inzwischen gelöscht")').waitFor();
  assert.equal(await page.evaluate(() => get('gone')), undefined);
  assert.equal(await page.locator('.overlay [name=title]').count(), 1);
}));
test('Code-Prüfung 20.12: service worker installs the shell bypassing the HTTP cache', async () => {
  const listeners = {}; let added = [];
  const worker = { addEventListener: (name, cb) => listeners[name] = cb, skipWaiting() {}, clients: { claim() {} }, location: { origin: 'https://jonny.test' } };
  class FakeRequest { constructor(url, init = {}) { this.url = url; this.cache = init.cache; } }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), { self: worker, URL, Promise, Request: FakeRequest, caches: { open: async () => ({ addAll: async list => { added = list; } }) } });
  let wait; listeners.install({ waitUntil: p => wait = p }); await wait;
  assert.ok(added.length > 50);
  assert.ok(added.every(r => r instanceof FakeRequest && r.cache === 'reload'), 'Jede Shell-Datei frisch vom Server');
  assert.ok(added.some(r => r.url.startsWith('./room-climate.js?v=')));
});
test('Harvest 1.0.51: mixed harvest, stable charge, weight correction, bulk archive and review',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const date=addDays(ymd(),-40);
  await putFormItems(['m1','m2'].map(id=>({id,type:'plant',name:id,envId:'b',strain:'Sorte X',phases:{flower:date}})));
  go({v:'env',id:'b',tab:'plants'});
 });
 await page.getByRole('button',{name:/Ernten/}).click();
 await page.locator('.hrow[data-pid=m2] .chk').click();await page.locator('.overlay [name=to]').selectOption('');
 await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>addDays(ymd(),-8)));await saveSheet(page);
 await page.getByRole('button',{name:/Ernten/}).click();await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>addDays(ymd(),-7)));await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[get('run:b:1').plantIds.sort(),filterState('b').count]),[['m1','m2'],1]);
 await page.evaluate(()=>stageFlow('curing',{plantIds:['m1','m2']}));
 await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>addDays(ymd(),-4)));
 await page.locator('.overlay [name=curingDays]').fill('8');await saveSheet(page);
 await page.evaluate(()=>go({v:'curing'}));
 const batch=page.locator('[data-curing-batch]').filter({hasText:'m1'});
 assert.match(await batch.innerText(),/Gewicht offen/);
 await batch.getByRole('button',{name:'Gewicht / Datum'}).click();await page.locator('.overlay [name=total]').fill('120');
 await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>addDays(ymd(),-3)));await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>{const t=curingReminderFor(get('m1'));return [get('m1').phases.curing===addDays(ymd(),-3),t.due===addDays(ymd(),5),plantShare(get('m2'),'dry').v,all('task').filter(t=>t.curingReminder).length]}),[true,true,60,1]);
 await page.evaluate(()=>editLog(curingBatch(get('m1')).log));
 assert.ok(await page.locator('.overlay [data-pid=m2]').isDisabled());assert.ok(await page.locator('.overlay [data-del]').isDisabled());
 await page.locator('.overlay [name=note]').fill('Charge geprüft');await saveSheet(page);
 await batch.getByRole('button',{name:'Gemeinsam archivieren'}).click();await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>addDays(ymd(),-1)));await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>['m1','m2'].map(id=>[get(id).archived,archiveOf(id).yield.dry.v,curingReminderFor(get(id)).done])),[[true,60,true],[true,60,true]]);
 await page.getByRole('button',{name:'Ernte bewerten',exact:true}).last().click();
 // The two partial harvests have separate reviews; choose one of them.
 await page.locator('.overlay').last().getByRole('button',{name:/Sorte X/}).first().click();
 await page.locator('.overlay').last().locator('label:has([name=rSmell][value="4"])').click();
 await page.locator('.overlay').last().locator('[data-s]').click();await page.waitForFunction(()=>all('harvestReview').some(r=>r.rSmell===4));
 await page.reload();await page.locator('.tabbar').waitFor();await page.evaluate(()=>go({v:'archive'}));
 assert.match(await page.locator('.tiles').first().innerText(),/120 g/);
 await page.evaluate(()=>editHarvestArchive('m1',false));await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>addDays(ymd(),-5)));await page.locator('.overlay [data-s]').click();
 await page.getByText('Abschlussdatum muss ab letzter Phase bis heute liegen',{exact:true}).waitFor();
 await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>ymd()));await saveSheet(page);
 assert.equal(await page.evaluate(()=>archiveOf('m1').date===get('m1').phases.done),true);
 await page.evaluate(()=>editHarvestBooking(bookingForPlant(get('m1'),'curing').id));await page.locator('.overlay [name=total]').fill('150');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[batchWeight(['m1','m2'].map(get),'dry'),archiveOf('m1').yield.dry.v,archiveOf('m2').yield.dry.v]),[150,75,75]);
}));
test('Harvest 1.0.51: unknown weight, legacy curing in drying tent, safe cancellation',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'legacy',type:'plant',name:'Legacy',envId:'dry',phases:{curing:addDays(ymd(),-2)}},{id:'undo',type:'plant',name:'Undo',envId:'a',phases:{drying:addDays(ymd(),-3)}}]);
  go({v:'plant',id:'legacy',tab:'log'});
 });
 assert.ok(await page.getByRole('button',{name:/Curing-Erinnerung planen/}).isVisible());
 await page.getByRole('button',{name:/Abschließen/}).click();await saveSheet(page);
 await page.evaluate(()=>go({v:'archive'}));assert.match(await page.locator('.tiles').first().innerText(),/–\s*Ertrag trocken/);
 await page.getByRole('button',{name:'Details anzeigen'}).click();await page.getByRole('button',{name:'Trockengewicht',exact:true}).click();await page.locator('.overlay [name=total]').fill('30');await saveSheet(page);
 assert.equal(await page.evaluate(()=>archiveOf('legacy').yield.dry.v),30);
 await page.evaluate(()=>stageFlow('curing',{plantIds:['undo']}));await page.locator('.overlay [name=total]').fill('25');await page.locator('.overlay [name=curingDays]').fill('4');await saveSheet(page);
 await page.evaluate(()=>editPlant(get('undo')));await page.locator('.overlay [name=ph_curing]').fill(await page.evaluate(()=>addDays(ymd(),-1)));await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[curingReminderFor(get('undo')).due===addDays(ymd(),3),all('task').filter(t=>t.curingReminder).length]),[true,1]);
 await page.evaluate(()=>go({v:'curing'}));for(const width of [390,1280])for(const theme of ['light','dark']){await page.setViewportSize({width,height:844});await page.evaluate(theme=>setTheme(theme),theme);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await page.evaluate(()=>editHarvestBooking(curingBatch(get('undo')).log.id));await page.locator('[data-cancel-booking]').click();await answerDialog(page,'ok');await page.locator('.overlay').waitFor({state:'hidden'});
 assert.deepEqual(await page.evaluate(()=>[curPhase(get('undo')).k,get('undo').envId,all('log').filter(l=>l.phase==='curing').length,all('task').filter(t=>t.curingReminder).length]),['drying','a',0,0]);
}));

test('1.0.52 phase dates keep booked charge, reminders and history consistent',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const date=addDays(ymd(),-5),l={id:'cur',type:'log',phase:'curing',acts:['harvest','phase'],date:date+'T12:00',plantIds:['jar'],harvest:{dry:50,n:1},fromEnvs:{dry:['jar']},photos:[]};
  await putFormItems([{...get('jar'),phases:{drying:addDays(ymd(),-10),curing:date}},l,makeCuringReminder(l,['jar'],addDays(date,10),10)]);go({v:'plant',id:'jar',tab:'info'});
 });
 await page.locator('input[onchange*="curing"]').fill(await page.evaluate(()=>addDays(ymd(),-3)));
 await page.waitForFunction(()=>get('cur').date.slice(0,10)===addDays(ymd(),-3));
 assert.deepEqual(await page.evaluate(()=>[get('jar').phases.curing===addDays(ymd(),-3),curingReminderFor(get('jar')).due===addDays(ymd(),7)]),[true,true]);
 await page.locator('input[onchange*="curing"]').fill('');await page.getByText('Bitte die gemeinsame Erntebuchung korrigieren oder stornieren',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>curPhase(get('jar')).k),'curing');
 await page.evaluate(()=>editPlant(get('jar')));await page.locator('.overlay [name=ph_curing]').fill(await page.evaluate(()=>addDays(ymd(),-2)));await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[get('cur').date.slice(0,10),get('jar').phases.curing,curingReminderFor(get('jar')).due]),await page.evaluate(()=>[addDays(ymd(),-2),addDays(ymd(),-2),addDays(ymd(),8)]));
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>get('cur').date.slice(0,10)===get('jar').phases.curing),true);
}));
test('1.0.52 shared charge dates can be corrected together via plant info',()=>isolated(async page=>{
 await page.evaluate(async()=>{const date=addDays(ymd(),-5),l={id:'shared-curing',type:'log',phase:'curing',acts:['harvest','phase'],date:date+'T12:00',plantIds:['jar','mate'],harvest:{dry:50,n:2},fromEnvs:{dry:['jar','mate']},photos:[]};await putFormItems([{...get('jar'),phases:{drying:addDays(ymd(),-10),curing:date}},{id:'mate',type:'plant',name:'Mate',envId:null,phases:{drying:addDays(ymd(),-10),curing:date}},l,makeCuringReminder(l,l.plantIds,addDays(date,10),10)]);go({v:'plant',id:'jar',tab:'info'})});
 const date=await page.evaluate(()=>addDays(ymd(),-3));await page.locator('input[onchange*="curing"]').fill(date);assert.equal(await page.locator('.overlay [name=date]').inputValue(),date);await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[get('jar').phases.curing,get('mate').phases.curing,get('shared-curing').date.slice(0,10),curingReminderFor(get('jar')).due]),[date,date,date,await page.evaluate(()=>addDays(ymd(),7))]);
 for(const theme of ['light','dark']){await page.setViewportSize({width:320,height:844});await page.evaluate(theme=>{setTheme(theme);editPlant(get('jar'))},theme);assert.ok(await page.locator('.overlay').getByRole('button',{name:'Charge bearbeiten'}).isVisible());assert.ok(await page.locator('.sbody').evaluate(n=>n.scrollWidth<=n.clientWidth));await page.locator('.overlay [data-x]').click()}
}));
test('1.0.52 a phase entry routes to actual harvest and Curing booking',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'flower',type:'plant',envId:'b',name:'Blüte',phases:{flower:addDays(ymd(),-35)}}]);go({v:'env',id:'b'});editLog({envId:'b',plantIds:['flower'],acts:['phase']})});
 await page.locator('.overlay [data-sec=phase] .phase-trigger').click();await page.locator('.overlay [data-sec=phase] [role=option][data-value=drying]').click();await page.locator('.overlay [name=note]').fill('Ernte-Notiz');await page.locator('.overlay [data-s]').click();
 assert.equal(await page.locator('.overlay').count(),2);await page.locator('.overlay').last().locator('[data-s]').click();await page.waitForFunction(()=>!document.querySelector('.overlay'));
 assert.deepEqual(await page.evaluate(()=>[curPhase(get('flower')).k,get('flower').envId,all('log').find(isHarvestLog).note,all('tentRun').length,all('task').filter(t=>t.act==='clean'&&t.envId==='b').length]),['drying','dry','Ernte-Notiz',1,1]);
 await page.evaluate(()=>stageFlow('curing',{plantIds:['flower']}));await page.locator('.overlay [name=total]').fill('42');await page.locator('.overlay [name=curingDays]').fill('7');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[curPhase(get('flower')).k,plantShare(get('flower'),'dry').v,all('task').filter(t=>t.act==='clean'&&t.envId==='dry').length]),['curing',42,1]);
}));
test('1.0.52 changing tents through menu and plant editor preserves prior climate and movement',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{...get('plant'),phases:{flower:addDays(ymd(),-20)}},{id:'climA',type:'log',envId:'a',date:addDays(ymd(),-2)+'T12:00',plantIds:[],acts:['env'],env:{temp:23,rh:45},photos:[]}]);go({v:'plant',id:'plant',tab:'log'});plantMenu()});
 await page.locator('.dlgbg [data-k=move]').click();await page.locator('.dlgbg [data-k=b]').click();await page.waitForFunction(()=>get('plant').envId==='b');
 assert.deepEqual(await page.evaluate(()=>[plantEnvOn(get('plant'),addDays(ymd(),-2)),logsOfPlant('plant').filter(l=>l.move).length,chartScope(null,get('plant')).climate.map(l=>l.id)]),['a',1,['climA']]);
 await page.evaluate(()=>editPlant(get('plant')));await page.locator('.overlay [name=envId]').selectOption('a');await saveSheet(page);
 assert.equal(await page.evaluate(()=>logsOfPlant('plant').filter(l=>l.move).length),2);assert.equal(await page.evaluate(()=>plantEnvOn(get('plant'),addDays(ymd(),-2))),'a');
}));
test('1.0.52 stale tent and diary forms cannot overwrite synced changes',()=>isolated(async page=>{
 await page.evaluate(()=>editEnv(get('a')));await page.evaluate(async()=>{await putFormItems([{...get('plant'),envId:'b',notes:'Neu vom zweiten Gerät'}])});
 await page.locator('.overlay [name=ph_veg]').fill(await page.evaluate(()=>addDays(ymd(),-15)));await page.locator('.overlay [data-s]').click();await page.getByText('Pflanzen im Zelt wurden inzwischen geändert. Bitte neu öffnen',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>[get('plant').envId,get('plant').notes]),['b','Neu vom zweiten Gerät']);await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>editLog(get('log')));await page.evaluate(async()=>{await putFormItems([{...get('log'),note:'Neue Notiz vom zweiten Gerät',photos:['new-photo']}])});
 await page.locator('.overlay [name=note]').fill('Alte Notiz editiert');await page.locator('.overlay [data-s]').click();await page.getByText('Dieser Eintrag wurde inzwischen geändert. Bitte neu öffnen',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>[get('log').note,get('log').photos]),['Neue Notiz vom zweiten Gerät',['new-photo']]);
}));
test('1.0.52 invalid pH and EC are rejected without losing form input',()=>isolated(async page=>{
 await page.evaluate(()=>editLog({envId:'a',plantIds:['plant'],acts:['feed']}));await page.locator('.overlay [name=w_ph]').fill('99');await page.locator('.overlay [name=w_ec]').fill('-1200');await page.locator('.overlay [data-s]').click();await page.getByText('pH muss zwischen 0 und 14 liegen',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>all('log').filter(l=>l.acts.includes('feed')).length),0);assert.equal(await page.locator('.overlay [name=w_ec]').inputValue(),'-1200');
 await page.locator('.overlay [name=w_ph]').fill('6');await page.locator('.overlay [data-s]').click();await page.getByText('EC muss bei 0 oder höher liegen',{exact:true}).waitFor();
 await page.locator('.overlay [name=w_ec]').fill('1200');await page.locator('.overlay [name=w_rph]').fill('-1');await page.locator('.overlay [data-s]').click();await page.getByText('Runoff-pH muss zwischen 0 und 14 liegen',{exact:true}).waitFor();await page.locator('.overlay [name=w_rph]').fill('6');await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('log').find(l=>l.acts.includes('feed')).water.ec),1200);
}));
test('1.0.52 pH and EC validation also covers mixes, plan targets and quick reminders',()=>isolated(async page=>{
 await page.evaluate(()=>editMix());await page.locator('.overlay [name=name]').fill('Prüfmix');await page.locator('.overlay [name=mph]').fill('99');await page.locator('.overlay [data-s]').click();await page.getByText('pH muss zwischen 0 und 14 liegen',{exact:true}).waitFor();await page.locator('.overlay [name=mph]').fill('6');await saveSheet(page);
 await page.evaluate(()=>editPlan());await page.locator('.overlay [name=pname]').fill('Prüfplan');await page.locator('.overlay [name=pbase]').fill('-10');await page.locator('.overlay [data-s]').click();await page.getByText('Ausgangs-EC muss bei 0 oder höher liegen',{exact:true}).waitFor();await page.locator('.overlay [name=pbase]').fill('400');await page.locator('.overlay [data-f=ecmin]').fill('-5');await page.locator('.overlay [data-s]').click();await page.getByText('Ziel-EC muss bei 0 oder höher liegen',{exact:true}).waitFor();await page.locator('.overlay [data-f=ecmin]').fill('1200');await page.locator('.overlay [data-f=phmax]').fill('15');await page.locator('.overlay [data-s]').click();await page.getByText('pH muss zwischen 0 und 14 liegen',{exact:true}).waitFor();await page.locator('.overlay [data-f=phmax]').fill('6');await saveSheet(page);
 await page.evaluate(async()=>{await putFormItems([{id:'old-mix',type:'mix',name:'Ungültiger alter Mix',ph:99,items:[]},{id:'feed-task',type:'task',title:'Düngen',act:'feed',envId:'a',mixId:'old-mix',done:false}]);toggleTask('feed-task')});
 await page.locator('.overlay [name=w_ph]').waitFor();assert.equal(await page.evaluate(()=>get('feed-task').done),false);await page.locator('.overlay [name=w_ph]').fill('6');await saveSheet(page);assert.equal(await page.evaluate(()=>get('feed-task').done),true);
}));
test('1.0.52 missing backup photos require explicit incomplete export',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{...get('log'),photos:['unavailable-photo']}]);window.backupOperation=exportData()});
 await page.locator('.dlgbg').getByText(/1 Foto fehlt/).waitFor();await answerDialog(page,'no');await page.evaluate(()=>window.backupOperation);
 await page.getByText('Backup abgebrochen',{exact:true}).waitFor();
 await page.evaluate(()=>{window.backupOperation=exportData()});await page.locator('.dlgbg').waitFor();const download=page.waitForEvent('download');await answerDialog(page,'ok');const file=await download;await page.evaluate(()=>window.backupOperation);
 const data=JSON.parse(fs.readFileSync(await file.path(),'utf8'));assert.match(file.suggestedFilename(),/unvollstaendig/);assert.deepEqual(data.missingPhotos,['unavailable-photo']);
}));
test('1.0.52 backup restore abort rolls back records, photos and outbox and can be retried',()=>isolated(async page=>{
 await page.evaluate(()=>{window.backupJSON=JSON.stringify({app:'growbuch',version:2,items:[{id:'restored',type:'plant',name:'Wiederhergestellt',envId:'a',phases:{veg:ymd()},cover:'restore-photo',updated:123}],photos:{'restore-photo':'data:image/png;base64,eA=='}});
  window.originalTransaction=idb.transaction.bind(idb);idb.transaction=(stores,mode)=>{const tx=originalTransaction(stores,mode);if(Array.isArray(stores)&&stores.includes('items')&&stores.includes('outbox')&&mode==='readwrite')queueMicrotask(()=>tx.abort());return tx};
  window.importPromise=importData(new File([backupJSON],'backup.json',{type:'application/json'}))});
 await answerDialog(page,'ok');await page.evaluate(()=>window.importPromise);await page.getByText('Backup konnte nicht gespeichert werden. Es wurde nichts übernommen.',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>[!!get('restored'),mem.photos.has('restore-photo'),outbox.has('i:restored'),outbox.has('p:restore-photo')]),[false,false,false,false]);
 await page.evaluate(()=>{idb.transaction=originalTransaction;window.importPromise=importData(new File([backupJSON],'backup.json',{type:'application/json'}))});await answerDialog(page,'ok');await page.evaluate(()=>window.importPromise);
 await page.reload();await page.locator('.tabbar').waitFor();assert.deepEqual(await page.evaluate(async()=>[get('restored').updated,!!await getPhoto('restore-photo'),outbox.has('i:restored')]),[123,true,true]);
}));
test('1.0.52 deleting a completed diary entry reopens its reminder atomically',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'clean1',type:'task',title:'Gründliche Reinigung',envId:'dry',due:ymd(),act:'clean',done:false,repeat:0}]);await toggleTask('clean1');editLog(get(get('clean1').logId))});
 const id=await page.evaluate(()=>get('clean1').logId);await page.locator('.overlay [data-del-top]').click();await page.locator('.dlgbg').getByText(/Erinnerung wird wieder geöffnet/).waitFor();await answerDialog(page,'no');assert.equal(await page.evaluate(()=>get('clean1').done),true);
 await page.locator('.overlay [data-del-top]').click();await answerDialog(page,'ok');await page.locator('.overlay').waitFor({state:'hidden'});
 assert.deepEqual(await page.evaluate(id=>[get('clean1').done,get('clean1').logId,!!get(id)],id),[false,null,false]);
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>get('clean1').done),false);
}));
test('1.0.52 concurrent offline consumption exposes deficit and supports correction',()=>isolated(async page=>{
 await page.evaluate(async()=>{const p={id:'stock',type:'stockProduct',name:'Messartikel',unit:'Stück'};await putFormItems([p,stockMoveRecord(p,10,'in')]);editStockMove('stock','out')});await page.locator('.overlay [name=amount]').fill('8');await saveSheet(page);
 await page.evaluate(async()=>{const m=stockMoveRecord(get('stock'),-8,'out','Zweites offline Gerät');await applyRow({id:m.id,data:{...m,updated:Date.now()},type:m.type,deleted:false,updated_at:new Date().toISOString()});go({v:'inventory',tab:'stock'})});
 assert.deepEqual(await page.evaluate(()=>[stockBalance('stock'),stockDeficit('stock'),stockMoves('stock').filter(m=>m.amount===-8).length]),[0,6,2]);
 const card=page.locator('[data-product-id=stock]');assert.match(await card.locator('[data-stock-deficit]').innerText(),/6 Stück/);await page.evaluate(()=>tab('today'));await page.locator('[data-stock-conflict]').waitFor();await page.evaluate(()=>go({v:'inventory',tab:'stock'}));
 await card.getByRole('button',{name:'Bestand korrigieren',exact:true}).first().click();await page.locator('.overlay [name=amount]').fill('0');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[stockBalance('stock'),stockDeficit('stock'),stockMoves('stock').filter(m=>m.amount===-8).length]),[0,0,2]);
}));
test('1.0.52 room climate measurement can be removed after confirmation',()=>isolated(async page=>{
 await page.evaluate(()=>editRoomMeasurement());await page.locator('.overlay [name=temp]').fill('24');await page.locator('.overlay [name=rh]').fill('45');await saveSheet(page);await page.evaluate(()=>go({v:'roomClimate'}));await page.locator('[data-room-measurement]').getByRole('button',{name:'Bearbeiten'}).click();
 await page.locator('[data-remove-room-measurement]').click();await answerDialog(page,'no');assert.equal(await page.evaluate(()=>roomMeasurements().length),1);
 await page.locator('[data-remove-room-measurement]').click();await answerDialog(page,'ok');await page.locator('.overlay').waitFor({state:'hidden'});await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>roomMeasurements().length),0);
}));
test('1.0.52 strain rename keeps microscope group and individual history',()=>isolated(async page=>{
 await page.evaluate(async()=>{const p={...get('plant'),strain:'Altname'},st={id:'strain1',type:'strain',name:'Altname'};await putFormItems([p,st,{id:'micro-old',type:'microscopy',envId:'a',strainKey:'altname',plantIds:['plant'],captured:nowLocal(),created:new Date().toISOString(),photos:[],original:'photo-1',thumb:'photo-1'}]);editStrain(get('strain1'))});
 await page.locator('.overlay [name=name]').fill('Neuname');await saveSheet(page);await page.reload();await page.locator('.tabbar').waitFor();assert.deepEqual(await page.evaluate(()=>[get('plant').strain,strainMicroscopy('a',microStrainKey(get('plant'))).length,microscopyOf('plant').length,get('micro-old').strainKey]),['Neuname',1,1,'neuname']);
}));


async function harvestVia(page,c,pick,date){
 await page.evaluate(c=>{stageFlow('drying',c)},c);await page.locator('.overlay .hrow').first().waitFor();
 for(const row of await page.locator('.overlay .hrow').all()){const on=await row.locator('.chk').evaluate(b=>b.classList.contains('on'));if(on!==pick.includes(await row.getAttribute('data-pid')))await row.locator('.chk').click()}
 if(date)await page.locator('.overlay [name=date]').fill(date);await saveSheet(page);
}
test('Ernte 22.12: alte Teil-Ernte bleibt aus dem nächsten Run, Umzug ins Trockenzelt bucht die Ernte, keine Vorauswahl ohne Zelt',()=>isolated(async page=>{
 const day=n=>page.evaluate(n=>addDays(ymd(),n),n);
 await page.evaluate(async()=>{await putFormItems(['p1','p2'].map(id=>({id,type:'plant',name:id,envId:'a',strain:'Alt',phases:{flower:addDays(ymd(),-120)}})))});
 await harvestVia(page,{envId:'a'},['p1'],await day(-60));
 // Restpflanze zieht ohne Ernte um: der erste Zyklus in Zelt A endet nie regulär
 await page.evaluate(async()=>{const p=get('p2');await putFormItems([{...p,envId:'b'},plantMoveLog(p,'b',addDays(ymd(),-59)+'T10:00')])});
 await page.evaluate(async()=>{await putFormItems([{id:'p3',type:'plant',name:'p3',envId:'a',strain:'Neu',phases:{flower:addDays(ymd(),-50)}}])});
 await harvestVia(page,{envId:'a'},['p3']);
 const runA=await page.evaluate(()=>all('tentRun').find(r=>r.envId==='a'));
 assert.deepEqual([runA.plantIds,runA.firstHarvestDate.slice(0,10)],[['p3'],await page.evaluate(()=>ymd())]);
 // Eine echte Teil-Ernte desselben Zyklus zählt weiterhin zum Run
 await page.evaluate(async()=>{await putFormItems(['q1','q2'].map(id=>({id,type:'plant',name:id,envId:'b',phases:{flower:addDays(ymd(),-30)}})))});
 await harvestVia(page,{envId:'b'},['q1'],await day(-6));
 await harvestVia(page,{envId:'b'},['p2','q2'],await day(-2));
 assert.deepEqual(await page.evaluate(()=>{const r=all('tentRun').find(r=>r.envId==='b');return [r.plantIds.sort(),r.firstHarvestDate.slice(0,10)]}),[['p2','q1','q2'],await day(-6)]);
 // Teil-Ernte nicht hinter die Schluss-Ernte, Schluss-Ernte nicht vor die Teil-Ernte
 const [finalB,partB]=await page.evaluate(()=>all('log').filter(l=>isHarvestLog(l)&&l.fromEnvs.b).sort(byDate).map(l=>l.id));
 await page.evaluate(id=>editHarvestBooking(id),partB);await page.locator('.overlay [name=date]').fill(await day(-1));await page.locator('.overlay [data-s]').click();
 await page.getByText('Eine Teil-Ernte darf nicht nach der Schluss-Ernte ihres Runs liegen',{exact:true}).waitFor();await page.locator('.overlay [data-x]').click();
 await page.evaluate(id=>editHarvestBooking(id),finalB);await page.locator('.overlay [name=date]').fill(await day(-7));await page.locator('.overlay [data-s]').click();
 await page.getByText('Die Schluss-Ernte darf nicht vor einer Teil-Ernte desselben Runs liegen',{exact:true}).waitFor();await page.locator('.overlay [data-x]').click();
 await page.evaluate(id=>editHarvestBooking(id),partB);await page.locator('.overlay [name=date]').fill(await day(-3));await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('tentRun').find(r=>r.envId==='b').firstHarvestDate.slice(0,10)),await day(-3));
 // Blühende Pflanze per Menü ins Trockenzelt: Ernte-Dialog mit diesem Trockenzelt
 await page.evaluate(async()=>{await putFormItems([{id:'dry2',type:'env',kind:'dry',name:'Trocken 2'},{id:'m1',type:'plant',name:'m1',envId:'a',phases:{flower:addDays(ymd(),-40)}},{id:'m2',type:'plant',name:'m2',envId:'a',phases:{flower:addDays(ymd(),-40)}}]);go({v:'plant',id:'m1'});plantMenu()});
 await page.locator('.dlgbg [data-k=move]').click();await page.locator('.dlgbg [data-k=dry2]').click();await page.locator('.overlay .hrow').first().waitFor();
 assert.equal(await page.locator('.overlay [name=to]').inputValue(),'dry2');assert.equal(await page.evaluate(()=>get('m1').envId),'a');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[get('m1').envId,curPhase(get('m1')).k,all('log').filter(l=>isHarvestLog(l)&&l.plantIds.includes('m1')).length]),['dry2','drying',1]);
 // Pflanze bearbeiten verweigert den Umzug ohne Ernte
 await page.evaluate(()=>editPlant(get('m2')));await page.locator('.overlay [name=envId]').selectOption('dry');await page.locator('.overlay [data-s]').click();
 await page.getByText('Bitte Ernten verwenden, um die Pflanze ins Trockenzelt zu bringen',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>get('m2').envId),'a');await page.locator('.overlay [data-x]').click();
 // Früher ohne Ernte verschobene Pflanze lässt sich im Trockenzelt ernten
 await page.evaluate(async()=>{await putFormItems([{...get('m2'),envId:'dry'}]);go({v:'plant',id:'m2',tab:'info'})});
 await page.locator(`button[onclick*="stageFlow('drying'"]`).click();assert.equal(await page.locator('.overlay [name=to]').inputValue(),'dry');await saveSheet(page);
 assert.equal(await page.evaluate(()=>curPhase(get('m2')).k),'drying');
 // Ohne Zelt- oder Pflanzenkontext ist nichts vorausgewählt
 await page.evaluate(async()=>{await putFormItems([{id:'n1',type:'plant',name:'n1',envId:'a',phases:{flower:addDays(ymd(),-10)}},{id:'n2',type:'plant',name:'n2',envId:'b',phases:{flower:addDays(ymd(),-10)}}]);go({v:'today'});stageFlow('drying',ctx())});
 await page.locator('.overlay .hrow').first().waitFor();assert.equal(await page.locator('.overlay .hrow .chk.on').count(),0);
 await page.locator('.overlay [data-s]').click();await page.getByText('Keine Pflanze ausgewählt',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>curPhase(get('n1')).k),'flower');
 await page.locator('.overlay [data-x]').click();await page.evaluate(()=>{go({v:'env',id:'a'});stageFlow('drying',ctx())});await page.locator('.overlay .hrow').first().waitFor();
 assert.deepEqual(await page.evaluate(()=>$$('.overlay .hrow .chk.on').map(b=>b.closest('.hrow').dataset.pid)),['n1']);
}));

test('Icons 1.0.57: every list, reminder and diary line carries one matching bundled symbol',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'ic-plan',type:'plan',name:'Plan X',stages:[]},{id:'ic-addon',type:'addon',name:'Zusatz X',options:[]},{id:'ic-mix',type:'mix',name:'Mix X',items:[]},{id:'ic-strain',type:'strain',name:'Sorte X'},
   ...[['inspect','Kontrollieren'],['prune','✂️ Beschneiden'],['env','Messen'],['transplant','Topf'],['feed','Füttern'],['light','Lampe'],['clean','Putzen'],['','Ohne Aktion'],['','🕸️ Netz spannen']].map(([act,title],i)=>({id:'ic-t'+i,type:'task',title,act:act||null,envId:'a',due:ymd(),done:false})),
   {id:'ic-net',type:'log',envId:'a',plantIds:['plant'],date:nowLocal(),acts:['net'],note:'',photos:[]},
   {id:'ic-feed',type:'log',envId:'a',plantIds:['plant'],date:nowLocal(),acts:['water','feed'],water:{ph:5.8},nutrients:[{name:'Core',dose:2,unit:'ml/L'}],note:'Nur Text',photos:[]}]);
 });
 for(const [route,key,name] of [['mixes','feed','Mix X'],['plans','plan','Plan X'],['plans','enzyme','Zusatz X'],['strains','strains','Sorte X']]){
  await page.evaluate(v=>go({v}),route);
  assert.equal(await page.locator('.pname').filter({hasText:name}).locator('.ui-symbol').getAttribute('data-symbol'),key);
 }
 for(const [route,key] of [[{v:'garden'},'veg'],[{v:'gallery'},'photo'],[{v:'cal'},'calendar'],[{v:'strains'},'strains'],[{v:'plans'},'plan'],[{v:'mixes'},'feed'],[{v:'pests'},'defense'],[{v:'beneficials'},'beneficial'],[{v:'mildew'},'mildew'],[{v:'compat'},'compat'],[{v:'knowledge'},'knowledge'],[{v:'tutorials'},'tutorials'],[{v:'ai'},'ai'],[{v:'knowledge',id:'dome'},'dome'],[{v:'knowledge',id:'coco-blaetter'},'leafCheck'],[{v:'knowledge',id:'duengervergleich'},'feed'],[{v:'curing'},'curing'],[{v:'runs'},'harvest'],[{v:'archive'},'archive'],[{v:'env',id:'a'},'tent'],[{v:'env',id:'dry'},'dryingTent'],[{v:'plant',id:'plant'},'veg']]){
  await page.evaluate(r=>go(r),route);
  assert.equal(await page.locator('.header-title>.ui-symbol').getAttribute('data-symbol'),key,JSON.stringify(route));
 }
 await page.evaluate(()=>go({v:'env',id:'a'}));
 const symbols=await page.evaluate(()=>$$('.da .dl:not(.done)').map(x=>x.querySelector('.ui-symbol')?.dataset.symbol+':'+x.querySelectorAll('.ui-symbol:not(.climate-humidity)').length));
 assert.deepEqual(symbols.sort(),['inspect','prune','climate','transplant','feed','growLight','clean','reminder','net'].map(k=>k+':1').sort());
 assert.equal(await page.evaluate(()=>get('ic-t1').title),'✂️ Beschneiden','Gespeicherte Titel bleiben unverändert');
 await page.evaluate(()=>go({v:'env',id:'a',tab:'log'}));
 await page.locator('.eline-content').filter({hasText:'Netz gespannt'}).waitFor();
 const feed=page.locator('.log-entry').filter({hasText:'Core'});
 assert.equal(await feed.locator('.eline').filter({hasText:'Core'}).locator('.ui-symbol').count(),1);
 assert.equal(await feed.locator('.note-line .ui-symbol').getAttribute('data-symbol'),'note');
 await page.evaluate(()=>go({v:'more'}));
 assert.doesNotMatch(await page.locator('#app').innerText(),/\p{Emoji_Presentation}/u,'Keine System-Emojis neben den Bildsymbolen');
}));
test('Icons 1.0.57: jar action on the dark drying tent stays readable and harvest choices are named',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'dr',type:'plant',name:'Trocknend',envId:'dry',phases:{flower:addDays(ymd(),-60),drying:addDays(ymd(),-5)}}]);
  setTheme('dark');go({v:'today'});
 });
 const jar=page.locator('.ecard .eqa [data-color=harvest]');
 const ratio=await jar.evaluate(b=>{
  const rgb=c=>{const x=document.createElement('canvas').getContext('2d');x.fillStyle=c;x.fillRect(0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3)};
  const lum=c=>{const [r,g,bl]=rgb(c).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*bl};
  const s=getComputedStyle(b),a=lum(s.color),z=lum(s.backgroundColor);return (Math.max(a,z)+.05)/(Math.min(a,z)+.05);
 });
 assert.ok(ratio>=4.5,'Kontrast '+ratio);
 await jar.click();
 const choice=page.locator('.overlay .hrow .chk');
 assert.equal(await choice.getAttribute('aria-label'),'Trocknend auswählen');
 const before=await choice.getAttribute('aria-pressed');await choice.click();
 assert.notEqual(await choice.getAttribute('aria-pressed'),before);
}));
test('Icons 1.0.57: archived plants show their archive place and German dates',()=>isolated(async page=>{
 await page.evaluate(async()=>{await putFormItems([{id:'old',type:'plant',name:'Fertig',envId:null,archived:true,phases:{flower:'2025-01-10',drying:'2025-03-10',curing:'2025-03-20',done:'2025-04-02'}}]);go({v:'plant',id:'old',tab:'log'})});
 assert.equal(await page.locator('.header-subtitle').innerText(),'Archiv');
 await page.evaluate(()=>go({v:'archive'}));
 const card=await page.locator('.micro-archive-card').innerText();
 assert.match(card,/2\. Apr\.? 2025/);assert.doesNotMatch(card,/2025-04-02/);
}));

test('Backup 1.0.60: photo-by-photo file restores, older files still work, failures are visible',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const cv=document.createElement('canvas');cv.width=cv.height=4;const blob=await new Promise(r=>cv.toBlob(r,'image/png'));
  const ids=Array.from({length:25},(_,i)=>'bk'+i);
  await putFormItems([{id:'bk',type:'log',envId:'a',plantIds:[],date:nowLocal(),acts:[],note:'Zeile 1\nZeile 2 "photos":{',photos:ids}],ids.map(id=>[id,blob]));go({v:'more'})});
 assert.match(await page.locator('[data-backup-status]').innerText(),/Noch kein Backup/);
 const wait=page.waitForEvent('download');await page.getByRole('button',{name:/^Backup exportieren/}).last().click();
 const text=fs.readFileSync(await (await wait).path(),'utf8'),data=JSON.parse(text);
 assert.equal(Object.keys(data.photos).length,25);assert.ok(text.endsWith('\n}}'));
 await page.locator('[data-backup-status]').filter({hasText:/Letztes Backup: heute/}).waitFor();
 for(const json of [text,JSON.stringify(data)]){
  await page.evaluate(async json=>{await clearLocal();window.importPromise=importData(new File([json],'backup.json',{type:'application/json'}))},json);
  assert.match(await page.locator('.dlgbg').innerText(),/25 Fotos importieren/);await answerDialog(page,'ok');await page.evaluate(()=>window.importPromise);
  assert.deepEqual(await page.evaluate(async()=>[get('bk').note,(await req('photos','readonly',s=>s.getAllKeys())).length,(await req('photos','readonly',s=>s.get('bk24'))).type,backupAge()]),['Zeile 1\nZeile 2 "photos":{',25,'image/png',0]);
 }
 // Ein zweites Backup muss trotz gespeicherter Backup-Angabe gelingen
 const again=page.waitForEvent('download');await page.evaluate(()=>exportData());assert.equal(Object.keys(JSON.parse(fs.readFileSync(await (await again).path(),'utf8')).photos).length,25);
 // In den Datensätzen abgeschnittene Datei: nichts übernehmen
 await page.evaluate(async json=>{await clearLocal();await importData(new File([json],'backup.json'))},text.slice(0,text.indexOf('\n')-40));
 await page.getByText('Datei ist kein gültiges oder vollständig lesbares Backup').waitFor();assert.equal(await page.evaluate(()=>mem.items.size),0);
 // Fehler beim Erstellen wird gemeldet und zählt nicht als Backup
 await page.evaluate(async()=>{await put({id:'a',type:'env',kind:'grow',name:'Zelt A'});const original=window.File;window.File=function(){throw new RangeError('zu groß')};try{await exportData()}finally{window.File=original}});
 await page.getByText('Backup fehlgeschlagen. Es wurde keine Datei gesichert.').waitFor();assert.equal(await page.evaluate(()=>backupAge()),null);
}));
test('Backup 1.3.1: damaged files give back everything readable, only after a question',()=>isolated(async page=>{
 await page.evaluate(async()=>{const cv=document.createElement('canvas');cv.width=cv.height=40;const x=cv.getContext('2d');x.fillStyle='#4a6';x.fillRect(3,3,20,20);const blob=await new Promise(r=>cv.toBlob(r,'image/png')),ids=['d0','d1','d2','d3'];
  await putFormItems([{id:'dl',type:'log',envId:'a',plantIds:[],date:nowLocal(),acts:[],photos:ids}],ids.map(id=>[id,blob]))});
 const wait=page.waitForEvent('download');await page.evaluate(()=>exportData());const text=fs.readFileSync(await (await wait).path(),'utf8'),lines=text.split('\n');
 const load=json=>page.evaluate(async json=>{await clearLocal();window.importPromise=importData(new File([json],'backup.json'))},json),state=()=>page.evaluate(async()=>[!!get('dl'),(await req('photos','readonly',s=>s.getAllKeys())).sort().join(),backupAge()]);
 const line2=change=>lines.map((line,i)=>i===2?change(line):line).join('\n');
 for(const [name,json,rest] of [['Ende fehlt',text.slice(0,-30),'d0,d1,d2'],['defekt',line2(l=>l.replace(/base64,.{12}/,'base64,####')),'d0,d2,d3'],['leer',line2(l=>l.replace(/base64,[^"]+/,'base64,')),'d0,d2,d3'],['Zeile kaputt',line2(l=>l.slice(0,30)),'d0,d2,d3']]){
  await load(json);assert.match(await page.locator('.dlgbg').innerText(),/beschädigt oder unvollständig\. 1 Foto fehlt danach/,name);await answerDialog(page,'no');await page.evaluate(()=>window.importPromise);assert.deepEqual(await state(),[false,'',null],name+': ohne Zustimmung nichts');
  await load(json);await answerDialog(page,'ok');await page.evaluate(()=>window.importPromise);assert.deepEqual(await state(),[true,rest,null],name);
 }
 // The intact file adds the missing picture later, Windows line ends are no damage
 await page.evaluate(json=>{window.importPromise=importData(new File([json],'backup.json'))},text.replace(/\n/g,'\r\n'));assert.doesNotMatch(await page.locator('.dlgbg').innerText(),/Achtung/);await answerDialog(page,'ok');await page.evaluate(()=>window.importPromise);assert.deepEqual(await state(),[true,'d0,d1,d2,d3',0]);
 // An empty picture is reported while exporting
 await page.evaluate(async()=>{await putPhoto(new Blob([],{type:'image/jpeg'}),'d1');window.backupOperation=exportData()});await page.locator('.dlgbg').getByText(/1 Foto fehlt oder ist nicht lesbar/).waitFor();await answerDialog(page,'no');await page.evaluate(()=>window.backupOperation);
}));
test('Backup 1.3.1: photos still on this device go back to the cloud with their restored entry',()=>isolated(async page=>{
 await page.evaluate(async()=>{const b=new Blob(['bild'],{type:'image/png'});await putFormItems([{...get('log'),photos:['da']},{id:'weg',type:'log',envId:'a',plantIds:[],date:nowLocal(),acts:[],photos:['lokal']}],[['da',b],['lokal',b]])});
 const wait=page.waitForEvent('download');await page.evaluate(()=>exportData());const text=fs.readFileSync(await (await wait).path(),'utf8');
 // Deleted on another device: the record is gone here, the picture file is still stored
 await page.evaluate(async json=>{mem.items.delete('weg');await req('items','readwrite',s=>s.delete('weg'));outbox.clear();window.importPromise=importData(new File([json],'backup.json'))},text);await answerDialog(page,'ok');await page.evaluate(()=>window.importPromise);
 assert.deepEqual(await page.evaluate(()=>[!!get('weg'),outbox.get('p:lokal')?.del,outbox.has('p:lokal'),outbox.has('p:da')]),[true,undefined,true,false],'Nur Fotos übernommener Einträge werden neu hochgeladen');
}));
test('Backup 1.0.60: reminder after two weeks and backup offer before deleting everything',()=>isolated(async page=>{
 assert.equal(await page.locator('[data-backup-reminder]').count(),0);
 await page.evaluate(async()=>{await put({...get('log'),date:addDays(ymd(),-20)+'T10:00'});render()});
 assert.match(await page.locator('[data-backup-reminder]').innerText(),/Noch kein Backup/);
 await page.evaluate(async()=>{await put({id:'backup-info',type:'backupInfo',at:addDays(ymd(),-13)+'T10:00'});render()});assert.equal(await page.locator('[data-backup-reminder]').count(),0);
 await page.evaluate(async()=>{await put({id:'backup-info',type:'backupInfo',at:addDays(ymd(),-14)+'T10:00'});render()});assert.match(await page.locator('[data-backup-reminder]').innerText(),/vor 14 Tagen/);
 await page.evaluate(()=>{window.wipePromise=wipe()});const wait=page.waitForEvent('download');await answerDialog(page,'backup');await wait;await page.evaluate(()=>window.wipePromise);
 assert.ok(await page.evaluate(()=>get('plant')&&backupAge()===0));
 await page.evaluate(()=>{window.wipePromise=wipe()});await answerDialog(page,'ok');await page.evaluate(()=>window.wipePromise);assert.equal(await page.evaluate(()=>mem.items.size),0);
}));
test('Zusatzplan 1.0.60: due additives are never booked without an explicit answer',()=>isolated(async page=>{
 await page.evaluate(async()=>{await put({id:'enz',type:'addon',name:'Enzyme',interval:7,tank:40,options:[{name:'CANNAZYM',dose:2.5},{name:'HESI PowerZyme',dose:2.5}]});await put({...get('a'),addonIds:['enz']});render()});
 const open=()=>page.evaluate(()=>editLog({envId:'a',acts:['feed']})),feeds=()=>page.evaluate(()=>all('log').filter(l=>(l.acts||[]).includes('feed')).sort((a,b)=>a.updated-b.updated).map(l=>[(l.addons||[]).map(a=>a.product).join(),(l.nutrients||[]).map(n=>n.name).join()]));
 await open();assert.equal(await page.locator('[data-addon] .chip.on').count(),0);
 await page.locator('.overlay [data-s]').click();await page.keyboard.press('Escape');assert.equal(await page.locator('.overlay').count(),1);assert.deepEqual(await feeds(),[]);
 await page.locator('.overlay [data-s]').click();await answerDialog(page,'none');await page.locator('.overlay').waitFor({state:'hidden'});assert.deepEqual(await feeds(),[['','']]);
 assert.equal(await page.evaluate(()=>addonStatus(get('a'),get('enz')).due),true);
 await open();await page.locator('.overlay [data-s]').click();await answerDialog(page,'"1"');await page.locator('.overlay').waitFor({state:'hidden'});
 assert.deepEqual((await feeds())[1],['HESI PowerZyme','HESI PowerZyme']);
 // Nicht fällig: keine Rückfrage
 await open();await saveSheet(page);assert.equal((await feeds()).length,3);
}));
test('Design 1.0.60: dark labels are readable and plant numbers stay visible',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{await put({id:'long',type:'plant',name:'Strawberry Banana Cheesecake 12',envId:'a',phases:{veg:addDays(ymd(),-5)}});await put({id:'drying',type:'plant',name:'Trocknend',envId:'dry',phases:{drying:addDays(ymd(),-3)}});for(const [id,tone] of [['a','teal'],['b','indigo'],['dry','brown']])await put({...get(id),colorTone:tone});setTheme('dark');go({v:'env',id:'dry',tab:'plants'})});
 const contrast=selector=>page.locator(selector).evaluateAll(nodes=>{const L=c=>{const f=c.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]},P=s=>{const v=s.match(/[\d.]+/g).map(Number);return s.startsWith('color(srgb')?[v[0]*255,v[1]*255,v[2]*255,v[3]??1]:[...v.slice(0,3),v[3]??1]};
  return nodes.map(n=>{let x=n;while(P(getComputedStyle(x).backgroundColor)[3]<.8)x=x.parentElement;const a=L(P(getComputedStyle(n).color)),b=L(P(getComputedStyle(x).backgroundColor));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)})});
 for(const value of await contrast('.card.tent-surface .pill'))assert.ok(value>=4.5,'Trocknungs-Pille '+value);
 await page.evaluate(()=>go({v:'today'}));const heads=await contrast('.tent-col-head>span');assert.ok(heads.length);for(const value of heads)assert.ok(value>=4.5,'Zeltname '+value);
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),'dark');
 await page.evaluate(()=>{ls.set('gwj.gtab','envs');go({v:'garden'})});
 const number=page.locator('.pmname').filter({hasText:'Strawberry'}).locator('b');assert.equal(await number.innerText(),'12');
 assert.ok(await number.evaluate(n=>{const a=n.getBoundingClientRect(),b=n.closest('.pmini').getBoundingClientRect();return a.width>0&&a.right<=b.right+1}));
}));

// Zwei Geräte an einer nachgebauten Cloud (checks/cloud-sim.cjs)
const {Cloud,device}=require('./cloud-sim.cjs');
async function twoDevices(run){
 const cloud=new Cloud(),contexts=[],open=async()=>{const ctx=await device(browser,cloud);contexts.push(ctx);return ctx.tab()};
 try{
  const A=await open();
  await A.evaluate(async()=>{const flower=addDays(ymd(),-30);await putFormItems([{id:'e1',type:'env',kind:'grow',name:'Blühzelt 1',schedule:'12/12',colorTone:'teal'},{id:'d1',type:'env',kind:'dry',name:'Trockenzelt',colorTone:'brown'},{id:'p1',type:'plant',name:'P1',envId:'e1',phases:{veg:addDays(flower,-20),flower}},{id:'t1',type:'task',title:'Entlauben',envId:'e1',due:ymd(),repeat:7,done:false}]);render()});
  await A.sync();const B=await open();await run(A,B,cloud,contexts);
  assert.deepEqual([...A.errs,...B.errs],[],'Keine unbehandelten Browserfehler');
 }finally{for(const ctx of contexts)await ctx.close()}
}
const harvestOn=page=>page.evaluate(async()=>{const p=get('p1');await putFormItems([{...p,envId:'d1',phases:{...p.phases,drying:ymd()}}])});

test('Sync 1.0.81: ticking the same reminder on two devices books one diary entry',()=>twoDevices(async(A,B)=>{
 await A.evaluate(()=>putFormItems([{id:'t2',type:'task',title:'Beschneiden',act:'prune',envId:'e1',due:ymd(),repeat:7,done:false},{id:'t3',type:'task',title:'Reinigen',act:'clean',envId:'e1',due:ymd(),repeat:7,done:false}]));
 await A.sync();await B.sync();await A.offline(true);await B.offline(true);
 for(const page of [A,B])await page.evaluate(async()=>{await toggleTask('t2');await toggleTask('t3')});
 await A.offline(false);await B.offline(false);await A.sync();await B.sync();await A.sync();
 const read=page=>page.evaluate(()=>({logs:all('log').map(l=>l.acts.join()).sort(),open:all('task').filter(t=>!t.done&&t.act).map(t=>t.act+dayDiff(ymd(),t.due)).sort()}));
 const once={logs:['clean','train'],open:['clean7','prune7']};assert.deepEqual(await read(A),once);assert.deepEqual(await read(B),once);
 // Behaltene Einträge werden beim erneuten Abhaken nicht überschrieben
 const reopen=A.evaluate(()=>toggleTask('t2'));await answerDialog(A,'keep');await reopen;await A.evaluate(()=>toggleTask('t2'));
 assert.equal(await A.evaluate(()=>all('log').filter(l=>l.acts.includes('train')).length),2);
}));

test('Sync 1.0.81: a photo that became a cover elsewhere survives deleting its diary entry',()=>twoDevices(async(A,B,cloud)=>{
 await A.evaluate(async()=>{const c=document.createElement('canvas');c.width=c.height=8;const blob=await new Promise(r=>c.toBlob(r,'image/jpeg'));await putFormItems([{id:'foto-log',type:'log',envId:'e1',plantIds:['p1'],date:nowLocal(),acts:['photo'],photos:['titel','rest']}],[['titel',blob],['rest',blob]])});
 await A.sync();await B.sync();await A.offline(true);
 await B.evaluate(()=>putFormItems([{...get('p1'),cover:'titel'}]));await B.sync();await A.evaluate(()=>deleteDiaryEntry(get('foto-log')));
 await A.offline(false);await A.sync();
 assert.deepEqual([...cloud.photos.keys()],['u/titel.jpg']);assert.equal(await A.evaluate(()=>[...outbox.keys()].length),0);
 assert.equal(await A.evaluate(async()=>!!await photoURL('titel')),true);
}));

test('Anmeldung 1.0.81: Abmelden gilt nur für dieses Gerät und klappt auch ohne Netz',()=>isolated(async page=>{
 await withCloud(page,[]);
 const signOutWith=async online=>{await page.evaluate(online=>{window.calls=[];Object.defineProperty(navigator,'onLine',{get:()=>online,configurable:true});session={user:{id:'u1',email:'a@b.c'}};ls.set('gwj-auth','x');ls.set('gwj.syncedUser','u1');sb.auth.signOut=async o=>{calls.push(o);return{error:{message:'Failed to fetch'}}};signOut()},online);
  await answerDialog(page,'ok');return page.evaluate(()=>({calls,stored:ls.get('gwj-auth'),session,text:syncText(),user:ls.get('gwj.syncedUser')}))};
 assert.deepEqual(await signOutWith(true),{calls:[{scope:'local'}],stored:null,session:null,text:'☁️ Nicht angemeldet',user:'u1'});
 assert.deepEqual(await signOutWith(false),{calls:[],stored:null,session:null,text:'☁️ Nicht angemeldet',user:'u1'});
}));

test('Anmeldung 1.0.81: ohne Antwort der Cloud und beim Abbrechen wird nichts vermischt',()=>isolated(async page=>{
 await withCloud(page,[{id:'fremd',data:{id:'fremd',type:'env',kind:'grow',name:'Cloudzelt',colorTone:'teal',updated:1}}]);
 const state=()=>page.evaluate(()=>({session:!!session,wartend:outbox.size,hoch:cloud.log.upserts.length,cloudzelt:!!get('fremd'),toast:$('.toast')?.textContent}));
 await page.evaluate(async()=>{sb.auth.signOut=async()=>({});window.from=sb.from;sb.from=()=>({select(){return this},eq:async()=>({count:null,error:{message:'offline'}})});await afterLogin()});
 assert.deepEqual(await state(),{session:false,wartend:0,hoch:0,cloudzelt:false,toast:'Cloud nicht erreichbar. Bitte später noch einmal anmelden.'});
 await page.evaluate(()=>{sb.from=from;session={user:{id:'u1'}};window.done=afterLogin()});await page.locator('.dlgbg').waitFor();
 await page.evaluate(()=>syncNow());assert.equal((await state()).cloudzelt,false,'Während der Rückfrage ruht der Abgleich');
 await answerDialog(page,'no');await page.evaluate(()=>done);
 assert.deepEqual(await state(),{session:false,wartend:0,hoch:0,cloudzelt:false,toast:'Nicht angemeldet. Es wurde nichts geändert.'});
}));

test('Anmeldung 1.0.81: abgelaufene Anmeldung ohne Netz zählt weiter als angemeldet und verbindet sich von selbst',()=>isolated(async page=>{
 await withCloud(page,[{id:'neu',data:{id:'neu',type:'env',kind:'grow',name:'Neu aus der Cloud',colorTone:'teal',updated:1}}]);
 const offline=await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{get:()=>window.online,configurable:true});window.online=false;session=null;ls.set('gwj-auth','x');ls.set('gwj.syncedUser','u1');ls.set('gwj.email','a@b.c');tab('more');return{text:syncText(),mail:$('#app').innerText.includes('a@b.c'),login:$('#app').innerText.includes('Konto erstellen')}});
 assert.deepEqual(offline,{text:'📴 Offline · 0 Änderungen warten',mail:true,login:false});
 await page.evaluate(()=>{sb.auth.getSession=async()=>({data:{session:{user:{id:'u1',email:'a@b.c'}}}});window.online=true;return syncNow()});
 await page.waitForFunction(()=>!!get('neu'));assert.equal(await page.evaluate(()=>!!session),true);
}));

test('Bedienung 1.0.81: jedes Eingabefeld hat einen Namen für Vorlesefunktion und Fehlermeldung',async()=>{
 const missing=[];
 for(const file of ['index.html',...fs.readdirSync(root).filter(name=>name.endsWith('.js')&&name!=='sw.js')]){
  const source=fs.readFileSync(path.join(root,file),'utf8');
  for(const m of source.matchAll(/<(?:select|textarea|input)\b[^>]*>/g)){
   if(/aria-label|placeholder|hidden|readonly|type="(?:checkbox|radio|file)"/.test(m[0]))continue;
   const before=source.slice(Math.max(0,m.index-600),m.index);if(before.lastIndexOf('<label')<=before.lastIndexOf('</label'))missing.push(`${file}: ${m[0].slice(0,90)}`);
  }
 }
 assert.deepEqual(missing,[]);
});

test('Bedienung 1.0.81: nach Seitenaufbau und Formular bleibt der Tastaturfokus auf demselben Knopf',()=>isolated(async page=>{
 const focused=()=>page.evaluate(()=>(document.activeElement.getAttribute('aria-label')||document.activeElement.textContent).trim());
 await page.evaluate(()=>go({v:'env',id:'a',tab:'plants'}));
 await page.locator('.tab[data-tab=log]').press('Enter');assert.equal(await focused(),'Tagebuch');assert.equal(await page.locator('.tab.on').getAttribute('data-tab'),'log');
 await page.evaluate(()=>tabTo('plants'));await page.locator('[aria-label="Woche zurück"]').press('Enter');assert.equal(await focused(),'Woche zurück');
 await page.evaluate(()=>tab('today'));await page.locator('.header-task-heading button').press('Enter');await page.locator('.overlay [name=title]').fill('Lüfter prüfen');await saveSheet(page);
 assert.equal(await focused(),'+ Erinnerung');
}));

test('Sync 1.0.61: offline edits and a harvest on another device are both kept',()=>twoDevices(async(A,B,cloud)=>{
 await A.offline(true);await harvestOn(B);await B.sync();
 await A.waitForTimeout(20);await A.evaluate(async()=>{await putFormItems([{...get('p1'),notes:'riecht gut',name:'A'}])});
 // Der gemeinsame Ausgangsstand übersteht einen Neustart ohne Netz
 await A.evaluate(async()=>{const op=(await req('outbox','readonly',s=>s.getAll())).find(o=>o.id==='p1');if(JSON.parse(op.base).name!=='P1')throw new Error('Ausgangsstand fehlt')});
 // Die geschätzten Geräteuhren weichen unter Last einige Millisekunden ab, „neuer“ braucht deshalb echten Abstand
 await B.waitForTimeout(250);await B.evaluate(async()=>{await putFormItems([{...get('p1'),name:'B, neuer'}])});await B.sync();
 await A.offline(false);await A.sync();await B.sync();
 for(const page of [A,B])assert.deepEqual(await page.evaluate(()=>{const p=get('p1');return[p.envId,p.phases.drying===ymd(),!!p.phases.flower,p.notes,p.name,outbox.size]}),['d1',true,true,'riecht gut','B, neuer',0]);
 // Älterer Bearbeiter, dessen Feld sonst niemand geändert hat, verliert nichts
 await A.evaluate(()=>{window.__online=false;return putFormItems([{...get('e1'),notes:'Lüfter Stufe 5'}])});await A.waitForTimeout(20);
 await B.evaluate(()=>putFormItems([{...get('e1'),lightOn:'17:00',lightOff:'05:00'}]));await B.sync();await A.offline(false);await A.sync();
 assert.deepEqual(await A.evaluate(()=>[get('e1').notes,get('e1').lightOn]),['Lüfter Stufe 5','17:00']);assert.equal(cloud.rows.get('e1').data.notes,'Lüfter Stufe 5');
}));
test('Sync 1.0.61: open dialogs never write an outdated tent or plant back',()=>twoDevices(async(A,B)=>{
 await A.evaluate(()=>{editEquip('e1')});await B.evaluate(()=>putFormItems([{...get('e1'),planId:'plan1',equipment:[{id:'q',type:'fan',name:'AC'}]}]));await B.sync();await A.sync();
 await A.locator('.overlay [data-s]').click();await A.locator('.overlay').waitFor({state:'hidden'});assert.deepEqual(await A.evaluate(()=>[get('e1').planId,get('e1').equipment.length]),['plan1',2]);
 await A.evaluate(()=>{coverDialog(get('p1'),[{id:'f1',date:nowLocal()}])});await harvestOn(B);await B.sync();await A.sync();
 await A.locator('.dlgbg [data-id=f1]').click();assert.deepEqual(await A.evaluate(()=>[get('p1').cover,get('p1').envId,get('p1').phases.drying===ymd()]),['f1','d1',true]);
 await A.evaluate(()=>putFormItems([{id:'m1',type:'mix',name:'Mix',items:[]},{id:'p2',type:'plant',name:'P2',envId:'e1',phases:{seedling:addDays(ymd(),-9)}}]));await A.sync();await B.sync();
 await A.evaluate(()=>{editMix(get('m1'))});await B.evaluate(()=>putFormItems([{...get('m1'),ph:6.1}]));await B.sync();await A.sync();
 await A.locator('.overlay [data-s]').click();await A.getByText('Dieser Mix wurde inzwischen geändert').waitFor();assert.equal(await A.evaluate(()=>get('m1').ph),6.1);await A.locator('.overlay [data-x]').click();
 await A.evaluate(()=>{nextPhase('p2')});await A.locator('.dlgbg').waitFor();await B.evaluate(()=>putFormItems([{...get('p2'),notes:'wichtig'}]));await B.sync();await A.sync();
 await answerDialog(A,'ok');await A.waitForFunction(()=>get('p2').phases.veg);assert.equal(await A.evaluate(()=>get('p2').notes),'wichtig');
}));
test('Sync 1.0.61: the same recurring reminder done twice creates one follow-up',()=>twoDevices(async(A,B)=>{
 await A.offline(true);await B.offline(true);for(const page of [A,B])await page.evaluate(()=>toggleTask('t1'));
 await A.offline(false);await B.offline(false);await A.sync();await B.sync();await A.sync();
 for(const page of [A,B])assert.deepEqual(await page.evaluate(()=>all('task').filter(t=>!t.done).map(t=>t.due===addDays(ymd(),7))),[true]);
 // Wieder öffnen und erneut abhaken legt den Folgetermin genauso wieder an
 await A.evaluate(()=>toggleTask('t1'));assert.deepEqual(await A.evaluate(()=>all('task').filter(t=>!t.done).map(t=>t.id)),['t1']);
 await A.evaluate(()=>toggleTask('t1'));await A.sync();await B.sync();assert.equal(await B.evaluate(()=>all('task').filter(t=>!t.done).length),1);
}));
test('Sync 1.0.61: rejected photos, full storage and paging lose nothing',()=>twoDevices(async(A,B,cloud,contexts)=>{
 await A.evaluate(async()=>{const cv=document.createElement('canvas');cv.width=cv.height=8;const ok=await new Promise(r=>cv.toBlob(r,'image/jpeg'));await putPhoto(new Blob(['kaputt'],{type:'image/tiff'}),'bad');await putPhoto(ok,'gut')});
 await A.sync();assert.deepEqual([...cloud.photos.keys()],['u/gut.jpg']);assert.deepEqual(await A.evaluate(()=>[[...outbox.keys()],!!syncErr]),[['p:bad'],true]);
 // Voller Speicher beim Abruf: nicht als abgeholt merken
 const mark=await B.evaluate(()=>pullMark);await A.evaluate(()=>putFormItems([{id:'x9',type:'log',date:nowLocal(),acts:[],note:'n',envId:'e1',plantIds:[],photos:[]}]));await A.sync();
 await B.evaluate(()=>{window.realPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v,k){if(v&&v.id==='x9')throw new DOMException('voll','QuotaExceededError');return realPut.call(this,v,k)}});
 await B.sync();assert.deepEqual(await B.evaluate(()=>[!!get('x9'),pullMark,!!syncErr]),[false,mark,true]);
 await B.evaluate(()=>{IDBObjectStore.prototype.put=realPut});await B.sync();assert.deepEqual(await B.evaluate(()=>[!!get('x9'),!!syncErr]),[true,false]);
 // Mehr als eine Seite mit gleichem Zeitstempel
 for(let k=0;k<6;k++)cloud.call({op:'upsert',rows:Array.from({length:200},(_,i)=>({id:'n'+k+'-'+i,type:'log',data:{id:'n'+k+'-'+i,type:'log',date:'2026-12-01T10:00',acts:[],updated:1e12},deleted:false}))});
 const at=new Date().toISOString();for(const row of cloud.rows.values())row.updated_at=at;cloud.shuffle=true;
 const ctx=await device(browser,cloud);contexts.push(ctx);const C=await ctx.tab();assert.equal(await C.evaluate(()=>all('log').length),1201);
}));
test('Sync 1.0.61: a second window keeps its own progress and a dead request times out',()=>twoDevices(async(A,B,cloud,contexts)=>{
 // Der verzögerte Abgleich von A darf den zurückgestellten Merker nicht wieder vorstellen
 await A.evaluate(async()=>{clearTimeout(syncTimer);while(syncing)await new Promise(done=>setTimeout(done,20))});
 const old=n=>new Date(Date.now()-n*60e3).toISOString();for(const row of cloud.rows.values())row.updated_at=old(60);
 await A.evaluate(v=>ls.set('gwj.pullSince',v),old(60));await A.reload();await A.locator('.tabbar').waitFor();await A.waitForFunction(()=>cloudReady&&!syncing);
 const second=await contexts[0].tab();
 await B.evaluate(()=>putFormItems([{...get('p1'),name:'Umbenannt'},{id:'neu',type:'log',date:nowLocal(),acts:[],envId:'e1',plantIds:[],photos:[]}]));await B.sync();cloud.rows.get('p1').updated_at=old(8);
 await A.sync();await second.sync();assert.deepEqual([await A.evaluate(()=>get('p1').name),await second.evaluate(()=>get('p1').name)],['Umbenannt','Umbenannt']);
 await A.route('**/haengt',()=>{});assert.equal(await A.evaluate(async()=>{CLOUD_TIMEOUT.data=80;try{await cloudFetch('/haengt');return'Antwort'}catch(e){return e.name}}),'AbortError');
 assert.match(appSource,/createClient\(SB_URL,SB_KEY,\{global:\{fetch:cloudFetch\}/);
}));
test('Start 1.0.61: the open app moves on to the next day and damaged records never block it',async()=>{
 const ctx=await device(browser,new Cloud(),{on:false});try{
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date('2026-12-22T22:50:00+01:00')});await page.goto('http://jonny.test/');await page.locator('.tabbar').waitFor();
  await page.evaluate(async()=>{await putFormItems([{id:'e1',type:'env',kind:'grow',name:'Zelt',schedule:'12/12',lightOn:'17:00',lightOff:'05:00',colorTone:'teal'},{id:'p1',type:'plant',name:'P1',envId:'e1',phases:{flower:'2026-12-01'}}]);render()});
  const text=()=>page.locator('#app').innerText();assert.match(await text(),/22\. Dez/);assert.match(await text(),/T22/);
  await page.evaluate(()=>{editPlant(get('p1'))});await page.clock.runFor(8*3600e3);assert.match(await text(),/22\. Dez/,'Während einer Eingabe bleibt die Ansicht stehen');
  await page.locator('.overlay [data-x]').click();await page.clock.runFor(21e3);assert.match(await text(),/23\. Dez/);assert.match(await text(),/T23/);assert.match(await text(),/Licht\s+aus/);
  const bad={id:'kaputt',type:'log',envId:'e1',plantIds:[],acts:['env'],env:{temp:20,rh:50},photos:[],updated:1};
  await page.evaluate(bad=>{window.importPromise=importData(new File([JSON.stringify({app:'growbuch',version:2,items:[bad,{...bad,id:'heil',date:'2026-12-20T10:00'}],photos:{}})],'b.json'))},bad);
  await answerDialog(page,'ok');await page.getByText('1 beschädigte übersprungen').waitFor();assert.ok(await page.evaluate(()=>get('heil')&&!get('kaputt')));
  // Auch ein früher schon übernommener defekter Eintrag darf den Start nicht verhindern
  await page.evaluate(bad=>req('items','readwrite',s=>s.put(bad)),bad);await page.reload();await page.locator('.tabbar').waitFor();assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});

const BENEFICIAL_SEED=async page=>page.evaluate(async()=>{
 await putFormItems([
  {id:'bz',type:'env',kind:'grow',name:'Blühzelt 9',size:'120×240×200',schedule:'12/12',lightOn:'17:00',lightOff:'05:00'},
  {id:'b1',type:'plant',name:'B1',envId:'bz',phases:{flower:addDays(ymd(),-10)}},{id:'b2',type:'plant',name:'B2',envId:'bz',phases:{flower:addDays(ymd(),-10)}},
  {id:'bk',type:'log',envId:'bz',plantIds:[],date:addDays(ymd(),-1)+'T12:00',acts:['env'],env:{temp:24,rh:50},photos:[]}]);
 go({v:'env',id:'bz',tab:'plants'})});
const addLog=(page,log)=>page.evaluate(log=>putFormItems([{type:'log',envId:'bz',plantIds:['b1','b2'],acts:['inspect'],photos:[],...log,date:addDays(ymd(),-log.ago)+'T10:00'}]),log);
const openFold=(page,selector)=>page.locator(selector+' > summary').first().click();
const openPests=page=>page.evaluate(()=>openFindings(get('bz')).map(f=>f.pest+':'+(f.sure?'sure':'suspect')).sort());
test('Beneficials: findings open, get confirmed and close per plant',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);assert.deepEqual(await openPests(page),[]);
 await addLog(page,{id:'alt',ago:30,finding:{result:'sure',pests:['aphids']}});await addLog(page,{id:'v',ago:6,acts:['problem'],problems:['Spinnmilben','Blattläuse','Kaliummangel']});
 assert.deepEqual(await openPests(page),['aphids:suspect','spiderMites:suspect'],'Alte Befunde laufen ab, Problem-Einträge zählen als Verdacht');
 await addLog(page,{id:'t',ago:4,finding:{result:'sure',pests:['thrips'],level:'spots'}});assert.deepEqual(await openPests(page),['thrips:sure'],'Ein bestätigter Befund ersetzt ältere Vermutungen');
 await addLog(page,{id:'n1',ago:3,plantIds:['b1'],finding:{result:'none'}});assert.deepEqual(await openPests(page),['thrips:sure'],'Eine Teilkontrolle schließt den Befund nicht');
 await addLog(page,{id:'n2',ago:2,finding:{result:'none'}});assert.deepEqual(await openPests(page),[]);
 await addLog(page,{id:'z',ago:-1,finding:{result:'sure',pests:['thrips']}});assert.deepEqual(await openPests(page),[],'Zukünftige Einträge zählen nicht');
 await page.evaluate(()=>putFormItems([{...get('b1'),envId:'b'},{...get('b2'),envId:'b'},{id:'neu',type:'plant',name:'Neu',envId:'bz',phases:{veg:ymd()}}]));await addLog(page,{id:'x',ago:1,finding:{result:'sure',pests:['thrips']}});
 assert.deepEqual(await openPests(page),[],'Befunde ausgezogener Pflanzen gelten nicht für neue');assert.equal(await page.evaluate(()=>openFindings(get('b')).length),1);
}));
test('Beneficials: inspection form requires a finding, saves, edits and shows it',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await page.evaluate(()=>putFormItems([{id:'kt',type:'task',title:'Kontrolle',act:'inspect',envId:'bz',due:addDays(ymd(),-1),repeat:3,done:false}]));await page.evaluate(()=>render());
 await page.locator('[data-inspect]').click();await answerDialog(page,'finding');assert.equal(await page.locator('.overlay .shead b').innerText(),'Kontrolle');assert.equal(await page.locator('.overlay [data-actions]').isVisible(),false);
 await page.locator('.overlay [data-s]').click();assert.equal(await page.evaluate(()=>all('log').filter(l=>l.acts.includes('inspect')).length),0);
 await page.locator('[data-finding-result=sure]').click();await page.locator('.overlay [data-s]').click();assert.equal(await page.locator('.overlay').count(),1,'Ohne Schädling wird nicht gespeichert');
 await page.locator('[data-finding-pest=thrips]').click();await page.locator('[data-finding-level=spots]').click();await page.locator('[name=note]').fill('Blattunterseite');await saveSheet(page);
 const log=await page.evaluate(()=>all('log').find(l=>l.finding));assert.deepEqual(log.finding,{result:'sure',pests:['thrips'],level:'spots'});assert.equal(log.note,'Blattunterseite');
 const task=await page.evaluate(()=>({done:get('kt').done,logId:get('kt').logId,next:get(get('kt').nextId)?.due,want:addDays(ymd(),2)}));assert.equal(task.done,true);assert.equal(task.logId,log.id);assert.equal(task.next,task.want);
 assert.equal(await page.evaluate(id=>logLabel(get(id)),log.id),'Schädlingskontrolle (Bestätigt: Thripse · Einzelne Herde)');
 await page.evaluate(id=>editLog(get(id)),log.id);await page.locator('[name=note]').fill('Geändert');await saveSheet(page);assert.deepEqual(await page.evaluate(id=>get(id).finding,log.id),log.finding);
 await page.evaluate(()=>go({v:'today'}));assert.match(await page.locator('[data-pest-line]').innerText(),/Befund: Thripse/);
 await page.evaluate(()=>putFormItems([{id:'k2',type:'task',title:'Kontrolle',act:'inspect',envId:'bz',due:ymd(),done:false}]));await page.evaluate(()=>{toggleTask('k2')});await page.locator('.dlgbg [data-k=""]').click();await page.locator('.dlgbg').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>get('k2').done),false);
}));
test('Beneficials: suggestions check climate, light, area and flowering week',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);
 const fits=(pest,level='spots')=>page.evaluate(([pest,level])=>speciesFor(get('bz'),pest,level).map(o=>o.species.key+(o.fit.blocks.length?'!':'')),[pest,level]);
 assert.equal((await fits('spiderMites'))[0],'californicus');const thrips=await fits('thrips');assert.equal(thrips[0],'swirskii');assert.ok(thrips.includes('orius!'),'Orius ruht bei 12 Stunden Licht');
 assert.deepEqual(await page.evaluate(()=>['120x240x200','120 × 120','1,2 x 2,4 m','groß',''].map(size=>tentArea({size}))),[2.88,1.44,2.88,null,null]);
 assert.deepEqual(await page.evaluate(()=>[lightHours(get('bz')),lightHours({schedule:'18/6'}),lightHours({})]),[12,18,null]);
 assert.deepEqual(await page.evaluate(()=>[releaseAmount(beneficial('californicus'),2.88,'all'),releaseAmount(beneficial('swirskii'),null,'all')]),[360,null]);
 await addLog(page,{id:'v',ago:1,finding:{result:'suspect',pests:['thrips']}});await page.evaluate(()=>render());assert.equal(await page.locator('[data-suggestion]').count(),0,'Kein Vorschlag bei Verdacht');
 await page.locator('[data-confirm-finding]').click();assert.equal(await page.locator('[data-finding-pest=thrips].on').count(),1);await page.locator('[data-finding-level=single]').click();await saveSheet(page);
 const suggestion=page.locator('[data-suggestion=thrips]');assert.equal((await suggestion.innerText()).trim(),'Passender Nützling: Raubmilbe','Der Vorschlag ist eingeklappt');await openFold(page,'[data-suggestion=thrips]');assert.match(await suggestion.innerText(),/Amblyseius swirskii[\s\S]*trocken/);const tasks=await page.evaluate(()=>all('task').length);assert.equal(tasks,0,'Ein Vorschlag legt nichts an');
 await page.locator('[data-hide-hint]').click();await suggestion.waitFor({state:'detached'});await openFold(page,'[data-prevention]');await page.locator('[data-restore-hints]').click();await page.locator('[data-suggestion=thrips]').waitFor();
 await page.locator('[data-suggestion] [data-beneficial-buy]').click();assert.equal(await page.locator('[name=name]').inputValue(),'Amblyseius swirskii');assert.equal(await page.evaluate(()=>all('shopping').length),0);await saveSheet(page);await page.locator('[data-suggestion] [data-beneficial-listed]').waitFor();
 await page.evaluate(()=>putFormItems([{...get('b1'),phases:{flower:addDays(ymd(),-40)}}]));assert.equal(await page.evaluate(()=>speciesFor(get('bz'),'thrips','spots').find(option=>option.species.key==='swirskii').fit.late),true,'Kurz vor der Ernte lohnt es sich nicht mehr');
}));
test('Beneficials: release, reminders and later edits stay linked',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await addLog(page,{id:'s',ago:1,finding:{result:'sure',pests:['spiderMites'],level:'all'}});await page.evaluate(()=>render());
 await openFold(page,'[data-suggestion=spiderMites]');await page.locator('[data-suggestion=spiderMites] [data-release]').first().click();assert.equal(await page.locator('[name=dose]').inputValue(),'360');assert.equal(await page.locator('[name=against]').inputValue(),'spiderMites');
 await page.locator('[name=key]').selectOption('persimilis');assert.equal(await page.locator('[name=dose]').inputValue(),'290');await page.locator('[name=dose]').fill('');await page.locator('.overlay [data-s]').click();assert.equal(await page.locator('.overlay').count(),1);
 await page.locator('[name=key]').selectOption('californicus');await saveSheet(page);
 const one=await page.evaluate(()=>{const log=all('log').find(isRelease),t=all('task');return{log,renew:t.find(x=>x.beneficial),check:t.find(x=>x.act==='inspect'),week:addDays(ymd(),7),label:logLabel(log),lines:logLines(log,false).join()}});
 assert.deepEqual(one.log.pest,{name:'Neoseiulus californicus',dose:360,unit:'Tiere',method:'Nützlinge',key:'californicus',against:'spiderMites'});assert.deepEqual(one.log.plantIds.sort(),['b1','b2']);assert.equal(one.renew.due,one.week);assert.equal(one.check.due,one.week);assert.equal(one.label,'Nützlinge: Neoseiulus californicus');assert.match(one.lines,/gegen Spinnmilben/);
 await page.evaluate(id=>editLog(get(id)),one.log.id);assert.equal(await page.locator('[name=p_unit]').inputValue(),'Tiere');await page.locator('[name=p_dose]').fill('300');await saveSheet(page);assert.deepEqual(await page.evaluate(id=>get(id).pest,one.log.id),{...one.log.pest,dose:300});
 await page.evaluate(id=>editTask(get(id)),one.renew.id);await page.locator('[name=due]').fill(await page.evaluate(()=>ymd()));await saveSheet(page);assert.equal(await page.evaluate(id=>get(id).beneficial,one.renew.id),'californicus');
 await page.evaluate(id=>toggleTask(id),one.renew.id);await page.locator('.overlay [data-x]').click();assert.equal(await page.evaluate(id=>get(id).done,one.renew.id),false,'Abbrechen lässt die Erinnerung offen');
 await page.evaluate(id=>toggleTask(id),one.renew.id);await saveSheet(page);
 const two=await page.evaluate(id=>({task:get(id),releases:all('log').filter(isRelease).length,open:all('task').filter(t=>!t.done&&t.beneficial).map(t=>t.id)}),one.renew.id);assert.equal(two.task.done,true);assert.equal(two.releases,2);assert.deepEqual(two.open,[two.task.nextId]);
 await page.evaluate(id=>{toggleTask(id)},one.renew.id);await answerDialog(page,'drop');await page.waitForFunction(id=>!get(id).done,one.renew.id);assert.deepEqual(await page.evaluate(()=>[all('log').filter(isRelease).length,all('task').filter(t=>!t.done&&t.beneficial).length]),[1,1]);
 await page.evaluate(id=>editTask(get(id)),one.renew.id);await page.locator('#tact [data-a=env]').click();await saveSheet(page);assert.equal(await page.evaluate(id=>'beneficial' in get(id),one.renew.id),false);
}));
test('Beneficials: compatibility warns in both directions and never blocks',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await page.evaluate(()=>putFormItems([{id:'sw',type:'pestp',name:'Netzschwefel',dose:3,unit:'g/L',method:'Sprühen'},{id:'st',type:'task',title:'Spritzen',act:'pest',pestId:'sw',envId:'bz',due:addDays(ymd(),2),done:false}]));
 await addLog(page,{id:'kn',ago:2,acts:['pest'],pest:{name:'Knoblauchsud',dose:10,unit:'ml/L',method:'Sprühen'}});await addLog(page,{id:'gt',ago:2,acts:['pest'],pest:{name:'Gelbtafeln',dose:2,unit:'Stück',method:'Gelbtafeln'}});
 await page.evaluate(()=>{editRelease('bz',{key:'californicus',against:''})});let note=await page.locator('[data-release-compat]').innerText();assert.match(note,/Besser erst ab[\s\S]*Zu Knoblauchsud vom .* fehlen sichere Daten/);assert.match(note,/Netzschwefel ist am .* geplant/);assert.doesNotMatch(note,/Blautafeln/);
 await page.locator('[name=key]').selectOption('encarsia');assert.match(await page.locator('[data-release-compat]').innerText(),/Blautafeln/);await page.locator('[name=key]').selectOption('californicus');await saveSheet(page);
 await page.evaluate(()=>{quickAct('pest','bz')});await page.locator('.dlgbg').waitFor();assert.match(await page.locator('.dlgbg').innerText(),/Nützlinge im Einsatz/);await answerDialog(page,'no');
 await page.evaluate(()=>putFormItems([{...get('gt'),date:addDays(ymd(),-9)+'T10:00'}]));const count=()=>page.evaluate(()=>all('log').filter(l=>l.pest).length);const before=await count();
 await page.evaluate(()=>{quickAct('pest','bz')});await answerDialog(page,'ok');assert.equal(await count(),before+1);assert.equal(await page.evaluate(()=>all('log').filter(l=>l.pest?.name==='Knoblauchsud').length),2,'„Wie zuletzt“ wiederholt nie einen Nützling');
 await page.evaluate(()=>{toggleTask('st')});await answerDialog(page,'no');assert.equal(await page.evaluate(()=>get('st').done),false);await page.evaluate(()=>{toggleTask('st')});await answerDialog(page,'ok');await page.waitForFunction(()=>get('st').done);
 await page.evaluate(()=>editLog({envId:'bz',acts:['pest']}));await page.locator('[name=p_name]').fill('Neemöl');assert.match(await page.locator('[data-pest-compat]').innerText(),/Nützlinge im Einsatz[\s\S]*Neemöl kostet einen Teil der Tiere/);await page.locator('[name=p_name]').fill('Unbekannt');assert.match(await page.locator('[data-pest-compat]').innerText(),/Zu Unbekannt fehlen Angaben/);
}));
test('Beneficials: mildew has its own path and prevention follows the phase',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await addLog(page,{id:'m',ago:1,finding:{result:'sure',pests:['mildew']}});await page.evaluate(()=>render());
 assert.equal(await page.locator('[data-suggestion]').count(),0,'Mehltau führt nie zu Nützlingen');assert.match(await page.locator('[data-mildew]').innerText(),/Blütewoche 1 bis 3[\s\S]*Kaliumhydrogencarbonat/);assert.equal(await page.evaluate(()=>BENEFICIALS.some(s=>s.pests.includes('mildew'))),false);
 await page.evaluate(()=>putFormItems([{...get('b1'),phases:{flower:addDays(ymd(),-25)}}]));await page.evaluate(()=>go({v:'mildew'}));assert.match(await page.locator('[data-mildew-tent]').innerText(),/Blühzelt 9[\s\S]*Nicht mehr in die Blüten sprühen/);
 const stage=days=>page.evaluate(async days=>{await putFormItems(['b1','b2'].map(id=>({...get(id),phases:days==null?{veg:ymd()}:{flower:addDays(ymd(),-days)}})));return preventionStage(get('bz'))},days);
 assert.deepEqual([await stage(null),await stage(0),await stage(13),await stage(14),await stage(34),await stage(35)],['young','early','early','middle','middle','late']);assert.equal(await page.evaluate(()=>preventionStage(get('b'))),'empty');
 await page.evaluate(async()=>{await putFormItems([{id:'so',type:'strain',name:'Zarte <b>',mildew:'prone'},{...get('b1'),strain:'Zarte <b>'}]);go({v:'env',id:'bz',tab:'plants'})});await openFold(page,'[data-prevention]');assert.match(await page.locator('[data-prevention]').innerText(),/Zarte <b>: anfällig für Mehltau/);
 await page.evaluate(()=>go({v:'env',id:'dry'}));assert.equal(await page.locator('[data-pest-card]').count(),0);
}));
const openTent=(page,id='bz')=>page.evaluate(id=>go({v:'env',id,tab:'plants'}),id);
const flowerDay=(page,day)=>page.evaluate(day=>putFormItems(['b1','b2'].map(id=>({...get(id),phases:{flower:addDays(ymd(),1-day)}}))),day);
test('Beneficials 1.0.69: signs narrow down the pest and a due reminder is completed',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);const rank=(...signs)=>page.evaluate(signs=>rankPests(signs).map(entry=>entry.pest),signs);
 assert.deepEqual([await rank('dots'),await rank('silver','droppings','slim'),await rank('dots','web'),await rank('powder'),await rank('edges')],[['spiderMites','thrips'],['thrips'],['spiderMites','thrips'],['mildew'],['edges']]);
 const pests=await page.evaluate(()=>{const known=Object.keys(PEST_INFO),signs=PEST_SIGNS.flatMap(group=>group.signs).flatMap(sign=>sign[2]);return{known,unknown:signs.filter(pest=>pest!=='edges'&&!PEST_INFO[pest]),missing:known.filter(pest=>!signs.includes(pest))}});assert.deepEqual([pests.unknown,pests.missing],[[],[]]);
 const worker=fs.readFileSync(path.join(root,'sw.js'),'utf8');for(const name of [...pests.known,'edges']){assert.ok(fs.existsSync(path.join(root,'assets/pests',name+'.svg')),name);assert.ok(worker.includes(`"./assets/pests/${name}.svg"`),name+' fehlt offline')}
 await addLog(page,{id:'v',ago:2,acts:['problem'],problems:['Spinnmilben','Trauermücken','Blattläuse']});await addLog(page,{id:'f',ago:2,acts:['water','feed'],water:{ec:1200,rec:4400}});
 await page.evaluate(()=>putFormItems([{id:'kt',type:'task',title:'Schädlingskontrolle',act:'inspect',envId:'bz',due:ymd(),repeat:3,done:false}]));await openTent(page);assert.match(await page.locator('[data-check-status]').innerText(),/Noch nicht kontrolliert\. Kontrolle ist fällig/);
 await page.locator('[data-confirm-finding]').click();const sheet=page.locator('.overlay');assert.equal(await sheet.locator('[data-finding-result=sure].on').count(),1);assert.equal(await sheet.locator('[data-finding-pest].on').count(),0,'Mehrere Verdächtige werden nicht vorausgewählt');
 const names=selector=>sheet.locator(selector).evaluateAll(list=>list.map(node=>node.dataset.candidate||node.dataset.findingPest)),candidates=()=>names('[data-candidates] [data-candidate]');
 assert.deepEqual(await names('[data-finding-pests] > [data-candidate]'),['spiderMites','fungusGnats','aphids'],'Die Verdächtigen stehen mit Bild oben');assert.deepEqual(await names('[data-other-pests] [data-finding-pest]:not([hidden])'),['thrips','whitefly','broadMites','rootAphids','mildew']);assert.deepEqual(await candidates(),[]);
 const aphids=sheet.locator('[data-candidate=aphids]');await aphids.locator('summary').click();for(const on of [true,false]){await aphids.locator('[data-take-pest]').click();assert.equal(await sheet.locator('[data-finding-pest=aphids].on').count(),+on);assert.equal(await aphids.evaluate(node=>node.classList.contains('taken')),on);assert.equal(await sheet.locator('[data-finding-signs]').innerText(),on?'Ausgewählt: Blattläuse':'')}
 await openFold(page,'.overlay [data-identify-help]');assert.match(await sheet.locator('[data-plants-label]').innerText(),/Befallene Pflanzen/);
 await sheet.locator('[data-sign=edges]').click();assert.deepEqual(await candidates(),['edges']);assert.match(await sheet.locator('[data-runoff]').innerText(),/Nährlösung 1\.200, Runoff 4\.400 µS\/cm\. .*Salz/);assert.equal(await sheet.locator('[data-candidates] [data-take-pest]').count(),0);
 await sheet.locator('[data-sign=edges]').click();await sheet.locator('[data-sign=silver]').click();await sheet.locator('[data-sign=droppings]').click();assert.match(await sheet.locator('[data-candidate=thrips]').innerText(),/passt zu 2 von 2 Anzeichen/);
 await sheet.locator('[data-take-pest=thrips]').click();assert.equal(await sheet.locator('[data-finding-pest=thrips].on').count(),1);assert.match(await sheet.locator('[data-take-pest=thrips]').innerText(),/Ausgewählt/);await sheet.locator('[data-finding-level=spots]').click();assert.match(await sheet.locator('[data-level-text]').innerText(),/Mehrere befallene Blätter/);
 await sheet.locator('[data-finding-result=none]').click();assert.match(await sheet.locator('[data-plants-label]').innerText(),/Kontrollierte Pflanzen/);await sheet.locator('[data-finding-result=sure]').click();await sheet.locator('[data-pid=b2]').click();await saveSheet(page);
 const log=await page.evaluate(()=>all('log').find(log=>log.finding));assert.deepEqual([log.finding,log.plantIds],[{result:'sure',pests:['thrips'],level:'spots',checked:['b1','b2']},['b1']]);
 assert.deepEqual(await page.evaluate(()=>[get('kt').done,get('kt').logId,get(get('kt').nextId).due===addDays(ymd(),3)]),[true,log.id,true]);
 assert.match(await page.locator('[data-finding=thrips]').innerText(),/1 von 2 Pflanzen/);assert.equal(await page.locator('[data-finding=suspicion]').count(),0,'Das Bestimmen beantwortet den Verdacht für alle Pflanzen');
 await page.evaluate(id=>editLog(get(id)),log.id);await page.locator('[name=note]').fill('Nachtrag');await saveSheet(page);assert.deepEqual(await page.evaluate(id=>get(id).finding,log.id),log.finding);
 await page.evaluate(()=>go({v:'beneficials'}));await page.locator('[data-sign=web]').click();await page.locator('[data-take-pest=spiderMites]').click();assert.equal(await sheet.locator('[data-env].on').getAttribute('data-env'),'bz');assert.equal(await sheet.locator('[data-finding-result=suspect].on').count(),1);assert.equal(await sheet.locator('[data-finding-pest=spiderMites].on').count(),1);
}));
test('Beneficials 1.0.69: first steps come first and the harvest limits suggestions',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await addLog(page,{id:'s',ago:1,plantIds:['b1'],finding:{result:'sure',pests:['spiderMites'],level:'spots'}});
 const late=async day=>{await flowerDay(page,day);return page.evaluate(()=>speciesFor(get('bz'),'thrips','spots').filter(option=>!option.fit.blocks.length).map(option=>option.species.key+(option.fit.late?' spät':'')))};
 const gnats=async day=>{await flowerDay(page,day);return page.evaluate(()=>speciesFor(get('bz'),'fungusGnats','spots').map(option=>option.species.key+(option.fit.late?' spät':'')))};
 assert.deepEqual(await late(32),['swirskii','cucumeris','scimitus'],'28 Tage vor der Ernte geht es noch');assert.deepEqual([await late(33),await late(39)],[['scimitus','swirskii spät','cucumeris spät'],['scimitus','swirskii spät','cucumeris spät']]);
 assert.deepEqual([await gnats(39),await gnats(40),await gnats(46),await gnats(47)],[['feltiae','scimitus'],['feltiae','scimitus spät'],['feltiae','scimitus spät'],['feltiae spät','scimitus spät']],'Stehen anderswo junge Pflanzen, zählt nur die Zeit bis zur Wirkung');
 await openTent(page);await addLog(page,{id:'tm',ago:1,plantIds:['b2'],finding:{result:'sure',pests:['fungusGnats']}});await page.evaluate(()=>render());assert.match(await page.locator('[data-finding=fungusGnats] [data-too-late]').textContent(),/Behandle jetzt vor allem die Töpfe der jungen Pflanzen \(Zelt A\)/);await page.evaluate(()=>putFormItems([{...get('plant'),phases:{flower:ymd()}}],[],['tm']));
 assert.deepEqual(await late(33),['swirskii spät','cucumeris spät','scimitus spät'],'Sonst bleibt auch im Substrat nach der Wirkzeit eine Woche Nutzen');assert.deepEqual([await gnats(32),await gnats(33),await gnats(39),await gnats(40)],[['feltiae','scimitus'],['feltiae','scimitus spät'],['feltiae','scimitus spät'],['feltiae spät','scimitus spät']]);
 await flowerDay(page,39);await openTent(page);const panel=page.locator('[data-finding=spiderMites]');let text=await panel.innerText();assert.match(text,/Jetzt tun[\s\S]*Nichts in die Blüten sprühen[\s\S]*nicht mittrocknen[\s\S]*Für Nützlinge ist es jetzt zu spät/);await openFold(page,'[data-suggestion=spiderMites]');assert.match(await panel.locator('[data-too-late]').innerText(),/4 Wochen vor der Ernte[\s\S]*im nächsten Durchgang/);
 assert.ok((await panel.locator('[data-too-late]').innerText()).includes(await page.evaluate(()=>fmtShort(addDays(ymd(),21-28)))));assert.equal(await panel.locator('[data-beneficial-buy]').count(),0);assert.match(await panel.innerText(),/Trotzdem möglich/);assert.equal(await panel.locator('[data-release]').count(),2);
 await addLog(page,{id:'t',ago:0,acts:['inspect'],plantIds:['b1'],date:'',finding:{result:'sure',pests:['thrips'],level:'spots'}});await page.evaluate(()=>putFormItems([{...get('t'),date:nowLocal()}]));await page.evaluate(()=>render());
 const thrips=page.locator('[data-finding=thrips]'),open=()=>page.locator('[data-finding]').evaluateAll(list=>list.filter(node=>node.open).map(node=>node.dataset.finding));assert.deepEqual(await open(),['thrips'],'Nur der neueste Befund ist aufgeklappt');text=await thrips.innerText();assert.match(text,/Blautafeln knapp über den Pflanzen/);assert.match(text,/Für Nützlinge ist es jetzt zu spät/);await openFold(page,'[data-suggestion=thrips]');assert.match(await thrips.innerText(),/Auf den Blättern brauchen Nützlinge 2 bis 3 Wochen[\s\S]*Stratiolaelaps scimitus/);
 await addLog(page,{id:'kt',ago:10,acts:['pest'],pest:{name:'Gelb-/Blautafeln',dose:8,unit:'Stück',method:'Gelbtafeln'}});await page.evaluate(()=>render());assert.match(await thrips.innerText(),/Klebetafeln vom .* vergleichen: Werden es mehr Thripse\?/);
 for(const [name,want] of [['thrips',[]],['spiderMites',['spiderMites']],['thrips',['thrips','spiderMites']]]){await page.locator(`[data-finding=${name}] summary`).first().click();await page.waitForFunction(([id,open])=>pestPanels.get('bz:'+id)===open,[name,want.includes(name)]);await page.evaluate(()=>render());assert.deepEqual(await open(),want,'Der gewählte Zustand bleibt erhalten')}
 await page.evaluate(()=>putFormItems([{id:'ks',type:'pestp',name:'Knoblauchsud',dose:10,unit:'ml/L',method:'Sprühen'},{id:'st',type:'task',title:'Spritzen',act:'pest',pestId:'ks',envId:'bz',due:addDays(ymd(),2),done:false}]));
 for(const [day,count] of [[19,0],[20,1]]){await flowerDay(page,day);await page.evaluate(()=>render());assert.equal(await page.locator('[data-planned-warning=flower]').count(),count,'Blütetag '+day+', geplant in 2 Tagen')}
 await page.locator('[data-planned-warning]').click();assert.equal(await page.locator('.overlay [name=title]').inputValue(),'Spritzen');await page.locator('.overlay [data-x]').click();
 for(const theme of ['light','dark'])for(const width of [390,1280]){await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);render();document.querySelectorAll('[data-pest-card] details').forEach(node=>{node.open=true})},theme);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${theme} ${width}: kein horizontaler Überlauf`)}
}));
test('Beneficials 1.0.69: the tent shows one next step and folds everything else',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);const card=page.locator('[data-pest-card]'),buttons=async()=>{await openTent(page);return(await card.locator('.btn:visible').allInnerTexts()).map(text=>text.trim())},panels=()=>card.locator('[data-finding]').evaluateAll(list=>list.map(node=>node.dataset.finding+(node.open?' offen':'')));
 assert.deepEqual(await buttons(),['Kontrolle eintragen']);assert.deepEqual(await panels(),[]);
 await addLog(page,{id:'v',ago:3,acts:['problem'],problems:['Spinnmilben','Blattläuse']});assert.deepEqual(await buttons(),['Jetzt bestimmen'],'Ein Verdacht hat nur einen Knopf');assert.deepEqual(await panels(),['suspicion offen']);
 await addLog(page,{id:'s',ago:1,plantIds:['b1'],finding:{result:'sure',pests:['spiderMites'],level:'spots'}});assert.deepEqual(await buttons(),['Kontrolle eintragen']);assert.deepEqual(await panels(),['spiderMites offen','suspicion'],'Der bestätigte Befund steht zuerst, alles andere ist zugeklappt');
 await page.evaluate(()=>putFormItems([],[],['s']));await addLog(page,{id:'m',ago:1,plantIds:['b1'],finding:{result:'sure',pests:['mildew']}});assert.deepEqual(await buttons(),['Kontrolle eintragen']);assert.deepEqual(await panels(),['mildew offen','suspicion']);await card.locator('[data-mildew-page]').click();assert.equal(await page.evaluate(()=>R.v),'mildew');
 await page.evaluate(()=>putFormItems([],[],['v']));await addLog(page,{id:'m',ago:1,finding:{result:'suspect',pests:['mildew']}});assert.deepEqual(await buttons(),['Befund bestätigen']);
 await page.evaluate(()=>putFormItems([],[],['m']));await addLog(page,{id:'r',ago:2,acts:['pest'],pest:{name:'Neoseiulus californicus',key:'californicus',against:'',dose:2,unit:'Tütchen',method:'Nützlinge'}});assert.deepEqual(await buttons(),['Kontrolle eintragen']);
 const prevention=card.locator('[data-prevention]');assert.equal((await prevention.innerText()).trim(),'Nützlinge & Vorbeugen · 1 im Einsatz');await openFold(page,'[data-prevention]');assert.match(await prevention.innerText(),/erneuern ab[\s\S]*Raubmilbe gegen Spinnmilben ✓ im Einsatz/);
 await page.locator('[data-release-any]').click();assert.equal(await page.locator('.overlay [name=against]').inputValue(),'');await saveSheet(page);assert.equal(await prevention.evaluate(node=>node.open),true,'Nach dem Sichern bleibt der Bereich offen');
}));
test('Review 1.0.71: partial checks add up, empty tents are not asked and long plant lists stay folded',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await addLog(page,{id:'v',ago:5,acts:['problem'],problems:['Thripse']});
 await addLog(page,{id:'n1',ago:3,plantIds:['b1'],finding:{result:'none'}});assert.deepEqual(await page.evaluate(()=>openFindings(get('bz')).map(finding=>finding.ids)),[['b2']],'Nur die ungeprüfte Pflanze bleibt offen');
 await addLog(page,{id:'n2',ago:2,plantIds:['b2'],finding:{result:'none'}});assert.deepEqual(await openPests(page),[],'Zwei Teilkontrollen schließen den Befund gemeinsam');
 await page.evaluate(()=>putFormItems([{id:'leer',type:'env',kind:'grow',name:'Leeres Zelt'},{id:'kl',type:'task',title:'Kontrolle',act:'inspect',envId:'leer',due:ymd(),done:false}]));
 await page.evaluate(()=>toggleTask('kl'));await page.getByText('Keine wachsenden Pflanzen in diesem Zelt').waitFor();assert.equal(await page.locator('.dlgbg').count(),0);assert.equal(await page.evaluate(()=>get('kl').done),false);
 const folded=page.locator('.overlay [data-plants-open]'),chips=page.locator('.overlay [data-pid]');
 await page.evaluate(()=>editLog({envId:'bz',acts:['note']}));assert.equal(await folded.count(),0,'Wenige Pflanzen stehen direkt da');await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>putFormItems([3,4,5,6,7].map(n=>({...get('b1'),id:'b'+n,name:'B'+n}))));
 await page.evaluate(()=>editLog({envId:'bz',acts:['note']}));assert.match(await folded.innerText(),/Alle 7 Pflanzen/);assert.ok((await folded.boundingBox()).height>=44);assert.equal(await chips.count(),0);await page.locator('[name=note]').fill('Alle');await saveSheet(page);
 await page.evaluate(()=>editLog({envId:'bz',acts:['note']}));await folded.click();assert.equal(await chips.count(),7);await page.locator('.overlay [data-pid=b1]').click();await page.locator('[name=note]').fill('Ohne B1');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>['Alle','Ohne B1'].map(note=>all('log').find(log=>log.note===note).plantIds.length)),[7,6]);
 await page.evaluate(()=>{editInspection({envId:'bz'})});await folded.waitFor();assert.ok(await page.evaluate(()=>!!(document.querySelector('.overlay [data-sec=inspect]').compareDocumentPosition(document.querySelector('.overlay #pwrap'))&Node.DOCUMENT_POSITION_FOLLOWING)),'Erst der Befund, dann die Pflanzen');
 await page.locator('[data-finding-result=sure]').click();assert.equal(await folded.count(),0);assert.equal(await chips.count(),7,'Bei einem Befund lassen sich die Pflanzen direkt wählen');
}));
test('Beneficials 1.0.69: sachets count per plant and progress compares two checks',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);assert.deepEqual(await page.evaluate(()=>['','spiderMites'].map(pest=>releasePlan(get('bz'),beneficial('californicus'),pest,'single'))),[{amount:2,unit:'Tütchen',repeat:28,sachets:true},{amount:75,unit:'Tiere',repeat:7,sachets:false}]);
 const guide=await page.evaluate(()=>[get('bz'),get('a'),undefined].map(env=>guideHTML(beneficial('californicus'),env)));assert.deepEqual(guide.map(html=>[/auf die Blätter streuen/.test(html),/Kaffeefilter/.test(html),/Tütchen am Streifen/.test(html)]),[[false,true,true],[true,false,true],[true,true,true]],'In der Blüte wird nichts gestreut');assert.equal(await page.evaluate(()=>BENEFICIALS.some(species=>!species.scatter&&!species.place)),false);
 await openFold(page,'[data-prevention]');await openFold(page,'[data-prevent=californicus]');await page.locator('[data-prevent=californicus] [data-release]').click();const value=name=>page.locator(`.overlay [name=${name}]`).inputValue();
 assert.deepEqual([await value('dose'),await value('unit'),await value('repeat'),await value('against')],['2','Tütchen','0',''],'In 4 Wochen wäre es für neue Tütchen zu spät');await page.locator('[name=against]').selectOption('spiderMites');assert.deepEqual([await value('dose'),await value('unit'),await value('repeat')],['75','Tiere','7']);
 await page.locator('[name=dose]').fill('500');await page.locator('[name=against]').selectOption('');assert.equal(await value('dose'),'500','Eine eigene Menge bleibt stehen');await page.locator('[name=dose]').fill('2');await page.locator('[name=unit]').selectOption('Tütchen');await saveSheet(page);
 const active=ago=>page.evaluate(async ago=>{const log=all('log').find(isRelease);await putFormItems([{...log,date:addDays(ymd(),-ago)+'T10:00'}]);return activeReleases(get('bz')).length},ago);assert.deepEqual([await active(27),await active(28)],[1,0],'Tütchen gelten 4 Wochen');
 await page.evaluate(()=>putFormItems([],[],all('log').filter(isRelease).map(log=>log.id)));const release=ago=>addLog(page,{id:'r',ago,acts:['pest'],pest:{name:'Neoseiulus californicus',key:'californicus',against:'spiderMites',dose:80,unit:'Tiere',method:'Nützlinge'}});
 const check=(id,ago,level)=>addLog(page,{id,ago,finding:{result:'sure',pests:['spiderMites'],level}});const progress=async()=>{await openTent(page);return page.locator('[data-finding=spiderMites] [data-progress]').innerText()};
 await check('vor',16,'spots');await release(15);assert.match(await progress(),/Wirkung erst ab etwa/);await check('nach',1,'single');assert.match(await progress(),/Weniger als vor dem Einsatz/);await check('nach',1,'all');assert.match(await progress(),/Mehr als vor dem Einsatz/);
 await check('vor',24,'spots');await release(23);await check('nach',1,'spots');assert.match(await progress(),/keine Besserung/);assert.equal(await page.locator('[data-suggestion=spiderMites]').count(),1,'Ohne Besserung kommen wieder Vorschläge');
}));
test('Beneficials 1.0.69: checks can be planned, clean tents come first and earlier pests stay known',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await page.locator('[data-plan-check]').click();assert.equal(await page.locator('[name=due]').inputValue(),await page.evaluate(()=>addDays(ymd(),7)));assert.equal(await page.evaluate(()=>all('task').length),0);await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>all('task').map(task=>[task.act,task.envId,task.repeat,task.due===addDays(ymd(),7)])),[['inspect','bz',7,true]]);assert.match(await page.locator('[data-check-status]').innerText(),/Nächste am \d+\. [^.]+\.$/);assert.equal(await page.locator('[data-plan-check]').count(),0);
 await page.evaluate(()=>putFormItems([{...get('bz'),name:'Blühzelt <9>'}]));await addLog(page,{id:'s',ago:1,finding:{result:'suspect',pests:['thrips']}});await openTent(page,'a');assert.match(await page.locator('[data-tent-order]').innerText(),/Blühzelt <9>[\s\S]*zuerst/);await openTent(page);assert.equal(await page.locator('[data-tent-order]').count(),0);
 const earlier=async ago=>{await addLog(page,{id:'alt',ago,envId:'b',plantIds:['weg'],finding:{result:'sure',pests:['fungusGnats']}});await openTent(page,'b');await page.locator('[data-prevention]').evaluate(node=>{node.open=true});return page.locator('[data-prevention]').innerText()};assert.match(await earlier(30),/Im letzten Durchgang gefunden: Trauermücken/);assert.doesNotMatch(await earlier(61),/letzten Durchgang/);
 await page.evaluate(()=>putFormItems([['w','on',28,70],['k','off',19,80]].map(([id,light,temp,rh])=>({id,type:'log',envId:'bz',plantIds:[],date:addDays(ymd(),-1)+'T12:00',acts:['env'],env:{temp,rh,lightState:light},photos:[]}))));await addLog(page,{id:'m',ago:1,finding:{result:'sure',pests:['mildew']}});
 await page.evaluate(()=>go({v:'mildew'}));assert.match(await page.locator('[data-mildew-climate]').innerText(),/! Ø 67 % Luftfeuchte, besser höchstens 55 %[\s\S]*! Bei Licht aus Ø 65 % Luftfeuchte, besser höchstens 60 %/);assert.equal(await page.locator('[data-treatment]').count(),6);
}));
test('Beneficials 1.0.87: nematodes follow the pots, the guide names the dark hours',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);const amounts=pots=>page.evaluate(async pots=>{await putFormItems(['b1','b2'].map((id,index)=>({...get(id),pot:pots[index]})));return['single','all'].map(level=>releasePlan(get('bz'),beneficial('feltiae'),'fungusGnats',level)).map(({amount,unit,repeat})=>[amount,unit,repeat])},pots);
 assert.deepEqual(await amounts(['','']),[[.2,'Mio.',14],[.2,'Mio.',14]],'Ohne Topfgröße zählt die Zahl der Töpfe');assert.deepEqual(await amounts(['100 L','100']),[[1,'Mio.',14],[2,'Mio.',14]]);assert.deepEqual(await amounts(['11L','']),[[.2,'Mio.',14],[.3,'Mio.',14]],'Fehlt eine Größe, zählt der Topf wie die anderen');
 await addLog(page,{id:'s',ago:1,finding:{result:'sure',pests:['fungusGnats'],level:'spots'}});await openTent(page);await openFold(page,'[data-suggestion=fungusGnats]');const suggestion=page.locator('[data-suggestion=fungusGnats]');assert.match(await suggestion.innerText(),/Passender Nützling: SF-Nematoden[\s\S]*für 2 Töpfe\.[\s\S]*250 Liter Substrat/);assert.doesNotMatch(await suggestion.innerText(),/m²/);
 const steps=await page.locator('[data-finding=fungusGnats]').innerText();assert.match(steps,/Erde oben abtrocknen lassen, Coco nicht, dort steigt sonst der EC/);await page.evaluate(()=>putFormItems([{...get('bz'),medium:'Coco'}]));await page.evaluate(()=>render());assert.match(await page.locator('[data-finding=fungusGnats]').innerText(),/Das Coco nicht austrocknen lassen, sonst steigt der EC/);assert.doesNotMatch(await page.locator('[data-finding=fungusGnats]').innerText(),/Erde/,'In Coco steht kein Rat für Erde');assert.match(steps,/Gelbtafeln flach auf die Töpfe/);
 const repeat=async day=>{await flowerDay(page,day);await page.evaluate(()=>editRelease('bz',{key:'feltiae',against:'fungusGnats'}));const value=await page.locator('.overlay [name=repeat]').inputValue(),text=await page.locator('.overlay [data-release-info]').textContent();await page.locator('.overlay [data-x]').click();await page.locator('.overlay').waitFor({state:'hidden'});return[value,text]};
 const [early,text]=await repeat(20);assert.equal(early,'14');assert.match(text,/5\.000–10\.000 je Liter Substrat[\s\S]*Bei Licht aus, hier von 05:00 bis 17:00 Uhr/);assert.equal((await repeat(40))[0],'0','Vor der Ernte lohnt keine zweite Gabe mehr');
 await flowerDay(page,3);await page.evaluate(()=>editRelease('bz',{key:'californicus',against:''}));assert.equal(await page.locator('.overlay [name=repeat]').inputValue(),'28','Früh in der Blüte werden Tütchen erneuert');await page.locator('.overlay [data-x]').click();
 assert.deepEqual(await page.evaluate(()=>[/Bei Licht aus\. /.test(guideHTML(beneficial('feltiae'))),/Zeitpunkt/.test(guideHTML(beneficial('scimitus'),get('bz')))]),[true,false]);
}));
test('Beneficials 1.0.87: suggestions name dry air, missing night values and species that only support',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);const cautions=(id,key,level='')=>page.evaluate(([id,key,level])=>speciesFit(beneficial(key),tentConditions(get(id)),level).cautions.join(' | '),[id,key,level]);const climate=(id,envId,rh,light,temp=24)=>page.evaluate(([id,envId,rh,light,temp])=>putFormItems([{id,type:'log',envId,plantIds:[],date:addDays(ymd(),-1)+'T12:00',acts:['env'],env:{temp,rh,lightState:light},photos:[]}]),[id,envId,rh,light,temp]);
 assert.match(await cautions('bz','californicus'),/^Bei Ø 50 % Luftfeuchte jagt sie noch, vermehrt sich aber kaum, besser ab 60 %$/);assert.match(await cautions('bz','persimilis'),/^Ø 50 % Luftfeuchte ist trocken, braucht ab 70 %$/);
 await climate('ka','a',52,'on');assert.match(await cautions('a','swirskii'),/^Temperatur bei Licht aus fehlt, aktiv erst ab 20 °C \| Ø 52 % Luftfeuchte ist trocken, braucht ab 60 %$/);await climate('kn','a',66,'off',22);assert.equal(await cautions('a','swirskii'),'Ø 59 % Luftfeuchte ist trocken, braucht ab 60 %');await climate('kn','a',76,'off',22);assert.equal(await cautions('a','swirskii'),'');
 await page.evaluate(()=>putFormItems([{...get('a'),schedule:''}],[],['kn']));assert.doesNotMatch(await cautions('a','swirskii'),/Licht aus/,'Ohne Lichtplan ist die Dunkelzeit unbekannt');
 assert.deepEqual([await cautions('bz','scimitus'),await cautions('bz','scimitus','spots')],['','Baut sich langsam auf, besser schon vor dem Befall einsetzen']);
 const first=pest=>page.evaluate(pest=>{const [option]=speciesFor(get('bz'),pest,'spots');return[option.species.key,option.support]},pest);assert.deepEqual([await first('broadMites'),await first('rootAphids')],[['swirskii',false],['scimitus',true]],'Californicus wirkte im Feldversuch nicht gegen Rostmilben');
 await addLog(page,{id:'s',ago:1,finding:{result:'sure',pests:['rootAphids'],level:'spots'}});await openTent(page);assert.match(await page.locator('[data-suggestion=rootAphids]').innerText(),/Im Substrat hilft noch: Bodenraubmilbe/);
}));
test('Beneficials 1.0.87: neighbouring tents and domes react to fungus gnats, prevention knows air and break',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await page.evaluate(()=>putFormItems([{...get('bz'),name:'Blüte <9>'},{id:'dome',type:'env',kind:'dome',name:'Dome'},{id:'keim',type:'plant',name:'Keim',envId:'dome',phases:{germination:ymd()}}]));
 const order=()=>page.locator('[data-tent-order]').innerText(),prevent=()=>page.locator('[data-prevent]').evaluateAll(list=>list.map(node=>node.dataset.prevent)),dome=async()=>{await page.evaluate(()=>go({v:'env',id:'dome'}));return page.locator('[data-dome-gnats]').allInnerTexts()};
 await addLog(page,{id:'s',ago:1,finding:{result:'suspect',pests:['fungusGnats']}});await openTent(page,'a');assert.doesNotMatch(await order(),/Trauermücken/);assert.deepEqual(await prevent(),['scimitus','californicus']);assert.deepEqual(await dome(),[],'Ein Verdacht reicht nicht');
 await addLog(page,{id:'s',ago:1,finding:{result:'sure',pests:['fungusGnats']}});await openTent(page,'a');assert.match(await order(),/Blüte <9>\. Hier immer zuerst arbeiten und wegen der Trauermücken die Töpfe mitbehandeln\./);assert.deepEqual(await prevent(),['feltiae','scimitus','californicus'],'Nematoden stehen zuerst');
 assert.match((await dome()).join(),/Trauermücken in Blüte <9>\. Hier immer zuerst arbeiten/);assert.equal(await page.locator('[data-dome-gnats] b').count(),0);await openTent(page);assert.equal(await page.locator('[data-tent-order]').count(),0);
 const tips=(id,rh)=>page.evaluate(async([id,rh])=>{await putFormItems([{id:'k',type:'log',envId:id,plantIds:[],date:nowLocal(),acts:['env'],env:{temp:24,rh},photos:[]}]);return preventionTips(get(id),preventionStage(get(id))).join(' | ')},[id,rh]);
 assert.match(await tips('a',52),/Ø 52 % Luftfeuchte ist für Raubmilben zu trocken\. Etwa 60 % anstreben und Tütchen aus Folie nehmen\./);assert.match(await tips('a',62),/Etwa 60 % Luftfeuchte halten/);assert.doesNotMatch(await tips('bz',45),/Raubmilben/,'In der Blüte wird nicht befeuchtet');
 const rest=ago=>page.evaluate(async ago=>{await putFormItems([{id:'run:b:1',type:'tentRun',envId:'b',sequence:1,date:addDays(ymd(),-ago)+'T20:00',logId:'x'}]);const tip=preventionTips(get('b'),'empty').find(text=>text.startsWith('Leer seit'));return tip&&[tip.includes(fmtShort(addDays(ymd(),-ago))),tip.includes(fmtShort(addDays(ymd(),14-ago)))]},ago);
 assert.deepEqual([await rest(6),await rest(13),await rest(14)],[[true,true],[true,true],undefined]);
 const clean=ago=>page.evaluate(async ago=>{await putFormItems([{id:'run:b:1',type:'tentRun',envId:'b',sequence:1,date:addDays(ymd(),-6)+'T20:00',logId:'x'},{id:'putz',type:'log',envId:'b',plantIds:[],date:addDays(ymd(),-ago)+'T19:00',acts:['clean'],photos:[]}]);const tips=preventionTips(get('b'),'empty');return[tips.includes(CLEAN_TIP),tips.some(tip=>tip.includes('und gereinigt am '+fmtShort(addDays(ymd(),-ago))+','))]},ago);
 assert.deepEqual([await clean(9),await clean(5)],[[true,false],[false,true]],'Nur eine Reinigung nach der Ernte zählt');
 await page.evaluate(()=>putFormItems([{...get('a'),lightOn:'13:00',lightOff:'07:00'}]));await openTent(page,'a');await openFold(page,'[data-prevention]');await openFold(page,'[data-prevent=feltiae]');for(const theme of ['light','dark']){await page.setViewportSize({width:320,height:800});await page.evaluate(theme=>{setTheme(theme);render()},theme);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),theme+': kein horizontaler Überlauf')}
}));
test('Beneficials 1.0.87: the reminder for the next dose follows plants that moved',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);
 const seed=change=>page.evaluate(async change=>{const yesterday=new Date(Date.now()-864e5).toISOString();await putFormItems([{id:'anz',type:'env',kind:'nursery',name:'Anzucht <9>',medium:'Coco'},
  ...['j1','j2'].map(id=>({id,type:'plant',name:id,envId:'anz',phases:{veg:addDays(ymd(),-20)}})),
  {id:'gabe',type:'log',envId:'anz',plantIds:['j1','j2'],date:addDays(ymd(),-14)+'T10:00',acts:['pest'],pest:{name:'Steinernema feltiae',key:'feltiae',dose:3,unit:'Mio.',method:'Nützlinge',against:''},photos:[]},
  {id:'zwei',type:'task',title:'Steinernema feltiae erneut einsetzen',envId:'anz',act:'pest',beneficial:'feltiae',against:'',due:ymd(),done:false,repeat:0,created:yesterday}]);
  if(change)await putFormItems(change.map(item=>({...get(item.id),...item})))},change);
 const open=async()=>{await page.evaluate(()=>{$$('.overlay').forEach(node=>node.remove());return toggleTask('zwei')});return page.locator('.overlay form').innerText()};
 await seed();let form=await open();assert.match(form,/Anzucht <9> · 2 Pflanzen/);assert.equal(await page.locator('[data-release-moved]').count(),0);
 await seed([{id:'j1',envId:'bz'}]);assert.match(await open(),/Anzucht <9> · 1 Pflanze/,'Steht eine Pflanze noch dort, bleibt es beim Zelt der Erinnerung');
 await seed([{id:'j1',envId:'bz'},{id:'j2',envId:'bz'}]);form=await open();assert.match(form,/Blühzelt 9 · 4 Pflanzen/);assert.match(form,/Die Pflanzen sind aus Anzucht <9> hierher umgezogen\./);
 const repeat=page.locator('.overlay [name=repeat]');assert.equal(await repeat.inputValue(),'0','Zwei Gaben Nematoden reichen');await repeat.selectOption('14');
 await page.locator('.overlay [data-s]').click();await page.locator('.overlay').waitFor({state:'detached'});
 assert.deepEqual(await page.evaluate(()=>{const task=get('zwei'),log=get(task.logId);return[task.done,task.envId,log.envId,log.plantIds.sort(),get(task.nextId)?.envId]}),[true,'anz','bz',['b1','b2','j1','j2'],'bz'],'Der Eintrag und der nächste Termin gehören zum neuen Zelt, die alte Erinnerung bleibt unverändert');
 const row=()=>page.evaluate(()=>{const box=document.createElement('div');box.innerHTML=releasesHTML(get('bz'),activeReleases(get('bz')));return box.textContent});
 assert.match(await row(),/erneuern ab/);await page.evaluate(()=>putFormItems([{...all('task').find(task=>!task.done&&task.beneficial==='feltiae'),done:true}]));assert.match(await row(),/· zweite Gabe/);
 const planned=at=>page.evaluate(async at=>{await putFormItems([{...get('zwei'),done:false,logId:null,nextId:null},{id:'um',type:'log',envId:'anz',plantIds:['j1','j2'],date:nowLocal(),acts:['move'],move:{from:'anz',to:'bz',at:new Date(Date.now()+at).toISOString()},photos:[]}],[],['gabe'])},at);
 await planned(0);assert.match(await open(),/Blühzelt 9 · 4 Pflanzen/,'Eine vorgemerkte erste Gabe folgt dem Umzug danach');
 await planned(-2*864e5);await page.evaluate(()=>{$$('.overlay').forEach(node=>node.remove());return toggleTask('zwei')});await page.getByText('Keine wachsenden Pflanzen in diesem Zelt',{exact:true}).waitFor();assert.equal(await page.locator('.overlay').count(),0);
}));
test('Beneficials 1.0.87: the mildew page checks the air with the lights off',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);const rows=(id,rh,light,onlyWarnings)=>page.evaluate(async([id,rh,light,onlyWarnings])=>{await putFormItems([{id:'bk',type:'log',envId:id,plantIds:[],date:addDays(ymd(),-1)+'T12:00',acts:['env'],env:{temp:24,rh,lightState:light},photos:[]}]);const box=document.createElement('div');box.innerHTML=mildewClimateHTML(get(id),onlyWarnings);return[...box.querySelectorAll('li')].map(node=>node.textContent)},[id,rh,light,onlyWarnings]);
 assert.deepEqual(await rows('bz',50,'on',false),['✓ Ø 50 % Luftfeuchte passt','! Luftfeuchte bei Licht aus ist nicht gemessen, dann ist sie am höchsten']);assert.deepEqual(await rows('bz',50,'on',true),[],'Am Zelt stehen nur Warnungen');
 assert.deepEqual(await rows('bz',58,'off',false),['! Ø 58 % Luftfeuchte, besser höchstens 55 %','✓ Bei Licht aus Ø 58 % Luftfeuchte passt']);assert.deepEqual(await rows('bz',66,'off',true),['! Ø 66 % Luftfeuchte, besser höchstens 55 %','! Bei Licht aus Ø 66 % Luftfeuchte, besser höchstens 60 %']);
 assert.deepEqual(await rows('a',66,'off',false),['✓ Ø 66 % Luftfeuchte passt'],'In der Vegetation gilt der Zielbereich der Phase');
 await page.evaluate(()=>go({v:'mildew'}));assert.match(await page.locator('.pest-page').innerText(),/Zu Neemöl und anderen Ölen 30 Tage Abstand[\s\S]*kein zugelassenes Pflanzenschutzmittel/);
}));

/* Combinations of products and beneficials. Days count from today: ago 3 = three days ago. */
const addPest=(page,id,ago,name,method='Sprühen',extra={})=>addLog(page,{id,ago,acts:['pest'],pest:{name,method},...extra});
const addRelease=(page,id,ago,key)=>page.evaluate(([id,ago,key])=>putFormItems([{id,type:'log',envId:'bz',plantIds:['b1','b2'],date:addDays(ymd(),-ago)+'T09:00',acts:['pest'],photos:[],pest:{name:beneficial(key).name,key,against:'',method:'Nützlinge',unit:'Tiere',dose:100}}]),[id,ago,key]);
const sprayKinds=(page,name,method='Sprühen',{day=0,...options}={})=>page.evaluate(([name,method,day,options])=>sprayWarnings(get('bz'),{name,method},addDays(ymd(),day),options).map(w=>w.kind+':'+w.level),[name,method,day,options]);
test('Combinations: every product and species has valid data and names are recognized',()=>isolated(async page=>{
 assert.deepEqual(await page.evaluate(()=>['Gelb-/Blautafeln','Netzschwefel','Neemöl','Spruzit','Neudosan Neu','VitiSan','Neudomück BTI','Serenade ASO','Knoblauchsud','Purolyte','Nikotin','SpinTor','Vertimec','Micula','Zitronensaft'].map(name=>agentOf({name})?.key||'')),
  ['traps','sulfur','neem','pyrethrum','soap','bicarbonate','thuringiensis','subtilis','garlic','purolyte','nicotine','spinosad','abamectin','oil','']);
 assert.deepEqual(await page.evaluate(()=>{const species=BENEFICIALS.map(s=>s.key),found=[];
  for(const agent of AGENTS){if(!agent.group||!RESIST_TEXT[agent.resist]||!agent.effects.all)found.push(agent.key);for(const [key,[harm,days,assumed]] of Object.entries(agent.effects))if(key!=='all'&&!species.includes(key)||!(harm>=1&&harm<=4)||!(days>=0)||![undefined,'distance','harm'].includes(assumed))found.push(agent.key+':'+key)}
  for(const {a,b,text} of SPECIES_PAIRS)if(!species.includes(a)||!species.includes(b)||a===b||!text)found.push(a+'×'+b);
  for(const {a,b,days} of AGENT_PAIRS)for(const name of [a,b])if(!(days>=1)||!AGENTS.some(agent=>isGroup(agent,name)))found.push(name);
  return found}),[]);
 await page.evaluate(()=>putFormItems([{id:'x',type:'pestp',name:'Hausmittel',agent:'oil'},{id:'y',type:'pestp',name:'Neemöl',agent:'other'}]));
 assert.deepEqual(await page.evaluate(()=>[agentOf({name:'hausmittel '})?.key,agentOf({name:'Neemöl'}),agentOf({name:'Tafeln',method:'Gelbtafeln'})?.key]),['oil',null,'traps'],'Der gewählte Wirkstoff geht vor');
}));
test('Combinations: a release waits for residues and only the user schedules it',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);
 for(const [key,ago,name,method,level,wait] of [
  ['persimilis',3,'Netzschwefel','Sprühen','stop',4],['persimilis',7,'Netzschwefel','Sprühen','',0],['encarsia',7,'Netzschwefel','Sprühen','stop',21],
  ['californicus',3,'Netzschwefel','Sprühen','',0],['californicus',0,'Netzschwefel','Sprühen','warn',1],
  ['cucumeris',2,'Neemöl','Sprühen','stop',5],['cucumeris',2,'Neemöl','Gießen','',0],['scimitus',0,'Neemöl','Gießen','warn',1],
  ['encarsia',20,'Nikotin','Gießen','stop',8],['persimilis',20,'Nikotin','Gießen','warn',8],['californicus',2,'Knoblauchsud','Sprühen','warn',5],['californicus',2,'Wundermittel','Sprühen','warn',5]]){
  await addPest(page,'mittel',ago,name,method);
  assert.deepEqual(await page.evaluate(key=>{const warnings=releaseWarnings(get('bz'),beneficial(key)),from=possibleFrom(warnings);return[warnings.map(w=>w.level).join(),from?dayDiff(ymd(),from):0]},key),[level,wait],`${key} ${ago} Tage nach ${name} (${method})`);
 }
 const reason=(key,name)=>page.evaluate(async([key,name])=>{await putFormItems([{...get('mittel'),pest:{name,method:'Sprühen'}}]);return releaseWarnings(get('bz'),beneficial(key))[0]},[key,name]);
 assert.match((await reason('encarsia','Netzschwefel')).text,/schadet dieser Art noch\. 4 Wochen Abstand halten/);assert.match((await reason('encarsia','Nikotin')).text,/ist nicht belegt\. Vorsichtshalber 4 Wochen warten/,'Eigene Annahmen sind als solche erkennbar');assert.match((await reason('encarsia','Knoblauchsud')).title,/^Besser erst ab/);
 await addPest(page,'mittel',3,'Netzschwefel');const tasks=()=>page.evaluate(()=>all('task').map(t=>[t.beneficial,t.against,t.act,dayDiff(ymd(),t.due),t.done])),day=n=>page.evaluate(n=>addDays(ymd(),n),n);
 await page.evaluate(()=>{editRelease('bz',{key:'persimilis',against:'spiderMites'})});assert.match(await page.locator('[data-release-compat]').innerText(),/Erst ab .*[\s\S]*Netzschwefel vom .* 1 Woche Abstand halten\.\s*Für den .* vormerken/);
 await page.locator('[data-release-later]').click();assert.equal(await page.locator('.overlay').count(),1);assert.equal(await page.locator('.overlay [name=due]').inputValue(),await day(4));assert.deepEqual(await tasks(),[],'Vor dem Sichern entsteht keine Erinnerung');
 await saveSheet(page);assert.deepEqual(await tasks(),[['persimilis','spiderMites','pest',4,false]]);assert.equal(await page.locator('[data-planned-warning]').count(),0);
 await page.evaluate(()=>putFormItems([{...all('task')[0],due:addDays(ymd(),1)}]));await page.evaluate(()=>render());
 assert.match(await page.locator('[data-planned-warning=residue]').innerText(),/persimilis am .* geplant[\s\S]*Erst ab/);await page.locator('[data-planned-warning]').click();
 await page.locator('[data-move-due]').click();assert.equal(await page.locator('.overlay [name=due]').inputValue(),await day(4));assert.equal(await page.locator('[data-task-compat]').innerText(),'');assert.equal((await tasks())[0][3],1,'Das Datum ändert erst „Sichern“');await saveSheet(page);assert.equal((await tasks())[0][3],4);
 await page.evaluate(()=>{toggleTask(all('task')[0].id)});await page.locator('[data-release-later]').click();await saveSheet(page);assert.equal((await tasks()).length,1,'Eine vorhandene Erinnerung wird verschoben, nicht verdoppelt');
}));
test('Combinations: the suggested day is free even if treatments repeat',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await flowerDay(page,2);const task=(id,due,extra)=>page.evaluate(([id,due,extra])=>putFormItems([{id,type:'task',title:id,act:'pest',envId:'bz',due:addDays(ymd(),due),repeat:0,done:false,...extra}]),[id,due,extra]);
 await page.evaluate(()=>putFormItems([['kn','Knoblauchsud'],['ni','Nikotin'],['ne','Neemöl'],['sw','Netzschwefel']].map(([id,name])=>({id,type:'pestp',name,method:'Sprühen'}))));
 const release=(key,day)=>page.evaluate(([key,day])=>{const warnings=releaseWarnings(get('bz'),beneficial(key),addDays(ymd(),day)),from=possibleFrom(warnings);return[warnings.map(w=>w.title).join('|'),warnings.map(w=>w.text).join('|'),from?dayDiff(ymd(),from):0]},[key,day]);
 /* Zwischen dem letzten Spritzen und dem freien Tag liegt schon das nächste */
 await addPest(page,'k',5,'Knoblauchsud');assert.equal((await release('persimilis',0))[2],2);await task('t',1,{pestId:'kn',repeat:14});
 const [title,text,free]=await release('persimilis',0);assert.equal(free,8);assert.match(title,/^Besser erst ab/);assert.match(text,/ist am .* geplant\. Danach vorsichtshalber 1 Woche warten oder die Erinnerung verschieben\./);assert.deepEqual((await release('persimilis',8)).slice(0,1),[''],'Bis zum übernächsten Mal ist Platz');
 /* Öfter als der Abstand: kein Datum versprechen */
 await task('t',1,{pestId:'ni',repeat:14});const [none,why,never]=await release('persimilis',2);assert.deepEqual([none,never],['Zu wenig Abstand geplant',0]);assert.match(why,/Nikotin steht so oft an, dass kein freier Tag/);
 await page.evaluate(()=>{editRelease('bz',{key:'persimilis'});const date=$('.overlay [name=date]');date.value=addDays(ymd(),2)+'T10:00';date.dispatchEvent(new Event('change',{bubbles:true}))});assert.match(await page.locator('[data-release-compat]').innerText(),/Zu wenig Abstand geplant/);assert.equal(await page.locator('[data-release-later]').count(),0);await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>go({v:'compat',id:'bz'}));assert.match(await page.locator('[data-compat-state]').innerText(),/Nikotin/);
 /* Zwei geplante Mittel: Die spätere Erinnerung kennt auch die frühere */
 const move=async id=>{await page.evaluate(id=>editTask(get(id)),id);const button=page.locator('[data-move-due]');const text=await page.locator('[data-task-compat]').innerText();let due=null;if(await button.count()){await button.click();due=await page.evaluate(()=>dayDiff(ymd(),$('.overlay [name=due]').value))}const rest=await page.locator('[data-task-compat]').innerText();await page.locator('.overlay [data-x]').click();return[text,due,rest]};
 await task('t',1,{pestId:'ne'});await task('s',5,{pestId:'sw'});let [message,due,rest]=await move('s');assert.match(message,/Neemöl ist am .* geplant[\s\S]*verbrennen[\s\S]*2 Wochen Abstand/);assert.deepEqual([due,rest],[15,'']);
 await task('t',1,{pestId:'ne',repeat:7});[message,due]=await move('s');assert.match(message,/Neemöl ist am .* geplant/);assert.equal(due,null,'Zwischen wöchentlichen Terminen gibt es keine 2 Wochen Abstand');
 /* Nützlinge arbeiten noch: danach ist das Mittel möglich */
 await page.evaluate(()=>{del('t');del('s');del('k')});await addRelease(page,'r',3,'californicus');await task('t',1,{pestId:'kn'});[message,due,rest]=await move('t');assert.match(message,/Nützlinge im Einsatz/);assert.deepEqual([due,rest],[4,'']);
}));
test('Combinations: treatments warn about working beneficials, burnt leaves and planned releases',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);assert.deepEqual(await sprayKinds(page,'Spruzit'),[]);await addRelease(page,'r',3,'californicus');
 for(const [name,want,method,day] of [['Spruzit',['harm:stop']],['Kaliseife',['harm:warn']],['Knoblauchsud',['harm:warn']],['Purolyte',['harm:warn','info:note']],['Wundermittel',['harm:warn','unknown:note']],['Neudomück BTI',[]],['Gelbtafeln',[]],['Spruzit',[],'Gießen'],['Spruzit',[],'Sprühen',4]])
  assert.deepEqual(await sprayKinds(page,name,method,{day}),want,`${name} ${method||''} ${day||0}`);
 const texts=await page.evaluate(()=>['Spruzit','Kaliseife','Wundermittel'].map(name=>sprayWarnings(get('bz'),{name,method:'Sprühen'})[0].text));assert.ok(texts[0].includes(await page.evaluate(()=>'Neu einsetzen geht erst ab '+fmtShort(addDays(ymd(),7)))));assert.match(texts[1],/Nur befallene Stellen/);assert.match(texts[2],/Zu Wundermittel fehlen Angaben/);assert.ok(texts.every(text=>!text.includes('..')));
 /* Nur einzelne Pflanzen behandelt: die Tiere auf den anderen arbeiten weiter */
 const card=page.locator('[data-pest-card]'),loss=async()=>{await openTent(page);await page.locator('[data-prevention]').evaluate(node=>{node.open=true});return[await card.locator('[data-release-loss]').count(),/1 im Einsatz/.test(await card.innerText())]};
 await addPest(page,'s',1,'Spruzit','Sprühen',{plantIds:['b1']});assert.deepEqual(await loss(),[0,true]);
 await addPest(page,'s',1,'Spruzit');assert.deepEqual(await loss(),[1,false]);assert.match(await card.locator('[data-release-loss]').innerText(),/Nach Spruzit am .* wohl nicht mehr wirksam\. Neu einsetzen ab/);
 assert.deepEqual(await sprayKinds(page,'Kaliseife'),[],'Ein beendeter Einsatz warnt nicht mehr');assert.deepEqual(await sprayKinds(page,'Spruzit','Sprühen',{day:-1,ignoreId:'s'}),['harm:stop'],'Beim Bearbeiten zählt der eigene Eintrag nicht');
 await page.evaluate(()=>del('s'));await page.evaluate(()=>del('r'));await addRelease(page,'w',1,'encarsia');assert.deepEqual(await sprayKinds(page,'Blautafeln','Gelbtafeln'),['traps:warn']);await page.evaluate(()=>del('w'));
 /* Schwefel und Öl: 14 Tage in beide Richtungen, aber nur auf den Blättern */
 for(const [first,then,ago,method,want] of [['Netzschwefel','Neemöl',13,'Sprühen',['mix:stop']],['Netzschwefel','Neemöl',14,'Sprühen',[]],['Netzschwefel','Neemöl',5,'Gießen',[]],['Neemöl','Netzschwefel',5,'Sprühen',['mix:stop']],['Spruzit','Kaliseife',0,'Sprühen',['mix:warn']],['Spruzit','Kaliseife',1,'Sprühen',[]]]){
  await addPest(page,'m',ago,first);assert.deepEqual(await sprayKinds(page,then,method),want,`${then} ${ago} Tage nach ${first} (${method})`)}
 await page.evaluate(()=>del('m'));const plan=(due,extra)=>page.evaluate(([due,extra])=>putFormItems([{id:'sw',type:'pestp',name:'Netzschwefel',method:'Sprühen'},{id:'st',type:'task',title:'Geplant',act:'pest',envId:'bz',due:addDays(ymd(),due),done:false,...extra}]),[due,extra]);
 await plan(13,{pestId:'sw'});assert.deepEqual(await sprayKinds(page,'Neemöl'),['mix:stop']);await plan(14,{pestId:'sw'});assert.deepEqual(await sprayKinds(page,'Neemöl'),[]);
 await plan(6,{beneficial:'persimilis',pestId:null});assert.deepEqual(await sprayKinds(page,'Netzschwefel'),['release:warn']);await plan(7,{beneficial:'persimilis',pestId:null});assert.deepEqual(await sprayKinds(page,'Netzschwefel'),[]);
 /* Nützlinge untereinander */
 await addRelease(page,'r',2,'swirskii');const pairs=key=>page.evaluate(key=>releaseWarnings(get('bz'),beneficial(key)).map(w=>w.kind),key);assert.deepEqual([await pairs('aphidoletes'),await pairs('persimilis'),await pairs('scimitus')],[['pair'],[],[]]);
}));
test('Combinations: the third use in a row and missing effect suggest another mode of action',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);const reset=async list=>{await page.evaluate(()=>{for(const log of all('log'))if(log.pest||log.finding)del(log.id)});for(const [index,[ago,name]] of list.entries())await addPest(page,'p'+index,ago,name)};
 for(const [name,list,want,options] of [
  ['Spruzit',[[10,'Spruzit']],[]],['Spruzit',[[10,'Spruzit'],[20,'Spruzit']],['resist:warn']],['Spruzit',[[0,'Spruzit'],[10,'Spruzit']],[]],['Spruzit',[[10,'Spruzit'],[61,'Spruzit']],[]],
  ['Spruzit',[[5,'Kaliseife'],[10,'Spruzit'],[20,'Spruzit']],[]],['Spruzit',[[5,'Gelbtafeln'],[10,'Spruzit'],[20,'Spruzit']],['resist:warn']],
  ['Netzschwefel',[[10,'Netzschwefel'],[20,'Netzschwefel']],[]],['Hausmittel',[[10,'Hausmittel'],[20,'hausmittel']],['resist:warn','unknown:note']],
  ['Knoblauchsud',[[14,'Knoblauchsud']],['rhythm:note'],{repeat:14}],['Netzschwefel',[],[],{repeat:14}]]){
  await reset(list);assert.deepEqual(await sprayKinds(page,name,'Sprühen',options),want,`${name} nach ${JSON.stringify(list)}`)}
 await reset([[10,'Spruzit'],[20,'Spruzit']]);await addRelease(page,'r',15,'californicus');assert.deepEqual(await sprayKinds(page,'Spruzit'),[],'Ein Nützling unterbricht die Reihe');
 await reset([[15,'Spruzit'],[8,'Spruzit']]);const title=()=>page.evaluate(()=>sprayWarnings(get('bz'),{name:'Spruzit',method:'Sprühen'})[0].title);
 await addLog(page,{id:'f1',ago:20,finding:{result:'sure',pests:['thrips'],level:'spots'}});await addLog(page,{id:'f2',ago:2,finding:{result:'sure',pests:['thrips'],level:'spots'}});assert.equal(await title(),'Wirkt offenbar nicht');
 await addLog(page,{id:'f2',ago:2,finding:{result:'sure',pests:['thrips'],level:'single'}});assert.equal(await title(),'Das 3. Mal hintereinander');
}));
test('Combinations: reminders show the problem, single taps ask and old entries stay quiet',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await flowerDay(page,30);await page.evaluate(()=>putFormItems([{id:'kn',type:'pestp',name:'Knoblauchsud',dose:10,unit:'ml/L',method:'Sprühen'},{id:'st',type:'task',title:'Spritzen',act:'pest',pestId:'kn',envId:'bz',due:ymd(),repeat:14,done:false}]));
 const saved=()=>page.evaluate(()=>JSON.stringify([...all('log'),...all('task')].sort((a,b)=>a.id.localeCompare(b.id)))),before=await saved();
 await page.evaluate(()=>go({v:'today'}));assert.match(await page.locator('[data-task-warning]').innerText(),/! Nicht in die Blüten sprühen/);
 await page.evaluate(()=>go({v:'plant',id:'b1'}));assert.equal(await page.locator('.dayacts [data-task-warning]').count(),1);await openTent(page);assert.equal(await page.locator('[data-planned-warning=flower]').count(),1);await page.evaluate(()=>go({v:'compat',id:'bz'}));assert.equal(await saved(),before,'Ansehen schreibt nichts');
 await page.evaluate(()=>editTask(get('st')));assert.match(await page.locator('[data-task-compat]').innerText(),/Nicht in die Blüten sprühen[\s\S]*Besser nach Bedarf/);await page.locator('.overlay [name=rep]').selectOption('0');assert.doesNotMatch(await page.locator('[data-task-compat]').innerText(),/Besser nach Bedarf/);await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>{quickAct('pest','bz')});assert.equal(await page.locator('.overlay').count(),1,'Beim ersten Mal öffnet sich das Formular');await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>toggleTask('st'));assert.equal(await page.locator('.dlgbg').count(),0,'Der Hinweis stand schon an der Erinnerung');await page.waitForFunction(()=>get('st').done);assert.equal(await page.evaluate(()=>all('log').filter(l=>l.pest).length),1);
 await page.evaluate(()=>{quickAct('pest','bz')});assert.match(await page.locator('.dlg').innerText(),/Nicht in die Blüten sprühen/);await answerDialog(page,'no');assert.equal(await page.evaluate(()=>all('log').filter(l=>l.pest).length),1);
 await addRelease(page,'r',1,'californicus');await page.evaluate(()=>{toggleTask(get('st').nextId)});assert.match(await page.locator('.dlg').innerText(),/Nützlinge im Einsatz/);assert.doesNotMatch(await page.locator('.dlg').innerText(),/Blüten/);await answerDialog(page,'no');
 await page.evaluate(()=>editLog(get(all('log').find(l=>l.pest?.name==='Knoblauchsud').id)));assert.equal(await page.locator('[data-pest-compat]').innerText(),'');await page.locator('[data-single=pmethod] [data-v="Gießen"]').click();assert.equal(await page.locator('[data-pest-compat]').innerText(),'','Gegossen trifft das Mittel keine Tiere auf den Blättern');
 await page.locator('[data-single=pmethod] [data-v="Sprühen"]').click();assert.match(await page.locator('[data-pest-compat]').innerText(),/Nützlinge im Einsatz[\s\S]*Nicht in die Blüten/);await page.locator('[name=p_name]').fill('Hausm');assert.doesNotMatch(await page.locator('[data-pest-compat]').innerText(),/Wirkstoff unbekannt/);await page.locator('[name=p_name]').blur();assert.match(await page.locator('[data-pest-compat]').innerText(),/Wirkstoff unbekannt/);
}));
test('Combinations: the page shows each tent, compares two things and fits every screen',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await page.evaluate(()=>putFormItems([{...get('bz'),name:'Zelt <i>9'},...[['sw','Netzschwefel'],['ne','Neemöl'],['hm','Haus<b>mittel']].map(([id,name])=>({id,type:'pestp',name,method:'Sprühen'}))]));await addPest(page,'l',3,'Netzschwefel');
 await page.evaluate(()=>go({v:'pests'}));await page.locator('.lrow').filter({hasText:'Kombinationen prüfen'}).click();assert.equal(await page.locator('h1').innerText(),'Kombinationen prüfen');
 assert.deepEqual((await page.locator('.compat-page [data-env]').allInnerTexts()).sort(),['Zelt <i>9','Zelt A','Zelt B'],'Trockenzelte stehen nicht zur Wahl');await page.locator('[data-env=bz]').click();assert.equal(await page.locator('[data-env=bz]').getAttribute('aria-pressed'),'true');
 assert.match(await page.locator('[data-compat-state]').innerText(),/Zuletzt\s*Netzschwefel \(.*\)[\s\S]*Keine Nützlinge/);assert.deepEqual(await page.locator('[data-product]').evaluateAll(rows=>rows.map(row=>[row.querySelector('b').textContent,row.dataset.level])),[['Haus<b>mittel','ok'],['Neemöl','stop'],['Netzschwefel','ok'],['Spruzit Konzentrat','stop']]);
 assert.match(await page.locator('[data-species-group]').filter({hasText:'Phytoseiulus persimilis'}).innerText(),/Erst ab/);assert.match(await page.locator('[data-species-group]').filter({hasText:'Orius'}).innerText(),/Ruht bei 12 Stunden Licht/);
 for(const [first,second,want] of [['product:sw','product:ne',/2 Wochen Abstand[\s\S]*verbrennen/],['product:spray-spruzit','species:californicus',/Tötet die meisten Tiere[\s\S]*1 Woche warten/],['species:swirskii','species:aphidoletes',/Besser nicht zusammen/],['species:persimilis','species:californicus',/Ergänzt sich gut/],['product:hm','species:orius',/Wirkstoff unbekannt/],['agent:traps','species:encarsia',/fangen Schlupfwespen/],['product:ne','product:ne',/Dieselbe Wirkung/]]){
  await page.locator('[data-compare] [name=first]').selectOption(first);await page.locator('[data-compare] [name=second]').selectOption(second);assert.match(await page.locator('[data-compare-result]').innerText(),want,first+' × '+second)}
 await page.evaluate(()=>render());assert.equal(await page.locator('[data-compare] [name=first]').inputValue(),'product:ne','Der Vergleich bleibt beim Neuaufbau');assert.ok(await page.locator('.compat-page a').evaluateAll(links=>links.length>5&&links.every(a=>a.href.startsWith('https://')&&a.rel.includes('noopener'))));
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);render();document.querySelectorAll('.compat-page details').forEach(node=>{node.open=true})},theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${theme} ${width}: kein horizontaler Überlauf`);assert.deepEqual(await page.locator('.compat-page :is(button,select,summary)').evaluateAll(list=>list.filter(node=>node.getBoundingClientRect().height<43.5).map(node=>node.textContent)),[],`${theme} ${width}: Bedienflächen mindestens 44 px`)}
 await page.setViewportSize({width:390,height:844});await page.evaluate(async()=>{await putFormItems([...plantsIn('bz').map(plant=>({...plant,envId:''})),{id:'bf',type:'log',envId:'bz',plantIds:['b1'],date:addDays(ymd(),-9)+'T10:00',acts:['inspect'],finding:{result:'sure',pests:['thrips'],level:'single'},photos:[]}]);go({v:'compat',id:'bz'})});
 assert.match(await page.locator('[data-compat-state]').innerText(),/Hier stehen gerade keine Pflanzen[\s\S]*Im letzten Durchgang gefunden: Thripse/);assert.equal(await page.locator('[data-product],[data-species-group]').count(),0,'Im leeren Zelt gibt es nichts zu behandeln');
 await page.evaluate(()=>{for(const env of envs())mem.items.delete(env.id);go({v:'compat'})});assert.equal(await page.locator('[data-compat-state]').count(),0);assert.equal(await page.locator('[data-compare]').count(),1,'Auch ohne Zelt lässt sich vergleichen');
}));
test('Combinations: the ingredient is recognized by name or chosen in the product form',()=>isolated(async page=>{
 await page.evaluate(()=>{go({v:'pests'});editPest()});const field=page.locator('[data-agent-field]'),first=()=>page.locator('[name=agent] option').first().innerText();
 await page.locator('.overlay [name=name]').fill('Neemöl');assert.equal(await first(),'Am Namen erkannt: Neem');assert.match(await page.locator('[data-agent-info]').innerText(),/Azadirachtin.*Resistenzen möglich/);
 await page.locator('.overlay [name=name]').fill('Geheim');assert.equal(await first(),'Am Namen nicht erkannt');await page.locator('.overlay [data-m="Nützlinge"]').click();assert.equal(await field.isVisible(),false,'Nützlinge haben keinen Wirkstoff');await page.locator('.overlay [data-m="Sprühen"]').click();assert.equal(await field.isVisible(),true);
 await saveSheet(page);assert.equal(await page.locator('[data-agent-missing]').count(),1);await page.locator('.entry').filter({hasText:'Geheim'}).click();await page.locator('[name=agent]').selectOption('oil');await saveSheet(page);assert.equal(await page.locator('[data-agent-missing]').count(),0);
 assert.deepEqual(await page.evaluate(()=>all('pestp').map(p=>[p.name,p.agent,agentOf(p).key])),[['Geheim','oil','oil']]);
}));

test('Knowledge: articles are reachable, link to existing pages and stay read-only',()=>isolated(async page=>{
 const before=await page.evaluate(()=>all('log').length+plans().length);
 await page.evaluate(()=>go({v:'more'}));await page.locator('.lrow').filter({hasText:'Wissen'}).click();
 assert.deepEqual(await page.locator('.know-page .lrow').evaluateAll(rows=>rows.map(row=>row.querySelector('.grow1').firstChild.textContent)),['Coco verstehen','Gießmenge und Rhythmus','Töpfe füllen und umtopfen','Blätter lesen','Vor und nach der Ernte','Stecklinge und Samen im Dome','Nährlösung mischen','Düngervergleich','Messgeräte pflegen und kalibrieren','Trichome lesen','Blätter mikroskopieren','Mikroskop am Mac anschließen','Nützlinge & Vorbeugen','Mehltau','Kombinationen prüfen','Tutorials','KI-Auswertung']);
 for(const [name,title] of [['Nützlinge','Nützlinge & Vorbeugen'],['Schritte je Phase','Mehltau'],['Nährlösung','Nährlösung mischen'],['Düngervergleich','Düngervergleich']]){
  await page.locator('.know-page .lrow').filter({hasText:name}).click();assert.equal(await page.locator('h1').innerText(),title);
  if(name==='Nährlösung'){assert.match(await page.locator('.know-page').innerText(),/pH-Minus[\s\S]*500 bis 1\.500 darüber[\s\S]*4\sg Bittersalz und 12\sg Athena Core/);assert.ok(await page.locator('.know-page a').evaluateAll(links=>links.length>5&&links.every(a=>a.href.startsWith('https://')&&a.rel.includes('noopener'))))}
  if(name!=='Düngervergleich')await page.evaluate(()=>back());
 }
 assert.equal(await page.locator('[data-variant]').count(),4);assert.match(await page.locator('[data-best]').innerText(),/Peters \+ Kalksalpeter \+ Eisen[\s\S]*Empfehlung[\s\S]*2,80 €/);
 assert.equal(await page.locator('.know-badge').count(),1,'Ohne Düngeplan kein „Plan vorhanden“');
 assert.match(await page.locator('[data-article]').innerText(),/Höchstens 85 % und nur so stark, dass der EC etwa 100 über der letzten Gabe liegt/,'Gleicher Einstieg wie am Zelt und in den Plänen');
 const core=page.locator('[data-variant=petersCalcium]');await core.locator('summary').click();assert.match(await core.innerText(),/Blüte W3–6\s+18 g\s+16 g[\s\S]*Eisenchelat: 0,1 g je 40 L/,'Ohne Core braucht es Eisen');
 assert.deepEqual(await page.evaluate(()=>FERTILIZERS.map(item=>item.nutrients.length)),[6,6,6,6]);
 assert.ok(await page.locator('.know-page a').evaluateAll(links=>links.length>8&&links.every(a=>a.href.startsWith('https://')&&a.target==='_blank'&&a.rel.includes('noopener'))));
 assert.doesNotMatch(await page.locator('.know-page').evaluate(el=>el.textContent),/PPFD|DLI|CO₂/);
 await page.evaluate(async()=>{await putFormItems([{id:'kp',type:'plan',name:'Peters <b>',stages:[]}]);render()});
 const peters=page.locator('[data-variant=petersCore]');assert.match(await peters.innerText(),/Plan vorhanden/);await peters.locator('summary').click();await peters.getByRole('button',{name:'Düngeplan öffnen'}).click();assert.equal(await page.evaluate(()=>R.v+R.id),'plankp');
 await page.evaluate(()=>go({v:'plans'}));await page.locator('.lrow').filter({hasText:'Düngervergleich'}).click();assert.equal(await page.locator('[data-article]').getAttribute('data-article'),'duengervergleich');
 await page.evaluate(()=>go({v:'knowledge',id:'gibt-es-nicht'}));assert.equal(await page.locator('h1').innerText(),'Wissen');
 assert.equal(await page.evaluate(()=>all('log').length+plans().length),before+1);
}));

/* Plan wie in der App: Mengen je 40 L, Core als Calciumdünger zuletzt, eine Phase ohne Bittersalz. */
const mixPlan=(extra={})=>({id:'mp',type:'plan',name:'Peters <Test>',tank:40,baseEc:500,products:['Blossom Booster','Grow Mix','Athena Core','Bittersalz'],stages:[{key:'v',name:'Normale Vegetation',phases:['veg'],from:3,amounts:{'Blossom Booster':[5,5],'Grow Mix':[11,11],'Athena Core':[15,15],Bittersalz:[8,8]},ec:[1300,1450],ph:[5.8,6]},{key:'f',name:'Blüte',phases:['flower'],amounts:{'Blossom Booster':[8,8],'Grow Mix':[10,12],'Athena Core':[18,18]},ec:[1500,1650],ph:[5.8,6]}],steps:['Tank mit etwa 32–35 L Wasser befüllen.','Den größten Teil des pH-Minus zugeben, bis etwa pH 6.','Blossom Booster und Grow Mix zusammen lösen.','Bittersalz lösen.','Athena Core zuletzt lösen, je 40 L Tank.','Auf genau 40 L auffüllen, Gesamt-EC messen.','Zusätze aus Zusatzplänen zugeben.','pH einstellen.'],rules:['Regel <1>'],...extra});
const feedLog=(id,days,water,extra={})=>({id,type:'log',envId:'a',plantIds:['plant'],days,acts:['water','feed'],water,nutrients:[{name:'Grow Mix',dose:40,unit:'%'}],mixName:'Peters Bloom',photos:[],...extra});
const saveFeeds=(page,...logs)=>page.evaluate(async logs=>{await putFormItems(logs.map(({days,...log})=>({...log,date:addDays(ymd(),-days)+'T00:0'+(log.minute||1)})));render()},logs);
const drainOf=(page,id='a')=>page.evaluate(id=>drainState(get(id))?.state??null,id);

test('Mixing 1.0.70: the guide shows the plan amounts for strength, liters and stage',()=>isolated(async page=>{
 await page.setViewportSize({width:320,height:700});
 await page.evaluate(async plan=>{await putFormItems([plan,{id:'enz',type:'addon',name:'Enzyme',interval:7,options:[{name:'CANNAZYM',dose:5},{name:'PowerZyme',dose:2}]},{...get('a'),planId:'mp',planPct:85}]);go({v:'env',id:'a',tab:'plants'})},mixPlan());
 const guide=page.locator('.overlay').last(),steps=()=>guide.locator('[data-mix-step]').allInnerTexts(),plain=text=>text.replace(/\s+/g,' ').trim();
 await page.locator('[data-mixing]').click();
 let list=(await steps()).map(plain);assert.equal(list.length,7,'Ohne fälligen Zusatz entfällt sein Schritt');
 assert.match(list[2],/4,3 g Blossom Booster 9,4 g Grow Mix/);assert.match(list[3],/6,8 g Bittersalz/);assert.match(list[4],/12,8 g Athena Core/);assert.match(list[1],/nie umgekehrt/);
 assert.match(list[5],/Ziel-EC 1\.180–1\.310 µS/);assert.match(plain(await guide.locator('[data-mix-lead]').innerText()),/Zelt A · Normale Vegetation · Stärke 85 %/);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await guide.locator('[data-mix-step="1"]').click();await guide.locator('[data-x]').click();await page.locator('[data-mixing]').click();
 assert.equal(await guide.locator('[data-mix-step="1"]').getAttribute('aria-pressed'),'true');assert.equal(await guide.locator('[aria-pressed=true]').count(),1);
 await guide.locator('[data-mix-reset]').click();assert.equal(await guide.locator('[aria-pressed=true]').count(),0);assert.equal(await guide.locator('[data-mix-reset]').isVisible(),false);
 await guide.locator('[name=mixliters]').fill('20');list=(await steps()).map(plain);assert.match(list[0],/16–17,5 L/);assert.match(list[2],/2,2 g Blossom Booster 4,7 g Grow Mix/);assert.match(list[4],/6,4 g Athena Core.*je 40 L/);assert.match(list[5],/genau 20 L/);
 await guide.locator('[name=mixliters]').fill('0');assert.match(plain((await steps())[0]),/16–17,5 L/,'Ungültige Menge ändert nichts');
 await guide.locator('[data-mix-action]').click();
 assert.deepEqual(await page.locator('.nrow [name=ndose]').evaluateAll(fields=>fields.map(field=>field.value)),['4.3','9.4','12.8','6.8'],'Eintrag und Anleitung nennen dieselben Gramm');
 await page.locator('[name=note]').fill('bleibt');await page.locator('.overlay [data-mixing]').click();assert.equal(await page.locator('.overlay').count(),2);await guide.locator('[data-mix-action]').click();
 assert.equal(await page.locator('.overlay').count(),1);assert.equal(await page.locator('[name=note]').inputValue(),'bleibt');await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>putFormItems([{...get('a'),addonIds:['enz']}]));await page.evaluate(()=>openMixing('a'));list=(await steps()).map(plain);assert.equal(list.length,8);assert.match(list[6],/200 ml CANNAZYM oder 80 ml PowerZyme/);await guide.locator('[data-x]').click();
 await page.evaluate(()=>go({v:'plan',id:'mp'}));await page.locator('[data-mixing]').click();
 assert.deepEqual(await guide.locator('option').allInnerTexts(),['Zelt A','Normale Vegetation','Blüte']);await guide.locator('select').selectOption('stage:f');list=(await steps()).map(plain);
 assert.ok(!list.some(text=>/Bittersalz/.test(text)),'Die Blütestufe hat kein Bittersalz');assert.match(list[2],/8 g Blossom Booster 11 g Grow Mix \(10–12 g\)/);assert.match(await guide.innerText(),/EC 1\.500–1\.650/);
 await guide.locator('summary').last().click();assert.match(await guide.innerText(),/Regel <1>/);await guide.locator('[data-x]').click();
 const order=await page.evaluate(plan=>{const make=extra=>mixSteps({plan:{...plan,...extra},stage:plan.stages[0],liters:40});return{own:make({steps:[]}).map(step=>step.doses.flat().map(dose=>dose.name).join('+')),missing:make({steps:['Wasser.','Grow Mix lösen.','pH.']}).map(step=>step.doses.flat().map(dose=>dose.name).join('+'))}},mixPlan());
 assert.deepEqual(order.own.filter(Boolean),['Blossom Booster','Grow Mix','Bittersalz','Athena Core'],'Ohne eigene Schritte kommt Calcium zuletzt');
 assert.deepEqual(order.missing,['','Grow Mix','Blossom Booster+Athena Core+Bittersalz',''],'Kein Produkt fehlt in der Anleitung');
}));

test('Water 1.6: the EC of the tap water changes the amounts, not the target',()=>isolated(async page=>{
 await page.evaluate(async plan=>{await putFormItems([plan,{...get('a'),planId:'mp'},{...get('b'),planId:'mp'}]);go({v:'env',id:'a',tab:'plants'})},mixPlan());
 const stage=()=>page.evaluate(()=>{const st=envStage(get('a')).stage;return [st.ec,planRows(get('mp'),st).map(row=>row.dose)]}),doses=()=>page.locator('.nrow [name=ndose]').evaluateAll(fields=>fields.map(field=>+field.value)),field=page.locator('[data-water-ec]'),set=async value=>{await field.fill(value);await field.blur()},form=()=>page.evaluate(()=>editLog({envId:'a',acts:['feed']}));
 const plain=[5,11,15,8],less=[4.4,9.7,13.3,7.1];
 assert.equal(await field.inputValue(),'500');assert.deepEqual(await stage(),[[1300,1450],plain]);assert.equal(await page.locator('[data-water-note]').count(),0);
 await set('600');assert.deepEqual(await stage(),[[1300,1450],less],'775 von 875 µS Dünger');assert.match(await page.locator('[data-water-note]').innerText(),/100 µS über dem Plan \(500\), deshalb 11 % weniger Dünger/);
 assert.equal(await page.evaluate(()=>envStage(get('b'))?.stage?.water?.ec??waterEc(planOf(get('b')))),600,'Gilt für alle Zelte');
 await page.evaluate(()=>setPlanPct('a',-30));assert.deepEqual((await stage())[0],[1060,1170],'Ziel-EC bei 70 % wie ohne Umrechnung');assert.equal((await stage())[1][1],6.4);await page.evaluate(()=>setPlanPct('a',30));
 await set('0.5');assert.equal(await field.inputValue(),'600','mS/cm wird nicht übernommen');await set('-5');assert.equal(await field.inputValue(),'600');
 await page.locator('[data-mixing]').click();const guide=page.locator('.overlay').last();assert.match(await guide.innerText(),/4,4 g Blossom Booster/);
 await guide.locator('[data-mix-step="0"]').click();await guide.locator('[name=mixwater]').fill('500');assert.match(await guide.innerText(),/5 g Blossom Booster/);assert.equal(await guide.locator('[aria-pressed=true]').count(),1,'Häkchen bleiben');assert.equal(await guide.locator('[data-water-note]').count(),0);
 await guide.locator('[data-x]').click();assert.equal(await field.inputValue(),'500');await set('600');
 await form();assert.equal(await page.locator('[name=w_ecin]').inputValue(),'600');assert.deepEqual(await doses(),less);await page.locator('[name=w_ecin]').fill('500');assert.deepEqual(await doses(),plain);
 await page.locator('.overlay [data-mixing]').click();assert.equal(await guide.locator('[name=mixwater]').inputValue(),'500');await guide.locator('[name=mixwater]').fill('600');await guide.locator('[data-mix-action]').click();
 assert.equal(await page.locator('[name=w_ecin]').inputValue(),'600');assert.deepEqual(await doses(),less);await page.locator('[name=w_ecin]').fill('700');assert.equal(await page.evaluate(()=>waterEc()),600,'Nur für diesen Eintrag');
 await page.locator('.nrow [name=ndose]').first().fill('3');await page.locator('[name=w_ecin]').fill('500');assert.deepEqual((await doses())[0],3,'Eigene Mengen bleiben');await page.locator('[name=w_ecin]').fill('700');await saveSheet(page);
 const id=await page.evaluate(()=>logsOfEnv('a').find(log=>log.nutrients?.length).id);assert.equal(await page.evaluate(id=>get(id).water.ecin,id),700);
 await page.evaluate(id=>editLog(get(id)),id);assert.equal((await doses())[0],3);assert.equal(await page.locator('.overlay [data-water-note]').count(),0,'Alte Einträge ohne Hinweis');await page.locator('.overlay [data-x]').click();
 assert.deepEqual(await page.evaluate(()=>{const log=buildQuick('feed','a',[]).l;return [log.water.ecin,log.nutrients[0].dose,log.planStage.ec]}),[600,4.4,[1300,1450]]);
 assert.deepEqual(await page.evaluate(()=>[flushMix(get('mp')).ec,flushMix(get('mp')).items.map(item=>item.dose)]),[900,[3,9]],'Spülmischung: gleicher EC, weniger Dünger');
 await set('1500');assert.match(await page.locator('[data-water-note]').innerText(),/kein Platz mehr/);assert.deepEqual((await stage())[1],[0,0,0,0]);
 await set('50');assert.match(await page.locator('[data-water-note]').innerText(),/51 % mehr Dünger[\s\S]*auf etwa 500 µS mischen/);
 assert.deepEqual(await page.evaluate(()=>{const plan=get('mp'),st=plan.stages[0];return [waterStage({...plan,baseEc:null},st,900)===st,waterStage(plan,{...st,ec:null},900).amounts===st.amounts]}),[true,true],'Ohne Bezugswert keine Umrechnung');
 await page.evaluate(()=>go({v:'plan',id:'mp'}));assert.match(await page.locator('.wrap').innerText(),/500 µS, dafür gelten die Mengen unten\. Am Zelt rechnet die App mit deinem Wasser \(50 µS\)/);assert.match(await page.locator('.atab').first().innerText(),/Grow Mix\s+11 g/);
 await page.evaluate(()=>go({v:'env',id:'a',tab:'plants'}));await set('');assert.equal(await field.inputValue(),'500');
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);setWaterEc(620)},theme);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${theme} ${width}`);await form();assert.ok(await page.locator('.overlay .sbody').evaluate(n=>n.scrollWidth<=n.clientWidth));await page.locator('.overlay [data-x]').click()}
}));

test('Acid 1.7: pH-down follows the last measured amount and warns about other water',()=>isolated(async page=>{
 await page.evaluate(async plan=>{await putFormItems([plan,{...get('a'),planId:'mp'}]);go({v:'env',id:'a',tab:'plants'})},mixPlan());
 const guide=page.locator('.overlay').last(),step=async index=>(await guide.locator(`[data-mix-step="${index}"]`).innerText()).replace(/\s+/g,' '),form=()=>page.evaluate(()=>editLog({envId:'a',acts:['feed']})),close=()=>guide.locator('[data-x]').click(),set=async(name,value)=>{await guide.locator(`[name=${name}]`).fill(value);await guide.locator(`[name=${name}]`).blur()};
 await page.locator('[data-mixing]').click();assert.match(await step(1),/ml danach im Eintrag notieren[\s\S]*nie umgekehrt/);assert.doesNotMatch(await step(1),/\d ml/,'Ohne Messung keine Menge');
 await set('mixacid','25');assert.match(await step(1),/20 ml pH-Minus[\s\S]*80 % von 25 ml\. Gemessen am [^:]+: 25 ml auf 40 L/);
 let last=await guide.locator('[data-mix-step]').count()-1;assert.match(await step(last),/fehlen noch etwa 5 ml pH-Minus/);
 await guide.locator('[name=mixliters]').fill('20');assert.match(await step(1),/10 ml pH-Minus/);assert.match(await step(last),/2,5 ml/);
 await set('mixacid','-3');assert.equal(await guide.locator('[name=mixacid]').inputValue(),'25');await set('mixph','15');assert.equal(await guide.locator('[name=mixph]').inputValue(),'');
 await set('mixph','7.4');await set('mixwater','620');assert.match(await step(1),/6,3 ml pH-Minus[\s\S]*anders als bei der letzten Messung \(EC 620 statt 500\)[\s\S]*erst die Hälfte von 13 ml/);assert.deepEqual(await page.evaluate(()=>{const {ec,ph,acid,acidL,acidEc}=get('tap-water');return [ec,ph,acid,acidL,acidEc]}),[620,7.4,25,40,500],'Werte überschreiben sich nicht gegenseitig');
 await set('mixwater','500');await close();
 await form();assert.equal(await page.locator('[name=w_phin]').inputValue(),'7.4','Heute gemessener Ausgangs-pH');assert.equal(await page.locator('[data-acid-label]').innerText(),'pH-Minus, ml auf 40 L');assert.equal(await page.locator('[name=w_acid]').getAttribute('placeholder'),'zuletzt 25 ml');assert.equal(await page.locator('[name=w_acid]').inputValue(),'','Nichts Ungemessenes vorbelegen');
 await page.locator('[name=w_acid]').fill('30');await page.locator('[name=date]').evaluate(field=>{field.value=ymd()+'T23:59';field.dispatchEvent(new Event('change'))});await saveSheet(page);
 const log=await page.evaluate(()=>logsOfEnv('a').find(log=>log.water?.acid));assert.deepEqual([log.water.acid,log.water.acidL,log.water.phin,log.water.ecin],[30,40,7.4,500]);
 await page.evaluate(id=>putFormItems([{...get(id),date:addDays(ymd(),-1)+'T10:00'}]),log.id);assert.equal(await page.evaluate(()=>acidRef().ml),25,'Der neuere Wert zählt');
 await page.evaluate(id=>putFormItems([{...get('tap-water'),acidAt:addDays(ymd(),-2)+'T10:00'}]),log.id);assert.equal(await page.evaluate(()=>acidRef().ml),30);
 assert.deepEqual(await page.evaluate(()=>[acidPlan(40,{ec:500,ph:7.9}).changed,acidPlan(40,{ec:599,ph:7.8}).changed,acidPlan(40,{}).first]),['pH 7,9 statt 7,4','',24]);
 assert.match(await page.evaluate(id=>{go({v:'env',id:'a',tab:'log'});return document.body.innerText},log.id),/pH-Minus 30 ml auf 40 L/);
 await page.evaluate(id=>editLog(get(id)),log.id);assert.equal(await page.locator('[name=w_acid]').inputValue(),'30');await page.locator('[name=w_acid]').fill('');await saveSheet(page);assert.deepEqual(await page.evaluate(id=>[get(id).water.acid,get(id).water.acidL],log.id),[undefined,undefined]);
 await page.evaluate(()=>openFlush('a'));assert.match(await step(0),/20 ml pH-Minus/);await close();
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);openMixing('a')},theme);assert.ok(await page.locator('.overlay .sbody').evaluate(n=>n.scrollWidth<=n.clientWidth),`${theme} ${width}`);await close();await form();assert.ok(await page.locator('.overlay .sbody').evaluate(n=>n.scrollWidth<=n.clientWidth));await close()}
}));

test('Drain 1.0.70: a high reading leads through flushing back to feeding',()=>isolated(async page=>{
 await page.evaluate(async plan=>{await putFormItems([plan,{...get('a'),planId:'mp'},{...get('plant'),pot:'11L'}])},mixPlan());
 await saveFeeds(page,feedLog('hoch',1,{ec:1200,rec:4400}));
 const box=()=>page.locator('[data-drain]'),open=()=>page.evaluate(()=>go({v:'env',id:'a',tab:'plants'})),form=()=>page.evaluate(()=>editLog({envId:'a',acts:['feed']})),names=()=>page.locator('.nrow [name=nname]').evaluateAll(fields=>fields.map(field=>field.value));
 await page.evaluate(()=>go({v:'today'}));assert.match(await page.locator('[data-drain-line]').innerText(),/Spülen nötig: Drain-EC 4\.400 µS/);assert.equal(await page.locator('[data-drain-line]').count(),1);
 await open();assert.match(await box().innerText(),/Nächste Gabe: spülen[\s\S]*4\.400 µS[\s\S]*1\.200/);assert.equal(await box().locator('button').count(),1);assert.equal(await page.locator('[data-mixing]').count(),0,'Erst spülen, dann mischen');assert.match(await page.locator('.card.tent-surface').innerText(),/Nach dem Spülen laut Plan/);
 await page.evaluate(async()=>{await putFormItems([{id:'r',type:'task',title:'Düngen',act:'feed',envId:'a',due:ymd()}]);toggleTask('r')});await page.locator('[data-flush]').waitFor();assert.deepEqual(await page.evaluate(()=>[!!get('r').done,all('log').filter(log=>log.acts.includes('feed')).length]),[false,1],'Die Erinnerung bucht nicht still die normale Gabe');
 assert.deepEqual(await names(),['Blossom Booster','Grow Mix','Athena Core','Bittersalz']);assert.equal(await page.locator('.overlay [data-mixing]').count(),0);await page.locator('[data-flush]').click();
 const guide=page.locator('.overlay').last();assert.match(await guide.innerText(),/etwa 7–11 L für einen Topf, also 1 Tank\.[\s\S]*4 g Bittersalz[\s\S]*12 g Athena Core[\s\S]*Drain-EC unter 2\.700 µS/);
 await guide.locator('[data-mix-action]').click();assert.deepEqual(await names(),['Bittersalz','Athena Core']);await page.locator('[name=w_ec]').fill('900');await saveSheet(page);
 const saved=await page.evaluate(()=>logsOfEnv('a').find(isFlush));assert.deepEqual([saved.mixName,saved.planStage,saved.water.ec,saved.acts.includes('feed')],['Spülmischung',undefined,900,true],'Spülen gehört zu keiner Planstufe');assert.deepEqual(await page.evaluate(()=>[get('r').done,get('r').logId===logsOfEnv('a').find(isFlush).id]),[true,true]);
 assert.match(await box().innerText(),/Drain-EC nachtragen/);await box().locator('button').click();assert.deepEqual(await names(),['Bittersalz','Athena Core']);await page.locator('[name=w_rec]').fill('3000');await saveSheet(page);
 assert.match(await box().innerText(),/Noch einmal spülen[\s\S]*3\.000 µS[\s\S]*unter 2\.700/);
 await page.evaluate(()=>editLog(logsOfEnv('a').find(isFlush)));await page.locator('[name=w_rec]').fill('2500');await saveSheet(page);
 assert.match(await box().innerText(),/Gespült, jetzt wieder düngen[\s\S]*höchstens mit EC 1\.200/);assert.equal(await page.locator('[data-mixing]').count(),1);assert.equal(await page.locator('[data-plan-step]').count(),0,'Nur ein Hinweis zur Stärke');
 await box().getByRole('button',{name:'Stärke auf 80 % stellen'}).click();assert.deepEqual(await page.evaluate(()=>[get('a').planPct,envStage(get('a')).stage.ec[1]]),[80,1260]);assert.equal(await box().locator('button').count(),0);
 await page.evaluate(()=>putFormItems([{...get('a'),planId:null,planPct:null}]));
 assert.equal(await page.evaluate(()=>buildQuick('feed','a',[]).l.mixName),'Peters Bloom','Mit einem Tipp wird nie eine Spülung wiederholt');
 await form();await page.locator('[data-mix]').selectOption('last');assert.deepEqual(await names(),['Grow Mix']);assert.equal(await page.locator('.overlay [data-mixing]').count(),1);await page.locator('.overlay [data-x]').click();
}));

test('Drain 1.0.70: limits, repotting, moves, age and pot sizes',()=>isolated(async page=>{
 const flush={mixName:'Spülmischung',nutrients:[{name:'Athena Core',dose:12,unit:'g/Tank'}]};
 assert.equal(await drainOf(page),null);await saveFeeds(page,feedLog('l',1,{ec:1200,rec:1699}));assert.equal(await drainOf(page),'fine');
 for(const [rec,state] of [[1700,'raised'],[2700,'raised'],[2701,'flush']]){await saveFeeds(page,feedLog('l',1,{ec:1200,rec}));assert.equal(await drainOf(page),state,`Drain ${rec}`)}
 await page.evaluate(()=>go({v:'env',id:'a',tab:'plants'}));
 await saveFeeds(page,feedLog('s',0,{ec:900},flush));assert.equal(await drainOf(page),'missing');
 await saveFeeds(page,feedLog('n',0,{ec:1200},{minute:2}));assert.equal(await drainOf(page),'unmeasured');assert.match(await page.locator('[data-drain]').innerText(),/Drain-EC messen/);
 await saveFeeds(page,feedLog('s',0,{ec:900,rec:2500},flush));assert.equal(await drainOf(page),'fine','Nach der nächsten Gabe ist der Hinweis weg');
 await page.evaluate(async()=>{for(const id of ['s','n'])await del(id)});assert.equal(await drainOf(page),'flush');
 await page.evaluate(()=>putFormItems([{...get('plant'),envId:'b'}]));assert.equal(await drainOf(page,'b'),'flush','Der Wert folgt der Pflanze');assert.equal(await drainOf(page),null);
 await saveFeeds(page,{id:'t',type:'log',envId:'b',plantIds:['plant'],days:0,acts:['transplant'],photos:[]});assert.equal(await drainOf(page,'b'),null,'Neues Substrat, neuer Vergleich');
 await page.evaluate(()=>del('t'));await saveFeeds(page,feedLog('l',15,{ec:1200,rec:4400}));assert.equal(await drainOf(page,'b'),null,'Nach 14 Tagen veraltet');
 await saveFeeds(page,feedLog('l',1,{rec:4400}));assert.equal(await drainOf(page,'b'),null,'Ohne EC der Gabe kein Vergleich');
 await saveFeeds(page,feedLog('alt',2,{ec:2900}),feedLog('l',1,{rec:2500},{planStage:{planId:'mp',key:'v',name:'Stufe',ec:[920,1030],pct:70}}));assert.equal(await drainOf(page,'b'),'flush','Ohne Messwert zählt das Ziel dieser Gabe');assert.match(await page.evaluate(()=>drainBox(get('b'))),/2\.500 µS am .*die Gabe hatte laut Plan 975\./);await page.evaluate(()=>del('alt'));
 assert.deepEqual(await page.evaluate(()=>['11L','11','11-L-Topf','18 L Stofftopf','7,5 Liter','30 cm','',null].map(potLiters)),[11,11,11,18,7.5,null,null,null]);
 assert.deepEqual(await page.evaluate(()=>[flushVolume(get('b')),scaleLiters('32–35 L, je 40 L, 5 ml/L, 10 Liter',.5)]),[null,'16–17,5 L, je 40 L, 5 ml/L, 5 Liter']);
 assert.equal(await page.evaluate(()=>drainState(get('dry'))),null);
 await page.evaluate(plan=>putFormItems([plan]),mixPlan());await page.evaluate(()=>planPicker('b'));assert.equal(await page.locator('[data-pct]').count(),0,'Stärke erst mit Plan');await page.locator('[data-p=mp]').click();await page.locator('[data-pct="85"]').click();
 assert.deepEqual(await page.evaluate(()=>[get('b').planId,get('b').planPct,document.querySelector('[data-pct].on').textContent]),['mp',85,'85 %']);
}));

/* Zwei Wachstumsstufen und eine schwächere späte Stufe, wie in den Plänen der App. */
const stagePlan=()=>{const plan=mixPlan(),[normal,bloom]=plan.stages,amounts=(...grams)=>Object.fromEntries(plan.products.map((name,i)=>[name,[grams[i],grams[i]]]));
 return {...plan,stages:[{...normal,key:'e',name:'Frühe Vegetation',from:1,to:2,amounts:amounts(4,8,12,6),ec:[1100,1250]},normal,{...bloom,to:6},{...bloom,key:'s',name:'Späte Blüte',from:7,to:null,amounts:amounts(8,7,13,8),ec:[1250,1350]}]}};
const planFeed=(id,days,key,pct,ec,extra={})=>feedLog(id,days,ec==null?{}:{ec},{planStage:{planId:'mp',key,name:key,ec:extra.target||[920,1030],ph:[5.8,6],pct},...extra});
const doses=page=>page.locator('.nrow [name=ndose]').evaluateAll(fields=>fields.map(field=>field.value));

test('Plan 1.0.70: the stage of a tent can be chosen and changed at any time',()=>isolated(async page=>{
 await page.setViewportSize({width:320,height:700});
 const now=(id='a')=>page.evaluate(id=>{const stage=envStage(get(id));return [stage.stage?.name,stage.chosen]},id),tent=()=>page.evaluate(()=>go({v:'env',id:'a',tab:'plants'})),block=()=>page.locator('[data-mixing]').locator('xpath=..'),pick=page.locator('[data-stage-choice]');
 await page.evaluate(plan=>putFormItems([plan]),stagePlan());await tent();await page.evaluate(()=>planPicker('a'));assert.equal(await pick.count(),0,'Ohne Plan keine Stufe');
 const picker=page.locator('.overlay');await picker.locator('[data-p=mp]').click();
 assert.deepEqual(await picker.locator('[data-stage-choice] option').allInnerTexts(),['Automatisch nach Datum','Frühe Vegetation','Normale Vegetation','Blüte','Späte Blüte']);
 assert.equal(await picker.locator('[data-stage-choice]').inputValue(),'');assert.match(await picker.innerText(),/Jetzt: Normale Vegetation/);assert.deepEqual(await now(),['Normale Vegetation',false]);
 await picker.locator('[data-stage-choice]').selectOption('e');assert.match(await picker.locator('[data-stage-note]').innerText(),/Selbst gewählt, gilt bis zur nächsten Phase\. Nach Datum: Normale Vegetation/);assert.deepEqual(await now(),['Frühe Vegetation',true]);await picker.locator('[data-x]').click();
 assert.match(await block().innerText(),/Heute laut Plan: Frühe Vegetation[\s\S]*4 g[\s\S]*8 g[\s\S]*12 g[\s\S]*6 g/);assert.equal(await pick.inputValue(),'e');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.evaluate(()=>setPlanPct('a',-15));assert.deepEqual(await now(),['Frühe Vegetation',true],'Die Stärke ändert die Stufe nicht');await page.evaluate(()=>setPlanPct('a',15));
 await page.locator('[data-mixing]').click();assert.match(await page.locator('[data-mix-lead]').innerText(),/Frühe Vegetation/);await page.locator('.overlay [data-x]').click();
 assert.equal(await page.evaluate(()=>buildQuick('feed','a',[]).l.planStage.key),'e');
 await page.evaluate(()=>quickAct('feed','a'));assert.equal(await page.locator('.overlay [data-stage]').inputValue(),'e');assert.match(await page.locator('[data-stage-source]').innerText(),/am Zelt gewählt/);assert.deepEqual(await doses(page),['4','8','12','6']);await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>{const log=logsOfEnv('a').find(isFeed);return [log.planStage.key,log.mixName]}),['e','Peters <Test> · Frühe Vegetation']);
 await page.evaluate(()=>go({v:'plan',id:'mp'}));assert.match(await page.locator('.card').filter({hasText:'jetzt: Zelt A'}).innerText(),/^Frühe Vegetation/);
 await page.reload();await page.locator('.tabbar').waitFor();assert.deepEqual(await now(),['Frühe Vegetation',true],'Bleibt nach dem Neustart');
 await tent();await pick.selectOption('v');assert.deepEqual(await now(),['Normale Vegetation',true]);assert.doesNotMatch(await page.locator('[data-stage-note]').innerText(),/Nach Datum/);
 await pick.selectOption('');assert.deepEqual(await now(),['Normale Vegetation',false]);assert.equal(await page.evaluate(()=>'stageChoice' in get('a')),false);assert.equal(await page.locator('[data-stage-note]').count(),0);

 assert.deepEqual(await page.evaluate(()=>{const base={id:'x',type:'env',planId:'mp',updated:1},chosen={...base,stageChoice:{key:'e'},updated:2},pick=env=>[env.stageChoice?.key,env.planPct];
  return [mergeRecord(base,chosen,{...base,planPct:70,updated:3}),mergeRecord(chosen,{...base,updated:4},{...chosen,planPct:70,updated:3})].map(pick)}),[['e',70],[undefined,70]],'Stufe und Stärke von zwei Geräten bleiben beide erhalten');
 await pick.selectOption('e');const phase=phases=>page.evaluate(phases=>putFormItems([{...get('plant'),phases}]),phases),day=days=>page.evaluate(days=>addDays(ymd(),-days),days);
 await phase({veg:await day(40),flower:await day(3)});assert.deepEqual(await now(),['Blüte',false],'Mit der nächsten Phase läuft die Stufe wieder nach Datum');
 await phase({veg:await day(20)});assert.deepEqual(await now(),['Frühe Vegetation',true]);
 await page.evaluate(()=>putFormItems([{...get('plant'),id:'neu',name:'Neue Pflanze'},{...get('plant'),envId:'b'}]));assert.deepEqual(await now(),['Normale Vegetation',false],'Die Auswahl gilt nicht für den nächsten Durchgang');
 await page.evaluate(()=>putFormItems([{...get('plant'),envId:'a'}]));assert.deepEqual(await now(),['Frühe Vegetation',true]);
 await page.evaluate(()=>putFormItems([{...get('mp'),stages:get('mp').stages.filter(stage=>stage.key!=='e')}]));assert.deepEqual(await now(),['Normale Vegetation',false],'Eine gelöschte Stufe gilt nicht weiter');
 await page.evaluate(async plan=>{await putFormItems([plan,{...plan,id:'zwei',name:'Zweiter Plan'}])},stagePlan());assert.deepEqual(await now(),['Frühe Vegetation',true]);
 await page.evaluate(()=>editEnv(get('a')));await page.locator('.overlay [name=notes]').fill('bleibt');await saveSheet(page);assert.deepEqual(await now(),['Frühe Vegetation',true],'Andere Zeltangaben ändern die Stufe nicht');
 await page.evaluate(()=>editEnv(get('a')));await page.locator('.overlay [name=planId]').selectOption('zwei');await saveSheet(page);assert.deepEqual(await now(),['Normale Vegetation',false]);
 await page.evaluate(()=>{togglePlanEnv('mp','a')});assert.deepEqual(await now(),['Normale Vegetation',false],'Ein neuer Plan beginnt nach Datum');
 await page.evaluate(()=>putFormItems([{...get('mp'),stages:get('mp').stages.filter(stage=>stage.phases[0]==='flower')}]));await tent();
 assert.match(await page.locator('.card.tent-surface').innerText(),/keine Stufe für Wachstum/);await pick.selectOption('f');assert.deepEqual(await now(),['Blüte',true],'Auch ohne passende Stufe lässt sich eine wählen');
}));

test('Plan 1.0.70: amounts in the entry follow the stage unless they were changed by hand',()=>isolated(async page=>{
 await page.evaluate(plan=>putFormItems([plan,{...get('a'),planId:'mp',planPct:70}]),stagePlan());
 const form=()=>page.evaluate(()=>editLog({envId:'a',acts:['feed']})),stage=page.locator('.overlay [data-stage]'),source=page.locator('[data-stage-source]'),apply=page.locator('[data-applyplan]'),early=['2.8','5.6','8.4','4.2'],normal=['3.5','7.7','10.5','5.6'];
 await form();assert.deepEqual(await doses(page),normal);assert.match(await source.innerText(),/automatisch gewählt/);
 await stage.selectOption('e');assert.deepEqual(await doses(page),early,'Die Mengen folgen der Stufe');assert.match(await source.innerText(),/nur für diesen Eintrag/);await saveSheet(page);
 const saved=await page.evaluate(()=>{const log=logsOfEnv('a').find(isFeed);return {id:log.id,key:log.planStage.key,mix:log.mixName,doses:log.nutrients.map(row=>String(row.dose))}});
 assert.deepEqual([saved.key,saved.mix,saved.doses],['e','Peters <Test> · Frühe Vegetation · 70 %',early],'Stufe, Name und Mengen passen zusammen');assert.equal(await page.evaluate(()=>envStage(get('a')).chosen),false,'Der Eintrag ändert das Zelt nicht');
 await form();await page.locator('.nrow [name=ndose]').first().fill('9');await stage.selectOption('e');assert.deepEqual(await doses(page),['9',...normal.slice(1)],'Eigene Mengen bleiben stehen');await apply.click();assert.deepEqual(await doses(page),early);
 await stage.selectOption('v');assert.deepEqual(await doses(page),normal);await page.locator('.nrow [data-rm]').first().click();await stage.selectOption('e');assert.deepEqual(await doses(page),normal.slice(1));
 await page.locator('[data-mix]').selectOption('last');assert.deepEqual(await doses(page),early);assert.equal(await source.innerText(),'');assert.match(await page.locator('[data-stgtxt]').innerText(),/Kein Plan für diesen Eintrag/,'Ein geladener Mix zeigt keine Planmengen mehr');await stage.selectOption('v');assert.deepEqual(await doses(page),normal);
 await stage.selectOption('');assert.deepEqual(await doses(page),normal);assert.equal(await source.innerText(),'');await page.locator('.overlay [data-x]').click();
 await page.evaluate(id=>editLog(get(id)),saved.id);await stage.selectOption('v');assert.deepEqual(await doses(page),early,'Gespeicherte Mengen ändert erst der Knopf');await apply.click();assert.deepEqual(await doses(page),normal);await page.locator('.overlay [data-x]').click();
}));

test('Plan 1.0.70: the strength rises in small steps from the last feed',()=>isolated(async page=>{
 await page.evaluate(plan=>putFormItems([plan,{...get('a'),planId:'mp'}]),stagePlan());await page.evaluate(()=>go({v:'env',id:'a',tab:'plants'}));
 const hint=page.locator('[data-plan-step]'),pct=()=>page.evaluate(()=>planPct(get('a'))),kind=async()=>await hint.count()?hint.getAttribute('data-plan-step'):null,set=(key,value)=>page.evaluate(([key,value])=>{setEnvStage('a',key);setPlanPct('a',value-planPct(get('a')))},[key,value]);
 assert.equal(await kind(),null,'Ohne frühere Düngung kein Hinweis');
 await saveFeeds(page,feedLog('alt',3,{ec:900}));assert.equal(await kind(),'jump');assert.match(await hint.innerText(),/Zuletzt EC 900\. Besser in kleinen Schritten/);await hint.locator('button').click();assert.deepEqual([await pct(),await kind()],[55,null]);
 await set('e',55);assert.equal(await kind(),'start');assert.match(await hint.innerText(),/Zuletzt EC 900\. Zum Einstieg passen hier 70 %/);
 await page.evaluate(()=>planPicker('a'));assert.deepEqual(await page.locator('[data-pct]').allInnerTexts(),['100 %','70 %','55 %']);assert.match(await page.locator('.overlay').innerText(),/Zuletzt EC 900\. Zum Einstieg passen hier 70 %/);await page.locator('[data-pct="70"]').click();await page.locator('.overlay [data-x]').click();assert.deepEqual([await pct(),await kind()],[70,null]);
 await saveFeeds(page,planFeed('eins',2,'e',70));assert.equal(await kind(),null,'Eine Gabe reicht noch nicht');
 await saveFeeds(page,planFeed('zwei',1,'e',70,990));assert.equal(await kind(),'up');assert.match(await hint.innerText(),/Zweimal mit etwa EC 990 gedüngt\. Sind Blätter und Drain-EC gut, weiter erhöhen/);assert.match(await page.evaluate(()=>aiTentText(get('a'),[],gpwMemo()).join('\n')),/Vorschlag der App zur Stärke: Zweimal mit etwa EC 990 gedüngt\. .* Passend wären 85 %\.\n/,'Claude kennt denselben Vorschlag');
 await set('e',60);assert.equal(await kind(),null,'Wer schwächer stellt, wird nicht wieder hochgeschickt');await set('e',70);await hint.locator('button').click();assert.deepEqual([await pct(),await kind()],[85,null]);
 await set('e',130);assert.equal(await kind(),'jump');await hint.locator('button').click();assert.equal(await pct(),85,'In der ersten Woche höchstens 85 %');
 await saveFeeds(page,planFeed('zwei',1,'e',100,1175));await set('',100);assert.equal(await kind(),null,'Die Schritte des Plans selbst sind in Ordnung');await set('',120);assert.equal(await kind(),'jump');await hint.locator('button').click();assert.equal(await pct(),90,'Höchstens 150 mehr als zuletzt');
 await saveFeeds(page,planFeed('eins',2,'s',70,1060),planFeed('zwei',1,'s',70,1060));await set('s',70);assert.equal(await kind(),null,'Wo der Plan selbst schwächer wird, nicht erhöhen');
 await set('e',85);await saveFeeds(page,planFeed('eins',2,'e',55,870),planFeed('zwei',1,'e',55,870));await set('e',55);assert.equal(await kind(),'up');
 await saveFeeds(page,{...planFeed('zwei',1,'e',55),water:{ec:870,rec:1500}});assert.equal(await kind(),null,'Bei hohem Drain-EC nicht erhöhen');assert.equal(await page.locator('[data-drain=raised]').count(),1);
}));

test('Release 1.0.72: every module is precached under the address the page asks for',async()=>{
 const {shell}=vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8')+';({shell:SHELL})',{self:{addEventListener(){}}}),build=appSource.match(/const APP_BUILD=(\d+)/)[1];
 const modules=[...appSource.matchAll(/<(?:script src|link rel="stylesheet" href)="([^":]+)"/g)].map(match=>match[1]);assert.ok(modules.length>20);
 for(const module of modules){assert.ok(shell.includes('./'+module),module+' fehlt im Offline-Paket');const version=module.split('?v=')[1];assert.ok(!version||version===build,module+' trägt eine alte Build-Nummer')}
 assert.equal(new Set(shell).size,shell.length,'Keine Cache-Adresse doppelt');
 const aliases=shell.filter(file=>!file.includes('?')&&shell.includes(file+'?v='+build)).sort();
 assert.deepEqual(Array.from(aliases),[],'Auch Botany lädt mit Build-Nummer, keine Datei doppelt im Offline-Paket');assert.ok(modules.includes('mixing.js?v='+build)&&modules.includes('mixing.css?v='+build));
});

test('Flush 1.0.72: the mix follows products, tank and stage of the plan',()=>isolated(async page=>{
 const mix=(extra,stage)=>page.evaluate(([plan,stage])=>{const {items,...rest}=flushMix(plan,stage);return {...rest,items:items.map(item=>`${item.name} ${item.dose}`)}},[mixPlan(extra),stage]);
 const both={tank:40,ec:900,open:false,items:['Bittersalz 4','Athena Core 12']};
 assert.deepEqual(await mix(),both);assert.deepEqual(await page.evaluate(()=>flushMix(null).items.map(item=>item.dose)),[4,12],'Ohne Plan die Standardmischung');
 assert.deepEqual(await mix({products:['Core','Grow','Bloom','Bittersalz'],tank:20}),{tank:20,ec:900,open:false,items:['Bittersalz 2','Core 6']},'Athena mit eigenem Namen und halbem Tank');
 assert.deepEqual(await mix({products:['Grow Mix','Kalksalpeter (Calcinit)','Bittersalz']}),{...both,items:['Bittersalz 4','Kalksalpeter (Calcinit) 11']});
 assert.deepEqual(await mix({products:['Core','Grow'],baseEc:0}),{...both,ec:350,items:['Core 12']},'Osmosewasser, kein Bittersalz im Plan');
 const parts={products:['Coco A','Coco B'],stages:[{key:'v',ec:[1400,1600],amounts:{'Coco A':[20,20],'Coco B':[10,30]}},{key:'k',ec:[900,1000],amounts:{'Coco A':[9,9],'Coco B':[1.6,1.6]}}]};
 assert.deepEqual(await mix(parts),{...both,items:['Coco A 8','Coco B 1.4']},'Ohne Calciumprodukt die schwächste Stufe, verdünnt');assert.deepEqual((await mix(parts,parts.stages[0])).items,['Coco A 8','Coco B 8'],'Am Zelt die Stufe des Zelts');
 assert.deepEqual(await mix({...parts,stages:[{key:'s',ec:[600,700],amounts:{'Coco A':[3,3]}}]}),{...both,ec:650,items:['Coco A 3']},'Nie stärker als die Stufe selbst');
 assert.deepEqual(await mix({products:['Coco A'],stages:[]}),{...both,open:true,items:[]});
 const own=(amounts,extra)=>mix({flush:{amounts,...extra}});
 assert.deepEqual(await own({'Athena Core':15}),{...both,ec:1000,items:['Bittersalz 4','Athena Core 15']},'Leere Felder behalten den Vorschlag');assert.deepEqual(await own({Bittersalz:0,'Grow Mix':3}),{...both,ec:null,items:['Grow Mix 3','Athena Core 12']},'Unbekannter EC wird nicht erfunden');
 assert.equal((await own({'Grow Mix':3},{ec:820})).ec,820);assert.deepEqual(await own({Bittersalz:0,'Athena Core':0}),{...both,ec:500,items:[]},'Nur Wasser');
 assert.deepEqual(await page.evaluate(plans=>plans.map(flushText),[mixPlan(),mixPlan({flush:{amounts:{'Grow Mix':1.5}}}),mixPlan({products:['X'],stages:[]}),mixPlan({flush:{amounts:{Bittersalz:0,'Athena Core':0}}})]).then(list=>list.map(text=>text.replace(/\u00a0/g,' '))),['4 g Bittersalz und 12 g Athena Core auf 40 L','1,5 g Grow Mix, 4 g Bittersalz und 12 g Athena Core auf 40 L','Stark verdünnter Dünger auf 40 L','Nur Wasser auf 40 L']);
}));

test('Flush 1.0.72: the plan page shows limit, mix and the guide for its tents',()=>isolated(async page=>{
 await page.setViewportSize({width:320,height:700});await page.evaluate(plans=>putFormItems([...plans,{...get('plant'),pot:'11 L'}]),[mixPlan(),mixPlan({id:'ap',name:'Athena',products:['Core','Bloom'],tank:20,flush:{over:2500}})]);
 const section=page.locator('[data-flush-plan]'),guide=page.locator('.overlay').last(),open=id=>page.evaluate(id=>go({v:'plan',id}),id),plain=async locator=>(await locator.innerText()).replace(/\s+/g,' ').trim(),fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await open('mp');assert.match(await plain(section),/mehr als 1\.500 µS über der Gabe, spülen statt düngen\. Ab 500 darüber .*40 L 10 L Bittersalz 4 g 1 g Athena Core 12 g 3 g Ziel-EC 900 µS pH 5,8 Spülanleitung$/);await fits();
 assert.deepEqual((await page.locator('[data-flush-from]').allInnerTexts()).map(text=>text.replace(/\s+/g,' ').trim()),['Spülen ab Drain-EC 2.900 µS','Spülen ab Drain-EC 3.100 µS'],'Grenze je Stufe');
 await section.locator('button').click();assert.equal(await guide.locator('[data-mix-step]').count(),6);assert.equal(await guide.locator('[data-mix-action]').count(),0,'Ohne Zelt nichts einzutragen');
 assert.match(await plain(guide),/Mischung aus dem Plan „Peters <Test>“\. Das Spülen ersetzt eine normale Gabe\..*4 g Bittersalz.*12 g Athena Core Zuletzt.*EC etwa 900 µS · pH 5,8.*Etwa 0,7–1 L je Liter Topf.*Drain-EC höchstens 1\.500 µS über der letzten Gabe/);
 await guide.locator('[name=mixliters]').fill('10');assert.match(await plain(guide),/1 g Bittersalz.*3 g Athena Core.*Auf 10 L auffüllen/);await fits();await guide.locator('[data-x]').click();
 await open('ap');assert.match(await plain(section),/mehr als 2\.500 µS über der Gabe.*20 L 10 L Core 6 g 3 g Ziel-EC 850 µS/);assert.match(await page.locator('[data-flush-from]').first().innerText(),/3\.900 µS/);
 await page.evaluate(()=>putFormItems([{...get('a'),planId:'mp'}]));await saveFeeds(page,feedLog('hoch',1,{ec:1200,rec:4400}));await open('mp');
 assert.match(await plain(section.locator('[data-flush-now]')),/Zelt A muss gespült werden, Drain-EC zuletzt 4\.400 µS/);await fits();assert.equal(await section.locator('button').count(),1);await section.getByRole('button',{name:'Spülanleitung für dieses Zelt'}).click();
 assert.match(await plain(guide),/Zelt A · Drain-EC zuletzt 4\.400 µS.*Etwa 7–11 L je Topf.*Drain-EC unter 2\.700 µS/);await guide.locator('summary').first().click();assert.match(await guide.innerText(),/laut Plan mit „Normale Vegetation“ mischen, aber nicht stärker als EC 1\.200/);
 await guide.locator('[data-mix-action]').click();assert.deepEqual(await page.locator('.nrow [name=nname]').evaluateAll(fields=>fields.map(field=>field.value)),['Bittersalz','Athena Core']);assert.deepEqual(await doses(page),['4','12']);await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>putFormItems([{...get('a'),planId:'ap'}]));assert.equal(await drainOf(page),'flush');await page.evaluate(()=>openFlush('a'));assert.match(await plain(guide),/6 g Core.*Drain-EC unter 3\.700 µS/,'Mischung und Grenze gehören zum Plan des Zelts');await guide.locator('[data-x]').click();
 await saveFeeds(page,feedLog('hoch',1,{ec:1200,rec:3600}));assert.equal(await drainOf(page),'raised','Der Plan erlaubt 2500 über der Gabe');await page.evaluate(()=>putFormItems([{...get('a'),planId:'mp'}]));assert.equal(await drainOf(page),'flush');
 await page.evaluate(()=>go({v:'knowledge',id:'mischen'}));const rows=page.locator('.know-page .lrow').filter({hasText:'auf'});assert.deepEqual((await rows.locator('.know-teaser').allInnerTexts()).map(text=>text.replace(/\u00a0/g,' ')),['6 g Core auf 20 L','4 g Bittersalz und 12 g Athena Core auf 40 L']);
 await rows.last().click();assert.match(await plain(guide),/Peters <Test>/);
}));

test('Flush 1.8: flushing is an action of its own and follows the tap water, also afterwards',()=>isolated(async page=>{
 await page.evaluate(async plan=>{await putFormItems([plan,{...get('a'),planId:'mp'},{...get('plant'),pot:'11 L'}]);go({v:'env',id:'a',tab:'plants'})},mixPlan());
 const rows=()=>page.locator('.nrow').evaluateAll(list=>list.map(row=>row.querySelector('[name=nname]').value+' '+row.querySelector('[name=ndose]').value)),on=()=>page.locator('.act.on').evaluateAll(list=>list.map(button=>button.dataset.act)),act=key=>page.locator(`.overlay [data-act=${key}]`).click(),card=async()=>(await page.locator('[data-flush-card]').innerText()).replace(/\s+/g,' '),water=value=>page.locator('.overlay [name=w_ecin]').fill(value),close=()=>page.locator('.overlay [data-x]').last().click();
 const plain=['Bittersalz 4','Athena Core 12'],plan=['Blossom Booster 5','Grow Mix 11','Athena Core 15','Bittersalz 8'];
 /* Schnellaktion am Zelt, auch ohne hohen Drain-EC */
 await page.locator('.tent-actions [data-action=flush]').click();assert.deepEqual([await on(),await rows()],[['flush'],plain]);assert.match(await page.locator('[data-feed-title]').innerText(),/Spülen/);assert.equal(await page.locator('.overlay [data-mix]').isVisible(),false);assert.equal(await page.locator('.overlay [data-stage]').count(),0);
 assert.match(await card(),/aus dem Plan „Peters <Test>“ 4 g Bittersalz und 12 g Athena Core auf 40 L, EC etwa 900 µS\. Rechne mit etwa 7–11 L für einen Topf\. Spülanleitung$/);
 await water('600');assert.deepEqual(await rows(),['Bittersalz 3','Athena Core 9'],'Der EC der Mischung bleibt bei 900');assert.match(await page.locator('.overlay [data-water-note]').innerText(),/100 µS über dem Plan \(500\), deshalb 25 % weniger/);
 /* Wechsel zwischen Düngen und Spülen */
 await water('500');await act('feed');assert.deepEqual([await on(),await rows()],[['feed'],plan]);assert.equal(await page.locator('[data-flush-card]').count(),0);
 await page.locator('.nrow [name=ndose]').first().fill('6');await act('flush');assert.deepEqual(await rows(),plain);await act('feed');assert.equal((await rows())[0],'Blossom Booster 6','Eigene Mengen gehen beim Wechsel nicht verloren');await act('flush');
 await act('flush');assert.deepEqual(await on(),[]);await act('flush');assert.deepEqual([await on(),await rows()],[['flush'],plain]);
 /* Die Anleitung aus dem Eintrag schreibt den Ausgangs-EC zurück */
 await page.locator('[data-flush-guide]').click();const guide=page.locator('.overlay').last();await guide.locator('[name=mixwater]').fill('700');assert.match((await guide.innerText()).replace(/\s+/g,' '),/50 % weniger Dünger.*2 g Bittersalz.*6 g Athena Core.*EC etwa 900 µS/);await guide.locator('[data-mix-action]').click();
 assert.deepEqual(await rows(),['Bittersalz 2','Athena Core 6']);assert.equal(await page.evaluate(()=>waterEc()),500,'Aus dem Eintrag nur für diesen Eintrag');await saveSheet(page);
 const saved=await page.evaluate(()=>{const log=logsOfEnv('a').find(isFlush);return {id:log.id,acts:log.acts,ecin:log.water.ecin,stage:log.planStage,label:logLabel(log),same:isFlush(log)}});assert.deepEqual([saved.acts.sort(),saved.ecin,saved.stage,saved.label],[['feed','water'],700,undefined,'Spülen']);
 await page.evaluate(()=>go({v:'env',id:'a',tab:'log'}));assert.deepEqual(await page.locator('.log-entry .eicons').first().locator('[data-ui-symbol],img').evaluateAll(list=>list.length),1,'Ein Symbol für das Spülen');
 /* Nachträglich: erst der Knopf ersetzt gespeicherte Mengen, andere Produkte bleiben */
 const edit=()=>page.evaluate(id=>editLog(get(id)),saved.id);await edit();assert.deepEqual([await on(),await rows()],[['flush'],['Bittersalz 2','Athena Core 6']]);assert.equal(await page.locator('[data-flush-fill]').count(),0,'Passt schon');
 await page.locator('.overlay [data-addn]').click();await page.locator('.nrow').last().locator('[name=nname]').fill('Eigenes');await page.locator('.nrow').last().locator('[name=ndose]').fill('1');
 await water('600');assert.deepEqual((await rows()).slice(0,2),['Bittersalz 2','Athena Core 6']);assert.match(await card(),/Für Ausgangs-EC 600 wären es 3 g Bittersalz und 9 g Athena Core/);await page.locator('[data-flush-fill]').click();assert.deepEqual(await rows(),['Bittersalz 3','Athena Core 9','Eigenes 1']);assert.equal(await page.locator('[data-flush-fill]').count(),0);
 await water('0.6');assert.deepEqual((await rows()).slice(0,2),['Bittersalz 3','Athena Core 9'],'mS/cm wird nicht verrechnet');await water('600');await saveSheet(page);assert.deepEqual(await page.evaluate(id=>[get(id).water.ecin,get(id).nutrients.map(item=>item.dose),get(id).mixName],saved.id),[600,[3,9,1],'Spülmischung']);
 /* Ein falsch eingetragenes Düngen lässt sich umstellen und verliert seine Planstufe */
 await page.evaluate(()=>editLog({envId:'a',acts:['feed'],date:addDays(ymd(),-1)+'T10:00'}));await saveSheet(page);const fed=await page.evaluate(()=>logsOfEnv('a').find(log=>log.planStage).id);
 await page.evaluate(id=>editLog(get(id)),fed);await act('flush');await act('feed');assert.deepEqual(await rows(),plan);await saveSheet(page);assert.equal(await page.evaluate(id=>get(id).planStage?.key?1:0,fed),1,'Hin und zurück ändert nichts');
 await page.evaluate(id=>editLog(get(id)),fed);await act('flush');await saveSheet(page);assert.deepEqual(await page.evaluate(id=>[isFlush(get(id)),get(id).planStage],fed),[true,undefined]);
 /* Zeltwechsel, Plus-Menü, Pflanze, Anleitung am Zelt */
 await page.evaluate(()=>startFlush({envId:'a'}));await page.locator('.overlay [data-env=b]').click();assert.match(await card(),/Standardmischung ohne Plan/);assert.deepEqual([await on(),await rows()],[['flush'],plain]);await close();
 await page.evaluate(()=>go({v:'today'}));await page.evaluate(()=>{plusMenu()});await page.locator('.pgrid [data-k=flush]').click();assert.deepEqual(await on(),['flush']);assert.equal(await page.locator('.overlay [data-env].on').getAttribute('data-env'),'a');await close();
 await page.evaluate(()=>go({v:'plant',id:'plant'}));await page.locator('.quick-care [data-action=flush]').click();assert.equal(await page.locator('.overlay [data-pid].on').count(),1);await close();
 await page.evaluate(()=>openFlush('a'));await guide.locator('[name=mixwater]').fill('950');await guide.locator('[name=mixwater]').blur();assert.match(await guide.innerText(),/schon so viel EC wie die Spülmischung/);assert.equal(await page.evaluate(()=>waterEc()),950,'Am Zelt gilt der Wert für alle Zelte');await close();
 assert.deepEqual(await page.evaluate(()=>[flushMix({...get('mp'),baseEc:null},null,700),flushMix(get('mp'),null,700)].map(mix=>[mix.ec,mix.items.map(item=>item.dose)])),[[1100,[4,12]],[900,[2,6]]],'Ohne Bezugswert im Plan wird nicht umgerechnet');
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);setWaterEc(620);go({v:'env',id:'a',tab:'plants'})},theme);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${theme} ${width}`);await page.evaluate(()=>startFlush({envId:'a'}));assert.ok(await page.locator('.overlay .sbody').evaluate(n=>n.scrollWidth<=n.clientWidth));await close()}
}));

test('Flush 1.0.72: own values in the plan form replace the suggestion',()=>isolated(async page=>{
 await page.evaluate(plan=>putFormItems([plan]),mixPlan());
 const edit=async()=>{await page.evaluate(()=>editPlan(get('mp')));const fold=page.locator('.plan-flush');if(!await fold.evaluate(node=>node.open))await fold.locator('summary').click()},stored=()=>page.evaluate(()=>get('mp').flush),state=page.locator('[data-flush-state]');
 const dose=name=>page.locator(`[data-flush-dose="${name}"]`),ec=page.locator('[data-flush-ec]'),over=page.locator('[data-flush-over]'),hints=()=>page.locator('[data-flush-fields] input').evaluateAll(fields=>fields.map(field=>field.placeholder)),toasts=text=>page.locator('.toast').filter({hasText:text}).waitFor();
 await edit();assert.deepEqual(await hints(),['0','0','12','4','900','1500']);assert.equal(await state.innerText(),'Vorschlag');await page.locator('[name=ptank]').fill('20');await page.locator('[name=ptank]').blur();assert.deepEqual(await hints(),['0','0','6','2','900','1500'],'Der Vorschlag folgt dem Tank');
 await saveSheet(page);assert.equal(await page.evaluate(()=>'flush' in get('mp')),false,'Ohne eigene Werte wird nichts gespeichert');
 await edit();await page.locator('[name=ptank]').fill('40');await dose('Athena Core').fill('15');assert.equal(await ec.getAttribute('placeholder'),'1000');assert.equal(await state.innerText(),'eigene Werte');await over.fill('2000');await saveSheet(page);
 assert.deepEqual(await stored(),{amounts:{'Athena Core':15},over:2000});await page.evaluate(()=>go({v:'plan',id:'mp'}));assert.match((await page.locator('[data-flush-plan]').innerText()).replace(/\s+/g,' '),/mehr als 2\.000 µS.*Bittersalz 4 g 1 g Athena Core 15 g 3,8 g Ziel-EC 1\.000 µS/);
 await page.evaluate(()=>editPlan(get('mp')));assert.equal(await page.locator('.plan-flush').evaluate(node=>node.open),true,'Eigene Werte sind gleich sichtbar');assert.equal(await dose('Athena Core').inputValue(),'15');
 await over.fill('0');await page.locator('.overlay [data-s]').click();await toasts('die Grenze muss über 0 liegen');await over.fill('2000');await dose('Bittersalz').fill('-1');await page.locator('.overlay [data-s]').click();await toasts('dürfen nicht negativ sein');assert.deepEqual(await stored(),{amounts:{'Athena Core':15},over:2000});await dose('Bittersalz').fill('0');
 await page.locator('[name=pprod]').fill('Blossom Booster, Grow Mix, Kalksalpeter, Bittersalz');await page.locator('[name=pprod]').blur();assert.equal(await dose('Athena Core').count(),0);assert.deepEqual([await dose('Bittersalz').inputValue(),await dose('Kalksalpeter').getAttribute('placeholder'),await over.inputValue()],['0','11','2000'],'Eigene Werte bleiben beim Produktwechsel stehen');
 await dose('Bittersalz').fill('');await over.fill('');assert.equal(await state.innerText(),'Vorschlag');await saveSheet(page);assert.equal(await page.evaluate(()=>'flush' in get('mp')),false);assert.deepEqual(await page.evaluate(()=>flushMix(get('mp')).items.map(item=>item.name)),['Bittersalz','Kalksalpeter']);
 await page.evaluate(()=>editPlan());await page.locator('.plan-flush summary').click();assert.deepEqual(await hints(),['0','0','900','1500']);const stage=page.locator('.stg').first();await stage.locator('[data-prod="Dünger A"]').first().fill('20');await stage.locator('[data-f=ecmin]').fill('1500');await stage.locator('[data-f=ecmin]').blur();assert.deepEqual(await hints(),['8','0','900','1500'],'Auch ein neuer Plan bekommt einen Vorschlag');
}));

test('Flush 1.0.72: a typed drain EC is judged at once',()=>isolated(async page=>{
 const form=()=>page.evaluate(()=>editLog({envId:'a',acts:['feed']})),check=async()=>(await page.locator('[data-drain-check]').innerText()).replace(/\s+/g,' ').trim(),type=async(name,value)=>page.locator(`[name=${name}]`).fill(value),close=()=>page.locator('.overlay [data-x]').last().click();
 await form();assert.equal(await check(),'');await type('w_rec','4400');assert.match(await check(),/^Trag oben den EC der Gabe ein/);await type('w_ec','1200');assert.equal(await check(),'Zu hoch: 3.200 über der Gabe. Nächstes Mal spülen statt düngen. Spülanleitung');
 for(const digits of ['4','44','440'])assert.equal((await type('w_rec',digits),await check()),'','Beim Tippen blitzt nichts auf');
 await type('w_rec','2000');assert.match(await check(),/^Etwas hoch: 800 über der Gabe\. Nächstes Mal 15–20 % unten ablaufen lassen/);assert.equal(await page.locator('[data-flush-next]').count(),0);await type('w_rec','1699');assert.equal(await check(),'✓ Drain-EC passt');
 await type('w_rec','2701');await page.locator('[data-flush-next]').click();const guide=page.locator('.overlay').last();assert.match((await guide.innerText()).replace(/\s+/g,' '),/Drain-EC zuletzt 2\.701 µS.*Ohne Düngeplan am Zelt gilt die Standardmischung.*Drain-EC unter 2\.700 µS/);
 await guide.getByRole('button',{name:'Zurück zum Eintrag'}).click();assert.deepEqual([await page.locator('.overlay').count(),await page.locator('[name=w_rec]').inputValue()],[1,'2701']);await saveSheet(page);assert.equal(await drainOf(page),'flush','Gleiches Ergebnis wie nach dem Sichern');
 await form();await page.locator('[data-flush]').click();await page.locator('.overlay').last().locator('[data-mix-action]').click();await type('w_rec','3000');assert.equal(await check(),'Noch zu hoch. Weiterspülen, bis der Wert unter 2.700 µS liegt.');await type('w_rec','2500');assert.equal(await check(),'✓ Ziel erreicht');await close();
 await page.evaluate(()=>{const id=logsOfEnv('a').find(isFeed).id;editLog(get(id))});assert.equal(await check(),'','Alte Einträge öffnen ohne neuen Rat');await type('w_rec','1300');assert.equal(await check(),'✓ Drain-EC passt');await close();
 await page.evaluate(()=>del(logsOfEnv('a').find(isFeed).id));await saveFeeds(page,feedLog('vor',3,{ec:1000}));await form();await type('w_rec','2600');assert.match(await check(),/^Zu hoch: 1\.600 über der letzten Gabe\./);await close();
 await page.evaluate(plan=>putFormItems([plan,{...get('a'),planId:'mp',planPct:70}]),mixPlan({flush:{over:1000}}));await form();await type('w_rec','2200');assert.match(await check(),/^Zu hoch: 1\.085 über der Gabe\./,'Ohne Messwert zählt das Ziel der Stufe, mit der Grenze des Plans');await page.locator('[data-stage]').selectOption('');assert.match(await check(),/1\.200 über der letzten Gabe/);
 await page.locator('.overlay [data-env=dry]').click();assert.equal(await check(),'');await close();
 await page.evaluate(()=>putFormItems([{id:'tr',type:'log',envId:'a',plantIds:['plant'],date:ymd()+'T00:05',acts:['train'],training:['LST','Spülen'],photos:[]}]));const chips=()=>page.locator('[data-multi=training] .chip').allInnerTexts();
 await page.evaluate(()=>editLog({envId:'a',acts:['train']}));assert.ok(!(await chips()).includes('Spülen'),'Spülen wird als Düngen eingetragen');await close();await page.evaluate(()=>editLog(get('tr')));assert.ok((await chips()).includes('Spülen'));await saveSheet(page);assert.deepEqual(await page.evaluate(()=>get('tr').training.sort()),['LST','Spülen'],'Alte Einträge bleiben erhalten');
}));

test('Drain 1.0.73: a new feed asks for a drain reading that has been missing for a week',()=>isolated(async page=>{
 const hint=async(id='a')=>{await page.evaluate(id=>editLog({envId:id,acts:['feed']}),id);const box=page.locator('.overlay [data-drain-due]'),text=await box.count()?(await box.innerText()).replace(/\s+/g,' '):'';await page.locator('.overlay [data-x]').last().click();return text};
 assert.equal(await hint(),'','Ohne Düngung kein Hinweis');
 await saveFeeds(page,feedLog('alt',6,{ec:1200}));assert.equal(await hint(),'');
 await saveFeeds(page,feedLog('alt',7,{ec:1200}));assert.match(await hint(),/^Runoff EC mitmessen\. Seit dem .* ist keiner eingetragen\. Ablauf auffangen/);
 await saveFeeds(page,feedLog('mess',6,{ec:1200,rec:1300}));assert.equal(await hint(),'','Vor sechs Tagen gemessen reicht');
 await saveFeeds(page,feedLog('mess',7,{ec:1200,rec:1300}),feedLog('neu',2,{ec:1200}));assert.match(await hint(),/Zuletzt am .* eingetragen\./);
 await saveFeeds(page,feedLog('mess',7,{ec:1200,rec:2000}));assert.match(await hint(),/Runoff EC mitmessen/);await saveFeeds(page,feedLog('mess',7,{ec:1200,rec:4400}));assert.equal(await hint(),'','Erst spülen');
 await saveFeeds(page,feedLog('mess',7,{ec:1200,rec:1300}));
 await page.evaluate(()=>putFormItems([{id:'erinnern',type:'task',title:'Düngen',act:'feed',envId:'a',plantIds:['plant'],due:ymd(),done:false}]));await page.evaluate(()=>toggleTask('erinnern'));
 const toast=page.locator('.toast').last();assert.match(await toast.innerText(),/Runoff EC fehlt noch/);await toast.getByRole('button',{name:'Eintragen'}).click();assert.equal(await page.locator('.overlay [data-drain-due]').count(),0,'Gespeicherte Einträge ohne Hinweis');await page.locator('.overlay [name=w_rec]').fill('1300');await saveSheet(page);assert.equal(await hint(),'','Nachgetragen');
 await page.evaluate(async()=>{const id=get('erinnern').logId;await del(id)});assert.match(await hint(),/Zuletzt am/);
 await saveFeeds(page,{id:'t',type:'log',envId:'a',plantIds:['plant'],days:1,acts:['transplant'],photos:[]});assert.equal(await hint(),'','Umtopfen beginnt neu');await page.evaluate(()=>del('t'));
 await saveFeeds(page,feedLog('s',1,{ec:900},{mixName:'Spülmischung'}));assert.match(await hint(),/Seit dem Spülen am .* fehlt er\./);assert.equal(await hint('dry'),'');
}));

test('Coco 1.0.74: five articles with sources, own pictures and links onwards',()=>isolated(async page=>{
 const before=await page.evaluate(()=>all('log').length+plans().length+all('task').length),ids=['coco','coco-rhythmus','coco-topf','coco-blaetter','coco-ernte'];
 await page.setViewportSize({width:320,height:700});
 for(const id of ids){
  await page.evaluate(id=>go({v:'knowledge',id}),id);const article=page.locator('[data-article]');
  assert.equal(await page.locator('h1').innerText(),await page.evaluate(id=>knowledgeArticle(id).title,id));assert.match(await article.innerText(),/^Kurz gesagt/);
  assert.equal(await article.locator('details[open]').count(),0,'Hintergrund bleibt eingeklappt');await article.locator('details').evaluateAll(folds=>folds.forEach(fold=>{fold.open=true}));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+': kein Überlauf bei 320 px');
  const text=await article.evaluate(el=>el.textContent);assert.doesNotMatch(text,/PPFD|DLI|CO₂|undefined|NaN|null/);assert.match(text,/Quellen[\s\S]*Stand \d+\.\d+\.\d{4}/);
  assert.ok(await article.locator('a').evaluateAll(links=>links.length>2&&links.every(a=>a.href.startsWith('https://')&&a.target==='_blank'&&a.rel.includes('noopener'))));
  assert.equal(await article.locator('.lrow').count(),2);await article.locator('.lrow').last().click();assert.ok(await page.evaluate(id=>R.v!=='knowledge'||R.id!==id&&!!knowledgeArticle(R.id),id));
 }
 await page.evaluate(()=>go({v:'knowledge',id:'coco'}));assert.match(await page.locator('[data-article]').innerText(),/pH\s+5,8–6,0\s+5,5–6,5[\s\S]*bis 500 darüber[\s\S]*mehr als 1\.500 über der Gabe, spülen/,'Gleiche Grenzen wie am Zelt');
 await page.evaluate(()=>go({v:'knowledge',id:'coco-blaetter'}));const signs=page.locator('[data-leaf]');assert.equal(await signs.count(),12);
 assert.ok(await signs.locator('img').evaluateAll(async images=>{await Promise.all(images.map(image=>image.decode()));return images.every(image=>image.naturalWidth>0)}),'Alle Zeichnungen laden');
 const {shell}=vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8')+';({shell:SHELL})',{self:{addEventListener(){}}});for(const src of await signs.locator('img').evaluateAll(images=>images.map(image=>image.getAttribute('src'))))assert.ok(shell.includes('./'+src),src+' geht auch offline');
 await page.locator('[data-leaf=edges] summary').click();assert.match(await page.locator('[data-leaf=edges]').innerText(),/mehr als 500 über der Gabe[\s\S]*Ab 1\.500 spülen[\s\S]*öfter gießen[\s\S]*5 bis 10\s% erhöhen/);
 assert.equal(await page.evaluate(()=>all('log').length+plans().length+all('task').length),before,'Lesen legt nichts an');
}));

test('Coco 1.0.74: the rhythm is calculated from tent, pots and feeds',()=>isolated(async page=>{
 const tent=page.locator('[data-coco-tent]'),open=()=>page.evaluate(()=>go({v:'knowledge',id:'coco-rhythmus'})),text=async()=>(await tent.innerText()).replace(/\s+/g,' ').trim(),change=(id,values)=>page.evaluate(({id,values})=>putFormItems([{...get(id),...values}]),{id,values});
 const feeds=(...days)=>page.evaluate(async days=>{for(const log of all('log').filter(isFeed))await del(log.id);await putFormItems(days.map(([ago,rec])=>({id:'g'+ago,type:'log',envId:'bz',plantIds:growingPlants('bz').map(plant=>plant.id),date:addDays(ymd(),-ago)+'T00:01',acts:['water','feed'],water:{ec:1200,...(rec?{rec}:{})},nutrients:[],photos:[]})))},days);
 await open();assert.equal(await tent.count(),0,'Ohne Pflanzen in Blüte nur die allgemeinen Werte');assert.doesNotMatch(await page.locator('[data-article]').innerText(),/dein blühzelt/i);
 await page.evaluate(()=>putFormItems([{id:'bz',type:'env',kind:'grow',name:'Blüte <1>',size:'120x240x200',medium:'Coco',lightOn:'17:00',lightOff:'05:00'},...Array.from({length:12},(_,i)=>({id:'k'+i,type:'plant',name:'K'+i,envId:'bz',pot:'11L',phases:{flower:addDays(ymd(),-30)}}))]));
 await feeds([9],[6],[3],[0]);await open();
 assert.match(await text(),/^Blüte <1> 12 Töpfe mit 11 L, zuletzt etwa alle 3 Tage gedüngt\. Abstand/);
 assert.deepEqual(await tent.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[...row.cells].map(cell=>cell.textContent.replace(/\s/g,' ')).join('|')+(row.className?'*':''))),['1 Tag|1–1,4 kg|14–21 L|ja','2 Tage|1,9–2,9 kg|28–42 L|vielleicht*','3 Tage|2,9–4,3 kg|42–63 L|eher nicht']);
 assert.match(await text(),/eher zu lang\. .*Fehlen dann mehr als 2,5 kg, gieß alle 2 Tage\. Gute Zeit zum Gießen: 19:00 bis 03:00 Uhr$/);
 await feeds([6],[4],[2],[0]);await open();assert.match(await text(),/zuletzt etwa alle 2 Tage gedüngt/);assert.doesNotMatch(await text(),/zu lang/);assert.match(await text(),/2,5 kg, gieß früher\./);
 await feeds([3],[0]);await open();assert.doesNotMatch(await text(),/zuletzt/,'Zwei Gaben ergeben noch keinen Rhythmus');
 await feeds([3],[0,4400]);await open();assert.match(await text(),/Zuerst spülen\. Der Drain-EC ist zu hoch\./);
 for(let i=0;i<12;i++)await change('k'+i,{pot:i?'20 L':''});await change('bz',{lightOn:'',lightOff:''});await open();assert.match(await text(),/12 Töpfe mit 20 L/,'Ein Topf ohne Größe zählt wie die anderen');assert.equal(await tent.locator('.best').innerText().then(row=>row.split(/\s/)[0]),'3');assert.doesNotMatch(await text(),/Gute Zeit/);
 await change('k1',{pot:'10 L'});await open();assert.match(await text(),/im Schnitt 19,1 L/);
 for(let i=0;i<12;i++)await change('k'+i,{pot:'2 L'});await open();assert.equal(await tent.locator('.best').count(),0);assert.match(await text(),/gieß zweimal am Tag/);
 for(let i=0;i<12;i++)await change('k'+i,{pot:''});await open();assert.match(await text(),/Trag die Zeltgröße und bei den Pflanzen die Topfgröße ein/);assert.equal(await tent.locator('table').count(),0);
 await change('bz',{medium:'Erde'});await open();assert.equal(await tent.count(),0,'Die Rechnung gilt nur für Coco');await change('bz',{medium:''});await open();assert.equal(await tent.count(),1);
 for(let i=0;i<12;i++)await change('k'+i,{phases:{flower:await page.evaluate(()=>addDays(ymd(),-13))}});await open();assert.equal(await tent.count(),0,'Erst ab Blütewoche 3');
}));

/* Liest das PDF ohne Hilfsprogramm: jede Adresse der Tabelle muss auf ihr Objekt zeigen, der Text steht als Hexfolge darin */
function readPdf(buffer){
 const raw=buffer.toString('latin1'),start=Number(raw.match(/startxref\n(\d+)/)[1]),table=raw.slice(start).match(/\d{10} 00000 n/g);assert.ok(raw.startsWith('%PDF-1.4'));
 table.forEach((entry,i)=>assert.ok(raw.slice(Number(entry.slice(0,10))).startsWith(`${i+1} 0 obj`),'Adresse von Objekt '+(i+1)));
 for(const [,length,,stream]of raw.matchAll(/\/Length (\d+)>>\nstream\n()((?:BT|q )[\s\S]*?)\nendstream/g))assert.equal(stream.length,Number(length));
 const decode=hex=>new TextDecoder('windows-1252').decode(Buffer.from(hex,'hex'));
 return{pages:Number(raw.match(/\/Count (\d+)/)[1]),images:raw.match(/\/DCTDecode/g)?.length||0,rows:[...raw.matchAll(/BT \/[FB] [\d.]+ Tf ([\d.]+) ([\d.]+) Td <([0-9a-f]*)>/g)].map(m=>({x:+m[1],y:+m[2],text:decode(m[3])}))};
}
const aiSeed=page=>page.evaluate(async()=>{
 const c=document.createElement('canvas');c.width=2400;c.height=1800;c.getContext('2d').fillRect(0,0,2400,1800);const blob=await new Promise(done=>c.toBlob(done,'image/jpeg'));
 const at=n=>addDays(ymd(),-n)+'T10:00',log=(id,envId,n,x)=>({id,type:'log',envId,plantIds:[],date:at(n),acts:[],photos:[],...x}),many=[1,2,3,4,5,6,7,8];
 await putFormItems([log('f','a',1,{plantIds:['plant'],acts:['water','feed'],water:{ec:1200,ph:5.8,rec:4400,ecin:500},nutrients:[{name:'Grow Mix',dose:40,unit:'g'}],note:'Bla\u0308tter gelb 🐞 → prüfen <b>\n# keine Überschrift'}),
  log('i','a',2,{plantIds:['plant'],acts:['inspect'],finding:{result:'sure',pests:['thrips'],level:'low'}}),log('k','b',2,{acts:['env'],env:{temp:24.4,rh:48}}),log('alt','a',40,{note:'Uralter Eintrag'}),
  ...many.map(i=>log('pa'+i,'a',3,{photos:['fa'+i]})),log('pb','b',9,{photos:['fb1']}),
  {id:'preis',type:'productPrice',name:'Geheimpreis',cents:4711,quantity:1,unit:'Stück',date:ymd()},{id:'lager',type:'stockProduct',name:'Geheimlager',unit:'Stück'},{id:'dome',type:'env',kind:'dome',name:'Dome'}],[...many.map(i=>['fa'+i,blob]),['fb1',blob]]);
});
test('AI share 1.0.76: package holds diary, checks of the app and newest photos, but no prices',()=>isolated(async page=>{
 await aiSeed(page);const pack=choice=>page.evaluate(choice=>{const p=aiPackage({envId:'',days:30,photos:6,...choice});return{...p,text:p.lines.join('\n')}},choice);
 const all=await pack();
 for(const part of [/EC 1\.200 µS/,/Runoff EC 4\.400 µS/,/Grow Mix 40 g/,/24,4 °C/,/Drain-EC 4\.400 µS am .* Bewertung der App: Nächste Gabe: spülen/,/Offener Befund: Bestätigt: Thripse/,/### Dome \(Anzuchtdome\)/,/Im Glas/,/Empfiehl dort kein reines Wasser/])assert.match(all.text,part);
 assert.doesNotMatch(all.text,/Uralter Eintrag|Geheim|undefined|null|NaN|\[object/);assert.equal(all.photos.length,6);const second=async photos=>(await pack({photos})).photos.some(photo=>photo.id==='fb1');
 assert.deepEqual([await second(6),await second(12)],[false,true],'Ein leeres Zelt nimmt den anderen keine Fotos weg');await page.evaluate(()=>putFormItems([{id:'zweite',type:'plant',name:'Zweite',envId:'b',phases:{veg:ymd()}}]));assert.ok(await second(6),'Jedes Zelt mit Pflanzen und Fotos ist vertreten');await page.evaluate(()=>del('zweite'));
 assert.match((await pack({days:0})).text,/Uralter Eintrag/);const one=await pack({envId:'b',photos:12});assert.doesNotMatch(one.text,/Grow Mix|Im Glas/);assert.equal(one.photos.length,1);assert.equal((await pack({photos:0})).photos.length,0);
}));
test('AI share 1.0.76: one readable PDF goes to the share menu and nothing is stored',()=>isolated(async page=>{
 await aiSeed(page);await page.evaluate(()=>{window.shared=null;navigator.canShare=x=>x.files.length===1;navigator.share=async x=>{window.shared=x};go({v:'more'})});
 const count=()=>page.evaluate(async()=>[(await req('items','readonly',s=>s.getAll())).length,outbox.size]),before=await count(),ready=page.locator('[data-ai-share]:not([disabled])'),status=page.locator('[data-ai-status]');
 await page.locator('[data-ai-link]').click();await page.locator('[data-ai-start]').click();await ready.waitFor();assert.match(await status.innerText(),/^Bereit: 13 Einträge und 9 Fotos/);await page.locator('.ai-fold').first().locator('summary').click();
 await page.locator('[data-ai-choice=photos][data-value="6"]').click();await page.getByText('Bereit: 13 Einträge und 6 Fotos').waitFor();
 for(const width of [320,390,1280])for(const theme of ['light','dark']){await page.setViewportSize({width,height:844});await page.evaluate(t=>setTheme(t),theme);assert.ok(await page.evaluate(()=>{const o=document.querySelector('.overlay .sbody');return o.scrollWidth<=o.clientWidth}))}
 await ready.click();await page.getByText('Schreib in Claude „Bitte auswerten“').waitFor();
 const [keys,name,type,data]=await page.evaluate(async()=>{const file=shared.files[0],url=await new Promise(done=>{const reader=new FileReader();reader.onload=()=>done(reader.result);reader.readAsDataURL(file)});return[Object.keys(shared),file.name,file.type,url.split(',')[1]]});
 assert.deepEqual(keys,['files']);assert.match(name,/^grow-auswertung-\d{4}-\d\d-\d\d\.pdf$/);assert.equal(type,'application/pdf');
 const pdf=readPdf(Buffer.from(data,'base64')),text=pdf.rows.map(row=>row.text).join(' ');assert.equal(pdf.images,6);assert.ok(pdf.pages>=8);assert.ok(pdf.rows.every(row=>row.x>=24&&row.y>=24&&row.y<842),'Alles liegt auf der Seite');
 assert.match(text,/Auftrag: Grow-Auswertung/);assert.match(text,/Notiz: Blätter gelb -> prüfen <b> \/ # keine Überschrift/);assert.match(text,/Foto 6: Zelt A/);assert.deepEqual(await count(),before,'Teilen legt keine Datensätze an');
}));
test('AI share 1.0.76: without a share menu the PDF can be saved, missing photos are named',()=>isolated(async page=>{
 await aiSeed(page);await page.evaluate(async()=>{navigator.canShare=undefined;await req('photos','readwrite',s=>s.delete('fb1'));mem.photos.delete('fb1');go({v:'env',id:'b'})});
 await page.evaluate(()=>{envMenu()});await answerDialog(page,'ai');assert.equal(await page.locator('[data-ai-env]').inputValue(),'b');
 await page.getByText('1 Foto war nicht verfügbar.').waitFor();assert.ok(await page.locator('[data-ai-share]').isDisabled());
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-ai-save]').click()]),pdf=readPdf(fs.readFileSync(await download.path()));
 assert.equal(pdf.images,0);assert.match(pdf.rows.map(row=>row.text).join(' '),/Hinweis: Foto 1 fehlt im PDF/);
}));
test('AI share 1.0.77: trends, plan rules, harvests and gaps are named, a dome gets no feeding rules',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const day=n=>addDays(ymd(),-n),at=(n,time='18:00')=>day(n)+'T'+time,log=(id,envId,date,x)=>({id,type:'log',envId,date,acts:[],plantIds:[],photos:[],...x}),climate=(id,envId,n,temp,rh)=>log(id,envId,at(n),{acts:['env'],env:{temp,rh,lightState:envId==='dome'?undefined:'on'}});
  const plan={id:'plan',type:'plan',name:'Testplan',tank:40,baseEc:500,products:['Core'],rules:['Kein PK-Booster'],notes:'Wasser mit 42 mg/L Calcium',stages:[{key:'s',name:'Blüte',phases:['flower'],from:1,ec:[1500,1700],ph:[5.8,6],amounts:{Core:[20,20]}}]};
  const plant=(id,envId,strain,phases,x)=>({id,type:'plant',name:id,envId,strain,phases,...x});
  await putFormItems([plan,{...get('a'),lightOn:'17:00',lightOff:'05:00',schedule:'12/12',planId:'plan',planPct:50},{...get('plant'),envId:'b'},{id:'dome',type:'env',kind:'dome',name:'Dome'},{id:'dry',type:'env',kind:'dry',name:'Trocken'},
   plant('blume','a','Kush',{veg:day(50),flower:day(20)}),plant('alt','dry','Kush',{veg:day(200),flower:day(170),drying:day(110),curing:day(100),done:day(80)},{archived:true}),plant('samen','dome','Kush',{germination:day(1)}),
   {id:'kush',type:'strain',name:'Kush',mildew:'prone',again:'ja'},{id:'mix',type:'mix',name:'Testmix',items:[{name:'Grow',dose:1}]},{id:'neem',type:'pestp',name:'Neemöl',method:'Sprühen'},
   log('ernte','dry',at(110),{acts:['harvest','phase'],phase:'drying',plantIds:['alt'],harvest:{n:1},fromEnvs:{a:['alt']}}),log('glas','dry',at(100),{acts:['harvest','phase'],phase:'curing',plantIds:['alt'],harvest:{n:1,dry:80}}),
   {id:'run:a:1',type:'tentRun',sequence:1,envId:'a',envName:'Zelt A',logId:'ernte',date:at(110),plantIds:['alt'],harvestLogIds:['ernte']},
   climate('k1','a',1,24,65),climate('k2','a',5,25,48),climate('k3','dome',0,25,86),climate('k4','dome',1,24,75),
   ...[2,5,8].map((n,i)=>log('gabe'+n,'a',at(n,'20:00'),{acts:['water','feed'],plantIds:['blume'],water:{ec:1200+100*i,ph:5.8}})),log('mittel','a',at(45),{acts:['pest'],plantIds:['blume'],pest:{name:'Neemöl',method:'Sprühen'}}),
   ...[1,2,3,4,5].map(i=>log('neu'+i,'a',at(1,'21:0'+i),{photos:['neu'+i]})),log('frueher','a',at(8,'21:00'),{photos:['frueher']}),
   {id:'mikro',type:'microscopy',envId:'a',plantIds:['blume'],strain:'Kush',captured:at(3),note:'Milchig',original:'trichome',thumb:'klein'},{id:'mikroalt',type:'microscopy',envId:'a',plantIds:['alt'],strain:'Kush',captured:at(4),note:'',original:'trichome-alt'},
   {id:'spritzen',type:'task',title:'Neem sprühen',envId:'a',due:day(-9),act:'pest',pestId:'neem',repeat:7,done:false},{id:'raum',type:'roomTodo',title:'Belüftung montieren',material:'Geheimschrauben'}]);
 });
 const pack=choice=>page.evaluate(choice=>{const p=aiPackage({envId:'',days:30,photos:4,...choice});return{...p,text:p.lines.join('\n')}},choice),tent=await pack({envId:'a'}),dome=await pack({envId:'dome'}),all=await pack({});
 for(const part of [/Klima bei Licht an, Mittel aus 2 Messungen: 24,5 °C \(24 bis 25\)/,/1 von 2 Messungen außerhalb/,/65 % Licht an \(RLF zu hoch\)/,/3 Gaben, im Mittel alle 3 Tage, zuletzt vor 2 Tagen/,/EC 1\.200, pH 5,8; .*EC 1\.400/,/heute Blüte: Core 10 g auf 40 L · EC 1\.\d+–1\.\d+ µS/,
  /Kein PK-Booster/,/42 mg\/L Calcium/,/Spülmischung: /,/letzten 60 Tage: .*Neemöl \(Sprühen\)/,/Fehlt: .*Klima bei Licht aus/,/Ertrag bisher Ø 80 g je Pflanze/,/anfällig für Mehltau/,/Run 1, geerntet .*Blüte Ø 60 Tage.*trocken 80 g/,/Zelt A · Kush: [\d.]+ Blüte Tag 18, Einschätzung des Nutzers: Milchig/,/Neem sprühen · Neemöl · Zelt A · alle 7 Tage · Hinweis der App: Nicht in die Blüten/])assert.match(tent.text,part);
 assert.doesNotMatch(tent.text,/Belüftung montieren|In Domes|: 24 °C · 65 % RLF/);assert.match(all.text,/Belüftung montieren/);assert.match(all.text,/Den EC nur in kleinen Schritten[\s\S]*In Domes wird nur befeuchtet/);
 assert.deepEqual(tent.photos.map(photo=>photo.id).sort(),['frueher','neu4','neu5','trichome'].sort());assert.match(tent.text,/Zelt A, .* 21:05, Blüte Tag 20/);assert.match(tent.text,/Mikroskop \(Trichome\), Kush, Blüte Tag 18 · Einschätzung des Nutzers: Milchig/);
 assert.match(dome.text,/1 von 2 Messungen außerhalb/);assert.match(dome.text,/86 % \(RLF zu hoch\)/);assert.match(dome.text,/Richtwerte der App: Licht: .* Luft: /);assert.match(dome.text,/Substrat und Lampe \(in der App nicht erfasst\)/);assert.match(dome.text,/In Domes wird nur befeuchtet/);
 assert.doesNotMatch(dome.text,/kleinen Schritten|Testmix|Testplan|Neemöl|Licht aus/);for(const {text} of [tent,dome,all])assert.doesNotMatch(text,/Geheim|undefined|null|NaN|Infinity|\[object/);
}));

test('AI share 1.0.78: a photo from the harvest day still shows the plants in flower while they hang in the grow tent',()=>isolated(async page=>{
 const labels=await page.evaluate(async()=>{
  const day=n=>addDays(ymd(),-n),photo=(id,envId,n)=>({id,type:'log',envId,plantIds:['reif'],date:day(n)+'T12:00',acts:[],photos:[id]});
  await putFormItems([{id:'dry',type:'env',kind:'dry',name:'Trockenzelt'},{id:'reif',type:'plant',name:'Reif',strain:'Kush',envId:'dry',phases:{veg:day(90),flower:day(60),drying:day(5)}},
   photo('davor','a',6),photo('erntetag','a',5),photo('haengt','dry',5),photo('danach','dry',4)]);
  return Object.fromEntries(aiPackage({envId:'',days:30,photos:12}).photos.map(({id,stage})=>[id,stage]));
 });
 assert.deepEqual(labels,{davor:'Blüte Tag 55',erntetag:'Blüte Tag 56',haengt:'Trocknung Tag 1',danach:'Trocknung Tag 2'});
}));

test('AI share 1.0.82: topic and own question shape the task, only fitting topics are offered',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const day=n=>addDays(ymd(),-n),log=(id,envId,n,x)=>({id,type:'log',envId,date:day(n)+'T18:00',acts:[],plantIds:[],photos:[],...x});
  await putFormItems([{id:'dome',type:'env',kind:'dome',name:'Dome'},{id:'blume',type:'plant',name:'blume',envId:'a',strain:'Kush',phases:{veg:day(50),flower:day(20)}},{id:'alt',type:'plant',name:'alt',envId:null,strain:'Kush',archived:true,phases:{veg:day(200),flower:day(170),drying:day(110),curing:day(100)}},
   log('ernte','a',110,{acts:['harvest','phase'],phase:'drying',plantIds:['alt'],harvest:{n:1}}),{id:'run:a:1',type:'tentRun',sequence:1,envId:'a',envName:'Zelt A',logId:'ernte',date:day(110)+'T18:00',plantIds:['alt'],harvestLogIds:['ernte']},
   log('w1','a',160,{acts:['env'],env:{temp:24,rh:50}}),log('w2','a',150,{acts:['env'],env:{temp:26,rh:60}}),log('w3','a',150,{acts:['water','feed'],water:{ec:1400,rec:2000}}),log('spaeter','a',50,{acts:['env'],env:{temp:40,rh:90}}),
   log('neu','a',1,{photos:['neu']}),{id:'mikro',type:'microscopy',envId:'a',plantIds:['blume'],strain:'Kush',captured:day(3)+'T18:00',note:'',original:'trichome',thumb:'klein'}]);
 });
 const pack=choice=>page.evaluate(choice=>{const p=aiPackage({envId:'a',days:30,photos:1,...choice});return{...p,text:p.lines.join('\n')}},choice);
 const [plain,problem,harvest,run]=[await pack({}),await pack({topic:'problem',question:'Warum\nkrallen die Blätter?'}),await pack({topic:'harvest'}),await pack({topic:'run',days:0})];
 assert.match(plain.text,/Die nächsten zwei bis drei Wochen/);assert.match(plain.text,/Steht im Chat eine eigene Frage/);assert.doesNotMatch(plain.text,/Frühere Auswertungen|Seit der letzten Auswertung|ersetzt a1b2/,'Ohne Vorgeschichte keine Regeln dazu');
 assert.match(problem.text,/Thema Problem klären/);assert.match(problem.text,/Eigene Frage des Nutzers: „Warum \/ krallen die Blätter\?“/);assert.match(problem.text,/Mögliche Ursachen: höchstens drei/);assert.doesNotMatch(problem.text,/zwei bis drei Wochen: je Zelt/);
 assert.deepEqual([plain.photos[0].id,harvest.photos[0].id],['neu','trichome'],'Bei der Ernte zählt zuerst das Mikroskop');
 assert.match(run.text,/Run 1.*Mittel in der Blüte: 25 °C \(2×\), 55 % \(2×\), EC der Gaben 1\.400 \(1×\), Runoff EC 2\.000 \(1×\)/);
 for(const {text}of[plain,problem,harvest,run]){assert.match(text,/Erinnerung \| JJJJ-MM-TT \| Zelt \| Schritt/);assert.doesNotMatch(text,/undefined|NaN|null|\[object|\\n/)}
 await page.evaluate(()=>{window.shared=null;navigator.canShare=()=>true;navigator.share=async x=>{window.shared=x};openAiShare('a')});
 const ready=page.locator('[data-ai-share]:not([disabled])'),shown=()=>page.locator('[data-ai-choice=topic]').evaluateAll(chips=>chips.filter(chip=>chip.offsetParent).map(chip=>chip.dataset.value+(chip.classList.contains('on')?'*':'')));
 await ready.waitFor();assert.deepEqual(await shown(),['overview','problem','feeding','harvest','micro*','run'],'Neue Mikroskop-Aufnahmen schlagen ihr Thema vor');
 await page.locator('[data-value=run]').click();await ready.waitFor();assert.equal(await page.locator('[data-ai-scope]').innerText(),'Alles · 12 Fotos');
 await page.locator('[data-ai-env]').selectOption('dome');await ready.waitFor();assert.deepEqual(await shown(),['overview*','problem'],'Im Dome weder Düngung noch Ernte');assert.match(await page.locator('[data-ai-scope]').innerText(),/^30 Tage/);
 await page.locator('[data-ai-question]').fill('Wann lüften?');assert.ok(await page.locator('[data-ai-share]').isDisabled(),'Beim Tippen geht kein alter Stand hinaus');await ready.click();
 const data=await page.evaluate(async()=>{const bytes=new Uint8Array(await shared.files[0].arrayBuffer());let text='';for(const byte of bytes)text+=String.fromCharCode(byte);return btoa(text)});
 assert.match(readPdf(Buffer.from(data,'base64')).rows.map(row=>row.text).join(' '),/Eigene Frage des Nutzers: „Wann lüften\?“/);
}));

test('AI tips 1.0.82: lines of an answer are read tolerantly and checked with the rules of the app',()=>isolated(async page=>{
 const read=await page.evaluate(async()=>{
  const day=n=>addDays(ymd(),n),german=date=>date.split('-').reverse().join('.');
  await putFormItems([{id:'blume',type:'plant',name:'blume',envId:'a',strain:'Kush',phases:{veg:day(-80),flower:day(-40)}},{id:'da',type:'task',title:'Netz spannen',envId:'a',due:day(3),done:false},{id:'fakt-a1b2',type:'aiNote',kind:'fact',text:'Alt',envId:'a',created:'2026-01-01'}]);
  return aiReadAnswer(['Kurzfazit | alles gut','Erinnerung | JJJJ-MM-TT | Zelt | Schritt','```',`- **Erinnerung** | ${german(day(2))} | zelt a | \`Runoff EC\` messen`,`Erinnerung|${day(-5)}|Zelt A|Netz  spannen`,`2. Erinnerung: | morgen | Zelt Z | Lüfter <b>prüfen</b>`,`| Erinnerung | 2026-02-31 | Allgemein | Mit Neemöl sprühen |`,
   `Erinnerung | ${day(1)} | Zelt A | Mit Neemöl sprühen`,`Erinnerung | ${day(1)} | Zelt A | Kein Neemöl mehr sprühen`,`Tipp | ${day(0)} bis ${day(9)} | Zelt A | Text eins`,`Tipp | ${day(0)} bis ${day(9)} | Zelt A | Text eins`,`Tipp | ${day(4)} | Allgemein | Ohne Ende`,`Tipp | ${day(-20)} bis ${day(-9)} | Zelt A | Vorbei`,
   'Gelernt | Zelt A | Neu | ersetzt (A1B2)','Gelernt | Zelt B | alt','Gelernt | Zelt A | ALT','Gelernt | Zelt | Text','Tipp | leer','```'].join('\r\n')).map(({kind,text,envId,due,from,until,known,hint,old})=>[kind,text,envId,due&&dayDiff(ymd(),due),from&&dayDiff(ymd(),from),until&&dayDiff(ymd(),until),known||'',hint?1:0,old?.id||''].map(value=>value??'-').join('|'));
 });
 assert.deepEqual(read,['task|Runoff EC messen|a|2|-|-||0|','task|Netz spannen|a|0|-|-|schon als Erinnerung eingetragen|0|','task|Zelt Z: Lüfter <b>prüfen</b>|-|-|-|-||0|','task|Mit Neemöl sprühen|-|-|-|-||0|','task|Mit Neemöl sprühen|a|1|-|-||1|','task|Kein Neemöl mehr sprühen|a|1|-|-||0|',
  'tip|Text eins|a|-|0|9||0|','tip|Ohne Ende|-|-|4|18||0|','tip|Vorbei|a|-|-20|-9|schon vorbei|0|','fact|Neu|a|-|-|-||0|fakt-a1b2','fact|alt|b|-|-|-||0|','fact|ALT|a|-|-|-|schon übernommen|0|']);
}));

test('AI tips 1.0.82: taken over tips show in the tent, ratings and facts shape the next evaluation',()=>isolated(async page=>{
 const day=n=>page.evaluate(n=>addDays(ymd(),n),n),records=type=>page.evaluate(async type=>(await req('items','readonly',s=>s.getAll())).filter(item=>item.type===type),type),pack=(envId='a')=>page.evaluate(envId=>aiPackage({envId,days:30,photos:0}).lines.join('\n'),envId);
 const answer=[`Erinnerung | ${await day(1)} | Zelt A | Runoff EC messen`,`Tipp | ${await day(0)} bis ${await day(5)} | Zelt A | Erst <b>spülen</b>, dann düngen.`,`Tipp | ${await day(0)} bis ${await day(5)} | Zelt A | Mehr Umluft unten.`,`Tipp | ${await day(6)} bis ${await day(9)} | Zelt A | Netz bereitlegen.`,'Gelernt | Zelt A | Nachts wird es feucht.','Gelernt | Zelt B | Trocknet schnell.'].join('\n');
 await page.evaluate(()=>go({v:'more'}));await page.locator('[data-ai-link]').click();assert.match(await page.locator('.ai-page').innerText(),/Noch nichts übernommen/);await page.locator('[data-ai-answer]').click();
 const save=page.locator('.overlay [data-s]');assert.ok(await save.isDisabled());await page.locator('[data-ai-text]').fill('Alles gut');assert.match(await page.locator('[data-ai-found]').innerText(),/keine Zeilen für die App/);assert.ok(await save.isDisabled());
 await page.evaluate(text=>Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>text},configurable:true}),answer);await page.locator('[data-ai-paste]').click();assert.equal(await page.locator('[data-ai-entry]').count(),6);assert.equal(await page.locator('[data-ai-entry] b b').count(),0,'Text bleibt Text');
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:800});assert.ok(await page.evaluate(()=>{const o=document.querySelector('.overlay .sbody');return o.scrollWidth<=o.clientWidth}),width+' px')}
 await page.locator('[data-ai-entry=fact] input').last().uncheck();await save.click();await page.locator('.overlay').waitFor({state:'detached'});
 const [task]=await records('task');assert.deepEqual([task.title,task.envId,task.act,task.ai,task.done],['Runoff EC messen','a',null,await day(0),false]);assert.equal((await records('aiNote')).length,4);
 for(const width of [320,1280]){await page.setViewportSize({width,height:800});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' px')}
 assert.equal(await page.locator('[data-ai-group=a] [data-ai-tip]').count(),3);assert.equal(await page.locator('[data-ai-group=a]:not([open])').count(),0,'Nach dem Übernehmen offen');
 await page.evaluate(()=>go({v:'env',id:'b'}));assert.equal(await page.locator('[data-ai-tent]').count(),0);await page.evaluate(()=>go({v:'env',id:'a'}));const tent=page.locator('[data-ai-tent]');assert.equal(await tent.getAttribute('open'),null,'Am Zelt eingeklappt');await tent.locator('summary').click();
 await tent.locator('[data-ai-rate=helped]').first().click();await page.waitForFunction(()=>all('aiNote').some(note=>note.rating==='helped'));assert.equal(await page.locator('[data-ai-tent] [aria-pressed=true]').count(),1);assert.notEqual(await tent.getAttribute('open'),null,'Bleibt nach der Bewertung offen');
 await tent.locator('[data-ai-rate=wrong]').last().click();await page.waitForFunction(()=>all('aiNote').some(note=>note.rating==='wrong'));assert.equal(await tent.locator('[data-ai-tip]').count(),2,'Was nicht passt, verschwindet');
 await page.evaluate(id=>{toggleTask(id)},task.id);await answerDialog(page,'done');await page.waitForFunction(id=>get(id).done,task.id);
 const text=await pack();assert.match(text,/Geh danach „Frühere Auswertungen“ durch/);assert.match(text,/- Seit der letzten Auswertung: /);assert.match(text,/- \(\w{4}\) Zelt A: Nachts wird es feucht\./);assert.match(text,/Erst <b>spülen<\/b>, dann düngen\. · gilt bis [\d.]+ · hat geholfen/);assert.match(text,/Mehr Umluft unten\. · galt ab [\d. bis]+ · passt nicht/);assert.match(text,/Netz bereitlegen\. · gilt ab [\d. bis]+ · nicht bewertet/);assert.match(text,/Schritt · Zelt A: Runoff EC messen · erledigt am \d\d\.\d\d\.\d{4} · nicht bewertet/);
 assert.doesNotMatch(await pack('b'),/Nachts wird es feucht|Runoff EC messen|Umluft unten/,'Nur zum gewählten Zelt');
 const fact=(await records('aiNote')).find(note=>note.kind==='fact');await page.evaluate(sign=>{go({v:'ai'});openAiAnswer();const input=document.querySelector('[data-ai-text]');input.value='Gelernt | Zelt A | Nachts bis 65 %. | ersetzt '+sign;input.oninput()},fact.id.slice(-4));
 assert.match(await page.locator('[data-ai-entry]').innerText(),/Ersetzt: Nachts wird es feucht\./);await save.click();await page.locator('.overlay').waitFor({state:'detached'});const facts=(await records('aiNote')).filter(note=>note.kind==='fact');assert.deepEqual(facts.map(note=>[note.id,note.text]),[[fact.id,'Nachts bis 65 %.']]);
 await page.locator('[data-ai-add]').click();await page.locator('.overlay [name=text]').fill('Gegossen wird abends');await saveSheet(page);assert.match(await page.locator('[data-ai-group=""]').innerText(),/Allgemein[^]+Gegossen wird abends\s+von dir/);assert.match(await pack('b'),/Allgemein: Gegossen wird abends/);
 await page.locator('[data-ai-fact]').first().click();await page.locator('.overlay [data-del]').click();await answerDialog(page,'ok');await page.waitForFunction(()=>all('aiNote').filter(note=>note.kind==='fact').length===1);
 await page.evaluate(async()=>{await putFormItems(all('aiNote').filter(note=>note.kind==='tip').map(note=>({...note,from:addDays(ymd(),-120),until:addDays(ymd(),-100)})));go({v:'ai'})});assert.equal(await page.locator('[data-ai-group=a] .over[data-ai-tip]').count(),3);assert.doesNotMatch(await pack(),/Umluft unten/,'Alte Tipps fallen weg');
 assert.doesNotMatch(await page.locator('#app').innerText(),/undefined|NaN|null/);
 assert.deepEqual(await page.evaluate(()=>[{kind:'tip',text:'x',from:'2026-01-01',until:'2026-01-02'},{kind:'fact',text:'x'},{kind:'tip',text:'x',from:'2026-01-01'},{kind:'fact'}].map(note=>usableRecord({id:'n',type:'aiNote',...note}))),[true,true,false,false],'Unvollständige Tipps brechen keine Ansicht ab');
}));

test('AI evaluations 1.0.84: reminders and tips stay with their tent and evaluation, results reach the next one',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 const state=id=>page.evaluate(id=>get(id),id),pack=(envId='a')=>page.evaluate(envId=>aiPackage({envId,days:30,photos:0}).lines.join('\n'),envId),day=n=>page.evaluate(n=>addDays(ymd(),n),n),step=id=>page.locator(`[data-ai-step=${id}]`),german=async n=>(await day(n)).split('-').reverse().join('.');
 await page.evaluate(async()=>{
  const day=n=>addDays(ymd(),n),task=(id,envId,ai,due,title,x)=>({id,type:'task',title,envId,due:day(due),repeat:0,act:null,done:false,created:'',...ai==null?{}:{ai:day(ai)},...x}),tip=(id,envId,source,from,until,text)=>({id,type:'aiNote',kind:'tip',text,envId,from:day(from),until:day(until),rating:null,created:'',source:day(source)});
  await putFormItems([task('alt-aaa1','a',-40,-38,'Altes erledigt',{done:true,doneAt:day(-38),rating:'helped'}),task('uralt','a',-200,-190,'Uralt',{done:true,doneAt:day(-190)}),
   task('s-bbb2','a',-4,-1,'Runoff <b>messen</b>'),task('s-ccc3','a',-4,2,'Tafeln tauschen'),task('s-ddd4','b',-4,1,'Lüfter reinigen'),task('serie','a',-4,0,'Haube wischen',{repeat:7}),task('weg','geloescht',-4,3,'Ohne Zelt'),
   tip('t-eee5','a',-4,2,8,'Netz bereitlegen.'),task('eigen','a',null,-1,'Schelle nachziehen',{done:true,doneAt:day(-1)}),task('eigen2','a',null,1,'Eigene offen')]);
  go({v:'ai'});
 });
 assert.deepEqual(await page.locator('[data-ai-group]').evaluateAll(cards=>cards.map(card=>[card.dataset.aiGroup,card.open,card.querySelector('.ai-count').textContent])),[['a',false,'3 offen, davon 1 überfällig · 1 Tipp'],['b',false,'1 offen'],['',false,'1 offen']]);
 await page.locator('[data-ai-group=a] > summary').click();
 assert.deepEqual(await page.locator('[data-ai-group=a] [data-ai-day]').evaluateAll(days=>days.map(section=>[section.dataset.aiDay,!!section.closest('[data-ai-past]')])),[[await day(-4),false],[await day(-40),true],[await day(-200),true]],'Neueste zuerst, Abgeschlossenes eingeklappt');
 assert.equal(await step('s-bbb2').locator('[data-symbol=claudeReminder]').count(),1);
 assert.deepEqual(await page.evaluate(()=>[get('s-bbb2'),get('eigen2'),{...get('s-bbb2'),act:'feed'}].map(t=>new DOMParser().parseFromString(taskTitleHTML(t),'text/html').querySelector('img')?.dataset.symbol)),['claudeReminder','reminder','claudeReminder']);
 assert.equal(await page.locator('[data-ai-step] .ai-text b').count(),0,'Text bleibt Text');assert.match(await step('s-bbb2').innerText(),/Überfällig/);
 await page.locator('[data-ai-past] > summary').click();
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.ai-page button')].filter(b=>b.offsetParent).every(b=>b.offsetHeight>=44)),width+' px')}
 await page.setViewportSize({width:390,height:844});

 await step('s-bbb2').locator('.ai-check').click();await answerDialog(page,'done');await page.waitForFunction(()=>get('s-bbb2').done);assert.equal((await state('s-bbb2')).doneAt,await day(0));
 await page.locator('.toast button',{hasText:'Ergebnis notieren'}).click();await page.locator('.overlay [name=result]').fill('2.100, also\nzu hoch');await saveSheet(page);assert.match(await step('s-bbb2').innerText(),/Erledigt am[^]+Ergebnis: 2\.100/);
 await step('s-bbb2').locator('[data-ai-rate=helped]').click();await page.waitForFunction(()=>get('s-bbb2').rating==='helped');assert.equal(await step('s-bbb2').locator('.chip').count(),1,'Nur die gewählte Bewertung bleibt stehen');
 await step('s-ccc3').locator('.ai-text').click();assert.match(await page.locator('.overlay .ai-origin').innerText(),/Aus der KI-Auswertung vom/);await page.locator('[data-ai-drop]').click();await page.waitForFunction(()=>get('s-ccc3').skipped);assert.match(await step('s-ccc3').innerText(),/Verworfen am/);
 let text=await pack();
 for(const line of [`### Auswertung vom ${await german(-4)}`,`- Schritt · Zelt A: Runoff <b>messen</b> · erledigt am ${await german(0)} · hat geholfen · Ergebnis: 2.100, also / zu hoch`,`- Schritt · Zelt A: Tafeln tauschen · verworfen am ${await german(0)} · passt nicht`,`- Schritt · Zelt A: Haube wischen · offen, fällig am ${await german(0)} · alle 7 Tage`,`- Tipp (eee5) · Zelt A: Netz bereitlegen. · gilt ab ${await german(2)} bis ${await german(8)} · nicht bewertet`,`- Schritt · Zelt A: Altes erledigt · erledigt am ${await german(-38)} · hat geholfen`,`- ${await german(1)}: Eigene offen · Zelt A`,`- ${await german(-1)}: Schelle nachziehen · Zelt A`])assert.ok(text.includes('\n'+line+'\n'),line);
 assert.doesNotMatch(text,/Uralt|Lüfter reinigen|undefined|NaN/,'Zu alt oder anderes Zelt');assert.match(await pack(''),/Lüfter reinigen · offen/);
 await page.locator('.toast button',{hasText:'Rückgängig'}).click();await page.waitForFunction(()=>!get('s-ccc3').done);const reopened=await state('s-ccc3');for(const key of ['doneAt','rating','skipped'])assert.ok(!(key in reopened),key);
 assert.match(await pack(),new RegExp(`- Schritt \\(ccc3\\) · Zelt A: Tafeln tauschen · offen, fällig am ${await german(2)}\n`));
 await page.evaluate(async()=>{await putFormItems([{...get('serie'),result:'alt',rating:'helped'}]);await toggleTask('serie')});const next=await page.evaluate(()=>get(get('serie').nextId));assert.ok(next.ai&&!next.done);for(const key of ['doneAt','rating','result','logId'])assert.ok(!(key in next),'Der Folgetermin beginnt neu: '+key);

 await page.evaluate(()=>{window.shared=null;navigator.canShare=()=>true;navigator.share=async x=>{window.shared=x};go({v:'ai'})});await page.locator('[data-ai-start]').click();await page.locator('[data-ai-env]').selectOption('b');await page.locator('[data-ai-share]:not([disabled])').waitFor();assert.match(await page.locator('[data-ai-status]').innerText(),/Dazu 2 Erinnerungen aus früheren Auswertungen/);
 await page.locator('[data-ai-share]').click();await page.waitForFunction(()=>shared);await page.locator('.overlay [data-x]').click();assert.match(await page.locator('[data-ai-next]').innerText(),/Es fehlt noch die Antwort/);assert.match(await page.locator('[data-ai-answer]').getAttribute('class'),/primary/);
 await page.locator('[data-ai-answer]').click();await page.locator('[data-ai-text]').fill([`Erinnerung | ${await day(3)} | Zelt A | Tafeln nur unten tauschen | ersetzt CCC3`,`Erinnerung | ${await day(1)} | Hauptzelt | Umluft prüfen`,`Tipp | ${await day(0)} bis ${await day(9)} | Zelt A | Netz bereitlegen. | ersetzt eee5`,'Gelernt | Allgemein | Trocknet schnell.'].join('\n'));
 assert.equal(await page.locator('[data-ai-entry] input:checked').count(),4);assert.equal(await page.locator('[data-ai-assign]').count(),2,'Nur ohne erkanntes Zelt wählbar');assert.match(await page.locator('[data-ai-entry]').nth(1).innerText(),/Hauptzelt: Umluft prüfen/);
 await page.locator('[data-ai-entry=fact] input').uncheck();await page.locator('[data-ai-entry=task] [data-ai-assign]').selectOption('b');assert.match(await page.locator('[data-ai-entry]').nth(1).innerText(),/^\s*Umluft prüfen/);assert.equal(await page.locator('[data-ai-entry=fact] input').isChecked(),false,'Die Auswahl bleibt');
 await page.locator('.overlay [data-s]').click();await page.locator('.overlay').waitFor({state:'detached'});
 const [moved,tip,added,today]=[await state('s-ccc3'),await state('t-eee5'),await page.evaluate(()=>all('task').find(task=>task.title==='Umluft prüfen')),await day(0)];
 assert.deepEqual([moved.title,moved.due,moved.ai,tip.from,tip.until,tip.source,added.envId,added.ai],['Tafeln nur unten tauschen',await day(3),today,today,await day(9),today,'b',today]);assert.match(await page.locator('[data-ai-next]').innerText(),/Letzte Auswertung am/);
 await page.evaluate(()=>go({v:'env',id:'b'}));assert.equal(await page.locator('[data-ai-tent] [data-ai-step]').count(),2);await page.evaluate(()=>go({v:'cal'}));assert.doesNotMatch(await page.locator('#app').innerText(),/undefined|NaN|null/);
}));

test('AI optimised 1.0.90: advice, warnings and waiting plants reach the PDF, empty tents do not crowd out photos',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const day=n=>addDays(ymd(),-n),log=(id,envId,n,x)=>({id,type:'log',envId,date:day(n)+'T10:00',acts:[],plantIds:[],photos:[],...x}),plant=(id,envId,phases)=>({id,type:'plant',name:id,envId,strain:'Kush',phases});
  await putFormItems([{...get('a'),medium:'Coco',size:'120x120x200'},plant('blume','a',{flower:day(20)}),plant('jung','nursery',{veg:day(9)}),{id:'nursery',type:'env',kind:'nursery',name:'Anzucht'},{...get('plant'),envId:'nursery'},
   {id:'nik',type:'pestp',name:'Nikotinsud',method:'Sprühen'},{id:'tafel',type:'pestp',name:'Gelbtafeln',method:'Aufhängen'},{id:'geplant',type:'task',title:'Abwehrmittel',envId:'a',due:day(-1),act:'pest',pestId:'nik',done:false},
   log('muecken','a',2,{acts:['inspect'],plantIds:['blume'],finding:{result:'sure',pests:['fungusGnats'],level:'low'}}),log('milben','a',1,{acts:['inspect'],plantIds:['blume'],finding:{result:'suspect',pests:['spiderMites']}})]);
 });
 const pack=choice=>page.evaluate(choice=>aiPackage({envId:'a',days:30,photos:0,...choice}).lines.join('\n'),choice),tent=await pack({}),all=await pack({envId:''}),nursery=await pack({envId:'nursery'}),run=await pack({envId:'b',topic:'run',days:0});
 assert.match(tent,/Bestätigt: Trauermücken.* · Rat der App: \S/);assert.match(tent,/Verdacht: Spinnmilben.* · Rat der App: erst bestimmen\. \S/);assert.match(tent,/- Nikotinsud.*Hinweis der App: \S/);assert.doesNotMatch(tent,/- Gelbtafeln.*Hinweis/);assert.match(tent,/Abwehrmittel · Nikotinsud · Zelt A/);
 assert.match(tent,/Kush, Blüte Tag 21 von ca\. 60[^\n]*: blume/);assert.doesNotMatch(tent,/Alter 21 Tage/,'Ohne Datum vor der Blüte ist das Alter unbekannt');
 assert.match(tent,/Höchstens etwa 350 Wörter/);assert.doesNotMatch(tent,/Zelte im Einzelnen|Schädlinge im selben Raum/);assert.match(all,/Höchstens etwa 600 Wörter/);assert.match(all,/Zelte im Einzelnen/);
 assert.match(nursery,/Schädlinge im selben Raum: Zelt A \(bestätigt: Trauermücken; Verdacht: Spinnmilben\)/);
 assert.match(run,/### Anzucht: Pflanzen für die nächsten Durchgänge\n- .*jung/);assert.doesNotMatch(tent,/für die nächsten Durchgänge/);
 for(const text of [tent,all,nursery,run])assert.doesNotMatch(text,/undefined|null|NaN|\[object/);
}));

test('AI optimised 1.0.90: the app proposes tent and topic, an evaluation settles it and an own choice stays',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});const suggestions=()=>page.evaluate(()=>aiSuggestions().map(({env,topic,why})=>[env.id,topic,why])),change=items=>page.evaluate(items=>putFormItems(items),items),day=n=>page.evaluate(n=>addDays(ymd(),-n),n);
 assert.deepEqual(await suggestions(),[],'Ohne Anlass kein Vorschlag');await page.evaluate(()=>go({v:'ai'}));assert.equal(await page.locator('.ai-next').count(),0);
 const flower=async(id,envId,n)=>({id,type:'plant',name:id,envId,strain:'Kush',phases:{veg:await day(n+30),flower:await day(n)}});
 await change([await flower('reif','a',50),{id:'leer',type:'env',kind:'grow',name:'Zelt <C>'},{id:'run:leer:1',type:'tentRun',sequence:1,envId:'leer',envName:'Zelt C',logId:'x',date:await day(6)+'T10:00',plantIds:[],harvestLogIds:[]},
  {id:'befund',type:'log',envId:'b',date:await day(2)+'T10:00',acts:['inspect'],plantIds:['neu'],photos:[],finding:{result:'sure',pests:['thrips'],level:'low'}},{id:'neu',type:'plant',name:'neu',envId:'b',phases:{veg:await day(10)}}]);
 const found=await suggestions();assert.deepEqual(found.map(([id,topic])=>[id,topic]),[['b','problem'],['a','harvest'],['leer','run']]);assert.match(found[0][2],/^Thripse bestätigt$/);assert.match(found[1][2],/^Blüteziel ca\. /);assert.match(found[2][2],/^Zelt leer, zuletzt geerntet am /);
 await page.evaluate(()=>{navigator.canShare=()=>true;navigator.share=async()=>{};go({v:'ai'})});const rows=page.locator('[data-ai-suggest]');assert.equal(await rows.count(),3);assert.match(await rows.nth(2).innerText(),/Zelt <C>: Nächster Run/);
 for(const width of [320,390,1280])for(const theme of ['light','dark']){await page.setViewportSize({width,height:844});await page.evaluate(t=>setTheme(t),theme);assert.ok(await page.evaluate(width=>document.documentElement.scrollWidth<=width&&[...document.querySelectorAll('[data-ai-suggest]')].every(row=>row.offsetHeight>=44),width),width+' px')}
 await page.setViewportSize({width:390,height:844});await rows.first().click();const topic=()=>page.locator('[data-ai-choice=topic].on').getAttribute('data-value'),why=page.locator('[data-ai-why]'),tent=page.locator('[data-ai-env]');
 assert.deepEqual([await tent.inputValue(),await topic()],['b','problem']);assert.equal(await why.innerText(),'Passt gerade: Thripse bestätigt');
 await tent.selectOption('a');assert.equal(await topic(),'harvest');await tent.selectOption('');assert.equal(await topic(),'overview');assert.equal(await why.innerText(),'');
 await page.locator('[data-value=feeding]').click();await tent.selectOption('b');assert.equal(await topic(),'feeding','Die eigene Wahl bleibt');assert.equal(await why.innerText(),'');
 await page.locator('[data-ai-share]:not([disabled])').click();await page.getByText('Schreib in Claude „Bitte auswerten“').waitFor();assert.match(await page.locator('[data-ai-take]').getAttribute('class'),/primary/);await page.locator('.overlay [data-x]').click();
 const settled=async n=>change(['a','b','leer'].map((id,i)=>({id:'tipp'+i,type:'aiNote',kind:'tip',text:'x',envId:id,from:'2026-01-01',until:'2026-01-02',rating:null,created:'',source:n})));
 await settled(await day(0));assert.deepEqual(await suggestions(),[],'Was die letzte Auswertung schon kannte, ist kein Anlass');
 await settled(await day(7));assert.deepEqual((await suggestions()).map(([id,topic])=>[id,topic]),[['b','problem'],['a','harvest'],['leer','run']]);
 await change([{...await page.evaluate(()=>get('befund')),date:await day(9)+'T10:00'}]);assert.deepEqual((await suggestions()).find(([id])=>id==='b'),['b','overview','Letzte Auswertung vor 7 Tagen']);
}));

test('AI optimised 1.0.90: ticking off opens the fitting form, the value reaches the next evaluation',()=>isolated(async page=>{
 await page.evaluate(async()=>{const task=(id,envId,title)=>({id,type:'task',title,envId,due:ymd(),repeat:0,act:null,done:false,created:'',ai:addDays(ymd(),-1)});
  await putFormItems([{id:'dome',type:'env',kind:'dome',name:'Dome'},task('klima','a','Temperatur bei Licht aus messen'),task('runoff','a','Runoff EC messen'),task('lampe','a','Lampe 2 auf 60 % stellen'),task('lupe','a','Unterseiten auf Spinnmilben prüfen'),task('foto','a','Blätter fotografieren'),task('topf','a','Töpfe anheben'),task('pause','a','Bis Montag nicht düngen'),
   task('dungdome','dome','Runoff EC messen'),task('lichtdry','dry','Lampe aus'),task('leer','b','Runoff EC messen'),task('ohne',null,'Temperatur messen'),{id:'eigen',type:'task',title:'Temperatur messen',envId:'a',due:ymd(),repeat:0,act:null,done:false,created:''}]);go({v:'ai'})});
 const form=id=>page.evaluate(id=>aiForm(get(id))?.label||'',id),tick=id=>page.evaluate(id=>{toggleTask(id)},id),done=id=>page.waitForFunction(id=>get(id).done,id),state=id=>page.evaluate(id=>get(id),id);
 assert.deepEqual(await Promise.all(['klima','runoff','lampe','lupe','foto','topf','pause','dungdome','lichtdry','leer','ohne'].map(form)),['Messwert eintragen','Düngen eintragen','Licht einstellen','Kontrolle eintragen','Fotos eintragen','','','','','','']);
 await page.setViewportSize({width:320,height:844});await page.evaluate(async()=>{const wort='x'.repeat(70);await putFormItems([{...get('klima'),id:'lang',title:'Temperatur messen '+wort}]);go({v:'cal'})});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=320),'Lange Wörter brechen im Kalender um');
 await tick('lang');await page.locator('.dlg').waitFor();assert.ok(await page.evaluate(()=>{const box=document.querySelector('.dlg');return box.scrollWidth<=box.clientWidth}));await answerDialog(page,'""');await page.evaluate(async()=>{await del('lang');go({v:'ai'})});
 await tick('topf');await done('topf');await tick('eigen');await done('eigen');assert.equal(await page.locator('.dlgbg').count(),0,'Eigene Erinnerungen haken direkt ab');
 await tick('klima');await answerDialog(page,'""');assert.equal((await state('klima')).done,false);await tick('klima');await answerDialog(page,'form');await page.locator('.overlay [data-x]').click();await page.locator('.overlay').waitFor({state:'detached'});assert.equal((await state('klima')).done,false,'Abbrechen lässt sie offen');
 await tick('klima');await answerDialog(page,'form');await page.locator('.overlay [name=t]').fill('17.8');await page.locator('.overlay [name=h]').fill('61');await page.locator('.overlay [data-s]').click();await done('klima');const saved=await state('klima');assert.equal(await page.evaluate(id=>get(id).env.temp,saved.logId),17.8);
 const pack=()=>page.evaluate(()=>aiPackage({envId:'a',days:30,photos:0}).lines.join('\n'));assert.match(await pack(),/Temperatur bei Licht aus messen · erledigt am [\d.]+ · nicht bewertet · eingetragen: 17,8 °C · 61 % RLF/);
 await page.evaluate(()=>{pestPanels.set('ai:a',true);go({v:'more'});go({v:'ai'})});const row=page.locator('[data-ai-step=klima]');assert.match(await row.innerText(),/Eingetragen: 17,8 °C · 61 % RLF/);assert.doesNotMatch(await row.innerText(),/\p{Extended_Pictographic}/u);
 await tick('lupe');await answerDialog(page,'form');await page.locator('.overlay').waitFor();await page.locator('.overlay').getByText('Nichts gefunden').first().click();await saveSheet(page);await done('lupe');assert.equal(await page.evaluate(id=>get(id).acts.includes('inspect'),(await state('lupe')).logId),true);
 await tick('runoff');await answerDialog(page,'done');await done('runoff');await page.evaluate(()=>putFormItems([{...get('runoff'),result:'2.100'}]));assert.match(await pack(),/Runoff EC messen · erledigt[^\n]*Ergebnis: 2\.100/);
 await tick('runoff');await page.waitForFunction(()=>!get('runoff').done);assert.equal((await state('runoff')).result,'2.100','Der eigene Text geht nicht verloren');assert.doesNotMatch(await pack(),/Ergebnis: 2\.100/);assert.doesNotMatch(await page.locator('[data-ai-step=runoff]').innerText(),/2\.100/);
}));

test('AI optimised 1.0.90: a copied answer is filled in on opening, anything else in the clipboard is left alone',()=>isolated(async page=>{
 const clip=text=>page.evaluate(text=>{window.reads=0;Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>{reads++;if(text==null)throw new Error('abgelehnt');return text}},configurable:true})},text),input=page.locator('[data-ai-text]'),open=async()=>{await page.evaluate(()=>{openAiAnswer()});await page.waitForFunction(()=>reads===1);await page.waitForTimeout(50)},close=async()=>{await page.locator('.overlay [data-x]').click();await page.locator('.overlay').waitFor({state:'detached'})};
 await clip('Mein Passwort');await open();assert.equal(await input.inputValue(),'');assert.equal(await page.locator('[data-ai-found]').innerText(),'');await close();
 await clip(null);await open();assert.equal(await input.inputValue(),'');assert.equal(await page.locator('.toast.show').count(),0);await close();
 await clip('Gelernt | Zelt A | Nachts wird es feucht.');await open();assert.equal(await page.locator('[data-ai-entry]').count(),1);assert.equal(await page.evaluate(()=>all('aiNote').length),0,'Gespeichert wird erst mit Sichern');await page.locator('.overlay [data-s]').click();await page.waitForFunction(()=>all('aiNote').length===1);
}));

const microSeed=page=>page.evaluate(async()=>{
 const day=n=>addDays(ymd(),-n),at=(n,time='18:00')=>day(n)+'T'+time,plant=(id,envId,strain,phases,x)=>({id,type:'plant',name:id,envId,strain,phases,...x}),shot=(id,n,plantIds,x)=>({id,type:'microscopy',envId:'a',plantIds,strain:get(plantIds[0])?.strain,strainKey:'',captured:at(n),created:at(n)+':00',note:'',original:id,thumb:id+'-klein',...x}),log=(id,envId,n,x)=>({id,type:'log',envId,date:at(n),acts:[],plantIds:[],photos:[],...x});
 await putFormItems([{id:'dry',type:'env',kind:'dry',name:'Trockenzelt'},plant('reif','a','Kush',{veg:day(80),flower:day(50)}),plant('glas',null,'Haze',{veg:day(90),flower:day(65),drying:day(7),curing:day(2)}),plant('haengt','dry','Skunk',{veg:day(90),flower:day(65),drying:day(3)}),plant('archiv',null,'Lemon',{flower:day(90),drying:day(28),curing:day(20),done:day(4)},{archived:true})]);
 await putFormItems([shot('kush-neu',1,['reif'],{ripeness:'mostly-milky',note:'Oben',magnification:'60×'}),shot('kush-neu2',1,['reif'],{ripeness:'mostly-milky',note:'Oben',magnification:'60×'}),shot('kush-alt',9,['reif'],{ripeness:'clear-milky'}),shot('haze',7,['glas']),shot('lemon',28,['archiv'],{ripeness:'mostly-amber'}),{...shot('skunk',4,['haengt']),envId:undefined,plantIds:undefined,plantId:'haengt'},
  ...[1,2,3,4,5].map(i=>log('foto'+i,'a',i,{photos:['p'+i]})),log('anderes','b',1,{photos:['b1']}),
  log('kontrolle','a',2,{acts:['inspect'],plantIds:['reif'],photos:['blatt1','blatt2','normal'],scoped:['blatt1','blatt2'],finding:{result:'suspect',pests:['spiderMites']}}),
  log('ernte','dry',7,{acts:['harvest','phase'],phase:'drying',plantIds:['glas'],harvest:{n:1},fromEnvs:{a:['glas']}}),log('ernte2','dry',3,{acts:['harvest','phase'],phase:'drying',plantIds:['haengt'],harvest:{n:1},fromEnvs:{a:['haengt']}}),{id:'run:a:1',type:'tentRun',sequence:1,envId:'a',envName:'Zelt A',logId:'ernte',date:at(7),plantIds:['glas'],harvestLogIds:['ernte']}]);
});
test('AI microscope 1.4: trichomes reach the PDF after the harvest too, per strain, with day and assessment',()=>isolated(async page=>{
 await microSeed(page);const pack=choice=>page.evaluate(choice=>{const p=aiPackage({envId:'',days:30,photos:12,topic:'overview',...choice});return{...p,text:p.lines.join('\n'),ids:p.photos.map(({id})=>id),shots:p.photos.filter(({micro})=>micro).map(({id})=>id).sort(),labels:Object.fromEntries(p.photos.map(photo=>[photo.id,photo.stage+' | '+photo.note]))}},choice);
 const all=await pack({}),harvest=await pack({topic:'harvest'}),micro=await pack({topic:'micro'}),feeding=await pack({topic:'feeding'}),tent=await pack({envId:'a',topic:'problem'}),dry=await pack({envId:'dry',topic:'harvest'}),run=await pack({envId:'a',topic:'run',days:0});
 assert.deepEqual(all.shots,['blatt1','blatt2','haze','kush-neu','skunk'],'Höchstens ein Viertel Trichome, je Sorte eine');assert.deepEqual(feeding.shots.filter(id=>!id.startsWith('blatt')),['kush-alt','kush-neu','kush-neu2'],'Geerntetes hilft bei der Düngung nicht');assert.ok(tent.shots.includes('blatt1'));
 assert.deepEqual(micro.shots,['blatt1','blatt2','haze','kush-alt','kush-neu','kush-neu2','lemon','skunk']);assert.equal(micro.micro,8);assert.equal(micro.ids.length,11,'Dazu höchstens drei Fotos der Pflanzen');assert.ok(!micro.ids.includes('b1'),'Nur Zelte mit Mikroskop-Aufnahmen');
 assert.ok(micro.photos.slice(0,8).every(photo=>photo.micro)&&harvest.photos[0].micro,'Sie stehen vorn');assert.deepEqual(dry.shots,['skunk']);assert.ok(run.shots.includes('haze'));
 assert.equal(micro.labels['kush-neu'],'Mikroskop (Trichome), Kush, Blüte Tag 50 | Einschätzung des Nutzers: Meist milchig · Oben · 60×');assert.equal(micro.labels.haze,'Mikroskop (Trichome), Haze, Blüte Tag 59 | ','Am Erntetag noch Blüte');assert.equal(micro.labels.blatt1,'Mikroskop (Blatt), Blüte Tag 49 | Verdacht: Spinnmilben');assert.equal(all.labels.normal??'Blüte Tag 49 | Verdacht: Spinnmilben','Blüte Tag 49 | Verdacht: Spinnmilben');
 assert.match(micro.text,/- Zelt A · Kush: [\d.]+ Blüte Tag 50, Einschätzung des Nutzers: Meist milchig · Oben, 60× \(2 Aufnahmen\); [\d.]+ Blüte Tag 42, Einschätzung des Nutzers: Klar und milchig\n/);assert.match(micro.text,/- Zelt A · Haze · geerntet [\d.]+: [\d.]+ Blüte Tag 59, ohne Einschätzung/);assert.match(micro.text,/- Zelt A · Skunk · geerntet/,'Das Zelt vom Tag der Aufnahme, nicht das heutige');
 assert.match(micro.text,/Thema Mikroskopie/);assert.match(micro.text,/Urteile zuerst selbst/);assert.match(micro.text,/Harzdrüsen sind Köpfchen/);assert.match(micro.text,/geernteter Pflanzen/);assert.match(micro.text,/3 Fotos, davon 2 vom Mikroskop/);assert.doesNotMatch(feeding.text,/geernteter Pflanzen/);
 assert.doesNotMatch((await pack({envId:'b'})).text,/Urteile zuerst selbst|Harzdrüsen sind/,'Ohne solche Fotos keine Regeln dazu');
 await page.evaluate(()=>putFormItems([{...get('haze'),ripeness:'milky-amber'}]));assert.match((await pack({envId:'a',topic:'run',days:0})).text,/Run 1.*Trichome vor der Ernte laut Nutzer: Haze am [\d.]+ Milchig, wenig Bernstein/);
 assert.doesNotMatch(tent.text,/Mikroskop-Aufnahmen der Trichome aus/);await page.evaluate(()=>{for(const id of ['kush-neu','kush-neu2'])del(id)});assert.match((await pack({envId:'a'})).text,/Fehlt: .*Mikroskop-Aufnahmen der Trichome aus den letzten 7 Tagen \(Kush\)/);
 for(const {text}of[all,harvest,micro,feeding,tent,dry,run])assert.doesNotMatch(text,/undefined|null|NaN|\[object/);
}));
test('AI microscope 1.4: topic, button and suggestion lead there, wide pictures fill a page in landscape',()=>isolated(async page=>{
 await microSeed(page);await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{const make=async(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').fillRect(0,0,w,h);return new Promise(done=>c.toBlob(done,'image/jpeg'))},wide=await make(1280,720),tall=await make(600,800);for(const id of ['kush-neu','kush-neu2','kush-alt','haze','lemon','skunk','blatt1','blatt2'])await putPhoto(wide,id);for(const id of ['p1','p2','p3','p4','p5','normal','b1'])await putPhoto(tall,id);
  await putFormItems([{...get('reif'),strain:'Kush mit einem sehr langen Sortennamen aus zwei Eltern und noch einem Zusatz '.repeat(2).trim()},{...get('kush-neu'),strain:'Kush mit einem sehr langen Sortennamen aus zwei Eltern und noch einem Zusatz '.repeat(2).trim()}]);window.shared=null;navigator.canShare=()=>true;navigator.share=async x=>{window.shared=x};go({v:'env',id:'a',tab:'micro'})});
 /* Chromium turns a canvas into a file only when idle and otherwise waits up to seven seconds */const button=page.locator('[data-ai-micro]');assert.equal(await button.count(),1);for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});assert.ok(await button.evaluate(node=>node.offsetHeight>=44&&document.documentElement.scrollWidth<=innerWidth))}
 await button.click();const ready=page.locator('[data-ai-share]:not([disabled])');await ready.waitFor({timeout:30000});assert.equal(await page.locator('[data-ai-choice=topic].on').getAttribute('data-value'),'micro');assert.match(await page.locator('[data-ai-status]').innerText(),/^Bereit: \d+ Einträge und 11 Fotos, davon 8 vom Mikroskop/);
 await ready.click();const data=await page.evaluate(async()=>{const bytes=new Uint8Array(await shared.files[0].arrayBuffer());let text='';for(const byte of bytes)text+=String.fromCharCode(byte);return btoa(text)}),buffer=Buffer.from(data,'base64'),pdf=readPdf(buffer),raw=buffer.toString('latin1');
 assert.equal(pdf.images,11);assert.equal(raw.match(/MediaBox \[0 0 842 595\]/g).length,8);assert.equal(raw.match(/MediaBox \[0 0 595 842\]/g).length,pdf.pages-8);assert.match(raw,/q 794\.0 0 0 446\.6 24\.0/,'Quer fast so breit wie die Seite');
 assert.ok(pdf.rows.some(row=>/^Foto \d+: Zelt A.*Mikroskop/.test(row.text)&&!/Blüte Tag/.test(row.text)),'Eine lange Zeile bricht um');await page.locator('.overlay [data-x]').click();
 const suggest=()=>page.evaluate(()=>aiSuggestion(get('a'))),last=n=>page.evaluate(n=>putFormItems([{id:'tipp',type:'aiNote',kind:'tip',text:'x',envId:'a',from:'2026-01-01',until:'2026-01-02',rating:null,created:'',source:addDays(ymd(),-n)}]),n);
 assert.equal((await suggest()).topic,'problem','Ein neuer Befund geht vor');await page.evaluate(()=>del('kontrolle'));assert.match((await suggest()).why,/^Blüteziel ca\. .*, Mikroskop-Aufnahmen vom /);
 await last(3);assert.equal((await suggest()).topic,'micro','Neue Aufnahmen lohnen sich auch bald nach der letzten Auswertung');await last(1);assert.equal(await suggest(),null,'Was sie schon kannte, ist kein Anlass');
 await page.evaluate(()=>go({v:'plant',id:'glas',tab:'micro'}));await page.locator('[data-ai-micro]').click();await ready.waitFor({timeout:30000});assert.deepEqual([await page.locator('[data-ai-env]').inputValue(),await page.locator('[data-ai-choice=topic].on').getAttribute('data-value')],['','micro'],'Im Glas gehört die Pflanze zu keinem Zelt');await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>go({v:'env',id:'b',tab:'micro'}));assert.equal(await button.count(),0);
}));
test('AI microscope 1.4: ticking off opens the trichome form, leaf shots stay marked when the check is edited',()=>isolated(async page=>{
 await microSeed(page);const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=300;c.getContext('2d').fillRect(0,0,400,300);return c.toDataURL('image/png').split(',')[1]}),file={name:'mikroskop.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
 await page.evaluate(async()=>{const task=(id,envId,title)=>({id,type:'task',title,envId,due:ymd(),repeat:0,act:null,done:false,created:'',ai:addDays(ymd(),-1)});await putFormItems([task('reife','a','Trichome mit dem Mikroskop aufnehmen'),task('fotos','a','Fotos der Trichome machen'),task('blatt','a','Blattunterseiten mikroskopieren'),task('leer','b','Trichome ansehen'),{id:'zwei',type:'plant',name:'zwei',envId:'a',strain:'Zweite <b>',phases:{flower:addDays(ymd(),-50)}}]);go({v:'ai'})});
 const form=id=>page.evaluate(id=>aiForm(get(id))?.label||'',id),tick=id=>page.evaluate(id=>{toggleTask(id)},id);assert.deepEqual(await Promise.all(['reife','fotos','blatt','leer'].map(form)),['Trichome aufnehmen','Trichome aufnehmen','Kontrolle eintragen','']);
 await tick('reife');await page.locator('.dlg [data-k=form]').click();await page.locator('.dlg [data-k="1"]').waitFor();assert.deepEqual((await page.locator('.dlg [data-user-text]').allInnerTexts()).sort(),['Kush','Zweite <b>']);await answerDialog(page,'""');assert.equal(await page.evaluate(()=>get('reife').done),false);
 await tick('reife');await page.locator('.dlg [data-k=form]').click();await page.locator('.dlg button',{hasText:'Kush'}).click();await page.locator('.overlay [name=files]').setInputFiles([file]);await page.locator('.overlay [data-ripeness=milky-amber]').click();await saveSheet(page);await page.waitForFunction(()=>get('reife').done);
 assert.deepEqual(await page.evaluate(()=>{const shot=all('microscopy').find(entry=>entry.filename==='mikroskop.png');return[get('reife').result,shot.strain,shot.envId,shot.plantIds.join()]}),['Milchig, wenig Bernstein','Kush','a','reif']);
 assert.match(await page.evaluate(()=>aiPackage({envId:'a',days:30,photos:0}).lines.join('\n')),/Trichome mit dem Mikroskop aufnehmen · erledigt am [\d.]+ · nicht bewertet · Ergebnis: Milchig, wenig Bernstein/);
 await page.evaluate(()=>{editLog(get('kontrolle'))});await page.locator('.overlay #phs .x').first().click();await saveSheet(page);assert.deepEqual(await page.evaluate(()=>[get('kontrolle').photos,get('kontrolle').scoped]),[['blatt2','normal'],['blatt2']]);
}));

test('AI areas 1.4: estimates and hints of the app, harvest ratings, granulate, calibration and earlier work are in the PDF',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const day=n=>addDays(ymd(),-n),log=(id,envId,n,x)=>({id,type:'log',envId,date:day(n)+'T10:00',acts:[],plantIds:['plant'],photos:[],...x}),created=new Date().toISOString();
  await putFormItems([{...get('a'),medium:'Coco',size:'120x120x200'},{...get('plant'),strain:'Kush',ptype:'Autoflower',pot:'11 L',phases:{veg:day(60),flower:day(30)}},{id:'zwei',type:'plant',name:'Zwei',envId:'a',strain:'Haze',ptype:'Feminisiert (photo)',pot:'11 L',phases:{veg:day(60),flower:day(30)}},
   {id:'weg',type:'plant',name:'Weg',envId:null,strain:'Kush',archived:true,phases:{flower:day(130),drying:day(70),done:day(50)}},{id:'harvest-archive:weg',type:'harvestArchive',plantId:'weg',plantName:'Weg',date:day(50),note:'Etwas zu früh\ngeschnitten'},
   {id:'kush',type:'strain',name:'Kush',ptype:'Autoflower',thc:22.5,cbd:0.1,rating:4,rSmell:5,rTaste:3,again:'ja',created},{id:'review-schnitt-kush',type:'harvestReview',logId:'schnitt',strainId:'kush',rSmell:4,rEffect:5,again:'vielleicht'},
   log('schnitt','a',70,{plantIds:['weg'],acts:['harvest','phase'],phase:'drying',harvest:{n:1},fromEnvs:{a:['weg']}}),{id:'run:a:1',type:'tentRun',sequence:1,envId:'a',envName:'Zelt A',logId:'schnitt',date:day(70)+'T10:00',plantIds:['weg'],harvestLogIds:['schnitt']},
   ...[1,4,7].map(n=>log('gabe'+n,'a',n,{plantIds:['plant','zwei'],acts:['water','feed'],water:{ec:1200,ph:5.8,ecin:500},nutrients:[{name:'Blossom Booster',dose:20,unit:'g'}]})),
   log('schere','a',35,{acts:['training'],training:['Entlauben'],height:62}),log('notiz','a',36,{note:'Nur ein Gedanke'}),log('uralt','a',100,{acts:['training'],training:['Topping']}),
   {id:'zaehler',type:'filterService',envId:'a',mode:'adjust',date:day(5),baseRuns:3,coveredRuns:['run:a:1'],note:'',created},{id:'todo',type:'roomTodo',title:'Abluft montieren',category:'Montage',priority:'high',due:'',note:'',material:'Geheimes Rohr',done:false,archived:false,created}]);
 });
 const text=(choice={})=>page.evaluate(choice=>aiPackage({envId:'',days:30,photos:0,...choice}).lines.join('\n'),choice),all=await text(),run=await text({envId:'a',topic:'run',days:0}),dry=await text({envId:'b'});
 for(const part of [/Rechnung der App zum Gießabstand: für 2 Töpfe mit 11 L passt etwa .*, zuletzt war es etwa alle 3 Tage\. Geschätzt/,/Hinweis der App zu den Blättern: In den letzten 3 Gaben steht kein Calcium/,/Aktivkohle-Granulat: 3 von 3 Runs, Wechsel fällig\n/,/- pH- und EC-Messgerät: keine Kalibrierung eingetragen/,/ohne Datum: Abluft montieren · wichtig/,/- 1× Kush, Autoflower, Blüte Tag 31/,/- 1× Haze, Blüte Tag 31/,/- Kush · Autoflower · THC 22,5 %, CBD 0,1 % .*Bewertung \(von 5\): Gesamt 4, Geruch 5, Geschmack 3 · wieder anbauen: Ja/,/Vor diesem Zeitraum, neueste zuerst: [\d.]+ .*(Entlauben.*62|62.*Entlauben)[^;\n]*\n/])assert.match(all,part);
 assert.match(run,/Run 1.*Bewertung dieser Ernte, Kush: Geruch 4\/5, Wirkung 5\/5, Wieder anbauen: Vielleicht, Abschlussnotiz: Etwas zu früh \/ geschnitten/);assert.doesNotMatch(run,/Vor diesem Zeitraum/,'Alles steht schon im Tagebuch');assert.doesNotMatch(dry,/Aktivkohle|Gießabstand|Vor diesem/);
 for(const value of [all,run,dry])assert.doesNotMatch(value,/Geheim|undefined|null|NaN|\[object|<b>/);
 await page.evaluate(()=>putFormItems([{id:'wechsel',type:'filterService',envId:'a',mode:'replace',date:ymd(),baseRuns:0,coveredRuns:['run:a:1'],note:''},{id:'eich',type:'roomLog',title:'Messgeräte kalibrieren',category:'Messgeräte',date:addDays(ymd(),-2)+'T09:00',note:'',cancelled:false}]));
 const later=await text();assert.match(later,/pH- und EC-Messgerät: zuletzt kalibriert am \d\d\.\d\d\.\d{4}/);assert.doesNotMatch(later,/Aktivkohle-Granulat/,'Nach dem Wechsel ist nichts zu sagen');
}));

test('Review 1.0.85: units follow the quantity, renamed purchases keep one price list, a repeated answer adds nothing',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const created=new Date().toISOString();
  await putFormItems([{id:'cz',type:'stockProduct',name:'CANNAZYM',unit:'Flaschen',category:'Zusätze',created},{id:'coco',type:'stockProduct',name:'Coco',unit:'Säcke 50 l',category:'Substrat',minStock:1,created},
   {id:'m1',type:'stockMove',productId:'cz',amount:1,place:'',unit:'Flaschen',reason:'in',created},{id:'m2',type:'stockMove',productId:'coco',amount:2,place:'',unit:'Säcke 50 l',reason:'in',created},
   {id:'plugs',type:'shopping',name:'Eezy Plugs',quantity:100,unit:'Stück',bought:true,created},{id:'product:plugs',type:'stockProduct',name:'Eezy Plugs Anzuchtblöcke',unit:'Stück',category:'Sonstiges',created},
   {id:'receipt:plugs',type:'stockMove',productId:'product:plugs',purchaseId:'plugs',amount:100,place:'',unit:'Stück',reason:'purchase',created},{id:'price',type:'productPrice',name:'Eezy Plugs',productId:'product:plugs',cents:2600,quantity:100,unit:'Stück',shop:'',date:ymd()},
   ...['Glas 10','Glas 2','Glas 1'].map((name,index)=>({id:'g'+index,type:'plant',name,strain:'A',envId:null,phases:{flower:addDays(ymd(),-80),drying:addDays(ymd(),-10),curing:addDays(ymd(),-3)}})),{id:'glas',type:'log',envId:null,plantIds:['g0','g1','g2'],date:addDays(ymd(),-3)+'T10:00',acts:['harvest','phase'],phase:'curing',harvest:{n:3,dry:90},photos:[]}]);
  go({v:'inventory',tab:'stock'});
 });
 assert.equal(await page.locator('[data-product-id=cz] .inventory-balance').innerText(),'1 Flasche');assert.equal(await page.locator('[data-product-id=coco] .inventory-balance').innerText(),'2 Säcke 50 l');assert.match(await page.locator('[data-product-id=coco] [data-stock-min]').innerText(),/1 Sack 50 l/);
 assert.deepEqual(await page.evaluate(()=>[countUnit(3,'Flasche'),countUnit(-1,'Packungen'),countUnit(1,'Stück'),countUnit(1,''),countUnit(1,'Sackkarre'),get('cz').unit]),['Flaschen','Packung','Stück','Stück','Sackkarre','Flaschen'],'Gespeicherte Einheit bleibt');
 await page.evaluate(()=>go({v:'inventory',tab:'prices'}));const plugs=page.locator('.inventory-card',{hasText:'Eezy Plugs'});assert.equal(await plugs.count(),1);assert.match(await plugs.innerText(),/Anzuchtblöcke[^]*Preisliste · 1/);
 await page.evaluate(()=>go({v:'curing'}));assert.match(await page.locator('[data-curing-batch=glas]').innerText(),/Glas 1, Glas 2, Glas 10/);

 const day=await page.evaluate(()=>addDays(ymd(),2)),answer=`Erinnerung | ${day} | Zelt A | Runoff messen\nErinnerung | ${day} | Zelt A | Lampe auf 60 % stellen | ersetzt aaaa`;
 await page.evaluate(async()=>{await putFormItems([{id:'a',type:'env',kind:'grow',name:'Zelt A',order:0},{id:'step-aaaa',type:'task',title:'Lampe auf 50 % stellen',envId:'a',due:ymd(),repeat:0,act:null,done:false,ai:addDays(ymd(),-3),result:'Blätter hängen nicht mehr'}]);go({v:'ai'})});
 const paste=async()=>{await page.locator('[data-ai-answer]').click();await page.locator('[data-ai-text]').fill(answer)};
 await paste();await saveSheet(page);assert.deepEqual(await page.evaluate(()=>[get('step-aaaa').title,get('step-aaaa').result]),['Lampe auf 60 % stellen',null],'Das Ergebnis gehörte zum alten Schritt');
 await page.evaluate(()=>{toggleTask(all('task').find(task=>task.title==='Runoff messen').id)});await answerDialog(page,'done');await page.waitForFunction(()=>all('task').find(task=>task.title==='Runoff messen').done);await paste();
 assert.deepEqual(await page.locator('[data-ai-entry] input').evaluateAll(boxes=>boxes.map(box=>box.disabled)),[true,true]);assert.match(await page.locator('[data-ai-entry]').first().innerText(),/schon als Erinnerung eingetragen/);
}));

test('Microscopy 1.0.83: curing batches and the archive show each strain picture once',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{
  const day=n=>addDays(ymd(),-n),phases={veg:day(90),flower:day(70),drying:day(12),curing:day(2)};
  const plant=(id,strain)=>({id,type:'plant',name:id,strain,envId:null,phases});
  const shot=(id,plantIds,n,extra={})=>({id,type:'microscopy',plantIds,captured:day(n)+'T12:00',created:String(n),original:id+'-o',thumb:id+'-t',filename:id+'.png',photos:[id+'-o',id+'-t'],...extra});
  const blob=await new Promise(resolve=>{const c=document.createElement('canvas');c.width=40;c.height=30;c.getContext('2d').fillRect(0,0,40,30);c.toBlob(resolve)});
  const shots=[shot('alt',['w1','w2'],9,{envId:'a',strainKey:'wedding',strain:'Wedding',magnification:'60×',note:'Milchig <b>'}),shot('neu',['w1','w2'],5),shot('solo',[],3,{plantId:'k1'}),shot('fremd',['plant'],1)];
  await putFormItems([plant('w1','Wedding'),plant('w2',' wedding '),plant('k1','Kush'),plant('leer','Ohne Bild'),
   {id:'glas',type:'log',date:day(2)+'T10:00',acts:['harvest','phase'],phase:'curing',plantIds:['w1','w2','k1','leer'],photos:[],harvest:{dry:90,n:4}},...shots],
   shots.flatMap(x=>x.photos).map(id=>[id,blob]));
  await del('jar');go({v:'curing'});
 });
 const batch=page.locator('[data-curing-batch=glas]');
 assert.deepEqual(await batch.locator('h3').allTextContents(),['Kush','Ohne Bild','Wedding']);
 assert.equal(await batch.locator('.micro-shot').count(),3,'Gemeinsame Sortenbilder erscheinen einmal, fremde gar nicht');
 assert.match(await batch.textContent(),/Ohne BildNoch keine Aufnahmen/);assert.match(await batch.textContent(),/60×Milchig <b>/);
 await batch.locator('.micro-shot img').last().scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>[...document.querySelectorAll('.micro-shot img')].every(img=>img.naturalWidth===40));
 await batch.locator('.micro-shot button').first().click();
 assert.equal(await page.locator('.overlay .micro-viewport').count(),1);await page.locator('.overlay [data-x]').click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390));

 await page.evaluate(()=>go({v:'archive'}));
 assert.equal(await page.locator('[data-archive-micro]').count(),0,'Ohne archivierte Pflanzen kein Abschnitt');
 await page.evaluate(()=>archiveCuringBatch(['w1','w2','k1','leer']));await saveSheet(page);
 await page.evaluate(()=>go({v:'archive'}));
 const archive=page.locator('[data-archive-micro]'),names=()=>archive.locator('summary b').allTextContents();
 assert.deepEqual(await names(),['Kush','Wedding']);
 assert.equal(await archive.locator('.micro-shot').count(),3);
 assert.match(await archive.textContent(),/Wedding2 Aufnahmen · zuletzt/);
 // Pictures that only exist in the documentation stay visible, the rest folds away
 await page.evaluate(async()=>{
  await del('solo');const a=archiveOf('w1');
  await putFormItems([{...a,imageHistory:{...a.imageHistory,micro:[...a.imageHistory.micro,...[1,2,3].map(n=>({original:'doku'+n,thumb:'neu-t'}))]}}]);render();
 });
 assert.deepEqual(await names(),['Kush','Wedding']);
 assert.equal(await archive.locator('.micro-shot').count(),6);
 assert.match(await archive.locator('.micro-more summary').textContent(),/1 weitere Aufnahme$/);
 assert.match(await archive.textContent(),/Abschlussaufnahme/);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
}));

test('Review 1.0.89: finishing an old entry keeps the current pot, earlier add-ons and the tent name',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const at=days=>addDays(ymd(),-days)+'T12:00',log=(id,days,extra)=>({id,type:'log',envId:'a',plantIds:['plant'],date:at(days),note:'',photos:[],...extra});
  await putFormItems([{...get('plant'),pot:'11 L'},{id:'neu',type:'plant',name:'Zweite',envId:'a',pot:'2 L',phases:{veg:addDays(ymd(),-20)},created:nowLocal()},
   log('klein',15,{acts:['transplant'],pot:'1,5 L'}),log('gross',3,{acts:['transplant'],pot:'11 L'}),
   log('duengen',10,{acts:['feed','water'],water:{ec:1300},nutrients:[{name:'Bloom',dose:20,unit:'g/Tank'},{name:'PowerZyme',dose:80,unit:'ml/Tank'}],addons:[{id:'weg',name:'Enzyme',product:'PowerZyme'}]}),
   log('gelueftet',2,{acts:['note'],envName:'Alter Name'})]);
 });
 const edit=async(id,change=async()=>{})=>{await page.evaluate(id=>editLog(get(id)),id);await page.locator('.overlay [name=note]').fill('Ergänzt');await change();await saveSheet(page);return page.evaluate(id=>({log:get(id),pots:[get('plant').pot,get('neu').pot]}),id)};
 let saved=await edit('klein');assert.deepEqual([saved.log.pot,saved.log.note,saved.pots],['1,5 L','Ergänzt',['11 L','2 L']],'Eine Notiz am alten Umtopfen ändert den heutigen Topf nicht');
 saved=await edit('klein',()=>page.locator('.overlay [name=pot]').fill('3 L'));assert.deepEqual([saved.log.pot,saved.pots[0]],['3 L','11 L'],'Es zählt das neueste Umtopfen');
 saved=await edit('klein',()=>page.locator('.overlay [data-pid=neu]').click());assert.deepEqual(saved.pots,['11 L','3 L'],'Eine nachgetragene Pflanze ohne späteres Umtopfen bekommt den Topf');
 saved=await edit('gross',()=>page.locator('.overlay [name=pot]').fill('15 L'));assert.deepEqual(saved.pots,['15 L','3 L'],'Eine Korrektur am neuesten Umtopfen gilt für die Pflanze');
 await page.evaluate(()=>editLog({envId:'a',plantIds:['plant'],acts:['transplant'],date:addDays(ymd(),-8)+'T12:00'}));await page.locator('.overlay [name=pot]').fill('6 L');await saveSheet(page);
 assert.equal(await page.evaluate(()=>get('plant').pot),'15 L','Auch ein nachgetragenes Umtopfen überholt das neueste nicht');

 saved=await edit('duengen');assert.deepEqual(saved.log.addons,[{id:'weg',name:'Enzyme',product:'PowerZyme'}],'Der Zusatz von damals bleibt, auch ohne Zusatzplan am Zelt');
 saved=await edit('duengen',()=>page.locator('.overlay [data-rm]').nth(1).click());assert.deepEqual([saved.log.nutrients.length,saved.log.addons],[1,undefined],'Ohne das Produkt gehört auch der Zusatz nicht mehr dazu');
 assert.equal((await edit('gelueftet')).log.envName,'Alter Name');
}));
test('Review 1.0.89: add-ons rest in tents without growing plants, 12/12 moves the switch-off time, a backup is never interrupted',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  await putFormItems([{id:'enz',type:'addon',name:'Enzyme',interval:7,options:[{name:'PowerZyme',dose:2}]},{...get('a'),addonIds:['enz'],lightOn:'13:00',lightOff:'07:00'},{...get('b'),addonIds:['enz']},
   {id:'haengt',type:'plant',name:'Hängt noch',envId:'b',phases:{flower:addDays(ymd(),-60),drying:ymd()},created:nowLocal()}]);go({v:'today'});
 });
 const due=()=>page.evaluate(()=>['a','b'].map(id=>addonStatus(get(id),get('enz')).due));
 assert.deepEqual(await due(),[true,false],'Nur trocknende Pflanzen bekommen keine Enzyme mehr');
 const rows=()=>page.locator('.page-header .tt',{hasText:'Enzyme geben'}).count();assert.equal(await rows(),1);
 await page.evaluate(async()=>{await put({...get('haengt'),archived:true});go({v:'env',id:'b',tab:'feed'})});assert.deepEqual(await due(),[true,false]);
 await page.evaluate(()=>go({v:'addon',id:'enz'}));assert.match(await page.locator('#app').innerText(),/Zelt B: pausiert \(keine Pflanzen\)/);

 await page.evaluate(()=>{nextPhase('plant')});await page.locator('.dlgbg [data-k=ok]').click();await page.locator('.dlgbg',{hasText:'Licht an 13:00, aus 01:00.'}).waitFor();await answerDialog(page,'ok');
 await page.waitForFunction(()=>get('a').schedule==='12/12');assert.deepEqual(await page.evaluate(()=>[get('a').lightOff,lightHours(get('a')),lightAt(get('a'),ymd()+'T05:00')]),['01:00',12,'off']);
 assert.deepEqual(await page.evaluate(()=>[clockPlus('06:30',18),clockPlus('00:00',12),clockPlus('13:15',12)]),['00:30','12:00','01:15']);

 // The check runs only on https, so the page stands in for the browser parts here
 const reloads=await page.evaluate(()=>{
  let reloads=0,update;const worker={controller:{},register:async()=>({update:async()=>{}}),addEventListener:(name,listener)=>{update=listener}};
  new Function('navigator','location','return '+watchForUpdates)({serviceWorker:worker},{protocol:'https:',reload:()=>{reloads++}})();
  const counts=[];for(const set of [on=>{exportingBackup=on},on=>{importingBackup=on}]){set(true);update();counts.push(reloads);set(false)}
  update();return[...counts,reloads];
 });
 assert.deepEqual(reloads,[0,0,1],'Eine neue Version wartet, bis Export oder Import fertig sind');
}));

test('Anzeige 1.0.92: photo captions stay readable on black, microscope cards keep their controls whole',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=80;c.height=60;c.getContext('2d').fillRect(0,0,80,60);
  const id=await putPhoto(await new Promise(done=>c.toBlob(done,'image/jpeg')));
  for(const n of [1,2])await put({id:'mic'+n,type:'microscopy',plantId:'plant',original:id,thumb:id,captured:nowLocal(),created:nowLocal(),magnification:'60×',filename:n+'.jpg'});
  window.shot=id;
 });
 for(const theme of ['light','dark']){
  await page.evaluate(theme=>{setTheme(theme);lightbox([{id:shot,cap:'25. Dez. · Zelt A'},{id:shot,cap:'Zwei'}],0)},theme);
  // Contrast against the black viewer, WCAG formula
  for(const contrast of await page.locator('.lb .cap,.lb .tiny').evaluateAll(els=>els.map(el=>{
   const [r,g,b]=getComputedStyle(el).color.match(/[\d.]+/g).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);
   return(.2126*r+.7152*g+.0722*b+.05)/.05;
  })))assert.ok(contrast>=4.5,`${theme}: Kontrast ${contrast.toFixed(1)}`);
  await page.locator('.lb [data-c]').click();
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});await page.evaluate(()=>go({v:'plant',id:'plant',tab:'micro'}));
   const cards=await page.locator('.micro-card').evaluateAll(cards=>cards.map(card=>{
    const range=document.createRange();
    const [box,label,button]=['[data-micro-select]','label','[data-micro-del]'].map(s=>card.querySelector(s));
    const l=label.getBoundingClientRect(),b=button.getBoundingClientRect(),c=card.getBoundingClientRect();
    range.selectNode(label.lastChild);const word=range.getClientRects().length;
    range.selectNode(button.lastChild);
    return{word,del:range.getClientRects().length,box:[box.offsetWidth,box.offsetHeight],native:getComputedStyle(box).appearance,tall:l.height>=44&&b.height>=44,inside:l.left>=c.left&&l.right<=c.right&&b.right<=c.right,apart:l.right<=b.left||l.bottom<=b.top};
   }));
   assert.equal(cards.length,2);
   for(const card of cards)assert.deepEqual(card,{word:1,del:1,box:[22,22],native:'auto',tall:true,inside:true,apart:true},`${theme} ${width}`);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
 }
}));

test('Live-Mikroskop 1.0.93: USB camera is preferred, shots reach the form and the camera always switches off',()=>isolated(async page=>{
 await page.evaluate(()=>go({v:'plant',id:'plant',tab:'micro'}));
 assert.equal(await page.locator('[data-live-open]').count(),0,'Ohne Kamerazugriff im Browser kein Knopf');
 await page.evaluate(()=>{
  const devices=[['mac','FaceTime HD-Kamera'],['usb','USB Microscope']].map(([deviceId,label])=>({kind:'videoinput',deviceId,label}));
  const media=Object.assign(new EventTarget(),{tracks:[],error:null,devices,
   enumerateDevices:async()=>media.devices,
   getUserMedia:async({video})=>{
    if(media.error)throw new DOMException('',media.error);
    const device=media.devices.find(d=>d.deviceId===video.deviceId?.exact)||media.devices[0];
    const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1200;
    const context=canvas.getContext('2d');const timer=setInterval(()=>{context.fillStyle=device.deviceId==='usb'?'#2a7':'#a27';context.fillRect(0,0,1600,1200)},30);
    const stream=canvas.captureStream(20),track=stream.getVideoTracks()[0];
    Object.defineProperty(track,'label',{value:device.label});track.getSettings=()=>({deviceId:device.deviceId});
    media.tracks.push({track,timer});return stream;
   }});
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:media});window.media=media;render();
 });
 const live=()=>page.evaluate(()=>media.tracks.filter(t=>t.track.readyState==='live').map(t=>t.track.label));
 const ready=()=>page.locator('[data-live-shot]:enabled').waitFor();
 const shoot=async n=>{await page.locator('[data-live-shot]').click();await page.locator('.micro-live .ph').nth(n-1).waitFor()};
 await page.locator('[data-live-open]').click();await ready();
 assert.deepEqual(await live(),['USB Microscope'],'Mikroskop vor eingebauter Kamera, nur ein Stream');
 assert.match(await page.locator('[data-live-state]').textContent(),/USB Microscope · 1600 × 1200/);
 assert.equal(await page.locator('[data-live-retry]').isVisible(),false);
 await shoot(1);await shoot(2);
 // Another camera is remembered by its name
 await page.locator('[data-live-camera]').selectOption('mac');await ready();
 assert.deepEqual(await live(),['FaceTime HD-Kamera']);assert.match(await page.locator('[data-live-state]').textContent(),/Wähle unter „Kamera“ dein Mikroskop/);
 await page.locator('[data-live-camera]').selectOption('usb');await ready();
 assert.equal(await page.evaluate(()=>localStorage.getItem('gwj.microCamera')),'USB Microscope');
 // A pulled cable is explained, plugging in again reconnects by itself
 await page.evaluate(()=>{const {track}=media.tracks.at(-1);media.unplugged=media.devices;media.devices=[];media.error='NotFoundError';track.stop();track.onended()});
 assert.match(await page.locator('[data-live-state]').textContent(),/Kabel prüfen/);assert.equal(await page.locator('[data-live-shot]').isDisabled(),true);
 await page.locator('[data-live-retry]').click();await page.waitForFunction(()=>/Keine Kamera gefunden/.test(document.querySelector('[data-live-state]').textContent));
 await page.evaluate(()=>{media.devices=media.unplugged;media.error=null;media.dispatchEvent(new Event('devicechange'))});await ready();
 await page.keyboard.press('Escape');
 assert.deepEqual(await live(),[],'Escape schaltet die Kamera ab');
 assert.equal(await page.locator('.overlay').count(),1);assert.equal(await page.locator('.overlay .ph').count(),2);
 await page.locator('.overlay .ph .x').first().click();
 assert.equal(await page.locator('.overlay .ph').count(),1);
 await page.locator('[name=magnification]').fill('60×');await saveSheet(page);
 const saved=await page.evaluate(async()=>{const list=microscopyOf('plant'),bitmap=await createImageBitmap(await getPhoto(list[0].original));return[list.length,list[0].magnification,bitmap.width,bitmap.height]});
 assert.deepEqual(saved,[1,'60×',1600,1200]);
 // Refused access and closing while the browser still asks
 await page.evaluate(()=>{media.error='NotAllowedError'});await page.locator('[data-live-open]').click();
 await page.waitForFunction(()=>/Kamerazugriff ist gesperrt/.test(document.querySelector('[data-live-state]').textContent));
 await page.locator('.overlay [data-x]').last().click();
 await page.evaluate(()=>{media.error=null;const ask=media.getUserMedia;media.getUserMedia=async options=>{await new Promise(done=>{media.allow=done});return ask(options)}});
 await page.locator('[data-live]').click();await page.waitForFunction(()=>media.allow);
 await page.evaluate(()=>{media.first=media.allow;media.dispatchEvent(new Event('devicechange'))});assert.equal(await page.evaluate(()=>media.first===media.allow),true,'Keine zweite Kamera-Abfrage');
 await page.locator('.overlay [data-x]').last().click();await page.evaluate(()=>media.allow());
 await page.waitForFunction(()=>media.tracks.every(t=>t.track.readyState==='ended'));
 await page.evaluate(()=>media.tracks.forEach(t=>clearInterval(t.timer)));
}));

test('Live-Mikroskop 1.0.93: a strain takes two shots at most and the view fits every width',()=>isolated(async page=>{
 await page.evaluate(async()=>{
  const stream=()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');x.fillStyle='#4a6';setInterval(()=>x.fillRect(0,0,640,480),30);return c.captureStream(20)};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:Object.assign(new EventTarget(),{enumerateDevices:async()=>[],getUserMedia:async()=>stream()})});
  await put({...get('plant'),strain:'Jalapeño'});go({v:'env',id:'a',tab:'micro'});
 });
 await page.locator('[data-live-open]').first().click();
 for(const n of [1,2]){await page.locator('[data-live-shot]:enabled').click();await page.locator('.micro-live .ph').nth(n-1).waitFor()}
 assert.equal(await page.locator('[data-live-shot]').isDisabled(),true);
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:844});await page.evaluate(theme=>setTheme(theme),theme);
  assert.ok(await page.locator('.sbody').last().evaluate(n=>n.scrollWidth<=n.clientWidth),`${theme} ${width}`);
  assert.equal(await page.locator('.micro-live .ph .x').first().evaluate(n=>getComputedStyle(n).color),'rgb(255, 255, 255)');
 }
 await page.locator('.micro-live .ph .x').first().click();assert.equal(await page.locator('[data-live-shot]').isEnabled(),true);
 await page.locator('.overlay [data-x]').last().click();await saveSheet(page);
 assert.equal(await page.evaluate(()=>all('microscopy').filter(m=>m.strain==='Jalapeño'&&m.envId==='a').length),1);
}));

test('Live-Mikroskop 1.0.97: a microscope plugged in later takes over, unsaved shots are not lost silently',()=>isolated(async page=>{
 await page.evaluate(()=>{
  const camera={mac:'FaceTime HD-Kamera',usb:'USB Microscope'},list=(...ids)=>ids.map(id=>({kind:'videoinput',deviceId:id,label:camera[id]}));
  const media=Object.assign(new EventTarget(),{tracks:[],devices:list('mac'),
   plug:(...ids)=>{media.devices=list(...ids);media.dispatchEvent(new Event('devicechange'))},
   enumerateDevices:async()=>media.devices,
   getUserMedia:async({video})=>{
    const device=media.devices.find(d=>d.deviceId===video.deviceId?.exact)||media.devices[0];
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
    const context=canvas.getContext('2d');context.fillStyle='#4a6';setInterval(()=>context.fillRect(0,0,640,480),30);
    const stream=canvas.captureStream(20),track=stream.getVideoTracks()[0];
    Object.defineProperty(track,'label',{value:device.label});track.getSettings=()=>({deviceId:device.deviceId});
    media.tracks.push(track);return stream;
   }});
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:media});window.media=media;go({v:'plant',id:'plant',tab:'micro'});
 });
 const runs=label=>page.waitForFunction(label=>{const live=media.tracks.filter(t=>t.readyState==='live');return live.length===1&&live[0].label===label&&!document.querySelector('[data-live-shot]').disabled},label);
 const settle=()=>page.evaluate(()=>new Promise(done=>setTimeout(done,150)));
 await page.locator('[data-live-open]').click();await runs('FaceTime HD-Kamera');
 await page.evaluate(()=>media.plug('mac','usb'));await runs('USB Microscope');
 assert.match(await page.locator('[data-live-state]').textContent(),/USB Microscope/);
 // A pulled cable must not end in a picture from the built-in camera
 await page.evaluate(()=>{const track=media.tracks.at(-1);track.stop();track.onended();media.plug('mac')});await settle();
 assert.equal(await page.evaluate(()=>media.tracks.some(t=>t.readyState==='live')),false);
 assert.match(await page.locator('[data-live-state]').textContent(),/Kabel prüfen/);
 await page.evaluate(()=>media.plug('mac','usb'));await runs('USB Microscope');
 // A camera the user has chosen stays
 await page.locator('[data-live-camera]').selectOption('mac');await runs('FaceTime HD-Kamera');
 await page.evaluate(()=>media.plug('mac','usb'));await settle();await runs('FaceTime HD-Kamera');
 await page.locator('[data-live-shot]').click();await page.locator('.micro-live .ph').waitFor();
 await page.keyboard.press('Escape');await page.keyboard.press('Escape');
 assert.match(await page.locator('.dlg').textContent(),/Die Live-Aufnahme ist noch nicht gesichert/);
 await answerDialog(page,'no');assert.equal(await page.locator('.overlay .ph').count(),1);
 await page.keyboard.press('Escape');await answerDialog(page,'ok');await page.locator('.overlay').waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>all('microscopy').length),0);
 // Without shots the form closes at once
 await page.evaluate(()=>editMicroscopy('plant'));await page.keyboard.press('Escape');
 assert.equal(await page.locator('.overlay,.dlgbg').count(),0);
}));

test('Live-Mikroskop 1.0.101: the whole picture is visible, live and saved, in every window',()=>isolated(async page=>{
 await page.evaluate(()=>{
  const paint=()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');setInterval(()=>{x.fillStyle='#4a6';x.fillRect(0,0,640,480)},30);return c.captureStream(20)};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:Object.assign(new EventTarget(),{enumerateDevices:async()=>[],getUserMedia:async()=>paint()})});
  go({v:'plant',id:'plant',tab:'micro'});
 });
 const fits=async(selector,where)=>{for(const [width,height] of [[1280,720],[1440,900],[1024,768],[1920,1080],[390,844],[844,390]]){
  await page.setViewportSize({width,height});
  const [inside,ratio]=await page.locator(selector).evaluate(node=>{const a=node.getBoundingClientRect(),b=node.closest('.micro-viewport').getBoundingClientRect();return[a.top>=b.top-1&&a.bottom<=b.bottom+1&&a.left>=b.left-1&&a.right<=b.right+1&&a.height>100,getComputedStyle(node).objectFit]});
  assert.deepEqual([inside,ratio],[true,'contain'],`${where} ${width}×${height}`);
 }await page.setViewportSize({width:1280,height:720})};
 await page.locator('[data-live-open]').click();await page.locator('[data-live-shot]:enabled').waitFor();
 await fits('.micro-live video','Live');
 await page.locator('[data-live-shot]').click();await page.locator('.micro-live .ph').waitFor();await page.locator('.overlay [data-x]').last().click();await saveSheet(page);
 await page.evaluate(()=>openMicroImages(microscopyOf('plant').map(m=>({id:m.original,label:'Aufnahme'})),true));
 await page.waitForFunction(()=>document.querySelector('.micro-viewers img')?.naturalWidth===640);
 await fits('.micro-viewers img','Großansicht');
}));

test('Live-Mikroskop 1.0.101: "take it now" stays while the picture stays sharp',()=>isolated(async page=>{
 const states=await page.evaluate(()=>{
  const track=focusTracker(),out={};let now=0,n=0;
  // Camera noise: every look differs a little and now and then beats the best value so far
  const look=sharp=>{now+=300;n++;return track(sharp*(1+0.03*Math.sin(n*2.3)+n*0.0004),now).state};
  const move=(from,to,looks)=>Array.from({length:looks},(_,i)=>look(from+(to-from)*i/(looks-1)));
  out.first=move(.06,.14,12).at(-1);out.beyond=move(.14,.07,10).at(-1);move(.07,.14,10);
  const hold=Array.from({length:60},()=>look(.14)),start=hold.indexOf('found');
  out.start=start;out.hold=[...new Set(hold.slice(start))];
  out.lost=look(.08);
  move(.08,.14,8);Array.from({length:6},()=>look(.14));out.again=look(.14);out.sharper=look(.19);
  return out});
 assert.ok(states.start>=0&&states.start<8,'Kommt nach spätestens gut zwei Sekunden: '+states.start);
 assert.deepEqual({...states,start:0},{first:'search',beyond:'passed',start:0,hold:['found'],lost:'passed',again:'found',sharper:'search'});
}));

test('Live-Mikroskop 1.0.101: built-in cameras of newer Macs and displays never beat the microscope',()=>isolated(async page=>{
 const picked=await page.evaluate(()=>['FaceTime HD-Kamera','MacBook Pro-Kamera','MacBook Air Camera','iMac Camera','Studio Display Camera','LG UltraFine Display Camera','iPhone von Eva Kamera']
  .map(label=>pickMicroscope([label,'USB2.0 PC CAMERA'].map(label=>({label}))).label));
 assert.deepEqual([...new Set(picked)],['USB2.0 PC CAMERA']);
 assert.deepEqual(await page.evaluate(()=>['USB Camera','UVC Camera','GENERAL - UVC','Digital Microscope'].filter(builtInCamera)),[]);
}));

const FAKE_SCOPE=page=>page.evaluate(()=>{
 const stream=()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');let n=0;setInterval(()=>{x.fillStyle=n++%2?'#4a6':'#5b7';x.fillRect(0,0,640,480)},30);const s=c.captureStream(20);window.scopeTrack=s.getVideoTracks()[0];return s};
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:Object.assign(new EventTarget(),{enumerateDevices:async()=>[],getUserMedia:async()=>stream()})});
});
test('Schädlings-Mikroskopie 1.2: from the pest block to a saved check with photos and finding',()=>isolated(async page=>{
 const openTentA=()=>page.evaluate(()=>go({v:'env',id:'a'})),block=page.locator('[data-pest-card] [data-leaf-scope]');
 await openTentA();assert.equal(await block.count(),0,'Ohne Kamerazugriff kein Knopf');
 await FAKE_SCOPE(page);await page.evaluate(()=>put({id:'due',type:'task',title:'Schädlingskontrolle',envId:'a',act:'inspect',due:ymd(),done:false}));await openTentA();
 await page.evaluate(()=>render());await block.click();await page.locator('[data-live-shot]:enabled').waitFor();
 assert.equal(await page.locator('.overlay .shead b').last().innerText(),'Schädlings-Mikroskopie');
 assert.equal(await page.locator('.micro-live .tri-reference').count(),0,'Keine Trichome bei den Blättern');
 assert.equal(await page.locator('[data-scope-pest]').count(),6);
 await page.locator('[data-scope-pest=spiderMites] summary').click();assert.match(await page.locator('[data-scope-pest=spiderMites]').innerText(),/acht Beine/);
 for(const n of [1,2]){await page.locator('[data-live-shot]:enabled').click();await page.locator('.micro-live .ph').nth(n-1).waitFor()}
 await page.locator('.overlay [data-x]').last().click();
 assert.equal(await page.evaluate(()=>scopeTrack.readyState),'ended','Fertig schaltet die Kamera ab');
 await page.locator('.overlay #phs .ph').nth(1).waitFor();
 // Nothing is saved without a result, and shots are not lost silently
 await page.locator('.overlay [data-s]').click();assert.equal(await page.locator('.overlay').count(),1);
 await page.keyboard.press('Escape');assert.match(await page.locator('.dlg').textContent(),/2 Mikroskop-Aufnahmen sind noch nicht gesichert/);await answerDialog(page,'no');
 await page.locator('[data-finding-result=sure]').click();await page.locator('[data-finding-pest=spiderMites]').first().click();await saveSheet(page);
 const saved=await page.evaluate(async()=>{const log=all('log').find(l=>l.finding),bitmap=await createImageBitmap(await getPhoto(log.photos[0]));return[log.finding.result,log.finding.pests,log.photos.length,log.plantIds,bitmap.width,all('microscopy').length,get('due').done,log.scoped.join()===log.photos.join()]});
 assert.deepEqual(saved,['sure',['spiderMites'],2,['plant'],640,0,true,true]);
 assert.equal(await page.locator('[data-finding=spiderMites]').count(),1,'Der Befund steht am Zelt');
}));

test('Schädlings-Mikroskopie 1.2: a suspicion is taken along, discarding asks, the view fits every width',()=>isolated(async page=>{
 await FAKE_SCOPE(page);
 await page.evaluate(async()=>{await put({id:'p2',type:'plant',name:'Zweite',envId:'a',phases:{veg:addDays(ymd(),-20)}});await put({id:'s',type:'log',envId:'a',plantIds:['p2'],date:addDays(ymd(),-1)+'T10:00',acts:['inspect'],photos:[],finding:{result:'suspect',pests:['thrips']}});go({v:'env',id:'a'})});
 assert.equal(await page.locator('[data-confirm-finding]').count(),1);await page.locator('[data-pest-card] [data-leaf-scope]').click();await page.locator('[data-live-shot]:enabled').waitFor();
 for(const theme of ['light','dark'])for(const width of [320,390,820,1280]){await page.setViewportSize({width,height:844});await page.evaluate(theme=>setTheme(theme),theme);assert.ok(await page.locator('.sbody').last().evaluate(n=>n.scrollWidth<=n.clientWidth),`${theme} ${width}`)}
 await page.locator('[data-live-shot]').click();await page.locator('.micro-live .ph').waitFor();await page.keyboard.press('Escape');await page.locator('.overlay #phs .ph').waitFor();
 assert.equal(await page.locator('[data-finding-result].on').count(),0,'Das Ergebnis wählt nur der Nutzer');
 await page.locator('[data-finding-result=sure]').click();assert.equal(await page.locator('[data-finding-pest=thrips].on').count(),1);
 assert.deepEqual(await page.locator('.overlay [data-pid].on').allInnerTexts(),['Zweite']);
 await page.locator('.overlay [data-x]').click();await answerDialog(page,'ok');await page.locator('.overlay').waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>all('log').filter(l=>l.finding).length),1);
 // The catalogue page and the check form lead there as well, trichomes keep their own view
 await page.evaluate(()=>go({v:'beneficials'}));await page.locator('.pest-page [data-leaf-scope]').click();await page.locator('[data-live-shot]:enabled').waitFor();await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.locator('.overlay').waitFor({state:'detached'});
 await page.evaluate(()=>editInspection({envId:'a'}));await page.locator('[data-form-scope]').click();await page.locator('[data-live-shot]:enabled').waitFor();await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.locator('.overlay').waitFor({state:'detached'});
 await page.evaluate(()=>go({v:'plant',id:'plant',tab:'micro'}));await page.locator('[data-live-open]').click();await page.locator('[data-live-shot]:enabled').waitFor();
 assert.equal(await page.locator('.overlay .shead b').last().innerText(),'Trichom-Mikroskopie');assert.equal(await page.locator('.micro-live [data-head]').count(),3);assert.equal(await page.locator('[data-scope-pest]').count(),0);
}));

test('Live-Mikroskop 1.2.2: the space bar takes pictures, 1280 × 720 is the default and can be changed',()=>isolated(async page=>{
 await FAKE_SCOPE(page);await page.evaluate(()=>{window.asked=[];const ask=navigator.mediaDevices.getUserMedia;navigator.mediaDevices.getUserMedia=c=>{asked.push([c.video.width.ideal,c.video.height.ideal,c.video.resizeMode.ideal]);return ask(c)};go({v:'env',id:'a'})});
 const ready=()=>page.locator('[data-live-shot]:enabled').waitFor(),shots=page.locator('.micro-live .ph');
 await page.locator('[data-pest-card] [data-leaf-scope]').click();await ready();assert.deepEqual(await page.evaluate(()=>asked),[[1280,720,'none']]);
 await page.keyboard.press('Space');await shots.nth(0).waitFor();await ready();
 // Also after another control was clicked, which must not react to the key
 const pest=page.locator('[data-scope-pest=spiderMites]');await pest.locator('summary').click();await page.keyboard.press('Space');await shots.nth(1).waitFor();await ready();assert.equal(await pest.evaluate(n=>n.open),true);
 await page.locator('.overlay [data-x]').last().focus();await page.keyboard.press('Space');await shots.nth(2).waitFor();await ready();assert.equal(await page.locator('.micro-live').count(),1,'Die Leertaste schließt nicht');
 // One picture per press, even when the key is held
 await page.keyboard.down('Space');await page.keyboard.down('Space');await page.keyboard.down('Space');await page.keyboard.up('Space');await shots.nth(3).waitFor();await page.waitForTimeout(200);assert.equal(await shots.count(),4);
 await page.locator('[data-live-size]').selectOption('max');await page.waitForFunction(()=>asked.length===2);await ready();assert.deepEqual(await page.evaluate(()=>asked[1]),[2560,1920,'none']);assert.equal(await shots.count(),4,'Die Aufnahmen bleiben beim Umschalten');
 await page.keyboard.press('Escape');await page.locator('.overlay #phs .ph').nth(3).waitFor();
 // Outside the live window the space bar writes as usual
 await page.locator('.overlay [name=note]').fill('a');await page.locator('.overlay [name=note]').press('End');await page.keyboard.press('Space');assert.equal(await page.locator('.overlay [name=note]').inputValue(),'a ');
 await page.locator('[data-form-scope]').click();await ready();assert.equal(await page.locator('[data-live-size]').inputValue(),'max','Die Wahl bleibt auf dem Gerät');
}));

test('Live-Mikroskop 1.4.1: shots keep their picture where canvases in graphics memory stay black',()=>isolated(async page=>{
 await FAKE_SCOPE(page);
 // Like Firefox on the Mac: a video only reaches canvases in main memory
 await page.evaluate(()=>{
  window.broken='graphics';const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage;
  proto.drawImage=function(source,...rest){const video=source instanceof HTMLVideoElement;
   if(broken==='all'||video&&(broken==='video'||!this.getContextAttributes().willReadFrequently)){this.fillStyle='#000';this.fillRect(0,0,this.canvas.width,this.canvas.height);return}
   return draw.call(this,source,...rest)};
  go({v:'env',id:'a'});
 });
 const shots=page.locator('.micro-live .ph'),ready=()=>page.locator('[data-live-shot]:enabled').waitFor();
 await page.locator('[data-pest-card] [data-leaf-scope]').click();await ready();
 await page.locator('[data-live-shot]').click();await shots.nth(0).waitFor();await ready();
 // Second way: a copy of the picture
 await page.evaluate(()=>{broken='video'});await page.locator('[data-live-shot]').click();await shots.nth(1).waitFor();await ready();
 // A black picture is never taken over
 await page.evaluate(()=>{broken='all'});await page.locator('[data-live-shot]').click();
 await page.waitForFunction(()=>/schwarz geblieben/.test(document.querySelector('[data-live-state]').textContent));await ready();assert.equal(await shots.count(),2);
 await page.evaluate(()=>{broken=''});await page.locator('.overlay [data-x]').last().click();await page.locator('.overlay #phs .ph').nth(1).waitFor();
 await page.locator('[data-finding-result=none]').click();await saveSheet(page);
 const greens=await page.evaluate(async()=>{const out=[];for(const id of all('log').find(l=>l.finding).photos){const bitmap=await createImageBitmap(await getPhoto(id)),c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;const x=c.getContext('2d');x.drawImage(bitmap,0,0);out.push(x.getImageData(320,240,1,1).data[1])}return out});
 assert.equal(greens.length,2);assert.ok(greens.every(green=>green>120),'Gespeichert ist das Bild: '+greens);
}));

test('Spruzit 1.5: the pest decides the amount, which stays editable and is saved with the target',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await flowerDay(page,10);await page.evaluate(()=>putFormItems([{id:'ne',type:'pestp',name:'Neemöl',dose:10,unit:'ml/L',method:'Gießen'}]));
 assert.deepEqual(await page.evaluate(()=>SPRAY_LABELS.flatMap(l=>l.doses.filter(([key,amount,days])=>!pestLabel(key)||!(amount>0)||!(days>0)).map(([key])=>key))),[]);
 assert.deepEqual(await page.evaluate(()=>['Spruzit','Sprühzit','Spruzit Konzentrat','Spruzit AF','Neemöl'].map(name=>[agentOf({name}).key,needsSprayTarget({name})])),[['pyrethrum',true],['pyrethrum',true],['pyrethrum',true],['pyrethrum',false],['neem',false]]);
 await addLog(page,{id:'f',ago:1,finding:{result:'sure',pests:['spiderMites','fungusGnats'],level:'all'}});
 const o=page.locator('.overlay'),dose=o.locator('[name=p_dose]'),target=o.locator('[name=p_against]'),load=value=>o.locator('[data-pestp]').selectOption(value);
 await page.evaluate(()=>editLog({envId:'bz',acts:['pest']}));assert.equal(await o.locator('[data-spray]').innerText(),'');
 await load('spray-spruzit');assert.deepEqual([await o.locator('[name=p_name]').inputValue(),await target.inputValue(),await dose.inputValue(),await o.locator('[data-single=pmethod] .on').innerText()],['Spruzit Konzentrat','spiderMites','10','Sprühen'],'Der Befund wählt den Schädling vor');
 assert.match(await o.locator('[data-spray]').innerText(),/5 L Wasser: 50 ml[\s\S]*Nach 7 Tagen[\s\S]*Gegen Trauermücken nennt das Etikett keine Menge[\s\S]*keine geprüfte Wartezeit\. Nicht in die Blüten/);
 for(const [pest,amount] of [['whitefly','15'],['scale','20'],['thrips','10']]){await target.selectOption(pest);assert.equal(await dose.inputValue(),amount,pest)}
 await dose.fill('8');await o.locator('[data-env=bz]').click();assert.deepEqual([await target.inputValue(),await dose.inputValue()],['thrips','8'],'Die eigene Menge bleibt');
 await target.selectOption('whitefly');await load('ne');assert.deepEqual([await dose.inputValue(),await target.count()],['10',0]);
 await load('spray-spruzit');await o.locator('[name=p_name]').fill('Spruzit AF');assert.equal(await dose.inputValue(),'','Fertigmischung ohne Verdünnung');assert.match(await o.locator('[data-ready-mix]').innerText(),/unverdünnt/);
 await o.locator('[name=p_name]').fill('Spruzit');await target.selectOption('scale');assert.equal(await page.evaluate(()=>all('pestp').length),1);await saveSheet(page);
 const saved=()=>page.evaluate(()=>all('log').filter(l=>l.pest).map(({pest})=>[pest.name,pest.dose,pest.unit,pest.method,pest.against]));
 assert.deepEqual(await saved(),[['Spruzit',20,'ml/L','Sprühen','scale']]);assert.equal(await page.evaluate(()=>all('pestp').length),1,'Ein Eintrag legt kein Mittel an');
 await page.evaluate(()=>go({v:'env',id:'bz',tab:'log'}));assert.match(await page.locator('.wrap').innerText(),/gegen Schild- und Wollläuse/);
 await page.evaluate(()=>editLog(all('log').find(l=>l.pest)));assert.deepEqual([await target.inputValue(),await dose.inputValue()],['scale','20'],'Der gespeicherte Schädling bleibt trotz Befund');
 await target.selectOption('spiderMites');await saveSheet(page);assert.deepEqual(await saved(),[['Spruzit',10,'ml/L','Sprühen','spiderMites']]);
}));
test('Spruzit 1.5: product list, reminder and narrow screens',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await flowerDay(page,41);await addLog(page,{id:'f',ago:1,finding:{result:'sure',pests:['whitefly'],level:'all'}});const o=page.locator('.overlay');
 await page.evaluate(()=>putFormItems([{id:'zz',type:'pestp',name:'Zitrone',method:'Sprühen'},{id:'aa',type:'pestp',name:'Aloe',method:'Sprühen'}]));await page.evaluate(()=>go({v:'pests'}));const rows=()=>page.locator('.pest-product-name').allInnerTexts();assert.deepEqual((await rows()).map(t=>t.trim()),['Aloe','Spruzit Konzentrat','Zitrone'],'Spruzit steht ohne Anlegen zwischen den anderen Mitteln');
 await page.evaluate(()=>editTask(null,'bz'));await o.locator('[data-a=pest]').click();await o.locator('[name=pestp]').selectOption('spray-spruzit');await saveSheet(page);assert.equal(await page.evaluate(()=>plannedAgent(all('task')[0])),'Spruzit Konzentrat');
 await page.locator('.entry').filter({hasText:'Spruzit'}).click();assert.equal(await o.locator('[data-del]').count(),0);await o.locator('[name=notes]').fill('Abends');assert.match(await o.locator('[data-spray-table]').innerText(),/Spinnmilben\s*10 ml\/L[\s\S]*Weiße Fliege\s*15 ml\/L[\s\S]*Schild- und Wollläuse\s*20 ml\/L/);
 await saveSheet(page);assert.equal((await rows()).length,3);assert.equal(await page.evaluate(()=>get('spray-spruzit').notes),'Abends');assert.match(await page.locator('.wrap').innerText(),/Spruzit Konzentrat · Sprühen · Menge je Schädling/);
 await page.evaluate(()=>putFormItems([{id:'t',type:'task',title:'Spritzen',act:'pest',pestId:'spray-spruzit',envId:'bz',due:ymd(),repeat:0,done:false}]));await page.locator('.entry').filter({hasText:'Spruzit'}).click();await o.locator('[data-del]').click();await answerDialog(page,'ok');await page.waitForFunction(()=>!get('spray-spruzit'));assert.equal((await rows()).length,3,'Zurücksetzen lässt Spruzit in der Liste');
 await page.evaluate(()=>{toggleTask('t')});assert.equal(await o.locator('[name=p_against]').inputValue(),'whitefly');assert.equal(await o.locator('[name=p_dose]').inputValue(),'15');assert.match(await o.locator('[data-pest-compat]').innerText(),/Nicht in die Blüten sprühen/);
 assert.equal(await page.evaluate(()=>get('t').done),false);await o.locator('[data-spray] summary').click();
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});await page.evaluate(theme=>setTheme(theme),theme);assert.ok(await page.evaluate(()=>{const box=$('.overlay .sbody');return box.scrollWidth<=box.clientWidth}),`${theme} ${width}`)}
 await saveSheet(page);await page.waitForFunction(()=>get('t').done);assert.deepEqual(await page.evaluate(()=>all('log').filter(l=>l.pest).map(l=>[l.pest.dose,l.pest.against])),[[15,'whitefly']]);
}));
test('Fotos 1.4.2: no way of saving a picture ends black where canvases in graphics memory cannot be exported',()=>isolated(async page=>{
 await FAKE_SCOPE(page);
 // Like Firefox on the Mac: what leaves a canvas in graphics memory is black, without an error
 await page.evaluate(()=>{
  const proto=HTMLCanvasElement.prototype,real=proto.toBlob;
  proto.toBlob=function(...args){if(this.getContext('2d').getContextAttributes().willReadFrequently)return real.apply(this,args);const c=document.createElement('canvas');c.width=this.width;c.height=this.height;const x=c.getContext('2d');x.fillRect(0,0,c.width,c.height);return real.apply(c,args)};
  window.greenOf=async blob=>{const bitmap=await createImageBitmap(blob),c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;const x=c.getContext('2d');x.drawImage(bitmap,0,0);return x.getImageData(bitmap.width>>1,bitmap.height>>1,1,1).data[1]};
  go({v:'env',id:'a'});
 });
 // From the live picture to the saved entry
 await page.locator('[data-pest-card] [data-leaf-scope]').click();await page.locator('[data-live-shot]:enabled').click();await page.locator('.micro-live .ph').waitFor();
 await page.locator('.overlay [data-x]').last().click();await page.locator('.overlay #phs .ph').waitFor();await page.locator('[data-finding-result=none]').click();await saveSheet(page);
 const greens=await page.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=1800;c.height=1200;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#4a6';x.fillRect(0,0,1800,1200);
  const file=type=>new Promise(done=>c.toBlob(done,type)),jpeg=new File([await file('image/jpeg')],'a.jpg',{type:'image/jpeg'}),foreign=new Blob([await file('image/png')],{type:'image/bmp'});
  const micro=await prepareMicroPhoto(jpeg),id=await putPhoto(jpeg),saved=all('log').find(l=>l.finding).photos[0];
  const pictures={entry:await getPhoto(saved),photo:await shrink(jpeg),microscopy:micro.blobs[0][1],thumb:micro.blobs[1][1],converted:await cloudSafeBlob(foreign),pdf:(await aiPhotoCopy(id)).blob,copied:await photoAsPng(id)};
  const out={};for(const key in pictures)out[key]=await greenOf(pictures[key]);return out});
 assert.equal(Object.keys(greens).length,7);for(const key in greens)assert.ok(greens[key]>150,key+' '+greens[key]);
 // New code has to use photoCanvas as well
 const own=fs.readdirSync(root).filter(name=>/\.js$/.test(name)).concat('index.html');
 for(const name of own)for(const line of fs.readFileSync(path.join(root,name),'utf8').split('\n'))if(line.includes("getContext('2d'")&&!line.includes('willReadFrequently'))assert.match(line,/pdfRuler/,name+': '+line.slice(0,120));
}));

test('Tutorials 1.0.95: one private Jotta folder link feeds the list',()=>isolated(async page=>{
 const share='0123456789abcdef0123456789abcdef012';
 await page.evaluate(()=>go({v:'more'}));await page.locator('.lrow').filter({hasText:'Tutorials'}).click();
 assert.equal(await page.locator('h1').innerText(),'Tutorials');
 assert.equal(await page.locator('[data-tutorial]').count(),6);assert.equal(await page.locator('button[data-tutorial]').count(),0,'Ohne Ordner keine toten Knöpfe');
 // Foreign and lookalike addresses are refused
 await page.locator('[data-tutorial-link]').click();
 for(const bad of ['https://example.com/s/'+share,'https://jottacloud.com.example.com/s/'+share,'javascript:alert(1)','https://app.jottacloud.com/s/kurz']){
  await page.locator('[name=folder]').fill(bad);await page.locator('.overlay [data-s]').click();
  await page.waitForFunction(()=>/kein Freigabelink/.test(document.body.innerText));assert.equal(await page.evaluate(()=>!!get('tutorials')),false,bad);
 }
 // A pasted message or the address of a single film works as well
 await page.locator('[name=folder]').fill('Schau mal: https://www.jottacloud.com/s/'+share+'/thumbs/film.mp4');await saveSheet(page);
 assert.equal(await page.evaluate(()=>get('tutorials').folder),'https://app.jottacloud.com/s/'+share);
 assert.equal(await page.locator('button[data-tutorial]').count(),6);
 assert.equal(await page.locator('[data-tutorial-folder]').getAttribute('href'),'https://app.jottacloud.com/s/'+share);
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);document.querySelector('.wrap details').open=true},theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${theme} ${width}`);
 }
 // The record survives a reload, clearing removes the link
 await page.reload();await page.locator('.tabbar').waitFor();await page.evaluate(()=>go({v:'tutorials'}));assert.equal(await page.locator('button[data-tutorial]').count(),6);
 await page.locator('[data-tutorial-link]').click();await page.locator('[name=folder]').fill('');await saveSheet(page);
 assert.equal(await page.locator('button[data-tutorial]').count(),0);
 // The private link must never be part of the published files
 for(const name of ['index.html','sw.js','tutorials.js','CLAUDE.md'])assert.doesNotMatch(fs.readFileSync(path.join(root,name),'utf8'),/jottacloud\.com\/s\/[0-9a-f]{16}/,name);
}));

test('Tutorials 1.0.95: a tap plays the matching film in the app and every failure leaves a way out',()=>isolated(async page=>{
 const share='0123456789abcdef0123456789abcdef012';
 await page.evaluate(async share=>{
  await put({id:'tutorials',type:'tutorials',folder:'https://app.jottacloud.com/s/'+share});
  const real=window.fetch,reply=(text,status)=>new Response(new TextEncoder().encode(text),{status:200,headers:status?{'grpc-status':status}:{}});
  window.jotta={calls:[],mode:'ok',play:null};
  window.fetch=async(url,options)=>{
   if(!String(url).startsWith('https://grpc.jotta.cloud/'))return real(url,options);
   const body=options.body,name=String(url).split('/').pop(),value=new TextDecoder().decode(body.slice(7));
   jotta.calls.push({name,value,frame:body[4]===body.length-5&&body[5]===10&&body[6]===body.length-7,auth:options.headers.authorization||''});
   if(jotta.wait)await jotta.wait;
   if(jotta.mode==='down')throw new TypeError('Failed to fetch');
   if(name==='LookupShare')return jotta.mode==='gone'?reply('','5'):reply(jotta.mode==='share'?'':'xxeyJhbGci.eyJpc3Mi.c2ln\u0010');
   if(jotta.mode==='missing')return reply('','5');
   if(jotta.mode==='pending')return reply('','13');
   return reply(jotta.mode==='foreign'?'https://example.com/variantPlaylist/a.m3u8':'https://video-v2.jottacloud.com/variantPlaylist/'+value.slice(1)+'.m3u8\u0010');
  };
  HTMLMediaElement.prototype.load=function(){};HTMLMediaElement.prototype.pause=function(){jotta.paused=true};
  HTMLMediaElement.prototype.play=async function(){jotta.played=this.src;if(jotta.play)throw new DOMException('',jotta.play)};
  Object.defineProperty(HTMLMediaElement.prototype,'src',{configurable:true,get(){return this.dataset.src||''},set(v){this.dataset.src=v}});
  go({v:'tutorials'});
 },share);
 const state=text=>page.waitForFunction(text=>document.querySelector('[data-tutorial-state]')?.textContent.includes(text),text);
 const tap=n=>page.locator('button[data-tutorial]').nth(n).click(),close=()=>page.locator('.overlay [data-x]').click();
 const films=await page.evaluate(()=>tutorialFilms().map(f=>[f.file,f.title,f.length]));
 assert.deepEqual(films.map(f=>f[1].slice(0,7)),['Trailer','01 Welc','02 Die ','03 Plan','04 Erke','05 Ernt']);
 for(const [i,[file,title,length]] of films.entries()){
  await tap(i);await state(length);
  assert.equal(await page.locator('.overlay .shead b').innerText(),title);
  assert.equal(await page.evaluate(()=>jotta.played),'https://video-v2.jottacloud.com/variantPlaylist/'+file+'.m3u8');
  const link=page.locator('[data-tutorial-page]');assert.equal(await link.getAttribute('href'),'https://app.jottacloud.com/s/'+share+'/thumbs/'+file);assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
  await close();
 }
 const calls=await page.evaluate(()=>jotta.calls.slice(0,2));
 assert.deepEqual(calls,[{name:'LookupShare',value:share,frame:true,auth:''},{name:'GetPlaylistLink',value:'/'+films[0][0],frame:true,auth:'Bearer eyJhbGci.eyJpc3Mi.c2ln'}]);
 for(const [mode,text] of [['missing','noch nicht in deinem Jotta-Ordner'],['pending','ob der Upload fertig ist'],['share','gilt nicht mehr'],['gone','gilt nicht mehr'],['down','nicht abspielen'],['foreign','nicht abspielen']]){
  await page.evaluate(mode=>{jotta.mode=mode;jotta.played=''},mode);await tap(0);await state(text);
  assert.equal(await page.evaluate(()=>jotta.played),'',mode);assert.equal(await page.locator('.tutorial-player video').isVisible(),false);assert.equal(await page.locator('[data-tutorial-page]').isVisible(),true);
  await page.evaluate(()=>{jotta.mode='ok'});await page.locator('[data-tutorial-retry]').click();await state('2:32');assert.equal(await page.locator('.tutorial-player video').isVisible(),true);
  assert.equal(await page.locator('[data-tutorial-retry]').isVisible(),false);await close();
 }
 await page.evaluate(()=>{jotta.play='NotAllowedError'});await tap(0);await state('auf Wiedergabe');assert.equal(await page.locator('.tutorial-player video').isVisible(),true);
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:844});await page.evaluate(theme=>setTheme(theme),theme);
  assert.ok(await page.locator('.overlay').evaluate(n=>{const r=n.getBoundingClientRect(),b=n.querySelector('.sbody');return r.left>=0&&r.right<=innerWidth+.5&&b.scrollWidth<=b.clientWidth}),`${theme} ${width}`);
 }
 // Closing while Jotta still answers must not start anything afterwards
 await close();
 await page.evaluate(()=>{jotta.play=null;jotta.played='';jotta.wait=new Promise(done=>{jotta.go=done})});await tap(1);await page.keyboard.press('Escape');
 assert.equal(await page.locator('.overlay').count(),0);await page.evaluate(async()=>{jotta.go();await new Promise(done=>setTimeout(done,50))});
 assert.equal(await page.evaluate(()=>jotta.played),'');
}));

test('Trichome 1.0.96: reference, focus and light hints help while the microscope runs',()=>isolated(async page=>{
 await page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=800;canvas.height=600;const x=canvas.getContext('2d');window.cam={blur:0,light:.5};
  setInterval(()=>{x.filter='none';x.fillStyle=`rgb(${[90,130,80].map(v=>v*2*cam.light)})`;x.fillRect(0,0,800,600);x.filter=`blur(${cam.blur}px)`;x.fillStyle=`rgb(${[215,215,210].map(v=>v*2*cam.light)})`;for(let i=0;i<12;i++){x.beginPath();x.arc(80+i%4*210,90+Math.floor(i/4)*200,45,0,7);x.fill()}},40);
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:Object.assign(new EventTarget(),{enumerateDevices:async()=>[],getUserMedia:async()=>window.stream=canvas.captureStream(25)})});
  go({v:'plant',id:'plant',tab:'micro'});
 });
 await page.locator('[data-live-open]').click();await page.locator('[data-live-shot]:enabled').waitFor();
 assert.deepEqual(await page.locator('.micro-live [data-head] b').allInnerTexts(),['Klar','Milchig','Bernstein']);
 const hint=text=>page.waitForFunction(text=>document.querySelector('[data-live-hint]').textContent.includes(text),text);
 const cam=values=>page.evaluate(values=>Object.assign(window.cam,values),values);
 await hint('Dreh langsam am Fokus');await cam({blur:12});await hint('Eben war es schärfer');
 const level=await page.locator('.tri-bar').evaluate(bar=>['i','b'].map((tag,i)=>parseFloat(bar.querySelector(tag).style[i?'left':'width'])));assert.ok(level[0]<level[1],'Marke zeigt den besten Wert '+level);
 await cam({blur:0});await hint('Jetzt aufnehmen');
 await cam({light:.12});await hint('Zu dunkel');await cam({light:.6});await hint('Zu hell');
 // Pulled cable: no more hints
 await page.evaluate(()=>{const track=stream.getVideoTracks()[0];track.stop();track.onended()});
 assert.equal(await page.locator('[data-live-help]').isVisible(),false);
}));

test('Trichome 1.0.96: ripeness is picked by picture, optional, changeable later and part of the report',()=>isolated(async page=>{
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=300;c.getContext('2d').fillRect(0,0,400,300);return c.toDataURL('image/png').split(',')[1]});
 const file={name:'mikroskop.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')},pick=key=>page.locator(`.overlay [data-ripeness=${key}]`),text=()=>page.locator('.overlay [data-ripeness-text]').textContent(),saved=()=>page.evaluate(()=>microscopyOf('plant').map(m=>m.ripeness));
 // The choice is shown once it is stored
 const choose=async(key,on=true)=>{await pick(key).click();await page.locator(`.overlay [data-ripeness=${key}][aria-pressed=${on}]`).waitFor()};
 const shoot=async()=>{await page.getByRole('button',{name:'+ Aufnahmen',exact:true}).click();await page.locator('[name=files]').setInputFiles([file])};
 await page.evaluate(()=>go({v:'plant',id:'plant',tab:'micro'}));
 await shoot();await saveSheet(page);assert.deepEqual(await saved(),['']);assert.equal(await page.locator('.tri-tag').count(),0,'Ohne Auswahl keine Einschätzung');
 // Only plants in flower get advice about when to look again
 await page.locator('.micro-image').click();await choose('clear-milky');assert.equal(await text(),'Reift noch.');assert.deepEqual(await saved(),['clear-milky']);
 await page.locator('.overlay [data-x]').click();assert.equal(await page.locator('.tri-tag').innerText(),'Klar und milchig');
 await page.evaluate(async()=>{const p=get('plant');await put({...p,phases:{...p.phases,flower:addDays(ymd(),-10)}});render()});
 await page.locator('.micro-image').click();assert.equal(await pick('clear-milky').getAttribute('aria-pressed'),'true');assert.match(await text(),/drei bis vier Tagen/);
 await choose('clear-milky',false);assert.deepEqual([await saved(),await text(),await pick('clear-milky').getAttribute('aria-pressed')],[[''],'','false'],'Zweites Antippen nimmt die Auswahl zurück');
 await page.locator('.overlay [data-x]').click();
 await shoot();await choose('mostly-clear');await choose('milky-amber');assert.equal(await page.locator('.overlay [aria-pressed=true]').count(),1);await saveSheet(page);
 assert.deepEqual((await saved()).sort(),['','milky-amber']);
 assert.deepEqual(await page.evaluate(()=>aiMicroscopy().map(aiRipeness).filter(Boolean)),['Milchig, wenig Bernstein']);
 assert.equal(await page.evaluate(()=>all('task').length+all('log').length),1,'Keine Erinnerung und kein Eintrag');
 // A failed save keeps the old choice
 await page.locator('.micro-image').first().click();const before=await saved();
 await page.evaluate(()=>{window.keep=putFormItems;putFormItems=async()=>{throw new Error('voll')}});await pick('mostly-amber').click();await page.getByText('konnte nicht gespeichert werden').waitFor();
 assert.deepEqual([await saved(),await pick('mostly-amber').getAttribute('aria-pressed')],[before,'false']);await page.evaluate(()=>{putFormItems=keep});
}));

test('Trichome 1.0.96: pictures only next to microscope shots, article and layouts work offline',()=>isolated(async page=>{
 const {shell}=vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8')+';({shell:SHELL})',{self:{addEventListener(){}}});
 for(const file of fs.readdirSync(path.join(root,'assets/trichomes')))assert.ok(shell.includes('./assets/trichomes/'+file),file);
 await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=80;c.height=60;window.shot=await putPhoto(await new Promise(done=>c.toBlob(done,'image/jpeg')));
  await put({id:'mic',type:'microscopy',plantId:'plant',original:shot,thumb:shot,captured:nowLocal(),created:nowLocal(),ripeness:'mostly-milky',filename:'1.jpg'})});
 const views=[["openMicroImages([{id:shot,label:'Pflanze'}])",0,0],["openMicroImages([{id:shot,label:'A'},{id:shot,label:'B'}],true)",3,0],["openMicroImages([{id:shot,label:'A'}],'mic')",0,5],["editMicroscopy('plant')",0,5]];
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:844});await page.evaluate(theme=>setTheme(theme),theme);
  for(const [call,heads,choices] of views){
   await page.evaluate(call=>{(0,eval)(call)},call);const overlay=page.locator('.overlay');
   assert.deepEqual([await overlay.locator('[data-head]').count(),await overlay.locator('[data-ripeness]').count()],[heads,choices],call);
   assert.ok(await overlay.locator('.sbody').evaluate(n=>n.scrollWidth<=n.clientWidth),`${call} ${theme} ${width}`);
   assert.ok(await overlay.locator('[data-ripeness] span').evaluateAll(all=>all.every(n=>n.scrollWidth<=n.clientWidth+1)),`Beschriftung ${theme} ${width}`);
   await overlay.locator('[data-x]').click();
  }
  await page.evaluate(()=>go({v:'plant',id:'plant',tab:'micro'}));assert.equal(await page.locator('.tri-tag').innerText(),'Meist milchig');
  await page.locator('.tri-more .lrow').click();assert.equal(await page.locator('h1').innerText(),'Trichome lesen');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(await page.locator('.tri-picture').evaluateAll(async all=>{await Promise.all(all.map(n=>n.decode()));return all.length===12}));
 }
}));

test('Wissen 1.2.1: articles for microscope, dome and meters read well, stay offline and store nothing',()=>isolated(async page=>{
 const before=await page.evaluate(()=>[...mem.items.values()].length),ids=['blatt-mikroskop','mikroskop-mac','dome','messgeraete'],{shell}=vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8')+';({shell:SHELL})',{self:{addEventListener(){}}});
 for(const theme of ['light','dark'])for(const id of ids){
  await page.setViewportSize({width:320,height:700});await page.evaluate(({id,theme})=>{setTheme(theme);go({v:'knowledge',id})},{id,theme});const article=page.locator('[data-article]');
  assert.equal(await page.locator('h1').innerText(),await page.evaluate(id=>knowledgeArticle(id).title,id));assert.match(await article.innerText(),/^Kurz gesagt/);
  assert.equal(await article.locator('details[open]').count(),0,'Hintergrund bleibt eingeklappt');await article.locator('details').evaluateAll(folds=>folds.forEach(fold=>{fold.open=true}));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.know-page .card')].every(card=>card.scrollWidth<=card.clientWidth+1)),`${id} ${theme}: kein Überlauf bei 320 px`);
  const text=await article.evaluate(el=>el.textContent);assert.doesNotMatch(text,/PPFD|DLI|CO₂|undefined|NaN|null/);assert.match(text,/Quellen[\s\S]*Stand \d+\.\d+\.\d{4}/);
  assert.ok(await article.locator('a').evaluateAll(links=>links.length>2&&links.every(a=>a.href.startsWith('https://')&&a.target==='_blank'&&a.rel.includes('noopener'))));
  const pictures=article.locator('img.pest-picture');assert.ok(await pictures.evaluateAll(async images=>{await Promise.all(images.map(image=>image.decode()));return images.every(image=>image.naturalWidth>0)}),'Alle Zeichnungen laden');
  assert.equal(await pictures.count(),id==='blatt-mikroskop'?8:0);for(const src of await pictures.evaluateAll(images=>images.map(image=>image.getAttribute('src'))))assert.ok(shell.includes('./'+src),src+' geht auch offline');
  assert.equal(await article.locator('.lrow').count(),2);for(const row of [0,1]){await page.evaluate(id=>go({v:'knowledge',id}),id);await article.locator('.lrow').nth(row).click();assert.ok(await page.evaluate(id=>R.v!=='knowledge'||R.id!==id&&!!knowledgeArticle(R.id),id))}
 }
 for(const file of fs.readdirSync(path.join(root,'assets/leafscope')))assert.ok(shell.includes('./assets/leafscope/'+file),file+' geht auch offline');
 await page.evaluate(()=>go({v:'knowledge',id:'dome'}));const care=await page.evaluate(()=>Object.values(DOME_CARE).map(c=>[c.l,`${c.t.join('–')} °C`,`${c.h.join('–')} %`]));
 assert.deepEqual(await page.locator('[data-article] tbody tr').evaluateAll(rows=>rows.map(row=>[...row.cells].map(cell=>cell.textContent.replace(/\s/g,' ')))),care,'Gleiche Ziele wie am Dome');
 assert.equal(await page.evaluate(()=>[...mem.items.values()].length),before,'Lesen legt nichts an');
}));
test('Wissen 1.2.1: each article is one tap away where its function is used',()=>isolated(async page=>{
 const opens=async(title,scope='.know-more .lrow')=>{const row=page.locator(scope).filter({hasText:title});assert.equal(await row.count(),1,title);await row.click();assert.equal(await page.locator('h1').innerText(),title)};
 await page.evaluate(()=>putFormItems([{id:'an',type:'env',kind:'nursery',name:'Anzucht'},{id:'cut',type:'env',kind:'dome',domeMode:'cutting',parentEnvId:'an',name:'Stecklinge'},{id:'seed',type:'env',kind:'dome',name:'Samen'}]));
 for(const id of ['cut','seed']){await page.evaluate(id=>go({v:'env',id,tab:'plants'}),id);await opens('Stecklinge und Samen im Dome')}
 await page.evaluate(()=>go({v:'beneficials'}));await opens('Blätter mikroskopieren');
 await page.evaluate(()=>go({v:'knowledge',id:'mischen'}));await opens('Messgeräte pflegen und kalibrieren','.know-page .lrow');
 const equipment=()=>page.evaluate(()=>go({v:'roomTodos',todoFilter:'equipment'}));await equipment();assert.equal(await page.locator('.know-more').count(),0,'Ohne Messgerät keine Zeile');
 await page.evaluate(()=>putFormItems([{id:'ph',type:'roomEquipment',category:'meter',name:'pH-Stift',created:nowLocal()}]));await equipment();await opens('Messgeräte pflegen und kalibrieren');
 const live=page.locator('[data-article] [data-leaf-scope]'),leaves=()=>page.evaluate(()=>go({v:'knowledge',id:'blatt-mikroskop'}));
 await leaves();assert.equal(await live.count(),0,'Ohne Kamerazugriff kein Knopf');await FAKE_SCOPE(page);await leaves();await live.click();await page.locator('[data-live-shot]:enabled').waitFor();
 await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.locator('.overlay').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>all('log').filter(log=>log.finding).length),0,'Ohne Sichern kein Eintrag');
}));

/* ---------- Mangelerkennung (1.3) ---------- */

const leafFeed=(page,ago,water={},nutrients=[{name:'Peters Blossom Booster',dose:20,unit:'g/Tank'}],more={})=>addLog(page,{id:'feed'+ago,ago,acts:['water','feed'],water:{ph:5.8,ec:1300,...water},nutrients,...more});
const leafRank=(page,signs,where='',more={})=>page.evaluate(input=>rankLeafCauses(input,leafFacts(get('bz'))).map(entry=>entry.key),{signs,where,pot:'',under:'',...more});
const leafEnv=page=>page.evaluate(()=>go({v:'env',id:'bz',tab:'plants'}));
test('Leaves 1.3: the same signs lead to different causes depending on the diary',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);
 const clear=signs=>page.evaluate(signs=>clearLead(rankLeafCauses({signs,where:'low',pot:'',under:''},leafFacts(get('bz')))),signs);
 assert.deepEqual((await leafRank(page,['edges'],'low')).slice(0,2).sort(),['potassium','salt']);assert.equal(await clear(['edges']),false,'Ohne Messwert bleibt es offen');
 assert.deepEqual(await page.evaluate(()=>leafMissing(rankLeafCauses({signs:['edges','between'],where:'low'},leafFacts(get('bz'))),leafFacts(get('bz')))),['Drain-EC','Drain-pH']);
 await leafFeed(page,2,{rec:3400,rph:5.8});
 const salty=await leafRank(page,['edges'],'low');assert.equal(salty[0],'salt');assert.ok(!salty.includes('potassium'),'Bei Salz im Topf fehlt kein Kalium');assert.equal(await clear(['edges']),true);
 assert.ok(!(await leafRank(page,['even'],'low')).includes('nitrogen')||(await page.evaluate(()=>LEAF_CAUSES.nitrogen.todo(leafFacts(get('bz'))).join(' '))).startsWith('Nicht stärker mischen'),'Nie stärker mischen bei hohem Drain-EC');
 await leafFeed(page,1,{rec:1500,rph:5.8});assert.equal((await leafRank(page,['edges'],'low'))[0],'potassium','Passt der Drain-EC, rückt Kalium nach vorn');
 assert.equal((await leafRank(page,['even'],'low'))[0],'nitrogen');assert.equal((await leafRank(page,['even'],'top'))[0],'sulfur');
 assert.ok(!(await leafRank(page,['young'],'top')).slice(0,1).includes('nitrogen'));
 await leafFeed(page,0,{rec:1500,rph:6.9});assert.equal((await leafRank(page,['young'],'top'))[0],'iron');
 assert.deepEqual([(await leafRank(page,['droop'],'all',{pot:'heavy'}))[0],(await leafRank(page,['droop'],'all',{pot:'light'}))[0]],['wet','dry']);
 assert.ok(!(await leafRank(page,['droop'],'all',{pot:'heavy'})).includes('dry'));
 assert.equal((await leafRank(page,['pale'],'top'))[0],'light');assert.equal((await leafRank(page,['claw'],'all'))[0],'surplus');
 assert.equal((await leafRank(page,['spots'],'low'))[0],'calcium');assert.equal((await leafRank(page,['spots'],'low',{under:'seen'}))[0],'pest');
 assert.equal((await leafRank(page,['dots']))[0],'pest');assert.equal((await leafRank(page,['powder']))[0],'mildew');
 await page.evaluate(()=>putFormItems([{id:'hot',type:'log',envId:'bz',plantIds:[],date:nowLocal(),acts:['env'],env:{temp:33,rh:40,lightState:'on'},photos:[]}]));assert.equal((await leafRank(page,['curl'],'top'))[0],'heat');
}));
test('Leaves 1.3: ripening, products and lamps count only when the diary shows them',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);const since=days=>page.evaluate(days=>putFormItems(['b1','b2'].map(id=>({...get(id),phases:{flower:addDays(ymd(),-days)}}))),days);
 const facts=keys=>page.evaluate(keys=>{const all=leafFacts(get('bz'));return keys.map(key=>all[key])},keys);
 assert.ok(!(await leafRank(page,['even'],'low')).includes('ripening'));await since(48);assert.equal((await leafRank(page,['even'],'low'))[0],'ripening');
 assert.deepEqual(await page.evaluate(()=>LEAF_CAUSES.potassium.todo(leafFacts(get('bz')))),['So kurz vor der Ernte nichts mehr ändern.']);await since(10);
 assert.deepEqual(await facts(['meals','noCalcium','noEpsom']),[0,false,false],'Ohne Gabe keine Behauptung');
 await leafFeed(page,3,{},[{name:'Unbekannter Dünger'}]);assert.deepEqual(await facts(['noCalcium','noEpsom']),[false,false],'Unbekannte Dünger werden nicht beurteilt');
 await page.evaluate(()=>deleteDiaryEntry(get('feed3')));await leafFeed(page,2);assert.deepEqual(await facts(['noCalcium','noEpsom']),[true,true]);
 await leafEnv(page);assert.match(await page.locator('[data-leaf-risk]').innerText(),/In der letzten Gabe steht kein Calcium/);
 await leafFeed(page,1,{},[{name:'Peters Grow Mix'},{name:'Athena Core'},{name:'Bittersalz'}]);assert.deepEqual(await facts(['noCalcium','noEpsom']),[false,false]);
 await leafFeed(page,0,{rec:1500,rph:5.1},[{name:'Peters Grow Mix'},{name:'Athena Core'}]);await leafEnv(page);assert.match(await page.locator('[data-leaf-risk]').innerText(),/Drain-pH 5,1.*zu niedrig/);
 await leafFeed(page,0,{rec:3900,rph:5.1});await leafEnv(page);assert.equal(await page.locator('[data-leaf-risk]').count(),0,'Muss gespült werden, steht nur das am Zelt');assert.equal(await page.locator('[data-drain=flush]').count(),1);
 const lamps=pct=>[{id:'l',name:'LED',maxWatt:720,dimmable:true,percent:pct,enabled:true}];
 const brighter=await page.evaluate(async([before,after])=>{const log={id:'li',type:'log',envId:'bz',plantIds:[],date:addDays(ymd(),-2)+'T12:00',acts:['light'],lighting:{before,after},photos:[]};await putFormItems([log]);return [lampTotal(before),lampTotal(after)]},[lamps(50),lamps(80)]);
 assert.ok(brighter[1]>brighter[0],JSON.stringify(brighter));assert.equal(await page.evaluate(()=>!!leafFacts(get('bz')).brighter),true);
}));
test('Leaves 1.3: check saves only what was chosen, with one reminder, and can be edited',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await leafFeed(page,2,{rec:3400,rph:5.8});await leafEnv(page);const count=()=>page.evaluate(()=>[all('log').length,all('task').length]);const before=await count();
 await page.locator('[data-leaf-card] [data-leaf-check]').click();const sheet=page.locator('.overlay');assert.equal(await sheet.locator('.shead b').innerText(),'Blätter prüfen');assert.equal(await sheet.locator('[data-actions]').isVisible(),false);
 await sheet.locator('[data-s]').click();await page.getByText('Tippe an, was du auf den Blättern siehst').waitFor();
 assert.equal(await sheet.locator('[data-leaf-ask=pot]').isVisible(),false);await sheet.locator('[data-leaf-sign=edges]').click();assert.equal(await sheet.locator('[data-leaf-ask=pot]').isVisible(),true);await sheet.locator('[data-leaf-pot=normal]').click();await sheet.locator('[data-leaf-where=low]').click();
 assert.equal(await sheet.locator('[data-leaf-sign=edges]').getAttribute('aria-pressed'),'true');const salt=sheet.locator('[data-leaf-cause=salt]');assert.equal(await salt.getAttribute('open'),'');assert.match(await salt.innerText(),/2\.100 über der Gabe/);
 assert.doesNotMatch(await sheet.innerText(),/ %.*wahrscheinlich|erkannt/);assert.deepEqual(await count(),before,'Vorschläge speichern nichts');
 await salt.locator('[data-leaf-flush]').click();assert.equal(await page.locator('.overlay').count(),2);await page.locator('.overlay').last().locator('[data-x]').click();
 const take=salt.locator('[data-leaf-take]');await take.click();assert.equal(await take.innerText(),'✓ Ausgewählt');assert.equal(await sheet.locator('[data-multi=problems] .chip.on').getAttribute('data-v'),'Überdüngung');
 await take.click();assert.equal(await sheet.locator('[data-multi=problems] .chip.on').count(),0);await take.click();await saveSheet(page);
 const saved=await page.evaluate(()=>{const l=all('log').find(l=>l.leaf),t=all('task').find(t=>t.act==='leaf');return {problems:l.problems,leaf:l.leaf,acts:l.acts,plants:l.plantIds.length,due:t.due===addDays(ymd(),7),env:t.envId,label:logLabel(l)}});
 assert.deepEqual(saved,{problems:['Überdüngung'],leaf:{signs:['edges'],where:'low',pot:'normal'},acts:['problem'],plants:2,due:true,env:'bz',label:'Verdacht: Überdüngung · Gelbe oder braune Ränder (unten)'});
 assert.match(await page.locator('[data-leaf-card]').innerText(),/Zu viel Salz im Topf[\s\S]*Beim nächsten Mal spülen/);assert.equal(await page.locator('[data-leaf-card] .btn').count(),1,'Ein Knopf');
 await page.evaluate(()=>editLog(all('log').find(l=>l.leaf)));assert.equal(await sheet.locator('[data-leaf-sign=edges].on').count(),1);assert.equal(await sheet.locator('[data-leaf-pot=normal].on').count(),1);await sheet.locator('[name=note]').fill('Notiz');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>{const l=all('log').find(l=>l.leaf);return [l.leaf,l.problems,l.note,all('task').length]}),[{signs:['edges'],where:'low',pot:'normal'},['Überdüngung'],'Notiz',1]);
 await page.evaluate(()=>{editLeafCheck('bz')});await sheet.locator('[data-leaf-sign=even]').click();await sheet.locator('[name=leafLook]').selectOption('3');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>all('task').map(t=>t.due===addDays(ymd(),3))),[true],'Die offene Erinnerung rückt mit');
 await page.reload();await page.locator('.tabbar').waitFor();assert.equal(await page.evaluate(()=>openLeafFindings(get('bz')).length),1);
}));
test('Leaves 1.3: second look closes, continues or asks for another cause',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await addLog(page,{id:'p',ago:7,acts:['problem'],problems:['Magnesiummangel'],leaf:{signs:['between'],where:'low'}});await addLog(page,{id:'old',ago:9,acts:['problem'],problems:['Kaliummangel']});
 await page.evaluate(()=>putFormItems([{id:'lt',type:'task',title:'Neue Blätter ansehen',act:'leaf',envId:'bz',due:ymd(),done:false}]));await leafEnv(page);
 const open=()=>page.evaluate(()=>openLeafFindings(get('bz')).map(f=>[f.causes.join(),f.check,f.since===addDays(ymd(),-7)]));assert.deepEqual(await open(),[['magnesium','',true]],'Der neuere Eintrag ersetzt den alten');
 await page.evaluate(()=>{toggleTask('lt')});await page.locator('.dlgbg').waitFor();await page.locator('.dlgbg [data-k=""]').click();await page.locator('.dlgbg').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>get('lt').done),false);
 await page.locator('[data-leaf-look]').click();await answerDialog(page,'same');await page.getByText('Nachkontrolle eingetragen').waitFor();
 assert.deepEqual(await page.evaluate(()=>[get('lt').done,get('lt').logId,get('task-log-lt').leaf.check]),[true,'task-log-lt','same']);assert.deepEqual(await open(),[['magnesium','same',true]]);
 assert.ok(await page.evaluate(()=>leafFacts(get('bz')).stuck.includes('magnesium')));assert.equal(await page.evaluate(()=>logLabel(get('task-log-lt'))),'Blätter nachgesehen: unverändert · Magnesiummangel');
 await page.locator('[data-leaf-again]').click();assert.equal(await page.locator('[data-leaf-sign=between].on').count(),1);assert.match(await page.locator('[data-leaf-cause=magnesium]').textContent(),/letzten Nachkontrolle/);await page.locator('[data-leaf-names] summary').click();await page.locator('[data-v=Eisenmangel]').click();await saveSheet(page);
 assert.deepEqual((await open()).map(f=>f[0]),['iron']);assert.equal(await page.evaluate(()=>openTasks('bz','leaf').length),1);
 await page.locator('[data-leaf-look]').click();await answerDialog(page,'gone');await page.getByText('damit ist es erledigt').waitFor();assert.deepEqual(await open(),[]);assert.equal(await page.evaluate(()=>openTasks('bz','leaf').length),0,'Die spätere Erinnerung ist mit erledigt');
 assert.equal(await page.locator('[data-leaf-card] [data-leaf-check]').count(),1);
 await page.evaluate(()=>putFormItems([{id:'l2',type:'task',title:'Blätter',act:'leaf',envId:'bz',due:ymd(),done:false}]));await page.evaluate(()=>toggleTask('l2'));assert.equal(await page.evaluate(()=>get('l2').done),true,'Ohne offenen Befund einfach abhaken');
 // Einzelne Pflanzen, Ablauf nach 21 Tagen und Pilze oder Tiere im eigenen Block
 await addLog(page,{id:'one',ago:-0,plantIds:['b1'],acts:['problem'],problems:['Lichtstress']});await page.evaluate(()=>put({...get('one'),date:nowLocal()}));assert.deepEqual(await page.evaluate(()=>openLeafFindings(get('bz')).map(f=>f.ids)),[['b1']]);
 await page.evaluate(async()=>{for(const l of all('log').filter(isLeafLog))await del(l.id)});await addLog(page,{id:'alt',ago:22,acts:['problem'],problems:['Kaliummangel']});await addLog(page,{id:'pilz',ago:1,acts:['problem'],problems:['Mehltau'],leaf:{signs:['powder']}});
 assert.deepEqual(await open(),[]);assert.deepEqual(await openPests(page),['mildew:suspect']);
}));
test('Leaves 1.3: pests open the pest check, problem entries keep all old names, domes and drying tents stay free',()=>isolated(async page=>{
 await BENEFICIAL_SEED(page);await page.evaluate(()=>{editLeafCheck('bz',['b1'])});await page.locator('[data-leaf-sign=dots]').click();await page.locator('[data-leaf-pests]').click();assert.equal(await page.locator('.overlay').count(),2);assert.equal(await page.locator('.overlay').last().locator('.shead b').innerText(),'Kontrolle');
 assert.equal(await page.locator('.overlay').last().locator('[data-pid].on').count(),1);await page.locator('.overlay').last().locator('[data-x]').click();await page.locator('.overlay [data-x]').click();
 await addLog(page,{id:'alt',ago:1,acts:['problem'],problems:['pH-Problem','Eigener Name']});await page.evaluate(()=>editLog(get('alt')));assert.equal(await page.locator('[data-multi=problems] .chip.on').count(),2);assert.equal(await page.locator('[data-leaf-fold][open]').count(),0);await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[get('alt').problems,get('alt').leaf]),[['pH-Problem','Eigener Name'],undefined].map(x=>x??null).map((x,i)=>i?undefined:x));
 await page.evaluate(()=>putFormItems([{id:'dm',type:'env',kind:'dome',name:'Dome'},{id:'d1',type:'plant',name:'D1',envId:'dm',phases:{seedling:ymd()}}]));
 for(const id of ['dry','dm']){await page.evaluate(id=>go({v:'env',id}),id);assert.equal(await page.locator('[data-leaf-card]').count(),0,id)}
 if(await page.evaluate(()=>isDomeEnv(get('dm')))){await page.evaluate(()=>{editLog({envId:'dm',acts:['problem']})});assert.equal(await page.locator('[data-leaf-guide]').isVisible(),false);assert.equal(await page.locator('[data-leaf-fold]').isVisible(),false);await page.locator('.overlay [data-x]').click()}
 await page.evaluate(()=>go({v:'plant',id:'b2'}));await page.locator('[data-leaf-check]').click();assert.equal(await page.locator('.overlay [data-pid].on').getAttribute('data-pid'),'b2');await page.locator('.overlay [data-x]').click();
 await addLog(page,{id:'k',ago:1,acts:['problem'],problems:['Kaliummangel'],leaf:{signs:['edges'],where:'low'}});const pdf=await page.evaluate(()=>aiTentText(get('bz'),all('log'),gpwMemo()).join('\n'));assert.match(pdf,/Offenes Blattproblem: Verdacht: Kaliummangel · Gelbe oder braune Ränder \(unten\).*Rat der App/);
}));
test('Leaves 1.3: pictures, layouts, contrast and offline files',()=>isolated(async page=>{
 const {shell}=vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8')+';({shell:SHELL})',{self:{addEventListener(){}}});
 for(const file of fs.readdirSync(path.join(root,'assets/leaves')))assert.ok(shell.includes('./assets/leaves/'+file),file);
 await BENEFICIAL_SEED(page);await leafFeed(page,2,{rec:3400,rph:5.1});await addLog(page,{id:'k',ago:1,acts:['problem'],problems:['Überdüngung'],leaf:{signs:['edges'],where:'low'}});
 assert.deepEqual(await page.evaluate(()=>Object.values(LEAF_CAUSES).flatMap(c=>Object.keys(c.signs)).filter(key=>!leafSign(key))),[]);
 for(const theme of ['light','dark'])for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:844});await page.evaluate(theme=>{setTheme(theme);go({v:'env',id:'bz',tab:'plants'})},theme);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Zelt ${theme} ${width}`);
  await page.evaluate(()=>{editLeafCheck('bz')});for(const key of ['edges','spots','between'])await page.locator(`[data-leaf-sign=${key}]`).click();
  for(const summary of await page.locator('.leaf-choice:not([open]) > summary').all())await summary.click().catch(()=>{});
  assert.ok(await page.locator('.overlay .sbody').evaluate(n=>n.scrollWidth<=n.clientWidth),`Formular ${theme} ${width}`);
  assert.deepEqual(await page.locator('.overlay [data-sec=problem]').evaluate(n=>[...n.querySelectorAll('button,summary,select')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<43.5).map(b=>b.textContent.trim())),[],`Tippflächen ${theme} ${width}`);
  assert.ok(await page.locator('.leaf-tile').evaluateAll(async all=>{await Promise.all(all.map(n=>n.querySelector('img').decode()));return all.length===14&&all.every(n=>n.scrollWidth<=n.clientWidth+1&&parseFloat(getComputedStyle(n).fontSize)>=12)}));
  await page.locator('.overlay [data-x]').click();
 }
 await page.evaluate(()=>go({v:'knowledge',id:'coco-blaetter'}));await page.locator('[data-leaf-check]').click();assert.equal(await page.locator('.overlay .shead b').innerText(),'Blätter prüfen');
}));

/* Dichtere Zeltkarten: alles bleibt sichtbar, jede Angabe steht nur einmal */
const denseTent=async page=>page.evaluate(async plan=>{
 const phases={flower:addDays(ymd(),-22)};
 await putFormItems([plan,{...get('a'),name:'Blühzelt 1',planId:'mp',planPct:70,size:'120x240x200',medium:'Coco',schedule:'12/12',lightOn:'17:00',lightOff:'05:00',lamps:[{id:'l',name:'LED',maxWatt:720,dimmable:true,percent:100,enabled:true}]},
  {...get('plant'),name:'White Berry 1',strain:'White Berry',breeder:'',phases},{id:'p2',type:'plant',name:'Nummer 2',strain:'Black Cherry Punch',breeder:'Haus <b>',envId:'a',phases},
  {id:'cl',type:'log',envId:'a',date:addDays(ymd(),-2)+'T18:00',acts:['env'],plantIds:[],env:{temp:25,rh:49},photos:[]},
  {id:'fd',type:'log',envId:'a',date:addDays(ymd(),-4)+'T18:00',acts:['water','feed'],plantIds:['plant','p2'],nutrients:[{name:'Grow Mix',dose:40,unit:'%'}],water:{ec:1200,ph:5.8,rec:4400},photos:[]},
  {id:'fi',type:'log',envId:'a',date:addDays(ymd(),-1)+'T18:00',acts:['inspect'],plantIds:['plant','p2'],finding:{result:'sure',pests:['fungusGnats'],checked:['plant','p2']},photos:[]}]);
},mixPlan());
test('Tent 1.9: the overview card keeps every fact visible and names it once',()=>isolated(async page=>{
 await denseTent(page);await page.evaluate(()=>go({v:'today'}));
 const card=page.locator('.ecard').first(),text=(await card.innerText()).replace(/\s+/g,' ');
 for(const part of [/2× Blüte · T23\/60/,/12\/12 · 17:00–05:00 · ~720 W/,/Ziel ca\. \d+\. \S+/,/25 °C/,/49 %/,/kPa/,/vor 2 Tagen · Licht an/,/Spülen nötig: Drain-EC 4\.400 µS/,/Befund: Trauermücken/,/70 % EC [\d.–]+ µS · pH 5,8/])assert.match(text,part);
 assert.equal(text.match(/Blüte · T/g).length,1);assert.equal(text.match(/Ziel ca\./g).length,1);
 assert.equal(await card.locator('.lamp-summary,details').count(),0,'Nichts ist hinter Antippen versteckt');
 assert.deepEqual(await card.locator('.eqa button').evaluateAll(all=>all.map(b=>b.textContent.trim())),['Düngen','Klima','Foto']);
 /* Lichtzustand am Symbol und für Screenreader */
 await page.evaluate(async()=>{await put({...get('a'),lightOn:'00:00',lightOff:'23:59'});render()});assert.equal(await card.locator('.tent-light [data-symbol=lightOn]').count(),1);assert.match(await card.locator('.tent-light').innerText(),/Licht an/);
 await page.evaluate(async()=>{const [h,m]=nowTime().split(':').map(Number),at=d=>{const t=(h*60+m+d+1440)%1440;return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};await put({...get('a'),lightOn:at(60),lightOff:at(-60)});render()});assert.equal(await card.locator('.tent-light [data-symbol=lightOff]').count(),1);assert.match(await card.locator('.tent-light').innerText(),/Licht aus/);
 /* Gemessene Watt sind keine Schätzung, unbekannte Dimmung wird nicht erfunden */
 await page.evaluate(async()=>{await put({...get('a'),lamps:[{id:'l',name:'LED',maxWatt:720,dimmable:true,percent:100,enabled:true,measuredWatt:698}]});render()});assert.match(await card.locator('.tent-light').innerText(),/· 698 W/);
 await page.evaluate(async()=>{await put({...get('a'),lamps:[{id:'l',name:'LED',maxWatt:720,dimmable:true,percent:null,enabled:true}]});render()});assert.match(await card.locator('.tent-light').innerText(),/Leistung offen/);
}));
test('Tent 1.9: several flower goals and mixed phases get one line each',()=>isolated(async page=>{
 await denseTent(page);await page.evaluate(async()=>{await putFormItems([{...get('p2'),flowerDays:63},{id:'p3',type:'plant',name:'Mutter',strain:'',envId:'a',phases:{veg:addDays(ymd(),-30)}}]);go({v:'today'})});
 const groups=async root=>(await root.locator('.tent-group').allInnerTexts()).map(text=>text.replace(/\s+/g,' ').trim());
 const card=await groups(page.locator('.ecard').first());assert.equal(card.length,3);assert.match(card[0],/^1× Wachstum · T31$/);assert.match(card[1],/^1× Blüte · T23\/60 Ziel ca\./);assert.match(card[2],/^1× Blüte · T23\/63 Ziel ca\./);
 await page.evaluate(()=>go({v:'env',id:'a',tab:'plants'}));assert.deepEqual(await groups(page.locator('.tent-surface')),card);
 assert.match(await page.locator('.pcard').filter({hasText:'Mutter'}).locator('.pmeta').innerText(),/Sorte unbekannt\s+Wachstum · Tag 31/);
 await page.evaluate(async()=>{await putFormItems([{...get('plant'),phases:{flower:addDays(ymd(),-80)}},{...get('p2'),archived:true},{...get('p3'),archived:true}]);go({v:'today'})});
 assert.match(await page.locator('.ecard .tent-goal').first().innerText(),/· erreicht$/);
}));
test('Tent 1.9: the open tent has one action grid, one plan block and compact plants',()=>isolated(async page=>{
 await denseTent(page);await page.evaluate(()=>go({v:'env',id:'a',tab:'plants'}));
 assert.deepEqual(await page.locator('.tent-actions button').evaluateAll(all=>all.map(b=>b.dataset.action)),['feed','flush','pest','prune','climate','photo','reminder','action']);
 assert.equal(await page.locator('.qa4').count(),0);assert.equal(await page.locator('.tent-group').count(),0,'Blütetag und Ziel stehen im Seitenkopf');
 assert.match(await page.locator('.header-facts').innerText(),/T23\/60[\s\S]*ca\./);
 for(const [action,title] of [['prune',/Eintrag/],['climate',/Klima/],['reminder',/Erinnerung/]]){await page.locator(`.tent-actions [data-action=${action}]`).click();assert.match(await page.locator('.overlay .shead').innerText(),title);await page.locator('.overlay [data-x]').click();}
 const plants=await page.locator('.pcard').evaluateAll(all=>all.map(n=>n.querySelector('.pmeta').innerText.replace(/\s+/g,' ')));
 assert.match(plants[0]+plants[1],/Black Cherry Punch · Haus <b>/);assert.doesNotMatch(plants.join(' '),/White Berry/);for(const text of plants)assert.match(text,/Tag 23 · Alter 23 T Gedüngt vor 4 T/);
 const strength=page.locator('.plan-strength');await strength.getByRole('button',{name:'Stärke erhöhen'}).click();assert.match(await strength.innerText(),/75 %/);
 await page.locator('[data-water-ec]').fill('400');await page.locator('[data-water-ec]').press('Tab');assert.equal(await page.evaluate(()=>get('tap-water').ec),400);
 await page.evaluate(async()=>{await putFormItems(['plant','p2'].map(id=>({...get(id),archived:true})));render()});
 assert.deepEqual(await page.locator('.tent-actions button').evaluateAll(all=>all.map(b=>b.dataset.action)),['climate','photo','reminder','action']);
}));
test('Garden plant cards keep long names and watering readable on mobile',()=>isolated(async page=>{
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{
  await putFormItems([{...get('plant'),name:'Black Cherry Punch 1',strain:'Black Cherry Punch'},{...get('log'),acts:['water'],water:{amount:1}}]);
  go({v:'garden',gt:'plants'});
 });
 const card=page.locator('.prow').first(), layout=await card.evaluate(el=>{
  const name=el.querySelector('.pn'), details=el.querySelector('.grow1'), water=el.querySelector('.plant-water-stamp');
  return {name:name.textContent,width:name.clientWidth,height:el.clientHeight,separate:water.offsetTop>=details.offsetTop+details.offsetHeight};
 });
 assert.equal(layout.name,'Black Cherry Punch 1');
 assert.ok(layout.width>=105 && layout.height<150 && layout.separate,JSON.stringify(layout));
 await card.click();assert.equal(await page.evaluate(()=>R.id),'plant');
}));
test('Tent 3D: dashboard keeps climate width and opens a separate view for the selected tent', () => isolated(async page => {
  await denseTent(page);
  await page.evaluate(async () => {
    await putFormItems([{...get('dry'), size: '80x80x180'}, {
      id: 'dry-a', type: 'plant', name: 'Zum Trocknen', envId: 'dry', phases: {drying: addDays(ymd(), -1)},
    }]);
    // Verify navigation and layout independently of the test runner's GPU.
    PotScene.load = () => Promise.reject(new Error('WebGL unavailable'));
    go({v:'today'});
  });
  const button = id => page.locator(`[data-tent-view="${id}"]`);
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:900});
    assert.equal(await page.locator('.egrid .ecard canvas').count(),0);
    assert.equal(await page.locator('.ecard [data-tent-view]').count(),0);
    const metrics = await page.locator('.ecard .climate-grid').first().evaluate(grid => {
      const area = grid.closest('.tent-info'), card = area.closest('.ecard');
      return {usable:grid.clientWidth/card.clientWidth, over:grid.scrollWidth-grid.clientWidth};
    });
    assert.ok(metrics.usable > .82 && metrics.over === 0);
    await page.evaluate(()=>openSimPart('overview','a'));
    await button('a').click();
    assert.equal(await page.locator('header h1').innerText(),'Blühzelt 1');
    const stage = await page.locator('.tent-view-stage').boundingBox();
    assert.ok(stage.height >= 540 && stage.width > width * .74);
    assert.deepEqual(await page.evaluate(() => [R.v,R.id]),['tent3d','a']);
    await page.getByRole('button',{name:'Zur Simulation'}).click();
    assert.deepEqual(await page.evaluate(() => [R.v,R.id]),['simulation','a']);
    await page.evaluate(() => {back();back()});
    assert.ok(await button('a').evaluate(node => document.activeElement === node));
    await page.evaluate(()=>go({v:'today'}));
  }
  assert.equal(await page.evaluate(() => tentPreviewModel(get('dry'),true).drying),1);
  await page.evaluate(async () => {await put({...get('b'),size:''});openSimPart('overview','b')});
  await button('b').click();
  assert.match(await page.locator('.tent-view').innerText(),/Zeltmaße fehlen|fehlen die Zeltmaße/);
  await page.getByRole('button',{name:'Zelt bearbeiten'}).click();
  assert.ok(await page.locator('.overlay').isVisible());
}));

test('Tent 1.9: cards and tent fit every width in both themes',()=>isolated(async page=>{
 await denseTent(page);await page.evaluate(async()=>{await putFormItems([{...get('b'),name:'Blühzelt hinten links',colorTone:'indigo'},{id:'dp',type:'plant',name:'Trocknend',envId:'dry',phases:{flower:addDays(ymd(),-60),drying:addDays(ymd(),-4)}}])});
 for(const theme of ['light','dark'])for(const width of [320,360,375,390,665,900,1280]){
  await page.setViewportSize({width,height:844});
  for(const route of [{v:'today'},{v:'garden',gt:'envs'},{v:'env',id:'a',tab:'plants'},{v:'env',id:'dry',tab:'plants'}]){
   await page.evaluate(({theme,route})=>{setTheme(theme);go(route)},{theme,route});const name=[theme,width,route.v,route.id].join(' ');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
   const boxes=await page.locator('.tent-surface,.pcard').evaluateAll(all=>all.flatMap(card=>[card,...card.querySelectorAll('button:not(.ehead),.tent-row>*,.tent-line,.plan-fields>*')]).map(n=>({text:n.textContent.trim().slice(0,25),over:n.scrollWidth-n.clientWidth,button:n.matches('button'),height:n.getBoundingClientRect().height,inline:getComputedStyle(n).display==='inline'})));
   assert.deepEqual(boxes.filter(b=>!b.inline&&b.over>1||b.button&&b.height<43.5),[],name);
   assert.ok(await page.locator('.tent-actions button,.tent-surface>.eqa button,.tent-line,.tent-phase,.tent-goal,.tent-light,.climate-stamp,.pmeta').evaluateAll(all=>all.every(n=>parseFloat(getComputedStyle(n).fontSize)>=12)),name);
  }
 }
}));

test('Colors 1.9.1: every action keeps its color in both themes',()=>isolated(async page=>{
 await page.evaluate(async()=>{await clearLocal();await putFormItems([{id:'a',type:'env',name:'Zelt',kind:'grow',colorTone:'teal'},{id:'p',type:'plant',name:'Blühend',envId:'a',phases:{flower:addDays(ymd(),-50)}},
  {id:'l',type:'log',date:ymd()+'T08:00',envId:'a',plantIds:['p'],acts:['water','feed','pest','prune','transplant']},{id:'t',type:'task',title:'Kontrolle',due:ymd(),envId:'a',act:'inspect',done:false}])});
 const contrast=()=>page.evaluate(()=>{
  const cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true}),rgb=c=>{cv.clearRect(0,0,1,1);cv.fillStyle=c;cv.fillRect(0,0,1,1);return [...cv.getImageData(0,0,1,1).data]};
  const lum=c=>{const v=c.map(x=>(x/=255)<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]},ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};
  const solid=n=>{for(;n;n=n.parentElement){const c=rgb(getComputedStyle(n).backgroundColor);if(c[3]===255)return c.slice(0,3)}return rgb(getComputedStyle(document.body).backgroundColor).slice(0,3)},css=(n,k)=>rgb(getComputedStyle(n)[k]).slice(0,3);
  return {dots:$$('.wkd .dots i').map(n=>ratio(css(n,'backgroundColor'),solid(n.parentElement))),checks:$$('.dchk:not(.open)').map(n=>ratio(css(n,'color'),css(n,'backgroundColor'))),
   tabs:$$('.tabs .tab').map(n=>({key:n.dataset.tab,role:n.dataset.color,text:ratio(css(n,'color'),solid(n)),edge:getComputedStyle(n).borderColor})),
   buttons:$$('.btn[data-color]:not(.primary)').map(n=>({role:n.dataset.color,text:ratio(css(n,'color'),solid(n)),edge:getComputedStyle(n).borderColor}))}});
 const roles={};
 for(const theme of ['light','dark']){
  await page.evaluate(theme=>{setTheme(theme);go({v:'env',id:'a',tab:'plants'})},theme);await page.waitForTimeout(250);
  const tent=await contrast();assert.ok(tent.dots.length>=4&&tent.dots.every(x=>x>=3),theme+' dots '+tent.dots);assert.ok(tent.checks.length&&tent.checks.every(x=>x>=4.5),theme+' checks '+tent.checks);
  assert.ok(tent.tabs.every(x=>x.text>=4.5),theme+JSON.stringify(tent.tabs));roles[theme]=tent.tabs.map(x=>x.key+':'+x.role);
  const same=new Map();for(const x of [...tent.tabs.slice(1),...tent.buttons]){if(same.has(x.role))assert.equal(x.edge,same.get(x.role),theme+' '+x.role);same.set(x.role,x.edge)}
  assert.ok(new Set(same.values()).size===same.size);
  await page.evaluate(()=>go({v:'plant',id:'p'}));await page.waitForTimeout(250);
  const harvest=page.locator('button[data-color=harvest]').filter({hasText:'Ernten'}).first();assert.equal(await harvest.evaluate(n=>n.classList.contains('primary')),false);
  assert.equal(await harvest.evaluate(n=>getComputedStyle(n).color),theme==='light'?'rgb(120, 96, 33)':'rgb(230, 210, 148)');
  assert.ok((await contrast()).buttons.every(x=>x.text>=4.5));
  await page.evaluate(theme=>{document.body.insertAdjacentHTML('beforeend','<span class="st ok" id="okprobe">ok</span>')},theme);
  if(theme==='light')assert.equal(await page.locator('#okprobe').evaluate(n=>getComputedStyle(n).color),'rgb(36, 110, 55)');await page.evaluate(()=>$('#okprobe').remove());
 }
 assert.deepEqual(roles.light,roles.dark);
}));
test('Product symbols 1.9.1: measuring, humidifier, lamp and pots use existing pictures',()=>isolated(async page=>{
 const names=['EC-Kalibrierlösung 1413 µS/cm','pH-Kalibrierpulver','sera GH-Test','Raumbefeuchter 5L','Entfeuchter','Lampenaufhängung Höhenverstellbar','Stofftöpfe 11 L','Topfen'];
 assert.deepEqual(await page.evaluate(names=>names.map(n=>productSymbolKey(n)),names),['meter','meter','meter','hum','note','growLight','transplant','note']);
 assert.ok(await page.evaluate(()=>Object.keys(PRODUCT_SYMBOLS).every(key=>PICSART_ICONS[key])));
 assert.equal(await page.evaluate(()=>knowledgeEntries().find(x=>x.id==='blatt-mikroskop').icon),'microscope');
}));

test('New symbols 1.9.2: products and pests pick their own picture, chosen ones stay',()=>isolated(async page=>{
 const expected={'Peters Professional Blossom Booster':'fertilizerPowder','Athena Pro Core':'fertilizerPowder','Flüssigdünger':'feed',Bittersalz:'mineralSalt','Betta Roots':'rootBooster','Eezy Plugs Anzuchtblöcke':'plug','500 ml Spritze mit Schlauch':'syringe',
  'Flache Wanne':'tray',Abtropfwanne:'tray','Phytoseiulus persimilis':'beneficial','Steinernema feltiae':'beneficial','Neudorff Spruzit Schädlingsfrei':'pestSpruzit','Peters Bloom':'fertilizerPowder',Petersilie:'note'};
 assert.deepEqual(await page.evaluate(names=>Object.fromEntries(names.map(n=>[n,productSymbolKey(n)])),Object.keys(expected)),expected);
 assert.equal(await page.evaluate(()=>productSymbolKey({name:'Abtropfwanne',iconKey:'tools'})),'tools');
 assert.deepEqual(await page.evaluate(()=>['Spruzit Konzentrat','Phytoseiulus persimilis','Unbekannt'].map(pestSymbolKey)),['pestSpruzit','beneficial','defense']);
 assert.ok(await page.evaluate(()=>Object.keys(PRODUCT_SYMBOLS).every(key=>PICSART_ICONS[key])));
}));

async function pourFixture(page){await page.evaluate(()=>putFormItems([{id:'bz',type:'env',kind:'grow',name:'Blüte',size:'120x240x200',medium:'Coco'},...Array.from({length:12},(_,i)=>({id:'k'+i,type:'plant',name:'K'+i,envId:'bz',pot:'11L',phases:{flower:addDays(ymd(),-30)}}))]))}
test('Amount 2.10: per plant and total follow each other and the chosen plants',()=>isolated(async page=>{
 await pourFixture(page);const each=page.locator('.overlay [name=w_amount]'),total=page.locator('.overlay [name=w_total]'),last=page.locator('.overlay [data-pour-last]'),label=()=>page.locator('.overlay [data-pour-total] span').textContent();
 const open=act=>page.evaluate(act=>act==='flush'?startFlush({envId:'bz'}):editLog({envId:'bz',acts:['feed']}),act),newest=()=>page.evaluate(()=>{const l=all('log').filter(l=>l.envId==='bz').sort((a,b)=>b.updated-a.updated)[0];return{id:l.id,amount:l.water.amount,n:l.plantIds.length,label:logLabel(l),flush:isFlush(l)}});
 await open('feed');assert.equal(await label(),'Liter für alle 12');assert.equal(await last.isVisible(),false,'Ohne frühere Menge kein Vorschlag');
 await total.fill('35');assert.equal(await each.inputValue(),'2.917');
 await page.locator('.overlay [data-plants-open]').click();await page.locator('.overlay [data-pid=k0]').click();await page.locator('.overlay [data-pid=k1]').click();
 assert.equal(await label(),'Liter für alle 10');assert.deepEqual([await each.inputValue(),await total.inputValue()],['3.5','35'],'Die getippte Gesamtmenge bleibt');
 await each.fill('3');assert.equal(await total.inputValue(),'30');await page.locator('.overlay [data-pid=k0]').click();assert.deepEqual([await each.inputValue(),await total.inputValue()],['3','33'],'Die getippte Menge je Pflanze bleibt');
 await each.fill('');assert.equal(await total.inputValue(),'');await total.fill('35');await page.locator('.overlay [data-pid=k1]').click();await saveSheet(page);
 const first=await newest();assert.equal(first.amount,2.917);assert.match(first.label,/ · 2,92 L je Pflanze, 35 L gesamt$/);
 await page.evaluate(id=>editLog(get(id)),first.id);assert.deepEqual([await each.inputValue(),await total.inputValue()],['2.917','35']);assert.equal(await last.isVisible(),false);await each.fill('-1');await page.locator('.overlay [data-s]').click();assert.match(await page.locator('.toast').innerText(),/Gießmenge muss bei 0 oder höher liegen/);await page.locator('.overlay [data-x]').click();
 await open('flush');assert.equal(await last.isVisible(),false,'Spülen schlägt keine Düngemenge vor');await each.fill('22');await saveSheet(page);const flush=await newest();assert.equal(flush.flush,true);assert.equal(flush.label,'Spülen · 22 L je Pflanze, 264 L gesamt');
 await open('feed');assert.equal(await each.inputValue(),'');assert.equal(await last.textContent(),'Wie zuletzt: 2,92 L je Pflanze');
 await page.locator('.overlay [data-act=flush]').click();assert.equal(await last.textContent(),'Wie zuletzt: 22 L je Pflanze');await page.locator('.overlay [data-act=feed]').click();
 await last.click();assert.equal(await each.inputValue(),'2.917');assert.equal(await last.isVisible(),false);await page.locator('.overlay [data-env=a]').click();assert.equal(await page.locator('.overlay [data-pour-total]').isVisible(),false,'Bei einer Pflanze reicht ein Feld');await saveSheet(page);
 assert.match(await page.evaluate(()=>logLabel(all('log').find(l=>l.envId==='a'&&isFeed(l)))),/ · 2,92 L$/);
}));
test('Amount 2.10: old watering entries keep their amount',()=>isolated(async page=>{
 await page.evaluate(async()=>{await put({id:'alt',type:'log',envId:'a',plantIds:['plant'],date:nowLocal(),acts:['water'],water:{amount:1.5},photos:[]});editLog(get('alt'))});
 const amount=page.locator('.overlay [name=w_amount]');assert.equal(await amount.count(),1);assert.ok(await amount.isVisible());assert.equal(await amount.inputValue(),'1.5');await amount.fill('2');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>[get('alt').water,get('alt').acts,logLabel(get('alt'))]),[{amount:2},['water'],'Wasser · 2 L']);
}));
test('Amount 2.10: history, rhythm article and AI text use the entered amounts',()=>isolated(async page=>{
 await pourFixture(page);const plain=async locator=>(await locator.innerText()).replace(/\s+/g,' ').trim(),summary=page.locator('[data-pour-summary]');
 const open=(v,id)=>page.evaluate(({v,id})=>{R.chartArea='feed';go({v,id,tab:'charts'});setChartArea('feed');setChartMetric('amount')},{v,id});
 await open('env','bz');assert.match(await plain(summary),/^In diesem Zeitraum wurde nicht gegossen\.$/);
 const ids=Array.from({length:12},(_,i)=>'k'+i);
 await page.evaluate(ids=>{const log=(id,ago,plantIds,amount,mixName)=>({id,type:'log',envId:'bz',plantIds,date:addDays(ymd(),-ago)+'T00:0'+(id.length%9),acts:['water','feed'],water:{ec:1200,...(amount!=null?{amount}:{})},nutrients:[],photos:[],...(mixName?{mixName}:{})});
  return putFormItems([log('g6',6,ids,null)])},ids);
 await open('env','bz');assert.match(await plain(summary),/^Bei einer Gabe fehlt die Gießmenge\. Trag sie beim Düngen/);
 await page.evaluate(ids=>{const log=(id,ago,plantIds,amount,mixName)=>({id,type:'log',envId:'bz',plantIds,date:addDays(ymd(),-ago)+'T00:01',acts:['water','feed'],water:{ec:1200,amount},nutrients:[],photos:[],...(mixName?{mixName}:{})});
  return putFormItems([log('g3',3,ids,3),log('g0a',0,ids.slice(0,6),2),log('g0b',0,ids.slice(6),4),log('sp',0,ids.slice(0,2),20,FLUSH_NAME)])},ids);
 await open('env','bz');assert.match(await plain(summary),/^Gaben Ø je Pflanze Zusammen Düngen 3 3 L 72 L Spülen 1 20 L 40 L Bei einer Gabe fehlt die Gießmenge\.$/);
 assert.equal(await page.locator('.chart-main h3').innerText(),'Gießmenge (L je Pflanze)');assert.deepEqual(await page.evaluate(()=>_cd[0].sets.map(s=>[s.label,s.data.map(p=>p.y)])),[['Düngen',[3,2,4]],['Spülen',[20]]]);
 await open('plant','k0');assert.match(await plain(summary),/Düngen 2 2,5 L 5 L Spülen 1 20 L 20 L/,'An der Pflanze zählt nur ihr Anteil');
 await page.evaluate(()=>go({v:'knowledge',id:'coco-rhythmus'}));const given=page.locator('[data-coco-given]');
 assert.match(await plain(given),/im Schnitt 3 L je Topf, zusammen etwa 36 L\. Gerechnet wären es für 3 Tage 42–63 L\. Du gibst weniger\. Läuft unten trotzdem etwas ab, passt deine Menge\.$/);
 for(const [amount,text]of [[4,/Das passt zusammen\.$/],[7,/Du gibst mehr\. Läuft unten viel ab, reicht weniger\.$/]]){await page.evaluate(amount=>putFormItems(['g3','g0a','g0b'].map(id=>({...get(id),water:{...get(id).water,amount}}))),amount);await page.evaluate(()=>render());assert.match(await plain(given),text)}
 const ai=await page.evaluate(()=>[aiFeedText(get('bz'),logsOfEnv('bz')).join(' '),aiRhythmText(get('bz'))]);assert.match(ai[0],/EC, pH und Gießmenge, neueste zuerst: .*7 L je Pflanze und 42 L gesamt, EC 1\.200/);assert.match(ai[1],/Gegossen wurden im Schnitt 84 L für alle Töpfe, gerechnet wären 42–63 L bei diesem Abstand$/);
}));

/* Zwölf Töpfe mit 11 L, alle zwei Tage gedüngt. rec: Runoff EC je Gabe, die neueste zuerst. */
const potTent = (page, rec) => page.evaluate(async rec => {
  PotScene.draw = () => {}; /* Der Zeichner braucht ohne Grafikkarte die ganze Rechenzeit */
  const day = n => addDays(ymd(), -n), ids = Array.from({length: 12}, (_, i) => 'pot' + i);
  await put({id: 'pots', type: 'env', kind: 'grow', name: 'Topfzelt', schedule: '12/12', lightOn: '08:00', lightOff: '20:00', size: '120x240x200', medium: 'Coco', order: -1, equipment: [{id: 'c', type: 'circ', name: 'Umluft'}]});
  for (const id of ids) await put({id, type: 'plant', name: 'Topf ' + id.slice(3), envId: 'pots', pot: '11 L', phases: {veg: day(45), flower: day(24)}, created: nowLocal()});
  for (const [i, value] of rec.entries()) await put({id: 'feed' + i, type: 'log', envId: 'pots', plantIds: ids, date: day(i * 2 + 1) + 'T10:00', acts: ['water', 'feed'], water: {ec: 1800, ecin: 500, rph: 6, rec: value}, nutrients: [], photos: []});
}, rec);
const potDone = page => page.waitForFunction(() => potPage.run?.complete, null, {timeout: 60000});

test('Simulation measurement plan saves runoff for a single plant and the model reads it', () => isolated(async page => {
  await potTent(page, [1700]);
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(() => go({v:'simulation',id:'pots',sim:'measure'}));
  await page.locator('[data-sim-measure-plant]').selectOption('pot1');
  await page.getByRole('button',{name:'Gabe und Drain eintragen',exact:true}).click();
  const box=page.locator('.overlay');
  for(const [field,value] of [['amount','2'],['runoff','0.4'],['ec','1350'],['rec','1750']])
    await box.locator(`[name=w_${field}]`).fill(value);
  await saveSheet(page);
  assert.deepEqual(await page.evaluate(() => ({
    measured:potData(get('pots'),'pot1').runoffShare,
    other:potData(get('pots'),'pot0').runoffShare
  })),{measured:.2,other:null});
  await page.getByRole('button',{name:'Zeltklima eintragen',exact:true}).click();
  assert.ok(await box.locator('[data-sec=env]').isVisible());
  await box.locator('[data-x]').click();
  await page.getByRole('button',{name:'Raumklima eintragen',exact:true}).click();
  assert.ok(await box.locator('[name=temp]').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}));
test('Simulation inputs connect saved reflection and measured exhaust to the models', () => isolated(async page => {
  page.setDefaultTimeout(25000);
  await airTent(page);
  await page.evaluate(() => { LightScene.mount = () => false; });
  await page.evaluate(() => editTentPlan('air'));
  await page.locator('.overlay [data-plan-reflectance]').fill('0');
  await saveSheet(page);
  const light = await page.evaluate(() => {
    const data=lightData(get('air')), tent=lightTent(data);
    return {wall:tent.wall, entered:LightModel.pots(tent).mean, usual:LightModel.pots({...tent,wall:.75}).mean};
  });
  assert.equal(light.wall,0); assert.ok(light.entered < light.usual);
  await page.evaluate(() => editAirPlan('air'));
  await page.locator('.overlay [name=measuredFlow]').fill('140');
  await saveSheet(page);
  const result = await page.evaluate(() => {
    const {tent, setup}=airData(get('air')), shape=AirTent.shape(tent);
    const state=AirTent.start(tent,shape,{T:tent.day.T,m:AirModel.vapor(tent.day.T,tent.day.rh)});
    const fitJob=AirTent.fitDay(tent,shape,setup,state);
    let next=fitJob.next(); while(!next.done) next=fitJob.next();
    return {saved:setup.exhaust.measuredFlow, fitted:next.value.flow, preview:AirTent.config(tent,shape,setup,next.value,{light:true,exhaust:.5}).flow};
  });
  assert.deepEqual(result,{saved:140,fitted:140,preview:70});
}));
test('Simulation 2.1: water and salt add up, and more run-off keeps the pot less salty', async () => {
  const model = vm.runInNewContext(fs.readFileSync(path.join(root, 'pot3d-model.js'), 'utf8') + ';PotModel');
  const run = share => {
    const S = model.create({liters: 11, roots: new Float64Array(model.N).fill(1), start: 1.3, tap: .5});
    for (let day = 0; day < 12; day++) {
      if (day % 2 === 0) model.pour(S, Math.max(0, S.full - model.water(S)) / (1 - share) + 100, 1.3, .5);
      while (S.t < (day + 1) * 24 - 1e-6) model.step(S, (day + 1) * 24 - S.t, {plant: 50, surface: .001});
    }
    const {water, salt} = model.balance(S); assert.ok(Math.abs(water) < .01, `Wasserbilanz ${water}`); assert.ok(Math.abs(salt) < 1e-6, `Salzbilanz ${salt}`);
    return model.bottomEc(S);
  };
  assert.ok(run(.25) < run(.02), 'Mehr Ablauf, weniger Salz');
});
test('Simulation 2.1: rising readings warn at the tent, the line opens the page and nothing is saved', () => isolated(async page => {
  await potTent(page, Array.from({length: 14}, (_, i) => 3000 - i * 110));
  await page.evaluate(() => { localStorage.removeItem('gwj.potWarn'); go({v: 'today'}); });
  const line = page.locator('.ecard [data-pot-line=pots]'); assert.equal(await line.locator('button').innerText(), 'Simulation\n›');
  await line.getByText(/^Übersalzung/).waitFor({timeout: 60000}); assert.match(await line.innerText(), /^Übersalzung in etwa \d+ Tagen/);
  assert.match(await page.evaluate(() => aiTentText(get('pots'), all('log'), gpwMemo()).join('\n')), /Simulation der App: Übersalzung in etwa/);
  const before = await page.evaluate(() => mem.items.size);
  await line.locator('button').click(); assert.equal(await page.evaluate(() => R.v), 'simulation'); await potDone(page);
  assert.match(await page.locator('.pot-ahead h2').innerText(), /^Übersalzung /); assert.match(await page.locator('.pot-ahead').innerText(), /Mein Rat:/);
  assert.match(await page.locator('[data-pot-snapshot]').innerText(), /Zuletzt gemessen[\s\S]*Heute berechnet/);
  assert.equal(await page.locator('[data-pot-stage] canvas').count(), 1, 'WebGL wird direkt in der kombinierten Topfansicht sichtbar');
  const chart = page.locator('[data-pot-chart]');
  const scales = await chart.locator('.grid').evaluateAll(lines => lines.map(line => line.getAttribute('y1')));
  await page.locator('[data-pot-way=flush]').click();
  assert.equal(await chart.locator('path.other').count(), 1);
  assert.deepEqual(await chart.locator('.grid').evaluateAll(lines => lines.map(line => line.getAttribute('y1'))), scales);
  await page.locator('[data-pot-remind]').click();
  assert.equal(await page.locator('.overlay [name=title]').inputValue(), 'Spülen statt düngen');
  assert.equal(await page.evaluate(() => mem.items.size), before, 'Ohne Sichern wird nichts gespeichert');
}));
test('Simulation 2.1: calm readings stay quiet, own values and missing data are explained', () => isolated(async page => {
  await potTent(page, Array(14).fill(1950));
  await page.evaluate(() => { localStorage.removeItem('gwj.potWarn'); openSimulation('pots'); }); await potDone(page);
  assert.match(await page.locator('.pot-ahead').getAttribute('data-state'), /ok|warn/); assert.match(await page.locator('.pot-lock').innerText(), /Nährstoff-Sperren: niedrig/);
  await page.locator('.pot-own summary').click(); await page.locator('[data-pot-own] [data-by="50"]').click();
  await page.waitForFunction(() => /^Ergebnis/.test(document.querySelector('[data-pot-result]').textContent), null, {timeout: 30000}); assert.equal(await page.evaluate(() => potPage.pick), 'own');
  await page.evaluate(() => go({v: 'today'})); assert.match(await page.locator('.ecard [data-pot-line=pots]').innerText(), /^Simulation/);
  await page.evaluate(async () => { for (const plant of plantsIn('pots')) await put({...plant, pot: ''}); openSimulation('pots'); });
  assert.match(await page.locator('.pot-empty').innerText(), /Topfgröße fehlt/);
}));
test('Simulation 2.10: entered amounts per plant count in the pot, missing ones are calculated', () => isolated(async page => {
  await potTent(page, Array(8).fill(1950));
  const run = amount => page.evaluate(async amount => {
    await putFormItems(all('log').filter(log => isFeed(log)).map(log => { const {amount: _, ...water} = log.water; return {...log, water: amount ? {...water, amount} : water}; }));
    const data = potData(get('pots')), first = data.events[0], S = potStart(data, potShare()), steps = potRun(data, S, {to: first.t + 4, events: [{...first}], share: POT_RUNOFF}); let next; do next = steps.next(); while (!next.done);
    return {pour: data.pour, poured: data.poured, all: data.events.length, amount: next.value.drains[0].amount, thirst: data.thirst, key: potKey(data)};
  }, amount);
  const none = await run(0), four = await run(4), two = await run(2);
  assert.equal(none.poured, 0); assert.ok(Math.abs(none.pour - 3) < .3, 'Ohne Eintrag gilt die übliche Menge'); assert.ok(none.amount > 0);
  assert.deepEqual([four.pour, four.poured, four.amount], [4, four.all, 4], 'Eingetragen ist je Pflanze, nicht geteilt durch alle'); assert.equal(two.amount, 2);
  assert.ok(four.thirst > two.thirst); assert.notEqual(four.key, two.key, 'Neue Mengen lösen eine neue Rechnung aus');
  await page.evaluate(() => openSimulation('pots')); await potDone(page);
  assert.match(await page.locator('.pot-page').evaluate(element => element.textContent), /Gießmengebei \d+ von \d+ Gaben eingetragen/);
}));
test('Simulation: Warnungen und fehlende Messwerte bleiben dem richtigen Topf zugeordnet', () => isolated(async page => {
  await page.setViewportSize({width: 390, height: 844});
  await potTent(page, [1900]);
  await page.evaluate(async () => {
    const log = get('feed0');
    await put({...log, plantIds: ['pot0'], water: {...log.water, rec: 3900}});
    await put({...log, id: 'calm-pot', plantIds: ['pot1']});
    go({v: 'today'});
  });
  const button = page.locator('.ecard [data-pot-line=pots] button');
  assert.match(await button.innerText(), /1 Topf prüfen/);
  await button.click();
  const select = page.locator('[data-pot-plant]');
  assert.equal(await select.inputValue(), 'pot0');
  assert.deepEqual(await page.evaluate(() => ['pot0', 'pot1'].map(id => potData(get('pots'), id).flushNow)), [true, false]);
  await select.selectOption('pot2');
  assert.match(await page.locator('.pot-empty').innerText(), /Dünge-Eintrag/);
  await page.getByRole('button', {name: 'Düngen und Drain eintragen'}).click();
  assert.ok(await page.locator('.overlay').isVisible());
  await page.locator('.overlay [data-x]').click();
  await select.selectOption('pot1');
  await potDone(page);
  assert.match(await page.locator('[data-pot-snapshot]').innerText(), /1.900/);
  assert.ok(await page.locator('.pot-page').evaluate(element => element.scrollWidth <= element.clientWidth));
}));
test('Tent simulation follows actual occupancy and diary observations', () => isolated(async page => {
  await page.evaluate(async () => {
    LightScene.mount = () => false;
    const lamps = [{id:'lamp', name:'LED', maxWatt:200, enabled:true}];
    await put({...get('b'), name:'Blühzelt 2', size:'120x120x200', medium:'Coco', lamps, lightingBase:lamps});
    openSimPart('light', 'b');
  });
  assert.match(await page.locator('[data-sim-occupancy]').innerText(), /0 Pflanzen/);
  assert.equal(await page.locator('[data-tent-overview]').count(), 1);
  const updated = await page.evaluate(async () => {
    await put({...get('plant'), envId:'b'});
    await put({type:'log', id:'symptom', date:nowLocal(), envId:'b', plantIds:['plant'], acts:['problem'], leaf:{signs:['even']}});
    const env = get('b'), tent = lightTent(lightData(env));
    openSimPart('air', 'b');
    return tent.pots.map(p => [p.id, p.phase, p.state]);
  });
  assert.deepEqual(updated, [['plant', 'veg', 'yellow']]);
  assert.match(await page.locator('[data-sim-occupancy]').innerText(), /1 Pflanze.*Wachstum/);
  await page.evaluate(async () => {
    await put({type:'log', id:'healthy', date:nowLocal(), envId:'b', plantIds:['plant'], acts:['problem'], leaf:{check:'gone'}});
  });
  assert.equal(await page.evaluate(() => lightData(get('b')).layout[0].state), 'normal');
}));

test('Measurement plan saves reference coordinates and reserves control readings for validation', () => isolated(async page => {
  await airTent(page);
  await page.evaluate(() => openSimPart('measure', 'air'));
  const enter = async (name, role, x, leafTemp) => {
    await page.evaluate(() => editSimPoint('air'));
    const o = page.locator('.overlay');
    for (const [field, value] of Object.entries({name,x,y:80,z:25,temp:24,rh:56})) await o.locator(`[name=${field}]`).fill(String(value));
    if (leafTemp != null) await o.locator('[name=leafTemp]').fill(String(leafTemp));
    await o.locator('[name=role]').selectOption(role);
    await o.locator('[name=light]').selectOption('on');
    await saveSheet(page);
  };
  await enter('Referenz', 'reference', 60);
  await enter('Kontrolle', 'check', 80, 23);
  const control = await page.evaluate(() => logsOfEnv('air').find(log => log.env?.measurePoint?.name === 'Kontrolle'));
  assert.equal(control.env.leafTemp, 23);
  const keys = () => page.evaluate(() => {
    const {key, waysKey, leafKey} = airData(get('air'));
    return [key, waysKey, leafKey];
  });
  const before = await keys();
  await page.evaluate(id => editLog(get(id)), control.id);
  const leafField = page.locator('.overlay [name=leafTemp]');
  assert.equal(await leafField.inputValue(), '23');
  await leafField.fill('23.5');
  await saveSheet(page);
  assert.equal(await page.evaluate(id => get(id).env.leafTemp, control.id), 23.5);
  const after = await keys();
  assert.deepEqual(after.slice(0, 2), before.slice(0, 2), 'Blattmessung ändert den Klimaabgleich nicht');
  assert.notEqual(after[2], before[2], 'Geänderte Blattmessung aktualisiert den Vergleich');
  const model = await page.evaluate(() => {
    const {tent, checks} = airData(get('air'));
    return [tent.day.point, checks.on.map(row => [row.name, row.point])];
  });
  assert.deepEqual(model, [{x:-40,y:80,z:25}, [['Kontrolle',{x:-20,y:80,z:25}]]]);
  await airKnown(page);
  await page.evaluate(() => openSimPart('air', 'air'));
  const comparison = page.locator('[data-air-checks]');
  await comparison.locator('dd').first().waitFor({timeout:90000});
  const leaf = page.locator('[data-air-leaf]');
  assert.match(await leaf.innerText(), /Kontrolle[\s\S]*Gemessenes Blatt: 23,5 °C[\s\S]*Blatt-VPD aus der Messung:[\s\S]*kPa/);
  assert.match(await leaf.innerText(), /Modell am Messpunkt|keine Blattzelle/);
  assert.match(await comparison.innerText(), /Kontrolle[\s\S]*Gemessen 24(?:,0)? °C[\s\S]*Berechnet[\s\S]*Prozentpunkte/);
  await page.locator('[data-air-set=lamp][data-value="0"]').click();
  assert.equal(await leaf.getByText('Abgleich am Messpunkt').count(), 0, 'Der Vergleich gehört zum gemessenen Aufbau');
}));

test('Individual tent pots persist and determine plant geometry across simulations', () => isolated(async (page, context) => {
  await page.setViewportSize({width: 390, height: 844});
  await potTent(page, [1900]);
  const before = await page.evaluate(async () => {
    const env = get('pots'), lamps = [{id: 'led', name: 'LED', maxWatt: 250, enabled: true, dimmable: false}];
    await put({...env, lamps, lightingBase: lamps, tentPlan: {gap: 42, reflectance: 60}});
    const date = addDays(ymd(), -1) + 'T13:00';
    await put({type: 'log', id: 'my-climate', date, envId: env.id, env: {temp: 25, rh: 55}, acts: [], plantIds: []});
    await put({type: 'log', id: 'plant-height', date, envId: env.id, height: 57, acts: ['measure'], plantIds: ['pot1']});
    await put({type: 'log', id: 'group-height', date: addDays(ymd(), -1) + 'T14:00', envId: env.id, height: 99, acts: ['measure'], plantIds: ['pot1', 'pot2']});
    openSimPart('', env.id);
    return potData(get(env.id), 'pot0').layout;
  });
  assert.equal(before.find(p => p.id === 'pot1').height, 57);
  await page.locator('.sim-setup summary').click();await page.locator('.sim-setup').getByRole('button',{name:'Töpfe und Pflanzen',exact:true}).click();
  const sheet = page.locator('.overlay'), field = name => sheet.locator(`[data-plant-field=${name}]`);
  await sheet.locator('[data-plant-choice]').selectOption('pot0');
  const at = await sheet.locator('[data-plant-spot="0"]').boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2 + 23, at.y + at.height / 2 - 12, {steps: 3});
  await page.mouse.up();
  assert.match(await sheet.locator('[data-plant-summary]').innerText(), /Fester Platz/);
  assert.notEqual(await field('x').inputValue(), String(before[0].x + 120));
  const touch = await context.newCDPSession(page), body = sheet.locator('.sbody');
  const swipe = async (x, y, dx, dy) => {
    await touch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]});
    for (let step = 1; step <= 5; step++) {
      await touch.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: x + dx * step / 5, y: y + dy * step / 5}]});
    }
    await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  };
  const potCenter = async () => {
    const box = await sheet.locator('[data-plant-spot="0"]').boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const beforeScrollY = await field('z').inputValue(), pos = await potCenter();
  await swipe(...pos, 0, -180);
  await page.waitForFunction(() => document.querySelector('.overlay .sbody').scrollTop > 40);
  assert.equal(await field('z').inputValue(), beforeScrollY, 'Wischen auf dem Topf scrollt im Standardmodus');
  await body.evaluate(element => { element.scrollTop = 0; });
  const placeButton = sheet.locator('[data-plant-place]');
  await placeButton.tap();
  assert.equal(await placeButton.getAttribute('aria-pressed'), 'true');
  await swipe(...await potCenter(), 0, -180);
  await page.waitForFunction(() => document.querySelector('.overlay .sbody').scrollTop > 40);
  assert.equal(await field('z').inputValue(), beforeScrollY, 'Auch bei aktiver Platzwahl scrollt Wischen');
  assert.equal(await placeButton.getAttribute('aria-pressed'), 'true');
  await body.evaluate(element => { element.scrollTop = 0; });
  const previousX = await field('x').inputValue();
  const plan = sheet.getByRole('img', {name:'Topfpositionen von oben, Eingang unten'});
  await plan.scrollIntoViewIfNeeded();
  const target = await plan.locator('.tent').evaluate(rect => {
    const floor=rect.getBoundingClientRect(), svg=rect.ownerSVGElement.getBoundingClientRect();
    const x=Number(document.querySelector('[data-plant-field=x]').value);
    const fraction=x>Number(rect.getAttribute('width'))/ 2 ? .22 : .78;
    return {x:Math.round(floor.left-svg.left+floor.width*fraction),y:Math.round(floor.top-svg.top+floor.height/2)};
  });
  await plan.tap({position:target});
  await page.waitForFunction(()=>document.querySelector('[data-plant-place]').getAttribute('aria-pressed')==='false');
  assert.notEqual(await field('x').inputValue(), previousX, 'Ein Antippen setzt die neue Position');
  assert.equal(await placeButton.getAttribute('aria-pressed'), 'false', 'Die Platzwahl endet automatisch');
  await sheet.locator('[data-plant-form]').selectOption('rect');
  await field('w').fill('40'); await field('d').fill('26'); await field('h').fill('24'); await field('height').fill('68');
  await sheet.locator('[data-plant-state]').selectOption('pale');
  await sheet.locator('[data-plant-rotate]').click();
  assert.deepEqual([await field('w').inputValue(), await field('d').inputValue()], ['26', '40']);
  await field('x').fill('92'); await field('z').fill('74');
  await saveSheet(page);
  await page.reload(); await page.locator('.tabbar').waitFor();
  const result = await page.evaluate(() => {
    const env = get('pots'), data = potData(env, 'pot0'), other = potData(env, 'pot1'), light = lightTent(lightData(env)), {tent} = airData(env);
    const air = AirTent.shape(tent);
    const airState = AirTent.start(tent, air, {T: 25, m: 10});
    let obstruction = 0;
    AirModel.each(airState, (c, x, y, z) => { if (Math.abs(x + 28) < 6 && Math.abs(z + 14) < 6 && y < 20) obstruction |= airState.solid[c]; });
    return {shape: data.layout[0], samePlace: other.layout[0], light: light.pots[0], air: air.pots[0], obstruction, plan: env.tentPlan, log: get('plant-height').height};
  });
  assert.deepEqual(result.samePlace, result.shape);
  assert.deepEqual(result.air, result.light);
  assert.deepEqual(result.shape, result.light);
  assert.deepEqual([result.shape.x, result.shape.z, result.shape.w, result.shape.d, result.shape.H, result.shape.plantH, result.shape.state], [-28, -14, 26, 40, 24, 68, 'pale']);
  assert.equal(result.obstruction, 1);
  assert.deepEqual(result.plan, {gap: 42, reflectance: 60, plantPositions: {pot0: {x: -28, z: -14}}});
  assert.equal(result.log, 57);
  await page.evaluate(() => { openSimPart('pots', 'pots'); editTentPlants('pots', 'pot0'); });
  await sheet.locator('[data-plant-auto]').click();
  await sheet.locator('[data-x]').click();
  assert.deepEqual(await page.evaluate(() => get('pots').tentPlan.plantPositions), result.plan.plantPositions, 'Abbrechen verwirft den Entwurf');
  await page.evaluate(() => editTentPlants('pots', 'pot0'));
  await sheet.locator('[data-plant-auto]').click();
  await saveSheet(page);
  assert.equal(await page.evaluate(() => get('pots').tentPlan.plantPositions), undefined);
  assert.equal(await page.evaluate(() => get('pot0').simPlant.height), 68, 'Ein automatischer Platz behält die Pflanzendaten');
}, {hasTouch: true}));

test('Simulation 2.1.2: lamps, pots and entrance are placed in a plan, a single lamp hangs in the middle', () => isolated(async page => {
  await potTent(page, Array(14).fill(1950));
  const lamp = (id, maxWatt) => ({id, name: 'LED ' + maxWatt, maxWatt, dimmable: true, percent: 50, enabled: true, started: '', measuredWatt: null});
  await page.evaluate(async lamps => { await put({...get('pots'), lamps, lightingBase: lamps}); openSimulation('pots'); }, [lamp('one', 200), lamp('two', 300)]);
  const seen = () => page.evaluate(() => { const {lamps, door} = potData(get('pots')); return {lamps, door}; }), key = () => page.evaluate(() => potKey(potData(get('pots'))));
  const usual = await seen(), before = await key(); assert.equal(usual.lamps.length, 2); assert.ok(usual.lamps[0].x < 0 !== usual.lamps[1].x < 0 || usual.lamps[0].z < 0 !== usual.lamps[1].z < 0, 'Zwei Lampen hängen nebeneinander');
  await openScene(page);
  await page.locator('[data-pot-near="0"]').click();
  await page.locator('[data-pot-tent]').click(); const item = page.locator('[data-plan-item=one]'), from = await item.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2); await page.mouse.down(); await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2, {steps: 3}); await page.mouse.up();
  await page.getByLabel('Pflanzenbereich: Breite in cm').fill('70'); await page.getByLabel('Pflanzenbereich: Mitte ab linker Wand in cm').fill('0');
  await page.locator('[data-lamp-id=two] > summary').click(); await page.getByLabel('LED 300: Breite in cm').fill('60'); await page.getByLabel('LED 300: Tiefe in cm').fill('9999'); await page.getByLabel('Eingang: Breite in cm').fill('70'); await page.getByLabel('Eingang: Mitte ab linker Wand in cm').fill('0');
  await page.locator('.overlay [data-s]').click(); await page.locator('.overlay').waitFor({state: 'detached'});
  const placed = await seen(), {W, D} = await page.evaluate(() => { const {width: W, depth: D} = potData(get('pots')).tent; return {W, D}; });
  assert.ok(placed.lamps[0].x > usual.lamps[0].x, 'Ziehen verschiebt die Lampe'); assert.equal(placed.lamps[1].w, 60); assert.equal(placed.lamps[1].d, D, 'Nie größer als das Zelt'); assert.deepEqual(placed.door, {x: (70 - W) / 2, w: 70}, 'Der Eingang bleibt in der Wand');
  assert.deepEqual(await page.evaluate(() => { const {x, w} = potData(get('pots')).stand; return {x, w}; }), {x: (70 - W) / 2, w: 70}, 'Die Töpfe stehen nur in ihrem Bereich');
  assert.equal(await key(), before, 'Plätze ändern die Rechnung nicht');
  const alone = await page.evaluate(async () => { const env = get('pots'), lamps = env.lamps.map(item => ({...item, enabled: item.id === 'two'})); await put({...env, lamps, lightingBase: lamps}); return potData(get('pots')).lamps; });
  assert.deepEqual(alone.map(({x, z, w}) => [x, z, w]), [[0, 0, 60]]);
  await page.evaluate(() => editTentPlan('pots')); await page.locator('[data-plan-reset]').click(); await page.locator('.overlay [data-s]').click(); await page.locator('.overlay').waitFor({state: 'detached'});
  assert.deepEqual(await page.evaluate(() => get('pots').tentPlan), {lamps: {two: {w: 60, d: D}}}, 'Gemessene Maße bleiben, nur die Plätze sind wieder üblich');
}));

test('Simulation 2.3: the light model keeps the energy, follows the height and the power', async () => {
  const model = vm.runInNewContext(fs.readFileSync(path.join(root, 'light3d-model.js'), 'utf8') + ';LightModel');
  const tent = (gap, watt, wide = 100) => ({W: 240, D: 120, H: 200, phase: 'flower', pots: [-80, 0, 80].map(x => ({x, z: 0, H: 24, plantH: 76, plantR: 18})), canopy: {top: 100}, lamps: [{on: true, watt, max: 600, x: 0, z: 0, w: wide, d: 90, y: 100 + gap}]});
  const near = model.pots(tent(30, 600)), far = model.pots(tent(80, 600)), half = model.pots(tent(30, 300)), small = model.pots(tent(30, 600, 50));
  assert.ok(near.max > far.max && near.min < far.min, 'Höher heißt in der Mitte dunkler und am Rand heller');
  assert.ok(Math.abs(half.mean / near.mean - .52) < .005, 'Halber Strom, etwa halbes Licht'); assert.ok(small.even < near.even, 'Kleine Lampen leuchten ungleicher');
  const {share} = model.reach(tent(30, 600)); assert.ok(share > .7 && share < 1, 'Nie mehr Licht als die Lampe abgibt');
});
test('Simulation 2.3: light uses lamps and places of the tent, trying out saves nothing', () => isolated(async page => {
  await potTent(page, Array(3).fill(1950));
  const lamp = (id, maxWatt, dimmable) => ({id, name: 'LED ' + maxWatt, maxWatt, dimmable, percent: dimmable ? 50 : 100, enabled: true, started: '', measuredWatt: null});
  await page.evaluate(async lamps => { LightScene.draw = () => {}; await put({...get('pots'), lamps, lightingBase: lamps}); openSimulation('pots'); }, [lamp('one', 200, false), lamp('two', 300, true)]);
  await page.locator('[data-sim=light]').click(); await page.locator('.light-say h2').waitFor();
  assert.doesNotMatch(await page.locator('.pot-page').innerText(), /PPFD|DLI|µmol|CO₂/); assert.match(await page.locator('.light-say').innerText(), /Noch angenommen: der Abstand der Lampe/);
  const before = await page.evaluate(() => JSON.stringify(get('pots'))), watts = () => page.evaluate(() => lightPage.tent.lamps.map(item => item.watt));
  assert.deepEqual(await watts(), [200, 150]);
  const reach = async () => parseInt(await page.locator('[data-light-canopy-reach]').innerText(), 10);
  const middle = await reach();
  await page.getByLabel('Blattdichte für den Querschnitt').selectOption('dense');
  assert.ok(await reach() < middle, 'Dichteres Laub reduziert das Licht auf halber Kronenhöhe');
  assert.deepEqual(await watts(), [200, 150], 'Blattdichte ändert die Lampe nicht');
  await page.locator('[data-light-dim]').fill('100'); await page.waitForFunction(() => lightPage.tent.lamps[1].watt === 300);
  await page.locator('[data-light-use="0"]').click(); assert.deepEqual(await page.evaluate(() => lightPage.tent.lamps.map(({x, z, watt}) => [x, z, watt])), [[0, 0, 200]], 'Eine einzelne Lampe hängt mittig');
  assert.equal(await page.locator('[data-light-dimmer]').isVisible(), false); await page.locator('[data-light-reset]').click(); assert.deepEqual(await watts(), [200, 150]);
  assert.equal(await page.evaluate(() => JSON.stringify(get('pots'))), before, 'Ausprobieren ändert nichts am Zelt');
  await page.evaluate(async () => { await put({...get('pots'), tentPlan: {air: {keep: 1}}}); }); await page.locator('[data-light-plan]').click();
  await page.getByLabel('Lampe über den Pflanzen in cm').fill('38'); await page.getByLabel('Pflanzenbereich: Breite in cm').fill('100'); await page.locator('.overlay [data-s]').click(); await page.locator('.overlay').waitFor({state: 'detached'});
  const plan = await page.evaluate(() => get('pots').tentPlan); assert.equal(plan.gap, 38); assert.equal(plan.tall, undefined); assert.deepEqual(plan.air, {keep: 1}, 'Andere Angaben bleiben');
  assert.equal(await page.locator('[data-light-gap-out]').innerText(), '38 cm'); assert.ok(await page.evaluate(() => lightPage.tent.pots.every(pot => Math.abs(pot.x) < 50)), 'Pflanzen stehen in ihrem Bereich');
  assert.match(await page.evaluate(() => aiTentText(get('pots'), all('log'), gpwMemo()).join('\n')), /Lampenabstand zu den Pflanzen: 38 cm/);
  await page.evaluate(() => editTentPlan('pots')); await page.locator('[data-plan-reset]').click(); await page.locator('.overlay [data-s]').click(); await page.locator('.overlay').waitFor({state: 'detached'});
  assert.deepEqual(await page.evaluate(() => get('pots').tentPlan), {air: {keep: 1}, gap: 38}, 'Übliche Plätze lassen gemessene Höhen stehen');
  await page.evaluate(async () => { await put({...get('pots'), lamps: [], lightingBase: []}); render(); }); assert.match(await page.locator('.pot-empty').innerText(), /Lampe mit Watt/);
}));

/* Beispielzelt mit zwei Lampen und Messungen bei Licht, im Dunkeln und im Raum. */
const airTent = page => page.evaluate(async () => {
  AirScene.draw = () => {}; /* Der Zeichner braucht ohne Grafikkarte die ganze Rechenzeit */
  const yesterday = addDays(ymd(), -1), lamps = ['one', 'two'].map(id => ({id, name: 'Lampe ' + id, maxWatt: 250, dimmable: true, percent: 80, enabled: true, started: '', measuredWatt: null}));
  await put({id: 'air', type: 'env', kind: 'grow', name: 'Klimazelt', schedule: '12/12', lightOn: '08:00', lightOff: '20:00', size: '200x100x200', medium: 'Erde', order: -1, lamps, lightingBase: lamps, equipment: [{id: 'c', type: 'circ', name: 'Umluft'}]});
  for (let i = 0; i < 6; i++) await put({id: 'air' + i, type: 'plant', name: 'Pflanze ' + i, envId: 'air', pot: '10 L', phases: {flower: addDays(ymd(), -35)}, created: nowLocal()});
  for (const [id, time, temp, rh] of [['day', '14:00', 25, 55], ['night', '23:00', 19, 58]]) await put({id: 'air-' + id, type: 'log', envId: 'air', plantIds: [], date: yesterday + 'T' + time, acts: [], env: {temp, rh}, photos: []});
  await put({id: 'air-room', type: 'roomClimate', date: yesterday + 'T13:30', temp: 20, rh: 55, note: ''});
});
/* Ein fertiger Abgleich und Vergleich, damit nicht jeder Test die Minute Rechenzeit braucht. */
const airKnown = page => page.evaluate(() => {
  const data = airData(get('air')), {tent} = data, vapor = item => ({T: item.T, m: AirModel.vapor(item.T, item.rh)}), at = {x: 0, y: 60, z: 0, T: 26, rh: 58, s: .05, bud: 78}, judge = still => ({T: [24, 26], rh: [52, 58], speed: .2, still, bud: 78, damp: 0, warm: at, moist: at, calm: at});
  airStore.save('air', {key: data.key, waysKey: data.waysKey, fit: {air: vapor(tent.room), vpd: 1.2, flow: 90, gram: 180, miss: {T: 0, rh: 0}}, ways: airWaysOf(data.setup).map(({key}) => ({way: key, judge: judge(key === 'under' ? .1 : .5)}))});
});
const airValues = page => page.waitForFunction(() => airPage.values?.judge, null, {timeout: 90000});

test('Climate simulation: what goes in as heat and water comes out again', async () => {
  const model = vm.runInNewContext(fs.readFileSync(path.join(root, 'tent3d-air-model.js'), 'utf8') + ';AirModel', {performance});
  const air = {T: 20, m: model.vapor(20, 60)}, S = model.create({W: 120, D: 100, H: 180, start: air});
  model.setup(S, {flow: 150, air, sinks: [{x: -35, y: 160, z: -25, w: 40, h: 24, d: 30}], inlets: [{side: 'front', x: 30, y: 15, w: 40, h: 25}], heats: [{x: 0, y: 130, z: 0, w: 90, h: 10, d: 70, watt: 300}], waters: [{x: 0, y: 60, z: 0, w: 90, h: 40, d: 70, gram: 200}], fans: []});
  model.run(S, 500); const out = model.outlet(S); let heat = 150 / 3600 * model.HEAT * (out.T - air.T); for (let c = 0; c < S.n; c++) heat += S.wall[c] * (S.meanT[c] - air.T) * S.hx * S.hy * S.hz * model.HEAT;
  assert.ok(Math.abs(heat / 300 - 1) < .05, `Wärme ${heat} von 300 W`); assert.ok(Math.abs(150 * (out.m - air.m) / 200 - 1) < .05, `Wasser ${150 * (out.m - air.m)} von 200 g/h`);
});
test('Climate simulation: fits to the reading of the tent, compares ways, saves nothing and stops when left', () => isolated(async page => {
  page.setDefaultTimeout(30000);
  await airTent(page); const before = await page.evaluate(() => mem.items.size);
  await page.evaluate(() => openSimulation('air')); await page.locator('[data-sim=air]').click();
  assert.match(await page.locator('[data-air-state]').innerText(), /Abgleich mit deiner Messung/); await airValues(page);
  const {fit, sensor} = await page.evaluate(() => ({fit: airPage.fit, sensor: airPage.values.sensor}));
  assert.ok(Math.abs(fit.miss.T) < .5 && Math.abs(fit.miss.rh) < 3, JSON.stringify(fit.miss)); assert.ok(Math.abs(sensor.T - 25) < 1.2, 'Der Messwert bleibt stehen, ' + sensor.T); assert.ok(fit.flow > 40 && fit.gram > 0);
  await page.locator('[data-air-leaf] h2').waitFor({timeout: 90000});
  assert.match(await page.locator('[data-air-leaf]').innerText(), /°C.*Blatttemperatur.*kPa.*Blatt-VPD/s);
  assert.ok(await page.evaluate(() => airPage.values.leaf.vpd.every(Number.isFinite)));
  assert.equal(await page.locator('[data-air-tiles] .tile').count(), 4); assert.match(await page.locator('[data-air-basis]').textContent(), /25 °C und 55 %.*20 °C und 55 %/s);
  assert.equal(await page.evaluate(() => mem.items.size), before, 'Die Rechnung speichert nichts'); assert.ok(await page.evaluate(() => airStore.all().air.fit.flow > 0), 'Der Abgleich bleibt auf dem Gerät');
  await page.evaluate(() => go({v: 'today'})); await page.waitForFunction(() => !airPage.front && !airPage.back);
  assert.equal(await page.locator('.ecard [data-air-stage]').count(), 0);
}));
test('Climate simulation: controls try things out, the setup is saved with the tent and only there', () => isolated(async page => {
  await airTent(page); await airKnown(page); await page.setViewportSize({width: 390, height: 844});
  await page.evaluate(() => go({v: 'simulation', id: 'air', sim: 'air'})); await airValues(page);
  assert.match(await page.locator('[data-air-ways]').innerText(), /unter dem Blätterdach[^]*am besten/); assert.match(await page.locator('[data-air-setup]').innerText(), /^Noch nicht eingetragen/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.ok(await page.locator('.air-stage button:visible, .air-controls button:visible').evaluateAll(list => list.every(button => button.getBoundingClientRect().height >= 44)));
  await page.locator('[data-air-set=lamp][data-value="0"]').click(); assert.equal(await page.evaluate(() => airLit().watt), 200);
  await page.locator('[data-air-set=light][data-value=false]').click(); await page.locator('[data-air-way=under]').click();
  assert.deepEqual(await page.evaluate(() => [airPage.light, airPage.lamp, airPage.setup.fans.length]), [true, 'all', 2]); assert.equal(await page.evaluate(() => get('air').tentPlan?.air), undefined, 'Ausprobieren speichert nichts');
  await page.locator('[data-air-plan]').click(); await page.getByLabel('Platz der Zuluft').selectOption('sideLeft'); await page.getByLabel('Platz der Abluft').selectOption('right'); await page.locator('.overlay [name=fan1]').selectOption('left'); await saveSheet(page);
  assert.deepEqual(await page.evaluate(() => get('air').tentPlan?.air), {in: ['sideLeft'], out: 'right', fans: [['left', 'top']]}); assert.match(await page.locator('[data-air-setup]').innerText(), /^Zuluft unten, linke Zeltwand/);
  await page.evaluate(() => editTentPlan('air')); await page.getByLabel('Pflanzen über dem Topf in cm').fill('60'); await page.locator('.overlay [data-s]').click(); await page.locator('.overlay').waitFor({state: 'detached'});
  assert.equal(await page.evaluate(() => airData(get('air')).tent.tall), 60);
  assert.equal(await page.evaluate(() => get('air').tentPlan?.air.out), 'right', 'Zelt einrichten lässt die Lüftung stehen');
}));
test('Climate simulation: drag fan and aim diagonally', () => isolated(async page => {
  await airTent(page);
  await page.evaluate(()=>editAirPlan('air'));
  const overlay=page.locator('.overlay'), map=overlay.locator('[data-fan-map="1"] svg');
  await overlay.locator('[name=fan1]').selectOption('left');
  await map.scrollIntoViewIfNeeded();
  const point=(x,y)=>map.evaluate((svg,[x,y])=>{
    const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return [p.x,p.y];
  },[x,y]);
  const drag=async(selector,x,y)=>{
    const from=await map.locator(selector).boundingBox();
    await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
    await page.mouse.down();await page.mouse.move(...await point(x,y));await page.mouse.up();
  };
  await drag('[data-fan-position]',80,55);
  await drag('[data-fan-direction]',105,30);
  await overlay.locator('[name=pitch1]').fill('15');
  await saveSheet(page);
  const p=await page.evaluate(()=>{
    const setup=airSetup(get('air')), data=airData(get('air')).tent;
    return AirTent.place(data,AirTent.shape(data),setup).fans[0];
  });
  assert.ok(Math.abs(p.x+20)<1 && Math.abs(p.z-5)<1);
  assert.ok(p.dx>.6 && p.dz<-.6 && p.dy>.2);
}));

test('Climate simulation: figures of exhaust, fans and openings can be entered and reach the calculation', () => isolated(async page => {
  await airTent(page); await airKnown(page); await page.setViewportSize({width: 390, height: 844});
  await page.evaluate(() => { editAirPlan('air'); $('.air-exact').open = true; });
  assert.ok(await page.locator('.overlay input,.overlay select').evaluateAll(list => list.every(input => input.getAttribute('aria-label') || input.closest('label'))));
  assert.equal(await page.locator('.overlay [name=flow2]').isVisible(), false, 'Ohne zweiten Ventilator keine Felder dafür');
  const fill = async values => { for (const [name, value] of Object.entries(values)) await page.locator(`.overlay [name=${name}]`).fill(String(value)); };
  const refused = async text => { await page.locator('.overlay [data-s]').click(); await page.getByText(text).waitFor(); assert.equal(await page.evaluate(() => get('air').tentPlan?.air), undefined); };
  await page.locator('.overlay [name=fan1]').selectOption('left'); await page.locator('.overlay [name=aim1]').selectOption('right');
  await fill({most: 300, stage: 150, size1: 30, flow1: 900, stage1: 50, y1: 120, x1: 20, z1: 30, inY: 40, inW: 20, inH: 20, outY: 170});
  await refused('Abluft: Stufe (%): bitte 1 bis 100'); await fill({stage: 60, size1: 8, flow1: 5000}); await refused('passen nicht zusammen'); await fill({size1: 30, flow1: 900}); await saveSheet(page);
  const air = await page.evaluate(() => get('air').tentPlan.air), {W, D} = await page.evaluate(() => airData(get('air')).tent);
  assert.deepEqual(air, {in: ['sideRight'], out: 'left', fans: [['left', 'top', {x: 20 - W / 2, y: 120, z: D / 2 - 30, size: 30, flow: 900, stage: 50, aim: 'right'}]], inlet: {y: 40, w: 20, h: 20}, exhaust: {y: 170, most: 300, stage: 60}});
  const place = await page.evaluate(() => { const {tent, setup} = airData(get('air')); return {...AirTent.place(tent, AirTent.shape(tent), setup), limit: AirTent.limit(setup)}; }), [fan] = place.fans;
  assert.deepEqual([fan.x, fan.y, fan.z, fan.dx, fan.r], [20 - W / 2, 120, D / 2 - 30, 1, 15]); assert.ok(Math.abs(fan.speed - 900 / 3600 / (Math.PI * .15 ** 2) / 2) < 1e-6);
  assert.deepEqual([place.sink.y, place.inlets[0].y, place.inlets[0].w, place.limit], [170, 40, 20, 180]);
  await airKnown(page); await page.evaluate(() => go({v: 'simulation', id: 'air', sim: 'air'})); await airValues(page);
  assert.deepEqual(await page.locator('[data-air-set=exhaust]').allInnerTexts(), ['aus', '50 %', 'jetzt 60 %', '100 %']); assert.match(await page.locator('[data-air-ways]').innerText(), /Abluft auf Stufe 90 %/);
  assert.match(await page.locator('[data-air-setup]').innerText(), /300 m³\/h, Stufe 60 %.*120 cm hoch, bläst nach rechts, 30 cm, 900 m³\/h, Stufe 50 %/);
  await page.locator('[data-air-set=wind][data-value="2"]').click(); assert.deepEqual(await page.evaluate(() => [airBlow(airPage).fans[0][2].boost, airAsNow()]), [2, false]); assert.deepEqual(await page.evaluate(() => get('air').tentPlan.air), air, 'Ausprobieren speichert nichts');
  await page.evaluate(() => editAirPlan('air')); assert.equal(await page.locator('.overlay .air-exact').getAttribute('open'), ''); assert.deepEqual([await page.locator('.overlay [name=x1]').inputValue(), await page.locator('.overlay [name=z1]').inputValue()], ['20', '30']);
  await page.locator('.overlay [name=fan1]').selectOption(''); await saveSheet(page); assert.deepEqual(await page.evaluate(() => get('air').tentPlan.air.fans), []);
}));
test('Exhaust way: every obstacle takes air away, measured hose factors and the step of the fan hold', async () => {
  const code = fs.readFileSync(path.join(root, 'tent3d-duct.js'), 'utf8').split('/* ---------- What the app knows')[0], duct = vm.runInNewContext(code + ';AirDuct');
  const free = {most: 600, pressure: 300, size: 150, length: 4, bends: 2, kind: 'loose', filter: {flow: 600, loss: 100}, inlet: {area: .1}}, flow = more => duct.flow({...free, ...more}, 100), now = flow({});
  assert.ok(now > 200 && now < 450, `${now} von 600 m³/h`);
  for (const worse of [{length: 8}, {bends: 4}, {size: 125}, {kind: 'squeezed'}, {filter: {flow: 300, loss: 100}}, {inlet: {area: .02}}, {inlet: {area: .1, cover: 'mat'}}, {gap: {area: .01, times: 2}}]) assert.ok(flow(worse) < now, JSON.stringify(worse));
  for (const better of [{filter: null}, {kind: 'pipe'}, {kind: 'tight'}, {size: 200}, {pressure: 500}]) assert.ok(flow(better) > now, JSON.stringify(better));
  const hose = kind => { const base = {...free, kind, bends: 0}; return duct.losses(300, {...base, length: 2}).hose - duct.losses(300, {...base, length: 1}).hose; };
  assert.ok(Math.abs(hose('squeezed') / hose('tight') - (1 + 25.4 * .3) / (1 + 25.4 * .04)) < 1e-6); assert.ok(Math.abs(duct.losses(600, free).filter - 100) < 1e-9);
  assert.ok(Math.abs(duct.flow(free, 50) / now - .5) < .06); const [low, middle, high] = duct.span(duct.usual({most: 600, filter: {}, inlet: {area: .1}}).parts, 100); assert.ok(low < middle && middle < high);
  assert.ok(duct.flow({...duct.usual({most: duct.rated(250, {filter: {}, inlet: {area: .1}}), filter: {}, inlet: {area: .1}}).parts}, 100) >= 250);
});
test('Exhaust way: example without data, entries keep the fit, trying out saves nothing', () => isolated(async page => {
  await airTent(page); await airKnown(page); await page.setViewportSize({width: 390, height: 844});
  const card = page.locator('.air-duct');
  await page.evaluate(() => go({v: 'simulation', id: 'air', sim: 'air'})); await airValues(page); const before = await page.evaluate(() => JSON.stringify(get('air')));
  assert.match(await card.innerText(), /Nötig ist ein Lüfter mit etwa[^]*Beispiel mit einem Lüfter[^]*Angenommen: /);
  await card.locator('[data-duct-way]').nth(1).click(); assert.ok(await page.evaluate(() => airPage.exhaust > 1 && !airAsNow())); assert.equal(await card.locator('[aria-checked=true]').count(), 1); assert.equal(await page.evaluate(() => JSON.stringify(get('air'))), before, 'Ausprobieren speichert nichts');
  await page.locator('[data-air-set=exhaust][data-value="1"]').click(); assert.equal(await page.evaluate(() => airPage.duct), '');
  const key = await page.evaluate(() => airPage.data.key);
  await page.evaluate(async () => { const env = get('air'); await put({...env, equipment: [...env.equipment, {id: 'f', type: 'fan', name: 'Rohrlüfter', note: '1.200 m³/h'}, {id: 'k', type: 'filter', name: 'Kohle 700 m³/h', note: ''}]}); });
  assert.deepEqual(await page.evaluate(() => { const {most, filter} = ductGiven(get('air'), airSetup(get('air'))); return [most, filter.flow]; }), [1200, 700], 'Angaben aus der Ausrüstung');
  /* The places have to be the assumed ones, then nothing about the air in the tent changes. */
  await page.evaluate(() => { render(); editAirPlan('air', 'duct'); });
  const fill = async values => { for (const [name, value] of Object.entries(values)) await page.locator(`.overlay [name=${name}]`).fill(String(value)); };
  await fill({most: 500, stage: 50, carbonFlow: 200, ductSize: 150, ductLength: 4, ductBends: 0}); await page.locator('.overlay [name=ductKind]').selectOption('squeezed'); await page.locator('.overlay [name=cover]').selectOption('net'); await saveSheet(page);
  assert.deepEqual(await page.evaluate(() => get('air').tentPlan.air), {in: ['sideRight'], out: 'left', fans: [['right', 'top']], inlet: {cover: 'net'}, exhaust: {most: 500, stage: 50}, duct: {size: 150, length: 4, bends: 0, kind: 'squeezed'}, filter: {flow: 200}});
  await page.evaluate(() => go({v: 'today'})); await page.waitForFunction(() => !airPage.front); await airKnown(page); await page.evaluate(() => go({v: 'simulation', id: 'air', sim: 'air'})); await card.waitFor(); assert.match(await card.innerText(), /Dein Lüfter[^]*Der Filter ist zu klein: Er schafft 200 m³\/h/); assert.match(await page.locator('[data-air-setup]').innerText(), /150 mm, 4 m, Flex, gestaucht, 0 Bögen\. Filter für 200 m³\/h/);
  const [same, other] = await page.evaluate(() => { const env = get('air'), {air} = env.tentPlan, {duct, filter, ...rest} = air, keyOf = value => airData({...env, tentPlan: {air: value}}).key, plain = {in: air.in, out: air.out, fans: air.fans}; return [[keyOf(air), keyOf({...rest, exhaust: {most: 500, stage: 50, pressure: 250}})], keyOf(plain)]; });
  assert.equal(same[0], same[1], 'Der Weg löst keinen neuen Abgleich aus'); assert.equal(other, key); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.evaluate(() => editAirPlan('air', 'duct')); await page.locator('.overlay [name=carbon]').selectOption('none'); assert.equal(await page.locator('.overlay [name=carbonFlow]').isVisible(), false); await saveSheet(page);
  assert.deepEqual(await page.evaluate(() => [get('air').tentPlan.air.filter, ductGiven(get('air'), airSetup(get('air'))).filter]), [{none: true}, null]);
}));
/* Neutral example: one tent that blows into the room, an empty one, a drying tent. */
const roomExample = {id: 'room-plan', type: 'roomPlan', size: {w: 500, d: 300, h: 240}, door: {x: 180, w: 90, gap: 15}, fresh: {temp: 19, rh: 50}, shafts: [{key: 'one', name: 'Schacht 1', x: -100, y: 215}], tents: [{env: 'air', x: -140, z: -90, turn: 0, shaft: '', next: 'one', air: {in: ['sideLeft'], out: 'right', fans: []}}, {env: 'spare', x: 100, z: -90, turn: 0, shaft: 'one', next: ''}, {env: 'dryer', x: -200, z: 90, turn: 90, shaft: '', next: ''}]};
const roomTent = async page => {
  await airTent(page);
  await page.evaluate(async plan => { await put({id: 'spare', type: 'env', kind: 'grow', name: 'Reservezelt', size: '200x100x200', order: 0}); await put({id: 'dryer', type: 'env', kind: 'dry', name: 'Trockenzelt', size: '80x80x200', order: 1}); if (plan) await put(plan); }, roomExample);
};
test('Room simulation: heat and air add up, a curtain only lets air in', () => {
  const read = name => fs.readFileSync(path.join(root, name), 'utf8'), {model, room} = vm.runInNewContext(`${read('tent3d-air-model.js')}${read('tent3d-air-tent.js').replace(/^if \(typeof module.*$/m, '')}${read('room3d-model.js')};({model: AirModel, room: AirRoom})`, {performance});
  const plan = {W: 500, D: 300, H: 240, door: {x: 180, w: 90, gap: 15}, tents: [{key: 'a', x: -140, z: -90, turn: 0, W: 200, D: 100, H: 200}, {key: 'b', x: 195, z: 45, turn: 270, W: 200, D: 100, H: 200}]}, setup = {in: ['sideRight'], out: 'left', fans: []};
  const load = vent => ({setup, flow: 120, lost: 150, outT: 25, outM: 12, vent}), loads = {a: load('room'), b: load('shaft')}, air = {T: 19, m: model.vapor(19, 50)}, seen = {T: 21, m: model.vapor(21, 55)};
  const S = room.start(plan, seen), base = room.fit(plan, loads, S, seen, air), open = room.fit({...plan, door: {x: 180, w: 90}}, loads, S, seen, air), mixed = room.mixed(plan, loads, S, base), config = room.config(plan, loads, base);
  assert.equal(base.mix, 0, 'Hinter dem Vorhang strömt nichts zurück'); assert.ok(open.mix >= 0); assert.ok(Math.abs(mixed.T - 21) < 1e-6, 'Die gemessene Temperatur kommt heraus');
  assert.equal(config.fresh, 120); assert.ok(Math.abs(config.inlets[0].share * config.flow - 120) < 1e-6); assert.ok(config.inlets[0].y + config.inlets[0].h / 2 <= 15, 'Die Luft kommt unter dem Vorhang herein');
  assert.ok(room.mixed(plan, {...loads, a: load('shaft')}, S, base).T < mixed.T, 'Mit Schacht wird der Raum kühler');
  const {x, z} = room.world({x: 0, z: 0, turn: 90}, [0, 0, 50]); assert.ok(Math.abs(x - 50) < 1e-9 && Math.abs(z) < 1e-9, '90 Grad: der Eingang zeigt nach rechts');
  const [intake] = room.ports(plan, plan.tents[1], setup).intakes; assert.ok(Math.abs(intake.x) < 250 && Math.abs(intake.z) < 150, 'Angesaugt wird im Raum');
  assert.equal(room.config(plan, {}, {...base, mix: 20}).fresh, 0);
});
test('Room simulation: the plan is one private entry, tents keep their own values, trying out saves nothing', () => isolated(async page => {
  page.setDefaultTimeout(25000);await roomTent(page); await page.setViewportSize({width: 390, height: 844});
  assert.deepEqual(await page.evaluate(() => [airSetup(get('air')).out, airData(get('air')).planned]), ['right', true], 'Lüftung aus dem Raumplan'); assert.equal(await page.evaluate(() => get('air').tentPlan), undefined);
  await page.evaluate(async () => { await put({...get('air'), tentPlan: {air: {in: ['frontLeft'], out: 'left', fans: []}}}); }); assert.equal(await page.evaluate(() => airSetup(get('air')).out), 'left', 'Eigene Angaben am Zelt gehen vor');
  await page.evaluate(() => { const {tent, key} = airData(get('air')), vapor = item => ({T: item.T, m: AirModel.vapor(item.T, item.rh)}); airStore.save('air', {key, fit: {air: vapor(tent.room), vpd: 1.2, flow: 90, gram: 180, lost: 150, miss: {T: 0, rh: 0}, out: {T: 25.5, m: 12.5}}}); });
  await page.evaluate(() => openSimulation('air')); await page.locator('[data-sim=air]').click(); const before = await page.evaluate(() => JSON.stringify([...mem.items.values()])); await page.locator('[data-sim=room]').click();
  await page.waitForFunction(() => roomPage.compared, null, {timeout: 120000});
  assert.match(await page.locator('[data-room-finding]').innerText(), /Klimazelt heizt den Raum[^]*Reservezelt ist mitgerechnet[^]*Sog am Vorhang/); assert.equal(await page.locator('[data-room-tiles] .tile').count(), 4);
  assert.match(await page.locator('[data-room-text]').innerText(), /5 × 3 m.*15 cm Spalt.*in den Raum, geplant Schacht 1/); assert.doesNotMatch(await page.locator('.pot-page').innerText(), /undefined|NaN/);
  await page.locator('[data-room-set=later][data-value=true]').click(); await page.locator('[data-room-set=idle][data-value=false]').click(); assert.match(await page.locator('[data-room-finding]').innerText(), /^Der Umbau /); assert.doesNotMatch(await page.locator('[data-room-finding]').innerText(), /Reservezelt/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.ok(await page.locator('.air-stage button:visible, .air-controls button:visible, .air-cut button:visible').evaluateAll(list => list.every(button => button.getBoundingClientRect().height >= 44)));
  assert.equal(await page.evaluate(() => JSON.stringify([...mem.items.values()])), before, 'Ausprobieren speichert nichts');
  await page.locator('[data-sim=air]').click(); await page.locator('.sim-context select').selectOption('air'); await page.waitForFunction(() => !roomPage.front && airPage.front); await page.evaluate(() => go({v: 'today'})); await page.waitForFunction(() => !airPage.front);
}));
test('Air visual layers follow the cut and preserve the room and tent data', () => isolated(async page => {
  page.setDefaultTimeout(30000);
  await roomTent(page); await page.setViewportSize({width: 320, height: 760});
  await page.evaluate(() => go({v:'simulation', id:'air', sim:'air'}));
  await openScene(page);
  const controls = kind => ({
    look: page.locator(`[data-${kind}-look]`),
    horizontal: page.locator(`[data-${kind}-axis=horizontal]`),
    vertical: page.locator(`[data-${kind}-axis=vertical]`),
    cut: page.locator(`[data-${kind}-cut]`),
    legend: page.locator(`[data-${kind}-legend]`),
    slice: page.locator(`[data-${kind}-slice]`),
    pause: page.locator(`[data-${kind}-pause]`),
  });
  const a = controls('air'), r = controls('room');
  const records = () => page.evaluate(() => JSON.stringify([...mem.items.values()]));
  const before = await records();
  assert.equal(await a.vertical.getAttribute('aria-pressed'), 'true');
  await a.look.selectOption('arrows'); assert.match(await a.legend.innerText(), /Pfeillänge/);
  await a.horizontal.click();
  await a.cut.fill('1'); assert.equal(await a.cut.getAttribute('aria-valuetext'), '175 cm über dem Boden');
  await a.look.selectOption('still'); assert.match(await a.legend.innerText(), /unter 0,10 m\/s/);
  assert.ok(await a.slice.isDisabled());
  await page.locator('[data-air-mode="0"]').click(); assert.equal(await a.look.inputValue(), 'bands');
  await a.pause.click(); assert.equal(await a.pause.getAttribute('aria-pressed'), 'true');
  await page.evaluate(() => openSimPart('air', ROOM_VIEW));
  await openScene(page);
  assert.equal(await r.horizontal.getAttribute('aria-pressed'), 'true');
  await r.look.selectOption('still'); assert.match(await r.legend.innerText(), /0,10 m\/s/);
  await r.vertical.click();
  await r.cut.fill('-1'); assert.equal(await r.cut.getAttribute('aria-valuetext'), '294 cm vom Eingang');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await records(), before);
}));
test('Room placement in 3D uses a draft, recomputes the layout and saves equipment with the plan', () => isolated(async page => {
  page.setDefaultTimeout(30000);
  await roomTent(page);
  await page.setViewportSize({width: 390, height: 844});
  await page.evaluate(async () => {
    await put({id:'room-fan', type:'roomEquipment', name:'Raumventilator', category:'circ'});
    go({v:'simulation', id:ROOM_VIEW, sim:'air'});
  });
  const button = page.locator('[data-room-arrange]'), object = page.locator('[data-room-object]'), x = page.locator('[data-room-position=x]');
  const saved = () => page.evaluate(() => get(ROOM_PLAN));
  const move = async (input, value) => { await input.fill(String(value)); await input.press('Tab'); };
  const initial = await saved();
  await openScene(page);
  await button.click();
  await object.selectOption('tent:air');
  await move(x, 240);
  assert.equal(await page.evaluate(() => roomPage.data.box.tents.find(item => item.key === 'air').x), -10);
  assert.equal((await saved()).tents[0].x, initial.tents[0].x);
  await page.locator('[data-room-add-device]').selectOption('room-fan');
  assert.equal(await object.inputValue(), 'device:room-fan');
  await move(page.locator('[data-room-position=y]'), 45);
  await move(page.locator('[data-room-position=flow]'), 450);
  await page.locator('[data-room-position=turn]').selectOption('90');
  const fan = await page.evaluate(() => {
    const plan = roomPage.data.box, seen = {T:20,m:8};
    const before = AirRoom.start({...plan,equipment:[]}, seen), after = AirRoom.start(plan, seen);
    const base = {air:seen, around:20, mix:30};
    return {extraSolids:after.solid.reduce((sum,n,i)=>sum+n-before.solid[i],0), ...AirRoom.config(plan,{},base).fans[0]};
  });
  assert.ok(fan.extraSolids > 0 && fan.speed > 0); assert.equal(fan.dx, 1); assert.ok(fan.y > 45);
  await page.locator('[data-room-save-position]').click();
  await page.waitForFunction(() => get(ROOM_PLAN).equipment?.length === 1);
  assert.equal((await saved()).equipment[0].flow, 450);
  assert.equal((await saved()).tents[0].x, -10);
  assert.equal(await page.locator('.sim-scene-toggle').getAttribute('aria-expanded'), 'true', 'Die Raumvorschau bleibt nach dem Speichern offen');
  await button.click();
  await object.selectOption('tent:air');
  await move(x, 100);
  await page.locator('[data-room-cancel-position]').click();
  assert.equal((await saved()).tents[0].x, -10);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}));
test('Room simulation: the room is entered and moved in a plan from above', () => isolated(async page => {
  await roomTent(page); await page.setViewportSize({width: 390, height: 844});
  await page.evaluate(() => { const old = get('room-plan'); mem.items.delete('room-plan'); window.oldPlan = old; go({v: 'simulation', id: 'room', sim: 'air'}); }); assert.match(await page.locator('.pot-empty').innerText(), /Dein Growraum in 3D/);
  await page.evaluate(() => { mem.items.set('room-plan', window.oldPlan); editRoomPlan(); }); const field = name => page.locator(`.overlay [data-room-field=${name}]`);
  const box = await page.locator('[data-room-item=tent1]').boundingBox(), index = await page.evaluate(() => envs().filter(env => !isDomeEnv(env) && tentSpace(env)).findIndex(env => env.id === 'spare')); assert.equal(index, 1);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 - 20, box.y + box.height / 2 + 12, {steps: 3}); await page.mouse.up();
  await field('gap').fill('20'); await field('doorX').fill('9999'); await field('temp').fill('18,5'.replace(',', '.')); await field('shaft1').selectOption(''); await page.locator('[data-room-more]').click(); await field('next1').selectOption({label: 'Schacht 2'}); await field('in2').selectOption('');
  assert.ok(await page.locator('.overlay :is(input,select)').evaluateAll(list => list.every(item => item.getAttribute('aria-label'))));
  await page.locator('.overlay [data-s]').click(); await page.locator('.overlay').waitFor({state: 'detached'});
  const plan = await page.evaluate(() => get('room-plan')), spare = plan.tents.find(tent => tent.env === 'spare');
  assert.ok(spare.x < 100 && spare.z > -90, 'Ziehen verschiebt das Zelt'); assert.equal(spare.next, plan.shafts[1].key); assert.equal(spare.shaft, ''); assert.deepEqual(plan.door, {x: 205, w: 90, gap: 20}, 'Die Tür bleibt in der Wand'); assert.equal(plan.fresh.temp, 18.5);
  assert.deepEqual(plan.tents.map(tent => tent.env), ['air', 'spare']); assert.deepEqual(plan.tents[0].air, {in: ['sideLeft'], out: 'right', fans: []}, 'Die Lüftung aus dem Plan bleibt'); assert.equal(await page.evaluate(() => outbox.has('i:room-plan')), true, 'Geht mit in den Abgleich');
  await page.evaluate(() => editRoomPlan()); await page.evaluate(() => put({...get('room-plan')})); await page.locator('.overlay [data-s]').click(); await page.getByText('Der Raumplan wurde inzwischen geändert').waitFor();
}));
test('Climate simulation: an opening smaller than a cell lets the air in', () => {
  const model = vm.runInNewContext(fs.readFileSync(path.join(root, 'tent3d-air-model.js'), 'utf8') + ';AirModel', {performance}), air = {T: 20, m: 10}, S = model.create({W: 120, D: 100, H: 180, start: air});
  model.setup(S, {flow: 100, air, sinks: [{x: 0, y: 160, z: 0, w: 40, h: 24, d: 30}], inlets: [{side: 'right', x: 60, y: 20, z: 0, w: 5, h: 5}], fans: []});
  assert.ok(S.inlets.length > 0); assert.ok(Math.abs(S.inlets.reduce((sum, {share}) => sum + share, 0) - 1) < 1e-9);
});
test('Climate simulation: says what is missing and what is only assumed',() => isolated(async page => {
  await airTent(page); await airKnown(page);
  await page.evaluate(async () => { await del('air-room'); }); assert.ok(await page.evaluate(() => !airData(get('air')).tent.room.date));
  await page.evaluate(async () => { await del('air-day'); await put({...get('air'), size: ''}); go({v: 'simulation', id: 'air', sim: 'air'}); });
  assert.match(await page.locator('.pot-empty').filter({hasText:'Für das Klima fehlt noch etwas'}).innerText(), /Zeltgröße fehlt[^]*Referenzmessung bei Licht/); assert.equal(await page.locator('[data-air-stage]:visible').count(), 0);
  await page.getByRole('button', {name: 'Klima eintragen'}).click(); assert.equal(await page.locator('.overlay [data-env=air]').evaluate(node => node.classList.contains('on')), true);
}));

test('Review 2.27.4: a measuring point can be deleted and stays editable without tent sizes',()=>isolated(async page=>{
  await page.evaluate(async()=>{
    await put({...get('a'),size:'120x120x200'});
    await put({type:'log',id:'mp',envId:'a',plantIds:[],date:nowLocal(),acts:['env'],photos:[],env:{temp:24,rh:55,lightState:'on',measurePoint:{name:'Spitze',role:'reference',x:60,y:90,z:60}}});
    editLog(get('mp'));
  });
  await page.locator('.overlay [data-del]').click();await answerDialog(page,'ok');await page.locator('.overlay').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>get('mp')||null),null);
  await page.evaluate(async()=>{
    await put({type:'log',id:'mp2',envId:'b',plantIds:[],date:nowLocal(),acts:['env'],photos:[],env:{temp:24,rh:55,measurePoint:{name:'Spitze',role:'reference',x:60,y:90,z:60}}});
    editLog(get('mp2'));
  });
  await page.locator('.overlay [data-del]').waitFor();
  assert.equal(await page.locator('.overlay [name=v_temp]').inputValue(),'24');
}));

test('Review 2.27.4: control points do not count as the climate of the tent',()=>isolated(async page=>{
  const seen=await page.evaluate(async()=>{
    const at=nowLocal(),env=(temp,role)=>({temp,rh:55,lightState:'on',measurePoint:{name:role,role,x:1,y:1,z:1}});
    await put({type:'log',id:'ref',envId:'a',plantIds:[],date:at,acts:['env'],photos:[],env:env(24,'reference')});
    await put({type:'log',id:'chk',envId:'a',plantIds:[],date:at,acts:['env'],photos:[],env:env(34,'check')});
    const logs=logsOfEnv('a').filter(log=>log.env);
    return {last:lastClimate(get('a')).id,chart:climateChartDefs(logs)[0].sets[0].data.map(point=>point.y),pdf:aiTentText(get('a'),all('log'),gpwMemo()).join('\n')};
  });
  assert.equal(seen.last,'ref');assert.deepEqual(seen.chart,[24]);assert.doesNotMatch(seen.pdf,/34/);
}));

test('Review 2.27.4: an opened 3D view stays open after the page is rebuilt',()=>isolated(async page=>{
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(async()=>{LightScene.mount=()=>false;const lamps=[{id:'lamp',name:'LED',maxWatt:200,enabled:true}];
    await put({...get('a'),size:'120x120x200',lamps,lightingBase:lamps});openSimPart('light','a')});
  await openScene(page);await page.evaluate(()=>render());
  assert.equal(await page.locator('.sim-scene-toggle').getAttribute('aria-expanded'),'true');
}));

test('Simulation 2.5: every value of a lamp is set in one sheet and counts in the light and the diary', () => isolated(async page => {
  await potTent(page, Array(3).fill(1950));
  const lamp = {id: 'one', name: 'LED 400', maxWatt: 400, dimmable: true, percent: 50, enabled: true, started: '', measuredWatt: null};
  await page.evaluate(async lamps => { LightScene.draw = () => {}; await put({...get('pots'), lamps, lightingBase: lamps}); openSimulation('pots'); }, [lamp]);
  await page.locator('[data-sim=light]').click(); assert.match(await page.locator('.light-say').innerText(), /die Maße der Lampe\./);
  const logs = () => page.evaluate(() => all('log').filter(log => log.lighting).length), used = () => page.evaluate(() => lightPage.tent.lamps.map(({w, d, watt, focus, yield: light}) => ({w, d, watt, focus, light}))), open = () => page.locator('[data-light-plan]').click();
  const save = async () => { await page.locator('.overlay [data-s]').click(); await page.locator('.overlay').waitFor({state: 'detached'}); }, before = await logs();
  await open(); assert.equal(await page.getByLabel('LED 400: Breite in cm').inputValue(), '', 'Geschätzte Maße stehen nicht als eingetragen da'); await page.getByLabel('LED 400: Breite in cm').fill('60'); await page.getByLabel('LED 400: Tiefe in cm').fill('50');
  await page.locator('.lamp-more summary').click(); await page.getByLabel('LED 400: Abstrahlung').selectOption('2'); await page.getByLabel('LED 400: Lichtausbeute').fill('2,9'.replace(',', '.')); await save();
  assert.deepEqual(await page.evaluate(() => get('pots').tentPlan), {lamps: {one: {w: 60, d: 50, focus: 2, yield: 2.9}}}, 'Nur Eingetragenes wird gespeichert'); assert.deepEqual(await used(), [{w: 60, d: 50, watt: 200, focus: 2, light: 2.9}]);
  assert.equal(await logs(), before, 'Maße sind keine Lichtänderung'); assert.doesNotMatch(await page.locator('.light-say').innerText(), /die Maße/);
  await open(); await page.locator('[data-lamp-dim]').uncheck(); assert.equal(await page.getByLabel('LED 400: Breite in cm').inputValue(), '60', 'Maße bleiben beim Umschalten stehen'); await save();
  assert.equal(await logs(), before + 1, 'Nicht dimmbar ist eine Lichtänderung'); assert.equal((await used())[0].watt, 400); assert.equal(await page.locator('[data-light-dimmer]').isVisible(), false); assert.equal(await page.evaluate(() => effectiveLamps(get('pots'))[0].dimmable), false);
  await open(); await page.locator('[data-lamp-add]').click(); const added = page.locator('[data-lamp-id]').nth(1); await added.locator('[data-lamp-max]').fill('150'); await added.locator('[data-lamp-enabled]').check(); assert.equal(await page.locator('[data-plan-item]').count(), 4, 'Die neue Lampe steht im Plan'); await save();
  assert.deepEqual((await used()).map(item => item.watt), [400, 150]); assert.equal(await page.evaluate(() => airLamps(get('pots'), tentSpace(get('pots'))).length + potData(get('pots')).lamps.length), 4, 'Gilt auch für Klima und Topf');
}));

/* Zwei Finger und Wischen wie auf dem iPhone, ohne Zeichnen. */
test('Simulation 2.8: one way to move in every simulation, by finger, stick and tap', () => isolated(async page => {
  await page.setViewportSize({width: 390, height: 844});
  await page.evaluate(async () => {
    await PotScene.load(); document.body.innerHTML = '<div style="height:200px"></div><div class="pot-stage" id="stage"></div><div style="height:2000px"></div>'; scrollTo(0, 0);
    const canvas = document.createElement('canvas'), stage = document.querySelector('#stage'), camera = new THREE.PerspectiveCamera(30, 1, 5, 4000); stage.append(canvas);
    window.view = View3D.create(canvas, () => {}); view.mount(stage, 'a'); view.go({turn: 0, tilt: .5}, true);
    /* Raum 5 × 3 m mit einem Hindernis in der Mitte */
    window.run = seconds => { for (let i = 0; i < seconds * 50; i++) view.frame(camera, .02, {at: [0, 100, 0], far: 900, box: {W: 500, D: 300, H: 240}, walk: {from: {x: 0, z: 130}, free: (x, z) => Math.abs(x) < 230 && Math.abs(z) < 140 && !(Math.abs(x) < 60 && Math.abs(z) < 40), high: [30, 220]}}); return view.state; }; run(.1);
  });
  const cdp = await page.context().newCDPSession(page), touch = (type, ...at) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: at.map(([x, y], id) => ({x, y, id}))}), state = () => page.evaluate(() => run(.02));
  const swipe = async (...path) => { await touch('touchStart', ...path[0]); for (const step of path.slice(1)) await touch('touchMove', ...step); await page.waitForTimeout(80); await touch('touchEnd'); };
  await swipe([[200, 400]], [[200, 430]], [[200, 460]], [[200, 500]]); let now = await state(); assert.ok(now.tilt > .9, `Senkrechtes Wischen kippt: ${now.tilt}`); assert.equal(await page.evaluate(() => scrollY), 0, 'Die Seite scrollt dabei nicht');
  await swipe([[150, 400]], [[190, 400]], [[250, 400]]); assert.ok((await state()).turn < -.6, 'Das Bild folgt dem Finger');
  await swipe([[150, 400], [250, 400]], [[130, 400], [270, 400]], [[100, 400], [300, 400]]); now = await state(); assert.ok(Math.abs(now.zoom - 2) < .2, `Zwei Finger zoomen: ${now.zoom}`);
  assert.equal(await page.getByRole('button', {name: 'Von vorne'}).isVisible(), true); await page.getByRole('button', {name: 'Von vorne'}).click(); now = await page.evaluate(() => run(2)); assert.deepEqual([now.turn, now.tilt, now.zoom], [0, .5, 1]);
  /* Hineingehen: ganzer Bildschirm, Kreis, Hindernis, Tipp auf den Boden */
  await page.getByRole('button', {name: 'Hineingehen'}).click(); await page.evaluate(() => run(1)); assert.deepEqual(await page.locator('#stage').boundingBox(), {x: 0, y: 0, width: 390, height: 844}); assert.equal(await page.evaluate(() => View3D.taken), true, 'Kein Seitenaufbau, solange man im Raum ist');
  const pad = await page.locator('.v3-stick').boundingBox(), middle = [pad.x + pad.width / 2, pad.y + pad.height / 2];
  await touch('touchStart', middle); await touch('touchMove', [middle[0], middle[1] - 60]); now = await page.evaluate(() => run(3)); await touch('touchEnd'); assert.ok(now.me.z > 39 && now.me.z < 45, `Bleibt vor dem Hindernis stehen: ${now.me.z}`);
  await page.evaluate(() => run(1)); await swipe([[100, 300]], [[180, 300]], [[260, 300]]); now = await state(); assert.ok(now.me.yaw > .2, 'Wischen dreht den Kopf');
  const before = now.me; await page.touchscreen.tap(200, 520); now = await page.evaluate(() => run(4)); assert.ok(Math.hypot(now.me.x - before.x, now.me.z - before.z) > 20, 'Ein Tipp auf den Boden geht dorthin');
  await page.getByRole('button', {name: 'Höher'}).press('Enter'); assert.ok((await state()).me.y > before.y);
  assert.ok(await page.locator('#stage button:visible').evaluateAll(list => list.every(button => button.getBoundingClientRect().height >= 44)));
  await page.keyboard.press('Escape'); now = await page.evaluate(() => run(2)); assert.deepEqual([now.mix, now.full, now.turn], [0, false, 0]);
  /* Ein neuer Seitenaufbau lässt die Ansicht stehen, ein anderes Zelt beginnt von vorne. */
  assert.deepEqual(await page.evaluate(() => [view.mount(document.querySelector('#stage'), 'a'), view.mount(document.querySelector('#stage'), 'b')]), [false, true]);
}, {hasTouch: true}));
test('Simulation 2.8: the picture fits its frame on a sharp display', async () => {
  const context = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 3});
  try {
    const page = await context.newPage(); await page.setContent(`<style>${['pot3d.css', 'view3d.css'].map(name => fs.readFileSync(path.join(root, name), 'utf8')).join('')}</style><div class="pot-stage"><canvas class="v3-canvas" width="780" height="1040"></canvas></div>`);
    assert.ok(await page.evaluate(() => { const {clientWidth: w, clientHeight: h, parentElement: box} = document.querySelector('canvas'); return w === box.clientWidth && h === box.clientHeight; }));
  } finally { await context.close(); }
  for (const name of ['pot3d-scene.js', 'light3d-scene.js', 'tent3d-air-scene.js']) { const text = fs.readFileSync(path.join(root, name), 'utf8'); assert.match(text, /View3D\.create\(canvas/); assert.doesNotMatch(text, /onpointer/, `${name}: eigene Gesten`); }
});

/* Zelt A mit vier Pflanzen in der Blüte (Tag 27) und einem früheren Run, dessen Pflanzen im Glas liegen */
const hintSetup=page=>page.evaluate(async()=>{const T=n=>addDays(ymd(),n);
 await put({...get('a'),schedule:'12/12',medium:'Coco'});del('plant');del('log');
 for(let i=1;i<=4;i++)await put({id:'f'+i,type:'plant',name:'Blüte '+i,envId:'a',phases:{flower:T(-26)},created:nowLocal()});
 for(let i=1;i<=2;i++)await put({id:'o'+i,type:'plant',name:'Alt '+i,envId:null,phases:{flower:T(-70),drying:T(-10),curing:T(-4)},created:nowLocal()});
 window.hintLog=(id,ago,o,plantIds=['f1','f2','f3','f4'])=>put({id,type:'log',envId:'a',plantIds,date:T(-ago)+'T12:00',photos:[],acts:[],...o});
 window.hintTask=(id,due,o)=>put({id,type:'task',envId:'a',due:T(due),repeat:0,done:false,...o});
});
const hintRows=page=>page.locator('.overlay .hint-row').evaluateAll(rows=>rows.map(r=>[$('b',r).textContent,$('.hint-text span',r).textContent]));
const hintRow=(page,name)=>page.locator('.overlay .hint-row').filter({hasText:name});

test('Suggestions 2.9: own rhythm and the previous run fill a new entry',()=>isolated(async page=>{
 await hintSetup(page);
 await page.evaluate(async()=>{for(const a of [12,9,6,3])await hintLog('fe'+a,a,{acts:['water','feed'],nutrients:[{name:'Peters',dose:1,unit:'g/L'}]});
  for(const a of [15,8,1])await hintLog('pe'+a,a,{acts:['pest'],pest:{name:'Neemöl'}});
  await hintLog('old1',43,{acts:['net']},['o1','o2']);await hintLog('old2',42,{acts:['train'],training:['Entlauben']},['o1','o2']);await hintLog('old3',42,{acts:['train'],training:['Lollipopping']},['o1','o2']);
  editLog({envId:'a'})});
 assert.deepEqual(await hintRows(page),[['Netz spannen','Letzter Run: Blüte T28, jetzt T27'],['Entlauben und Lollipopping','Letzter Run: Blüte T29, jetzt T27'],['Düngen','Zuletzt vor 3 Tagen, sonst alle 3 Tage']]);
 await hintRow(page,'Entlauben').click();assert.deepEqual(await page.locator('[data-multi=training] .chip.on').allInnerTexts(),['Entlauben','Lollipopping']);assert.ok(await page.locator('[data-act=train].on').isVisible());
 await hintRow(page,'Netz').click();await hintRow(page,'Netz').click();assert.equal(await hintRow(page,'Netz').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('[data-act=net].on').count(),0);
 await page.locator('[data-act=net]').click();assert.equal(await hintRow(page,'Netz').getAttribute('aria-pressed'),'true','Kachel und Vorschlag zeigen denselben Stand');
 assert.equal(await page.evaluate(()=>all('log').filter(l=>l.date.startsWith(ymd())).length),0,'Antippen speichert nichts');
 await saveSheet(page);const log=await page.evaluate(()=>all('log').find(l=>l.date.startsWith(ymd())));assert.deepEqual([log.acts.sort(),log.training,log.plantIds.length],[['net','train'],['Entlauben','Lollipopping'],4]);
 await page.evaluate(()=>editLog({envId:'a'}));assert.deepEqual((await hintRows(page)).map(r=>r[0]),['Düngen'],'Erledigtes erscheint nicht mehr');
 await page.locator('.overlay [name=date]').fill(await page.evaluate(()=>addDays(ymd(),-2)+'T10:00'));assert.ok(!(await hintRows(page)).some(r=>r[0]==='Düngen'),'Am früheren Tag war es noch nicht so weit');
 await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>editLog({envId:'a',acts:['feed']}));assert.equal((await hintRows(page)).some(r=>r[0]==='Düngen'),false,'Die gewählte Aktion ist kein Vorschlag');await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>editLog(get('fe3')));assert.equal(await page.locator('.hint-row').count(),0,'Gespeicherte Einträge bleiben ohne Vorschläge');
}));

test('Suggestions 2.9: a reminder is completed together with the entry',()=>isolated(async page=>{
 await hintSetup(page);
 await page.evaluate(async()=>{await hintTask('ins',0,{title:'🔍 Schädlingskontrolle',act:'inspect',repeat:3});await hintTask('net',-2,{title:'🕸️ Netz spannen'});await hintTask('ec',0,{title:'Runoff EC bei der Gabe messen'});await hintTask('no',0,{title:'Heute nicht düngen'});await hintTask('late',4,{title:'🪴 Umtopfen',act:'transplant'});
  await hintTask('other',0,{title:'🕸️ Netz spannen',envId:'b'});editLog({envId:'a'})});
 assert.deepEqual((await hintRows(page)).map(r=>r[0]),['Netz spannen','Schädlingskontrolle']);
 await hintRow(page,'Netz').click();await hintRow(page,'Schädlingskontrolle').click();assert.match(await page.locator('.toast').last().innerText(),/beim Sichern abgehakt/);
 await page.locator('.overlay [data-s]').click();assert.match(await page.locator('.toast').last().innerText(),/ob du etwas gefunden hast/);assert.equal(await page.evaluate(()=>get('ins').done||get('net').done),false);
 await page.locator('[data-finding-result=none],[data-sec=inspect] .chip').first().click();
 /* Scheitert das Speichern, bleibt alles offen */
 await page.evaluate(()=>{window.realPut=putFormItems;putFormItems=async()=>{throw new Error('voll')}});await page.locator('.overlay [data-s]').click();await page.waitForFunction(()=>!$('.overlay').dataset.saving);assert.equal(await page.locator('.overlay').count(),1);assert.equal(await page.evaluate(()=>get('net').done),false);
 await page.evaluate(()=>{putFormItems=realPut});await saveSheet(page);
 const state=await page.evaluate(()=>{const log=all('log').find(l=>l.date.startsWith(ymd()));return{acts:log.acts.sort(),finding:log.finding.result,net:get('net').logId===log.id&&get('net').done,ins:get('ins').logId===log.id&&get('ins').done,next:all('task').find(t=>t.act==='inspect'&&!t.done).due===addDays(ymd(),3),rest:['ec','no','late','other'].some(id=>get(id).done),logs:all('log').filter(l=>l.date.startsWith(ymd())).length}});
 assert.deepEqual(state,{acts:['inspect','net'],finding:'none',net:true,ins:true,next:true,rest:false,logs:1});
 await page.evaluate(async()=>{await hintTask('p',0,{title:'🐞 Abwehrmittel',act:'pest',pestId:'spray-spruzit'});await hintTask('u',1,{title:'Umtopfen'});editLog({envId:'a'})});
 await hintRow(page,'Abwehrmittel').click();assert.equal(await page.locator('[name=p_name]').inputValue(),'Spruzit Konzentrat');await hintRow(page,'Umtopfen').click();await page.locator('[data-act=transplant]').click();await page.locator('.overlay [data-env=b]').click();
 assert.equal(await hintRow(page,'Abwehrmittel').count(),0,'Anderes Zelt, andere Vorschläge');await page.locator('.overlay [data-x]').click();
 assert.equal(await page.evaluate(()=>get('p').done||get('u').done),false);
}));

test('Suggestions 2.9: new reminders get a useful date and nothing planned twice',()=>isolated(async page=>{
 await hintSetup(page);
 await page.evaluate(async()=>{await hintLog('fe',3,{acts:['water','feed']});await hintLog('i',2,{acts:['inspect'],finding:{result:'none'}});await hintLog('old',33,{acts:['net']},['o1','o2']);await hintLog('c',1,{acts:['env'],env:{temp:24,rh:70}},[]);editTask(null,'a')});
 const day=n=>page.evaluate(n=>fmtDay(addDays(ymd(),n)),n);
 assert.deepEqual(await hintRows(page),[['Schädlingskontrolle',`${await day(5)} · Zuletzt vor 2 Tagen, am besten alle 7 Tage`],['Netz spannen',`${await day(11)} · Letzter Run: Blüte T38, jetzt T27`],['Klima nachmessen','Heute · Zuletzt 24 °C und 70 %: RLF zu hoch']]);
 await hintRow(page,'Schädlingskontrolle').click();assert.deepEqual(await page.evaluate(()=>[$('.overlay [name=title]').value,$('#tact .on').dataset.a,$('.overlay [name=due]').value===addDays(ymd(),5),$('.overlay [name=env]').value]),['🔍 Schädlingskontrolle','inspect',true,'a']);
 await page.locator('.overlay [name=title]').fill('Eigener Titel');assert.equal(await hintRow(page,'Schädlingskontrolle').getAttribute('aria-pressed'),'false');
 await hintRow(page,'Netz').click();assert.equal(await page.evaluate(()=>all('task').length),0);await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>{const t=all('task')[0];return[t.title,t.act,t.due===addDays(ymd(),11),t.envId]}),['🕸️ Netz spannen',null,true,'a']);
 await page.evaluate(()=>{go({v:'today'});editTask(null,null)});await page.locator('.overlay [name=env]').selectOption('');let rows=await hintRows(page);assert.equal(rows.some(r=>/Netz/.test(r[0])),false,'Schon geplant');assert.equal(rows[0][0],'Klima nachmessen · Zelt A');
 await page.locator('.overlay .hint-row').first().click();assert.equal(await page.locator('.overlay [name=env]').inputValue(),'a');await page.locator('.overlay [data-x]').click();
 const fixed=await page.evaluate(()=>{const d=addDays(ymd(),9);editTask(null,'a',d);return d});await hintRow(page,'Schädlingskontrolle').click();assert.equal(await page.locator('.overlay [name=due]').inputValue(),fixed,'Der Tag aus dem Kalender bleibt');await page.locator('.overlay [data-x]').click();
 /* Anzucht im Wachstum und ein leeres Blühzelt */
 await page.evaluate(async()=>{await put({id:'n',type:'env',kind:'nursery',name:'Anzucht'});await put({id:'v',type:'plant',name:'V',envId:'n',phases:{veg:addDays(ymd(),-20)},created:nowLocal()});await hintLog('nf',1,{envId:'n',acts:['inspect'],finding:{result:'sure',pests:['spiderMites'],level:'spots'}},['v']);editTask(null,'n')});
 rows=await hintRows(page);assert.match(rows[0][1],/bei einem Befund alle 3 Tage/);assert.equal(rows[1][0],'Umzug nach Zelt B');await hintRow(page,'Umzug').click();assert.equal(await page.locator('.overlay [name=due]').inputValue(),'');await page.locator('.overlay [data-x]').click();
 await page.evaluate(()=>editTask(all('task')[0]));assert.equal(await page.locator('.hint-row').count(),0);
}));

test('Suggestions 2.9: room forms finish open tasks and keep the reason of a suggestion',()=>isolated(async page=>{
 await page.evaluate(async()=>{await put({id:'rt',type:'roomTodo',title:'Belüftung prüfen',category:'Belüftung',due:addDays(ymd(),2),done:false,archived:false,created:nowLocal()});await put({id:'far',type:'roomTodo',title:'Regal bauen',category:'Montage',due:addDays(ymd(),40),done:false,archived:false,created:nowLocal()});
  await put({id:'eq',type:'roomEquipment',name:'pH-Meter',category:'meter'});go({v:'roomTodos'});editRoomLog()});
 assert.deepEqual((await hintRows(page)).map(r=>r[0]),['Belüftung prüfen','Messgeräte kalibrieren']);
 await hintRow(page,'Belüftung').click();assert.equal(await page.locator('.overlay [name=category]').inputValue(),'Belüftung');await page.locator('.overlay [name=note]').fill('Alles frei');await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>{const l=all('roomLog');return[l.length,l[0].todoId,l[0].note,get('rt').done,get('rt').roomLogId===l[0].id,get('far').done]}),[1,'rt','Alles frei',true,true,false]);
 await page.evaluate(()=>editRoomTodo());assert.deepEqual((await hintRows(page)).map(r=>r[0]),['Messgeräte kalibrieren']);await hintRow(page,'Messgeräte').click();await saveSheet(page);
 assert.deepEqual(await page.evaluate(()=>{const t=roomTodos().find(t=>t.title==='Messgeräte kalibrieren');return[t.hintKey,t.category,t.due===ymd()]}),['equipment:meter','Messgeräte',true]);
 await page.evaluate(()=>editRoomLog(null,{title:'Aufräumen'}));assert.equal(await page.locator('.hint-row').count(),0);
}));

test('Suggestions 2.9: readable rows without overflow in both color modes',()=>isolated(async page=>{
 await hintSetup(page);await page.evaluate(async()=>{await hintTask('ins',0,{title:'🔍 Schädlingskontrolle',act:'inspect'});await hintLog('old2',43,{acts:['train'],training:['Entlauben','Lollipopping']},['o1','o2'])});
 for(const width of [320,390,1280])for(const theme of ['light','dark']){await page.setViewportSize({width,height:844});for(const form of ['editLog({envId:"a"})','editTask(null,"a")']){
  await page.evaluate(({theme,form})=>{setTheme(theme);eval(form)},{theme,form});const row=page.locator('.hint-row').first();await row.waitFor();const box=await page.locator('.hint-row').evaluateAll(rows=>rows.map(r=>({h:r.offsetHeight,over:r.scrollWidth>r.clientWidth})));
  assert.ok(box.every(b=>b.h>=44&&!b.over),`${width} ${theme}`);assert.equal(await page.locator('.overlay .sbody').evaluate(e=>e.scrollWidth<=e.clientWidth),true);await row.focus();await page.keyboard.press('Enter');assert.equal(await row.getAttribute('aria-pressed'),'true');await page.locator('.overlay [data-x]').click()}}
}));

test('Lampenabstand je Pflanze bleibt nach einem Zeltwechsel im bisherigen Zelt', () => isolated(async page => {
  await page.evaluate(async () => {
    await put({...get('a'), size:'240x120x200', medium:'Coco', lamps:[{id:'led',enabled:true,maxWatt:400}]});
    await put({...get('b'), size:'240x120x200', medium:'Coco'});
    await put({...get('plant'), pot:'11 L'});
    await put({...get('plant'), id:'second', name:'Zweite Pflanze'});
    tab('today');
  });
  async function measure(plant, value) {
    await page.evaluate(() => { editLog({envId:'a', acts:['measure'],lampGapEntry:true}); });
    await page.locator('[name=lampGapPlant]').selectOption(plant);
    await page.locator('[name=lampGap]').fill(String(value));
    await saveSheet(page);
  }
  await measure('',45);
  await measure('plant',35);
  await measure('second',50);
  const data = await page.evaluate(() => {
    const env=get('a'), model=lightData(env), tent=lightTent(model);
    return {common:tentLampDistance(env).value, distances:Object.fromEntries(tent.pots.map(p=>[p.id,tent.lamps[0].y - p.H - p.plantH]))};
  });
  assert.equal(data.common,45);
  assert.ok(Math.abs(data.distances.plant-35)<1);
  assert.ok(Math.abs(data.distances.second-50)<1);
  await page.evaluate(() => { editLog({envId:'a', plantIds:['plant'], acts:['move']}); });
  await page.locator('[name=moveTo]').selectOption('b');
  await saveSheet(page);
  assert.deepEqual(await page.evaluate(() => ({
    target:get('plant').envId, stays:get('second').envId,
    history:logsOfPlant('plant').some(log=>log.lampGap===35),
    destinationReading:tentPlantLayout(get('b'),tentSpace(get('b')))[0].lampReading,
  })), {target:'b',stays:'a',history:true,destinationReading:null});
}));

test('Audit climate tiles and references', () => isolated(async page => {
 const result=await page.evaluate(async()=>{
  const e={...get('a'),size:'120x120x200',lamps:[{id:'one',enabled:true,maxWatt:200}]};
  await put(e);
  const old=addDays(ymd(),-1)+'T10:00',today=addDays(ymd(),-1)+'T10:15';
  await put({type:'log',id:'ref',envId:e.id,plantIds:[],date:old,acts:['env'],photos:[],env:{temp:23,rh:58,lightState:'on',measurePoint:{name:'Spitzenhöhe',role:'reference',x:60,y:95,z:60}}});
  await put({type:'log',id:'chk',envId:e.id,plantIds:[],date:today,acts:['env'],photos:[],env:{temp:30,rh:45,lightState:'on',measurePoint:{name:'Über der Wanne',role:'check',x:60,y:18,z:60}}});
  const first={tile:lastClimate(e).id,ref:airData(e).tent.day.date,html:climLine(e)};
  const later=addDays(ymd(),-1)+'T10:30';
  await put({type:'log',id:'generic',envId:e.id,plantIds:[],date:later,acts:['env'],photos:[],env:{temp:26,rh:50,lightState:'on'}});
  const displaced=airData(e).tent.day;
  editLog(get('ref'));
  return {first,displaced};
 });
 assert.equal(result.first.tile,'ref');
 assert.match(result.first.html,/23/);
 assert.doesNotMatch(result.first.html,/Über der Wanne/);
 assert.deepEqual(result.displaced.point,{x:0,y:95,z:0});
 assert.ok(await page.locator('.overlay [name=temp]').isVisible());
 await page.locator('.overlay [name=y]').fill('90'); await saveSheet(page); assert.equal(await page.evaluate(()=>get('ref').env.measurePoint.y),90);
}));

test('Audit comparison after saved lamp change', () => isolated(async page => {
 await airTent(page);
 const result=await page.evaluate(async()=>{
  const env=get('air'),date=addDays(ymd(),-1)+'T14:15';
  await put({type:'log',id:'check',envId:env.id,plantIds:[],date,acts:['env'],photos:[],env:{temp:24,rh:56,lightState:'on',measurePoint:{name:'Kontrollpunkt',role:'check',x:90,y:66,z:40}}});
  const updated=effectiveLamps(env).map(lamp=>({...lamp,percent:40}));
  await putFormItems(lightingRecords(get('air'),updated,nowLocal(),plantsIn('air').map(p=>p.id)));
  const d=airData(get('air'));
  return [d.tent.watt,airWatt(d.current),d.checks.on.length];
 });
 assert.deepEqual(result,[400,200,0]);
}));

test('Audit control rows do not invalidate ventilation variants', () => isolated(async page => {
 await airTent(page);
 const result=await page.evaluate(async()=>{
  const env=get('air'),before=airData(env);
  await put({type:'log',id:'extra-check',envId:env.id,plantIds:[],date:before.tent.day.date,acts:['env'],photos:[],env:{temp:24,rh:56,lightState:'on',measurePoint:{name:'Check',role:'check',x:90,y:66,z:40}}});
  const after=airData(env);
  return [before.waysKey===after.waysKey,before.checksKey!==after.checksKey,after.checks.on.length];
 });
 assert.deepEqual(result,[true,true,1]);
}));

test('Audit legacy and invalid backup dates', () => isolated(async page => {
 const dates=['2024-02-29','2026-02-29','2026-12-29T18:20','2026-12-29T18:20:30.000Z','2026-12-29T24:00','2026-00-29'];
 assert.deepEqual(await page.evaluate(list=>list.map(date=>usableRecord({id:'record',type:'entry',date})),dates),[true,false,true,true,false,false]);
}));

test('Audit daytime reference and lamp model limit are labeled accurately', () => isolated(async page => {
 await airTent(page);
 await page.evaluate(async () => {await del('air-day'); openSimPart('air','air');});
 assert.match(await page.locator('.pot-empty').first().innerText(),/Referenzmessung bei Licht an/);
 await page.evaluate(async () => {
  await put({type:'log',id:'distance',envId:'air',plantIds:[],date:nowLocal(),acts:['measure'],lampGap:190,photos:[]});
  openSimPart('light','air');
 });
 const distance=await page.evaluate(()=>{const data=lightData(get('air'));return [data.lampDistance.value,lightGap(data)]});
 assert.equal(distance[0],190);
 assert.ok(distance[1]<190);
 assert.match(await page.locator('[data-light-basis]').textContent(),/Modellgrenze · Messwert 190 cm/);
}));

test('Audit delete-all storage failure with simulated cloud', () => isolated(async page => {
 await page.evaluate(()=>{
  session={user:{id:'fixture-account'}};
  sb={from:()=>({update:()=>({eq:async()=>({error:null})})}),storage:{from:()=>({list:async()=>({data:[{name:'fixture.webp'}]}),remove:async()=>({data:null,error:{message:'Dienst nicht verfügbar'}})})}};
  window.auditWipe=wipe();
 });
 await answerDialog(page,'ok');
 const result=await page.evaluate(async()=>{await window.auditWipe;return {remaining:mem.items.size,sync:outbox.size,error:document.querySelector('.toast')?.textContent||''}});
 assert.ok(result.remaining>0);
 assert.match(result.error,/Cloud-Löschung unvollständig/);
}));

test('Audit damaged calendar date in synthetic backup records', () => isolated(async page => {
 const result=await page.evaluate(()=>{
   const row={id:'bad-date',type:'log',date:'2026-99-31T12:00',acts:[]};
   let formats=true;
   try {fmtShort(row.date)} catch {formats=false}
   return {accepted:usableRecord(row),formats};
 });
 assert.deepEqual(result,{accepted:false,formats:false});
}));

(async () => {
  const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  let failed = 0;
  try {
    for (const { name, run } of tests) {
      try { await run(); console.log(`PASS ${name}`); }
      catch (error) { failed++; console.error(`FAIL ${name}\n${error.stack}`); }
    }
  } finally { await browser.close(); }
  console.log(`${tests.length - failed}/${tests.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
