"""Testet Kandidaten-Quellen aus GitHub Actions: erreichbar? Sitemap? Rezepte mit Naehrwerten?"""
import random, re, sys, json
from pathlib import Path
from urllib.parse import urljoin
sys.path.insert(0, str(Path(__file__).parent))
import scrape  # noqa
from recipe_scrapers import scrape_html

SITES = sys.argv[1:] or json.loads(Path(__file__).with_name("probe_sites.json").read_text())

def sample_urls(base):
    try:
        robots = scrape.fetch(urljoin(base, "/robots.txt"))
        queue = re.findall(r"(?im)^sitemap:\s*(\S+)", robots)
    except Exception as e:
        print(f"  robots: {e}")
        queue = []
    queue += [urljoin(base, "/sitemap.xml"), urljoin(base, "/sitemap_index.xml")]
    seen, urls, files = set(), [], 0
    while queue and files < 8 and len(urls) < 3000:
        queue.sort(key=lambda u: 0 if re.search(r"recipe|rezept|post", u, re.I) else 1)
        sm = queue.pop(0)
        if sm in seen: continue
        seen.add(sm)
        try: xml = scrape.fetch(sm)
        except Exception as e:
            print(f"  sitemap {sm}: {e}"); continue
        files += 1
        for loc in re.findall(r"<loc>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</loc>", xml):
            loc = loc.strip()
            if loc.endswith(".xml") or ".xml?" in loc or "sitemap" in loc.lower():
                if not re.search(r"image|video|tag|author|category|page-sitemap", loc, re.I):
                    queue.append(loc)
            else:
                urls.append((sm, loc))
    return urls

for base in SITES:
    print(f"\n######## {base}")
    try:
        scrape.fetch(base); print("  Startseite OK")
    except Exception as e:
        print(f"  Startseite FEHLER: {e}")
    urls = sample_urls(base)
    rec_urls = [u for sm, u in urls if re.search(r"recipe|rezept", sm + u, re.I)] or [u for _, u in urls]
    print(f"  {len(urls)} Sitemap-URLs, {len(rec_urls)} rezeptartig; Beispiele: {rec_urls[:3]}")
    random.seed(1); pick = random.sample(rec_urls, min(6, len(rec_urls)))
    ok = 0
    for u in pick:
        try:
            html = scrape.fetch(u)
            s = scrape_html(html, org_url=u, supported_only=False)
            nut = scrape.safe(s.nutrients, {}) or {}
            ing = scrape.safe(s.ingredients, []) or []
            print(f"  {u}\n     ing={len(ing)} kcal={nut.get('calories')} p={nut.get('proteinContent')} yields={scrape.safe(s.yields)}")
            if nut.get("proteinContent"): ok += 1
        except Exception as e:
            print(f"  {u}\n     FEHLER {type(e).__name__}: {str(e)[:120]}")
    print(f"  ==> {base}: {ok}/{len(pick)} mit Eiweißangabe")
