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

/* Ein USB-Mikroskop meldet sich am Rechner wie eine Webcam. Die Aufnahmen landen als Dateien im offenen Formular. */
const canUseLiveMicroscope = () => !!navigator.mediaDevices?.getUserMedia && !/iPhone|iPod|Android.*Mobile/.test(navigator.userAgent);
const builtInCamera = label => /facetime|macbook|\bimac\b|studio display|display.camera|iphone|ipad|built-?in|integr|desk ?view|schreibtisch|virtual|obs /i.test(label);
function pickMicroscope(cameras) {
 const last = ls.get('gwj.microCamera');
 return cameras.find(c => c.label && c.label === last) || cameras.find(c => /mi[ck]ros[ck]|dino-?lite/i.test(c.label)) || cameras.find(c => c.label && !builtInCamera(c.label)) || null;
}
const LIVE_ERRORS = {
 NotAllowedError:'Der Kamerazugriff ist gesperrt. Erlaube ihn in den Browser-Einstellungen für diese Website. Am Mac zusätzlich unter Systemeinstellungen → Datenschutz & Sicherheit → Kamera.',
 NotFoundError:'Keine Kamera gefunden. Mikroskop per USB anschließen und einschalten.',
 NotReadableError:'Die Kamera wird gerade von einem anderen Programm benutzt. Schließe es und versuche es erneut.'
};
function paintLiveShots(list) {
 for(const box of $$('[data-live-shots]')) {
  box.replaceChildren(...list.files.map((file,i) => {
   const shot = document.createElement('div'), url = URL.createObjectURL(file), name = 'Live-Aufnahme '+(i+1);
   shot.className = 'ph';
   shot.innerHTML = '<img alt="'+name+'"><button type="button" class="x" aria-label="'+name+' entfernen">✕</button>';
   const image = $('img',shot);
   image.onload = () => URL.revokeObjectURL(url);
   image.src = url;
   $('button',shot).onclick = () => {list.files.splice(list.files.indexOf(file),1);paintLiveShots(list)};
   return shot;
  }));
 }
 for(const button of $$('[data-live-shot]'))button.disabled = !button.dataset.ready || list.files.length >= list.max;
}
/* 1280 × 720 runs smoothly. Many USB microscopes only scale their larger pictures up. */
const LIVE_SIZES = {smooth:{width:{ideal:1280},height:{ideal:720}},max:{width:{ideal:2560},height:{ideal:1920}}};
const liveSize = () => ls.get('gwj.microSize') === 'max' ? 'max' : 'smooth';
/* Firefox on the Mac can leave a camera picture black on a canvas in graphics memory, although the video itself runs.
   So shots use a canvas in main memory, like the focus meter. Returns null instead of a black picture. */
