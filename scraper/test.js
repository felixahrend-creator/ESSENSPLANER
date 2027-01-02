/* Prüft die Regeln, nach denen Rezepte bereinigt werden: node scraper/test.js
   Läuft vor jedem Sammellauf und bei jedem Pull Request. Für jeden gefundenen Fehler in einem Rezept
   kommt hier ein Fall dazu, damit er nicht wiederkommt. */
"use strict";
const K = require("./kern.js");
const Q = require("./regeln.js");
const { repair, check, helpers } = require("./pruefen.js");

let n = 0;
const fails = [];
function eq(name, got, want) {
  n++;
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a !== b) fails.push(`${name}\n    ist:  ${a}\n    soll: ${b}`);
}
function between(name, got, lo, hi) {
  n++;
  if (!(got >= lo && got <= hi)) fails.push(`${name}\n    ist:  ${got}\n    soll: ${lo} bis ${hi}`);
}
const lines = t => K.cleanIngredients([K.parseIngredient(t)]).map(K.normalizeIng);
const short = i => [i.q, i.u, K.shopNameOf(i).name].join(" ").replace(/^null/, "").replace(/ +/g, " ").trim();

// ---------------------------------------------------------------- Mengen, Einheiten, deutsche Einkaufsnamen
const INGREDIENTS = {
  "4 thick-cut bone-in pork chops (about 250g each)": ["1000 g Schweinekoteletts"],
  "4 Lachsfilet ( (a 150 g))": ["600 g Lachsfilet"],
  "1 (ca. 200 g) Hähnchenfilet": ["200 g Hähnchenbrustfilet"],
  "2 Becher (à 200 g) Schlagsahne": ["400 g Sahne"],
  "1 pork belly, skin on (800 - 1.2kg / 1.6 - 2.4 lb) (Note 1)": ["800 g Schweinebauch"],
  "2 (15-ounce) cans white beans": ["850.5 g Weiße Bohnen"],
  "2 Rib-Eye-Steaks, à ca. 300 g": ["600 g Rindersteak"],
  "450 unit Lamb Roasting Joint": ["450 g Lammkeule"],
  "1 drizzle olive oil": ["1 EL Olivenöl"],
  "1/2 c flour": ["120 ml Mehl"],
  "2 T olive oil": ["2 EL Olivenöl"],
  "½ x 400g tin black beans": ["0.5 Dose Schwarze Bohnen"],
  "3cm piece ginger": ["18 g Ingwer"],
  "about 10cm cucumber": ["130 g Gurken"],
  "1 cinnamon stick": ["1 Zimtstangen"],
  "6 flour tortillas": ["6 Weizentortillas"],
  "7-inch flour tortillas": ["Weizentortillas"],
  "Salt and pepper": ["Salz", "Pfeffer"],
  "1 tsp Aussie spice blend": ["1 TL Aussie spice blend"],
  "32 wooden toothpicks": [],
  // Ungewohnt geschrieben (zweiter Anlauf, looseEntry)
  "1 pound boneless (, skinless chicken breast)": ["453.6 g Hähnchenbrustfilet"],
  "1 medium (4 oz haas avocado, diced)": ["113.4 g Avocados"],
  "200 ml ml Rinderbrühe": ["200 ml Rinderbrühe"],
  "4 rashers of higher-welfare smoked streaky bacon": ["4 Bacon"],
  "150 g Schinkenschnitzel aus der Oberschale vom Schwein": ["150 g Schinkenschnitzel"],
  "1/2 cup / 125 ml lemon juice": ["120 ml Zitronensaft"],
  "2 cups McCormick® beef flavored broth": ["480 ml Rinderbrühe"],
  "1 x 1.6kg whole free-range chicken": ["1600 g Ganze Hähnchen"],
  "2% Greek yogurt": ["Griechischer Joghurt"],
  "2 red or yellow peppers": ["2 Rote Paprika"],
  "Slice diagonally and cut into 1.5-inch pieces": [],
  "3 pounds pork shoulder, rubbed with salt and freshly ground black pepper": ["1360.8 g Schweineschulter"],
  "2-6 ounce filets Sockeye or Keta salmon": ["340.2 g Lachsfilet"],
  "2-3 oz cheddar": ["56.7 g Cheddar"],
  "toppings as desired (see notes)": [],
};
for (const t of Object.keys(INGREDIENTS)) {
  const a = lines(t);
  eq("Zutat: " + t, a.map(short), INGREDIENTS[t]);
  eq("Zutat zweimal bereinigt: " + t, K.cleanIngredients(a).map(K.normalizeIng), a);
}

