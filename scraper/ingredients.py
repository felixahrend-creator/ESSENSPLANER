"""Zerlegt Zutaten-Texte ("500 g Rinderhack", "2 cups rice") in Menge, Einheit und Name.

Englische Einheiten werden soweit sinnvoll in metrische umgerechnet, damit die
Einkaufsliste gleiche Zutaten zusammenfassen kann.
"""

import re

FRACTIONS = {
    "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75,
    "⅕": 0.2, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875,
}

# Einheit (klein geschrieben) -> (Ziel-Einheit, Faktor)
UNITS = {
    "g": ("g", 1), "gr": ("g", 1), "gramm": ("g", 1), "gram": ("g", 1), "grams": ("g", 1),
    "kg": ("g", 1000), "kilo": ("g", 1000), "kilogramm": ("g", 1000),
    "ml": ("ml", 1), "milliliter": ("ml", 1),
    "l": ("ml", 1000), "liter": ("ml", 1000), "litre": ("ml", 1000), "liters": ("ml", 1000),
    "cl": ("ml", 10), "dl": ("ml", 100),
    "el": ("EL", 1), "essl": ("EL", 1), "esslöffel": ("EL", 1),
    "tbsp": ("EL", 1), "tbs": ("EL", 1), "tablespoon": ("EL", 1), "tablespoons": ("EL", 1),
    "tl": ("TL", 1), "teel": ("TL", 1), "teelöffel": ("TL", 1),
    "tsp": ("TL", 1), "teaspoon": ("TL", 1), "teaspoons": ("TL", 1),
    "cup": ("ml", 240), "cups": ("ml", 240), "tasse": ("ml", 240), "tassen": ("ml", 240),
    "oz": ("g", 28.35), "ounce": ("g", 28.35), "ounces": ("g", 28.35),
    "lb": ("g", 453.6), "lbs": ("g", 453.6), "pound": ("g", 453.6), "pounds": ("g", 453.6),
    "stk": ("Stk", 1), "stück": ("Stk", 1), "st": ("Stk", 1), "piece": ("Stk", 1), "pieces": ("Stk", 1),
    "dose": ("Dose", 1), "dosen": ("Dose", 1), "can": ("Dose", 1), "cans": ("Dose", 1), "tin": ("Dose", 1),
    "pck": ("Pck", 1), "päckchen": ("Pck", 1), "packung": ("Pck", 1), "pkg": ("Pck", 1),
    "package": ("Pck", 1), "packages": ("Pck", 1),
    "bund": ("Bund", 1), "bunch": ("Bund", 1),
    "zehe": ("Zehe", 1), "zehen": ("Zehe", 1), "zehe/n": ("Zehe", 1), "clove": ("Zehe", 1), "cloves": ("Zehe", 1),
    "prise": ("Prise", 1), "prisen": ("Prise", 1), "pinch": ("Prise", 1),
    "scheibe": ("Scheibe", 1), "scheiben": ("Scheibe", 1), "slice": ("Scheibe", 1), "slices": ("Scheibe", 1),
    "becher": ("Becher", 1), "glas": ("Glas", 1), "jar": ("Glas", 1),
    "handvoll": ("Handvoll", 1), "handful": ("Handvoll", 1),
    "msp": ("Msp", 1), "schuss": ("Schuss", 1), "spritzer": ("Schuss", 1), "dash": ("Schuss", 1),
}

NUM = r"(?:\d+\s+\d+/\d+|\d+[.,]\d+|\d+\s*/\s*\d+|\d+(?:\s+[½⅓⅔¼¾⅕⅛⅜⅝⅞])?|[½⅓⅔¼¾⅕⅛⅜⅝⅞])"
QTY_RE = re.compile(r"^\s*(" + NUM + r")(?:\s*(?:-|–|bis|to)\s*(" + NUM + r"))?\s*")
FL_OZ_RE = re.compile(r"^fl\.?\s*oz\.?\s+", re.I)


def _num(s):
    s = s.strip().replace(",", ".")
    m = re.match(r"^(\d+)\s+(\d+)/(\d+)$", s)
    if m and int(m.group(3)):
        return int(m.group(1)) + int(m.group(2)) / int(m.group(3))
    m = re.match(r"^(\d+)\s+([½⅓⅔¼¾⅕⅛⅜⅝⅞])$", s)
    if m:
        return int(m.group(1)) + FRACTIONS[m.group(2)]
    if s in FRACTIONS:
        return FRACTIONS[s]
    if "/" in s:
        a, b = s.split("/")
        try:
            return float(a) / float(b)
        except (ValueError, ZeroDivisionError):
            return None
    try:
        return float(s)
    except ValueError:
        return None


def normalize_name(name):
    n = name.lower()
    n = re.sub(r"\(.*?\)", " ", n)          # Klammern wie "Zwiebel(n)" oder "(ca. 200 g)"
    n = n.split(",")[0]                       # "Zwiebel, gewürfelt" -> "zwiebel"
    n = re.sub(r"\b(of|frisch|frische|frischer|fresh|large|medium|small|groß|große|großer|klein|kleine|kleiner|mittelgroße|mittelgroßer)\b", " ", n)
    n = re.sub(r"[^a-zäöüß0-9 ]", " ", n)
    return re.sub(r"\s+", " ", n).strip()


def parse_ingredient(text):
    """Gibt dict mit t (Originaltext), q (Menge oder None), u (Einheit oder ""), n (Name), k (Schlüssel)."""
    raw = re.sub(r"\s+", " ", (text or "")).strip()
    rest = raw
    qty = None
    m = QTY_RE.match(rest)
    if m:
        qty = _num(m.group(1))
        rest = rest[m.end():]
    unit = ""
    factor = 1
    fm = FL_OZ_RE.match(rest)
    if fm:
        unit, factor = "ml", 29.57
        rest = rest[fm.end():]
    else:
        um = re.match(r"^([A-Za-zÄÖÜäöüß/]+)\.?(?=\s|$)", rest)
        if um and um.group(1).lower() in UNITS:
            unit, factor = UNITS[um.group(1).lower()]
            rest = rest[um.end():]
    rest = re.sub(r"^\s*(of\s+)", "", rest).strip()
    if qty is not None:
        qty = round(qty * factor, 2)
    name = rest or raw
    return {"t": raw, "q": qty, "u": unit, "n": name, "k": normalize_name(name)}


if __name__ == "__main__":
    for s in ["500 g Rinderhack", "1 Zwiebel(n)", "2 EL Olivenöl", "1 ½ cups cooked rice",
              "2-3 Zehen Knoblauch", "1 lb boneless chicken breast, cubed", "Salz und Pfeffer",
              "0,5 Liter Gemüsebrühe", "1/2 tsp cumin", "8 fl oz chicken broth", "2 large eggs",
              "1 Dose Kidneybohnen (ca. 400 g)"]:
        print(parse_ingredient(s))
