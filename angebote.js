/* Wochenangebote der Supermärkte über Marktguru (Prospekt-Portal).
   Die App fragt die Angebote direkt im Browser ab, für die Postleitzahl und die Märkte aus den Einstellungen
   (state.offers). Die Zugangsschlüssel stehen öffentlich auf marktguru.de; der Workflow
   .github/workflows/angebote.yml holt sie jede Woche nach data/marktguru.json, weil der Browser
   marktguru.de selbst nicht lesen darf (CORS), die Schnittstelle api.marktguru.de dagegen schon.
   Angebote werden pro Gerät zwischengespeichert (nicht im Export/Sync) und höchstens alle 12 Stunden neu geholt.
   Ein Angebot zählt nur, wenn sein Produktname über das Wörterbuch (zutaten.js) eindeutig einer Zutat
   zugeordnet werden kann und der Preis zur Preistabelle passt. Dann ersetzt es dort die Schätzung
   (eigene Preise gehen weiter vor). */
"use strict";

const MG_API = "https://api.marktguru.de/api/v1/offers/search";
const OFFER_STORE = "essensplaner.angebote";
const OFFER_MAX_AGE = 12 * 3600 * 1000;
// Bekannte Händler mit ihrer Marktguru-Nummer. Weitere kommen dazu, sobald sie für die PLZ auftauchen.
const MG_KNOWN = [["REWE", 126802], ["PENNY", 126765], ["Lidl", 126679], ["ALDI SÜD", 127153], ["ALDI NORD", 127139],
  ["Kaufland", 126654], ["Netto Marken-Discount", 126735], ["nahkauf", 137320]];
// Suchbegriffe: die Schnittstelle braucht einen Begriff, „alle Angebote“ gibt es nicht.
// Lieber kurz und allgemein („Hähnchen“ findet auch „Hähnchen-Brustfilet“, „Hähnchenbrust“ nicht).
const MG_TERMS = ["Hähnchen", "Pute", "Hackfleisch", "Rind", "Schwein", "Lachs", "Fisch", "Thunfisch", "Garnelen", "Eier",
  "Quark", "Skyr", "Joghurt", "Hüttenkäse", "Käse", "Mozzarella", "Feta", "Milch", "Sahne", "Butter", "Tofu",
  "Reis", "Nudeln", "Spaghetti", "Kartoffeln", "Süßkartoffeln", "Linsen", "Bohnen", "Kichererbsen", "Tomaten", "Paprika",
  "Zwiebeln", "Brokkoli", "Zucchini", "Champignons", "Spinat", "Möhren", "Gurke", "Avocado", "Blumenkohl", "Haferflocken",
  "Wraps", "Kokosmilch", "Mais", "Lauch", "Knoblauch", "Hähnchenschenkel"];

// Werbe- und Beiwörter in Produktnamen, die für die Zuordnung zur Zutat nichts sagen
const OFFER_STOP = /(^|\s)(bio|frisch(e|es|er)?|leicht(er|e|es)?|genuss|pur|xxl|xl|high|protein|rotschalig(e)?|freiland|bodenhaltung|gemischt(es)?|mariniert(e)?|spezialitäten|classic|klassik(er)?|beste|wahl|ja!?|rewe|penny|gut|günstig|deutsche[rs]?|natur|original|premium|feine?|zart(e)?|saftig(e)?|regional|tiefgefroren|tk|sb|qualität|kl\.?|klasse|vom|von|der|die|das|und|je|aus|deutschland|hkl|haltungsform)(?=\s|$)/gi;

let OFFERS = loadOfferCache(); // { zip, markets, fetched, items: [...], retailers: [[Name, id], …] }
let offerBest = null;          // Zutaten-Schlüssel -> günstigstes gültiges Angebot
let offerBusy = false;
let offerError = "";

function loadOfferCache() {
  try { return JSON.parse(localStorage.getItem(OFFER_STORE)) || null; } catch (e) { return null; }
}
function saveOfferCache() {
  try { localStorage.setItem(OFFER_STORE, JSON.stringify(OFFERS)); } catch (e) { /* voll: dann eben ohne Zwischenspeicher */ }
}

// Fertigprodukte und Snacks, die zwar wie eine Zutat heißen, aber keine sind („Mozzarella-Sticks“)
const OFFER_REJECT = /sticks|snack|nuggets|patties|burger|riegel|drink|pudding|dessert|aufstrich|chips|croissant|pizza|fertig|salat\b|rolle|polpa|kaviar|caviar|suppenfleisch/i;

