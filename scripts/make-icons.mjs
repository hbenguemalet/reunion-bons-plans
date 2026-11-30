// Génère les icônes PNG de la PWA sans dépendance (avion en papier sur le drapeau culturel réunionnais (Drapo la Rényon, MLK 1984)).
import { deflateSync } from "node:zlib";
import { writeFile, mkdir } from "node:fs/promises";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

const inTri = (p, a, b, c) => {
  const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};

function icon(size, scale) {
  // scale < 1 : réduit le dessin (zone de sécurité "maskable")
  // Drapo la Rényon (drapeau culturel, MLK 1984) : bleu / vert / noir en bandes, triangle rouge et soleil jaune
  const blue = [50, 190, 255], green = [50, 150, 50], black = [0, 0, 0], red = [255, 60, 0], sun = [255, 255, 0];
  const white = [255, 255, 255], fold = [190, 205, 220], shadow = [10, 25, 60];
  const T = (x, y) => [0.5 + (x - 0.5) * scale, 0.5 + (y - 0.5) * scale];
  const A = T(0.24, 0.6), B = T(0.76, 0.4), C = T(0.52, 0.81), D = T(0.47, 0.64);
  const off = [0.013 * scale, 0.016 * scale];
  const sh = (p) => [p[0] - off[0], p[1] - off[1]];
  const V1 = T(0, 1.02), V2 = T(0.23, -0.02), V3 = T(0.46, 1.02), SUN = T(0.39, 0.27), SR = 0.165 * scale;
  const pick = (p) => {
    if (inTri(p, A, D, C)) return fold;
    if (inTri(p, A, B, C)) return white;
    if (inTri(sh(p), A, B, C)) return shadow;
    if (Math.hypot(p[0] - SUN[0], p[1] - SUN[1]) < SR) return sun;
    if (inTri(p, V1, V2, V3)) return red;
    return p[1] < 1 / 3 ? blue : p[1] < 2 / 3 ? green : black;
  };
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const SS = 3;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const p = [(x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size];
          const col = pick(p);
          r += col[0]; g += col[1]; b += col[2];
        }
      const o = y * (size * 4 + 1) + 1 + x * 4, n = SS * SS;
      raw[o] = r / n; raw[o + 1] = g / n; raw[o + 2] = b / n; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

await mkdir("site/icons", { recursive: true });
await writeFile("site/icons/icon-192.png", icon(192, 1));
await writeFile("site/icons/icon-512.png", icon(512, 1));
await writeFile("site/icons/icon-maskable-512.png", icon(512, 0.72));
console.log("Icônes générées dans site/icons/");
