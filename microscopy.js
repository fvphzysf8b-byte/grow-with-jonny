/* Observational images and archive records use the existing photo store and sync. */
const sortMicroscopy = entries => entries.sort((a,b) => b.captured.localeCompare(a.captured) || b.created.localeCompare(a.created));
const microscopyOf = id => sortMicroscopy(all('microscopy').filter(m => m.plantId === id || (m.plantIds || []).includes(id)));
const microStrainKey = plant => (plant.strain || '').trim().normalize('NFC').toLocaleLowerCase('de');
const strainMicroscopy = (envId,key) => sortMicroscopy(all('microscopy').filter(m => m.envId === envId && m.strainKey === key));

const archiveOf = id => get('harvest-archive:' + id);
const fmtCaptured = value => {const [day,time]=String(value||'').split('T');return /^\d{4}-\d{2}-\d{2}$/.test(day)?fmtDay(day)+(time?' · '+time.slice(0,5):''):String(value||'')};
const archiveDate = p => archiveOf(p.id)?.date || p.phases?.done || '';
const plantPhotoIds = p => [...new Set([p.cover, ...photosOf(logsOfPlant(p.id)).map(x => x.id)].filter(Boolean))];
const archiveRun = p => recordedRunOfPlant(p.id)||logsOfPlant(p.id).find(isHarvestLog);
const microImage = (id, alt, lazy = true) => '<img data-ph="' + esc(id) + '" alt="' + esc(alt) + '" decoding="async"' + (lazy?' loading="lazy"':'') + '>';
const microscopyImage = m => ({original:m.original,thumb:m.thumb||m.original,filename:m.filename,captured:m.captured});

function harvestImageHistory(p, archive) {
 const merge = images => [...new Map(images.filter(image=>image?.original).map(image=>[image.original,image])).values()];
 return {
  plant:merge([...plantPhotoIds(p).map(id=>({original:id,thumb:id})),...(archive?.imageHistory?.plant||[]),archive?.plantImage]),
  micro:merge([...microscopyOf(p.id).map(microscopyImage),...(archive?.imageHistory?.micro||[]),archive?.microImage])
 };
}

function harvestMainImages(p, archive) {
 if(archive)return {plant:archive.plantImage||null,micro:archive.microImage||null};
 const history=harvestImageHistory(p);
 return {plant:history.plant[0]||null,micro:history.micro[0]||null};
}

async function prepareMicroPhoto(file) {
 const url = URL.createObjectURL(file);
 try {
  const image = new Image();
  image.src = url;
  await image.decode();
  const ratio = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(image,0,0,canvas.width,canvas.height);
  const preview = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',.84));
  if(!preview) throw new Error('Vorschau nicht verfügbar');
  const stored = await cloudSafeBlob(file), converted = stored !== file;
  const original = uid(), thumb = uid();
  return {original,thumb,converted,filename:converted?file.name.replace(/\.[^.]*$/,'')+'.jpg':file.name,blobs:[[original,stored],[thumb,preview]]};
 } finally { URL.revokeObjectURL(url); }
}

function editMicroscopy(pid, group) {
 const members=()=>plantsIn(group.envId).filter(p=>microStrainKey(p)===group.key).map(p=>p.id).sort();
 const plantIds=group?members():[];
 if(group?!plantIds.length:get(pid)?.type!=='plant')return;
 const o = formSheet(group?'Sorte aufnehmen · '+esc(group.name):'Mikroskopie dokumentieren',[
  {n:'captured',l:'Aufnahmezeit · bei Import ggf. korrigieren',t:'datetime-local',d:nowLocal()},
  {n:'magnification',l:'Vergrößerung · optional',ph:'z. B. 60×'},
  {n:'note',l:'Mikroskopische Beobachtung · optional',t:'textarea'}
 ],null,async v => {
  const files = [...$('[name=files]',o).files,...$('[name=camera]',o).files];
  if(!files.length || !v.captured){toast('Bitte Bilder und Aufnahmezeit angeben');return false}
  if(group&&files.length>2){toast('Bitte je Sorte eine oder zwei Aufnahmen wählen');return false}
  const entries = [], blobs = [];let converted = 0;
  for(const file of files){
   let photo;
   try { photo = await prepareMicroPhoto(file); }
   catch { toast('Bild nicht lesbar: '+file.name+' · bitte z. B. als JPEG oder PNG importieren');return false }
   blobs.push(...photo.blobs);if(photo.converted)converted++;
   entries.push({id:uid(),type:'microscopy',...(group?{plantIds,envId:group.envId,strainKey:group.key,strain:group.name}:{plantId:pid}),captured:v.captured,magnification:v.magnification,note:v.note,original:photo.original,thumb:photo.thumb,filename:photo.filename,photos:[photo.original,photo.thumb],created:new Date().toISOString()});
  }
  if(group?JSON.stringify(members())!==JSON.stringify(plantIds):get(pid)?.type!=='plant'){toast('Die Pflanzenzuordnung hat sich geändert. Bitte erneut öffnen');return false}
  await putFormItems(entries,blobs);
  render();toast(converted?'Mikroskopie gespeichert · '+converted+' Datei'+(converted===1?'':'en')+' als JPEG gespeichert (Format oder Größe passt sonst nicht in die Cloud)':'Mikroskopie gespeichert');
 });
 $('form',o).insertAdjacentHTML('afterbegin','<label class="field"><span>Bilder aus Galerie oder Mikroskop-Dateien</span><input name="files" type="file" accept="image/*" multiple></label><label class="field"><span>Kamera</span><input name="camera" type="file" accept="image/*" capture="environment"></label><p class="muted small">Zeit und Beobachtung gelten für alle Bilder dieses Uploads. Die Originaldateien bleiben erhalten.</p>');
}

