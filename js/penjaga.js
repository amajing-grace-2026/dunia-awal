// ===== Dunia Awal — Penjaga Dunia: kecepatan pintar, kekuatan alam, pilihan sulit, simpanan =====
'use strict';

function guardInit() {
  S.guard = { energy: 50, next: 25, hist: [], recent: [], used: {}, casts: 0 };
  S.mods = []; S.wm = {}; S.later = []; S.choice = null; S.story = [];
  goalInit(); S.holdT = 5; S.quiet = 0; S.pT = -99; S.rainHold = 0; S.stormHold = 0;
}

// ===== kecepatan pintar: melaju saat sepi, melambat saat ada peristiwa =====
const PULSE2 = new Set(['temu', 'desa', 'kuasa']);
function pulse(lv) {
  if (!S.auto || !S.guard) return;
  const gap = S.real - S.pT;
  if (gap < (lv === 1 ? 14 : 6) || (lv === 1 && popCount() > 40)) return;
  S.pT = S.real; S.quiet = 0; S.holdT = lv === 2 ? 2.6 : 1.4;
  S.autoF = Math.min(S.autoF, (lv === 2 ? 1.5 : 6) * DAY);
}
function autoStep(dt) {
  if (S.holdT > 0) { S.holdT -= dt; return; }
  S.quiet += dt;
  const cap = popCount() < 30 ? 220 : 365;
  S.autoF += (DAY * Math.min(cap, 12 * Math.pow(2, S.quiet / 0.8)) - S.autoF) * Math.min(1, dt * 2.5);
}

// ===== pengaruh sementara =====
// k: pangan (hasil makanan), sakit (peluang sakit), bayi (kesuburan), ribut (pertengkaran), ilmu (penelitian; seluruh dunia)
const vmod = (v, k) => (v.m && v.m[k]) || 1;
const wmod = k => S.wm[k] || 1;
function addMod(v, k, m, years) { S.mods.push({ vil: v ? v.id : -1, k, m, until: S.day + Math.round(years * YEAR_DAYS) }); modsApply(); }
function modsApply() {
  S.wm = {}; for (const v of S.villages) v.m = null;
  for (const v of S.villages) if (v.alive && v.watak) v.m = { ...WATAK[v.watak].m };
  for (const o of S.mods) {
    if (o.vil < 0) S.wm[o.k] = clamp((S.wm[o.k] || 1) * o.m, 0.4, 2);
    else { const v = S.villages[o.vil]; v.m = v.m || {}; v.m[o.k] = clamp((v.m[o.k] || 1) * o.m, 0.3, 2.2); }
  }
}
const later = (years, id, c) => S.later.push({ day: S.day + Math.round(years * YEAR_DAYS), id, c });
function guardDay() {
  if (S.rainHold > 0) {
    const w = S.weather; S.rainHold--; const st = S.stormHold > 0; if (st) S.stormHold--;
    w.type = w.temp <= 1 ? (st ? 'badai salju' : 'salju') : st ? 'badai' : 'hujan'; w.cloud = st ? 1 : 0.8;
  }
  if (S.mods.length && S.mods.some(o => o.until <= S.day)) { S.mods = S.mods.filter(o => o.until > S.day); modsApply(); }
  if (S.later.length) {
    const due = S.later.filter(o => o.day <= S.day); if (!due.length) return;
    S.later = S.later.filter(o => o.day > S.day);
    for (const o of due) {
      const v = S.villages[o.c.vil]; if (!v || !v.alive || !folk(v).length) continue; // desanya sudah tiada
      const r = LATER[o.id](o.c, v); if (!r) continue;
      log('pilihan', `↪️ Akibat keputusanmu dulu: ${r}`, 3);
      const e = S.guard.hist.find(x => x.n === o.c.n); if (e) e.after = r;
      fx('kuasa', v, `↪️ ${v.name}: akibat keputusanmu`, { icon: '⏳' });
    }
  }
}
function guardGain(t) { if (S.guard) S.guard.energy = Math.min(100, S.guard.energy + (t === 'temu' ? 6 : t === 'lahir' ? 1 : t === 'desa' ? 5 : 0)); }
function guardReal(dt) {
  const G = S.guard; G.energy = Math.min(100, G.energy + dt * 0.35 * (1 + 0.12 * guardLevel()));
  if (S.real >= G.next && !openChoice()) G.next = S.real + 12;
}

// ===== pembantu =====
const folk = v => S.alive.filter(h => h.alive && h.vil === v.id);
const homes = v => [...S.households.values()].filter(h => h.vil === v.id);
const grown = (v, f = () => true) => folk(v).filter(h => ageY(h) >= 16 && ageY(h) < 60 && f(h));
const top1 = (a, f) => a.reduce((b, h) => (!b || f(h) > f(b) ? h : b), null);
const liveVils = (n = 1) => S.villages.filter(v => v.alive && folk(v).length >= n);
const foodDays = v => { let f = 0, n = 0; for (const h of homes(v)) { f += h.food; n += h.needCache || hhNeed(h); } return f / Math.max(0.5, n); };
const giveFood = (v, days) => { for (const h of homes(v)) h.food = Math.max(0, h.food + (h.needCache || hhNeed(h)) * days); };
const mulFood = (v, m) => { for (const h of homes(v)) h.food *= m; };
const cheer = (v, d) => { for (const h of folk(v)) h.happy = clamp(h.happy + d, 0, 1); };
const hurt = (h, why) => { h.injured = 25; h.fear = 0.7; h.fearFor = why; h.health = Math.max(0.3, h.health - 0.25); };
const P = id => S.byId.get(id) || { name: 'Seseorang', traits: {}, alive: false };
// dorong penemuan yang paling dekat; ilham juga membuat zaman "siap" lebih cepat
function pushTech(frac, lead) {
  S.research = S.research || {}; S.rDay = S.rDay || {};
  updateAvailTechs();
  const prog = t => { const r = S.research[t.id]; return r ? r.p / techCost(t) / r.need : 0; };
  const t = top1(S.availTechs, x => prog(x) - x.yr / 1e5); if (!t) return null;
  const r = S.research[t.id] || (S.research[t.id] = { p: 0, acc: 0.001, lead: lead ? lead.id : S.alive[0].id, logged: 0, start: S.day, need: 0.85 + S.rnd() * 0.3 });
  r.p += techCost(t) * r.need * frac; r.gate = Math.max(0.55, (r.gate || 0.9) - frac * 0.35); if (lead) r.lead = lead.id;
  return t;
}
function moveVillage(v) {
  const s = findSite(60, 160); if (!s) return null;
  const nv = makeVillage(villageName(), s.x, s.y);
  nv.herd = v.herd; v.herd = { kambing: 0, sapi: 0, ayam: 0, kuda: 0 };
  for (const hh of homes(v)) { hh.vil = nv.id; const p = homeSpot(nv); hh.x = p.x; hh.y = p.y; hh.shelter = Math.max(0, hh.shelter - 1); hh.build = 0.5; }
  for (const h of folk(v)) { h.vil = nv.id; nv.pop++; }
  // pengaruh, akibat tertunda, dan misi ikut pindah bersama warganya
  for (const o of S.mods) if (o.vil === v.id) o.vil = nv.id;
  for (const o of S.later) for (const k of ['vil', 'w', 'nv']) if (o.c[k] === v.id) o.c[k] = nv.id;
  for (const o of S.goals.act) if (o.c && o.c.vil === v.id) o.c.vil = nv.id;
  nv.ch = v.ch; nv.watak = v.watak; nv.watakAt = v.watakAt; nv.leader = v.leader; v.leader = 0; v.pop = 0; v.alive = false; nv.epidemic = v.epidemic; modsApply();
  S.floraDirty = true;
  return nv;
}