async function captureFrame(video) {
 const canvas = document.createElement('canvas'), {videoWidth:width,videoHeight:height} = video;
 canvas.width = width;canvas.height = height;
 const context = canvas.getContext('2d',{willReadFrequently:true});
 const drawn = source => {
  context.drawImage(source,0,0,width,height);
  const {data} = context.getImageData(0,0,width,height);
  for(let i=0;i<data.length;i+=4)if(data[i]>16||data[i+1]>16||data[i+2]>16)return true;
  return false;
 };
 if(!drawn(video)) {
  const copy = await createImageBitmap(video).catch(() => null), ok = copy && drawn(copy);
  copy?.close();
  if(!ok)return null;
 }
 return new Promise(done => canvas.toBlob(done,'image/jpeg',.95));
}
/* view: title, reference beside the picture, hint for glare and onDone(files) for forms that take the shots over. */
const TRICHOME_VIEW = {title:'Trichom-Mikroskopie',aside:()=>trichomeReference()+trichomeTipsFold()};
function openLiveMicroscope(list, view = TRICHOME_VIEW) {
 const o = openOverlay('<div class="shead"><button class="btn" data-x>Fertig</button><b>'+view.title+'</b></div><div class="sbody"><div class="micro-live"><div><div class="micro-viewport"><video playsinline muted aria-label="Live-Bild des Mikroskops"></video></div>'+liveMeter()+'<p class="muted small" role="status" data-live-state></p><div class="micro-actions"><button type="button" class="btn primary" data-live-shot disabled>'+picsartIcon('photo')+' Aufnehmen</button><span class="muted small" data-live-key>oder Leertaste</span><button type="button" class="btn" data-live-retry hidden>Erneut verbinden</button></div><div class="photos" data-live-shots></div><label class="field" data-live-cameras hidden><span>Kamera</span><select data-live-camera></select></label><label class="field"><span>Auflösung</span><select data-live-size><option value="smooth">Flüssig (1280 × 720)</option><option value="max">Höchste der Kamera</option></select></label></div><aside>'+view.aside()+'</aside></div></div>');
 const video=$('video',o),state=$('[data-live-state]',o),select=$('[data-live-camera]',o),shoot=$('[data-live-shot]',o),retry=$('[data-live-retry]',o),size=$('[data-live-size]',o);
 size.value=liveSize();
 let stream=null,connecting=false,run=0,count=0,endHints=()=>{};
 const end = media => media?.getTracks().forEach(track => track.stop());
 const stop = () => {run++;endHints();endHints=()=>{};end(stream);stream=null;video.srcObject=null;delete shoot.dataset.ready;shoot.disabled=true};
 const fail = text => {stop();connecting=false;state.textContent=text;retry.hidden=false};
 const cameras = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
 const showCameras = (found,active) => {
  select.replaceChildren(...found.map((c,i) => new Option(c.label||'Kamera '+(i+1),c.deviceId,false,c.deviceId===active)));
  $('[data-live-cameras]',o).hidden = found.length < 2;
 };
 const start = async id => {
  // resizeMode: Der Browser soll das Bild nicht auf 16:9 beschneiden
  // Safari erlaubt nur eine laufende Aufnahme: erst beenden, dann neu verbinden
  stop();const mine=run;connecting=true;retry.hidden=true;state.textContent='Verbinde … Der Browser fragt eventuell nach der Kamera.';
  try {
   const media = await navigator.mediaDevices.getUserMedia({audio:false,video:{...(id?{deviceId:{exact:id}}:{}),...LIVE_SIZES[liveSize()],resizeMode:{ideal:'none'}}});
   if(mine !== run)return end(media);
   stream = media;
   const track = media.getVideoTracks()[0], active = track.getSettings().deviceId, found = await cameras();
   if(mine !== run)return;
   // Die Namen der Kameras gibt es erst nach der Freigabe, deshalb hier zum Mikroskop wechseln
   const best = !id && pickMicroscope(found);
   if(best && best.deviceId !== active)return start(best.deviceId);
   showCameras(found,active);
   track.onended = () => {if(stream === media)fail('Die Verbindung zur Kamera ist abgebrochen. Kabel prüfen und erneut verbinden.')};
   video.srcObject = media;
   await video.play();
   if(mine !== run)return;
   connecting = false;
   state.textContent = builtInCamera(track.label)
    ? 'Gerade läuft „'+track.label+'“. '+(found.length>1?'Wähle unter „Kamera“ dein Mikroskop.':'Dein Mikroskop wurde nicht gefunden. Per USB anschließen und einschalten.')
    : (track.label||'Kamera')+' · '+video.videoWidth+' × '+video.videoHeight+' Pixel';
   shoot.dataset.ready = '1';endHints=watchLivePicture(video,$('[data-live-help]',o),view.glare);paintLiveShots(list);
   if(!shoot.disabled)shoot.focus({preventScroll:true});
  } catch(error) {
   if(mine === run)fail(LIVE_ERRORS[error.name] || 'Das Live-Bild konnte nicht gestartet werden.');
  }
 };
 const changed = async () => {
  // Während der Freigabe-Frage kann sich die Liste schon ändern: dann nicht noch einmal fragen
  if(connecting)return;
  const mine = run, found = await cameras();
  if(mine !== run)return;
  // Nach einem gezogenen Kabel nicht auf die eingebaute Kamera wechseln, sondern auf das Mikroskop warten
  if(!stream)return found.some(c => !builtInCamera(c.label)) && start();
  const active = stream.getVideoTracks()[0], {deviceId} = active.getSettings(), best = pickMicroscope(found);
  // Später eingesteckt: von der eingebauten Kamera zum Mikroskop wechseln, eine bewusst gewählte Kamera bleibt
  if(best && best.deviceId !== deviceId && builtInCamera(active.label))return start(best.deviceId);
  showCameras(found,deviceId);
 };
 shoot.onclick = async () => {
  if(!video.videoWidth)return;
  shoot.disabled = true;
  const blob = await captureFrame(video).catch(() => null);
  if(!blob)state.textContent = 'Die Aufnahme ist schwarz geblieben und wurde nicht übernommen. Prüfe das Licht am Mikroskop und versuche es noch einmal. Hilft das nicht, öffne die App in Safari oder Chrome.';
  else if(list.files.length < list.max) {
   list.files.push(new File([blob],'mikroskop-'+nowLocal().replace('T','-').replace(':','')+'-'+(++count)+'.jpg',{type:'image/jpeg'}));
   state.textContent = list.files.length+(list.files.length===1?' Aufnahme':' Aufnahmen')+' bereit. '+(list.files.length>=list.max?'Mehr gehen auf einmal nicht. ':'')+'Gespeichert wird erst im Formular mit „Sichern“.';
  }
  paintLiveShots(list);
  if(!shoot.disabled)shoot.focus({preventScroll:true});
 };
 select.onchange = () => {ls.set('gwj.microCamera',select.selectedOptions[0].textContent);start(select.value)};
 size.onchange = () => {ls.set('gwj.microSize',size.value);start(stream?.getVideoTracks()[0].getSettings().deviceId)};
 retry.onclick = () => start();
 // Die Leertaste löst immer aus, auch wenn zuletzt etwas anderes angeklickt wurde. Enter bedient weiter den gewählten Knopf.
 const spaceKey = event => {
  if(event.code !== 'Space' || !shoot.dataset.ready || $$('.overlay').pop() !== o || $('.dlgbg,.lb') || event.target.closest?.('select'))return;
  event.preventDefault();
  if(event.type === 'keydown' && !event.repeat)shoot.click();
 };
 for(const type of ['keydown','keyup'])document.addEventListener(type,spaceKey);
 navigator.mediaDevices.addEventListener('devicechange',changed);
 $('[data-x]',o).onclick = () => {navigator.mediaDevices.removeEventListener('devicechange',changed);for(const type of ['keydown','keyup'])document.removeEventListener(type,spaceKey);stop();closeOverlay(o);view.onDone?.(list.files)};
 paintLiveShots(list);start();
}

