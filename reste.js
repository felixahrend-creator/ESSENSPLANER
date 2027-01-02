/* Reste verwerten: Rezepte nach Zutaten suchen, die gerade übrig sind ("Kartoffeln" findet auch "potatoes").
   Getrennt vom Vorrat (dort stehen Dinge, die immer da sind und nicht auf den Einkaufszettel sollen).
   Übersetzt wird mit dem Wörterbuch der Einkaufsliste (zutaten.js), Oberbegriffe stehen hier. */
"use strict";

// Oberbegriffe: Name, weitere Schreibweisen, passende Einkaufsnamen
const LEFT_GROUPS = [
  ["Paprika", "paprikaschote paprikaschoten", /^((rote|grüne|gelbe) )?paprika$/],
  ["Tomaten", "tomate", /^(tomaten|kirschtomaten)$/],
  ["Zwiebeln", "zwiebel", /^(rote )?zwiebeln$/],
  ["Pilze", "pilz mushroom mushrooms", /pilze?$|^(champignons|austernpilze|kräuterseitlinge|pfifferlinge)$/],
  ["Hähnchen", "hühnchen huhn hähnchenfleisch hühnerfleisch chicken", /hähnchen/],
  ["Pute", "putenfleisch truthahn turkey", /^puten(?!.*(bacon|aufschnitt))/],
  ["Hackfleisch", "hack gehacktes mince", /hackfleisch$/],
  ["Rindfleisch", "rind beef", /^(rind(?!erbrühe)|roastbeef)/],
  ["Schweinefleisch", "schwein pork", /^(schwein|pulled pork|spareribs|kasseler)/],
  ["Lammfleisch", "lamm lamb", /^lamm/],
  ["Fleisch", "", /hähnchen|^puten|^rind(?!erbrühe)|^schwein|^lamm|^kalbs(?!fond)|^enten|hackfleisch$|^(roastbeef|pulled pork|spareribs|kasseler)/],
  ["Fisch", "fischfilet fish", /lachs|forelle|zander|kabeljau|fischfilet|tilapia|^thunfisch/],
  ["Wurst", "würstchen sausage", /wurst|würste|^(chorizo|salami)$/],
  ["Schinken", "ham", /schinken$/],
  ["Speck", "bacon", /^(bacon|speckwürfel)$/],
  ["Käse", "cheese", /käse|^(cheddar|gouda|mozzarella|parmesan|feta|cotija)/],
  ["Joghurt", "yoghurt yogurt", /^(griechischer )?joghurt$/],
  ["Nudeln", "nudel pasta", /nudeln$|^(spaghetti|penne|fusilli|rigatoni|farfalle|linguine|tagliatelle|fettuccine|makkaroni|orzo|orecchiette)$/],
  ["Reis", "rice", /^((basmati|jasmin|natur|risotto|wild|sushi)reis|reis)$/],
  ["Linsen", "linse lentils", /linsen$/],
  ["Bohnen", "bohne beans", /^((schwarze|weiße|gemischte|dicke|grüne) bohnen|(kidney|pinto|wachs)bohnen)$/],
  ["Erbsen", "erbse peas", /^tk-erbsen$/],
  ["Mais", "corn", /^(mais|tk-mais|maiskolben)$/],
  ["Spinat", "spinach", /^(tk-)?spinat$/],
  ["Brokkoli", "broccoli", /^(tk-)?brokkoli$/],
  ["Kohl", "cabbage", /^(weißkohl|rotkohl|spitzkohl|chinakohl|wirsing|grünkohl)$/],
  ["Salat", "blattsalat lettuce", /^(blatt|kopf|eisberg|römer|feld)salat$|^rucola$/],
  ["Sellerie", "celery", /sellerie$/],
  ["Brot", "bread", /^(toast|vollkorn|sauerteig)brot$|^(fladenbrote|naan-brote|baguette|ciabatta|brötchen)$/],
  ["Tortillas", "tortilla wraps wrap", /tortillas$/],
  ["Beeren", "beere berries", /beeren$|^beerenmischung$/],
  ["Oliven", "olive olives", /oliven$/],
  ["Nüsse", "nuss nuts", /nüsse$|^(cashewkerne|mandeln)$/],
].map(([name, alias, re]) => {
  const keys = new Set(Object.keys(SHOP_BY_KEY).filter(k => re.test(k) && !/wacholder/.test(k)));
  return { name, keys, words: [name].concat(alias.split(" ")).filter(Boolean).map(shopNorm) };
});