// ===== kekuatan alam =====
const POWERS = [
  { id: 'hujan', icon: '🌧️', name: 'Hujan', cost: 20, desc: 'Mengakhiri kemarau dan menyegarkan ladang. Terlalu sering di tempat yang sama bisa banjir.', run(v) {
    S.drought = 0; S.rainHold = 12; v.forage = Math.min(1, v.forage + 0.35); v.fish = Math.min(1, v.fish + 0.3); addMod(v, 'pangan', 1.2, 0.5);
    const often = v.rainAt && S.day - v.rainAt < 300; v.rainAt = S.day;
    if (often && S.rnd() < 0.6) { flood(v); return `Hujan turun lagi di ${v.name}, tetapi tanah sudah jenuh dan air meluap.`; }
    return `Hujan yang dinanti turun di ${v.name}. Tanah kembali hijau.`; } },
  { id: 'subur', icon: '🌾', name: 'Subur', cost: 30, desc: 'Buah, ikan, dan panen melimpah selama 2 tahun.', run(v) {
    v.forage = v.game = v.fish = 1; giveFood(v, 10); addMod(v, 'pangan', 1.3, 2); return `Tanah di sekitar ${v.name} menjadi subur. Lumbung dan keranjang terisi penuh.`; } },
  { id: 'sembuh', icon: '💚', name: 'Sembuh', cost: 30, desc: 'Menyembuhkan semua yang sakit dan menghentikan wabah.', run(v) {
    let n = 0; for (const h of folk(v)) { if (h.sick || h.injured > 0) n++; h.sick = null; h.injured = 0; h.health = 1; } v.epidemic = 0; addMod(v, 'sakit', 0.5, 1);
    return n ? `${n} orang di ${v.name} pulih dalam semalam. Mereka menyebutnya keajaiban.` : `Warga ${v.name} bangun dengan tubuh segar dan kuat.`; } },
  { id: 'ilham', icon: '💡', name: 'Ilham', cost: 45, desc: 'Mimpi yang mendekatkan seseorang pada penemuan berikutnya.', run(v) {
    const h = top1(folk(v).filter(x => ageY(x) >= 10), x => x.traits.cur + x.traits.cre + S.rnd() * 0.5); if (!h) return null;
    const t = pushTech(0.3, h); if (!t) return null;
    h.thought = `terbangun dari mimpi aneh tentang ${t.name.toLowerCase()}.`; return `${h.name} dari ${v.name} bermimpi tentang ${t.icon} ${t.name}. Sejak pagi tangannya tak berhenti mencoba.`; } },
  { id: 'kasih', icon: '❤️', name: 'Kasih', cost: 25, desc: 'Menghapus duka, meredakan pertengkaran, dan menambah kelahiran.', run(v) {
    for (const h of folk(v)) { h.grief = 0; h.fear = 0; h.lonely *= 0.3; } cheer(v, 0.3); addMod(v, 'bayi', 1.5, 1); addMod(v, 'ribut', 0.4, 2); return `Kehangatan menyelimuti ${v.name}. Yang bertengkar berdamai, yang berduka tersenyum lagi.`; } },
  { id: 'badai', icon: '⚡', name: 'Badai', cost: 15, desc: 'Mengusir binatang buas dan bisa mengajarkan api. Hutan bisa ikut terbakar.', run(v) {
    S.drought = 0; S.rainHold = 4; S.stormHold = 4; S.lightning = 25; S.flash = 1; let n = 0;
    for (const a of S.animals) if (a.alive && SPEC[a.sp].pred && Math.hypot(a.x - v.x, a.y - v.y) < 380) { const p = randLand(S.world, S.rnd, t => SPEC[a.sp].biomes.includes(t), 80); if (p) { a.x = a.tx = p.x; a.y = a.ty = p.y; n++; } }
    addMod(v, 'ribut', 0.7, 1);
    if (S.rnd() < 0.2) { forestFire(v); return `Petir menyambar hutan di dekat ${v.name} dan api menjalar.`; }
    return n ? `Badai mengguncang ${v.name}. ${n} binatang buas lari menjauh.` : `Badai mengguncang ${v.name}. Semua orang menatap kilat dengan kagum.`; } },
];
const POWER = Object.fromEntries(POWERS.map(p => [p.id, p]));
function castPower(id, v) {
  const p = POWER[id], G = S.guard; if (!p || !v || !v.alive || S.over || S.choice || G.energy < p.cost) return false;
  const r = p.run(v); if (!r) return false;
  if (S.alive.some(h => !h.alive)) S.alive = S.alive.filter(h => h.alive);
  G.energy -= p.cost; G.casts++; G.used[id] = (G.used[id] || 0) + 1;
  addCh(v, CH_POW[id], 0.8);
  S.pT = -99; fx('kuasa', v, `${p.icon} ${p.name} untuk ${v.name}`, { icon: p.icon });
  log('pilihan', `${p.icon} ${r}`, 3);
  return true;
}

