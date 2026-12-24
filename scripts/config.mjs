// Configuration partagée entre le collecteur réel et le générateur de démo.

// Aéroports / villes de départ (codes IATA "ville" acceptés par l'API Aviasales)
export const ORIGINS = {
  PAR: "Paris",
  LYS: "Lyon",
  MRS: "Marseille",
  NCE: "Nice",
  TLS: "Toulouse",
  BOD: "Bordeaux",
  NTE: "Nantes",
  LIL: "Lille",
  MPL: "Montpellier",
};

// Destinations à La Réunion
export const DESTINATIONS = {
  RUN: "Saint-Denis",
  ZSE: "Saint-Pierre",
};

// Prix moyens INDICATIFS, relevés à la main (affichés même quand aucun prix n'est repéré).
// Moyenne Kayak d'un aller-retour Paris → La Réunion sur les 12 mois précédant le relevé :
// ce ne sont pas des tarifs de l'été visé. Mettre à jour « seen » en même temps que les prix.
export const REFERENCE_PRICES = {
  source: "Kayak",
  url: "https://www.kayak.fr/vols/Paris-PAR/Reunion-RE0",
  from: "Paris",
  seen: "2026-12-24",
  months: { "07": 1068, "08": 1155 },
};

// ---- Le voyage visé : ≈ 30 jours sur place, en juillet-août ----
// L'année est choisie toute seule : le prochain été qui n'a pas encore commencé.
export const TRIP_NIGHTS = 30;
export function tripYear(now = new Date()) {
  const y = now.getUTCFullYear();
  return now < new Date(Date.UTC(y, 6, 1)) ? y : y + 1; // après le 1er juillet → été suivant
}
// Fenêtre collectée (plus large que juillet-août pour pouvoir « élargir » sur le site)
export function tripWindow(year = tripYear()) {
  return {
    year,
    nights: TRIP_NIGHTS,
    // ce que le site montre par défaut : départ et retour en juillet-août
    core: { from: `${year}-07-01`, to: `${year}-08-31` },
    // ce qui est collecté : de mi-juin à mi-septembre
    wide: { from: `${year}-06-15`, to: `${year}-09-15` },
    depMonths: [`${year}-06`, `${year}-07`, `${year}-08`],
    retMonths: [`${year}-07`, `${year}-08`, `${year}-09`],
    retLimit: `${year}-09-30`,
    minNights: 20,
    maxNights: 45,
  };
}

export const AIRLINES = {
  AF: "Air France",
  SS: "Corsair",
  KL: "KLM",
  SN: "Brussels Airlines",
  TP: "TAP Air Portugal",
  AT: "Royal Air Maroc",
  ET: "Ethiopian",
  TK: "Turkish Airlines",
  QR: "Qatar Airways",
  EK: "Emirates",
  LH: "Lufthansa",
  IB: "Iberia",
  KQ: "Kenya Airways",
  MS: "EgyptAir",
  TU: "Tunisair",
  SV: "Saudia",
  UX: "Air Europa",
  BA: "British Airways",
  HV: "Transavia",
  VY: "Vueling",
  PC: "Pegasus",
  AH: "Air Algérie",
  KP: "ASKY",
  WB: "RwandAir",
  TC: "Air Tanzania",
  LX: "Swiss",
  OS: "Austrian",
  AZ: "ITA Airways",
  "5O": "ASL Airlines",
  UU: "Air Austral",
  BF: "French Bee",
  TO: "Transavia France",
  W4: "Wizz Air",
  FR: "Ryanair",
  U2: "easyJet",
  AC: "Air Canada",
  RJ: "Royal Jordanian",
  ME: "Middle East Airlines",
  GF: "Gulf Air",
  WY: "Oman Air",
  AW: "Africa World Airlines",
};

// Dates utilitaires (UTC pour éviter les surprises de fuseau)
export function addMonths(date, n) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + n, 1));
}
export function ym(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
