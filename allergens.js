/* Allergene und Unverträglichkeiten. Schätzt aus den Zutatentexten, was in einem Rezept steckt
   (14 Hauptallergene der EU plus Laktose). Drei Ergebnisse pro Allergen:
   - has:   steht in Zutaten oder Titel
   - maybe: hängt vom Produkt ab (Brühe, Gewürzmischung …), kommt nur in der Zubereitung vor,
            oder die Zutatenliste der Quelle ist offenbar unvollständig
   - sonst: nichts gefunden
   Persönliche Auswahl: state.diet = { avoid: [Schlüssel], words: "eigene Begriffe", unsure: true|false } */
"use strict";

// Muster laufen über normalizeText(): klein, ä→ae, ö→oe, ü→ue, ß→ss, ohne Akzente. Dadurch funktioniert \b.
// not = Wörter, die vorher entfernt werden, weil sie nur so klingen (Kokosmilch, Muskatnuss …)
// free = Zusätze, die die Zutat für dieses Allergen unbedenklich machen
const VEGAN = "vegan|plant[- ]based|pflanzlich|dairy[- ]free|milchfrei";
const PLANT_MILK = "(kokos|kokosnuss|mandel|hafer|soja|reis|cashew|haselnuss|erbsen|pflanzen)-?(milch|drink|sahne|joghurt|creme)|" +
  "(coconut|almond|oat|soy|soya|rice|cashew|nut|plant|hemp)[- ]?(based )?(milk|cream|creamer|yogh?urt)|almondmilk|" +
  "(erdnuss|mandel|cashew|nuss|kakao|apfel)-?(butter|mus)|(peanut|almond|cashew|nut|cocoa|apple|sunflower|seed)[- ]butter|" +
  "butter ?(nut|nuss|kuerbis|bohnen?|beans?|salat|lettuce|kopfsalat|fl)[a-z]*|butter\\) lettuce|cream of tartar|leberkaese|fleischkaese|milk thistle";
const MILK = "milch(?!ner)|\\bmilk|butter|sahne|\\bcream\\b|\\bcreme (fraiche|legere|double)|\\bcreme fine|cremefine|\\brahm(?!en)|(sauer|suess)rahm|schmand|quark|joghurt|yogh?urt|skyr|" +
  "kaese|cheese|parmesan|parmigiano|mozzarella|\\bfeta|burrata|ricotta|mascarpone|gouda|emmentaler|cheddar|gruyere|pecorino|halloumi|paneer|\\bghee\\b|" +
  "kefir|ayran|molke|\\bwhey|casein|kasein|gorgonzola|robiola|\\bbrie\\b|camembert|cotija|queso|provolone|\\bswiss\\b|monterey|manchego|grana padano|roquefort|" +
  "raclette|half[- ]and[- ]half|hollandaise|bechamel|tzatziki|zaziki|alfredo|pesto|brioche|appenzeller|stracciatella";
const WINE = "(?<!sch)wein(?!essig|[- ]essig|traube|blatt|blaett|stein)|\\bwines?\\b(?! vinegar)|\\bsherry(?!essig| vinegar)|\\bmarsala\\b";

