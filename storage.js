/* Location keys stay stable when their display names change; legacy text keys remain valid. */
const storageRecord=key=>viewCached('placeByKey',()=>{const byKey=new Map();for(const p of all('stockPlace'))if(!byKey.has(p.key))byKey.set(p.key,p);return byKey}).get(key);
/* Fixed places exist in code on every device; renaming or archiving them stores a normal stockPlace record for the same key. */
const FIXED_PLACES={'place:schwerlast-1':'Schwerlast Regal 1','place:schwerlast-2':'Schwerlast Regal 2'};
const stockPlaceName=key=>storageRecord(key)?.name||FIXED_PLACES[key]||key||'Allgemeiner Bestand';
function storageKeys(includeArchived=false){return viewCached('storageKeys:'+includeArchived,()=>{const keys=new Set(['',...Object.keys(FIXED_PLACES),...all('stockPlace').map(p=>p.key)]);stockIndex().forEach(x=>x.places.forEach((n,k)=>keys.add(k)));return [...keys].filter(k=>includeArchived||!storageRecord(k)?.archived).sort((a,b)=>stockPlaceName(a).localeCompare(stockPlaceName(b),'de'))}).slice()}
function storagePlaceField(value=''){return `<label class="field"><span>${picsartIcon('stockPlace','📍')} Lagerplatz · optional</span><select name="place">${storageKeys().map(key=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(stockPlaceName(key))}</option>`).join('')}<option value="__new__">+ Neuer Lagerplatz …</option></select></label><div data-new-place hidden><label class="field"><span>Name des neuen Lagerplatzes</span><input name="newPlace" placeholder="z. B. Regal im Growraum"></label></div>`}
function bindStoragePlace(o){const field=$('[name=place]',o),box=$('[data-new-place]',o);if(!field||!box)return;const update=()=>{box.hidden=field.value!=='__new__'};field.addEventListener('change',update);update()}
function readStoragePlace(o){const field=$('[name=place]',o);let key=field.value;
 if(key==='__new__'){const name=$('[name=newPlace]',o).value.trim().replace(/\s+/g,' ');if(!name){toast('Bitte einen Namen für den Lagerplatz eintragen');return null}
  const found=storageKeys(true).find(k=>stockPlaceName(k).toLocaleLowerCase('de')===name.toLocaleLowerCase('de'));
  if(found!==undefined)key=found;else{key='place:'+uid();return{key,records:[{id:key,key,type:'stockPlace',name,note:'',archived:false,created:new Date().toISOString()}]}}
 }
 if(storageRecord(key)?.archived||!storageKeys().includes(key)){toast('Bitte einen aktiven Lagerplatz auswählen');return null}return{key,records:[]};
}
function storagePlacesView(query=''){const keys=storageKeys(true),matches=k=>[stockPlaceName(k),storageRecord(k)?.note].join(' ').toLocaleLowerCase('de').includes(query);
 const card=storageCard;
 const fixedOrder=Object.keys(FIXED_PLACES),rank=k=>fixedOrder.includes(k)?fixedOrder.indexOf(k):k===''?99:50,ordered=[...keys].sort((a,b)=>rank(a)-rank(b)||stockPlaceName(a).localeCompare(stockPlaceName(b),'de'));
 const active=ordered.filter(k=>matches(k)&&!storageRecord(k)?.archived),archived=ordered.filter(k=>matches(k)&&storageRecord(k)?.archived);
 return `<div class="storage-grid">${active.map(card).join('')}</div>`+(archived.length?`<details class="inventory-group"><summary>Archivierte Lagerplätze · ${archived.length}</summary><div class="storage-grid">${archived.map(card).join('')}</div></details>`:'');
}
function storageCard(key){const meta=storageRecord(key),archived=!!meta?.archived,products=stockProducts().filter(p=>stockBalance(p.id,key)!==0),low=products.filter(stockLow),note=meta?meta.note:FIXED_PLACES[key]?'Schwerlastregal':'';
 const rows=products.slice(0,5).map(p=>`<div class="storage-row ${stockLow(p)?'low':''}"><span data-user-text>${productIcon(p)} ${esc(p.name)}</span><b>${stockQty(stockBalance(p.id,key),p.unit)}</b></div>`).join('');
 return `<article class="ecard storage-card" data-storage-key="${esc(key)}" data-fixed="${FIXED_PLACES[key]?'true':'false'}"><button class="ehead storage-head" onclick="${invCall('showStorageStock',key)}"><span class="storage-ico" aria-hidden="true">${picsartIcon('stockPlace','📍')}</span><div class="grow1"><div class="ename" data-user-text>${esc(stockPlaceName(key))}</div>${note?`<div class="muted small" data-user-text>${esc(note)}</div>`:''}</div><span class="pill">${archived?'Archiviert':products.length===1?'1 Artikel':products.length+' Artikel'}</span><span class="muted tent-open">›</span></button>
 <div class="storage-info">${rows||'<p class="muted small">Noch leer. Mit „+ Zugang“ legst du Bestand hier ab.</p>'}${products.length>5?`<p class="muted small">und ${products.length-5} weitere</p>`:''}${low.length?`<p class="st bad small" data-storage-low>${low.length===1?'1 Artikel':low.length+' Artikel'} am Mindestbestand</p>`:''}</div>
 <div class="storage-actions"><button class="btn" data-color="phase" ${archived?'disabled':''} onclick="${invCall('placeReceive',key)}">${picsartIcon('stockIn','📥')} + Zugang</button><button class="btn" data-color="action" onclick="${invCall('showStorageStock',key)}">${picsartIcon('stock','📦')} Bestand</button>${key?`<button class="btn" data-color="note" onclick="${invCall('editStoragePlace',key)}">Bearbeiten</button>`:`<button class="btn" data-color="note" onclick="${invCall('editStoragePlace')}">+ Lagerplatz</button>`}</div></article>`}
function placeReceive(key){const products=stockProducts();if(storageRecord(key)?.archived){toast('Archivierte Lagerplätze nehmen keine neuen Zugänge an');return}if(!products.length){toast('Lege zuerst einen Lagerartikel an');editStockProduct();return}
 const o=openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Zugang · ${esc(stockPlaceName(key))}</b><button class="btn primary" data-s>Sichern</button></div><div class="sbody"><div class="in"><label class="field"><span>Lagerartikel</span><select name="product">${products.map(p=>`<option value="${esc(p.id)}" data-unit="${esc(p.unit)}">${esc(p.name)} (${esc(p.unit)})</option>`).join('')}</select></label>${nf('amount','Menge')}<label class="field"><span>Notiz · optional</span><input name="note" placeholder="z. B. Lieferung oder Inventur"></label></div></div>`);
 const sel=$('[name=product]',o),label=$('[name=amount]',o).closest('label').querySelector('span'),update=()=>{label.textContent='Menge ('+(sel.selectedOptions[0]?.dataset.unit||'')+')'};sel.onchange=update;update();
 const moveId=uid();$('[data-s]',o).onclick=saveAction(o,async()=>{const p=get(sel.value),amount=num($('[name=amount]',o).value);
  if(!p||p.unit!==sel.selectedOptions[0]?.dataset.unit){toast('Der Lagerartikel wurde inzwischen geändert. Bitte neu öffnen');return}
  if(storageRecord(key)?.archived||!storageKeys().includes(key)){toast('Bitte einen aktiven Lagerplatz auswählen');return}
  if(amount==null||amount<=0){toast('Bitte eine positive Menge eintragen');return}
  await putFormItems([{id:moveId,type:'stockMove',productId:p.id,amount:stockRound(amount),place:key,reason:'in',note:$('[name=note]',o).value.trim(),created:new Date().toISOString()}]);closeOverlay(o);render();toast('Bestand gebucht');
 })}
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
