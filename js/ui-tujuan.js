// ===== Dunia Awal — antarmuka tujuan: tab Tujuan, keluarga favorit, Buku Dunia =====
'use strict';

// ---- Buku Dunia tersimpan terpisah dari dunia, jadi tidak hilang saat memulai dunia baru ----
DB.run('readonly', s => s.get('buku')).then(b => { if (b) for (const k in b) if (!BOOK.has[k]) BOOK.has[k] = b[k]; BOOK.t = 0; }).catch(() => {}).finally(() => { BOOK.ready = true; });
function saveBook() { if (!BOOK.ready || !BOOK.dirty) return; BOOK.dirty = false; DB.run('readwrite', s => s.put({ ...BOOK.has }, 'buku')).catch(() => { BOOK.dirty = true; }); }
document.addEventListener('visibilitychange', () => { if (document.hidden) saveBook(); });
window.addEventListener('pagehide', saveBook);

// ---- tab panel kanan ----
const TAB = { on: 'dunia', t: 0 };
function setTab(k) {
  TAB.on = k; TAB.t = 0;
  for (const b of document.querySelectorAll('#tabs button')) { const on = b.dataset.t === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
  el('tabDunia').hidden = k !== 'dunia'; el('tabTujuan').hidden = k !== 'tujuan';
  document.querySelector('aside').scrollTop = 0; if (k === 'tujuan') { el('tabDot').hidden = true; drawGoals(); }
}
el('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.t); });
el('next').addEventListener('click', () => { setTab('tujuan'); if (innerWidth <= 900) document.querySelector('aside').scrollIntoView({ behavior: 'smooth' }); });

el('next').addEventListener('keydown', e => { if (e.code === 'Enter') el('next').click(); });

function goTo(o, id) { dirSet(false); cam.follow = id || 0; if (cam.zoom < 3) cam.zoom = 3; const p = aimAt(o.x, o.y, 10); cam.x = p[0]; cam.y = p[1]; if (innerWidth <= 900) el('stage').scrollIntoView({ behavior: 'smooth' }); }
function watch(id) { const h = S.byId.get(id); if (!h) return; UI.selected = id; UI.selAnimal = null; UI.selVillage = null; updateInspector(); if (h.alive) goTo(h, id); }

const pct = f => `<i class="pg"><u style="width:${Math.round(f * 100)}%"></u></i>`;
function goalCard(o) {
  const w = goalView(o), l = w.left === undefined ? 'tanpa batas waktu' : w.left < 1 ? 'tahun terakhir' : `sisa ${Math.ceil(w.left)} tahun`;
  return `<div class="gc${w.main ? ' utama' : ''}"><span class="gi">${w.icon}</span><div><b>${w.name}</b><small>${w.desc}</small>${pct(w.f)}<em>${w.hold ? 'bertahan ' : ''}${Math.round(w.f * 100)}% · ${l} · hadiah ⚡${w.e} 🌟${w.s}</em></div>${w.vil !== undefined ? `<button class="mini" data-v="${w.vil}" title="Lihat desa ini di peta" aria-label="Lihat desa di peta">📍</button>` : ''}</div>`;
}
function favHTML() {
  const F = S.fav;
  if (!F || F.end) {
    const a = favPicks();
    return (F ? `<p class="redup">Garis keluarga ${F.line[0].name} berakhir setelah ${F.line.length} kepala keluarga. Kamu bisa mengikuti keluarga lain.</p>` : '<p class="redup">Ikuti satu keluarga turun-temurun. Kabar mereka selalu diberitakan, dan saat kepala keluarga wafat, anaknya meneruskan.</p>') +
      (a.length ? a.map(h => `<button class="calon" data-f="${h.id}"><b>${h.sex === 'L' ? '👨' : '👩'} ${h.name}</b><small>${Math.floor(ageY(h))} tahun · ${kin(h).length} anak · ${S.villages[h.vil].name}${h.inventions.length ? ' · 💡 penemu' : ''}${h.leader ? ' · 👑 pemimpin' : ''}</small></button>`).join('') + '<p class="redup">Atau klik siapa saja di peta, lalu tekan “Ikuti keluarganya”.</p>' : '<p class="redup">Belum ada orang dewasa yang bisa diikuti.</p>');
  }
  const h = S.byId.get(F.head), pr = S.byId.get(h.partner), kids = kin(h), all = favFolk();
  const who = x => `<span class="lnk" data-id="${x.id}">${x.name}</span> <small>${ageY(x) < 1 ? 'bayi' : Math.floor(ageY(x)) + ' th'}${x.sick ? ' 🤒' : ''}${x.preg ? ' 🤰' : ''}${x.leader ? ' 👑' : ''}</small>`;
  return `<div class="gc utama"><span class="gi">⭐</span><div><b>Keluarga ${h.name}</b><small>Kepala keluarga ke-${F.line.length} · ${all.length} anggota · ${S.villages[h.vil].name} · diikuti ${Math.floor((S.day - F.start) / YEAR_DAYS)} tahun</small></div></div>
    <div class="row">Kepala keluarga <b>${who(h)}</b></div><div class="row">Pasangan <b>${pr && pr.alive ? who(pr) : '—'}</b></div>
    <div class="row">Anak <b class="kanan">${kids.length ? kids.map(who).join(', ') : '—'}</b></div><div class="row">Cucu <b>${kids.reduce((n, k) => n + kin(k).length, 0)}</b></div>
    <div class="duo"><button class="btn" id="favBless" ${S.guard.energy < BLESS || S.choice || S.over ? 'disabled' : ''} title="Sembuhkan semua anggota dan isi lumbung mereka">🙏 Beri restu <small>⚡${BLESS}</small></button><button class="btn" id="favStop">Ganti keluarga</button></div>
    ${F.line.length > 1 ? `<p class="redup">Garis: ${F.line.slice(-8).map(x => x.name).join(' → ')}</p>` : ''}`;
}
function drawGoals() {
  const G = S.goals, l = guardLevel(), nx = LEVELS[l + 1], [n, t] = TAB.count || (TAB.count = bookCount());
  setH('gLevel', `<div class="gc"><span class="gi">🌟</span><div><b>Penjaga tingkat ${l + 1}</b><small>${G.stars} bintang${l ? ` · tenaga terisi ${l * 12}% lebih cepat` : ''}</small>${nx ? pct((G.stars - LEVELS[l]) / (nx - LEVELS[l])) + `<em>${nx - G.stars} bintang lagi ke tingkat ${l + 2}</em>` : '<em>Tingkat tertinggi</em>'}</div></div>`);
  setH('gList', G.act.map(goalCard).join('') || '<p class="redup">Misi berikutnya segera datang.</p>');
  setH('gDone', G.done.length ? `<p class="redup">✅ ${G.done.length} selesai: ${G.done.slice(-6).reverse().map(d => `${d.icon} ${d.name}`).join(' · ')}</p>` : '');
  setH('gFav', favHTML());
  setH('gBook', `<b>📖 Buku Dunia</b><small>${n} dari ${t} halaman terisi</small>${pct(n / t)}`);
}
el('tabTujuan').addEventListener('click', e => {
  const x = e.target.closest('[data-v],[data-f],[data-id],#favBless,#favStop,#gBook'); if (!x) return;
  if (x.id === 'gBook') openBook();
  else if (x.dataset.v !== undefined) { const v = S.villages[x.dataset.v]; if (v) goTo(v); }
  else if (x.dataset.f) { favSet(+x.dataset.f); watch(+x.dataset.f); }
  else if (x.dataset.id) watch(+x.dataset.id);
  else if (x.id === 'favBless') favBless();
  else if (confirm('Berhenti mengikuti keluarga ini dan memilih yang lain?')) { S.fav = null; S.favIds = S.favNear = null; }
  drawGoals();
});
el('insp').addEventListener('click', e => {
  const b = e.target.closest('[data-ikut]'); if (!b) return;
  if (S.fav && !S.fav.end && !confirm(`Berhenti mengikuti keluarga ${S.byId.get(S.fav.head).name} dan beralih ke keluarga ini?`)) return;
  favSet(+b.dataset.ikut); updateInspector(); setTab('tujuan');
});

// ---- Buku Dunia ----
let bookPage = 0;
function openBook(p) {
  if (p !== undefined) bookPage = p; else { bookPage = 0; TAB.was = S.paused; S.paused = true; TAB.back = document.activeElement; }
  const ps = bookPages(), [n, t] = bookCount(), [, items] = ps[bookPage], sec = k => k[0] === 'e' || k[0] === 't' || k[0] === 'p';
  el('bukuCard').innerHTML = `<div class="bh"><h1>📖 Buku Dunia</h1><button class="btn" id="bukuX">✕ Tutup</button></div>
    <p>${n} dari ${t} halaman terisi. Buku ini tetap tersimpan saat kamu memulai dunia baru.</p>
    <div class="btabs">${ps.map(([a, i], j) => `<button class="filt${j === bookPage ? ' on' : ''}" data-b="${j}">${a} ${i.filter(x => BOOK.has[x[0]]).length}/${i.length}</button>`).join('')}</div>
    <div class="bgrid">${items.map(([k, i, a, d]) => { const h = BOOK.has[k]; return `<div class="bk${h ? ' ada' : ''}"><span>${h ? i : '❔'}</span><b>${h || !sec(k) || k[0] === 'p' ? a : '???'}</b><small>${h ? d + '<br>pertama kali: tahun ' + h : k[0] === 'p' ? 'Belum pernah kamu pilih' : k[0] === 't' ? 'Belum ditemukan' : d}</small></div>`; }).join('')}</div>`;
  el('bukuModal').hidden = false; if (p === undefined) el('bukuX').focus();
}
function closeBook() { el('bukuModal').hidden = true; S.paused = TAB.was; if (TAB.back && TAB.back.focus) TAB.back.focus(); }
el('bukuModal').addEventListener('click', e => { if (e.target.id === 'bukuModal' || e.target.closest('#bukuX')) { closeBook(); return; } const b = e.target.closest('[data-b]'); if (b) openBook(+b.dataset.b); });
el('btnBuku').onclick = () => openBook();

// ---- tiap bingkai ----
function goalUI(dt) {
  while (NOTE.length) { const q = NOTE.shift(); if (BAN.q.length < 3) BAN.q.push(q); if (TAB.on !== 'tujuan') el('tabDot').hidden = false; TAB.count = null; }
  TAB.t -= dt; if (TAB.t > 0 || UI.down) return; TAB.t = 0.5;
  BOOK.n = (BOOK.n || 0) + 1; if (BOOK.dirty) TAB.count = null; if (BOOK.n % 20 === 0) saveBook();
  if (TAB.on === 'tujuan') drawGoals();
}
