/* Durchlauf durch alle Ansichten, Formulare und Aktionen der App.
   Ergaenzt checks/code-review.cjs: dort die Fehlerfaelle, hier die Breite.
   Aufruf: node checks/smoke.cjs                                            */
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const root = path.resolve(__dirname, '..');
const R = [], errs = [];
const ok = (n, c, d = '') => R.push({ n, c: !!c, d: String(d).slice(0, 180) });

(async () => {
const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const b = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
await ctx.route('**/*', route => {
  const url = new URL(route.request().url());
  if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
  if (url.origin !== 'http://jonny.test') return route.abort();
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const local = path.join(root, file);
  if (!local.startsWith(root + path.sep) || !fs.existsSync(local)) return route.fulfill({ status: 404 });
  const ct = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'application/javascript' : file.endsWith('.html') ? 'text/html' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.webp') ? 'image/webp' : 'application/octet-stream';
  return route.fulfill({ contentType: ct, body: fs.readFileSync(local) });
});
const p = await ctx.newPage();
p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
p.on('console', m => { if (m.type() === 'error' && !/favicon|supabase|Failed to load resource/i.test(m.text())) errs.push('CONSOLE ' + m.text()); });
await p.goto('http://jonny.test/');
await p.locator('.tabbar').waitFor();
// ---------- Ausgangsdaten wie beim Nutzer ----------
await p.evaluate(async()=>{
 const d=(n)=>addDays(ymd(),n);
 await put({id:'e1',type:'env',kind:'grow',name:'Blühzelt 1',schedule:'12/12',lightOn:'17:00',lightOff:'05:00',size:'120x240x200',medium:'Coco',colorTone:'teal',order:0,planId:'plan_a',addonIds:['ad_enz','ad_bet'],equipment:[{id:'q1',type:'fan',name:'Cloudline T6',note:'Stufe 5'}]});
 await put({id:'e2',type:'env',kind:'grow',name:'Blühzelt 2',schedule:'12/12',lightOn:'17:00',lightOff:'05:00',size:'120x240x200',medium:'Coco',colorTone:'indigo',order:1});
 await put({id:'e3',type:'env',kind:'grow',name:'Anzuchtzelt',schedule:'18/6',size:'120x120x200',medium:'Coco',colorTone:'olive',order:2});
 await put({id:'ed',type:'env',kind:'dry',name:'Trockenzelt',size:'80x80x200',colorTone:'brown',order:3});
 await put({id:'plan_a',type:'plan',name:'Athena Pro · Coco · 40 L',tank:40,stages:[
   {k:'veg',w:1,ec:1200,ph:5.8,items:[{name:'Core',from:20,to:22}]},
   {k:'flower',w:1,ec:1400,ph:5.8,items:[{name:'Core',from:24,to:26},{name:'Bloom',from:24,to:26}]},
   {k:'flower',w:7,ec:1100,ph:5.8,items:[{name:'Bloom',from:12,to:14}]}],additives:[{name:'Silica',dose:0.5,unit:'ml/L'}]});
 await put({id:'ad_enz',type:'addon',name:'Enzyme',interval:7,tank:40,phases:['veg','flower'],options:[{name:'CANNAZYM',dose:2.5},{name:'HESI PowerZyme',dose:2.5}],notes:'1x pro Woche'});
 await put({id:'ad_bet',type:'addon',name:'Betta Roots',interval:7,tank:40,maxFlowerWeek:2,phases:['seedling','veg','flower'],options:[{name:'Betta Roots',dose:2.5}]});
 await put({id:'mx1',type:'mix',name:'Peters Bloom',ph:5.8,items:[{name:'Peters',dose:1.5,unit:'g/L'}]});
 await put({id:'px1',type:'pestp',name:'Neemöl',dose:5,unit:'ml/L'});
 await put({id:'st1',type:'strain',name:'White Berry',breeder:'X'});
 await put({id:'st2',type:'strain',name:'Black Cherry Punch',breeder:'Y'});
 for(let i=0;i<6;i++)await put({id:'p'+i,type:'plant',name:'WB '+(i+1),envId:'e1',strain:'White Berry',ptype:'photo',pot:'15 L',phases:{seedling:d(-70),veg:d(-50),flower:d(-19)},created:nowLocal()});
 for(let i=6;i<11;i++)await put({id:'p'+i,type:'plant',name:'BCP '+(i-5),envId:'e1',strain:'Black Cherry Punch',phases:{seedling:d(-70),veg:d(-50),flower:d(-19)},created:nowLocal()});
 for(let i=11;i<17;i++)await put({id:'p'+i,type:'plant',name:'WC '+(i-10),envId:'e2',strain:'Wedding Cake',phases:{veg:d(-80),flower:d(-44)},created:nowLocal()});
 await put({id:'pj',type:'plant',name:'Im Glas',envId:null,strain:'White Berry',phases:{veg:d(-120),flower:d(-70),drying:d(-20),curing:d(-8)},created:nowLocal()});
 await put({id:'pa',type:'plant',name:'Archiv alt',envId:null,archived:true,strain:'Hindukush',phases:{veg:d(-300),flower:d(-250),done:d(-180)},created:nowLocal()});
 for(let i=0;i<40;i++){const dd=d(-i);
  await put({id:'lg'+i,type:'log',envId:'e1',plantIds:['p0','p1','p2'],date:dd+'T08:00',acts:['water','feed'],water:{ph:5.8,ec:1400,ecin:500,rph:6.1,rec:1600},nutrients:[{name:'Core',dose:24,unit:'g/Tank'}],mixName:'Athena',note:i%7?'':'Notiz '+i,photos:[]});
  await put({id:'cl'+i,type:'log',envId:'e1',plantIds:[],date:dd+'T20:00',acts:['env'],env:{temp:22+(i%3),rh:45+(i%5)},photos:[]});}
 await put({id:'tk1',type:'task',title:'Wasser ansetzen',done:false,due:ymd(),envId:'e1',repeat:7,created:nowLocal()});
 await put({id:'tk2',type:'task',title:'Schädlingskontrolle',done:false,due:addDays(ymd(),-3),envId:'e2',act:'pest',pestId:'px1',created:nowLocal()});
 R_={};go({v:'today'});
});

const snap=async(name,fn)=>{const before=errs.length;try{await fn();ok(name,errs.length===before,errs.slice(before).join(' | '))}catch(e){ok(name,false,e.message.split('\n')[0])}};

// ---------- 1. Hauptansichten ----------
for(const[v,label]of[['today','Heute'],['garden','Garten'],['gallery','Galerie'],['more','Mehr'],['cal','Kalender']]){
 await snap('Ansicht '+label,async()=>{
  await p.evaluate(x=>{go({v:x})},v);await p.waitForTimeout(250);
  const n=await p.locator('#app').innerHTML();if(n.length<200)throw new Error('Ansicht fast leer');
 });
}
// Garten: Reiter Pflanzen/Zelte
await snap('Garten · Reiter Zelte/Pflanzen',async()=>{
 await p.evaluate(()=>{go({v:'garden',gt:'envs'});render()});await p.waitForTimeout(200);
 await p.evaluate(()=>{R.gt='plants';render()});await p.waitForTimeout(200);
});

// ---------- 2. Unterseiten aus Mehr ----------
for(const[v,label]of[['plans','Düngepläne'],['mixes','Nährstoff-Mixe'],['pests','Pflanzenschutz'],['strains','Sorten'],['archive','Archiv']]){
 await snap('Ansicht '+label,async()=>{
  await p.evaluate(x=>{go({v:x})},v);await p.waitForTimeout(250);
  if((await p.locator('#app').innerHTML()).length<150)throw new Error('leer');
 });
}
await snap('Ansicht Düngeplan (Detail)',async()=>{await p.evaluate(()=>{go({v:'plan',id:'plan_a'})});await p.waitForTimeout(250)});
await snap('Ansicht Zusatzplan (Detail)',async()=>{await p.evaluate(()=>{go({v:'addon',id:'ad_enz'})});await p.waitForTimeout(250)});

// ---------- 3. Zelt: alle Reiter ----------
for(const[t,label]of[['plants','Pflanzen'],['log','Tagebuch'],['charts','Verlauf'],['gallery','Galerie'],['equip','Ausrüstung']]){
 await snap('Zelt · Reiter '+label,async()=>{
  await p.evaluate(x=>{go({v:'env',id:'e1',tab:x})},t);await p.waitForTimeout(400);
 });
}
await snap('Trockenzelt',async()=>{await p.evaluate(()=>{go({v:'env',id:'ed',tab:'plants'})});await p.waitForTimeout(250)});

// ---------- 4. Pflanze: alle Reiter ----------
for(const[t,label]of[['log','Tagebuch'],['charts','Verlauf'],['gallery','Galerie'],['info','Info']]){
 await snap('Pflanze · Reiter '+label,async()=>{
  await p.evaluate(x=>{go({v:'plant',id:'p0',tab:x})},t);await p.waitForTimeout(400);
 });
}
await snap('Pflanze im Glas',async()=>{await p.evaluate(()=>{go({v:'plant',id:'pj',tab:'log'})});await p.waitForTimeout(250)});
await snap('Pflanze im Archiv',async()=>{await p.evaluate(()=>{go({v:'plant',id:'pa',tab:'log'})});await p.waitForTimeout(250)});


await p.evaluate(async()=>{
 const d=n=>addDays(ymd(),n);
 await put({id:'plan_a',type:'plan',name:'Athena Pro 40 L',tank:40,ref:10,products:['Core','Bloom'],
   stages:[{key:'s1',name:'Blüte 1-6',phases:['flower'],from:1,to:6,amounts:{Core:[24,26],Bloom:[24,26]},ec:[1300,1500],ph:[5.8,6]},
           {key:'s2',name:'Späte Blüte',phases:['flower'],from:7,to:null,amounts:{Bloom:[12,14]},ec:[1000,1200],ph:[5.8,6]},
           {key:'s3',name:'Wachstum',phases:['veg'],from:1,to:null,amounts:{Core:[20,22]},ec:[1100,1300],ph:[5.8,6]}]});
 await put({id:'ad_enz',type:'addon',name:'Enzyme',interval:7,tank:40,phases:['veg','flower'],options:[{name:'CANNAZYM',dose:2.5},{name:'HESI PowerZyme',dose:2.5}]});
 await put({id:'e1',type:'env',kind:'grow',name:'Blühzelt 1',schedule:'12/12',lightOn:'17:00',lightOff:'05:00',medium:'Coco',colorTone:'teal',order:0,planId:'plan_a',planPct:null,addonIds:['ad_enz']});
 await put({id:'e2',type:'env',kind:'grow',name:'Blühzelt 2',schedule:'12/12',colorTone:'indigo',order:1});
 await put({id:'ed',type:'env',kind:'dry',name:'Trockenzelt',colorTone:'brown',order:3});
 await put({id:'px1',type:'pestp',name:'Neemöl',dose:5,unit:'ml/L'});
 for(let i=0;i<4;i++)await put({id:'p'+i,type:'plant',name:'P'+(i+1),envId:'e1',strain:'White Berry',phases:{veg:d(-50),flower:d(-19)},created:nowLocal()});
 go({v:'env',id:'e1',tab:'plants'});
});

const O='.overlay';
const save=async()=>{await p.locator(O+' [data-s]').click();await p.waitForTimeout(450)};
const step=async(name,fn)=>{const before=errs.length;let extra;
 try{extra=await Promise.race([fn(),new Promise((_,rj)=>setTimeout(()=>rj(new Error('Zeitüberschreitung (haengt)')),20000))]);
  ok(name,errs.length===before&&extra!==false,errs.slice(before).join(' | ')||(extra===false?'Ergebnis stimmt nicht':''))}
 catch(e){ok(name,false,e.message.split('\n')[0])}
 await p.evaluate(()=>{document.querySelectorAll('.overlay,.dlgbg,.lb').forEach(x=>x.remove());document.body.style.overflow='';document.body.classList.remove('modal')});};

// ---------- Düngeplan im Eintrag ----------
await step('Düngen · Plan-Stufe wird automatisch gewählt und gespeichert',async()=>{
 await p.evaluate(()=>editLog({envId:'e1',acts:['feed'],plantIds:['p0']}));await p.waitForTimeout(400);
 const sel=await p.evaluate(()=>document.querySelector('.overlay [data-stage]')?.value);
 await p.evaluate(()=>{document.querySelector('.overlay [name=w_ec]').value='1450'});
 await save();
 const l=await p.evaluate(()=>all('log').sort((a,b)=>(b.updated||0)-(a.updated||0))[0]);
 return sel==='s1'&&l.planStage&&l.planStage.name==='Blüte 1-6'&&l.planStage.ec[0]===1300&&l.nutrients.length>0;
});
await step('Düngen · „Plan übernehmen" füllt die Produkte',async()=>{
 await p.evaluate(()=>editLog({envId:'e1',acts:['feed'],plantIds:['p0']}));await p.waitForTimeout(400);
 await p.locator(O+' [data-applyplan]').click();await p.waitForTimeout(350);
 const nach=await p.evaluate(()=>[...document.querySelectorAll('.overlay [name=nname]')].map(x=>x.value).filter(Boolean));
 return nach.includes('Core')&&nach.includes('Bloom');

});
await step('Stärke-Regler skaliert die Mengen',async()=>{
 const r=await p.evaluate(async()=>{
  const e=get('e1');e.planPct=50;await put(e);
  const s=envStage(get('e1'));const halb=s.stage.amounts.Core[0];
  e.planPct=null;await put(e);
  const s2=envStage(get('e1'));return{halb,voll:s2.stage.amounts.Core[0]};
 });
 return r.halb===r.voll/2;
});

// ---------- Erinnerungen ----------
await step('Erinnerung anlegen',async()=>{
 await p.evaluate(()=>editTask(null,'e1'));await p.waitForTimeout(350);
 await p.evaluate(()=>{const o=document.querySelector('.overlay');o.querySelector('[name=title]').value='Testerinnerung';
  o.querySelector('[name=due]').value=ymd();o.querySelector('[name=rep]').value='7'});
 await save();
 const t=await p.evaluate(()=>all('task').sort((a,b)=>(b.updated||0)-(a.updated||0))[0]);
 return t.title==='Testerinnerung'&&t.repeat===7&&t.due===await p.evaluate(()=>ymd());
});
await step('Erinnerung abhaken erzeugt Folgetermin in der Zukunft',async()=>{
 const r=await p.evaluate(async()=>{const t=all('task').find(x=>x.title==='Testerinnerung');
  await toggleTask(t.id);const neu=all('task').filter(x=>!x.done&&x.title==='Testerinnerung');
  return{erledigt:get(t.id).done,neueFaellig:neu[0]&&neu[0].due,heute:ymd()}});
 return r.erledigt===true&&r.neueFaellig>r.heute;
});
await step('Erinnerung rückgängig',async()=>{
 const r=await p.evaluate(async()=>{const t=all('task').find(x=>x.done);await toggleTask(t.id);return get(t.id).done});
 return r===false;
});
await step('Erinnerung mit Aktion (Abwehr) bucht beim Abhaken einen Eintrag',async()=>{
 const r=await p.evaluate(async()=>{
  const id=uid();await put({id,type:'task',title:'Schädlingskontrolle',done:false,due:ymd(),envId:'e1',act:'pest',pestId:'px1',created:nowLocal()});
  const vor=all('log').length;await toggleTask(id);await new Promise(r=>setTimeout(r,300));
  return{neu:all('log').length-vor,erledigt:get(id).done,logId:get(id).logId};
 });
 return r.neu===1&&r.erledigt===true;
});

// ---------- Schnell-Klima ----------
await step('Schnell-Klima über mehrere Zelte',async()=>{
 await p.evaluate(()=>quickClimate('e1'));await p.waitForTimeout(350);
 await p.evaluate(()=>{const o=document.querySelector('.overlay');o.querySelector('[name=t]').value='23.5';o.querySelector('[name=h]').value='48'});
 const vpdText=await p.evaluate(()=>document.querySelector('.overlay #qv').textContent);
 await save();
 const l=await p.evaluate(()=>all('log').filter(x=>x.env).sort((a,b)=>(b.updated||0)-(a.updated||0))[0]);
 return l.env.temp===23.5&&l.env.rh===48;
});

// ---------- Plan wählen ----------
await step('📋 Plan wählen · Düngeplan und Zusatzplan in einem Fenster',async()=>{
 await p.evaluate(()=>planPicker('e2'));await p.waitForTimeout(350);
 const n=await p.evaluate(()=>({plaene:document.querySelectorAll('.overlay [data-p]').length,zusatz:document.querySelectorAll('.overlay [data-a]').length}));
 if(!(n.plaene>=1&&n.zusatz>=1))return false;
 await p.evaluate(()=>{document.querySelector('.overlay [data-p="plan_a"]').click()});await p.waitForTimeout(300);
 return await p.evaluate(()=>get('e2').planId==='plan_a');
});

// ---------- Zelt / Pflanze bearbeiten ----------
await step('Zelt bearbeiten speichert Lichtzeiten, Plan und Zusatzpläne',async()=>{
 await p.evaluate(()=>editEnv(get('e2')));await p.waitForTimeout(400);
 await p.evaluate(()=>{const o=document.querySelector('.overlay');
  o.querySelector('[name=lightOn]').value='17:00';o.querySelector('[name=lightOff]').value='05:00';
  o.querySelector('[name=planId]').value='plan_a';o.querySelector('[name=planPct]').value='80';
  o.querySelectorAll('input[name^=ad_]').forEach(cb=>{cb.checked=true;cb.dispatchEvent(new Event('change',{bubbles:true}))})});
 await save();
 const e=await p.evaluate(()=>get('e2'));
 return e.lightOn==='17:00'&&e.lightOff==='05:00'&&e.planId==='plan_a'&&e.planPct===80&&(e.addonIds||[]).includes('ad_enz');
});
await step('Zelt bearbeiten · Phasen für alle Pflanzen',async()=>{
 const neu=await p.evaluate(()=>addDays(ymd(),-25));
 await p.evaluate(()=>editEnv(get('e1')));await p.waitForTimeout(400);
 await p.evaluate(x=>{document.querySelector('.overlay [name=ph_flower]').value=x},neu);
 await save();
 return await p.evaluate(x=>plantsIn('e1').every(pl=>pl.phases.flower===x),neu);
});
await step('Pflanze bearbeiten',async()=>{
 await p.evaluate(()=>editPlant(get('p0')));await p.waitForTimeout(400);
 await p.evaluate(()=>{document.querySelector('.overlay [name=name]').value='Umbenannt';
  const s=document.querySelector('.overlay [name=pot]');if(s)s.value='15 L'});
 await save();
 return await p.evaluate(()=>get('p0').name==='Umbenannt');
});

// ---------- Phasen / Ernte / Curing ----------
await step('Phase weiter',async()=>{
 const r=await p.evaluate(async()=>{await put({id:'pv',type:'plant',name:'Veg',envId:'e1',phases:{veg:addDays(ymd(),-10)},created:nowLocal()});
  nextPhase('pv');await new Promise(r=>setTimeout(r,350));
  const dlg=document.querySelector('.dlgbg [data-k="ok"]');if(dlg)dlg.click();
  await new Promise(r=>setTimeout(r,350));return get('pv').phases});
 return !!r.flower;
});
await step('Ernten · kein Nassgewicht, nur Pflanzenauswahl',async()=>{
 await p.evaluate(()=>stageFlow('drying',{envId:'e1'}));await p.waitForTimeout(450);
 const f=await p.evaluate(()=>{const o=document.querySelector('.overlay');
  return{nass:!!o.querySelector('[name=wet]'),auswahl:o.querySelectorAll('[data-pid]').length,text:o.textContent.includes('Nassgewicht')}});
 if(f.nass||f.text)return false;
 await p.evaluate(()=>{document.querySelectorAll('.overlay [data-pid]').forEach(x=>{if(!x.classList.contains('on'))x.click()})});
 await p.waitForTimeout(200);await save();
 const r=await p.evaluate(()=>({imTrocken:plantsIn('ed').length,log:all('log').filter(l=>l.harvest).length}));
 return r.imTrocken>0;
});
await step('Ins Glas · ein Trockengewicht gesamt',async()=>{
 await p.evaluate(()=>stageFlow('curing',{envId:'ed'}));await p.waitForTimeout(450);
 const f=await p.evaluate(()=>{const o=document.querySelector('.overlay');
  return{gewichtsfelder:o.querySelectorAll('input[type=number]:not([name=curingDays])').length,hatGesamt:!!o.querySelector('[name=total]')}});
 if(!f.hatGesamt||f.gewichtsfelder!==1)return false;
 await p.evaluate(()=>{document.querySelectorAll('.overlay [data-pid]').forEach(x=>{if(!x.classList.contains('on'))x.click()});
  document.querySelector('.overlay [name=total]').value='420'});
 await p.waitForTimeout(200);await save();
 const r=await p.evaluate(()=>{const l=all('log').filter(x=>x.harvest&&x.harvest.dry).sort((a,b)=>(b.updated||0)-(a.updated||0))[0];
  return l?{dry:l.harvest.dry,n:l.harvest.n,wet:l.harvest.wet}:null});
 return r&&r.dry===420&&r.n>0&&r.wet==null;
});
await step('Durchschnitt pro Pflanze wird berechnet',async()=>{
 const r=await p.evaluate(()=>{const ps=all('plant').filter(x=>x.phases&&x.phases.curing);
  if(!ps.length)return null;return{anteil:plantShare(ps[0],'dry'),gesamt:batchWeight(ps,'dry'),proSorte:strainYield(ps)}});
 return r&&r.anteil&&r.anteil.avg===true&&r.gesamt===420&&r.anteil.v===420/r.proSorte.reduce((n,x)=>n+x[1].n,0);
});

// ---------- Stammdaten-Formulare ----------
for(const[fn,label,set,check]of[
 ['editMix(null)','Nährstoff-Mix anlegen',{name:'Testmix'},()=>`all('mix').some(x=>x.name==='Testmix')`],
 ['editPest(null)','Pflanzenschutz anlegen',{name:'Testmittel'},()=>`all('pestp').some(x=>x.name==='Testmittel')`],
 ['editStrain(null)','Sorte anlegen',{name:'Testsorte'},()=>`all('strain').some(x=>x.name==='Testsorte')`],
]){
 await step(label,async()=>{
  await p.evaluate(f=>eval(f),fn);await p.waitForTimeout(400);
  await p.evaluate(s=>{const o=document.querySelector('.overlay');Object.entries(s).forEach(([k,v])=>{const el=o.querySelector(`[name=${k}]`);if(el)el.value=v})},set);
  await save();
  return await p.evaluate(c=>eval(c),check());
 });
}
await step('Düngeplan anlegen',async()=>{
 await p.evaluate(()=>editPlan(null));await p.waitForTimeout(450);
 await p.evaluate(()=>{document.querySelector('.overlay [name=pname]').value='Testplan'});
 await save();
 return await p.evaluate(()=>all('plan').some(x=>x.name==='Testplan'));
});
await step('Zusatzplan anlegen',async()=>{
 await p.evaluate(()=>editAddon(null));await p.waitForTimeout(450);
 await p.evaluate(()=>{const o=document.querySelector('.overlay');o.querySelector('[name=aname]').value='Testzusatz';o.querySelector('[name=oname]').value='Produkt A';o.querySelector('[name=odose]').value='2.5'});
 await save();
 return await p.evaluate(()=>all('addon').some(x=>x.name==='Testzusatz'));
});
await step('Ausrüstung anlegen',async()=>{
 await p.evaluate(()=>editEquip('e1'));await p.waitForTimeout(400);
 await p.evaluate(()=>{document.querySelector('.overlay [name=name]').value='Cloudline T6'});
 await save();
 return await p.evaluate(()=>(get('e1').equipment||[]).some(x=>x.name==='Cloudline T6'));
});

// ---------- Backup ----------
await step('Backup exportieren und wieder einlesen',async()=>{
 await p.evaluate(async()=>{
  const backup={app:'growbuch',version:2,items:JSON.parse(JSON.stringify([...mem.items.values()])),photos:{}};
  backup.items.push({id:'imp1',type:'strain',name:'Aus Backup',updated:Date.now()});
  window._vorher=mem.items.size;
  importData(new File([JSON.stringify(backup)],'b.json',{type:'application/json'}));
  return null;
 });
 await p.waitForTimeout(500);
 await p.locator('.dlgbg [data-k="ok"]').click();
 await p.waitForTimeout(700);
 return await p.evaluate(()=>!!get('imp1')&&mem.items.size>=window._vorher);
});

// ---------- Löschen ----------
await step('Pflanze löschen',async()=>{
 const r=await p.evaluate(async()=>{await put({id:'pdel',type:'plant',name:'Weg',envId:'e1',phases:{veg:ymd()},created:nowLocal()});
  go({v:'plant',id:'pdel',tab:'log'});await del('pdel');return !get('pdel')});
 return r;
});
await step('Leeres Zelt löschen',async()=>{
 return await p.evaluate(async()=>{await put({id:'edel',type:'env',kind:'grow',name:'Weg',colorTone:'olive',order:9});
  if(plantsIn('edel').length)return false;await del('edel');return !get('edel')});
});


R.forEach(r => console.log((r.c ? 'PASS ' : 'FAIL ') + r.n + (r.d ? '  >> ' + r.d : '')));
const bad = R.filter(r => !r.c).length;
console.log(`${R.length - bad}/${R.length} Funktionen geprüft`);
if (errs.length) console.log('Browserfehler:\n' + errs.join('\n'));
await b.close();
process.exitCode = bad || errs.length ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
