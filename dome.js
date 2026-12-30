const isDomeEnv = (env) => env?.kind === 'dome';
const isCuttingDome = env => isDomeEnv(env) && env.domeMode==='cutting';
const cuttingDomesIn = id => envs().filter(e=>isCuttingDome(e)&&e.parentEnvId===id);
const domeParent = e => isCuttingDome(e)&&isNurseryEnv(get(e.parentEnvId))?get(e.parentEnvId):null;
const standaloneEnvironments = es => es.filter(e=>!domeParent(e));
const DOME_ACTIONS = {
  domeSow: {k:'domeSow', l:'Samen eingesetzt', i:'🫘', icon:'germination'},
  domeCutting: {k:'domeCutting', l:'Stecklinge eingesetzt', i:'🌱', icon:'seedling'},
  domeRooted: {k:'domeRooted', l:'Bewurzelung erfasst', i:'🌱', icon:'rootedCutting'},
  domeMoisten: {k:'domeMoisten', l:'Befeuchtet', i:'💧', icon:'water'},
  domeAir: {k:'domeAir', l:'Gelüftet', i:'🌬️', icon:'circ'}
};
const DOME_TASK_ACTS = [['domeMoisten','💧 Dome befeuchten'],['domeAir','🌬️ Dome lüften']];
const domeLabel = e => isCuttingDome(e)?'Stecklingsdome':'Anzuchtdome';
const hasSprouted = (p, date=ymd()) => phaseAt(p,date).k !== 'germination';

/* Richtwerte unter der Haube: Temperatur °C, rel. Luftfeuchte %, Licht und Lüftung. Quellen: docs/dome-klimaziele.md */
const DOME_CARE = {
  fresh: {l:'Stecklinge Tag 1–4', t:[22,26], h:[85,95],
    light:'Ab Tag 1 schwach und gleichmäßig, 18–24 Stunden am Tag.', air:'Dome geschlossen halten, täglich kurz lüften.'},
  rooting: {l:'Stecklinge Tag 5–8', t:[22,26], h:[75,85],
    light:'Weiter schwach, 18–24 Stunden am Tag.', air:'Lüftung einen Spalt öffnen.'},
  weaning: {l:'Stecklinge ab Tag 9', t:[22,26], h:[60,75],
    light:'18 Stunden am Tag. Mit den ersten Wurzeln langsam heller.', air:'Dome täglich länger öffnen.'},
  seeds: {l:'Samen', t:[22,28], h:[70,80],
    light:'Noch keins nötig. Einschalten, sobald der erste Keimling durchbricht.', air:'Dome geschlossen, Medium feucht, nicht nass.'},
  sprouted: {l:'Keimlinge', t:[22,26], h:[65,80],
    light:'Jetzt an, 18 Stunden am Tag. Sanft beginnen.', air:'Täglich lüften.'}
};

/* Der empfindlichste Stand zählt: bei Stecklingen die jüngsten, bei Samen der erste Keimling. */
/* A plant's origin is independent of the dome it currently occupies. */
function domeClone(p) {
  if (p.domeOrigin === 'seed' || p.phases?.germination) return false;
  const entry = logsOfPlant(p.id).find(log => log.acts?.includes('domeSow') || log.acts?.includes('domeCutting'));
  if (entry) return entry.acts.includes('domeCutting');
  return p.domeOrigin === 'cutting' || /^Steckling \/ Klon$/i.test(p.ptype || '');
}


function domeCare(e, date=ymd()) {
  const ps = plantsIn(e.id).filter(p=>plantStart(p)<=date);
  const clones = ps.filter(p => domeClone(p));
  if (!clones.length && (!isCuttingDome(e) || ps.length)) return ps.some(p=>hasSprouted(p,date))?DOME_CARE.sprouted:DOME_CARE.seeds;
  const day = clones.length ? Math.min(...clones.map(p=>ageAt(p,date).age)) : 1;
  return day<=4?DOME_CARE.fresh:day<=8?DOME_CARE.rooting:DOME_CARE.weaning;
}

function environmentCount(es = envs()) {
  const domes = es.filter(isDomeEnv).length, tents = es.length-domes;
  return tents+(tents===1?' Zelt':' Zelte')+(domes?' · '+domes+(domes===1?' Anzuchtdome':' Anzuchtdomes'):'');
}

