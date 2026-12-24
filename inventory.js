/* Shared manual shopping list and inventory. All records use the existing item sync. */
const STOCK_UNITS=['Stück','Flaschen','Säcke','Packungen','ml','L','g','kg'];
const STOCK_CATEGORY_ICONS={'Dünger':'feed','Zusätze':'enzyme','Abwehrmittel':'defense','Substrat':'substrate','Töpfe':'transplant','Zubehör':'tools','Sonstiges':'note'};
const stockCategoryIcon=category=>picsartIcon(STOCK_CATEGORY_ICONS[category]||'note','📦');
const STOCK_CATEGORIES=['Dünger','Zusätze','Abwehrmittel','Substrat','Töpfe','Zubehör','Sonstiges'];
const buyItems=()=>viewCached('buyItems',()=>all('shopping').sort((a,b)=>(b.created||'').localeCompare(a.created||''))).slice();
const stockProducts=(includeArchived=false)=>all('stockProduct').filter(p=>includeArchived||!p.archived).sort(byName);
/* One index per view build: bookings, total and per-place balance for every product. Outside a view build it is recomputed fresh. */
const stockIndex=()=>viewCached('stockIndex',()=>{const index=new Map();for(const m of all('stockMove')){let x=index.get(m.productId);if(!x)index.set(m.productId,x={moves:[],total:0,places:new Map()});x.moves.push(m);if((m.stockRevision||'')!==(get(m.productId)?.stockRevision||''))continue;const add=(k,n)=>x.places.set(k,(x.places.get(k)||0)+n);if(m.reason==='transfer'){add(m.place||'',-m.amount);add(m.toPlace||'',m.amount)}else{x.total+=m.amount;add(m.place||'',m.amount)}}
 index.forEach(x=>x.moves.sort((a,b)=>(b.created||'').localeCompare(a.created||'')));return index});
const stockMoves=id=>(stockIndex().get(id)?.moves||[]).slice();
const stockReceipt=id=>get('receipt:'+id);
const stockRound=n=>Math.round(n*1e6)/1e6;
/* Concurrent offline withdrawals remain in the ledger. A deficit is visible separately
   so available stock cannot become negative or be consumed a second time. */
