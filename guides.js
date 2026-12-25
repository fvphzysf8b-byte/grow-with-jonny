/* Knowledge articles for newer functions: leaves under the microscope, microscope on the Mac, dome, meters.
   They use the frame of the coco articles and store nothing. Climate values come from DOME_CARE, pests from PEST_INFO.
   Sources and own assumptions: docs/wissen-neue-funktionen.md */

const guidePictures = (folder, items) => `<ul class="tri-tips">${items.map(([picture, text]) => `<li><img class="pest-picture" src="assets/${picture.includes('/') ? '' : folder}${picture}.svg" width="76" height="76" alt=""><span>${text}</span></li>`).join('')}</ul>`;

/* ---------- Blätter mikroskopieren ---------- */

function leafScopeArticle() {
  return cocoArticle({
    date: '25.12.2026',
    lead: [
      'Such zuerst die Blattunterseite ab. Dort sitzen die meisten Milben und ihre Eier.',
      'Nicht jedes Kügelchen ist ein Ei. Harzdrüsen und feine Haare gehören zum Blatt und sind harmlos.',
    ],
    sections: [
      ['So gehst du vor', cocoCard(cocoSteps([
        '<b>Blätter wählen.</b> Zuerst die mit Punkten oder Flecken, dazu ein junges von der Spitze.',
        '<b>Unterseite nach oben</b> flach hinlegen und an den Blattadern entlang suchen.',
        '<b>Klein anfangen.</b> Mit schwacher Vergrößerung suchen und erst bei einem Fund näher heran.',
        '<b>Kurz warten.</b> Was krabbelt, ist ein Tier. Eier, Drüsen und Haare bleiben liegen.',
        '<b>Aufnehmen und Befund wählen.</b> Sicher erkannt heißt „Bestätigt“, sonst „Verdacht“.',
      ]) + leafScopeButton('onclick="scopeLeaves()"'))],
      ['Ei, Drüse oder Haar?', cocoCard(guidePictures('leafscope/', [
        ['egg-mite', '<b>Ei der Spinnmilbe.</b> Rund wie eine Perle, klar bis gelblich, etwa 0,14 mm. Oft mit feinen Fäden.'],
        ['egg-predator', '<b>Ei einer Raubmilbe.</b> Oval und etwa doppelt so groß. Das ist ein Nützling.'],
        ['egg-broad', '<b>Ei der Weichhautmilbe.</b> Oval mit weißen Höckern.'],
        ['gland', '<b>Harzdrüsen.</b> Glänzende Köpfchen, auf Blättern oft fast ohne Stiel. Mit rund 0,03 mm viel kleiner als ein Milbenei.'],
        ['hair', '<b>Blatthaare.</b> Spitz und gebogen. Auf der Unterseite sind sie länger als oben.'],
        ['threads', '<b>Mehltau.</b> Ein Geflecht aus feinen Fäden, darauf stehen Sporen in Ketten.'],
      ]) + cocoNote('Die Bilder sind Zeichnungen, die Größen stimmen untereinander nicht.'))],
      ['Spinnmilbe oder Raubmilbe?', cocoCard(guidePictures('leafscope/', [
        ['pests/spiderMites', '<b>Spinnmilbe.</b> Zwei dunkle Flecken auf dem Körper, eher träge.'],
        ['predator', '<b>Raubmilbe.</b> Birnenförmig, glänzend und ohne Flecken. Sie ist deutlich schneller, <i>Phytoseiulus persimilis</i> ist orange bis rot.'],
      ]) + '<p><b>Im Zweifel leicht anpusten.</b> Läuft die Milbe sofort weg, ist es eher eine Raubmilbe. Welche Art es ist, lässt sich so nicht sagen.</p>')],
      ['Reicht eine Lupe?', cocoCard(cocoTable(['Tier', 'Größe', 'Womit?'], [
        ['Blattläuse, Weiße Fliege', '1,5–3 mm', 'bloßes Auge'],
        ['Thripse', '1–2 mm', 'Lupe, 10-fach'],
        ['Spinnmilben', '0,4 mm', 'Lupe, 10- bis 15-fach'],
        ['Weichhautmilben', 'unter 0,3 mm', 'Lupe ab 10-fach, besser Mikroskop'],
        ['Rostmilben', '0,2 mm', 'Mikroskop, 60- bis 100-fach'],
      ]) + cocoNote('Eier von Thripsen stecken im Blatt und sind nicht zu sehen.'))],
    ],
    folds: [
      ['Und wenn nichts zu finden ist?', knowledgeList([
        '<b>Eine Woche später noch einmal nachsehen.</b> Einzelne Tiere übersieht man leicht, und wenige Rostmilben machen noch keine Schäden. Bei einem Verdacht alle drei Tage kontrollieren.',
        '<b>Nur die Ränder sind gelb?</b> Dann liegt es eher am Salz im Topf. Miss den Drain-EC.',
      ])],
    ],
    more: ['mikroskop-mac', 'beneficials'],
    sources: [
      `Größen, Aussehen und Blattunterseite: ${knowledgeLink('https://www.extension.entm.purdue.edu/publications/E-275/E-275.html', 'Purdue University')}, Eier der Spinnmilbe: ${knowledgeLink('https://agsci.colostate.edu/agbio/ipm-pests/spider-mite/', 'Colorado State University')}`,
      `Raubmilben erkennen: ${knowledgeLink('https://extension.umd.edu/resource/predatory-mites', 'University of Maryland')} und ${knowledgeLink('https://ipm.ucanr.edu/natural-enemies/phytoseiulus-predatory-mites/', 'University of California')}`,
      `Eier der Weichhautmilbe: ${knowledgeLink('https://retail.koppert.ca/blogs/knowledge-centre/recognizing-the-right-mite', 'Koppert, Hersteller von Nützlingen')}, Lupe: ${knowledgeLink('https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-broad-mite.php', 'Utah State University')}`,
      `Rostmilben: ${knowledgeLink('https://retail.koppert.ca/pages/hemp-russet-mite', 'Koppert')} und ${knowledgeLink('https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-hemp-russet-mite-.php', 'Utah State University')}`,
      `Thripse: ${knowledgeLink('https://ask.ifas.ufl.edu/publication/IN1089/pdf', 'University of Florida')}`,
      `Drüsen und Haare auf Cannabisblättern: ${knowledgeLink('https://scispace.com/pdf/trichomes-of-cannabis-sativa-l-cannabaceae-1fvwvf4779.pdf', 'Dayanandan und Kaufman 1976')}`,
      `Mehltau unter dem Mikroskop: ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC6811654', 'Studie von 2019')}`,
    ],
  });
}

