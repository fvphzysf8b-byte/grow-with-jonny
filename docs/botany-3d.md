# Botany im Simulationsbereich

In Grow with Jonny öffnet **Mehr → Simulation → Botany** die Beispielpflanze
aus der bereitgestellten HTML-Datei „Cannabis Sativa L. – 3D Biologische
Simulation (Open-Source Engine Edition v2.0)“. Sie läuft auch ohne angelegtes
Zelt. Modelltage, Zeitraffer, Ansichtsmodi, Wurzeln, Mikroansicht und
JSON-Export stammen aus der Vorlage.

Die Berechnung nutzt eigene Beispieleingaben. Modelldauer, Licht (angezeigt nur in Prozent des Ziels der Phase), Klima- und
Pflanzenwerte sind illustrative Modellwerte. Die Berechnung ist nicht mit
Zelt-, Sensor- oder Tagebuchdaten kalibriert. Die im Modell dargestellten
Aktoren steuern keine Geräte.

Die Engine liegt unter `simulations/botany/`. Der App-Reiter öffnet sie in
einem Sandbox-Frame, der keinen Zugriff auf den App-Speicher hat. Die
Content Security Policy der eingebetteten Seite sperrt ausgehende
Verbindungen. Die App liest die lokalen Ressourcen bei Bedarf aus dem
Service-Worker-Cache und bündelt sie für den Frame. Der Wechsel zu einem anderen Reiter entlädt WebGL und die
Animation. Three.js und die Kamerasteuerung stammen aus der App.

## Test und Stylesheet

`node checks/botany.cjs` benötigt Playwright mit Chromium. Optional
`CHROMIUM_PATH` auf eine vorhandene Chromium-Anwendung setzen und
`BOTANY_SCREENSHOT` für einen Screenshot der mobilen Ansicht angeben.

Zum Aktualisieren des CSS aus den Klassen in HTML und JavaScript:

```sh
input=$(mktemp)
printf '%s\n' '@tailwind base;' '@tailwind components;' '@tailwind utilities;' > "$input"
npx --yes tailwindcss@3.4.17 -i "$input" --content './simulations/botany/*.{html,js}' -m -o simulations/botany/utilities.css
```

## Zeitmodi

**Echtzeit** übernimmt den gewählten Modelltag als Startpunkt. Eine Stunde
auf der Geräteuhr entspricht einer Stunde in der Simulation. Nach einer Pause
läuft die Modellzeit ab dem angehaltenen Stand weiter. Die laufende Sitzung
zählt Zeit im Hintergrund mit. Beim Verlassen von Botany endet die Sitzung.
**Zeitraffer** bleibt für sichtbare Stadienwechsel in kurzer Zeit verfügbar.
Die Zeitmodi steuern die Modellzeit der Beispielpflanze.

Die Wuchsform verwendet eine gemeinsame gekrümmte Stammachse für den Stamm,
die Blattknoten und die Triebspitze. Die Abstände zwischen den Knoten nehmen
zeitversetzt zu. Seitenzweige bleiben am Ansatz verankert und entfalten ihre
Blätter nacheinander. Die Standardansicht beginnt mit unbeschnittenem Laub.
