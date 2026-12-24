"""Sammelt Rezepte von den Seiten in sources.json und schreibt sie nach data/recipes.json.

Laeuft woechentlich ueber GitHub Actions. Jeder Lauf probiert pro Quelle eine begrenzte
Zahl neuer Rezept-Links aus und ergaenzt die bestehende Datenbank. Rezepte ohne
Naehrwerte oder offensichtliche Nicht-Hauptgerichte (Kuchen, Drinks ...) werden verworfen.
"""

import hashlib
import json
import os
import random
import re
import sys
import time
from datetime import date
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from recipe_scrapers import scrape_html

sys.path.insert(0, str(Path(__file__).parent))
from ingredients import parse_ingredient  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "recipes.json"
SEEN = ROOT / "data" / "seen.json"
SOURCES = Path(__file__).parent / "sources.json"

MAX_PER_SOURCE = int(os.environ.get("MAX_PER_SOURCE", "60"))
MAX_TOTAL = int(os.environ.get("MAX_TOTAL", "10000"))
DELAY = float(os.environ.get("DELAY", "1.5"))
MIN_PROTEIN = float(os.environ.get("MIN_PROTEIN", "15"))   # g pro Rezeptportion
MIN_KCAL = float(os.environ.get("MIN_KCAL", "150"))      # kcal pro Rezeptportion (darunter meist Beilage)
MIN_DENSITY = float(os.environ.get("MIN_DENSITY", "4"))    # g Eiweiß pro 100 kcal
VERBOSE = os.environ.get("VERBOSE") == "1"
# Zeitbudget: danach keine neuen Links mehr, damit vor dem Job-Timeout gespeichert wird
BUDGET_S = float(os.environ.get("MAX_MINUTES", "150")) * 60
START = time.time()


def out_of_time():
    return time.time() - START > BUDGET_S
ONLY = [s.strip().lower() for s in os.environ.get("ONLY_SOURCES", "").split(",") if s.strip()]

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept-Language": "de-DE,de;q=0.9,en;q=0.8",
}

EXCLUDE = re.compile(
    r"\b(dessert|kuchen|torte|tarte|cake|cupcake|cookie|cookies|keks|kekse|plätzchen|muffin|muffins|"
    r"brownie|brownies|smoothie|shake|drink|drinks|cocktail|getränk|eiscreme|ice cream|pudding|"
    r"marmelade|konfitüre|jam|brot backen|bread|brötchen|waffel|waffles|pancake|pancakes|granola|"
    r"müsli|porridge|overnight oats|dip|dressing|sauce selber|frosting|fudge|candy|bonbon)\b",
    re.I,
)

# Vegetarische Eiweißquellen im Link (ohne Fleisch/Fisch im selben Link)
VEG_HINT = re.compile(
    r"(vegetar|vegan|veggie|fleischlos|meatless|tofu|tempeh|seitan|paneer|halloumi|linsen|lentil|dal\b|dhal|"
    r"kichererbsen|chickpea|bohnen|beans?\b|edamame|quark|skyr|cottage|feta|eier|egg|omelet|frittata|"
    r"shakshuka|protein|eiweiß|eiweiss)",
    re.I,
)
MEAT_HINT = re.compile(
    r"(chicken|hähnchen|haehnchen|huhn|hühnchen|huehnchen|pute|turkey|beef|rind|steak|hack|mince|pork|"
    r"schwein|lamm|lamb|lachs|salmon|thunfisch|tuna|fisch|fish|garnelen|shrimp|prawn|cod|kabeljau|bacon|"
    r"speck|schinken|ham\b|sausage|wurst|chorizo|meat|fleisch|sea ?food|carnitas|barbacoa|birria)",
    re.I,
)

PROTEIN_HINT = re.compile(
    r"(chicken|hähnchen|haehnchen|huhn|hühnchen|huehnchen|pute|puten|turkey|beef|rind|steak|hack|"
    r"mince|ground|pork|schwein|lamm|lamb|lachs|salmon|thunfisch|tuna|fisch|fish|garnelen|shrimp|prawn|"
    r"cod|kabeljau|tofu|tempeh|linsen|lentil|kichererbsen|chickpea|bohnen|bean|quark|skyr|egg|eier|"
    r"protein|eiweiß|eiweiss|meal prep|chili|curry|bowl)",
    re.I,
)

