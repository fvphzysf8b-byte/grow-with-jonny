/* Room work has its own records, without plant/tent actions or automatic diary logs. */
const ROOM_CATEGORIES=['Ordnung','Reinigung','Belüftung','Messgeräte','Montage','Sonstiges'];
const ROOM_CATEGORY_ICONS={'Ordnung':'tidy','Reinigung':'clean','Belüftung':'fan','Messgeräte':'meter','Montage':'tools','Sonstiges':'note'};
const roomCategoryIcon=category=>picsartIcon(ROOM_CATEGORY_ICONS[category]||'note','📝');
const ROOM_SUGGESTIONS=[['Aufräumen','Ordnung'],['Sortieren','Ordnung'],['Sauber machen','Reinigung'],['Belüftung prüfen','Belüftung'],['Belüftung montieren','Montage'],['Messgeräte kalibrieren','Messgeräte']];
const roomTodos=()=>all('roomTodo').sort((a,b)=>(a.done?1:0)-(b.done?1:0)||(a.priority==='high'?-1:0)-(b.priority==='high'?-1:0)||(a.due||'9999').localeCompare(b.due||'9999')||(b.created||'').localeCompare(a.created||''));
const roomDueTodos=()=>roomTodos().filter(t=>!t.done&&!t.archived&&t.due&&t.due<=ymd());
const roomMaterial=t=>(t.material||'').split('\n').map(x=>x.trim()).filter(Boolean);
const roomOnList=(t,name)=>openBuyItems().some(x=>(x.roomTodoId===t.id||!x.roomTodoId)&&sameStockName(x.name,name));
function roomDueShort(t){if(!t.due)return'Ohne Datum';const d=dayDiff(ymd(),t.due);return d<0&&!t.done?'Überfällig':d===0?'Heute':d===1?'Morgen':fmtDay(t.due)}
function roomReminderRows(soon=false){return roomTodos().filter(t=>!t.done&&!t.archived&&t.due&&(soon?t.due>ymd()&&t.due<=addDays(ymd(),3):t.due<=ymd())).map(t=>roomTodoRow(t,true)).join('')}
/* compact: slim header row in Today (title + short meta, no note/material). */
function roomTodoRow(t,compact=false){const late=!t.done&&t.due&&t.due<ymd(),material=roomMaterial(t);
 const meta=[compact?'Growraum':'',esc(t.category||'Sonstiges'),t.priority==='high'?'Wichtig':'',esc(compact?roomDueShort(t):dueLabel(t))].filter(Boolean).join(' · ');
 let h=`<article class="card room-todo ${t.done?'room-todo-done':''} ${compact?'room-todo-compact':''}" data-room-id="${esc(t.id)}"><div class="row"><button class="chk ${t.done?'on':''}" aria-label="${esc(t.title)}: ${t.done?'wieder öffnen':'erledigen'}" aria-pressed="${!!t.done}" ${t.archived?'disabled':''} onclick="${invCall('toggleRoomTodo',t.id)}">${t.done?'✓':''}</button><button class="grow1 room-todo-title" data-user-text onclick="${invCall('editRoomTodo',t.id)}"><b>${roomCategoryIcon(t.category)} ${esc(t.title)}</b><span class="${late?'st bad':'muted'}">${meta}</span></button></div>`;
 if(!compact){
  if(t.note)h+=`<p class="room-todo-note" data-user-text>${esc(t.note)}</p>`;
  if(material.length)h+=`<div class="room-material"><div class="small muted">Material</div>${material.map(m=>`<div class="room-material-row"><span data-user-text>${esc(m)}</span>${roomOnList(t,m)?'<span class="st ok small" data-material-listed>✓ auf der Liste</span>':`<button class="btn" data-color="action" data-material-buy ${t.archived?'disabled':''} onclick="${invCall('roomMaterialToList',t.id,m)}">${picsartIcon('shopping','🛒')} Auf die Liste</button>`}</div>`).join('')}</div>`;
  if(t.doneAt)h+=`<div class="muted small">Erledigt am ${fmtDay(t.doneAt.slice(0,10))}</div>`;
  if(t.archived)h+=`<button class="btn" onclick="${invCall('restoreRoomTodo',t.id)}">Aus Archiv holen</button>`;
 }
 return h+`</article>`}
function roomGroups(list){const today=ymd(),week=addDays(today,7),groups=[['now','Überfällig & heute',t=>t.due&&t.due<=today],['week','Nächste 7 Tage',t=>t.due&&t.due>today&&t.due<=week],['later','Später',t=>t.due&&t.due>week],['none','Ohne Datum',t=>!t.due]];
 return groups.map(([key,title,test])=>({key,title,items:list.filter(test)})).filter(g=>g.items.length)}
