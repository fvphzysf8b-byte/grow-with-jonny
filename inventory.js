/* Shared manual shopping list and inventory. All records use the existing item sync. */
const STOCK_UNITS=['Stück','Flaschen','Säcke','Packungen','ml','L','g','kg'];
const STOCK_CATEGORIES=['Dünger','Zusätze','Abwehrmittel','Substrat','Töpfe','Zubehör','Sonstiges'];
const buyItems=()=>all('shopping').sort((a,b)=>(b.created||'').localeCompare(a.created||''));
const stockProducts=()=>all('stockProduct').sort(byName);
const stockMoves=id=>all('stockMove').filter(m=>m.productId===id).sort((a,b)=>(b.created||'').localeCompare(a.created||''));
const stockReceipt=id=>get('receipt:'+id);
const stockRound=n=>Math.round(n*1e6)/1e6;
const stockBalance=(id,place)=>stockRound(stockMoves(id).reduce((n,m)=>n+(m.reason==='transfer'?(place===undefined?0:((m.toPlace||'')===place?m.amount:0)-((m.place||'')===place?m.amount:0)):(place===undefined||(m.place||'')===place?m.amount:0)),0));
const stockPlaces=id=>[...new Set(stockMoves(id).flatMap(m=>[m.place||'',...(m.reason==='transfer'?[m.toPlace||'']:[])]))].sort();
const invCall=(name,...args)=>esc(name+'('+args.map(a=>JSON.stringify(a)).join(',')+')');
const stockQty=(n,u)=>fmtN(n,3)+' '+esc(u||'Stück');
function invCurrent(id,revision,label='Dieser Artikel'){if(!id)return true;const x=get(id);if(!x||x.updated!==revision){toast(label+' wurde inzwischen geändert. Bitte neu öffnen');return false}return true}
function stockPlaceInput(value=''){return storagePlaceField(value)}
function inventoryTab(tab){R.tab=tab;R.search='';render()}
function inventoryFilter(value){R.search=value;const input=$('[data-inventory-search]'),start=input?.selectionStart;render();const next=$('[data-inventory-search]');if(next){next.focus();next.setSelectionRange(start,start)}}
function vInventory(){
 const stock=R.tab==='stock',locations=R.tab==='places',purchases=buyItems(),open=purchases.filter(x=>!x.archived&&!x.bought&&!stockReceipt(x.id)),bought=purchases.filter(x=>!x.archived&&(x.bought||stockReceipt(x.id))),archived=purchases.filter(x=>x.archived);
 const q=(R.search||'').toLocaleLowerCase('de'),match=x=>[x.name,x.shop,x.note,x.category,...(x.type==='stockProduct'?stockPlaces(x.id).map(stockPlaceName):[])].join(' ').toLocaleLowerCase('de').includes(q);
 let h=head('Inventar & Bestellliste')+`<div class="wrap inventory"><div class="tabs" aria-label="Inventarbereiche"><button class="tab ${!stock&&!locations?'on':''}" data-color="action" onclick="inventoryTab('shopping')">Bestellliste · ${open.length}</button><button class="tab ${stock?'on':''}" data-color="phase" onclick="inventoryTab('stock')">Lager · ${stockProducts().length}</button><button class="tab ${locations?'on':''}" data-color="note" onclick="inventoryTab('places')">Lagerplätze</button></div>
 <p class="muted small">${locations?'Lagerplätze anlegen, beschreiben und archivieren. Vorhandene Bestände bleiben erhalten.':stock?'Vorhandene Artikel und ihre Lagerplätze. Ohne Platzangabe gilt „Allgemeiner Bestand“.':'Für euren manuellen Einkauf. Artikel direkt hinzufügen und beim Einkaufen abhaken.'}</p>
 <button class="btn primary block" onclick="${locations?'editStoragePlace()':stock?'editStockProduct()':'editBuyItem()'}">+ ${locations?'Lagerplatz':stock?'Lagerartikel':'Artikel zur Bestellliste'}</button>
 <label class="field inventory-search"><span>Suchen</span><input data-inventory-search type="search" value="${esc(R.search||'')}" placeholder="${locations?'Lagerplatz oder Beschreibung':stock?'Artikel oder Lagerplatz':'Artikel oder Shop'}" oninput="inventoryFilter(this.value)"></label>`;
 if(locations)h+=storagePlacesView(q);
 else if(stock){h+=`<label class="field"><span>Lagerplatz filtern</span><select data-place-filter onchange="R.placeFilter=this.value==='__all__'?undefined:this.value;render()"><option value="__all__">Alle Lagerplätze</option>${storageKeys(true).map(k=>`<option value="${esc(k)}" ${R.placeFilter===k?'selected':''}>${esc(stockPlaceName(k))}${storageRecord(k)?.archived?' (archiviert)':''}</option>`).join('')}</select></label>`;const products=stockProducts().filter(match).filter(p=>R.placeFilter===undefined||(!stockPlaces(p.id).length&&R.placeFilter==='')||stockPlaces(p.id).includes(R.placeFilter));h+=products.length?products.map(stockCard).join(''):`<div class="empty">${q?'Keine passenden Lagerartikel.':'Noch keine Lagerartikel. Du kannst einen Artikel anlegen oder einen Einkauf ins Lager übernehmen.'}</div>`;}
 else{h+=`<div class="h2">Noch kaufen · ${open.filter(match).length}</div>`+(open.filter(match).map(buyCard).join('')||`<div class="card muted">${q?'Keine passenden Artikel.':'Alles auf der Liste ist erledigt. Mit „+ Artikel“ trägst du den nächsten Einkauf ein.'}</div>`);
  if(bought.length)h+=`<details class="inventory-group" ${q?'open':''}><summary>Gekauft · ${bought.length}</summary>${bought.filter(match).map(buyCard).join('')}</details>`;
  if(archived.length)h+=`<details class="inventory-group"><summary>Archiv · ${archived.length}</summary>${archived.filter(match).map(buyCard).join('')}</details>`;
 }
 return h+`<p class="muted tiny">${session?'Mit demselben Cloud-Konto auf euren Geräten synchronisiert.':'Aktuell auf diesem Gerät gespeichert. Cloud-Sync unter „Mehr“ aktivieren, um die Liste auf weiteren Geräten zu nutzen.'}</p></div>`;
}
function buyCard(x){const receipt=stockReceipt(x.id),done=x.bought||receipt;return `<article class="card inventory-card" data-buy-id="${esc(x.id)}"><div class="row"><button class="chk ${done?'on':''}" data-buy-check aria-label="${esc(x.name)}: ${done?'wieder offen markieren':'als gekauft markieren'}" ${receipt||x.archived?'disabled':''} onclick="${invCall('toggleBuy',x.id)}">${done?'✓':''}</button><button class="grow1 inventory-title" data-user-text data-buy-edit onclick="${invCall('editBuyItem',x.id)}"><b>${esc(x.name)}</b><span>${stockQty(x.quantity,x.unit)}${x.shop?' · '+esc(x.shop):''}</span></button></div>${x.note?`<p class="inventory-note" data-user-text>${esc(x.note)}</p>`:''}
 ${receipt?`<div class="st ok">✓ Ins Lager übernommen · ${stockQty(receipt.amount,get(receipt.productId)?.unit)} · ${esc(stockPlaceName(receipt.place))}</div>`:done&&!x.archived?`<button class="btn block" data-color="phase" data-receive onclick="${invCall('receivePurchase',x.id)}">📥 Ins Lager übernehmen</button>`:''}
 ${x.archived?`<button class="btn" onclick="${invCall('archiveBuy',x.id,false)}">Wieder auf die Liste</button>`:''}</article>`}