/* onSave gets the first entry, when a reminder asked for the pictures. */
function editMicroscopy(pid, group, live = false, onSave = null) {
 const members=()=>plantsIn(group.envId).filter(p=>microStrainKey(p)===group.key).map(p=>p.id).sort();
 const plantIds=group?members():[];
 if(group?!plantIds.length:get(pid)?.type!=='plant')return;
 const shots={files:[],max:group?2:20};
 let ripeness='';
 const o = formSheet(group?'Sorte aufnehmen · '+esc(group.name):'Neue Aufnahme',[
  {n:'captured',l:'Aufnahmezeit · bei Import ggf. korrigieren',t:'datetime-local',d:nowLocal()},
  {n:'magnification',l:'Vergrößerung · optional',ph:'z. B. 60×'},
  {n:'note',l:'Mikroskopische Beobachtung · optional',t:'textarea'}
 ],null,async v => {
  const files = [...shots.files,...$('[name=files]',o).files,...$('[name=camera]',o).files];
  if(!files.length || !v.captured){toast('Bitte Bilder und Aufnahmezeit angeben');return false}
  if(group&&files.length>2){toast('Bitte je Sorte eine oder zwei Aufnahmen wählen');return false}
  const entries = [], blobs = [];let converted = 0;
  for(const file of files){
   let photo;
   try { photo = await prepareMicroPhoto(file); }
   catch { toast('Bild nicht lesbar: '+file.name+' · bitte z. B. als JPEG oder PNG importieren');return false }
   blobs.push(...photo.blobs);if(photo.converted)converted++;
   entries.push({id:uid(),type:'microscopy',...(group?{plantIds,envId:group.envId,strainKey:group.key,strain:group.name}:{plantId:pid}),captured:v.captured,magnification:v.magnification,note:v.note,ripeness,original:photo.original,thumb:photo.thumb,filename:photo.filename,photos:[photo.original,photo.thumb],created:new Date().toISOString()});
  }
  if(group?JSON.stringify(members())!==JSON.stringify(plantIds):get(pid)?.type!=='plant'){toast('Die Pflanzenzuordnung hat sich geändert. Bitte erneut öffnen');return false}
  await putFormItems(entries,blobs);
  if(onSave)await onSave(entries[0]);
  render();toast(converted?'Mikroskopie gespeichert · '+converted+' Datei'+(converted===1?'':'en')+' als JPEG gespeichert (Format oder Größe passt sonst nicht in die Cloud)':'Mikroskopie gespeichert');
 });
 $('form',o).insertAdjacentHTML('afterbegin',(canUseLiveMicroscope()?'<div class="micro-live-entry"><button type="button" class="btn" data-live>'+picsartIcon('microscope')+' Live vom USB-Mikroskop</button><div class="photos" data-live-shots></div></div>':'')+'<label class="field"><span>Bilder aus Galerie oder Mikroskop-Dateien</span><input name="files" type="file" accept="image/*" multiple></label><label class="field"><span>Kamera</span><input name="camera" type="file" accept="image/*" capture="environment"></label><p class="muted small">Zeit, Reife und Beobachtung gelten für alle Bilder dieses Uploads. Die Originaldateien bleiben erhalten.</p>'+trichomeTipsFold()+ripenessPicker(' · optional'));
 bindRipeness($('.tri-picker',o),ripeness,inFlower((group?plantIds:[pid]).map(get)),key=>{ripeness=key});
 const open=$('[data-live]',o);
 if(open)open.onclick=()=>openLiveMicroscope(shots);
 // Live-Aufnahmen gibt es nur in diesem Formular, anders als Dateien wären sie nach dem Abbrechen weg
 $('[data-x]',o).onclick=async()=>{
  const n=shots.files.length;
  if(n&&!await confirmDlg((n===1?'Die Live-Aufnahme ist':n+' Live-Aufnahmen sind')+' noch nicht gesichert. Trotzdem verwerfen?','Verwerfen',true))return;
  if(o.isConnected)closeOverlay(o);
 };
 if(live)openLiveMicroscope(shots);
}
const liveMicroButton = (pid,group) => canUseLiveMicroscope()?'<button class="btn" data-live-open onclick="'+invCall('editMicroscopy',pid,group,true)+'">'+picsartIcon('microscope')+' Live-Mikroskop</button>':'';

