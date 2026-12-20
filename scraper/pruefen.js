/* Prüft und bereinigt data/recipes.json nach dem Einsammeln (läuft im Workflow nach scrape.py,
   lässt sich aber auch jederzeit von Hand starten: node scraper/pruefen.js).
   Benutzt dieselben Funktionen wie die App (prices.js, library.js), damit App und Daten gleich rechnen:
   - Mengen in Klammern werden zur echten Menge: "1 (ca. 200 g) Hähnchenfilet" -> 200 g (1 Stück),
     damit sie beim Skalieren mitwachsen.
   - "1 1/2 lb ..." wird neu zerlegt (ältere Scraper-Versionen lasen nur die 1).
   - Eiweiß wird aus den Zutaten nachgerechnet. Ist die Angabe der Quelle deutlich höher, gilt der
     berechnete Wert; die Quellangabe bleibt in pSrc. Mehrfaches Ausführen ändert nichts weiter. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const ctx = { state: { prices: {}, lib: {}, ratings: {} }, console };
vm.createContext(ctx);
for (const f of ["prices.js", "library.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
const { parseIngredient, normalizeIng, checkProtein } = vm.runInContext("({ parseIngredient, normalizeIng, checkProtein })", ctx);

const file = path.join(root, "data", "recipes.json");
const db = JSON.parse(fs.readFileSync(file, "utf8"));
let reparsed = 0, paren = 0, fixed = 0, checked = 0;
for (const r of db.recipes) {
  r.ing = (r.ing || []).map(i => {
    let x = i;
    if (/^\s*\d+\s+\d+\/\d+\s/.test(i.t || "") && i.pcs == null) {
      const p = parseIngredient(i.t);
      if (p.q !== i.q) { x = p; reparsed++; }
    }
    const n = normalizeIng(x);
    if (n !== x) paren++;
    return n;
  });
  const before = r.pSrc, beforeServ = r.servSrc;
  checkProtein(r);
  if (r.pEst != null) checked++;
  if (before == null && r.pSrc != null) { fixed++; console.log(`Eiweiß korrigiert: ${r.title} (${r.src}): ${r.pSrc} g -> ${r.p} g pro Portion`); }
  if (beforeServ == null && r.servSrc != null) { fixed++; console.log(`Portionen korrigiert: ${r.title} (${r.src}): ${r.servSrc} -> ${r.servings} (Nährwerte galten fürs ganze Rezept)`); }
}
fs.writeFileSync(file, JSON.stringify(db, null, 0).replace(/^\{/, "{"), "utf8");
console.log(`${db.recipes.length} Rezepte: ${reparsed} Mengen neu gelesen, ${paren} Klammer-Mengen übernommen, ${checked} Eiweißwerte nachgerechnet, ${fixed} korrigiert.`);
