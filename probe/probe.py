import json, re, collections, requests
s = requests.Session(); s.headers["User-Agent"] = "Mozilla/5.0 Chrome/131.0"
r = s.get("https://www.marktguru.de/", timeout=25)
conf = json.loads(re.findall(r'<script\stype="application/json">(.*?)</script>', r.text, re.S)[-1])["config"]
h = {"x-apikey": conf["apiKey"], "x-clientkey": conf["clientKey"]}
def q(**p):
    r = s.get("https://api.marktguru.de/api/v1/offers/search", headers=h, params={"as": "web", "q": "Käse", "zipCode": "50668", "limit": 300, **p}, timeout=30)
    d = r.json(); return len(r.content), d.get("totalResults"), collections.Counter(a["name"] for o in d.get("results") or [] for a in o["advertisers"]).most_common(5)
print("ohne", q())
print("komma", q(retailers="126802,126765"))
print("doppelt", s.get("https://api.marktguru.de/api/v1/offers/search", headers=h, params=[("as","web"),("q","Käse"),("zipCode","50668"),("limit",300),("retailers","126802"),("retailers","126765")]).json().get("totalResults"))
print("unit samples:")
d = s.get("https://api.marktguru.de/api/v1/offers/search", headers=h, params={"as":"web","q":"Eier","zipCode":"50668","limit":100}).json()
print(collections.Counter((o.get("unit") or {}).get("shortName") for o in d["results"]))
for o in d["results"][:8]: print(o["product"]["name"], o["price"], o.get("referencePrice"), o.get("unit"), o.get("volume"), o.get("quantity"))
