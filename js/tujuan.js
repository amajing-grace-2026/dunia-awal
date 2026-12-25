// ===== Dunia Awal — tujuan bermain: watak desa, keluarga favorit, misi, Buku Dunia =====
'use strict';

const NOTE = []; // kabar kecil untuk antarmuka: {i, a, b, c}
function note(i, a, b, c, kind) { NOTE.push({ i, a, b, c, kind }); if (NOTE.length > 30) NOTE.shift(); }

function goalInit() {
  S.goals = { act: [], done: [], miss: 0, stars: 0, last: {}, next: 0, chain: 0 };
  S.fav = null;
}

// ===== watak desa: terbentuk dari keputusan, kekuatan yang dipakai, dan sifat warganya =====
const WATAK = {
  damai: { icon: '🕊️', name: 'Penuh damai', kin: 'kin', desc: 'Jarang bertengkar dan saling merawat.', m: { ribut: 0.5, sakit: 0.88 } },
  berani: { icon: '🛡️', name: 'Pemberani', kin: 'bra', desc: 'Hasil buruan melimpah, tetapi mudah berselisih.', m: { pangan: 1.15, ribut: 1.35 } },
  ilmu: { icon: '📜', name: 'Pencinta ilmu', kin: 'cur', desc: 'Penemuan datang lebih cepat.', m: { ilmu: 1.35 } },
  alam: { icon: '🌳', name: 'Penjaga alam', kin: '', desc: 'Hidup selaras dengan hutan: sehat dan cukup pangan.', m: { sakit: 0.8, pangan: 1.07 } },
  riang: { icon: '🎉', name: 'Suka pesta', kin: 'soc', desc: 'Banyak bayi dan tawa, lumbung lebih cepat kosong.', m: { bayi: 1.2, pangan: 0.94 } },
  rajin: { icon: '🧺', name: 'Pekerja keras', kin: 'str', desc: 'Lumbung selalu terisi.', m: { pangan: 1.13 } },
};
const CH_OPT = { rumah: ['rajin', 'berani', 'damai'], bintang: ['ilmu', 'riang'], anakhewan: ['damai', 'rajin', 'alam'], dingin: ['rajin', 'rajin', 'riang'], lapar: ['berani', 'rajin', 'berani'],
  maling: ['damai', 'rajin', 'berani'], coba: ['ilmu', 'ilmu', 'damai'], wabah: ['rajin', 'damai'], hutan: ['rajin', 'alam'], pemimpin: ['berani', 'damai'], ujung: ['berani', 'damai'],
  anak: ['ilmu', 'riang'], panen: ['riang', 'damai', 'ilmu'], dua: ['damai', 'damai', 'berani'], asap: ['rajin', 'alam', 'ilmu'],
  mataair: ['damai', 'rajin', 'ilmu'], cinta: ['riang', 'damai'], lomba: ['berani', 'riang', 'ilmu'], wasiat: ['ilmu', 'damai'], gua: ['berani', 'rajin', 'alam'], pasar: ['rajin', 'ilmu', 'berani'], serigala: ['berani', 'alam', 'rajin'], lampu: ['ilmu', 'alam'] };