function microscopyCards(entries){
 if(!entries.length)return '<p class="muted small">Noch keine Mikroskopaufnahmen.</p>';
 return '<div class="micro-grid">'+entries.map(m => '<article class="card micro-card"><button class="micro-image" aria-label="Aufnahme vergrößern" onclick="'+invCall('openMicroImages',[{id:m.original,label:fmtCaptured(m.captured),filename:m.filename}])+'">'+microImage(m.thumb,'Mikroskopaufnahme')+'</button><p>'+esc(fmtCaptured(m.captured))+(m.magnification?' · '+esc(m.magnification):'')+(m.strain?' · Sorte: '+esc(m.strain):'')+'</p>'+(m.note?'<p class="enote" data-user-text>'+esc(m.note)+'</p>':'')+'<div class="row"><label class="grow1"><input type="checkbox" data-micro-select value="'+esc(m.id)+'"> Vergleichen</label><button class="btn danger" data-micro-del aria-label="Aufnahme löschen" onclick="'+invCall('deleteMicroscopy',m.id)+'">' + picsartIcon('delete') + ' Löschen</button></div></article>').join('')+'</div>';
}
/* Curing batches and the archive show each picture once per strain, however many plants share it.
   Archived plants also bring pictures that only exist in their harvest documentation. */
