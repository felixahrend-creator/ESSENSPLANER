/* Essensplaner – läuft komplett im Browser. Rezepte kommen aus data/recipes.json,
   alle persönlichen Daten (Plan, Einstellungen, Vorrat, Bibliothek, Bewertungen, Preise) liegen im localStorage.
   Preise: prices.js · Bibliothek, eigene Rezepte, Bewertungen: library.js · Allergene: allergens.js · Vegetarisch: vegetarisch.js · Reste: reste.js · Vorrat eintippen: vorrat.js · Auswahllisten und Reiter: picker.js */
"use strict";

const STORE_KEY = "essensplaner.v1";
const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const PAGE = 36;

const DEFAULTS = {
  settings: { mode: "factor", factor: 1.5, kcalMeal: 900, proteinDay: 150 },
  filters: { minP: 50, minDens: 0, maxTime: 0, maxCx: 3, minRating: 0, minHealth: 1, maxPrice: 0, lang: "all", src: "all", cui: "all", q: "", sort: "p", warm: true, veg: false, onlyLib: false },
  diet: { avoid: [], words: "", unsure: false }, // Allergene und Unverträglichkeiten (allergens.js)
  week: { start: "", days: 7, shopDay: 3, shopDay2: 8, times: [30, 30, 30, 30, 30, 60, 60] }, // days: Länge des Plans, shopDay/shopDay2: Zwischeneinkäufe (0 = keiner)
  plan: { cooks: {}, slots: {} },
  pantry: { always: [], have: [] },
  checked: {},
  hidden: {}, // rausgeworfene Rezepte: id -> Titel (bleiben auch nach neuen Scrapes weg)
  lib: {},     // Bibliothek: gemerkte, eigene und angepasste Rezepte (library.js)
  ratings: {}, // eigene Bewertungen, Notizen, Koch-Daten (library.js)
  left: { items: [] }, // Reste, nach denen gesucht wird (reste.js), getrennt vom Vorrat
  prices: {},  // eigene Zutatenpreise (prices.js)
  offers: { on: true, zip: "50668", markets: [126802, 126765] }, // Wochenangebote (angebote.js): PLZ, Marktguru-Händlernummern (REWE, PENNY)
  quick: { slots: {}, max: 15, cold: false }, // Lückenfüller: markierte Mahlzeiten ("2A": 1), Höchstzeit, kalte Gerichte erlaubt
};

let state = load();
let RECIPES = [];
let BY_ID = {};
let shown = PAGE;

// ------------------------------------------------------------------ Hilfen

function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { s = {}; }
  const out = JSON.parse(JSON.stringify(DEFAULTS));
  for (const k of Object.keys(out)) {
    if (s[k] && typeof s[k] === "object") out[k] = Object.assign(out[k], s[k]);
  }
  return out;
}
function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
  if (typeof Sync !== "undefined") Sync.changed(); // automatische Sicherung (sync.js)
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function safeUrl(u) { return /^https?:\/\//i.test(u || "") ? u : ""; }
function $(sel) { return document.querySelector(sel); }
function $all(sel) { return Array.from(document.querySelectorAll(sel)); }
function fmt(n, d = 0) { return n == null ? "–" : Number(n).toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: 0 }); }
function isPhone() { return !!window.matchMedia && matchMedia("(max-width: 700px)").matches; }
function uid() { return Math.random().toString(36).slice(2, 9); }

function isoDate(d) { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
function nextMonday() {
  const d = new Date(); const wd = (d.getDay() + 6) % 7;
  if (wd !== 0) d.setDate(d.getDate() + (7 - wd));
  return isoDate(d);
}
function dayDate(i) { const d = new Date(state.week.start + "T12:00:00"); d.setDate(d.getDate() + i); return d; }
function dayLabel(i) { const d = dayDate(i); return DAYS[(d.getDay() + 6) % 7] + " " + d.getDate() + "." + (d.getMonth() + 1) + "."; }
function weekdayIdx(i) { return (dayDate(i).getDay() + 6) % 7; }

// Portionslogik: f = wie viele Rezeptportionen eine Mahlzeit für dich sind
function factorFor(r) {
  const s = state.settings;
  if (s.mode === "kcal" && r.kcal) return s.kcalMeal / r.kcal;
  return s.factor || 1;
}
function myP(r) { return r.p * factorFor(r); }
function myKcal(r) { return r.kcal * factorFor(r); }
function dens(r) { return r.kcal ? r.p / r.kcal * 100 : 0; }
function mealsFromRecipe(r) { return r.servings / factorFor(r); }
function scaleFor(r, meals) { return meals * factorFor(r) / r.servings; }

const CX = { 1: "einfach", 2: "mittel", 3: "aufwendig" };

// ------------------------------------------------------------------ Daten laden

async function loadData() {
  try {
    const res = await fetch("data/recipes.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    const db = await res.json();
    ALIAS = db.alias || {};
    const web = (db.recipes || []).filter(r => r && r.kcal && r.p && r.servings);
    // Klammer-Mengen und Eiweiß prüfen (macht auch scraper/pruefen.js; hier für ältere Daten)
    // In Häppchen, damit die App beim Start schon auf Tippen reagiert
    let pause = performance.now() + 40;
    for (const r of web) {
      r.ing = cleanIngredients(r.ing).map(normalizeIng); checkProtein(r);
      if (performance.now() > pause) { await new Promise(done => setTimeout(done)); pause = performance.now() + 40; }
    }
    WEB = web;
    rebuildIndex();
    $("#data-info").textContent = WEB.length + " Rezepte aus dem Netz, Stand " + (db.generated || "?");
    const srcs = Array.from(new Set(RECIPES.map(r => r.src))).sort();
    const sel = $('[data-filter="src"]');
    sel.innerHTML = '<option value="all">egal</option>' + srcs.map(s => `<option>${esc(s)}</option>`).join("");
    showFilterValue(sel);
    const counts = {};
    RECIPES.forEach(r => { const c = cuisineOf(r); counts[c] = (counts[c] || 0) + 1; });
    const csel = $('[data-filter="cui"]');
    csel.innerHTML = '<option value="all">egal</option>' + CUISINES.map(c => c[0]).concat(["Sonstige"])
      .filter(c => counts[c]).map(c => `<option value="${esc(c)}">${esc(c)} (${counts[c]})</option>`).join("");
    showFilterValue(csel);
  } catch (e) {
    WEB = []; ALIAS = {}; rebuildIndex();
    $("#data-info").textContent = "Rezeptdatenbank konnte nicht geladen werden.";
  }
}

// ------------------------------------------------------------------ Küche (aus Titel, Stichworten und Küchen-Angabe der Quelle geschätzt)

const CUISINES = [
  ["Asiatisch", /(chines|chinesisch|japan|thai|korea|vietnam|asia|asiatisch|teriyaki|ramen|sushi|bibimbap|bulgogi|gochujang|kimchi|\bpho\b|stir[- ]?fry|\bwok|katsu|miso|udon|soba|szechuan|sichuan|kung pao|general tso|satay|\bsate\b|\bnasi|\bbami|laksa|rendang|adobo|filipin|philippin|indones|malays|hoisin|dumpling|dim sum|\bbao\b|fried rice|gebratene[rn]? (reis|nudeln)|orange chicken|lo mein|chow mein|sesam|yakitori|donburi|tteok|larb|bulgogi)/i],
  ["Indisch", /(india|indisch|tikka|masala|korma|vindaloo|biryani|\bdh?aa?l\b|paneer|tandoori|butter chicken|butter-chicken|chana|saag|palak|keema|\baloo|\bnaan|madras|jalfrezi|rogan josh|curry)/i],
  ["Mexikanisch", /(mexi|tex-mex|taco|burrito|enchilada|quesadilla|fajita|chili con carne|nacho|carnitas|barbacoa|tinga|pozole|elote|chipotle|tostada|chimichanga|burrito)/i],
  ["Lateinamerika & Karibik", /(caribbean|karib|\bjerk|jamaic|peru|brazil|brasil|cuban|kubanisch|colombia|kolumbian|argentin|chimichurri|pollo a la brasa|empanada|arepa|venezuel)/i],
  ["Orientalisch", /(middle east|orient|turkish|türk|tuerk|leban|libanes|marokk|morocc|shakshuka|falafel|shawarma|schawarma|kebab|kebap|kofta|köfte|kofte|harissa|za.?atar|tahin|hummus|tajine|tagine|persia|persisch|ras el hanout|sumac|sumach|israel)/i],
  ["Afrikanisch", /(afric|afrika|jollof|nigeria|ethiop|äthiop|suya|bobotie|egusi|peri.?peri|piri.?piri)/i],
  ["Mittelmeer", /(greek|griech|mediterran|gyros|souvlaki|moussaka|tzatziki|halloumi|spanakopita|spanish|spanisch|paella|tapas|chorizo|portug)/i],
  ["Italienisch", /(ital|pasta|spaghetti|penne|lasagn|risotto|gnocchi|pizza|parmigiana|carbonara|bolognese|tagliatelle|rigatoni|\borzo|cacciatore|piccata|marsala|saltimbocca|ossobuco|tortellini|ravioli|pesto|linguine|fusilli|caprese)/i],
  ["Französisch", /(french|franz|franzö|coq au vin|ratatouille|bourguignon|cassoulet|proven|gratin|quiche|ni[cç]oise|flammkuchen|tarte flamb)/i],
  ["Deutsch", /(deutsch|german|schnitzel|gulasch|goulash|roulade|spätzle|spaetzle|frikadelle|bratwurst|sauerkraut|klöße|knödel|eintopf|geschnetzelt|maultasche|königsberg|rotkohl|schupfnudel|kassler|leberkäse|bratkartoffel)/i],
  ["Amerikanisch", /(americ|amerika|\bbbq|barbecue|burger|mac (and|&|n) cheese|cajun|creole|jambalaya|gumbo|meatloaf|sloppy joe|pulled pork|buffalo|pot roast|casserole|cornbread|philly|chili)/i],
];

function cuisineOf(r) {
  if (r._cu) return r._cu;
  // Titel zählt am meisten, dann die Küchen-Angabe der Quelle, dann Kategorie und Stichworte
  const order = [r.title, r.cuisine, r.cat, (r.kw || []).join(" ")];
  let hit = null;
  for (const txt of order) {
    if (txt && (hit = CUISINES.find(c => c[1].test(String(txt))))) break;
  }
  return (r._cu = hit ? hit[0] : "Sonstige");
}

// ------------------------------------------------------------------ Filter

const COLD = /\b(salat|salad|sandwich|bagel|carpaccio|tatar|tartare|sushi|ceviche|parfait|smoothie|shake|no[ -]cook|overnight|wrap mit rohkost)\b/i;

function passes(r, f, maxTimeOverride) {
  return passesFilters(r, f, maxTimeOverride) && dietOk(r);
}

// Alle Filter außer Allergenen. Was lange dauert (Preis, vegetarisch), steht am Ende: Dort kommen nur noch wenige Rezepte an.
function passesFilters(r, f, maxTimeOverride) {
  if (f.warm && COLD.test(r.title)) return false;
  if (myP(r) < f.minP) return false;
  if (f.minDens && dens(r) < f.minDens) return false;
  const maxT = maxTimeOverride != null ? maxTimeOverride : f.maxTime;
  if (maxT && (!r.time || r.time > maxT)) return false;
  if (r.cx > Number(f.maxCx)) return false;
  if (f.minRating && (r.rating == null || r.rating < f.minRating)) return false;
  if (r.health < f.minHealth) return false;
  if (f.onlyLib && !inLib(r.id)) return false;
  if (f.lang !== "all" && r.lang !== f.lang) return false;
  if (f.src !== "all" && r.src !== f.src) return false;
  if (f.cui && f.cui !== "all" && cuisineOf(r) !== f.cui) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    const hay = (r.title + " " + (r.kw || []).join(" ") + " " + r.ing.map(i => i.n).join(" ")).toLowerCase();
    if (!q.split(/\s+/).every(w => hay.includes(w))) return false;
  }
  if (f.maxPrice && (!hasPrice(r) || mealPrice(r) > f.maxPrice)) return false;
  if (f.veg && !vegOf(r).ok) return false;
  return true;
}

function sorted(list) {
  const k = state.filters.sort;
  const by = {
    p: (a, b) => myP(b) - myP(a),
    dens: (a, b) => dens(b) - dens(a),
    time: (a, b) => (a.time || 999) - (b.time || 999),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0),
    health: (a, b) => b.health - a.health,
    cx: (a, b) => a.cx - b.cx,
    new: (a, b) => (b.added || "").localeCompare(a.added || ""),
    price: byMealPrice,
    offer: (a, b) => mealSaving(b) - mealSaving(a) || byMealPrice(a, b),
    mine: (a, b) => myRating(b.id) - myRating(a.id) || myP(b) - myP(a),
  }[k] || ((a, b) => 0);
  return list.slice().sort(by);
}