function editBuyItem(id,seed={}){const ex=get(id),revision=ex?.updated,x=ex||{name:seed.name||'',quantity:1,unit:seed.unit||'Stück',shop:seed.shop||'',note:''},o=formSheet(ex?'Einkaufsartikel':'Auf die Bestellliste',[
 {n:'name',l:'Artikel',ph:'z. B. Coco oder Enzyme'},[{n:'quantity',l:'Menge',t:'number'},{n:'unit',l:'Einheit / Gebinde',ph:'z. B. Säcke, Flaschen, Stück'}],{n:'shop',l:'Shop / Geschäft · optional',ph:'Wo möchtet ihr kaufen?'},{n:'note',l:'Notiz · optional',t:'textarea',ph:'z. B. 50 L pro Sack, bevorzugte Marke'}],x,async v=>{
  if(!invCurrent(id,revision))return false;const quantity=num(v.quantity);if(!v.name||quantity==null||quantity<=0){toast('Bitte Artikel und eine positive Menge eintragen');return false}
  if(stockReceipt(id)){toast('Bereits ins Lager übernommen. Für einen neuen Einkauf bitte einen neuen Artikel anlegen');return false}
  const record={...(get(id)||{id:uid(),type:'shopping',created:new Date().toISOString(),bought:false}),name:v.name,quantity,unit:v.unit||'Stück',shop:v.shop,note:v.note};await putFormItems([record]);render();toast('Auf der Bestellliste gespeichert');
 });
 if(stockReceipt(id)){$$('input,textarea,[data-s]',o).forEach(el=>el.disabled=true);$('form',o).insertAdjacentHTML('beforeend','<p class="muted">Dieser Einkauf wurde bereits ins Lager übernommen.</p>')}
 if(ex&&!ex.archived){const b=document.createElement('button');b.type='button';b.className='btn block';b.textContent='Ins Archiv legen';$('form',o).appendChild(b);b.onclick=saveAction(o,async()=>{if(!invCurrent(id,revision))return;await archiveBuy(id,true);closeOverlay(o)})}
}
async function archiveBuy(id,archived){const x=get(id);if(!x)return;await putFormItems([{...x,archived}]);render()}
async function toggleBuy(id){const card=document.querySelector('[data-buy-id="'+CSS.escape(id)+'"]');if(!card)return;await saveAction(card,async()=>{const x=get(id);if(!x||x.archived||stockReceipt(id))return;await putFormItems([{...x,bought:!x.bought}]);render()})()}
function stockCard(p){const balance=stockBalance(p.id),places=stockPlaces(p.id);return `<article class="card inventory-card" data-product-id="${esc(p.id)}"><button class="inventory-title block" data-user-text onclick="${invCall('editStockProduct',p.id)}"><b data-user-text>${esc(p.name)}</b><span>${esc(p.category||'Sonstiges')}</span></button>${p.note?`<p class="inventory-note" data-user-text>${esc(p.note)}</p>`:''}<div class="inventory-balance ${balance<0?'st bad':''}">${stockQty(R.placeFilter===undefined?balance:stockBalance(p.id,R.placeFilter),p.unit)}${R.placeFilter!==undefined?`<span class="muted small"> · ${esc(stockPlaceName(R.placeFilter))} · gesamt ${stockQty(balance,p.unit)}</span>`:''}</div>${balance<0?'<p class="st bad">Bestand prüfen: Es sind mehr Abgänge als Zugänge erfasst.</p>':''}
 <div class="inventory-places" data-user-text>${places.length?places.map(place=>`<div><span>${esc(stockPlaceName(place))}</span><b>${stockQty(stockBalance(p.id,place),p.unit)}</b></div>`).join(''):'Allgemeiner Bestand · noch keine Buchungen'}</div>
 <div class="inventory-actions"><button class="btn" data-color="action" onclick="${invCall('editStockTransfer',p.id)}">Umbuchen</button><button class="btn" data-color="phase" onclick="${invCall('editStockMove',p.id,'in')}">+ Zugang</button><button class="btn" data-color="note" onclick="${invCall('editStockMove',p.id,'out')}">− Verbrauch</button><button class="btn" data-color="action" onclick="${invCall('editBuyItem',null,{name:p.name,unit:p.unit})}">Auf die Liste</button></div>
 <details><summary>Buchungen</summary>${stockMoves(p.id).map(m=>`<div class="inventory-booking"><span data-user-text>${fmtDay(m.created.slice(0,10))} · ${esc(stockPlaceName(m.place))}${m.reason==='transfer'?' → '+esc(stockPlaceName(m.toPlace)):''}<br>${esc(m.note||({purchase:'Einkauf',in:'Zugang',out:'Verbrauch',correction:'Korrektur',transfer:'Umbuchung'}[m.reason]||'Buchung'))}</span><b>${m.reason==='transfer'?'↔ ':m.amount>0?'+':''}${stockQty(m.amount,p.unit)}</b></div>`).join('')||'<p class="muted small">Noch keine Buchungen.</p>'}<button class="btn" onclick="${invCall('editStockMove',p.id,'correction')}">Bestand korrigieren</button></details></article>`}
