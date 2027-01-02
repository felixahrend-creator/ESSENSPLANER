/* Vorrat direkt eintippen (Einstellungen). Eingetragen wird immer der Schlüssel, den auch die Einkaufsliste
   benutzt (shopEntry in zutaten.js), sonst würde die Zutat dort nicht wegfallen. Was die App nicht kennt und
   was in keinem Rezept vorkommt, wird deshalb nicht still übernommen, sondern gemeldet. */
"use strict";

const PANTRY_MAX_HITS = 10;

// Wie oft kommt eine Zutat in den Rezepten vor? Schlüssel -> { n, name }. Erst beim ersten Tippen berechnet.
let pantryCounts = null, pantryCountsFor = null;
function pantryIndex() {
  if (pantryCountsFor === RECIPES) return pantryCounts;
  pantryCounts = {}; pantryCountsFor = RECIPES;
  for (const r of RECIPES) for (const i of r.ing || []) {
    const s = shopNameOf(i);
    (pantryCounts[s.key] = pantryCounts[s.key] || { n: 0, name: s.name, raw: i.k || String(i.n || "").toLowerCase() }).n++;
  }
  return pantryCounts;
}

// Frisch und getrocknet sind bei Kräutern zwei verschiedene Posten, deshalb hier beide klar benennen
function pantryLabel(key) {
  const e = SHOP_BY_KEY[key];
  if (e) return e.mode === "h" ? e.name + " (frisch)" : e.name;
  // Nicht im Wörterbuch: Schreibweise aus den Rezepten statt des Schlüssels ("~camembert")
  const x = key[0] === "~" && pantryIndex()[key];
  return x ? x.name : shopLabel(key);
}

let pantryNames = null; // [{ key, words: [Schreibweisen, normalisiert] }]
function pantryTerms() {
  if (pantryNames) return pantryNames;
  const by = {};
  for (const e of Object.values(SHOP_BY_KEY)) if (!WATER.test(e.name)) by[e.key] = { key: e.key, words: [shopNorm(e.name), shopNorm(e.one)], syn: [], basic: e.basic };
  for (const [phrase, e] of SHOP_PHRASES) if (by[e.key]) by[e.key].syn.push(phrase);
  for (const e of Object.values(SHOP_BY_KEY)) {
    if (e.mode !== "h" || !by[e.key]) continue;
    const d = driedHerb(e.name);
    if (!pantryIndex()[d.key]) continue; // "Kresse, getrocknet" kommt nirgends vor
    by[d.key] = { key: d.key, words: by[e.key].words.concat(shopNorm(d.name)), syn: by[e.key].syn, basic: true };
  }
  return (pantryNames = Object.values(by));
}

// Tippfehler: Abstand zweier Wörter (Buchstabe fehlt, zu viel, vertauscht)
function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

// "oel", "gewuerz" -> wie "öl", "gewürz" (shopNorm macht aus ö ein o)
function umlauts(q) { return q.replace(/([aou])e/g, "$1"); }

// Passende Zutaten zu einem getippten Text: beste Treffer, dann typische Vorratszutaten, dann die häufigsten
function pantrySuggest(text) {
  const q = shopNorm(text);
  if (!q) return [];
  const count = pantryIndex(), n = k => (count[k] ? count[k].n : 0);
  const find = w => {
    const st = stems(w).join(" "), hits = [];
    for (const t of pantryTerms()) {
      const score = t.words.includes(w) ? 0
        : t.words.some(x => x.startsWith(w) || x.endsWith(w)) || t.syn.includes(st) ? 1 // "Reis": Reisessig, Basmatireis
        : t.words.some(x => x.includes(" " + w)) ? 2
        : w.length > 2 && t.words.some(x => x.includes(w)) ? 3
        : w.length > 3 && t.syn.some(x => x.startsWith(st)) ? 4 : -1;
      if (score >= 0) hits.push({ key: t.key, basic: t.basic, score });
    }
    return hits;
  };
  let hits = find(q);
  if (!hits.length && umlauts(q) !== q) hits = find(umlauts(q));
  if (!hits.length && q.length > 3) {
    const max = q.length > 7 ? 2 : 1;
    for (const t of pantryTerms()) {
      const d = Math.min(...t.words.map(x => Math.abs(x.length - q.length) > max ? 99 : editDistance(q, x)));
      if (d <= max) hits.push({ key: t.key, basic: t.basic, score: d });
    }
  }
  return hits.sort((a, b) => a.score - b.score || b.basic - a.basic || n(b.key) - n(a.key)).slice(0, PANTRY_MAX_HITS).map(h => h.key);
}

