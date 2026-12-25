/* Tutorial-Filme: Die Videos liegen beim Nutzer in Jottacloud. Der Ordnerlink steht nur in seinen eigenen Daten, nie im Code.
   Die Jotta-Seite lässt sich nicht einbetten. Der Player holt sich deshalb bei jedem Start eine frische Streaming-Adresse,
   über dieselbe Schnittstelle wie die Jotta-Seite. Sie ist nicht offiziell dokumentiert, darum bleibt „Bei Jotta öffnen“ als Ausweg. */
const TUTORIAL_TRAILER = {icon: 'photo', title: 'Trailer', about: 'Grow with Jonny als kurzer Film', length: '2:32', file: 'grow-with-jonny_display_echte-screens.mp4'};
const TUTORIALS = [
  {icon: 'veg', title: '01 Welcome to Grow with Jonny', about: 'Worum es geht', length: '1:30', file: 'jonny-pilot_v4-allgemein.mp4'},
  {icon: 'today', title: '02 Die wichtigsten Funktionen', about: 'Der schnelle Überblick', length: '1:48', file: 'grow-with-jonny_tutorial_v3_3D.mp4'},
  {icon: 'plan', title: '03 Planen und pflegen', about: 'Zelte, Pläne und Alltag', length: '2:32', file: 'grow-with-jonny_folge-03_v2_3D.mp4'},
  {icon: 'defense', title: '04 Erkennen und schützen', about: 'Pflanzenschutz und Mikroskopie', length: '2:11', file: 'grow-with-jonny_folge-04_erkennen-und-schuetzen_3D.mp4'},
  {icon: 'harvest', title: '05 Ernten und organisieren', about: 'Ernte, Curing und Ordnung', length: '2:27', file: 'grow-with-jonny_folge-05_ernten-und-organisieren_3D.mp4'},
];
const TUTORIALS_ALL = {icon: 'photo', title: 'Alle Folgen am Stück', about: 'Mit Kapiteln und Untertiteln', length: '10:28', file: 'grow-with-jonny_alle-folgen_01-05_kompakt.mp4'};
const tutorialFilms = () => [TUTORIAL_TRAILER, ...TUTORIALS, TUTORIALS_ALL];
/* Aus eingefügtem Text nur die Freigabe selbst übernehmen, ohne angehängten Dateinamen. */
const jottaShare = text => /https:\/\/(?:app\.|www\.)?jottacloud\.com\/s\/([0-9a-z]{16,80})(?![0-9a-z])/i.exec(String(text || ''))?.[1] || '';
const tutorialFolder = () => {
  const share = jottaShare(get('tutorials')?.folder);
  return share ? 'https://app.jottacloud.com/s/' + share : '';
};
const tutorialPage = (film, folder) => folder + '/thumbs/' + encodeURIComponent(film.file);
const tutorialRow = (film, folder) => {
  const body = `<span class="ico">${picsartIcon(film.icon)}</span><span class="grow1">${film.title}<span class="know-teaser">${film.about}</span></span><span class="muted">${film.length}${folder ? ' ›' : ''}</span>`;
  return folder ? `<button class="lrow" data-tutorial onclick="${invCall('playTutorial', film.file)}">${body}</button>` : `<div class="lrow" data-tutorial>${body}</div>`;
};

function vTutorials() {
  const folder = tutorialFolder();
  return head('Tutorials') + `<div class="wrap">
    ${folder ? '' : '<div class="card"><b>Noch kein Ordner verknüpft</b><p class="muted small">Lege die Filme in einen Ordner bei Jottacloud, gib ihn per Link frei und füge den Link hier ein. Danach startet jede Folge mit einem Tipp.</p><button class="btn primary" data-tutorial-link onclick="editTutorials()">Jotta-Link einfügen</button></div>'}
    <div class="h2">Trailer</div><div>${tutorialRow(TUTORIAL_TRAILER, folder)}</div>
    <div class="h2">Folgen</div><div>${TUTORIALS.map(film => tutorialRow(film, folder)).join('')}</div>
    <div class="h2">Gesamtfilm</div><div>${tutorialRow(TUTORIALS_ALL, folder)}</div>
    ${folder ? `<p class="muted small">Die Filme kommen direkt aus deinem Jotta-Ordner und brauchen Internet.</p><div class="row" style="flex-wrap:wrap"><a class="btn" data-tutorial-folder href="${esc(folder)}" target="_blank" rel="noopener noreferrer">Ordner öffnen</a><button class="btn" data-tutorial-link onclick="editTutorials()">Link ändern</button></div>` : ''}
    <details class="card small" style="margin-top:14px"><summary>Dateinamen im Ordner</summary><p class="muted">Die App findet einen Film über genau diesen Namen:</p><ul class="tutorial-files">${tutorialFilms().map(film => `<li>${film.file}</li>`).join('')}</ul></details>
  </div>`;
}