function fitting(maxTimeOverride, filters) {
  return RECIPES.filter(r => !state.hidden[r.id] && passes(r, filters || state.filters, maxTimeOverride));
}
function filtered(maxTimeOverride, filters) { return sorted(fitting(maxTimeOverride, filters)); }

/* Vorrechnen: Preis, vegetarisch und Allergene stehen nicht in der Rezeptdatei und brauchen für alle Rezepte zusammen
   mehrere Sekunden. Das passiert nach dem Start in den Pausen, in denen der Browser nichts zu tun hat.
   Kommt ein Filter früher, wird der Rest sofort gerechnet. */
let warmAt = 0, warmJob = false;
const whenIdle = window.requestIdleCallback
  ? f => requestIdleCallback(f)
  : f => setTimeout(() => { const end = performance.now() + 8; f({ timeRemaining: () => end - performance.now() }); }, 30);
function warmUp() {
  warmAt = 0;
  if (!warmJob) { warmJob = true; whenIdle(warmStep); }
}
function warmStep(idle) {
  while (warmAt < RECIPES.length && idle.timeRemaining() > 3) {
    const r = RECIPES[warmAt++];
    recipePrice(r); vegOf(r); allergenText(r); dietCheck(r); leftInfoOf(r);
  }
  warmJob = warmAt < RECIPES.length;
  whenIdle(warmJob ? warmStep : fillLeftOptions);
}

// Geänderte Filter liegen erst im Entwurf und gelten ab „Rezepte suchen“ (state.filters).
let draft = null;          // null = nichts Offenes
let filtersApplied = false; // Bestätigung über den Rezepten zeigen

// Bei allen Reglern heißt ganz links "egal"
function showFilterValue(el) {
  const v = (draft || state.filters)[el.dataset.filter];
  if (el.type === "checkbox") el.checked = !!v;
  else el.value = v;
}
function readFilterValue(el) {
  if (el.type === "checkbox") return el.checked;
  return el.type === "range" || el.dataset.filter === "maxCx" ? Number(el.value) : el.value;
}
function showFilters() { $all("[data-filter]").forEach(showFilterValue); renderOutputs(); }

function setDraft(f) {
  const same = Object.keys(DEFAULTS.filters).every(k => f[k] === state.filters[k]);
  draft = same ? null : f;
  if (draft) { filtersApplied = false; renderFilterDone(); }
}

function applyFilters() {
  const btn = $("#apply-filters");
  if (btn.disabled) return;
  btn.disabled = true; btn.textContent = "Suche läuft …";
  // kurz warten, damit der Knopf sichtbar umspringt, bevor die Liste neu gerechnet wird
  setTimeout(() => {
    try {
      if (draft) { state.filters = draft; draft = null; save(); }
      filtersApplied = true; shown = PAGE;
      renderOutputs(); renderCards();
    } finally { btn.disabled = false; btn.textContent = "Rezepte suchen"; }
    $("#tab-vorschlaege .filters").open = false;
    const done = $("#filter-done");
    done.classList.remove("flash"); void done.offsetWidth; done.classList.add("flash"); // Animation neu starten
    done.scrollIntoView({ block: "start" });
  }, 60);
}

function renderFilterDone(count) {
  const el = $("#filter-done");
  el.classList.toggle("hidden", !filtersApplied);
  if (!filtersApplied || count == null) return;
  const sort = $(`[data-filter="sort"] option[value="${state.filters.sort}"]`);
  el.innerHTML = count
    ? `<b>${fmt(count)} ${count === 1 ? "Rezept" : "Rezepte"} gefunden</b> Filter angewendet, sortiert nach: ${esc(sort ? sort.textContent : "")}`
    : "<b>Kein Rezept gefunden</b> Die Filter sind angewendet. Stell einen davon lockerer oder auf „egal“.";
}

