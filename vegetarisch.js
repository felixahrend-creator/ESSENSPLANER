/* Vegetarisch: schätzt aus Zutaten, Titel und Zubereitung, ob ein Rezept ohne Fleisch und Fisch auskommt (deutsch und englisch).
   Wird bei jedem Laden frisch berechnet und gilt deshalb auch für neu gesammelte und eigene Rezepte.
   Im Zweifel streng: Lieber fehlt ein vegetarisches Rezept, als dass eins mit Fleisch durchrutscht.
   vegOf(r) = { ok, why: [Zutaten mit Fleisch/Fisch oder andere Gründe], check: [Zutaten, die es auch mit Fleisch/Fisch oder Lab gibt] }
   Nutzt normalizeText und die Fisch-Muster aus allergens.js und die Fleisch-Abteilung des Wörterbuchs (zutaten.js).
   Muster laufen über normalizeText(): klein, ä→ae, ß→ss, ohne Akzente. */
"use strict";

// Ersatzprodukte werden samt den nächsten Wörtern entfernt ("veganes Hack", "plant-based chicken pieces")
const VEG_WORD = "(?:vegan|vegetari|veggie|plant[- ]based|pflanzlich|meat ?less|meat[- ]?free|fleischlos|fleischfrei|beyond|impossible|soja|soy|tofu|seitan|tempeh|jackfruit)[a-z]*";
const VEG_REPLACED = [
  new RegExp("\\b" + VEG_WORD + "[- ]+(?:style )?(?:ground |minced |smoked )?(?:beef|pork|chicken|turkey|meat|mince|hack|hackfleisch|sausages?|bacon|ham|steaks?|schnitzel|meatballs?|speck|schinken|wurst|wuerst|worcester|fish|fisch|tuna|haehnchen|huehnchen|bratwurst|chorizo|gelatine?|frikadelle|bulette|oyster|austern|demi|carnitas|gulasch|gyros|doener|kebab|wings|maultasche|picadillo)[a-z]*", "g"),
  /\b(soja|tofu|seitan|tempeh|linsen|gemuese|gruenkern)-?(hack|wurst|wuerst|speck|bacon|schnitzel|gulasch|steak|frikadelle|bulette|geschnetzelte|bratling|wings?)[a-z]*/g,
  /\b(vegan|vegetari)[a-z]* [a-z -]*[- ](art|style)\b/g, // "vegane Filetstücke Hähnchen-Art"
  /\bplant (chicken|beef|pork|mince|burger)( pieces| strips)?/g,
  /vegetarian oyster sauce \(or [^)]*\)/g,
  /[a-z]+ \((vegan|vegetarian|vegetarisch|veggie|plant[- ]based)\)/g,
  /fleischersatz[a-z]*|(meat|chicken|beef|egg) (substitute|alternative)s?|fleischalternative[a-z]*/g,
];
// Klingt nur nach Fleisch oder Fisch
const VEG_NOT = new RegExp([
  "beef ?steak tomato(es)?", "(cauliflower|cabbage|celeriac|eggplant|aubergine|mushroom|portobello|halloumi) steaks?",
  "(blumenkohl|sellerie|kohl|kohlrabi|auberginen|kaese|halloumi|zucchini)-?(steak|schnitzel|frikadelle|bulette)[a-z]*",
  "fleischtomaten?", "[a-z]*fruchtfleisch[a-z]*", "cauliflower wings?", "buffalo (cauliflower|mozzarella)", "(kokos|kuerbis|avocado|tomaten|mango)fleisch", "(coconut|avocado|squash|pumpkin|tomato|nut|walnut|pecan) ?meats?",
  "(butter|pflanzen|kokos)schmalz", "(vegetable|vegetarian) (lard|suet)",
  "(chicken|poultry|steak|meat|beef|pork|fish|seafood|burger|haehnchen|huehner|gefluegel|fleisch|fisch|hackfleisch|brathaehnchen|gyros)[- ]?(seasoning|spice|rub|gewuerz|masala)[a-z]*",
  "(hen|chicken)[- ]of[- ]the[- ]woods?", "(enten|huehner|wachtel)-?eier[a-z]*", "(enten|huehner|wachtel)-?ei\\b", "(chicken|duck|quail|hen)('?s)? eggs?",
  "steak ?(fries|sauce|knife|knives|messer)", "(hot ?dog|burger|sausage) (buns?|rolls?)", "speckig[a-z]*", "speckkartoffel[a-z]*", "frankfurter (gruene|kraeuter)[a-z ]*",
  "(lemon|lime|orange|citrus|parmesan|cheese|watermelon|parmigiano)( cheese)? rinds?", "rind of", "goldfish", "birria[- ]?(paste|gewuerz)[a-z]*", "(heraus|raus)?fischen", "fish out", "(texture|consistency|look|looks|taste|tastes)( of| like) (cooked )?(ground |minced )?(beef|meat|chicken)", "lard,? or [a-z ]*oil", "oil,? or lard", "(chili)?(sosse|sauce) fuer huhn", "(button|cremini|beech|shiitake|enoki)[a-z, ]* oyster",  "ohne (fleisch|fisch|speck|schinken)", "(no|without) (meat|fish|bacon|chicken)",
].map(x => "\\b" + x).join("|"), "g");

