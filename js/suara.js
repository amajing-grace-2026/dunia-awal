// ===== Dunia Awal — suara: suasana alam, musik pelan, dan bunyi peristiwa. Semua dibuat langsung oleh peramban, tanpa berkas audio. =====
'use strict';

const SND = { on: true, ctx: null, last: {}, bird: 3, note: 2, k: 0 };
try { SND.on = localStorage.getItem('dunia-suara') !== '0'; } catch (e) { /* penyimpanan ditutup: pakai bawaan */ }

function sndInit() { // hanya boleh dipanggil setelah pemain menyentuh layar (aturan peramban)
  if (SND.ctx || !SND.on) return;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    const c = SND.ctx = new AC(), out = SND.out = c.createGain(), lim = c.createDynamicsCompressor();
    out.gain.value = 0; out.connect(lim); lim.connect(c.destination);
    const n = c.sampleRate * 3, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const bed = (type, f, q) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), v = c.createGain(); s.buffer = buf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; v.gain.value = 0; s.connect(fl); fl.connect(v); v.connect(out); s.start(0, Math.random() * 2.5); return { v, fl }; };
    SND.wind = bed('lowpass', 320, 0.6); SND.rain = bed('highpass', 1900, 0.3);
    const cr = c.createOscillator(), am = c.createOscillator(), ag = c.createGain(), cv2 = c.createGain(); // jangkrik malam
    cr.frequency.value = 4300; am.type = 'square'; am.frequency.value = 17; ag.gain.value = 0.5; am.connect(ag.gain); cv2.gain.value = 0; cr.connect(ag); ag.connect(cv2); cv2.connect(out); cr.start(); am.start(); SND.night = cv2;
  } catch (e) { console.warn('suara tidak tersedia', e); SND.ctx = null; SND.on = false; sndBtn(); }
}
// satu nada: frekuensi, mulai (detik lagi), lama, keras, bentuk, geser ke frekuensi lain
function tone(f, at, len, vol, type, to) {
  const c = SND.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, len / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(SND.out); o.start(t); o.stop(t + len + 0.05);
}
const SFX = {
  lahir: [4, () => { tone(784, 0, 0.5, 0.07); tone(1175, 0.12, 0.7, 0.06); }],
  nikah: [4, () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.13, 0.9, 0.06, 'triangle'))],
  mati: [5, () => { tone(330, 0, 1.6, 0.07); tone(247, 0.35, 2, 0.06); }],
  temu: [1, () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 1.1, 0.09, 'triangle'))],
  era: [1, () => { [262, 392, 523, 659].forEach(f => tone(f, 0, 3, 0.07, 'triangle')); tone(784, 0.5, 2.6, 0.07, 'triangle'); }],
  desa: [3, () => { tone(196, 0, 0.35, 0.12); tone(196, 0.28, 0.35, 0.1); tone(392, 0.55, 1, 0.07, 'triangle'); }],
  alam: [6, () => tone(82, 0, 1.6, 0.16, 'sine', 48)],
  misi: [1, () => [659, 880, 1319].forEach((f, i) => tone(f, i * 0.09, 0.8, 0.07))],
  pilihan: [1, () => tone(440, 0, 0.8, 0.06, 'triangle', 587)],
  tanya: [1, () => { tone(587, 0, 0.7, 0.08, 'triangle'); tone(440, 0.22, 1, 0.08, 'triangle'); }],
  gemuruh: [2, () => { tone(70, 0, 2.2, 0.22, 'sawtooth', 34); tone(110, 0.1, 1.2, 0.08, 'square', 40); }],
};
function sfx(k) {
  const x = SFX[k], c = SND.ctx; if (!x || !c || !SND.on || c.state !== 'running' || document.hidden) return;
  if (c.currentTime - (SND.last[k] ?? -99) < x[0] || c.currentTime - (SND.any ?? -99) < 0.25) return;
  SND.last[k] = SND.any = c.currentTime; x[1]();
}
const SCALE = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3]; // pentatonis
function soundUI(dt) { // tiap bingkai
  const c = SND.ctx; if (!c || c.state !== 'running') return;
  const now = c.currentTime, live = SND.on && !S.paused && !S.over, w = VIS.weather || S.weather, set = (p, v, s) => p.setTargetAtTime(v, now, s || 0.8);
  SND.t = (SND.t || 0) - dt;
  if (SND.t <= 0) {
    SND.t = 0.25; const night = GLR.ok ? GLR.night || 0 : 0, dingin = seasonIdx() === 3;
    set(SND.out.gain, !SND.on ? 0 : live ? 0.85 : 0.3, 0.3);
    set(SND.wind.v.gain, 0.035 + Math.min(18, w.windS) * 0.0025); set(SND.wind.fl.frequency, 240 + w.windS * 28);
    set(SND.rain.v.gain, w.type === 'badai' ? 0.032 : w.type === 'hujan' ? 0.02 : 0);
    set(SND.night.gain, night > 0.5 && !dingin && !w.type.includes('salju') ? 0.006 : 0);
    SND.siang = night < 0.4 && !dingin && (w.type === 'cerah' || w.type === 'berawan');
  }
  if (!live) return;
  if (VIS.flash > 0.95) sfx('gemuruh');
  if (S.choice && SND.ask !== S.choice) sfx('tanya'); SND.ask = S.choice;
  if ((SND.bird -= dt) <= 0) { SND.bird = 2.5 + Math.random() * 6; if (SND.siang) { const f = 2100 + Math.random() * 1500, n = 2 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) tone(f, i * 0.13, 0.09, 0.018, 'sine', f * (1.1 + Math.random() * 0.25)); } }
  if ((SND.note -= dt) <= 0) { // musik: nada-nada jarang yang tak pernah berulang sama
    SND.note = 1.4 + Math.random() * 3.2; SND.k = clamp(SND.k + ((Math.random() * 5) | 0) - 2, 0, SCALE.length - 1);
    const f = SCALE[SND.k]; tone(f, 0, 3.6, 0.035, 'triangle'); if (Math.random() < 0.35) tone(f / 2, 0.05, 4.5, 0.035); if (Math.random() < 0.25) tone(SCALE[(SND.k + 2) % SCALE.length], 0.4, 3, 0.025);
  }
}
function sndBtn() { const b = document.getElementById('btnSuara'); b.textContent = SND.on ? '🔊' : '🔇'; b.classList.toggle('aktif', SND.on); b.setAttribute('aria-pressed', SND.on); b.title = SND.on ? 'Matikan suara (M)' : 'Nyalakan suara (M)'; }
function sndSet(on) {
  SND.on = on; try { localStorage.setItem('dunia-suara', on ? '1' : '0'); } catch (e) { /* tidak apa-apa */ }
  if (on) { sndInit(); if (SND.ctx) SND.ctx.resume(); } else if (SND.ctx) SND.ctx.suspend();
  sndBtn();
}
document.getElementById('btnSuara').onclick = () => sndSet(!SND.on);
for (const k of ['pointerup', 'keydown']) window.addEventListener(k, () => { if (SND.on) { sndInit(); if (SND.ctx && SND.ctx.state === 'suspended' && !document.hidden) SND.ctx.resume(); } }, true);
document.addEventListener('visibilitychange', () => { if (SND.ctx && SND.on) document.hidden ? SND.ctx.suspend() : SND.ctx.resume(); });
sndBtn();