const ALLERGENS = [
  { key: "gluten", name: "Gluten", free: "gluten ?-?frei|gluten[- ]free",
    not: "buchweizen(mehl)?|(mais|reis|kartoffel|mandel|kokos|kichererbsen|linsen|soja|tapioka|johannisbrotkern|guarkern)-?mehl|(corn|rice|almond|coconut|chickpea|tapioca|potato|buckwheat)[- ]flour|" +
      "(reis|glas|zucchini|konjak|linsen|mais|kichererbsen|buchweizen)-?(band)?nudel[a-z]*|(rice|glass|zucchini|shirataki|cellophane)[- ](noodles?|vermicelli)|reispapier|(mais|corn)[- ]?tortilla[a-z]*|corn ?starch|speisestaerke|sweetbreads?|bread and butter pickles?|nudelholz|nudelsieb|egg rolls? in a bowl",
    has: "weizen|\\bwheat|dinkel|\\bspelt|roggen|\\brye\\b|gerste|barley|gruenkern|hafer|\\boat(s|meal)?\\b|mehl(?!ig)|flour|griess|semolina|couscous|bulgur|graupen|seitan|farro|freekeh|kamut|" +
      "nudel|noodle|pasta|spaghett|penne|fusilli|\\borzo|tagliatelle|linguine|rigatoni|lasagn|makkaroni|macaroni|farfalle|tortellin|tortelli|conchiglie|fettuccine|orecchiette|pappardelle|cavatappi|\\bziti|ravioli|maultasche|spaetzle|gnocchi|schupfnudel|" +
      "ramen|\\budon|\\bsoba\\b|kloesse|knoedel|dumpling|gyoza|wonton|wan tan|panko|breadcrumb|crumbs|paniermehl|broesel|crouton|" +
      "brot(?!h)|bread|toast\\b|toastie|broetchen|semmel|\\bbuns?\\b|baguette|ciabatta|bagel|brioche|croissant|\\bnaan|chapati|\\bpita|tortilla(?![- ]?chips)|\\bwraps?\\b|\\bburrito|blaetterteig|hefeteig|pizzateig|flammkuchen|teig\\b|\\bdough|pastry|\\bcrepes?\\b|kaesecrepe|pfannkuchen|pancake|zwieback|cracker|" +
      "\\bbier\\b|\\bbeer\\b|\\bmalz|\\bmalt|sojasauce|sojasosse|sojasoss|soja-sauce|soy ?sauce|shoyu|teriyaki|hoisin|gochujang|paniert|breaded",
    maybe: "bruehe|bruehwuerfel|bruehpulver|bouillon|broth|\\bstock\\b(?! pot)|demi[- ]glace|sossenbinder|bratensauce|bratensosse|gravy|gewuerzmischung|gewuerzzubereitung|seasoning|tamari|\\bmiso|worcester|asia-?so(ss|u)|austernsauce|oyster sauce|wurst|wuerst|sausage|fleischersatz|vegane? (filet|hack|schnitzel)|cornflakes|corn flakes|falafel|tortilla[- ]?chips" },
  { key: "milk", name: "Milch", free: VEGAN, not: PLANT_MILK, has: MILK,
    maybe: "margarine|bruehe|bouillon|demi[- ]glace|currypaste|curry paste|naan|kartoffelpueree|ranch|caesar|cremig[a-z]* (sauce|sosse)|wuerstchen|bratwurst|salatcreme|kroketten|protein ?powder|proteinpulver|eiweisspulver|schokolade|chocolate" },
  { key: "lactose", name: "Laktose", free: VEGAN + "|laktosefrei|lactose[- ]free",
    // lange gereifter Käse und Butterschmalz enthalten praktisch keine Laktose
    not: PLANT_MILK + "|parmesan[a-z]*( cheese)?|parmigiano|pecorino( romano)?( cheese)?|grana padano|hartkaese|bergkaese|emmentaler|gruyere( cheese)?|manchego|gereifter gouda|\\bghee\\b|butterschmalz|clarified butter",
    has: MILK, maybe: "margarine|bruehe|bouillon|demi[- ]glace|currypaste|curry paste|naan|kartoffelpueree|ranch|caesar|wuerstchen|bratwurst|salatcreme|kroketten|protein ?powder|proteinpulver|eiweisspulver|schokolade|chocolate" },
  { key: "egg", name: "Ei", free: "vegan|egg[- ]free|ohne ei\\b|eifrei",
    not: "egg ?plants?|egg rolls? in a bowl|eiweiss ?-?(pulver|shake|reich[a-z]*|gehalt|quelle)",
    has: "\\bei\\b|\\bei(er|ern|gelb|gelbe|weiss|klar|dotter)\\b|\\beier|(ruehr|spiegel|huehner|wachtel)ei(er)?\\b|\\beggs?\\b|eggnog|omelett?|frittata|quiche|\\bmayo\\b|mayonnaise|aioli|remoulade|hollandaise|bearnaise|carbonara|spaetzle|salatcreme|shakshuka|baiser|meringue",
    maybe: "tagliatelle|bandnudel|nudelteig|egg ?noodle|ramen|mie[- ]nudel|fettuccine|pappardelle|tortellin|tortelli|ravioli|maultasche|lasagn|gnocchi|schupfnudel|kloesse|knoedel|brioche|panier|ranch|caesar|tartar|burger ?bun|burgerbroetchen|vegane? (filet|hack|schnitzel)" },
  { key: "peanut", name: "Erdnüsse", free: "peanut[- ]free|ohne erdnuesse", not: "",
    has: "erdnuss|erdnuess|peanut|\\bsatay|\\bsate\\b", maybe: "nussmischung|mixed nuts|gemischte nuesse|gem\\.? nuesse|asia-?so(ss|u)|dukkah|frittieroel" },
  { key: "nuts", name: "Schalenfrüchte (Nüsse)", free: "nut[- ]free|nussfrei",
    not: "aus der nuss|corn nuts|wal ?nuss-?gross[a-z]*|haselnuss-?gross[a-z]*|pea ?nuts?|erdnuss[a-z]*|erdnuess[a-z]*|butternuss[a-z]*|butter ?nuts?|coco ?nuts?|kokosnuss|muskatnuss|nutmeg|pine ?nuts?|(water )?chest ?nuts?|dough ?nuts?|nut[- ]free",
    has: "mandel(?!broetchen)|almond|walnuss|walnuess|wal ?nut|cashew|haselnuss|haselnuess|hazel ?nut|pistazi|pistachio|pekannuss|pekannuess|\\bpecan|macadamia|paranuss|paranuess|\\bnuesse|\\bnuss(?!ig)|\\bnuts?\\b|nougat|marzipan|frangipane|dukkah",
    maybe: "pesto|\\bkorma\\b|romesco" },
  { key: "soy", name: "Soja", free: "soy[- ]free|sojafrei", not: "",
    has: "soja|\\bsoya?\\b|\\btofu|edamame|\\bmiso|tempeh|tamari|shoyu|teriyaki|hoisin|natto|gochujang|bulgogi",
    maybe: "margarine|bruehe|bruehpulver|bouillon|vegane?r?s? |asia-?so(ss|u)|austernsauce|oyster sauce|worcester|sweet chili|gewuerzmischung|cooking spray|kochspray|fleischersatz|schokolade|chocolate" },
  { key: "fish", name: "Fisch", free: "vegan|ohne fisch",
    not: "lachsschinken|schweine-?lachs[a-z]*|kalbs-?lachs[a-z]*|lamm-?lachs[a-z]*|tintenfisch[a-z]*|(shell|cray|craw|cuttle)fish|fish ?(spatula|slice)",
    has: "fisch|\\bfish|lachs|salmon|thunfisch|\\btuna|kabeljau|dorsch|\\bcod\\b|forelle|trout|zander|seehecht|\\bhecht|seezunge|rotbarbe|\\bhering|dorade|barsch|pangasius|tilapia|sardelle|anchov|sardine|makrele|mackerel|halibut|heilbutt|\\bscholle|plaice|haddock|\\bhake\\b|snapper|mahi[- ]mahi|swordfish|\\b(sea ?)?bass\\b|kaviar|caviar|surimi|dashi|bonito|matjes|pollock|saibling|worcester",
    maybe: "caesar|kimchi|currypaste|curry paste|asia-?so(ss|u)|tapenade" },
  { key: "crustacean", name: "Krebstiere", free: "vegan", not: "",
    has: "garnele|shrimp|prawn|krabbe|\\bcrabs?\\b|crabmeat|\\bkrebs|hummer(?!us)|lobster|languste|scampi|cray ?fish|crawfish|gambas|shellfish|meeresfruecht|seafood",
    maybe: "currypaste|curry paste|kimchi|surimi|\\bxo[- ]sauce|gumbo" },
  { key: "mollusc", name: "Weichtiere (Muscheln, Tintenfisch)", free: "vegan",
    not: "muschel-?nudel[a-z]*|austern-?(pilz|seitling)[a-z]*|oyster mushrooms?",
    has: "muschel|mussel|\\bclams?\\b|scallop|oyster|auster|tintenfisch|calamar|kalmar|squid|cuttlefish|octopus|oktopus|sepia|vongole|weinbergschnecke|escargot|shellfish|meeresfruecht|seafood",
    maybe: "asia-?so(ss|u)|paella" },
  { key: "celery", name: "Sellerie", free: "ohne sellerie", not: "",
    has: "sellerie|celery|celeriac|suppengruen|suppengemuese|wurzelgemuese|mirepoix",
    maybe: "bruehe|bruehwuerfel|bruehpulver|bouillon|broth|\\bstock\\b(?! pot)|\\b[a-z]*fond\\b(?! of)|demi[- ]glace|gewuerzmischung|seasoning|cajun|old bay|wurst|wuerst|sausage|bratensauce|bratensosse|currypulver|curry powder" },
  { key: "mustard", name: "Senf", free: "ohne senf", not: "",
    has: "(?<!erb)senf|mustard|dijon",
    maybe: "\\bmayo\\b|mayonnaise|aioli|remoulade|salatcreme|dressing|gewuerzmischung|seasoning|currypulver|curry powder|\\bcurry$|wurst|wuerst|sausage|gewuerzgurke|cornichon|worcester|bbq|barbecue|bratensauce|garam masala" },
  { key: "sesame", name: "Sesam", free: "ohne sesam", not: "",
    has: "sesam|\\btahini?\\b|hummus|za'?.?atar|dukkah|halva|gomasio|furikake",
    maybe: "falafel|burger ?buns?|burgerbroetchen|bagel|fladenbrot|asia-?so(ss|u)|gochujang|bulgogi" },
  { key: "sulphite", name: "Sulfite (Wein, Trockenobst)", free: "sulfitfrei|ungeschwefelt|sulfite[- ]free|unsulph?ured", not: "",
    has: WINE + "|portwein|cognac|brandy",
    maybe: "essig|vinegar|balsam|\\bcider\\b|rosine|raisin|sultanin|cranberr|trockenpflaume|getrocknete (aprikose|pflaume|feige|tomate)|dried (apricot|cranberr|fig)|sun[- ]?dried|meerrettich|horseradish|kartoffelpueree|kloesse|garnele|shrimp|prawn|gewuerzgurke|sauerkraut|zitronensaft|lemon juice" },
  { key: "lupin", name: "Lupinen", free: "", not: "", has: "lupin", maybe: "fleischersatz|vegane? (filet|hack|schnitzel)" },
];
const ALLERGEN_BY_KEY = {};
ALLERGENS.forEach(a => {
  ALLERGEN_BY_KEY[a.key] = a;
  a.re = { has: new RegExp(a.has, "i"), maybe: a.maybe ? new RegExp(a.maybe, "i") : null, not: a.not ? new RegExp(a.not, "gi") : null, free: a.free ? new RegExp(a.free, "i") : null };
});

