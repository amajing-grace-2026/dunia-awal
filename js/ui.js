// ===== Dunia Awal — antarmuka =====
'use strict';

const UI = { selected: 0, selAnimal: null, selVillage: null, labels: true, filter: 'all', lastT: 0, inspT: 0, sideT: 0 };
const $ = id => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
let seed = (Math.random() * 1e9) | 0;

function boot(newSeed) {
  const keep = S ? { unlimited: S.unlimited, speedIdx: S.speedIdx, auto: S.auto } : {};
  initSim(newSeed); Object.assign(S, keep); // pilihan pemain tetap berlaku di dunia baru
  showWorld();
}
function showWorld() {
  seed = S.seed;
  $('btnInf').classList.toggle('on', S.unlimited);
  $('btnPause').textContent = '▶ Jalankan';
  buildTerrain();
  camReset(); dirReset(); DIR.seen = S.focus ? S.focus.n : 0;
  UI.selected = 0; UI.selAnimal = null; UI.selVillage = null;
  NOTE.length = 0; TAB.count = null; KUASA.h = null; pickPower(null); if (S.fav && !S.fav.end) favRefresh(); setTab(TAB.on);
  $('log').innerHTML = ''; if (S.story.length) { S.logQueue = S.story.concat(S.logQueue); S.story = []; UI.old = true; }
  $('seedIn').value = seed;
  $('techT').textContent = TECHS.length;
  renderSpeeds(); updateSide(); flushLog(); UI.old = false;
}

// ===== kecepatan =====
function renderSpeeds() {
  $('speeds').innerHTML = `<button data-i="a" class="${S.auto ? 'on' : ''}" title="Waktu melaju saat sepi dan melambat saat ada peristiwa">✨ Pintar<small>ikut peristiwa</small></button>` + SPEEDS.map((s, i) => `<button data-i="${i}" class="${!S.auto && i === S.speedIdx ? 'on' : ''}">${s.label}<small>${s.desc}</small></button>`).join('');
}
$('speeds').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  setSpeed(b.dataset.i);
});
function setSpeed(i) {
  S.auto = i === 'a'; if (S.auto) { S.autoF = 20 * DAY; S.quiet = 0; S.holdT = 0; } else S.speedIdx = +i;
  renderSpeeds();
  log('statistik', S.auto ? '✨ Kecepatan pintar: waktu melaju saat sepi dan melambat saat ada peristiwa.' : `⏩ Kecepatan diubah: ${SPEEDS[S.speedIdx].desc}.`, 3);
}
$('btnPause').onclick = () => {
  if (S.over) return;
  S.paused = !S.paused; $('btnPause').textContent = S.paused ? '▶ Lanjut' : '⏸ Jeda';
};
$('btnEnd').onclick = () => { if (!S.over && confirm('Akhiri simulasi sekarang dan lihat ringkasan?')) endSim('manual'); };
$('btnStart').onclick = startNew;
$('btnInf').onclick = () => {
  if (S.over) { resumeWorld(); return; }
  S.unlimited = !S.unlimited; $('btnInf').classList.toggle('on', S.unlimited);
  log('statistik', S.unlimited ? '♾️ Mode tanpa batas aktif — simulasi akan terus berjalan.' : '⏱️ Batas 15 menit diaktifkan kembali.', 3);
  if (!S.unlimited && S.real >= MAX_REAL_SECONDS) endSim('waktu');
};
$('btnReseed').onclick = () => boot((Math.random() * 1e9) | 0);
$('seedIn').onchange = () => {
  const n = parseInt($('seedIn').value, 10);
  if (Number.isFinite(n) && n >= 0 && n <= 2147483647) { if (n !== seed) boot(n); } else $('seedIn').value = seed;
};
// Lanjutkan dunia yang sudah mencapai batas waktu atau dihentikan manual (bukan yang punah)
function resumeWorld() {
  if (!S.over || S.endReason === 'punah') return;
  S.over = false; S.endReason = ''; S.unlimited = true; S.paused = false;
  S.stats.popHist.pop(); // titik grafik penutup; tahun ini belum selesai
  $('btnInf').classList.add('on'); $('btnPause').textContent = '⏸ Jeda'; $('endModal').hidden = true;
  log('statistik', '♾️ Kisah dunia dilanjutkan tanpa batas waktu.', 3);
}
$('zin').onclick = () => { dirSet(false); zoomAt(1.5); };
$('zout').onclick = () => { dirSet(false); zoomAt(1 / 1.5); };
$('btnDir').onclick = () => dirSet(!DIR.on);
$('zreset').onclick = () => { dirSet(false); camReset(); };
$('lbl').onclick = () => { UI.labels = !UI.labels; $('lbl').classList.toggle('aktif', UI.labels); $('lbl').setAttribute('aria-pressed', UI.labels); };
document.querySelectorAll('.story-head .filt').forEach(b => b.onclick = () => {
  document.querySelectorAll('.story-head .filt').forEach(x => x.classList.toggle('on', x === b));
  UI.filter = b.dataset.f; applyFilter();
});
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM' && !e.repeat) { sndSet(!SND.on); return; }
  if (!$('kartuModal').hidden) { if (e.code === 'Escape') closeCard(); return; }
  if (!$('bukuModal').hidden) { if (e.code === 'Escape') closeBook(); return; }
  if (!$('startModal').hidden) { if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); ($('lanjut').hidden ? $('btnStart') : $('btnLanjut')).click(); } return; }
  if (!$('endModal').hidden) { if (e.code === 'Escape') $('endModal').hidden = true; return; }
  if (!$('pulangModal').hidden) return;
  if (guardKey(e)) { e.preventDefault(); return; }
  if (e.code === 'Space') { e.preventDefault(); $('btnPause').click(); }
  if (TURN[e.code] || PAN[e.code]) { e.preventDefault(); HOLD.add(e.code); }
  if (/^Digit[1-6]$/.test(e.code)) setSpeed(+e.code.slice(5) - 1);
  if (e.code === 'Digit0') setSpeed('a');
});

