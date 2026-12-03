const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tests = [];
const test = (name, run) => tests.push({ name, run });
let browser;
async function isolated(run) {
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin !== 'http://jonny.test') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const localPath = path.join(root, file);
    if (!localPath.startsWith(root + path.sep) || !fs.existsSync(localPath)) return route.fulfill({ status: 404 });
    const contentType = file.endsWith('.html') ? 'text/html' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.webp') ? 'image/webp' : 'application/octet-stream';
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
    assert.deepEqual(errors, [], 'Keine unbehandelten Browserfehler');
  } finally { await context.close(); }
}

// Parse every inline script as well as the service worker before browser work.
test('JavaScript syntax', async () => {
  for (const script of appSource.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(script[1]);
  new vm.Script(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'));
});
test('Navigation, views and light/dark layouts', () => isolated(async page => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ['light', 'dark']) {
      for (const route of [{ v: 'today' }, { v: 'garden' }, { v: 'gallery' }, { v: 'more' }, { v: 'cal' }, { v: 'mixes' }, { v: 'strains' }, { v: 'pests' }, { v: 'archive' }, ...['plants', 'log', 'charts', 'gallery', 'equip'].map(tab => ({ v: 'env', id: 'a', tab })), ...['log', 'charts', 'gallery', 'info'].map(tab => ({ v: 'plant', id: 'plant', tab }))]) {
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
  await page.locator('.overlay [data-s]').click();
  const eid = await page.evaluate(() => envs().find(e => e.name === 'Neues Zelt <A>').id);
  await page.evaluate(id => editPlant(null, id), eid);
  await page.locator('.overlay [name=name]').fill('Neue Pflanze');
  await page.locator('.overlay [data-s]').click();
  await page.reload();
  await page.locator('.tabbar').waitFor();
  assert.ok(await page.evaluate(id => all('plant').some(p => p.name === 'Neue Pflanze' && p.envId === id), eid));
}));
test('Changing a task tent clears its old plant scope', () => isolated(async page => {
  await page.evaluate(async () => { await put({ id: 'task', type: 'task', title: 'Kontrolle', envId: 'a', plantIds: ['plant'], done: false }); editTask(get('task')); });
  await page.locator('.overlay [name=env]').selectOption('b');
  await page.locator('.overlay [data-s]').click();
  assert.equal(await page.evaluate(() => get('task').envId), 'b');
  assert.ok(await page.evaluate(() => !get('task').plantIds?.length), 'Alte Pflanzenauswahl darf nicht im neuen Zelt verbleiben');
}));
test('Editing a curing plant keeps its location', () => isolated(async page => {
  await page.evaluate(() => editPlant(get('jar')));
  await page.locator('.overlay [name=notes]').fill('Neue Notiz');
  await page.locator('.overlay [data-s]').click();
  assert.equal(await page.evaluate(() => get('jar').envId), null, 'Bearbeiten darf keine Pflanze aus den Gläsern in ein Zelt verschieben');
}));
test('Curing notes keep their plant and no-tent context', () => isolated(async page => {
  await page.evaluate(() => editLog({ envId: null, plantIds: ['jar'] }));
  await page.locator('.overlay [name=note]').fill('Curing-Kontrolle');
  await page.locator('.overlay [data-s]').click();
  assert.deepEqual(await page.evaluate(() => { const l = all('log').find(l => l.note === 'Curing-Kontrolle'); return [l.envId, l.plantIds]; }), [null, ['jar']]);
}));
test('Feeding editor preserves the configured measurements without water volume', () => isolated(async page => {
  await page.evaluate(() => editLog({ envId: 'a', acts: ['feed'] }));
  assert.equal(await page.locator('.overlay [name=w_amount]').isVisible(), false, 'Beim Düngen bleibt die Wassermenge wie festgelegt verborgen');
  assert.equal(await page.locator('.overlay [name=w_ph]').inputValue(), '5.8');
  assert.equal(await page.locator('.overlay [name=w_ecin]').inputValue(), '500');
  await page.locator('.overlay [name=nname]').fill('Testdünger');
  await page.locator('.overlay [name=ndose]').fill('2');
  await page.locator('.overlay [name=w_ec]').fill('1400');
  await page.locator('.overlay [data-s]').click();
  await page.reload(); await page.locator('.tabbar').waitFor();
  assert.deepEqual(await page.evaluate(() => { const l = all('log').find(l => l.acts.includes('feed')); return [l.water.ph, l.water.ec, l.nutrients[0].dose]; }), [5.8, 1400, 2]);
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
  await page.locator('.overlay [data-s]').click();
  assert.ok(await page.evaluate(() => { const t = get('task'); return t.done && get(t.logId)?.acts.includes('feed') && get(t.nextId)?.due === addDays(t.due, 7); }));
  await page.evaluate(() => toggleTask('task'));
  assert.equal(await page.evaluate(() => all('task').length), 1);
  assert.equal(await page.evaluate(() => all('log').filter(l => l.acts.includes('feed')).length), 0);
}));
test('Direct task actions and plain reminders can complete and undo', () => isolated(async page => {
  await page.evaluate(async () => {
    await put({ id: 'mix', type: 'mix', name: 'Testmix', items: [{ name: 'Testdünger', dose: 2, unit: 'ml/L' }] });
    await put({ id: 'direct', type: 'task', title: 'Düngen', act: 'feed', envId: 'a', mixId: 'mix', done: false });
    await put({ id: 'plain', type: 'task', title: 'Kontrolle', done: false, due: ymd(), repeat: 1 });
    toggleTask('direct'); toggleTask('plain');
  });
  assert.ok(await page.evaluate(() => get('direct').done && get(get('direct').logId)?.mixName === 'Testmix'));
  assert.ok(await page.evaluate(() => get('plain').done && get(get('plain').nextId)?.due === addDays(ymd(), 1)));
  await page.evaluate(() => { toggleTask('direct'); toggleTask('plain'); });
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
  await page.locator('.overlay [data-s]').click();
  assert.ok(await page.evaluate(() => get('task').done && get(get('task').logId)?.env?.temp === 24));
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
  await page.locator('.overlay [data-s]').click();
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
  const worker = { addEventListener: (name, cb) => listeners[name] = cb, skipWaiting() {}, clients: { claim() {} }, location: { origin: 'https://jonny.test' } };
  const context = { self: worker, URL, Promise, caches: { open: async () => ({ put: async (...args) => writes.push(args) }), match: async () => fallback }, fetch: async () => new Response('Service unavailable', { status: 503 }) };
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
