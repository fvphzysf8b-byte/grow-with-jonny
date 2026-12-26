/* Room work has a separate history and never creates plant/tent diary entries. */
const ROOM_CALIBRATION_TYPES=new Map([['ph','pH'],['ec','EC'],['both','pH und EC']]);
const ROOM_SERVICE_ACTIONS=new Map([
 ['calibration',{label:'Kalibrierung',category:'Messgeräte',deviceCategories:['meter','phEcMeter'],deviceLabel:'Messgerät',icon:'phEcMeter',fallback:'📏'}],
 ['pumpCleaning',{label:'Pumpenreinigung mit Purolyt',category:'Reinigung',deviceCategories:['electricPump'],deviceLabel:'Pumpe',icon:'electricPump',fallback:'🔧'}]
]);

function roomServiceButtons(){
 return [...ROOM_SERVICE_ACTIONS].map(([key,action])=>
  `<button class="btn" type="button" onclick="${invCall('editRoomLog',null,key)}">${picsartIcon(action.icon,action.fallback)} ${action.label} eintragen</button>`
 ).join('');
}

function roomLogEntries(){return viewCached('roomLogEntries',()=>{const entries=all('roomLog'),logged=new Set(entries.map(l=>l.todoId)),legacy=roomTodos().filter(t=>t.done&&t.doneAt&&!t.roomLogId&&!logged.has(t.id)).map(t=>({id:'legacy:'+t.id,type:'roomLog',title:t.title,category:t.category,note:t.note,date:t.doneAt,todoId:t.id,legacy:true}));return [...entries,...legacy].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||a.id.localeCompare(b.id))}).slice()}
function roomTodoTabs(filter){
 const todos=roomTodos();
 const options=[
  ['open','Offen',todos.filter(t=>!t.archived&&!t.done).length],
  ['done','Erledigt',todos.filter(t=>!t.archived&&t.done).length],
  ['archive','Archiv',todos.filter(t=>t.archived).length],
  ['log','Logbuch',roomLogEntries().filter(l=>!l.archived).length],
  ['equipment','Ausrüstung']
 ];
 return `<div class="tabs room-tabs" aria-label="Growraum">${options.map(([key,label,count])=>`<button class="tab ${filter===key?'on':''}" data-color="${key==='open'?'action':'note'}" onclick="R.todoFilter='${key}';render()">${label}${count!=null?' · '+count:''}</button>`).join('')}</div>`;
}
function roomCompletionRecords(t,done){
 const next={...t,done,doneAt:done?nowLocal():null};
 if(done){const cycle=(Number(t.roomLogCycle)||0)+1,id='room-log:'+t.id+':'+cycle;next.roomLogCycle=cycle;next.roomLogId=id;return[next,{id,type:'roomLog',todoId:t.id,source:'task',title:t.title,category:t.category||'Sonstiges',note:t.note||'',...(t.hintKey?{hintKey:t.hintKey}:{}),date:next.doneAt,created:new Date().toISOString(),cancelled:false}]}
 const log=t.roomLogId&&get(t.roomLogId);return[next,...(log?[{...log,cancelled:true,cancelledAt:nowLocal()}]:[])];
}
function roomLogCard(l){
 const service=l.equipmentService,action=ROOM_SERVICE_ACTIONS.get(service?.kind);
 const icon=action?picsartIcon(action.icon,action.fallback):roomCategoryIcon(l.category);
 return `<article class="card room-log-entry" data-room-log="${esc(l.id)}">
  <div class="row">${icon}<b class="grow1" data-user-text>${esc(l.title)}</b>${l.cancelled?'<span class="pill">Zurückgenommen</span>':''}</div>
  <p class="muted small">${esc(fmtDay((l.date||'').slice(0,10)))} · ${esc((l.date||'').slice(11,16))} · ${esc(l.category||'Sonstiges')}</p>
  ${service?.deviceName?`<p class="small" data-user-text>Gerät · ${esc(service.deviceName)}</p>`:''}
  ${service?.reference?`<p class="small" data-user-text>Referenzlösung · ${esc(service.reference)}</p>`:''}
  ${l.note?`<p class="room-todo-note" data-user-text>${esc(l.note)}</p>`:''}
  <p class="muted tiny">${l.legacy?'Aus einer früher erledigten Raumaufgabe':l.todoId?'Aus erledigter Raumaufgabe':'Direkt im Growraum eingetragen'}</p>
  ${l.legacy?'':`<button class="btn" onclick="${invCall('editRoomLog',l.id)}">${picsartIcon('note')} Eintrag bearbeiten</button>`}
 </article>`;
}

function vRoomLog(){
 const q=(R.search||'').toLocaleLowerCase('de'),limit=R.roomLogLimit||30;
 const entries=roomLogEntries().filter(l=>!!l.archived===!!R.roomLogArchive)
  .filter(l=>[l.title,l.category,l.note,l.equipmentService?.deviceName,l.equipmentService?.reference].join(' ').toLocaleLowerCase('de').includes(q));
 return head('Growraum-Logbuch')+`<div class="wrap room-todos room-log">
  ${roomTodoTabs('log')}
  <p class="muted small">Erledigte Raumaufgaben erscheinen automatisch hier. Weitere Arbeiten kannst du direkt eintragen.</p>
  <button class="btn primary block" data-new-room-log onclick="editRoomLog()">${picsartIcon('note')} + Raumaktion eintragen</button>
  <div class="chips">
   ${roomServiceButtons()}
   <button class="btn" data-room-log-archive onclick="R.roomLogArchive=!R.roomLogArchive;render()">${R.roomLogArchive?'Aktive Einträge ansehen':'Archivierte Einträge ansehen'}</button>
  </div>
  <label class="field inventory-search"><span>Logbuch durchsuchen</span><input data-inventory-search type="search" value="${esc(R.search||'')}" placeholder="Arbeit, Bereich oder Notiz" oninput="inventoryFilter(this.value)"></label>
  ${entries.slice(0,limit).map(roomLogCard).join('')||'<div class="empty">Noch keine passenden Raum-Einträge.</div>'}
  ${entries.length>limit?`<button class="btn block" onclick="R.roomLogLimit=${limit+30};render()">Weitere Einträge anzeigen</button>`:''}
 </div>`;
}

