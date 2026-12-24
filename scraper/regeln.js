/* Qualitätsregeln für Rezepte aus dem Netz. pruefen.js wendet sie nach jedem Sammellauf auf ALLE Rezepte an.
   Was sich sicher reparieren lässt, wird repariert (fixText, fixSteps, fixTitle). Was danach noch unplausibel
   ist, kommt nicht in die App (rejectReason). Neue Regeln hier ergänzen und in test.js einen Fall dazuschreiben. */
"use strict";

const ENTITIES = { amp: "&", quot: "\"", apos: "'", lt: "<", gt: ">", nbsp: " ", deg: "°", frac12: "½", frac14: "¼", frac34: "¾", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", eacute: "é", egrave: "è", ntilde: "ñ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", times: "×" };
// HTML-Reste und falsch gelesene Umlaute aus einem Text entfernen. unbreak kommt aus zutaten.js.
function fixText(t, unbreak) {
  if (typeof t !== "string") return t;
  let s = unbreak(t);
  for (let n = 0; n < 2 && /&[#\w]+;/.test(s); n++) {
    s = s.replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (m, d) => String.fromCodePoint(parseInt(d, 16)))
      .replace(/&(\w+);/g, (m, e) => ENTITIES[e] || m);
  }
  return s.replace(/<\/?(p|br|b|i|strong|em|span|div|a|ul|ol|li|h\d|img)\b[^>]*>/gi, " ").replace(/[ \t\u00a0]+/g, " ").trim();
}

// Interne Kürzel mancher Quellen: "[Quick] …", "WEEK 32 BLACK BEANS Pork and …", "… -WK8", "… (D2V)"
function fixTitle(t) {
  const s = t.replace(/^(\s*\[(?!test)[^\]]*\])+\s*/i, "").replace(/^WEEK \d+ (?:[A-Z]{2,} )+(?=[A-Z][a-z])/, "").replace(/\s*-?\s*\bWK ?\d+$/i, "").replace(/\s*\(D2V\)$/, "").trim();
  return s.length > 4 ? s : t;
}

/* Zubereitung: Ein-Wort-Schritte ("Mix", "Add" – Überschriften aus den Seitendaten) und doppelte Schritte weg,
   ein einziger langer Textblock wird in lesbare Schritte geteilt. */
function fixSteps(steps) {
  let list = (steps || []).map(s => String(s).trim()).filter(Boolean);
  if (list.length > 1) {
    list = list.filter((s, n) => {
      const next = list[n + 1];
      if (/^[a-zäöüß-]+\.?$/i.test(s)) return false;
      if (!/[a-zäöü\u3000-\u9fff]/i.test(s)) return false; // "1.", "–"
      return !(next && (next === s || (s.length > 12 && next.startsWith(s.replace(/[.…:]+$/, "")))));
    });
  }
  if (list.length === 1 && list[0].length > 400) {
    const parts = list[0].split(/(?<=[a-zäöüß)]{2}[.!])\s+(?=[A-ZÄÖÜ])/);
    if (parts.length > 2) {
      list = [];
      for (const p of parts) {
        const last = list[list.length - 1];
        if (last && last.length + p.length < 220) list[list.length - 1] = last + " " + p; else list.push(p);
      }
    }
  }
  return list;
}

const INTERNAL = /\[test\]|\bVE-? ?TEST\b|\bTBC\b|\bREADY TO HEAT\b|^#\d|\b(kit|recipe) bundle\b|\bcollaborative BYO\b|\bCompliant\b|^Most Loved Recipe:?$/i;
// Grundrezepte und Zutaten, keine Mahlzeit
const BASE_TITLE = /^(?!.*\b(with|in|mit|and|und|from|vom?)\b.*\b(broth|stock|marinade|stuffing|brühe|fond)).*\b(broth|stock|dashi|brine|jerky|rillettes|marinade|seasoning|spice mix|sauce base|stuffing|brühe|fond|gewürzmischung)( recipe| rezept)?\s*(\(.*|[–—|:-]\s.*|from drippings|[^\x00-\x7fäöüÄÖÜß].*)?$|\brillettes\b|^(linsen|reis|kartoffeln|bohnen|eier|quinoa) kochen$/i;
const GRAVY = /^(?!.*(\b(with|and|in|plus|mit|und)\b|[&+])).*\bgravy\b/i;
const BASE_CAT = /^(condiments?|ingredients?)$/i;

/* Grund, aus dem ein Rezept nicht in die App soll, oder null. Läuft NACH den Reparaturen und checkProtein.
   h: { grams(i) -> Gramm einer Zutatenzeile, price(r) -> { perServing, incomplete } } */
function rejectReason(r, h) {
  if (!r.title || !r.url || !(r.kcal > 0) || !(r.p > 0) || !(r.servings > 0)) return "Angaben fehlen";
  if (INTERNAL.test(r.title)) return "kein echtes Rezept (interner Titel)";
  if (BASE_TITLE.test(r.title) || GRAVY.test(r.title) || BASE_CAT.test(r.cat || "")) return "kein Hauptgericht";
  if (!(r.ing || []).length) return "keine Zutaten";
  if (!(r.steps || []).length) return "keine Zubereitung";
  if (r.p * 4 > r.kcal * 1.1) return "Nährwerte widersprüchlich";
  if (r.c != null && r.f != null) {
    // 1 g Eiweiß/Kohlenhydrate = 4 kcal, 1 g Fett = 9 kcal. Ballaststoffe und Rundung erklären bis ca. 35 %.
    const q = (4 * r.p + 4 * r.c + 9 * r.f) / r.kcal;
    if (q < 0.6 || q > 1.4) return "Nährwerte widersprüchlich";
  }
  let sum = 0;
  for (const i of r.ing) {
    if (i.q == null) continue;
    if (!isFinite(i.q) || i.q < 0) return "Menge unlesbar";
    if (/\b(water|wasser|broth|stock|brühe|ice)\b/i.test(i.n || "")) continue;
    const g = h.grams(i) / r.servings;
    if (g > 1500) return "Menge unplausibel";
    sum += g;
  }
  if (sum > 2500) return "Menge unplausibel";
  const c = h.price(r);
  if (!c.incomplete && c.perServing > 30) return "Preis unplausibel";
  return null;
}

const titleKey = r => r.src + "|" + r.title.toLowerCase().replace(/[^a-z0-9äöüß]/g, "");
/* Doppelte: gleiche Quelle, gleicher Titel und weitgehend gleiche Zutaten (Marley Spoon und HelloFresh
   legen dasselbe Gericht mehrmals an, BBC Good Food unter /us/ noch einmal).
   keys(r) -> Menge der Einkaufsnamen, bad(r) -> true, wenn Mengen fehlen. Gibt Map id -> behaltene id zurück. */
function findDuplicates(list, keys, bad) {
  const groups = new Map(), drop = new Map();
  for (const r of list) { const k = titleKey(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    // Vollständige zuerst, dann die ältesten: so bleibt bei jedem Lauf dasselbe Rezept stehen
    g.sort((a, b) => bad(a) - bad(b) || (a.added < b.added ? -1 : a.added > b.added ? 1 : 0) || (a.id < b.id ? -1 : 1));
    const kept = [];
    for (const r of g) {
      const a = keys(r);
      const twin = kept.find(k => { const b = keys(k); const both = [...a].filter(x => b.has(x)).length; return both / (a.size + b.size - both) >= 0.6; });
      if (twin) drop.set(r.id, twin.id); else kept.push(r);
    }
  }
  return drop;
}

module.exports = { fixText, fixTitle, fixSteps, rejectReason, findDuplicates };