/* Getippten Namen in einen Schlüssel der Einkaufsliste übersetzen.
   null = unbekannt, "?" = Kraut ohne Angabe, ob frisch oder getrocknet. */
function pantryResolve(text) {
  for (const t of [text, umlauts(text)]) {
    const s = shopEntry(t);
    if (s.e) return s.e.mode === "h" && !HERB_FRESH.test(t) ? "?" : s.key;
    if (s.key.length > 1 && pantryIndex()[s.key]) return s.key; // nicht im Wörterbuch, steht aber so in Rezepten
  }
  return null;
}

// "Salz, Pfeffer und Reis" -> einzelne Namen; "Thymian, getrocknet" bleibt zusammen
function pantrySplit(text) {
  const out = [];
  for (const p of text.split(/[;\n]|,(?!\s*(?:getrocknet|frisch)\b)/i).map(s => s.trim()).filter(Boolean)) {
    const parts = p.split(/\s+(?:und|&)\s+/i);
    if (parts.length > 1 && !shopEntry(p).e && parts.every(x => pantryResolve(x))) out.push(...parts); else out.push(p);
  }
  return out;
}

function pantryAdd(key) { if (!state.pantry.always.includes(key)) state.pantry.always.push(key); }

function bindPantryInput() {
  const input = $("#pantry-add"), hits = $("#pantry-hits"), msg = $("#pantry-msg");
  let shownKeys = [];
  const draw = keys => {
    shownKeys = keys;
    hits.innerHTML = keys.map(k => {
      const on = state.pantry.always.includes(k);
      return `<button type="button" class="secondary small${on ? " on" : ""}" data-pantry="${esc(k)}" aria-pressed="${on}">${on ? "✓ " : "+ "}${esc(pantryLabel(k))}</button>`;
    }).join("");
  };
  const changed = () => { save(); renderSettings(); };
  const suggestAll = names => Array.from(new Set([].concat(...names.map(pantrySuggest)))).slice(0, PANTRY_MAX_HITS);

  input.addEventListener("input", () => {
    msg.textContent = "";
    const last = input.value.split(/[;,]/).pop();
    draw(pantrySuggest(last));
  });
  $("#pantry-form").addEventListener("submit", e => {
    e.preventDefault();
    const added = [], had = [], herbs = [], unknown = [], names = pantrySplit(input.value);
    if (!names.length) return;
    for (const name of names) {
      const key = pantryResolve(name);
      if (key === "?") herbs.push(name);
      else if (!key) unknown.push(name);
      else if (state.pantry.always.includes(key)) had.push(pantryLabel(key));
      else { pantryAdd(key); added.push(pantryLabel(key)); }
    }
    if (added.length) changed();
    const open = herbs.concat(unknown);
    const keys = suggestAll(open.length ? open : names.length === 1 ? names : []);
    const text = [];
    if (added.length) text.push(`Eingetragen: ${added.join(", ")}.`);
    if (had.length) text.push(`Schon im Vorrat: ${had.join(", ")}.`);
    if (herbs.length) text.push(`${herbs.join(", ")}: frisch oder getrocknet? Bitte antippen.`);
    if (unknown.length) text.push(`Nicht gefunden: ${unknown.join(", ")}.${keys.length && !herbs.length ? " Meintest du eins davon?" : " Prüf die Schreibweise oder versuch einen allgemeineren Namen."}`);
    if (!open.length && keys.some(k => !state.pantry.always.includes(k))) text.push("Hast du davon auch etwas immer da?");
    msg.textContent = text.join(" ");
    input.value = open.join(", ");
    draw(keys);
  });
  hits.addEventListener("mousedown", e => e.preventDefault()); // Tastatur am Handy offen lassen
  hits.addEventListener("click", e => {
    const b = e.target.closest("[data-pantry]"); if (!b) return;
    const k = b.dataset.pantry;
    const on = !state.pantry.always.includes(k);
    if (on) pantryAdd(k); else state.pantry.always = state.pantry.always.filter(x => x !== k);
    changed(); msg.textContent = ""; draw(shownKeys);
    if (!on) return;
    // Der getippte Name, zu dem der Vorschlag gehört, ist erledigt. Andere bleiben im Feld stehen.
    const names = pantrySplit(input.value);
    const at = names.map(x => pantrySuggest(x).includes(k)).lastIndexOf(true);
    if (at >= 0) names.splice(at, 1);
    input.value = names.join(", ") + (names.length ? ", " : "");
  });
  $("#always-list").addEventListener("click", () => draw(shownKeys)); // Häkchen nach dem Löschen auffrischen
}
