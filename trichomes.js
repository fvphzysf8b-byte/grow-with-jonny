/* Visual help for trichome microscopy: reference pictures, focus and light hints for the live picture, ripeness by comparison.
   The pictures are drawings of our own. Sources, limits and assumptions: docs/trichome.md */

const TRICHOME_HEADS = [
  {key: 'clear', l: 'Klar', look: 'durchsichtig', state: 'unreif'},
  {key: 'milky', l: 'Milchig', look: 'weiß und trüb', state: 'reif'},
  {key: 'amber', l: 'Bernstein', look: 'gelb bis braun', state: 'überreif'},
];
/* state always holds, next only makes sense while the plants are still in flower. */
const RIPENESS = [
  {key: 'mostly-clear', l: 'Meist klar', state: 'Noch unreif.', next: 'In etwa einer Woche wieder nachsehen.'},
  {key: 'clear-milky', l: 'Klar und milchig', state: 'Reift noch.', next: 'In drei bis vier Tagen wieder nachsehen.'},
  {key: 'mostly-milky', l: 'Meist milchig', state: 'Reif. Der Wirkstoffgehalt ist jetzt meist am höchsten.', next: 'Ab jetzt alle zwei Tage nachsehen.'},
  {key: 'milky-amber', l: 'Milchig, wenig Bernstein', state: 'Reif. In diesem Stadium ernten viele Grower.', next: ''},
  {key: 'mostly-amber', l: 'Viel Bernstein', state: 'Überreif. THC baut sich ab.', next: 'Nicht mehr lange warten.'},
];
const TRICHOME_TIPS = [
  ['tip-place', '<b>Auf die Blüte schauen.</b> Kleine Zuckerblätter reifen früher und zählen nicht.'],
  ['tip-focus', '<b>Auf die Köpfe scharf stellen.</b> Die Stiele sagen nichts über die Reife.'],
  ['tip-glare', '<b>Spiegelung erkennen.</b> Ein heller Punkt im klaren Kopf ist nur Licht. Milchig ist der ganze Kopf. Im Zweifel das Licht dimmen oder die Probe etwas drehen.'],
  ['tip-spots', '<b>Drei Stellen ansehen:</b> oben, in der Mitte und unten. Es zählt, was überwiegt.'],
];
const ripenessOf = entry => RIPENESS.find(item => item.key === entry?.ripeness);
const trichomePicture = (name, size) => `<img class="tri-picture" src="assets/trichomes/${name}.svg" width="${size}" height="${size}" alt="">`;

const trichomeReference = () => `<ul class="tri-reference" aria-label="Zum Vergleichen">${TRICHOME_HEADS.map(head => `<li data-head="${head.key}">${trichomePicture(head.key, 88)}<span><b>${head.l}</b><span>${head.look}</span><span class="tri-state">${head.state}</span></span></li>`).join('')}</ul>`;
const trichomeTips = () => `<ul class="tri-tips">${TRICHOME_TIPS.map(([name, text]) => `<li>${trichomePicture(name, 76)}<span>${text}</span></li>`).join('')}</ul><p class="muted small">Am besten mit weißem Licht. Warmes Licht lässt milchige Köpfe gelb aussehen, buntes Licht verfälscht alle Farben.</p>`;
const trichomeTipsFold = () => `<details class="tri-fold"><summary>So gelingt die Aufnahme</summary>${trichomeTips()}</details>`;
const ripenessTag = entry => {
  const ripe = ripenessOf(entry);
  return ripe ? `<p class="tri-tag">${trichomePicture(ripe.key, 32)}<span>${ripe.l}</span></p>` : '';
};

/* ---------- Ripeness by comparison: the picture that comes closest ---------- */

const inFlower = plants => plants.length > 0 && plants.every(plant => curPhase(plant).k === 'flower');
const ripenessPicker = (hint = '') => `<fieldset class="tri-picker"><legend>Welches Bild passt am besten?${hint}</legend><div class="tri-choices">${RIPENESS.map(item => `<button type="button" data-ripeness="${item.key}" aria-pressed="false">${trichomePicture(item.key, 88)}<span>${item.l}</span></button>`).join('')}</div><p class="small" role="status" data-ripeness-text></p></fieldset>`;
/* A second tap takes the choice back. onPick may refuse by returning false. */
function bindRipeness(box, current, flowering, onPick) {
  const paint = () => {
    for (const button of $$('[data-ripeness]', box)) button.setAttribute('aria-pressed', String(button.dataset.ripeness === current));
    const ripe = ripenessOf({ripeness: current});
    $('[data-ripeness-text]', box).textContent = ripe ? [ripe.state, flowering && ripe.next].filter(Boolean).join(' ') : '';
  };
  for (const button of $$('[data-ripeness]', box)) button.onclick = async () => {
    const next = button.dataset.ripeness === current ? '' : button.dataset.ripeness;
    if (await onPick(next) === false) return;
    current = next;
    paint();
  };
  paint();
}
const microscopyPlants = entry => [...new Set([entry.plantId, ...(entry.plantIds || [])])].map(get).filter(Boolean);
async function setRipeness(id, ripeness) {
  const entry = get(id);
  if (entry?.type !== 'microscopy') { toast('Diese Aufnahme gibt es nicht mehr'); return false; }
  try { await putFormItems([{...entry, ripeness}]); }
  catch { toast('Einschätzung konnte nicht gespeichert werden'); return false; }
  render();
  toast(ripeness ? 'Einschätzung gespeichert' : 'Einschätzung entfernt');
}

