/* Room work has a separate history and never creates plant/tent diary entries. */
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
function roomLogCard(l){return `<article class="card room-log-entry" data-room-log="${esc(l.id)}"><div class="row">${roomCategoryIcon(l.category)}<b class="grow1" data-user-text>${esc(l.title)}</b>${l.cancelled?'<span class="pill">Zurückgenommen</span>':''}</div><p class="muted small">${esc(fmtDay((l.date||'').slice(0,10)))} · ${esc((l.date||'').slice(11,16))} · ${esc(l.category||'Sonstiges')}</p>${l.note?`<p class="room-todo-note" data-user-text>${esc(l.note)}</p>`:''}<p class="muted tiny">${l.legacy?'Aus einer früher erledigten Raumaufgabe':l.todoId?'Aus erledigter Raumaufgabe':'Direkt im Growraum eingetragen'}</p>${l.legacy?'':`<button class="btn" onclick="${invCall('editRoomLog',l.id)}">${picsartIcon('note')} Eintrag bearbeiten</button>`}</article>`}
function vRoomLog(){const q=(R.search||'').toLocaleLowerCase('de'),entries=roomLogEntries().filter(l=>!!l.archived===!!R.roomLogArchive).filter(l=>[l.title,l.category,l.note].join(' ').toLocaleLowerCase('de').includes(q)),limit=R.roomLogLimit||30;return head('Growraum-Logbuch')+`<div class="wrap room-todos room-log">${roomTodoTabs('log')}<p class="muted small">Was im Raum passiert ist. Erledigte Raumaufgaben erscheinen automatisch hier; weitere Arbeiten kannst du direkt eintragen.</p><button class="btn primary block" data-new-room-log onclick="editRoomLog()">${picsartIcon('note')} + Raumaktion eintragen</button><button class="btn" data-room-log-archive onclick="R.roomLogArchive=!R.roomLogArchive;render()">${R.roomLogArchive?'Aktive Einträge ansehen':'Archivierte Einträge ansehen'}</button><label class="field inventory-search"><span>Logbuch durchsuchen</span><input data-inventory-search type="search" value="${esc(R.search||'')}" placeholder="Arbeit, Bereich oder Notiz" oninput="inventoryFilter(this.value)"></label>${entries.slice(0,limit).map(roomLogCard).join('')||'<div class="empty">Noch keine passenden Raum-Einträge.</div>'}${entries.length>limit?`<button class="btn block" onclick="R.roomLogLimit=${limit+30};render()">Weitere Einträge anzeigen</button>`:''}</div>`}
function editRoomLog(id,seed={}){const old=get(id),revision=old?.updated,x=old||{title:seed.title||'',category:seed.category||'Sonstiges',date:nowLocal(),note:''};
 const o=formSheet(old?'Raum-Eintrag bearbeiten':'Raumaktion eintragen',[{n:'title',l:'Was hast du gemacht?',ph:'z. B. Aufgeräumt oder Belüftung geprüft'},{n:'category',l:'Bereich',t:'select',noEmpty:true,o:ROOM_CATEGORIES},{n:'date',l:'Datum und Uhrzeit',t:'datetime-local'},{n:'note',l:'Notizen · optional',t:'textarea'}],x,async v=>{
  if(!invCurrent(id,revision,'Dieser Raum-Eintrag'))return false;if(!v.title||!v.date||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v.date)){toast('Bitte Arbeit und Datum mit Uhrzeit eintragen');return false}
  const picked=hints?.chosen(),todo=get(picked?.todoId),hintKey=seed.hintKey||picked?.hintKey;
  /* Eine offene Aufgabe wird mit dem Eintrag erledigt, statt doppelt im Logbuch zu stehen */
  if(todo&&!todo.done&&!todo.archived){const [task,entry]=roomCompletionRecords(todo,true);await putFormItems([{...task,doneAt:v.date},{...entry,category:v.category,date:v.date,note:v.note}]);render();toast('Im Logbuch gespeichert · Aufgabe erledigt');return}
  await putFormItems([{...(get(id)||{id:uid(),type:'roomLog',source:'manual',created:new Date().toISOString(),...(hintKey?{hintKey}:{})}),title:v.title,category:v.category,date:v.date,note:v.note}]);render();toast('Im Growraum-Logbuch gespeichert');
 });
 if(!old)roomLogShortcuts(o,!seed.title);
 const hints=old||seed.title?null:bindRoomHints(o,roomActionHints(),h=>{if(h.todoId)toast('Die Aufgabe wird beim Sichern abgehakt')});
 if(old){const b=document.createElement('button');b.type='button';b.className='btn block';b.textContent=old.archived?'Eintrag wiederherstellen':'Eintrag archivieren';$('form',o).appendChild(b);b.onclick=saveAction(o,async()=>{if(!invCurrent(id,revision,'Dieser Raum-Eintrag'))return;await putFormItems([{...get(id),archived:!old.archived}]);closeOverlay(o);render()})}
}
