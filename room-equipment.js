const ROOM_EQUIPMENT_TYPES = new Map([
  ['airPurifier', 'Raumluftfilter'],
  ['electricPump', 'Elektrische Wasserpumpe'],
  ['meter', 'Messgeräte'],
  ['phEcMeter', 'pH-/EC-Messgerät'],
  ['waterTank', 'Wassertank']
]);

function roomEquipment(archived = false) {
  return all('roomEquipment').filter(device => !!device.archived === archived).sort(byName);
}

function roomEquipmentRow(device, latestService) {
  const {i, l} = EQ[device.category] || EQ.other;
  const icon = {light: 'growLight', other: 'tools'}[device.category] || device.category;
  const details = [ROOM_EQUIPMENT_TYPES.get(device.category) || l, device.model, device.location].filter(Boolean).join(' · ');
  return `<button class="eqrow" type="button" data-room-equipment="${esc(device.id)}" onclick="${invCall('editRoomEquipment', device.id)}">
    <span class="ei">${picsartIcon(icon, i)}</span>
    <span class="grow1" data-user-text>
      <b>${esc(device.name)}</b>
      <span class="small muted">${esc(details)}</span>
      ${device.note ? `<span class="small">${esc(device.note)}</span>` : ''}
      ${latestService ? `<span class="small muted">${esc(latestService.title)} · ${esc(fmtDay(latestService.date.slice(0,10)))}</span>` : ''}
    </span>
    <span aria-hidden="true" class="muted">›</span>
  </button>`;
}

function vRoomEquipment() {
  const archived = !!R.roomEquipmentArchive;
  const devices = roomEquipment(archived);
  const latestServices = new Map();
  for (const log of roomLogEntries()) {
    const deviceId = log.equipmentService?.deviceId;
    if (deviceId && log.date && !log.cancelled && !latestServices.has(deviceId)) latestServices.set(deviceId, log);
  }
  return head('Growraum-Ausrüstung') + `<div class="wrap room-equipment">
    ${roomTodoTabs('equipment')}
    <div class="chips">
      <button class="btn primary" type="button" onclick="editRoomEquipment()">+ Gerät hinzufügen</button>
      ${roomServiceButtons()}
      ${archived || roomEquipment(true).length ? `<button class="btn" type="button" data-room-equipment-archive onclick="R.roomEquipmentArchive=!R.roomEquipmentArchive;render()">
        ${archived ? 'Aktive Geräte' : 'Archivierte Geräte'}
      </button>` : ''}
    </div>
    ${devices.length ? `<div class="card">${devices.map(device=>roomEquipmentRow(device,latestServices.get(device.id))).join('')}</div>` :
      `<p class="empty">${archived ? 'Keine archivierten Geräte.' : 'Noch keine Geräte im Growraum eingetragen.'}</p>`}
    ${devices.some(device => device.category === 'meter') ? `<div class="know-more">${knowledgeRows(['messgeraete'])}</div>` : ''}
  </div>`;
}

function editRoomEquipment(id) {
  const old = id ? get(id) : null;
  if (id && old?.type !== 'roomEquipment') return;
  const revision = old?.updated;
  const dialog = formSheet(old ? 'Gerät bearbeiten' : 'Growraum-Gerät hinzufügen', [
    {n: 'name', l: 'Bezeichnung', ph: 'z. B. Entfeuchter'},
    {n: 'category', l: 'Geräteart', t: 'select', noEmpty: true, o: [...ROOM_EQUIPMENT_TYPES, ...EQUIP.map(([key, , label]) => [key, label])]},
    {n: 'model', l: 'Hersteller und Modell · optional'},
    {n: 'location', l: 'Standort im Raum · optional'},
    {n: 'note', l: 'Notizen · optional', t: 'textarea'}
  ], old || {category: 'other'}, async values => {
    if (!invCurrent(id, revision, 'Dieses Gerät')) return false;
    if (!values.name || !(ROOM_EQUIPMENT_TYPES.has(values.category) || Object.hasOwn(EQ, values.category))) {
      toast('Bitte Bezeichnung und Geräteart eingeben');
      return false;
    }
    const record = old || {id: uid(), type: 'roomEquipment', created: new Date().toISOString()};
    await putFormItems([{...record, ...values}]);
    if (!old) R.roomEquipmentArchive = false;
    render();
    toast('Growraum-Gerät gespeichert');
  });
  if (old) {
    const archive = document.createElement('button');
    archive.type = 'button';
    archive.className = 'btn block';
    archive.textContent = old.archived ? 'Gerät wiederherstellen' : 'Gerät archivieren';
    $('form', dialog).appendChild(archive);
    archive.onclick = saveAction(dialog, async () => {
      if (!invCurrent(id, revision, 'Dieses Gerät')) return;
      await putFormItems([{...get(id), archived: !old.archived}]);
      closeOverlay(dialog);
      render();
    });
  }
}
