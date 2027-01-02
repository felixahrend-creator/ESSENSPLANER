/* Eigene Auswahl statt der Standardliste von Android bzw. des Browsers.
   - Jedes <select> öffnet beim Antippen ein Blatt im Stil der App. Das <select> bleibt die Quelle der Wahrheit
     und meldet wie gewohnt "input" und "change".
   - Die Küche wird über Fotos gewählt (Bilder aus den eigenen Rezepten).
   - <select data-seg> (2 bis 3 Möglichkeiten) wird zu nebeneinanderliegenden Knöpfen ohne Blatt.
   - Reiter über den Rezepten (#tabs): auswählen, Trefferzahl sehen, direkt anwenden. */
"use strict";

// ------------------------------------------------------------------ Fotos je Küche

// Typische Gerichte, damit man die Küche auf den ersten Blick erkennt
const ICONIC = {
  "Asiatisch": /ramen|bibimbap|pad thai|teriyaki|stir[- ]?fry|gebratene nudeln/i,
  "Indisch": /butter chicken|tikka masala|korma|curry/i,
  "Mexikanisch": /tacos?\b|burrito|enchilada/i,
  "Lateinamerika & Karibik": /jerk|empanada|chimichurri|arepa/i,
  "Orientalisch": /falafel|shakshuka|kebab|kofta|köfte/i,
  "Afrikanisch": /jollof|peri|piri/i,
  "Mittelmeer": /paella|gyros|souvlaki|greek|griech/i,
  "Italienisch": /lasagn|spaghetti|pizza/i,
  "Französisch": /ratatouille|quiche|coq au vin|flammkuchen/i,
  "Deutsch": /schnitzel|roulade|gulasch|frikadelle/i,
  "Amerikanisch": /burger|pulled pork|bbq/i,
};
let cuisinePics = null, cuisinePicsFor = null;
// Küche -> bis zu 5 Bildadressen, beste zuerst (die übrigen springen ein, wenn ein Bild nicht lädt)
function picsByCuisine() {
  if (cuisinePicsFor === RECIPES) return cuisinePics;
  const groups = {};
  for (const r of RECIPES) {
    if (!safeUrl(r.img) || state.hidden[r.id]) continue;
    const c = cuisineOf(r);
    const score = (ICONIC[c] && ICONIC[c].test(r.title) ? 100 : 0) + (r.rating || 0) + Math.min(r.ratingCount || 0, 500) / 500;
    (groups[c] = groups[c] || []).push({ url: r.img, score });
  }
  cuisinePics = {};
  for (const c of Object.keys(groups)) cuisinePics[c] = groups[c].sort((a, b) => b.score - a.score).slice(0, 5).map(x => x.url);
  cuisinePicsFor = RECIPES;
  return cuisinePics;
}

function photoHtml(urls) {
  return `<img src="${esc(urls[0] || "")}" data-more="${esc(urls.slice(1).join("\n"))}" alt="" referrerpolicy="no-referrer">`;
}

// ------------------------------------------------------------------ Blatt