function domeStatus(p) {
  if (domeClone(p)) return 'Steckling';
  return ({germination:'Samen gesetzt',seedling:'Gekeimt'})[curPhase(p).k] || curPhase(p).l;
}

function domeCounts(e, ps = plantsIn(e.id)) {
  const clones = ps.filter(p=>domeClone(p)).length;
  if (isCuttingDome(e) || clones) {
    const seeds = ps.length-clones;
    return [(!seeds||clones) && clones+' Steckling'+(clones===1?'':'e'), seeds && seeds+' Samen / Keimling'+(seeds===1?'':'e')].filter(Boolean).join(' · ');
  }
  return ps.length+' Samen gesetzt'+' · '+ps.filter(p=>hasSprouted(p)).length+' gekeimt';
}

function domeFacts(e, ps) {
  const ages = ps.map(p=>ageAt(p).age), from = Math.min(...ages), to = Math.max(...ages);
  const day = [ps.length?'T'+from+(to>from?'–'+to:''):'—','Tag im Dome',true];
  const clones = ps.filter(p=>domeClone(p)).length;
  return isCuttingDome(e) || clones
    ? [[clones,clones===1?'Steckling':'Stecklinge'],...(ps.length>clones?[[ps.length-clones,'Samen / Keimlinge']]:[]),day]
    : [[ps.length,'Samen gesetzt'],[ps.filter(p=>hasSprouted(p)).length,'gekeimt'],day];
}

function domeGuide(e) {
  const care = domeCare(e), row = (icon,label,text) => `<div class="dome-guide-row"><span class="dome-guide-icon">${picsartIcon(icon)}</span><span><b>${label}</b> ${text}</span></div>`;
  return `<div class="dome-guide">${row('climate','Ziel',targetText(care).slice(5))}${row('lightOn','Licht',care.light)}${row('circ','Luft',care.air)}</div>`;
}

function domeCard(e) {
  return `<div class="ecard dome-card" data-dome-card="${esc(e.id)}"><button class="ehead" onclick="${invCall('go',{v:'env',id:e.id,tab:'plants'})}">${picsartIcon('dome','🫘')}<div class="grow1"><div class="ename" data-user-text>${esc(e.name)}</div><div class="muted small">${domeCounts(e)}</div></div><span class="muted">›</span></button><div class="tent-info">${climLine(e)}</div>${domeQuick(e)}</div>`;
}

/* Tägliche Handgriffe mit einem Tipp; „Bearbeiten“ und „Rückgängig“ stehen danach in der Meldung. */
function domeQuick(e, plantId) {
  const act = k => invCall('quickAct',k,e.id,...(plantId?[[plantId]]:[]));
  return `<div class="eqa dome-quick"><button data-action="climate" onclick="${invCall('quickClimate',e.id)}"><span>🌡️</span>Klima</button><button data-action="climate" onclick="${act('domeMoisten')}"><span>💧</span>Befeuchten</button><button data-action="climate" onclick="${act('domeAir')}"><span>🌬️</span>Lüften</button></div>`;
}

function domeMenuItems(e) {
  return [['env','🌡️','Klima'],['domeMoisten','💧','Befeuchten'],['domeAir','🌬️','Lüften'],['photo','📷','Foto'],['problem','🐛','Problem'],
    ['note','📝','Notiz'],['task','🔔','Erinnerung'],['plant',isCuttingDome(e)?'🌱':'🫘',isCuttingDome(e)?'Stecklinge':'Samen']];
}

/* Der Eintrag ist die einzige Quelle: wird sein Datum korrigiert oder er gelöscht, stimmt die Anzeige weiter. */
function rootedRow(p) {
  const log = lastLog(p,'domeRooted');
  return log?`<span class="k">Bewurzelt</span><span>${fmtDay(log.date)}</span>`:'';
}

function nurseryDomeLinks(e, add=false) {
  const links = cuttingDomesIn(e.id).map(dome=>`<button class="dome-attachment" data-attached-dome="${esc(dome.id)}" onclick="${invCall('go',{v:'env',id:dome.id,tab:'plants'})}">${picsartIcon('seedling','🌱')}<b class="grow1" data-user-text>${esc(dome.name)}</b><span class="muted small">${domeCounts(dome)}</span><span aria-hidden="true">›</span></button>`);
  if (add&&!links.length) links.push(`<button class="dome-attachment muted" data-add-cutting-dome onclick="${invCall('editDome',null,e.id)}">＋ Stecklingsdome anhängen</button>`);
  return links.length?`<div class="dome-attachments">${links.join('')}</div>`:'';
}

