/* Prüft und bereinigt data/recipes.json. Läuft im Workflow nach jedem Sammellauf über ALLE Rezepte, alte wie neue,
   und lässt sich jederzeit von Hand starten: node scraper/pruefen.js (nur ansehen: --dry).
   Rechnet mit denselben Funktionen wie die App (kern.js). Reihenfolge pro Rezept:
   1. Texte: falsch gelesene Umlaute, HTML-Reste, interne Kürzel im Titel, Zubereitungsschritte (regeln.js)
   2. Zutaten: Blöcke zerlegen, Einheiten, Mengen in Klammern "(je 250 g)" (zutaten.js, prices.js)
   3. Eiweiß und Portionszahl gegen die Zutaten nachrechnen (checkProtein), Kochzeit und Schwierigkeit
   4. Doppelte und Unplausibles aussortieren (regeln.js). Aussortierte Links stehen mit Grund in seen.json
      und werden nicht noch einmal geholt. Von Doppelten zeigt "alias" auf das behaltene Rezept.
   Ergebnis: data/pruefbericht.md. Mehrfaches Ausführen ändert nichts weiter. Fällt ungewöhnlich viel weg, bricht
   das Skript ab, bevor etwas gespeichert wird; die App behält dann den alten Stand. */
"use strict";
const fs = require("fs");
const path = require("path");
const K = require("./kern.js");
const Q = require("./regeln.js");

const MAX_LOSS = 0.15; // höchstens so viel darf ein Lauf aussortieren

// Schritt 1 bis 3 für ein Rezept; ändert r und meldet, was sich getan hat
function repair(r, count = () => {}) {
  const fix = t => Q.fixText(t, K.unbreak);
  const before = JSON.stringify([r.title, r.cat, r.cuisine, r.kw, r.steps]);
  r.title = Q.fixTitle(fix(r.title || ""));
  r.cat = fix(r.cat); r.cuisine = fix(r.cuisine); r.kw = (r.kw || []).map(fix);
  const steps = Q.fixSteps((r.steps || []).map(fix));
  r.steps = steps;
  if (JSON.stringify([r.title, r.cat, r.cuisine, r.kw, r.steps]) !== before) count("Texte bereinigt");

  const ingBefore = JSON.stringify(r.ing);
  r.ing = K.cleanIngredients((r.ing || []).map(i => {
    const t = fix(i.t);
    return t !== i.t || (/^\s*\d+\s+\d+\/\d+\s/.test(t || "") && i.pcs == null) ? K.parseIngredient(t) : i;
  })).map(K.normalizeIng);
  // Aus einer zerlegten Zeile können Teile entstehen, die selbst noch einmal gelesen werden müssen
  for (let n = 0; n < 4; n++) {
    const next = K.cleanIngredients(r.ing).map(K.normalizeIng).map(i => Object.assign(i, { t: (i.t || "").replace(/\s+/g, " "), n: (i.n || "").replace(/\s+/g, " ") }));
    const same = JSON.stringify(next) === JSON.stringify(r.ing);
    r.ing = next;
    if (same) break;
  }
  if (JSON.stringify(r.ing) !== ingBefore) count("Zutaten oder Mengen berichtigt");

  const nut = r.p + "/" + r.servings;
  K.checkProtein(r);
  if (r.p + "/" + r.servings !== nut) count("Eiweiß oder Portionen berichtigt");

  if (r.time != null && !(r.time >= 5)) { r.time = null; count("Kochzeit unglaubwürdig, entfernt"); }
  r.cx = K.complexityOf(r.ing.length, r.steps.length, r.time);
  return r;
}

const gramsOfLine = i => K.gramsOf(i.q, i.u, K.ingRule(i.k, K.shopNameOf(i).key) || { st: 100 });
const helpers = { grams: gramsOfLine, price: K.recipePrice };
const shopKeys = r => new Set(r.ing.map(i => K.shopNameOf(i).key));

function check(recipes) {
  const counts = {}, dropped = [];
  const count = k => { counts[k] = (counts[k] || 0) + 1; };
  const good = [];
  for (const r of recipes) {
    repair(r, count);
    const why = Q.rejectReason(r, helpers);
    if (why) dropped.push({ r, why }); else good.push(r);
  }
  // Vorrang bei Doppelten: das Rezept mit den vollständigeren Mengen
  const twins = Q.findDuplicates(good, shopKeys, r => (K.recipePrice(r).incomplete ? 1 : 0));
  const keep = good.filter(r => !twins.has(r.id));
  for (const r of good) if (twins.has(r.id)) dropped.push({ r, why: "doppelt" });
  return { keep, dropped, twins, counts };
}

