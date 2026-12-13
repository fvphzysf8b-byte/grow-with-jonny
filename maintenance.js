/* Tent runs are recorded only at the final flowering-to-drying transfer. */
const filterTents=()=>envs().filter(e=>e.kind!=='dry'&&!isNurseryEnv(e));
const filterRuns=eid=>all('tentRun').filter(r=>r.envId===eid&&r.date&&r.date.slice(0,10)<=ymd());
function filterState(eid){
 const runs=filterRuns(eid),events=all('filterService').filter(s=>s.envId===eid&&s.date<=ymd()).sort((a,b)=>b.date.localeCompare(a.date)||(b.updated||0)-(a.updated||0)||b.id.localeCompare(a.id));
 const latest=events[0],covered=new Set(latest?.coveredRuns||[]),count=(latest?.baseRuns||0)+runs.filter(r=>!covered.has(r.id)&&(!latest||r.date.slice(0,10)>=latest.date)).length;
 return{count,due:count>=3,lastChange:events.find(s=>s.mode==='replace')?.date||null,hasSetup:!!latest,events};
}
const filterDueTents=()=>filterTents().filter(e=>filterState(e.id).due);
function filterReminderRows(){return filterDueTents().map(e=>`<div class="task filter-reminder" data-filter-env="${esc(e.id)}"><button class="chk" aria-label="Filterwechsel erfassen" onclick="${invCall('editFilterService',e.id,'replace')}">${picsartIcon('filter','🔧')}</button><button data-color="reminder" class="grow1" style="text-align:left" onclick="${invCall('editFilterService',e.id,'replace')}"><div class="tt">Aktivkohlefilter wechseln</div><div class="due late">${esc(e.name)} · ${filterState(e.id).count} abgeschlossene Runs seit dem Wechsel</div></button></div>`).join('')}
function filterMaintenanceBox(e){if(!filterTents().some(t=>t.id===e.id))return'';const s=filterState(e.id);
 return `<section class="card filter-maintenance" data-filter-maintenance="${esc(e.id)}"><div class="row">${picsartIcon('filter','🔧')}<b class="grow1">Aktivkohlefilter</b><span class="pill ${s.due?'st bad':''}">${s.count}/3 Runs</span></div><p class="${s.due?'st bad':'muted small'}">${s.due?'Wechsel fällig':'Wechsel nach jeweils drei abgeschlossenen Runs.'}</p><p class="muted small">${s.lastChange?'Letzter bestätigter Wechsel: '+fmtDay(s.lastChange):'Letzter Wechsel noch nicht eingetragen.'} Ein Run endet, sobald die letzte blühende Pflanze ins Trockenzelt umzieht.</p>${!s.hasSetup?'<p class="muted small">Neue Run-Abschlüsse werden ab jetzt gezählt. Frühere Runs kannst du über „Zähler einstellen“ ergänzen.</p>':''}<div class="inventory-actions"><button class="btn" data-color="action" onclick="${invCall('editFilterService',e.id,'replace')}">Filter gewechselt</button><button class="btn" onclick="${invCall('editFilterService',e.id,'adjust')}">Zähler einstellen</button><button class="btn" onclick="${invCall('editBuyItem',null,{name:'Aktivkohlefilter · '+e.name,unit:'Stück'})}">Auf die Bestellliste</button></div><details><summary>Wechsel und Zähleränderungen</summary>${s.events.map(x=>`<p class="small">${fmtDay(x.date)} · ${x.mode==='replace'?'Filter gewechselt':'Zähler auf '+x.baseRuns+' Runs eingestellt'}${x.note?`<br><span data-user-text>${esc(x.note)}</span>`:''}</p>`).join('')||'<p class="muted small">Noch keine Einträge.</p>'}</details></section>`;
}
function editFilterService(eid,mode){const e=get(eid);if(!e||!filterTents().some(x=>x.id===eid))return;const state=filterState(eid),revision=JSON.stringify(state.events.map(s=>[s.id,s.updated]));
 const o=formSheet(mode==='replace'?'Filterwechsel bestätigen':'Filter-Zähler einstellen',[
 {n:'date',l:mode==='replace'?'Filter gewechselt am':'Zählerstand gilt ab',t:'date',d:ymd()},
 ...(mode==='adjust'?[{n:'runs',l:'Abgeschlossene Runs seit dem letzten Wechsel',t:'number',d:state.count}]:[]),
 {n:'note',l:'Notiz · optional',t:'textarea'}],null,async v=>{
  if(!get(eid)||revision!==JSON.stringify(filterState(eid).events.map(s=>[s.id,s.updated]))){toast('Der Filter-Zähler wurde inzwischen geändert. Bitte neu öffnen');return false}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||v.date>ymd()){toast('Bitte ein gültiges Datum bis heute eintragen');return false}
  const baseRuns=mode==='replace'?0:num(v.runs);if(!Number.isInteger(baseRuns)||baseRuns<0){toast('Bitte eine ganze Run-Anzahl ab 0 eintragen');return false}
  const coveredRuns=filterRuns(eid).filter(r=>r.date.slice(0,10)<=v.date).map(r=>r.id);
  await putFormItems([{id:uid(),type:'filterService',envId:eid,mode,date:v.date,baseRuns,coveredRuns,note:v.note,created:new Date().toISOString()}]);render();toast(mode==='replace'?'Filterwechsel gespeichert':'Filter-Zähler gespeichert');
 });$('form',o).insertAdjacentHTML('afterbegin',`<p data-user-text><b>${esc(e.name)}</b></p>`);
}