function microscopyByStrain(plants){
 const groups=new Map(),strainOf=new Map();
 for(const p of plants){
  const key=microStrainKey(p);
  if(!groups.has(key))groups.set(key,{name:key?p.strain.trim():'Ohne Sorte',images:new Map()});
  strainOf.set(p.id,groups.get(key));
 }
 for(const m of sortMicroscopy(all('microscopy')))
  for(const group of new Set([m.plantId,...(m.plantIds||[])].map(id=>strainOf.get(id)).filter(Boolean)))group.images.set(m.original,m);
 for(const p of plants){
  const a=archiveOf(p.id),images=strainOf.get(p.id).images;
  for(const image of [...(a?.imageHistory?.micro||[]),a?.microImage])if(image?.original&&!images.has(image.original))images.set(image.original,image);
 }
 return [...groups.values()].map(group=>({name:group.name,images:[...group.images.values()]})).sort((a,b)=>a.name.localeCompare(b.name,'de'));
}
function strainShots(images){
 const shot=m=>{
  const label=[m.captured?fmtCaptured(m.captured):'Abschlussaufnahme',m.magnification].filter(Boolean).join(' · ');
  return '<div class="micro-shot">'+archiveImage(m,label)+'<p class="small">'+esc(label)+'</p>'+(m.note?'<p class="small" data-user-text>'+esc(m.note)+'</p>':'')+'</div>';
 };
 const grid=list=>'<div class="micro-grid">'+list.map(shot).join('')+'</div>',rest=images.slice(4);
 return grid(images.slice(0,4))+(rest.length?'<details class="micro-more"><summary>'+rest.length+' weitere Aufnahme'+(rest.length===1?'':'n')+'</summary>'+grid(rest)+'</details>':'');
}
function curingMicroscopy(plants){
 return '<div class="micro-strains"><b>'+picsartIcon('microscope')+' Trichom-Mikroskopie</b>'+microscopyByStrain(plants).map(group=>'<h3 data-user-text>'+esc(group.name)+'</h3>'+(group.images.length?strainShots(group.images):'<p class="muted small">Noch keine Aufnahmen.</p>')).join('')+'</div>';
}
function archiveMicroscopy(plants){
 const groups=microscopyByStrain(plants).filter(group=>group.images.length);
 return '<div class="card micro-strains" data-archive-micro><b>'+picsartIcon('microscope')+' Trichom-Mikroskopie nach Sorte</b>'+(groups.map(group=>{
  const latest=group.images.find(m=>m.captured)?.captured;
  return '<details'+(groups.length<3?' open':'')+'><summary><b data-user-text>'+esc(group.name)+'</b><span class="muted small">'+group.images.length+' Aufnahme'+(group.images.length===1?'':'n')+(latest?' · zuletzt '+esc(fmtCaptured(latest.slice(0,10))):'')+'</span></summary>'+strainShots(group.images)+'</details>';
 }).join('')||'<p class="muted small">Zu den archivierten Pflanzen gibt es noch keine Aufnahmen.</p>')+'</div>';
}
async function deleteMicroscopy(id){
 const m=get(id);if(m?.type!=='microscopy')return;
 const n=(m.plantIds||[]).length,shared=n>1?' Sie gilt für alle '+n+' Pflanzen dieser Sorte.':'';
 if(!await confirmDlg('Aufnahme vom '+esc(fmtCaptured(m.captured))+' löschen?'+shared+' Wird sie in einer Abschlussdokumentation verwendet, bleibt das Bild dort erhalten.','Löschen',true))return;
 if(get(id)?.type!=='microscopy')return;
 del(id);(m.photos||[]).forEach(releasePhoto);render();toast('Aufnahme gelöscht');
}
function microscopyGrid(p) {
 const entries=microscopyOf(p.id);
 return '<section class="micro-section"><div class="h2">' + picsartIcon('microscope') + ' Trichom-Mikroskopie</div><div class="micro-actions"><button class="btn primary" onclick="'+invCall('editMicroscopy',p.id)+'">' + picsartIcon('photo') + ' + Aufnahmen</button><button class="btn" onclick="compareMicroscopy(this)">' + picsartIcon('imageCompare') + ' Zwei Bilder vergleichen</button></div>'+microscopyCards(entries)+'</section>';
}
function tentMicroscopy(e,plants){
 const groups=new Map();
 for(const p of plants){
  const key=microStrainKey(p);
  if(!key)continue;
  if(!groups.has(key))groups.set(key,{envId:e.id,key,name:p.strain.trim(),count:0});
  groups.get(key).count++;
 }
 const unknown=plants.filter(p=>!microStrainKey(p)).length;
 return '<div class="h2">' + picsartIcon('microscope') + ' Trichom-Mikroskopie nach Sorte</div>'+
 (unknown?'<p class="muted small">Pflanzen ohne Sortenangabe erscheinen hier, sobald eine Sorte eingetragen ist.</p>':'')+
 ([...groups.values()].map(group=>{
  const entries=strainMicroscopy(e.id,group.key);
  return '<section class="card micro-section"><h3 data-user-text>'+esc(group.name)+'</h3><p class="muted small">'+group.count+(group.count===1?' aktive Pflanze':' aktive Pflanzen')+'</p><div class="micro-actions"><button class="btn primary" onclick="'+invCall('editMicroscopy',null,group)+'">' + picsartIcon('photo') + ' + Aufnahmen</button>'+(entries.length>=2?'<button class="btn" onclick="compareMicroscopy(this)">' + picsartIcon('imageCompare') + ' Zwei Bilder vergleichen</button>':'')+'</div>'+microscopyCards(entries)+'</section>';
 }).join('')||'<p class="muted small">Keine aktiven Pflanzen mit Sortenangabe.</p>');
}
function compareMicroscopy(button){
 const ids=$$('[data-micro-select]:checked',button.closest('.micro-section')).map(el=>el.value);
 const entries=sortMicroscopy(ids.map(get).filter(m=>m?.type==='microscopy'));
 if(entries.length!==2){toast('Bitte genau zwei Aufnahmen auswählen');return}
 openMicroImages(entries.map(m=>({id:m.original,label:[fmtCaptured(m.captured),m.magnification,m.note].filter(Boolean).join(' · '),filename:m.filename})));
}

