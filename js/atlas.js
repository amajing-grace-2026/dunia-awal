// ===== Dunia Awal — atlas gambar (semua digambar sekali saat mulai, lalu dipakai GPU) =====
'use strict';

const ATLAS = { size: 2048, cell: 128, n: 0, id: {}, cv: null };

function buildAtlas() {
  const A = ATLAS, C = A.cell, per = A.size / C;
  const cv = document.createElement('canvas'); cv.width = cv.height = A.size;
  const g = cv.getContext('2d'); A.cv = cv; A.n = 0; A.id = {};
  // fungsi gambar memakai koordinat 0..100, kaki di y = 96
  const cell = (name, fn) => {
    const i = A.n++; A.id[name] = i;
    g.save(); g.beginPath(); g.rect((i % per) * C + 1, ((i / per) | 0) * C + 1, C - 2, C - 2); g.clip();
    g.translate((i % per) * C, ((i / per) | 0) * C); g.scale(C / 100, C / 100);
    g.lineCap = g.lineJoin = 'round'; fn(g); g.restore();
  };
  const rnd = mulberry32(77);
  const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); };
  const ell = (x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 6.2832); g.fill(); };
  const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const line = (c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]); g.stroke(); };

  // --- pohon ---
  const LEAF = [['#3f7d33', '#66ab45', '#98d463'], ['#2a6430', '#438c3c', '#74b850'], ['#9a4f1f', '#cf7a2a', '#f0b04a'], null];
  const crown = (v, pal, extra) => {
    line('#4a3420', 8, 50, 95, 50, 58); line('#6a4c2e', 3, 48, 94, 48, 60);
    const blobs = [[50, 40, 27], [31, 50, 18], [69, 50, 18], [42, 26, 18], [61, 28, 17]].map(b => [b[0] + (rnd() - 0.5) * 8, b[1] + (rnd() - 0.5) * 7, b[2] * (0.92 + v * 0.06)]);
    for (const b of blobs) circ(b[0] + 1, b[1] + 5, b[2], pal[0]);
    for (const b of blobs) circ(b[0] - 1, b[1], b[2] * 0.9, pal[1]);
    for (let k = 0; k < 34; k++) { const b = blobs[k % 5], a = rnd() * 6.28, r = rnd() * b[2] * 0.85; circ(b[0] + Math.cos(a) * r - 3, b[1] + Math.sin(a) * r * 0.8 - 5, 2 + rnd() * 3.4, k % 3 ? pal[2] : pal[1]); }
    if (extra) for (let k = 0; k < 20; k++) { const b = blobs[k % 5], a = rnd() * 6.28, r = rnd() * b[2] * 0.9; circ(b[0] + Math.cos(a) * r, b[1] + Math.sin(a) * r, 2.6, extra); }
  };
  for (let v = 0; v < 3; v++) for (let s = 0; s < 4; s++) cell(`pohon${v}_${s}`, () => {
    if (s < 3) { crown(v, LEAF[s]); return; }
    line('#54402c', 7, 50, 95, 50, 55);
    for (let k = 0; k < 9; k++) { const a = -2.7 + k * 0.29, l = 22 + rnd() * 16, y0 = 68 - k % 3 * 9; const x = 50 + Math.cos(a) * l, y = y0 + Math.sin(a) * l; line('#5f4932', 3, 50, y0, x, y); line('#eef4fa', 2.2, 50 + (x - 50) * 0.3, y0 + (y - y0) * 0.3 - 2, x, y - 2); }
  });
  cell('buah_0', () => crown(1, ['#5a8a44', '#e79dbd', '#ffd7e6'], '#fff4f8'));
  cell('buah_1', () => crown(1, LEAF[1], '#e8392f'));
  cell('buah_2', () => crown(1, LEAF[2], '#ffd23c'));
  for (let v = 0; v < 2; v++) for (const s of [0, 1]) cell(`pinus${v}_${s}`, () => {
    line('#4a3420', 7, 50, 96, 50, 78);
    for (let k = 0; k < 4; k++) { const y = 82 - k * 19, w = 30 - k * 5.5 + v * 3; poly('#1c4630', 50, y - 30, 50 + w, y, 50 - w, y); poly('#2f6b41', 50, y - 30, 50 + w * 0.2, y - 2, 50 - w, y); if (s) poly('#eef5fb', 50, y - 31, 50 + w * 0.55, y - 11, 50 + w * 0.2, y - 14, 50 - w * 0.2, y - 9, 50 - w * 0.6, y - 11); }
  });
  cell('palem', () => { g.strokeStyle = '#8a6a42'; g.lineWidth = 6; g.beginPath(); g.moveTo(46, 96); g.quadraticCurveTo(44, 62, 54, 38); g.stroke(); for (let k = 0; k < 8; k++) { const a = k * 0.785 + 0.2, x = 54 + Math.cos(a) * 38, y = 36 + Math.sin(a) * 20 + 9; g.strokeStyle = k % 2 ? '#2f7a3a' : '#58a84a'; g.lineWidth = 6; g.beginPath(); g.moveTo(54, 37); g.quadraticCurveTo(54 + Math.cos(a) * 20, 22 + Math.sin(a) * 10, x, y); g.stroke(); } circ(51, 41, 4, '#7a4a22'); circ(58, 42, 4, '#8a5a2a'); });
  const bush = (a, b, c, dot) => { circ(34, 78, 17, a); circ(64, 78, 18, a); circ(49, 68, 20, a); circ(47, 65, 16, b); circ(32, 74, 11, b); circ(63, 73, 12, b); for (let k = 0; k < 16; k++) circ(26 + rnd() * 46, 58 + rnd() * 24, 2.8, dot && k % 2 ? dot : c); };
  cell('semak_0', () => bush('#33702f', '#5a9c42', '#9ad468'));
  cell('semak_1', () => bush('#2a632d', '#468a3a', '#7cba52', '#e23b4e'));
  cell('semak_3', () => bush('#6a5c48', '#8d7c62', '#eef4fa'));

  // --- manusia: saluran R = kulit, G = kain, B = warna netral (rambut, uban, alat) ---
  const SK = v => `rgb(${v},0,0)`, CL = v => `rgb(0,${v},0)`, NE = v => `rgb(0,0,${v})`;
  for (const sex of ['L', 'P']) for (let ag = 0; ag < 3; ag++) for (let era = 0; era < 4; era++) for (let f = 0; f < 2; f++) cell(`m_${sex}${ag}${era}${f}`, () => {
    const s = ag === 0 ? 0.68 : 1; g.translate(50, 96); g.scale(s, s); if (ag === 2) g.rotate(0.05);
    const st = f ? 8 : 3, hair = ag === 2 ? 215 : 45, dress = sex === 'P';
    line(SK(200), 8, -5, -30, -5 - st, -3); line(SK(170), 8, 5, -30, 5 + st, -3);
    if (era > 0) { line(NE(60), 7, -5 - st, -2, -1 - st, -2); line(NE(60), 7, 5 + st, -2, 9 + st, -2); }
    if (era === 3 && !dress) { line(NE(80), 9, -5, -32, -5 - st * 0.9, -8); line(NE(65), 9, 5, -32, 5 + st * 0.9, -8); }
    line(SK(175), 6, 12, -56, 17 + st * 0.5, -34); line(SK(225), 6, -12, -56, -17 + st * 0.5, -34);
    if (dress && hair < 200) { ell(0, -64, 13, 19, NE(hair)); }
    if (era === 0) {
      g.fillStyle = SK(235); g.beginPath(); g.roundRect(-12, -62, 24, 34, 9); g.fill();
      for (let k = -2; k < 3; k++) ell(k * 5, -28, 4.5, 9, CL(k % 2 ? 180 : 235));
      if (dress) { ell(-5, -52, 7, 5, CL(220)); ell(5, -52, 7, 5, CL(200)); }
    } else {
      g.fillStyle = CL(225); g.beginPath(); dress ? (g.moveTo(-11, -62), g.lineTo(11, -62), g.lineTo(18, -18), g.lineTo(-18, -18)) : g.roundRect(-13, -63, 26, era === 1 ? 40 : 36, 7); g.fill();
      poly(CL(170), 3, -62, 12, -62, dress ? 18 : 13, dress ? -18 : -27, 5, dress ? -18 : -27);
      if (era === 1) line(NE(70), 3, -12, -42, 12, -42);
      if (era === 2) { line(NE(225), 3, -12, -40, 12, -40); line(CL(255), 5, -12, -57, -15, -47); }
      if (era === 3) { line(NE(240), 4, 0, -62, 0, -52); line(CL(225), 7, -12, -57, -16, -42); line(CL(180), 7, 12, -57, 16, -42); }
    }
    circ(0, -76, 13.5, SK(245)); ell(3, -73, 9, 9, SK(215));
    g.fillStyle = NE(hair); g.beginPath(); g.arc(0, -79, 14.5, Math.PI * 0.98, Math.PI * 2.02); g.quadraticCurveTo(6, -84, 0, -80); g.quadraticCurveTo(-8, -84, -14, -78); g.fill();
    if (dress) { line(NE(hair), 5, -13, -80, -14, -62); line(NE(hair), 5, 13, -80, 14, -64); }
    circ(-4.5, -75, 1.7, NE(25)); circ(5, -75, 1.7, NE(25));
    if (!dress && ag === 2) ell(0, -66, 8, 6, NE(205)); else if (!dress && ag === 1) line(NE(55), 2.5, -7, -67, 0, -64, 7, -67);
  });

  // --- hewan berkaki empat ---
  const quad = (o, f) => {
    const L = o.len, y = 96 - o.leg, H = o.h, d = f ? 5 : -3;
    for (const [x, k] of [[50 - L * 0.36, d], [50 - L * 0.2, -d], [50 + L * 0.24, d], [50 + L * 0.38, -d]]) line(o.dark, o.lw, x, y - 2, x + k, 94);
    line(o.dark, 3, 50 - L / 2, y - H * 0.6, 50 - L / 2 - (o.tail || 7), y - H * 0.6 + (o.tup ? -9 : 7));
    ell(50, y - H * 0.42, L / 2, H / 2, o.c); ell(48, y - H * 0.62, L * 0.4, H * 0.24, o.hi); if (o.belly) ell(50, y - H * 0.1, L * 0.36, H * 0.16, o.belly);
    if (o.stripe) for (let k = -3; k < 4; k++) line('#2a1a10', 2.6, 50 + k * L * 0.12, y - H * 0.8, 50 + k * L * 0.12 + 2, y - H * 0.35);
    const hx = 50 + L / 2 + o.neck * 0.5, hy = y - H * 0.6 - o.neck;
    line(o.c, o.nw, 50 + L * 0.36, y - H * 0.5, hx, hy); ell(hx + 3, hy, o.hd, o.hd * 0.78, o.c); ell(hx + o.hd, hy + 2, o.hd * 0.6, o.hd * 0.48, o.snout || o.hi); circ(hx + 4, hy - 2, 1.7, '#111');
    poly(o.dark, hx - 5, hy - o.hd * 0.4, hx - 8, hy - o.hd * 1.3, hx, hy - o.hd * 0.7);
    if (o.horn === 'rusa') for (const k of [-1, 1]) { line('#c9ab7c', 2.6, hx, hy - 6, hx + k * 6, hy - 17, hx + k * 4, hy - 26); line('#c9ab7c', 2.2, hx + k * 5, hy - 16, hx + k * 12, hy - 22); }
    if (o.horn === 'lengkung') { g.strokeStyle = '#d8ccb0'; g.lineWidth = 3.4; g.beginPath(); g.arc(hx - 5, hy - 7, 8, -0.4, 3.6, true); g.stroke(); }
    if (o.mane) line(o.dark, 6, 50 + L * 0.3, y - H * 0.9, hx - 4, hy - 6);
    if (o.trunk) { g.strokeStyle = o.c; g.lineWidth = 7; g.beginPath(); g.moveTo(hx + 10, hy); g.quadraticCurveTo(hx + 18, hy + 14, hx + 12, hy + 30); g.stroke(); ell(hx - 7, hy + 3, 10, 14, o.dark); line('#fff', 3, hx + 9, hy + 8, hx + 17, hy + 13); }
    if (o.spot) { ell(42, y - H * 0.5, 8, 6, o.spot); ell(60, y - H * 0.35, 6, 5, o.spot); }
  };
  const QUADS = {
    rusa: { len: 44, h: 22, leg: 30, lw: 4, neck: 15, nw: 9, hd: 8, c: '#a8693a', hi: '#c98a52', dark: '#6d4123', belly: '#ecd5b4', horn: 'rusa', tup: 1 },
    kelinci: { len: 28, h: 20, leg: 8, lw: 5, neck: 5, nw: 12, hd: 9, c: '#b9a48a', hi: '#d9c8b0', dark: '#8a765e', tail: 4 },
    babi: { len: 48, h: 27, leg: 15, lw: 6, neck: 1, nw: 20, hd: 11, c: '#5b463a', hi: '#7a6252', dark: '#3a2b22', snout: '#a37d6a' },
    kerbau: { len: 58, h: 33, leg: 20, lw: 8, neck: 2, nw: 20, hd: 12, c: '#4a4448', hi: '#68616a', dark: '#2c282c', horn: 'lengkung' },
    kambing: { len: 38, h: 22, leg: 21, lw: 4.5, neck: 9, nw: 9, hd: 8, c: '#d9cfbe', hi: '#f5efe2', dark: '#8c7c66', horn: 'lengkung', tup: 1 },
    kuda: { len: 52, h: 24, leg: 32, lw: 5, neck: 18, nw: 11, hd: 9, c: '#8f5730', hi: '#b27646', dark: '#3a2416', mane: 1, tail: 9 },
    gajah: { len: 58, h: 42, leg: 24, lw: 11, neck: 2, nw: 22, hd: 15, c: '#8b8f98', hi: '#a9adb6', dark: '#686c75', trunk: 1 },
    serigala: { len: 44, h: 19, leg: 23, lw: 4.5, neck: 8, nw: 11, hd: 9, c: '#7d828b', hi: '#a4a9b1', dark: '#474b53', belly: '#d9dce0', tail: 12 },
    harimau: { len: 52, h: 22, leg: 20, lw: 7, neck: 5, nw: 14, hd: 11, c: '#e08a2c', hi: '#f4ac52', dark: '#a95d18', belly: '#fff0d8', stripe: 1, tail: 13, tup: 1 },
    beruang: { len: 52, h: 34, leg: 17, lw: 10, neck: 4, nw: 20, hd: 13, c: '#5d3d28', hi: '#7d563a', dark: '#3c2618', snout: '#b08a68', tail: 3 },
    sapi: { len: 54, h: 29, leg: 20, lw: 6, neck: 4, nw: 15, hd: 11, c: '#f1ebe0', hi: '#ffffff', dark: '#b7a999', snout: '#e7aeb0', spot: '#4a3a30' },
  };
  for (const id in QUADS) for (let f = 0; f < 2; f++) cell(`h_${id}${f}`, () => { quad(QUADS[id], f); if (id === 'kelinci') { ell(69, 58, 3, 11, '#b9a48a', -0.2); ell(75, 59, 3, 11, '#d9c8b0', 0.15); } });
  for (let f = 0; f < 2; f++) {
    cell(`h_ayam${f}`, () => { line('#e2a22c', 3, 46, 80, 44 + f * 4, 95); line('#e2a22c', 3, 54, 80, 56 - f * 4, 95); poly('#2c5a4a', 34, 66, 14, 44, 24, 72); ell(48, 68, 19, 15, '#b34a24'); ell(45, 67, 11, 8, '#d9762e'); line('#d98a34', 11, 60, 62, 66, 46); circ(67, 43, 7.5, '#e09a3e'); ell(67, 35, 6, 4, '#d8262c'); poly('#f4c542', 73, 42, 82, 45, 73, 47); circ(69, 42, 1.6, '#111'); });
    cell(`h_burung${f}`, () => { const y = f ? -20 : 14; ell(50, 52, 17, 7, '#e9eef4'); circ(68, 49, 6, '#ffffff'); poly('#f0a030', 73, 48, 81, 50, 73, 52); poly('#8fa3b8', 34, 52, 20, 47, 22, 57); poly('#b8c8d8', 44, 50, 58, 50, 42, 50 + y * 1.6); poly('#e3ebf3', 46, 50, 62, 50, 54, 50 + y * 1.9); circ(70, 48, 1.4, '#111'); });
  }
  cell('h_ikan', () => { ell(52, 60, 22, 9, '#9fc7de'); ell(54, 57, 17, 4, '#d8eef8'); poly('#7fb0cc', 32, 60, 18, 50, 18, 70); circ(66, 58, 1.8, '#123'); });

  // --- bangunan ---
  const roof = (a, b, x0, x1, y0, y1, ov = 6) => { poly(a, x0 - ov, y1, (x0 + x1) / 2, y0, x1 + ov, y1); poly(b, (x0 + x1) / 2, y0, x1 + ov, y1, (x0 + x1) / 2 + 4, y1); };
  for (let v = 0; v < 2; v++) {
    cell(`gubuk${v}`, () => { ell(50, 92, 36, 6, '#6b5230'); poly('#8a7038', 14, 93, 50, 26, 86, 93); poly('#6c5428', 50, 26, 86, 93, 56, 93); for (let k = 0; k < 26; k++) { const t = rnd(), x = 50 + (rnd() - 0.5) * 66 * t; line(k % 2 ? '#b7994f' : '#7d9a3e', 2.6, x, 30 + t * 60, x + (x - 50) * 0.14, 38 + t * 58); } poly('#2a1c10', 42, 94, 50, 64, 58, 94); line('#5a4020', 4, 46, 30, 55, 16); line('#5a4020', 4, 54, 30, 45, 16); });
    cell(`kayu${v}`, () => { rect(20, 56, 60, 38, '#9a6636'); for (let k = 0; k < 5; k++) rect(20, 61 + k * 7.4, 60, 2, '#6f4522'); rect(58, 56, 22, 38, 'rgba(40,20,5,.22)'); roof(v ? '#8b3f28' : '#7b5a2e', v ? '#6d2e1c' : '#5f431f', 20, 80, 22, 60, 9); rect(43, 70, 14, 24, '#3f2512'); rect(26, 66, 11, 10, '#ffd98a'); rect(64, 66, 11, 10, '#ffd98a'); rect(66, 26, 8, 18, '#6f665c'); });
    cell(`batu${v}`, () => { rect(16, 48, 68, 46, '#c3bbab'); for (let k = 0; k < 5; k++) for (let j = 0; j < 6; j++) rect(17 + j * 11.4 + (k % 2) * 4, 49.5 + k * 9, 9, 7, (j + k) % 3 ? '#b1a896' : '#d3ccbd'); rect(60, 48, 24, 46, 'rgba(40,35,30,.22)'); roof(v ? '#a8472f' : '#48617c', v ? '#86331f' : '#34495f', 16, 84, 16, 52, 6); g.fillStyle = '#4a2f1b'; g.beginPath(); g.roundRect(42, 68, 16, 26, [8, 8, 0, 0]); g.fill(); for (const x of [23, 66]) { rect(x, 60, 11, 14, '#ffe09a'); line('#5c5145', 1.6, x + 5.5, 60, x + 5.5, 74); } rect(68, 18, 9, 20, '#8d8374'); });
  }
  [['#8fa8bf', '#6d859c'], ['#c9b8a2', '#a59078'], ['#7c93b0', '#5b708c'], ['#d8dde2', '#aab4bd']].forEach(([a, b], v) => cell(`modern${v}`, () => {
    const h = [70, 48, 84, 58][v], w = [44, 62, 38, 54][v], x = 50 - w / 2, y = 95 - h;
    rect(x, y, w * 0.68, h, a); rect(x + w * 0.68, y, w * 0.32, h, b); rect(x - 2, y - 3, w + 4, 5, '#59636d');
    for (let r = 0; r < Math.floor((h - 14) / 11); r++) for (let c = 0; c < Math.floor(w / 11); c++) rect(x + 4 + c * 11, y + 7 + r * 11, 6, 6.5, (r * 3 + c * 5 + v) % 4 ? '#ffe7a6' : '#4d6478');
    rect(45, 85, 10, 10, '#2f3a44'); if (v === 2) line('#c33', 2, 50, y, 50, y - 9); else rect(x + 5, y - 8, 9, 6, '#8b949c');
  }));
  cell('api', () => { line('#5a3a1e', 7, 32, 94, 66, 84); line('#6e4826', 7, 34, 84, 68, 94); for (const [c, w, h] of [['#ff6a1e', 17, 52], ['#ffae2e', 12, 38], ['#fff0a0', 6, 22]]) { g.fillStyle = c; g.beginPath(); g.moveTo(50 - w, 82); g.quadraticCurveTo(50 - w, 82 - h * 0.5, 50, 86 - h); g.quadraticCurveTo(50 + w, 82 - h * 0.4, 50 + w, 82); g.quadraticCurveTo(50, 96, 50 - w, 82); g.fill(); } });
  cell('makam', () => { for (const [x, y, s] of [[28, 92, 0.8], [54, 95, 1], [76, 91, 0.75]]) { g.fillStyle = '#9ba1a6'; g.beginPath(); g.roundRect(x - 9 * s, y - 30 * s, 18 * s, 30 * s, [9 * s, 9 * s, 0, 0]); g.fill(); rect(x + 3 * s, y - 24 * s, 6 * s, 24 * s, '#787f86'); } });
  cell('lumbung', () => { line('#5c3f22', 6, 28, 95, 28, 74); line('#5c3f22', 6, 72, 95, 72, 74); rect(20, 46, 60, 30, '#b98545'); for (let k = 0; k < 6; k++) line('#8a5d2c', 2, 25 + k * 10, 46, 25 + k * 10, 76); g.fillStyle = '#cda24e'; g.beginPath(); g.moveTo(12, 50); g.quadraticCurveTo(50, 0, 88, 50); g.fill(); rect(42, 54, 16, 22, '#5a3a1c'); });
  cell('kincir', () => { rect(52, 44, 34, 50, '#a4764a'); roof('#6d4a2c', '#533620', 52, 86, 26, 46, 5); g.strokeStyle = '#5d3f22'; g.lineWidth = 5; g.beginPath(); g.arc(36, 66, 26, 0, 6.3); g.stroke(); for (let k = 0; k < 8; k++) line('#7d5730', 3.4, 36, 66, 36 + Math.cos(k * 0.785) * 29, 66 + Math.sin(k * 0.785) * 29); });
  cell('kincir_angin', () => { poly('#e3d9c6', 38, 95, 43, 42, 57, 42, 62, 95); poly('#c2b59d', 52, 95, 51, 42, 57, 42, 62, 95); roof('#93472f', '#74321f', 43, 57, 30, 44, 3); rect(46, 80, 8, 15, '#5a3a1c'); });
  cell('baling', () => { for (let k = 0; k < 4; k++) { g.save(); g.translate(50, 50); g.rotate(k * Math.PI / 2 + 0.3); rect(-1.5, -42, 3, 42, '#5a4630'); rect(1, -42, 9, 30, '#f7f1e2'); line('#a8987a', 1, 1, -32, 10, -32); line('#a8987a', 1, 1, -22, 10, -22); g.restore(); } circ(50, 50, 4, '#5a4630'); });
  cell('balai', () => { rect(12, 88, 76, 7, '#cfc8ba'); rect(16, 82, 68, 7, '#e4decf'); for (let k = 0; k < 5; k++) { rect(19 + k * 14, 46, 7, 37, '#f3eee2'); rect(23 + k * 14, 46, 3, 37, '#c9c1b0'); } rect(14, 40, 72, 7, '#e4decf'); poly('#f5f0e4', 10, 40, 50, 14, 90, 40); poly('#d2a645', 26, 37, 50, 21, 74, 37); });
  cell('pabrik', () => { rect(16, 24, 11, 50, '#8f4a37'); rect(32, 14, 11, 60, '#a3563f'); rect(16, 24, 11, 5, '#5b2d20'); rect(32, 14, 11, 5, '#5b2d20'); rect(10, 60, 80, 35, '#a1614a'); for (let k = 0; k < 3; k++) poly('#6f7880', 44 + k * 15, 61, 44 + k * 15, 46, 59 + k * 15, 61); for (let k = 0; k < 6; k++) rect(16 + k * 12, 70, 7, 9, '#ffd98a'); rect(44, 82, 14, 13, '#3d2a22'); });
  cell('antena', () => { line('#c9d0d6', 3.4, 36, 95, 50, 14); line('#9aa3ab', 3.4, 64, 95, 50, 14); for (let k = 0; k < 5; k++) { const y = 84 - k * 14, w = 11.5 - k * 2.1; line('#b4bcc3', 2.2, 50 - w, y, 50 + w, y - 9); line('#b4bcc3', 2.2, 50 + w, y, 50 - w, y - 9); } circ(50, 12, 4, '#ff4a3c'); });
  cell('surya', () => { for (const [x, y] of [[8, 70], [40, 76], [24, 88]]) { poly('#27497e', x, y + 6, x + 8, y - 10, x + 46, y - 10, x + 38, y + 6); line('#86b4ee', 1.4, x + 4, y - 2, x + 42, y - 2); for (let k = 1; k < 4; k++) line('#86b4ee', 1.2, x + k * 9.5, y + 6, x + 8 + k * 9.5, y - 10); } });
  cell('pustaka', () => { rect(18, 46, 64, 49, '#b88a5c'); rect(58, 46, 24, 49, '#94693f'); roof('#3f5f52', '#2d483d', 18, 82, 20, 50, 6); for (const x of [25, 66]) { g.fillStyle = '#ffe09a'; g.beginPath(); g.roundRect(x, 58, 11, 24, [6, 6, 0, 0]); g.fill(); } rect(43, 66, 14, 29, '#51331c'); poly('#fff', 40, 40, 50, 43, 60, 40, 60, 32, 50, 35, 40, 32); });

  // --- kendaraan ---
  cell('gerobak', () => { rect(24, 60, 46, 18, '#a87339'); rect(24, 60, 46, 4, '#cf9a55'); line('#7a5128', 4, 70, 74, 92, 68); for (const x of [34, 60]) { circ(x, 84, 11, '#5c3b1d'); circ(x, 84, 7, '#b98a50'); circ(x, 84, 2.4, '#3c2612'); } });
  cell('kereta', () => { rect(8, 48, 32, 36, '#8f2d28'); rect(14, 54, 18, 13, '#ffe3a0'); rect(5, 43, 38, 6, '#2f3338'); g.fillStyle = '#3a4a55'; g.beginPath(); g.roundRect(38, 58, 50, 26, 8); g.fill(); rect(42, 61, 42, 4, '#6d8290'); rect(72, 40, 9, 20, '#23292e'); rect(69, 38, 15, 5, '#c9a24a'); poly('#c9a24a', 86, 84, 97, 92, 80, 92); for (const x of [18, 34, 52, 70]) { circ(x, 88, 8, '#1f2326'); circ(x, 88, 4, '#b5402f'); } });
  for (const [k, c, d] of [[0, '#d8412f', '#9f2a1d'], [1, '#2f78c9', '#1d5595']]) cell(`mobil${k}`, () => { g.fillStyle = c; g.beginPath(); g.roundRect(12, 66, 76, 20, 8); g.fill(); poly(d, 26, 67, 36, 50, 64, 50, 76, 67); poly('#cfeaf8', 31, 66, 39, 53, 49, 53, 49, 66); poly('#cfeaf8', 52, 66, 52, 53, 62, 53, 71, 66); for (const x of [30, 70]) { circ(x, 86, 9, '#20242a'); circ(x, 86, 4, '#c9d0d6'); } circ(86, 73, 3, '#fff3b0'); });
  cell('perahu', () => { g.fillStyle = '#80522a'; g.beginPath(); g.moveTo(12, 72); g.quadraticCurveTo(50, 102, 88, 72); g.fill(); rect(14, 70, 72, 5, '#b27d45'); line('#c9a26a', 3, 60, 58, 82, 92); });
  cell('layar', () => { line('#5d3f22', 4, 50, 78, 50, 10); poly('#fbf5e6', 53, 14, 53, 66, 86, 66); poly('#e2d6bb', 47, 22, 47, 66, 20, 66); g.fillStyle = '#7a4a26'; g.beginPath(); g.moveTo(14, 74); g.quadraticCurveTo(50, 104, 88, 74); g.fill(); rect(14, 72, 74, 5, '#c08a4e'); poly('#d8412f', 50, 10, 66, 14, 50, 19); });
  cell('pesawat', () => { poly('#b9c6d2', 46, 52, 30, 86, 42, 86, 62, 54); poly('#d5dee7', 48, 46, 34, 18, 45, 18, 64, 46); g.fillStyle = '#f6f9fc'; g.beginPath(); g.ellipse(52, 50, 42, 8, 0, 0, 6.3); g.fill(); poly('#d8412f', 12, 50, 4, 32, 14, 32, 26, 48); for (let k = 0; k < 6; k++) circ(38 + k * 8, 48, 1.8, '#3b5a75'); });
  cell('roket', () => { poly('#d8412f', 38, 70, 24, 90, 40, 84); poly('#a82d1f', 62, 70, 76, 90, 60, 84); g.fillStyle = '#f2f5f8'; g.beginPath(); g.moveTo(50, 6); g.quadraticCurveTo(70, 38, 62, 84); g.lineTo(38, 84); g.quadraticCurveTo(30, 38, 50, 6); g.fill(); poly('#d8412f', 50, 6, 59, 26, 41, 26); circ(50, 44, 7, '#3d6b94'); poly('#ffae2e', 42, 85, 50, 100, 58, 85); });
  cell('satelit', () => { rect(4, 40, 32, 18, '#2c5698'); rect(64, 40, 32, 18, '#2c5698'); for (let k = 1; k < 4; k++) { line('#8ab6f0', 1.4, 4 + k * 8, 40, 4 + k * 8, 58); line('#8ab6f0', 1.4, 64 + k * 8, 40, 64 + k * 8, 58); } line('#aab', 4, 36, 49, 64, 49); rect(40, 36, 20, 27, '#e2c064'); ell(50, 70, 11, 5, '#eef2f5'); });

  // --- hamparan tanah ---
  [['#77603a', '#92a04a', null], ['#5f6b2e', '#5d9a35', '#8bcb50'], ['#7a5a2c', '#d8a93c', '#f5d674'], ['#7b6a58', '#e8eef4', null]].forEach(([a, b, c], s) => cell(`ladang${s}`, () => { g.fillStyle = a; g.beginPath(); g.roundRect(4, 18, 92, 64, 16); g.fill(); for (let k = 0; k < 7; k++) { rect(8, 23 + k * 8.4, 84, 4.6, b); if (c) for (let j = 0; j < 14; j++) circ(11 + j * 6 + rnd() * 2, 24 + k * 8.4, 2, c); } }));
  cell('hangus', () => { const q = g.createRadialGradient(50, 50, 8, 50, 50, 48); q.addColorStop(0, 'rgba(25,18,12,.85)'); q.addColorStop(0.7, 'rgba(35,26,18,.6)'); q.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = q; g.fillRect(0, 0, 100, 100); });
  cell('jalan0', () => { rect(0, 26, 100, 48, 'rgba(158,124,80,.85)'); for (let k = 0; k < 40; k++) circ(rnd() * 100, 28 + rnd() * 44, 2.4, k % 2 ? '#b8956a' : '#84643f'); });
  cell('jalan1', () => { rect(0, 18, 100, 64, '#8d9094'); rect(0, 24, 100, 52, '#4c5157'); rect(18, 47, 60, 6, '#f3d774'); });
  cell('rel', () => { for (let k = 0; k < 6; k++) rect(3 + k * 17, 22, 8, 56, '#5a3f28'); rect(0, 32, 100, 6, '#c4ccd2'); rect(0, 62, 100, 6, '#c4ccd2'); });

  // --- cahaya & partikel ---
  const soft = (name, stops) => cell(name, () => { const q = g.createRadialGradient(50, 50, 0, 50, 50, 48); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, 100, 100); });
  soft('cahaya', [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
  soft('asap', [[0, 'rgba(255,255,255,.75)'], [0.6, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]);
  cell('cincin', () => { g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.beginPath(); g.arc(50, 50, 44, 0, 6.3); g.stroke(); });
  const EMO = new Set(['❤️', '👶', '🕯️', '💡', '🏕️', '⭐', '🏛️', '🌧️', '🌾', '💚', '⚡', '⚖️', '⏳', ...Object.values(ACTS).map(a => a.icon), ...TECHS.map(t => t.icon)]);
  for (const e of EMO) if (A.n < per * per) cell(e, () => { g.font = '72px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 50, 54); });
  return cv;
}