// Android verstellt einen Regler schon, wenn der Finger ihn beim Scrollen nur berührt. Mit dem Finger zählt
// deshalb nur seitliches Ziehen. Maus und Tastatur bleiben unverändert.
function guardSliderTouch(el) {
  let g = null; // laufende Berührung: Startpunkt, Startwert, state "wait" | "drag" | "scroll"
  const restore = () => { el.value = g.value; };
  el.addEventListener("touchstart", e => {
    const t = e.touches[0];
    g = { x: t.clientX, y: t.clientY, value: g && g.state !== "drag" ? g.value : el.value, state: e.touches.length > 1 ? "scroll" : "wait" };
  }, { passive: true });
  el.addEventListener("touchmove", e => {
    if (!g || g.state !== "wait") return;
    const dx = Math.abs(e.touches[0].clientX - g.x), dy = Math.abs(e.touches[0].clientY - g.y);
    if (Math.max(dx, dy) >= 10) g.state = dx > dy ? "drag" : "scroll";
  }, { passive: true });
  // Der Browser hat die Berührung zum Scrollen übernommen
  el.addEventListener("touchcancel", () => {
    if (!g) return;
    const moved = g.state === "drag";
    restore(); g = null;
    if (moved) el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // Nach dem Loslassen schickt der Browser noch einen Mausklick hinterher, der auch nichts verstellen soll
  el.addEventListener("touchend", () => {
    const ended = g;
    if (ended) setTimeout(() => { if (g === ended) g = null; }, ended.state === "drag" ? 0 : 700);
  });
  el.addEventListener("input", e => {
    if (g && g.state !== "drag") { restore(); e.stopImmediatePropagation(); }
  });
}

function bindFilters() {
  showFilters();
  $all('input[type="range"][data-filter]').forEach(guardSliderTouch); // vor dem input-Listener unten
  $all("[data-filter]").forEach(el => el.addEventListener("input", () => {
    setDraft(Object.assign({}, draft || state.filters, { [el.dataset.filter]: readFilterValue(el) }));
    renderOutputs();
  }));
  $("#filter-form").addEventListener("submit", e => { e.preventDefault(); applyFilters(); });
  $("#reset-filters").addEventListener("click", () => { setDraft(Object.assign({}, DEFAULTS.filters)); showFilters(); });
}

// ------------------------------------------------------------------ Allergene (Erkennung in allergens.js)

function renderDiet() {
  const d = state.diet;
  $("#diet-list").innerHTML = ALLERGENS.map(a =>
    `<label class="row"><input type="checkbox" data-diet="${a.key}" ${d.avoid.includes(a.key) ? "checked" : ""}> ${esc(a.name)}</label>`).join("");
  if (document.activeElement !== $("#diet-words")) $("#diet-words").value = d.words || "";
  $("#diet-unsure").checked = !!d.unsure;
  renderDietSummary();
}
function renderDietSummary() {
  const names = state.diet.avoid.map(k => ALLERGEN_BY_KEY[k] && ALLERGEN_BY_KEY[k].name.replace(/ \(.*/, "")).filter(Boolean).concat(dietWords());
  // Kurze Erinnerung bei den Filtern, damit klar ist, warum Rezepte fehlen
  $("#diet-line").classList.toggle("hidden", !names.length);
  $("#diet-summary").textContent = "Allergene: ohne " + names.join(", ");
}
function bindDiet() {
  const changed = () => { save(); shown = PAGE; renderDietSummary(); renderCards(); renderPlan(); warmUp(); };
  $("#diet-list").addEventListener("change", e => {
    const k = e.target.dataset.diet; if (!k) return;
    state.diet.avoid = state.diet.avoid.filter(x => x !== k);
    if (e.target.checked) state.diet.avoid.push(k);
    changed();
  });
  $("#diet-words").addEventListener("input", e => { state.diet.words = e.target.value; changed(); });
  $("#diet-edit").addEventListener("click", () => { switchTab("einstellungen"); $("#diet-head").scrollIntoView(); });
  $("#diet-unsure").addEventListener("change", e => { state.diet.unsure = e.target.checked; changed(); });
}

// Warnzeile auf Karten und im Plan, nur wenn etwas zur eigenen Auswahl passt
function dietNote(r) {
  const c = dietCheck(r);
  if (c.level === "ok") return "";
  const part = (lvl, txt) => { const n = c.hits.filter(h => h.level === lvl).map(h => h.name); return n.length ? txt + n.join(", ") : ""; };
  return `<span class="diet-note ${c.level}">${esc([part("has", "Enthält "), part("maybe", "Bitte prüfen: ")].filter(Boolean).join(" · "))}</span>`;
}

// Abschnitt im Rezept: was gefunden wurde und warum
function allergenDetail(r) {
  const al = allergensOf(r);
  const li = (list, cls) => Object.keys(list).map(k => `<li class="${state.diet.avoid.includes(k) ? cls : ""}"><b>${esc(ALLERGEN_BY_KEY[k].name)}</b>: ${esc(list[k].slice(0, 4).join(", "))}${list[k].length > 4 ? " …" : ""}</li>`).join("");
  const has = li(al.has, "hit"), maybe = li(al.maybe, "hit");
  const words = dietCheck(r).hits.filter(h => !ALLERGENS.some(a => a.name === h.name));
  return `<details class="allergens" ${dietCheck(r).level !== "ok" ? "open" : ""}><summary>Allergene</summary>
    ${words.length ? `<p>Von deiner Liste: ${words.map(h => `<b>${esc(h.name)}</b> (${esc(h.why.slice(0, 3).join(", "))})`).join(", ")}</p>` : ""}
    ${has ? `<p class="meta">Enthalten</p><ul>${has}</ul>` : ""}
    ${maybe ? `<p class="meta">Möglich, bitte Etikett oder Original prüfen</p><ul>${maybe}</ul>` : ""}
    ${!has && !maybe ? "<p>In den Zutaten wurde keins der Hauptallergene gefunden.</p>" : ""}
    <p class="hint">Automatisch aus dem Rezepttext erkannt, ohne Gewähr. Spuren sind nicht erfasst. Bei einer echten Allergie immer Originalrezept und Etiketten prüfen.</p></details>`;
}

// Hinweis im Rezept: vegetarisch, aber einzelne Zutaten gibt es auch mit Fleisch, Fisch oder tierischem Lab
function vegNote(r) {
  const v = vegOf(r);
  if (!v.ok || !v.check.length) return "";
  return `<p class="check-note">Vegetarisch, aber achte beim Kauf auf die vegetarische Variante: ${esc(v.check.join(", "))}.</p>`;
}

function renderOutputs() {
  const f = draft || state.filters;
  const out = {
    minP: f.minP ? `mind. ${fmt(f.minP)} g` : "egal",
    minDens: f.minDens ? `mind. ${fmt(f.minDens, 1)} g` : "egal",
    maxTime: f.maxTime ? `höchstens ${f.maxTime} Min` : "egal",
    minRating: f.minRating ? `mind. ${fmt(f.minRating, 1)} / 5` : "egal",
    minHealth: f.minHealth > 1 ? `mind. ${f.minHealth} / 5` : "egal",
    maxPrice: f.maxPrice ? `höchstens ${fmtEur(f.maxPrice)}` : "egal",
  };
  $all("[data-out]").forEach(el => { el.textContent = out[el.dataset.out]; });
  // Zähler zeigt, was gilt; offene Änderungen stehen neben dem Such-Knopf
  const n = Object.keys(DEFAULTS.filters).filter(k => k !== "sort" && state.filters[k] !== DEFAULTS.filters[k]).length;
  $("#filter-count").textContent = draft ? "noch nicht angewendet" : n ? `${n} aktiv` : "";
  $("#filter-pending").textContent = draft ? "Geändert, gilt erst nach dem Suchen" : "";
  $("#filter-bar").classList.toggle("pending", !!draft);
  syncSegments(); renderTabs(); // picker.js
}

// ------------------------------------------------------------------ Vorschläge

const NO_PRICE_WHY = "Im Originalrezept fehlen Mengenangaben, deshalb lässt sich kein Preis schätzen.";
function chips(r) {
  return `<div class="chips">
    <span class="chip p" title="Eine Mahlzeit in deiner Portionsgröße">${fmt(myP(r))} g Eiweiß pro Mahlzeit</span>
    <span class="chip">${fmt(myKcal(r))} kcal</span>
    <span class="chip">${r.time ? r.time + " Min" : "Zeit ?"}</span>
    ${vegOf(r).ok ? '<span class="chip">Vegetarisch</span>' : ""}
    <span class="chip">${CX[r.cx]}</span>
    <span class="chip"${hasPrice(r) ? "" : ` title="${NO_PRICE_WHY}"`}>${mealPriceText(r)}</span>
    ${offerChip(r)}
    ${myRating(r.id) ? `<span class="chip mine" title="Deine Bewertung">Du: ${stars(myRating(r.id))}</span>` : r.rating ? `<span class="chip">★ ${fmt(r.rating, 1)}</span>` : ""}
    <span class="chip">Gesundheit ${r.health}/5</span>
  </div>`;
}

// Ab dieser Ersparnis pro Mahlzeit gilt ein Rezept als „im Angebot“ (sonst wäre es fast jedes, wegen Milch oder Zwiebeln)
const OFFER_MIN_SAVE = 0.3;
function offerChip(r) {
  const sv = mealSaving(r);
  if (sv < OFFER_MIN_SAVE) return "";
  const top = recipePrice(r).offers.filter(x => x.save > 0).map(x => x.o.name + " (" + x.o.market + ")");
  return `<span class="chip offer" title="Im Angebot: ${esc(top.join(", "))}">Angebot: ${fmtEur(sv)} günstiger</span>`;
}
function offerLines(r) {
  const of = recipePrice(r).offers;
  if (!of.length) return "";
  const sv = mealSaving(r);
  return `<div class="offer-note"><b>Im Angebot</b>${sv >= 0.01 ? `, spart ca. ${fmtEur(sv)} pro Mahlzeit` : ""} (Preis oben schon damit gerechnet):<ul>${of.map(x => `<li>${esc(offerLabel(x.o))}</li>`).join("")}</ul></div>`;
}

function kicker(r) {
  const extra = isOwn(r.id) ? "" : isEdited(r.id) ? ", von dir angepasst" : inLib(r.id) ? ", gemerkt" : "";
  const cu = cuisineOf(r);
  return esc(r.src) + (cu !== "Sonstige" ? ", " + esc(cu) : "") + extra;
}

function cardHtml(r, terms) {
  const img = safeUrl(r.img);
  const own = isOwn(r.id);
  return `<article class="card" data-open="${esc(r.id)}">
      <div class="pic">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="noimg${own ? " own" : ""}">${own ? `<span>${esc(r.title)}</span>` : ""}</div>`}</div>
      <div class="body">
        <h3 data-open="${esc(r.id)}">${esc(r.title)}</h3>
        <span class="kicker">${kicker(r)}</span>
        <span class="meta">Reicht für ${fmt(mealsFromRecipe(r), 1)} deiner Mahlzeiten</span>
        ${chips(r)}
        ${leftNote(r, terms || [])}
        ${dietNote(r)}
        <div class="actions">
          <button class="small" data-plan="${esc(r.id)}">Einplanen</button>
          ${own ? "" : `<button class="small link save-btn${inLib(r.id) ? " on" : ""}" data-lib="${esc(r.id)}" title="${inLib(r.id) ? "Aus der Bibliothek entfernen" : "In der Bibliothek speichern"}">${inLib(r.id) ? "Gemerkt" : "Merken"}</button>`}
          ${own ? "" : `<button class="small link hide-btn" data-hide="${esc(r.id)}" title="Rezept nicht mehr vorschlagen">Rauswerfen</button>`}
        </div>
      </div></article>`;
}

// Wie viele Rezepte nur wegen unsicherer Allergen-Angaben fehlen
function dietInfo() {
  if (!dietActive() || state.diet.unsure) return "";
  const n = RECIPES.filter(r => !state.hidden[r.id] && passesFilters(r, state.filters) && dietCheck(r).level === "maybe").length;
  return n ? `, ${n} weitere sind bei den Allergenen unsicher und ausgeblendet` : "";
}

// Karten und Wochenplan werden nur gezeichnet, wenn man sie sieht. Sonst holt switchTab das nach,
// und Eingaben in den Einstellungen müssen nicht auf unsichtbare Listen warten.
function tabOpen(name) { return $("#tab-" + name).classList.contains("active"); }
let cardsStale = false;
let cardList = [], cardTerms = []; // was gerade unter „Vorschläge“ steht

function renderCards() {
  cardsStale = !tabOpen("vorschlaege");
  if (cardsStale) return;
  const fits = filtered();
  const terms = leftTerms();
  const list = withLeft(fits, terms);
  renderLeftInfo(list, terms);
  renderFilterDone(list.length);
  const nHidden = Object.keys(state.hidden).length;
  $("#result-info").textContent = RECIPES.length
    ? `${list.length} von ${RECIPES.length} Rezepten passen${terms.length ? " zu deinen Resten und Filtern" : dietInfo()}${nHidden ? ` (${nHidden} rausgeworfen, wiederherstellen unter Einstellungen)` : ""}. Werte gelten für eine Mahlzeit in deiner Portionsgröße.`
    : "Noch keine Rezepte geladen.";
  cardList = list; cardTerms = terms;
  $("#cards-title").textContent = state.filters.cui !== "all" ? state.filters.cui : "Was gibt's heute?";
  $("#cards").innerHTML = list.slice(0, shown).map(r => cardHtml(r, terms)).join("");
  $("#more").classList.toggle("hidden", list.length <= shown);
}

function showMore() {
  $("#cards").insertAdjacentHTML("beforeend", cardList.slice(shown, shown + PAGE).map(r => cardHtml(r, cardTerms)).join(""));
  shown += PAGE;
  $("#more").classList.toggle("hidden", cardList.length <= shown);
}

function hideRecipe(id) {
  const r = BY_ID[id]; if (!r || isOwn(id)) return;
  state.hidden[id] = r.title; save();
  closeModal(); refreshLibViews();
  showUndo(`„${r.title}“ rausgeworfen.`, () => { delete state.hidden[id]; save(); refreshLibViews(); });
}

// Ersetztes Rezept ganz loswerden: nie wieder vorschlagen und aus der Bibliothek nehmen. Eigene Rezepte werden gelöscht.
// after() läuft nach dem Rückgängigmachen.
function deleteRecipe(id, after) {
  const r = BY_ID[id]; if (!r) return;
  const saved = state.lib[id], own = isOwn(id);
  if (!own) state.hidden[id] = r.title;
  delete state.lib[id];
  save(); rebuildIndex(); refreshLibViews();
  showUndo(`Gelöscht: „${r.title}“`, () => {
    delete state.hidden[id];
    if (saved) state.lib[id] = saved;
    save(); rebuildIndex(); refreshLibViews();
    if (after) after();
  });
}

let undoTimer = null;
// extra: zweiter Knopf { label, run }, die Leiste bleibt dann länger stehen
function showUndo(msg, undo, extra) {
  const bar = $("#undo-bar");
  const hide = () => bar.classList.add("hidden");
  bar.innerHTML = `<span>${esc(msg)}</span> ${extra ? `<button class="small secondary" id="undo-extra">${esc(extra.label)}</button> ` : ""}<button class="small secondary" id="undo-btn">Rückgängig</button>`;
  bar.classList.toggle("two", !!extra);
  bar.classList.remove("hidden");
  // erst ausblenden: die Aktion darf selbst wieder eine Leiste zeigen
  $("#undo-btn").addEventListener("click", () => { hide(); undo(); });
  if (extra) $("#undo-extra").addEventListener("click", () => { hide(); extra.run(); });
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hide, extra ? 12000 : 6000);
}

// ------------------------------------------------------------------ Modal

function openModal(html) {
  // frischer Knoten, damit keine alten Event-Listener hängen bleiben
  const old = $("#modal-body"); const nb = old.cloneNode(false); old.replaceWith(nb);
  const wasOpen = !$("#modal").classList.contains("hidden");
  nb.innerHTML = html; $("#modal").classList.remove("hidden");
  if (!wasOpen) $("#modal").scrollTop = 0; // neues Fenster oben, aktualisiertes bleibt an seiner Stelle
  document.body.classList.add("modal-open");
  syncModalHistory();
}
function hideModal() { $("#modal").classList.add("hidden"); $("#modal-body").innerHTML = ""; document.body.classList.remove("modal-open"); }
function closeModal() { hideModal(); syncModalHistory(); }

// Zurück-Taste (Handy): Ein offenes Fenster hat einen eigenen Eintrag im Browser-Verlauf.
// Zurück verlässt dann nur diesen Eintrag und schließt das Fenster statt der ganzen App.
let leavingModal = false; // history.back() läuft asynchron und ist noch unterwegs
function syncModalHistory() {
  if (leavingModal) return; // popstate gleicht danach ab
  const open = Picker.isOpen() || menuOpen() || !$("#modal").classList.contains("hidden");
  const entry = !!(history.state && history.state.modal);
  if (open && !entry) history.pushState({ modal: true }, "");
  else if (!open && entry) { leavingModal = true; history.back(); }
}
function bindBackButton() {
  history.scrollRestoration = "manual"; // sonst springt die Seite beim Schließen
  window.addEventListener("popstate", () => {
    if (leavingModal) leavingModal = false;
    else if (!(history.state && history.state.modal)) {
      if (menuOpen()) { setMenu(false); return; }
      if (Picker.isOpen()) { Picker.close(); return; } // nur die Auswahl schließen, das Rezept darunter bleibt offen
      hideModal();
    }
    syncModalHistory();
  });
  syncModalHistory(); // nach Neuladen mit offenem Fenster den übrigen Eintrag entfernen
}

function fmtAmount(q, u) {
  if (q == null) return "";
  let v = q;
  if (u === "g" || u === "ml") {
    if (v >= 1000) return fmt(v / 1000, 2) + (u === "g" ? " kg" : " l");
    v = v < 50 ? Math.ceil(v / 5) * 5 : Math.ceil(v / 10) * 10;
    return fmt(v) + " " + u;
  }
  if (u === "Dose" || u === "Pck" || u === "Glas" || u === "Becher") v = Math.ceil(v - 0.05);
  else v = Math.ceil(v * 4 - 0.01) / 4;
  return fmt(v, 2) + (u ? " " + u : "");
}

// Zutatenzeile: Stückzahl zuerst, wenn das Rezept so angegeben ist ("3 Hähnchenfilet (ca. 600 g)")
function ingLine(i, sc) {
  if (i.q == null) return esc(i.t);
  if (i.pcs != null) {
    return `<b>${esc(fmtAmount(i.pcs * sc, i.pu))}</b> ${esc(i.n)} <span class="meta">(ca. ${esc(fmtAmount(i.q * sc, i.u))})</span>`;
  }
  return `<b>${esc(fmtAmount(i.q * sc, i.u))}</b> ${esc(i.n)}`;
}

// Preis hinter der Zutatenzeile, zum Antippen (recipePriceDialog in library.js)
function ingPrice(i, n, sc) {
  const key = i.k || String(i.n || "").toLowerCase();
  if (!(i.q > 0) || !key) return "";
  const s = shopNameOf(i);
  if (!s.key || WATER.test(key) || WATER.test(s.name)) return "";
  const p = ingredientPrice(key, i.q * sc, i.u, s.key);
  return `<button class="link price" data-ingprice="${n}" title="Preis ändern" aria-label="Preis für ${esc(s.name)} ändern">${fmtEur(p.eur)}${p.known ? "" : "?"}</button>`;
}

function recipeDetail(id, meals) {
  const r = BY_ID[id]; if (!r) return;
  meals = meals || 2;
  const sc = scaleFor(r, meals);
  const img = safeUrl(r.img);
  const own = isOwn(id);
  const url = safeUrl(r.url);
  const rt = state.ratings[id];
  const pr = recipePrice(r);
  const terms = leftTerms();
  openModal(`
    ${img ? `<img class="hero" src="${esc(img)}" alt="" referrerpolicy="no-referrer">` : ""}
    <span class="kicker">${kicker(r)}</span>
    <h2>${esc(r.title)}</h2>
    <p class="meta">Rezept für ${fmt(r.servings, 1)} ${r.servings === 1 ? "Portion" : "Portionen"} = ${fmt(mealsFromRecipe(r), 1)} deiner Mahlzeiten${url ? ` ·
      <a href="${esc(url)}" target="_blank" rel="noopener">Original öffnen</a>` : ""}</p>
    ${chips(r)}
    ${dietNote(r)}
    <p class="meta">Pro Mahlzeit (deine Portion): ${fmt(myKcal(r))} kcal · ${fmt(myP(r))} g Eiweiß · ${fmt(r.c != null ? r.c * factorFor(r) : null)} g KH · ${fmt(r.f != null ? r.f * factorFor(r) : null)} g Fett ·
      ${mealPriceText(r)}${pr.incomplete ? ` (${NO_PRICE_WHY})` : pr.unknown ? ` <span title="Für ${pr.unknown} Zutaten gibt es keinen Preis in der Tabelle, sie sind mit einem Durchschnittspreis geschätzt.">(${pr.unknown} Zutaten geschätzt)</span>` : ""}</p>
    ${offerLines(r)}
    ${rt && (rt.s || rt.note || (rt.cooked || []).length) ? `<div class="my-note">
      ${rt.s ? `<span class="stars-txt">${stars(rt.s)}</span>` : ""}
      ${(rt.cooked || []).length ? `<span class="meta">${rt.cooked.length}× gekocht, zuletzt ${fmtDay(rt.cooked[rt.cooked.length - 1])}</span>` : ""}
      ${rt.note ? `<p>${esc(rt.note)}</p>` : ""}</div>` : ""}
    ${r.pSrc != null ? `<p class="check-note">Die Quelle gibt ${fmt(r.pSrc)} g Eiweiß pro Portion an. Nach den Zutaten sind es eher ${fmt(r.p)} g, deshalb rechnet die App mit ${fmt(r.p)} g.</p>` : ""}
    ${r.servSrc != null ? `<p class="check-note">Die Quelle sagt ${fmt(r.servSrc)} Portionen, ihre Nährwerte passen aber zu ${fmt(r.servings)} ${r.servings === 1 ? "Portion" : "Portionen"} (nach den Zutaten nachgerechnet). Die App rechnet mit ${fmt(r.servings)}.</p>` : ""}
    <h3 class="ing-head">Zutaten für <select id="detail-meals" data-title="Wie viele Mahlzeiten?">${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === meals ? "selected" : ""}>${n}</option>`).join("")}</select> Mahlzeiten
      <small class="meta">(Faktor ${fmt(sc, 2)} aufs Rezept)</small></h3>
    <p class="meta">Alle ${meals} Mahlzeiten zusammen: ${fmt(myP(r) * meals)} g Eiweiß, ${fmt(myKcal(r) * meals)} kcal${r.pEst != null && r.pSrc == null ? ". Eiweiß mit den Zutaten gegengeprüft" : ""}.</p>
    <ul class="ing">${r.ing.map((i, n) => `<li${terms.some(t => leftLineHit(i, t)) ? ' class="left-hit"' : ""}><span>${ingLine(i, sc)}</span>${ingPrice(i, n, sc)}</li>`).join("")}</ul>
    ${r.ing.some(i => i.q != null) ? '<p class="hint">Preis falsch? Tipp ihn an, um ihn zu ändern.</p>' : ""}
    ${vegNote(r)}
    ${allergenDetail(r)}
    ${r.steps && r.steps.length ? `<h3>Zubereitung</h3><ol class="steps">${r.steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol>` : ""}
    <p class="more-actions">
      <button class="secondary" id="dt-rate">Gekocht? Bewerten</button>
      <button class="secondary" id="dt-edit">${own ? "Bearbeiten" : "Anpassen"}</button>
      ${own ? "" : `<button class="secondary" data-hide="${esc(r.id)}">Rauswerfen</button>`}
    </p>
    <div class="sticky-actions">
      <button data-plan="${esc(r.id)}">Einplanen</button>
      ${own ? "" : `<button class="secondary${inLib(id) ? " on" : ""}" data-lib="${esc(r.id)}">${inLib(id) ? "✓ Gemerkt" : "Merken"}</button>`}
    </div>
  `);
  $("#dt-rate").addEventListener("click", () => rateDialog(id));
  $("#dt-edit").addEventListener("click", () => editDialog(id));
  $("#detail-meals").addEventListener("change", e => recipeDetail(id, Number(e.target.value)));
  $("#modal-body ul.ing").addEventListener("click", e => {
    const b = e.target.closest("[data-ingprice]");
    if (b) recipePriceDialog(id, Number(b.dataset.ingprice), meals);
  });
}

function planDialog(rid) {
  const r = BY_ID[rid]; if (!r) return;
  ensureWeek();
  const opts = [];
  for (let d = 0; d < planDays(); d++) {
    const free = !state.plan.slots[d + "A"];
    opts.push(`<option value="${d}" ${free ? "" : "disabled"}>${dayLabel(d)} Abend${free ? "" : " (belegt)"}</option>`);
  }
  openModal(`
    <h2>${esc(r.title)} einplanen</h2>
    <p>Kochen am <select id="pd-day" data-title="Kochen am">${opts.join("")}</select></p>
    <p>Wie viele Mahlzeiten? <select id="pd-meals" data-title="Wie viele Mahlzeiten?">${[1, 2, 3, 4].map(n => `<option ${n === 2 ? "selected" : ""}>${n}</option>`).join("")}</select></p>
    <p class="hint">Mahlzeit 1 gibt es am Abend, Mahlzeit 2 am nächsten Mittag. Alles darüber hinaus wird eingefroren und kann später eingeplant werden, ebenso Mahlzeit 2, wenn der nächste Mittag als Lückenfüller vorgesehen ist.</p>
    <button id="pd-ok">Einplanen</button>
  `);
  const firstFree = opts.findIndex(o => !o.includes("disabled"));
  if (firstFree >= 0) $("#pd-day").value = String(firstFree);
  $("#pd-ok").addEventListener("click", () => {
    const d = Number($("#pd-day").value);
    if (state.plan.slots[d + "A"]) return;
    addCook(rid, d, Number($("#pd-meals").value));
    save(); closeModal(); renderPlan(); switchTab("plan");
  });
}

// ------------------------------------------------------------------ Plan

function ensureWeek() {
  if (!state.week.start) { state.week.start = nextMonday(); save(); }
}

// Länge des Plans in Tagen. Am Tag danach gibt es nur noch einen Mittag für die Reste vom letzten Abend.
const MAX_DAYS = 14;
function planDays() { return Math.min(MAX_DAYS, Math.max(1, Math.round(Number(state.week.days)) || 7)); }
function daysWord(n) { return n === 1 ? "1 Tag" : n + " Tage"; }

// Zeitraum ändern. Beim Kürzen fallen Gerichte weg, die erst danach gekocht würden;
// Portionen von früher gekochten Gerichten wandern ins Gefrierfach.
function setPlanDays(n) {
  const before = JSON.stringify(state.plan), oldDays = planDays();
  state.week.days = n;
  let gone = 0;
  if (n < oldDays) {
    for (const cid of Object.keys(state.plan.cooks)) {
      const slots = cookSlots(cid);
      if (slots.length && parseInt(slots[0]) >= n) {
        slots.forEach(k => delete state.plan.slots[k]);
        delete state.plan.cooks[cid]; gone++;
      } else {
        slots.filter(k => parseInt(k) > n || k === n + "A").forEach(k => delete state.plan.slots[k]);
      }
    }
  }
  save(); renderPlan();
  if (JSON.stringify(state.plan) !== before) {
    showUndo(gone ? `${gone} ${gone === 1 ? "Gericht" : "Gerichte"} außerhalb des Zeitraums entfernt.` : "Portionen außerhalb des Zeitraums sind jetzt im Gefrierfach.", () => {
      state.plan = JSON.parse(before); state.week.days = oldDays; save(); renderPlan();
    });
  }
}

function addCook(rid, day, meals, slotType) {
  const id = uid();
  state.plan.cooks[id] = { rid, meals };
  if (slotType === "L") {
    state.plan.slots[day + "L"] = id;
    if (meals >= 2 && !state.plan.slots[day + "A"] && !isQuick(day + "A") && day < planDays()) state.plan.slots[day + "A"] = id;
  } else {
    state.plan.slots[day + "A"] = id;
    if (meals >= 2 && !state.plan.slots[(day + 1) + "L"] && !isQuick((day + 1) + "L")) state.plan.slots[(day + 1) + "L"] = id;
  }
  return id;
}

function cookSlots(cid) { return Object.keys(state.plan.slots).filter(k => state.plan.slots[k] === cid).sort(slotOrder); }
function slotOrder(a, b) { const da = parseInt(a), db = parseInt(b); return da - db || (a.endsWith("L") ? -1 : 1); }
function frozenLeft(cid) { const c = state.plan.cooks[cid]; return c ? Math.max(0, c.meals - cookSlots(cid).length) : 0; }

function cleanupCooks() {
  for (const cid of Object.keys(state.plan.cooks)) {
    if (!cookSlots(cid).length && frozenLeft(cid) === 0) delete state.plan.cooks[cid];
  }
}

// ------------------------------------------------------------------ Lückenfüller (sehr schnelle Gerichte für markierte Mahlzeiten)

// Markierungen außerhalb des Zeitraums bleiben gespeichert, gelten aber erst, wenn der Plan wieder so lang ist
function isQuick(key) { return !!state.quick.slots[key] && parseInt(key) < planDays(); }
function quickKeys() { return Object.keys(state.quick.slots).filter(isQuick).sort(slotOrder); }
function setQuick(key, on) { if (on) state.quick.slots[key] = 1; else delete state.quick.slots[key]; }

// Abends reicht das Gericht auch für den nächsten Mittag, außer dort ist ein eigener Lückenfüller vorgesehen
function mealsFor(d, t) { return t === "A" && !isQuick((d + 1) + "L") ? 2 : 1; }

// Höchstzeit einer Mahlzeit: Kochzeit des Wochentags (nur abends), bei Lückenfüllern zusätzlich deren Grenze. 0 = egal
function slotMaxTime(key) {
  const d = parseInt(key);
  const day = key.endsWith("A") && d < planDays() ? state.week.times[weekdayIdx(d)] || 0 : 0;
  return shortest(day, state.filters.maxTime, isQuick(key) ? state.quick.max : 0);
}
// kürzeste gesetzte Zeit, 0 heißt "egal"
function shortest(...mins) { const set = mins.filter(Boolean); return set.length ? Math.min(...set) : 0; }

function quickFilters() { return state.quick.cold ? Object.assign({}, state.filters, { warm: false }) : state.filters; }
function slotRecipes(key) { return filtered(slotMaxTime(key), isQuick(key) ? quickFilters() : state.filters); }

// Feld frei machen: beim Kochtermin fällt das ganze Gericht weg, bei Resten oder Eingefrorenem nur diese Mahlzeit
function freeSlot(key) {
  const cid = state.plan.slots[key]; const c = state.plan.cooks[cid];
  if (c && cookSlots(cid)[0] === key) {
    for (const k of cookSlots(cid)) delete state.plan.slots[k];
    delete state.plan.cooks[cid];
    return;
  }
  delete state.plan.slots[key];
  if (c) { c.meals = Math.max(0, c.meals - 1); cleanupCooks(); }
}

function toggleQuick(key, on) {
  const c = state.plan.cooks[state.plan.slots[key]];
  const before = JSON.stringify(state.plan);
  setQuick(key, on);
  if (on && c) {
    const r = BY_ID[c.rid];
    freeSlot(key);
    showUndo(`„${r ? r.title : "Gericht"}“ macht Platz für einen Lückenfüller.`, () => {
      state.plan = JSON.parse(before); setQuick(key, false); save(); renderPlan();
    });
  }
  save(); renderPlan();
}

function renderQuick() {
  const box = (d, t) => `<label><span class="qd">${DAYS[weekdayIdx(d)]}</span><input type="checkbox" data-quick="${d + t}" aria-label="${dayLabel(d)} ${t === "L" ? "Mittag" : "Abend"}" ${isQuick(d + t) ? "checked" : ""}></label>`;
  const days = planDays();
  const row = (from, t, name) => `<div class="quick-row"><span>${name}</span>${[0, 1, 2, 3, 4, 5, 6].map(i => from + i).filter(d => d < days).map(d => box(d, t)).join("")}</div>`;
  const focused = document.activeElement && document.activeElement.dataset.quick;
  $("#quick-slots").innerHTML = [0, 7].filter(from => from < days)
    .map(from => (days > 7 ? `<p class="meta quick-week">ab ${dayLabel(from)}</p>` : "") + row(from, "L", "Mittag") + row(from, "A", "Abend")).join("");
  if (focused && $(`[data-quick="${focused}"]`)) $(`[data-quick="${focused}"]`).focus();
  $("#quick-max").value = String(state.quick.max);
  $("#quick-cold").checked = state.quick.cold;
  const marked = quickKeys();
  $("#quick-sum").textContent = marked.length ? marked.map(k => (days > 7 ? dayLabel(parseInt(k)) : DAYS[weekdayIdx(parseInt(k))]) + (k.endsWith("L") ? " Mittag" : " Abend")).join(", ") : "keine vorgesehen";
  const n = fitting(shortest(state.quick.max, state.filters.maxTime), quickFilters()).length;
  $("#quick-info").textContent = n === 1 ? "1 Rezept passt zu deinen Filtern und dieser Zeit." : `${n} Rezepte passen zu deinen Filtern und dieser Zeit.`;
}

// Welche Filter beim automatischen Füllen gelten (immer die angewendeten, nicht der Entwurf)
function filterWords(f) {
  const optText = k => { const o = $all(`[data-filter="${k}"] option`).find(x => x.value === String(f[k])); return o ? o.textContent : f[k]; };
  return [
    f.veg && "nur vegetarisch",
    f.minP && `mind. ${fmt(f.minP)} g Eiweiß`,
    f.minDens && `mind. ${fmt(f.minDens, 1)} g Eiweiß pro 100 kcal`,
    f.maxTime && `höchstens ${f.maxTime} Min`,
    f.maxCx < 3 && (f.maxCx < 2 ? "nur einfache" : "höchstens mittlere Komplexität"),
    f.minRating && `Bewertung mind. ${fmt(f.minRating, 1)}`,
    f.minHealth > 1 && `Gesundheit mind. ${f.minHealth}/5`,
    f.maxPrice && `höchstens ${fmtEur(f.maxPrice)} pro Mahlzeit`,
    f.lang !== "all" && optText("lang"),
    f.src !== "all" && `Quelle: ${f.src}`,
    f.cui !== "all" && `Küche: ${f.cui}`,
    f.q && `Suche: „${f.q}“`,
    f.warm && "nur warme Gerichte",
    f.onlyLib && "nur aus meiner Bibliothek",
    `bevorzugt nach: ${optText("sort")}`,
  ].filter(Boolean);
}
function renderPlanFilters() {
  $("#plan-filter-list").innerHTML = filterWords(state.filters).map(w => `<li>${esc(w)}</li>`).join("");
  const n = fitting().length;
  $("#plan-filter-info").textContent = `${fmt(n)} ${n === 1 ? "Rezept passt" : "Rezepte passen"}.`
    + (draft ? " Du hast Filter geändert, aber noch nicht auf „Rezepte suchen“ getippt. Hier gelten noch die alten." : "");
}

function renderPlan() {
  ensureWeek();
  if (!tabOpen("plan")) return; // switchTab zeichnet ihn beim Öffnen
  renderPlanFilters();
  renderQuick();
  $("#week-start").value = state.week.start;
  const days = planDays();
  $("#plan-title").textContent = days === 7 ? "Diese Woche" : `Plan für ${daysWord(days)}`;
  $("#plan-days").innerHTML = Array.from({ length: MAX_DAYS }, (_, i) => i + 1)
    .map(n => `<option value="${n}" ${n === days ? "selected" : ""}>${daysWord(n)} (bis ${dayLabel(n - 1)})</option>`).join("");
  renderShopDays();
  let html = '<div class="h">Tag</div><div class="h hcol">Mittag (zum Mitnehmen)</div><div class="h hcol">Abend (kochen)</div><div class="h hcol">Summe</div>';
  for (let d = 0; d <= days; d++) {
    const extra = d === days;
    html += `<div class="day">${dayLabel(d)}${extra ? "<small>nach dem Zeitraum</small>" : ""}</div>`;
    html += slotHtml(d, "L");
    html += extra ? '<div class="slot off">nicht mehr im Plan</div>' : slotHtml(d, "A");
    html += totalsHtml(d);
  }
  $("#plan-grid").innerHTML = html;
  renderFreezer();
  renderPlanCost();
}

// Auswahl der Zwischeneinkäufe: der zweite erscheint erst bei mehr als einer Woche
function renderShopDays() {
  const days = planDays();
  const trips = shopTrips();
  const fill = (sel, from, day) => {
    let html = '<option value="0">keiner</option>';
    for (let d = from; d < days; d++) html += `<option value="${d}" ${d === day ? "selected" : ""}>${dayLabel(d)}</option>`;
    $(sel).innerHTML = html;
  };
  const day1 = trips.find(x => x.id === "zwischen"), day2 = trips.find(x => x.id === "zwischen2");
  fill("#shop-day", 1, day1 && day1.day);
  fill("#shop-day2", (day1 ? day1.day : 0) + 1, day2 && day2.day);
  $("#shop-day2-box").classList.toggle("hidden", days <= 7);
}

function slotHtml(d, t) {
  const key = d + t;
  const cid = state.plan.slots[key];
  if (!cid || !state.plan.cooks[cid]) {
    return isQuick(key)
      ? `<div class="slot quick" data-slot="${key}"><span class="tag">Lückenfüller, bis ${slotMaxTime(key)} Min</span>+ Schnelles Gericht wählen</div>`
      : `<div class="slot" data-slot="${key}"><span class="tag">frei</span>+ Gericht wählen</div>`;
  }
  const c = state.plan.cooks[cid];
  const r = BY_ID[c.rid];
  const slots = cookSlots(cid);
  const first = slots[0] === key;
  const restPrev = t === "L" && slots[0] === (d - 1) + "A";
  const restLunch = t === "A" && slots[0] === d + "L";
  const cls = first ? "cook" : (restPrev || restLunch ? "rest" : "frozen");
  const tag = first ? (isQuick(key) ? `Lückenfüller${r && r.time ? `, ${r.time} Min` : ""}` : "kochen") + (c.meals > 1 ? `, ${c.meals} Mahlzeiten` : "")
    : (restPrev ? "Reste vom Vortag" : restLunch ? "Reste vom Mittag" : "aus dem Gefrierfach");
  return `<div class="slot filled ${cls}" data-slot="${key}">${r && safeUrl(r.img) ? `<img src="${esc(r.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}<span class="tag">${tag}</span><span class="n">${esc(r ? r.title : "Rezept nicht mehr vorhanden")}</span>
    ${r ? `<span class="tag">${fmt(myP(r))} g Eiweiß, ${fmt(myKcal(r))} kcal</span>${dietNote(r)}` : ""}
    ${first ? `<button type="button" class="small swap" data-swap="${esc(cid)}" aria-label="${esc(r ? r.title : "Gericht")} durch einen neuen Vorschlag ersetzen">Ersetzen</button>` : ""}</div>`;
}

function totalsHtml(d) {
  let p = 0, k = 0, eur = 0, open = 0;
  for (const t of ["L", "A"]) {
    const cid = state.plan.slots[d + t];
    const c = cid && state.plan.cooks[cid];
    const r = c && BY_ID[c.rid];
    if (r) { p += myP(r); k += myKcal(r); if (hasPrice(r)) eur += mealPrice(r); else open++; }
  }
  if (!k) return '<div class="totals"></div>';
  const goal = state.settings.proteinDay;
  return `<div class="totals"><b>${fmt(p)} g</b> Eiweiß aus Mittag + Abend<br>${fmt(k)} kcal · ${eur ? `ca. ${fmtEur(eur)}${open ? " + 1× Preis unbekannt" : ""}` : "Preis unbekannt"}${goal ? `<br>Rest bis ${goal} g: ${fmt(Math.max(0, goal - p))} g` : ""}</div>`;
}

// Kosten aller gekochten Mahlzeiten (auch der eingefrorenen), nach verbrauchter Menge
function renderPlanCost() {
  let eur = 0, meals = 0, open = 0;
  for (const cid of Object.keys(state.plan.cooks)) {
    const c = state.plan.cooks[cid]; const r = BY_ID[c.rid];
    if (!r || !c.meals) continue;
    if (hasPrice(r)) { eur += mealPrice(r) * c.meals; meals += c.meals; } else open += c.meals;
  }
  $("#plan-cost").textContent = meals
    ? `Geschätzte Kosten: ca. ${fmtEur(eur)} für ${meals} Mahlzeiten, im Schnitt ${fmtEur(eur / meals)} pro Mahlzeit. Gerechnet nach verbrauchter Menge, auch für Eingefrorenes.${open ? ` Dazu ${open === 1 ? "kommt 1 Mahlzeit" : `kommen ${open} Mahlzeiten`} ohne Preis, weil im Rezept Mengen fehlen.` : ""}`
    : open ? "Für die geplanten Gerichte lässt sich kein Preis schätzen, weil in den Rezepten Mengen fehlen." : "";
}

function renderFreezer() {
  const items = Object.keys(state.plan.cooks).filter(cid => frozenLeft(cid) > 0);
  $("#freezer").innerHTML = items.length ? `<h2>Gefrierfach</h2><p class="hint">Diese Portionen werden zusätzlich gekocht und eingefroren. Tipp auf ein freies Feld, um sie einzuplanen.</p>
    <ul>${items.map(cid => { const r = BY_ID[state.plan.cooks[cid].rid]; return `<li>${frozenLeft(cid)}× ${esc(r ? r.title : "?")}</li>`; }).join("")}</ul>` : "";
}

function slotDialog(key) {
  const d = parseInt(key), t = key.slice(-1);
  const cid = state.plan.slots[key];
  if (cid && state.plan.cooks[cid]) {
    const c = state.plan.cooks[cid]; const r = BY_ID[c.rid];
    openModal(`
      <h2>${esc(r ? r.title : "Gericht")}</h2>
      <p class="meta">${dayLabel(d)} ${t === "L" ? "Mittag" : "Abend"}</p>
      <p>Insgesamt kochen für <select id="sd-meals" data-title="Für wie viele Mahlzeiten kochen?">${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === c.meals ? "selected" : ""}>${n}</option>`).join("")}</select> Mahlzeiten
      <span class="hint">(eingeplant: ${cookSlots(cid).length}, eingefroren: ${frozenLeft(cid)})</span></p>
      <p class="action-list">
        ${r ? `<button class="secondary" id="sd-open">Rezept ansehen</button>` : ""}
        ${r ? `<button class="secondary" id="sd-rate">Gekocht? Bewerten</button>` : ""}
        <button class="secondary" id="sd-replace">Durch neuen Vorschlag ersetzen</button>
        <button class="secondary" id="sd-swap">Anderes Gericht selbst aussuchen</button>
        ${d < planDays() && !isQuick(key) ? `<button class="secondary" id="sd-quick">Schnelles Gericht stattdessen</button>` : ""}
        <button class="secondary danger" id="sd-remove-one">Nur diese Mahlzeit entfernen</button>
        <button class="secondary danger" id="sd-remove-all">Ganzes Gericht entfernen</button>
      </p>`);
    $("#sd-meals").addEventListener("change", e => {
      c.meals = Math.max(Number(e.target.value), 1);
      // zu viele eingeplante Slots kürzen (von hinten)
      const s = cookSlots(cid);
      while (s.length > c.meals) delete state.plan.slots[s.pop()];
      save(); renderPlan(); slotDialog(key);
    });
    if (r) $("#sd-open").addEventListener("click", () => recipeDetail(r.id, c.meals));
    if (r) $("#sd-rate").addEventListener("click", () => rateDialog(r.id));
    $("#sd-replace").addEventListener("click", () => { if (replaceCook(cid)) closeModal(); });
    $("#sd-swap").addEventListener("click", () => {
      for (const k of cookSlots(cid)) delete state.plan.slots[k];
      delete state.plan.cooks[cid];
      save(); renderPlan(); pickDialog(key);
    });
    if ($("#sd-quick")) $("#sd-quick").addEventListener("click", () => { toggleQuick(key, true); pickDialog(key); });
    $("#sd-remove-one").addEventListener("click", () => {
      delete state.plan.slots[key];
      c.meals = Math.max(0, c.meals - 1);
      cleanupCooks(); save(); renderPlan(); closeModal();
    });
    $("#sd-remove-all").addEventListener("click", () => {
      for (const k of cookSlots(cid)) delete state.plan.slots[k];
      delete state.plan.cooks[cid];
      save(); renderPlan(); closeModal();
    });
    return;
  }
  pickDialog(key);
}