function openMicroImages(images){
 const o = openOverlay('<div class="shead"><button class="btn" data-x>Schließen</button><b>'+ (images.length===2?'Bildvergleich':'Originalaufnahme')+'</b></div><div class="sbody"><div class="micro-viewers" data-count="'+images.length+'">'+images.map(x=>'<figure><div class="micro-viewport">'+microImage(x.id,x.label,false)+'</div><figcaption data-user-text>'+esc(x.label)+'</figcaption><div class="micro-actions"><button class="btn" data-zoom="down" aria-label="Verkleinern">−</button><button class="btn" data-zoom="up" aria-label="Vergrößern">+</button><button class="btn" data-zoom="reset">Zurücksetzen</button><button class="btn" type="button" data-copy-photo>Kopieren</button><a class="btn" data-download hidden>Original laden</a></div><p class="muted small" data-image-state>Lädt …</p></figure>').join('')+'</div></div>');
 $$('figure',o).forEach(async (figure,i)=>{
  const view=$('.micro-viewport',figure),image=$('img',view),state=$('[data-image-state]',figure);
  const copy=$('[data-copy-photo]',figure);
  copy.onclick=()=>copyPhoto(images[i].id,copy);
  const url=await photoURL(images[i].id);
  if(!url){state.textContent='Bild auf diesem Gerät nicht verfügbar. Cloud-Sync und Anmeldung prüfen.';return}
  image.src=url;state.hidden=true;
  const download=$('[data-download]',figure);
  download.href=url;download.download=images[i].filename||'aufnahme';download.hidden=false;
  let scale=1,x=0,y=0;
  const paint=()=>{image.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'};
  const zoom=n=>{scale=Math.max(1,Math.min(16,n));if(scale===1)x=y=0;paint()};
  $$('[data-zoom]',figure).forEach(b=>b.onclick=()=>zoom(b.dataset.zoom==='reset'?1:scale*(b.dataset.zoom==='up'?1.5:1/1.5)));
  const points=new Map();
  const span=()=>{const [a,b]=points.values();return b?Math.hypot(a.x-b.x,a.y-b.y):0};
  view.onpointerdown=e=>{view.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY})};
  view.onpointermove=e=>{const before=points.get(e.pointerId);if(!before)return;const distance=span();points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(distance)zoom(scale*span()/distance);else if(scale>1){x+=e.clientX-before.x;y+=e.clientY-before.y;paint()}};
  view.onpointerup=view.onpointercancel=view.onlostpointercapture=e=>points.delete(e.pointerId);
 });
}

