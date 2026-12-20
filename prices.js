/* Grobe Preisschätzung. Eine Tabelle mit typischen Supermarktpreisen (Discounter, Deutschland, Ende 2026),
   die über den Zutaten-Schlüssel (z.B. "hähnchenbrustfilet") gefunden wird. Gerechnet wird immer nach
   verbrauchter Menge: 2 EL Sojasauce kosten anteilig ein paar Cent, nicht die ganze Flasche.
   Eigene Preise (state.prices) gehen vor. */
"use strict";

// [Muster, Angaben]. Reihenfolge zählt: das erste passende Muster gewinnt, deshalb stehen
// zusammengesetzte Wörter (Tomatenmark, Kokosmilch, Erdnussbutter …) vor den kurzen (Tomate, Milch, Butter).
// kg = Euro pro kg bzw. Liter · st = Gramm pro Stück · stk = Euro pro Stück (statt kg)
// bund = Gramm pro Bund · dose = Gramm pro Dose · pck = Gramm pro Packung
const W = "(^| )"; const E = "( |$)";
const PRICE_TABLE = [
  ["wasser|water|eiswürfel", { kg: 0 }],
  // Brühe: Pulver/Würfel teuer pro kg, fertige Brühe (in ml) billig
  ["brühpulver|brühe pulver|brühwürfel|bouillon cube|stock cube|bouillon pulver|brühe instant|gemüsebrühpulver", { kg: 12, st: 10, pck: 10 }],
  ["brühe|bouillon|broth|stock|fond", { kg: 0.4, dose: 400 }],
  ["demi glace", { kg: 20, pck: 30 }],
  // Pasten, Saucen, Öle, Säfte, Stärke
  ["tomatenmark|tomato paste", { kg: 4, pck: 70 }],
  ["getrocknete tomaten|sun dried|sundried", { kg: 15 }],
  ["passiert|passata|stückige tomaten|gehackte tomaten|crushed tomato|diced tomato|canned tomato|tomatensugo|tomatensauce|tomato sauce|marinara|pizzatomaten|dosentomaten|geschälte tomaten", { kg: 1.8 }],
  ["currypaste|curry paste", { kg: 15, pck: 50 }],
  ["pesto|basilikumpaste", { kg: 12, glas: 190 }],
  ["ajvar|miso|enchilada|salsa|pico de gallo|fischsauce|fish sauce|austernsauce|oyster sauce|hoisin|teriyaki", { kg: 8 }],
  ["sojasauce|sojasoße|soja sauce|soy sauce|tamari", { kg: 5 }],
  ["worcester", { kg: 8 }],
  ["sriracha|hot sauce|sambal|chilisauce|chili sauce|sweet chili|tabasco|harissa|gochujang", { kg: 9 }],
  ["ketchup|bbq|barbecue", { kg: 3 }],
  ["mayonnaise|mayo|remoulade|aioli|dressing", { kg: 4 }],
  ["senf|mustard", { kg: 3 }],
  ["balsamicocreme|balsamico creme|balsamic glaze", { kg: 8 }],
  ["gewürzgurke|essiggurke|cornichon|pickle", { kg: 4, glas: 350 }],
  ["essig|vinegar|balsamico", { kg: 3 }],
  ["avocadoöl|avocado oil", { kg: 15 }],
  ["olivenöl|olive oil", { kg: 10 , dens: 0.5 }],
  ["sesamöl|sesame oil", { kg: 12 }],
  ["cooking spray|kochspray", { kg: 10 }],
  ["öl|oil", { kg: 3 }],
  ["kokosmilch|coconut milk|kokoscreme|coconut cream", { kg: 4, dose: 400 }],
  ["erdnussbutter|peanut butter|mandelmus|tahini|tahin|sesampaste", { kg: 8 }],
  ["buttermilch|buttermilk", { kg: 1.5 }],
  ["butterschmalz|ghee", { kg: 12 }],
  ["zitronensaft|lemon juice", { kg: 3 }],
  ["limettensaft|lime juice", { kg: 6 }],
  ["orangensaft|orange juice", { kg: 2 }],
  ["stärke|starch|cornstarch|maizena", { kg: 3 }],
  ["backpulver|baking powder|natron|baking soda|hefe|yeast", { kg: 10, pck: 15 }],
  ["weißwein|rotwein|wein|wine|sherry|mirin|sake", { kg: 5 }],
  ["honig|honey", { kg: 8 }],
  ["ahornsirup|maple|agavendicksaft|agave", { kg: 20 }],
  ["kokoszucker|coconut sugar|brown sugar|brauner zucker", { kg: 5 , dens: 0.85 }],
  // Gewürze und getrocknete Kräuter
  ["paprikapulver|paprika edelsüß|paprika rosenscharf|smoked paprika|geräuchertes paprika|paprika powder", { kg: 30, pck: 10 , dens: 0.5 }],
  ["pulver|powder|gewürz|seasoning|spice|flakes|chiliflocken|chili flocken|pul biber|cumin|kreuzkümmel|kurkuma|turmeric|zimt|cinnamon|muskat|nutmeg|curry|garam masala|lorbeer|bay lea|nelke|piment|kardamom|cardamom|koriandersamen|fenchelsamen|cayenne|za atar|sumach|kräuter der provence|italienische kräuter|ras el hanout", { kg: 30, st: 1, pck: 10 , dens: 0.5 }],
  // Paprika und Chili als Gemüse (nach dem Pulver)
  ["bell pepper|red pepper( |$)|green pepper( |$)|yellow pepper|paprika|spitzpaprika|peperoni|poblano", { kg: 3.5, st: 160 , dens: 0.5 }],
  ["chili|jalapeñ|jalapen|chilischote|peperoncini", { kg: 10, st: 15 , dens: 0.5 }],
  ["pfeffer|pepper", { kg: 25, st: 1 }],
  [W + "(salz|salt|meersalz|sea salt)" + E, { kg: 0.6 }],
  // Fleisch, Fisch, Eier
  ["hähnchenbrust|hühnerbrust|hähnchenfilet|hähnchen filet|hähnchengeschnetzeltes|chicken breast|chicken tender|hähnchenschnitzel", { kg: 10, st: 180 , dens: 0.6 }],
  ["hähnchenschenkel|hähnchenkeule|hühnerkeule|chicken thigh|chicken leg|drumstick", { kg: 6, st: 150 }],
  ["hähnchen|hühnchen|huhn|hühner|chicken|poulet|geflügel", { kg: 8, st: 180 , dens: 0.6 }],
  ["putenbrust|putenschnitzel|putenfilet|turkey breast|putengeschnetzeltes", { kg: 12, st: 180 }],
  ["pute|truthahn|turkey", { kg: 10, st: 150 }],
  ["rinderhack|hackfleisch vom rind|rinderhackfleisch|ground beef|beef mince|minced beef", { kg: 11 }],
  [W + "(hack|faschiertes)|ground meat|mince( |$)", { kg: 9 }],
  ["rinderfilet|beef tenderloin|filet mignon", { kg: 45, st: 180 }],
  ["hüftsteak|rumpsteak|entrecote|steak|sirloin|flank|roastbeef", { kg: 28, st: 200 }],
  ["rind|beef|gulasch", { kg: 16, st: 200 }],
  ["schweinefilet|pork tenderloin", { kg: 13, st: 400 }],
  ["speck|bacon|pancetta|schinkenwürfel|guanciale", { kg: 14, sch: 15, pck: 125 }],
  ["schinken|" + W + "ham" + E + "|prosciutto|serrano", { kg: 22, sch: 15, pck: 100 }],
  ["chorizo|salami|wurst|sausage|bratwurst|würstchen|kabanos|mettwurst", { kg: 12, st: 100 }],
  ["schwein|pork|kotelett|schnitzel|nacken", { kg: 9, st: 180 }],
  ["lamm|lamb", { kg: 20, st: 150 }],
  ["lachs|salmon", { kg: 22, st: 125 }],
  ["thunfisch|tuna", { kg: 10, dose: 150 }],
  ["garnele|shrimp|prawn|scampi|krabben|gambas", { kg: 20 , st: 20 }],
  ["kabeljau|seelachs|dorsch|cod|pollock|tilapia|forelle|trout|zander|seehecht|seezunge|rotbarbe|hering|dorade|wolfsbarsch|fisch|fish|pangasius|alaska", { kg: 14, st: 125 }],
  ["jakobsmuschel|scallop|muschel|mussel|tintenfisch|calamar|squid", { kg: 30 }],
  ["tofu", { kg: 7, pck: 200 }],
  ["tempeh|seitan", { kg: 12, pck: 200 }],
  ["eiweiß|egg white|eiklar", { kg: 4, st: 33 }],
  [W + "(ei|eier|egg|eggs|eigelb|egg yolk|egg yolks)" + E, { stk: 0.3, st: 60 }],
  // Milchprodukte
  ["magerquark|quark|speisequark", { kg: 3, becher: 500 }],
  ["skyr", { kg: 4, becher: 450 }],
  ["hüttenkäse|cottage|körniger frischkäse", { kg: 5, becher: 200 }],
  ["griechischer joghurt|greek yogurt|greek yoghurt|griechisch", { kg: 4.5, becher: 500 }],
  ["joghurt|yogurt|yoghurt", { kg: 2, becher: 500 }],
  ["frischkäse|cream cheese|ricotta|mascarpone", { kg: 6, pck: 200 }],
  ["mozzarella|burrata", { kg: 8, st: 125, pck: 125 , dens: 0.45 }],
  ["feta|hirtenkäse|schafskäse|halloumi|grillkäse", { kg: 10, pck: 200 , dens: 0.5 }],
  ["parmesan|hartkäse|grana|pecorino|parmigiano", { kg: 18 , dens: 0.4 }],
  ["käse|cheese|cheddar|gouda|emmentaler|bergkäse|gruyere|edamer|monterey", { kg: 10, sch: 25 , dens: 0.45 }],
  ["saure sahne|sauerrahm|schmand|crème fraîche|creme fraiche|cr me fra che|sour cream|crème|creme", { kg: 4.5, becher: 200 }],
  ["sahne|cream|rahm", { kg: 4, becher: 200 }],
  ["milch|milk|drink", { kg: 1.1 }],
  ["butter(?!nut|milch|milk|schmalz)|margarine", { kg: 9 }],
  // Beilagen und Getreide
  ["süßkartoffel|sweet potato|süsskartoffel", { kg: 3, st: 300 , dens: 0.5 }],
  ["kartoffel|potato|drillinge", { kg: 1.5, st: 150 , dens: 0.5 }],
  ["gnocchi|schupfnudel", { kg: 4, pck: 500 }],
  ["cooked rice|cooked quinoa|gekochter reis|cooked brown rice|cooked white rice", { kg: 1, dens: 0.8 }],
  ["reis|rice|basmati|jasmin|risotto", { kg: 2.5 , dens: 0.8 }],
  ["quinoa", { kg: 8 , dens: 0.75 }],
  ["couscous|bulgur|hirse|polenta|graupen", { kg: 3 , dens: 0.75 }],
  ["nudel|pasta|spaghetti|penne|fusilli|orzo|tagliatelle|linguine|rigatoni|lasagne|makkaroni|macaroni|noodle|farfalle|tortellini|conchiglie|fettuccine|spätzle|ravioli|ramen|udon|mie nudel", { kg: 2.2, pck: 500 }],
  ["haferflocken|oats|oatmeal", { kg: 1.5 , dens: 0.4 }],
  ["semmelbrösel|paniermehl|panko|breadcrumb|bread crumb", { kg: 3 , dens: 0.45 }],
  ["mehl|flour", { kg: 0.8 , dens: 0.55 }],
  ["tortilla|wrap|fladenbrot|pita|naan|taco shell", { kg: 6, st: 60, pck: 400 }],
  ["brot|toast|bread|brötchen|burger bun|baguette|ciabatta|bagel", { kg: 4, st: 70, sch: 35 }],
  // Hülsenfrüchte
  ["sojasprossen|bean sprout|mungbohnensprossen|sprossen", { kg: 6, dens: 0.4 }],
  ["kichererbse|chickpea|garbanzo", { kg: 3 , dens: 0.65 }],
  ["linsen|lentil", { kg: 3 , dens: 0.65 }],
  ["grüne bohnen|buschbohnen|brechbohnen|green bean|prinzessbohnen|stangenbohnen", { kg: 6 , dens: 0.65 }],
  ["edamame", { kg: 8 , dens: 0.65 }],
  ["bohne|bean|kidney", { kg: 2.5 , dens: 0.65 }],
  ["zuckerschote|snap pea|snow pea|mangetout", { kg: 10 , dens: 0.65 }],
  ["erbse|peas?" + E, { kg: 3 , dens: 0.65 }],
  ["mais|corn", { kg: 3, dose: 285, st: 250 , dens: 0.65 }],
  // Kräuter, frisch oder getrocknet
  ["petersilie|parsley|koriander|cilantro|coriander|basilikum|basil|majoran|marjoram|kerbel|zaatar|schnittlauch|chive|dill|minze|mint|rosmarin|rosemary|thymian|thyme|oregano|salbei|sage|estragon|kräuter|herb|zitronengras|lemongrass", { kg: 30, st: 3, bund: 25, pck: 25 , dens: 0.2 }],
  // Gemüse
  ["frühlingszwiebel|lauchzwiebel|green onion|scallion|spring onion", { kg: 6, st: 15, bund: 100 , dens: 0.5 }],
  ["zwiebel|onion|schalotte|shallot", { kg: 1.5, st: 100 , dens: 0.5 }],
  ["knoblauch|garlic", { kg: 8, st: 5 }],
  ["karotte|möhre|mohrrübe|carrot", { kg: 1.2, st: 100, bund: 500 , dens: 0.5 }],
  ["tomate|tomato", { kg: 3, st: 100 , dens: 0.5 }],
  ["zucchini|courgette", { kg: 2.5, st: 250 , dens: 0.5 }],
  ["aubergine|eggplant", { kg: 3, st: 300 , dens: 0.5 }],
  ["brokkoli|broccoli|brokoli", { kg: 3, st: 400 , dens: 0.5 }],
  ["blumenkohl|cauliflower", { kg: 2.5, st: 800 , dens: 0.5 }],
  ["rosenkohl|brussels sprout", { kg: 4 , dens: 0.5 }],
  ["spinat|spinach|mangold|chard", { kg: 8 , dens: 0.15 }],
  ["rucola|arugula|rocket", { kg: 15, bund: 80 , dens: 0.15 }],
  ["gurke|cucumber", { kg: 2, st: 400 }],
  ["salat|greens|mesclun|watercress|kresse|lettuce|romaine|eisberg|kopfsalat|radicchio|endivie|chicorée", { kg: 8, st: 250 , dens: 0.15 }],
  ["champignon|pilz|mushroom|shiitake|egerling|kräuterseitling", { kg: 5 , dens: 0.3 }],
  ["lauch|porree|leek", { kg: 2.5, st: 300 , dens: 0.5 }],
  ["sellerie|celery|staudensellerie", { kg: 2.5, st: 50, bund: 500 , dens: 0.5 }],
  ["spargel|asparagus", { kg: 8, bund: 500 }],
  ["kürbis|pumpkin|squash|butternut", { kg: 2, st: 1000 , dens: 0.5 }],
  ["kohl|cabbage|wirsing|pak choi|bok choy|kale|grünkohl", { kg: 2, st: 1000 , dens: 0.5 }],
  ["rote bete|rote beete|beetroot|beets?" + E, { kg: 2, st: 150 , dens: 0.5 }],
  ["fenchel|fennel", { kg: 3, st: 300 , dens: 0.5 }],
  ["pastinake|petersilienwurzel|suppengrün|suppengemüse|steckrübe|topinambur|parsnip|turnip", { kg: 2, bund: 600, st: 150, dens: 0.5 }],
  ["radieschen|radish|rettich", { kg: 5, bund: 200, st: 15 , dens: 0.5 }],
  ["ingwer|ginger", { kg: 5, st: 30 }],
  ["oliven|olive|kapern|caper", { kg: 10, glas: 150 }],
  ["avocado", { stk: 1.0, st: 150 , dens: 0.5 }],
  // Obst
  ["zitrone|lemon", { stk: 0.5, st: 100 }],
  ["limette|lime", { stk: 0.4, st: 70 }],
  ["apfel|äpfel|apple", { kg: 2.5, st: 180 }],
  ["orange|mandarine", { kg: 2, st: 200 }],
  ["birne|pear|nektarine|pfirsich|peach|pflaume|plum|trauben|grape", { kg: 3, st: 150 }],
  ["banane|banana", { kg: 1.5, st: 120 }],
  ["mango", { stk: 1.5, st: 300 , dens: 0.5 }],
  ["ananas|pineapple", { kg: 3, st: 1000 , dens: 0.5 }],
  ["beere|berry|berries|himbeer|blaubeer|heidelbeer|erdbeer", { kg: 10 , dens: 0.6 }],
  ["rosine|raisin|cranberr|datteln|dates", { kg: 8 , dens: 0.6 }],
  // Nüsse, Kerne
  ["pinienkern|pine nut", { kg: 35 , dens: 0.6 }],
  ["sonnenblumenkern|kürbiskern|pumpkin seed|sunflower seed|leinsamen|chia", { kg: 5 , dens: 0.6 }],
  ["sesam|sesame", { kg: 8 , dens: 0.6 }],
  ["erdnuss|erdnüsse|peanut|cashew|walnuss|walnüsse|walnut|mandel|almond|haselnuss|hazelnut|pistazie|pistachio|pekannuss|pecan|nüsse|nuts", { kg: 14 , dens: 0.6 }],
  ["zucker|sugar|puderzucker", { kg: 1 , dens: 0.85 }],
  ["schokolade|chocolate|kakao|cocoa", { kg: 10 }],
];
const PRICE_RULES = PRICE_TABLE.map(([re, o]) => [new RegExp(re, "i"), o]);
const PRICE_FALLBACK = { kg: 6, stk: null, st: 100 };