/* ---------- Mikroskop am Mac ---------- */

function microscopeSetupArticle() {
  return cocoArticle({
    date: '25.12.2026',
    lead: [
      'Ein USB-Mikroskop meldet sich am Mac wie eine Webcam. Die App zeigt sein Bild direkt im Browser, du brauchst kein anderes Programm.',
      'Aufnahmen landen zuerst im Formular. Gespeichert wird erst mit „Sichern“.',
    ],
    sections: [
      ['Anschließen', cocoCard(cocoSteps([
        'Mikroskop per USB anschließen und sein Licht einschalten.',
        'Für die Reife an der Pflanze oder je Sorte im Zelt auf „Live-Mikroskop“ tippen. Für Schädlinge am Zelt auf „Blätter mikroskopieren“.',
        'Den Kamerazugriff im Browser erlauben.',
        'Siehst du dich selbst, unter „Kamera“ das Mikroskop wählen. Das merkt sich die App auf diesem Gerät.',
      ]))],
      ['Scharf stellen', cocoCard(knowledgeList([
        '<b>Erst das Licht, dann die Schärfe.</b> Ist das Bild zu hell oder zu dunkel, steht ein Hinweis darunter.',
        '<b>Langsam drehen,</b> bis der Balken „Schärfe“ nicht mehr steigt. Der Strich zeigt den besten Wert der letzten Sekunden.',
        '<b>Es gibt oft zwei scharfe Stellungen.</b> Bei einem verbreiteten Modell liegt die erste bei etwa 60-fach. Dreht man weiter, wird das Bild unscharf und bei etwa 250-fach wieder scharf.',
        '<b>Ein Stativ hilft.</b> Bei starker Vergrößerung verwackelt jede Bewegung das Bild.',
        '<b>Mit der Leertaste aufnehmen.</b> So bleibt eine Hand am Mikroskop.',
      ]))],
      ['Kein Bild?', cocoCard(cocoFacts([
        ['Zugriff gesperrt, Safari', 'Safari → Einstellungen → Websites → Kamera, dort die App erlauben.'],
        ['Zugriff gesperrt, Chrome', 'Einstellungen → Datenschutz und Sicherheit → Website-Einstellungen → Kamera.'],
        ['Im Browser erlaubt, trotzdem gesperrt', 'Systemeinstellungen → Datenschutz & Sicherheit → Kamera. Den Browser einschalten und neu starten.'],
        ['Kamera wird schon benutzt', 'Andere Programme mit Kamera schließen, zum Beispiel Photo Booth oder einen Videoanruf.'],
        ['Bild ruckelt', 'Unter „Auflösung“ die Stufe „Flüssig“ wählen.'],
        ['Mikroskop nicht gefunden','Anderes Kabel oder anderen Anschluss probieren und den USB-Hub weglassen.'],
      ]))],
    ],
    folds: [
      ['Geht das auch am iPhone?', '<p>Nein, dort fehlt der Knopf, weil der Browser kein USB-Mikroskop erkennt. Fertige Bilder kannst du aber am iPhone über „+\u00a0Aufnahmen“ hinzufügen.</p>'],
    ],
    more: ['blatt-mikroskop', 'trichome'],
    sources: [
      `Zwei scharfe Stellungen: ${knowledgeLink('https://kb.plugable.com/microscope/magnification-and-focus-functionality-of-the-usb2-micro-250x-microscope', 'Plugable, Hersteller')}`,
      `Kamera erlauben in Safari: ${knowledgeLink('https://support.apple.com/guide/safari/ibrw7f78f7fe', 'Apple')}, in Chrome und am Mac: ${knowledgeLink('https://support.google.com/chrome/answer/2693767', 'Google')}`,
    ],
  });
}