function makeHarvestArchive(current,date,note,old,images=harvestMainImages(current,old)){
  const logs=logsOfPlant(current.id).filter(l=>(l.acts||[]).includes('harvest'));
  const imageHistory = harvestImageHistory(current,old);
  for(const key of ['plant','micro']){
   const known=[...imageHistory[key],images[key]].filter(Boolean);
   imageHistory[key]=[...new Map(known.map(image=>[image.original,image])).values()];
  }
  const photos=[...new Set([...(old?.photos||[]),...Object.values(imageHistory).flatMap(list=>list.flatMap(m=>[m.original,m.thumb]))].filter(Boolean))];
  return {id:'harvest-archive:'+current.id,type:'harvestArchive',plantId:current.id,plantName:current.name,date,note,plantImage:images.plant,microImage:images.micro,imageHistory,incomplete:!images.plant||!images.micro,photos,yield:{wet:plantShare(current,'wet'),dry:plantShare(current,'dry')},harvest:logs.map(l=>({id:l.id,date:l.date,phase:l.phase,weight:l.harvest})),runId:archiveRun(current)?.id||old?.runId||null};
}
function editHarvestArchive(pid, finish=false){
 const p=get(pid);if(p?.type!=='plant')return;
 const old=archiveOf(pid),choices=harvestMainImages(p,old);
 const candidates=harvestImageHistory(p,old),revision=p.updated;
 const o=formSheet('Abschlussdokumentation',[
  {n:'date',l:'Abschlussdatum',t:'date',d:old?.date||p.phases?.done||ymd()},
  {n:'note',l:'Persönliche Notizen · optional',t:'textarea',d:old?.note||''}
 ],null,async v=>{
  if(!harvestPhaseDateValid(p,'done',v.date)){toast('Abschlussdatum muss ab letzter Phase bis heute liegen');return false}
  const current=get(pid);
  if(current?.type!=='plant'||current.updated!==revision||archiveOf(pid)?.updated!==old?.updated){toast('Daten wurden geändert. Bitte erneut öffnen');return false}
  const images={...choices},blobs=[];
  for(const key of ['plant','micro']){
   const file=$('[name='+key+'File]',o).files[0]||$('[name='+key+'Camera]',o).files[0];
   if(file){
    let photo;
    try{photo=await prepareMicroPhoto(file)}catch{toast('Bild nicht lesbar: '+file.name);return false}
    const {blobs:files,converted,...meta}=photo;images[key]=meta;blobs.push(...files);
   }
  }
  if(get(pid)?.updated!==revision||archiveOf(pid)?.updated!==old?.updated){toast('Daten wurden geändert. Bitte erneut öffnen');return false}
  const archive=makeHarvestArchive(current,v.date,v.note,old,images);
  const items=[archive];
  if(finish||current.archived)items.push({...current,archived:true,harvestArchiveId:archive.id,envId:finish===true?null:current.envId,phases:{...current.phases,done:v.date}},...closingCuringReminders(pid));
  await putFormItems(items,blobs);render();toast(finish?'Pflanze archiviert':'Abschlussdokumentation gespeichert',finish?[['Ernte bewerten',()=>reviewCuringBatch([pid])]]:undefined);
 });
 const form=$('form',o);
 form.insertAdjacentHTML('beforeend',['plant','micro'].map((key,i)=>{
  return '<fieldset><legend>'+ picsartIcon(i?'microscope':'photo')+' '+(i?'Bild B – Trichomfoto':'Bild A – Pflanzenfoto')+'</legend><div class="micro-picker">'+[null,...candidates[key]].map((image,n)=>'<button type="button" data-pick="'+key+'" data-choice="'+n+'" aria-pressed="'+(image?.original===choices[key]?.original)+'">'+(image?microImage(image.thumb||image.original,'Vorhandene Aufnahme'):'Ohne Bild')+'</button>').join('')+'</div><label class="field"><span>Neues Bild importieren</span><input type="file" accept="image/*" name="'+key+'File"></label><label class="field"><span>Kamera</span><input type="file" accept="image/*" capture="environment" name="'+key+'Camera"></label></fieldset>';
 }).join('')+'<p class="muted small">Fehlt eines der Hauptbilder, bleibt die Dokumentation unvollständig und kann später ergänzt werden.</p>');
 for(const key of ['plant','micro']){
  const buttons=$$('[data-pick='+key+']',o);
  buttons.forEach(b=>b.onclick=()=>{
   choices[key]=candidates[key][Number(b.dataset.choice)-1]||null;
   buttons.forEach(other=>other.setAttribute('aria-pressed',String(other===b)));
   $('[name='+key+'File]',o).value='';$('[name='+key+'Camera]',o).value='';
  });
 }
 hydrate(form);
}
function archiveImage(image,label,cls=''){
 return image?'<button class="micro-image '+cls+'" aria-label="'+esc(label)+' vergrößern" onclick="'+invCall('openMicroImages',[{id:image.original,label,filename:image.filename}])+'">'+microImage(image.thumb||image.original,label)+'</button>':'<p class="muted small">'+esc(label)+' fehlt</p>';
}
function archiveYield(p){
 return ['wet','dry'].map((k,i)=>{const amount=plantShare(p,k);return amount?(i?'Trocken':'Nass')+' '+(amount.avg?'Ø ':'')+fmtN(amount.v,2)+' g':''}).filter(Boolean).join(' · ');
}
function harvestArchiveCards(plants){
 const runs=new Map();
 for(const p of plants){
  const run=archiveRun(p),id=run?.id||archiveOf(p.id)?.runId;
  if(id)runs.set(id,{date:run?.date?.slice(0,10)||archiveDate(p),label:['tentRun','harvestRun'].includes(run?.type)?(run.envName||get(run.envId)?.name||'Zelt')+' · Run '+run.sequence:'Ernte-Eintrag'});
 }
 const options=[...runs].sort((a,b)=>b[1].date.localeCompare(a[1].date));
 const shown=plants.filter(p=>{
  const date=archiveDate(p),a=archiveOf(p.id);
  return (a?.plantName||p.name).toLocaleLowerCase('de').includes((R.archiveSearch||'').trim().toLocaleLowerCase('de'))&&(!R.archiveFrom||date>=R.archiveFrom)&&(!R.archiveTo||date&&date<=R.archiveTo)&&(!R.archiveRun||(archiveRun(p)?.id||a?.runId)===R.archiveRun);
 });
 return '<form class="card" onsubmit="applyHarvestFilters(event)"><label class="field"><span>Pflanzenname</span><input name="search" value="'+esc(R.archiveSearch||'')+'"></label><div class="grid2"><label class="field"><span>Abschluss ab</span><input name="from" type="date" value="'+esc(R.archiveFrom||'')+'"></label><label class="field"><span>Abschluss bis</span><input name="to" type="date" value="'+esc(R.archiveTo||'')+'"></label></div><label class="field"><span>Erntedurchlauf</span><select name="run"><option value="">Alle Durchläufe</option>'+options.map(([id,item])=>'<option value="'+esc(id)+'" '+(R.archiveRun===id?'selected':'')+'>'+esc((item.date?fmtCaptured(item.date)+' · ':'')+item.label)+'</option>').join('')+'</select></label><button class="btn" type="submit">Filtern</button></form>'+
 (shown.length?'<div class="cards2">'+shown.map(p=>archivePlantCard(p)).join('')+'</div>':'<div class="empty">Keine Pflanzen für diese Filter.</div>');
}
function applyHarvestFilters(event){
 event.preventDefault();
 const f=new FormData(event.currentTarget);
 Object.assign(R,{archiveSearch:f.get('search'),archiveFrom:f.get('from'),archiveTo:f.get('to'),archiveRun:f.get('run')});render();
}
function archivePlantCard(p,details=false){
 const a=archiveOf(p.id),date=archiveDate(p);
 const history=!a?.plantImage||!a?.microImage?harvestImageHistory(p,a):null;
 const plant=a?.plantImage||history?.plant[0],micro=a?.microImage||history?.micro[0];
 return '<article class="card micro-archive-card"><h2 data-user-text>'+esc(a?.plantName||p.name)+'</h2><p class="muted small">'+esc(date?fmtCaptured(date.slice(0,10)):'Abschlussdatum fehlt')+(archiveYield(p)?' · '+archiveYield(p):'')+'</p>'+
 archiveImage(plant,'Pflanzenfoto','micro-archive-a')+archiveImage(micro,'Trichomfoto','micro-archive-b')+
 (!a||a.incomplete?'<p class="muted small">Abschlussdokumentation unvollständig</p>':'')+
 (details?'':'<button class="btn" onclick="'+invCall('go',{v:'plant',id:p.id,tab:'archiveDetails'})+'">Details anzeigen</button>')+'</article>';
}
function archivePlantDetails(p){
 const a=archiveOf(p.id), micros=microscopyOf(p.id);
 const microscopyIds=new Set(micros.map(m=>m.original));
 const history=harvestImageHistory(p,a);
 const managedIds=new Set(Object.values(history).flatMap(list=>list.flatMap(m=>[m.original,m.thumb])));
 const plantImages=[...history.plant,...[...new Set(a?.photos||[])].filter(id=>!managedIds.has(id)).map(id=>({original:id,thumb:id}))];
 const additionalMicros=history.micro.filter(m=>!microscopyIds.has(m.original));
 return '<section>'+archivePlantCard(p,true)+
 (a?.note?'<p class="enote" data-user-text>'+esc(a.note)+'</p>':'')+
 (p.notes?'<p class="enote" data-user-text>'+esc(p.notes)+'</p>':'')+
 (bookingForPlant(p,'curing')?'<button class="btn block" onclick="'+invCall('editHarvestBooking',bookingForPlant(p,'curing').id)+'">Curing-Gewicht / Datum</button>':'<button class="btn block" onclick="'+invCall('editLegacyDryWeight',p.id)+'">Trockengewicht</button>')+
 '<button class="btn block" onclick="'+invCall('reviewCuringBatch',[p.id])+'">Ernte bewerten</button>'+
 '<button class="btn primary" onclick="'+invCall('editHarvestArchive',p.id,false)+'">' + picsartIcon('note') + ' Abschlussdokumentation bearbeiten</button><div class="h2">Fotohistorie</div><div class="micro-grid">'+(plantImages.map(m=>archiveImage(m,'Pflanzenaufnahme')).join('')||'<p class="muted small">Keine Pflanzenfotos gespeichert.</p>')+'</div>'+microscopyGrid(p)+(additionalMicros.length?'<div class="h2">Weitere archivierte Mikroskopaufnahmen</div><div class="micro-grid">'+additionalMicros.map(m=>archiveImage(m,'Mikroskopische Abschlussaufnahme')).join('')+'</div>':'')+'<div class="h2">Pflanzentagebuch</div>'+timeline(logsOfPlant(p.id),'plant',p)+'</section>';
}
