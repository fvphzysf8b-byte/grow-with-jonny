/* Run summaries use recorded harvests and the existing per-tent maintenance run IDs. */
function validHarvestDate(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 try{return addDays(date,0)===date}catch{return false}
}
const tentRuns=eid=>all('tentRun').filter(r=>r.envId===eid).sort((a,b)=>(b.sequence||0)-(a.sequence||0));
function runHarvestLogs(run,finalLog=get(run.logId)){
 if(Array.isArray(run.harvestLogIds))return run.harvestLogIds.map(get).filter(isHarvestLog);
 const previous=tentRuns(run.envId).find(r=>r.sequence<run.sequence);
 const start=(finalLog?.fromEnvs?.[run.envId]||[]).map(id=>get(id)?.phases?.flower).filter(Boolean).sort()[0];
 const logs=all('log').filter(l=>{
  if(!isHarvestLog(l)||!l.fromEnvs?.[run.envId]?.length||l.envId===run.envId)return false;
  if(l.id===run.logId)return true;
  if(l.harvestRunIds?.[run.envId])return l.harvestRunIds[run.envId]===run.id;
  // Older partial harvests can only be included if there is a known time boundary.
  return l.date<run.date&&!!(previous?.date||start)&&(previous?.date?l.date>previous.date:l.date.slice(0,10)>=start);
 });
 if(isHarvestLog(finalLog)&&finalLog.fromEnvs?.[run.envId]?.length&&!logs.some(l=>l.id===finalLog.id))logs.push(finalLog);
 return logs.sort(byDate);
}
function harvestRunsForTransfer(log,selected){
 const result=[];
 log.harvestRunIds={};
 for(const envId of Object.keys(log.fromEnvs)){
  const env=get(envId);
  if(!env||env.kind==='dry'||isNurseryEnv(env))continue;
  const sequence=1+Math.max(0,...tentRuns(envId).map(r=>Number(r.sequence)||0));
  const id='run:'+envId+':'+sequence;
  log.harvestRunIds[envId]=id;
  if(plantsIn(envId).some(p=>curPhase(p).k==='flower'&&!selected.has(p.id)))continue;
  const run={id,type:'tentRun',sequence,envId,envName:env.name,logId:log.id,date:log.date,created:new Date().toISOString()};
  const logs=runHarvestLogs(run,log);
  run.harvestLogIds=logs.map(l=>l.id);
  run.firstHarvestDate=logs.at(-1)?.date||run.date;
  run.plantIds=[...new Set(logs.flatMap(l=>l.fromEnvs?.[envId]||[]))];
  result.push(run);
 }
 return result;
}
function runPlantIds(run,logs){
 return Array.isArray(run.plantIds)?run.plantIds:[...new Set(logs.flatMap(l=>l.fromEnvs?.[run.envId]||[]))];
}
function recordedRunOfPlant(pid){
 const byPlant=viewCached('recordedRunsByPlant',()=>{
  const map=new Map();
  for(const run of all('tentRun').sort(byDate)){
   const ids=Array.isArray(run.plantIds)?run.plantIds:runPlantIds(run,runHarvestLogs(run));
   for(const id of ids)if(!map.has(id))map.set(id,run);
  }
  return map;
 });
 return byPlant.get(pid);
}
function runSummaryCard(run,memo){
 const logs=runHarvestLogs(run),ids=runPlantIds(run,logs),plants=ids.map(get).filter(p=>p?.type==='plant');
 const shares=plants.map(p=>plantShare(p,'dry')).filter(Boolean);
 const dry=batchWeight(plants,'dry'),gpw=yieldPerWatt(plants,memo);
 const strains=[...new Set(plants.map(p=>p.strain?.trim()||'Ohne Sorte'))].sort();
 const archived=plants.filter(p=>p.archived).length;
 const duration=(from,to)=>{
  const days=plants.filter(p=>validHarvestDate(p.phases?.[from])&&validHarvestDate(p.phases?.[to])&&p.phases[to]>=p.phases[from]).map(p=>dayDiff(p.phases[from],p.phases[to]));
  return days.length?fmtN(days.reduce((a,b)=>a+b,0)/days.length)+' Tage':'–';
 };
 const name=run.envName||get(run.envId)?.name||'Früheres Zelt';
 const firstDate=run.firstHarvestDate||logs.at(-1)?.date||run.date;
 const harvestDates=firstDate?.slice(0,10)===run.date?.slice(0,10)?fmtDay(run.date):fmtDay(firstDate)+' – '+fmtDay(run.date);
 const tile=(value,label)=>`<div class="tile"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
 const counts=ids.length?archived+' von '+ids.length+' archiviert':'Pflanzenzuordnung fehlt';
 return `<details class="card" data-run-summary="${esc(run.id)}">
 <summary><b data-user-text>${esc(name)}</b> · Run ${run.sequence}<div class="muted small">${esc(harvestDates)} · ${esc(counts)}${dry!=null?' · '+fmtN(dry,2)+' g trocken':''}</div></summary>
 <p class="small" data-user-text>${esc(strains.join(', ')||'Sorte unbekannt')}</p>
 <div class="tiles" style="margin-top:0">${tile(dry==null?'–':fmtN(dry,2)+' g','Ertrag trocken'+(shares.length<ids.length?' · bisher erfasst':''))}${tile(shares.length?fmtN(dry/shares.length,2)+' g':'–','Ø je gewogener Pflanze')}${tile(gpwText(gpw),'Ertrag pro Watt')}${tile(duration('flower','drying'),'Ø Blütedauer')}${tile(duration('drying','curing'),'Ø Trocknungsdauer')}${tile(duration('curing','done'),'Ø Curingdauer bis Abschluss')}</div>
 <p class="muted small">${shares.length} von ${ids.length} Pflanzen mit Trockengewicht.${gpw?' g/W aus '+gpw.n+' Pflanzen berechnet. '+esc(gpwNote(gpw)):''}</p>
 ${!Array.isArray(run.plantIds)?'<p class="muted small">Älterer Run: Zuordnung aus den vorhandenen Ernte-Einträgen.</p>':''}
 ${plants.length<ids.length?'<p class="muted small">Einige ursprüngliche Pflanzen sind nicht mehr verfügbar.</p>':''}
 ${plants.length?'<div class="pills">'+plants.map(p=>`<button class="pill" data-user-text onclick="${invCall('go',{v:'plant',id:p.id,tab:'log'})}">${esc(p.name)} · ${p.archived?'Archiv':esc(curPhase(p).l)}</button>`).join('')+'</div>':''}
 </details>`;
}
function vRuns(){
 const runs=all('tentRun').filter(r=>validHarvestDate(r.date?.slice(0,10))&&r.date.slice(0,10)<=ymd()).sort(byDate);
 const names=new Map();for(const r of runs)if(!names.has(r.envId))names.set(r.envId,get(r.envId)?.name||r.envName||'Früheres Zelt');
 if(R.runEnv&&!names.has(R.runEnv)){const e=get(R.runEnv);if(e)names.set(e.id,e.name)}
 const shown=runs.filter(r=>!R.runEnv||r.envId===R.runEnv),limit=R.runLimit||10,memo=gpwMemo();
 return head('Run-Zusammenfassungen')+`<div class="wrap"><label class="field"><span>Blühzelt</span><select name="runEnv" onchange="R.runEnv=this.value;R.runLimit=10;render()"><option value="">Alle Zelte</option>${[...names].map(([id,name])=>`<option value="${esc(id)}" ${R.runEnv===id?'selected':''}>${esc(name)}</option>`).join('')}</select></label>
 ${shown.length?shown.slice(0,limit).map(r=>runSummaryCard(r,memo)).join(''):'<div class="empty">Noch keine aufgezeichneten Run-Abschlüsse.</div>'}
 ${shown.length>limit?`<button class="btn block" onclick="showMore('runLimit',${limit+10})">Weitere Runs anzeigen</button>`:''}</div>`;
}

/* A Curing reminder is a normal dated task, tied to the selected plants. */
function makeCuringReminder(log,plantIds,due){
 return {id:'curing-task:'+(log?.id||plantIds[0]),type:'task',title:'Curing prüfen · '+plantIds.length+' Pfl.',envId:null,plantIds,
  curingReminder:true,curingLogId:log?.id||null,due,repeat:0,act:null,done:false,created:new Date().toISOString()};
}
const activeCuringPlant=p=>p?.type==='plant'&&!p.archived&&!p.envId&&curPhase(p).k==='curing';
function curingBatch(p){
 const log=logsOfPlant(p.id).find(l=>l.phase==='curing'&&(l.acts||[]).includes('harvest')&&l.date.slice(0,10)===p.phases?.curing);
 const ids=(log?.plantIds||[p.id]).filter(id=>activeCuringPlant(get(id))&&get(id).phases?.curing===p.phases?.curing);
 return {log,ids};
}
function curingReminderFor(p){
 const {log}=curingBatch(p);
 return get('curing-task:'+(log?.id||p.id));
}
function curingReminderControl(p){
 if(!activeCuringPlant(p))return '';
 const reminder=curingReminderFor(p);
 const label=reminder&&!reminder.done&&reminder.due?'Curing-Erinnerung · '+fmtDay(reminder.due):'Curing-Erinnerung planen';
 return `<button class="btn block" data-color="reminder" style="margin-top:12px" onclick="${invCall('editCuringReminder',p.id)}">${esc(label)}</button>`;
}
function editCuringReminder(pid,task=null){
 const p=get(pid);
 if(!task&&!activeCuringPlant(p))return;
 const previous=task||curingReminderFor(p);
 const batch=previous?{log:get(previous.curingLogId),ids:(previous.plantIds||[]).filter(id=>activeCuringPlant(get(id)))}:curingBatch(p);
 const {log,ids}=batch;
 if(!ids.length){toast('Keine aktiven Pflanzen im Curing');return}
 const draft=previous||makeCuringReminder(log,ids,ymd());
 const o=formSheet('Curing-Erinnerung',[
  {n:'due',l:'Kontrolle am',t:'date',d:draft.due||ymd()}
 ],null,async v=>{
  if(!validHarvestDate(v.due)){toast('Bitte ein gültiges Datum wählen');return false}
  if(previous&&get(previous.id)?.updated!==previous.updated){toast('Erinnerung wurde inzwischen geändert. Bitte neu öffnen');return false}
  const currentIds=ids.filter(id=>activeCuringPlant(get(id)));
  if(!currentIds.length){toast('Keine aktiven Pflanzen im Curing');return false}
  await putFormItems([{...draft,plantIds:currentIds,title:'Curing prüfen · '+currentIds.length+' Pfl.',due:v.due,done:false}]);
  render();toast('Curing-Erinnerung gespeichert');
 });
 $('form',o).insertAdjacentHTML('afterbegin',`<p class="small" data-user-text>${ids.map(id=>esc(get(id).name)).join(', ')}</p>`);
 if(previous){
  $('form',o).insertAdjacentHTML('beforeend','<button type="button" class="btn danger block" data-remove-curing>Erinnerung löschen</button>');
  $('[data-remove-curing]',o).onclick=async()=>{if(await confirmDlg('Curing-Erinnerung löschen?','Löschen',true)){await del(previous.id);closeOverlay(o);render()}};
 }
}
const curingTaskWrites=new Set();
async function toggleCuringReminder(t){
 if(curingTaskWrites.has(t.id))return;
 if(t.done&&!(t.plantIds||[]).some(id=>activeCuringPlant(get(id)))){toast('Keine aktiven Pflanzen im Curing');return}
 curingTaskWrites.add(t.id);
 try{await putFormItems([{...t,done:!t.done}]);render()}
 catch(e){saveErr(e)}finally{curingTaskWrites.delete(t.id)}
}
function closingCuringReminders(pid){
 return all('task').filter(t=>t.curingReminder&&!t.done&&(t.plantIds||[]).includes(pid)).map(t=>{
  const remaining=t.plantIds.filter(id=>id!==pid&&activeCuringPlant(get(id)));
  return remaining.length?{...t,title:'Curing prüfen · '+remaining.length+' Pfl.'}:{...t,done:true};
 });
}
