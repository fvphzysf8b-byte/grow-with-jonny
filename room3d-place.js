/* The 3D arrangement is a draft of the existing room plan. Coordinates are in cm. */
function roomPlacedEquipment(plan) {
  return (plan.equipment || []).flatMap(item => {
    const device = get(item.device);
    return device?.type === 'roomEquipment' ? [{...item, name: device.name, kind: device.category}] : [];
  });
}

function roomPlacementItems(plan) {
  return [
    ...plan.tents.flatMap(item => {
      const env = get(item.env), size = env && tentSpace(env);
      return size ? [{key: 'tent:' + item.env, name: env.name, kind: 'tent', item,
        W: size.width, D: size.depth, height: Math.min(size.height, plan.size.h - 5)}] : [];
    }),
    ...roomPlacedEquipment(plan).map(item => ({key: 'device:' + item.device, name: item.name, kind: 'device',
      item: plan.equipment.find(device => device.device === item.device), height: (item.y || 0) + item.h})),
    ...plan.shafts.map(item => ({key:'shaft:' + item.key, kind:'shaft', name:item.name, item, height:item.y})),
    {key:'door', kind:'door', name:plan.door.gap ? 'Vorhang' : 'Tür', item:plan.door, height:35},
  ];
}

function roomPlacementClamp(plan, {item, kind, W, D}) {
  const {w, d, h} = plan.size, {clamp} = PotModel;
  if (kind === 'device') {
    item.w = clamp(item.w, 5, w);
    item.d = clamp(item.d, 5, d);
    item.h = clamp(item.h, 5, h - 5);
    item.y = clamp(item.y || 0, 0, h - item.h);
  }
  const limits = kind === 'tent' ? AirRoom.foot({...item, W, D}) : kind === 'device' ? AirRoom.deviceFoot(item) :
    {w: kind === 'door' ? item.w : 20, d: 0};
  const x = Math.max(0, (w - limits.w) / 2), z = Math.max(0, (d - limits.d) / 2);
  item.x = clamp(item.x, -x, x);
  if (kind === 'shaft') item.y = clamp(item.y, 10, h - 10);
  if (kind === 'tent' || kind === 'device') item.z = clamp(item.z, -z, z);
}

function roomPlacementBegin(plan) {
  if (AirScene.view?.walking) AirScene.view.enter(false);
  R.roomSceneOpen = true;
  R.roomPlacement = {plan: structuredClone(plan), revision: plan.updated, key: '', base: roomPage.base};
  render();
}

function roomPlacementHTML(plan) {
  const draft = R.roomPlacement;
  if (!draft) return '<button class="btn" type="button" data-room-arrange>Anordnen</button>';
  const items = roomPlacementItems(plan), selection = items.find(row => row.key === draft.key) || items[0];
  const {kind, item} = selection, {w, d} = plan.size;
  const device = kind === 'device', fan = device && get(item.device)?.category === 'circ';
  const floor = device || kind === 'tent', angle = fan || kind === 'tent';
  const field = (key, label, value, min, max) => `<label class="field"><span>${label}</span><input type="number" inputmode="decimal" data-room-position="${key}" value="${Math.round(value)}" min="${min}" max="${max}"></label>`;
  const available = roomEquipment().filter(entry => !(plan.equipment || []).some(placed => placed.device === entry.id));
  return `<div class="card room-arrange" data-room-arrange-panel>
    <div class="room-arrange-top"><label class="field"><span>Objekt auswählen</span><select data-room-object>${items.map(row => `<option value="${esc(row.key)}" ${row.key === selection.key ? 'selected' : ''}>${esc(row.name)}</option>`).join('')}</select></label>
    ${available.length ? `<label class="field"><span>Gerät platzieren</span><select data-room-add-device><option value="">Aus der Ausrüstung wählen …</option>${available.map(entry => `<option value="${esc(entry.id)}">${esc(entry.name)}</option>`).join('')}</select></label>` : ''}</div>
    <div class="room-arrange-fields">
      ${field('x','Ab linker Wand (cm)',item.x+w/2,0,w)}
      ${floor ? field('z','Ab Eingang (cm)',d/2-item.z,0,d) : ''}
      ${kind === 'shaft' ? field('y','Höhe (cm)',item.y,10,plan.size.h-10) : ''}
      ${device ? field('y','Unterkante über Boden (cm)',item.y || 0,0,plan.size.h-item.h)+field('w','Breite (cm)',item.w,5,w)+field('d','Tiefe (cm)',item.d,5,d)+field('h','Höhe (cm)',item.h,5,plan.size.h-5) : ''}
      ${fan ? field('flow','Luftmenge (m³/h)',item.flow || 0,0,5000) : ''}
      ${angle ? `<label class="field"><span>${fan ? 'Bläst' : 'Eingang zeigt'}</span><select data-room-position="turn">${ROOM_TURNS.map(([turn,name])=>`<option value="${turn}" ${turn === (item.turn || 0) ? 'selected' : ''}>${name}</option>`).join('')}</select></label>` : ''}
    </div>
    <div class="room-arrange-reading small" data-room-position-reading></div>
    <p class="small muted">Markierung im 3D-Bild ziehen oder Position in Zentimetern eingeben. Die Simulation rechnet nach dem Loslassen neu.</p>
    ${fan ? '<p class="small muted">Mit eingetragener Luftmenge beeinflusst der Ventilator den Luftstrom. Die Ausblasöffnung wird aus der Gerätebreite geschätzt.</p>' : ''}
    <div class="room-arrange-actions">${device ? '<button class="btn" data-room-remove-device>Vom Plan nehmen</button>' : ''}<button class="btn" data-room-cancel-position>Verwerfen</button><button class="btn primary" data-room-save-position>Sichern</button></div>
  </div>`;
}