const VEG_ANIMAL = "haehnchen|huehnchen|\\bhuhn|huehner|chicken|\\bhens?\\b|poulet|poularde|gefluegel|poultry|\\bputen?(?![a-z])|\\bputen|truthahn|turkey|\\bente\\b|\\benten|\\bduck|gaense|\\bgoose\\b|\\bgans\\b|" +
  "perlh|poussin|pollo\\b|\\bfasan|pheasant|partridge|\\bquails?\\b|\\bwachtel|\\brind(er|s|fl|\\b)|\\bbeef|ground buffalo|buffalo (meat|mince)|\\bkalb|\\bveal\\b|schwein|\\bpork|\\blamm|\\blamb|hammelfl|mutton|kaninchen|rabbit|hirsch|\\breh(ruecken|keule|\\b)|venison|wildschwein|\\bboar\\b|\\bbison|straussen|" +
  "speck(?!l)|bacon|lardon|(?<!palat)schinken|\\bhams?\\b|gammon|kasseler|kassler|wurst|wuerst|sausage|salami|pepperoni\\b|chorizo|mortadella|nduja|guanciale|pancetta|prosciutto|\\bjamon\\b|bresaola|pastrami|[ck]abanos|merguez|salsicc|soppressata|cervelat|\\bspam\\b|kielbasa|andouille|leberkaese|carnitas|chicharron|(?<!sin )\\bcarne\\b|\\bcerdo|tocino|picadillo|birria|" +
  "hackfleisch|hackbraten|hackbaellchen|roastbeef|brisket|\\bribs\\b|spare ?rib|rippchen|sirloin|oxtail|ochsenschwanz|rib-?eye|entrecote|flank steak|\\btripe\\b";
const VEG_MEAT = new RegExp(VEG_ANIMAL + "|fleisch|\\bmeats?\\b|meatball|meatloaf|\\bsteak|\\brumpsteak|\\bhack\\b|\\bmett\\b|\\btatar\\b|\\bwings?\\b|drumlette|sloppy joe|boneless|bone[- ]in\\b|maultasche|\\bgyros\\b|\\bdoener|geschnetzelte|roulade(?!n?nadel)|\\bhaxe|\\bribs?\\b(?! celery)|\\bchuck\\b|ground round|tenderloin|\\bleber|\\blivers?\\b|\\bgizzard|\\bgoat\\b(?!'?s? ?(cheese|milk))|" +
  "frikadelle|bulette|schnitzel|gulasch|goulash|kotelett|\\bcutlets?\\b|\\bmince\\b|drumstick|knochen|\\bbones?\\b|cevapcici|hot ?dogs?|frankfurters?\\b|gelatin|\\blard\\b|schmalz|\\bsuet\\b|tallow|rindertalg|demi[- ]glace|bratensaft|drippings|crackling");
const VEG_ANIMAL_RE = new RegExp(VEG_ANIMAL + "|\\b(grilled|cooked|ground|shredded|the) meat\\b|\\bfleisch\\b");
const VEG_LABEL = /vegetari|vegan|plant[- ]based|meat ?less|meat[- ]free|fleischlos|sin carne/;