function domeMoveAction(e, plantId) {
  const plants = plantId ? [get(plantId)].filter(Boolean) : plantsIn(e.id), cutting = isCuttingDome(e);
  const actions = [];
  if (cutting && plants.some(p=>domeClone(p))) actions.push(domeAction('Bewurzelt · aus dem Dome','rootedCutting','phase',
    invCall('editDomeSelection',e.id,'move',plantId),'primary dome-wide'));
  if (!cutting || plants.some(p=>!domeClone(p))) actions.push(domeAction('Ins Anzuchtzelt umziehen','tent','phase',
    invCall('editDomeSelection',e.id,cutting?'moveSeed':'move',plantId),'primary dome-wide'));
  if (domeTransferTargets(e).length) actions.push(domeAction('In anderen Dome umziehen','dome','phase',
    invCall('editDomeSelection',e.id,'moveDome',plantId),'dome-wide'));
  return actions.join('');
}

function domeAction(label, icon, color, call, extra='') {
  return `<button class="btn ${extra}" data-color="${color}" onclick="${call}">${picsartIcon(icon)} ${label}</button>`;
}

function vDome(e) {
  const tab = ['plants','log','charts','gallery'].includes(R.tab)?R.tab:'plants';
  const navigation = tabs([['plants','Pflanzen'],['log','Tagebuch'],['charts','Verlauf'],['gallery','Galerie']],tab);
  const title = head(e.name,'envMenu()');
  if (tab==='charts') return title+`<div class="wrap chart-view">${navigation}${chartDashboard(e)}</div>`;
  const logs = logsOfEnv(e.id,true), ps = plantsIn(e.id), cutting = isCuttingDome(e), parent = domeParent(e);
  if (tab==='log') return title+`<div class="wrap">${navigation}${logFilterBar(logs)}${timeline(filterLogs(logs),'env')}</div>`;
  if (tab==='gallery') return title+`<div class="wrap">${navigation}${gallery(photosOf(logs))}</div>`;
  return title+`<div class="wrap dome-view">${navigation}
    ${parent?`<button class="dome-attachment dome-parent" onclick="${invCall('go',{v:'env',id:parent.id,tab:'plants'})}">${picsartIcon('tent','⛺')} <span class="muted">Steht in</span><b class="grow1" data-user-text>${esc(parent.name)}</b><span class="small">${parentLight(parent)}</span></button>`:''}
    <section class="card dome-climate"><div class="tent-info">${climLine(e)}</div>${domePestLine(e)}${domeGuide(e)}${domeQuick(e)}</section>
    ${aiTentTips(e)}
    <div class="dome-actions">
     ${ps.length?domeMoveAction(e):''}
     ${ps.some(p=>!domeClone(p)&&!hasSprouted(p))?domeAction('Keimung erfassen','seedling','phase',invCall('editDomeSelection',e.id,'germinate')):''}
     ${domeAction(cutting?'Stecklinge einsetzen':'Samen einsetzen',cutting?'seedling':'germination','action',invCall('sowDome',e.id))}
     ${domeAction('Weitere Aktionen','note','note','plusMenu()')}
    </div>
    ${dayActionsEnv(e)}
    <h2 class="h2">Pflanzen im Dome</h2>
    <button class="btn block" onclick="${invCall('openTentView',e.id)}">Dome in 3D ansehen</button>
    ${ps.length?`<div class="card dome-list">${ps.map(p=>domePlantRow(p)).join('')}</div>`:`<div class="empty">${cutting?'Noch keine Pflanzen im Dome.':'Noch keine Samen eingesetzt.'}</div>`}
    <div class="know-more">${knowledgeRows(['dome'])}</div>
  </div>`;
}

function parentLight(e) {
  const state = lightAt(e,nowLocal());
  return [esc(e.schedule||''),lightTag(state)].filter(Boolean).join(' · ')+' ›';
}