const priceCache = new Map(); // Zutaten-Schlüssel -> Tabelleneintrag
function priceRule(key) {
  if (priceCache.has(key)) return priceCache.get(key);
  let hit = null;
  for (const [re, o] of PRICE_RULES) { if (re.test(key)) { hit = o; break; } }
  priceCache.set(key, hit);
  return hit;
}

// Menge in Gramm (bzw. ml, Dichte ~1) umrechnen
function gramsOf(q, u, o) {
  switch (u) {
    case "g": return q;
    case "ml": return q * (o.dens || 1);  // Tassen sind schon in ml umgerechnet; Blätter wiegen pro ml viel weniger
    case "EL": return q * 15 * (o.dens || 1);
    case "TL": return q * 5 * (o.dens || 1);
    case "Prise": return q * 0.4;
    case "Msp": return q * 0.3;
    case "Schuss": return q * 10;
    case "Handvoll": return q * 30;
    case "Zehe": return q * 5;
    case "Scheibe": return q * (o.sch || 25);
    case "Dose": return q * (o.dose || 400);
    case "Glas": return q * (o.glas || 300);
    case "Becher": return q * (o.becher || 200);
    case "Pck": return q * (o.pck || 200);
    case "Bund": return q * (o.bund || 250);
    default: return q * (o.st || 100); // Stk oder ohne Einheit
  }
}