// ===== pilihan sulit =====
// on(): konteks bila syaratnya ada, atau null. Setiap pilihan: [teks, petunjuk, akibat(c, desa) => hasil]
const anyV = (n, f = () => true) => { const a = liveVils(n).filter(f); return a.length ? pick(a) : null; };
const CHOICES = [
  { id: 'rumah', once: 1, w: 50, on() { const v = S.villages[0]; return popCount() < 8 && v.alive ? { vil: 0 } : null; },
    q: () => ['🏞️ Tempat mencari makan', 'Adam dan Hawa menatap dunia yang luas. Ke mana sebaiknya mereka belajar mencari makan?'],
    o: [['Ke tepi danau', 'Ikan melimpah, tetapi air bisa meluap', (c, v) => { v.fish = 1; addMod(v, 'pangan', 1.2, 12); later(2 + S.rnd() * 2, 'banjir', c); return 'Mereka belajar menangkap ikan di air dangkal. Perut selalu terisi.'; }],
      ['Ke tepi hutan', 'Buah dan kayu, tetapi ada binatang buas', (c, v) => { v.forage = 1; pushTech(0.4); later(1.5 + S.rnd() * 2, 'buas', c); return 'Hutan memberi buah dan dahan. Tangan mereka cepat terampil.'; }],
      ['Tetap di taman', 'Aman dan tenang, tetapi lambat belajar', (c, v) => { cheer(v, 0.3); addMod(v, 'sakit', 0.5, 12); addMod(v, 'bayi', 1.4, 6); return 'Mereka hidup tenang di taman, saling menjaga.'; }]] },
  { id: 'bintang', w: 1, on() { const v = anyV(2); return v ? { vil: v.id } : null; },
    q: (c, v) => ['☄️ Bintang jatuh', `Cahaya terang membelah langit dan jatuh tak jauh dari ${v.name}. Semua orang gemetar.`],
    o: [['Dekati dan pelajari', 'Bisa membuka pengetahuan, bisa celaka', (c, v) => { const h = top1(grown(v), x => x.traits.bra + x.traits.cur); if (h && S.rnd() < 0.3) hurt(h, 'menyentuh batu langit yang panas'); const t = pushTech(0.35, h); return `${h ? h.name : 'Seorang warga'} membawa pulang batu langit yang aneh${t ? `. Ia jadi lebih paham soal ${t.name.toLowerCase()}` : ''}.`; }],
      ['Jadikan hari syukur', 'Warga bahagia dan rukun', (c, v) => { cheer(v, 0.3); addMod(v, 'ribut', 0.5, 5); addMod(v, 'bayi', 1.25, 2); return `Sejak malam itu, ${v.name} berkumpul dan bernyanyi setiap tahun.`; }]] },
  { id: 'anakhewan', w: 2, on() { const v = anyV(2, x => S.day > 200); return v ? { vil: v.id, k: pick(['anak kambing', 'anak serigala', 'anak kuda']) } : null; },
    q: (c, v) => ['🐾 Anak hewan tersesat', `Anak-anak ${v.name} menemukan seekor ${c.k} yang terluka dan kehilangan induknya.`],
    o: [['Rawat sampai besar', 'Memakan persediaan, hasilnya nanti', (c, v) => { giveFood(v, -2); cheer(v, 0.15); later(1 + S.rnd() * 1.5, 'jinak', c); return `${c.k[0].toUpperCase() + c.k.slice(1)} itu kini tidur di dekat perapian.`; }],
      ['Jadikan makanan', 'Kenyang malam ini', (c, v) => { giveFood(v, 6); cheer(v, -0.08); return 'Semua kenyang, tetapi anak-anak menangis sampai tertidur.'; }],
      ['Lepaskan ke hutan', 'Alam mengurus dirinya', (c, v) => { v.game = Math.min(1, v.game + 0.25); return 'Ia tertatih kembali ke hutan. Keesokan harinya terdengar lolongan jauh.'; }]] },
  { id: 'dingin', w: 3, on() { const v = anyV(2); return v && season().name === 'Gugur' ? { vil: v.id } : null; },
    q: (c, v) => ['🍂 Musim dingin mendekat', `Angin dingin mulai terasa di ${v.name}. Waktu sebelum salju tinggal sedikit.`],
    o: [['Kumpulkan makanan', 'Kenyang, tetapi rumah tak terurus', (c, v) => { giveFood(v, 25); return 'Semua tangan mengumpulkan kacang, umbi, dan ikan asap.'; }],
      ['Perkuat rumah', 'Hangat, tetapi persediaan tipis', (c, v) => { const sk = shelterKnown(); for (const h of homes(v)) if (h.shelter < sk) h.shelter++; giveFood(v, -4); addMod(v, 'sakit', 0.55, 0.7); return sk ? 'Dahan dan kulit kayu berlapis menahan angin.' : 'Mereka menumpuk daun kering dan tidur berdekatan.'; }],
      ['Pesta sebelum salju', 'Gembira sekarang, menyesal kemudian?', (c, v) => { mulFood(v, 0.6); cheer(v, 0.4); addMod(v, 'bayi', 1.6, 0.8); return 'Mereka menari sampai pagi. Persediaan berkurang banyak.'; }]] },
  { id: 'lapar', w: 9, on() { const v = liveVils(4).sort((a, b) => foodDays(a) - foodDays(b))[0]; return v && foodDays(v) < 2.5 ? { vil: v.id } : null; },
    q: (c, v) => ['🥀 Persediaan menipis', `Makanan di ${v.name} hampir habis. Anak-anak mulai lemas dan warga menunggu keputusan.`],
    o: [['Pindah ke tanah baru', 'Rumah ditinggalkan, tanah baru lebih kaya', (c, v) => { const nv = moveVillage(v); if (!nv) return 'Mereka berjalan jauh, tetapi tak menemukan tempat lebih baik dan akhirnya pulang.'; nv.forage = nv.game = nv.fish = 1; giveFood(nv, 4); addMod(nv, 'pangan', 1.25, 5); c.vil = nv.id; first('pindah' + nv.id, `${v.name} pindah dan menjadi ${nv.name}`); return `Seluruh warga ${v.name} memanggul barang dan mendirikan ${nv.name}.`; }],
      ['Bertahan dan berhemat', 'Berat sekarang, tangguh kemudian', (c, v) => { for (const h of folk(v)) h.hunger = Math.min(0.75, h.hunger + 0.15); cheer(v, -0.15); later(1.5, 'tangguh', c); return 'Jatah dibagi rata. Yang tua mendahulukan yang muda.'; }],
      ['Berburu besar-besaran', 'Cepat kenyang, hutan jadi sepi', (c, v) => { giveFood(v, 14); v.game = 0.1; const h = top1(grown(v), x => x.traits.bra); if (h && S.rnd() < 0.35) hurt(h, 'diseruduk kerbau'); later(2, 'hutansepi', c); return `Para pemburu${h ? ' dipimpin ' + h.name : ''} pulang membawa daging berlimpah.`; }]] },
  { id: 'maling', w: 3, on() { const v = anyV(12); if (!v) return null; const a = top1(grown(v), h => h.traits.agg + S.rnd() * 0.4); return a ? { vil: v.id, a: a.id } : null; },
    q: (c, v) => ['🌑 Pencuri di malam hari', `${P(c.a).name} tertangkap mencuri makanan tetangganya di ${v.name}. Warga marah.`],
    o: [['Maafkan', 'Bisa berubah, bisa mengulang', (c, v) => { P(c.a).traits.kin = Math.min(1, (P(c.a).traits.kin || 0) + 0.2); later(2, 'maaf', c); return `${P(c.a).name} menangis dan berjanji berubah.`; }],
      ['Bekerja untuk korban', 'Adil, tetapi menyisakan dendam', (c, v) => { giveFood(v, 3); P(c.a).happy = 0.2; addMod(v, 'ribut', 0.7, 6); return `${P(c.a).name} menggarap ladang tetangganya selama setahun.`; }],
      ['Usir dari desa', 'Tegas. Ia tak akan melupakannya', (c, v) => { const h = P(c.a), s = findSite(30, 200); if (!s || !h.alive) return 'Tak ada yang tega mengusirnya malam itu.'; const hh = S.households.get(h.hh), nv = makeVillage(villageName(), s.x, s.y); hh.vil = nv.id; hh.x = s.x; hh.y = s.y; hh.shelter = 0; hh.food += 10; let n = 0; for (const id of hh.members) { const m = P(id); if (m.alive) { m.vil = nv.id; n++; } } nv.pop = n; addMod(v, 'ribut', 0.5, 8); later(8, 'dendam', { ...c, vil: v.id, nv: nv.id }); return `${h.name} pergi${n > 1 ? ' membawa keluarganya' : ' seorang diri'} dan membangun ${nv.name}.`; }]] },
  { id: 'coba', w: 4, on() { const v = anyV(4); if (!v || !S.availTechs.length) return null; const a = top1(grown(v), h => h.traits.cur + h.traits.cre + S.rnd() * 0.3); return a ? { vil: v.id, a: a.id } : null; },
    q: (c, v) => ['🧪 Percobaan berbahaya', `${P(c.a).name} punya gagasan yang belum pernah dicoba siapa pun. Warga ${v.name} takut ada yang celaka.`],
    o: [['Izinkan', 'Lompatan besar atau kecelakaan', (c, v) => { const h = P(c.a); if (S.rnd() < 0.3) { hurt(h, 'percobaannya sendiri'); const t = pushTech(0.12, h); return `Percobaan itu gagal dan ${h.name} terluka${t ? `, tetapi catatannya soal ${t.name.toLowerCase()} berguna` : ''}.`; } const t = pushTech(0.45, h); h.respect += 4; return `Berhasil! ${h.name} selangkah lebih dekat ke ${t ? t.icon + ' ' + t.name : 'penemuan besar'}.`; }],
      ['Minta ia berhati-hati', 'Lambat tetapi aman', (c) => { const t = pushTech(0.12, P(c.a)); return `${P(c.a).name} mencoba sedikit demi sedikit${t ? ' menuju ' + t.name.toLowerCase() : ''}.`; }],
      ['Larang', 'Desa tenang, mimpi padam', (c, v) => { P(c.a).happy = 0.2; addMod(v, 'ribut', 0.7, 3); addMod(null, 'ilmu', 0.9, 4); return `${P(c.a).name} membuang alat-alatnya ke sungai.`; }]] },
  { id: 'wabah', w: 12, on() { const v = S.villages.find(x => x.alive && x.epidemic > 5); return v ? { vil: v.id } : null; },
    q: (c, v) => ['☣️ Wabah di ' + v.name, 'Penyakit menyebar dari rumah ke rumah. Pintu mana yang harus dibuka, dan mana yang ditutup?'],
    o: [['Pisahkan yang sakit', 'Wabah berhenti, keluarga terpisah', (c, v) => { v.epidemic = Math.min(v.epidemic, 6); addMod(v, 'sakit', 0.4, 0.5); addMod(v, 'pangan', 0.8, 0.5); cheer(v, -0.25); return 'Jalan ditutup. Desa sunyi, tetapi yang sakit tak bertambah.'; }],
      ['Rawat bersama', 'Risiko menular, ilmu bertambah', (c, v) => { for (const h of folk(v)) if (h.sick) h.health = Math.min(1, h.health + 0.35); addMod(v, 'sakit', 1.2, 0.2); later(1, 'tabib', c); return 'Warga bergantian menjaga yang sakit siang dan malam.'; }]] },
  { id: 'hutan', w: 3, on() { const v = anyV(15); return v && has('kapak') ? { vil: v.id } : null; },
    q: (c, v) => ['🌲 Hutan tua', `${v.name} butuh ladang baru. Di dekatnya berdiri hutan yang lebih tua dari ingatan siapa pun.`],
    o: [['Tebang untuk ladang', 'Panen besar, tanah lebih rapuh', (c, v) => { cutTrees(v.x, v.y, 14); S.floraDirty = true; if (has('pertanian')) v.fields = Math.min(70, v.fields + 8); addMod(v, 'pangan', 1.3, 8); later(5 + S.rnd() * 5, 'longsor', c); return 'Pohon-pohon tumbang dan ladang luas terbentang.'; }],
      ['Jaga hutan', 'Hasil kecil, tetapi lama', (c, v) => { v.forage = 1; v.game = 1; addMod(v, 'pangan', 1.1, 30); addMod(v, 'sakit', 0.8, 30); return `Hutan itu dinyatakan milik semua orang. Anak cucu ${v.name} akan berterima kasih.`; }]] },
  { id: 'pemimpin', w: 3, on() { const v = anyV(18); if (!v) return null; const g = grown(v), a = top1(g, h => h.traits.bra - h.traits.kin), b = top1(g, h => h.traits.kin - h.traits.bra); return a && b && a !== b ? { vil: v.id, a: a.id, b: b.id } : null; },
    q: (c, v) => ['👑 Siapa yang memimpin?', `Dua orang dihormati di ${v.name}: ${P(c.a).name} yang berani dan ${P(c.b).name} yang bijak hati.`],
    o: [['Si pemberani', 'Banyak hasil, mudah bertengkar', (c, v) => { lead(v, c.a); addMod(v, 'pangan', 1.15, 12); addMod(v, 'ribut', 1.7, 12); return `${P(c.a).name} memimpin perburuan terbesar yang pernah ada.`; }],
      ['Si bijak hati', 'Rukun dan banyak anak, berkembang pelan', (c, v) => { lead(v, c.b); addMod(v, 'ribut', 0.4, 12); addMod(v, 'bayi', 1.2, 8); cheer(v, 0.2); return `${P(c.b).name} duduk mendengarkan setiap keluarga sebelum memutuskan apa pun.`; }]] },
  { id: 'ujung', w: 3, on() { const v = anyV(6); if (!v) return null; const a = top1(grown(v, h => !h.preg), h => h.traits.bra + h.traits.cur + S.rnd() * 0.4); return a ? { vil: v.id, a: a.id } : null; },
    q: (c, v) => ['🧭 Ke ujung dunia', `${P(c.a).name} ingin berjalan sampai ke tepi dunia dan melihat apa yang ada di sana.`],
    o: [['Lepas dengan bekal', 'Mungkin pulang membawa sesuatu', (c, v) => { giveFood(v, -3); later(1 + S.rnd(), 'pulang', c); return `${P(c.a).name} melambaikan tangan lalu hilang di balik bukit.`; }],
      ['Minta ia tinggal', 'Keluarga lega', (c, v) => { cheer(v, 0.1); P(c.a).happy = 0.35; return `${P(c.a).name} tetap tinggal, tetapi sering menatap cakrawala.`; }]] },
  { id: 'anak', w: 4, on() { const a = S.alive.filter(h => ageY(h) >= 6 && ageY(h) < 13 && h.traits.cur + h.traits.cre > 1.2); if (!a.length) return null; const h = pick(a); return { vil: h.vil, a: h.id }; },
    q: (c, v) => ['🌟 Anak yang berbeda', `${P(c.a).name} (${Math.floor(ageY(P(c.a)))} tahun) bertanya tentang segala hal dan membongkar semua alat. Orang tuanya bingung.`],
    o: [['Didik sungguh-sungguh', 'Kehilangan masa bermain, jadi pemikir', (c) => { const h = P(c.a); h.traits.cur = Math.min(1, h.traits.cur + 0.2); h.traits.cre = Math.min(1, h.traits.cre + 0.2); h.happy = 0.45; later(12, 'jenius', c); return `Setiap malam ${h.name} belajar dari para tetua.`; }],
      ['Biarkan bermain', 'Bahagia dan disukai semua orang', (c, v) => { const h = P(c.a); h.traits.soc = Math.min(1, h.traits.soc + 0.25); h.happy = 1; cheer(v, 0.08); return `${h.name} tumbuh sebagai anak paling riang di ${v.name}.`; }]] },
  { id: 'panen', w: 3, on() { const v = liveVils(6).filter(x => foodDays(x) > 18)[0]; return v ? { vil: v.id } : null; },
    q: (c, v) => ['🧺 Panen melimpah', `Persediaan ${v.name} jauh lebih banyak dari kebutuhan. Mau diapakan?`],
    o: [['Pesta besar', 'Gembira, dan banyak bayi tahun depan', (c, v) => { mulFood(v, 0.5); cheer(v, 0.35); addMod(v, 'bayi', 1.7, 1); return 'Api unggun menyala tujuh malam berturut-turut.'; }],
      ['Bagi ke desa lain', 'Persaudaraan antar desa', (c, v) => { mulFood(v, 0.6); for (const x of liveVils()) { if (x !== v) giveFood(x, 8); addMod(x, 'ribut', 0.6, 8); } return liveVils().length > 1 ? 'Rombongan pembawa makanan disambut nyanyian di setiap desa.' : 'Setiap keluarga menerima bagian yang sama, tanpa kecuali.'; }],
      ['Biayai para pemikir', 'Pengetahuan lebih cepat', (c, v) => { mulFood(v, 0.65); addMod(null, 'ilmu', 1.3, 6); const t = pushTech(0.2); return `Mereka yang gemar mencoba dibebaskan dari berburu${t ? `. Harapan besar pada ${t.name.toLowerCase()}` : ''}.`; }]] },
  { id: 'dua', w: 5, on() { const a = liveVils(8); if (a.length < 2) return null; const v = pick(a), w = pick(a.filter(x => x !== v)); return { vil: v.id, w: w.id }; },
    q: (c, v) => ['⚔️ Dua desa berselisih', `${v.name} dan ${S.villages[c.w].name} memperebutkan sungai yang sama. Tombak mulai diasah.`],
    o: [['Damaikan lewat pernikahan', 'Dua keluarga menjadi satu', (c, v) => { const w = S.villages[c.w], f = grown(v, h => !h.partner && h.sex === 'P' && ageY(h) < 45)[0] || grown(w, h => !h.partner && h.sex === 'P' && ageY(h) < 45)[0]; const m = f && [...grown(v), ...grown(w)].find(h => !h.partner && h.sex === 'L' && h.vil !== f.vil && ageY(h) >= 18 && related(f, h) < 2); for (const x of [v, w]) addMod(x, 'ribut', 0.3, 15); if (m) { marry(m, f); return `${m.name} dan ${f.name} menikah di tepi sungai, disaksikan kedua desa.`; } return 'Tak ada pasangan yang cocok, tetapi kedua desa sepakat bertukar hadiah setiap tahun.'; }],
      ['Bagi sungai dengan batas', 'Adil, semua sedikit rugi', (c, v) => { for (const x of [v, S.villages[c.w]]) { addMod(x, 'pangan', 0.92, 4); addMod(x, 'ribut', 0.6, 10); } return 'Batu besar ditanam sebagai batas. Tak ada yang puas, tak ada yang berperang.'; }],
      ['Biarkan yang kuat menang', 'Satu desa kaya, darah tertumpah', (c, v) => { const w = S.villages[c.w], win = folk(v).length >= folk(w).length ? v : w, los = win === v ? w : v; let n = 0; for (const x of [win, los]) for (const h of grown(x, y => y.sex === 'L').slice(0, 12)) if (S.rnd() < (x === win ? 0.08 : 0.18)) { die(h, 'tikai', 'gugur dalam perang memperebutkan sungai'); if (!h.alive) n++; } mulFood(los, 0.4); giveFood(win, 10); cheer(los, -0.4); addMod(win, 'pangan', 1.2, 6); later(9, 'balas', { ...c, vil: win.id, w: los.id }); first('perang', `Perang pertama: ${v.name} melawan ${w.name}`); return `${win.name} menguasai sungai. ${n ? n + ' orang tak pernah pulang' : 'Untungnya semua pulang hidup-hidup'}.`; }]] },
  { id: 'asap', w: 5, on() { const v = anyV(15); return v && has('mesin_uap') ? { vil: v.id } : null; },
    q: (c, v) => ['🏭 Asap di langit', `Cerobong di ${v.name} tak pernah padam. Barang melimpah, tetapi anak-anak mulai batuk.`],
    o: [['Terus bekerja', 'Kemajuan cepat, udara kotor', (c, v) => { addMod(null, 'ilmu', 1.3, 15); addMod(v, 'sakit', 1.6, 15); return 'Mesin menderu siang malam. Kota semakin kaya dan kelabu.'; }],
      ['Batasi jam mesin', 'Lebih sehat, lebih lambat', (c, v) => { addMod(null, 'ilmu', 0.92, 6); addMod(v, 'sakit', 0.7, 20); cheer(v, 0.2); return 'Setiap sore mesin berhenti dan langit kembali biru.'; }],
      ['Cari sumber tenaga lain', 'Mahal, tetapi membuka jalan baru', (c, v) => { mulFood(v, 0.6); const t = pushTech(0.35); return `Bengkel-bengkel berlomba mencari cara baru${t ? `, dan ${t.icon} ${t.name} terasa makin dekat` : ''}.`; }]] },
  { id: 'mataair', w: 3, on() { const v = anyV(8); return v ? { vil: v.id } : null; },
    q: (c, v) => ['💧 Mata air baru', `Di balik batu dekat ${v.name}, air jernih menyembur dari tanah. Semua keluarga ingin memilikinya.`],
    o: [['Milik bersama', 'Rukun, tak ada yang berebut', (c, v) => { addMod(v, 'ribut', 0.5, 10); addMod(v, 'sakit', 0.85, 8); cheer(v, 0.12); return `Setiap pagi warga ${v.name} bertemu di mata air dan saling bertukar kabar.`; }],
      ['Alirkan ke ladang', 'Panen naik, mata air bisa mengering', (c, v) => { addMod(v, 'pangan', 1.22, 6); later(6, 'kering', c); return 'Parit digali siang malam. Tanah di sekitarnya menghijau.'; }],
      ['Pelajari alirannya', 'Pengetahuan, bukan hasil cepat', (c, v) => { const t = pushTech(0.25); return `Anak-anak muda mengikuti air sampai ke sumbernya${t ? ` dan pulang dengan gagasan tentang ${t.name.toLowerCase()}` : ''}.`; }]] },
  { id: 'cinta', w: 4, on() { const a = pasangan(); return a ? { vil: a[0].vil, a: a[0].id, b: a[1].id } : null; },
    q: (c, v) => ['💌 Cinta yang ditentang', `${P(c.a).name} dan ${P(c.b).name} saling mencintai, tetapi kedua keluarga menolak. Mereka datang memohon di ${v.name}.`],
    o: [['Restui mereka', 'Bahagia, keluarga bisa berselisih', (c, v) => { marry(P(c.b), P(c.a)); cheer(v, 0.1); addMod(v, 'ribut', 1.25, 2); return `${P(c.a).name} dan ${P(c.b).name} menikah di bawah pohon tertua. Sebagian kursi kosong.`; }],
      ['Minta mereka menunggu', 'Waktu akan menguji', (c, v) => { for (const i of [c.a, c.b]) P(i).happy = 0.45; later(2, 'tunggu', c); return 'Keduanya berjanji tetap setia, sejauh apa pun jalannya.'; }]] },
  { id: 'lomba', w: 3, on() { const v = anyV(12); return v ? { vil: v.id } : null; },
    q: (c, v) => ['🥁 Hari perayaan', `${v.name} ingin punya hari besar sendiri. Perayaan seperti apa yang akan dikenang?`],
    o: [['Lomba berburu', 'Daging melimpah, ada yang bisa celaka', (c, v) => { giveFood(v, 8); v.game = Math.max(0.1, v.game - 0.3); const j = top1(grown(v), x => x.traits.bra + S.rnd() * 0.5); if (j) { j.respect += 6; if (S.rnd() < 0.3) hurt(j, 'diseruduk babi hutan saat lomba'); } return j ? `${j.name} menjadi juara dan namanya diteriakkan semalaman.` : 'Semua pulang membawa hasil buruan.'; }],
      ['Lomba lagu', 'Tawa, tarian, dan mungkin cinta', (c, v) => { cheer(v, 0.3); S.stats.arts += 3; S.stats.songs++; addMod(v, 'bayi', 1.3, 1); return `Lagu dari malam itu masih dinyanyikan anak-anak ${v.name}.`; }],
      ['Malam bercerita', 'Ingatan lama jadi ilmu', (c, v) => { S.stats.stories += 2; addMod(null, 'ilmu', 1.15, 4); cheer(v, 0.1); return 'Para tetua menuturkan semua yang pernah mereka coba, juga yang gagal.'; }]] },
  { id: 'wasiat', w: 4, on() { const a = S.alive.filter(x => ageY(x) >= 60); if (!a.length) return null; const x = top1(a, y => y.respect + ageY(y) * 0.1); return { vil: x.vil, a: x.id }; },
    q: (c, v) => ['🕯️ Pesan terakhir', `${P(c.a).name} (${Math.floor(ageY(P(c.a)))} tahun) merasa waktunya hampir tiba dan memanggil seluruh ${v.name}.`],
    o: [['Dengarkan ilmunya', 'Pengalaman seumur hidup diwariskan', (c, v) => { const t = pushTech(0.2); for (const x of folk(v)) if (ageY(x) > 8) for (const k in x.skills) skillUp(x, k, 0.05); return `${P(c.a).name} mengajarkan semua yang diketahuinya${t ? `, termasuk mimpinya soal ${t.name.toLowerCase()}` : ''}.`; }],
      ['Dengarkan kisahnya', 'Warga rukun dan saling memaafkan', (c, v) => { S.stats.stories++; cheer(v, 0.15); addMod(v, 'ribut', 0.5, 8); P(c.a).happy = 1; return `Semalaman ${P(c.a).name} bercerita. Dua keluarga yang lama bermusuhan pulang bergandengan.`; }]] },
  { id: 'gua', w: 2, on() { const v = anyV(4); return v ? { vil: v.id } : null; },
    q: (c, v) => ['🕳️ Mulut gua', `Hujan membuka mulut gua di dekat ${v.name}. Dari dalamnya berembus udara hangat.`],
    o: [['Masuk dan jelajahi', 'Siapa tahu ada sesuatu di sana', (c, v) => { const x = top1(grown(v), y => y.traits.bra + S.rnd() * 0.4), n = x ? x.name : 'Seorang warga'; if (x && S.rnd() < 0.3) { hurt(x, 'terperosok di dalam gua'); return `${n} terperosok dan baru ditemukan keesokan harinya, terluka tetapi hidup.`; } const t = pushTech(0.3, x); return `${n} keluar membawa batu berkilau${t ? ` dan gagasan tentang ${t.name.toLowerCase()}` : ''}.`; }],
      ['Jadikan tempat berlindung', 'Aman dari badai dan musim dingin', (c, v) => { addMod(v, 'sakit', 0.78, 12); for (const x of homes(v)) if (x.shelter < 1) x.shelter = 1; return 'Alas daun digelar dan api kecil dijaga di mulut gua.'; }],
      ['Biarkan gelap', 'Rumah bagi yang lain', (c, v) => { v.game = 1; addMod(v, 'pangan', 1.08, 10); return 'Kelelawar keluar setiap senja dan hewan buruan tetap ramai di sekitarnya.'; }]] },
  { id: 'pasar', w: 4, on() { const a = liveVils(8); if (a.length < 2) return null; const v = pick(a), w = pick(a.filter(x => x !== v)); return { vil: v.id, w: w.id }; },
    q: (c, v) => ['🐪 Tamu dari jauh', `Rombongan dari ${S.villages[c.w].name} tiba di ${v.name} membawa kulit, garam, dan cerita aneh.`],
    o: [['Buka pasar bersama', 'Kedua desa lebih makmur', (c, v) => { for (const x of [v, S.villages[c.w]]) { addMod(x, 'pangan', 1.12, 8); addMod(x, 'ribut', 0.8, 8); } later(3, 'penyakittamu', c); return 'Setiap bulan purnama kedua desa bertemu dan bertukar barang.'; }],
      ['Tukar pengetahuan', 'Dua cara berpikir bertemu', (c, v) => { const t = pushTech(0.28); return `Mereka duduk melingkar dan saling memperlihatkan alat${t ? `. Kini ${t.name.toLowerCase()} terasa lebih dekat` : ''}.`; }],
      ['Tutup gerbang', 'Aman dari penyakit, dicurigai tetangga', (c, v) => { addMod(v, 'sakit', 0.7, 6); addMod(v, 'ribut', 1.2, 4); return 'Rombongan itu berbalik tanpa menoleh.'; }]] },
  { id: 'serigala', w: 3, on() { const v = anyV(4); return v ? { vil: v.id } : null; },
    q: (c, v) => ['🐺 Mata di kegelapan', `Tiga malam berturut-turut lolongan terdengar makin dekat ke ${v.name}. Anak-anak tak berani tidur.`],
    o: [['Buru sarangnya', 'Ancaman hilang, pemburu bisa terluka', (c, v) => { const x = top1(grown(v), y => y.traits.bra); let n = 0; for (const a of S.animals) if (a.alive && a.sp === 'serigala' && n < 4) { a.alive = false; n++; } if (x && S.rnd() < 0.35) hurt(x, 'digigit serigala'); giveFood(v, 4); return `${x ? x.name + ' memimpin perburuan' : 'Warga berburu bersama'} sampai lolongan itu berhenti.`; }],
      ['Sisihkan makanan', 'Mahal, tetapi bisa jadi persahabatan', (c, v) => { giveFood(v, -3); later(2, 'sahabat', c); return 'Setiap malam sepotong daging ditaruh di tepi hutan.'; }],
      ['Berjaga bergiliran', 'Aman, tetapi semua lelah', (c, v) => { cheer(v, -0.08); addMod(v, 'pangan', 0.95, 1); addMod(v, 'ribut', 0.7, 3); return 'Giliran jaga membuat tetangga yang jarang bicara menjadi akrab.'; }]] },
  { id: 'lampu', w: 5, on() { const v = anyV(15); return v && has('listrik') ? { vil: v.id } : null; },
    q: (c, v) => ['🌃 Malam tanpa gelap', `Listrik membuat ${v.name} tak pernah tidur. Bintang mulai sulit dilihat.`],
    o: [['Nyalakan sepanjang malam', 'Banyak karya, kurang istirahat', (c, v) => { addMod(null, 'ilmu', 1.25, 8); addMod(v, 'sakit', 1.2, 8); return 'Perpustakaan dan bengkel buka sampai fajar.'; }],
      ['Padamkan tengah malam', 'Tidur nyenyak, langit berbintang', (c, v) => { addMod(v, 'sakit', 0.78, 12); cheer(v, 0.2); return 'Saat lampu padam, seluruh kota keluar rumah untuk melihat bintang.'; }]] },
];
function pasangan() { // dua orang lajang yang bisa saling jatuh cinta
  const a = S.alive.filter(h => h.alive && !h.partner && ageY(h) >= 18 && ageY(h) < 38), f = a.filter(h => h.sex === 'P'); if (!f.length) return null;
  const w = pick(f), m = a.filter(h => h.sex === 'L' && related(w, h) === 0 && Math.abs(ageY(h) - ageY(w)) < 12); return m.length ? [w, pick(m)] : null;
}
const CHOICE = Object.fromEntries(CHOICES.map(c => [c.id, c]));
function lead(v, id) { const o = S.byId.get(v.leader), h = S.byId.get(id); if (o) o.leader = false; if (h && h.alive) { v.leader = id; h.leader = true; h.respect += 12; } }