function roomPlacementBind(plan) {
  const draft = R.roomPlacement;
  if (!draft) { roomBox('arrange').onclick = () => roomPlacementBegin(plan); return; }
  const items = roomPlacementItems(plan), panel = roomBox('arrange-panel');
  const current = items.find(row => row.key === draft.key) || items[0];
  draft.key = current.key;
  roomPlacementReading();
  const choose = row => { draft.key = row.key; roomBox('object').value = row.key; };
  const hints = roomBox('arrange-pins');
  for (const row of items) {
    const marker = document.createElement('button');
    marker.className = 'room-arrange-pin'; marker.type = 'button'; marker.textContent = row.name;
    marker.dataset.roomMarker = row.key; marker.setAttribute('aria-pressed', row.key === current.key);
    hints.append(marker);
    let drag;
    const point = event => {
      const wall = row.kind === 'shaft' || row.kind === 'door';
      return AirScene.planePoint(event.clientX, event.clientY, wall, wall ? plan.size.d / 2 : row.height);
    };
    marker.onpointerdown = event => {
      if (event.button !== 0) return;
      const start = point(event); if (!start) return;
      drag = {start, x:row.item.x, y:row.item.y, z:row.item.z, moved:false};
      marker.setPointerCapture(event.pointerId); choose(row);
    };
    marker.onpointermove = event => {
      if (!drag) return;
      const at = point(event); if (!at) return;
      const delta = at.clone().sub(drag.start);
      if (!drag.moved && delta.length() < 3) return;
      drag.moved = true;
      row.item.x = Math.round(drag.x + delta.x);
      if (row.kind === 'shaft') row.item.y = Math.round(drag.y + delta.y);
      if (row.kind === 'tent' || row.kind === 'device') row.item.z = Math.round(drag.z + delta.z);
      roomPlacementClamp(plan, row);
      AirScene.previewPlacement(row.key, row.item);
      roomPlacementPins();
    };
    marker.onpointerup = () => { if (!drag) return; drag = null; render(); };
    marker.onpointercancel = () => {
      if (!drag) return;
      row.item.x = drag.x;
      if (row.kind === 'shaft') row.item.y = drag.y;
      if (row.kind === 'tent' || row.kind === 'device') row.item.z = drag.z;
      drag = null; render();
    };
    marker.onclick = () => { choose(row); render(); };
  }
  roomBox('object').onchange = event => { draft.key = event.target.value; render(); roomBox('object').focus(); };
  for (const input of $$('[data-room-position]', panel)) input.onchange = () => {
    if (!input.value || !input.checkValidity()) { render(); return; }
    const key = input.dataset.roomPosition, value = Number(input.value);
    current.item[key] = key === 'x' ? value-plan.size.w/2 : key === 'z' ? plan.size.d/2-value : value;
    roomPlacementClamp(plan, current); render();
    $(`[data-room-position="${key}"]`)?.focus({preventScroll:true});
  };
  if (roomBox('add-device')) roomBox('add-device').onchange = event => {
    const device = roomEquipment().find(row => row.id === event.target.value); if (!device) return;
    (plan.equipment ||= []).push({device:device.id, x:0, z:0, w:40, d:35, h:55});
    draft.key = 'device:' + device.id; render();
  };
  if (roomBox('remove-device')) roomBox('remove-device').onclick = () => {
    plan.equipment = plan.equipment.filter(item => item.device !== current.item.device); draft.key = ''; render();
  };
  roomBox('cancel-position').onclick = roomBox('stage-cancel').onclick = () => { delete R.roomPlacement; render(); };
  roomBox('save-position').onclick = roomBox('stage-save').onclick = saveAction(panel, async () => {
    if (!invCurrent(ROOM_PLAN, draft.revision, 'Der Raumplan')) return;
    await putFormItems([plan]); delete R.roomPlacement; render(); toast('Raumpositionen gespeichert');
  });
}