function pickDialog(key) {
  const d = parseInt(key), t = key.slice(-1);
  const frozen = Object.keys(state.plan.cooks).filter(cid => frozenLeft(cid) > 0);
  const maxT = slotMaxTime(key);
  const list = slotRecipes(key);
  const meals = mealsFor(d, t);
  const terms = leftTerms();
  openModal(`
    <h2>${dayLabel(d)} ${t === "L" ? "Mittag" : "Abend"}</h2>
    ${frozen.length ? `<h3>Aus dem Gefrierfach</h3><div class="pick-list">${frozen.map(cid => { const r = BY_ID[state.plan.cooks[cid].rid]; return `<div data-frozen="${cid}">${esc(r ? r.title : "?")} <span class="meta">(${frozenLeft(cid)} übrig)</span></div>`; }).join("")}</div>` : ""}
    <h3>Rezept wählen <small class="meta">${list.length} passen zu deinen Filtern${maxT ? ` und ≤ ${maxT} Min` : ""}</small></h3>
    ${d < planDays() ? `<label class="row"><span><input type="checkbox" id="pick-quick" ${isQuick(key) ? "checked" : ""}> Lückenfüller: nur sehr schnelle Gerichte (bis ${state.quick.max} Min)</span></label>` : ""}
    ${terms.length ? `<label class="row"><span><input type="checkbox" id="pick-left" checked> nur mit meinen Resten: ${esc(terms.map(x => x.name).join(", "))}</span></label>` : ""}
    <input type="search" id="pick-q" placeholder="Gericht oder Zutat, z.B. Kartoffeln" style="width:100%;margin-bottom:6px">
    <div class="pick-list" id="pick-list"></div>
    <p class="hint">${meals === 2 ? "Es wird für 2 Mahlzeiten gekocht: heute Abend und morgen Mittag." : t === "A" ? "Es wird für eine Mahlzeit gekocht, weil der nächste Mittag als Lückenfüller vorgesehen ist." : "Mittags wird für eine Mahlzeit gekocht. Die Menge kannst du danach ändern."}</p>`);
  const draw = () => {
    const q = $("#pick-q").value.trim().toLowerCase();
    const term = q.length > 2 ? leftTerm(q) : null; // Zutat, auch in englischen Rezepten
    const onlyLeft = terms.length && $("#pick-left").checked;
    $("#pick-list").innerHTML = (onlyLeft ? withLeft(list, terms) : list).filter(r => !q || r.title.toLowerCase().includes(q) || (term && usesLeft(r, term))).slice(0, 150)
      .map(r => `<div data-pick="${esc(r.id)}">${esc(r.title)} ${dietNote(r)} <span class="meta">· ${fmt(myP(r))} g Eiweiß · ${r.time || "?"} Min · ${mealPriceText(r)}${myRating(r.id) ? " · " + stars(myRating(r.id)) : ""} · ${esc(r.src)}</span></div>`).join("")
      || `<div class="meta">Nichts gefunden. ${onlyLeft ? "Nimm oben den Haken bei den Resten weg oder lockere" : "Lockere"} die Filter unter „Vorschläge“.</div>`;
  };
  $("#pick-q").addEventListener("input", draw);
  if (terms.length) $("#pick-left").addEventListener("change", draw);
  if (d < planDays()) $("#pick-quick").addEventListener("change", e => { toggleQuick(key, e.target.checked); pickDialog(key); });
  draw();
  $("#modal-body").addEventListener("click", e => {
    const p = e.target.closest("[data-pick]"); const fz = e.target.closest("[data-frozen]");
    if (p) { addCook(p.dataset.pick, d, meals, t); save(); renderPlan(); closeModal(); }
    if (fz) { state.plan.slots[key] = fz.dataset.frozen; save(); renderPlan(); closeModal(); }
  });
}