/* gRPC-Web ohne Bibliothek: 5 Byte Kopf, dann Feld 1 als Text. Aus der Antwort wird nur der gesuchte Wert gelesen. */
async function askJotta(method, value, token) {
  const text = new TextEncoder().encode(value), body = new Uint8Array(7 + text.length);
  body.set([0, 0, 0, 0, 2 + text.length, 10, text.length]); body.set(text, 7);
  const answer = await fetch('https://grpc.jotta.cloud/no.jotta.openapi.' + method, {method: 'POST', body, signal: AbortSignal.timeout(15000), headers: {'content-type': 'application/grpc-web+proto', 'x-grpc-web': '1', ...(token ? {authorization: 'Bearer ' + token} : {})}});
  // 5: Datei nicht gefunden. 13: Jotta kennt die Datei, hat aber noch keinen abspielbaren Film dazu
  const reason = {5: 'missing', 13: 'pending'}[answer.headers.get('grpc-status')];
  if (reason) throw new Error(reason);
  if (!answer.ok) throw new Error('jotta');
  return new TextDecoder('latin1').decode(await answer.arrayBuffer());
}
async function tutorialStream(film, folder) {
  const token = /eyJ[\w-]+\.[\w-]+\.[\w-]+/.exec(await askJotta('sharing.v2.PublicSharingService/LookupShare', jottaShare(folder)))?.[0];
  if (!token) throw new Error('share');
  const url = /https:\/\/[\w-]+\.jottacloud\.com\/variantPlaylist\/[\w.-]+/.exec(await askJotta('VideoService/GetPlaylistLink', '/' + film.file, token))?.[0];
  if (!url) throw new Error('jotta');
  return url;
}
const TUTORIAL_ERRORS = {
  missing: 'Dieser Film liegt noch nicht in deinem Jotta-Ordner oder er heißt dort anders.',
  pending: 'Jotta kann diesen Film noch nicht abspielen. Prüfe, ob der Upload fertig ist, und versuche es in ein paar Minuten noch einmal.',
  share: 'Der Freigabelink gilt nicht mehr. Trage unter „Link ändern“ einen neuen ein.',
  offline: 'Keine Verbindung. Der Film braucht Internet.',
  other: 'Der Film lässt sich hier gerade nicht abspielen. Bei Jotta kannst du ihn trotzdem ansehen.',
};
function playTutorial(file) {
  const film = tutorialFilms().find(entry => entry.file === file), folder = tutorialFolder();
  if (!film || !folder) return;
  const o = openOverlay(`<div class="shead"><button class="btn" data-x>Schließen</button><b>${film.title}</b></div><div class="sbody"><div class="tutorial-player"><video controls playsinline aria-label="${film.title}"></video><p class="muted small" role="status" data-tutorial-state>Film wird geladen …</p><div class="row" style="flex-wrap:wrap"><button class="btn primary" data-tutorial-retry hidden>Erneut versuchen</button><a class="btn" data-tutorial-page href="${esc(tutorialPage(film, folder))}" target="_blank" rel="noopener noreferrer">Bei Jotta öffnen</a></div></div></div>`);
  const video = $('video', o), state = $('[data-tutorial-state]', o), retry = $('[data-tutorial-retry]', o);
  let run = 0;
  const fail = reason => { run++; video.hidden = true; state.textContent = TUTORIAL_ERRORS[navigator.onLine ? reason : 'offline'] || TUTORIAL_ERRORS.other; retry.hidden = false; };
  const start = async () => {
    const mine = ++run;
    video.hidden = false; retry.hidden = true; state.textContent = 'Film wird geladen …';
    // Noch im Antippen laden: Sonst verweigert das iPhone später den Start mit Ton
    video.removeAttribute('src'); video.load();
    try {
      const url = await tutorialStream(film, folder);
      if (mine !== run) return;
      video.src = url;
      await video.play();
      if (mine === run) state.textContent = film.about + ' · ' + film.length;
    } catch (error) {
      if (mine !== run) return;
      if (error.name === 'NotAllowedError') state.textContent = 'Tippe im Bild auf Wiedergabe.';
      else fail(error.message);
    }
  };
  video.onerror = () => { if (video.getAttribute('src')) fail('other'); };
  retry.onclick = start;
  $('[data-x]', o).onclick = () => { run++; video.pause(); video.removeAttribute('src'); video.load(); closeOverlay(o); };
  start();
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