function domePlantRow(p, selecting=false, selected=false) {
  const inner = `${picsartIcon(curPhase(p).k,'🌱')}<span class="grow1" data-user-text>${esc(p.name)}${p.motherId?'<small class="muted" style="display:block">'+esc(domeLineageLabel(p))+'</small>':''}</span><span class="pill">${domeStatus(p)}</span>`;
  return selecting
    ? `<label class="dome-row"><input type="checkbox" name="plant" value="${esc(p.id)}" ${selected?'checked':''}>${inner}</label>`
    : `<button class="dome-row" onclick="${invCall('go',{v:'plant',id:p.id,tab:'log'})}">${inner}</button>`;
}

function editDome(e, nurseryId) {
  const revision = e?.updated, cutting = !!nurseryId||isCuttingDome(e);
  const label = cutting?'Stecklingsdome':'Anzuchtdome';
  const same = envs().filter(x=>isDomeEnv(x)&&isCuttingDome(x)===cutting).length;
  return formSheet(label+(e?' bearbeiten':cutting?' anhängen':' hinzufügen'),[
    {n:'name',l:'Name',d:same?label+' '+(same+1):label},
    ...(cutting?[{n:'parentEnvId',l:'Anzuchtzelt',t:'select',noEmpty:true,
      o:domeMoveTargets().map(t=>[t.id,t.name]),d:nurseryId}]:[]),
    {n:'notes',l:'Notizen · optional',t:'textarea'}
  ],e,async v=>{
    if (!v.name) {toast('Bitte einen Namen eingeben');return false}
    if (e&&!invCurrent(e.id,revision,'Dieser Dome')) return false;
    if (cutting&&!isNurseryEnv(get(v.parentEnvId))) {
      toast('Bitte ein verfügbares Anzuchtzelt auswählen');return false;
    }
    if (cutting&&e&&e.parentEnvId!==v.parentEnvId&&domeParent(e)&&plantsIn(e.id).length) {
      toast('Bitte die Stecklinge zuerst aus dem Dome nehmen');return false;
    }
    const record = e?{...get(e.id),...v}:{...v,id:uid(),kind:'dome',type:'env',created:new Date().toISOString()};
    if (cutting) record.domeMode='cutting';
    await putFormItems([record]);
    /* Vom Anzuchtzelt aus angehängt: dort bleiben, sonst braucht „Zurück“ zwei Tipps */
    if (e||cutting&&R.v==='env'&&R.id===record.parentEnvId) render();
    else go({v:'env',id:cutting?record.parentEnvId:record.id,tab:'plants'});
  });
}

const nurseryMothers = id => isNurseryEnv(get(id)) ? growingPlants(id).filter(p=>p.isMother) : [];
const motherPlant = id => { const p = get(id); return p?.type === 'plant' ? p : null; };
const motherNameOf = p => motherPlant(p.motherId)?.name || p.motherName || 'Unbekannt';
const domeLineageLabel = p => [p.isMother && 'Mutterpflanze', p.motherId && 'Mutti: '+motherNameOf(p)].filter(Boolean).join(' · ');
const plantLink = id => invCall('go',{v:'plant',id,tab:'log'});

function nurseryMotherSection(env) {
  const mothers = nurseryMothers(env.id);
  return `<section class="card" data-mother-section><h2 class="h2">Mutterpflanzen</h2>
    ${mothers.map(p=>`<button class="dome-attachment" onclick="${plantLink(p.id)}"><b class="grow1" data-user-text>${esc(p.name)}</b><span>${activePlants().filter(child=>child.motherId===p.id).length} aktive Stecklinge</span></button>`).join('')}
    <button class="btn" type="button" onclick="${invCall('editMotherPlant',env.id)}">Mutterpflanze auswählen</button></section>`;
}

function editMotherPlant(envId) {
  const choices = isNurseryEnv(get(envId)) ? growingPlants(envId).filter(p=>!p.isMother) : [];
  if (!choices.length) {toast('Keine weitere Pflanze im Anzuchtzelt verfügbar');return}
  formSheet('Mutterpflanze auswählen', [{n:'plantId',l:'Pflanze im Anzuchtzelt',t:'select',o:choices.map(p=>[p.id,p.name])}],null,async ({plantId})=>{
    const p = motherPlant(plantId);
    if (!isNurseryEnv(get(envId)) || !p || p.envId!==envId || !growingPlants(envId).some(item=>item.id===p.id)) {
      toast('Bitte eine verfügbare Pflanze auswählen');return false;
    }
    await putFormItems([{...p,isMother:true}]);render();
  });
}