// Zufällig aus dem besten Drittel der passenden Rezepte, damit nicht immer dieselben kommen
function pickRandom(cand) {
  const top = cand.slice(0, Math.max(5, Math.ceil(cand.length * 0.3)));
  return top[Math.floor(Math.random() * top.length)];
}

// Ein Gericht durch einen neuen Vorschlag ersetzen, mit den aktuellen Filtern und der Kochzeit des Tages.
// Tage, Reste und Anzahl der Mahlzeiten bleiben gleich.
const swappedOut = new Set(); // beim Ersetzen Abgelehntes kommt erst wieder, wenn sonst nichts mehr passt (bis zum Neuladen)
function replaceCook(cid) {
  const c = state.plan.cooks[cid]; const key = cookSlots(cid)[0];
  if (!c || !key) return false;
  const oldId = c.rid, old = BY_ID[oldId];
  const used = new Set(Object.values(state.plan.cooks).map(x => x.rid));
  const all = slotRecipes(key).filter(r => !used.has(r.id));
  if (!all.length) {
    const maxT = slotMaxTime(key);
    alertBox(`Kein anderes Rezept passt zu deinen Filtern${dietActive() ? ", Allergenen" : ""}${maxT ? ` und höchstens ${maxT} Min Kochzeit` : ""}. Das Gericht bleibt stehen. Lockere die Filter unter „Vorschläge“ oder erlaube mehr Kochzeit.`);
    return false;
  }
  swappedOut.add(oldId);
  let cand = all.filter(r => !swappedOut.has(r.id));
  if (!cand.length) { all.forEach(r => swappedOut.delete(r.id)); cand = all; }
  c.rid = pickRandom(cand).id;
  save(); renderPlan();
  const offer = () => showUndo(`Ersetzt: „${old ? old.title : "Gericht"}“`, () => {
    swappedOut.delete(oldId);
    if (state.plan.cooks[cid]) state.plan.cooks[cid].rid = oldId;
    save(); renderPlan();
  }, old && { label: "Rezept löschen", run: () => deleteRecipe(old.id, offer) });
  offer();
  return true;
}

