/*
 * Messenger Wrapped: generator kodów QR (bez bibliotek, działa offline).
 * Model 2, wersje 1–40, poziomy korekcji L/M/Q/H, segmenty bajtowe i numeryczne.
 * Algorytm według normy ISO/IEC 18004, układ jak w znanym generatorze Project Nayuki.
 *
 *   WrappedQR.encode('https://...', { ecl: 'M' })  ->  { size, dark(x, y) }
 *   WrappedQR.svg('https://...', { ecl: 'M' })     ->  '<svg ...>'
 *
 * Długi ciąg cyfr na końcu tekstu (np. dane po "#s=") idzie segmentem numerycznym,
 * który mieści ok. 2,4 cyfry na bajt zamiast jednej.
 */
(function (root) {
  'use strict';

  const ECL = { L: 0, M: 1, Q: 2, H: 3 };
  const FORMAT_BITS = [1, 0, 3, 2]; // L, M, Q, H
  const ECC_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  ];
  const NUM_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  ];

  /* ---------- Segmenty ---------- */
  function bitsOf(out, val, len) { for (let i = len - 1; i >= 0; i--) out.push((val >>> i) & 1); }

  function byteSegment(bytes) {
    const data = [];
    for (const b of bytes) bitsOf(data, b, 8);
    return { mode: 0x4, ccBits: [8, 16, 16], count: bytes.length, data };
  }
  function numericSegment(digits) {
    const data = [];
    for (let i = 0; i < digits.length;) {
      const n = Math.min(digits.length - i, 3);
      bitsOf(data, parseInt(digits.substr(i, n), 10), n * 3 + 1);
      i += n;
    }
    return { mode: 0x1, ccBits: [10, 12, 14], count: digits.length, data };
  }
  function makeSegments(text) {
    const m = /^([\s\S]*?)(\d{24,})$/.exec(text);
    const enc = new TextEncoder();
    if (!m) return [byteSegment(enc.encode(text))];
    const segs = [];
    if (m[1]) segs.push(byteSegment(enc.encode(m[1])));
    segs.push(numericSegment(m[2]));
    return segs;
  }
  const ccIndex = (ver) => (ver < 10 ? 0 : ver < 27 ? 1 : 2);
  function totalBits(segs, ver) {
    let n = 0;
    for (const s of segs) {
      const cc = s.ccBits[ccIndex(ver)];
      if (s.count >= 1 << cc) return Infinity;
      n += 4 + cc + s.data.length;
    }
    return n;
  }

  /* ---------- Pojemność ---------- */
  function rawDataModules(ver) {
    let r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const na = Math.floor(ver / 7) + 2;
      r -= (25 * na - 10) * na - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  const dataCodewords = (ver, ecl) => Math.floor(rawDataModules(ver) / 8) - ECC_PER_BLOCK[ecl][ver] * NUM_BLOCKS[ecl][ver];

  /* ---------- Reed-Solomon w GF(256), wielomian 0x11D ---------- */
  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }
  function rsDivisor(degree) {
    const res = new Array(degree).fill(0);
    res[degree - 1] = 1;
    let rootVal = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        res[j] = gfMul(res[j], rootVal);
        if (j + 1 < degree) res[j] ^= res[j + 1];
      }
      rootVal = gfMul(rootVal, 0x02);
    }
    return res;
  }
  function rsRemainder(data, divisor) {
    const res = new Array(divisor.length).fill(0);
    for (const b of data) {
      const factor = b ^ res.shift();
      res.push(0);
      for (let i = 0; i < divisor.length; i++) res[i] ^= gfMul(divisor[i], factor);
    }
    return res;
  }

  function addEccAndInterleave(data, ver, ecl) {
    const numBlocks = NUM_BLOCKS[ecl][ver];
    const eccLen = ECC_PER_BLOCK[ecl][ver];
    const rawCodewords = Math.floor(rawDataModules(ver) / 8);
    const numShort = numBlocks - (rawCodewords % numBlocks);
    const shortLen = Math.floor(rawCodewords / numBlocks);
    const divisor = rsDivisor(eccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < numBlocks; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1));
      k += dat.length;
      const ecc = rsRemainder(dat, divisor);
      if (i < numShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    const out = [];
    for (let i = 0; i < blocks[0].length; i++) {
      for (let j = 0; j < blocks.length; j++) {
        if (i !== shortLen - eccLen || j >= numShort) out.push(blocks[j][i]);
      }
    }
    return out;
  }

  /* ---------- Rysowanie ---------- */
  function alignmentPositions(ver) {
    if (ver === 1) return [];
    const size = ver * 4 + 17;
    const na = Math.floor(ver / 7) + 2;
    const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
    const res = [6];
    for (let pos = size - 7; res.length < na; pos -= step) res.splice(1, 0, pos);
    return res;
  }

  function build(ver, ecl, codewords, forcedMask) {
    const size = ver * 4 + 17;
    const mod = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const setF = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true; };

    for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    const finder = (x, y) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const d = Math.max(Math.abs(dx), Math.abs(dy));
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, d !== 2 && d !== 4);
        }
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const ap = alignmentPositions(ver);
    for (let i = 0; i < ap.length; i++) {
      for (let j = 0; j < ap.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
    const drawFormat = (mask) => {
      const data = (FORMAT_BITS[ecl] << 3) | mask;
      let rem = data;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const bits = ((data << 10) | rem) ^ 0x5412;
      const bit = (i) => ((bits >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
      setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8));
      for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
      setF(8, size - 8, true);
    };
    drawFormat(0);
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setF(a, b, dark); setF(b, a, dark);
      }
    }

    // Dane: zygzakiem od prawego dolnego rogu, parami kolumn
    let bi = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!fn[y][x] && bi < codewords.length * 8) {
            mod[y][x] = ((codewords[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0;
            bi++;
          }
        }
      }
    }

    const MASKS = [
      (x, y) => (x + y) % 2 === 0,
      (x, y) => y % 2 === 0,
      (x) => x % 3 === 0,
      (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ];
    const applyMask = (m) => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x];
    };

    let mask = forcedMask;
    if (mask == null) {
      let best = Infinity;
      for (let m = 0; m < 8; m++) {
        applyMask(m); drawFormat(m);
        const p = penalty(mod, size);
        if (p < best) { best = p; mask = m; }
        applyMask(m); // XOR jeszcze raz cofa maskę
      }
    }
    applyMask(mask);
    drawFormat(mask);
    return { size, version: ver, mask, dark: (x, y) => x >= 0 && y >= 0 && x < size && y < size && mod[y][x] };
  }

  // Kary za maskę (ISO/IEC 18004, 7.8.3): serie, bloki 2×2, wzory podobne do znaczników, proporcja ciemnych
  function penalty(mod, size) {
    let p = 0;
    const line = (get) => {
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && get(i) === get(i - 1)) run++;
        else { if (run >= 5) p += run - 2; run = 1; }
      }
      const pat = [true, false, true, true, true, false, true];
      for (let i = 0; i + 7 <= size; i++) {
        let ok = true;
        for (let k = 0; k < 7 && ok; k++) ok = get(i + k) === pat[k];
        if (!ok) continue;
        const lightBefore = (() => { for (let k = 1; k <= 4; k++) if (i - k >= 0 && get(i - k)) return false; return true; })();
        const lightAfter = (() => { for (let k = 0; k < 4; k++) if (i + 7 + k < size && get(i + 7 + k)) return false; return true; })();
        if (lightBefore || lightAfter) p += 40;
      }
    };
    for (let y = 0; y < size; y++) line((x) => mod[y][x]);
    for (let x = 0; x < size; x++) line((y) => mod[y][x]);
    let dark = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (mod[y][x]) dark++;
        if (x < size - 1 && y < size - 1) {
          const c = mod[y][x];
          if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
        }
      }
    }
    const total = size * size;
    p += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
    return p;
  }

  function encode(text, opts = {}) {
    let ecl = ECL[opts.ecl || 'M'];
    const segs = makeSegments(String(text));
    let ver;
    let used;
    for (ver = opts.minVersion || 1; ver <= 40; ver++) {
      used = totalBits(segs, ver);
      if (used <= dataCodewords(ver, ecl) * 8) break;
    }
    if (ver > 40) throw new Error('Za dużo danych na kod QR');
    // Wyższa korekcja za darmo, jeśli mieści się w tej samej wersji
    if (opts.boost !== false) for (let e = ecl + 1; e <= 3; e++) if (used <= dataCodewords(ver, e) * 8) ecl = e;

    const bits = [];
    for (const s of segs) {
      bitsOf(bits, s.mode, 4);
      bitsOf(bits, s.count, s.ccBits[ccIndex(ver)]);
      for (const b of s.data) bits.push(b);
    }
    const cap = dataCodewords(ver, ecl) * 8;
    bitsOf(bits, 0, Math.min(4, cap - bits.length));
    bitsOf(bits, 0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) bitsOf(bits, pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
      data.push(b);
    }
    const qr = build(ver, ecl, addEccAndInterleave(data, ver, ecl), opts.mask);
    qr.ecl = 'LMQH'[ecl];
    return qr;
  }

  // SVG: jeden <path>, ciemne moduły łączone w poziome odcinki; margines 4 moduły (wymóg normy)
  function svg(text, opts = {}) {
    const qr = encode(text, opts);
    const q = 4;
    const n = qr.size + q * 2;
    let d = '';
    for (let y = 0; y < qr.size; y++) {
      for (let x = 0; x < qr.size;) {
        if (!qr.dark(x, y)) { x++; continue; }
        let w = 1;
        while (qr.dark(x + w, y)) w++;
        d += `M${x + q} ${y + q}h${w}v1h-${w}z`;
        x += w;
      }
    }
    const fg = opts.fg || '#000';
    const bg = opts.bg || '#fff';
    const label = opts.label ? ` role="img" aria-label="${String(opts.label).replace(/"/g, '&quot;')}"` : ' aria-hidden="true"';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"${label}><rect width="${n}" height="${n}" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`;
  }

  const api = { encode, svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WrappedQR = api;
})(typeof self !== 'undefined' ? self : this);