const Picker = (function () {
  let box = null, cur = null;

  function build() {
    box = document.createElement("dialog");
    box.id = "picker";
    box.setAttribute("aria-labelledby", "pk-title");
    document.body.appendChild(box);
    box.addEventListener("click", e => {
      if (e.target === box || e.target.closest(".pk-close")) { close(); return; }
      const o = e.target.closest("[data-i]");
      if (o) { pick(cur.options[Number(o.dataset.i)]); return; }
      if (e.target.closest("#pk-go")) { const c = cur; close(); c.onGo(c.value); }
    });
    box.addEventListener("input", e => { if (e.target.id === "pk-q") search(e.target.value); });
    // Escape soll nur dieses Blatt schließen, nicht auch das Rezept darunter
    box.addEventListener("keydown", e => { if (e.key === "Escape") e.stopPropagation(); });
    box.addEventListener("close", closed);
    // Bild lädt nicht: nächstes versuchen, sonst bleibt die Fläche grau. "error" steigt nicht auf, daher capture.
    box.addEventListener("error", e => {
      const img = e.target; if (img.tagName !== "IMG") return;
      const rest = (img.dataset.more || "").split("\n").filter(Boolean);
      if (!rest.length) { img.style.visibility = "hidden"; return; }
      img.dataset.more = rest.slice(1).join("\n"); img.src = rest[0];
    }, true);
  }

  const same = (a, b) => String(a) === String(b);

  function optionHtml(o, i) {
    const on = same(o.v, cur.value);
    const count = o.count != null ? ` <small>${fmt(o.count)}</small>` : "";
    const pic = cur.kind !== "photos" ? "" : o.mosaic
      ? `<span class="pk-pic pk-mosaic">${o.mosaic.map(u => photoHtml(u)).join("")}</span>`
      : `<span class="pk-pic">${photoHtml(o.pics || [])}</span>`;
    return `<button type="button" role="radio" aria-checked="${on}" class="${on ? "on" : ""}" data-i="${i}" ${o.disabled ? "disabled" : ""}>${pic}<span class="pk-name">${esc(o.label)}${count}</span></button>`;
  }

  /* options: [{ v, label, count, pics, mosaic, disabled }], kind: "photos" | "list" | "grid"
     Mit onGo bleibt das Blatt offen, bis unten auf den Knopf getippt wird, sonst schließt es beim Auswählen. */
  function open(cfg) {
    if (!box) build();
    if (box.open) return;
    cur = cfg;
    box.className = "pk-" + cfg.kind;
    box.innerHTML = `<div class="pk-in">
      <div class="pk-head"><h2 id="pk-title">${esc(cfg.title)}</h2><button type="button" class="pk-close" aria-label="Schließen">×</button></div>
      ${cfg.options.length > 15 ? '<input type="search" id="pk-q" placeholder="Suchen" aria-label="Liste durchsuchen">' : ""}
      <div class="pk-opts" role="radiogroup" aria-labelledby="pk-title">${cfg.options.map(optionHtml).join("")}</div>
      ${cfg.onGo ? '<button type="button" id="pk-go"></button>' : ""}</div>`;
    box.showModal();
    document.body.classList.add("picker-open");
    const on = box.querySelector(".on");
    if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: "nearest" }); }
    if (cfg.onGo) updateGo();
    syncModalHistory();
  }

  function search(q) {
    const words = q.trim().toLowerCase();
    box.querySelectorAll("[data-i]").forEach(b => b.classList.toggle("hidden", !cur.options[Number(b.dataset.i)].label.toLowerCase().includes(words)));
  }

  function updateGo() {
    const n = cur.count(cur.value), go = box.querySelector("#pk-go");
    go.textContent = n ? `${fmt(n)} ${n === 1 ? "Rezept" : "Rezepte"} zeigen` : "Kein Rezept passt";
    go.disabled = !n;
  }

  function pick(o) {
    if (!cur.onGo) { const c = cur; close(); c.onPick(o.v); return; }
    cur.value = o.v;
    box.querySelectorAll("[data-i]").forEach(b => {
      const on = cur.options[Number(b.dataset.i)] === o;
      b.classList.toggle("on", on); b.setAttribute("aria-checked", on);
    });
    updateGo();
  }

  function isOpen() { return !!(box && box.open); }
  function close() { if (isOpen()) { box.close(); closed(); } }
  function closed() { // auch nach Escape oder Zurück-Taste
    if (!document.body.classList.contains("picker-open")) return;
    document.body.classList.remove("picker-open");
    syncModalHistory();
  }

  return { open, close, isOpen };
})();

// ------------------------------------------------------------------ <select> abfangen

function selectTitle(sel) {
  if (sel.dataset.title) return sel.dataset.title;
  const label = sel.closest("label");
  const own = label && Array.from(label.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent.trim()).filter(Boolean)[0];
  return own || "Auswählen";
}

// "Indisch (504)" -> Name und Anzahl getrennt
function selectOptions(sel) {
  return Array.from(sel.options).map(o => {
    const m = /^(.*) \((\d+)\)$/.exec(o.textContent);
    return { v: o.value, label: m ? m[1] : o.textContent, count: m ? Number(m[2]) : null, disabled: o.disabled };
  });
}

function withPhotos(options) {
  const pics = picsByCuisine();
  const all = options.filter(o => o.v !== "all" && pics[o.v]).map(o => pics[o.v]);
  return options.map(o => Object.assign(o, o.v === "all" ? { mosaic: all.slice(0, 4) } : { pics: pics[o.v] || [] }));
}