function autoPlan() {
  ensureWeek();
  const used = new Set(Object.values(state.plan.cooks).map(c => c.rid));
  let missing = 0, missingQuick = 0;
  const fill = (d, t) => {
    const key = d + t;
    if (state.plan.slots[key]) return;
    const cand = slotRecipes(key).filter(r => !used.has(r.id));
    if (!cand.length) { if (isQuick(key)) missingQuick++; else missing++; return; }
    const r = pickRandom(cand);
    used.add(r.id);
    addCook(r.id, d, mealsFor(d, t), t);
  };
  // Lückenfüller zuerst, damit die wenigen schnellen Rezepte nicht an normalen Abenden landen
  quickKeys().forEach(k => fill(parseInt(k), k.slice(-1)));
  for (let d = 0; d < planDays(); d++) if (!isQuick(d + "A")) fill(d, "A");
  save(); renderPlan();
  const msg = [];
  if (missing) msg.push(`${missing} ${missing === 1 ? "Abend konnte" : "Abende konnten"} nicht gefüllt werden, weil zu wenige Rezepte zu deinen Filtern${dietActive() ? ", Allergenen" : ""} und Kochzeiten passen.`);
  if (missingQuick) msg.push(`${missingQuick} Lückenfüller ${missingQuick === 1 ? "blieb" : "blieben"} leer. Erlaube dort mehr Minuten oder lockere die Filter unter „Vorschläge“.`);
  if (msg.length) alertBox(msg.join(" "));
}

function alertBox(msg) { openModal(`<p>${esc(msg)}</p><button id="ab-ok">OK</button>`); $("#ab-ok").addEventListener("click", closeModal); }

// ------------------------------------------------------------------ Einkauf

const BASICS = /\b(salz|salt|pfeffer|pepper|öl|oel|oil|olivenöl|rapsöl|sonnenblumenöl|zucker|sugar|mehl|flour|essig|vinegar|balsamico|sojasauce|sojasoße|soy sauce|brühe|bouillon|gemüsebrühe|honig|honey|senf|mustard|ketchup|tomatenmark|tomato paste|paprikapulver|paprika edelsüß|smoked paprika|curry|currypulver|kreuzkümmel|cumin|chili flakes|chiliflocken|chilipulver|chili powder|oregano|thymian|thyme|rosmarin|zimt|cinnamon|knoblauchpulver|garlic powder|onion powder|zwiebelpulver|muskat|nutmeg|lorbeer|bay leaf|gewürz|gewürze|seasoning|spice|backpulver|baking powder|natron|baking soda|speisestärke|stärke|cornstarch|reis|rice|nudeln|pasta|spaghetti|penne|haferflocken|oats|butter|cooking spray|italian seasoning|italienische kräuter|kräuter der provence|worcestershire|sriracha|sambal|hot sauce)\b/i;
const WATER = /^(wasser|water|warmes wasser|kaltes wasser|eiswasser)$/i;
const FRESH = /\b(hähnchen|hühnchen|huhn|chicken|pute|puten|turkey|rind|rinder|beef|hack|hackfleisch|ground|schwein|pork|lamm|lamb|lachs|salmon|fisch|fish|kabeljau|cod|garnele|garnelen|shrimp|prawn|salat|lettuce|spinat|spinach|rucola|arugula|champignon|champignons|pilz|pilze|mushroom|mushrooms|petersilie|parsley|koriander|cilantro|basilikum|basil|schnittlauch|chives|minze|mint|dill|beeren|berries|avocado|gurke|cucumber|zucchini|brokkoli|broccoli|frühlingszwiebel|frühlingszwiebeln|green onion|green onions|scallion|scallions|sahne|cream|joghurt|yogurt|yoghurt|quark|milch|milk|feta|mozzarella|hüttenkäse|cottage|skyr|tomate|tomaten|tomato|tomatoes|paprika|bell pepper)\b/i;

// Einkäufe im Zeitraum: Haupteinkauf vorher, dazu bis zu zwei Zwischeneinkäufe (der zweite nur bei mehr als einer Woche)
function shopTrips() {
  const days = planDays(), { shopDay, shopDay2 } = state.week;
  const trips = [{ id: "haupt", day: 0 }];
  if (shopDay > 0 && shopDay < days) trips.push({ id: "zwischen", day: shopDay });
  if (days > 7 && shopDay2 > trips[trips.length - 1].day && shopDay2 < days) trips.push({ id: "zwischen2", day: shopDay2 });
  return trips;
}