# Lieblingsküche (Felix: mexikanisch) – solche Links werden pro Quelle zuerst probiert
FAVORITE_HINT = re.compile(
    r"(mexi|taco|burrito|enchilada|quesadilla|fajita|chili con carne|carnitas|barbacoa|tinga|pozole|"
    r"chipotle|tostada|chimichanga|birria|carne asada|al pastor|elote|tex mex|nacho|salsa verde|mole|"
    r"tamale|huevos rancheros|chilaquiles|sope|flauta|taquito)",
    re.I,
)

session = requests.Session()
session.headers.update(HEADERS)
_last_request = {}


def fetch(url, timeout=25):
    host = urlparse(url).netloc
    wait = DELAY - (time.time() - _last_request.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    _last_request[host] = time.time()
    r = session.get(url, timeout=timeout)
    r.raise_for_status()
    # Ohne Angabe der Seite nimmt requests Latin-1 an, dann wird aus "ä" ein "Ã¤"
    if "charset" not in r.headers.get("Content-Type", "").lower():
        try:
            return r.content.decode("utf-8")
        except UnicodeDecodeError:
            pass
    return r.text


def load_json(path, default):
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return default


def num(value):
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return round(float(value), 1)
    txt = str(value)
    m = re.search(r"\d{1,3}(?:\.\d{3})+(?!\d)", txt)   # 1.234 kcal (Tausenderpunkt)
    if m:
        return float(m.group(0).replace(".", ""))
    m = re.search(r"\d+(?:[.,]\d+)?", txt)
    return round(float(m.group(0).replace(",", ".")), 1) if m else None


def kcal_num(value):
    """Kalorien, auch mit Tausendertrennzeichen: "1,234 kcal" und "1.234 kcal" sind 1234."""
    m = re.search(r"(?<![\d.,])\d{1,3}[.,]\d{3}(?![\d.,]*\d)", str(value or ""))
    if m and float(re.sub(r"[.,]", "", m.group(0))) <= 5000:
        return float(re.sub(r"[.,]", "", m.group(0)))
    return decimal(value) if m else num(value)


def decimal(value):
    """Erste Zahl im Text, Punkt und Komma gelten beide als Dezimalzeichen ("29.125 g")."""
    m = re.search(r"\d+(?:[.,]\d+)?", str(value or ""))
    return round(float(m.group(0).replace(",", ".")), 1) if m else None


def grams(value):
    """Nährwert in g; Angaben in mg werden umgerechnet."""
    if re.search(r"\d\s*mg\b", str(value or ""), re.I):
        return round(num(value) / 1000, 1)
    return decimal(value)


def milligrams(value):
    """Natrium in mg; Angaben in g ("1.2 g") werden umgerechnet."""
    if re.search(r"\d\s*g\b", str(value or ""), re.I):
        return round(decimal(value) * 1000)
    return num(value)


def safe(fn, default=None):
    try:
        v = fn()
        return default if v in (None, "", []) else v
    except Exception:
        return default


# ---------------------------------------------------------------- Link-Suche

def links_from_page(url, pattern, lists=None):
    """Rezept-Links einer Seite; mit lists=[] werden dort auch weitere Übersichtsseiten gesammelt."""
    try:
        html = fetch(url)
    except Exception as e:
        print(f"    Seite nicht ladbar: {url} ({e})")
        return []
    found = []
    host = urlparse(url).netloc
    for href in re.findall(r'href=["\']([^"\'#]+)["\']', html):
        full = urljoin(url, href).split("?")[0]
        if pattern.match(full):
            if full not in found:
                found.append(full)
        elif lists is not None and urlparse(full).netloc == host and "rezept" in full.lower() and full not in lists:
            lists.append(full)
    print(f"    {len(found):4d} Links auf {url}")
    return found


CRAWL_PAGES = int(os.environ.get("CRAWL_PAGES", "30"))


def sitemap_urls(base, pattern, limit_files=40, limit_urls=6000):
    try:
        robots = fetch(urljoin(base, "/robots.txt"))
        queue = re.findall(r"(?im)^sitemap:\s*(\S+)", robots)
    except Exception:
        queue = []
    if not queue:
        queue = [urljoin(base, "/sitemap.xml"), urljoin(base, "/sitemap_index.xml")]
    seen_maps, urls, files = set(), [], 0
    while queue and files < limit_files and len(urls) < limit_urls:
        # Rezept- und Beitrags-Sitemaps zuerst
        queue.sort(key=lambda u: 0 if re.search(r"recipe|rezept|post", u, re.I) else 1)
        sm = queue.pop(0)
        if sm in seen_maps:
            continue
        seen_maps.add(sm)
        try:
            xml = fetch(sm, timeout=90)
        except Exception:
            continue
        files += 1
        for loc in re.findall(r"<loc>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</loc>", xml):
            loc = loc.strip()
            if loc.endswith(".xml") or ".xml?" in loc or "sitemap" in loc.lower():
                if not re.search(r"image|video|tag|author|category|page-sitemap", loc, re.I):
                    queue.append(loc)
            elif pattern.match(loc):
                urls.append(loc)
    print(f"    {len(urls):4d} Links aus {files} Sitemaps")
    return urls


def discover(source):
    pattern = re.compile(source["pattern"])
    seeds = []
    lists = [] if source.get("crawl") else None
    for s in source.get("seeds", []):
        seeds += links_from_page(s, pattern, lists)
    if lists:
        # Seiten ohne Sitemap: verlinkte Übersichtsseiten (eine Ebene tief) nach Rezepten absuchen
        random.shuffle(lists)
        for page in lists[:CRAWL_PAGES]:
            seeds += links_from_page(page, pattern)
    extra = []
    if source.get("sitemaps"):
        base = source.get("base") or "https://" + urlparse(source["seeds"][0]).netloc
        extra = sitemap_urls(base, pattern)
        random.shuffle(extra)
    # Sitemap-Links: Süßes/Drinks schon am Link aussortieren, eiweißreiche Zutaten zuerst
    extra = [u for u in extra if not EXCLUDE.search(slug_words(u))]
    # Reihenfolge: 1 Lieblingsküche, 2 andere eiweißreiche, ... (damit nicht nur Mexikanisches kommt), dann der Rest
    # Reihenfolge reihum: vegetarisch-eiweißreich, Lieblingsküche (mexikanisch), 2× sonstige eiweißreiche; dann der Rest
    veg, fav, prot, rest = [], [], [], []
    for u in extra:
        w = slug_words(u)
        if VEG_HINT.search(w) and not MEAT_HINT.search(w):
            veg.append(u)
        elif FAVORITE_HINT.search(w):
            fav.append(u)
        elif PROTEIN_HINT.search(w):
            prot.append(u)
        else:
            rest.append(u)
    mixed = []
    while veg or fav or prot:
        for q, n in ((veg, 1), (fav, 1), (prot, 2)):
            mixed += q[:n]
            del q[:n]
    extra = mixed + rest
    out, have = [], set()
    for u in seeds + extra:
        if u not in have:
            have.add(u)
            out.append(u)
    return out


def slug_words(url):
    return re.sub(r"[-_/]+", " ", urlparse(url).path)


# ---------------------------------------------------------------- Rezept lesen

def minutes(s):
    t = safe(s.total_time)
    if not t:
        t = (safe(s.prep_time, 0) or 0) + (safe(s.cook_time, 0) or 0)
    try:
        return int(t) if t else None
    except (TypeError, ValueError):
        return None


def complexity(n_ing, n_steps, time_min):
    score = n_ing / 6 + n_steps / 4 + (time_min or 30) / 45
    return 1 if score < 4 else (2 if score < 6.5 else 3)


def health(kcal, p, fib, sug, satf, sodium):
    h = 3.0
    if kcal and p:
        dens = p / kcal * 100
        h += 0.5 if dens >= 8 else (-0.5 if dens < 4 else 0)
    if fib is not None:
        h += 0.75 if fib >= 6 else (-0.5 if fib < 2 else 0)
    if sug is not None:
        h -= 0.75 if sug > 20 else 0
    if satf is not None:
        h -= 0.75 if satf > 12 else (0.25 * -1 if satf > 8 else 0)
    if sodium is not None:
        h -= 0.5 if sodium > 2000 else 0
    return max(1, min(5, round(h)))


def cuisine_text(v):
    if isinstance(v, (list, tuple)):
        v = ", ".join(str(x) for x in v)
    return str(v or "")[:80]


def build_record(url, source, html):
    s = scrape_html(html, org_url=url, supported_only=False)
    title = safe(s.title)
    ings = safe(s.ingredients, [])
    if not title or not ings:
        return None, "kein Rezept"
    nut = safe(s.nutrients, {}) or {}
    kcal = kcal_num(nut.get("calories"))
    p = grams(nut.get("proteinContent"))
    if not kcal or not p:
        if VERBOSE:
            print(f"      Nährwerte gelesen: {nut}")
        return None, "keine Nährwerte"
    yields_txt = safe(s.yields, "")
    servings = int(num(yields_txt) or 0)
    if not 1 <= servings <= 40:
        # geraten wäre jede Menge, die danach eingekauft wird, falsch
        return None, "keine Portionszahl"
    cat = safe(s.category, "") or ""
    kw = safe(s.keywords, []) or []
    if isinstance(kw, str):
        kw = [k.strip() for k in kw.split(",")]
    text = " ".join([title, str(cat), " ".join(kw[:15])])
    if EXCLUDE.search(text):
        return None, "kein Hauptgericht"
    if kcal < MIN_KCAL or kcal > 1800:
        return None, "kcal unplausibel"
    if p < MIN_PROTEIN or p / kcal * 100 < MIN_DENSITY:
        return None, "zu wenig Eiweiß"
    steps = safe(s.instructions_list, []) or []
    t = minutes(s)
    fib = grams(nut.get("fiberContent"))
    sug = grams(nut.get("sugarContent"))
    satf = grams(nut.get("saturatedFatContent"))
    sodium = milligrams(nut.get("sodiumContent"))
    rating = safe(s.ratings)
    try:
        rating = round(float(rating), 2) if rating is not None else None
    except (TypeError, ValueError):
        rating = None
    rec = {
        "id": hashlib.sha1(url.encode()).hexdigest()[:10],
        "url": url,
        "src": source["name"],
        "lang": source["lang"],
        "title": title.strip(),
        "img": safe(s.image),
        "servings": servings,
        "time": t,
        "kcal": kcal,
        "p": p,
        "c": grams(nut.get("carbohydrateContent")),
        "f": grams(nut.get("fatContent")),
        "fib": fib,
        "rating": rating,
        "ratingCount": safe(s.ratings_count),
        "cat": cat if isinstance(cat, str) else ", ".join(cat),
        "cuisine": cuisine_text(safe(s.cuisine, "")),
        "kw": kw[:12],
        "ing": [parse_ingredient(i) for i in ings],
        "steps": [st.strip() for st in steps if st and st.strip()],
        "cx": complexity(len(ings), len(steps), t),
        "health": health(kcal, p, fib, sug, satf, sodium),
        "added": date.today().isoformat(),
    }
    return rec, "ok"


# ---------------------------------------------------------------- Chefkoch (App-Schnittstelle)

CK_API = "https://api.chefkoch.de/v2"


def chefkoch_candidates(src):
    ids = []
    for q in src.get("queries", []):
        for offset in (0, 50):
            try:
                r = session.get(f"{CK_API}/recipes", params={"query": q, "limit": 50, "offset": offset}, timeout=25)
                r.raise_for_status()
                res = r.json().get("results", [])
            except Exception as e:
                print(f"    Suche '{q}' fehlgeschlagen: {e}")
                break
            for item in res:
                rid = (item.get("recipe") or item).get("id")
                if rid and rid not in ids:
                    ids.append(str(rid))
            time.sleep(DELAY)
            if len(res) < 50:
                break
    print(f"    {len(ids)} Rezept-IDs über die Suche")
    return ids


def chefkoch_record(rid, src, debug=False):
    r = session.get(f"{CK_API}/recipes/{rid}", timeout=25)
    r.raise_for_status()
    d = r.json()
    if debug:
        print("    Beispiel-Felder:", sorted(d.keys())[:40], "nutrition:", d.get("nutrition"))
    title = d.get("title")
    url = d.get("siteUrl") or f"https://www.chefkoch.de/rezepte/{rid}/"
    nut = d.get("nutrition") or {}
    kcal = num(nut.get("kCalories") or d.get("kCalories"))
    p = num(nut.get("proteinContent"))
    if not title or not kcal or not p:
        return None, "keine Nährwerte", url
    servings = max(1, min(int(d.get("servings") or 4), 16))
    ings = []
    for g in d.get("ingredientGroups") or []:
        for i in g.get("ingredients") or []:
            amount = i.get("amount") or 0
            unit = (i.get("unit") or "").strip()
            text = " ".join(x for x in [(f"{amount:g}" if amount else ""), unit, i.get("name") or "", i.get("usageInfo") or ""] if x).strip()
            ings.append(parse_ingredient(text))
    if not ings:
        return None, "kein Rezept", url
    if EXCLUDE.search(title) or kcal < 250 or kcal > 1800:
        return None, "kein Hauptgericht", url
    if p < MIN_PROTEIN or p / kcal * 100 < MIN_DENSITY:
        return None, "zu wenig Eiweiß", url
    steps = [x.strip() for x in re.split(r"\n\s*\n|\r\n\r\n", d.get("instructions") or "") if x.strip()]
    t = d.get("totalTime") or ((d.get("preparationTime") or 0) + (d.get("cookingTime") or 0)) or None
    img = None
    tpl = d.get("previewImageUrlTemplate")
    if tpl:
        img = tpl.replace("<format>", "crop-420x280")
    rating = (d.get("rating") or {}).get("rating")
    fib = None
    rec = {
        "id": hashlib.sha1(url.encode()).hexdigest()[:10], "url": url, "src": src["name"], "lang": "de",
        "title": title.strip(), "img": img, "servings": servings, "time": int(t) if t else None,
        "kcal": kcal, "p": p, "c": num(nut.get("carbohydrateContent")), "f": num(nut.get("fatContent")), "fib": fib,
        "rating": round(float(rating), 2) if rating else None,
        "ratingCount": (d.get("rating") or {}).get("numVotes"),
        "cat": "", "kw": [t_.get("name") if isinstance(t_, dict) else str(t_) for t_ in (d.get("tags") or [])][:12],
        "ing": ings, "steps": steps,
        "cx": complexity(len(ings), len(steps), t),
        "health": health(kcal, p, fib, None, None, None),
        "added": date.today().isoformat(),
    }
    return rec, "ok", url


def run_chefkoch(src, seen, recipes):
    stats = {}
    known = {u.rstrip("/").split("/rezepte/")[-1].split("/")[0] for u in list(seen) + list(recipes) if "chefkoch.de/rezepte/" in u}
    ids = [i for i in chefkoch_candidates(src) if i not in known]
    print(f"    {len(ids)} neue Kandidaten, probiere bis zu {MAX_PER_SOURCE}")
    for n, rid in enumerate(ids[:MAX_PER_SOURCE]):
        time.sleep(DELAY)
        url = f"https://www.chefkoch.de/rezepte/{rid}/"
        try:
            rec, status, url = chefkoch_record(rid, src, debug=(n == 0))
        except requests.HTTPError as e:
            rec, status = None, f"HTTP {e.response.status_code}"
        except Exception as e:
            rec, status = None, "Fehler: " + type(e).__name__
        stats[status] = stats.get(status, 0) + 1
        seen[f"https://www.chefkoch.de/rezepte/{rid}/"] = status
        if rec:
            recipes[rec["url"]] = rec
    return stats


# ---------------------------------------------------------------- Hauptprogramm

def is_transient(status):
    """Sperren (403/429), Serverfehler und Verbindungsprobleme hängen oft vom Actions-Rechner ab."""
    return status in ("HTTP 403", "HTTP 429") or status.startswith("HTTP 5") or status in (
        "Fehler: ConnectionError", "Fehler: ReadTimeout", "Fehler: ConnectTimeout", "Fehler: SSLError",
        "Fehler: ChunkedEncodingError", "Fehler: Timeout")


def done_before(seen, url):
    # "ok"-Links, deren Rezept nicht (mehr) in der Datenbank ist (z. B. wegen MAX_TOTAL), neu holen
    return url in seen and seen[url] != "ok" and not is_transient(seen[url])


def main():
    db = load_json(DATA, {"recipes": []})
    seen = load_json(SEEN, {})
    recipes = {r["url"]: r for r in db.get("recipes", [])}
    sources = json.loads(SOURCES.read_text(encoding="utf-8"))
    summary = []
    # Quellen mit wenig Rezepten zuerst (u. a. zuletzt gesperrte), damit sie nicht am Zeitbudget scheitern
    have = {}
    for r in recipes.values():
        have[r["src"]] = have.get(r["src"], 0) + 1
    sources.sort(key=lambda s: have.get(s["name"], 0))
    for src in sources:
        if ONLY and src["name"].lower() not in ONLY:
            continue
        if out_of_time():
            print(f"\n== {src['name']}: Zeitbudget aufgebraucht, kommt beim nächsten Lauf dran")
            continue
        print(f"\n== {src['name']}")
        if src.get("api") == "chefkoch":
            stats = run_chefkoch(src, seen, recipes)
            print(f"    Ergebnis: {stats}")
            summary.append((src["name"], stats))
            continue
        candidates = [u for u in discover(src) if not done_before(seen, u) and u not in recipes]
        print(f"    {len(candidates)} neue Kandidaten, probiere bis zu {MAX_PER_SOURCE}")
        stats = {}
        blocked_in_row = 0
        for url in candidates[:MAX_PER_SOURCE]:
            if out_of_time():
                print("    Zeitbudget aufgebraucht")
                break
            if blocked_in_row >= 5:
                print("    Seite blockt gerade, nächster Versuch beim nächsten Lauf")
                break
            try:
                html = fetch(url)
                rec, status = build_record(url, src, html)
            except requests.HTTPError as e:
                rec, status = None, f"HTTP {e.response.status_code}"
            except Exception as e:
                rec, status = None, "Fehler: " + type(e).__name__
            stats[status] = stats.get(status, 0) + 1
            if VERBOSE:
                print(f"      {status:18s} {url}")
            if is_transient(status):
                # Sperre oder Serverfehler: nicht merken, beim nächsten Lauf neu probieren
                blocked_in_row += 1
                continue
            blocked_in_row = 0
            seen[url] = status
            if rec:
                recipes[url] = rec
        print(f"    Ergebnis: {stats}")
        summary.append((src["name"], stats))

    recipes = {u: r for u, r in recipes.items() if r["p"] >= MIN_PROTEIN and r["p"] / r["kcal"] * 100 >= MIN_DENSITY}
    all_recipes = sorted(recipes.values(), key=lambda r: r["added"], reverse=True)[:MAX_TOTAL]
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps({
        "generated": date.today().isoformat(),
        "count": len(all_recipes),
        "alias": db.get("alias", {}),   # aussortierte Doppelte -> behaltenes Rezept (pruefen.js)
        "recipes": all_recipes,
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    SEEN.write_text(json.dumps(seen, ensure_ascii=False, indent=0), encoding="utf-8")

    print("\n== Zusammenfassung")
    for name, stats in summary:
        print(f"  {name:14s} {stats}")
    by_src = {}
    for r in all_recipes:
        by_src[r["src"]] = by_src.get(r["src"], 0) + 1
    print(f"  Datenbank: {len(all_recipes)} Rezepte {by_src}")


if __name__ == "__main__":
    main()
