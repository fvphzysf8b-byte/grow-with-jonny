/* Run summaries use recorded harvests and the existing per-tent maintenance run IDs. */
function validHarvestDate(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 try{return addDays(date,0)===date}catch{return false}
}
const allHarvestRuns=()=>[...all('tentRun'),...all('harvestRun')];
const tentRuns=eid=>allHarvestRuns().filter(r=>r.envId===eid).sort((a,b)=>(b.sequence||0)-(a.sequence||0));
function runHarvestLogs(run,finalLog=get(run.logId)){
 if(Array.isArray(run.harvestLogIds))return run.harvestLogIds.map(get).filter(isHarvestLog);
 const previous=tentRuns(run.envId).find(r=>r.sequence<run.sequence);
 const start=(finalLog?.fromEnvs?.[run.envId]||[]).map(id=>get(id)?.phases?.flower).filter(Boolean).sort()[0];
 const logs=all('log').filter(l=>{
  if(!isHarvestLog(l)||!l.fromEnvs?.[run.envId]?.length)return false;
  if(l.id===run.logId)return true;
  const inCycle=l.date<=run.date&&(!previous?.date||l.date>previous.date)&&(!start||l.date.slice(0,10)>=start);
  // A partial harvest whose run never ended regularly (remaining plants moved or archived) keeps its tag;
  // it only belongs to this run if it lies within the current cycle.
  if(l.harvestRunIds?.[run.envId])return l.harvestRunIds[run.envId]===run.id&&inCycle;
  // Older partial harvests can only be included if there is a known time boundary.
  return l.date<run.date&&!!(previous?.date||start)&&inCycle;
 });
 if(isHarvestLog(finalLog)&&finalLog.fromEnvs?.[run.envId]?.length&&!logs.some(l=>l.id===finalLog.id))logs.push(finalLog);
 return logs.sort(byDate);
}
function harvestRunsForTransfer(log,selected,to){
 const result=[];
 log.harvestRunIds={};
 for(const envId of Object.keys(log.fromEnvs)){
  const env=get(envId);
  if(!env||env.kind==='dry'||isDomeEnv(env)||isNurseryEnv(env))continue;
  const sequence=1+Math.max(0,...tentRuns(envId).map(r=>Number(r.sequence)||0));
  const id='run:'+envId+':'+sequence;
  log.harvestRunIds[envId]=id;
  if(plantsIn(envId).some(p=>curPhase(p).k==='flower'&&!selected.has(p.id)))continue;
  const run={id,type:to?'tentRun':'harvestRun',sequence,envId,envName:env.name,logId:log.id,date:log.date,created:new Date().toISOString()};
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
  for(const run of allHarvestRuns().sort(byDate)){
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
 const runs=allHarvestRuns().filter(r=>validHarvestDate(r.date?.slice(0,10))&&r.date.slice(0,10)<=ymd()).sort(byDate);
 const names=new Map();for(const r of runs)if(!names.has(r.envId))names.set(r.envId,get(r.envId)?.name||r.envName||'Früheres Zelt');
 if(R.runEnv&&!names.has(R.runEnv)){const e=get(R.runEnv);if(e)names.set(e.id,e.name)}
 const shown=runs.filter(r=>!R.runEnv||r.envId===R.runEnv),limit=R.runLimit||10,memo=gpwMemo();
 return head('Run-Zusammenfassungen')+`<div class="wrap"><label class="field"><span>Blühzelt</span><select name="runEnv" onchange="R.runEnv=this.value;R.runLimit=10;render()"><option value="">Alle Zelte</option>${[...names].map(([id,name])=>`<option value="${esc(id)}" ${R.runEnv===id?'selected':''}>${esc(name)}</option>`).join('')}</select></label>
 ${shown.length?shown.slice(0,limit).map(r=>runSummaryCard(r,memo)).join(''):'<div class="empty">Noch keine aufgezeichneten Run-Abschlüsse.</div>'}
 ${shown.length>limit?`<button class="btn block" onclick="showMore('runLimit',${limit+10})">Weitere Runs anzeigen</button>`:''}</div>`;
}

/* A Curing reminder is a normal dated task, tied to the selected plants. */
function makeCuringReminder(log,plantIds,due,relativeDays=null){
 return {id:'curing-task:'+(log?.id||plantIds[0]),type:'task',title:'Curing prüfen · '+plantIds.length+' Pfl.',envId:null,plantIds,
  curingReminder:true,curingLogId:log?.id||null,relativeDays,due,repeat:0,act:null,done:false,created:new Date().toISOString()};
}
const activeCuringPlant=p=>p?.type==='plant'&&!p.archived&&curPhase(p).k==='curing';
function curingBatch(p){
 const log=bookingForPlant(p,'curing');
 const ids=(log?.plantIds||[p.id]).filter(id=>{const member=get(id);return activeCuringPlant(member)&&(!log||bookingForPlant(member,'curing')?.id===log.id)});
 return {log,ids};
}
function curingReminderFor(p){
 const {log}=curingBatch(p);
 return get('curing-task:'+(log?.id||p.id))||all('task').find(t=>t.curingReminder&&(t.plantIds||[]).includes(p.id));
}
function curingReminderControl(p){
 if(!activeCuringPlant(p))return '';
 const reminder=curingReminderFor(p);
 const label=reminder&&!reminder.done&&reminder.due?'Curing-Erinnerung · '+fmtDay(reminder.due):'Curing-Erinnerung planen';
 return `<button class="btn block" data-color="reminder" style="margin-top:12px" onclick="${invCall('editCuringReminder',p.id)}">${esc(label)}</button>`;
}
function editCuringReminder(pid,task=null){
 const p=get(pid)||(task?.plantIds||[]).map(get).find(activeCuringPlant);
 if(!activeCuringPlant(p))return;
 const {log,ids}=curingBatch(p);
 const previous=curingReminderFor(p)||task;
 if(!ids.length){toast('Keine aktiven Pflanzen im Curing');return}
 const draft=previous||makeCuringReminder(log,ids,ymd());
 const duplicates=log?all('task').filter(t=>t.curingReminder&&t.id!==draft.id&&(t.plantIds||[]).some(id=>ids.includes(id))&&(t.plantIds||[]).every(id=>!activeCuringPlant(get(id))||ids.includes(id))):[];
 const o=formSheet('Curing-Erinnerung',[
  {n:'due',l:'Kontrolle am',t:'date',d:draft.due||ymd()}
 ],null,async v=>{
  if(!validHarvestDate(v.due)){toast('Bitte ein gültiges Datum wählen');return false}
  if(previous&&get(previous.id)?.updated!==previous.updated){toast('Erinnerung wurde inzwischen geändert. Bitte neu öffnen');return false}
  const currentIds=ids.filter(id=>activeCuringPlant(get(id)));
  if(!currentIds.length){toast('Keine aktiven Pflanzen im Curing');return false}
  if(duplicates.some(t=>get(t.id)?.updated!==t.updated)){toast('Erinnerungen wurden inzwischen geändert. Bitte neu öffnen');return false}
  await putFormItems([{...draft,curingLogId:log?.id||null,plantIds:currentIds,title:'Curing prüfen · '+currentIds.length+' Pfl.',due:v.due,relativeDays:null,done:false}],[],duplicates.map(t=>t.id));
  render();toast('Curing-Erinnerung gespeichert');
 });
 $('form',o).insertAdjacentHTML('afterbegin',`<p class="small" data-user-text>${ids.map(id=>esc(get(id).name)).join(', ')}</p>`);
 if(previous){
  $('form',o).insertAdjacentHTML('beforeend','<button type="button" class="btn danger block" data-remove-curing>Erinnerung löschen</button>');
  $('[data-remove-curing]',o).onclick=async()=>{if(await confirmDlg('Curing-Erinnerung löschen?','Löschen',true)){if([previous,...duplicates].some(t=>get(t.id)?.updated!==t.updated)){toast('Erinnerungen wurden inzwischen geändert. Bitte neu öffnen');return}await putFormItems([],[],[previous,...duplicates].map(t=>t.id));closeOverlay(o);render()}};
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
 const closing=new Set(Array.isArray(pid)?pid:[pid]);
 return all('task').filter(t=>t.curingReminder&&!t.done&&(t.plantIds||[]).some(id=>closing.has(id))).map(t=>{
  const remaining=t.plantIds.filter(id=>!closing.has(id)&&activeCuringPlant(get(id)));
  return remaining.length?{...t,title:'Curing prüfen · '+remaining.length+' Pfl.'}:{...t,done:true};
 });
}

/* A saved harvest booking has immutable membership; corrections affect all its records. */
const isHarvestBooking=l=>!!l&&(l.acts||[]).includes('harvest')&&['drying','curing'].includes(l.phase);
function harvestPhaseDateValid(p,phase,date){
 if(!validHarvestDate(date)||date>ymd())return false;
 const keys=['germination','seedling','veg','flower','drying','curing','done'],index=keys.indexOf(phase);
 return keys.every((key,i)=>!p.phases?.[key]||i===index||(i<index?p.phases[key]<=date:p.phases[key]>=date));
}
function bookingForPlant(p,phase){return logsOfPlant(p.id).find(l=>isHarvestBooking(l)&&l.phase===phase)}
/* All entry points use the same booking correction and dependent records. */
function harvestBookingRecords(l,date,weight,ps=(l.plantIds||[]).map(get).filter(Boolean)){
 const curing=l.phase==='curing',previousDate=l.date.slice(0,10),id=l.id;
 if(!validHarvestDate(date)||date>ymd()||ps.some(p=>!harvestPhaseDateValid(p,l.phase,date))){toast('Das Datum muss innerhalb der Phasenfolge liegen und darf nicht in der Zukunft sein');return null}
  const updated={...l,date:date+l.date.slice(10),harvest:{...l.harvest}};
  if(curing){if(weight==null)delete updated.harvest.dry;else updated.harvest.dry=weight}
  const records=[updated];
  for(const p of ps){
   if(p.phases?.[l.phase]!==date&&bookingForPlant(p,l.phase)?.id===id)records.push({...p,phases:{...p.phases,[l.phase]:date}});
   const a=archiveOf(p.id);if(!a)continue;
   const share=num(p.dry)!=null&&num(p.dry)>=0?{v:num(p.dry),avg:false}:weight==null?null:{v:weight/Math.max(new Set(l.plantIds).size,l.harvest?.n||0),avg:true};
   records.push({...a,harvest:(a.harvest||[]).map(h=>h.id===id?{...h,date:updated.date,weight:updated.harvest}:h),yield:curing&&bookingForPlant(p,'curing')?.id===id?{...a.yield,dry:share}:a.yield});
  }
  if(date!==previousDate){
   for(const t of all('task').filter(t=>t.curingLogId===id||t.harvestLogId===id&&!t.done)){
    const due=t.curingReminder?(t.relativeDays?addDays(date,t.relativeDays):t.due):date;
    if(!validHarvestDate(due)){toast('Das Erinnerungsdatum ist ungültig');return null}
    records.push({...t,due});
   }
   for(const run of allHarvestRuns().filter(r=>r.logId===id||(r.harvestLogIds||[]).includes(id))){
    const days=runHarvestLogs(run).map(h=>h.id===id?updated.date:h.date).sort();
    // The final transfer closes the run: partial harvests stay on or before it, the final one on or after them.
    const finalDate=run.logId===id?updated.date:(get(run.logId)?.date||run.date);
    if(days.some(d=>d.slice(0,10)>finalDate.slice(0,10))){toast(run.logId===id?'Die Schluss-Ernte darf nicht vor einer Teil-Ernte desselben Runs liegen':'Eine Teil-Ernte darf nicht nach der Schluss-Ernte ihres Runs liegen');return null}
    records.push({...run,date:run.logId===id?updated.date:run.date,firstHarvestDate:days[0]||run.firstHarvestDate});
   }
  }
 return records;
}
function editHarvestBooking(id,requestedDate){
 const l=get(id);if(!isHarvestBooking(l))return;
 const curing=l.phase==='curing',ps=(l.plantIds||[]).map(get).filter(Boolean);
 const o=formSheet(curing?'Curing-Charge korrigieren':'Erntebuchung korrigieren',[
  {n:'date',l:'Datum',t:'date',d:requestedDate||l.date.slice(0,10)},
  ...(curing?[{n:'total',l:'Trockengewicht gesamt (g) · optional',t:'number',d:l.harvest?.dry}]:[])
 ],null,async v=>{
  const current=get(id),weight=num(v.total);
  if(!current||current.updated!==l.updated||ps.some(p=>get(p.id)?.updated!==p.updated)){toast('Die Charge wurde inzwischen geändert. Bitte neu öffnen');return false}
  if(curing&&($('[name=total]',o).validity.badInput||v.total!==''&&(weight==null||weight<0))){toast('Bitte ein Trockengewicht ab 0 g eingeben');return false}
  const records=harvestBookingRecords(l,v.date,weight,ps);if(!records)return false;
  await putFormItems(records);render();toast('Charge korrigiert');
 });
 if(curing){const field=$('[name=total]',o);field.min='0';field.step='any'}
 $('form',o).insertAdjacentHTML('afterbegin',`<p class="small" data-user-text>${ps.map(p=>esc(p.name)).join(', ')}</p>`);
 if(canCancelHarvestBooking(l)){
  $('form',o).insertAdjacentHTML('beforeend','<button type="button" class="btn danger block" data-cancel-booking>Vorgang stornieren</button>');
  $('[data-cancel-booking]',o).onclick=saveAction(o,async()=>{
   if(!await confirmDlg('Diese Buchung zurücknehmen und die Pflanzen in die vorherige Phase zurücksetzen?','Stornieren',true))return;
   const latest=get(id);if(!latest||latest.updated!==l.updated||!canCancelHarvestBooking(latest)){toast('Der Vorgang kann inzwischen nicht mehr storniert werden');return}
   const source=new Map(Object.entries(latest.fromEnvs).flatMap(([eid,ids])=>ids.map(pid=>[pid,eid||null])));
   const writes=latest.plantIds.map(pid=>{const p=get(pid),phases={...p.phases};delete phases[latest.phase];return {...p,phases,envId:source.get(pid)}});
   const tasks=all('task').filter(t=>t.curingLogId===id||t.harvestLogId===id);
   const runs=allHarvestRuns().filter(r=>r.logId===id);
   await putFormItems(writes,[],[id,...tasks.map(t=>t.id),...runs.map(r=>r.id)]);
   for(const photo of latest.photos||[])await releasePhoto(photo);
   closeOverlay(o);const previous=$$('.overlay').at(-1);if(previous?.querySelector('[data-correct-booking]'))closeOverlay(previous);render();toast('Vorgang storniert');
  });
 }else $('form',o).insertAdjacentHTML('beforeend','<p class="muted small">Stornierung ist nur möglich, solange keine Folgeeinträge oder bestätigten Wartungsaktionen davon abhängen.</p>');
}
function canCancelHarvestBooking(l){
 if(!isHarvestBooking(l)||!l.fromEnvs||!l.plantIds?.length)return false;
 const source=new Map(Object.entries(l.fromEnvs).flatMap(([eid,ids])=>ids.map(pid=>[pid,eid||null])));
 if(l.plantIds.some(pid=>{const p=get(pid),eid=source.get(pid);return !p||p.archived||!source.has(pid)||eid&&!get(eid)||curPhase(p).k!==l.phase||bookingForPlant(p,l.phase)?.id!==l.id||logsOfPlant(pid).some(h=>h.id!==l.id&&h.date>l.date)}))return false;
 if(all('task').some(t=>t.harvestLogId===l.id&&t.done))return false;
 if(all('harvestReview').some(r=>r.logId===l.id))return false;
 const runs=allHarvestRuns().filter(r=>r.logId===l.id);
 if(allHarvestRuns().some(r=>r.logId!==l.id&&(r.harvestLogIds||[]).includes(l.id)))return false;
 return !runs.some(r=>tentRuns(r.envId).some(n=>n.sequence>r.sequence)||all('filterService').some(s=>(s.coveredRuns||[]).includes(r.id)))&&
  // Older bookings may have generated unlinked cleaning tasks; preserve their physical history.
  (l.bookingVersion===1||!all('task').some(t=>t.act==='clean'&&t.due===l.date.slice(0,10)&&Object.keys(l.fromEnvs).includes(t.envId)));
}
function reviewCuringBatch(ids){
 const logs=[...new Map(ids.flatMap(pid=>logsOfPlant(pid).filter(isHarvestLog)).map(l=>[l.id,l])).values()].filter(l=>harvestStrains(l).length);
 if(!logs.length){toast('Keine Ernte mit Sortenangabe vorhanden');return}
 if(logs.length===1){reviewHarvest(logs[0].id);return}
 openOverlay(`<div class="shead"><button class="btn" data-x>Schließen</button><b>Ernte bewerten</b></div><div class="sbody"><div class="in">${logs.map(l=>`<button class="btn block" style="margin-bottom:8px" onclick="${invCall('reviewHarvest',l.id)}">${esc(fmtDay(l.date)+' · '+harvestStrains(l).map(p=>p.strain).join(', '))}</button>`).join('')}</div></div>`);
}
function vCuring(){
 const ps=activePlants().filter(activeCuringPlant).sort(byName),groups=new Map();
 for(const p of ps){const l=curingBatch(p).log,key=l?.id||p.id;if(!groups.has(key))groups.set(key,{log:l,plants:[]});groups.get(key).plants.push(p)}
 return head('Curing-Chargen')+`<div class="wrap">${[...groups.values()].map(({log,plants})=>{
  const ids=plants.map(p=>p.id),t=curingReminderFor(plants[0]),weight=log?num(log.harvest?.dry):batchWeight(plants,'dry');
  const dates=[...new Set(plants.map(p=>p.phases?.curing).filter(Boolean))].sort().map(fmtDay).join(' · ');
  return `<section class="card" data-curing-batch="${esc(log?.id||plants[0].id)}"><div class="row"><b class="grow1">🫙 ${esc(plants.length+(plants.length===1?' Pflanze':' Pflanzen'))}</b><span class="pill">${weight==null?'Gewicht offen':fmtN(weight,2)+' g'+(log?' Charge':'')}</span></div><p class="small" data-user-text>${plants.map(p=>esc(p.name)).join(', ')}</p><p class="muted small">Start ${esc(dates||'–')} · ${t?.due?esc((t.done?'Kontrolliert: ':'Erinnerung: ')+fmtDay(t.due)):'Keine Erinnerung'}</p><div class="chips">${log?`<button class="btn" onclick="${invCall('editHarvestBooking',log.id)}">Gewicht / Datum</button>`:`<button class="btn" onclick="${invCall('editLegacyDryWeight',plants[0].id)}">Gewicht</button>`}<button class="btn" onclick="${invCall('editCuringReminder',plants[0].id)}">Erinnerung</button><button class="btn" onclick="${invCall('reviewCuringBatch',ids)}">Ernte bewerten</button><button class="btn primary" onclick="${invCall('archiveCuringBatch',ids)}">Gemeinsam archivieren</button></div>${curingMicroscopy(plants)}</section>`;
 }).join('')||'<div class="empty">Keine aktiven Curing-Chargen.</div>'}</div>`;
}
function archiveCuringBatch(ids){
 const ps=ids.map(get).filter(activeCuringPlant);if(!ps.length)return;
 const o=formSheet('Charge gemeinsam archivieren',[{n:'date',l:'Abschlussdatum',t:'date',d:ymd()},{n:'note',l:'Gemeinsame Notiz · optional',t:'textarea'}],null,async v=>{
  const selected=ps.filter(p=>$(`[data-archive-pid="${CSS.escape(p.id)}"]`,o).checked);
  if(!selected.length){toast('Bitte Pflanzen auswählen');return false}
  if(selected.some(p=>get(p.id)?.updated!==p.updated||!activeCuringPlant(get(p.id)))){toast('Charge wurde geändert. Bitte neu öffnen');return false}
  if(selected.some(p=>!harvestPhaseDateValid(p,'done',v.date))){toast('Abschlussdatum muss ab Curing-Start bis heute liegen');return false}
  const records=[];
  for(const p of selected){const old=archiveOf(p.id),archive=makeHarvestArchive(p,v.date,v.note||old?.note||'',old);records.push(archive,{...p,archived:true,harvestArchiveId:archive.id,envId:null,phases:{...p.phases,done:v.date}})}
  const selectedIds=selected.map(p=>p.id);await putFormItems([...records,...closingCuringReminders(selectedIds)]);render();toast('Charge archiviert',[['Ernte bewerten',()=>reviewCuringBatch(selectedIds)],['Archiv',()=>go({v:'archive'})]]);
 });
 $('form',o).insertAdjacentHTML('afterbegin',`<div class="card">${ps.map(p=>`<label class="row"><input type="checkbox" data-archive-pid="${esc(p.id)}" checked><span data-user-text>${esc(p.name)}</span></label>`).join('')}</div><p class="muted small">Bilder können später pro Pflanze ergänzt werden.</p>`);
}

function editLegacyDryWeight(pid){
 const p=get(pid);if(!p||bookingForPlant(p,'curing'))return;
 const old=archiveOf(pid),share=plantShare(p,'dry');
 const o=formSheet('Trockengewicht',[{n:'total',l:'Trockengewicht (g) · optional',t:'number',d:share?.v}],null,async v=>{
  const weight=num(v.total);
  if($('[name=total]',o).validity.badInput||v.total!==''&&(weight==null||weight<0)){toast('Bitte ein Trockengewicht ab 0 g eingeben');return false}
  if(get(pid)?.updated!==p.updated||archiveOf(pid)?.updated!==old?.updated){toast('Pflanze wurde geändert. Bitte neu öffnen');return false}
  const records=[{...p,dry:weight}];if(old)records.push({...old,yield:{...old.yield,dry:weight==null?null:{v:weight,avg:false}}});
  await putFormItems(records);render();toast('Trockengewicht gespeichert');
 });
 $('[name=total]',o).min='0';
}

/* Date corrections for plants without a shared booking also retain reminder consistency. */
function phaseCorrectionRecords(before,after){
 const records=new Map([[after.id,after]]);
 for(const phase of ['germination','seedling','veg','flower']){const date=after.phases?.[phase];if(date&&date!==before.phases?.[phase]&&!harvestPhaseDateValid(after,phase,date)){toast('Das Datum muss innerhalb der Phasenfolge liegen und darf nicht in der Zukunft sein');return null}}
 for(const phase of ['drying','curing']){
  const old=before.phases?.[phase],date=after.phases?.[phase];if(old===date)continue;
  const booking=bookingForPlant(before,phase);
  if(!old&&date&&!booking){toast('Bitte Ernten bzw. Ins Glas für den Phasenwechsel verwenden');return null}
  if(booking){
   if(!date||(booking.plantIds||[]).length!==1){toast('Bitte die gemeinsame Erntebuchung korrigieren oder stornieren');return null}
   const corrected=harvestBookingRecords(booking,date,num(booking.harvest?.dry),[after]);if(!corrected)return null;
   for(const record of corrected){const existing=records.get(record.id);if(existing?.type==='harvestArchive'){records.set(record.id,{...record,harvest:existing.harvest.map(h=>h.id===booking.id?(record.harvest.find(x=>x.id===h.id)||h):h),yield:phase==='curing'?record.yield:existing.yield})}else records.set(record.id,record)}
  }else if(date&&!harvestPhaseDateValid(after,phase,date)){toast('Das Datum muss innerhalb der Phasenfolge liegen und darf nicht in der Zukunft sein');return null}
  if(phase==='curing'&&!booking){
   if(!date)closingCuringReminders(before.id).forEach(t=>records.set(t.id,t));
   else{const t=curingReminderFor(before);if(t?.relativeDays&&!t.done){const start=(t.plantIds||[]).map(id=>id===after.id?date:get(id)?.phases?.curing).filter(Boolean).sort()[0];if(start){const due=addDays(start,t.relativeDays);if(!validHarvestDate(due)){toast('Das Erinnerungsdatum ist ungültig');return null}records.set(t.id,{...t,due})}}}
  }
 }
 return [...records.values()];
}
