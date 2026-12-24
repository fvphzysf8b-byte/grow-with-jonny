/* Manual EUR price history, independent of stock movements. No merchant requests.
   Counted packages only match the same unit; volume/mass use explicit metric units. */
const priceMoney=cents=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(cents/100);
/* Euro-Eingabe in Cent: „12,5“, „12.50“, „1.299,00“ (Tausenderpunkt), „1 299,00“, „1,299.00“ und ein optionales €-Zeichen.
   „1,299“ ohne Nachkommastellen bleibt ungültig (mehrdeutig). */
function priceCents(value){let s=String(value??'').replace(/[\s\u00a0\u202f]+/g,'').replace(/^€|€$/g,'');
 if(/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s))s=s.replace(/\./g,'');
 else if(/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(s))s=s.replace(/,/g,'');
 if(!/^\d+(?:[.,]\d{1,2})?$/.test(s))return null;const [whole,fraction='']=s.replace(',','.').split('.'),n=Number(whole)*100+Number(fraction.padEnd(2,'0'));return Number.isSafeInteger(n)?n:null}
const priceText=cents=>(cents/100).toFixed(2).replace('.',',');
const priceName=name=>(name||'').trim().normalize('NFKC').toLocaleLowerCase('de');
function priceUnit(unit){const u=priceName(unit),known={ml:['volume',1],l:['volume',1000],liter:['volume',1000],g:['mass',1],kg:['mass',1000],gramm:['mass',1],kilogramm:['mass',1000],stück:['piece',1],stk:['piece',1],flasche:['bottle',1],flaschen:['bottle',1],sack:['sack',1],säcke:['sack',1],packung:['pack',1],packungen:['pack',1]};const [kind,factor]=known[u]||['custom:'+u,1];return{kind,factor}}
/* A purchase already taken into stock keeps its link through the receipt, also after the stock item was renamed. */
function priceRef(product={}){const linked=product.type==='stockProduct'?product:get(product.productId||stockReceipt(product.id)?.productId),matches=linked?[]:(viewCached('priceStockNames',()=>{const index=new Map();for(const p of stockProducts()){const key=priceName(p.name);if(!index.has(key))index.set(key,[]);index.get(key).push(p)}return index}).get(priceName(product.name))||[]);const p=linked||(matches.length===1?matches[0]:null);return{productId:p?.id||product.productId||'',name:p?.name||product.name||'',unit:product.unit||p?.unit||'Stück',shop:product.shop||'',iconKey:product.iconKey||p?.iconKey||''}}
const priceMatches=(p,ref)=>p.productId?p.productId===ref.productId:sameStockName(p.name,ref.name);
const priceEntries=()=>viewCached('productPriceEntries',()=>all('productPrice').sort((a,b)=>(b.date||'').localeCompare(a.date||'')||((Number(b.updated)||Date.parse(b.updated||b.created)||0)-(Number(a.updated)||Date.parse(a.updated||a.created)||0))||a.id.localeCompare(b.id))).slice();
const pricesFor=product=>{const ref=priceRef(product);return priceEntries().filter(p=>priceMatches(p,ref))};
/* A new stock item receives the freely named price history in the same receipt
   transaction. Existing stock items are never relinked by a receipt. */