function microscopyCards(entries){
 if(!entries.length)return '<p class="muted small">Noch keine Mikroskopaufnahmen.</p>';
 return '<div class="micro-grid">'+entries.map(m => '<article class="card micro-card"><button class="micro-image" aria-label="Aufnahme vergrößern" onclick="'+invCall('openMicroImages',[{id:m.original,label:fmtCaptured(m.captured),filename:m.filename}],m.id)+'">'+microImage(m.thumb,'Mikroskopaufnahme')+'</button><p>'+esc(fmtCaptured(m.captured))+(m.magnification?' · '+esc(m.magnification):'')+(m.strain?' · Sorte: '+esc(m.strain):'')+'</p>'+ripenessTag(m)+(m.note?'<p class="enote" data-user-text>'+esc(m.note)+'</p>':'')+'<div class="row"><label class="grow1"><input type="checkbox" data-micro-select value="'+esc(m.id)+'"> Vergleichen</label><button class="btn danger" data-micro-del aria-label="Aufnahme löschen" onclick="'+invCall('deleteMicroscopy',m.id)+'">' + picsartIcon('delete') + ' Löschen</button></div></article>').join('')+'</div>';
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
  return '<div class="micro-shot">'+archiveImage(m,label,'',true)+'<p class="small">'+esc(label)+'</p>'+ripenessTag(m)+(m.note?'<p class="small" data-user-text>'+esc(m.note)+'</p>':'')+'</div>';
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
const trichomeRow = () => '<div class="tri-more know-more">'+knowledgeRows(['trichome'])+'</div>';
function microscopyGrid(p) {
 const entries=microscopyOf(p.id);
 return '<section class="micro-section"><div class="h2">' + picsartIcon('microscope') + ' Trichom-Mikroskopie</div><div class="micro-actions"><button class="btn primary" onclick="'+invCall('editMicroscopy',p.id)+'">' + picsartIcon('photo') + ' + Aufnahmen</button>'+liveMicroButton(p.id,null)+'<button class="btn" onclick="compareMicroscopy(this)">' + picsartIcon('imageCompare') + ' Zwei Bilder vergleichen</button></div>'+microscopyCards(entries)+aiMicroButton(p.envId||'',entries)+trichomeRow()+'</section>';
}
/* Strains in a tent, each with the number of its plants */
function strainGroups(envId,plants){
 const groups=new Map();
 for(const p of plants){
  const key=microStrainKey(p);
  if(!key)continue;
  if(!groups.has(key))groups.set(key,{envId,key,name:p.strain.trim(),count:0});
  groups.get(key).count++;
 }
 return [...groups.values()];
}
/* Opens the evaluation with the pictures first. Only while there are some it would take along. */
const aiMicroButton = (envId,entries) => {
 const since=addDays(ymd(),-30);
 return entries.some(m=>m.captured.slice(0,10)>since)?'<button class="btn block" data-ai-micro onclick="'+invCall('openAiShare',envId,'micro')+'">'+picsartIcon('microscope')+' Mit Claude auswerten</button>':'';
};
function tentMicroscopy(e,plants){
 const groups=strainGroups(e.id,plants);
 const unknown=plants.filter(p=>!microStrainKey(p)).length;
 return '<div class="h2">' + picsartIcon('microscope') + ' Trichom-Mikroskopie nach Sorte</div>'+
 (unknown?'<p class="muted small">Pflanzen ohne Sortenangabe erscheinen hier, sobald eine Sorte eingetragen ist.</p>':'')+
 (groups.map(group=>{
  const entries=strainMicroscopy(e.id,group.key);
  return '<section class="card micro-section"><h3 data-user-text>'+esc(group.name)+'</h3><p class="muted small">'+group.count+(group.count===1?' aktive Pflanze':' aktive Pflanzen')+'</p><div class="micro-actions"><button class="btn primary" onclick="'+invCall('editMicroscopy',null,group)+'">' + picsartIcon('photo') + ' + Aufnahmen</button>'+liveMicroButton(null,group)+(entries.length>=2?'<button class="btn" onclick="compareMicroscopy(this)">' + picsartIcon('imageCompare') + ' Zwei Bilder vergleichen</button>':'')+'</div>'+microscopyCards(entries)+'</section>';
 }).join('')||'<p class="muted small">Keine aktiven Pflanzen mit Sortenangabe.</p>')+aiMicroButton(e.id,aiMicroscopy(e.id))+trichomeRow();
}
function compareMicroscopy(button){
 const ids=$$('[data-micro-select]:checked',button.closest('.micro-section')).map(el=>el.value);
 const entries=sortMicroscopy(ids.map(get).filter(m=>m?.type==='microscopy'));
 if(entries.length!==2){toast('Bitte genau zwei Aufnahmen auswählen');return}
 openMicroImages(entries.map(m=>({id:m.original,label:[fmtCaptured(m.captured),m.magnification,ripenessOf(m)?.l,m.note].filter(Boolean).join(' · '),filename:m.filename})),true);
}

/* micro: true shows the reference pictures below, the id of an entry also lets its ripeness be judged there. */
function openMicroImages(images,micro=false){
 const entry=typeof micro==='string'?get(micro):null;
 const o = openOverlay('<div class="shead"><button class="btn" data-x>Schließen</button><b>'+ (images.length===2?'Bildvergleich':'Originalaufnahme')+'</b></div><div class="sbody"><div class="micro-viewers" data-count="'+images.length+'">'+images.map(x=>'<figure><div class="micro-viewport">'+microImage(x.id,x.label,false)+'</div><figcaption data-user-text>'+esc(x.label)+'</figcaption><div class="micro-actions"><button class="btn" data-zoom="down" aria-label="Verkleinern">−</button><button class="btn" data-zoom="up" aria-label="Vergrößern">+</button><button class="btn" data-zoom="reset">Zurücksetzen</button><button class="btn" type="button" data-copy-photo>Kopieren</button><a class="btn" data-download hidden>Original laden</a></div><p class="muted small" data-image-state>Lädt …</p></figure>').join('')+'</div>'+(entry?'<div class="tri-help">'+ripenessPicker()+'</div>':micro?'<div class="tri-help">'+trichomeReference()+'</div>':'')+'</div>');
 if(entry)bindRipeness($('.tri-picker',o),entry.ripeness||'',inFlower(microscopyPlants(entry)),key=>setRipeness(entry.id,key));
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
function archiveImage(image,label,cls='',micro=false){
 return image?'<button class="micro-image '+cls+'" aria-label="'+esc(label)+' vergrößern" onclick="'+invCall('openMicroImages',[{id:image.original,label,filename:image.filename}],micro)+'">'+microImage(image.thumb||image.original,label)+'</button>':'<p class="muted small">'+esc(label)+' fehlt</p>';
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
 archiveImage(plant,'Pflanzenfoto','micro-archive-a')+archiveImage(micro,'Trichomfoto','micro-archive-b',true)+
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