const VEG_BROTH = "(?:bruehe?[a-z]*|broth|stock|bouillon|fond)";
const VEG_BROTH_RE = new RegExp("brueh(?!en)|broth|\\bstock\\b(?! pot)|bouillon|\\bfond\\b");
const VEG_BROTH_PLANT = /gemuese|vegetable|veggie|\bveg\b|vegan|vegetari|mushroom|pilz|kombu/;
const VEG_BROTH_MEAT = new RegExp("\\b(huehner|haehnchen|gefluegel|rinder|rinds|fleisch|kalbs|chicken|beef|turkey|poultry|bone|meat|veal)[- ]*(" + VEG_BROTH + "|(?=\\)|/|,|or\\b|oder\\b|and\\b|$))", "g");
// Gibt es mit und ohne Fleisch, Fisch oder tierisches Lab: Rezept bleibt dabei, die App weist darauf hin
const VEG_CHECK = /worcester|kimchi|curry ?paste|bratensoss|bratensauce|\bgravy|caesar|parmesan|parmigiano|grana padano|pecorino|marshmallow|refried beans|tortellin|tortellon|ravioli|dumpling|gyoza/;
// Ergänzt die Fisch-Muster der Allergene um weitere Namen
const VEG_FISH_MORE = /[a-z]fish\b|barramundi|\bbasa\b|\b(lemon|dover) sole\b|\bsole (fillet|goujon)|turbot|\bbream|\bmullet|\bwhiting|grouper|\bperch\b|flounder|\bsprats?\b|\bkippers?\b|\beels?\b|pomfret|mojarra|herring|\baal\b|karpfen|steinbutt|seeteufel|flunder|crevette|pulpo|pescado|camaron|bacalao|baccala|\broe\b/;
const VEG_FISH = ["fish", "crustacean", "mollusc"];

function vegClean(text) {
  let t = text;
  // "Hühner- oder Gemüsebrühe": Das Rezept geht mit Gemüsebrühe
  if (VEG_BROTH_RE.test(t) && VEG_BROTH_PLANT.test(t)) t = t.replace(VEG_BROTH_MEAT, " ");
  for (const re of VEG_REPLACED) t = t.replace(re, " ");
  return t.replace(VEG_NOT, " ");
}
function vegHasFish(t) {
  const x = t.replace(/worcester[a-z]*|fish ?less/g, " ");
  return VEG_FISH_MORE.test(x) || VEG_FISH.some(k => { const a = ALLERGEN_BY_KEY[k].re; return a.has.test(a.not ? x.replace(a.not, " ") : x); });
}

let vegCache = new WeakMap(); // Rezept -> Ergebnis; angepasste Rezepte sind neue Objekte
function vegOf(r) {
  const hit = vegCache.get(r);
  if (hit) return hit;
  const why = [], check = [];
  let replaced = false; // Ersatzprodukt dabei: "Würstchen anbraten" meint dann das vegetarische
  const add = (list, x) => { if (x && !list.includes(x)) list.push(x); };
  for (const i of r.ing || []) {
    const raw = normalizeText(i.t || i.n), t = vegClean(raw), label = i.n || i.t;
    // Kennt das Wörterbuch die Zeile als Ersatzprodukt ("vegan ‘chicken’ pieces"), zählt der Fleischname nicht
    if (VEG_LABEL.test(raw) && !/\b(or|oder)\b/.test(raw) && /^Vegan/.test((shopNameOf(i).e || {}).name || "")) { replaced = true; continue; }
    if (VEG_MEAT.test(t) || vegHasFish(t)) { add(why, label); continue; }
    // Zweite Kontrolle: Was im Laden in der Fleisch- und Fischabteilung liegt, ist nicht vegetarisch
    if (VEG_LABEL.test(raw) || (t !== raw && VEG_REPLACED.some(re => raw.replace(re, "") !== raw))) replaced = true;
    const e = t === raw ? shopNameOf(i).e : null;
    if (e && e.aisle === "fleisch" && !VEG_LABEL.test(normalizeText(e.name))) { add(why, label); continue; }
    if ((VEG_CHECK.test(t) && !VEG_LABEL.test(raw)) || (VEG_BROTH_RE.test(t) && !VEG_BROTH_PLANT.test(raw))) add(check, label);
  }
  if (!why.length) {
    const title = normalizeText(r.title), t = vegClean(title);
    if ((VEG_MEAT.test(t) || vegHasFish(t)) && !VEG_LABEL.test(title)) add(why, "laut Titel");
    // Fleisch, das nur in der Zubereitung steht, fehlt in der Zutatenliste der Quelle
    else if (!VEG_LABEL.test(title) && !replaced && (r.steps || []).some(s => { const x = vegClean(normalizeText(s)); return VEG_ANIMAL_RE.test(x) || vegHasFish(x); })) add(why, "in der Zubereitung erwähnt");
    if (!(r.ing || []).length) add(why, "keine Zutaten angegeben");
  }
  const res = { ok: !why.length, why, check: why.length ? [] : check };
  vegCache.set(r, res);
  return res;
}
