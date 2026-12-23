"""Einmaliger Test: welche Preis-/Angebotsquellen sind aus GitHub Actions erreichbar?"""
import re
import requests

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      "Accept-Language": "de-DE,de;q=0.9", "Accept": "text/html,application/json;q=0.9,*/*;q=0.8"}
s = requests.Session(); s.headers.update(UA)
out = []


def probe(name, url, headers=None, show=300, params=None):
    try:
        r = s.get(url, headers=headers or {}, params=params, timeout=25)
        print(f"\n=== {name}\n{r.status_code} {len(r.text)} bytes final={r.url}\nserver={r.headers.get('server')} ct={r.headers.get('content-type')}")
        print(r.text[:show].replace("\n", " "))
        out.append((name, r.status_code, len(r.text))); return r
    except Exception as e:
        print(f"\n=== {name}\nFEHLER {e}"); out.append((name, "ERR", 0)); return None


# ---------- REWE ----------
probe("REWE Startseite", "https://www.rewe.de/")
probe("REWE Shop Suche (HTML)", "https://shop.rewe.de/productList?search=haehnchenbrustfilet")
probe("REWE Shop API products", "https://shop.rewe.de/api/products?search=haehnchenbrustfilet&objectsPerPage=5", headers={"Accept": "application/json"})
probe("REWE Angebote-Seite", "https://www.rewe.de/angebote/")
probe("REWE Markt-Suche API", "https://www.rewe.de/api/marketsearch?searchTerm=10115", headers={"Accept": "application/json"})
probe("REWE mobile API offers", "https://mobile-api.rewe.de/api/v3/all-offers?marketCode=431022")

# ---------- PENNY ----------
r = probe("Penny Angebote", "https://www.penny.de/angebote", show=200)
if r is not None and r.ok:
    for pat in [r'__NEXT_DATA__', r'"price"', r'data-price', r'€', r'\.rest/', r'api\.penny']:
        print("  muster", pat, len(re.findall(pat, r.text)))
    print("  urls:", sorted(set(re.findall(r'https?://[^"\'\s<>]*(?:api|rest|offer)[^"\'\s<>]*', r.text)))[:20])
    print("  rel:", sorted(set(re.findall(r'["\'](/[^"\'\s<>]*(?:api|rest|offer)[^"\'\s<>]*)', r.text)))[:20])
probe("Penny API offers", "https://www.penny.de/.rest/offers/", headers={"Accept": "application/json"})
probe("Penny api.penny.de", "https://api.penny.de/api/offers", headers={"Accept": "application/json"})

# ---------- Marktguru ----------
r = probe("Marktguru Startseite", "https://www.marktguru.de/", show=150)
keys = {}
if r is not None and r.ok:
    for k in ["apiKey", "clientKey"]:
        mm = re.search(k + r'"\s*:\s*"([^"]+)"', r.text)
        if mm: keys[k] = mm.group(1)
    print("  keys gefunden:", list(keys))
if keys:
    h = {"x-apikey": keys.get("apiKey", ""), "x-clientkey": keys.get("clientKey", ""), "Accept": "application/json"}
    for q in ["Hähnchen", "Hackfleisch", "Magerquark"]:
        r = probe(f"Marktguru API Suche {q}", "https://api.marktguru.de/api/v1/offers/search",
                  headers=h, params={"as": "web", "q": q, "zipCode": "10115", "limit": 100}, show=150)
        if r is not None and r.ok:
            res = r.json().get("results", [])
            print("  Treffer:", r.json().get("totalResults"), "Händler:", sorted({a.get("name") for o in res for a in o.get("advertisers", [])}))
            for o in res:
                ret = [a.get("name") for a in o.get("advertisers", [])]
                if any(x and ("REWE" in x.upper() or "PENNY" in x.upper()) for x in ret):
                    print("   ", ret, o.get("product", {}).get("name"), o.get("price"), o.get("referencePrice"), (o.get("unit") or {}).get("shortName"), o.get("validityDates"))

# ---------- kaufDA ----------
probe("kaufDA Penny", "https://www.kaufda.de/Geschaefte/Penny", show=150)

# ---------- Open Prices ----------
for m in ["REWE", "Penny"]:
    r = probe(f"Open Prices {m}", "https://prices.openfoodfacts.org/api/v1/prices", params={"location_osm_name__like": m, "size": 5, "order_by": "-date"}, show=150)
    if r is not None and r.ok:
        print("  total:", r.json().get("total"))
        for p in r.json().get("items", [])[:5]:
            print("   ", p.get("date"), p.get("price"), (p.get("product") or {}).get("product_name"), (p.get("location") or {}).get("osm_address_city"))

print("\n\nZUSAMMENFASSUNG")
for n, c, l in out: print(f"{c!s:>4}  {l:>8}  {n}")