// ===== akibat yang datang bertahun-tahun kemudian =====
const LATER = {
  kering(c, v) { v.fish = 0.4; addMod(v, 'pangan', 0.85, 2); return `mata air di ${v.name} mengering karena diperas terus. Ladang kembali menunggu hujan.`; },
  tunggu(c, v) { const a = P(c.a), b = P(c.b); if (!a.alive || !b.alive) return `${a.alive ? a.name : b.name} masih menyimpan janji yang tak sempat ditepati.`; if (a.partner || b.partner || S.rnd() < 0.25) return `${a.name} dan ${b.name} akhirnya menempuh jalan masing-masing.`; marry(b, a); addMod(v, 'ribut', 0.7, 5); return `${a.name} dan ${b.name} tetap setia, dan kini kedua keluarga merestui pernikahan mereka.`; },
  penyakittamu(c, v) { if (S.rnd() < 0.4) { addMod(v, 'sakit', 1.5, 0.5); return `pasar membawa penyakit asing ke ${v.name}. Banyak yang demam, lalu pulih.`; } const t = pushTech(0.15); giveFood(v, 5); return `pasar di ${v.name} makin ramai${t ? `, dan obrolan pedagang memancing gagasan tentang ${t.name.toLowerCase()}` : ''}.`; },
  sahabat(c, v) { if (S.rnd() < 0.65) { addMod(v, 'pangan', 1.15, 12); addMod(v, 'ribut', 0.85, 6); return `seekor serigala muda ikut pulang bersama anak-anak ${v.name}. Sejak itu ia menjaga desa.`; } mulFood(v, 0.75); return `kawanan serigala jadi terbiasa dan mengacak-acak persediaan ${v.name}.`; },
  banjir(c, v) { mulFood(v, 0.5); for (const h of homes(v)) h.shelter = Math.max(0, h.shelter - 1); return 'danau meluap dan menghanyutkan persediaan. Mereka belajar menaruh makanan di tempat tinggi.'; },
  buas(c, v) { const h = pick(folk(v)); if (ageY(h) > 5) hurt(h, 'dikejar serigala'); pushTech(0.3); return `serigala dari hutan mengejar ${h.name}. Ia selamat, dan kini semua ingin punya senjata.`; },
  jinak(c, v) { if (c.k === 'anak serigala') { addMod(v, 'pangan', 1.2, 10); return `anak serigala itu tumbuh menjadi penjaga setia ${v.name} dan ikut berburu.`; } const k = c.k === 'anak kuda' ? 'kuda' : 'kambing'; v.herd[k] += 4; return `${c.k} itu dewasa dan membawa kawanannya. ${v.name} kini punya ternak.`; },
  tangguh(c, v) { addMod(v, 'pangan', 1.25, 12); return `masa lapar mengajari ${v.name} cara menyimpan makanan. Kini mereka jarang kekurangan.`; },
  hutansepi(c, v) { v.game = 0.1; addMod(v, 'pangan', 0.85, 3); return `hutan di sekitar ${v.name} kini sepi. Buruan makin sulit dicari.`; },
  maaf(c, v) { const h = P(c.a); if (!h.alive) return `${h.name} yang pernah dimaafkan telah wafat, dan warga mengenangnya dengan baik.`; if (S.rnd() < 0.6) { h.respect += 8; giveFood(v, 5); return `${h.name} yang dulu dimaafkan kini paling rajin berbagi makanan.`; } mulFood(v, 0.7); addMod(v, 'ribut', 1.4, 3); return `${h.name} mencuri lagi, kali ini lebih banyak.`; },
  dendam(c, v) { const n = S.villages[c.nv]; if (!n || !n.alive || !folk(n).length) return `${P(c.a).name} yang diusir tak pernah terdengar lagi kabarnya.`; if (S.rnd() < 0.5) { mulFood(v, 0.6); return `orang-orang ${n.name} datang malam hari dan membawa lari persediaan ${v.name}.`; } giveFood(v, 6); addMod(v, 'ribut', 0.6, 6); return `${n.name} datang membawa hadiah. Luka lama akhirnya sembuh.`; },
  tabib(c, v) { addMod(v, 'sakit', 0.65, 12); const t = pushTech(0.2); return `dari merawat yang sakit, ${v.name} mengenal banyak ramuan baru${t ? ' dan makin haus pengetahuan' : ''}.`; },
  longsor(c, v) { v.forage = 0.2; mulFood(v, 0.55); for (const h of homes(v)) if (S.rnd() < 0.3) h.shelter = Math.max(0, h.shelter - 1); return `lereng tanpa pohon di ${v.name} longsor saat hujan. Sebagian lumbung tertimbun.`; },
  pulang(c, v) { const h = P(c.a), r = S.rnd(); if (h.alive && r < 0.12) { die(h, 'celaka', 'hilang dalam perjalanan ke ujung dunia'); return h.alive ? `${h.name} pulang merangkak dengan luka parah, tetapi hidup.` : `${h.name} tak pernah kembali. Hanya tongkatnya yang ditemukan.`; } if (!h.alive) return `cerita perjalanan ${h.name} masih dituturkan di ${v.name}.`; h.respect += 10; if (r < 0.55) { const t = pushTech(0.4, h); return `${h.name} pulang dari tepi dunia membawa gagasan baru${t ? ` tentang ${t.name.toLowerCase()}` : ''}.`; } v.forage = v.fish = 1; giveFood(v, 10); addMod(v, 'pangan', 1.15, 6); return `${h.name} pulang membawa benih dan peta tempat ikan berkumpul.`; },
  jenius(c, v) { const h = P(c.a); if (!h.alive) return `${h.name}, anak cerdas itu, wafat muda. Catatannya disimpan ${v.name}.`; const t = pushTech(0.6, h); h.respect += 8; return `${h.name} kini dewasa dan menjadi pemikir terhebat di ${v.name}${t ? `. ${t.icon} ${t.name} hampir terungkap` : ''}.`; },
  balas(c, v) { const l = S.villages[c.w]; if (!l || !l.alive || !folk(l).length) return `${v.name} masih menyimpan rasa bersalah atas desa yang lenyap.`; mulFood(v, 0.5); cheer(v, -0.2); return `anak-anak ${l.name} yang dulu kalah kini dewasa. Mereka membakar lumbung ${v.name}.`; },
};