// ===== kanvas: ukuran, zoom, geser, klik =====
const pxr = () => Math.min(2, window.devicePixelRatio || 1);
function resize() {
  const r = cv.getBoundingClientRect(), dpr = pxr();
  cv.width = Math.max(200, r.width * dpr); cv.height = Math.max(200, r.height * dpr);
}
window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(() => { const r = cv.getBoundingClientRect(), d = pxr(); if (Math.abs(r.width * d - cv.width) > 1 || Math.abs(r.height * d - cv.height) > 1) resize(); }).observe(cv); // panggung bisa berubah tinggi tanpa jendela berubah
function panCam(dx, dy) { cam.x += dx; cam.y += dy; const d = Math.hypot(cam.x, cam.y); if (d > 1200) { cam.x *= 1200 / d; cam.y *= 1200 / d; } }
// geser sejauh piksel layar
function panPx(dx, dy) { dirSet(false); cam.follow = 0; const v = VIS.view, X = -dx / v.sc, Y = -dy / v.sy; panCam(X * CAMV.c + Y * CAMV.s, -X * CAMV.s + Y * CAMV.c); setView(cv.width, cv.height); }
function zoomAt(f, sx, sy) {
  const v = VIS.view; if (!v) return;
  sx = sx ?? cv.width / 2; sy = sy ?? cv.height / 2;
  const a = unproj(sx, sy);
  cam.zoom = clamp(cam.zoom * f, 0.6, 14);
  setView(cv.width, cv.height);
  const b = unproj(sx, sy); panCam(a[0] - b[0], a[1] - b[1]); // titik di bawah kursor tetap di tempatnya
  setView(cv.width, cv.height);
}
cv.addEventListener('wheel', e => { e.preventDefault(); dirSet(false); const dpr = pxr(); const r = cv.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.18 : 1 / 1.18, (e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr); }, { passive: false });
const ptrs = new Map(); let drag = null, pinch0 = 0;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY, moved: 0, turn: e.button === 2 || e.button === 1 || e.shiftKey }; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } });
cv.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  const dpr = pxr();
  const prev = ptrs.get(e.pointerId), old = [...ptrs.values()]; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); dirSet(false); { let da = Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(old[1].y - old[0].y, old[1].x - old[0].x); da -= Math.round(da / 6.28318) * 6.28318; turnCam(da * 57.3, (e.clientY - prev.y) * 0.16); } if (pinch0) { const r = cv.getBoundingClientRect(), q = pxr(); zoomAt(d / pinch0, ((a.x + b.x) / 2 - r.left) * q, ((a.y + b.y) / 2 - r.top) * q); } pinch0 = d; if (drag) drag.moved = 99; return; }
  if (!drag) return;
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.moved > 4) { if (drag.turn) turnCam(dx * 0.35, dy * 0.22); else panPx(dx * dpr, dy * dpr); }
});
cv.addEventListener('pointerup', e => {
  ptrs.delete(e.pointerId); pinch0 = 0;
  if (drag && drag.moved <= 4 && !drag.turn) pickAt(e);
  if (!ptrs.size) drag = null;
});
cv.addEventListener('contextmenu', e => e.preventDefault());
// tombol putar/sudut & keyboard: bergerak selama ditekan
const HOLD = new Set();
const TURN = { KeyQ: [-1, 0], KeyE: [1, 0], KeyR: [0, 1], KeyF: [0, -1] }, PAN = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], KeyA: [1, 0], KeyD: [-1, 0], KeyW: [0, 1], KeyS: [0, -1] };
document.querySelectorAll('#putar [data-k]').forEach(b => {
  const k = b.dataset.k, off = () => HOLD.delete(k);
  b.onpointerdown = e => { b.setPointerCapture(e.pointerId); HOLD.add(k); turnCam(TURN[k][0] * 8, TURN[k][1] * 4); };
  b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; b.oncontextmenu = e => e.preventDefault();
  b.onclick = e => { if (e.detail === 0) turnCam(TURN[k][0] * 20, TURN[k][1] * 8); }; // dari keyboard
});
$('kompas').onclick = () => { cam.tyaw = Math.round(cam.tyaw / 360) * 360; cam.tpitch = PITCH0; cam.manual = false; };
// panel tidak digambar ulang selagi jari/tetikus menekan, supaya klik tidak hilang
window.addEventListener('pointerdown', () => { UI.down = true; }, true);
for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, () => setTimeout(() => { UI.down = false; }, 60), true);
document.addEventListener('keyup', e => HOLD.delete(e.code));
window.addEventListener('blur', () => HOLD.clear());
function holdStep(dt) {
  for (const k of HOLD) { if (TURN[k]) turnCam(TURN[k][0] * 75 * dt, TURN[k][1] * 38 * dt); else if (PAN[k]) panPx(PAN[k][0] * 620 * pxr() * dt, PAN[k][1] * 620 * pxr() * dt); }
  camStep(dt);
  $('jarum').style.transform = `rotate(${cam.yaw.toFixed(1)}deg)`; $('putar').hidden = !GLR.ok;
}
cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); pinch0 = 0; drag = null; });
function pickAt(e) {
  const dpr = pxr(), r = cv.getBoundingClientRect(), v = VIS.view;
  const px = (e.clientX - r.left) * dpr, py = (e.clientY - r.top) * dpr;
  if (KUASA.pick) { castAt(px, py); return; }
  const zl = clamp(Math.pow(cam.zoom, 0.62), 0.8, 4.6), up = GLR.ok ? 8 * dpr * zl / v.sc : 0;
  const tol = 14 * dpr * zl / v.sc, near = (o, lift) => { const q = proj(o.x, o.y, lift); return ((q[0] - px) ** 2 + (q[1] - py) ** 2) / v.sc ** 2; };
  let best = null, bd = tol * tol;
  for (const h of S.alive) { const d = near(h, up); if (d < bd) { bd = d; best = h; } }
  if (best) { dirSet(false); UI.selected = best.id; UI.selAnimal = null; UI.selVillage = null; cam.follow = best.id; if (cam.zoom < 3) cam.zoom = 3; updateInspector(); showInsp(); return; }
  for (const a of S.animals) { if (!a.alive) continue; const d = near(a, GLR.ok && a.sp === 'burung' ? 55 + up : up); if (d < bd) { bd = d; best = a; } }
  if (best) { UI.selAnimal = best; UI.selected = 0; UI.selVillage = null; updateInspector(); showInsp(); return; }
  for (const vv of S.villages) { if (!vv.alive) continue; const d = near(vv, 0); if (d < (90 ** 2)) { UI.selVillage = vv; UI.selected = 0; UI.selAnimal = null; updateInspector(); showInsp(); return; } }
  UI.selected = 0; cam.follow = 0; updateInspector();
}