const stockLedgerBalance=(id,place)=>{const x=stockIndex().get(id);return x?stockRound(place===undefined?x.total:x.places.get(place)||0):0};
const stockBalance=(id,place)=>place===undefined?Math.max(0,stockLedgerBalance(id)):stockLedgerBalance(id,place);
const stockDeficit=id=>Math.max(0,-stockLedgerBalance(id));
const stockPlaces=id=>[...(stockIndex().get(id)?.places.keys()||[])].sort();
const invCall=(name,...args)=>esc(name+'('+args.map(a=>JSON.stringify(a)).join(',')+')');
/* "1 Flasche", "2 Flaschen", also at the start of a longer unit such as "Säcke 50 l". The stored unit stays as entered. */
const UNIT_FORMS=[['Flasche','Flaschen'],['Sack','Säcke'],['Packung','Packungen']];
const countUnit=(n,u)=>{const [word,...rest]=(u||'Stück').split(' '),forms=UNIT_FORMS.find(f=>f.includes(word));return [forms?forms[Math.abs(n)===1?0:1]:word,...rest].join(' ')};
const stockQty=(n,u)=>fmtN(n,3)+' '+esc(countUnit(n,u));
/* Minimum stock only suggests a purchase; nothing is booked or ordered automatically. */
const STOCK_COUNT_UNITS=['Stück','Flaschen','Säcke','Packungen'];
const openBuyItems=()=>viewCached('openBuyItems',()=>buyItems().filter(x=>!x.archived&&!x.bought&&!stockReceipt(x.id))).slice();
const sameStockName=(a,b)=>(a||'').trim().toLocaleLowerCase('de')===(b||'').trim().toLocaleLowerCase('de');
const stockMin=p=>typeof p?.minStock==='number'&&p.minStock>=0?p.minStock:null;
const stockLow=p=>stockMin(p)!==null&&stockBalance(p.id)<=stockMin(p);
const stockListed=p=>openBuyItems().find(x=>x.productId===p.id||(!x.productId&&sameStockName(x.name,p.name)));
const stockOnList=p=>!!stockListed(p);
const stockReorder=()=>stockProducts().filter(p=>stockLow(p)&&!stockOnList(p));
const stockLastShop=p=>buyItems().find(x=>(x.productId===p.id||sameStockName(x.name,p.name))&&x.shop)?.shop||'';
/* Always suggest three times the minimum stock, plus any booked shortage. The quantity stays editable. */
function reorderStock(id){const p=get(id);if(!p)return;let quantity=stockRound(3*(stockMin(p)??0)+stockDeficit(id));quantity=STOCK_COUNT_UNITS.includes(p.unit)?Math.max(1,Math.ceil(quantity)):(quantity>0?quantity:1);editBuyItem(null,{name:p.name,unit:p.unit,shop:stockLastShop(p),quantity,productId:id,iconKey:p.iconKey||''})}
function openReorderList(){if(R.v!=='inventory')return go({v:'inventory',tab:'stock',lowOnly:true});inventoryTab('stock');R.lowOnly=true;render()}
function stockReminderRows(){const conflicts=stockProducts().filter(p=>stockDeficit(p.id)>0);const warning=conflicts.length?`<div class="task stock-reminder" data-stock-conflict><button class="chk" aria-label="Bestand prüfen" onclick="go({v:'inventory',tab:'stock'})">${picsartIcon('stock','📦')}</button><button class="grow1" style="text-align:left" onclick="go({v:'inventory',tab:'stock'})"><div class="tt st bad">Bestand prüfen · ${conflicts.length} Artikel</div><div class="due">Offene Fehlmengen nach Abgleich</div></button></div>`:'';const low=stockReorder();if(!low.length)return warning;return warning+`<div class="task stock-reminder" data-stock-reminder><button class="chk" aria-label="Nachkaufen ansehen" onclick="openReorderList()">${picsartIcon('reorder','🛒')}</button><button data-color="action" class="grow1" style="text-align:left" onclick="openReorderList()"><div class="tt">Nachkaufen</div><div class="due late" data-user-text>Mindestbestand erreicht: ${low.slice(0,3).map(p=>esc(p.name)).join(', ')}${low.length>3?' und '+(low.length-3)+' weitere':''}</div></button></div>`}
/* Shopping groups follow the free-text shop field; items without a shop come last. */
function shopGroups(items){const groups=new Map();for(const x of items){const key=(x.shop||'').trim().toLocaleLowerCase('de');if(!groups.has(key))groups.set(key,{key,label:(x.shop||'').trim()||'Ohne Shop',items:[]});groups.get(key).items.push(x)}
 return [...groups.values()].sort((a,b)=>(a.key?0:1)-(b.key?0:1)||a.label.localeCompare(b.label,'de'))}
function shoppingText(groups){const items=groups.flatMap(g=>g.items),summary=priceSummary(items);return ['Bestellliste · '+fmtDay(ymd()),...groups.map(g=>(groups.length>1||g.key?g.label+'\n':'')+g.items.map(x=>{const p=purchasePrice(x);return '• '+x.name+' · '+fmtN(x.quantity,3)+' '+countUnit(x.quantity,x.unit)+(x.note?' · '+x.note.replace(/\s+/g,' '):'')+(hasPurchasePrice(p)?' · '+priceMoney(p.totalCents):'')}).join('\n')),priceSummaryText(items)+(summary.missing?' · Preise fehlen für '+summary.missing+' Position'+(summary.missing===1?'':'en'):'')].join('\n\n')}
async function shareShopping(key){const groups=shopGroups(openBuyItems()).filter(g=>key===undefined||g.key===key);if(!groups.length){toast('Keine offenen Artikel auf der Bestellliste');return}
 const text=shoppingText(groups);
 if(navigator.share){try{await navigator.share({title:'Bestellliste',text});return}catch(e){if(e?.name==='AbortError')return}}
 try{await navigator.clipboard.writeText(text);toast('Bestellliste kopiert');return}catch(e){}
 const o=openOverlay(`<div class="shead"><button class="btn" data-x>Schließen</button><b>Bestellliste teilen</b><span></span></div><div class="sbody"><div class="in"><p class="muted small">Text markieren, kopieren und in einer Nachricht einfügen.</p><textarea readonly rows="12" data-share-text></textarea></div></div>`);$('[data-share-text]',o).value=text}