// Kennzahlen, an denen man sieht, ob eine neue Quelle schlecht gelesen wird
function stats(recipes) {
  const src = {}, unknown = {};
  const all = { n: 0, lines: 0, known: 0, noPrice: 0, corrected: 0, unsure: 0, veg: 0 };
  for (const r of recipes) {
    const s = src[r.src] || (src[r.src] = { n: 0, lines: 0, known: 0, noPrice: 0, corrected: 0 });
    for (const x of [s, all]) {
      x.n++;
      if (K.recipePrice(r).incomplete) x.noPrice++;
      if (r.pSrc != null || r.servSrc != null) x.corrected++;
    }
    if (K.vegOf(r).ok) all.veg++;
    if (K.allergensOf(r).incomplete) all.unsure++;
    for (const i of r.ing) {
      const e = K.shopNameOf(i);
      s.lines++; all.lines++;
      if (e.e) { s.known++; all.known++; } else unknown[e.name.toLowerCase()] = (unknown[e.name.toLowerCase()] || 0) + 1;
    }
  }
  return { src, all, unknown };
}

const pct = (a, b) => (b ? (100 * a / b).toFixed(1).replace(".", ",") : "0") + " %";
function report(res, total) {
  const s = stats(res.keep);
  const by = {};
  for (const d of res.dropped) (by[d.why] = by[d.why] || []).push(d.r);
  const out = [`# Prüfbericht Rezepte`, ``,
    `Automatisch erstellt von scraper/pruefen.js. ${total} Rezepte geprüft, ${res.keep.length} in der App.`, ``,
    `- Zutaten erkannt (deutscher Einkaufsname, Preis): ${pct(s.all.known, s.all.lines)}`,
    `- Eiweiß oder Portionszahl gegenüber der Quelle berichtigt: ${s.all.corrected}`,
    `- Ohne Preis, weil Mengen fehlen: ${s.all.noPrice}`,
    `- Als vegetarisch erkannt: ${s.all.veg}`,
    `- Zutatenliste der Quelle offenbar unvollständig (die App warnt dann bei Allergenen): ${s.all.unsure}`, ``, `## In diesem Lauf`, ``];
  const c = Object.entries(res.counts);
  out.push(...(c.length ? c.map(([k, n]) => `- ${k}: ${n}`) : ["- nichts zu berichtigen"]));
  out.push(``, `### Aussortiert`, ``);
  const b = Object.entries(by).sort((x, y) => y[1].length - x[1].length);
  out.push(...(b.length ? b.map(([k, l]) => `- ${k}: ${l.length} (z. B. ${l.slice(0, 3).map(r => `[${r.title.replace(/[[\]|]/g, "")}](${r.url})`).join(", ")})`) : ["- nichts"]));
  out.push(``, `## Quellen, deren Zutaten schlecht erkannt werden (unter 90 %)`, ``);
  const weak = Object.entries(s.src).filter(([, x]) => x.known / x.lines < 0.9).sort((x, y) => x[1].known / x[1].lines - y[1].known / y[1].lines);
  out.push(...(weak.length ? weak.map(([k, x]) => `- ${k}: ${pct(x.known, x.lines)} bei ${x.n} Rezepten`) : ["- keine"]));
  out.push(``, `## Häufigste unbekannte Zutaten (in zutaten.js ergänzen)`, ``);
  out.push(...Object.entries(s.unknown).sort((x, y) => y[1] - x[1]).slice(0, 25).map(([k, n]) => `- ${k}: ${n}`));
  return out.join("\n") + "\n";
}

function main() {
  const dry = process.argv.includes("--dry");
  const file = path.join(K.root, "data", "recipes.json"), seenFile = path.join(K.root, "data", "seen.json");
  const db = JSON.parse(fs.readFileSync(file, "utf8"));
  const total = db.recipes.length;
  const res = check(db.recipes);
  const text = report(res, total);
  console.log(text);
  if (total > 50 && res.keep.length < total * (1 - MAX_LOSS)) {
    console.error(`Abbruch: ${total - res.keep.length} von ${total} Rezepten würden wegfallen. Das sieht nach einem Fehler in den Regeln oder einer Quelle aus, nichts gespeichert.`);
    process.exit(1);
  }
  if (dry) return;
  // Verweise auf Rezepte, die inzwischen selbst ersetzt wurden, weiterreichen
  const alias = Object.assign({}, db.alias, Object.fromEntries(res.twins));
  const ids = new Set(res.keep.map(r => r.id));
  for (const id of Object.keys(alias)) {
    let to = alias[id];
    for (let n = 0; n < 5 && !ids.has(to) && alias[to]; n++) to = alias[to];
    if (ids.has(to) && !ids.has(id)) alias[id] = to; else delete alias[id];
  }
  fs.writeFileSync(file, JSON.stringify(Object.assign({}, db, { count: res.keep.length, alias, recipes: res.keep })), "utf8");
  if (res.dropped.length && fs.existsSync(seenFile)) {
    const seen = JSON.parse(fs.readFileSync(seenFile, "utf8"));
    for (const d of res.dropped) seen[d.r.url] = "geprüft: " + d.why;
    fs.writeFileSync(seenFile, JSON.stringify(seen, null, 1).replace(/\n /g, "\n"), "utf8");
  }
  if (res.dropped.length || Object.keys(res.counts).length || !fs.existsSync(path.join(K.root, "data", "pruefbericht.md"))) fs.writeFileSync(path.join(K.root, "data", "pruefbericht.md"), text, "utf8");
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
}

module.exports = { repair, check, helpers };
if (require.main === module) main();
