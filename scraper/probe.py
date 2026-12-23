"""Gezielter Test: Listenseite laden, Rezept-Links per Muster finden, 5 davon parsen."""
import re, sys, json
from pathlib import Path
from urllib.parse import urljoin
sys.path.insert(0, str(Path(__file__).parent))
import scrape  # noqa
from recipe_scrapers import scrape_html

SITES = json.loads(Path(__file__).with_name("probe_sites.json").read_text())
for page, pat in SITES:
    print(f"\n######## {page}")
    try:
        html = scrape.fetch(page)
    except Exception as e:
        print(f"  Listenseite FEHLER: {e}"); continue
    rx = re.compile(pat)
    links = []
    for h in re.findall(r'href=["\']([^"\'#]+)["\']', html):
        u = urljoin(page, h).split("?")[0]
        if rx.search(u) and u not in links:
            links.append(u)
    print(f"  {len(links)} Links; {links[:3]}")
    ok = 0
    for u in links[:5]:
        try:
            s = scrape_html(scrape.fetch(u), org_url=u, supported_only=False)
            nut = scrape.safe(s.nutrients, {}) or {}
            print(f"  {u}\n     ing={len(scrape.safe(s.ingredients, []) or [])} kcal={nut.get('calories')} p={nut.get('proteinContent')}")
            ok += bool(nut.get("proteinContent"))
        except Exception as e:
            print(f"  {u}\n     FEHLER {type(e).__name__}: {str(e)[:100]}")
    print(f"  ==> {page}: {ok}/{min(5, len(links))} mit Eiweißangabe")
try:
    print("\nrobots/sitemaps:")
    for b in ["https://www.penny.de", "https://www.ndr.de", "https://www.essen-und-trinken.de", "https://www.gutekueche.de", "https://fooby.ch", "https://www.yazio.com", "https://www.brigitte.de"]:
        try:
            r = scrape.fetch(b + "/robots.txt")
            print(b, re.findall(r"(?im)^sitemap:\s*(\S+)", r)[:6])
        except Exception as e:
            print(b, e)
except Exception:
    pass