const CH_POW = { hujan: 'alam', subur: 'rajin', sembuh: 'damai', ilham: 'ilmu', kasih: 'riang', badai: 'berani' };
const CH_BASE = { damai: 0.75, berani: 0.62, ilmu: 0.72, riang: 0.67, rajin: 0.62 }; // sifat bawaan Adam & Hawa
const CH_NEED = 3;
function addCh(v, k, n) { if (!v || !k) return; if (!v.alive) v = S.villages[S.villages.length - 1]; v.ch = v.ch || {}; v.ch[k] = Math.min(9, (v.ch[k] || 0) + n); setWatak(v); }
function setWatak(v) {
  const a = Object.entries(v.ch || {}).sort((x, y) => y[1] - x[1]); if (!a.length || a[0][1] < CH_NEED || a[0][0] === v.watak) return;
  if (v.watak && (a[0][1] < (v.ch[v.watak] || 0) + 0.6 || S.day - (v.watakAt || 0) < 4 * YEAR_DAYS)) return;
  const w = WATAK[a[0][0]], old = v.watak; v.watak = a[0][0]; v.watakAt = S.day; modsApply();
  log('desa', `${w.icon} ${v.name} ${old ? 'berubah dan kini' : 'mulai'} dikenal sebagai desa yang ${w.name.toLowerCase()}. ${w.desc}`, 3, true);
  collect('w_' + v.watak);
}
function chYear() { // sifat warga pelan-pelan membentuk watak desanya
  for (const v of S.villages) {
    if (!v.alive || v.pop < 4) continue;
    v.ch = v.ch || {}; for (const k in v.ch) v.ch[k] *= 0.97;
    const f = folk(v).filter(h => ageY(h) >= 14); if (!f.length) continue;
    const k = top1(Object.keys(CH_BASE), x => f.reduce((s, h) => s + h.traits[WATAK[x].kin], 0) / f.length - CH_BASE[x]);
    v.ch[k] = Math.min(9, (v.ch[k] || 0) + 0.2); setWatak(v);
  }
}