function normalizeText(s) {
  return String(s || "").toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}

// "has", "maybe" oder "" für einen (schon normalisierten) Text
function allergenIn(a, text) {
  let res = "";
  // Alternativen einzeln prüfen: "Paniermehl oder glutenfreie Brösel" enthält Gluten
  for (const part of text.split(/ or | oder /)) {
    if (a.re.free && a.re.free.test(part)) continue;
    const t = a.re.not ? part.replace(a.re.not, " ") : part;
    if (a.re.has.test(t)) return "has";
    if (a.re.maybe && a.re.maybe.test(t)) res = "maybe";
  }
  return res;
}

// Fehlt offenbar etwas in der Zutatenliste? (sehr kurz, oder Fleisch/Fisch aus dem Titel steht nicht drin)
const MEAT_GROUPS = [
  /haehnchen|huehnchen|huhn|huehner|chicken|poulet|gefluegel|poularde/, /\bpute|truthahn|turkey/, /\bente|\bduck/,
  /rind|beef|steak|hackfleisch|\bhack\b|roastbeef/, /schwein|pork|speck|bacon|(?<!palat)schinken|\bham\b|wurst|wuerst/, /lamm|lamb/,
  /lachs|salmon/, /thunfisch|\btuna/, /garnele|shrimp|prawn|scampi/, /tofu/,
];
function ingredientsIncomplete(r) {
  const ing = r.ing || [];
  if (ing.length < 4) return true;
  const title = normalizeText(r.title);
  const all = normalizeText(ing.map(i => i.t || i.n).join(" "));
  return MEAT_GROUPS.some(g => g.test(title) && !g.test(all));
}