// ---------------------------------------------------------------- Preise (Euro für die genannte Menge)
const cost = t => K.recipePrice({ id: "t" + t, servings: 1, ing: lines(t) }).perServing;
between("Preis: Schweinebauch 800 g", cost("800 g pork belly"), 4, 14);
between("Preis: Prise Safran", cost("1 pinch saffron"), 0, 2);
between("Preis: 6 Weizentortillas", cost("6 flour tortillas"), 0.5, 3);
between("Preis: 2 Blätter Rotkohl", cost("2 leaves red cabbage"), 0, 0.5);
between("Preis: 4 Hähnchenbrustfilets", cost("4 chicken breasts"), 4, 12);
between("Preis: 10 Cashewkerne", cost("10 cashews"), 0, 0.6);

// ---------------------------------------------------------------- Einkaufsliste: einzelne Blätter sind kein ganzer Kopf
const buy = t => { const l = lines(t)[0], e = K.shopNameOf(l).e, item = { e }; K.addToShop(item, l, 1); return item.q; };
between("Einkauf: 2 Blätter Rotkohl", buy("2 leaves red cabbage"), 0.01, 0.1);
between("Einkauf: 8 Blätter Eisbergsalat", buy("8 Blätter Eisbergsalat"), 0.1, 0.5);
between("Einkauf: 10 kleine Kartoffeln", buy("10 baby potatoes"), 300, 500);
between("Einkauf: in Stücke geschnittene Brüste", buy("4 skinless chicken breasts cut into chunks"), 600, 900);
eq("Einkauf: 2 Rotkohl", buy("2 red cabbages"), 2);

// ---------------------------------------------------------------- Eiweiß und Portionen
const recipe = over => repair(Object.assign({
  id: "x", url: "https://example.org/x", src: "Test", lang: "en", title: "Chicken with rice", servings: 4, time: 30, kcal: 520, p: 45, c: 50, f: 14,
  cat: "", cuisine: "", kw: [], steps: ["Cook the chicken and the rice.", "Serve it warm."], added: "2026-01-01",
  ing: ["4 chicken breasts (150 g each)", "300 g rice", "1 onion", "2 tbsp olive oil"].map(K.parseIngredient),
}, over));
const ok = recipe({});
eq("Stimmige Angaben bleiben", [ok.p, ok.servings, ok.pSrc, ok.servSrc], [45, 4, undefined, undefined]);
const whole = recipe({ p: 75, kcal: 900 });
eq("Nährwerte passen zu weniger Portionen", [whole.servings, whole.servSrc, whole.p], [2, 4, 75]);
const wrong = recipe({ p: 95, kcal: 900, servings: 1, ing: ["1 chicken breast (150 g)", "100 g rice", "1 onion"].map(K.parseIngredient) });
between("Zu hohes Eiweiß wird gesenkt", wrong.p, 30, 60);
eq("Wert der Quelle bleibt gemerkt", wrong.pSrc, 95);
const lamb = recipe({ title: "Leg of lamb", servings: 8, p: 45, ing: ["1 leg of lamb", "4 potatoes", "2 onions", "1 tbsp oil"].map(K.parseIngredient) });
eq("Stückzahl ohne Gewicht ändert die Portionen nicht", lamb.servings, 8);

