/* Extend this catalogue to offer more product symbols. Keys are local offline assets.
   iconKey is optional on shopping/stock/nutrient records; empty means automatic. */
const PRODUCT_SYMBOLS={yellowTrap:'Gelbtafeln',blueTrap:'Blautafeln',pestTraps:'Gelb- und Blautafeln',cocoBag:'Coco-Sack',substrate:'Substrat',feed:'Flüssigdünger',fertilizerPowder:'Pulverdünger',mineralSalt:'Mineralsalz',rootBooster:'Wurzelzusatz',enzyme:'Enzyme',distilledWater:'Destilliertes Wasser',phDown:'pH Down',defense:'Abwehrmittel',pestNeem:'Neemöl',pestGarlic:'Knoblauchsud',pestSulfur:'Netzschwefel',pestNicotine:'Nikotin',pestPurolyte:'Purolyte',pestSpruzit:'Spruzit',beneficial:'Nützlinge',plug:'Anzuchtwürfel',transplant:'Töpfe',tray:'Wanne',syringe:'Spritze',filter:'Aktivkohle',fan:'Belüftung',hum:'Luftbefeuchter',growLight:'Licht',meter:'Messen und Testen',tools:'Zubehör',clean:'Reinigung',note:'Sonstiges'};
const validProductSymbol=key=>typeof key==='string'&&Object.hasOwn(PRODUCT_SYMBOLS,key)?key:'';
const productNameKey=name=>(name||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const PRODUCT_SYMBOL_RULES=[
 ['pestTraps',n=>/gelb/.test(n)&&/blau/.test(n)&&/tafel|kleb/.test(n)],
 ['yellowTrap',n=>/gelb\s*-?\s*(tafel|kleb)|yellow\s*(sticky|trap)/.test(n)],
 ['blueTrap',n=>/blau\s*-?\s*(tafel|kleb)|blue\s*(sticky|trap)/.test(n)],
 ['pestTraps',n=>/klebtafel/.test(n)],
 ['distilledWater',n=>/destilliert|demineralisiert|deionisiert/.test(n)],
 ['beneficial',n=>/nutzling|raubmilbe|nematode|florfliege|schlupfwesp|gallmuck|raubwanze|phytoseiulus|neoseiulus|amblyseius|stratiolaelaps|hypoaspis|steinernema|chrysoperla|aphidius|aphidoletes|encarsia|\borius\b/.test(n)],
 ['pestSpruzit',n=>/spr(u|ue)h?zi[td]/.test(n)],
 ['meter',n=>/kalibrier|pufferlos|messgerat|\b(gh|kh|ph|ec)\s*-?\s*test/.test(n)],
 ['phDown',n=>/\bph\s*[-–]?\s*(down|minus|senk)|\bph\s*[-–]\s*$/.test(n)],
 ['enzyme',n=>/enzym|cannazym|powerzyme/.test(n)],
 ['mineralSalt',n=>/bittersalz|epsom|magnesiumsulfat|kalksalpeter/.test(n)],['rootBooster',n=>/betta\s*roots|wurzel(booster|stimul|zusatz)|root\s*(booster|stimul)/.test(n)],
 ['plug',n=>/\bplugs?\b|anzucht(block|wurfel)|steinwollwurfel/.test(n)],['syringe',n=>/spritze\b/.test(n)],['tray',n=>/wanne\b/.test(n)],
 ['cocoBag',n=>/\bcoco\b|\bcocos\b|kokos/.test(n)],
 ['pestNeem',n=>/neem/.test(n)],['pestGarlic',n=>/knoblauch/.test(n)],
 ['pestSulfur',n=>/schwefel/.test(n)],['pestNicotine',n=>/nikotin|nicotin/.test(n)],
 ['pestPurolyte',n=>/purolyt/.test(n)],['filter',n=>/aktivkohle|kohlegranulat|carbon/.test(n)],
 ['hum',n=>/befeuchter/.test(n)],['growLight',n=>/lampe|leuchte|\bled\b/.test(n)],['transplant',n=>/topf(e|chen)?\b/.test(n)],
 ['fertilizerPowder',n=>/peters professional|peters (bloom|grow)|blossom booster|athena pro|hakaphos/.test(n)],
 ['feed',n=>/dunger|fertili[sz]er/.test(n)]
];
function productSymbolKey(product,fallback='note'){
 const p=typeof product==='string'?{name:product}:product||{};
 const own=validProductSymbol(p.iconKey);if(own)return own;
 const linked=p.productId&&get(p.productId),name=productNameKey(p.name);
 const matches=!linked&&name&&p.type!=='stockProduct'?(viewCached('productSymbolByName',()=>{const index=new Map();for(const x of all('stockProduct')){const key=productNameKey(x.name);if(!index.has(key))index.set(key,[]);index.get(key).push(x)}return index}).get(name)||[]):[];
 const stock=linked||(matches.length===1?matches[0]:null),stockKey=validProductSymbol(stock?.iconKey);
 if(stockKey)return stockKey;
 for(const [key,test]of PRODUCT_SYMBOL_RULES)if(test(name||productNameKey(stock?.name)))return key;
 return STOCK_CATEGORY_ICONS[p.category||stock?.category]||validProductSymbol(fallback)||'note';
}
const productIcon=(product,fallback='note')=>picsartIcon(productSymbolKey(product,fallback),'📦');
function productIconField(value=''){return `<div class="product-symbol-field"><label class="field"><span>Produktsymbol</span><select name="iconKey"><option value="">Automatisch</option>${Object.entries(PRODUCT_SYMBOLS).map(([key,label])=>`<option value="${key}" ${key===value?'selected':''}>${esc(label)}</option>`).join('')}</select></label><div class="product-symbol-preview" data-product-preview></div><p class="muted small">Automatisch nach Produktname oder Kategorie. Für jedes Produkt frei änderbar.</p></div>`}
function bindProductIconField(o,product={}){
 const form=$('form',o),select=$('[name=iconKey]',o);if(!form||!select)return;
 const update=()=>{const p={...product,name:$('[name=name]',o)?.value||'',category:$('[name=category]',o)?.value||product?.category,iconKey:select.value};const key=productSymbolKey(p);$('[data-product-preview]',o).innerHTML=productIcon(p)+'<span>'+esc(PRODUCT_SYMBOLS[key]||'Sonstiges')+'</span>'};
 form.addEventListener('input',update);form.addEventListener('change',update);update();
}
function bindNutrientSymbols(box){
 $$('.nrow[data-product-symbol]',box).forEach(row=>{
  const input=$('[name=nname]',row),button=$('[data-nsymbol]',row);
  const update=()=>{const p={name:input.value,iconKey:row.dataset.productSymbol};button.innerHTML=productIcon(p,'feed');button.title='Produktsymbol: '+PRODUCT_SYMBOLS[productSymbolKey(p,'feed')]};
  input.oninput=update;update();
  button.onclick=()=>{const current=row.dataset.productSymbol;
   const o=openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>Produktsymbol wählen</b></div><div class="sbody"><div class="in product-symbol-options"><button type="button" class="btn ${current?'':'primary'}" data-symbol-choice="">Automatisch</button>${Object.entries(PRODUCT_SYMBOLS).map(([key,label])=>`<button type="button" class="btn ${key===current?'primary':''}" data-symbol-choice="${key}" aria-pressed="${key===current}">${picsartIcon(key)} ${esc(label)}</button>`).join('')}</div></div>`);
   $$('[data-symbol-choice]',o).forEach(b=>b.onclick=()=>{row.dataset.productSymbol=validProductSymbol(b.dataset.symbolChoice);update();closeOverlay(o)});
  };
 });
}