/* Preis in Euro für eine Menge einer Zutat. Gibt { eur, known } zurück; known=false heißt:
   nicht in der Tabelle, mit einem Durchschnittspreis geschätzt. q == null (z.B. "Salz") kostet nichts. */
function ingredientPrice(key, q, u) {
  if (q == null || !(q > 0)) return { eur: 0, known: true };
  const rule = priceRule(key) || null;
  const o = rule || PRICE_FALLBACK;
  const own = state.prices && state.prices[key];
  const pieceUnit = u === "Stk" || u === "";
  if (own && own.e != null) {
    if (own.per === "Stk") {
      const pieces = pieceUnit ? q : gramsOf(q, u, o) / (o.st || 100);
      return { eur: pieces * own.e, known: true };
    }
    return { eur: gramsOf(q, u, o) / 1000 * own.e, known: true };
  }
  if (o.stk != null) {
    const pieces = pieceUnit ? q : gramsOf(q, u, o) / (o.st || 100);
    return { eur: pieces * o.stk, known: !!rule };
  }
  return { eur: gramsOf(q, u, o) / 1000 * o.kg, known: !!rule };
}

// Rezeptpreis pro Rezeptportion (Cache, wird bei Preisänderungen geleert)
const recipePriceCache = new Map();
function recipePrice(r) {
  if (recipePriceCache.has(r)) return recipePriceCache.get(r);
  let eur = 0, unknown = 0;
  for (const i of r.ing || []) {
    const key = i.k || String(i.n || "").toLowerCase();
    if (!key || i.q == null) continue;
    const p = ingredientPrice(key, i.q, i.u);
    eur += p.eur;
    if (!p.known) unknown++;
  }
  const res = { perServing: r.servings ? eur / r.servings : eur, unknown };
  recipePriceCache.set(r, res);
  return res;
}
function clearPriceCache() { recipePriceCache.clear(); }

// Preis einer Mahlzeit in deiner Portionsgröße
function mealPrice(r) { return recipePrice(r).perServing * factorFor(r); }
function fmtEur(x) { return x == null ? "–" : Number(x).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"; }