function motherLinkAllowed(plantId, motherId) {
  const visited = new Set([plantId]);
  for (let id = motherId; id; id = motherPlant(id)?.motherId) {
    if (visited.has(id)) return false;
    visited.add(id);
  }
  return true;
}

function editCuttingMother(id) {
  const p = motherPlant(id);
  if (!p || !domeClone(p)) return;
  const mothers = activePlants().filter(m=>m.isMother && isNurseryEnv(get(m.envId)) && motherLinkAllowed(id,m.id));
  const options = mothers.map(m=>[m.id,m.name+' · '+get(m.envId).name]);
  if (p.motherId && !mothers.some(m=>m.id===p.motherId)) options.push([p.motherId,motherNameOf(p)]);
  formSheet('Mutterpflanze zuordnen',[{n:'motherId',l:'Herkunft des Stecklings',t:'select',noEmpty:true,o:[['','Ohne Zuordnung'],...options]}],p,async ({motherId})=>{
    const current = motherPlant(id), mother = motherPlant(motherId);
    if (!current || current.updated!==p.updated || !domeClone(current) ||
        (motherId && motherId!==current.motherId && (!mother?.isMother || mother.archived || !isNurseryEnv(get(mother.envId)) || !motherLinkAllowed(id,motherId)))) {
      toast('Pflanze oder Zuordnung hat sich geändert. Bitte neu öffnen');return false;
    }
    await putFormItems([{...current,motherId:motherId||null,motherName:motherId?(mother?.name||motherNameOf(current)):null}]);render();
  });
}

async function stopMotherPlant(id) {
  const p = motherPlant(id);
  if (!p?.isMother || !await confirmDlg('Mutterpflanzen-Status beenden? Die Herkunft ihrer Stecklinge bleibt gespeichert.','Status beenden')) return;
  const current = motherPlant(id);
  if (!current?.isMother || current.updated!==p.updated) {toast('Pflanze wurde geändert. Bitte neu öffnen');return}
  try {await putFormItems([{...current,isMother:false}]);render()} catch (error) {saveErr(error)}
}

function plantLineageSection(p) {
  const children = all('plant').filter(child=>child.motherId===p.id).sort(byName);
  const marker = domeLineageLabel(p), canAssign = domeClone(p);
  if (!marker && !children.length && !canAssign) return '';
  const mother = motherPlant(p.motherId);
  return `<section class="card" data-plant-lineage>
    <h2 class="h2">${p.isMother?'Mutterpflanze':'Herkunft'}</h2>
    ${p.motherId?(mother?`<button class="dome-attachment" onclick="${plantLink(mother.id)}">Mutti: ${esc(mother.name)} ›</button>`:`<p>Mutti: ${esc(motherNameOf(p))}</p>`):''}
    ${canAssign?`<button class="btn" type="button" onclick="${invCall('editCuttingMother',p.id)}">Mutterpflanze zuordnen</button>`:''}
    ${children.length?`<h3 class="h2">Stecklinge (${children.length})</h3>${children.map(child=>`<button class="dome-attachment" onclick="${plantLink(child.id)}"><b class="grow1" data-user-text>${esc(child.name)}</b><span>${esc(child.archived?'Archiv':get(child.envId)?.name||'Ohne Zelt')}</span></button>`).join('')}`:''}
    ${p.isMother?`<button class="btn" type="button" onclick="${invCall('stopMotherPlant',p.id)}">Mutterpflanzen-Status beenden</button>`:''}
    </section>`;
}