// ---------------------------------------------------------------- Texte
const fix = t => Q.fixText(t, K.unbreak);
eq("Zeichensalat", fix("GemÃ¼se mit KÃ¤se"), "Gemüse mit Käse");
eq("HTML-Reste", fix("Salt &amp; pepper<br>mix"), "Salt & pepper mix");
eq("Richtiger Text bleibt", fix("Crème fraîche & Jalapeño"), "Crème fraîche & Jalapeño");
eq("Interner Titel", Q.fixTitle("[Quick] Beef Tacos"), "Beef Tacos");
eq("Ein-Wort-Schritte", Q.fixSteps(["Mix", "Mix the sauce well.", "Mix the sauce well."]), ["Mix the sauce well."]);

// ---------------------------------------------------------------- Aussortieren
const why = over => Q.rejectReason(recipe(over), helpers);
eq("Gutes Rezept bleibt", why({}), null);
eq("Ohne Zubereitung", why({ steps: [] }), "keine Zubereitung");
eq("Testrezept", why({ title: "[TEST] Chicken" }), "kein echtes Rezept (interner Titel)");
eq("Mehr Eiweiß als Kalorien", why({ kcal: 300, p: 90, c: 10, f: 5, ing: ["1 onion", "salt", "2 eggs"].map(K.parseIngredient), title: "Bowl" }), "Nährwerte widersprüchlich");
eq("Riesige Menge", why({ ing: ["20 kg rice", "1 onion", "4 chicken breasts (150 g each)"].map(K.parseIngredient) }), "Menge unplausibel");
for (const t of ["Easy Pork Chop Marinade", "Homemade Chicken Broth", "French Pork Rillettes (Rillettes de Porc)", "How to Make Turkey Gravy From Drippings"]) eq("Grundrezept: " + t, why({ title: t }), "kein Hauptgericht");
for (const t of ["Bavette steak with mole marinade", "Nackensteaks in Bier-Marinade", "Halibut in Tomato Broth", "Salisbury Steak with Mushroom Gravy", "Meatballs and Gravy"]) eq("Hauptgericht: " + t, why({ title: t }), null);

const twin = [recipe({ id: "a" }), recipe({ id: "b", added: "2026-02-01" }), recipe({ id: "c", src: "Andere" })];
const res = check(JSON.parse(JSON.stringify(twin)));
eq("Doppelte derselben Quelle", [res.keep.map(r => r.id), [...res.twins]], [["a", "c"], [["b", "a"]]]);
eq("Zweiter Durchlauf ändert nichts", check(JSON.parse(JSON.stringify(res.keep))).counts, {});

// ---------------------------------------------------------------- Eigene Preise pro Stück, Dose, Bund, kg
const ownPrice = (t, e, per) => {
  const i = lines(t)[0], s = K.shopNameOf(i);
  K.state.prices = { [s.key]: { e, per } };
  const eur = Math.round(K.ingredientPrice(i.k, i.q, i.u, s.key).eur * 100) / 100;
  K.state.prices = {};
  return eur;
};
eq("2 Dosen Tomaten zu 0,80", ownPrice("2 Dosen stückige Tomaten", 0.8, "Stk"), 1.6);
eq("800 g aus der Dose", ownPrice("800 g stückige Tomaten", 0.8, "Stk"), 1.6);
eq("1 Bund Petersilie zu 0,99", ownPrice("1 Bund Petersilie", 0.99, "Stk"), 0.99);
eq("2 Zwiebeln zu 0,20", ownPrice("2 Zwiebeln", 0.2, "Stk"), 0.4);
between("2 Kohlblätter kosten keinen ganzen Kohl", ownPrice("2 cabbage leaves", 2, "Stk"), 0.01, 0.2);
const kgPrice = t => { const i = lines(t)[0], s = K.shopNameOf(i); return Math.round(K.ingredientPrice(i.k, i.q, i.u, s.key).eur * 100) / 100; };
eq("Mandelmehl ist kein Mehl", kgPrice("1000 g Mandelmehl"), 14);
eq("Wassermelone ist nicht umsonst", kgPrice("1000 g Wassermelone"), 1.5);
eq("Seelachs ist kein Lachs", kgPrice("1000 g Seelachsfilet"), 13);
eq("Petersilienwurzel ist kein Kraut", kgPrice("1000 g Petersilienwurzeln"), 2);
eq("600 g Hähnchen zu 12 €/kg", ownPrice("600 g Hähnchenbrustfilet", 12, "kg"), 7.2);