function roomPlacementPins() {
  const draft = R.roomPlacement, box = roomBox('arrange-pins'); if (!draft || !box || !AirScene.ready) return;
  const plan = draft.plan;
  for (const row of roomPlacementItems(plan)) {
    const marker = [...box.children].find(button => button.dataset.roomMarker === row.key);
    if (!marker) continue;
    const [x,y,seen] = AirScene.project([row.item.x, row.kind === 'shaft' ? row.item.y : row.height, row.item.z ?? plan.size.d/2]);
    marker.hidden = !seen;
    marker.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%)`;
    marker.setAttribute('aria-pressed', row.key === draft.key);
  }
}

/* Nearby air cell. A tent is sampled at its intake, never inside its occupied cells. */
function roomPlacementReading() {
  const box = roomBox('position-reading'), draft = R.roomPlacement;
  if (!box || !draft) return;
  const row = roomPlacementItems(draft.plan).find(item => item.key === draft.key);
  const {picture, data} = roomPage;
  if (!picture || !row) {
    box.textContent = data.missing.length ? 'Für lokale Modellwerte fehlen noch Klimadaten.' : 'Lokale Werte werden berechnet …';
    return;
  }
  const {W, D, H} = data.box, {nx, ny, nz, solid, value} = picture;
  const {item, kind} = row;
  let at = {x:item.x, y:kind === 'device' ? (item.y || 0) + item.h * .68 : row.height, z:item.z ?? D/2};
  if (kind === 'tent') {
    const tent = data.list.find(item => item.key === row.item.env);
    const setup = tent && airSetup(tent.env);
    if (setup) at = AirRoom.ports(data.box, tent, setup).intakes[0] || at;
  }
  const ix = Math.floor((at.x / W + .5) * nx), iy = Math.floor(at.y / H * ny), iz = Math.floor((at.z / D + .5) * nz);
  let nearest = -1, distance = Infinity;
  for (let k = Math.max(0, iz-4); k < Math.min(nz, iz+5); k++)
    for (let j = Math.max(0, iy-4); j < Math.min(ny, iy+5); j++)
      for (let i = Math.max(0, ix-4); i < Math.min(nx, ix+5); i++) {
        const cell = i + nx * (j + ny*k);
        if (solid?.[cell]) continue;
        const d = ((i+.5)/nx*W-W/2-at.x)**2 + ((j+.5)/ny*H-at.y)**2 + ((k+.5)/nz*D-D/2-at.z)**2;
        if (d < distance) { nearest = cell; distance = d; }
      }
  const i = nearest * 3;
  box.textContent = nearest < 0 ? 'Hier liegt keine freie Luftzelle im Schnittmodell.' :
    `Luft ${kind === 'tent' ? 'am Zelteinlass' : 'am Objekt'} · ${fmtN(value[i],1)} °C · ${fmtN(value[i+1],0)} % rF · ${fmtN(value[i+2],2)} m/s`;
}