/* ---------- Hints for the live picture ---------- */

const LIVE_LIGHT = {dark: 45, glare: 0.08};
const FOCUS_MEMORY = 8000;
/* Brightness and overexposed share of the whole picture, sharpness of its middle in half the camera resolution. */
function frameQuality(source, width, height, canvas) {
  const context = canvas.getContext('2d', {willReadFrequently: true});
  const luma = (x, y, w, h, cols, rows) => {
    canvas.width = cols; canvas.height = rows;
    context.drawImage(source, x, y, w, h, 0, 0, cols, rows);
    const {data} = context.getImageData(0, 0, cols, rows), values = new Float32Array(cols * rows);
    for (let i = 0; i < values.length; i++) values[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    return values;
  };
  const whole = luma(0, 0, width, height, 160, 120);
  const light = whole.reduce((sum, value) => sum + value, 0) / whole.length;
  const glare = whole.filter(value => value > 249).length / whole.length;
  const w = Math.min(width, 640), h = Math.min(height, 480), cols = w >> 1, rows = h >> 1;
  const middle = luma((width - w) / 2, (height - h) / 2, w, h, cols, rows);
  let edges = 0;
  for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
    const i = y * cols + x;
    edges += Math.abs(4 * middle[i] - middle[i - 1] - middle[i + 1] - middle[i - cols] - middle[i + cols]);
  }
  return {light, glare, sharp: edges / ((cols - 2) * (rows - 2)) / (light + 10) + 1e-4};
}
/* There is no absolute "sharp", every camera is different. So the bar only compares with the last seconds:
   its marker shows the best value, and "take it now" needs a peak that was passed and found again. */
function focusTracker() {
  let seen = [], low = Infinity, high = 0, held = 0;
  return (sharp, now) => {
    seen = seen.filter(entry => now - entry.now < FOCUS_MEMORY);
    seen.push({sharp, now});
    low = Math.min(low, sharp); high = Math.max(high, sharp);
    const best = seen.reduce((a, b) => b.sharp > a.sharp ? b : a), worst = Math.min(...seen.map(entry => entry.sharp));
    const scale = value => high > low * 1.2 ? Math.max(0.04, Math.log(value / low) / Math.log(high / low)) : 0.5;
    // Camera noise keeps setting tiny new best values: they neither delay "take it now" nor take it back
    const since = seen.find(entry => entry.sharp >= best.sharp * 0.96).now;
    const steady = held && sharp > held * 0.85 && sharp < held * 1.15;
    const state = steady ? 'found' : sharp < best.sharp * 0.75 ? 'passed' : best.sharp > worst * 1.5 && now - since > 700 ? 'found' : 'search';
    held = state !== 'found' ? 0 : steady ? held : best.sharp;
    return {level: scale(sharp), best: scale(best.sharp), state};
  };
}
const FOCUS_HINTS = {
  search: 'Dreh langsam am Fokus, bis der Balken nicht mehr steigt.',
  passed: 'Eben war es schärfer. Dreh den Fokus ein kleines Stück zurück.',
  found: 'So scharf wie eben. Jetzt aufnehmen.',
};
const TRICHOME_GLARE = 'Zu hell. Überstrahlte Köpfe sehen milchig aus. Dimm das Licht oder dreh die Probe etwas.';
const liveHint = ({light, glare}, focus, tooBright = TRICHOME_GLARE) => light < LIVE_LIGHT.dark ? 'Zu dunkel. Mach das Licht am Mikroskop heller.'
  : glare > LIVE_LIGHT.glare ? tooBright
  : FOCUS_HINTS[focus];
