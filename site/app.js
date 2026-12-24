const $ = (id) => document.getElementById(id);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignoré */ } },
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

(async function () {
  // ---------- formats ----------
  const eur0 = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const num0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
  const dLong = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
  const dShort = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
  const mName = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const day = (s) => (s ? s.slice(0, 10) : null);
  const T = (s) => Date.parse(s.slice(0, 10) + "T00:00:00Z");
  const fmtLong = (s) => cap(dLong.format(T(s)));
  const fmtShort = (s) => dShort.format(T(s)).replace(".", "");
  const fmtHour = (s) => (s && s.length > 10 ? s.slice(11, 16).replace(":", " h ") : "");
  const fmtDur = (m) => (m == null ? "" : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`);
  const between = (a, b) => Math.round((T(b) - T(a)) / 86400000);
  const plural = (n, w) => `${num0.format(n)} ${w}${n > 1 ? "s" : ""}`;

  // ---------- données ----------
  let data;
  try {
    const res = await fetch("data/deals.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch {
    $("hero").innerHTML = `<div class="panel empty"><p>Les prix ne sont pas disponibles pour le moment. Réessayez plus tard.</p></div>`;
    return;
  }
  const { meta } = data;
  if (meta.demo) $("demo").hidden = false;
  const trip = meta.trip || { year: new Date().getFullYear() + 1, nights: 30 };
  const Y = trip.year;
  const WIN = {
    core: { from: `${Y}-07-01`, to: `${Y}-08-31` },
    wide: trip.wide ? { from: trip.wide.from, to: trip.retLimit || `${Y}-09-30` } : { from: `${Y}-06-15`, to: `${Y}-09-30` },
  };
  $("sub").textContent = `≈ ${trip.nights || 30} jours sur place · été ${Y} · depuis la France`;
  $("win-core").textContent = `1er juil. → 31 août`;
  $("win-wide").textContent = `${fmtShort(WIN.wide.from)} → ${fmtShort(WIN.wide.to)}`;

  const airName = (c) => (c && meta.airlines && meta.airlines[c]) || c || "";
  const reName = (c) => (meta.destinations && meta.destinations[c]) || c;
  const frName = (c) => (meta.origins && meta.origins[c]) || c;

  const all = (data.deals || []).map((d) => ({
    ...d,
    // compatibilité avec l'ancien format (o/d)
    fr: d.fr || d.o, re: d.re || d.d, fra: d.fra ?? d.oa ?? null, dir: d.dir || "out",
  }));
  all.forEach((d) => {
    d.depD = day(d.dep);
    d.retD = day(d.ret);
    if (d.type === "AR" && d.nights == null && d.retD) d.nights = between(d.depD, d.retD);
    d.maxStops = d.stops == null ? null : Math.max(d.stops, d.stopsBack ?? 0);
  });
  const RT = all.filter((d) => d.type === "AR" && d.retD);
  const OUT = all.filter((d) => d.type === "AS" && d.dir === "out");
  const BACK = all.filter((d) => d.type === "AS" && d.dir === "back");

  const origins = Object.keys(meta.origins || {}).filter((o) => all.some((d) => d.fr === o));
  $("f-origin").innerHTML = `<option value="">Toute la France</option>` + origins.map((o) => `<option value="${o}">${esc(frName(o))}</option>`).join("");

  // ---------- préférences ----------
  const DEFAULTS = { origin: "", pax: 2, n: trip.nights || 30, stay: "27-33", win: "core", dest: "", direct: false, sort: "price", tab: "AR", date: "" };
  let P = { ...DEFAULTS };
  try { Object.assign(P, JSON.parse(store.get("prefs-reunion-30j") || "{}")); } catch { /* ignoré */ }
  if (P.origin && !origins.includes(P.origin)) P.origin = "";
  P.n = Math.min(60, Math.max(7, +P.n || DEFAULTS.n));
  P.date = ""; // le jour choisi ne se garde pas d'une visite à l'autre
  const save = () => store.set("prefs-reunion-30j", JSON.stringify({ ...P, date: "" }));

  // ---------- liens : même trajet, mêmes dates, sur 12 sites ----------
  const MARKER = meta.marker || "";
  const ddmm = (s) => s.slice(8, 10) + s.slice(5, 7);
  const yymmdd = (s) => s.slice(2, 4) + s.slice(5, 7) + s.slice(8, 10);
  const dmy = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
  const withMarker = (u) => (MARKER && !u.includes("marker=") ? u + (u.includes("?") ? "&" : "?") + "marker=" + encodeURIComponent(MARKER) : u);
  // q = { from, to, dep, ret|null, nonstop }
  function sites(q) {
    const n = P.pax, rt = !!q.ret;
    const pathK = `${q.from}-${q.to}/${q.dep}${rt ? "/" + q.ret : ""}/${n}adults?sort=price_a`;
    const opo = (host) => `https://www.${host}/travel/#results/type=${rt ? "R" : "O"};dep=${q.dep};from=${q.from};to=${q.to}${rt ? `;ret=${q.ret}` : ""};adults=${n};children=0;infants=0;collectionmethod=false;internalSearch=true`;
    return {
      compare: [
        ["Google Flights", "https://www.google.com/travel/flights?hl=fr&gl=fr&curr=EUR&q=" +
          encodeURIComponent(`${q.nonstop ? "Nonstop flights" : "Flights"} from ${q.from} to ${q.to} on ${q.dep}${rt ? ` through ${q.ret}` : " one way"}`)],
        ["Skyscanner", `https://www.skyscanner.fr/transport/vols/${q.from.toLowerCase()}/${q.to.toLowerCase()}/${yymmdd(q.dep)}/${rt ? yymmdd(q.ret) + "/" : ""}?adultsv2=${n}&cabinclass=economy&currency=EUR&rtn=${rt ? 1 : 0}${q.nonstop ? "&prefer_directs=true" : ""}`],
        ["Kayak", `https://www.kayak.fr/flights/${pathK}${q.nonstop ? "&fs=stops=0" : ""}`],
        ["Momondo", `https://www.momondo.fr/flight-search/${pathK}${q.nonstop ? "&fs=stops=0" : ""}`],
        ["Aviasales", withMarker(`https://www.aviasales.com/search/${q.from}${ddmm(q.dep)}${q.to}${rt ? ddmm(q.ret) : ""}${n}`)],
        ["Opodo", opo("opodo.fr")],
        ["eDreams", opo("edreams.fr")],
        ["Expedia", `https://www.expedia.fr/Flights-Search?trip=${rt ? "roundtrip" : "oneway"}&leg1=from:${q.from},to:${q.to},departure:${dmy(q.dep)}TANYT` +
          (rt ? `&leg2=from:${q.to},to:${q.from},departure:${dmy(q.ret)}TANYT` : "") + `&passengers=adults:${n}&options=cabinclass:economy&mode=search`],
      ],
      airlines: [
        ["Air Austral", "https://www.air-austral.com/"],
        ["Corsair", "https://www.flycorsair.com/"],
        ["French Bee", "https://www.frenchbee.com/"],
        ["Air France", "https://www.airfrance.fr/"],
      ],
    };
  }
  const queryOf = (d, legDir) => {
    // pour un aller-retour : aéroport exact côté France si connu
    if (d.type === "AR") return { from: d.fra || d.fr, to: d.rea || d.re, dep: d.depD, ret: d.retD, nonstop: d.maxStops === 0 };
    return legDir === "back"
      ? { from: d.rea || d.re, to: d.fra || d.fr, dep: d.depD, ret: null, nonstop: d.stops === 0 }
      : { from: d.fra || d.fr, to: d.rea || d.re, dep: d.depD, ret: null, nonstop: d.stops === 0 };
  };
  const bookLink = (d, legDir) => (d.av ? withMarker(d.av) : sites(queryOf(d, legDir)).compare[0][1]);

  // ---------- filtres ----------
  const stayRange = () => P.stay.split("-").map(Number);
  const winRange = () => WIN[P.win] || WIN.core;
  const okCommon = (d) =>
    (!P.origin || d.fr === P.origin) &&
    (!P.dest || d.re === P.dest) &&
    (!P.direct || d.stops === 0) && (!P.direct || d.type !== "AR" || (d.stopsBack ?? 0) === 0);

  function rtList(ignoreDate) {
    const [a, b] = stayRange(), w = winRange();
    return RT.filter((d) => okCommon(d) && d.nights >= a && d.nights <= b && d.depD >= w.from && d.retD <= w.to && (ignoreDate || !P.date || d.depD === P.date));
  }
  // Combinaisons de 2 allers simples : même ville française à l'aller et au retour
  function comboList(ignoreDate) {
    const [a, b] = stayRange(), w = winRange();
    const outs = OUT.filter((d) => okCommon(d) && d.depD >= w.from && d.depD <= w.to && (ignoreDate || !P.date || d.depD === P.date));
    const backs = BACK.filter((d) => okCommon(d) && d.depD >= w.from && d.depD <= w.to);
    const byFr = {};
    backs.forEach((r) => (byFr[r.fr] ||= []).push(r));
    const best = new Map();
    for (const o of outs) {
      for (const r of byFr[o.fr] || []) {
        const n = between(o.depD, r.depD);
        if (n < a || n > b) continue;
        const price = o.price + r.price;
        const k = `${o.fr}|${o.depD}|${r.depD}`;
        const prev = best.get(k);
        if (!prev || price < prev.price) best.set(k, { type: "COMBO", out: o, back: r, fr: o.fr, depD: o.depD, retD: r.depD, nights: n, price, maxStops: o.stops == null || r.stops == null ? null : Math.max(o.stops, r.stops) });
      }
    }
    return [...best.values()];
  }

  const sorter = {
    price: (x, y) => x.price - y.price || (x.depD < y.depD ? -1 : 1),
    close: (x, y) => Math.abs(x.nights - (trip.nights || 30)) - Math.abs(y.nights - (trip.nights || 30)) || x.price - y.price,
    date: (x, y) => (x.depD < y.depD ? -1 : x.depD > y.depD ? 1 : x.price - y.price),
  };

  // ---------- rendu ----------
  const PAGE = 8;
  let shown = PAGE;
  const total = (p) => (P.pax > 1 ? `<span class="tot">${eur0.format(p * P.pax)} pour ${P.pax}</span>` : "");
  const stopsTag = (n) => (n == null ? "" : n === 0 ? `<span class="tag t0">Direct</span>` : `<span class="tag t${Math.min(n, 2)}">${n} escale${n > 1 ? "s" : ""}</span>`);
  const hours0 = Math.max(0, Math.round((Date.now() - new Date(meta.generatedAt).getTime()) / 3600000));
  const ago = hours0 < 1 ? "il y a moins d'une heure" : hours0 < 48 ? `il y a ${plural(hours0, "heure")}` : `il y a ${Math.round(hours0 / 24)} jours`;

  function compareBlock(q, title) {
    const S = sites(q);
    const a = (pair, cls = "") => `<a class="site ${cls}" href="${esc(pair[1])}" target="_blank" rel="noopener noreferrer${pair[0] === "Aviasales" ? " sponsored" : ""}">${esc(pair[0])}</a>`;
    return `<details class="compare">
      <summary>${title || `Comparer sur ${S.compare.length + S.airlines.length} sites`}</summary>
      <p class="mini">Même trajet (${esc(q.from)} → ${esc(q.to)}), du ${fmtShort(q.dep)}${q.ret ? ` au ${fmtShort(q.ret)}` : ""}, ${plural(P.pax, "adulte")}${q.nonstop ? ", vols directs" : ""}.</p>
      <div class="sites">${S.compare.map((p) => a(p)).join("")}</div>
      <p class="mini">Directement chez les compagnies (dates à ressaisir) :</p>
      <div class="sites">${S.airlines.map((p) => a(p, "air")).join("")}</div>
    </details>`;
  }

  function legLine(label, d, legDir) {
    const from = legDir === "back" ? reName(d.re) : frName(d.fr) + (d.fra && d.fra !== d.fr ? ` (${d.fra})` : "");
    const to = legDir === "back" ? frName(d.fr) : reName(d.re);
    const h = fmtHour(d.dep);
    const extra = [airName(d.air), d.dur ? fmtDur(d.dur) : ""].filter(Boolean).join(" · ");
    return `<div class="leg"><span class="k">${label}</span><div><b>${fmtLong(d.dep)}</b>${h ? ` · ${h}` : ""}<br><span class="m">${esc(from)} → ${esc(to)}${extra ? ` · ${esc(extra)}` : ""}</span> ${stopsTag(d.stops)}</div></div>`;
  }

  function rtCard(d, opts = {}) {
    const back = { ...d, dep: d.ret, stops: d.stopsBack ?? d.stops, dur: d.durBack };
    const btn = d.av
      ? `<a class="btn" href="${esc(withMarker(d.av))}" target="_blank" rel="noopener noreferrer sponsored">Réserver ce vol à ${eur0.format(d.price)} →</a>`
      : `<a class="btn" href="${esc(bookLink(d))}" target="_blank" rel="noopener noreferrer">Voir ces dates sur Google Flights →</a>`;
    return `<article class="card${opts.hero ? " hero" : ""}">
      ${opts.badge ? `<div class="badge">${opts.badge}</div>` : ""}
      <div class="top">
        <div class="when"><b>${fmtShort(d.dep)} → ${fmtShort(d.ret)}</b><span>${d.nights} jours sur place</span></div>
        <div class="price"><b>${eur0.format(d.price)}</b><small>par pers. · prix repéré</small>${total(d.price)}</div>
      </div>
      ${legLine("Aller", d, "out")}
      ${legLine("Retour", { ...back, re: d.re, fr: d.fr, fra: null }, "back")}
      ${btn}
      <div class="row-actions">${compareBlock(queryOf(d))}<button type="button" class="share" data-share="${esc(JSON.stringify({ t: `${fmtShort(d.dep)} → ${fmtShort(d.ret)} · ${eur0.format(d.price)}`, u: d.av ? withMarker(d.av) : bookLink(d) }))}" aria-label="Partager cette option">Partager</button></div>
    </article>`;
  }

  function comboCard(c, opts = {}) {
    const o = c.out, r = c.back;
    const btn = (d, legDir, label) => d.av
      ? `<a class="btn half" href="${esc(withMarker(d.av))}" target="_blank" rel="noopener noreferrer sponsored">Réserver ${label} à ${eur0.format(d.price)}</a>`
      : `<a class="btn half alt" href="${esc(bookLink(d, legDir))}" target="_blank" rel="noopener noreferrer">${cap(label)} sur Google Flights</a>`;
    return `<article class="card combo${opts.hero ? " hero" : ""}">
      ${opts.badge ? `<div class="badge">${opts.badge}</div>` : ""}
      <div class="top">
        <div class="when"><b>${fmtShort(o.dep)} → ${fmtShort(r.dep)}</b><span>${c.nights} jours sur place · 2 billets</span></div>
        <div class="price"><b>${eur0.format(c.price)}</b><small>par pers. · ${eur0.format(o.price)} + ${eur0.format(r.price)}</small>${total(c.price)}</div>
      </div>
      ${legLine("Aller", o, "out")}
      ${legLine("Retour", r, "back")}
      <div class="two">${btn(o, "out", "l'aller")}${btn(r, "back", "le retour")}</div>
      <p class="mini warn">Deux billets séparés : réservez les deux rapidement, les prix bougent.</p>
      <div class="row-actions">${compareBlock({ from: o.fr, to: o.re, dep: o.depD, ret: r.depD, nonstop: c.maxStops === 0 }, "Ces dates en A/R sur 12 sites")}</div>
    </article>`;
  }

  function renderHero(rts, combos) {
    const bR = rts[0], bC = combos[0];
    if (!bR && !bC) {
      // combien d'options si on assouplit tout (sauf la ville de départ) ?
      const keep = { ...P };
      Object.assign(P, { stay: "21-40", win: "wide", direct: false, dest: "", date: "" });
      const nRelax = rtList(true).length + comboList(true).length;
      Object.assign(P, keep);
      const relax = nRelax && (P.stay !== "21-40" || P.win !== "wide" || P.direct || P.dest)
        ? `<button type="button" class="btn ghost" id="relax">Voir les ${plural(nRelax, "option")} en assouplissant les réglages</button>` : "";
      // un aller (ou un retour) simple isolé ne fait pas un voyage, mais il donne une idée du prix
      const w = winRange();
      const singles = [...OUT, ...BACK].filter((d) => okCommon(d) && d.depD >= w.from && d.depD <= w.to).sort(sorter.price).slice(0, 3);
      const one = singles.length ? `<p class="mini">Repéré en aller simple : ${singles.map((d) => {
        const back = d.dir === "back";
        return `${fmtShort(d.dep)}, ${esc(back ? reName(d.re) : frName(d.fr))} → ${esc(back ? frName(d.fr) : reName(d.re))}, <b>${eur0.format(d.price)}</b> par pers.`;
      }).join(" · ")}</p>` : "";
      $("hero").innerHTML = `<div class="panel empty"><p><b>Aucun voyage complet repéré</b> pour ces réglages.</p>
        <p class="hint">Cela ne veut pas dire qu'il n'y a pas de billets : la recherche sur 12 sites, en haut de page, montre ceux en vente.</p>${one}${relax}</div>`;
      return;
    }
    const useCombo = bC && (!bR || bC.price < bR.price);
    let note = "";
    if (useCombo && bR) note = `<p class="saving">${eur0.format((bR.price - bC.price) * P.pax)} d'économie${P.pax > 1 ? ` pour ${P.pax}` : ""} par rapport au meilleur aller-retour (${eur0.format(bR.price)}).</p>`;
    $("hero").innerHTML = `<h2 class="hero-t">Le meilleur plan trouvé</h2>` +
      (useCombo ? comboCard(bC, { hero: true, badge: "★ 2 allers simples" }) : rtCard(bR, { hero: true, badge: "★ Aller-retour" })) + note;
  }

  function renderCalendar(rts, combos) {
    const w = winRange();
    const [a] = stayRange();
    const best = {};
    [...rts, ...combos].forEach((d) => { if (!(d.depD in best) || d.price < best[d.depD]) best[d.depD] = d.price; });
    const prices = Object.values(best).sort((x, y) => x - y);
    const q1 = prices[Math.floor(prices.length / 3)] ?? 0, q2 = prices[Math.floor((prices.length * 2) / 3)] ?? 0;
    const lvl = (p) => (p == null ? 0 : p <= q1 ? 1 : p <= q2 ? 2 : 3);
    const min = prices[0];
    // jours de départ possibles : de l'ouverture de la fenêtre jusqu'à (fin - durée mini)
    const lastDep = new Date(T(w.to) - a * 86400000).toISOString().slice(0, 10);
    let html = "";
    let m = w.from.slice(0, 7);
    while (m <= lastDep.slice(0, 7)) {
      const first = T(m + "-01");
      const dim = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
      const offset = (new Date(first).getUTCDay() + 6) % 7; // lundi = 0
      // cases de la grille (lundi en premier) ; on ne garde que les semaines où l'on peut partir
      const cells = [];
      for (let i = 0; i < offset; i++) cells.push({ html: `<span class="c pad"></span>`, ok: false });
      for (let dd = 1; dd <= dim; dd++) {
        const ds = `${m}-${String(dd).padStart(2, "0")}`;
        const p = best[ds];
        if (ds < w.from || ds > lastDep) { cells.push({ html: `<span class="c off">${dd}</span>`, ok: false }); continue; }
        cells.push({ ok: true, html: `<button type="button" class="c lv${lvl(p)}${P.date === ds ? " on" : ""}${p != null && p === min ? " min" : ""}" data-d="${ds}"
          aria-label="${fmtLong(ds)}${p != null ? ", dès " + eur0.format(p) : ", pas de prix repéré"}" aria-pressed="${P.date === ds}">
          <i>${dd}</i><em>${p != null ? num0.format(p) : "–"}</em></button>` });
      }
      let weeks = "";
      for (let i = 0; i < cells.length; i += 7) {
        const wk = cells.slice(i, i + 7);
        if (wk.some((c) => c.ok)) weeks += wk.map((c) => c.html).join("");
      }
      const cellsHtml = weeks;
      html += `<div class="month"><h3>${cap(mName.format(first))}</h3>
        <div class="grid"><span class="dow">L</span><span class="dow">M</span><span class="dow">M</span><span class="dow">J</span><span class="dow">V</span><span class="dow">S</span><span class="dow">D</span>${cellsHtml}</div></div>`;
      const nx = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1));
      m = nx.toISOString().slice(0, 7);
    }
    $("cal").innerHTML = `<div class="months">${html}</div>`;
    return best;
  }

  // ---------- recherche sur 12 sites pour le jour choisi, même sans prix repéré ----------
  function firstSaturday(from) {
    let t = T(from);
    while (new Date(t).getUTCDay() !== 6) t += 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }
  function renderLive(best) {
    const w = winRange();
    const dep = P.date || firstSaturday(w.from);
    const ret = new Date(T(dep) + P.n * 86400000).toISOString().slice(0, 10);
    const from = P.origin || "PAR", to = P.dest || "RUN";
    const S = sites({ from, to, dep, ret, nonstop: !!P.direct });
    const a = (pair, cls = "") => `<a class="site ${cls}" href="${esc(pair[1])}" target="_blank" rel="noopener noreferrer${pair[0] === "Aviasales" ? " sponsored" : ""}">${esc(pair[0])}</a>`;
    const p = best[dep];
    const input = $("live-date");
    input.min = w.from;
    input.max = w.to;
    if (input.value !== dep) input.value = dep;
    $("live-n").textContent = `${P.n} j`;
    $("n-minus").disabled = P.n <= 7;
    $("n-plus").disabled = P.n >= 60;
    $("live-out").innerHTML = `
      <p class="recap"><b>${fmtLong(dep)} → ${fmtLong(ret)}</b>${ret > w.to ? ` <span class="warn">(retour après la période choisie)</span>` : ""}<br>
        <span class="m">${esc(frName(from))} → ${esc(reName(to))} · ${plural(P.pax, "adulte")}${P.direct ? " · vols directs" : ""} · à changer dans les réglages</span>${p != null ? `<br><b>Prix repéré dès ${eur0.format(p)}</b>` : ""}</p>
      <div class="sites big">${S.compare.map((x) => a(x)).join("")}</div>
      <p class="mini">Directement chez les compagnies (dates à ressaisir) :</p>
      <div class="sites">${S.airlines.map((x) => a(x, "air")).join("")}</div>`;
  }

  // ---------- prix moyens indicatifs ----------
  function renderRef() {
    const R = meta.reference;
    const rows = Object.entries((R && R.months) || {});
    $("ref").hidden = !rows.length;
    if (!rows.length) return;
    const seen = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(T(R.seen));
    const month = (m) => cap(new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(T(`${Y}-${m}-01`)));
    $("ref").innerHTML = `<h2 id="t-ref">Budget à prévoir <span class="tag ind">indicatif</span></h2>
      <div class="ref">${rows.map(([m, v]) => `<div><span class="k">${month(m)}</span><b>≈ ${eur0.format(v)}</b><small>par pers.</small>${P.pax > 1 ? `<span class="tot">≈ ${eur0.format(v * P.pax)} pour ${P.pax}</span>` : ""}</div>`).join("")}</div>
      <p class="mini">Prix moyen d'un aller-retour depuis ${esc(R.from)}, toutes durées de séjour, sur 12 mois passés (<a href="${esc(R.url)}" target="_blank" rel="noopener noreferrer">${esc(R.source)}</a>, relevé le ${seen}). Ce n'est pas un tarif de l'été ${Y}.</p>`;
  }

  function renderList(rts, combos) {
    const list = (P.tab === "AS" ? combos : rts).slice().sort(sorter[P.sort] || sorter.price);
    $("tab-AR").querySelector("span").textContent = rts.length ? `(${num0.format(rts.length)})` : "(0)";
    $("tab-AS").querySelector("span").textContent = combos.length ? `(${num0.format(combos.length)})` : "(0)";
    ["AR", "AS"].forEach((t) => { const b = $("tab-" + t); b.setAttribute("aria-selected", P.tab === t); b.classList.toggle("on", P.tab === t); });
    $("tab-note").textContent = P.tab === "AS"
      ? "Un billet pour l'aller, un autre pour le retour (compagnies parfois différentes). Parfois moins cher."
      : "Un seul billet aller et retour : le plus simple et le plus sûr.";
    $("list").innerHTML = list.slice(0, shown).map((d) => (d.type === "COMBO" ? comboCard(d) : rtCard(d))).join("");
    const other = P.tab === "AS" ? rts.length : combos.length;
    $("empty").hidden = list.length > 0;
    $("empty").innerHTML = `<p>Aucun prix repéré ${P.tab === "AS" ? "en 2 allers simples" : "en aller-retour"}${P.date ? " pour ce jour" : ""} avec ces réglages.</p>` +
      (P.date ? `<p class="hint">Les 12 sites ci-dessus donnent les prix du jour pour ces dates.</p>` : "") +
      (other ? `<button type="button" class="btn ghost" data-tab="${P.tab === "AS" ? "AR" : "AS"}">Voir les ${plural(other, "option")} ${P.tab === "AS" ? "aller-retour" : "en 2 allers simples"}</button>` : "");
    $("more-btn").hidden = list.length <= shown;
    $("day-filter").hidden = !P.date;
    $("day-filter").innerHTML = P.date ? `Départ le <b>${fmtLong(P.date)}</b> <button type="button" id="clear-day" class="x">Tous les jours ✕</button>` : "";
  }

  function syncControls() {
    $("f-origin").value = P.origin;
    $("pax").textContent = P.pax;
    $("pax-minus").disabled = P.pax <= 1;
    $("pax-plus").disabled = P.pax >= 6;
    $("f-direct").checked = !!P.direct;
    $("f-sort").value = P.sort;
    document.querySelectorAll(".seg").forEach((g) => g.querySelectorAll("button").forEach((b) => {
      const on = String(P[g.dataset.pref]) === b.dataset.v;
      b.setAttribute("aria-checked", on);
      b.classList.toggle("on", on);
    }));
  }

  function render() {
    syncControls();
    const rtsAll = rtList(true), combosAll = comboList(true);
    renderHero(rtsAll.slice().sort(sorter.price), combosAll.slice().sort(sorter.price));
    const best = renderCalendar(rtsAll, combosAll);
    renderLive(best);
    renderRef();
    // sans aucun prix repéré, la légende et la liste n'apportent rien
    $("legend").hidden = !Object.keys(best).length;
    $("list-sec").hidden = !rtsAll.length && !combosAll.length;
    renderList(P.date ? rtList(false) : rtsAll, P.date ? comboList(false) : combosAll);
  }
  const update = (patch) => { Object.assign(P, patch); shown = PAGE; save(); render(); };

  // ---------- interactions ----------
  $("f-origin").addEventListener("change", (e) => update({ origin: e.target.value }));
  $("f-direct").addEventListener("change", (e) => update({ direct: e.target.checked }));
  $("f-sort").addEventListener("change", (e) => update({ sort: e.target.value }));
  $("n-minus").onclick = () => update({ n: Math.max(7, P.n - 1) });
  $("n-plus").onclick = () => update({ n: Math.min(60, P.n + 1) });
  $("live-date").addEventListener("change", (e) => {
    const v = e.target.value, w = winRange();
    if (v >= w.from && v <= w.to) update({ date: v });
  });
  $("pax-minus").onclick = () => update({ pax: Math.max(1, P.pax - 1) });
  $("pax-plus").onclick = () => update({ pax: Math.min(6, P.pax + 1) });
  document.querySelectorAll(".seg").forEach((g) => g.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) update({ [g.dataset.pref]: b.dataset.v, date: "" });
  }));
  $("cal").addEventListener("click", (e) => {
    const b = e.target.closest("button.c");
    if (!b) return;
    update({ date: b.dataset.d });
    $("live").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-tab]");
    if (t) return update({ tab: t.dataset.tab });
    if (e.target.id === "clear-day") return update({ date: "" });

    if (e.target.id === "relax") return update({ stay: "21-40", win: "wide", direct: false, dest: "", date: "" });
    const s = e.target.closest(".share");
    if (s) {
      const { t: text, u } = JSON.parse(s.dataset.share);
      const msg = `La Réunion ${text} (par pers., prix repéré)`;
      try {
        if (navigator.share) await navigator.share({ title: "Un mois à La Réunion", text: msg, url: u });
        else { await navigator.clipboard.writeText(`${msg}\n${u}`); toast("Lien copié"); }
      } catch { /* partage annulé */ }
    }
  });
  $("more-btn").onclick = () => { shown += PAGE; render(); };
  let toastT;
  function toast(m) { const el = $("toast"); el.textContent = m; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 2200); }

  $("foot").textContent =
    `${all.length ? `${num0.format(all.length)} prix repéré${all.length > 1 ? "s" : ""}` : "Aucun prix repéré"} pour l'été ${Y}, mis à jour ${ago} (toutes les 4 heures). ` +
    `Ce sont des tarifs vus récemment (cache Aviasales), pas des prix en direct : le prix définitif s'affiche sur le site où vous réservez.`;

  render();
})();
