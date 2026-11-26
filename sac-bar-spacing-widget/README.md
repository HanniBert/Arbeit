# SAC Custom Widget: Balkendiagramm mit variablen Abständen

Ein Säulen- bzw. Balkendiagramm für SAP Analytics Cloud. Abstand, Breite und Überlagerung lassen sich **je Kennzahl** einstellen.
Damit kann man inhaltlich zusammengehörende Kennzahlen optisch gruppieren, zum Beispiel:

| # | Kennzahl        | Einstellung                                  |
|---|-----------------|----------------------------------------------|
| 1 | Actuals         | –                                            |
| 2 | Budget brutto   | Abstand davor **60 %**                       |
| 3 | Budget netto    | **Überlagern**, Breite **55 %** (oder Abstand `-40` für teilweises Überlappen, `0` für direkt daneben) |
| 4 | Forecast brutto | Abstand davor **120 %**                      |
| 5 | Forecast netto  | **Überlagern**, Breite **55 %**              |

## Dateien

| Datei               | Zweck                                                     |
|---------------------|-----------------------------------------------------------|
| `bar-spacing.json`  | Widget-Definition (Manifest) für den Upload in SAC        |
| `main.js`           | Das Diagramm (Web Component, reines SVG, keine externen Bibliotheken) |
| `styling.js`        | Styling-Panel im Story-Designer                           |
| `demo.html`         | Lokale Vorschau mit Beispieldaten (einfach im Browser öffnen) |

## Installation in SAC

1. **Dateien bei SAC hinterlegen** (empfohlen): In SAC unter *Analytische Anwendungen → Custom Widgets → (+)* die Datei `bar-spacing.json` hochladen und anschließend `main.js` und `styling.js` als Ressourcendateien hinzufügen.
   Die URLs im Manifest (`/main.js`, `/styling.js`) sind dafür bereits passend gesetzt.
2. **Alternativ: eigener Webserver.** `main.js` und `styling.js` z. B. auf einem Webserver oder in einem GitHub-Pages-Repo ablegen und im Manifest unter `webcomponents[].url` die vollständige `https://…`-URL eintragen.
   Der Host muss in SAC unter *System → Administration → App Integration → Trusted Origins* erlaubt sein.
3. Für den Produktivbetrieb kann man `integrity` (SHA-256-Hash der JS-Datei) setzen und `ignoreIntegrity` auf `false` stellen.

## Verwendung in der Story

1. Story bzw. Optimized Story im Bearbeitungsmodus öffnen: *Einfügen → Custom Widgets → Balkendiagramm (variable Abstände)*.
2. Im **Builder**:
   * Datenquelle auswählen
   * **Dimensionen (Kategorieachse)**: z. B. Monat. Mehrere Dimensionen werden zu einer Kategorie zusammengefasst.
   * **Kennzahlen**: Actuals, Budget brutto, Budget netto, Forecast brutto, Forecast netto, **in dieser Reihenfolge**.
     Die Einstellungen im Styling-Panel beziehen sich auf diese Reihenfolge (Kennzahl 1 bis n).
3. Im **Styling**-Panel die Abstände je Kennzahl einstellen:
   * **Abstand davor %**: Abstand zum vorherigen Balken in % der Balkenbreite. `0` = direkt nebeneinander, negative Werte = Überlappung.
   * **Breite %**: relative Balkenbreite (100 = Standard).
   * **Überlagern**: Der Balken wird mittig über den vorherigen gelegt (Netto in Brutto). Dazu eine Breite unter 100 % wählen.
   * Dazu Farbe, eigener Legendentext und Datenbeschriftung je Kennzahl.
   * Allgemein: Ausrichtung (Säulen/Balken), Kategorie-Abstand, max. Balkenbreite, Legende, Skalierung (Tsd./Mio./Mrd.), Dezimalstellen …

Die Balkenbreite wird automatisch berechnet: Die ganze Gruppe inklusive aller Abstände füllt die Kategoriebreite abzüglich des Kategorie-Abstands, gedeckelt durch *Max. Balkenbreite*.
Die Abstände bleiben dadurch auch bei Größenänderung proportional.

## Skript-API (Analytic Designer / Optimized Story)

```javascript
// Abstand vor Forecast brutto (Index 3) vergrößern
BarSpacingChart_1.setMeasureGap(3, 150);

// Budget netto (Index 2) über Budget brutto legen, 50 % breit
BarSpacingChart_1.setMeasureOverlay(2, true);
BarSpacingChart_1.setMeasureWidth(2, 50);

BarSpacingChart_1.setMeasureColor(0, "#1F4E79");
BarSpacingChart_1.setCategoryGap(25);

// Alle Einstellungen auf einmal
BarSpacingChart_1.setMeasureSettings('[{},{"gap":60},{"overlay":true,"width":55},{"gap":120},{"overlay":true,"width":55}]');
var cfg = BarSpacingChart_1.getMeasureSettings();

// Event onSelect (Klick auf einen Balken)
var kategorie = BarSpacingChart_1.getSelectedCategory();
var kennzahl  = BarSpacingChart_1.getSelectedMeasure();
var wert      = BarSpacingChart_1.getSelectedValue();
```

### Format von `measureSettings`

JSON-Array, ein Objekt je Kennzahl in Builder-Reihenfolge. Alle Felder sind optional:

```json
{ "label": "Budget netto", "color": "#C3CCD6", "width": 55, "gap": 0, "overlay": true, "showLabel": true }
```

## Lokale Vorschau

`demo.html` im Browser öffnen. Die Seite simuliert SAC mit Beispieldaten und enthält das Styling-Panel.
Dort kann man Abstände ausprobieren und das resultierende `measureSettings`-JSON direkt übernehmen.

## Hinweise / Grenzen

* Das Widget zeichnet das Diagramm selbst, Standard-Diagrammfunktionen von SAC (Varianzen, Ranking, Linked Analysis, Kommentare) sind daher nicht enthalten.
* Zahlen werden aus den Rohwerten formatiert (Skalierung und Dezimalstellen im Styling-Panel), nicht aus dem SAC-Zahlenformat.
* Beschriftungen überlagerter Balken werden innen am Balkenende angezeigt, wenn sie hineinpassen. Andernfalls zeigt der Tooltip den Wert.
