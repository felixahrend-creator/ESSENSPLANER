/* Eigene Bibliothek: gemerkte Rezepte, eigene Rezepte, angepasste Rezepte und Bewertungen.
   Daten im Zustand (werden mit exportiert und per Gist gesichert):
   state.lib[id]     = { r: Rezept, own: true|false, edited: true|false, saved: "JJJJ-MM-TT" }
   state.ratings[id] = { s: 1–5, note: "", cooked: ["JJJJ-MM-TT", …], title }
   state.prices[key] = { e: Euro, per: "kg"|"Stk", name }   (eigene Preise, siehe prices.js) */
"use strict";

// ------------------------------------------------------------------ Zutaten zerlegen (wie scraper/ingredients.py)

const FRACTIONS = { "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅕": 0.2, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875 };
const ING_UNITS = {
  g: ["g", 1], gr: ["g", 1], gramm: ["g", 1], gram: ["g", 1], grams: ["g", 1],
  kg: ["g", 1000], kilo: ["g", 1000], kilogramm: ["g", 1000],
  ml: ["ml", 1], milliliter: ["ml", 1], l: ["ml", 1000], liter: ["ml", 1000], litre: ["ml", 1000], cl: ["ml", 10], dl: ["ml", 100],
  el: ["EL", 1], essl: ["EL", 1], "esslöffel": ["EL", 1], tbsp: ["EL", 1], tablespoon: ["EL", 1], tablespoons: ["EL", 1],
  tl: ["TL", 1], teel: ["TL", 1], "teelöffel": ["TL", 1], tsp: ["TL", 1], teaspoon: ["TL", 1], teaspoons: ["TL", 1],
  cup: ["ml", 240], cups: ["ml", 240], tasse: ["ml", 240], tassen: ["ml", 240],
  oz: ["g", 28.35], ounce: ["g", 28.35], ounces: ["g", 28.35], lb: ["g", 453.6], lbs: ["g", 453.6], pound: ["g", 453.6], pounds: ["g", 453.6], tbs: ["EL", 1],
  piece: ["Stk", 1], pieces: ["Stk", 1], cans: ["Dose", 1], tin: ["Dose", 1], pkg: ["Pck", 1], package: ["Pck", 1], packet: ["Pck", 1], packets: ["Pck", 1], sachet: ["Pck", 1], sachets: ["Pck", 1], carton: ["Pck", 1], cartons: ["Pck", 1], pot: ["Pck", 1], pots: ["Pck", 1], pouch: ["Pck", 1], pouches: ["Pck", 1], pkt: ["Pck", 1], pkts: ["Pck", 1], punnet: ["Pck", 1], bottle: ["Pck", 1], box: ["Pck", 1], container: ["Pck", 1], bag: ["Pck", 1], bags: ["Pck", 1],
  ozs: ["g", 28.35], unit: ["Stk", 1], units: ["Stk", 1], milliliters: ["ml", 1], millilitre: ["ml", 1], millilitres: ["ml", 1], litres: ["ml", 1000], liters: ["ml", 1000], tins: ["Dose", 1], jars: ["Glas", 1], packages: ["Pck", 1],
  bunch: ["Bund", 1], pint: ["ml", 473], pints: ["ml", 473], quart: ["ml", 946], quarts: ["ml", 946], clove: ["Zehe", 1], cloves: ["Zehe", 1], pinch: ["Prise", 1], slice: ["Scheibe", 1], slices: ["Scheibe", 1], jar: ["Glas", 1], handful: ["Handvoll", 1], dash: ["Schuss", 1],
  stk: ["Stk", 1], "stück": ["Stk", 1], st: ["Stk", 1],
  dose: ["Dose", 1], dosen: ["Dose", 1], can: ["Dose", 1], pck: ["Pck", 1], "päckchen": ["Pck", 1], packung: ["Pck", 1],
  bund: ["Bund", 1], zehe: ["Zehe", 1], zehen: ["Zehe", 1], prise: ["Prise", 1], prisen: ["Prise", 1],
  scheibe: ["Scheibe", 1], scheiben: ["Scheibe", 1], becher: ["Becher", 1], glas: ["Glas", 1],
  packungen: ["Pck", 1], bunde: ["Bund", 1], pkgs: ["Pck", 1], pks: ["Pck", 1], packs: ["Pck", 1], drizzle: ["EL", 1], splash: ["EL", 1], knob: ["EL", 1],
  handvoll: ["Handvoll", 1], msp: ["Msp", 1], schuss: ["Schuss", 1], spritzer: ["Schuss", 1],
};
const NUM_RE = "(?:\\d+\\s+\\d+/\\d+|\\d+[.,]\\d+|\\d+\\s*/\\s*\\d+|\\d+(?:\\s+[½⅓⅔¼¾⅕⅛⅜⅝⅞])?|[½⅓⅔¼¾⅕⅛⅜⅝⅞])";
const QTY_RE = new RegExp("^\\s*(" + NUM_RE + ")(?:\\s*(?:-|–|bis|to)\\s*(" + NUM_RE + "))?\\s*");