function openChoice() {
  const G = S.guard, ok = [];
  for (const d of CHOICES) { if (G.recent.includes(d.id) || (d.once && G.used['p_' + d.id])) continue; const c = d.on(); if (c) ok.push([d, c]); }
  if (!ok.length) return false;
  const wt = x => x[0].w / (1 + (+G.used['p_' + x[0].id] || 0) * 0.6); // kisah yang sudah sering muncul makin jarang
  let r = S.rnd() * ok.reduce((s, x) => s + wt(x), 0), k = ok[0]; for (const x of ok) { r -= wt(x); if (r <= 0) { k = x; break; } }
  const [d, c] = k, v = S.villages[c.vil]; c.n = G.hist.length ? G.hist[G.hist.length - 1].n + 1 : 1;
  S.choice = { id: d.id, c, left: 45, len: 45 };
  G.used['p_' + d.id] = (+G.used['p_' + d.id] || 0) + 1; G.recent.push(d.id); if (G.recent.length > 5) G.recent.shift();
  S.autoF = Math.min(S.autoF, DAY);
  S.focus = { t: 'pilihan', x: v.x, y: v.y, id: c.a || 0, text: d.q(c, v)[0], n: (S.focus ? S.focus.n : 0) + 1 };
  return true;
}
function answer(i, auto) {
  const ch = S.choice; if (!ch) return; const d = CHOICE[ch.id], v = S.villages[ch.c.vil], o = d.o[i]; if (!o) return;
  const title = d.q(ch.c, v)[0]; S.choice = null;
  const res = o[2](ch.c, v), G = S.guard;
  if (S.alive.some(h => !h.alive)) S.alive = S.alive.filter(h => h.alive);
  G.hist.push({ n: ch.c.n, day: S.day, q: title, pick: o[0], res, auto: !!auto, after: '' }); if (G.hist.length > 60 && !G.hist.shift().auto) G.cut = (G.cut || 0) + 1;
  if (!auto) collect('p_' + ch.id + i);
  addCh(v, (CH_OPT[ch.id] || [])[i], auto ? 1 : 1.6);
  G.next = S.real + 70 + S.rnd() * 40; if (!auto) G.energy = Math.min(100, G.energy + 10);
  log('pilihan', `⚖️ ${auto ? 'Warga memutuskan sendiri' : 'Keputusanmu'}: ${o[0].toLowerCase()}. ${res}`, 3);
  S.pT = -99; const w = S.villages[ch.c.vil]; fx('kuasa', w, `⚖️ ${o[0]}`, { icon: '⚖️' });
  return res;
}
function choiceWait(dt) { S.choice.left -= dt; if (S.choice.left <= 0) answer((S.rnd() * CHOICE[S.choice.id].o.length) | 0, true); }

