// Disegna le icone dell'app (freccia gialla su strada scura) e le salva in public/icons/.
// Uso: node tools/make-icons.mjs
import fs from 'fs';
import zlib from 'zlib';

const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(size, px) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// copertura (0-1) di un punto dentro la forma, con 4x4 campioni per bordi lisci
function draw(size, { rounded, pad }) {
  const px = Buffer.alloc(size * size * 4);
  const S = 4;
  const inTri = (x, y) => { // freccia: triangolo con la punta in alto
    const cx = 0.5, top = 0.2 + pad * 0.5, base = 0.62, half = 0.26 - pad * 0.3;
    if (y < top || y > base) return false;
    const w = half * (y - top) / (base - top);
    return Math.abs(x - cx) <= w;
  };
  const inStem = (x, y) => Math.abs(x - 0.5) < 0.085 - pad * 0.05 && y >= 0.6 && y <= 0.8 - pad * 0.4;
  const inRound = (x, y) => {
    if (!rounded) return true;
    const r = 0.2, dx = Math.max(r - x, 0, x - (1 - r)), dy = Math.max(r - y, 0, y - (1 - r));
    return dx * dx + dy * dy <= r * r;
  };
  for (let py = 0; py < size; py++) for (let qx = 0; qx < size; qx++) {
    let bg = 0, fg = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const x = (qx + (sx + 0.5) / S) / size, y = (py + (sy + 0.5) / S) / size;
      if (!inRound(x, y)) continue;
      bg++;
      if (inTri(x, y) || inStem(x, y)) fg++;
    }
    const a = bg / (S * S), f = bg ? fg / bg : 0;
    // sfondo: blu notte con leggero gradiente; freccia: giallo
    const t = py / size;
    const br = 18 + 14 * t, bgc = 21 + 10 * t, bb = 30 + 24 * t;
    const i = (py * size + qx) * 4;
    px[i] = Math.round(br + (255 - br) * f);
    px[i + 1] = Math.round(bgc + (209 - bgc) * f);
    px[i + 2] = Math.round(bb + (102 - bb) * f);
    px[i + 3] = Math.round(255 * a);
  }
  return png(size, px);
}

fs.mkdirSync('public/icons', { recursive: true });
fs.writeFileSync('public/icons/icon-192.png', draw(192, { rounded: true, pad: 0 }));
fs.writeFileSync('public/icons/icon-512.png', draw(512, { rounded: true, pad: 0 }));
// "maskable": senza angoli arrotondati e con il disegno più piccolo, Android lo ritaglia a cerchio
fs.writeFileSync('public/icons/maskable-512.png', draw(512, { rounded: false, pad: 0.12 }));
fs.writeFileSync('public/icons/apple-touch-icon.png', draw(180, { rounded: false, pad: 0 }));
console.log('icone create in public/icons/');