function shoppingItems() {
  const items = {};
  const trips = shopTrips();
  for (const cid of Object.keys(state.plan.cooks)) {
    const c = state.plan.cooks[cid]; const r = BY_ID[c.rid];
    if (!r || !c.meals) continue;
    const slots = cookSlots(cid);
    const cookDay = slots.length ? parseInt(slots[0]) : 0;
    // letzter Einkauf vor dem Kochen; Mittagessen am Einkaufstag wird schon vor dem Zwischeneinkauf gebraucht
    const freshTrip = trips.filter(x => x.id === "haupt" || cookDay > x.day || (cookDay === x.day && slots[0].endsWith("A"))).pop().id;
    const sc = scaleFor(r, c.meals);
    for (const i of r.ing) {
      const raw = (i.k || i.n.toLowerCase());
      const { key, name, e } = shopNameOf(i); // deutscher Einkaufsname, gleiche Zutaten zusammen (zutaten.js)
      if (!key || WATER.test(raw) || WATER.test(name)) continue;
      const canned = i.u === "Dose" || /\b(dose|can|canned|tk|tiefgekühlt|frozen|getrocknet|dried)\b/i.test(i.t);
      const fresh = (e ? e.fresh : FRESH.test(raw) && !BASICS.test(raw)) && !canned;
      const trip = fresh ? freshTrip : "haupt";
      // Zutaten aus dem Wörterbuch werden über alle Einheiten hinweg zusammengezählt
      const id = trip + "|" + key + (e && e.mode !== "-" ? "" : "|" + (i.q == null ? "-" : i.u));
      if (!items[id]) items[id] = { id, trip, key, e, name, u: i.u, q: null, basic: e ? e.basic : BASICS.test(raw) || /gewürz|seasoning/i.test(name) || i.q == null, uses: [], eur: 0, guessed: false, pcs: 0, pcsOk: true };
      if (i.q != null) {
        if (i.pcs != null && (i.pu === "" || i.pu === "Stk")) items[id].pcs += i.pcs * sc; else items[id].pcsOk = false;
        addToShop(items[id], i, sc);
        const pr = ingredientPrice(raw, i.q * sc, i.u, key);
        items[id].eur += pr.eur; if (!pr.known) items[id].guessed = true;
        if (pr.offer) items[id].offer = pr.offer;
      }
      if (!items[id].uses.includes(r.title)) items[id].uses.push(r.title);
    }
  }
  return Object.values(items).map(x => Object.assign(x, { show: shopAmount(x) }));
}

function pantryDialog() {
  const items = shoppingItems();
  const basics = Array.from(new Map(items.filter(i => i.basic && !state.pantry.always.includes(i.key)).map(i => [i.key, i])).values());
  if (!basics.length) { state.pantry.have = []; save(); renderShopping(); return; }
  openModal(`
    <h2>Was hast du schon zu Hause?</h2>
    <p class="hint">Hak ab, was noch da ist. Mit ★ merkst du dir Zutaten, die du immer im Haus hast. Danach fragt die App nicht mehr danach. Die Liste kannst du in den Einstellungen unter „Vorrat“ ändern.</p>
    <div class="check-grid pantry-list">${basics.sort((a, b) => a.name.localeCompare(b.name)).map(i => `
      <label class="pantry-row"><input type="checkbox" data-have="${esc(i.key)}" ${state.pantry.have.includes(i.key) ? "checked" : ""}> <span>${esc(i.name)}</span>
        <button class="link small star" data-always="${esc(i.key)}" title="Immer zu Hause" aria-label="Immer zu Hause">☆</button></label>`).join("")}</div>
    <button id="pantry-ok">Einkaufsliste anzeigen</button>`);
  $("#modal-body").addEventListener("click", e => {
    const a = e.target.closest("[data-always]");
    if (a) { e.preventDefault(); state.pantry.always.push(a.dataset.always); save(); a.closest("label").remove(); }
  });
  $("#pantry-ok").addEventListener("click", () => {
    state.pantry.have = $all("[data-have]").filter(x => x.checked).map(x => x.dataset.have);
    save(); closeModal(); renderShopping();
  });
}

function shopAisle(i) {
  if (!i.e) return aisleOf(i.name);
  const a = AISLES.find(x => x[0] === i.e.aisle);
  return a ? [a[0], a[1]] : AISLE_OTHER;
}

function currentList() {
  const skip = new Set(state.pantry.always.concat(state.pantry.have).map(shopKey));
  return shoppingItems().filter(i => !skip.has(i.key));
}

function renderShopping() {
  const items = currentList();
  if (!Object.keys(state.plan.cooks).length) {
    $("#shopping").innerHTML = '<p class="hint">Plane zuerst ein paar Gerichte im Wochenplan ein.</p>'; return;
  }
  const trips = shopTrips();
  const groups = trips.map((x, n) => x.id === "haupt"
    ? [x.id, "Haupteinkauf · " + dayLabel(0) + " (vorher)", trips.length > 1 ? "Alles für die ersten Tage plus haltbare Zutaten für den ganzen Zeitraum." : "Alles für den ganzen Zeitraum."]
    : [x.id, (n > 1 ? "Zweiter Zwischeneinkauf · " : "Zwischeneinkauf · ") + dayLabel(x.day), "Frisches für die Gerichte ab diesem Tag. Fleisch und Fisch kannst du alternativ schon im Haupteinkauf kaufen und einfrieren."]);
  const sum = l => l.reduce((a, i) => a + i.eur, 0);
  const total = sum(items);
  const listed = new Set(items.map(i => i.id));
  const skipped = shoppingItems().filter(i => !listed.has(i.id) && i.q != null);
  const html = groups.map(([trip, title, hint]) => {
    const list = items.filter(i => i.trip === trip)
      .map(i => Object.assign(i, { aisle: shopAisle(i) }))
      .sort((a, b) => AISLE_ORDER.indexOf(a.aisle[0]) - AISLE_ORDER.indexOf(b.aisle[0]) || a.name.localeCompare(b.name));
    if (!list.length) return "";
    let last = "";
    return `<div class="shop-group"><h3 class="group-head"><span>${esc(title)}</span></h3><p class="hint">${esc(hint)}</p>
      ${list.map(i => (i.aisle[0] !== last ? `<div class="aisle">${esc((last = i.aisle[0], i.aisle[1]))}</div>` : "") + `<label class="shop-item ${state.checked[i.id] ? "done" : ""}">
        <input type="checkbox" data-check="${esc(i.id)}" ${state.checked[i.id] ? "checked" : ""}>
        <span class="amt">${esc(i.show.amt)}</span>
        <span class="name">${esc(i.show.name)}${i.show.extra ? ` <span class="meta">(${esc(i.show.extra)})</span>` : ""} <small class="uses" title="${esc(i.uses.join(", "))}">${i.uses.length > 1 ? i.uses.length + " Gerichte" : esc(i.uses[0])}</small>${i.offer && !state.prices[i.key] ? ` <small class="offer-tag" title="${esc(i.offer.name + (i.offer.desc ? " · " + i.offer.desc : ""))}">Angebot ${esc(i.offer.market)} ${esc(fmtOfferEnd(i.offer))}</small>` : ""}</span>
        ${i.q != null ? `<button class="link small price" data-price="${esc(i.key)}" data-pname="${esc(i.name)}" title="Preis ändern">${state.prices[i.key] ? "" : "ca. "}${fmtEur(i.eur)}${i.guessed ? "?" : ""}</button>` : ""}</label>`).join("")}
      <div class="bon-total"><span>Summe ca.</span><span>${fmtEur(sum(list))}</span></div>
    </div>`;
  }).join("");
  $("#shopping").innerHTML = html
    ? `<p class="shop-total">Geschätzt ca. <b>${fmtEur(total)}</b>${skipped.length ? `, ohne ${skipped.length} ${skipped.length === 1 ? "Zutat" : "Zutaten"} aus dem Vorrat` : ""}.</p>
       <p class="hint">Nach verbrauchter Menge gerechnet; ganze Packungen können mehr kosten, der Rest bleibt dann im Vorrat. Tipp auf einen Preis, um ihn zu ändern. Ein ? heißt: nicht in der Preistabelle, grob geschätzt.</p>` + html
    : '<p class="hint">Alles da, nichts einzukaufen.</p>';
}

function listAsText() {
  const items = currentList();
  return shopTrips().map(({ id: trip, day }) => {
    const l = items.filter(i => i.trip === trip).map(i => Object.assign(i, { aisle: shopAisle(i) }))
      .sort((a, b) => AISLE_ORDER.indexOf(a.aisle[0]) - AISLE_ORDER.indexOf(b.aisle[0]) || a.name.localeCompare(b.name));
    if (!l.length) return "";
    let last = "";
    return (trip === "haupt" ? "HAUPTEINKAUF" : "ZWISCHENEINKAUF " + dayLabel(day)) + " (ca. " + fmtEur(l.reduce((a, i) => a + i.eur, 0)) + ")\n" +
      l.map(i => (i.aisle[0] !== last ? "\n" + (last = i.aisle[0], i.aisle[1]) + ":\n" : "") + "- " + (i.show.amt ? i.show.amt + " " : "") + i.show.name + (i.show.extra ? " (" + i.show.extra + ")" : "")).join("\n");
  }).filter(Boolean).join("\n\n");
}

// ------------------------------------------------------------------ Einstellungen

function renderSettings() {
  const s = state.settings;
  $all('input[name="pmode"]').forEach(el => { el.checked = el.value === s.mode; });
  $("#factor").value = s.factor; $("#kcal-meal").value = s.kcalMeal; $("#protein-day").value = s.proteinDay;
  $("#times").innerHTML = DAYS.map((d, i) => `<label>${d}<input type="number" min="0" max="240" step="5" data-time="${i}" value="${state.week.times[i]}"></label>`).join("");
  $("#always-list").innerHTML = state.pantry.always.length
    ? state.pantry.always.slice().sort((a, b) => pantryLabel(a).localeCompare(pantryLabel(b), "de")).map(k => `<span class="chip">${esc(pantryLabel(k))} <button class="link small" data-unalways="${esc(k)}" aria-label="${esc(pantryLabel(k))} entfernen">×</button></span>`).join(" ")
    : '<p class="hint">Noch nichts eingetragen. Tipp oben etwas ein oder nimm bei der Vorrats-Abfrage den ★.</p>';
  const hid = Object.keys(state.hidden);
  $("#hidden-list").innerHTML = hid.length
    ? hid.map(id => `<span class="chip">${esc(state.hidden[id])} <button class="link small" data-unhide="${esc(id)}" title="Wieder vorschlagen">×</button></span>`).join(" ")
    : '<p class="hint">Keine. Bei einem Rezept auf „Rauswerfen“ tippen oder es nach dem Ersetzen im Wochenplan löschen, dann wird es nicht mehr vorgeschlagen.</p>';
  const pk = Object.keys(state.prices).sort();
  $("#price-list").innerHTML = pk.length
    ? pk.map(k => { const x = state.prices[k]; return `<span class="chip"><button class="link small" data-price="${esc(k)}" data-pname="${esc(x.name || k)}">${esc(x.name || k)}: ${priceText(k, x)}</button> <button class="link small" data-unprice="${esc(k)}" title="Wieder schätzen">×</button></span>`; }).join(" ")
    : '<p class="hint">Noch keine eigenen Preise.</p>';
  renderPriceHits();
  renderOfferSettings();
}

function portionChanged() { renderCards(); renderPlan(); }
function bindSettings() {
  $all('input[name="pmode"]').forEach(el => el.addEventListener("change", () => { state.settings.mode = el.value; save(); portionChanged(); }));
  $("#factor").addEventListener("input", e => { state.settings.factor = Number(e.target.value) || 1; save(); portionChanged(); });
  $("#kcal-meal").addEventListener("input", e => { state.settings.kcalMeal = Number(e.target.value) || 900; save(); portionChanged(); });
  $("#protein-day").addEventListener("input", e => { state.settings.proteinDay = Number(e.target.value) || 0; save(); renderPlan(); });
  $("#times").addEventListener("input", e => { const i = e.target.dataset.time; if (i != null) { state.week.times[i] = Number(e.target.value) || 0; save(); } });
  $("#always-list").addEventListener("click", e => {
    const b = e.target.closest("[data-unalways]");
    if (b) { state.pantry.always = state.pantry.always.filter(k => k !== b.dataset.unalways); save(); renderSettings(); }
  });
  bindPantryInput();
  bindPriceSearch();
  bindOfferSettings();
  $("#price-list").addEventListener("click", e => {
    const b = e.target.closest("[data-unprice]");
    if (b) { delete state.prices[b.dataset.unprice]; save(); clearPriceCache(); renderSettings(); refreshAll(); }
  });
  $("#hidden-list").addEventListener("click", e => {
    const b = e.target.closest("[data-unhide]");
    if (b) { delete state.hidden[b.dataset.unhide]; save(); renderSettings(); refreshLibViews(); }
  });
  bindData();
}