function invCurrent(id,revision,label='Dieser Artikel'){if(!id)return true;const x=get(id);if(!x||x.updated!==revision){toast(label+' wurde inzwischen geändert. Bitte neu öffnen');return false}return true}
function inventoryTab(tab){R.tab=tab==='places'?'stock':tab;delete R.placeFilter;R.search='';R.lowOnly=false;R.stockArchived=false;R.stockCategory='';render()}
function inventoryFilter(value){R.search=value;const input=$('[data-inventory-search]'),start=input?.selectionStart;render();const next=$('[data-inventory-search]');if(next){next.focus();next.setSelectionRange(start,start)}}
function vInventory(){
 if(R.tab==='places')R.tab='stock';delete R.placeFilter;
 const stock=R.tab==='stock',pricing=R.tab==='prices',purchases=buyItems(),open=purchases.filter(x=>!x.archived&&!x.bought&&!stockReceipt(x.id)),bought=purchases.filter(x=>!x.archived&&(x.bought||stockReceipt(x.id))),archived=purchases.filter(x=>x.archived);
 const q=invQuery(),match=x=>invMatch(x,q);
 let h=head('Inventar & Bestellliste')+`<div class="wrap inventory"><div class="tabs" aria-label="Inventarbereiche"><button class="tab ${!stock&&!pricing?'on':''}" data-color="action" onclick="inventoryTab('shopping')">${picsartIcon('shopping','🛒')} Bestellliste · ${open.length}</button><button class="tab ${stock?'on':''}" data-color="phase" onclick="inventoryTab('stock')">${picsartIcon('stock','📦')} Lagerbestand · ${stockProducts().length}</button><button class="tab ${pricing?'on':''}" data-color="note" onclick="inventoryTab('prices')">${picsartIcon('prices','€')} Preise</button></div>
 <p class="muted small">${pricing?'Preise je Produkt manuell sammeln und für eure Bestellliste nutzen.':stock?'Ein allgemeiner Lagerbestand für alle Artikel. Mengen und Angaben kannst du jederzeit bearbeiten.':'Für euren manuellen Einkauf. Artikel direkt hinzufügen und beim Einkaufen abhaken.'}</p>
 <button class="btn primary block" ${pricing?'hidden':''} onclick="${stock?'editStockProduct()':'editBuyItem()'}">+ ${stock?'Lagerartikel':'Artikel zur Bestellliste'}</button>
 <label class="field inventory-search"><span>Suchen</span><input data-inventory-search type="search" value="${esc(R.search||'')}" placeholder="${pricing?'Produkt, Shop oder Gebinde':stock?'Artikel, Kategorie oder Notiz':'Artikel oder Shop'}" oninput="inventoryFilter(this.value)"></label>`;
 if(pricing)h+=pricesView(q);
 else if(stock){const archivedCount=stockProducts(true).filter(p=>p.archived).length,lowCount=stockProducts().filter(stockLow).length;
 h+=`<div class="stock-overview"><div><b>Allgemeiner Lagerbestand</b><span>${stockProducts().length} aktive Artikel · ${lowCount} am Mindestbestand</span></div>${archivedCount||R.stockArchived?`<button class="btn" data-stock-archive-filter onclick="R.stockArchived=!R.stockArchived;R.lowOnly=false;render()">${R.stockArchived?'Aktive Artikel ansehen':'Archiv · '+archivedCount}</button>`:''}</div><label class="field"><span>Kategorie filtern</span><select data-stock-category onchange="R.stockCategory=this.value;render()"><option value="">Alle Kategorien</option>${[...new Set(stockProducts(true).map(p=>p.category||'Sonstiges'))].sort().map(c=>`<option value="${esc(c)}" ${R.stockCategory===c?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`;
 if(!R.stockArchived&&(lowCount||R.lowOnly))h+=`<div class="chips inventory-low-filter"><button class="chip ${R.lowOnly?'':'on'}" aria-pressed="${!R.lowOnly}" onclick="R.lowOnly=false;render()">Alle Artikel</button><button class="chip ${R.lowOnly?'on':''}" data-low-filter aria-pressed="${!!R.lowOnly}" onclick="R.lowOnly=true;render()">Nachkaufen · ${lowCount}</button></div>`;
 const products=stockProducts(true).filter(p=>!!p.archived===!!R.stockArchived).filter(match).filter(p=>!R.lowOnly||stockLow(p)).filter(p=>!R.stockCategory||(p.category||'Sonstiges')===R.stockCategory);h+=products.length?products.map(stockCard).join(''):`<div class="empty">${q||R.stockCategory?'Keine passenden Artikel.':R.stockArchived?'Keine archivierten Artikel.':R.lowOnly?'Kein Artikel hat seinen Mindestbestand erreicht.':'Noch keine Lagerartikel. Mit „+ Lagerartikel“ kannst du direkt einen Anfangsbestand eintragen.'}</div>`;}

 else{const shown=open.filter(match),groups=shopGroups(shown),named=groups.some(g=>g.key);
  h+=priceSummaryHTML(open)+`<div class="row inventory-list-head"><div class="h2 grow1">Noch kaufen · ${shown.length}</div>${open.length?'<button class="btn" data-color="action" data-share-list onclick="shareShopping()">Liste teilen</button>':''}</div>`;
  h+=shown.length?(named?groups.map(g=>`<section class="inventory-shop" data-shop-group="${esc(g.key)}"><div class="row inventory-shop-head"><b class="grow1" data-user-text>${esc(g.label)} · ${g.items.length}</b>${groups.length>1?`<button class="btn" data-share-shop aria-label="${esc(g.label)}: Liste teilen" onclick="${invCall('shareShopping',g.key)}">Teilen</button>`:''}</div>${groups.length>1?priceSummaryHTML(g.items,'Shop-Zwischensumme'):''}${g.items.map(buyCard).join('')}</section>`).join(''):shown.map(buyCard).join('')):`<div class="card muted">${q?'Keine passenden Artikel.':'Alles auf der Liste ist erledigt. Mit „+ Artikel“ trägst du den nächsten Einkauf ein.'}</div>`;
  h+=buyGroup('bought','Gekauft',bought.filter(match),q)+buyGroup('archived','Archiv',archived.filter(match),q);
 }
 return h+`<p class="muted tiny">${signedIn()?'Mit demselben Cloud-Konto auf euren Geräten synchronisiert.':'Aktuell auf diesem Gerät gespeichert. Cloud-Sync unter „Mehr“ aktivieren, um die Liste auf weiteren Geräten zu nutzen.'}</p></div>`;
}
const invQuery=()=>(R.search||'').trim().toLocaleLowerCase('de');
const invMatch=(x,q)=>[x.name,x.shop,x.note,x.category,x.unit].join(' ').toLocaleLowerCase('de').includes(q);
/* Closed groups are filled on first opening, so long purchase and booking histories do not slow down every view build.
   An opened group stays open when the list is rebuilt; a search opens every group with a match. */
function buyGroup(kind,label,items,q){if(!items.length)return'';const open=!!q||!!R.openGroups?.[kind];return `<details class="inventory-group" data-buy-group="${kind}" ${open?'open data-filled="1"':''} ontoggle="invFillGroup(this,'${kind}')"><summary>${label} · ${items.length}</summary>${open?items.map(buyCard).join(''):''}</details>`}
function invFillGroup(el,kind){const q=invQuery();if(!q)R.openGroups={...R.openGroups,[kind]:el.open};if(!el.open||el.dataset.filled)return;el.dataset.filled='1';viewCache=new Map();let html;try{html=buyItems().filter(kind==='archived'?x=>x.archived:x=>!x.archived&&(x.bought||stockReceipt(x.id))).filter(x=>invMatch(x,q)).map(buyCard).join('')}finally{viewCache=null}el.insertAdjacentHTML('beforeend',html);applyColorRoles(el)}
function invFillMoves(el,id){if(!el.open||el.dataset.filled)return;const p=get(id);if(!p)return;el.dataset.filled='1';$('summary',el).insertAdjacentHTML('afterend',stockBookings(p));applyColorRoles(el)}
function stockBookings(p){return stockMoves(p.id).map(m=>`<div class="inventory-booking"><span data-user-text>${fmtDay(m.created.slice(0,10))}<br>${esc(m.reason==='transfer'?'Historische Umbuchung · ohne Bestandsänderung':m.note||({purchase:'Einkauf',in:'Zugang',out:'Verbrauch',correction:'Bestandskorrektur',unitChange:'Einheitenwechsel · neuer Ausgangsbestand'}[m.reason]||'Buchung'))}</span><b>${m.reason==='transfer'?'↔ ':m.amount>0?'+':''}${stockQty(m.amount,stockMoveUnit(m,p))}</b></div>`).join('')||'<p class="muted small">Noch keine Buchungen.</p>'}
function buyCard(x){const receipt=stockReceipt(x.id),done=x.bought||receipt;return `<article class="card inventory-card" data-buy-id="${esc(x.id)}"><div class="row"><button class="chk ${done?'on':''}" data-buy-check aria-label="${esc(x.name)}: ${done?'wieder offen markieren':'als gekauft markieren'}" ${receipt||x.archived?'disabled':''} onclick="${invCall('toggleBuy',x.id)}">${done?'✓':''}</button><button class="grow1 inventory-title" data-user-text data-buy-edit onclick="${invCall('editBuyItem',x.id)}"><b>${productIcon(x)} ${esc(x.name)}</b><span>${stockQty(x.quantity,x.unit)}${x.shop?' · '+esc(x.shop):''}</span></button></div>${x.note?`<p class="inventory-note" data-user-text>${esc(x.note)}</p>`:''}${priceLineHTML(x)}<button class="btn" data-buy-prices onclick="${invCall('openProductPrices',priceRef(x))}">Preisliste</button>
 ${receipt?`<div class="st ok">✓ Ins Lager übernommen · ${stockQty(receipt.amount,stockMoveUnit(receipt,get(receipt.productId)))}</div>`:done&&!x.archived?`<button class="btn block" data-color="phase" data-receive onclick="${invCall('receivePurchase',x.id)}">${picsartIcon('stockIn','📥')} Ins Lager übernehmen</button>`:''}
 ${x.archived?`<button class="btn" onclick="${invCall('archiveBuy',x.id,false)}">${done?'Wiederherstellen':'Wieder auf die Liste'}</button>`:''}</article>`}
function editBuyItem(id,seed={}){const ex=get(id),revision=ex?.updated,x=ex||{name:seed.name||'',quantity:seed.quantity||1,unit:seed.unit||'Stück',shop:seed.shop||'',note:seed.note||'',iconKey:seed.iconKey||''},o=formSheet(ex?'Einkaufsartikel':'Auf die Bestellliste',[
 {n:'name',l:'Artikel',ph:'z. B. Coco oder Enzyme'},[{n:'quantity',l:'Menge',t:'number'},{n:'unit',l:'Einheit / Gebinde',ph:'z. B. Säcke, Flaschen, Stück'}],{n:'shop',l:'Shop / Geschäft · optional',ph:'Wo möchtet ihr kaufen?'},{n:'note',l:'Notiz · optional',t:'textarea',ph:'z. B. 50 L pro Sack, bevorzugte Marke'}],x,async v=>{
  if(!invCurrent(id,revision))return false;const quantity=num(v.quantity);if(!v.name||quantity==null||quantity<=0){toast('Bitte Artikel und eine positive Menge eintragen');return false}
  if(stockReceipt(id)){toast('Bereits ins Lager übernommen. Für einen neuen Einkauf bitte einen neuen Artikel anlegen');return false}
  const record={...(get(id)||{id:uid(),type:'shopping',created:new Date().toISOString(),bought:false,...(seed.productId&&get(seed.productId)?{productId:seed.productId}:{}),...(seed.roomTodoId&&get(seed.roomTodoId)?{roomTodoId:seed.roomTodoId}:{})}),name:v.name,quantity,unit:v.unit||'Stück',shop:v.shop,note:v.note,iconKey:validProductSymbol(v.iconKey),priceId:v.priceId||''};if(!sameStockName(v.name,x.name))delete record.productId;if(record.bought&&!samePriceInputs(record,ex)){const price=livePurchasePrice(record);record.priceSnapshot=hasPurchasePrice(price)?price:null}await putFormItems([record]);render();toast('Auf der Bestellliste gespeichert');
 });
 $('form',o).insertAdjacentHTML('beforeend',productIconField(x.iconKey));bindProductIconField(o,{...x,productId:ex?.productId||seed.productId});bindShoppingPrices(o,{...x,productId:ex?.productId||seed.productId});
 if(stockReceipt(id)){$$('input,textarea,select,[data-s]',o).forEach(el=>el.disabled=true);$('form',o).insertAdjacentHTML('beforeend','<p class="muted">Dieser Einkauf wurde bereits ins Lager übernommen.</p>')}
 if(ex&&!ex.archived){const b=document.createElement('button');b.type='button';b.className='btn block';b.textContent='Ins Archiv legen';$('form',o).appendChild(b);b.onclick=saveAction(o,async()=>{if(!invCurrent(id,revision))return;await archiveBuy(id,true);closeOverlay(o)})}
}
async function archiveBuy(id,archived){const x=get(id);if(!x)return;await putFormItems([{...x,archived}]);render()}
async function toggleBuy(id){const card=document.querySelector('[data-buy-id="'+CSS.escape(id)+'"]');if(!card)return;await saveAction(card,async()=>{const x=get(id);if(!x||x.archived||stockReceipt(id))return;const next={...x,bought:!x.bought};if(next.bought){const p=livePurchasePrice(x);next.priceSnapshot=hasPurchasePrice(p)?p:null}else delete next.priceSnapshot;await putFormItems([next]);render()})()}
function receivePurchase(id){const buy=get(id);if(!buy||!buy.bought||buy.archived||stockReceipt(id)){toast('Dieser Einkauf wurde bereits übernommen oder ist noch offen');return}
 const products=stockProducts(),same=products.filter(p=>sameStockName(p.name,buy.name)&&priceUnit(p.unit).kind===priceUnit(buy.unit).kind),defaultProduct=buy.productId&&get(buy.productId)?buy.productId:same.length===1?same[0].id:'';
 const o=openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Ins Lager übernehmen</b><button class="btn primary" data-s>Übernehmen</button></div><div class="sbody"><div class="in"><p><b data-user-text>${esc(buy.name)}</b> · gekauft: ${stockQty(buy.quantity,buy.unit)}</p>
 <label class="field"><span>Lagerartikel</span><select name="product"><option value="">Neuen Lagerartikel anlegen</option>${products.map(p=>`<option value="${esc(p.id)}" ${p.id===defaultProduct?'selected':''}>${esc(p.name)} (${esc(p.unit)})</option>`).join('')}</select></label>
 <div data-new-product><label class="field"><span>Name im Lager</span><input name="productName" value="${esc(buy.name)}"></label><label class="field"><span>Bestandseinheit</span><select name="unit">${[...new Set([...STOCK_UNITS,buy.unit])].map(u=>`<option ${u===buy.unit?'selected':''}>${esc(u)}</option>`).join('')}</select></label></div>
 ${nf('amount','Tatsächlich ins Lager übernehmen',buy.quantity)}<p data-receive-unit class="muted small"></p><label class="field"><span>Notiz · optional</span><input name="note" placeholder="z. B. Gebindegröße oder abweichende Kaufmenge"></label></div></div>`);
 const amountField=$('[name=amount]',o);let shownUnit,shownRevision,suggested=amountField.value;
 // The purchased quantity is only suggested in the stock unit when both units are convertible (kg/g, L/ml). Bags or bottles are never converted.
 const update=()=>{const p=get($('[name=product]',o).value),unit=p?.unit||$('[name=unit]',o).value;shownUnit=unit;shownRevision=stockRevision(p);$('[data-new-product]',o).hidden=!!p;
  const from=priceUnit(buy.unit),to=priceUnit(unit),fits=from.kind===to.kind;if(amountField.value===suggested)amountField.value=suggested=fits?String(stockRound(buy.quantity*from.factor/to.factor)):'';
  $('[data-receive-unit]',o).textContent=!fits?'Bitte die Menge in '+unit+' eintragen. Von „'+buy.unit+'“ kann die App nicht automatisch umrechnen.':'Menge in '+unit+' bestätigen.'+(from.factor!==to.factor?' Aus '+fmtN(buy.quantity,3)+' '+countUnit(buy.quantity,buy.unit)+' umgerechnet.':'')};update();$('[name=product]',o).onchange=update;$('[name=unit]',o).onchange=update;
 $('[data-s]',o).onclick=saveAction(o,async()=>{const current=get(id);if(!current||!current.bought||current.archived||stockReceipt(id)){toast('Dieser Einkauf wurde inzwischen geändert oder bereits übernommen');return}
  if(!invCurrent(id,buy.updated))return;
  const amount=num($('[name=amount]',o).value),productId=$('[name=product]',o).value,existing=get(productId),name=$('[name=productName]',o).value.trim();
  if(existing&&(existing.archived||existing.unit!==shownUnit||stockRevision(existing)!==shownRevision)){toast('Die Bestandseinheit wurde inzwischen geändert. Bitte neu öffnen');return}
  if(amount==null||amount<=0||(!productId&&!name)){toast('Bitte Artikel und eine positive Lagermenge eintragen');return}if(productId&&!existing){toast('Bitte einen vorhandenen Lagerartikel auswählen');return}
  const p=existing||{id:'product:'+id,type:'stockProduct',name,unit:$('[name=unit]',o).value,category:'Sonstiges',note:'',iconKey:validProductSymbol(current.iconKey),created:new Date().toISOString()};
  // One stable receipt ID per shopping item prevents a retry/device from double-counting.
  const receipt={id:'receipt:'+id,type:'stockMove',productId:p.id,purchaseId:id,amount,place:'',unit:p.unit,stockRevision:stockRevision(p),reason:'purchase',note:$('[name=note]',o).value.trim(),created:new Date().toISOString()};
  await putFormItems([...(existing?[]:[p]),...(!existing?priceReceiptRecords(current,p):[]),receipt]);closeOverlay(o);render();toast('Ins Lager übernommen');
 })
}
