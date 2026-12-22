const isDomeEnv = (env) => env?.kind === 'dome';
const DOME_ACTIONS = {
  domeSow: {k:'domeSow', l:'Samen eingesetzt', i:'🫘', icon:'germination'},
  domeMoisten: {k:'domeMoisten', l:'Befeuchtet', i:'💧', icon:'water'},
  domeAir: {k:'domeAir', l:'Gelüftet', i:'🌬️', icon:'circ'}
};
const domeKeimling = p => curPhase(p).k === 'seedling';
const compatibleWithDome = p => ['germination','seedling'].includes(curPhase(p).k);

function environmentCount(es = envs()) {
  const domes = es.filter(isDomeEnv).length, tents = es.length-domes;
  return tents+(tents===1?' Zelt':' Zelte')+(domes?' · '+domes+(domes===1?' Anzuchtdome':' Anzuchtdomes'):'');
}

function domeStatus(p) {
  return ({germination:'Samen gesetzt',seedling:'Gekeimt'})[curPhase(p).k] || curPhase(p).l;
}

function domeCounts(ps) {
  return ps.length+' Samen gesetzt'+' · '+ps.filter(domeKeimling).length+' gekeimt';
}

function domeClimate(e) {
  const log = lastClimate(e);
  if (!log) return '<div class="muted small">Noch keine Klimamessung</div>';
  const reading = (label,value,unit) => '<div><span class="muted small">'+label+'</span><b>'+ (value==null?'—':fmtN(value)+' '+unit) +'</b></div>';
  return `<div class="dome-metrics">${reading('Temperatur',log.env.temp,'°C')}${reading('Luftfeuchte',log.env.rh,'%')}</div><div class="muted small">Letzte Messung · ${esc(ago(log.date))}</div>`;
}

function domeCard(e) {
  return `<div class="ecard dome-card" data-dome-card="${esc(e.id)}"><button class="ehead" onclick="${invCall('go',{v:'env',id:e.id,tab:'plants'})}">${picsartIcon('germination','🫘')}<div class="grow1"><div class="ename" data-user-text>${esc(e.name)}</div><div class="muted small">${domeCounts(plantsIn(e.id))}</div></div><span class="muted">›</span></button>${domeClimate(e)}</div>`;
}

function domeAction(label, icon, color, call, extra='') {
  return `<button class="btn ${extra}" data-color="${color}" onclick="${call}">${picsartIcon(icon)} ${label}</button>`;
}

function vDome(e) {
  const tab = ['plants','log','charts','gallery'].includes(R.tab)?R.tab:'plants';
  const navigation = tabs([['plants','Pflanzen'],['log','Tagebuch'],['charts','Verlauf'],['gallery','Galerie']],tab);
  const title = head(e.name,'envMenu()');
  if (tab==='charts') return title+`<div class="wrap chart-view">${navigation}${chartDashboard(e)}</div>`;
  const logs = logsOfEnv(e.id,true), ps = plantsIn(e.id);
  if (tab==='log') return title+`<div class="wrap">${navigation}${logFilterBar(logs)}${timeline(filterLogs(logs),'env')}</div>`;
  if (tab==='gallery') return title+`<div class="wrap">${navigation}${gallery(photosOf(logs))}</div>`;
  return title+`<div class="wrap dome-view">${navigation}
    <section class="card dome-climate">${domeClimate(e)}</section>
    <div class="dome-actions">
     ${domeAction('Keimung erfassen','seedling','phase',invCall('editDomeSelection',e.id,'germinate'))}
     ${domeAction('Klima','climate','climate',invCall('quickClimate',e.id))}
     ${domeAction('Ins Anzuchtzelt umziehen','tent','phase',invCall('editDomeSelection',e.id,'move'),'primary dome-wide')}
     ${domeAction('Samen einsetzen','germination','action',invCall('sowDome',e.id))}
     ${domeAction('Weitere Aktionen','note','note',invCall('domeMenu',e.id))}
    </div>
    <h2 class="h2">Pflanzen im Dome</h2>
    ${ps.length?`<div class="card dome-list">${ps.map(p=>domePlantRow(p)).join('')}</div>`:'<div class="empty">Noch keine Samen eingesetzt.</div>'}
  </div>`;
}

function domePlantRow(p, selecting=false, selected=false) {
  const inner = `${picsartIcon(curPhase(p).k,'🌱')}<span class="grow1" data-user-text>${esc(p.name)}</span><span class="pill">${domeStatus(p)}</span>`;
  return selecting
    ? `<label class="dome-row"><input type="checkbox" name="plant" value="${esc(p.id)}" ${selected?'checked':''}>${inner}</label>`
    : `<button class="dome-row" onclick="${invCall('go',{v:'plant',id:p.id,tab:'log'})}">${inner}</button>`;
}

function editDome(e) {
  const revision = e?.updated;
  return formSheet(e?'Anzuchtdome bearbeiten':'Anzuchtdome hinzufügen',[
    {n:'name',l:'Name',d:'Anzuchtdome'},{n:'notes',l:'Notizen · optional',t:'textarea'}
  ],e,async v=>{
    if (!v.name) {toast('Bitte einen Namen eingeben');return false}
    if (e&&!invCurrent(e.id,revision,'Dieser Anzuchtdome')) return false;
    const record = e?{...get(e.id),...v}:{...v,id:uid(),kind:'dome',type:'env',created:new Date().toISOString()};
    await putFormItems([record]);
    if (e) render();
    else go({v:'env',id:record.id,tab:'plants'});
  });
}

