"""Holt die öffentlichen Zugangsschlüssel der Marktguru-Schnittstelle von marktguru.de und schreibt sie
nach data/marktguru.json. Die App (angebote.js) braucht sie, um die Wochenangebote im Browser abzufragen;
marktguru.de selbst darf der Browser nicht lesen (CORS), die Schnittstelle schon.
Schreibt nur, wenn sich die Schlüssel geändert haben."""
import json, pathlib, re, sys, datetime
import requests

OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "marktguru.json"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"}

html = requests.get("https://www.marktguru.de/", headers=UA, timeout=30).text
blocks = re.findall(r'<script\s+type="application/json"[^>]*>(.*?)</script>', html, re.S)
conf = None
for b in reversed(blocks):
    try:
        c = json.loads(b).get("config") or {}
    except Exception:
        continue
    if c.get("apiKey") and c.get("clientKey"):
        conf = c
        break
if not conf:
    sys.exit("Keine Schlüssel auf marktguru.de gefunden (Seite geändert?)")

old = json.loads(OUT.read_text()) if OUT.exists() else {}
if old.get("apiKey") == conf["apiKey"] and old.get("clientKey") == conf["clientKey"]:
    print("Schlüssel unverändert.")
    sys.exit(0)

# Kurz prüfen, ob die Schlüssel funktionieren
r = requests.get("https://api.marktguru.de/api/v1/offers/search",
                 headers={**UA, "x-apikey": conf["apiKey"], "x-clientkey": conf["clientKey"]},
                 params={"as": "web", "q": "Milch", "zipCode": "50668", "limit": 5}, timeout=30)
r.raise_for_status()
OUT.write_text(json.dumps({"apiKey": conf["apiKey"], "clientKey": conf["clientKey"],
                           "updated": datetime.date.today().isoformat()}, indent=1) + "\n")
print("Schlüssel aktualisiert.")