// ===== Buku Dunia: koleksi yang tetap ada walau dunianya berganti =====
const BOOK = { has: {}, dirty: false };
function collect(k) {
  if (BOOK.has[k]) return false;
  BOOK.has[k] = yearOf(S.day); BOOK.dirty = true;
  const r = RARE_[k.slice(2)]; if (k[0] === 'r' && r) note(r.icon, 'Kisah langka masuk Buku Dunia', r.name, r.hint);
  return true;
}
const clans = () => S.fav ? S.fav.line.length : 0;
const RARE = [
  { id: 'gen5', icon: '👶', name: 'Cicit pertama', hint: 'Generasi ke-5 lahir', on: () => S.stats.maxGen >= 5 },
  { id: 'gen12', icon: '🌳', name: 'Pohon yang rimbun', hint: 'Generasi ke-12 lahir', on: () => S.stats.maxGen >= 12 },
  { id: 'tua75', icon: '👴', name: 'Rambut putih', hint: 'Seseorang hidup lebih dari 75 tahun', on: () => S.alive.some(h => ageY(h) >= 75) },
  { id: 'tua90', icon: '🧙', name: 'Saksi sejarah', hint: 'Seseorang hidup lebih dari 90 tahun', on: () => S.alive.some(h => ageY(h) >= 90) },
  { id: 'kembar', icon: '👯', name: 'Dua sekaligus', hint: 'Bayi kembar lahir di antara keturunan Adam dan Hawa' },
  { id: 'anak8', icon: '👪', name: 'Rumah yang ramai', hint: 'Seseorang punya 8 anak', on: () => S.alive.some(h => h.kids.length >= 8) },
  { id: 'penemu2', icon: '💡', name: 'Pikiran yang tak pernah tidur', hint: 'Satu orang menemukan 2 hal', on: () => S.alive.some(h => h.inventions.length >= 2) },
  { id: 'genting', icon: '🕯️', name: 'Dari ujung tanduk', hint: 'Manusia nyaris habis, lalu bangkit kembali', on: () => S.frailAt && !S.frail && popCount() >= 24 },
  { id: 'pop100', icon: '🏘️', name: 'Seratus suara', hint: 'Penduduk mencapai 100 jiwa', on: () => popCount() >= 100 },
  { id: 'pop300', icon: '🌆', name: 'Dunia yang penuh', hint: 'Penduduk mencapai 300 jiwa', on: () => popCount() >= 300 },
  { id: 'desa5', icon: '🏕️', name: 'Lima cahaya di malam hari', hint: 'Lima desa berdiri bersamaan', on: () => S.villages.filter(v => v.alive).length >= 5 },
  { id: 'hantu', icon: '🏚️', name: 'Desa yang ditinggalkan', hint: 'Sebuah desa menjadi kosong', on: () => S.villages.some(v => !v.alive) },
  { id: 'damai', icon: '🕊️', name: 'Tangan yang bersih', hint: 'Seratus tahun tanpa seorang pun dibunuh', on: () => yearOf(S.day) > 100 && !S.stats.firstOf.bunuh },
  { id: 'bencana', icon: '🌋', name: 'Ditempa bencana', hint: 'Bertahan melewati 25 bencana', on: () => S.stats.disasters.length >= 25 },
  { id: 'kuasa', icon: '⚡', name: 'Enam jurus langit', hint: 'Memakai keenam kekuatan di satu dunia', on: () => POWERS.every(p => S.guard.used[p.id]) },
  { id: 'putus10', icon: '⚖️', name: 'Hakim yang didengar', hint: 'Mengambil 10 keputusan sendiri di satu dunia', on: () => S.guard.hist.filter(h => !h.auto).length >= 10 },
  { id: 'misi10', icon: '🎯', name: 'Janji yang ditepati', hint: 'Menyelesaikan 10 misi di satu dunia', on: () => S.goals.done.length >= 10 },
  { id: 'waris4', icon: '👑', name: 'Garis yang tak putus', hint: 'Keluarga favorit diwariskan sampai kepala keluarga ke-4', on: () => clans() >= 4 },
  { id: 'waris8', icon: '🏛️', name: 'Wangsa abadi', hint: 'Keluarga favorit diwariskan sampai kepala keluarga ke-8', on: () => clans() >= 8 },
  { id: 'warna3', icon: '🎭', name: 'Tiga wajah dunia', hint: 'Tiga watak desa berbeda hidup bersamaan', on: () => new Set(S.villages.filter(v => v.alive && v.watak).map(v => v.watak)).size >= 3 },
];
const RARE_ = Object.fromEntries(RARE.map(r => [r.id, r]));
function bookPages() {
  return [
    ['Kisah langka', RARE.map(r => ['r_' + r.id, r.icon, r.name, r.hint])],
    ['Watak desa', Object.entries(WATAK).map(([k, w]) => ['w_' + k, w.icon, w.name, w.desc])],
    ['Jalan yang kamu pilih', CHOICES.flatMap(c => c.o.map((o, i) => ['p_' + c.id + i, '⚖️', o[0], o[1]]))],
    ['Zaman', ERAS.map(e => ['e_' + e.id, '🏛️', e.name, e.need.length ? 'Butuh ' + e.need.map(n => TECH[n].name).join(', ') : 'Awal segalanya'])],
    ['Penemuan', TECHS.map(t => ['t_' + t.id, t.icon, t.name, 'Ditemukan manusia di duniamu'])],
  ];
}
const bookCount = () => { let n = 0, t = 0; for (const [, a] of bookPages()) for (const x of a) { t++; if (BOOK.has[x[0]]) n++; } return [n, t]; };
function bookCheck() {
  for (const id of S.tech) collect('t_' + id);
  for (const e of ERAS) if (e.need.every(has)) collect('e_' + e.id);
  for (const r of RARE) if (r.on && !BOOK.has['r_' + r.id] && r.on()) collect('r_' + r.id);
}