function sowDome(id) {
  if (!isDomeEnv(get(id))) return;
  const sheet = formSheet('Samen einsetzen',[
    {n:'strain',l:'Sorte',list:'dome-strains'},
    [{n:'count',l:'Anzahl',t:'number',d:1},{n:'date',l:'Datum',t:'date',d:ymd()}],
    {n:'note',l:'Notiz · optional',t:'textarea'}
  ],null,async v=>{
    const env = get(id), count = Number(v.count);
    if (!isDomeEnv(env)) {toast('Der Anzuchtdome ist nicht mehr verfügbar');return false}
    if (!v.strain || !Number.isInteger(count) || count<1 || count>50 || !validHarvestDate(v.date) || v.date>ymd()) {
      toast('Bitte Sorte, 1 bis 50 Samen und ein gültiges Datum bis heute eingeben');return false;
    }
    const names = new Set(all('plant').map(p=>p.name.toLocaleLowerCase('de')));
    const created = new Date().toISOString(), cultivar = strainByName(v.strain);
    const strain = cultivar?.name || v.strain;
    let number = 1;
    const plants = Array.from({length:count},()=>{
      let name;
      do {name=strain+' · '+number++} while(names.has(name.toLocaleLowerCase('de')));
      names.add(name.toLocaleLowerCase('de'));
      return {id:uid(),type:'plant',envId:id,name,strain,breeder:cultivar?.breeder||'',ptype:cultivar?.ptype||'',
        archived:false,created,phases:{germination:v.date}};
    });
    const log = {id:uid(),type:'log',envId:id,envName:env.name,plantIds:plants.map(p=>p.id),acts:['domeSow'],
      date:domeEntryTime(v.date),note:v.note,photos:[]};
    const newStrain = cultivar?[]:[{id:uid(),type:'strain',name:strain,created}];
    await putFormItems([...newStrain,...plants,log]);
    render();
  });
  $('form',sheet).insertAdjacentHTML('beforeend',`<datalist id="dome-strains">${strains().map(s=>`<option value="${esc(s.name)}"></option>`).join('')}</datalist>`);
}

function domeEntryTime(date) {
  return date===ymd()?nowLocal():date+'T12:00';
}

function domeMoveTargets() {
  return envs().filter(isNurseryEnv);
}

function editDomeSelection(id, action, plantId) {
  const e = get(id);
  if (!isDomeEnv(e)) return;
  const move = action==='move';
  const candidates = plantsIn(id).filter(p=>move?compatibleWithDome(p):curPhase(p).k==='germination');
  if (!candidates.length) {toast(move?'Keine Pflanzen für den Umzug vorhanden':'Alle Samen sind bereits als gekeimt erfasst');return}
  const targets = move?domeMoveTargets():[];
  if (move&&!targets.length) {toast('Bitte zuerst ein Anzuchtzelt anlegen');return}
  const title = move?'Ins Anzuchtzelt umziehen':'Keimung erfassen';
  const destination = targets.length===1
    ? `<div class="card row dome-destination">${picsartIcon('tent','⛺')}<div><div class="muted small">Ziel</div><b data-user-text>${esc(targets[0].name)}</b></div></div>`
    : `<label class="field"><span>Anzuchtzelt</span><select name="to"><option value="">Ziel wählen …</option>${targets.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>`;
  const overlay = openOverlay(`<div class="shead"><button class="btn" data-x>Abbrechen</button><b>${title}</b><button class="btn primary" data-s>${move?'Umziehen':'Sichern'}</button></div>
    <div class="sbody"><div class="in dome-selection">
    ${move?destination:`<label class="field"><span>Keimdatum</span><input type="date" name="date" value="${ymd()}" max="${ymd()}"></label>`}
    <div class="lbl">Pflanzen auswählen</div>
    <div class="card dome-list">${candidates.map(p=>domePlantRow(p,true,p.id===plantId)).join('')}</div>
    <div class="muted small" data-dome-count aria-live="polite"></div>
    ${move?'<p class="muted small">Fotos, Tagebuch und Phase bleiben bei der Pflanze.</p>':''}</div></div>`);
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
    if (!isDomeEnv(source) || selected.some(p=>!p||p.archived||p.envId!==id||
        !(move?compatibleWithDome(p):curPhase(p).k==='germination'&&!p.phases?.seedling))) {
      toast('Die Pflanzenauswahl hat sich geändert. Bitte neu öffnen');return;
    }
    const plantIds = selected.map(p=>p.id);
    let records, log;
    if (move) {
      const to = targets.length===1?targets[0].id:$('[name=to]',overlay).value;
      if (!isNurseryEnv(get(to))) {toast('Bitte ein verfügbares Anzuchtzelt als Ziel auswählen');return}
      log = {...plantMoveLog(selected[0],to),plantIds};
      records = selected.map(p=>({...p,envId:to}));
    } else {
      const date = $('[name=date]',overlay).value;
      if (!validHarvestDate(date)||date>ymd()||selected.some(p=>date<plantStart(p))) {
        toast('Das Keimdatum muss zwischen dem Einsetzen und heute liegen');return;
      }
      log = {id:uid(),type:'log',envId:id,envName:source.name,plantIds,acts:['phase'],phase:'seedling',date:domeEntryTime(date),photos:[]};
      records = selected.map(p=>({...p,phases:{...p.phases,seedling:date}}));
    }
    await putFormItems([...records,log]);
    closeOverlay(overlay);
    render();
    toast(move?'Ins Anzuchtzelt umgezogen':'Keimung erfasst');
  });
}

async function domeMenu(id, plantId) {
  const action = await sheetMenu([['domeMoisten','💧 Befeuchten'],['domeAir','🌬️ Lüften'],['photo','📷 Foto'],['note','📝 Notiz']]);
  if (!action || !isDomeEnv(get(id))) return;
  editLog({envId:id,...(plantId?{plantIds:[plantId]}:{}),acts:action==='note'?[]:[action],focusNote:action==='note'});
}