const priceReceiptRecords=(buy,product)=>pricesFor(buy).filter(p=>!p.productId).map(p=>({...p,productId:product.id}));
function priceCompatible(p,x){return Number.isSafeInteger(p.cents)&&p.cents>=0&&Number.isFinite(p.quantity)&&p.quantity>0&&priceUnit(p.unit).kind===priceUnit(x.unit).kind}
function livePurchasePrice(x){
 if(x.priceId==='none')return{reason:'disabled'};
 const entries=pricesFor(x).filter(p=>!p.archived&&priceCompatible(p,x));
 let p;
 if(x.priceId){p=entries.find(p=>p.id===x.priceId);if(!p||priceName(x.shop)&&priceName(p.shop)!==priceName(x.shop))return{reason:'unavailable'}}
 else{const matching=entries.filter(p=>!priceName(x.shop)||priceName(p.shop)===priceName(x.shop)),variants=new Set(matching.map(p=>priceName(p.shop)+'\n'+priceName(p.pack)));if(variants.size>1)return{reason:'choice'};p=matching[0]}
 if(!p)return{reason:'missing'};
 const qty=Number(x.quantity),value=p.cents*qty*priceUnit(x.unit).factor/(p.quantity*priceUnit(p.unit).factor),totalCents=Math.round(value+Number.EPSILON);
 if(!Number.isFinite(qty)||qty<=0||!Number.isSafeInteger(totalCents)||totalCents<0)return{reason:'invalid'};
 return{totalCents,priceId:p.id,cents:p.cents,quantity:p.quantity,unit:p.unit,shop:p.shop||'',pack:p.pack||'',date:p.date||''};
}
function purchasePrice(x){if(x.bought||stockReceipt(x.id)){const p=x.priceSnapshot;return p&&Number.isSafeInteger(p.totalCents)&&p.totalCents>=0?p:{reason:'historical'}}return livePurchasePrice(x)}
const hasPurchasePrice=p=>Number.isSafeInteger(p?.totalCents)&&p.totalCents>=0;
function priceSummary(items){let total=0,known=0;for(const x of items){const p=purchasePrice(x);if(hasPurchasePrice(p)){total+=p.totalCents;known++}}return{total,known,missing:items.length-known,overflow:!Number.isSafeInteger(total)}}
function priceSummaryText(items){const s=priceSummary(items);return s.overflow?'Summe zu groß':!s.known?'Noch keine Preise':(s.missing?'Zwischensumme: ':'Gesamt: ')+priceMoney(s.total)}
function priceSummaryHTML(items,label='Gesamte Bestellliste'){if(!items.length)return'';const s=priceSummary(items);return `<div class="price-summary" data-price-summary><span>${esc(label)}</span><strong>${esc(priceSummaryText(items))}</strong>${s.missing?`<span class="muted small" data-price-missing>Preis fehlt für ${s.missing} ${s.missing===1?'Position':'Positionen'}</span>`:'<span class="muted small">Nach euren eingetragenen Preisen · ohne zusätzliche Versandkosten</span>'}</div>`}
const priceReason=p=>({choice:'Gebinde / Shop auswählen',unavailable:'Gewählten Preis prüfen',disabled:'Ohne Preis',historical:'Kein damaliger Preis erfasst',invalid:'Menge oder Preis prüfen',missing:'Noch kein passender Preis'}[p.reason]||'Preis fehlt');
const samePriceInputs=(a,b)=>!!b&&['name','unit','shop'].every(k=>priceName(a[k])===priceName(b[k]))&&Number(a.quantity)===Number(b.quantity)&&(a.priceId||'')===(b.priceId||'');
function priceLineHTML(x){const p=purchasePrice(x);return `<div class="purchase-price" data-position-price>${hasPurchasePrice(p)?`<strong>${priceMoney(p.totalCents)}</strong><span class="muted small">${x.bought?'Erfasst beim Kauf · ':''}${priceMoney(p.cents)} für ${stockQty(p.quantity,p.unit)}${p.pack?' · '+esc(p.pack):''}${p.shop?' · '+esc(p.shop):''}</span>`:`<span class="muted small">${priceReason(p)}</span>`}</div>`}
function priceOptions(x,selected=''){return `<option value="">Automatisch · letzter passender Preis</option>${pricesFor(x).filter(p=>!p.archived&&priceCompatible(p,x)).map(p=>`<option value="${esc(p.id)}" ${p.id===selected?'selected':''}>${esc([priceMoney(p.cents)+' / '+fmtN(p.quantity,3)+' '+countUnit(p.quantity,p.unit),p.pack,p.shop||'Ohne Shop',p.date].filter(Boolean).join(' · '))}</option>`).join('')}<option value="none" ${selected==='none'?'selected':''}>Ohne Preis</option>`}
function bindShoppingPrices(o,initial={}){
 const form=$('form',o),box=document.createElement('section');box.className='shopping-price-field';box.innerHTML=`<label class="field"><span>Preis aus der Preisliste</span><select name="priceId"></select></label><div data-live-price aria-live="polite"></div><button type="button" class="btn" data-edit-prices>Preisliste öffnen</button>`;form.appendChild(box);
 const select=$('[name=priceId]',box),read=()=>({...initial,name:$('[name=name]',o).value.trim(),productId:sameStockName($('[name=name]',o).value,initial.name)?initial.productId:'',unit:$('[name=unit]',o).value.trim()||'Stück',quantity:num($('[name=quantity]',o).value),shop:$('[name=shop]',o).value.trim(),priceId:select.value}),update=()=>{const x=read(),historic=initial.bought&&samePriceInputs(x,initial),p=historic?purchasePrice(initial):livePurchasePrice(x);$('[data-live-price]',box).innerHTML=hasPurchasePrice(p)?`<b>${historic?'Erfasster Kaufpreis':'Position'}: ${priceMoney(p.totalCents)}</b>`:`<span class="muted small">${priceReason(p)}</span>`};
 const refresh=(selected=select.value)=>{const x=read(),price=get(selected),keep=initial.bought&&samePriceInputs({...x,priceId:selected},initial);if(!keep&&price&&priceName(x.shop)&&priceName(price.shop)!==priceName(x.shop))selected='';select.innerHTML=priceOptions(x,selected);if(keep&&selected&&![...select.options].some(x=>x.value===selected)){const option=document.createElement('option');option.value=selected;option.textContent='Bisherige Preisauswahl · beim Kauf gespeichert';select.appendChild(option)}select.value=[...select.options].some(x=>x.value===selected)?selected:'';update()};refresh(initial.priceId||'');
 form.addEventListener('input',e=>{if(['name','unit','quantity','shop'].includes(e.target.name))refresh()});
 select.onchange=()=>{const p=get(select.value);if(p?.type==='productPrice'&&p.shop)$('[name=shop]',o).value=p.shop;update()};
 $('[data-edit-prices]',box).onclick=()=>{const x=read();if(!x.name){toast('Bitte zuerst einen Artikelnamen eintragen');return}openProductPrices(x,()=>refresh())};
 return read;
}
function priceCatalog(){const map=new Map();for(const x of [...stockProducts(),...buyItems(),...priceEntries()]){const ref=priceRef(x),key=ref.productId||'name:'+priceName(ref.name);if(ref.name&&!map.has(key))map.set(key,ref)}return [...map.values()].sort(byName)}
function priceHistoryHTML(product){const entries=pricesFor(product);return entries.length?entries.map(p=>`<article class="price-entry ${p.archived?'price-archived':''}" data-price-id="${esc(p.id)}"><div class="row"><b class="grow1">${priceMoney(p.cents)} / ${stockQty(p.quantity,p.unit)}</b><span class="muted small">${esc(p.date)}</span></div><div class="small" data-user-text>${esc([p.pack,p.shop||'Ohne Shop',p.note].filter(Boolean).join(' · '))}</div><div class="inventory-actions"><button type="button" class="btn" data-price-edit onclick="${invCall('editProductPrice',product,p.id)}">Bearbeiten</button><button type="button" class="btn" data-price-archive onclick="${invCall('archiveProductPrice',p.id)}">${p.archived?'Reaktivieren':'Archivieren'}</button></div></article>`).join(''):'<p class="muted">Noch keine Preise. Trage euren ersten bekannten Preis ein.</p>'}
function pricesView(query=''){const products=priceCatalog().filter(x=>[x.name,...pricesFor(x).flatMap(p=>[p.shop,p.pack])].join(' ').toLocaleLowerCase('de').includes(query));return `<button class="btn primary block" data-new-price onclick="editProductPrice()">+ Preis eintragen</button><p class="muted small">Manuelle Preise in Euro, mit Shop und Datum. Neue Preise ergänzen die Historie. Gebindegrößen bitte benennen, z. B. „50-L-Sack“ oder „1-L-Flasche“.</p>${products.map(p=>`<article class="card inventory-card"><div class="row"><b class="grow1" data-user-text>${productIcon(p)} ${esc(p.name)}</b><button class="btn" data-product-prices onclick="${invCall('openProductPrices',p)}">Preisliste · ${pricesFor(p).filter(p=>!p.archived).length}</button></div></article>`).join('')||'<div class="empty">Noch keine passenden Produkte. Mit „+ Preis eintragen“ beginnt eure Preisliste.</div>'}`}
const priceOverlayCallbacks=new WeakMap();
function refreshPriceOverlays(){for(const o of $$('.overlay[data-price-list]')){const ref=priceOverlayCallbacks.get(o);if(ref)$('[data-price-history]',o).innerHTML=priceHistoryHTML(ref.product)}}
function openProductPrices(product={},onChange){const ref=priceRef(product),o=openOverlay(`<div class="shead"><button class="btn" data-x>Schließen</button><b>Preisliste</b></div><div class="sbody"><div class="in"><h2 data-user-text>${productIcon(ref)} ${esc(ref.name||'Produkt')}</h2><button class="btn primary block" data-add-price>+ Preis eintragen</button><div data-price-history>${priceHistoryHTML(ref)}</div></div></div>`);o.dataset.priceList='true';priceOverlayCallbacks.set(o,{product:ref,onChange});$('[data-add-price]',o).onclick=()=>editProductPrice(ref);$('[data-x]',o).onclick=()=>{closeOverlay(o);onChange?.()};return o}
function editProductPrice(product={},id){const old=get(id),revision=old?.updated,ref=priceRef(old||product),linked=ref.productId&&get(ref.productId),x=old?{...old,amount:priceText(old.cents)}:{name:ref.name,quantity:1,unit:ref.unit,shop:ref.shop,pack:'',date:ymd(),amount:'',note:''};
 const o=formSheet(old?'Preis bearbeiten':'Preis eintragen',[
 {n:'name',l:'Produkt',ph:'z. B. Plagron Coco'},[{n:'amount',l:'Preis in €',ph:'z. B. 19,99'},{n:'quantity',l:'Preis gilt für Menge',t:'number',d:1}],
 {n:'unit',l:'Einheit / Gebinde',ph:'z. B. Säcke, Flaschen, L, kg'},{n:'pack',l:'Gebindegröße · optional',ph:'z. B. 50-L-Sack, 1-L-Flasche'},
 {n:'shop',l:'Shop / Geschäft · optional'},{n:'date',l:'Preis vom',t:'date'},{n:'note',l:'Notiz · optional',t:'textarea'}],x,async v=>{
  if(!invCurrent(id,revision,'Dieser Preis'))return false;
  const cents=priceCents(v.amount),quantity=num(v.quantity);if(!v.name||cents===null||quantity==null||!Number.isFinite(quantity)||quantity<=0||!v.unit||!/^\d{4}-\d{2}-\d{2}$/.test(v.date)){toast('Bitte Produkt, Preis ab 0 (höchstens zwei Nachkommastellen), positive Menge, Einheit und Datum eintragen');return false}
  if(linked&&!get(linked.id)){toast('Das Produkt wurde inzwischen entfernt. Bitte neu öffnen');return false}
  const target=linked?{productId:linked.id}:priceRef({name:v.name});
  await putFormItems([{...(get(id)||{id:uid(),type:'productPrice',created:new Date().toISOString(),archived:false}),name:linked?get(linked.id).name:v.name,productId:target.productId||'',cents,quantity,unit:v.unit,shop:v.shop,pack:v.pack,date:v.date,note:v.note}]);render();refreshPriceOverlays();toast('Preis gespeichert');
 });$('[name=amount]',o).inputMode='decimal';if(linked)$('[name=name]',o).readOnly=true;
}
async function archiveProductPrice(id){const old=get(id);if(!old)return;const row=$$('[data-price-id]').find(n=>n.dataset.priceId===id);if(!row)return;await saveAction(row,async()=>{if(!invCurrent(id,old.updated,'Dieser Preis'))return;await putFormItems([{...old,archived:!old.archived}]);render();refreshPriceOverlays()})()}
