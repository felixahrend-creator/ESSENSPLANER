# Essensplaner

Eiweißreiche Rezeptvorschläge, Wochenplan (Mittag + Abend, Meal-Prep) und Einkaufsliste mit Zwischeneinkauf.

- **App:** `index.html`, `app.js`, `style.css`. Läuft komplett im Browser über GitHub Pages. Plan, Einstellungen und Vorrat liegen nur im Browser (localStorage).
- **Rezepte:** `scraper/scrape.py` sammelt jeden Sonntag per GitHub Actions (`.github/workflows/scrape.yml`) neue Rezepte von den Seiten in `scraper/sources.json` und schreibt sie nach `data/recipes.json`. Nur Rezepte mit Nährwerten werden übernommen.
- Manuell starten: Actions → „Rezepte einsammeln“ → Run workflow.