/* ---------- Stecklinge und Samen im Dome ---------- */

function domeArticle() {
  const {fresh, rooting, weaning, seeds, sprouted} = DOME_CARE;
  return cocoArticle({
    date: '25.12.2026',
    lead: [
      'Stecklinge haben anfangs keine Wurzeln und vertrocknen schnell. Deshalb startet der Dome sehr feucht und wird in etwa zehn Tagen Schritt für Schritt trockener.',
      'Samen brauchen es warm und feucht, aber nie nass. Das Licht geht an, sobald der erste Keimling durchbricht.',
    ],
    sections: [
      ['Zielwerte', cocoCard(cocoTable(['Stand', 'Temperatur', 'Feuchte'], [fresh, rooting, weaning, seeds, sprouted].map(care => [care.l, rng(care.t, ' °C', 0), rng(care.h, ' %', 0)]))
        + cocoNote('Dieselben Werte zeigt die App am Dome. Bei Stecklingen zählt der jüngste, bei Samen der erste Keimling.'))],
      ['Stecklinge schneiden', cocoCard(cocoSteps([
        '<b>Mutterpflanze prüfen.</b> Schädlinge ziehen sonst mit in den Dome.',
        '<b>Triebspitze schneiden:</b> etwa 13 cm lang, mit drei bis vier Knoten und mindestens drei großen Blättern.',
        '<b>Den Stiel unten leicht anschaben.</b> In einem Versuch bewurzelten so deutlich mehr Stecklinge, und das etwas schneller.',
        '<b>In Bewurzelungsgel tauchen</b> und in den Plug stecken. Mindestens ein Knoten sitzt im Plug.',
        '<b>Dome schließen</b> und schwaches Licht einschalten.',
      ]) + cocoNote('Der Plug ist vorher mit Wasser bei pH 5,8 vollgesogen und abgetropft.'))],
      ['Stecklinge Tag für Tag', cocoCard(cocoFacts([fresh, rooting, weaning].map(care => [care.l, `${care.air} Licht: ${care.light}`])) + cocoNote('Eazy Plugs nach drei Tagen das erste Mal nachfeuchten.'))],
      ['Samen und Keimlinge', cocoCard(cocoFacts([
        ['Bis zur Keimung', `${seeds.air} Noch kein Licht nötig.`],
        ['Ab dem ersten Keimling', `Licht an, 18 Stunden am Tag. Sanft beginnen. ${sprouted.air}`],
        ['Dünger', 'Erst mit den ersten richtigen Blättern und schwach.'],
      ]))],
      ['Was meist schiefgeht', cocoCard(knowledgeList([
        '<b>Zu nass.</b> Plugs nie im Wasser stehen lassen. Sonst faulen die Stiele, und Keimlinge knicken am Boden um.',
        '<b>Zu schnell geöffnet.</b> Hängen die Blätter, den Dome wieder schließen, befeuchten und am nächsten Tag kürzer lüften.',
        '<b>Zu viel Licht am Anfang.</b> Frische Stecklinge trocknen dann aus.',
        '<b>Trauermücken.</b> Junge Wurzeln leiden am meisten. Den Dome nach dem Lüften gleich schließen.',
      ]))],
      ['Wann raus aus dem Dome?', cocoCard(`<p>Wenn Wurzeln aus dem Plug schauen und die Pflanze einen Tag bei offenem Dome steht, ohne zu hängen. Trag das am Dome mit „Bewurzelt · aus dem Dome“ ein, bei Samen mit „Ins Anzuchtzelt umziehen“.</p>
        <p>Der Hersteller der Eazy Plugs nennt 7 bis 9 Tage. In einem Versuch dauerte es je nach Sorte 5 bis 35 Tage. Also nicht zu früh aufgeben.</p>`)],
    ],
    folds: [
      ['Braucht es Bewurzelungsgel?', `<p>Es hilft oft, ist aber nicht immer nötig. In einem ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC8320905', 'Versuch')} bewurzelten mit Mittel deutlich mehr Stecklinge. In einem ${knowledgeLink('https://journals.ashs.org/view/journals/horttech/32/3/article-p321.xml', 'anderen')} waren es mit und ohne Mittel 89 %, bei sehr hoher Dosis nur 79 %. Mehr als auf der Packung steht, bringt also nichts.</p>`],
    ],
    more: ['coco-topf', 'blatt-mikroskop'],
    sources: [
      `Feuchte in Stufen, Länge und Blätter der Stecklinge: ${knowledgeLink('https://ohioline.osu.edu/factsheet/anr-99', 'Ohio State University')}`,
      `Stiel anschaben, 5 bis 35 Tage: ${knowledgeLink('https://pmc.ncbi.nlm.nih.gov/articles/PMC6422331', 'Studie von 2019')}`,
      `Dome langsam öffnen, wenig Licht: ${knowledgeLink('https://www.greenhousegrower.com/varieties/7-tips-for-cannabis-cloning-success/', 'Greenhouse Grower')}`,
      `Plugs vorbereiten und nachfeuchten: ${knowledgeLink('https://cdn.shopify.com/s/files/1/0200/5036/files/EazyPlug_Instructions.pdf', 'Eazy Plug')}`,
      `Samen und Keimlinge: ${knowledgeLink('https://www.greenhousegrower.com/crops/10-steps-to-growing-sensational-cannabis-seedlings/', 'Greenhouse Grower')}`,
      `Umfallkrankheit: ${knowledgeLink('https://extension.umn.edu/solve-problem/how-prevent-seedling-damping', 'University of Minnesota')}`,
    ],
  });
}