/* Eingabe verstehen. Ergebnis: { name, keys, words }
   keys = passende Einkaufsnamen, words = Wortanfang für Zutaten, die nicht im Wörterbuch stehen */
const leftCache = new Map();
function leftTerm(text) {
  const norm = shopNorm(text);
  if (!leftCache.has(norm)) leftCache.set(norm, findLeftTerm(String(text).trim(), norm));
  return leftCache.get(norm);
}
function findLeftTerm(text, norm) {
  const g = LEFT_GROUPS.find(x => x.words.includes(norm));
  if (g) return { name: g.name, keys: g.keys, word: "" };
  const s = shopEntry(text);
  if (s.e) {
    const keys = new Set([s.key]);
    // "Rote Paprika" passt auch, wenn das Rezept nur "Paprika" sagt
    const up = LEFT_GROUPS.find(x => x.keys.has(s.key) && x.keys.has(x.name.toLowerCase()));
    if (up) keys.add(up.name.toLowerCase());
    return { name: s.name, keys, word: "" };
  }
  // Unbekannt oder erst halb getippt ("kart"): Wortanfang in Einkaufsnamen und Originaltext
  const starts = k => norm.length > 2 && (" " + shopNorm(k)).includes(" " + norm);
  return { name: text, keys: new Set(Object.keys(SHOP_BY_KEY).filter(starts)), word: norm.length > 2 ? norm : "" };
}

function leftLineHit(i, term) {
  const s = shopNameOf(i);
  return term.keys.has(s.key) || !!term.word && (" " + shopNorm(i.n || i.t)).includes(" " + term.word);
}
// Einkaufsnamen eines Rezepts, gemerkt: Die Suche geht bei jedem Rest mehrmals über alle Rezepte
const leftKeys = new WeakMap(); // Rezept -> { ing, keys, names }; names = Vorschläge beim Tippen, ing zeigt, ob sich die Zutatenliste geändert hat
function leftInfoOf(r) {
  let x = leftKeys.get(r);
  if (!x || x.ing !== r.ing) {
    const s = r.ing.map(shopNameOf), uniq = l => Array.from(new Set(l));
    x = { ing: r.ing, keys: uniq(s.map(y => y.key)), names: uniq(s.filter(y => y.e && y.e.aisle !== "gewuerz").map(y => y.name)) };
    leftKeys.set(r, x);
  }
  return x;
}
function usesLeft(r, term) {
  return leftInfoOf(r).keys.some(k => term.keys.has(k)) || !!term.word && r.ing.some(i => leftLineHit(i, term));
}

function leftTerms() { return (state.left.items || []).map(leftTerm); }
function leftCount(r, terms) { return terms.filter(t => usesLeft(r, t)).length; }

// Nur Rezepte mit mindestens einem Rest. Wer mehr Reste verbraucht, steht vorn, sonst bleibt die Reihenfolge.
function withLeft(list, terms) {
  if (!terms.length) return list;
  return list.map(r => ({ r, n: leftCount(r, terms) })).filter(x => x.n).sort((a, b) => b.n - a.n).map(x => x.r);
}

