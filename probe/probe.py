"""Test: echte Marktguru-Antworten als Testdaten speichern (nur auf dem Test-Branch)."""
import json, pathlib, re, requests
root = pathlib.Path(__file__).resolve().parent.parent
keys = json.loads((root / "data/marktguru.json").read_text())
terms = re.search(r"const MG_TERMS = \[(.*?)\];", (root / "angebote.js").read_text(), re.S).group(1)
terms = list(dict.fromkeys(re.findall(r'"([^"]+)"', terms)))
out = root / "probe/fixture"; out.mkdir(parents=True, exist_ok=True)
h = {"x-apikey": keys["apiKey"], "x-clientkey": keys["clientKey"], "User-Agent": "Mozilla/5.0"}
for i, q in enumerate(terms):
    p = {"as": "web", "q": q, "zipCode": "50668", "limit": 300}
    if i: p["retailers"] = "126765,126802"
    r = requests.get("https://api.marktguru.de/api/v1/offers/search", headers=h, params=p, timeout=30)
    d = r.json()
    for o in d.get("results") or []:
        o.pop("externalTrackings", None); o.pop("externalTrackingUrls", None)
    (out / f"{i:02d}.json").write_text(json.dumps({"q": q, "data": d}, ensure_ascii=False))
    print(q, r.status_code, d.get("totalResults"))