function parseNum(s) {
  s = s.trim().replace(",", ".");
  const mf = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mf && Number(mf[3])) return Number(mf[1]) + Number(mf[2]) / Number(mf[3]);
  const m = s.match(/^(\d+)\s+([½⅓⅔¼¾⅕⅛⅜⅝⅞])$/);
  if (m) return Number(m[1]) + FRACTIONS[m[2]];
  if (FRACTIONS[s] != null) return FRACTIONS[s];
  if (s.includes("/")) { const [a, b] = s.split("/").map(Number); return b ? a / b : null; }
  const n = Number(s); return isNaN(n) ? null : n;
}
function normalizeName(name) {
  const low = String(name).toLowerCase();
  // "große, rote Paprika", "(15 oz white beans)": das erste Stück, in dem nach den Beiwörtern noch etwas steht
  for (const part of low.replace(/\(.*?\)/g, " ").split(",").concat(low.replace(/[(),]/g, " "))) {
    const n = bareName(part);
    if (n) return n;
  }
  return "";
}
function bareName(n) {
  n = n.replace(/(^|\s)(of|frisch|frische|frischer|fresh|large|medium|small|groß|große|großer|klein|kleine|kleiner|mittelgroße|mittelgroßer)(?=\s|$)/g, " ");
  return n.replace(/[^a-zäöüß0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
function parseIngredient(text) {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  let rest = raw, qty = null, unit = "", factor = 1;
  const m = rest.match(QTY_RE);
  if (m) { qty = parseNum(m[1]); rest = rest.slice(m[0].length); }
  const um = rest.match(/^([A-Za-zÄÖÜäöüß/]+)\.?(?=\s|$)/);
  if (um && ING_UNITS[um[1].toLowerCase()]) { [unit, factor] = ING_UNITS[um[1].toLowerCase()]; rest = rest.slice(um[0].length); }
  rest = rest.replace(/^\s*of\s+/, "").trim();
  if (qty != null) qty = Math.round(qty * factor * 100) / 100;
  const name = rest || raw;
  return { t: raw, q: qty, u: unit, n: name, k: normalizeName(name) };
}

// Komplexität und Gesundheit wie im Scraper (scrape.py)
function complexityOf(nIng, nSteps, time) {
  const score = nIng / 6 + nSteps / 4 + (time || 30) / 45;
  return score < 4 ? 1 : score < 6.5 ? 2 : 3;
}
function healthOf(kcal, p) {
  let h = 3;
  if (kcal && p) { const d = p / kcal * 100; h += d >= 8 ? 0.5 : d < 4 ? -0.5 : 0; }
  return Math.max(1, Math.min(5, Math.round(h)));
}

// ------------------------------------------------------------------ Index aus Web-Rezepten + Bibliothek

let WEB = []; // Rezepte aus data/recipes.json, unverändert
let ALIAS = {}; // id eines aussortierten doppelten Rezepts -> id des behaltenen

// Vorrat und eigene Preise aus älteren Versionen ("fresh ginger") auf die Einkaufsnamen ("ingwer") umstellen
function migrateShopKeys() {
  for (const f of ["always", "have"]) state.pantry[f] = Array.from(new Set((state.pantry[f] || []).map(shopKey)));
  for (const k of Object.keys(state.prices || {})) {
    const n = shopKey(k);
    if (n === k) continue;
    if (!state.prices[n]) state.prices[n] = Object.assign({}, state.prices[k], { name: shopLabel(n) });
    delete state.prices[k];
  }
}

let indexPrices = ""; // eigene Preise, mit denen zuletzt gerechnet wurde
function rebuildIndex() {
  const lib = state.lib || {};
  migrateShopKeys();
  const webIds = new Set();
  RECIPES = [];
  for (const r of WEB) {
    webIds.add(r.id);
    const l = lib[r.id];
    RECIPES.push(l && l.edited && l.r ? l.r : r);
  }
  // eigene Rezepte und gemerkte, die es online nicht mehr gibt (Kopie aus der Bibliothek)
  for (const id of Object.keys(lib)) {
    const l = lib[id];
    if (l && l.r && l.r.ing) l.r.ing = (l.own ? l.r.ing : cleanIngredients(l.r.ing)).map(normalizeIng);
    if (!webIds.has(id) && l && l.r && l.r.kcal && l.r.p && l.r.servings) RECIPES.push(l.r);
  }
  BY_ID = {};
  RECIPES.forEach(r => { BY_ID[r.id] = r; });
  // Doppelte Rezepte werden aussortiert; Plan, Bewertung und Merkliste laufen dann über das behaltene weiter
  for (const id of Object.keys(ALIAS)) {
    const r = BY_ID[ALIAS[id]];
    if (!r || BY_ID[id]) continue;
    BY_ID[id] = r;
    if (state.ratings[id] && !state.ratings[r.id]) { state.ratings[r.id] = state.ratings[id]; delete state.ratings[id]; }
    if (state.hidden[id]) { state.hidden[r.id] = state.hidden[id]; delete state.hidden[id]; }
  }
  // Merken oder Löschen ändert keine Preise, der Zwischenspeicher bleibt dann stehen
  const prices = JSON.stringify(state.prices || {});
  if (prices !== indexPrices) { indexPrices = prices; clearPriceCache(); }
}

function inLib(id) { return !!(state.lib && state.lib[id]); }
function isOwn(id) { return !!(state.lib[id] && state.lib[id].own); }
function isEdited(id) { return !!(state.lib[id] && state.lib[id].edited); }
function myRating(id) { const x = state.ratings[id]; return x && x.s ? x.s : 0; }
function today() { return isoDate(new Date()); }
function stars(n) { return "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n); }
function fmtDay(iso) { const d = new Date(iso + "T12:00:00"); return d.getDate() + "." + (d.getMonth() + 1) + "." + (d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() : ""); }

function webOriginal(id) { return WEB.find(r => r.id === id) || null; }

function toggleLib(id) {
  const r = BY_ID[id]; if (!r) return;
  if (inLib(id)) { removeFromLib(id); return; }
  state.lib[id] = { r: JSON.parse(JSON.stringify(r)), own: false, edited: false, saved: today() };
  save(); rebuildIndex(); refreshLibViews();
}

function removeFromLib(id) {
  const old = state.lib[id]; if (!old) return;
  const title = old.r ? old.r.title : "Rezept";
  delete state.lib[id];
  save(); rebuildIndex(); closeModal(); refreshLibViews();
  const msg = old.own ? `„${title}“ gelöscht.` : old.edited ? `Deine Änderungen an „${title}“ verworfen.` : `„${title}“ aus der Bibliothek entfernt.`;
  showUndo(msg, () => { state.lib[id] = old; save(); rebuildIndex(); refreshLibViews(); });
}

function refreshLibViews() {
  renderCards();
  const active = document.querySelector(".tab.active");
  if (active && active.id === "tab-bibliothek") renderLibrary();
  if (active && active.id === "tab-plan") renderPlan();
}

// ------------------------------------------------------------------ Bewerten nach dem Kochen

function rateDialog(id) {
  const r = BY_ID[id]; if (!r) return;
  const old = state.ratings[id] || {};
  let s = old.s || 0;
  const cookedToday = (old.cooked || []).includes(today());
  openModal(`
    <h2>Wie war's?</h2>
    <p class="meta">${esc(r.title)}</p>
    <div class="stars" id="rd-stars" role="radiogroup" aria-label="Bewertung">
      ${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star" data-star="${n}" aria-label="${n} von 5">★</button>`).join("")}
      <span class="meta" id="rd-word"></span>
    </div>
    <label class="block">Notiz für nächstes Mal
      <textarea id="rd-note" rows="3" placeholder="z.B. mehr Knoblauch, Reis 10 Min länger, doppelte Menge Hähnchen">${esc(old.note || "")}</textarea></label>
    <label class="row"><input type="checkbox" id="rd-cooked" ${cookedToday ? "checked disabled" : "checked"}> Heute gekocht${(old.cooked || []).length ? ` <span class="meta">(bisher ${old.cooked.length}×, zuletzt ${fmtDay(old.cooked[old.cooked.length - 1])})</span>` : ""}</label>
    <label class="row"><input type="checkbox" id="rd-lib" ${inLib(id) ? "checked" : ""} ${isOwn(id) ? "disabled" : ""}> In meiner Bibliothek speichern</label>
    <label class="row hidden" id="rd-hide-row"><input type="checkbox" id="rd-hide"> Nicht mehr vorschlagen</label>
    <p class="form-actions">
      <button id="rd-save">Speichern</button>
      <button class="secondary" id="rd-edit">Speichern und Rezept anpassen</button>
    </p>`);
  const words = ["", "nicht nochmal", "naja", "gut", "sehr gut", "Lieblingsgericht"];
  const draw = () => {
    $all("[data-star]").forEach(b => b.classList.toggle("on", Number(b.dataset.star) <= s));
    $("#rd-word").textContent = s ? words[s] : "Tippe auf die Sterne";
    $("#rd-hide-row").classList.toggle("hidden", !(s && s <= 2) || isOwn(id));
  };
  draw();
  $("#rd-stars").addEventListener("click", e => {
    const b = e.target.closest("[data-star]"); if (!b) return;
    s = Number(b.dataset.star);
    if (s >= 4 && !inLib(id)) $("#rd-lib").checked = true;
    draw();
  });
  const commit = () => {
    const rec = { s, note: $("#rd-note").value.trim(), cooked: (old.cooked || []).slice(), title: r.title };
    if ($("#rd-cooked").checked && !rec.cooked.includes(today())) rec.cooked.push(today());
    if (rec.s || rec.note || rec.cooked.length) state.ratings[id] = rec; else delete state.ratings[id];
    const wantLib = $("#rd-lib").checked;
    if (wantLib && !inLib(id)) state.lib[id] = { r: JSON.parse(JSON.stringify(r)), own: false, edited: false, saved: today() };
    if (!wantLib && inLib(id) && !isOwn(id) && !isEdited(id)) delete state.lib[id];
    if (s && s <= 2 && $("#rd-hide").checked && !isOwn(id)) state.hidden[id] = r.title;
    save(); rebuildIndex();
  };
  $("#rd-save").addEventListener("click", () => { commit(); closeModal(); refreshLibViews(); });
  $("#rd-edit").addEventListener("click", () => { commit(); refreshLibViews(); editDialog(id); });
}

// ------------------------------------------------------------------ Rezept anlegen / anpassen

function editDialog(id) {
  const base = id ? BY_ID[id] : null;
  if (id && !base) return;
  const own = !id || isOwn(id);
  const r = base || { title: "", servings: 2, time: 30, kcal: "", p: "", c: "", f: "", ing: [], steps: [], url: "", img: "" };
  const v = x => (x == null ? "" : Math.round(x * 10) / 10);
  openModal(`
    <h2>${!id ? "Eigenes Rezept anlegen" : own ? "Rezept bearbeiten" : "Rezept anpassen"}</h2>
    ${id && !own ? `<p class="hint">Deine Version ersetzt das Original überall, auch im Wochenplan. Das Original von ${esc(r.src)} bleibt verlinkt, und mit „Änderungen verwerfen“ holst du es zurück.</p>` : ""}
    <div class="form">
      <label class="block">Name<input type="text" id="ed-title" value="${esc(r.title)}" placeholder="z.B. Hähnchen-Reis-Pfanne"></label>
      <div class="form-row">
        <label>Portionen im Rezept<input type="number" id="ed-serv" min="1" max="20" step="1" value="${v(r.servings)}"></label>
        <label>Zeit in Minuten<input type="number" id="ed-time" min="0" max="600" step="5" value="${v(r.time)}"></label>
      </div>
      <fieldset>
        <legend>Nährwerte <select id="ed-per" data-title="Nährwerte"><option value="1">pro Portion</option><option value="all">für das ganze Rezept</option></select></legend>
        <div class="form-row">
          <label>kcal<input type="number" id="ed-kcal" min="0" step="10" value="${v(r.kcal)}"></label>
          <label>Eiweiß g<input type="number" id="ed-p" min="0" step="1" value="${v(r.p)}"></label>
          <label>Kohlenhydrate g<input type="number" id="ed-c" min="0" step="1" value="${v(r.c)}"></label>
          <label>Fett g<input type="number" id="ed-f" min="0" step="1" value="${v(r.f)}"></label>
        </div>
        <p class="hint" id="ed-mine"></p>
      </fieldset>
      <label class="block">Zutaten, eine pro Zeile, für die oben angegebenen Portionen
        <textarea id="ed-ing" rows="8" placeholder="500 g Hähnchenbrust&#10;250 g Basmatireis&#10;1 Dose Kokosmilch&#10;2 EL Currypaste&#10;Salz">${esc(r.ing.map(i => i.t).join("\n"))}</textarea></label>
      <p class="hint" id="ed-ing-check"></p>
      <label class="block">Zubereitung, ein Schritt pro Zeile
        <textarea id="ed-steps" rows="6">${esc((r.steps || []).join("\n"))}</textarea></label>
      ${own ? `<label class="block">Link (optional)<input type="url" id="ed-url" value="${esc(r.url || "")}" placeholder="https://…"></label>
      <label class="block">Bild-Link (optional)<input type="url" id="ed-img" value="${esc(r.img || "")}" placeholder="https://…/bild.jpg"></label>` : ""}
    </div>
    <p class="form-error hidden" id="ed-err"></p>
    <p class="form-actions">
      <button id="ed-save">Speichern</button>
      ${id ? `<button class="secondary" id="ed-drop">${own ? "Rezept löschen" : isEdited(id) ? "Änderungen verwerfen" : "Abbrechen"}</button>` : `<button class="secondary" id="ed-cancel">Abbrechen</button>`}
    </p>`);

  const num = sel => { const x = parseFloat(String($(sel).value).replace(",", ".")); return isNaN(x) ? null : x; };
  const perServing = x => (x == null ? null : $("#ed-per").value === "all" ? x / (num("#ed-serv") || 1) : x);
  const preview = () => {
    const kcal = perServing(num("#ed-kcal")), p = perServing(num("#ed-p")), serv = num("#ed-serv");
    const fake = { kcal, p, servings: serv };
    $("#ed-mine").textContent = kcal && p && serv
      ? `Eine Mahlzeit in deiner Portionsgröße: ${fmt(p * factorFor(fake))} g Eiweiß, ${fmt(kcal * factorFor(fake))} kcal. Das Rezept reicht für ${fmt(serv / factorFor(fake), 1)} deiner Mahlzeiten.`
      : "Kalorien und Eiweiß werden gebraucht, damit das Rezept bei den Vorschlägen und im Plan auftaucht.";
    const lines = $("#ed-ing").value.split("\n").map(s => s.trim()).filter(Boolean);
    const noQty = lines.map(parseIngredient).filter(i => i.q == null).length;
    $("#ed-ing-check").textContent = lines.length
      ? `${lines.length} Zutaten erkannt${noQty ? `, davon ${noQty} ohne Menge (kommen nur ohne Menge auf die Einkaufsliste)` : ""}.`
      : "";
  };
  ["#ed-kcal", "#ed-p", "#ed-serv", "#ed-per", "#ed-ing"].forEach(s => $(s).addEventListener("input", preview));
  preview();

  $("#ed-save").addEventListener("click", () => {
    const err = m => { const e = $("#ed-err"); e.textContent = m; e.classList.remove("hidden"); e.scrollIntoView({ block: "nearest" }); };
    const title = $("#ed-title").value.trim();
    const servings = num("#ed-serv");
    const kcal = perServing(num("#ed-kcal")), p = perServing(num("#ed-p"));
    if (!title) return err("Bitte einen Namen eingeben.");
    if (!servings || servings <= 0) return err("Bitte die Zahl der Portionen eingeben.");
    if (!kcal || !p) return err("Bitte Kalorien und Eiweiß eingeben. Ohne die kann die App das Rezept nicht für dich skalieren.");
    const prevIng = {}; (base ? base.ing : []).forEach(i => { prevIng[i.t] = i; });
    const ing = $("#ed-ing").value.split("\n").map(s => s.trim()).filter(Boolean).map(t => prevIng[t] || parseIngredient(t));
    const steps = $("#ed-steps").value.split("\n").map(s => s.trim()).filter(Boolean);
    const time = num("#ed-time");
    const rid = id || "eigen-" + Date.now().toString(36) + uid().slice(0, 3);
    const rec = Object.assign({}, base || {}, {
      id: rid, title, servings, time: time || null, kcal, p, pManual: true, pSrc: undefined, servSrc: undefined, pEst: undefined,
      c: perServing(num("#ed-c")), f: perServing(num("#ed-f")),
      ing, steps, cx: complexityOf(ing.length, steps.length, time),
    });
    if (own) {
      Object.assign(rec, {
        src: "Eigenes Rezept", lang: "de", url: safeUrl($("#ed-url").value.trim()), img: safeUrl($("#ed-img").value.trim()),
        health: healthOf(kcal, p), rating: null, ratingCount: null, kw: [], added: rec.added || new Date().toISOString(),
      });
      state.lib[rid] = { r: rec, own: true, edited: false, saved: (state.lib[rid] && state.lib[rid].saved) || today() };
    } else {
      state.lib[rid] = { r: rec, own: false, edited: true, saved: (state.lib[rid] && state.lib[rid].saved) || today() };
    }
    save(); rebuildIndex(); refreshLibViews();
    recipeDetail(rid);
  });
  if ($("#ed-cancel")) $("#ed-cancel").addEventListener("click", closeModal);
  if ($("#ed-drop")) $("#ed-drop").addEventListener("click", () => {
    if (own || isEdited(id)) {
      if (own) { removeFromLib(id); return; }
      // angepasste Version verwerfen, gemerkt bleibt es (mit dem Original)
      const old = state.lib[id];
      const orig = webOriginal(id);
      if (orig) state.lib[id] = { r: JSON.parse(JSON.stringify(orig)), own: false, edited: false, saved: old.saved };
      else delete state.lib[id];
      save(); rebuildIndex(); refreshLibViews();
      showUndo("Änderungen verworfen.", () => { state.lib[id] = old; save(); rebuildIndex(); refreshLibViews(); });
      if (orig) recipeDetail(id); else closeModal();
      return;
    }
    recipeDetail(id);
  });
}

// ------------------------------------------------------------------ Bibliothek-Tab

function libraryIds(view) {
  const ids = new Set();
  if (view !== "rated") Object.keys(state.lib).forEach(id => ids.add(id));
  if (view === "all" || view === "rated") Object.keys(state.ratings).forEach(id => { if (state.ratings[id].s) ids.add(id); });
  return Array.from(ids).filter(id => BY_ID[id] && (view !== "own" || isOwn(id)) && (view !== "saved" || (inLib(id) && !isOwn(id))));
}

function lastCooked(id) { const c = state.ratings[id] && state.ratings[id].cooked; return c && c.length ? c[c.length - 1] : ""; }

function renderLibrary() {
  const view = $("#lib-view").value, sort = $("#lib-sort").value;
  const list = libraryIds(view).map(id => BY_ID[id]);
  const by = {
    rating: (a, b) => myRating(b.id) - myRating(a.id) || a.title.localeCompare(b.title),
    cooked: (a, b) => lastCooked(b.id).localeCompare(lastCooked(a.id)),
    name: (a, b) => a.title.localeCompare(b.title),
    p: (a, b) => myP(b) - myP(a),
    price: byMealPrice,
  }[sort];
  list.sort(by);
  const nOwn = Object.keys(state.lib).filter(isOwn).length;
  const nSaved = Object.keys(state.lib).length - nOwn;
  $("#lib-info").textContent = `${nSaved} gemerkt, ${nOwn} eigene, ${Object.keys(state.ratings).filter(id => state.ratings[id].s).length} bewertet.`;
  $("#lib-cards").innerHTML = list.map(r => cardHtml(r)).join("") ||
    `<p class="hint">${view === "own" ? "Noch keine eigenen Rezepte. Leg eins mit „Eigenes Rezept anlegen“ an." : "Noch leer. Bei einem Rezept auf „Merken“ tippen oder es nach dem Kochen bewerten."}</p>`;
}

// ------------------------------------------------------------------ Eigene Preise

// Suchname für die Preistabelle, wenn der Originaltext nicht bekannt ist ("~halbhartkase" -> "halbhartkäse")
function priceRaw(key) {
  if (key[0] !== "~") return "";
  const x = pantryIndex()[key];
  return x ? x.raw : key.slice(1);
}
function perText(key, per) {
  if (per !== "Stk") return SHOP_BY_KEY[key] && SHOP_BY_KEY[key].mode === "l" ? "pro Liter" : "pro kg";
  const p = pieceOf(priceRaw(key), key);
  return "pro " + (p ? p.word : "Stück");
}
function priceText(key, p) { return fmtEur(p.e) + " " + perText(key, p.per); }

/* Preis einer Zutat ändern. opts: raw = Originalname im Rezept, note = Zeile zur Menge, back = zurück statt schließen */
function priceDialog(key, name, after, opts) {
  const { raw, note, back } = opts || {};
  const src = raw || priceRaw(key);
  const own = state.prices[key];
  const now = currentPrice(src, key), auto = currentPrice(src, key, true);
  const piece = pieceOf(src, key);
  const autoTxt = { offer: "Angebot", table: "Schätzung", guess: "nicht in der Preistabelle, grob geschätzt" }[auto.src] + ": " + priceText(key, auto);
  openModal(`
    <h2>Preis für ${esc(name)}</h2>
    ${note ? `<p class="price-note">${note}</p>` : ""}
    <p class="hint">${own ? `Dein Preis: ${priceText(key, own)}. Ohne ihn gilt: ${autoTxt}.` : `Bisher ${autoTxt}.`} Dein Preis gilt überall in der App.</p>
    <form id="pr-form" novalidate autocomplete="off">
      <p class="form-row">
        <label>Preis in €<input type="number" id="pr-e" min="0" step="any" inputmode="decimal" value="${Math.round(now.e * 100) / 100}"></label>
        <label>für<select id="pr-per">
          <option value="kg">1 kg bzw. 1 Liter</option>
          ${piece || now.per === "Stk" ? `<option value="Stk">1 ${piece ? `${piece.word} (ca. ${fmt(piece.g)} g)` : "Stück"}</option>` : ""}
          <option value="pack">eine Packung mit …</option></select></label>
        <label id="pr-pack" class="hidden">Inhalt in g bzw. ml<input type="number" id="pr-g" min="1" step="any" inputmode="decimal" placeholder="z.B. 500"></label>
      </p>
      <p class="pantry-msg" id="pr-msg" role="status"></p>
      <p class="form-actions"><button>Speichern</button>${own ? ' <button type="button" class="secondary" id="pr-reset">Eigenen Preis löschen</button>' : ""}${back ? ' <button type="button" class="secondary" id="pr-back">Zurück zum Rezept</button>' : ""}</p>
    </form>`);
  $("#pr-per").value = now.per;
  $("#pr-e").select();
  const num = id => parseFloat(String($(id).value).replace(",", "."));
  const done = () => { save(); clearPriceCache(); if (!back) closeModal(); if (after) after(); if (back) back(); };
  $("#pr-per").addEventListener("change", e => {
    const pack = e.target.value === "pack";
    $("#pr-pack").classList.toggle("hidden", !pack);
    $("#pr-e").value = ""; // der alte Wert gilt für eine andere Menge
    $("#pr-e").focus();
  });
  $("#pr-form").addEventListener("input", () => { $("#pr-msg").textContent = ""; });
  $("#pr-form").addEventListener("submit", ev => {
    ev.preventDefault();
    let e = num("#pr-e"), per = $("#pr-per").value;
    if (!(e >= 0)) { $("#pr-msg").textContent = "Bitte einen Preis eintragen."; return; }
    if (per === "pack") {
      const g = num("#pr-g");
      if (!(g > 0)) { $("#pr-msg").textContent = "Bitte eintragen, wie viel in der Packung ist."; return; }
      e = Math.round(e / g * 1e5) / 100; per = "kg";
    }
    state.prices[key] = { e, per, name };
    done();
  });
  if ($("#pr-reset")) $("#pr-reset").addEventListener("click", () => { delete state.prices[key]; done(); });
  if (back) $("#pr-back").addEventListener("click", back);
}

// Zutat i eines Rezepts antippen: Preis ändern, danach geht es im Rezept an derselben Stelle weiter
function recipePriceDialog(id, idx, meals) {
  const r = BY_ID[id], i = r && r.ing[idx]; if (!i) return;
  const s = shopNameOf(i), raw = i.k || String(i.n || "").toLowerCase(), sc = scaleFor(r, meals);
  const top = $("#modal").scrollTop;
  const g = gramsOf(i.q * sc, i.u, ingRule(raw, s.key) || PRICE_FALLBACK);
  const amt = i.u === "g" || i.u === "ml" ? "" : ` (ca. ${esc(fmtAmount(g, "g"))})`;
  priceDialog(s.key, s.name, refreshPrices, {
    raw,
    note: `In diesem Rezept: ${ingLine(i, sc)}${amt} = ${fmtEur(ingredientPrice(raw, i.q * sc, i.u, s.key).eur)}. Stimmt die Menge nicht, ändere sie im Rezept über „${isOwn(id) ? "Bearbeiten" : "Anpassen"}“.`,
    back: () => { recipeDetail(id, meals); $("#modal").scrollTop = top; },
  });
  $("#modal").scrollTop = 0;
}

// Alles neu zeichnen, was Preise zeigt
function refreshPrices() {
  renderPlan(); renderCards(); warmUp();
  const a = document.querySelector(".tab.active");
  if (a && a.id === "tab-einkauf") renderShopping();
  if (a && a.id === "tab-einstellungen") renderSettings();
  if (a && a.id === "tab-bibliothek") renderLibrary();
}

// Suche in den Einstellungen: Wörterbuch (wie beim Vorrat), dazu Zutaten, die nur so in Rezepten stehen
function priceSuggest(text) {
  const q = shopNorm(text), hits = pantrySuggest(text);
  if (q.length > 2) {
    const all = pantryIndex();
    hits.push(...Object.keys(all).filter(k => k[0] === "~" && shopNorm(all[k].name).includes(q)).sort((a, b) => all[b].n - all[a].n).slice(0, 5));
  }
  return hits;
}
function renderPriceHits() {
  const text = $("#price-search").value.trim();
  const keys = text ? priceSuggest(text) : [];
  $("#price-hits").innerHTML = keys.map(k => {
    const p = currentPrice(priceRaw(k), k);
    const src = { own: "dein Preis", offer: "Angebot", table: "geschätzt", guess: "grob geschätzt" }[p.src];
    return `<button type="button" class="price-hit" data-price="${esc(k)}" data-pname="${esc(pantryLabel(k))}"><span>${esc(pantryLabel(k))}</span><span class="val">${priceText(k, p)} <small>${src}</small></span></button>`;
  }).join("") || (text ? `<p class="hint">Keine Zutat gefunden. Prüf die Schreibweise oder versuch einen allgemeineren Namen.</p>` : "");
}
function bindPriceSearch() {
  $("#price-search").addEventListener("input", renderPriceHits);
  $("#price-form").addEventListener("submit", e => { e.preventDefault(); $("#price-search").blur(); });
}