/* ---------- Messgeräte pflegen und kalibrieren ---------- */

/* Good enough for the reading in the 1413 solution: the ±3.6 % that Bluelab allows. */
const EC_CHECK = [1360, 1460];

function metersArticle() {
  return cocoArticle({
    date: '25.12.2026',
    lead: [
      'Jeder Rat zu EC und pH ist nur so gut wie die Messung. Kalibrier etwa einmal im Monat und sofort, wenn ein Wert nicht passt.',
      'Die pH-Sonde muss feucht bleiben. Sie lagert in KCl-Lösung, nie in destilliertem Wasser oder Osmosewasser.',
    ],
    sections: [
      ['Wann was?', cocoCard(cocoFacts([
        ['Nach jedem Messen', 'Mit sauberem Wasser abspülen. Ein paar Tropfen KCl-Lösung in die Kappe der pH-Sonde geben und verschließen.'],
        ['Einmal im Monat', 'Reinigen und danach kalibrieren.'],
        ['Sofort', 'Nach einem Batteriewechsel, nach langer Pause und bevor du wegen eines überraschenden Werts spülst.'],
      ]) + cocoNote('Unter Growraum kannst du „Messgeräte kalibrieren“ als Aktion eintragen. Steht dort ein Messgerät in der Ausrüstung, schlägt die App es nach etwa 30 Tagen wieder vor.'))],
      ['pH kalibrieren', cocoCard(cocoSteps([
        'Sonde abspülen und vorsichtig abtupfen. Das Glas nicht reiben und nicht anfassen.',
        'Etwas Lösung in einen sauberen Becher füllen. Die Sonde nie in die Flasche tauchen und nichts zurückgießen.',
        'Mit <b>pH 7</b> beginnen und warten, bis die Anzeige ruhig steht.',
        'Abspülen und mit <b>pH 4</b> wiederholen. Deine Gaben mit pH 5,8 liegen dazwischen.',
      ]) + cocoNote('Welche Taste kalibriert, steht in der Anleitung des Geräts. Geöffnete Lösungen halten etwa drei bis sechs Monate.'))],
      ['EC prüfen', cocoCard(`<p>Nimm eine Lösung mit <b>1413 µS/cm</b>, das liegt nah an deinen Gaben. Zeigt das Gerät ${rng(EC_CHECK, '', 0)}, ist alles in Ordnung. Sonst erst reinigen, dann noch einmal messen und erst danach kalibrieren.</p>${knowledgeList([
        '<b>Luftblasen</b> verfälschen den Wert. Sonde ganz eintauchen und leicht antippen.',
        '<b>Kurz warten,</b> bis sich die Sonde an die Temperatur angepasst hat.',
        '<b>mS/cm mal 1000</b> ergibt µS/cm. 1,41 mS/cm sind 1410.',
        '<b>Zeigt es ppm?</b> Stell auf EC um. Hersteller rechnen mit zwei verschiedenen Faktoren.',
      ])}`)],
      ['Wenn etwas nicht stimmt', cocoCard(cocoFacts([
        ['Der Wert wandert oder braucht lange', 'Meist ist die Sonde verschmutzt. Reinigen und neu kalibrieren.'],
        ['Die pH-Sonde war trocken', '24 Stunden in KCl-Lösung stellen, dann kalibrieren.'],
        ['Die Anzeige bleibt bei pH 7', 'Meist ist das Glas gebrochen. Die Sonde muss ersetzt werden.'],
        ['Der pH-Stift ist älter', 'Ein Hersteller nennt im Schnitt 18 Monate Lebensdauer.'],
      ]))],
    ],
    folds: [
      ['pH-Sonde reinigen', cocoSteps([
        'Unter sauberem Wasser abspülen.',
        'Mit weicher Zahnbürste und einem Tropfen mildem Spülmittel vorsichtig um das Glas bürsten.',
        'Gründlich abspülen, bis kein Spülmittel mehr da ist.',
        'Zwei Stunden in KCl-Lösung stellen und danach kalibrieren.',
      ])],
      ['Hygrometer prüfen', '<p>Kochsalz mit wenig Wasser zu einem feuchten Brei rühren und in einem Schälchen neben das Hygrometer in eine dichte Dose stellen. Nach 24 Stunden sollen es 75 % sein. Das Salz darf das Gerät nicht berühren.</p><p>70 bis 80 % sind für einfache Geräte normal. Eine feste Abweichung kannst du dir merken und mitrechnen.</p>'],
    ],
    more: ['mischen', 'coco-blaetter'],
    sources: [
      `pH-Sonde reinigen, lagern und kalibrieren: ${knowledgeLink('https://eu.bluelab.com/blogs/articles/ph-pen-probe-cleaning-calibration-guide', 'Bluelab, Hersteller')}, Fehler und Lebensdauer: ${knowledgeLink('https://support.bluelab.com/ph-pen-faq-troubleshooting', 'Bluelab')}`,
      `Langsame Anzeige und Haltbarkeit der Lösungen: ${knowledgeLink('https://pages.hannainst.com/hubfs/006-finished-content/pH_Guides/ph-electrode-maintenance-guide--hanna-instruments.pdf', 'Hanna Instruments, Hersteller')}`,
      `EC einmal im Monat reinigen und prüfen: ${knowledgeLink('https://bluelab.com/blogs/articles/conductivity-pen-and-probe-cleaning-and-calibration-guide', 'Bluelab')}, Luftblasen und Temperatur: ${knowledgeLink('https://pages.hannainst.com/hubfs/006-finished-content/EC-Guides/best-practices-electrical-conductivity-ec-rev1.pdf', 'Hanna Instruments')}`,
      `Nie in die Flasche tauchen, 1413 µS/cm: ${knowledgeLink('https://www.canr.msu.edu/news/calibrate_your_ph_and_ec_meter_in_your_greenhouse', 'Michigan State University')}`,
      `EC statt ppm: ${knowledgeLink('https://support.bluelab.com/what-are-the-different-conductivity-scales-what-do-they-mean', 'Bluelab')}`,
      `Salztest: ${knowledgeLink('https://at.rs-online.com/web/content/discovery-portal/produktratgeber/hygrometer-kalibrieren', 'RS')} und ${knowledgeLink('https://support.daddario.com/hc/en-us/articles/360057489372-How-can-I-tell-if-my-hygrometer-is-giving-me-accurate-readings', 'D’Addario')}`,
    ],
  });
}