// ---------------------------------------------------------------- Allergene
const has = t => Object.keys(K.allergensOf({ title: "Gericht", steps: [], ing: [t, "1 Zwiebel", "Salz", "Pfeffer"].map(K.parseIngredient) }).has).sort();
for (const [t, key] of ALLERGY()) { n++; if (!has(t).includes(key)) fails.push(`Allergen ${key} in "${t}" nicht erkannt (${has(t)})`); }
eq("Reis und Zwiebel ohne Allergen", has("300 g Reis"), []);
function ALLERGY() {
  return [["200 g flour", "gluten"], ["250 ml Sahne", "milk"], ["2 eggs", "egg"], ["3 tbsp soy sauce", "soy"], ["200 g shrimp", "crustacean"], ["300 g Lachsfilet", "fish"], ["50 g peanuts", "peanut"], ["50 g cashews", "nuts"]];
}

// ---------------------------------------------------------------- Vegetarisch
const veg = (t, over) => K.vegOf(Object.assign({ title: "Gericht", steps: [], ing: [t, "1 Zwiebel", "Salz", "Pfeffer"].map(K.parseIngredient) }, over));
for (const t of ["500 g Hähnchenbrustfilet", "2 chicken breasts", "1 lb ground beef", "300 g Rinderhackfleisch", "100 g Speckwürfel", "4 slices bacon", "1 Perlhuhn", "1 poussin", "2 lb wings and drumlettes",
  "100% lean grass-fed ground buffalo", "1 can Spam", "500 g monkfish fillet", "2 barramundi", "1 Pulpo", "200 g Garnelen", "3 anchovies", "1 tbsp fish sauce", "2 EL Austernsauce", "1 kilo de pollo", "100 g Kabanossi",
  "4 Blatt Gelatine", "1 tbsp lard", "50 g Schweineschmalz", "1 l Hühnerbrühe", "500 ml beef stock", "2 cups leftover picadillo", "1 cup chili con carne", "500 g chicken or tofu", "1 lb goat meat", "4 lamb chops",
  "2 Maultaschen", "3 boneless thighs"]) eq("Nicht vegetarisch: " + t, veg(t).ok, false);
for (const t of ["200 g Tofu", "2 eggs", "200 g halloumi", "250 g oyster mushrooms", "200 g Austernpilze", "2 beefsteak tomatoes", "3 Fleischtomaten", "300 g Kürbisfruchtfleisch", "2 cauliflower steaks", "250 g veganes Hack",
  "200 g plant-based mince", "250g vegan ‘chicken’ pieces", "300 g Plant-Based Crumbed Chicken", "2 vegetarian sausages", "150 g vegane Filetstücke Hähnchen-Art", "400 g kidney beans", "50 g Butterschmalz", "1 tsp chicken seasoning", "2 rib celery", "100 g goat cheese", "grated rind of 1 lemon", "1 tsp lemon rind",
  "1 cup chicken or vegetable broth", "500 ml Hühner- oder Gemüsebrühe", "1 l Gemüsebrühe", "2 cloves garlic, minced", "Wasser zum Kochen", "150 g buffalo mozzarella", "4 burger buns"]) eq("Vegetarisch: " + t, veg(t).ok, true);
eq("Fleisch nur im Titel", veg("200 g rice", { title: "Roast Beef" }).ok, false);
eq("Fleisch nur in der Zubereitung", veg("200 g rice", { steps: ["Add the ground meat and cook."] }).ok, false);
eq("Vegetarischer Titel mit Fleischnamen", veg("200 g lentils", { title: "Vegetarische Frikadellen" }).ok, true);
eq("Hinweis bei Brühe und Parmesan", [veg("1 l Brühe").check.length, veg("50 g Parmesan").check.length, veg("1 l Gemüsebrühe").check.length], [1, 1, 0]);

if (fails.length) {
  console.error(`${fails.length} von ${n} Prüfungen fehlgeschlagen:\n\n` + fails.join("\n"));
  process.exit(1);
}
console.log(`Regeln: alle ${n} Prüfungen in Ordnung`);
