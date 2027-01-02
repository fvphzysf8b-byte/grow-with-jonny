/* Integration check against the actual app, including its offline cache. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json' };

(async () => {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(root + path.sep)) return res.writeHead(404).end();
    try {
      let data = await fs.readFile(file);
      if (url.pathname === '/simulations/botany/index.html') {
        // Hosting can append an extra script to the document it serves.
        data = data.toString().replace('</body>',
          '<script>window.unrelatedHostScript = true</script><script src="/unrelated-host-script.js"></script></body>');
      }
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const ctx = await browser.newContext({ viewport: {width: 390, height: 844}, hasTouch: true });
    // The test uses an empty local profile and never connects to cloud services.
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
    });
    const errors = [];
    const page = await ctx.newPage();
    page.setDefaultTimeout(35000);
    page.on('pageerror', error => { console.error(error.message); errors.push(error.message); });
    page.on('console', message => {
      if (message.type() === 'error' && /shader|THREE|content security policy/i.test(message.text())) { console.error(message.text().slice(0, 900)); errors.push(message.text()); }
    });
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.evaluate(() => navigator.serviceWorker.register('/sw.js').then(() => true));
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.locator('.tabbar').getByRole('button', { name: 'Mehr' }).click();
    await page.locator('[data-simulation-link]').click();
    await page.getByRole('button', { name: 'Botany öffnen' }).click();
    const frame = page.frameLocator('[data-botany-frame]');
    await frame.locator('[data-botany-ready=true]').waitFor().catch(async error => {
      console.error(await page.locator('[data-botany-load]').textContent());
      console.error(await frame.locator('head').evaluate(head => head.innerHTML.slice(0,400)).catch(() => 'Kein Frame-Dokument'));
      throw error;
    });
    assert.equal(await frame.locator('#canvas-container canvas').count(), 1);
    assert.equal(await frame.locator('body').evaluate(() => window.unrelatedHostScript), undefined);
    assert.equal(await frame.locator('#toggleLeftBtn').getAttribute('aria-expanded'), 'false');
    await frame.locator('#toggleLeftBtn').click();
    assert.equal(await frame.locator('#toggleLeftBtn').getAttribute('aria-expanded'), 'true');
    await frame.locator('#toggleRightBtn').click();
    assert.equal(await frame.locator('#toggleLeftBtn').getAttribute('aria-expanded'), 'false');
    await frame.locator('#toggleRightBtn').focus();
    await page.keyboard.press('Escape');
    assert.equal(await frame.locator('#toggleRightBtn').getAttribute('aria-expanded'), 'false');
    await frame.locator('#toggleLeftBtn').click();
    assert.ok(await frame.getByRole('slider', {name:'Licht (vom Ziel)',exact:true}).isVisible());
    // Licht nur in Prozent des Ziels, nie PPFD oder DLI
    assert.doesNotMatch(await frame.locator('body').evaluate(body=>{const copy=body.cloneNode(true);copy.querySelectorAll('script,style').forEach(node=>node.remove());return copy.textContent}), /PPFD|DLI/);
    assert.deepEqual(await frame.locator('input[type=range]').evaluateAll(inputs=>inputs.filter(input=>!input.labels.length&&!input.getAttribute('aria-label')).map(input=>input.id)),[]);
    await frame.locator('#toggleLeftBtn').click();
    // Die Zeitleiste liegt unten im Rahmen: erst die Seite dorthin schieben
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await frame.locator('[data-day="26"]').click();
    assert.equal(await frame.locator('#headerDay').textContent(), '26');
    console.log('Botany: Navigation, WebGL, Panelwechsel und Stadienauswahl geprüft.');
    const controls = frame.locator('#daySlider');
    await controls.fill('42');
    assert.equal(await frame.locator('#headerDay').textContent(), '42');
    await page.evaluate(() => renderCloud());
    assert.equal(await controls.inputValue(), '42');
    await frame.locator('[data-time-mode="live"]').click();
    assert.equal(await frame.locator('#btnSpeed').isVisible(), false);
    await frame.locator('body').evaluate(() => {
      const now = Date.now.bind(Date);
      window.testClockOffset = 0;
      Date.now = () => now() + window.testClockOffset;
    });
    await frame.locator('#btnPlayPause').click();
    await frame.locator('body').evaluate(() => { window.testClockOffset += 86400000; });
    await frame.locator('#headerDay').filter({ hasText: /^43$/ }).waitFor();
    assert.match(await frame.locator('#timeElapsed').textContent(), /^24:00:/);
    await frame.locator('#btnPlayPause').click();
    const paused = await frame.locator('#timeElapsed').textContent();
    await frame.locator('body').evaluate(() => { window.testClockOffset += 86400000; });
    assert.equal(await frame.locator('#timeElapsed').textContent(), paused);
    await frame.locator('[data-time-mode="lapse"]').click();
    await controls.fill('42');
    await frame.locator('#btnPlayPause').click();
    await frame.locator('#headerDay').filter({ hasNotText: /^42$/ }).waitFor();
    await frame.locator('#btnPlayPause').click();
    await frame.locator('#sceneModes [data-view="ppfd"]').click();
    await frame.locator('#heatmapLegend').waitFor();
    await frame.locator('#sceneModes [data-view="sss"]').click();
    if (process.env.BOTANY_SCREENSHOT) {
      for (const [day, phase] of [[7, 'keimling'], [26, 'vegetativ'], [62, 'bluete']]) {
        await frame.locator(`[data-day="${day}"]`).click();
        await frame.locator('#canvas-container canvas').screenshot({
          path: process.env.BOTANY_SCREENSHOT.replace(/\.png$/, `-${phase}.png`),
        });
      }
    }
    await page.setViewportSize({width:1600,height:950});
    await frame.locator('#toggleLeftBtn').click();
    await frame.locator('#toggleRightBtn').click();
    assert.equal(await frame.locator('#toggleLeftBtn').getAttribute('aria-expanded'), 'true');
    await page.setViewportSize({width:320,height:680});
    await frame.locator('#toggleLeftBtn[aria-expanded=false]').waitFor();
    assert.equal(await frame.locator('#toggleRightBtn').getAttribute('aria-expanded'),'false');
    await page.locator('[data-sim="light"]').click();
    assert.equal(await page.locator('[data-botany-frame]').count(), 0);
    console.log('Botany: Regler, Zeitraffer, Cloud-Neuaufbau und Verlassen geprüft.');
    await ctx.setOffline(true);
    // Reload to verify disk caching, not just the in-memory frame bundle.
    await page.reload();
    await page.locator('.tabbar').getByRole('button', { name: 'Mehr' }).click();
    await page.locator('[data-simulation-link]').click();
    await page.locator('[data-sim="botany"]').click();
    await frame.locator('[data-botany-ready=true]').waitFor();
    assert.deepEqual(errors, []);
    console.log('Botany: Navigation, WebGL, mobile Bedienung, Zeitraffer, Cloud-Neuaufbau und Offline geprüft.');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
