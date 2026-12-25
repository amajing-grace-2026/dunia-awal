// ===== Dunia Awal — kartu dunia: gambar siap dibagikan =====
'use strict';

const KARTU = { blob: null, was: true };
function drawCard() {
  // potret seluruh dunia dari arah kamera saat ini, lalu kembalikan kamera ke posisi pemain
  const old = { ...cam }, v0 = VIS.view, W0 = 1080, H0 = 1350, PH = 860;
  const c = document.createElement('canvas'); c.width = W0; c.height = H0; const x = c.getContext('2d');
  x.fillStyle = '#0f1512'; x.fillRect(0, 0, W0, H0);
  Object.assign(cam, { x: 0, y: 0, zoom: 1, follow: 0, pitch: 50, tpitch: 50 });
  const flash = VIS.flash; VIS.flash = 0; camStep(0); renderFrame(cv, g, 0);
  const cw = cv.width, ch = cv.height, asp = W0 / PH, w = cw / ch > asp ? ch * asp : cw, h = w / asp, sx = (cw - w) / 2, sy = (ch - h) / 2;
  const src = GLR.ok ? GLR.cv : cv, q = src.width / cw;
  x.drawImage(src, sx * q, sy * q, w * q, h * q, 0, 0, W0, PH);
  if (GLR.ok) x.drawImage(cv, sx, sy, w, h, 0, 0, W0, PH);
  Object.assign(cam, old); VIS.flash = flash; VIS.view = v0; camStep(0); renderFrame(cv, g, 0);
  // teks
  const gr = x.createLinearGradient(0, PH - 200, 0, PH); gr.addColorStop(0, 'rgba(15,21,18,0)'); gr.addColorStop(1, '#0f1512'); x.fillStyle = gr; x.fillRect(0, PH - 200, W0, 201);
  const F = 'system-ui,"Segoe UI",Roboto,sans-serif', T = (t, px, py, sz, col, bold) => { let s = sz; do { x.font = `${bold ? 700 : 400} ${s}px ${F}`; s -= 2; } while (x.measureText(t).width > W0 - 60 - px && s > 16); x.fillStyle = col; x.fillText(t, px, py); };
  x.textBaseline = 'alphabetic'; const nv = S.villages.filter(v => v.alive).length, last = S.techLog[S.techLog.length - 1];
  T(`Duniaku: tahun ke-${yearOf(S.day)}`, 60, PH + 10, 64, '#ffffff', 1);
  T(currentEra().name, 60, PH + 62, 36, '#ffd36b', 1);
  [[popCount(), 'jiwa'], [nv, 'desa'], [S.stats.maxGen, 'generasi'], [`${S.tech.size}/${TECHS.length}`, 'penemuan']].forEach(([a, b], i) => {
    const bx = 60 + i * 243; x.fillStyle = '#1e2a23'; x.beginPath(); x.roundRect(bx, PH + 96, 231, 130, 18); x.fill();
    x.font = `700 52px ${F}`; x.fillStyle = '#e8efe9'; x.fillText(String(a), bx + 22, PH + 160); x.font = `400 26px ${F}`; x.fillStyle = '#9db3a4'; x.fillText(b, bx + 22, PH + 202);
  });
  const info = [last && `${last.icon} Penemuan terakhir: ${last.name}, oleh ${last.who}`, S.fav && `⭐ Keluarga ${S.fav.line[0].name}: ${S.fav.line.length} kepala keluarga`, `🌟 Penjaga Dunia tingkat ${guardLevel() + 1}, ${S.goals.done.length} misi selesai`].filter(Boolean);
  info.forEach((t, i) => T(t, 60, PH + 282 + i * 46, 31, '#cfdcd3'));
  T(`Dunia Awal · dunia nomor ${S.seed}`, 60, H0 - 40, 26, '#9db3a4');
  return c;
}
function openCard() {
  KARTU.was = S.paused; KARTU.back = document.activeElement; S.paused = true;
  let c; try { c = drawCard(); } catch (e) { console.warn('kartu gagal', e); S.paused = KARTU.was; alert('Gambar tidak bisa dibuat di peramban ini.'); return; }
  el('kartuModal').hidden = false; el('kartuImg').removeAttribute('src'); el('kartuBagi').hidden = true; el('kartuUnduh').disabled = true; el('kartuX').focus();
  c.toBlob(b => {
    if (!b || el('kartuModal').hidden) return; KARTU.blob = b; if (KARTU.url) URL.revokeObjectURL(KARTU.url);
    KARTU.url = URL.createObjectURL(b); el('kartuImg').src = KARTU.url; el('kartuUnduh').disabled = false;
    try { el('kartuBagi').hidden = !(navigator.canShare && navigator.canShare({ files: [cardFile()] })); } catch (e) { /* tidak didukung: cukup unduh */ }
  }, 'image/jpeg', 0.9);
}
const cardFile = () => new File([KARTU.blob], `dunia-awal-tahun-${yearOf(S.day)}.jpg`, { type: 'image/jpeg' });
function closeCard() { el('kartuModal').hidden = true; S.paused = KARTU.was; if (KARTU.back && KARTU.back.focus) KARTU.back.focus(); }
el('btnKartu').onclick = openCard;
el('kartuX').onclick = closeCard;
el('kartuModal').addEventListener('click', e => { if (e.target.id === 'kartuModal') closeCard(); });
el('kartuUnduh').onclick = () => { const a = document.createElement('a'); a.href = KARTU.url; a.download = cardFile().name; a.click(); };
el('kartuBagi').onclick = () => navigator.share({ files: [cardFile()], title: 'Dunia Awal', text: `Duniaku sudah tahun ke-${yearOf(S.day)} dengan ${popCount()} jiwa. Buat duniamu sendiri: ${location.origin + location.pathname}` }).catch(() => { /* dibatalkan pemain */ });
