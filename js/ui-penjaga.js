// ===== Dunia Awal — antarmuka Penjaga Dunia: simpanan, kekuatan, pilihan =====
'use strict';
const el = id => document.getElementById(id);

// ---- simpanan otomatis (IndexedDB, tetap di perangkat ini) ----
const DB = {
  open: () => new Promise((ok, no) => { const r = indexedDB.open('dunia-awal', 1); r.onupgradeneeded = () => r.result.createObjectStore('dunia'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }),
  async run(mode, f) { const d = await DB.open(); try { return await new Promise((ok, no) => { const t = d.transaction('dunia', mode), q = f(t.objectStore('dunia')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } },
  get: () => DB.run('readonly', s => s.get('utama')).catch(() => null),
  put: o => DB.run('readwrite', s => s.put(o, 'utama')),
  del: () => DB.run('readwrite', s => s.delete('utama')).catch(() => {}),
};
const SAVE = { on: false, t: 20, busy: false, had: null };
async function saveNow() {
  if (!SAVE.on || SAVE.busy || (S.over && S.endReason === 'punah')) return false;
  SAVE.busy = true;
  try { await DB.put({ v: 1, at: Date.now(), info: { tahun: yearOf(S.day), pop: popCount(), era: currentEra().name }, dunia: packWorld() }); setChip('💾 tersimpan'); return true; }
  catch (e) { console.warn('simpan gagal', e); setChip('⚠️ gagal menyimpan'); return false; }
  finally { SAVE.busy = false; }
}
let chipT = 0;
function setChip(t) { el('saveChip').textContent = t; el('saveChip').hidden = false; clearTimeout(chipT); chipT = setTimeout(() => { el('saveChip').hidden = true; }, 2200); }
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
window.addEventListener('pagehide', () => saveNow());

const ago = ms => { const m = ms / 6e4; return m < 2 ? 'baru saja' : m < 90 ? `${Math.round(m)} menit lalu` : m < 2880 ? `${Math.round(m / 60)} jam lalu` : `${Math.round(m / 1440)} hari lalu`; };
// layar awal: tawarkan dunia yang tersimpan
async function startScreen() {
  SAVE.on = false; el('startModal').hidden = false; el('btnStart').disabled = true; // tunggu sampai simpanan lama terbaca
  const s = SAVE.had = await DB.get(), box = el('lanjut'); el('btnStart').disabled = false;
  box.hidden = !s; el('btnStart').textContent = s ? '🌱 Mulai dunia baru' : '▶ Mulai Simulasi'; el('btnStart').classList.toggle('primary', !s);
  if (s) box.innerHTML = `<div><b>Duniamu menunggu</b><span>Tahun ${s.info.tahun} · ${s.info.pop} jiwa · ${s.info.era} · disimpan ${ago(Date.now() - s.at)}</span></div><button class="btn primary" id="btnLanjut">▶ Lanjutkan dunia</button>`;
  if (s) el('btnLanjut').onclick = () => continueWorld(s);
}
function begin() { SAVE.on = true; SAVE.t = 20; el('startModal').hidden = true; S.paused = false; $('btnPause').textContent = '⏸ Jeda'; }
function startNew() {
  if (S.over) boot((Math.random() * 1e9) | 0);
  if (SAVE.had && !confirm(`Dunia lamamu (tahun ${SAVE.had.info.tahun}, ${SAVE.had.info.pop} jiwa) akan digantikan dunia baru. Lanjut?`)) return;
  SAVE.had = null; begin(); setTimeout(saveNow, 3000);
}
async function continueWorld(s) {
  const btn = el('btnLanjut'), lain = ['btnStart', 'btnReseed', 'seedIn', 'btnBuku'], kunci = q => { btn.disabled = q; for (const k of lain) el(k).disabled = q; }; kunci(true);
  try { unpackWorld(s.dunia); showWorld(); } catch (e) { console.warn(e); kunci(false); boot((Math.random() * 1e9) | 0); alert('Dunia tersimpan tidak bisa dibuka. Kamu masih bisa memulai dunia baru.'); return; }
  const Y = awayYears(Date.now() - s.at), a = awaySnap(); let i = 0;
  if (Y) { // dunia berputar selama pemain pergi, dikerjakan sedikit-sedikit agar layar tidak macet
    for (const N = Y * YEAR_DAYS; i < N && !S.over && popCount() > a.pop * 0.6;) {
      const t = performance.now(); while (performance.now() - t < 30 && i < N && !S.over) { dailyTick(); i++; }
      S.simTime = S.day * DAY + 1; btn.textContent = `Dunia berputar… ${Math.round(i / N * 100)}%`; await new Promise(r => setTimeout(r, 0));
    }
    S.fx.length = 0; S.logQueue.length = 0; NOTE.length = 0; S.guard.energy = 100; S.floraDirty = true;
    for (const h of S.alive) { const hh = S.households.get(h.hh); if (hh) { h.x = hh.x; h.y = hh.y + 7; } }
    if (S.over) { kunci(false); SAVE.had = null; el('startModal').hidden = true; return; }
  }
  kunci(false); el('startModal').hidden = true; SAVE.on = true;
  if (!i) { begin(); return; }
  const y = Math.max(1, Math.round(i / YEAR_DAYS));
  el('pulangCard').innerHTML = `<h1>🌙 Selama kamu pergi…</h1><p>${y} tahun berlalu di duniamu. Kini tahun ${yearOf(S.day)}.</p><ul>${awayReport(a).map(x => `<li>${x}</li>`).join('')}</ul><p>⚡ Tenagamu sebagai Penjaga sudah penuh.</p><div class="actions"><button class="btn primary" id="btnPulang">▶ Lihat duniaku</button></div>`;
  el('pulangModal').hidden = false; el('btnPulang').focus();
  el('btnPulang').onclick = () => { el('pulangModal').hidden = true; begin(); saveNow(); };
}

// ---- kekuatan ----
const KUASA = { pick: null };
el('kuasaBtns').innerHTML = POWERS.map(p => `<button data-p="${p.id}" title="${p.name}: ${p.desc}"><span>${p.icon}</span><b>${p.name}</b><small>${p.cost}</small></button>`).join('');
el('kuasaBtns').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const p = POWER[b.dataset.p];
  if (KUASA.pick === p.id) { pickPower(null); return; }
  if (S.over || S.choice) return;
  if (S.guard.energy < p.cost) { hint(`${p.icon} ${p.name} butuh ${p.cost} tenaga. Tenaga terisi pelan-pelan dan bertambah saat kamu mengambil keputusan.`, 3500); return; }
  const vs = liveVils(1); if (vs.length === 1) { pickPower(null); use(p.id, vs[0]); return; }
  pickPower(p.id);
});
let hintT = 0;
function hint(t, ms) { const h = el('kuasaHint'); h.textContent = t; h.hidden = !t; clearTimeout(hintT); if (ms) hintT = setTimeout(() => { h.hidden = true; }, ms); }
function pickPower(id) { KUASA.pick = id; el('stage').classList.toggle('membidik', !!id); hint(id ? `${POWER[id].icon} ${POWER[id].desc} Klik desa tujuan di peta.` : ''); }
function use(id, v) { const p = POWER[id]; if (castPower(id, v)) hint(`${p.icon} ${p.name} untuk ${v.name}`, 2500); else hint(`${p.icon} ${p.name} belum bisa dipakai di ${v.name}.`, 2500); }
function castAt(px, py) {
  const v = top1(liveVils(1), o => { const q = proj(o.x, o.y, 0); return -Math.hypot(q[0] - px, q[1] - py); });
  const id = KUASA.pick; pickPower(null); if (v) use(id, v);
}

// ---- pilihan ----
let shown = null;
const jejakKey = () => { const h = S.guard.hist, e = h[h.length - 1]; return (e ? e.n : 0) + ':' + S.later.length; };
function guardUI(dt) {
  const G = S.guard;
  if (SAVE.on && !S.paused) { SAVE.t -= dt; if (SAVE.t <= 0) { SAVE.t = 25; saveNow(); } }
  const e = Math.floor(G.energy); if (KUASA.e !== e) {
    KUASA.e = e; el('tenagaN').textContent = e; el('tenagaBar').style.width = e + '%';
    for (const b of el('kuasaBtns').children) b.classList.toggle('kurang', e < POWER[b.dataset.p].cost);
  }
  if (KUASA.pick !== KUASA.lit) { KUASA.lit = KUASA.pick; for (const b of el('kuasaBtns').children) { b.classList.toggle('on', b.dataset.p === KUASA.pick); b.setAttribute('aria-pressed', b.dataset.p === KUASA.pick); } }
  const c = S.choice, box = el('pilihan');
  if (c !== shown) {
    shown = c; box.hidden = !c;
    if (c) {
      pickPower(null); const d = CHOICE[c.id], q = d.q(c.c, S.villages[c.c.vil]);
      box.innerHTML = `<b class="pj"></b><p></p><div class="po">${d.o.map((o, i) => `<button data-i="${i}"><b>${o[0]}</b><small>${o[1]}</small><span class="tanda">${(w => w ? `<i title="Membentuk watak: ${w.name}">${w.icon}</i>` : '')(WATAK[(CH_OPT[c.id] || [])[i]])}${BOOK.has['p_' + c.id + i] ? '' : '<i class="baru">baru</i>'}</span></button>`).join('')}</div><i><u></u></i><small class="pw">Waktu berhenti sejenak. Bila kamu diam, warga memutuskan sendiri.</small>`;
      box.querySelector('.pj').textContent = q[0]; box.querySelector('p').textContent = q[1];
    }
  }
  if (c) box.querySelector('u').style.width = Math.max(0, c.left / c.len * 100) + '%';
  if (KUASA.h !== jejakKey()) { KUASA.h = jejakKey(); el('jejak').innerHTML = jejakHTML(G.hist.slice(-5).reverse()); }
}
const jejakHTML = a => a.length ? a.map(h => `<div class="jj"><time>Th ${yearOf(h.day)}</time> <b>${h.q}</b><br>${h.auto ? '👥' : '⚖️'} ${h.pick}. ${h.res}${h.after ? `<em>↪️ ${h.after}</em>` : ''}</div>`).join('') : '<span style="opacity:.6">Belum ada. Keputusan pertama datang sebentar lagi.</span>';
el('pilihan').addEventListener('click', e => { const b = e.target.closest('button'); if (b && S.choice && !S.paused) answer(+b.dataset.i); });
function guardKey(e) { // true bila tombol sudah dipakai
  if (e.code === 'Escape' && KUASA.pick) { pickPower(null); return true; }
  if (S.choice && !S.paused && /^Digit[1-3]$/.test(e.code)) { const i = +e.code.slice(5) - 1; if (CHOICE[S.choice.id].o[i]) answer(i); return true; }
  return false;
}