// Normalisierte Texte eines Rezepts, mit Zeilenumbruch getrennt (im Text selbst kommt keiner vor)
let allergenTexts = new WeakMap(); // angepasste Rezepte sind neue Objekte
function allergenText(r) {
  let x = allergenTexts.get(r);
  if (!x) {
    x = {
      lines: (r.ing || []).map(i => normalizeText(i.t || i.n)).join("\n"),
      title: normalizeText(r.title),
      steps: (r.steps || []).map(normalizeText).join("\n"),
      incomplete: ingredientsIncomplete(r),
      found: {}, // Allergen -> Ergebnis, siehe allergenOf
    };
    allergenTexts.set(r, x);
  }
  return x;
}

/* Ein einzelnes Allergen: { level: "has"|"maybe"|"", why }. Wird erst berechnet, wenn es gebraucht wird:
   alle 15 für alle Rezepte dauern auf dem Handy weit über 10 Sekunden. */
function allergenOf(r, a) {
  const x = allergenText(r);
  if (x.found[a.key]) return x.found[a.key];
  const yes = [], may = [];
  const lines = (r.ing || []).length ? x.lines.split("\n") : [];
  lines.forEach((text, n) => {
    const l = allergenIn(a, text);
    if (!l) return;
    const list = l === "has" ? yes : may, label = r.ing[n].n || r.ing[n].t;
    if (!list.includes(label)) list.push(label);
  });
  if (!yes.length && allergenIn(a, x.title) === "has") yes.push("laut Titel");
  if (!yes.length) {
    // Zubereitung nennt etwas, das in der Zutatenliste fehlt
    if (x.steps.split(/\n|[.!?;] /).some(s => allergenIn(a, s) === "has")) may.push("nur in der Zubereitung erwähnt");
    if (x.incomplete) may.push("Zutatenliste der Quelle ist offenbar unvollständig");
  }
  return (x.found[a.key] = yes.length ? { level: "has", why: yes } : { level: may.length ? "maybe" : "", why: may });
}