// "600 g Kartoffeln, 2 Möhren": was von den Resten in so viele Mahlzeiten wandert
function leftUse(r, terms, meals) {
  const sc = scaleFor(r, meals), items = {};
  for (const i of r.ing) {
    if (!terms.some(t => leftLineHit(i, t))) continue;
    const s = shopNameOf(i);
    const id = s.e ? s.key : s.key + "|" + i.u;
    if (!items[id]) items[id] = { name: s.name, e: s.e, u: i.u };
    addToShop(items[id], i, sc);
  }
  return Object.values(items).map(it => { const a = shopAmount(it); return (a.amt ? a.amt + " " : "") + a.name; }).join(", ");
}
function leftNote(r, terms) {
  const use = terms.length ? leftUse(r, terms, 2) : "";
  return use ? `<span class="left-note">Verbraucht ${esc(use)} <small>(2 Mahlzeiten)</small></span>` : "";
}

// ------------------------------------------------------------------ Eingabe über den Vorschlägen

function addLeft(text) {
  for (const p of String(text).split(/[,;\n]|\s+(?:und|and)\s+/i).map(s => s.trim()).filter(s => s.length > 1)) {
    const name = leftTerm(p).name;
    if (!state.left.items.includes(name)) state.left.items.push(name);
  }
}
function renderLeft() {
  $("#left-chips").innerHTML = state.left.items.map((n, i) =>
    `<button type="button" class="left-chip" data-left="${i}" aria-label="${esc(n)} entfernen">${esc(n)} <span aria-hidden="true">×</span></button>`).join("");
}
// Vorschläge beim Tippen: was in den geladenen Rezepten vorkommt, Häufiges zuerst
let leftOptionsFor = ""; // teuer, deshalb nur neu, wenn Rezepte dazukommen oder wegfallen
function fillLeftOptions() {
  const ids = RECIPES.map(r => r.id).join();
  if (leftOptionsFor === ids) return;
  leftOptionsFor = ids;
  const n = {};
  RECIPES.forEach(r => leftInfoOf(r).names.forEach(k => { n[k] = (n[k] || 0) + 1; }));
  const names = LEFT_GROUPS.map(g => g.name).concat(Object.keys(n).sort((a, b) => n[b] - n[a]));
  $("#left-options").innerHTML = Array.from(new Set(names)).map(x => `<option value="${esc(x)}">`).join("");
}
function bindLeft() {
  const changed = () => { save(); shown = PAGE; renderLeft(); renderCards(); };
  $("#left-form").addEventListener("submit", e => {
    e.preventDefault();
    const inp = $("#left-input");
    addLeft(inp.value); inp.value = "";
    changed();
  });
  $("#left-chips").addEventListener("click", e => {
    const b = e.target.closest("[data-left]"); if (!b) return;
    state.left.items.splice(Number(b.dataset.left), 1);
    changed();
  });
  renderLeft();
}

// Zeile unter den Resten: was fehlt und warum
function renderLeftInfo(list, terms) {
  const box = $("#left-info");
  box.classList.toggle("hidden", !terms.length || !RECIPES.length);
  if (!terms.length) return;
  const all = RECIPES.filter(r => !state.hidden[r.id]);
  const none = terms.filter(t => !all.some(r => usesLeft(r, t))).map(t => t.name);
  const blocked = all.filter(r => leftCount(r, terms)).length - list.length;
  const msg = [];
  if (none.length) msg.push(`Kein Rezept mit ${none.join(", ")} gefunden, versuch es mit einem anderen Wort.`);
  if (terms.length > 1 && list.length) {
    const full = list.filter(r => leftCount(r, terms) === terms.length).length;
    msg.push(`${full ? `${full} ${full === 1 ? "Rezept verbraucht" : "Rezepte verbrauchen"} alles` : "Kein passendes Rezept verbraucht alles"}, die mit den meisten Resten stehen oben.`);
  }
  if (blocked) msg.push(`${blocked} ${blocked === 1 ? "weiteres passt" : "weitere passen"} nicht zu deinen Filtern.`);
  box.textContent = msg.join(" ");
}
