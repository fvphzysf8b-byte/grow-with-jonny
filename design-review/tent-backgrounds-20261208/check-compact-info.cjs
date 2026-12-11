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
  await send('Page.addScriptToEvaluateOnNewDocument',{source:'if(navigator.serviceWorker)navigator.serviceWorker.register=()=>new Promise(()=>{})'});await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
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
  await page.evaluate(async()=>{
   await put({id:'preview-b',type:'env',kind:'grow',name:'Blühzelt 2',schedule:'12/12',lightOn:'17:00',lightOff:'05:00',colorTone:'indigo',order:1,planId:'preview-plan'});
   await put({id:'preview-c',type:'env',kind:'nursery',name:'Anzuchtzelt',schedule:'18/6',lightOn:'13:00',lightOff:'07:00',colorTone:'olive',order:2});
   await put({id:'preview-d',type:'env',kind:'dry',name:'Trockenzelt',colorTone:'brown',order:3});
   await put({id:'preview-plan',type:'plan',name:'Beispielplan',tank:40,stages:[{name:'Blüte',phases:['flower'],from:1,to:10,ec:[1200,1400],ph:5.8,amounts:{}}]});
   for(let i=0;i<12;i++)await put({id:'preview-bp'+i,type:'plant',name:'Pflanze '+(i+12),envId:'preview-b',phases:{flower:addDays(ymd(),-48)}});
   await put({id:'preview-dp',type:'plant',name:'Beispielpflanze im Trocknen',envId:'preview-d',phases:{drying:addDays(ymd(),-2)}});
   await put({id:'preview-climate-b',type:'log',envId:'preview-b',plantIds:[],date:addDays(ymd(),-1)+'T19:02',acts:['env'],env:{temp:22.4,rh:47},photos:[]});
  });
  await page.evaluate(async()=>{
   await put({id:'preview-enzyme',type:'addon',name:'Enzyme',interval:7,phases:['flower'],options:[{name:'CANNAZYM',dose:2.5}]});
   await put({...get('preview-a'),addonIds:['preview-enzyme']});
   await put({id:'preview-enzyme-given',type:'log',envId:'preview-a',plantIds:['preview-p0'],date:addDays(ymd(),-5)+'T10:00',acts:['feed'],addons:[{id:'preview-enzyme',product:'CANNAZYM'}],photos:[]});
   setTheme('light');go({v:'today'});
  });
  const measurements=[];
  const measure=()=>evaluate(()=>{const info=document.querySelector('.ecard>.tent-info'),metric=info.querySelector('.climate-metric>b'),stamp=info.querySelector('.climate-stamp'),summary=info.querySelector('.lamp-summary>summary');return{height:info.getBoundingClientRect().height,metricFont:getComputedStyle(metric).fontSize,stampFont:getComputedStyle(stamp).fontSize,summaryHeight:summary.getBoundingClientRect().height,text:info.innerText.replace(/\s+/g,' ').trim()}});
  for(const theme of ['light','dark']){
   await evaluate(theme=>{setTheme(theme);go({v:'today'})},theme);
   await evaluate(()=>Promise.all([...document.querySelectorAll('.ui-symbol')].map(n=>n.decode().catch(()=>{}))));
   const after=await measure();
   await page.addStyleTag({content:`.ecard>.tent-info{padding:10px 12px}.ecard>.tent-info>.clim{line-height:1.55}.ecard .climate-metric{gap:3px}.ecard .climate-label{line-height:1.55}.ecard .climate-metric>b{line-height:1.3}:root[data-theme] .ecard.tent-surface>.tent-info>.clim>.climate-stamp{margin-top:8px;line-height:1.6}.ecard .climate-status{margin-top:4px;line-height:1.55}.ecard>.tent-info>.small{line-height:1.6}.ecard .lamp-summary{margin-top:8px;padding-top:4px}`});
   const before=await measure();await evaluate(()=>document.head.lastElementChild.remove());
   assert.ok(before.height-after.height>=20,JSON.stringify({theme,before,after}));assert.equal(after.metricFont,before.metricFont);assert.equal(after.stampFont,before.stampFont);assert.equal(after.text,before.text);assert.ok(after.summaryHeight>=44);assert.match(after.text,/Enzyme/);
   measurements.push({theme,before,after,savedPixels:before.height-after.height});
  }
  fs.writeFileSync(path.join(__dirname,'compact-info-measurements.json'),JSON.stringify(measurements,null,2));console.log(JSON.stringify(measurements.map(m=>({theme:m.theme,before:m.before.height,after:m.after.height,savedPixels:m.savedPixels}))));

  const checks=[];
  const capture=async(name,selector)=>{
   await evaluate(sel=>{const el=document.querySelector(sel);el.scrollIntoView({block:'start'});return Promise.all([...el.querySelectorAll('img')].map(n=>n.decode().catch(()=>{})))},selector);
   const clip=await evaluate(sel=>{const r=document.querySelector(sel).getBoundingClientRect();return{x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}},selector);
   const shot=await send('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});fs.writeFileSync(path.join(__dirname,name+'.png'),Buffer.from(shot.data,'base64'));
  };
  for(const width of [320,390,665,986,1280])for(const theme of ['light','dark']){
   await send('Emulation.setDeviceMetricsOverride',{width,height:1315,deviceScaleFactor:1,mobile:false});
   for(const route of [{v:'today'},{v:'garden',gt:'envs'},...['a','b','c','d'].map(x=>({v:'env',id:'preview-'+x,tab:'plants'}))]){
    await evaluate(({theme,route})=>{setTheme(theme);go(route)},{theme,route});
    const state=await evaluate(()=>({width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,images:[...document.querySelectorAll('.tent-surface')].map(el=>({bg:getComputedStyle(el).backgroundImage,kind:el.dataset.tentKind,tone:el.dataset.tone,overview:el.classList.contains('ecard')}))}));
    assert.equal(state.overflow,false,JSON.stringify({width,theme,route}));
    for(const card of state.images){const expected=theme==='light'?(card.overview?'tent-overview-oxford.webp':'tent-detail-lining.webp'):(card.kind==='dry'?'tent-fabric-silver.webp':'tent-fabric-homebox.webp');assert.ok(card.bg.includes(expected),JSON.stringify({width,theme,route,expected,bg:card.bg}));}
    if(theme==='light'){
     const contrasts=await evaluate(()=>{
      const rgb=css=>{const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');ctx.fillStyle=css;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3)};
      const l=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
      return [...document.querySelectorAll('.ecard.tent-surface .ename,.tent-surface .climate-stamp,.ecard.tent-surface .pmsub')].map(el=>{const panel=el.closest('.ehead,.tent-info,.pstrip');if(!panel)return null;const a=l(rgb(getComputedStyle(el).color)),b=l(rgb(getComputedStyle(panel).backgroundColor));return{label:el.className,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}}).filter(Boolean);
     });
     for(const c of contrasts)assert.ok(c.ratio>=4.5,JSON.stringify({width,route,...c}));
    }
    checks.push({width,theme,route});
    if(width===665&&route.v==='today')await capture('applied-main-'+theme,'.egrid');
    if(width===665&&route.v==='env'&&route.id==='preview-b')await capture('applied-detail-'+theme,'.card.tent-surface');
   }
  }
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await evaluate(()=>{setTheme('light');go({v:'today'})});
  const click=async selector=>{const p=await evaluate(sel=>{const el=document.querySelector(sel);el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}},selector);await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});};
  await click('.ecard .ehead');assert.equal(await evaluate(()=>R.v),'env');
  await click('.card.tent-surface [data-action=climate]');assert.equal(await evaluate(()=>document.querySelectorAll('.overlay').length),1);await click('.overlay [data-x]');
  await evaluate(()=>document.querySelector('.lamp-summary').open=true);await click('.lamp-details button');assert.equal(await evaluate(()=>document.querySelectorAll('.overlay').length),1);await click('.overlay [data-x]');
  await evaluate(()=>go({v:'more'}));assert.ok(await evaluate(()=>document.getElementById('app').innerText.includes('Version 1.0.2')));
  const vm=require('node:vm');const config=vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8')+';({cache:C,shell:SHELL})',{self:{addEventListener(){}}});assert.equal(config.cache,'jonny-v85');for(const file of ['tent-overview-oxford.webp','tent-detail-lining.webp']){assert.ok(config.shell.includes('./assets/'+file));assert.ok(fs.statSync(path.join(root,'assets',file)).size>0)}
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(__dirname,'layout-check-results.json'),JSON.stringify({layouts:checks.length,checks,interactions:['open tent','climate editor','lighting editor'],offlineAssets:true,browserErrors:errors},null,2));console.log('PASS '+checks.length+' layouts, text contrast, both themes, three real clicks, offline assets and version.');
 }finally{if(ws)ws.close();browser.kill();server.close();setTimeout(()=>{try{fs.rmSync(profile,{recursive:true,force:true})}catch{}},300)}
})().catch(e=>{console.error(e);process.exitCode=1});
