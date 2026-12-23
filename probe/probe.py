"""Zweiter Test: Inhalte der erreichbaren Quellen genauer ansehen."""
import json, re
import requests

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      "Accept-Language": "de-DE,de;q=0.9"}
s = requests.Session(); s.headers.update(UA)

# REWE Shop-API: Preise drin? Mehrere Suchbegriffe.
for q in ["haehnchenbrustfilet", "magerquark", "basmati reis", "kidneybohnen"]:
    r = s.get("https://www.rewe.de/shop/api/products", params={"search": q, "objectsPerPage": 5}, headers={"Accept": "application/json"}, timeout=25)
    print(f"\n=== REWE {q}: {r.status_code} {r.headers.get('content-type')}")
    try:
        d = r.json()
    except Exception:
        print(r.text[:300]); continue
    print("  keys:", list(d.keys()), "search keys:", list((d.get("search") or {}).keys()))
    txt = json.dumps(d, ensure_ascii=False)
    print("  preis-felder:", sorted(set(re.findall(r'"(\w*[Pp]rice\w*)"', txt)))[:15])
    for m in re.finditer(r'"(?:productName|title|name)"\s*:\s*"([^"]{3,80})"', txt):
        pass
    prods = []
    def walk(o):
        if isinstance(o, dict):
            if any(k in o for k in ("productName", "title")) and any("rice" in k for k in o):
                prods.append(o)
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(d)
    for p in prods[:5]:
        print("   ", {k: p[k] for k in p if k in ("productName", "title") or "rice" in k or k in ("grammage", "unit")})
    if not prods:
        print("  roh:", txt[:1500])

# Penny Angebote: Struktur der Preise im HTML
r = s.get("https://www.penny.de/angebote", timeout=25)
t = r.text
print(f"\n=== Penny {r.status_code} {len(t)}")
for m in list(re.finditer(r'"price"', t))[:3]:
    print("  ...", t[max(0, m.start()-600):m.start()+300].replace("\n", " "))
tiles = re.findall(r'<article[^>]*offer-tile[^>]*>(.*?)</article>', t, re.S)
print("  tiles:", len(tiles))
for tl in tiles[:8]:
    txt = re.sub(r'<[^>]+>', ' ', tl); txt = re.sub(r'\s+', ' ', txt).strip()
    print("   ", txt[:200])
print("  markt-hinweis:", re.findall(r'(?i)(markt[^<]{0,80}(?:wählen|auswählen|PLZ)[^<]{0,40})', t)[:3])
r = s.get("https://www.penny.de/.rest/market", headers={"Accept": "application/json"}, timeout=25)
print(f"\n=== Penny .rest/market {r.status_code} {r.headers.get('content-type')} {r.text[:300]}")

# Open Prices richtig gefiltert: Orte REWE/Penny in DE
for m in ["REWE", "PENNY"]:
    r = s.get("https://prices.openfoodfacts.org/api/v1/locations", params={"osm_name__like": m, "osm_address_country__like": "Deutschland", "size": 3}, timeout=25)
    print(f"\n=== Open Prices Orte {m}: {r.status_code}")
    try:
        d = r.json(); print("  total:", d.get("total"), [(x.get("osm_name"), x.get("osm_address_city"), x.get("price_count")) for x in d.get("items", [])])
    except Exception:
        print(r.text[:300])
