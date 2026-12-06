// VITA — procedural sound: city bed, wind, footsteps, engine, UI cues. No files; WebAudio only.
let ctx = null, master = null, bed = null, wind = null, eng = null, muffle = null;
function noiseBuf(brown) { const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let l = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + .02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; } return b; }
function loop(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; }
export function start() { if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ctx.createGain(); master.gain.value = .7; muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.connect(master); master.connect(ctx.destination);
  const brown = noiseBuf(true), white = noiseBuf(false);
  // distant city: brown noise, low-passed, slow swell
  bed = ctx.createGain(); bed.gain.value = .0; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; loop(brown).connect(lp); lp.connect(bed); bed.connect(muffle);
  // wind: white noise through a wandering band-pass
  wind = ctx.createGain(); wind.gain.value = 0; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = .8; bp.frequency.value = 600; loop(white).connect(bp); bp.connect(wind); wind.connect(muffle);
  const lfo = ctx.createOscillator(); lfo.frequency.value = .07; const lg = ctx.createGain(); lg.gain.value = 350; lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
  // engine: two detuned saws through a low-pass
  eng = { g: ctx.createGain(), f: ctx.createBiquadFilter(), o: [ctx.createOscillator(), ctx.createOscillator()] }; eng.g.gain.value = 0; eng.f.type = 'lowpass'; eng.f.frequency.value = 500;
  eng.o.forEach((o, i) => { o.type = 'sawtooth'; o.frequency.value = 40 + i * .7; o.connect(eng.f); o.start(); }); eng.f.connect(eng.g); eng.g.connect(master);
  self.__vitaAudio = ctx; }
const ramp = (p, v, t = .3) => { if (!ctx) return; p.cancelScheduledValues(ctx.currentTime); p.setTargetAtTime(v, ctx.currentTime, t); };
// called every frame-ish
export function update(o) { if (!ctx) return; // o: {inside, night, snow, driving, speed, top, busy}
  ramp(muffle.frequency, o.inside ? 420 : 18000, .2);
  ramp(bed.gain, (o.inside ? .05 : .16) * (o.night ? .6 : 1));
  ramp(wind.gain, o.inside ? .01 : .03 + o.snow * .07);
  if (o.driving) { const r = Math.min(1, Math.abs(o.speed) / Math.max(20, o.top)); const gear = (r * 4) % 1; const rpm = 38 + r * 60 + gear * 45; eng.o[0].frequency.setTargetAtTime(rpm, ctx.currentTime, .08); eng.o[1].frequency.setTargetAtTime(rpm * 1.007, ctx.currentTime, .08); ramp(eng.f.frequency, 380 + r * 900, .1); ramp(eng.g.gain, .09 + r * .06, .1); }
  else ramp(eng.g.gain, 0, .15); }
function blip(freq, dur, type = 'sine', vol = .15, when = 0) { if (!ctx) return; const t = ctx.currentTime + when; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .05); }
export function step(soft) { if (!ctx) return; const t = ctx.currentTime; const s = ctx.createBufferSource(); s.buffer = stepBuf || (stepBuf = noiseBuf(false)); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = soft ? 900 : 1400 + Math.random() * 500; f.Q.value = 1.2; const g = ctx.createGain(); g.gain.setValueAtTime(soft ? .05 : .09, t); g.gain.exponentialRampToValueAtTime(.0001, t + .09); s.connect(f); f.connect(g); g.connect(muffle); s.start(t, Math.random()); s.stop(t + .1); }
let stepBuf = null;
export function sfx(k) { if (!ctx) return;
  if (k === 'click') blip(1200, .05, 'square', .04);
  if (k === 'ok') { blip(660, .14, 'triangle', .12); blip(990, .2, 'triangle', .1, .08); }
  if (k === 'pass') { [523, 659, 784, 1047].forEach((f, i) => blip(f, .5, 'triangle', .11, i * .09)); blip(130, .8, 'sine', .15); }
  if (k === 'ring') { for (let i = 0; i < 2; i++) { blip(880, .12, 'sine', .1, i * .45); blip(1320, .12, 'sine', .07, i * .45 + .13); } }
  if (k === 'notify') blip(740, .12, 'sine', .07);
  if (k === 'door') { blip(180, .18, 'triangle', .1); blip(120, .25, 'sine', .08, .05); }
  if (k === 'bad') { blip(220, .25, 'sawtooth', .06); blip(165, .35, 'sawtooth', .06, .12); } }
// a gunshot: a hard noise crack, a low body thump and a tail that echoes off buildings; quieter and duller with distance
export function gunshot(loud = 1, dist = 0) { if (!ctx) return; const t = ctx.currentTime, far = Math.max(.05, 1 - dist / (260 * loud)), v = .55 * loud * far;
  const s = ctx.createBufferSource(); s.buffer = stepBuf || (stepBuf = noiseBuf(false)); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 + 5000 * far; const g = ctx.createGain();
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(v * .18, t + .06); g.gain.exponentialRampToValueAtTime(.0001, t + .45 + loud * .35); s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + 1);
  const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(140 * loud, t); o.frequency.exponentialRampToValueAtTime(40, t + .18); og.gain.setValueAtTime(v * .9, t); og.gain.exponentialRampToValueAtTime(.0001, t + .25); o.connect(og); og.connect(master); o.start(t); o.stop(t + .3); }
export function dryFire() { blip(2400, .03, 'square', .05); blip(1600, .04, 'square', .04, .03); }
