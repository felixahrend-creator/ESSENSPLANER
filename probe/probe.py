"""Test 3: Marktguru – alle Angebote je PLZ abrufbar? CORS für die App?"""
import collections, json, re
import requests

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      "Accept-Language": "de-DE,de;q=0.9"}
s = requests.Session(); s.headers.update(UA)
ORIGIN = "https://felixahrend-creator.github.io"

r = s.get("https://www.marktguru.de/", headers={"Origin": ORIGIN}, timeout=25)
print("home CORS:", r.headers.get("access-control-allow-origin"))
cfg = re.findall(r'<script\stype="application/json">(.*?)</script>', r.text, re.S)
conf = json.loads(cfg[-1])["config"]
h = {"x-apikey": conf["apiKey"], "x-clientkey": conf["clientKey"], "Accept": "application/json"}
print("config keys:", list(conf.keys())[:30])

# CORS-Preflight
p = s.options("https://api.marktguru.de/api/v1/offers/search", headers={"Origin": ORIGIN, "Access-Control-Request-Method": "GET",
              "Access-Control-Request-Headers": "x-apikey,x-clientkey"}, timeout=25)
print("preflight:", p.status_code, {k: v for k, v in p.headers.items() if k.lower().startswith("access-control")})

def search(q, zip_, limit=1000, offset=0, **extra):
    r = s.get("https://api.marktguru.de/api/v1/offers/search", headers={**h, "Origin": ORIGIN},
              params={"as": "web", "q": q, "zipCode": zip_, "limit": limit, "offset": offset, **extra}, timeout=40)
    return r

for zip_, q in [("50668", "*"), ("50668", "a"), ("50668", "Käse"), ("10115", "Käse")]:
    r = search(q, zip_)
    print(f"\n=== Suche {q!r} {zip_}: {r.status_code} ACAO={r.headers.get('access-control-allow-origin')} {len(r.text)} bytes")
    if not r.ok: print(r.text[:300]); continue
    print(r.text[:200]); d = r.json(); res = d.get("results") or []
    if not res: continue
    print("total:", d.get("totalResults"), "geliefert:", len(res))
    print("retailers filter:", [(x["id"], x["name"], x["resultsCount"]) for x in d["filters"]["retailers"]][:40])
    print("categories filter:", [(x.get("id"), x.get("name"), x.get("resultsCount")) for x in d["filters"].get("categories", [])][:40])
    cnt = collections.Counter(a["name"] for o in res for a in o["advertisers"])
    print("in Ergebnissen:", cnt.most_common(15))
    if res:
        o = res[0]
        print("beispiel:", json.dumps({k: o[k] for k in o if k not in ("images", "externalTrackingUrls")}, ensure_ascii=False)[:1500])

# Paging + Händlerfilter serverseitig?
rid = None
r = search("Milch", "50668", limit=5)
for x in r.json()["filters"]["retailers"]:
    if x["name"].upper() == "PENNY": rid = x["id"]
print("\nPENNY id", rid)
for name, extra in [("retailerIds", {"retailerIds": rid}), ("retailers", {"retailers": rid}), ("retailerId", {"retailerId": rid}),
                    ("advertiserIds", {"advertiserIds": rid})]:
    r = search("Milch", "50668", limit=100, **extra)
    if r.ok:
        res = r.json()["results"]
        print(name, r.status_code, r.json().get("totalResults"), collections.Counter(a["name"] for o in res for a in o["advertisers"]).most_common(4))
    else:
        print(name, r.status_code, r.text[:150])
r = search("Käse", "50668", limit=20, offset=20)
print("offset 1000:", r.status_code, len(r.json().get("results", [])) if r.ok else r.text[:200])

# Leaflets / Händler-Endpunkte
for path in [f"retailers/{rid}/offers?zipCode=50668&limit=10", "retailers?as=web&zipCode=50668", f"leaflets/search?as=web&zipCode=50668&q=penny&limit=5"]:
    r = s.get("https://api.marktguru.de/api/v1/" + path, headers=h, timeout=25)
    print("\n", path, r.status_code, r.text[:400].replace("\n", " "))

# Typische Zutaten-Suchen für REWE/PENNY in Köln
for q in ["Hähnchenbrust", "Hähnchen", "Hackfleisch", "Quark", "Skyr", "Reis", "Nudeln", "Kartoffeln", "Lachs", "Eier", "Thunfisch", "Paprika", "Zwiebeln"]:
    r = search(q, "50668", limit=200)
    res = r.json().get("results", []) if r.ok else []
    hits = [(a["name"], o["product"]["name"], o["price"], o.get("referencePrice"), (o.get("unit") or {}).get("shortName"), o.get("description", "")[:40])
            for o in res for a in o["advertisers"] if a["name"].upper() in ("REWE", "PENNY")]
    print(f"\n{q}: {len(res)} gesamt, REWE/PENNY {len(hits)}")
    for x in hits[:6]: print("   ", x)