function editStockProduct(id){const p=get(id),revision=p?.updated;const o=formSheet(p?'Lagerartikel bearbeiten':'Neuer Lagerartikel',[
 {n:'name',l:'Artikel',ph:'z. B. CANNAZYM'},[{n:'unit',l:'Bestandseinheit',t:'select',noEmpty:true,o:[...new Set([...STOCK_UNITS,...(p?.unit?[p.unit]:[])])],d:'Stück'},{n:'category',l:'Kategorie',t:'select',noEmpty:true,o:STOCK_CATEGORIES,d:'Sonstiges'}],{n:'note',l:'Notiz · optional',t:'textarea',ph:'z. B. Flasche enthält 1 Liter'}],p,async v=>{
  if(!invCurrent(id,revision))return false;if(!v.name){toast('Bitte einen Artikelnamen eintragen');return false}
  const unit=p&&stockMoves(id).length?p.unit:v.unit;
  await putFormItems([{...(get(id)||{id:uid(),type:'stockProduct',created:new Date().toISOString()}),name:v.name,unit,category:v.category,note:v.note}]);render();toast('Lagerartikel gespeichert');
 });if(p&&stockMoves(id).length){$('[name=unit]',o).disabled=true;$('form',o).insertAdjacentHTML('beforeend','<p class="muted small">Die Einheit bleibt für vorhandene Buchungen fest.</p>')}
}
function editStockMove(id,reason){const p=get(id);if(!p)return;const correction=reason==='correction',places=stockPlaces(id),title=correction?'Bestand korrigieren':reason==='out'?'Verbrauch erfassen':'Zugang erfassen';
 const o=openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>${title}</b><button class="btn primary" data-s>Sichern</button></div><div class="sbody"><div class="in"><p><b data-user-text>${esc(p.name)}</b> · ${esc(p.unit)}</p>${reason==='out'||correction?`<label class="field"><span>Lagerplatz</span><select name="place">${(places.length?places:['']).map(place=>`<option value="${esc(place)}">${esc(stockPlaceName(place))}</option>`).join('')}</select></label>`:stockPlaceInput()}
 ${nf('amount',correction?'Gezählter Bestand ('+esc(p.unit)+')':'Menge ('+esc(p.unit)+')')}<p class="muted small" data-stock-current></p><label class="field"><span>Notiz · optional</span><input name="note" placeholder="z. B. Inventur oder verbraucht"></label></div></div>`);
 bindStoragePlace(o);let before;const update=()=>{before=stockBalance(id,$('[name=place]',o).value.trim());$('[data-stock-current]',o).textContent='Aktuell an diesem Platz: '+fmtN(before,3)+' '+p.unit;if(correction)$('[name=amount]',o).value=before};update();$('[name=place]',o).onchange=update;
 const moveId=uid();$('[data-s]',o).onclick=saveAction(o,async()=>{if(!get(id)||get(id).unit!==p.unit){toast('Lagerartikel oder Einheit wurde inzwischen geändert. Bitte neu öffnen');return}const qty=num($('[name=amount]',o).value),place=$('[name=place]',o).value.trim(),balance=stockBalance(id,place);
  if(qty==null||qty<0||(!correction&&qty===0)){toast(correction?'Bitte einen Bestand ab 0 eintragen':'Bitte eine positive Menge eintragen');return}
  if(correction&&balance!==before){toast('Der Bestand wurde inzwischen geändert. Bitte neu öffnen');return}
  if(reason==='out'&&qty>balance){toast('Die Menge ist größer als der Bestand an diesem Lagerplatz');return}
  const destination=reason==='in'?readStoragePlace(o):{key:place,records:[]};if(!destination)return;
  const amount=stockRound(correction?qty-balance:reason==='out'?-qty:qty);if(!amount){closeOverlay(o);return}
  await putFormItems([...destination.records,{id:moveId,type:'stockMove',productId:id,amount,place:destination.key,reason,note:$('[name=note]',o).value.trim(),created:new Date().toISOString()}]);closeOverlay(o);render();toast('Bestand gebucht');
 })
}
function receivePurchase(id){const buy=get(id);if(!buy||!buy.bought||buy.archived||stockReceipt(id)){toast('Dieser Einkauf wurde bereits übernommen oder ist noch offen');return}
 const products=stockProducts(),same=products.filter(p=>p.name.toLocaleLowerCase('de')===buy.name.toLocaleLowerCase('de')&&p.unit===buy.unit),defaultProduct=same.length===1?same[0].id:'';
 const o=openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Ins Lager übernehmen</b><button class="btn primary" data-s>Übernehmen</button></div><div class="sbody"><div class="in"><p><b data-user-text>${esc(buy.name)}</b> · gekauft: ${stockQty(buy.quantity,buy.unit)}</p>
 <label class="field"><span>Lagerartikel</span><select name="product"><option value="">Neuen Lagerartikel anlegen</option>${products.map(p=>`<option value="${esc(p.id)}" ${p.id===defaultProduct?'selected':''}>${esc(p.name)} (${esc(p.unit)})</option>`).join('')}</select></label>
 <div data-new-product><label class="field"><span>Name im Lager</span><input name="productName" value="${esc(buy.name)}"></label><label class="field"><span>Bestandseinheit</span><select name="unit">${[...new Set([...STOCK_UNITS,buy.unit])].map(u=>`<option ${u===buy.unit?'selected':''}>${esc(u)}</option>`).join('')}</select></label></div>
 ${nf('amount','Tatsächlich ins Lager übernehmen',buy.quantity)}<p data-receive-unit class="muted small"></p>${stockPlaceInput()}<label class="field"><span>Notiz · optional</span><input name="note" placeholder="z. B. Gebindegröße oder abweichende Kaufmenge"></label></div></div>`);
 bindStoragePlace(o);let shownUnit;const update=()=>{const p=get($('[name=product]',o).value),unit=p?.unit||$('[name=unit]',o).value;shownUnit=unit;$('[data-new-product]',o).hidden=!!p;$('[data-receive-unit]',o).textContent='Menge in '+unit+' bestätigen. Gebindegrößen bei Bedarf selbst umrechnen.'};update();$('[name=product]',o).onchange=update;$('[name=unit]',o).onchange=update;
 $('[data-s]',o).onclick=saveAction(o,async()=>{const current=get(id);if(!current||!current.bought||current.archived||stockReceipt(id)){toast('Dieser Einkauf wurde inzwischen geändert oder bereits übernommen');return}
  if(!invCurrent(id,buy.updated))return;
  const amount=num($('[name=amount]',o).value),productId=$('[name=product]',o).value,existing=get(productId),name=$('[name=productName]',o).value.trim();
  if(amount==null||amount<=0||(!productId&&!name)){toast('Bitte Artikel und eine positive Lagermenge eintragen');return}if(productId&&!existing){toast('Bitte einen vorhandenen Lagerartikel auswählen');return}if(existing&&existing.unit!==shownUnit){toast('Die Bestandseinheit wurde inzwischen geändert. Bitte neu öffnen');return}
  const destination=readStoragePlace(o);if(!destination)return;
  const p=existing||{id:'product:'+id,type:'stockProduct',name,unit:$('[name=unit]',o).value,category:'Sonstiges',note:'',created:new Date().toISOString()};
  // One stable receipt ID per shopping item prevents a retry/device from double-counting.
  const receipt={id:'receipt:'+id,type:'stockMove',productId:p.id,purchaseId:id,amount,place:destination.key,reason:'purchase',note:$('[name=note]',o).value.trim(),created:new Date().toISOString()};
  await putFormItems([...destination.records,...(existing?[]:[p]),receipt]);closeOverlay(o);render();toast('Ins Lager übernommen');
 })
}