// ===== log kisah =====
const FILT = {
  all: () => true, imp: e => e.imp >= 3 && e.type !== 'statistik', life: e => ['lahir', 'mati', 'nikah'].includes(e.type),
  temu: e => ['temu', 'alat', 'era', 'bangun', 'riset'].includes(e.type), pikir: e => e.type === 'pikir', alam: e => ['alam', 'desa', 'statistik', 'era', 'jelajah', 'ternak'].includes(e.type), pilih: e => e.type === 'pilihan' || e.type === 'misi', fav: e => e.type === 'favorit',
};
function stampTxt(e) { return `Th ${e.y} · H${e.doy + 1}`; }
function flushLog() {
  if (!S.logQueue.length) return;
  const box = $('log'), atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  const frag = document.createDocumentFragment();
  for (const e of S.logQueue) {
    S.story.push(e); if (!UI.old) sfx(e.type === 'alam' && e.imp < 3 ? '' : e.type); if (!UI.old) if (e.type === 'temu' || e.type === 'era' || (e.type === 'mati' && /^🕯️ (Adam|Hawa) wafat/.test(e.text))) banner(e);
    const d = document.createElement('div');
    d.className = `le t-${e.type} imp${e.imp}`; d.dataset.type = e.type; d.dataset.imp = e.imp;
    d.innerHTML = `<time>${stampTxt(e)}</time><div></div>`; d.lastChild.textContent = e.text;
    if (!FILT[UI.filter](e)) d.hidden = true;
    frag.appendChild(d);
  }
  if (S.story.length > 260) S.story.splice(0, S.story.length - 200);
  const types = new Set(S.logQueue.map(e => e.type));
  S.logQueue.length = 0;
  box.appendChild(frag);
  // batas per jenis, supaya kelahiran & penemuan tidak tergusur oleh berita sehari-hari
  for (const t of types) { const rows = box.querySelectorAll('.t-' + t); for (let i = 0; i < rows.length - 120; i++) rows[i].remove(); }
  logEmpty();
  if (atBottom) box.scrollTop = box.scrollHeight;
}
function logEmpty() { $('log').classList.toggle('kosong', !$('log').querySelector('.le:not([hidden])')); }
function applyFilter() {
  for (const d of $('log').children) d.hidden = !FILT[UI.filter]({ type: d.dataset.type, imp: +d.dataset.imp });
  logEmpty();
  $('log').scrollTop = $('log').scrollHeight;
}