// ------------------------------------------------------------------ Daten übertragen (Export/Import)

function exportText() {
  return JSON.stringify({ app: "essensplaner", version: 1, exported: new Date().toISOString(), data: state });
}
function exportName() { return "essensplaner-daten-" + isoDate(new Date()) + ".json"; }

// Akzeptiert das neue Format ({app, data}) und alte Exporte (nur der Zustand)
function importText(txt) {
  let obj;
  try { obj = JSON.parse(String(txt).trim()); } catch (e) { obj = null; }
  if (obj && obj.app === "essensplaner" && obj.data) obj = obj.data;
  const known = Object.keys(DEFAULTS);
  if (!obj || typeof obj !== "object" || !known.some(k => obj[k] && typeof obj[k] === "object")) {
    alertBox("Das sind keine Essensplaner-Daten."); return;
  }
  openModal('<p>Die Daten auf diesem Gerät (Plan, Einstellungen, Vorrat, Bibliothek, Bewertungen, Preise) werden durch die importierten ersetzt. Fortfahren?</p><button id="im-yes">Ja, importieren</button> <button class="secondary" id="im-no">Abbrechen</button>');
  $("#im-yes").addEventListener("click", () => {
    localStorage.setItem(STORE_KEY, JSON.stringify(obj));
    state = load(); save(); refreshAll(); renderSettings(); alertBox("Daten importiert.");
  });
  $("#im-no").addEventListener("click", closeModal);
}

function downloadExport() {
  const blob = new Blob([exportText()], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = exportName();
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

function canShareFile() {
  try {
    const f = new File(["{}"], "x.json", { type: "application/json" });
    return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [f] }));
  } catch (e) { return false; }
}

let installPrompt = null;

function bindData() {
  if (canShareFile()) $("#share-data").classList.remove("hidden");
  $("#share-data").addEventListener("click", async () => {
    const file = new File([exportText()], exportName(), { type: "application/json" });
    try { await navigator.share({ files: [file], title: "Essensplaner-Daten" }); }
    catch (e) { if (e && e.name !== "AbortError") downloadExport(); }
  });
  $("#export").addEventListener("click", downloadExport);
  $("#import").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { importText(await f.text()); } catch (err) { alertBox("Die Datei konnte nicht gelesen werden."); }
  });
  $("#copy-data").addEventListener("click", async () => {
    const txt = exportText();
    try { await navigator.clipboard.writeText(txt); alertBox("Daten kopiert. Auf dem anderen Gerät unter Einstellungen → „Text einfügen“ einfügen."); }
    catch (e) {
      openModal('<p>Diesen Text markieren und kopieren:</p><textarea id="cd-txt" style="width:100%;height:200px" readonly></textarea>');
      const ta = $("#cd-txt"); ta.value = txt; ta.focus(); ta.select();
    }
  });
  $("#paste-data").addEventListener("click", () => {
    openModal('<p>Exportierten Text hier einfügen:</p><textarea id="pd-txt" style="width:100%;height:200px"></textarea><p><button id="pd-ok">Importieren</button></p>');
    $("#pd-ok").addEventListener("click", () => { const t = $("#pd-txt").value; if (t.trim()) importText(t); });
  });

  // Installations-Knopf (Chrome/Android bietet das an, Firefox auf dem Laptop nicht)
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault(); installPrompt = e; $("#install-box").classList.remove("hidden");
  });
  window.addEventListener("appinstalled", () => { installPrompt = null; $("#install-box").classList.add("hidden"); });
  $("#install").addEventListener("click", async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch (e) {}
    installPrompt = null; $("#install-box").classList.add("hidden");
  });
}

// ------------------------------------------------------------------ Start

// Bereich merken, damit Neuladen (z.B. Herunterziehen auf dem Handy) nicht zu den Vorschlägen springt.
// sessionStorage: gilt bis die App geschlossen wird, ein frischer Start beginnt bei den Vorschlägen.
const TAB_KEY = "essensplaner-tab";
function rememberTab(name) { try { sessionStorage.setItem(TAB_KEY, name); } catch (e) {} }
function savedTab() {
  let name = null;
  try { name = sessionStorage.getItem(TAB_KEY); } catch (e) {}
  return name && $("#tab-" + name) ? name : "vorschlaege";
}

function showTab(name) {
  $all("nav button").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  $all(".tab").forEach(t => t.classList.toggle("active", t.id === "tab-" + name));
  $("#section-name").textContent = $(`nav [data-tab="${name}"]`).textContent;
  document.body.className = document.body.className.replace(/\btab-\S+/g, "").trim() + " tab-" + name; // Seitenfarbe je Bereich
}

// Menü (Handy): klappt von links auf. Auf dem Laptop steht es als Zeile oben und bleibt immer sichtbar.
function menuOpen() { return document.body.classList.contains("menu-open"); }
function setMenu(open) {
  if (open === menuOpen()) return;
  document.body.classList.toggle("menu-open", open);
  $("#menu-btn").setAttribute("aria-expanded", open);
  const to = open ? $("nav button.active") : $("#menu-btn");
  if (to) to.focus({ preventScroll: true });
  syncModalHistory();
}
function bindMenu() {
  $("#menu-btn").addEventListener("click", () => setMenu(true));
  $("#menu-scrim").addEventListener("click", () => setMenu(false));
  document.addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });
  // nach links wischen schließt
  let x = null, y = 0;
  const start = e => { x = e.touches[0].clientX; y = e.touches[0].clientY; };
  const end = e => {
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    if (x != null && dx < -50 && Math.abs(dx) > Math.abs(dy)) setMenu(false);
    x = null;
  };
  [$("#menu"), $("#menu-scrim")].forEach(el => {
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchend", end);
  });
  // Fenster wird breit gezogen oder Gerät gedreht: dort gibt es kein Klappmenü
  window.addEventListener("resize", () => { if (!isPhone()) setMenu(false); });
}

const tabScroll = {};
function switchTab(name) {
  const cur = document.querySelector(".tab.active");
  if (cur) tabScroll[cur.id] = window.scrollY;
  const same = cur && cur.id === "tab-" + name;
  rememberTab(name); showTab(name);
  if (name === "vorschlaege" && cardsStale) renderCards();
  if (name === "plan") renderPlan();
  if (name === "einkauf") renderShopping();
  if (name === "einstellungen") renderSettings();
  if (name === "bibliothek") renderLibrary();
  // nochmal auf den aktiven Bereich tippen = nach oben
  window.scrollTo(0, same ? 0 : tabScroll["tab-" + name] || 0);
}

function refreshAll() {
  rebuildIndex(); showFilters(); renderDiet(); renderLeft(); renderCards(); renderPlan();
  const active = document.querySelector(".tab.active");
  if (active && active.id === "tab-bibliothek") renderLibrary();
  warmUp();
}

function bindGlobal() {
  bindBackButton(); bindMenu();
  $all("nav button").forEach(b => b.addEventListener("click", () => { switchTab(b.dataset.tab); setMenu(false); }));
  $("#modal-close").addEventListener("click", closeModal);
  $("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
  document.addEventListener("click", e => {
    const h = e.target.closest("[data-hide]");
    if (h) { hideRecipe(h.dataset.hide); return; }
    const lb = e.target.closest("[data-lib]");
    if (lb) {
      const id = lb.dataset.lib; const inModal = !!lb.closest("#modal");
      toggleLib(id);
      if (inModal && BY_ID[id]) recipeDetail(id);
      return;
    }
    const pb = e.target.closest("[data-price]");
    if (pb) {
      e.preventDefault();
      priceDialog(pb.dataset.price, pb.dataset.pname, refreshPrices);
      return;
    }
    const p = e.target.closest("[data-plan]");
    if (p) { planDialog(p.dataset.plan); return; }
    const o = e.target.closest("[data-open]");
    // Tipp irgendwo auf die Karte (Foto, Titel, Werte) öffnet das Rezept, andere Knöpfe darin nicht
    if (o && (o.matches("button") || !e.target.closest("button, a, input, select, label"))) recipeDetail(o.dataset.open);
  });
  $("#more").addEventListener("click", showMore);
  $("#new-recipe").addEventListener("click", () => editDialog(null));
  $("#lib-view").addEventListener("change", renderLibrary);
  $("#lib-sort").addEventListener("change", renderLibrary);
  $("#plan-grid").addEventListener("click", e => {
    const sw = e.target.closest("[data-swap]");
    if (sw) {
      const cid = sw.dataset.swap;
      if (replaceCook(cid)) $(`[data-swap="${cid}"]`).focus({ preventScroll: true }); // Knopf wurde neu gezeichnet
      return;
    }
    const s = e.target.closest("[data-slot]"); if (s) slotDialog(s.dataset.slot);
  });
  $("#week-start").addEventListener("change", e => { if (e.target.value) { state.week.start = e.target.value; save(); renderPlan(); } });
  $("#shop-day").addEventListener("change", e => { state.week.shopDay = Number(e.target.value); save(); renderShopDays(); });
  $("#shop-day2").addEventListener("change", e => { state.week.shopDay2 = Number(e.target.value); save(); });
  $("#plan-days").addEventListener("change", e => setPlanDays(Number(e.target.value)));
  $("#autoplan").addEventListener("click", autoPlan);
  $("#plan-filter-edit").addEventListener("click", () => {
    switchTab("vorschlaege");
    const box = $("#tab-vorschlaege .filters"); box.open = true; box.scrollIntoView();
  });
  $("#quick-slots").addEventListener("change", e => { const k = e.target.dataset.quick; if (k) toggleQuick(k, e.target.checked); });
  $("#quick-max").addEventListener("change", e => { state.quick.max = Number(e.target.value); save(); renderPlan(); });
  $("#quick-cold").addEventListener("change", e => { state.quick.cold = e.target.checked; save(); renderPlan(); });
  $("#clear-plan").addEventListener("click", () => {
    openModal('<p>Den ganzen Plan leeren?</p><button id="cp-yes">Ja, leeren</button> <button class="secondary" id="cp-no">Abbrechen</button>');
    $("#cp-yes").addEventListener("click", () => { state.plan = { cooks: {}, slots: {} }; state.checked = {}; save(); renderPlan(); closeModal(); });
    $("#cp-no").addEventListener("click", closeModal);
  });
  $("#make-list").addEventListener("click", pantryDialog);
  $("#copy-list").addEventListener("click", async () => {
    const txt = listAsText();
    try { await navigator.clipboard.writeText(txt); alertBox("Einkaufsliste kopiert."); }
    catch (e) { openModal(`<p>Zum Kopieren markieren:</p><textarea style="width:100%;height:300px">${esc(txt)}</textarea>`); }
  });
  $("#shopping").addEventListener("change", e => {
    const id = e.target.dataset.check;
    if (id) { if (e.target.checked) state.checked[id] = 1; else delete state.checked[id]; save(); e.target.closest(".shop-item").classList.toggle("done", e.target.checked); }
  });
}

(async function init() {
  bindGlobal(); bindFilters(); bindDiet(); bindLeft(); bindSettings();
  renderDiet();
  showTab(savedTab()); // sofort anzeigen, Inhalt folgt nach dem Laden der Rezepte
  await loadData();
  ensureWeek();
  buildOfferIndex(); // Angebote aus dem Zwischenspeicher, frische kommen unten nach
  refreshAll();
  switchTab(savedTab());
  if (typeof Sync !== "undefined") Sync.init();
  fetchOffers();
})();
