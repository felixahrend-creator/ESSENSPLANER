/* Lädt die Rechenfunktionen der App (prices.js, library.js, zutaten.js, allergens.js, vegetarisch.js) in Node,
   damit Prüfung und App garantiert gleich rechnen. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const ctx = { state: { prices: {}, lib: {}, ratings: {}, diet: { avoid: [], words: "" } }, console };
vm.createContext(ctx);
for (const f of ["prices.js", "library.js", "zutaten.js", "allergens.js", "vegetarisch.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
module.exports = Object.assign({ root }, vm.runInContext(
  "({ parseIngredient, normalizeIng, checkProtein, cleanIngredients, unbreak, shopNameOf, addToShop, ingRule, gramsOf, recipePrice, clearPriceCache, state, ingredientPrice, complexityOf, allergensOf, vegOf })", ctx));