function sowDome(id) {
  const opened = get(id);
  if (!isDomeEnv(opened)) return;
  const cutting = isCuttingDome(opened), label = cutting?'Stecklinge':'Samen', mothers = nurseryMothers(domeParent(opened)?.id);
  const sheet = formSheet(label+' einsetzen',[
    ...(cutting && mothers.length ? [{n:'motherId',l:'Mutterpflanze',t:'select',noEmpty:true,o:[['','Ohne Zuordnung'],...mothers.map(p=>[p.id,p.name])]}] : []),
    {n:'strain',l:'Sorte',list:'dome-strains'},
    [{n:'count',l:'Anzahl',t:'number',d:1},{n:'date',l:'Datum',t:'date',d:ymd()}],
    {n:'note',l:'Notiz · optional',t:'textarea'}
  ],null,async v=>{
    const env = get(id), count = Number(v.count);
    if (!isDomeEnv(env)||cutting!==isCuttingDome(env)||cutting&&!domeParent(env)) {toast('Der Dome ist nicht mehr verfügbar oder keinem Anzuchtzelt zugeordnet');return false}
    const mother = v.motherId && nurseryMothers(domeParent(env)?.id).find(p=>p.id===v.motherId);
    if (v.motherId && !mother) {toast('Die Mutterpflanze ist in diesem Anzuchtzelt nicht verfügbar');return false}
    if (mother && v.date < plantStart(mother)) {toast('Das Datum liegt vor dem Start der Mutterpflanze');return false}
    const enteredStrain = mother?.strain || v.strain;
    if (!enteredStrain || !Number.isInteger(count) || count<1 || count>50 || !validHarvestDate(v.date) || v.date>ymd()) {
      toast('Bitte Sorte, 1 bis 50 '+label+' und ein gültiges Datum bis heute eingeben');return false;
    }
    const names = new Set(all('plant').map(p=>p.name.toLocaleLowerCase('de')));
    const created = new Date().toISOString(), cultivar = strainByName(enteredStrain);
    const strain = cultivar?.name || enteredStrain;
    let number = 1;
    const plants = Array.from({length:count},()=>{
      let name;
      do {name=strain+' · '+number++} while(names.has(name.toLocaleLowerCase('de')));
      names.add(name.toLocaleLowerCase('de'));
      return {id:uid(),type:'plant',envId:id,domeOrigin:cutting?'cutting':'seed',name,strain,breeder:mother?.breeder||cultivar?.breeder||'',ptype:cutting?'Steckling / Klon':cultivar?.ptype||'',
        ...(mother?{motherId:mother.id,motherName:mother.name}:{}),archived:false,created,phases:{[cutting?'seedling':'germination']:v.date}};
    });
    const log = {id:uid(),type:'log',envId:id,envName:env.name,plantIds:plants.map(p=>p.id),acts:[cutting?'domeCutting':'domeSow'],
      date:domeEntryTime(v.date),note:[mother?'Mutti: '+mother.name:'',v.note].filter(Boolean).join('\n'),photos:[]};
    const newStrain = cultivar?[]:[{id:uid(),type:'strain',name:strain,created}];
    await putFormItems([...newStrain,...plants,log]);
    render();
  });
  const motherField = $('[name=motherId]',sheet), strainField = $('[name=strain]',sheet);
  if (motherField) motherField.onchange = () => {
    const strain = motherPlant(motherField.value)?.strain;
    strainField.readOnly = !!strain;
    if (strain) strainField.value = strain;
  };
  $('form',sheet).insertAdjacentHTML('beforeend',`<datalist id="dome-strains">${strains().map(s=>`<option value="${esc(s.name)}"></option>`).join('')}</datalist>`);
}

function domeEntryTime(date) {
  return date===ymd()?nowLocal():date+'T12:00';
}

function domeMoveTargets() {
  return envs().filter(isNurseryEnv);
}

function domeTransferTargets(source) {
  return envs().filter(e=>e.id!==source.id && isDomeEnv(e) && (!isCuttingDome(e) || domeParent(e)));
}

