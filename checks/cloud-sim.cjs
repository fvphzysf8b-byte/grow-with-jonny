// Zwei Geräte an einer nachgebauten Cloud. Regeln wie Supabase: Upsert setzt updated_at, Zeilen je Gruppe gleicher Zeit ohne feste Reihenfolge.
const fs=require('fs'),path=require('path');const root=process.env.ROOT||path.resolve(__dirname,'..');
const T={'.html':'text/html','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png'};
class Cloud{constructor(){this.rows=new Map();this.photos=new Map();this.shuffle=false;this.t=Date.now();this.failUpload=null;this.log=[]}
 tick(){this.t=Math.max(this.t+1,Date.now());return new Date(this.t).toISOString()}
 call(q){this.log.push(q.op);
  if(q.op==='upsert'){const at=this.tick();for(const r of q.rows)this.rows.set(r.id,{...structuredClone(r),updated_at:at});return{data:q.rows.map(()=>({updated_at:at}))}}
  if(q.op==='wipe'){const at=this.tick();for(const r of this.rows.values()){r.deleted=true;r.data={};r.updated_at=at}return{}}
  if(q.op==='select'){let a=[...this.rows.values()];if(q.in)a=a.filter(r=>q.in.includes(r.id));if(q.notDeleted)a=a.filter(r=>!r.deleted);if(q.gt)a=a.filter(r=>r.updated_at>q.gt);if(q.count)return{count:a.length};
   if(this.shuffle)a=a.map(r=>[Math.random(),r]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);
   if(q.order.length)a.sort((x,y)=>{for(const k of q.order){if(x[k]<y[k])return -1;if(x[k]>y[k])return 1}return 0});
   if(q.range)a=a.slice(q.range[0],q.range[1]+1);return{data:structuredClone(a)}}
  if(q.op==='upload'){if(this.failUpload&&this.failUpload(q.path))return{error:{message:'Upload abgelehnt'}};this.photos.set(q.path,q.b64);return{}}
  if(q.op==='remove'){q.paths.forEach(p=>this.photos.delete(p));return{}}
  if(q.op==='download'){return this.photos.has(q.path)?{b64:this.photos.get(q.path)}:{error:{message:'404'}}}
  if(q.op==='list')return{data:[...this.photos.keys()].map(p=>({name:p.split('/')[1]}))}}}
const init=()=>{window.__online=true;window.__hang=false;
 const call=async q=>{if(window.__hang)await new Promise(()=>{});if(!window.__online)return{error:{message:'offline'},data:null};return window.__cloud(q)};
 const b64=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});
 const builder=()=>{const q={op:'select',order:[]};const o={select(c,x){if(q.op==='select'&&x&&x.count)q.count=1;return o},in(k,v){q.in=v;return o},eq(k,v){if(k==='deleted')q.notDeleted=1;return o},order(k){q.order.push(k);return o},range(a,b){q.range=[a,b];return o},gt(k,v){q.gt=v;return o},upsert(r){q.op='upsert';q.rows=JSON.parse(JSON.stringify(r));return o},update(){q.op='wipe';return o},then(a,b){return call(q).then(a,b)}};return o};
 const fake={auth:{getSession:async()=>({data:{session:localStorage.__on?{user:{id:'u',email:'x@y.z'}}:null}}),onAuthStateChange(){},signOut:async()=>{}},from:builder,channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){},
  storage:{from:()=>({upload:async(path,b)=>call({op:'upload',path,b64:await b64(b)}),remove:paths=>call({op:'remove',paths}),download:async path=>{const r=await call({op:'download',path});return r.b64?{data:await(await fetch(r.b64)).blob()}:r},list:()=>call({op:'list'})})}};
 window.supabase={createClient:()=>fake}};
async function device(b,cloud,{on=true,opts={}}={}){const ctx=await b.newContext({serviceWorkers:'block',acceptDownloads:true,timezoneId:'Europe/Berlin',viewport:{width:390,height:844},...opts});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(['data:','blob:'].includes(u.protocol))return r.continue();if(u.origin!=='http://jonny.test')return r.abort();if(u.pathname==='/assets/vendor/supabase.js')return r.fulfill({status:404});const l=path.join(root,u.pathname==='/'?'index.html':u.pathname);if(!fs.existsSync(l))return r.fulfill({status:404});return r.fulfill({contentType:T[path.extname(l)]||'image/webp',body:fs.readFileSync(l)})});
 await ctx.exposeFunction('__cloud',q=>cloud.call(q));await ctx.addInitScript(init);if(on)await ctx.addInitScript(()=>{localStorage.__on='1';localStorage['gwj.syncedUser']??='u'});
 ctx.tab=async()=>{const p=await ctx.newPage();p.setDefaultTimeout(6000);p.errs=[];p.on('pageerror',e=>{p.errs.push(e.message)});await p.goto('http://jonny.test/');await p.locator('.tabbar').waitFor();
  p.sync=async()=>{await p.evaluate(async()=>{while(syncing)await new Promise(r=>setTimeout(r,20));await syncNow()})};p.offline=v=>p.evaluate(v=>{window.__online=!v},v);if(on)await p.sync();return p};
 return ctx}
module.exports={Cloud,device};