function openSelect(sel) {
  const cui = sel.dataset.filter === "cui";
  const options = selectOptions(sel);
  Picker.open({
    title: selectTitle(sel), value: sel.value, kind: cui ? "photos" : "list",
    options: cui ? withPhotos(options) : options,
    onPick: v => {
      if (sel.value !== v) {
        sel.value = v;
        sel.dispatchEvent(new Event("input", { bubbles: true }));
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (sel.isConnected) sel.focus({ preventScroll: true });
    },
  });
}

// ------------------------------------------------------------------ Knopfreihe für kurze Auswahl

function syncSegments() {
  $all("select[data-seg]").forEach(sel => {
    let seg = sel.nextElementSibling;
    if (!seg || !seg.classList.contains("seg")) {
      sel.hidden = true;
      seg = document.createElement("div");
      seg.className = "seg";
      seg.innerHTML = Array.from(sel.options).map(o => `<button type="button" data-v="${esc(o.value)}">${esc(o.textContent)}</button>`).join("");
      seg.addEventListener("click", e => {
        const b = e.target.closest("[data-v]"); if (!b) return;
        sel.value = b.dataset.v;
        sel.dispatchEvent(new Event("input", { bubbles: true }));
      });
      sel.after(seg);
    }
    seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === sel.value));
  });
}

// ------------------------------------------------------------------ Reiter über den Rezepten

const TABS = {
  cui: { name: "Küche", title: "Worauf hast du Lust?", off: "all", kind: "photos", word: v => v },
  minP: { name: "Eiweiß", title: "Wie viel Eiweiß pro Mahlzeit?", off: 0, steps: [30, 40, 50, 60, 70, 80, 100], word: v => `ab ${fmt(v)} g` },
  maxTime: { name: "Zeit", title: "Wie lange darf es dauern?", off: 0, steps: [15, 20, 30, 45, 60, 90], word: v => `bis ${fmt(v)} Min` },
  maxPrice: { name: "Preis", title: "Was darf eine Mahlzeit kosten?", off: 0, steps: [2, 3, 4, 5, 6, 8, 10], word: v => `bis ${fmt(v, 2)} €` },
  sort: { name: "Sortierung", title: "Was soll oben stehen?", kind: "list" },
};

function renderTabs() {
  $("#tabs").innerHTML = Object.keys(TABS).map(k => {
    const t = TABS[k], v = state.filters[k], on = k !== "sort" && v !== t.off;
    return `<button type="button" data-tabfilter="${k}" class="${on ? "on" : ""}" aria-haspopup="dialog"${on ? ` aria-label="${t.name}: ${esc(t.word(v))}"` : ""}>${on ? esc(t.word(v)) : t.name}</button>`;
  }).join("");
}

function openTab(k) {
  const t = TABS[k];
  const now = Object.assign({}, draft || state.filters);
  let options;
  if (t.steps) {
    // am Regler eingestellte Zwischenwerte mit anbieten
    const steps = t.steps.concat(now[k] && !t.steps.includes(now[k]) ? [now[k]] : []).sort((a, b) => a - b);
    options = [{ v: 0, label: "egal" }].concat(steps.map(v => ({ v, label: t.word(v) })));
  } else {
    options = selectOptions($(`[data-filter="${k}"]`));
    if (k === "cui") options = withPhotos(options);
  }
  const terms = leftTerms();
  Picker.open({
    title: t.title, value: now[k], kind: t.kind || "grid", options,
    count: v => withLeft(fitting(null, Object.assign({}, now, { [k]: v })), terms).length,
    onGo: v => { setDraft(Object.assign({}, now, { [k]: v })); showFilters(); applyFilters(); },
  });
}

(function bindPicker() {
  const target = e => { const s = e.target.closest && e.target.closest("select"); return s && !s.multiple && !s.disabled ? s : null; };
  // Das Öffnen der Standardliste hängt am mousedown (auf dem Handy erzeugt ihn der Browser beim Antippen)
  document.addEventListener("mousedown", e => { if (e.button === 0 && target(e)) e.preventDefault(); });
  document.addEventListener("click", e => {
    const s = target(e); if (s) { e.preventDefault(); openSelect(s); return; }
    const t = e.target.closest("[data-tabfilter]"); if (t) openTab(t.dataset.tabfilter);
  });
  document.addEventListener("keydown", e => {
    if (!target(e) || !["Enter", " ", "ArrowDown", "ArrowUp", "F4"].includes(e.key)) return;
    e.preventDefault(); openSelect(target(e));
  });
})();
