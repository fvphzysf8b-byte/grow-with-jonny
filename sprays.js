/* Products with one amount per pest, such as Spruzit: choosing the pest fills in the amount.
   Data: SPRAY_LABELS in pest-data.js. Sources and own assumptions: docs/kombinationen.md.
   The amount stays editable, and nothing is saved before "Sichern". */

const pestLabel = key => PEST_INFO[key]?.l || MORE_PESTS[key] || '';
const sprayLabel = name => SPRAY_LABELS.find(label => label.match.test(name || '')) || null;
const isReadyMix = (label, name) => label.ready.test(name);
const labelDose = (label, pest) => {
  const found = label?.doses.find(([key]) => key === pest);
  return found ? {amount: found[1], repeat: found[2], except: found[3] || ''} : null;
};

/* A product without a fixed amount needs a pest first, so a reminder opens the form instead of booking at once. */
const needsSprayTarget = product => {
  const label = product?.dose == null && sprayLabel(product?.name);
  return !!label && !isReadyMix(label, product.name);
};

/* Labels stand among the products without being saved. Editing one saves it under the same ID, so reminders keep it.
   A product the user has added for the same label replaces it in the lists. */
const builtInSpray = id => {
  const label = SPRAY_LABELS.find(({key}) => id === 'spray-' + key);
  return label ? {id, type: 'pestp', name: label.name, dose: null, unit: label.unit, method: 'Sprühen'} : null;
};
const isBuiltInSpray = id => !!builtInSpray(id);
const pestProduct = id => get(id) || builtInSpray(id);
const pestProducts = () => [...all('pestp'), ...SPRAY_LABELS.filter(label => !all('pestp').some(product => label.match.test(product.name))).map(({key}) => builtInSpray('spray-' + key))].sort(byName);

const readyMixHTML = '<p class="small" data-ready-mix><b>Fertigmischung:</b> unverdünnt sprühen und die Angaben auf der Flasche beachten.</p>';

/* ---------- Product form ---------- */

function sprayTableHTML(name) {
  const label = sprayLabel(name);
  if (!label) return '';
  if (isReadyMix(label, name)) return readyMixHTML;
  return `<p class="muted small">Die Menge oben frei lassen. Beim Eintragen wählst du den Schädling, dann kommt sie vom Etikett:</p>
    <ul class="spray-doses small">${label.doses.map(([key, amount]) => `<li><span>${pestLabel(key)}</span><b>${amount} ${label.unit}</b></li>`).join('')}</ul>`;
}

function bindSprayTable(sheet) {
  const name = $('[name=name]', sheet), draw = () => { $('[data-spray-table]', sheet).innerHTML = sprayTableHTML(name.value); };
  name.addEventListener('input', draw);
  draw();
}

/* ---------- Entry form ---------- */

/* The most certain finding in the tent that the label covers. */
const sprayTargetFor = (env, label) => openFindings(env).map(({pest}) => pest).find(pest => labelDose(label, pest)) || '';

function sprayInfoHTML(env, label, target, date) {
  const dose = labelDose(label, target);
  const missing = openFindings(env).filter(({pest, sure}) => sure && !labelDose(label, pest)).map(({pest}) => pestLabel(pest));
  const week = flowerWeekOn(env, date), bloom = 'Nicht in die Blüten sprühen.';
  return `${dose ? `<p class="small" data-spray-dose><b>${[1, 2, 5].map(litres => `${litres} L Wasser: ${dose.amount * litres} ml`).join('<br>')}</b></p>
      <p class="small">Nach ${dose.repeat} Tagen kontrollieren und nur bei Befall wiederholen. ${dose.except}</p>` : ''}
    ${missing.length ? `<p class="small" data-spray-missing>Gegen ${missing.join(' und ')} nennt das Etikett keine Menge.</p>` : ''}
    ${week ? `<p class="small" data-spray-legal>${label.legal} ${week < NO_SPRAY_WEEK ? bloom : ''}</p>` : ''}
    <details><summary>So anwenden</summary><ul class="small">${[...label.steps, ...(week ? [] : [`${label.legal} ${bloom}`])].map(step => `<li>${step}</li>`).join('')}</ul>
      <p class="small">Quelle: <a href="${label.source[1]}" target="_blank" rel="noopener">${label.source[0]}</a></p></details>`;
}

/* envId and date: functions, because both can change in the form. saved: target of an existing entry.
   Returns draw (after the product or the tent has changed), reset (before another product is loaded) and target (for saving). */
function bindSpray(sheet, {envId, date, saved, fresh, touch}) {
  const control = name => $(`[name=${name}]`, sheet), box = $('[data-spray]', sheet);
  let target = saved || '', own = !fresh || !!saved, filled = '', shown = '';

  /* Amounts from the label follow the pest, typed ones stay. */
  const fill = label => {
    const dose = labelDose(label, target), input = control('p_dose');
    if (!dose || input.value && input.value !== filled) return;
    filled = input.value = String(dose.amount);
    control('p_unit').value = label.unit;
    if (!$('[data-single=pmethod] .chip.on', sheet)) $('[data-single=pmethod] [data-v="Sprühen"]', sheet).classList.add('on');
  };
  const clear = () => {
    if (filled && control('p_dose').value === filled) control('p_dose').value = '';
    filled = '';
  };

  const reset = () => {
    clear();
    target = '';
    own = false;
  };

  const draw = () => {
    const name = control('p_name').value, label = sprayLabel(name), env = get(envId());
    if (!label || isReadyMix(label, name) || !env) {
      reset();
      shown = '';
      box.innerHTML = label && env ? readyMixHTML : '';
      return;
    }
    if (!own) {
      const found = sprayTargetFor(env, label);
      if (found !== target) clear();
      target = found;
      fill(label);
    }
    const open = $('details', box)?.open, html = `<label class="field"><span>Gegen</span><select name="p_against"><option value="">Schädling wählen …</option>${label.doses.map(([key, amount]) =>
      `<option value="${key}" ${key === target ? 'selected' : ''}>${pestLabel(key)} · ${amount} ${label.unit}</option>`).join('')}</select></label>${sprayInfoHTML(env, label, target, date())}`;
    if (html === shown) return;
    shown = html;
    box.innerHTML = html;
    if (open) $('details', box).open = true;
    control('p_against').onchange = event => {
      target = event.target.value;
      own = true;
      /* Choosing a pest always means its amount, also after typing another one */
      if (target) {
        filled = control('p_dose').value;
        fill(label);
      } else clear();
      draw();
      touch();
      control('p_against').focus();
    };
  };
  draw();
  return {draw, reset, target: () => control('p_against')?.value || ''};
}