// Alle Allergene eines Rezepts
function allergensOf(r) {
  const has = {}, maybe = {};
  for (const a of ALLERGENS) {
    const f = allergenOf(r, a);
    if (f.level) (f.level === "has" ? has : maybe)[a.key] = f.why;
  }
  return { has, maybe, incomplete: allergenText(r).incomplete };
}

// ------------------------------------------------------------------ Persönliche Auswahl

function dietWords() {
  return String(state.diet.words || "").split(/[,;\n]/).map(w => normalizeText(w)).filter(w => w.length > 1);
}
function dietActive() { return state.diet.avoid.length > 0 || dietWords().length > 0; }

function wordInText(w, text) {
  // kurze Wörter nur als ganzes Wort, längere auch in Zusammensetzungen (Koriander -> Koriandergrün)
  if (w.length >= 4) return text.includes(w);
  return (" " + text.replace(/[^a-z0-9]+/g, " ") + " ").includes(" " + w + " ");
}

/* Prüft ein Rezept gegen die Auswahl. Gibt { level: "ok"|"maybe"|"has", hits: [{ name, level, why }] } zurück. */
function dietCheck(r) {
  const hits = [];
  if (!dietActive()) return { level: "ok", hits };
  for (const key of state.diet.avoid) {
    const a = ALLERGEN_BY_KEY[key]; if (!a) continue;
    const f = allergenOf(r, a);
    if (f.level) hits.push({ name: a.name, level: f.level, why: f.why });
  }
  const words = dietWords();
  if (words.length) {
    const x = allergenText(r), lines = x.lines.split("\n");
    for (const w of words) {
      const found = (r.ing || []).filter((i, n) => wordInText(w, lines[n])).map(i => i.t || i.n || "");
      if (found.length) hits.push({ name: w, level: "has", why: found });
      else if (wordInText(w, x.title)) hits.push({ name: w, level: "has", why: ["laut Titel"] });
      else if (wordInText(w, x.steps)) hits.push({ name: w, level: "maybe", why: ["nur in der Zubereitung erwähnt"] });
      else if (x.incomplete) hits.push({ name: w, level: "maybe", why: ["Zutatenliste der Quelle ist offenbar unvollständig"] });
    }
  }
  return { level: hits.some(h => h.level === "has") ? "has" : hits.length ? "maybe" : "ok", hits };
}

// Darf das Rezept vorgeschlagen und automatisch eingeplant werden?
function dietOk(r) {
  const l = dietCheck(r).level;
  return l === "ok" || (l === "maybe" && !!state.diet.unsure);
}
