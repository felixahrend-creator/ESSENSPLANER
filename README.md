# Essensplaner

Eiweißreiche Rezeptvorschläge, Wochenplan (Mittag + Abend, Meal-Prep) und Einkaufsliste mit Zwischeneinkauf.

- **App:** `index.html`, `app.js`, `style.css`. Läuft komplett im Browser über GitHub Pages. Plan, Einstellungen und Vorrat liegen nur im Browser (localStorage).
- **Rezepte:** `scraper/scrape.py` sammelt jeden Sonntag per GitHub Actions (`.github/workflows/scrape.yml`) neue Rezepte von den Seiten in `scraper/sources.json` und schreibt sie nach `data/recipes.json`. Nur Rezepte mit Nährwerten werden übernommen.
- Manuell starten: Actions → „Rezepte einsammeln“ → Run workflow.

## Als App aufs Handy

Die Seite ist eine installierbare Web-App (PWA): In Chrome auf Android die Seite öffnen und „App installieren“ bzw. ⋮ → „Zum Startbildschirm hinzufügen“ wählen. Sie startet dann ohne Browserleiste und funktioniert auch offline (`sw.js`). Persönliche Daten liegen pro Gerät; übertragen lassen sie sich unter Einstellungen → Daten (senden, als Datei, oder als Text kopieren/einfügen).

## Automatische Sicherung (GitHub-Gist)

Unter Einstellungen → „Automatische Sicherung“ lässt sich ein GitHub-Token (nur Recht `gist`) eintragen. Die App legt dann einen privaten Gist `essensplaner-daten.json` an, lädt Änderungen nach ein paar Sekunden hoch und holt beim Öffnen den neuesten Stand (`sync.js`). Haben zwei Geräte gleichzeitig Änderungen, gewinnt die zuletzt geänderte. Das Token liegt nur im Browser des Geräts und ist nicht Teil des Exports.
