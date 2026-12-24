// Collecte les prix des vols France ⇄ La Réunion pour LE voyage visé :
// ≈ 30 jours sur place en juillet-août (voir tripWindow() dans config.mjs).
//
// Plusieurs sources de l'API de données Travelpayouts/Aviasales sont croisées pour avoir
// le plus d'offres possible sur cette fenêtre précise :
//   1. v3/prices_for_dates  aller-retour, mois de départ × mois de retour (avec et sans marché « fr »)
//   2. v3/prices_for_dates  allers simples dans les DEUX sens (pour combiner 2 billets)
//   3. v1/prices/calendar   prix par jour de départ pour un séjour de 30 jours pile
//   4. v2/prices/latest     derniers prix trouvés (aller-retour et allers simples)
//
// Usage : TRAVELPAYOUTS_TOKEN=xxx node scripts/fetch-deals.mjs
import { writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { ORIGINS, DESTINATIONS, AIRLINES, REFERENCE_PRICES, tripWindow, tripYear } from "./config.mjs";

const API = "https://api.travelpayouts.com";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const day = (s) => (s ? String(s).slice(0, 10) : null);
const nightsBetween = (a, b) => Math.round((Date.parse(day(b)) - Date.parse(day(a))) / 86400000);

export async function collect({ token, marker = "", fetchFn = fetch, now = new Date(), log = console.log, pause = 250 }) {
  const win = tripWindow(tripYear(now));
  const stats = {};
  const bump = (k, n = 1) => (stats[k] = (stats[k] || 0) + n);
  let failed = 0;
  let requests = 0;

  async function get(path, params, label) {
    const qs = new URLSearchParams({ ...params, token });
    requests++;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        const res = await fetchFn(`${API}${path}?${qs}`, { headers: { "Accept-Encoding": "gzip" } });
        if (res.status === 429 || res.status >= 500) throw Object.assign(new Error(`HTTP ${res.status}`), { retry: true });
        if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
        const json = await res.json();
        if (json.success === false) throw new Error(json.error || "erreur API");
        return json.data ?? [];
      } catch (e) {
        if (attempt === 5 || !e.retry) {
          failed++;
          log(`  ! ${label} : ${e.message}`);
          return null;
        }
        await sleep(pause * 8 * attempt); // 429 : on ralentit nettement
      }
    }
  }

  // --- normalisation : chaque offre est décrite côté France (fr) et côté Réunion (re) ---
  const deals = [];
  function push(src, d) {
    if (!d || typeof d.price !== "number" || !(d.price > 0) || !d.dep) return;
    const dep = day(d.dep);
    if (dep < win.wide.from || dep > win.wide.to) return;
    if (d.type === "AR") {
      if (!d.ret) return;
      const r = day(d.ret);
      if (r > win.retLimit) return;
      d.nights = nightsBetween(dep, r);
      if (d.nights < win.minNights || d.nights > win.maxNights) return;
    } else d.nights = null;
    if (d.av && marker && !d.av.includes("marker=")) d.av += (d.av.includes("?") ? "&" : "?") + `marker=${encodeURIComponent(marker)}`;
    d.price = Math.round(d.price * 100) / 100;
    d.src = src;
    deals.push(d);
    bump(src);
  }
  const fromV3 = (r, type, dir) => {
    const back = dir === "back";
    return {
      type, dir,
      fr: back ? r.destination : r.origin,
      fra: (back ? r.destination_airport : r.origin_airport) || null,
      re: back ? r.origin : r.destination,
      rea: (back ? r.origin_airport : r.destination_airport) || null,
      dep: r.departure_at ? String(r.departure_at).slice(0, 16) : null,
      ret: r.return_at ? String(r.return_at).slice(0, 16) : null,
      price: r.price, air: r.airline || null,
      stops: r.transfers ?? null,
      stopsBack: type === "AR" ? r.return_transfers ?? null : null,
      dur: r.duration_to ?? r.duration ?? null,
      durBack: type === "AR" ? r.duration_back ?? null : null,
      av: r.link ? `https://www.aviasales.com${r.link}` : null,
    };
  };

  // --- liste des requêtes ---
  const jobs = [];
  const fr = Object.keys(ORIGINS), re = Object.keys(DESTINATIONS);
  const base = { currency: "eur", unique: "false", sorting: "price", direct: "false", limit: "1000", page: "1" };
  for (const o of fr) for (const d of re) {
    // 1. aller-retour : mois de départ × mois de retour (retour ≥ départ)
    for (const dm of win.depMonths) for (const rm of win.retMonths) {
      // l'API refuse un écart > 30 jours entre le dernier départ et le premier retour possibles :
      // seulement « même mois » ou « mois suivant »
      const gap = (+rm.slice(0, 4) - +dm.slice(0, 4)) * 12 + (+rm.slice(5, 7) - +dm.slice(5, 7));
      if (gap < 0 || gap > 1) continue;
      for (const market of ["fr", ""]) {
        jobs.push({
          src: "v3-ar", label: `A/R ${o}-${d} ${dm}→${rm}${market ? " fr" : ""}`,
          path: "/aviasales/v3/prices_for_dates",
          params: { ...base, origin: o, destination: d, departure_at: dm, return_at: rm, one_way: "false", ...(market && { market }) },
          map: (rows) => rows.map((r) => fromV3(r, "AR", "out")),
        });
      }
    }
    // 2. allers simples, aller (France → Réunion) puis retour (Réunion → France)
    for (const m of win.depMonths)
      jobs.push({
        src: "v3-as", label: `AS ${o}-${d} ${m}`, path: "/aviasales/v3/prices_for_dates",
        params: { ...base, origin: o, destination: d, departure_at: m, one_way: "true" },
        map: (rows) => rows.map((r) => fromV3(r, "AS", "out")),
      });
    for (const m of win.retMonths)
      jobs.push({
        src: "v3-as", label: `AS ${d}-${o} ${m}`, path: "/aviasales/v3/prices_for_dates",
        params: { ...base, origin: d, destination: o, departure_at: m, one_way: "true" },
        map: (rows) => rows.map((r) => fromV3(r, "AS", "back")),
      });
    // 3. calendrier : séjour de 30 jours pile, prix par jour de départ
    for (const m of win.depMonths)
      jobs.push({
        src: "v1-cal", label: `calendrier ${o}-${d} ${m}`, path: "/v1/prices/calendar",
        params: { origin: o, destination: d, depart_date: m, calendar_type: "departure_date", length: String(win.nights), currency: "eur" },
        map: (data) => Object.values(data && typeof data === "object" ? data : {}).map((r) => ({
          type: "AR", dir: "out", fr: o, fra: r.origin && r.origin !== o ? r.origin : null, re: r.destination || d, rea: null,
          dep: r.departure_at ? String(r.departure_at).slice(0, 16) : null,
          ret: r.return_at ? String(r.return_at).slice(0, 16) : null,
          price: r.price, air: r.airline || null, stops: r.transfers ?? null, stopsBack: null,
          dur: null, durBack: null, av: null,
        })),
      });
    // 4. derniers prix trouvés, MOIS PAR MOIS (period_type=year renvoie surtout des dates proches)
    const latestMap = (type, dir) => (rows) => rows.map((r) => ({
      type, dir, fr: o, fra: null, re: d, rea: null, dep: r.depart_date, ret: type === "AR" ? r.return_date : null,
      price: r.value, air: null,
      stops: typeof r.number_of_changes === "number" ? r.number_of_changes : null,
      stopsBack: type === "AR" && typeof r.number_of_changes === "number" ? r.number_of_changes : null,
      dur: null, durBack: null, av: null,
    }));
    for (const [type, dir, months] of [["AR", "out", win.depMonths], ["AS", "out", win.depMonths], ["AS", "back", win.retMonths]]) {
      const back = dir === "back";
      for (const m of months)
        jobs.push({
          src: "v2-latest", label: `récents ${type} ${back ? d + "-" + o : o + "-" + d} ${m}`, path: "/v2/prices/latest",
          params: {
            origin: back ? d : o, destination: back ? o : d, currency: "eur", period_type: "month", beginning_of_period: `${m}-01`,
            one_way: String(type === "AS"), page: "1", limit: "1000", sorting: "price", show_to_affiliates: "true",
          },
          map: latestMap(type, dir),
        });
    }
    // 5. matrice du mois : prix par jour de départ pour un séjour d'environ 4 semaines
    for (const m of win.depMonths)
      jobs.push({
        src: "v2-matrix", label: `matrice ${o}-${d} ${m}`, path: "/v2/prices/month-matrix",
        params: { origin: o, destination: d, month: `${m}-01`, currency: "eur", show_to_affiliates: "true", trip_duration: "4" },
        map: latestMap("AR", "out"),
      });
  }

  log(`${jobs.length} requêtes — voyage ${win.year} : départ entre ${win.wide.from} et ${win.wide.to}, ${win.minNights} à ${win.maxNights} nuits`);
  let cursor = 0;
  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      const rows = await get(job.path, job.params, job.label);
      if (rows !== null) {
        const mapped = job.map(rows);
        bump(`${job.src}:brut`, mapped.length);
        mapped.forEach((d) => push(job.src, d));
      }
      await sleep(pause);
    }
  }
  await Promise.all([worker(), worker()]);

  // Dédoublonnage : une offre par (type, sens, villes, dates) — la moins chère, puis la plus détaillée
  const score = (d) => (d.av ? 4 : 0) + (d.air ? 2 : 0) + (d.dur ? 1 : 0);
  const best = new Map();
  for (const d of deals.sort((a, b) => a.price - b.price || score(b) - score(a))) {
    const k = [d.type, d.dir, d.fr, d.re, day(d.dep), day(d.ret) || ""].join("|");
    const prev = best.get(k);
    if (!prev) best.set(k, d);
    else if (prev.price === d.price && score(d) > score(prev)) best.set(k, d);
  }
  const unique = [...best.values()].sort((a, b) => a.price - b.price);
  return { win, unique, stats, failed, requests: jobs.length };
}