// ===== panel samping =====
const HTML = {};
function setH(id, h) { if (HTML[id] !== h) { HTML[id] = h; $(id).innerHTML = h; } } // hanya sentuh DOM bila berubah
const WX_ICON = { cerah: '☀️', berawan: '⛅', hujan: '🌧️', badai: '⛈️', salju: '🌨️', 'badai salju': '🌬️' };
function updateSide() {
  const p = S.alive, men = p.filter(h => h.sex === 'L').length, kids = p.filter(h => ageY(h) < 15).length;
  const st = [
    ['Populasi', p.length], ['Pria / Wanita', `${men} / ${p.length - men}`], ['Anak-anak', kids],
    ['Desa', S.villages.filter(v => v.alive).length], ['Generasi', S.stats.maxGen], ['Pasangan', S.stats.marriages + 1],
    ['Lahir', S.stats.born], ['Wafat', S.stats.deaths], ['Karya seni', S.stats.arts],
  ];
  setH('stats', st.map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`).join(''));
  $('era').textContent = '🏛️ ' + currentEra().name;
  $('techN').textContent = S.tech.size;
  setH('techs', S.techLog.length ? S.techLog.map(t => `<span title="Ditemukan ${t.who}, tahun ${yearOf(t.day)}">${t.icon} ${t.name}</span>`).join('') : '<span style="opacity:.6">Belum ada…</span>');
  const rs = Object.entries(S.research || {}).filter(([id]) => !S.tech.has(id)).map(([id, r]) => [TECH[id], r.p / techCost(TECH[id]) / r.need, r]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  setH('research', rs.length ? rs.map(([t, f, r]) => { const ld = S.byId.get(r.lead); return `<div class="rs">${t.icon} ${t.name} <span style="color:var(--mute)">· ${Math.floor((S.day - r.start) / YEAR_DAYS)} th${ld ? ' · ' + ld.name : ''}</span>${bar(Math.min(0.99, f), '#b48cff')}</div>`; }).join('') : '<span style="opacity:.6">Belum ada…</span>');
  const jc = Object.entries(S.jobCount || {}).sort((a, b) => b[1] - a[1]);
  setH('jobs', jc.length ? jc.map(([id, n]) => `<span title="${JOB[id].name}">${JOB[id].icon} ${JOB[id].name} ${n}</span>`).join('') : '<span style="opacity:.6">Belum ada (dihitung tiap akhir tahun)</span>');
  const cnt = {}; for (const a of S.animals) if (a.alive) cnt[a.sp] = (cnt[a.sp] || 0) + 1;
  setH('animals', SPECIES.map(s => `<span title="${s.name}">${s.emoji} ${cnt[s.id] || 0}</span>`).join(''));
  const w = S.weather, se = season();
  $('wx').textContent = `${WX_ICON[w.type] || '☀️'} ${w.type} · ${w.temp}°C · 🍃 ${Math.round(w.windS * 3.6)} km/j${S.drought ? ' · 🌵 kemarau' : ''}`;
  drawMini();
  void se;
}
function drawMini() {
  const c = $('mini'), dpr = pxr(), r = c.getBoundingClientRect();
  if (c.width !== Math.round(r.width * dpr)) { c.width = r.width * dpr; c.height = r.height * dpr; }
  const x = c.getContext('2d'), H = S.stats.popHist.concat([{ y: yearOf(S.day), pop: popCount() }]);
  x.clearRect(0, 0, c.width, c.height);
  const mx = Math.max(4, ...H.map(h => h.pop)), n = H.length;
  x.strokeStyle = '#7fd18b'; x.lineWidth = 1.6 * dpr; x.beginPath();
  H.forEach((h, i) => { const px = n < 2 ? 0 : i / (n - 1) * (c.width - 8 * dpr) + 4 * dpr, py = c.height - 6 * dpr - h.pop / mx * (c.height - 16 * dpr); i ? x.lineTo(px, py) : x.moveTo(px, py); });
  x.stroke();
  x.fillStyle = '#9db3a4'; x.font = `${10 * dpr}px system-ui`; x.fillText(`puncak ${mx}`, 6 * dpr, 12 * dpr);
}

function bar(v, col) { return `<div class="bar"><i style="width:${Math.round(clamp(v, 0, 1) * 100)}%;background:${col || 'var(--acc)'}"></i></div>`; }
function nameLink(id) { const h = S.byId.get(id); return h ? `<span class="lnk" data-id="${h.id}">${h.name}</span>${h.alive ? '' : ' †'}` : '—'; }
$('insp').addEventListener('click', e => { const l = e.target.closest('.lnk'); if (!l) return; const h = S.byId.get(+l.dataset.id); if (h) { UI.selected = h.id; if (h.alive) cam.follow = h.id; updateInspector(); } });

// gulir panel (bukan halaman) ke kartu detail
function showInsp() { setTab('dunia'); lihatT = innerWidth <= 900 ? 6 : 0; const a = document.querySelector("aside"), i = $("insp"); a.scrollTop += i.getBoundingClientRect().top - a.getBoundingClientRect().top - 34; }
let lihatT = 0; // HP: panel detail ada di bawah peta, jadi beri tombol menuju ke sana
function lihatStep(dt) {
  if (lihatT > 0) lihatT -= dt; const b = $('lihat'), on = lihatT > 0; if (on) { const h = S.byId.get(UI.selected), t = UI.selVillage ? '🏘️ ' + UI.selVillage.name : UI.selAnimal ? SPEC[UI.selAnimal.sp].emoji + ' ' + SPEC[UI.selAnimal.sp].name : h ? (h.sex === 'L' ? '👨 ' : '👩 ') + h.name : ''; const x = t + ' · lihat detail ↓'; if (b.textContent !== x) b.textContent = x; }
  if (b.hidden === on) b.hidden = !on;
}
$('lihat').onclick = () => { lihatT = 0; $('insp').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
function updateInspector() {
  const el = $('insp');
  if (UI.selAnimal) {
    const a = UI.selAnimal, s = SPEC[a.sp];
    const n = S.animals.filter(x => x.alive && x.sp === a.sp).length;
    el.innerHTML = `<div class="nm">${s.emoji} ${s.name}</div><div class="row">Populasi di dunia <b>${n}</b></div><div class="row">Habitat <b>${s.biomes.map(b => TNAME[b]).join(', ')}</b></div><div class="row">${s.pred ? 'Predator — berbahaya bagi manusia' : s.dom ? 'Bisa dijinakkan' : 'Hewan liar'}</div>${a.alive ? '' : '<div class="row">Hewan ini sudah mati.</div>'}`;
    return;
  }
  if (UI.selVillage) {
    const v = UI.selVillage, hhs = [...S.households.values()].filter(h => h.vil === v.id);
    const food = hhs.reduce((s, h) => s + h.food, 0), ld = S.byId.get(v.leader);
    const herd = Object.entries(v.herd).filter(([, n]) => n > 0).map(([k, n]) => `${DOMESTIC[k]} ${n}`).join(' ') || '—';
    el.innerHTML = `<div class="nm">🏘️ ${v.name}</div>${v.alive ? '' : '<div class="row" style="color:var(--warn)">🏚️ Desa ini sudah ditinggalkan</div>'}${v.watak ? `<div class="row">Watak <b>${WATAK[v.watak].icon} ${WATAK[v.watak].name}</b></div><div class="thought">${WATAK[v.watak].desc}</div>` : '<div class="row">Watak <b>belum terbentuk</b></div>'}<div class="row">Didirikan <b>tahun ${yearOf(v.founded)}</b></div><div class="row">Penduduk <b>${v.pop}</b></div><div class="row">Keluarga <b>${hhs.length}</b></div><div class="row">Pemimpin <b>${ld ? nameLink(ld.id) : '—'}</b></div><div class="row">Cadangan makanan <b>${Math.round(food)} porsi</b></div><div class="row">Ladang <b>${v.fieldSpots.length} petak</b></div><div class="row">Ternak <b>${herd}</b></div>Ketersediaan buah liar${bar(v.forage)}Hewan buruan${bar(v.game, '#e0a85a')}Ikan${bar(v.fish, '#6bb7e0')}${v.epidemic ? '<div class="row" style="color:var(--warn)">☣️ Sedang dilanda wabah</div>' : ''}`;
    return;
  }
  const h = S.byId.get(UI.selected);
  if (!h) { el.innerHTML = 'Klik seseorang di peta untuk melihat perasaan, pikiran, kebutuhan, dan keinginannya. Klik desa atau hewan untuk info lainnya.'; return; }
  const age = ageY(h), hh = S.households.get(h.hh), v = S.villages[h.vil];
  if (!h.thought && h.alive) { h.thought = thinkOf(h, age, hh, v); h.want = wantOf(h, age, hh); }
  const ageTxt = age < 1 ? `${Math.floor(age * 12)} bulan` : `${Math.floor(age)} tahun`;
  const T = h.traits;
  const tr = [['Rasa ingin tahu', T.cur], ['Kreativitas', T.cre], ['Kemampuan sosial', T.soc], ['Keberanian', T.bra], ['Kebaikan hati', T.kin], ['Sifat agresif', T.agg]];
  const mood = h.grief > 0.4 ? '😢 berduka' : h.fear > 0.4 ? '😨 takut' : h.sick ? '🤒 sakit' : h.hunger > 0.5 ? '😣 lapar' : h.happy > 0.75 ? '😊 bahagia' : h.happy > 0.5 ? '🙂 tenang' : h.lonely > 0.6 ? '😔 kesepian' : '😐 biasa';
  const tools = Object.entries(h.tools).map(([id, d]) => { const t = TOOLS.find(x => x.id === id); return `${t.name} ${d <= 0 ? '(patah)' : Math.round(d) + '%'}`; }).join(', ') || 'belum punya';
  const kidsAlive = h.kids.filter(id => S.byId.get(id)?.alive).length;
  el.innerHTML = `
    <div class="nm">${h.sex === 'L' ? '👨' : '👩'} ${h.name} ${h.leader ? '👑' : ''}${h.alive ? '' : ' †'}</div>
    ${S.favIds && S.favIds.has(h.id) ? '<div class="row" style="color:var(--acc2)">⭐ Anggota keluarga favoritmu</div>' : h.alive ? `<button class="btn ikut" data-ikut="${h.id}">⭐ Ikuti keluarganya</button>` : ''}
    <div class="row">${h.alive ? 'Usia' : 'Wafat usia'} <b>${ageTxt}${h.alive ? '' : ' — ' + h.causeText}</b></div>
    <div class="row">Generasi <b>ke-${h.gen}</b></div>
    <div class="row">Orang tua <b>${h.father ? nameLink(h.father) + ' & ' + nameLink(h.mother) : 'Diciptakan langsung'}</b></div>
    <div class="row">Pasangan <b>${h.partner ? nameLink(h.partner) : h.widowed ? 'ditinggal wafat' : '—'}</b></div>
    <div class="row">Anak <b>${h.kids.length} (${kidsAlive} hidup)</b></div>
    <div class="row">Desa <b>${v ? v.name : '—'}</b></div>
    ${h.alive ? `
    <div class="row">Pekerjaan <b>${h.job ? JOB[h.job].icon + ' ' + JOB[h.job].name : ageY(h) < 15 ? 'anak-anak' : 'belum ada'}</b></div>
    <div class="row">Sedang <b>${ACTS[h.task] ? ACTS[h.task].icon + ' ' + ACTS[h.task].name : '—'}</b></div>
    <div class="row">Suasana hati <b>${mood}</b></div>
    <div class="thought">💭 “${h.name} ${h.thought}”</div>
    <div class="row">Keinginan <b>✨ ${h.want}</b></div>
    Kesehatan${bar(h.health, '#7fd18b')}Kenyang${bar(1 - h.hunger, '#e0b85a')}Kebahagiaan${bar(h.happy, '#ffd36b')}${h.grief > 0.05 ? 'Duka' + bar(h.grief, '#8a9fc0') : ''}${!h.partner && age > 15 ? 'Kesepian' + bar(h.lonely, '#b08ad0') : ''}
    ${h.preg ? `<div class="row">🤰 Mengandung <b>${Math.max(0, h.preg.due - S.day)} hari lagi</b></div>` : ''}
    ${h.sick ? `<div class="row" style="color:var(--warn)">🤒 Sakit ${h.sick.name}</div>` : ''}
    <div class="row">Rumah <b>${['tanpa atap (di bawah pohon)', 'gubuk daun', 'rumah kayu', 'rumah batu', 'rumah modern'][hh ? hh.shelter : 0]}</b></div>
    <div class="row">Makanan keluarga <b>${hh ? Math.round(hh.food) : 0} porsi</b></div>` : ''}
    <div class="row">Alat <b>${tools}</b></div>
    ${h.inventions.length ? `<div class="row">Penemuan <b>${h.inventions.map(id => TECH[id].icon + ' ' + TECH[id].name).join(', ')}</b></div>` : ''}
    <div style="margin-top:6px;color:var(--mute);font-size:12px">Kepribadian</div>
    ${tr.map(([k, val]) => `<div class="row" style="font-size:12px">${k}<b>${'●'.repeat(Math.round(val * 5))}${'○'.repeat(5 - Math.round(val * 5))}</b></div>`).join('')}
  `;
}

// ===== kamera sutradara: menyorot peristiwa penting secara otomatis =====
const DIR = { on: true, t: 0, seen: 0, step: 0, to: null };
function dirReset() { DIR.t = 0; DIR.seen = 0; DIR.step = 0; DIR.to = null; BAN.q.length = 0; BAN.t = 0; $('banner').className = ''; $('dirCap').hidden = true; }
function dirSet(on) {
  if (DIR.on === on) return;
  DIR.on = on; $('btnDir').classList.toggle('aktif', on); $('btnDir').setAttribute('aria-pressed', on);
  if (on) { DIR.t = 0; cam.manual = false; cam.follow = 0; UI.selected = 0; } else { $('dirCap').hidden = true; DIR.to = null; }
}
function dirStep(dt) {
  if (!DIR.on || !$('startModal').hidden || !$('endModal').hidden || !$('pulangModal').hidden || S.paused || S.over) return;
  DIR.t -= dt;
  const f = S.focus, wide = () => ({ x: 0, y: 0, zoom: 1 });
  if (f && f.n !== DIR.seen && (DIR.t <= 0 || (DIR.to && !DIR.to.ev && DIR.to.age > 3))) {
    DIR.seen = f.n; DIR.t = 7.5; DIR.to = { x: f.x, y: f.y, id: f.id, zoom: f.t === 'desa' ? 2.6 : 4, ev: true, age: 0, text: f.text };
  } else if (DIR.t <= 0) {
    DIR.step++;
    const vs = S.villages.filter(v => v.alive), h = S.alive.length ? S.alive[(Math.random() * S.alive.length) | 0] : null;
    if (DIR.step === 1 && S.alive[0]) { const a = S.alive[0]; DIR.to = { x: a.x, y: a.y, id: a.id, zoom: 5, age: 0, text: '👫 Adam & Hawa memulai hidup mereka' }; DIR.t = 9; }
    else if (DIR.step % 3 === 2 || !h) { DIR.to = { ...wide(), age: 0, text: '🌍 Seluruh dunia' }; DIR.t = 11; }
    else if (DIR.step % 3 === 0 && vs.length) { const v = vs[(Math.random() * vs.length) | 0]; DIR.to = { x: v.x, y: v.y, zoom: 2.6, age: 0, text: `🏘️ ${v.name}, ${v.pop || S.alive.length} jiwa` }; DIR.t = 10; }
    else { DIR.to = { x: h.x, y: h.y, id: h.id, zoom: 4.4, age: 0, text: `${ACTS[h.task] ? ACTS[h.task].icon : '👤'} ${h.name} sedang ${ACTS[h.task] ? ACTS[h.task].name : 'berjalan'}` }; DIR.t = 9; }
  }
  const o = DIR.to; if (!o) return; o.age += dt;
  if (o.id) { const h = S.byId.get(o.id); if (h && h.alive) { o.x = h.x; o.y = h.y; } }
  if (!cam.manual) { cam.tyaw += dt * (o.zoom === 1 ? 5 : 3); cam.tpitch += ((o.zoom === 1 ? 46 : o.zoom < 3 ? 38 : 31) - cam.tpitch) * Math.min(1, dt * 0.8); } // mengitari pelan, kecuali pemain sudah mengatur sendiri
  const [tx, ty] = o.zoom === 1 ? [0, 0] : aimAt(o.x, o.y, 10), r = 1 - Math.exp(-dt * 1.5);
  cam.zoom *= Math.pow(o.zoom / cam.zoom, r); cam.x += (tx - cam.x) * r; cam.y += (ty - cam.y) * r;
  if (o.text && $('dirCap').textContent !== o.text) $('dirCap').textContent = o.text;
  $('dirCap').hidden = !o.text;
}

// ===== kartu peristiwa besar =====
const BAN = { q: [], t: 0 };
function banner(e) {
  if (e.type === 'temu') { const t = S.techLog[S.techLog.length - 1], x = S.techLog.find(q => e.text.includes(`${q.icon} ${q.name} —`)) || t; if (!x) return; BAN.q.push({ i: x.icon, a: 'Penemuan baru', b: x.name, c: `oleh ${x.who}, tahun ke-${yearOf(x.day)}` }); }
  else if (e.type === 'era') { if (!e.text.includes('ERA BARU')) return; BAN.q.push({ i: '🏛️', a: 'Zaman baru dimulai', b: currentEra().name, c: `tahun ke-${yearOf(S.day)}`, big: 1 }); }
  else BAN.q.push({ i: '🕯️', a: 'Perpisahan', b: e.text.includes('Adam') ? 'Adam telah tiada' : 'Hawa telah tiada', c: 'Seluruh keturunannya berduka' });
  while (BAN.q.length > 3) BAN.q.splice(BAN.q.findIndex(q => !q.big) < 0 ? 0 : BAN.q.findIndex(q => !q.big), 1);
}
function bannerStep(dt) {
  if (BAN.t > 0) { BAN.t -= dt; if (BAN.t <= 0.35) $('banner').classList.remove('buka'); return; }
  const n = BAN.q.shift(); if (!n || !$('endModal').hidden) return;
  $('banner').innerHTML = `<span class="bi">${n.i}</span><span><small>${n.a}</small><b>${n.b}</b><em>${n.c}</em></span>`;
  $('banner').className = 'buka' + (n.big ? ' besar' : ''); BAN.t = n.big ? 4.6 : 3.4;
}

// ===== "Berikutnya": alasan untuk terus menonton =====
function updateNext() {
  const rs = Object.entries(S.research || {}).filter(([id]) => !S.tech.has(id)).map(([id, r]) => [TECH[id], r.p / techCost(TECH[id]) / r.need]).sort((a, b) => b[1] - a[1])[0];
  const rows = [];
  for (const o of S.goals.act.slice(0, 3)) { const w = goalView(o); rows.push([`${w.icon} ${w.name}`, w.f, w.left === undefined ? w.desc : `${Math.round(w.f * 100)}% · sisa ${Math.ceil(w.left)} th`]); }
  if (rs && rs[0].idx !== undefined) rows.push([`${rs[0].icon} ${rs[0].name}`, Math.min(0.99, rs[1]), rs[1] > 0.75 ? 'hampir ditemukan!' : 'sedang dicoba-coba']);
  setH('next', '<b>🎯 Misi <span>lihat semua ›</span></b>' + rows.map(([a, f, c]) => `<div><span>${a}</span><i><u style="width:${Math.round(f * 100)}%"></u></i><small>${c}</small></div>`).join(''));
}

// ===== loop =====
function frame(t) {
  const raf = t - (UI.lastT || t), dt = Math.min(0.1, raf / 1000), c0 = performance.now(); UI.lastT = t;
  advance(dt);
  if (cv.width < 10) resize();
  dirStep(dt); holdStep(dt); bannerStep(dt);
  renderFrame(cv, g, S.paused ? dt * 0.3 : dt);
  flushLog(); guardUI(dt); goalUI(dt); soundUI(dt); lihatStep(dt);
  const left = S.unlimited ? S.real : Math.max(0, MAX_REAL_SECONDS - S.real);
  $('timer').textContent = `${S.unlimited ? '∞ ' : ''}${String(Math.floor(left / 60)).padStart(2, '0')}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  $('timer').classList.toggle('low', !S.unlimited && left < 60);
  const se = season();
  $('clk').textContent = `Tahun ${yearOf(S.day)} · Hari ${(S.day % YEAR_DAYS) + 1}`;
  $('clk2').textContent = `${se.icon} ${se.name}${S.paused && !S.over ? ' · dijeda' : ''}`;
  $('lagChip').hidden = !S.lag;
  UI.sideT -= dt; if (UI.sideT <= 0 && !UI.down) { updateSide(); updateNext(); UI.sideT = 0.5; }
  UI.inspT -= dt; if (UI.inspT <= 0 && !UI.down) { updateInspector(); UI.inspT = 0.4; }
  UI.cpu = (UI.cpu || 0) * 0.95 + (performance.now() - c0) * 0.05; glTune(raf, UI.cpu);
  requestAnimationFrame(frame);
}

// ===== ringkasan akhir =====
function onSimEnd(reason) {
  if (reason === 'punah') DB.del(); else saveNow();
  $('btnPause').textContent = '⏹ Selesai';
  setTimeout(() => { if (!S.over) return; flushLog(); showSummary(reason); }, 300);
}
function descendantsOf(id) {
  let n = 0; const seen = new Set(), st = [...(S.byId.get(id)?.kids || [])];
  while (st.length) { const k = st.pop(); if (seen.has(k)) continue; seen.add(k); n++; st.push(...(S.byId.get(k)?.kids || [])); }
  return n;
}
function showSummary(reason) {
  const years = (S.day / YEAR_DAYS).toFixed(1).replace('.', ','), st = S.stats, pop = popCount();
  const adam = S.humans[0], hawa = S.humans[1];
  const dead = S.humans.filter(h => !h.alive);
  const avgLife = dead.length ? dead.reduce((s, h) => s + (h.died - h.born) / YEAR_DAYS, 0) / dead.length : 0;
  const adults = dead.filter(h => (h.died - h.born) / YEAR_DAYS >= 15);
  const avgAdult = adults.length ? adults.reduce((s, h) => s + (h.died - h.born) / YEAR_DAYS, 0) / adults.length : 0;
  const byKids = [...S.humans].sort((a, b) => b.kids.length - a.kids.length)[0];
  const byInv = [...S.humans].sort((a, b) => b.inventions.length - a.inventions.length)[0];
  const byArt = [...S.humans].sort((a, b) => b.arts - a.arts)[0];
  const oldestAlive = S.alive.reduce((b, h) => (!b || ageY(h) > ageY(b) ? h : b), null);
  const era = currentEra();
  const fate = h => h.alive ? `masih hidup (${Math.floor(ageY(h))} th)` : `wafat usia ${Math.floor((h.died - h.born) / YEAR_DAYS)} th, tahun ke-${yearOf(h.died)} — ${h.causeText}`;
  const causes = Object.entries(st.causes).sort((a, b) => b[1] - a[1]);
  const cmax = causes.length ? causes[0][1] : 1;
  const vils = S.villages.map(v => `${v.name} (${v.alive ? v.pop + ' jiwa' : 'ditinggalkan'})`).join(', ');
  const reasonTxt = reason === 'punah' ? '⚫ Umat manusia punah' : reason === 'manual' ? '⏹️ Dihentikan manual' : '⏱️ Batas 15 menit tercapai';
  const narr = narrative({ years, pop, era, adam, hawa, avgAdult });
  $('endCard').innerHTML = `
    <h1>📜 Ringkasan Dunia Awal</h1>
    <p style="color:var(--mute)">${reasonTxt} · ${years} tahun dunia berjalan · seed ${S.seed}</p>
    <p>${narr}</p>
    <div class="kpis">
      <div class="kpi"><b>${pop}</b><span>populasi akhir</span></div>
      <div class="kpi"><b>${st.peak}</b><span>puncak populasi (th ${st.peakYear})</span></div>
      <div class="kpi"><b>${st.born}</b><span>kelahiran</span></div>
      <div class="kpi"><b>${st.deaths}</b><span>kematian</span></div>
      <div class="kpi"><b>${st.maxGen}</b><span>generasi</span></div>
      <div class="kpi"><b>${S.tech.size}/${TECHS.length}</b><span>penemuan</span></div>
      <div class="kpi"><b>${S.villages.filter(v => v.alive).length}</b><span>desa berdiri</span></div>
      <div class="kpi"><b>${avgAdult.toFixed(0)} th</b><span>rata-rata umur dewasa</span></div>
    </div>
    <h2>Pencapaian peradaban</h2>
    <p><b>${era.name}</b>. ${st.arts} karya seni, ${st.songs} lagu, ${st.stories} cerita rakyat, ${st.toolsMade} alat dibuat dan ${st.toolsFixed} kali alat diperbaiki, ${st.marriages + 1} pasangan menikah.</p>
    <canvas id="sumChart"></canvas>
    <div class="grid2">
      <div>
        <h2>Nasib Adam & Hawa</h2>
        <p>👨 <b>Adam</b>: ${fate(adam)}; ${adam.kids.length} anak, ${descendantsOf(adam.id)} keturunan.<br>👩 <b>Hawa</b>: ${fate(hawa)}; ${hawa.kids.length} anak, ${descendantsOf(hawa.id)} keturunan.</p>
        <h2>Tokoh menonjol</h2>
        <p>👴 Umur terpanjang: <b>${st.oldest ? st.oldest.name + ' (' + Math.floor(st.oldest.age) + ' th)' : '—'}</b><br>
        👪 Anak terbanyak: <b>${byKids.name} (${byKids.kids.length})</b><br>
        💡 Penemu terbesar: <b>${byInv.inventions.length ? byInv.name + ' (' + byInv.inventions.length + ' penemuan)' : '—'}</b><br>
        🎨 Seniman paling produktif: <b>${byArt.arts ? byArt.name + ' (' + byArt.arts + ' karya)' : '—'}</b><br>
        ${oldestAlive ? `🧓 Tertua yang masih hidup: <b>${oldestAlive.name} (${Math.floor(ageY(oldestAlive))} th)</b>` : ''}</p>
        <h2>Desa</h2><p>${vils}</p>
      </div>
      <div>
        <h2>Penyebab kematian</h2>
        ${causes.map(([k, n]) => `<div class="cbar"><span>${CAUSES[k]}</span><i style="width:${Math.max(4, n / cmax * 180)}px"></i>${n}</div>`).join('') || '<p>Belum ada yang wafat.</p>'}
        <p style="font-size:12.5px;color:var(--mute)">Rata-rata usia saat wafat (semua umur, termasuk bayi): ${avgLife.toFixed(1).replace('.', ',')} tahun.</p>
        <h2>Bencana & wabah (${st.disasters.length})</h2>
        <ul class="tl">${st.disasters.slice(-8).map(d => `<li><time>Th ${yearOf(d.day)}</time>${d.text}</li>`).join('') || '<li>Tidak ada bencana besar.</li>'}</ul>
      </div>
    </div>
    <h2>Penemuan & teknologi</h2>
    <ul class="tl">${S.techLog.map(t => `<li><time>Th ${yearOf(t.day)}</time>${t.icon} <b>${t.name}</b> — oleh ${t.who} (usia ${t.age})${t.yrs >= 1 ? `, setelah ±${Math.round(t.yrs)} th percobaan` : ''}</li>`).join('') || '<li>Belum ada penemuan.</li>'}</ul>
    <h2>Hampir ditemukan</h2>
    <p>${Object.entries(S.research || {}).filter(([id]) => !S.tech.has(id)).map(([id, r]) => [TECH[id], Math.min(99, Math.round(r.p / techCost(TECH[id]) / r.need * 100))]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t, p]) => `${t.icon} ${t.name} (${p}%)`).join(' · ') || '—'}</p>
    <h2>Pekerjaan penduduk (akhir simulasi)</h2>
    <p>${Object.entries(S.jobCount || {}).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${JOB[id].icon} ${JOB[id].name}: <b>${n}</b>`).join(' · ') || '—'}</p>
    <h2>Perjalananmu sebagai Penjaga</h2>
    <p>🎯 ${S.goals.done.length} misi selesai · 🌟 ${S.goals.stars} bintang (tingkat ${guardLevel() + 1}) · 📖 Buku Dunia ${bookCount().join('/')}${S.fav ? `<br>⭐ Keluarga favorit: ${S.fav.line.map(x => x.name).join(' → ')}` : ''}</p>
    ${S.guard.hist.length ? `<h2>Jejak keputusanmu</h2>${jejakHTML(S.guard.hist)}` : ''}
    <h2>Garis waktu peristiwa penting</h2>
    <ul class="tl">${st.milestones.filter(m => !m.text.includes('ditemukan oleh')).map(m => `<li><time>Th ${yearOf(m.day)}</time>${m.text}</li>`).join('')}</ul>
    <div class="actions">
      ${reason !== 'punah' ? '<button class="btn primary" id="sGo">♾️ Lanjutkan dunia ini</button>' : ''}
      <button class="btn${reason === 'punah' ? ' primary' : ''}" id="sNew">🌍 Mulai dunia baru</button>
      <button class="btn" id="sCard">📸 Bagikan duniaku</button>
      <button class="btn" id="sLook">👀 Lihat dunia terakhir</button>
      <button class="btn" id="sDl">⬇️ Unduh ringkasan (.txt)</button>
    </div>`;
  $('endModal').hidden = false;
  drawSumChart();
  if ($('sGo')) $('sGo').onclick = resumeWorld;
  $('sNew').onclick = () => { $('endModal').hidden = true; boot((Math.random() * 1e9) | 0); startScreen(); };
  $('sCard').onclick = openCard;
  $('sLook').onclick = () => { $('endModal').hidden = true; };
  $('sDl').onclick = () => {
    const txt = $('endCard').innerText.replace(/\n{3,}/g, '\n\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' })); a.download = `ringkasan-dunia-awal-${S.seed}.txt`; a.click();
  };
}
function narrative({ years, pop, era, adam, hawa, avgAdult }) {
  const st = S.stats, first = S.techLog[0], last = S.techLog[S.techLog.length - 1];
  let s = `Selama ${years} tahun, dunia kecil ini berkembang dari dua manusia — Adam dan Hawa — menjadi ${pop > 0 ? pop + ' jiwa yang tersebar di ' + S.villages.filter(v => v.alive).length + ' desa' : 'sebuah kisah yang berakhir dengan kepunahan'}. `;
  s += `Sebanyak ${st.born} bayi lahir dalam ${st.maxGen} generasi. `;
  if (first) s += `Penemuan pertama adalah ${first.name} oleh ${first.who}${last && last !== first ? ', dan yang terakhir ' + last.name + ' oleh ' + last.who + ' pada tahun ke-' + yearOf(last.day) : ''}. `;
  s += `Pada akhir simulasi, umat manusia berada di ${era.name}. `;
  if (st.causes.lapar > st.deaths * 0.2) s += 'Kelaparan menjadi tantangan terbesar mereka. ';
  else if ((st.causes.penyakit || 0) + (st.causes.bayi || 0) > st.deaths * 0.35) s += 'Penyakit, terutama pada bayi, menjadi musuh terbesar. ';
  if (avgAdult) s += `Mereka yang berhasil melewati masa kanak-kanak rata-rata hidup hingga ${avgAdult.toFixed(0)} tahun.`;
  return s;
}
function drawSumChart() {
  const c = $('sumChart'), dpr = pxr(), r = c.getBoundingClientRect();
  c.width = r.width * dpr; c.height = r.height * dpr;
  const x = c.getContext('2d'), H = S.stats.popHist;
  if (H.length < 2) { x.fillStyle = '#9db3a4'; x.font = `${12 * dpr}px system-ui`; x.fillText('Data kurang dari 2 tahun — grafik populasi muncul jika simulasi berjalan lebih lama.', 12 * dpr, 24 * dpr); return; }
  const mx = Math.max(...H.map(h => h.pop)), mt = TECHS.length, pad = 30 * dpr, W2 = c.width - pad - 10 * dpr, H2 = c.height - 2 * pad;
  x.strokeStyle = '#2c3b32'; x.lineWidth = dpr;
  for (let i = 0; i <= 4; i++) { const y = pad + H2 * i / 4; x.beginPath(); x.moveTo(pad, y); x.lineTo(pad + W2, y); x.stroke(); }
  const line = (key, max, col) => { x.strokeStyle = col; x.lineWidth = 2 * dpr; x.beginPath(); H.forEach((h, i) => { const px = pad + i / (H.length - 1) * W2, py = pad + H2 - h[key] / max * H2; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
  line('pop', mx, '#7fd18b'); line('tech', mt, '#ffd36b');
  x.fillStyle = '#9db3a4'; x.font = `${11 * dpr}px system-ui`;
  x.fillText(`Populasi (maks ${mx})`, pad, 16 * dpr); x.fillStyle = '#ffd36b'; x.fillText('Penemuan', pad + 150 * dpr, 16 * dpr);
  x.fillStyle = '#9db3a4'; x.fillText('Th 1', pad, c.height - 8 * dpr); x.textAlign = 'right'; x.fillText(`Th ${H[H.length - 1].y}`, pad + W2, c.height - 8 * dpr);
}

// ===== uji cepat (untuk pengembang) =====
window.__dunia = {
  ff(years) { const was = S.paused; S.paused = false; const t0 = performance.now(); for (let i = 0; i < years * YEAR_DAYS && !S.over; i++) { dailyTick(); S.simTime = S.day * DAY + 1; } S.paused = was; for (const h of S.alive) { const hh = S.households.get(h.hh); if (hh) { h.x = hh.x; h.y = hh.y + 7; } } return { ms: Math.round(performance.now() - t0), year: yearOf(S.day), pop: popCount(), tech: S.tech.size, vil: S.villages.filter(v => v.alive).length, era: currentEra().name, causes: S.stats.causes }; },
  get S() { return S; },
};

glInit();
resize();
boot(seed); startScreen();
requestAnimationFrame(frame);