// ===== simpanan =====
const SKIP = ['world', 'rnd', 'availTechs', 'availByTask', 'fx', 'logQueue', 'floraDirty', 'choice', 'byId'];
// Orang yang sudah lama wafat tak berubah lagi: disimpan sebagai arsip teks yang dibuat sekali saja,
// supaya simpan otomatis tetap ringan di dunia berumur ribuan tahun.
const ARSIP = new WeakMap(), LAMA = 2 * YEAR_DAYS;
// keadaan yang hanya berarti saat masih hidup; diisi nilai netral lagi ketika arsip dibuka
const NETRAL = () => ({ alive: false, tx: 0, ty: 0, task: 'main', taskDay: -1, hunger: 0, energy: 1, health: 0, happy: 0.5, grief: 0, griefFor: '', fear: 0, fearFor: '', lonely: 0, love: 0,
  skills: {}, preg: null, lastBirth: -9999, sick: null, injured: 0, thought: '', want: '', leader: false });
const BUANG = new Set(Object.keys(NETRAL()));
const bulat = (k, v) => BUANG.has(k) ? undefined : typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v;
function arsip(h) { let t = ARSIP.get(h); if (!t) ARSIP.set(h, t = JSON.stringify(h, bulat)); return t; }
function packWorld() {
  const o = { ...S }, sisa = [], teks = []; for (const k of SKIP) delete o[k];
  for (const h of S.humans) if (!h.alive && S.day - h.died > LAMA) teks.push(arsip(h)); else sisa.push(h);
  o.humans = sisa; o.wafat = '[' + teks.join() + ']'; return o;
}
function bukaArsip(o) {
  const { wafat, ...d } = o; if (wafat) d.humans = JSON.parse(wafat).map(h => ({ ...NETRAL(), ...h })).concat(o.humans).sort((a, b) => a.id - b.id);
  d.byId = new Map(d.humans.map(h => [h.id, h])); return d;
}
function unpackWorld(o) {
  o = bukaArsip(o);
  initSim(o.seed); const base = S;
  S = { ...base, ...o, rnd: mulberry32((Math.random() * 2 ** 31) | 0), fx: [], logQueue: [], floraDirty: true, over: false, endReason: '', paused: true, lag: false, choice: null };
  S.guard.next = Math.max(S.guard.next, S.real + 15); S.pT = Math.min(S.pT, S.real);
  if (o.over) S.stats.popHist.pop(); // titik penutup grafik dari akhir sebelumnya
  if (S.fav && !S.fav.end) favRefresh();
  modsApply(); updateAvailTechs();
}
// dunia tetap berputar saat pemain pergi: 1 tahun per 30 menit, paling lama 25 tahun
const awayYears = ms => ms < 10 * 60e3 ? 0 : clamp(Math.round(ms / (30 * 60e3)), 1, 25);
function awaySnap() { return { y: yearOf(S.day), pop: popCount(), born: S.stats.born, deaths: S.stats.deaths, tech: S.techLog.length, dis: S.stats.disasters.length, vil: S.villages.length }; }
function awayReport(a) {
  const r = [`👪 Penduduk ${a.pop} → <b>${popCount()}</b> jiwa (${S.stats.born - a.born} lahir, ${S.stats.deaths - a.deaths} wafat)`];
  for (const t of S.techLog.slice(a.tech, a.tech + 4)) r.push(`${t.icon} <b>${t.name}</b> ditemukan oleh ${t.who}`);
  for (const v of S.villages.slice(a.vil, a.vil + 3)) r.push(`🏕️ Desa baru: <b>${v.name}</b>`);
  for (const d of S.stats.disasters.slice(a.dis, a.dis + 2)) r.push(d.text);
  return r;
}
