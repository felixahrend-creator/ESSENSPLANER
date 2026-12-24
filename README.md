# Essensplaner

Eiweißreiche Rezeptvorschläge, Wochenplan (Mittag + Abend, Meal-Prep) und Einkaufsliste mit Zwischeneinkauf.

- **App:** `index.html`, `app.js`, `style.css`. Läuft komplett im Browser über GitHub Pages. Plan, Einstellungen, Vorrat und Bibliothek liegen nur im Browser (localStorage).
- **Bibliothek** (`library.js`): Rezepte merken, eigene Rezepte mit Nährwerten anlegen, Rezepte nach dem Kochen bewerten (Sterne, Notiz, Koch-Datum) und anpassen. Gemerkte Rezepte werden als Kopie gespeichert und bleiben, auch wenn sie aus `recipes.json` verschwinden.
- **Preise** (`prices.js`): grobe Schätzung pro Mahlzeit nach verbrauchter Menge über eine Tabelle typischer Supermarktpreise; eigene Preise lassen sich in der Einkaufsliste eintragen. Vorrat zählt in der Einkaufsliste nicht mit. Fehlen im Rezept zu viele Mengen (z.B. beim Fleisch), steht dort „Preis unbekannt“ statt einer zu niedrigen Zahl; solche Rezepte kommen beim Sortieren nach Preis ans Ende und fallen bei einem Höchstpreis raus.
- **Zutaten** (`zutaten.js`): bereinigt die Zutatenlisten der Quellen (doppelte Blöcke, Überschriften, Hinweise) und übersetzt Zutaten per Wörterbuch in deutsche Einkaufsnamen, damit Gleiches zusammengezählt und in kaufbaren Mengen angezeigt wird. Läuft beim Laden in der App und im Workflow (`scraper/pruefen.js`). Unbekannte Zutaten behalten ihren Originalnamen; neue Schreibweisen einfach im Wörterbuch ergänzen.
- **Reste** (`reste.js`): Rezepte nach Zutaten suchen, die gerade übrig sind. Nutzt das Wörterbuch aus `zutaten.js`, damit „Kartoffeln“ auch „potatoes“ findet, plus Oberbegriffe wie „Pilze“ oder „Hähnchen“. Getrennt vom Vorrat; das automatische Füllen der Woche berücksichtigt die Reste nicht.
- **Vorrat** (`vorrat.js`): Eingabefeld in den Einstellungen für Zutaten, die immer im Haus sind. Schlägt Namen aus dem Wörterbuch vor und speichert denselben Schlüssel wie die Einkaufsliste.
- **Allergene** (`allergens.js`): erkennt die 14 EU-Hauptallergene und Laktose per Wortliste (deutsch/englisch) aus Zutaten, Titel und Zubereitung. Unsicheres (Brühe, Gewürzmischung, unvollständige Zutatenliste) wird extra ausgewiesen und standardmäßig ausgeblendet. Keine Garantie bei echten Allergien.
- **Angebote** (`angebote.js`): holt die Prospekt-Angebote von Marktguru direkt im Browser, für die Postleitzahl und die Märkte aus den Einstellungen (Standard: 50668, REWE und PENNY). Passt ein Angebot über das Wörterbuch eindeutig zu einer Zutat und liegt der Preis im plausiblen Bereich der Preistabelle, rechnet die App mit dem Angebotspreis; Rezepte zeigen die Ersparnis, und man kann nach „Angebote“ sortieren. Eigene Preise gehen vor. Angebote werden pro Gerät höchstens alle 12 Stunden neu geladen. Die öffentlichen Marktguru-Schlüssel holt `.github/workflows/angebote.yml` montags nach `data/marktguru.json`. Fällt Marktguru aus, rechnet die App einfach mit der Tabelle.
- **Filter:** Geänderte Filter und die Sortierung gelten erst nach „Rezepte suchen“, auch für den Wochenplan.
- **Vegetarisch:** Der Filter „nur vegetarisch“ erkennt Fleisch und Fisch auf Deutsch und Englisch aus Zutaten, Titel und Zubereitung (`vegetarisch.js`), im Zweifel streng. Gilt automatisch auch für neue und eigene Rezepte.
- **Zeitraum:** Der Plan geht über 1 bis 14 Tage (Standard 7). Beim Kürzen fallen spätere Gerichte weg (rückgängig machbar). Ab 8 Tagen gibt es einen zweiten Zwischeneinkauf.
- **Ersetzen:** Tauscht ein einzelnes Gericht im Plan gegen einen neuen Vorschlag, mit den angewendeten Filtern und der Kochzeit des Tages. Tage und Anzahl der Mahlzeiten bleiben.
- **Lückenfüller:** Im Wochenplan markierte Mahlzeiten bekommen beim automatischen Füllen nur sehr schnelle Gerichte (Höchstzeit einstellbar, Standard 15 Min). Die übrigen Filter gelten weiter.
- **Rezepte:** `scraper/scrape.py` sammelt jeden Sonntag per GitHub Actions (`.github/workflows/scrape.yml`) neue Rezepte von den Seiten in `scraper/sources.json` und schreibt sie nach `data/recipes.json`. Nur Rezepte mit Nährwerten werden übernommen.
- **Prüfung** (`scraper/pruefen.js`): läuft nach jedem Sammellauf über alle Rezepte, alte wie neue. Repariert Texte, Zutaten, Mengen, Eiweiß und Portionen, sortiert Doppeltes und Unplausibles aus (Regeln in `scraper/regeln.js`) und schreibt einen Bericht nach `data/pruefbericht.md`, auch mit den häufigsten unbekannten Zutaten. Neuer Fehler gefunden? Regel ergänzen und einen Fall in `scraper/test.js` dazuschreiben; die Tests laufen vor jedem Sammellauf und bei jedem Pull Request (`.github/workflows/pruefung.yml`). Nur ansehen: `node scraper/pruefen.js --dry`.
- Manuell starten: Actions → „Rezepte einsammeln“ → Run workflow.

## Als App aufs Handy

Die Seite ist eine installierbare Web-App (PWA): In Chrome auf Android die Seite öffnen und „App installieren“ bzw. ⋮ → „Zum Startbildschirm hinzufügen“ wählen. Sie startet dann ohne Browserleiste und funktioniert auch offline (`sw.js`). Persönliche Daten liegen pro Gerät; übertragen lassen sie sich unter Einstellungen → Daten (senden, als Datei, oder als Text kopieren/einfügen).

## Automatische Sicherung (GitHub-Gist)

Unter Einstellungen → „Automatische Sicherung“ lässt sich ein GitHub-Token (nur Recht `gist`) eintragen. Die App legt dann einen privaten Gist `essensplaner-daten.json` an, lädt Änderungen nach ein paar Sekunden hoch und holt beim Öffnen den neuesten Stand (`sync.js`). Haben zwei Geräte gleichzeitig Änderungen, gewinnt die zuletzt geänderte. Das Token liegt nur im Browser des Geräts und ist nicht Teil des Exports.
