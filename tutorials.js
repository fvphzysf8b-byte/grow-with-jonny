/* Tutorial-Filme: Die Videos liegen beim Nutzer in Jottacloud. Der Ordnerlink steht nur in seinen eigenen Daten, nie im Code.
   Jotta lässt sich nicht einbetten, deshalb öffnet jede Folge die Jotta-Seite mit genau diesem Film. */
const TUTORIALS = [
  {icon: 'veg', title: '01 Welcome to Grow with Jonny', about: 'Worum es geht', length: '1:30', file: 'jonny-pilot_v4-allgemein.mp4'},
  {icon: 'today', title: '02 Die wichtigsten Funktionen', about: 'Der schnelle Überblick', length: '1:48', file: 'grow-with-jonny_tutorial_v3_3D.mp4'},
  {icon: 'plan', title: '03 Planen und pflegen', about: 'Zelte, Pläne und Alltag', length: '2:32', file: 'grow-with-jonny_folge-03_v2_3D.mp4'},
  {icon: 'defense', title: '04 Erkennen und schützen', about: 'Pflanzenschutz und Mikroskopie', length: '2:11', file: 'grow-with-jonny_folge-04_erkennen-und-schuetzen_3D.mp4'},
  {icon: 'harvest', title: '05 Ernten und organisieren', about: 'Ernte, Curing und Ordnung', length: '2:27', file: 'grow-with-jonny_folge-05_ernten-und-organisieren_3D.mp4'},
];
const TUTORIALS_ALL = {icon: 'photo', title: 'Alle Folgen am Stück', about: 'Mit Kapiteln und Untertiteln', length: '10:28', file: 'grow-with-jonny_alle-folgen_01-05_kompakt.mp4'};
/* Aus eingefügtem Text nur die Freigabe selbst übernehmen, ohne angehängten Dateinamen. */
const jottaShare = text => /https:\/\/(?:app\.|www\.)?jottacloud\.com\/s\/([0-9a-z]{16,80})(?![0-9a-z])/i.exec(String(text || ''))?.[1] || '';
const tutorialFolder = () => {
  const share = jottaShare(get('tutorials')?.folder);
  return share ? 'https://app.jottacloud.com/s/' + share : '';
};
const tutorialRow = (film, folder) => {
  const body = `<span class="ico">${picsartIcon(film.icon)}</span><span class="grow1">${film.title}<span class="know-teaser">${film.about}</span></span><span class="muted">${film.length}${folder ? ' ↗' : ''}</span>`;
  return folder ? `<a class="lrow" data-tutorial href="${esc(folder + '/thumbs/' + encodeURIComponent(film.file))}" target="_blank" rel="noopener noreferrer">${body}</a>` : `<div class="lrow" data-tutorial>${body}</div>`;
};

function vTutorials() {
  const folder = tutorialFolder();
  return head('Tutorials') + `<div class="wrap">
    ${folder ? '' : '<div class="card"><b>Noch kein Ordner verknüpft</b><p class="muted small">Lege die Filme in einen Ordner bei Jottacloud, gib ihn per Link frei und füge den Link hier ein. Danach öffnet jede Folge mit einem Tipp.</p><button class="btn primary" data-tutorial-link onclick="editTutorials()">Jotta-Link einfügen</button></div>'}
    <div class="h2">Folgen</div><div>${TUTORIALS.map(film => tutorialRow(film, folder)).join('')}</div>
    <div class="h2">Gesamtfilm</div><div>${tutorialRow(TUTORIALS_ALL, folder)}</div>
    ${folder ? `<p class="muted small">Die Filme öffnen sich bei Jottacloud und brauchen Internet. Steht dort „Page not found“, fehlt die Datei im Ordner oder sie heißt anders.</p><div class="row" style="flex-wrap:wrap"><a class="btn" data-tutorial-folder href="${esc(folder)}" target="_blank" rel="noopener noreferrer">Ordner öffnen</a><button class="btn" data-tutorial-link onclick="editTutorials()">Link ändern</button></div>` : ''}
    <details class="card small" style="margin-top:14px"><summary>Dateinamen im Ordner</summary><p class="muted">Die App findet eine Folge über genau diesen Namen:</p><ul class="tutorial-files">${[...TUTORIALS, TUTORIALS_ALL].map(film => `<li>${film.file}</li>`).join('')}</ul></details>
  </div>`;
}

function editTutorials() {
  const saved = get('tutorials');
  const o = formSheet('Jotta-Ordner', [{n: 'folder', l: 'Freigabelink des Ordners', ph: 'https://app.jottacloud.com/s/…'}], {folder: tutorialFolder()}, async v => {
    if (v.folder && !jottaShare(v.folder)) { toast('Das ist kein Freigabelink von Jottacloud'); return false; }
    await put({...(saved || {id: 'tutorials', type: 'tutorials', created: new Date().toISOString()}), folder: v.folder && 'https://app.jottacloud.com/s/' + jottaShare(v.folder)});
    render(); toast(v.folder ? 'Ordner verknüpft' : 'Verknüpfung entfernt');
  });
  $('form', o).insertAdjacentHTML('beforeend', '<p class="muted small">Der Link wird nur in deinen eigenen Daten gespeichert und mit deinen Geräten abgeglichen. Wer ihn kennt, kann die Filme ansehen. Leeren entfernt die Verknüpfung.</p>');
}