function vRoomTodos(){if(R.todoFilter==='log')return vRoomLog();if(R.todoFilter==='equipment')return vRoomEquipment();const filter=R.todoFilter||'open',cat=R.todoCat||'',q=(R.search||'').toLocaleLowerCase('de');const todos=roomTodos(),inTab=t=>filter==='archive'?t.archived:!t.archived&&(filter==='done'?t.done:!t.done);
 const shown=todos.filter(t=>inTab(t)&&(!cat||(t.category||'Sonstiges')===cat)&&[t.title,t.note,t.category,t.material].join(' ').toLocaleLowerCase('de').includes(q));
 if(filter==='done')shown.sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||''));
 const cats=ROOM_CATEGORIES.filter(c=>c===cat||todos.some(t=>inTab(t)&&(t.category||'Sonstiges')===c));
 const list=filter==='open'&&shown.length?roomGroups(shown).map(g=>`<section class="room-group" data-room-group="${g.key}"><div class="h2">${g.title} · ${g.items.length}</div>${g.items.map(t=>roomTodoRow(t)).join('')}</section>`).join(''):shown.map(t=>roomTodoRow(t)).join('');
 return head('Growraum-To-dos')+`<div class="wrap room-todos">${roomTodoTabs(filter)}<p class="muted small">Arbeiten im Growraum: Ordnung, Reinigung, Belüftung, Messgeräte und Montage. Mit Datum auch in Heute und im Kalender sichtbar.</p>${filter==='open'?roomHintsHTML():''}<button class="btn primary block" onclick="editRoomTodo()">+ Growraum-Aufgabe</button><div class="room-log-links"><button class="btn" data-room-log-add onclick="editRoomLog()">${picsartIcon('note','📝')} Aktion eintragen</button><button class="btn" data-room-log-link onclick="R.todoFilter='log';R.search='';render()">${picsartIcon('note','📝')} Logbuch ansehen</button></div><details class="room-suggestions" ${todos.length?'':'open'}><summary>Vorschläge für neue Aufgaben</summary><div class="chips">${ROOM_SUGGESTIONS.map(([title,category])=>`<button class="chip" onclick="${invCall('editRoomTodo',null,{title,category})}">${roomCategoryIcon(category)} ${esc(title)}</button>`).join('')}</div></details>${cats.length>1||cat?`<div class="chips room-cats" aria-label="Bereich filtern"><button class="chip ${cat?'':'on'}" aria-pressed="${!cat}" onclick="R.todoCat='';render()">Alle</button>${cats.map(c=>`<button class="chip ${cat===c?'on':''}" data-room-cat="${esc(c)}" aria-pressed="${cat===c}" onclick="${esc('R.todoCat='+JSON.stringify(c)+';render()')}">${roomCategoryIcon(c)} ${esc(c)}</button>`).join('')}</div>`:''}<label class="field inventory-search"><span>Suchen</span><input data-inventory-search type="search" value="${esc(R.search||'')}" placeholder="Aufgabe, Material oder Notiz" oninput="inventoryFilter(this.value)"></label>${list||`<div class="empty">${q||cat?'Keine passenden Aufgaben.':filter==='open'?'Keine offenen Growraum-Aufgaben.':filter==='done'?'Noch keine erledigten Aufgaben.':'Das Archiv ist leer.'}</div>`}<p class="muted tiny">${signedIn()?'Mit eurem bestehenden Cloud-Konto synchronisiert.':'Ohne Cloud-Anmeldung auf diesem Gerät gespeichert. Cloud-Sync unter Mehr aktivieren.'}</p></div>`;
}
function editRoomTodo(id,seed={}){const ex=get(id),revision=ex?.updated,x=ex||{title:seed.title||'',category:seed.category||'Sonstiges',priority:'normal',due:seed.due||'',note:'',material:''};
 const o=formSheet(ex?'Growraum-Aufgabe bearbeiten':'Neue Growraum-Aufgabe',[
 {n:'title',l:'Was ist zu tun?',ph:'z. B. Abluftschlauch montieren'},
 [{n:'category',l:'Bereich',t:'select',noEmpty:true,o:ROOM_CATEGORIES},{n:'priority',l:'Priorität',t:'select',noEmpty:true,o:[['normal','Normal'],['high','Wichtig']]}],
 {n:'due',l:'Datum · optional',t:'date'},
 {n:'material',l:'Material · optional, ein Teil pro Zeile',t:'textarea',ph:'z. B.\nAbluftschlauch 125 mm\nSchlauchschellen'},
 {n:'note',l:'Notizen · optional',t:'textarea',ph:'Was ist noch zu beachten?'}],x,async v=>{
  if(!invCurrent(id,revision,'Diese Aufgabe'))return false;if(!v.title){toast('Bitte eine Aufgabe eintragen');return false}
  const hintKey=seed.hintKey||hints?.chosen()?.hintKey,current=get(id),material=(v.material||'').split('\n').map(s=>s.trim()).filter(Boolean).join('\n');
  await putFormItems([{...(current||{id:uid(),type:'roomTodo',created:new Date().toISOString(),done:false,archived:false,...(hintKey?{hintKey}:{})}),title:v.title,category:v.category,priority:v.priority,due:v.due||null,material,note:v.note}]);render();toast('Growraum-Aufgabe gespeichert');
 });
 const hints=ex||seed.title?null:bindRoomHints(o,roomTaskHints(),h=>{$('[name=due]',o).value=h.due||''});
 if(ex){const b=document.createElement('button');b.type='button';b.className='btn block';b.textContent=ex.archived?'Aus Archiv holen':'Ins Archiv legen';$('form',o).appendChild(b);b.onclick=saveAction(o,async()=>{if(!invCurrent(id,revision,'Diese Aufgabe'))return;await archiveRoomTodo(id,!ex.archived);closeOverlay(o)})}
}
async function toggleRoomTodo(id){const row=document.querySelector('[data-room-id="'+CSS.escape(id)+'"]');if(!row)return;await saveAction(row,async()=>{const t=get(id);if(!t||t.archived)return;const done=!t.done;await putFormItems(roomCompletionRecords(t,done));render()})()}
function roomMaterialToList(id,name){const t=get(id);if(!t)return;if(roomOnList(t,name)){toast('Steht schon auf der Bestellliste');return}editBuyItem(null,{name,unit:'Stück',note:'Für: '+t.title,roomTodoId:id})}
async function archiveRoomTodo(id,archived){const t=get(id);if(!t)return;await putFormItems([{...t,archived}]);render();toast(archived?'Aufgabe archiviert':'Aufgabe wieder sichtbar')}

async function restoreRoomTodo(id){const row=document.querySelector('[data-room-id=\"'+CSS.escape(id)+'\"]');if(!row)return;await saveAction(row,()=>archiveRoomTodo(id,false))()}
