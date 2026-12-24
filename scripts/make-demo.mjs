// Génère des données FICTIVES pour développer l'interface sans token.
// Le fichier produit contient meta.demo = true : le site affiche un bandeau d'avertissement.
import { writeFile, mkdir } from "node:fs/promises";
import { ORIGINS, DESTINATIONS, AIRLINES, REFERENCE_PRICES, tripWindow } from "./config.mjs";

let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const pad = (n) => String(n).padStart(2, "0");
const iso = (t) => { const x = new Date(t); return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`; };
const hour = () => `T${pad(6 + Math.floor(rnd() * 16))}:${pick(["00", "15", "30", "45"])}`;

const win = tripWindow();
const t0 = Date.parse(win.wide.from), t1 = Date.parse(win.wide.to);
const DAY = 86400000;
// haute saison : plus cher au milieu de juillet, moins cher fin juin et fin août
const season = (t) => { const k = (t - Date.parse(`${win.year}-07-18`)) / (40 * DAY); return 1.25 - 0.35 * Math.min(1, k * k); };
const directs = ["SS", "BF", "UU", "AF"], viaHub = ["TK", "EK", "ET", "QR", "UU", "AF"];

const deals = [];
for (const fr of Object.keys(ORIGINS)) {
  const paris = fr === "PAR";
  for (const re of Object.keys(DESTINATIONS)) {
    const k = re === "ZSE" ? 1.12 : 1;
    const n = paris ? 70 : 22;
    for (let i = 0; i < n; i++) {
      const dep = t0 + Math.floor(rnd() * ((t1 - t0) / DAY - 25)) * DAY;
      const nights = rnd() < 0.55 ? 27 + Math.floor(rnd() * 7) : pick([21, 24, 25, 35, 36, 40]);
      const ret = dep + nights * DAY;
      const stops = paris && re === "RUN" && rnd() < 0.55 ? 0 : rnd() < 0.8 ? 1 : 2;
      const air = stops === 0 ? pick(directs) : pick(viaHub);
      const price = 820 * season(dep) * k * (0.82 + rnd() * 0.4) * (stops === 0 ? 1.08 : 1) * (paris ? 1 : 1.12);
      deals.push({
        type: "AR", dir: "out", fr, fra: paris ? pick(["CDG", "ORY"]) : null, re, rea: null,
        dep: iso(dep) + hour(), ret: iso(ret) + hour(), nights, price: Math.round(price * 100) / 100,
        air, stops, stopsBack: stops, dur: 660 + stops * 260 + Math.floor(rnd() * 120), durBack: 680 + stops * 260,
        av: rnd() < 0.6 ? "https://www.aviasales.com/search/demo" : null, src: "demo",
      });
    }
    for (const dir of ["out", "back"]) {
      for (let i = 0; i < (paris ? 40 : 10); i++) {
        const dep = t0 + Math.floor(rnd() * ((t1 - t0) / DAY)) * DAY;
        const stops = paris && re === "RUN" && rnd() < 0.6 ? 0 : 1;
        const air = stops === 0 ? pick(directs) : pick(viaHub);
        // l'aller est cher début juillet, le retour cher fin août : on décale la saison
        const s = season(dir === "out" ? dep : dep - 30 * DAY);
        const price = 430 * s * k * (0.7 + rnd() * 0.45) * (paris ? 1 : 1.15);
        deals.push({
          type: "AS", dir, fr, fra: null, re, rea: null, dep: iso(dep) + hour(), ret: null, nights: null,
          price: Math.round(price * 100) / 100, air, stops, stopsBack: null, dur: 650 + stops * 250, durBack: null,
          av: rnd() < 0.5 ? "https://www.aviasales.com/search/demo" : null, src: "demo",
        });
      }
    }
  }
}
deals.sort((a, b) => a.price - b.price);

await mkdir("site/data", { recursive: true });
await writeFile(
  "site/data/deals.json",
  JSON.stringify({
    meta: { generatedAt: new Date(Date.now() - 2 * 3600000).toISOString(), demo: true, source: "DONNÉES FICTIVES", trip: win, reference: REFERENCE_PRICES, origins: ORIGINS, destinations: DESTINATIONS, airlines: AIRLINES },
    deals,
  })
);
console.log(`Démo : ${deals.length} offres fictives (été ${win.year}).`);
