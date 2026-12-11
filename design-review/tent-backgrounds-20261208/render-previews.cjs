const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const http=require('node:http');
const {spawn}=require('node:child_process');
const os=require('node:os');
const root=path.resolve(__dirname,'../..');
const variants=[['oxford','1 · Oxfordstoff & Reißverschluss','Robuste Außenhaut mit Webstruktur, Nähten und Zipper'],['mylar','2 · Silbernes Diamant-Innenfutter','Reflektierende Zeltwand mit deutlicher Materialstruktur'],['door','3 · Zeltkante mit Innenfutter','Schwarzer Außenstoff und silberne Innenwand kombiniert']];
(async()=>{
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');const p=path.join(root,u.pathname==='/'?'index.html':u.pathname.slice(1));
  if(!p.startsWith(root+path.sep)||!fs.existsSync(p)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',p.endsWith('.html')?'text/html':p.endsWith('.js')?'application/javascript':p.endsWith('.webp')?'image/webp':p.endsWith('.png')?'image/png':'application/octet-stream');res.end(fs.readFileSync(p));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'gwj-tent-preview-'));
 const browser=spawn('/Applications/Comet.app/Contents/MacOS/Comet',['--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 let ws;const pending=new Map();let seq=0;const errors=[];
 try{
  const activeFile=path.join(profile,'DevToolsActivePort');
  for(let i=0;!fs.existsSync(activeFile)&&i<100;i++)await new Promise(r=>setTimeout(r,100));
  const port=fs.readFileSync(activeFile,'utf8').split('\n')[0];
  const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text)};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
  const evaluate=async(fn,arg)=>{const r=await send('Runtime.evaluate',{expression:'('+fn.toString()+')('+JSON.stringify(arg)+')',awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://*']});await send('Emulation.setDeviceMetricsOverride',{width:665,height:820,deviceScaleFactor:1,mobile:false});await send('Emulation.setTimezoneOverride',{timezoneId:'Europe/Berlin'});
  const page={evaluate,addStyleTag:({content})=>evaluate(content=>{const s=document.createElement('style');s.textContent=content;document.head.appendChild(s)},content)};
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  for(let i=0;i<100;i++){if(await evaluate(()=>!!document.querySelector('.tabbar')))break;await new Promise(r=>setTimeout(r,100))}
  await page.evaluate(async()=>{
   await put({id:'preview-a',type:'env',kind:'grow',name:'Blühzelt 1',schedule:'12/12',lightOn:'17:00',lightOff:'05:00',colorTone:'teal',order:0,lamps:[{id:'p-lamp',name:'LED 720',maxWatt:720,dimmable:true,percent:100,enabled:true}]});
   for(let i=0;i<11;i++)await put({id:'preview-p'+i,type:'plant',name:'Pflanze '+(i+1),envId:'preview-a',phases:{flower:addDays(ymd(),-23)}});
   await put({id:'preview-climate',type:'log',envId:'preview-a',plantIds:[],date:addDays(ymd(),-1)+'T19:02',acts:['env'],env:{temp:24,rh:45},photos:[]});
   setTheme('light');
  });
  const fixtureEvidence=await page.evaluate(()=>({authenticated:!!session,plantIds:all('plant').map(p=>p.id),plantNames:all('plant').map(p=>p.name),environmentIds:all('env').map(e=>e.id),logIds:all('log').map(l=>l.id)}));
  assert.equal(fixtureEvidence.authenticated,false);assert.equal(fixtureEvidence.plantIds.length,11);assert.ok(fixtureEvidence.plantIds.every(id=>id.startsWith('preview-p')));assert.ok(fixtureEvidence.plantNames.every(name=>/^Pflanze \d+$/.test(name)));assert.deepEqual(fixtureEvidence.environmentIds,['preview-a']);assert.deepEqual(fixtureEvidence.logIds,['preview-climate']);
  fs.writeFileSync(path.join(__dirname,'fixture-evidence.json'),JSON.stringify({freshTemporaryBrowserProfile:true,allHttpsNetworkBlockedBeforeLoadingApp:true,source:'Explicit synthetic fixture objects in render-previews.cjs; no user account, existing browser profile or database export is read.',...fixtureEvidence},null,2));
  await page.addStyleTag({content:`
   body{background:#fbf9fd!important}.preview-wrap{padding:18px 15px 14px;width:665px;box-sizing:border-box;background:#fbf9fd}.preview-heading{margin:0 0 15px;display:flex;align-items:end;justify-content:space-between;gap:12px}.preview-heading h1{font-size:23px;margin:0 0 4px;line-height:1.2}.preview-heading p{font-size:13px;margin:0;color:var(--muted)}.preview-tag{font-size:11px;font-weight:700;color:#66746d;white-space:nowrap;letter-spacing:.08em}.preview-wrap .egrid{margin:0}.preview-palette{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px}.preview-swatch{height:92px;border-radius:12px;padding:12px 8px;display:flex;align-items:end;font-size:12px;font-weight:700;color:var(--tent-ink);box-sizing:border-box;border:1px solid var(--tent-edge);border-top:4px solid var(--tent-ink)}.preview-footer{font-size:12px;color:#627181;margin:12px 2px 0}.preview-wrap .tent-surface{background-color:var(--tent-bg)!important;background-image:linear-gradient(color-mix(in srgb,var(--tent-bg) 16%,transparent),color-mix(in srgb,var(--tent-bg) 16%,transparent)),var(--preview-texture)!important;background-blend-mode:normal,luminosity!important;background-size:cover!important;background-position:center!important}
  `});
  await page.addStyleTag({content:`
   .preview-wrap .ehead{background:color-mix(in srgb,var(--tent-bg) 94%,white);padding:9px 10px;border-radius:12px;margin-bottom:10px;box-sizing:border-box}.preview-wrap .ehead .grow1>.muted.small{padding:3px 0 0;margin-top:3px;background:transparent}.preview-swatch span{padding:3px 4px;background:var(--tent-bg);border-radius:5px}.preview-wrap .tent-surface{background-image:linear-gradient(color-mix(in srgb,var(--tent-bg) 24%,transparent),color-mix(in srgb,var(--tent-bg) 24%,transparent)),var(--preview-texture)!important}
   #app[data-material=oxford] .tent-surface{background-image:linear-gradient(90deg,color-mix(in srgb,var(--tent-bg) 46%,transparent),color-mix(in srgb,var(--tent-bg) 62%,transparent) 65%,color-mix(in srgb,var(--tent-bg) 8%,transparent)),var(--preview-texture)!important;background-blend-mode:normal,normal!important}
  `});
  for(const [id,title,sub]of variants){
   await page.evaluate(({id,title,sub})=>{
    const app=document.getElementById('app');
    app.dataset.material=id;
    app.style.setProperty('--preview-texture',`url('/design-review/tent-backgrounds-20261208/${id}.webp')`);
    app.innerHTML=`<main class="preview-wrap"><div class="preview-heading"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><span class="preview-tag">VORSCHAU</span></div><div class="egrid">${envCard(get('preview-a'),false)}</div><div class="preview-palette">${[['teal','Blühzelt 1'],['indigo','Blühzelt 2'],['olive','Anzucht'],['brown','Trockenzelt']].map(([tone,name])=>`<div class="tent-surface preview-swatch" data-tone="${tone}"><span>${name}</span></div>`).join('')}</div><p class="preview-footer">Von echten Zeltmaterialien inspiriert · helle Leseflächen · vorhandene Zeltfarben</p></main>`;
    applyColorRoles(app);
   },{id,title,sub});
   await page.evaluate(()=>Promise.all([...document.querySelectorAll('.ui-symbol')].map(n=>n.decode().catch(()=>{}))));
   await page.evaluate(async id=>{const im=new Image();im.src='/design-review/tent-backgrounds-20261208/'+id+'.webp';await im.decode()},id);
   const clip=await evaluate(()=>{const r=document.querySelector('.preview-wrap').getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,scale:1}});
   const shot=await send('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});fs.writeFileSync(path.join(__dirname,'preview-'+id+'.png'),Buffer.from(shot.data,'base64'));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  assert.deepEqual(errors,[]);console.log('Rendered three card previews with existing UI, four tent colors and no page errors.');
 }finally{if(ws)ws.close();browser.kill();server.close();setTimeout(()=>{try{fs.rmSync(profile,{recursive:true,force:true})}catch{}},300)}
})().catch(e=>{console.error(e);process.exitCode=1});