// ---- exécution directe ----
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const TOKEN = process.env.TRAVELPAYOUTS_TOKEN;
  const MARKER = process.env.TRAVELPAYOUTS_MARKER || "";
  if (!TOKEN) {
    console.error("TRAVELPAYOUTS_TOKEN manquant. Voir README.md.");
    process.exit(1);
  }
  const { win, unique, stats, failed, requests } = await collect({ token: TOKEN, marker: MARKER });
  console.log("Offres gardées par source :", JSON.stringify(stats));
  if (failed > requests / 2) {
    console.error(`Trop d'échecs (${failed}/${requests}) — on n'écrase pas les données.`);
    process.exit(1);
  }
  // Aucune offre avec des requêtes réussies = situation normale loin du départ : on publie quand même
  // (le site montre alors les prix indicatifs et la recherche sur 12 sites, pas d'anciens prix périmés).
  if (unique.length === 0) console.warn("Aucune offre repérée pour cet été : le site affichera les prix indicatifs.");
  const out = {
    meta: {
      generatedAt: new Date().toISOString(),
      demo: false,
      marker: MARKER,
      source: "Travelpayouts / Aviasales (prix en cache, collectés auprès des recherches récentes)",
      trip: win,
      reference: REFERENCE_PRICES,
      origins: ORIGINS,
      destinations: DESTINATIONS,
      airlines: AIRLINES,
      requests,
      failed,
      stats,
    },
    deals: unique,
  };
  await mkdir("site/data", { recursive: true });
  await writeFile("site/data/deals.json", JSON.stringify(out));
  console.log(`OK : ${unique.length} offres (A/R ${unique.filter((d) => d.type === "AR").length}, allers simples ${unique.filter((d) => d.type === "AS").length}), ${failed} requêtes en échec.`);
}