function editRoomLog(id,preset){
 const seed=typeof preset==='object'&&preset?preset:{};
 const old=get(id);
 if(id&&old?.type!=='roomLog')return;
 const revision=old?.updated,service=old?.equipmentService;
 const kind=old?service?.kind:preset;
 const action=ROOM_SERVICE_ACTIONS.get(kind);
 const isCalibration=kind==='calibration';
 const values=old||{title:seed.title||'',category:seed.category||'Sonstiges',date:nowLocal(),note:''};
 let title=old?'Raum-Eintrag bearbeiten':'Raumaktion eintragen';
 let fields=[
  {n:'title',l:'Was hast du gemacht?',ph:'z. B. Aufgeräumt oder Belüftung geprüft'},
  {n:'category',l:'Bereich',t:'select',noEmpty:true,o:ROOM_CATEGORIES}
 ];
 if(action){
  title=action.label+(old?' bearbeiten':' eintragen');
  const devices=roomEquipment().filter(device=>action.deviceCategories.includes(device.category)).map(device=>[device.id,device.name]);
  if(service?.deviceId&&!devices.some(([deviceId])=>deviceId===service.deviceId)){
   devices.push([service.deviceId,service.deviceName]);
  }
  fields=[
   {n:'deviceId',l:action.deviceLabel+' · optional',t:'select',noEmpty:true,o:[['','Ohne Gerätezuordnung'],...devices]}
  ];
  if(isCalibration){
   fields.unshift({n:'method',l:'Messgröße',t:'select',noEmpty:true,o:[...ROOM_CALIBRATION_TYPES],d:'ph'});
   fields.push({n:'reference',l:'Referenzlösung · optional'});
  }
 }
 fields.push({n:'date',l:'Datum und Uhrzeit',t:'datetime-local'},{n:'note',l:'Notizen · optional',t:'textarea'});
 const o=formSheet(title,fields,{...values,...service},async v=>{
  if(!invCurrent(id,revision,'Dieser Raum-Eintrag'))return false;
  if(!v.date||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v.date)){
   toast('Bitte Datum und Uhrzeit eintragen');return false;
  }
  const picked=hints?.chosen(),todo=get(picked?.todoId),hintKey=seed.hintKey||picked?.hintKey;
  const record={...(old||{id:uid(),type:'roomLog',source:'manual',created:new Date().toISOString(),...(hintKey?{hintKey}:{})}),date:v.date,note:v.note};
  if(action){
   const device=v.deviceId?get(v.deviceId):null;
   const sameDevice=!!v.deviceId&&v.deviceId===service?.deviceId;
   if(v.deviceId&&!sameDevice&&(device?.type!=='roomEquipment'||!action.deviceCategories.includes(device.category)||device.archived)){
    toast('Das Gerät ist inzwischen nicht mehr verfügbar. Bitte eine andere Auswahl treffen.');return false;
   }
   record.title=action.label;
   record.category=action.category;
   record.equipmentService={kind,deviceId:v.deviceId||null,deviceName:sameDevice?service.deviceName:device?.name||''};
   if(isCalibration){
    const method=ROOM_CALIBRATION_TYPES.get(v.method);
    if(!method){toast('Bitte eine Messgröße auswählen');return false}
    record.title=method+'-Kalibrierung';
    Object.assign(record.equipmentService,{method:v.method,reference:v.reference});
   }
  }else{
   if(!v.title){toast('Bitte eine Arbeit eintragen');return false}
   record.title=v.title;
   record.category=v.category;
  }
  /* Eine offene Aufgabe wird mit dem Eintrag erledigt, statt doppelt im Logbuch zu stehen */
  if(todo&&!todo.done&&!todo.archived){
   const [task,entry]=roomCompletionRecords(todo,true);
   await putFormItems([{...task,doneAt:v.date},{...entry,category:v.category,date:v.date,note:v.note}]);
   render();toast('Im Logbuch gespeichert · Aufgabe erledigt');return;
  }
  await putFormItems([record]);
  if(action&&!old){R.todoFilter='log';R.roomLogArchive=false;R.search=''}
  render();toast('Im Growraum-Logbuch gespeichert');
 });
 if(!old)roomLogShortcuts(o,!action&&!seed.title);
 const hints=old||action||seed.title?null:bindRoomHints(o,roomActionHints(),h=>{if(h.todoId)toast('Die Aufgabe wird beim Sichern abgehakt')});
 if(old){const b=document.createElement('button');b.type='button';b.className='btn block';b.textContent=old.archived?'Eintrag wiederherstellen':'Eintrag archivieren';$('form',o).appendChild(b);b.onclick=saveAction(o,async()=>{if(!invCurrent(id,revision,'Dieser Raum-Eintrag'))return;await putFormItems([{...get(id),archived:!old.archived}]);closeOverlay(o);render()})}
}