const liveMeter = () => `<div class="tri-live" data-live-help hidden><div class="tri-meter" aria-hidden="true"><span>Schärfe</span><div class="tri-bar"><i></i><b></b></div></div><p class="small" role="status" data-live-hint></p></div>`;
/* Returns the function that ends it. */
function watchLivePicture(video, box, tooBright) {
  const canvas = document.createElement('canvas'), track = focusTracker(), text = $('[data-live-hint]', box);
  let last = '';
  const look = () => {
    if (document.hidden || !video.videoWidth) return;
    const quality = frameQuality(video, video.videoWidth, video.videoHeight, canvas), focus = track(quality.sharp, performance.now());
    $('i', box).style.width = Math.round(focus.level * 100) + '%';
    $('b', box).style.left = Math.round(focus.best * 100) + '%';
    // A hint has to hold for two looks, otherwise it flickers
    const hint = liveHint(quality, focus.state, tooBright);
    if (hint === last && text.textContent !== hint) text.textContent = hint;
    last = hint;
  };
  box.hidden = false; text.textContent = '';
  look();
  const timer = setInterval(look, 300);
  return () => { clearInterval(timer); box.hidden = true; };
}

/* ---------- Knowledge article ---------- */

function trichomeArticle() {
  return cocoArticle({
    date: '25.12.2026',
    lead: [
      'Die Köpfe der Trichome zeigen, wie reif die Blüte ist. Klar heißt unreif, milchig reif und bernsteinfarben überreif.',
      'Viele Grower ernten, wenn fast alles milchig ist und die ersten Köpfe bernsteinfarben werden.',
    ],
    sections: [
      ['Die drei Farben', cocoCard(trichomeReference())],
      ['Was überwiegt?', cocoCard(`<ul class="tri-tips">${RIPENESS.map(item => `<li>${trichomePicture(item.key, 76)}<span><b>${item.l}.</b> ${[item.state, item.next].filter(Boolean).join(' ')}</span></li>`).join('')}</ul>${cocoNote('Wenig Bernstein heißt etwa 5 bis 15 von 100 Köpfen. Das ist ein Erfahrungswert, keine Studie hat ihn geprüft. Auch die Abstände zum Nachsehen sind Vorschläge.')}`)],
      ['So gelingt die Aufnahme', cocoCard(trichomeTips())],
      ['Was Studien zeigen', cocoCard(knowledgeList([
        `<b>Milchig passt zum Höchststand.</b> In einem ${knowledgeLink('https://www.mdpi.com/2077-0472/16/4/460', 'Versuch im Gewächshaus')} gab es die meisten milchigen Köpfe etwa dann, wenn auch der Wirkstoffgehalt am höchsten war. Bei zwei Sorten kam Bernstein erst, als der Gehalt schon sank.`,
        `<b>Der Zeitpunkt hängt von der Sorte ab.</b> Bei drei von ${knowledgeLink('https://www.limswiki.org/index.php/Journal:Characterization_of_trichome_phenotypes_to_assess_maturation_and_flower_development_in_Cannabis_sativa_L._by_automatic_trichome_gland_analysis', 'vier Sorten')} waren um Blütetag 50 bis 55 die meisten Köpfe milchig, bei der vierten erst um Tag 70. Braune Köpfe gab es vor Tag 50 kaum.`,
        `<b>Nie sind alle gleich weit.</b> Ein ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC10071647/', 'Bild aus Blütewoche 8')} zeigte 83 klare, 96 milchige und 52 braune Köpfe nebeneinander. Deshalb zählt, was überwiegt.`,
      ]))],
    ],
    folds: [['Macht viel Bernstein müde?', `<p>Das ist nicht belegt. Beim Altern wird aus THC nach und nach CBN, und das gilt als Schlafmittel. Eine ${knowledgeLink('https://pubmed.ncbi.nlm.nih.gov/34468204/', 'Übersichtsarbeit')} fand dafür aber zu wenige Belege. Sicher ist nur, dass THC weniger wird.</p>`]],
    more: ['mikroskop-mac', 'coco-ernte'],
    sources: [
      `Reife am Bild erkennen, Wirkstoffgehalt gemessen: ${knowledgeLink('https://www.mdpi.com/2077-0472/16/4/460', 'Agriculture 2026')}`,
      `Farben je Blütetag, vier Sorten: ${knowledgeLink('https://www.limswiki.org/index.php/Journal:Characterization_of_trichome_phenotypes_to_assess_maturation_and_flower_development_in_Cannabis_sativa_L._by_automatic_trichome_gland_analysis', 'Sutton und Kollegen 2023')}`,
      `Aufbau und Alterung der Trichome: ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC10071647/', 'Journal of Cannabis Research 2023')}`,
      `Blüte statt Zuckerblatt, weißes Licht und 5 bis 15 % Bernstein: ${knowledgeLink('https://www.edrosenthal.com/ask-ed-blog/harvesting-cannabis-by-trichome-maturity', 'Ed Rosenthal')}, Praxiswissen ohne Studie`,
    ],
  });
}
