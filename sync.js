/* Automatische Sicherung in einem privaten GitHub-Gist.
   Jedes Gerät bekommt einmal ein Token (nur Recht "gist"), danach wird nach
   jeder Änderung hochgeladen und beim Öffnen der App der neueste Stand geholt.
   Token und Sync-Infos liegen getrennt vom Zustand und landen nie im Export. */
"use strict";

const Sync = (function () {
  const KEY = "essensplaner.sync";
  const FILE = "essensplaner-daten.json";
  const API = "https://api.github.com";
  const PUSH_DELAY = 4000;
  const TOKEN_URL = "https://github.com/settings/tokens/new?scopes=gist&description=Essensplaner";

  // cfg: token, gistId, remoteAt (savedAt des zuletzt gesehenen Online-Stands),
  //      dirty (lokale Änderung noch nicht hochgeladen), changedAt, lastOk
  let cfg = readCfg();
  let timer = null;
  let busy = false;
  let applying = false;
  let status = "";
  let ready = false; // Änderungen beim App-Start (vor dem ersten Abgleich) nicht als eigene zählen

  function readCfg() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function writeCfg() { localStorage.setItem(KEY, JSON.stringify(cfg)); }
  function active() { return !!(cfg.token && cfg.gistId); }

  async function gh(path, opts) {
    opts = opts || {};
    const res = await fetch(API + path, {
      method: opts.method || "GET",
      cache: "no-store",
      headers: Object.assign({
        "Accept": "application/vnd.github+json",
        "Authorization": "Bearer " + (opts.token || cfg.token),
      }, opts.body ? { "Content-Type": "application/json" } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    if (res.status === 401) throw new Error("token");
    if (res.status === 404) throw new Error("notfound");
    if (!res.ok) throw new Error("http " + res.status);
    return res.status === 204 ? null : res.json();
  }

  function payload() {
    const savedAt = cfg.changedAt || new Date().toISOString();
    return { app: "essensplaner", version: 1, savedAt: savedAt, data: state };
  }

  async function readRemote(gist) {
    const f = gist && gist.files && gist.files[FILE];
    if (!f) return null;
    let txt = f.content;
    if (f.truncated && f.raw_url) txt = await (await fetch(f.raw_url, { cache: "no-store" })).text();
    try {
      const obj = JSON.parse(txt);
      return obj && obj.app === "essensplaner" && obj.data ? obj : null;
    } catch (e) { return null; }
  }

  function applyRemote(obj) {
    applying = true;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(obj.data));
      state = load();
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      cfg.remoteAt = obj.savedAt; cfg.dirty = false; cfg.changedAt = obj.savedAt; writeCfg();
      refreshAll();
      const active = document.querySelector(".tab.active");
      if (active && active.id === "tab-einstellungen") renderSettings();
      if (active && active.id === "tab-einkauf") renderShopping();
    } finally { applying = false; }
  }

  async function upload() {
    const p = payload();
    await gh("/gists/" + cfg.gistId, { method: "PATCH", body: { files: { [FILE]: { content: JSON.stringify(p) } } } });
    cfg.remoteAt = p.savedAt; cfg.dirty = false; writeCfg();
  }

  function setStatus(s) { status = s; renderStatus(); }
  function okStatus() { cfg.lastOk = new Date().toISOString(); writeCfg(); setStatus(""); }
  function failStatus(e) {
    if (e && e.message === "token") setStatus("Token ungültig oder abgelaufen. Bitte neu verbinden.");
    else if (e && e.message === "notfound") setStatus("Sicherung auf GitHub nicht gefunden. Bitte neu verbinden.");
    else setStatus("Gerade keine Verbindung. Wird später nachgeholt.");
  }

  // Abgleich: neueren Stand holen, eigene Änderungen hochladen.
  // Haben beide Seiten Änderungen, gewinnt die zuletzt geänderte.
  async function syncNow() {
    if (!active() || busy) return;
    if (!navigator.onLine) { setStatus("Offline. Wird hochgeladen, sobald wieder Internet da ist."); return; }
    busy = true; clearTimeout(timer); setStatus("Gleiche ab …");
    try {
      const remote = await readRemote(await gh("/gists/" + cfg.gistId));
      const remoteNewer = remote && remote.savedAt && remote.savedAt !== cfg.remoteAt;
      if (remoteNewer && (!cfg.dirty || remote.savedAt > (cfg.changedAt || ""))) {
        applyRemote(remote);
      } else if (cfg.dirty || !remote) {
        await upload();
      }
      okStatus();
    } catch (e) { failStatus(e); }
    finally { busy = false; }
  }

  // Wird von save() aufgerufen
  function changed() {
    if (applying || !ready) return;
    cfg.dirty = true; cfg.changedAt = new Date().toISOString(); writeCfg();
    if (!active()) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, PUSH_DELAY);
  }

  // ---------------------------------------------------------------- Einrichten

  async function connect(token) {
    token = token.trim();
    if (!token) return;
    setStatus("Verbinde …");
    let gists = [];
    try {
      for (let page = 1; page <= 10; page++) {
        const list = await gh("/gists?per_page=100&page=" + page, { token: token });
        gists = gists.concat(list);
        if (list.length < 100) break;
      }
    } catch (e) {
      setStatus("");
      alertBox(e.message === "token"
        ? "GitHub kennt dieses Token nicht. Bitte prüfen, ob es vollständig kopiert wurde."
        : "Verbindung zu GitHub hat nicht geklappt. Bitte später nochmal versuchen.");
      return;
    }
    const found = gists.find(g => g.files && g.files[FILE]);
    if (!found) {
      try {
        const g = await gh("/gists", { method: "POST", token: token, body: {
          description: "Essensplaner – automatische Sicherung (nicht löschen)",
          public: false,
          files: { [FILE]: { content: JSON.stringify(Object.assign(payload(), { savedAt: new Date().toISOString() })) } },
        } });
        const sent = await readRemote(g);
        cfg = { token: token, gistId: g.id, remoteAt: sent && sent.savedAt, dirty: false, changedAt: sent && sent.savedAt };
        writeCfg(); okStatus(); render();
        alertBox("Fertig. Deine Daten werden ab jetzt automatisch in deinem GitHub-Konto gesichert. Auf anderen Geräten einfach dasselbe Token eingeben.");
      } catch (e) {
        setStatus("");
        alertBox("Das Token darf keine Gists anlegen. Beim Erstellen muss der Haken bei „gist“ gesetzt sein.");
      }
      return;
    }
    let remote = null;
    try { remote = await readRemote(await gh("/gists/" + found.id, { token: token })); } catch (e) {}
    const when = remote && remote.savedAt ? new Date(remote.savedAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "?";
    openModal(`<p>In deinem GitHub-Konto gibt es schon eine Sicherung (Stand ${esc(when)}).</p>
      <p>Welcher Stand soll gelten?</p>
      <p><button id="sy-take">Sicherung übernehmen (empfohlen)</button></p>
      <p><button class="secondary" id="sy-keep">Stand von diesem Gerät hochladen</button></p>
      <p class="hint">Der andere Stand wird dabei überschrieben.</p>`);
    const finish = async takeRemote => {
      closeModal();
      cfg = { token: token, gistId: found.id, remoteAt: null, dirty: !takeRemote, changedAt: new Date().toISOString() };
      writeCfg();
      if (takeRemote && remote) { applyRemote(remote); okStatus(); }
      else await syncNow();
      render();
    };
    $("#sy-take").addEventListener("click", () => finish(true));
    $("#sy-keep").addEventListener("click", () => finish(false));
    setStatus("");
  }

  function disconnect() {
    openModal('<p>Automatische Sicherung auf diesem Gerät ausschalten? Die Daten hier und die Sicherung auf GitHub bleiben erhalten.</p><button id="sd-yes">Ausschalten</button> <button class="secondary" id="sd-no">Abbrechen</button>');
    $("#sd-yes").addEventListener("click", () => {
      clearTimeout(timer); cfg = {}; writeCfg(); closeModal(); setStatus(""); render();
    });
    $("#sd-no").addEventListener("click", closeModal);
  }

  // ---------------------------------------------------------------- Anzeige

  function renderStatus() {
    const el = document.getElementById("sync-status");
    if (!el) return;
    if (!active()) { el.textContent = status; return; }
    let t = status;
    if (!t) {
      t = cfg.lastOk
        ? "Zuletzt abgeglichen: " + new Date(cfg.lastOk).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })
        : "Verbunden.";
      if (cfg.dirty) t += " (Änderungen warten aufs Hochladen)";
    }
    el.textContent = t;
  }

  function render() {
    const box = document.getElementById("sync-box");
    if (!box) return;
    if (active()) {
      box.innerHTML = `<p>✅ Automatische Sicherung ist an. Änderungen werden nach ein paar Sekunden in deinem GitHub-Konto gespeichert, beim Öffnen holt sich die App den neuesten Stand.</p>
        <p class="meta" id="sync-status"></p>
        <div class="data-actions"><button class="secondary" id="sync-now">Jetzt abgleichen</button>
        <button class="secondary" id="sync-off">Ausschalten</button></div>`;
      $("#sync-now").addEventListener("click", syncNow);
      $("#sync-off").addEventListener("click", disconnect);
    } else {
      box.innerHTML = `<p class="hint">Damit Handy und Laptop immer denselben Stand haben, kann die App deine Daten automatisch in einem privaten Bereich deines GitHub-Kontos sichern (ein „Gist“, nur für dich sichtbar). Dafür brauchst du einmal pro Gerät einen Schlüssel (Token):</p>
        <ol class="hint">
          <li><a href="${TOKEN_URL}" target="_blank" rel="noopener">Hier tippen, um ein Token zu erstellen</a> (GitHub-Anmeldung nötig).</li>
          <li>Bei „Expiration“ am besten „No expiration“ wählen. Der Haken bei „gist“ ist schon gesetzt, mehr braucht es nicht.</li>
          <li>Ganz unten auf „Generate token“ tippen und das Token (fängt mit <code>ghp_</code> an) kopieren.</li>
          <li>Hier einfügen und „Verbinden“ tippen. Auf dem zweiten Gerät dasselbe Token einfügen. Bewahr es gut auf, GitHub zeigt es nur einmal an.</li>
        </ol>
        <div class="data-actions"><input type="password" id="sync-token" placeholder="Token einfügen" autocomplete="off" style="flex:1;min-width:180px">
        <button id="sync-connect">Verbinden</button></div>
        <p class="meta" id="sync-status"></p>`;
      $("#sync-connect").addEventListener("click", () => connect($("#sync-token").value));
    }
    renderStatus();
  }

  function init() {
    ready = true;
    render();
    syncNow();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") syncNow();
      else if (cfg.dirty) syncNow(); // beim Wegwechseln schnell noch hochladen
    });
    window.addEventListener("online", syncNow);
  }

  return { init: init, changed: changed, syncNow: syncNow, render: render };
})();
