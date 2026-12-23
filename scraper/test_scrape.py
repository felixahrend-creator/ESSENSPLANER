"""Tests für das Einlesen der Webseiten: python scraper/test_scrape.py (läuft vor jedem Sammellauf)."""
import json
import sys

import scrape as S

fails = []


def eq(name, got, want):
    if got != want:
        fails.append(f"{name}: {got!r} statt {want!r}")


eq("kcal deutsch", S.kcal_num("1.234 kcal"), 1234)
eq("kcal englisch", S.kcal_num("1,234 calories"), 1234)
eq("kcal Kommazahl", S.kcal_num("512,5 kcal"), 512.5)
eq("kcal drei Nachkommastellen", S.kcal_num("512.345 kcal"), 512.3)
eq("kcal leer", S.kcal_num(None), None)
eq("Gramm", S.grams("29.125 g"), 29.1)
eq("Gramm Komma", S.grams("12,5 g"), 12.5)
eq("Gramm aus Milligramm", S.grams("500 mg"), 0.5)
eq("Gramm als Zahl", S.grams(31), 31)
eq("Gramm leer", S.grams(None), None)
eq("Natrium in g", S.milligrams("1.2 g"), 1200)
eq("Natrium in mg", S.milligrams("890 mg"), 890)


def page(**over):
    data = {
        "@context": "https://schema.org", "@type": "Recipe", "name": "Hähnchen mit Reis", "recipeYield": "4 Portionen",
        "recipeIngredient": ["4 Hähnchenbrustfilets (à 150 g)", "300 g Reis"],
        "recipeInstructions": [{"@type": "HowToStep", "text": "Alles kochen und servieren."}],
        "nutrition": {"@type": "NutritionInformation", "calories": "520 kcal", "proteinContent": "45 g"},
    }
    data.update(over)
    return f'<html><head><script type="application/ld+json">{json.dumps(data)}</script></head><body></body></html>'


src = {"name": "Test", "lang": "de"}
rec, status = S.build_record("https://example.org/a", src, page())
eq("Rezept gelesen", status, "ok")
if rec:
    eq("Werte", (rec["servings"], rec["kcal"], rec["p"], len(rec["ing"])), (4, 520, 45, 2))
eq("ohne Portionszahl", S.build_record("https://example.org/b", src, page(recipeYield=""))[1], "keine Portionszahl")
eq("unsinnige Portionszahl", S.build_record("https://example.org/c", src, page(recipeYield="1500 g"))[1], "keine Portionszahl")
eq("ohne Nährwerte", S.build_record("https://example.org/d", src, page(nutrition={}))[1], "keine Nährwerte")


class Answer:
    def __init__(self, ctype):
        self.headers, self.content = {"Content-Type": ctype}, "Käse".encode("utf-8")
        self.text = self.content.decode("latin-1")

    def raise_for_status(self):
        pass


S.session.get = lambda url, timeout=0: Answer("text/html")
eq("Umlaute ohne Zeichensatz-Angabe", S.fetch("https://example.org/"), "Käse")

if fails:
    print("\n".join(fails))
    sys.exit(1)
print("Einlesen: alles in Ordnung")
