/* Location keys stay stable when their display names change; legacy text keys remain valid. */
const storageRecord=key=>all('stockPlace').find(p=>p.key===key);
const stockPlaceName=key=>storageRecord(key)?.name||key||'Allgemeiner Bestand';
function storageKeys(includeArchived=false){return [...new Set(['',...all('stockPlace').map(p=>p.key),...all('stockMove').flatMap(m=>[m.place||'',...(m.toPlace?[m.toPlace]:[])])])].filter(k=>includeArchived||!storageRecord(k)?.archived).sort((a,b)=>stockPlaceName(a).localeCompare(stockPlaceName(b),'de'))}
function storagePlaceField(value=''){return `<label class="field"><span>Lagerplatz · optional</span><select name="place">${storageKeys().map(key=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(stockPlaceName(key))}</option>`).join('')}<option value="__new__">+ Neuer Lagerplatz …</option></select></label><div data-new-place hidden><label class="field"><span>Name des neuen Lagerplatzes</span><input name="newPlace" placeholder="z. B. Regal im Growraum"></label></div>`}
function bindStoragePlace(o){const field=$('[name=place]',o),box=$('[data-new-place]',o);if(!field||!box)return;const update=()=>{box.hidden=field.value!=='__new__'};field.addEventListener('change',update);update()}
function readStoragePlace(o){const field=$('[name=place]',o);let key=field.value;
 if(key==='__new__'){const name=$('[name=newPlace]',o).value.trim().replace(/\s+/g,' ');if(!name){toast('Bitte einen Namen für den Lagerplatz eintragen');return null}
  const found=storageKeys(true).find(k=>stockPlaceName(k).toLocaleLowerCase('de')===name.toLocaleLowerCase('de'));
  if(found!==undefined)key=found;else{key='place:'+uid();return{key,records:[{id:key,key,type:'stockPlace',name,note:'',archived:false,created:new Date().toISOString()}]}}
 }
 if(storageRecord(key)?.archived||!storageKeys().includes(key)){toast('Bitte einen aktiven Lagerplatz auswählen');return null}return{key,records:[]};
}
function storagePlacesView(query=''){const keys=storageKeys(true),matches=k=>[stockPlaceName(k),storageRecord(k)?.note].join(' ').toLocaleLowerCase('de').includes(query);
 const card=key=>{const meta=storageRecord(key),products=stockProducts().filter(p=>stockBalance(p.id,key)!==0);return `<article class="card inventory-card" data-storage-key="${esc(key)}"><div class="row"><b class="grow1" data-user-text>${esc(stockPlaceName(key))}</b>${meta?.archived?'<span class="pill">Archiviert</span>':''}</div>${meta?.note?`<p class="inventory-note" data-user-text>${esc(meta.note)}</p>`:''}<p class="muted small">${products.length} Artikel mit Bestand</p>${products.map(p=>`<div class="inventory-booking"><span data-user-text>${esc(p.name)}</span><b>${stockQty(stockBalance(p.id,key),p.unit)}</b></div>`).join('')||'<p class="muted small">Dieser Lagerplatz ist leer.</p>'}<div class="inventory-actions"><button class="btn" onclick="${invCall('showStorageStock',key)}">Bestand ansehen</button>${key?`<button class="btn" onclick="${invCall('editStoragePlace',key)}">Bearbeiten</button>`:''}</div></article>`};
 const active=keys.filter(k=>matches(k)&&!storageRecord(k)?.archived),archived=keys.filter(k=>matches(k)&&storageRecord(k)?.archived);
 return active.map(card).join('')+(archived.length?`<details class="inventory-group"><summary>Archivierte Lagerplätze · ${archived.length}</summary>${archived.map(card).join('')}</details>`:'');
}
function showStorageStock(key){R.tab='stock';R.placeFilter=key;R.search='';render()}
function editStoragePlace(key){const old=key===undefined?null:storageRecord(key),revision=old?.updated;
 const o=formSheet(old||key!==undefined?'Lagerplatz bearbeiten':'Neuer Lagerplatz',[{n:'name',l:'Name',ph:'z. B. Vorratsschrank'},{n:'note',l:'Beschreibung · optional',t:'textarea',ph:'z. B. Keller, zweites Regal oben'}],old||{name:key||'',note:''},async v=>{
  if(old&&!invCurrent(old.id,revision))return false;const name=v.name.replace(/\s+/g,' ');if(!name){toast('Bitte einen Namen eintragen');return false}
  if(storageKeys(true).some(k=>k!==key&&stockPlaceName(k).toLocaleLowerCase('de')===name.toLocaleLowerCase('de'))){toast('Ein Lagerplatz mit diesem Namen ist bereits vorhanden');return false}
  const id=old?.id||(key!==undefined?'place-meta:'+key:'place:'+uid()),placeKey=key===undefined?id:key;
  await putFormItems([{...(old||{id,key:placeKey,type:'stockPlace',archived:false,created:new Date().toISOString()}),name,note:v.note}]);render();toast('Lagerplatz gespeichert');
 });
 if(key!==undefined){const b=document.createElement('button');b.type='button';b.className='btn block';b.textContent=old?.archived?'Lagerplatz wieder aktivieren':'Lagerplatz archivieren';$('form',o).appendChild(b);
  b.onclick=saveAction(o,async()=>{if(old&&!invCurrent(old.id,revision))return;const id=old?.id||'place-meta:'+key;await putFormItems([{...(old||{id,key,type:'stockPlace',name:stockPlaceName(key),note:'',created:new Date().toISOString()}),archived:!old?.archived}]);closeOverlay(o);render();toast('Lagerplatz aktualisiert')});
  $('form',o).insertAdjacentHTML('beforeend','<p class="muted small">Archivierte Plätze behalten ihre Bestände und Buchungen. Neue Zugänge sind dort erst nach dem Aktivieren möglich.</p>');
 }
}
function editStockTransfer(id){const p=get(id),sources=stockPlaces(id).filter(k=>stockBalance(id,k)>0);if(!p||!sources.length){toast('Kein Bestand zum Umbuchen vorhanden');return}
 const o=openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Bestand umbuchen</b><button class="btn primary" data-s>Umbuchen</button></div><div class="sbody"><div class="in"><p data-user-text><b>${esc(p.name)}</b> · ${esc(p.unit)}</p><label class="field"><span>Von Lagerplatz</span><select name="from">${sources.map(k=>`<option value="${esc(k)}">${esc(stockPlaceName(k))} · ${stockQty(stockBalance(id,k),p.unit)}</option>`).join('')}</select></label>${storagePlaceField()}${nf('amount','Menge ('+esc(p.unit)+')')}<label class="field"><span>Notiz · optional</span><input name="note" placeholder="Grund der Umbuchung"></label></div></div>`);bindStoragePlace(o);
 const moveId=uid();$('[data-s]',o).onclick=saveAction(o,async()=>{const from=$('[name=from]',o).value,to=readStoragePlace(o),amount=num($('[name=amount]',o).value);if(!to)return;
  if(!get(id)||get(id).unit!==p.unit){toast('Der Lagerartikel wurde inzwischen geändert. Bitte neu öffnen');return}
  if(from===to.key){toast('Bitte einen anderen Zielplatz auswählen');return}if(amount==null||amount<=0||amount>stockBalance(id,from)){toast('Bitte eine positive Menge bis zum verfügbaren Bestand eintragen');return}
  await putFormItems([...to.records,{id:moveId,type:'stockMove',productId:id,reason:'transfer',place:from,toPlace:to.key,amount:stockRound(amount),note:$('[name=note]',o).value.trim(),created:new Date().toISOString()}]);closeOverlay(o);render();toast('Bestand umgebucht');
 });
}