// ===== keluarga favorit: satu garis keturunan yang diikuti turun-temurun =====
const kin = h => h ? h.kids.map(id => S.byId.get(id)).filter(k => k && k.alive) : [];
function favFolk() { // kepala keluarga, pasangan, anak, cucu
  const h = S.fav && !S.fav.end && S.byId.get(S.fav.head); if (!h) return [];
  const a = new Set([h]); const p = S.byId.get(h.partner); if (p && p.alive) a.add(p);
  for (const k of h.kids.map(id => S.byId.get(id))) if (k) { if (k.alive) a.add(k); for (const c of kin(k)) a.add(c); }
  return [...a].filter(x => x.alive);
}
function favRefresh() {
  const a = favFolk(), h = S.byId.get(S.fav.head); S.favIds = new Set(a.map(x => x.id));
  S.favNear = new Set([h.id, h.partner, ...h.kids]); // lingkar dekat: kabarnya selalu diberitakan
}
function favSet(id) {
  const h = S.byId.get(id); if (!h || !h.alive) return false;
  S.fav = { head: id, start: S.day, line: [{ id, name: h.name, from: S.day }], end: 0, born: 0, bless: 0 };
  favRefresh(); log('favorit', `⭐ Kamu mulai mengikuti keluarga ${h.name}. Kabar mereka akan selalu sampai kepadamu.`, 3, true);
  return true;
}
// true bila peristiwa ini milik keluarga favorit dan sudah diberitakan khusus
function favNews(ids, text, must) {
  if (!S.fav || S.fav.end || !S.favNear || !ids.some(i => i && S.favNear.has(i))) return false;
  const h = S.byId.get(S.fav.head), inti = must || ids.includes(h.id) || (h.partner && ids.includes(h.partner));
  if (inti || !(S.auto || fast()) || Math.abs(S.real - (S.favAt ?? -99)) > 12) { log('favorit', '⭐ ' + text, 3, true); if (!inti) S.favAt = S.real; }
  favRefresh(); return true;
}
function favHeir(h) { // dipanggil setelah seseorang wafat
  const F = S.fav; if (!F || F.end || F.head !== h.id) return;
  const eld = a => a.filter(x => x && x.alive).sort((a, b) => a.born - b.born)[0];
  const par = S.byId.get(h.father) || S.byId.get(h.mother);
  const n = eld(kin(h)) || eld(h.kids.flatMap(id => kin(S.byId.get(id)))) || eld(kin(par).filter(x => x !== h)) || eld(kin(par && S.byId.get(par.father)).flatMap(kin));
  F.line[F.line.length - 1].to = S.day;
  if (!n) { F.end = S.day; S.favIds = S.favNear = new Set(); log('favorit', `⭐ Garis keluarga ${F.line[0].name} berakhir setelah ${F.line.length} kepala keluarga. Kisah mereka tetap dikenang.`, 3, true); return; }
  F.head = n.id; F.line.push({ id: n.id, name: n.name, from: S.day }); favRefresh();
  const a = Math.floor(ageY(n)); log('favorit', `⭐ ${n.name} (${a} tahun) kini menjadi kepala keluarga, menggantikan ${h.name}${a < 14 ? '. Ia masih kecil, tetapi seluruh keluarga mendampinginya' : ''}.`, 3, true);
  fx('nikah', n, `⭐ ${n.name}, kepala keluarga ke-${F.line.length}`);
}
function favPicks() { // calon yang menarik untuk diikuti
  return S.alive.filter(h => ageY(h) >= 14 && ageY(h) < 45).map(h => [h, kin(h).length * 1.2 + (h.partner ? 1 : 0) + h.inventions.length * 2 + (h.leader ? 2 : 0) + h.traits.cur + h.traits.bra]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
}
const BLESS = 15;
function favBless() {
  const G = S.guard, a = favFolk(); if (!a.length || S.over || S.choice || G.energy < BLESS) return false;
  G.energy -= BLESS; S.fav.bless++;
  for (const h of a) { h.sick = null; h.injured = 0; h.health = 1; h.grief *= 0.3; h.fear = 0; h.happy = Math.min(1, h.happy + 0.3); }
  for (const hh of new Set(a.map(h => S.households.get(h.hh)))) if (hh) hh.food += hhNeed(hh) * 12;
  const h = S.byId.get(S.fav.head); log('favorit', `⭐ Restumu turun atas keluarga ${h.name}. Yang sakit pulih dan lumbung mereka terisi.`, 3, true);
  S.pT = -99; fx('kuasa', h, `⭐ Restu untuk keluarga ${h.name}`, { icon: '⭐' }); return true;
}

// ===== misi =====
const vAlive = c => S.villages[c.vil] && S.villages[c.vil].alive;
const avgHappy = v => { const f = folk(v); return f.length ? f.reduce((s, h) => s + h.happy, 0) / f.length : 0; };
const badDeaths = () => (S.stats.causes.buas || 0) + (S.stats.causes.tikai || 0);
// alur utama: berurutan, tanpa batas waktu
const CHAIN = [
  { icon: '👶', name: 'Keluarga pertama', desc: 'Dampingi Adam dan Hawa sampai ada 5 jiwa', val: () => popCount() / 5 },
  { icon: '🔥', name: 'Cahaya di malam hari', desc: 'Manusia menguasai api', tech: ['api'] },
  { icon: '👨‍👩‍👧', name: 'Cucu', desc: 'Generasi ke-4 lahir', val: () => S.stats.maxGen / 4 },
  { icon: '👪', name: 'Dua puluh jiwa', desc: 'Penduduk mencapai 20 jiwa', val: () => popCount() / 20 },
  { icon: '🏹', name: 'Pemburu ulung', desc: 'Manusia menemukan busur dan panah', tech: ['busur'] },
  { icon: '🏕️', name: 'Tanah baru', desc: 'Dua desa hidup bersamaan', val: () => S.villages.filter(v => v.alive).length / 2 },
  { icon: '🌾', name: 'Benih pertama', desc: 'Manusia mengenal pertanian', tech: ['pertanian'] },
  { icon: '🏘️', name: 'Seratus jiwa', desc: 'Penduduk mencapai 100 jiwa', val: () => popCount() / 100 },
  { icon: '🥉', name: 'Logam pertama', desc: 'Manusia melebur tembaga', tech: ['tembaga'] },
  { icon: '🗺️', name: 'Lima desa', desc: 'Lima desa hidup bersamaan', val: () => S.villages.filter(v => v.alive).length / 5 },
  { icon: '✍️', name: 'Kata yang abadi', desc: 'Manusia menemukan tulisan', tech: ['tulisan'] },
  { icon: '⚔️', name: 'Zaman besi', desc: 'Manusia menempa besi', tech: ['besi'] },
  { icon: '🌆', name: 'Tiga ratus jiwa', desc: 'Penduduk mencapai 300 jiwa', val: () => popCount() / 300 },
  { icon: '📖', name: 'Buku untuk semua', desc: 'Manusia menemukan mesin cetak', tech: ['cetak'] },
  { icon: '🏭', name: 'Uap dan baja', desc: 'Manusia membangun mesin uap', tech: ['mesin_uap'] },
  { icon: '💡', name: 'Malam yang terang', desc: 'Manusia menjinakkan listrik', tech: ['listrik'] },
  { icon: '🛰️', name: 'Melihat dari langit', desc: 'Manusia meluncurkan satelit', tech: ['satelit'] },
];
for (const m of CHAIN) if (m.tech) m.val = () => { const t = m.tech[0], r = (S.research || {})[t]; return has(t) ? 1 : r ? Math.min(0.97, r.p / techCost(TECH[t]) / r.need) : 0; };
// misi sampingan: muncul sesuai keadaan dunia, ada batas waktunya, dan tidak ada hukuman bila terlewat
const SIDE = [
  { id: 'tumbuh', icon: '🏡', y: 14, on() { const v = anyV(6); return v ? { vil: v.id, n: Math.ceil(folk(v).length * 1.3 + 1) } : null; }, name: c => `Besarkan ${S.villages[c.vil].name}`, desc: c => `Penduduknya mencapai ${c.n} jiwa. Coba kekuatan Kasih.`, val: c => folk(S.villages[c.vil]).length / c.n },
  { id: 'bahagia', icon: '😊', y: 8, on() { const v = anyV(4, x => avgHappy(x) < 0.74); return v ? { vil: v.id, a: avgHappy(v), n: Math.min(0.82, avgHappy(v) + 0.09) } : null; }, name: c => `Senyum untuk ${S.villages[c.vil].name}`, desc: () => 'Naikkan kebahagiaan warganya. Kasih atau pesta bisa membantu.', val: c => (avgHappy(S.villages[c.vil]) - c.a + 0.02) / (c.n - c.a + 0.02) },
  { id: 'lumbung', icon: '🧺', y: 8, on() { const v = anyV(4, x => foodDays(x) < 14); return v ? { vil: v.id, n: Math.round(foodDays(v) + 9) } : null; }, name: c => `Lumbung ${S.villages[c.vil].name}`, desc: c => `Simpan makanan untuk ${c.n} hari. Coba kekuatan Subur.`, val: c => foodDays(S.villages[c.vil]) / c.n },
  { id: 'bayi', icon: '👶', y: 6, on: () => popCount() >= 6 ? { b: S.stats.born, n: Math.max(2, Math.round(popCount() * 0.2)) } : null, name: () => 'Tangis bayi', desc: c => `${c.n} bayi lahir di dunia`, val: c => (S.stats.born - c.b) / c.n },
  { id: 'aman', icon: '🛡️', y: 6, hold: 1, on: () => popCount() >= 8 ? { b: badDeaths() } : null, name: () => 'Tahun-tahun aman', desc: () => 'Tak ada yang tewas karena binatang buas atau pertikaian. Badai mengusir pemangsa.', bad: c => badDeaths() > c.b },
  { id: 'seni', icon: '🎨', y: 6, on: () => S.stats.arts > 5 && popCount() >= 8 ? { b: S.stats.arts, n: Math.max(6, Math.round(S.stats.arts / Math.max(4, yearOf(S.day)) * 7)) } : null, name: () => 'Musim berkarya', desc: c => `Warga membuat ${c.n} karya seni baru`, val: c => (S.stats.arts - c.b) / c.n },
  { id: 'temu', icon: '💡', y: 12, on: () => S.availTechs.length ? { b: S.tech.size } : null, name: () => 'Gagasan baru', desc: () => 'Dapatkan satu penemuan baru. Ilham mempercepatnya.', val: c => S.tech.size - c.b },
  { id: 'putus', icon: '⚖️', y: 40, on: () => ({ b: mine() }), name: () => 'Suara Penjaga', desc: () => 'Ambil 2 keputusan sulit sendiri, jangan sampai waktunya habis', val: c => (mine() - c.b) / 2 },
  { id: 'kuasa', icon: '⚡', y: 30, on: () => ({ b: S.guard.casts }), name: () => 'Tangan dari langit', desc: () => 'Pakai 2 kekuatan alam', val: c => (S.guard.casts - c.b) / 2 },
  { id: 'watak', icon: '🎭', y: 40, on() { const v = anyV(5, x => !x.watak); if (!v) return null; return { vil: v.id }; }, name: c => `Jati diri ${S.villages[c.vil].name}`, desc: () => 'Bentuk watak desa ini lewat keputusan dan kekuatanmu', val: c => { const v = S.villages[c.vil]; return v.watak ? 1 : Math.min(0.97, Math.max(0, ...Object.values(v.ch || {})) / CH_NEED); } },
  { id: 'cucu', icon: '⭐', y: 25, on: () => S.fav && !S.fav.end ? { n: favFolk().length + 2 } : null, name: () => 'Keluarga yang tumbuh', desc: c => `Keluarga favoritmu beranggotakan ${c.n} orang`, val: c => favFolk().length / c.n },
  { id: 'restu', icon: '🙏', y: 30, on: () => S.fav && !S.fav.end ? { b: S.fav.bless } : null, name: () => 'Restu Penjaga', desc: () => 'Beri restu kepada keluarga favoritmu', val: c => S.fav ? S.fav.bless - c.b : 0 },
];
const SIDE_ = Object.fromEntries(SIDE.map(m => [m.id, m]));
function mine() { return S.guard.hist.reduce((n, h) => n + !h.auto, 0) + (S.guard.cut || 0); }
function goalView(o) { // bentuk siap tampil
  if (o.chain) { const m = CHAIN[o.k]; return { icon: m.icon, name: m.name, desc: m.desc, f: clamp(m.val(), 0, 1), e: 25, s: 2, main: 1 }; }
  const m = SIDE_[o.id], c = o.c, f = m.hold ? (S.day - o.day) / (o.until - o.day) : m.val(c);
  return { icon: m.icon, name: m.name(c), desc: m.desc(c), f: clamp(f, 0, 1), e: 20, s: 1, left: Math.max(0, (o.until - S.day) / YEAR_DAYS), hold: m.hold, vil: c.vil };
}
const LEVELS = [0, 3, 8, 15, 24, 35, 50, 70];
const guardLevel = () => { let l = 0; while (l + 1 < LEVELS.length && S.goals.stars >= LEVELS[l + 1]) l++; return l; };
function goalDone(o) {
  const G = S.goals, w = goalView(o), l0 = guardLevel();
  G.stars += w.s; G.done.push({ name: w.name, icon: w.icon, day: S.day }); if (G.done.length > 200) G.done.shift();
  S.guard.energy = Math.min(100, S.guard.energy + w.e);
  log('misi', `🎯 Misi selesai: ${w.icon} ${w.name}. Tenaga +${w.e}, bintang +${w.s}.`, 3, true);
  note(w.icon, 'Misi selesai', w.name, `⚡ +${w.e} tenaga · 🌟 +${w.s} bintang`);
  const l = guardLevel(); if (l > l0) { log('misi', `🌟 Kamu naik menjadi Penjaga tingkat ${l + 1}. Tenaga kini terisi ${l * 12}% lebih cepat.`, 3, true); note('🌟', 'Penjaga Dunia', `Tingkat ${l + 1}`, `Tenaga terisi ${l * 12}% lebih cepat`); }
}
function goalDay() { // tiap 5 hari
  const G = S.goals;
  for (const o of [...G.act]) {
    let end = 0;
    if (o.chain) { if (CHAIN[o.k].val() >= 1) end = 1; }
    else {
      const m = SIDE_[o.id];
      if (o.c.vil !== undefined && !vAlive(o.c)) end = 2;
      else if (m.hold) end = m.bad(o.c) ? 2 : S.day >= o.until ? 1 : 0;
      else if (m.val(o.c) >= 1) end = 1; else if (S.day >= o.until) end = 2;
    }
    if (!end) continue;
    if (end === 1) goalDone(o); else G.miss++;
    G.act.splice(G.act.indexOf(o), 1);
    if (o.chain) { G.chain = o.k + 1; G.nextMain = S.day + YEAR_DAYS; } else { G.last[o.id] = S.day; G.next = S.day + Math.round((end === 1 ? 3 : 1) * YEAR_DAYS); }
  }
  if (!G.act.some(o => o.chain) && S.day >= (G.nextMain || 0)) { while (G.chain < CHAIN.length && CHAIN[G.chain].val() >= 1) G.chain++; if (G.chain < CHAIN.length) G.act.unshift({ chain: 1, k: G.chain, day: S.day }); }
  if (G.act.filter(o => !o.chain).length < 2 && S.day >= G.next) {
    const ok = SIDE.filter(m => !G.act.some(o => o.id === m.id) && S.day - (G.last[m.id] ?? -1e9) > 15 * YEAR_DAYS).map(m => [m, m.on()]).filter(x => x[1]);
    if (ok.length) { const [m, c] = pick(ok); G.act.push({ id: m.id, c, day: S.day, until: S.day + m.y * YEAR_DAYS }); G.next = S.day + YEAR_DAYS; }
  }
}
function tujuanDay() {
  if (!S.goals) goalInit();
  if (S.day % YEAR_DAYS === 200) { chYear(); bookCheck(); }
  if (S.day % 5 === 0) goalDay();
  if (S.day % 30 === 0 && S.fav && !S.fav.end) favRefresh();
}