function editDomeSelection(id, action, plantId) {
  const e = get(id);
  if (!isDomeEnv(e)) return;
  const transfer = action==='moveDome', move = transfer || action==='move' || action==='moveSeed', cutting = isCuttingDome(e), rooted = cutting && action==='move';
  const allowed = p => transfer || (move ? !cutting || domeClone(p)===rooted : !domeClone(p) && !hasSprouted(p));
  const candidates = plantsIn(id).filter(allowed);
  if (!candidates.length) {toast(move?'Keine Pflanzen für den Umzug vorhanden':'Alle Samen sind bereits als gekeimt erfasst');return}
  const parent = domeParent(e);
  const targets = transfer?domeTransferTargets(e):!move?[]:parent?[parent]:domeMoveTargets();
  if (move&&!targets.length) {toast(transfer?'Kein anderer Dome verfügbar':'Bitte zuerst ein Anzuchtzelt anlegen');return}
  const title = transfer?'In anderen Dome umziehen':rooted?'Bewurzelte Stecklinge':move?'Ins Anzuchtzelt umziehen':'Keimung erfassen';
  const destination = !transfer && targets.length===1
    ? `<div class="card row dome-destination">${picsartIcon('tent','⛺')}<div><div class="muted small">Ziel</div><b data-user-text>${esc(targets[0].name)}</b></div></div>`
    : `<label class="field"><span>${transfer?'Ziel-Dome':'Anzuchtzelt'}</span><select name="to"><option value="">Ziel wählen …</option>${targets.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>`;
  const overlay = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>${title}</b><button class="btn primary" data-s>${rooted?'Bestätigen':move?'Umziehen':'Sichern'}</button></div>
    <div class="sbody"><div class="in dome-selection">
    ${move?destination:''}
    <label class="field"><span>${rooted?'Bewurzelt am':move?'Umgezogen am':'Keimdatum'}</span><input type="date" name="date" value="${ymd()}" max="${ymd()}"></label>
    <div class="lbl">${rooted?'Bewurzelte Stecklinge auswählen':'Pflanzen auswählen'}</div>
    <div class="card dome-list">${candidates.map(p=>domePlantRow(p,true,p.id===plantId)).join('')}</div>
    <div class="muted small" data-dome-count aria-live="polite"></div>
    ${rooted?'<p class="muted small">Beim Bestätigen werden die ausgewählten Stecklinge als bewurzelt erfasst und aus dem Dome genommen.</p>':move?'<p class="muted small">Fotos, Tagebuch und Phase bleiben bei der Pflanze.</p>':''}</div></div>`);
  const chosen = () => $$('[name=plant]:checked',overlay).map(input=>input.value);
  const count = () => {
    const n = chosen().length;
    $('[data-dome-count]',overlay).textContent=n+(n===1?' Pflanze ausgewählt':' Pflanzen ausgewählt');
  };
  overlay.addEventListener('change',count);
  count();
  $('[data-s]',overlay).onclick=saveAction(overlay,async()=>{
    const source = get(id), selected = chosen().map(get);
    if (!selected.length) {toast('Bitte mindestens eine Pflanze auswählen');return}
    if (!isDomeEnv(source) || cutting!==isCuttingDome(source) || selected.some(p=>!p||p.archived||p.envId!==id||
        !allowed(p)||!move&&p.phases?.seedling)) {
      toast('Die Pflanzenauswahl hat sich geändert. Bitte neu öffnen');return;
    }
    const plantIds = selected.map(p=>p.id), date = $('[name=date]',overlay).value;
    if (!validHarvestDate(date)||date>ymd()||selected.some(p=>date<plantStart(p))) {
      toast('Das Datum muss zwischen dem Einsetzen und heute liegen');return;
    }
    let records, log;
    if (move) {
      const to = !transfer && targets.length===1?targets[0].id:$('[name=to]',overlay).value;
      const valid = transfer ? domeTransferTargets(source).some(t=>t.id===to) : isNurseryEnv(get(to)) && (!parent || domeParent(source)?.id===to);
      if (!valid) {toast('Bitte ein verfügbares Ziel wählen');return}
      log = {...plantMoveLog(selected[0],to,domeEntryTime(date)),plantIds};
      if (rooted) log.acts.push('domeRooted');
      records = selected.map(p=>({...p,envId:to,...(transfer?{domeOrigin:domeClone(p)?'cutting':'seed'}:{})}));
    } else {
      log = {id:uid(),type:'log',envId:id,envName:source.name,plantIds,acts:['phase'],phase:'seedling',date:domeEntryTime(date),photos:[]};
      records = selected.map(p=>({...p,phases:{...p.phases,seedling:date}}));
    }
    await putFormItems([...records,log]);
    closeOverlay(overlay);
    render();
    toast(transfer?'In den anderen Dome umgezogen':rooted?'Bewurzelt und aus dem Dome genommen':move?'Ins Anzuchtzelt umgezogen':'Keimung erfasst');
  });
}