// Produktname -> Zutaten-Schlüssel aus dem Wörterbuch, oder null
function offerKey(name) {
  if (OFFER_REJECT.test(name || "")) return null;
  let n = String(name || "").split(/\s+(?:in|mit|oder|&)\s+|[,(/]/i)[0];
  n = n.replace(OFFER_STOP, " ").replace(OFFER_STOP, " ").replace(/\s+-|-\s+/g, " ").replace(/\s+/g, " ").trim();
  if (!n) return null;
  const words = n.split(" ");
  for (const t of [n, n.replace(/-/g, ""), n.replace(/-/g, " "), words.join("")]) {
    const e = shopEntry(t); if (e && e.e) return e.key;
  }
  // Zuletzt nur das letzte Wort („Rotschalige Kartoffeln“ -> Kartoffeln), aber nicht, wenn davor
  // eine andere Zutat steht („Milch-Quark“, „Milch Reis“ sind etwas anderes)
  const parts = words.join("-").split("-");
  const last = parts.pop();
  if (parts.some(p => { const e = shopEntry(p); return e && e.e; })) return null;
  const e = shopEntry(last);
  return e && e.e ? e.key : null;
}

function offerMarketIds() { return (state.offers.markets || []).map(Number); }
function offerRetailers() {
  const seen = new Map(MG_KNOWN);
  ((OFFERS && OFFERS.retailers) || []).forEach(([n, id]) => seen.set(n, id));
  return Array.from(seen.entries());
}
function offersActive() { return !!(state.offers.on && /^\d{5}$/.test(state.offers.zip || "") && offerMarketIds().length); }
function offerDay(s) { return String(s || "").slice(0, 10); }

// Günstigstes gültiges Angebot pro Zutat (nur gewählte Märkte, noch nicht abgelaufen)
function buildOfferIndex() {
  offerBest = new Map();
  if (!offersActive() || !OFFERS || OFFERS.zip !== state.offers.zip) return;
  const ids = new Set(offerMarketIds());
  const now = Date.now();
  for (const o of OFFERS.items || []) {
    if (!o.key || !ids.has(o.mid) || !(o.per > 0)) continue;
    if (o.to && Date.parse(o.to) < now) continue;
    const cur = offerBest.get(o.key + "|" + o.unit);
    if (!cur || o.per < cur.per) offerBest.set(o.key + "|" + o.unit, o);
  }
}

/* Angebotspreis für eine Zutat, im Format der eigenen Preise ({ e, per }) plus dem Angebot selbst.
   rule = Eintrag der Preistabelle. Passt der Preis gar nicht zur Tabelle (z.B. Dessert-Quark statt Magerquark),
   wird das Angebot nicht genommen. */
function offerPrice(skey, rule) {
  if (!skey || !offerBest) return null;
  if (offerBest.size === 0) return null;
  const kg = offerBest.get(skey + "|kg"), st = offerBest.get(skey + "|Stk");
  if (kg) {
    const ref = rule && (rule.kg || (rule.stk && rule.st ? rule.stk / rule.st * 1000 : null));
    if (!ref || (kg.per >= ref * 0.3 && kg.per <= ref * 1.3)) return { e: kg.per, per: "kg", o: kg };
  }
  if (st) {
    const ref = rule && (rule.stk || (rule.kg && rule.st ? rule.kg * rule.st / 1000 : null));
    if (!ref || (st.per >= ref * 0.3 && st.per <= ref * 1.3)) return { e: st.per, per: "Stk", o: st };
  }
  return null;
}

function fmtOfferEnd(o) {
  if (!o.to) return "";
  const d = new Date(o.to);
  return "bis " + DAYS[(d.getDay() + 6) % 7] + " " + d.getDate() + "." + (d.getMonth() + 1) + ".";
}
function offerLabel(o) {
  return `${o.name} bei ${o.market}: ${fmtEur(o.price)}${o.unit === "kg" ? ` (${fmtEur(o.per)}/kg)` : ""} ${fmtOfferEnd(o)}`.trim();
}

async function mgKeys() {
  const res = await fetch("data/marktguru.json", { cache: "no-cache" });
  if (!res.ok) throw new Error("Zugangsdaten fehlen (data/marktguru.json)");
  const k = await res.json();
  if (!k.apiKey || !k.clientKey) throw new Error("Zugangsdaten unvollständig");
  return k;
}

async function mgSearch(keys, q, zip, retailers) {
  const p = new URLSearchParams({ as: "web", q, zipCode: zip, limit: "300" });
  if (retailers) p.set("retailers", retailers);
  const res = await fetch(MG_API + "?" + p, { headers: { "x-apikey": keys.apiKey, "x-clientkey": keys.clientKey } });
  if (!res.ok) throw new Error("Marktguru antwortet mit " + res.status);
  return res.json();
}

function offerItem(o) {
  const a = (o.advertisers || [])[0] || {};
  const mid = Number(String(a.id || "").replace(/\D/g, ""));
  const unit = (o.unit && o.unit.shortName) || "";
  // Grundpreis: pro kg bzw. Liter (zählt wie kg) oder pro Stück
  const u = /^(kg|l)$/i.test(unit) ? "kg" : /^st/i.test(unit) ? "Stk" : "";
  const name = (o.product && o.product.name) || "";
  return {
    id: o.id, mid, market: a.name || "", name, desc: String(o.description || "").slice(0, 120),
    price: o.price, per: u ? o.referencePrice : null, unit: u,
    from: o.validityDates && o.validityDates[0] ? o.validityDates[0].from : "",
    to: o.validityDates && o.validityDates[0] ? o.validityDates[o.validityDates.length - 1].to : "",
    key: offerKey(name),
  };
}

/* Angebote holen, wenn nötig (andere PLZ/Märkte oder älter als 12 Stunden). force = trotzdem neu holen. */
async function fetchOffers(force) {
  if (!offersActive() || offerBusy) { buildOfferIndex(); return; }
  const zip = state.offers.zip, markets = offerMarketIds().slice().sort((a, b) => a - b);
  const fresh = OFFERS && OFFERS.zip === zip && String(OFFERS.markets) === String(markets) && Date.now() - OFFERS.fetched < OFFER_MAX_AGE;
  if (fresh && !force) { buildOfferIndex(); return; }
  offerBusy = true; offerError = ""; renderOfferStatus();
  try {
    const keys = await mgKeys();
    const items = new Map();
    const retailers = new Map();
    const add = d => (d.results || []).forEach(o => {
      const it = offerItem(o);
      if (it.mid) retailers.set(it.market, it.mid); // Händler aus den Treffern: nur solche mit Lebensmittel-Angeboten
      if (markets.includes(it.mid)) items.set(it.id, it);
    });
    // Erste Suche ohne Händlerfilter: zeigt, welche Händler es für diese PLZ gibt
    add(await mgSearch(keys, MG_TERMS[0], zip, ""));
    const rest = Array.from(new Set(MG_TERMS.slice(1)));
    let i = 0;
    const worker = async () => { while (i < rest.length) { const q = rest[i++]; try { add(await mgSearch(keys, q, zip, markets.join(","))); } catch (e) { /* einzelne Suche egal */ } } };
    await Promise.all([worker(), worker(), worker(), worker()]);
    OFFERS = { zip, markets, fetched: Date.now(), items: Array.from(items.values()), retailers: Array.from(retailers.entries()) };
    saveOfferCache();
  } catch (e) {
    offerError = String(e.message || e);
  }
  offerBusy = false;
  buildOfferIndex();
  clearPriceCache();
  renderOfferSettings();
  if (typeof refreshAll === "function" && RECIPES.length) refreshAll();
}

// ------------------------------------------------------------------ Einstellungen

function renderOfferStatus() {
  const el = document.getElementById("offer-status"); if (!el) return;
  if (!state.offers.on) { el.textContent = "Aus. Die App rechnet nur mit der Preistabelle."; return; }
  if (!/^\d{5}$/.test(state.offers.zip || "")) { el.textContent = "Bitte eine fünfstellige Postleitzahl eintragen."; return; }
  if (!offerMarketIds().length) { el.textContent = "Bitte mindestens einen Markt auswählen."; return; }
  if (offerBusy) { el.textContent = "Angebote werden geladen …"; return; }
  if (offerError) { el.textContent = "Angebote konnten nicht geladen werden: " + offerError + ". Die App rechnet mit der Preistabelle."; return; }
  if (!OFFERS || OFFERS.zip !== state.offers.zip) { el.textContent = ""; return; }
  const used = offerBest ? offerBest.size : 0;
  const when = new Date(OFFERS.fetched);
  el.textContent = `${OFFERS.items.length} Angebote geladen, ${used} davon passen zu Zutaten. Stand ${when.toLocaleDateString("de-DE")} ${when.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}.`;
}

function renderOfferSettings() {
  const box = document.getElementById("offer-markets"); if (!box) return;
  document.getElementById("offer-on").checked = !!state.offers.on;
  const zipEl = document.getElementById("offer-zip");
  if (document.activeElement !== zipEl) zipEl.value = state.offers.zip || "";
  const ids = new Set(offerMarketIds());
  box.innerHTML = offerRetailers().map(([n, id]) =>
    `<label class="row"><input type="checkbox" data-market="${esc(id)}" ${ids.has(Number(id)) ? "checked" : ""}> <span>${esc(n)}</span></label>`).join("");
  renderOfferStatus();
}

function bindOfferSettings() {
  const changed = () => { save(); buildOfferIndex(); clearPriceCache(); renderOfferSettings(); refreshAll(); fetchOffers(); };
  document.getElementById("offer-on").addEventListener("change", e => { state.offers.on = e.target.checked; changed(); });
  document.getElementById("offer-zip").addEventListener("change", e => { state.offers.zip = e.target.value.trim(); changed(); });
  document.getElementById("offer-markets").addEventListener("change", e => {
    const id = e.target.dataset.market; if (id == null) return;
    const set = new Set(offerMarketIds());
    if (e.target.checked) set.add(Number(id)); else set.delete(Number(id));
    state.offers.markets = Array.from(set);
    changed();
  });
  document.getElementById("offer-refresh").addEventListener("click", () => fetchOffers(true));
}
