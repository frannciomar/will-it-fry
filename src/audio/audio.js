import { clamp } from '../fx/shared.js';
// Som 100% sintetizado. Nada toca antes de unlock() (gesto do usuário).
export function createAudio(ctx){
  const ev = ctx.events, R = Math.random, last = {}, spT = {};
  let ac = null, out, sfx, wetBus, N1, on = !ctx.settings || ctx.settings.sound !== false, loops = null, tick = 0, scrubLv = 0, musicOn = !!(ctx.settings && ctx.settings.music), clean = 0, cleanT = 0, chemRef = null, pT = 0;
  const now = () => ac.currentTime;
  function buffer(sec, fn){ const n = ac.sampleRate * sec | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); fn(d, n, ac.sampleRate); const x = Math.min(2000, n >> 2); for (let i = 0; i < x; i++){ const k = i / x; d[i] = d[i] * k + d[n - x + i] * (1 - k); } b.loopLen = (n - x) / ac.sampleRate; return b; }
  // estalos ressonantes densos = fritura
  const crackle = (rate, f0, f1, dec) => (d, n, sr) => { for (let e = rate * n / sr | 0; e--;){ const p = R() * n | 0, f = (f0 + (f1 - f0) * R() * R()) / sr * 6.283, a = Math.pow(R(), 3) * .9 + .05, L = sr * dec * (.3 + R()) | 0; for (let i = 0; i < L && p + i < n; i++) d[p + i] += a * Math.sin(f * i) * Math.exp(-5 * i / L) * (.6 + R() * .8); } };
  const white = (d, n) => { for (let i = 0; i < n; i++) d[i] = R() * 2 - 1; };
  const brown = (d, n) => { let v = 0; for (let i = 0; i < n; i++){ v = (v + (R() * 2 - 1) * .06) * .985; d[i] = v * 2.4; } };
  function loop(buf, type, f, Q){ const s = ac.createBufferSource(), g = ac.createGain(), q = ac.createBiquadFilter(); s.buffer = buf; s.loop = true; s.loopEnd = buf.loopLen; q.type = type; q.frequency.value = f; q.Q.value = Q; g.gain.value = 0; s.connect(q).connect(g).connect(sfx); s.start(0, R() * buf.loopLen); return { g: g.gain, f: q.frequency, r: s.playbackRate }; }
  function init(){
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC({ latencyHint: 'interactive' });
    const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; cp.attack.value = .004; cp.release.value = .18; out = ac.createGain(); out.gain.value = on ? .85 : 0; out.connect(cp).connect(ac.destination);
    sfx = ac.createGain(); sfx.connect(out);
    wetBus = ac.createGain(); wetBus.gain.value = .22; const cv = ac.createConvolver(), ir = ac.createBuffer(2, ac.sampleRate * .6, ac.sampleRate); for (let c = 0; c < 2; c++){ const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / d.length, 3.5) * .5; } cv.buffer = ir; wetBus.connect(cv).connect(out);
    N1 = buffer(2, white); const br = buffer(3, brown), fine = buffer(3.1, crackle(420, 2500, 11000, .004)), fat = buffer(3.7, crackle(34, 500, 3800, .022)), fr = buffer(4.3, crackle(16, 180, 1800, .03));
    const hum = buffer(2, (d, n, sr) => { for (let i = 0; i < n; i++){ const t = i / sr * 6.28318; d[i] = .5 * Math.sin(t * 60) + .3 * Math.sin(t * 120) + .12 * Math.sin(t * 180) + .06 * Math.sin(t * 300) * (1 + .4 * Math.sin(t * 7)); } });
    // elevador da geladeira: motor elétrico e corrente passando pelos dentes
    const mot = buffer(2, (d, n, sr) => { for (let i = 0; i < n; i++){ const t = i / sr * 6.28318; d[i] = .3 * Math.sin(t * 96) + .22 * Math.sin(t * 192 + Math.sin(t * 12) * .5) + .16 * Math.sin(t * 384) + .06 * Math.sin(t * 1152); } }), chn = buffer(2, (d, n, sr) => { const e = sr / 20; for (let c = 0; c * e < n; c++) for (let i = 0; i < sr * .018 && c * e + i < n; i++) d[c * e + i | 0] += (c % 2 ? .5 : .85) * Math.exp(-i / sr * 260) * (Math.sin(i / sr * 6.283 * (c % 2 ? 2500 : 1900)) + (R() - .5) * .8); });
    const cr = buffer(1.7, crackle(150, 200, 2600, .02)); 
    loops = { grind: loop(mot, 'lowpass', 1500, .7), grit: loop(br, 'bandpass', 900, .8), crun: loop(cr, 'highpass', 160, .4), scrape: loop(N1, 'bandpass', 3300, 3.2), lift: loop(mot, 'lowpass', 900, .5), chain: loop(chn, 'bandpass', 2100, .5), hiss: loop(N1, 'bandpass', 6500, .5), ext: loop(N1, 'bandpass', 2900, .35), fine: loop(fine, 'highpass', 1800, .4), fat: loop(fat, 'highpass', 350, .4), gas: loop(N1, 'lowpass', 480, .4), gasLow: loop(br, 'lowpass', 160, .6), roar: loop(br, 'lowpass', 420, .5), fcr: loop(fr, 'highpass', 150, .3), tap: loop(N1, 'bandpass', 2300, .45), tapLow: loop(br, 'bandpass', 520, .6), scrub: loop(N1, 'bandpass', 1700, 1.1), pour: loop(br, 'bandpass', 700, 2.2), boil: loop(br, 'bandpass', 330, 2.5), hum: loop(hum, 'lowpass', 500, .3) };
  }
  const T = (p, v, t = .06) => p.setTargetAtTime(v, now(), t), ok = () => ac && loops && on && ac.state === 'running';
  // --- tijolos de síntese ---
  function env(g, t, a, peak, d){ g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(Math.max(.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
  function send(v, wet){ v.connect(sfx); if (wet){ const w = ac.createGain(); w.gain.value = wet; v.connect(w).connect(wetBus); } }
  function tone({ f, f1, t = 0, a = .004, d = .2, g = .2, type = 'sine', vib = 0, vr = 0, wet = 0, lp = 0 }){
    const o = ac.createOscillator(), v = ac.createGain(), s = now() + t; o.type = type; o.frequency.setValueAtTime(f, s); if (f1) o.frequency.exponentialRampToValueAtTime(f1, s + a + d);
    if (vib){ const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = vr; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(s); l.stop(s + a + d + .05); }
    env(v, s, a, g, d); let e = o; if (lp){ const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = lp; o.connect(q); e = q; } e.connect(v); send(v, wet); o.start(s); o.stop(s + a + d + .05);
  }
  function burst({ t = 0, a = .003, d = .2, g = .3, type = 'bandpass', f = 2000, f1, Q = .7, wet = 0 }){
    const b = ac.createBufferSource(), q = ac.createBiquadFilter(), v = ac.createGain(), s = now() + t; b.buffer = N1; b.loop = true; q.type = type; q.Q.value = Q; q.frequency.setValueAtTime(f, s); if (f1) q.frequency.exponentialRampToValueAtTime(f1, s + a + d);
    env(v, s, a, g, d); b.connect(q).connect(v); send(v, wet); b.start(s, R() * 1.5); b.stop(s + a + d + .05);
  }
  const metal = (base, g, d, r) => [1, 2.32, 3.87, 5.41, 7.13].forEach((k, i) => tone({ f: base * k * r * (1 + (R() - .5) * .01), d: d / (1 + i * .55), g: g / (1 + i * .8), wet: .5 }));
  const chord = (fs, dt, g, type = 'triangle', d = .5) => fs.forEach((f, i) => tone({ f, t: i * dt, d, g, type, wet: .6 }));
  const SND = {
    pop: (g, r) => { tone({ f: 320 * r, f1: 1100 * r, d: .05, g: .3 * g }); burst({ d: .03, g: .18 * g, f: 3200 }); },
    splat: (g, r) => { burst({ d: .1, g: .5 * g, type: 'lowpass', f: 1400 * r, f1: 250 }); tone({ f: 170 * r, f1: 60, d: .1, g: .4 * g }); },
    thud: (g, r) => { tone({ f: 150 * r, f1: 50, d: .13, g: .55 * g }); burst({ d: .04, g: .2 * g, type: 'lowpass', f: 900 }); },
    sizzle: (g, r) => { burst({ a: .02, d: .9, g: .3 * g, type: 'highpass', f: 3600 * r, f1: 6500 }); burst({ d: .25, g: .2 * g, f: 2200 }); },
    clang: (g, r) => { metal(410, .13 * g, .9, r); burst({ d: .02, g: .2 * g, f: 4000 }); },
    clink: (g, r) => metal(1500, .06 * g, .4, r),
    whoosh: (g, r) => burst({ a: .09, d: .26, g: .28 * g, f: 420 * r, f1: 1500 * r, Q: 1.1 }),
    explosion: (g, r) => { tone({ f: 130 * r, f1: 28, d: .75, g: .95 * g, wet: .5 }); burst({ d: .9, g: .8 * g, type: 'lowpass', f: 2600, f1: 130, wet: .6 }); burst({ d: .05, g: .5 * g, type: 'highpass', f: 2500 }); burst({ t: .05, a: .08, d: 1.2, g: .28 * g, type: 'highpass', f: 4200 }); },
    flare: (g, r) => { burst({ a: .1, d: .9, g: .7 * g, type: 'lowpass', f: 300, f1: 900 * r, wet: .3 }); tone({ f: 70, f1: 40, a: .08, d: .7, g: .5 * g }); },
    splatter: (g, r) => { burst({ d: .35, g: .4 * g, type: 'highpass', f: 2600 * r }); for (let i = 0; i < 6; i++) burst({ t: R() * .3, d: .025, g: .35 * g * R(), f: 1200 + R() * 4000, Q: 3 }); },
    steam: (g, r) => burst({ a: .05, d: 1.3, g: .34 * g, type: 'highpass', f: 5200 * r, f1: 2600, wet: .2 }),
    puff: (g, r) => burst({ a: .02, d: .3, g: .35 * g, type: 'lowpass', f: 900 * r, f1: 150 }),
    squeak: (g, r) => { tone({ f: 1350 * r, f1: 2350 * r, a: .02, d: .11, g: .13 * g, type: 'triangle', vib: 60, vr: 70 }); tone({ f: 2250 * r, f1: 1700 * r, t: .13, a: .015, d: .09, g: .09 * g, type: 'triangle', vib: 50, vr: 85 }); },
    duck: (g, r) => { tone({ f: 520 * r, f1: 960 * r, a: .02, d: .1, g: .22 * g, type: 'sawtooth', vib: 30, vr: 60, lp: 2600 }); tone({ f: 900 * r, f1: 430 * r, t: .13, a: .015, d: .17, g: .2 * g, type: 'sawtooth', vib: 25, vr: 55, lp: 2200 }); },
    alarm: (g, r) => { for (let i = 0; i < 14; i++) tone({ f: (i % 2 ? 2100 : 2480) * r, t: i * .045, d: .07, g: .09 * g, type: 'square', lp: 6000, wet: .3 }); },
    bell: (g, r) => [1, 2.76, 5.4, 8.9].forEach((k, i) => tone({ f: 1180 * k * r, d: 1.5 / (1 + i), g: .2 * g / (1 + i * 1.3), wet: .7 })),
    ding: (g, r) => { tone({ f: 1568 * r, d: .5, g: .13 * g, wet: .6 }); tone({ f: 3136 * r, d: .25, g: .05 * g }); },
    coin: (g, r) => { tone({ f: 988 * r, d: .07, g: .12 * g, type: 'square', lp: 4500 }); tone({ f: 1319 * r, t: .07, d: .32, g: .12 * g, type: 'square', lp: 4500, wet: .4 }); },
    achievement: (g, r) => { chord([523, 659, 784, 1047, 1319].map(f => f * r), .09, .15 * g); tone({ f: 2093 * r, t: .5, d: 1, g: .08 * g, wet: 1 }); },
    unlock: (g, r) => chord([392, 523, 659, 784].map(f => f * r), .07, .13 * g),
    spotless: (g, r) => { SND.squeak(1.3 * g, r); [1047, 1319, 1568, 2093, 2637, 3136].forEach((f, i) => tone({ f: f * r, t: .22 + i * .055, d: .8, g: .085 * g, wet: 1 })); },
    combo: (g, r) => chord([659 * r, 880 * r], .06, .15 * g, 'triangle', .25),
    error: (g, r) => { tone({ f: 196 * r, f1: 150 * r, d: .16, g: .16 * g, type: 'sawtooth', lp: 1200 }); tone({ f: 147 * r, f1: 98 * r, t: .17, d: .3, g: .16 * g, type: 'sawtooth', lp: 1000 }); },
    crack: (g, r) => { for (let i = 0; i < 4; i++) burst({ t: i * .018 + R() * .01, d: .025, g: .4 * g, f: (2200 + R() * 2500) * r, Q: 2 }); SND.splat(.4 * g, 1.3); },
    spark: (g, r) => { for (let i = 0; i < 7; i++) burst({ t: R() * .2, d: .015 + R() * .02, g: .3 * g, type: 'highpass', f: (3000 + R() * 4000) * r }); tone({ f: 110, d: .16, g: .1 * g, type: 'square', lp: 1800 }); },
    ignite: (g, r) => { for (let i = 0; i < 3; i++) burst({ t: i * .07, d: .012, g: .35 * g, f: 4500 * r, Q: 3 }); burst({ t: .22, a: .03, d: .3, g: .5 * g, type: 'lowpass', f: 700, f1: 200 }); },
    // geladeira: borracha descolando + sopro frio + vidros tilintando
    fridge: (g, r) => { burst({ d: .07, g: .5 * g, type: 'lowpass', f: 700 * r, f1: 200 }); tone({ f: 95 * r, f1: 55, d: .16, g: .5 * g }); burst({ t: .05, a: .16, d: .7, g: .2 * g, type: 'bandpass', f: 1300, f1: 500 }); [.18, .25, .31].forEach(t => tone({ f: 2300 + R() * 1400, t, d: .14, g: .022 * g, wet: .6 })); },
    fridgeClose: (g, r) => { tone({ f: 120 * r, f1: 42, d: .2, g: .75 * g }); burst({ d: .09, g: .5 * g, type: 'lowpass', f: 600, f1: 150 }); [.05, .1].forEach(t => tone({ f: 2100 + R() * 1200, t, d: .16, g: .028 * g, wet: .6 })); },
    slice: (g, r) => { burst({ a: .015, d: .09, g: .26 * g, type: 'bandpass', f: 2300 * r, f1: 900, Q: 1.2 }); burst({ d: .05, g: .16 * g, type: 'lowpass', f: 700 }); },
    chop: (g, r) => { tone({ f: 190 * r, f1: 62, d: .12, g: .8 * g }); burst({ d: .03, g: .55 * g, type: 'lowpass', f: 2600, f1: 500 }); metal(980, .03 * g, .3, r); burst({ t: .012, d: .05, g: .25 * g, f: 1500, Q: 1.5 }); },
    gurgle: (g, r) => { for (let i = 0; i < 9; i++) tone({ f: (150 + R() * 160) * r, f1: 90 + R() * 260, t: i * .085 + R() * .04, a: .02, d: .09, g: .3 * g, wet: .4 }); },
    clunk: (g, r) => { tone({ f: 105 * r, f1: 48, d: .13, g: .6 * g }); burst({ d: .05, g: .3 * g, type: 'lowpass', f: 1300, f1: 300 }); metal(520, .035 * g, .22, r); burst({ t: .045, d: .012, g: .28 * g, f: 2900, Q: 3 }); },
    click: (g, r) => burst({ d: .014, g: .25 * g, f: 3000 * r, Q: 2 }), tap: (g, r) => tone({ f: 700 * r, f1: 500, d: .05, g: .12 * g }),
    page: (g, r) => burst({ a: .05, d: .16, g: .16 * g, type: 'highpass', f: 1800 * r, f1: 4200 }), boing: (g, r) => tone({ f: 160 * r, f1: 420 * r, d: .35, g: .28 * g, type: 'triangle', vib: 40, vr: 14 }),
    drip: (g, r) => tone({ f: 700 * r, f1: 1600 * r, d: .06, g: .14 * g, wet: .5 }), trash: (g, r) => { SND.thud(g, .8 * r); SND.clang(.5 * g, .6 * r); }, serve: (g, r) => { SND.clink(1.2 * g, r); SND.ding(g, r); }, tick: (g, r) => burst({ d: .01, g: .2 * g, f: 2500 * r, Q: 4 })
  };
  SND.toss = SND.flip = SND.whoosh; SND.land = SND.thud; SND.fire = SND.flare; SND.order = SND.bell; SND.burnt = SND.error;
  function play(name, o = {}){ const f = SND[name]; if (!f || !ok()) return; const t = now(); if (t - (last[name] ?? -1) < .045) return; last[name] = t; f(clamp(o.gain ?? 1, 0, 2), (o.rate ?? 1) * (.97 + R() * .06)); }

  // --- trilha leve (bossa de cozinha, generativa) ---
  let mBus = null, mNext = 0, mStep = 0; const CH = [[220, 261.6, 329.6, 392], [146.8, 220, 261.6, 349.2], [196, 246.9, 293.7, 349.2], [130.8, 196, 246.9, 329.6]], PAT = [1,0,0,1,0,0,1,0,0,0,1,0,0,1,0,0], SC = [523.3, 587.3, 659.3, 784, 880];
  function nt(f, d, g, ty){ const o = ac.createOscillator(), v = ac.createGain(), q = ac.createBiquadFilter(); o.type = ty; o.frequency.value = f; q.type = 'lowpass'; q.frequency.value = 1500; env(v, mNext, .008, g, d); o.connect(q).connect(v).connect(mBus); o.start(mNext); o.stop(mNext + d + .05); }
  function tune(){
    if (!musicOn) return; if (!mBus){ mBus = ac.createGain(); mBus.gain.value = .5; mBus.connect(out); } if (mNext < now()) mNext = now() + .05;
    while (mNext < now() + .25){ const c = CH[(mStep >> 4) % 4], s = mStep % 16; if (s % 8 === 0) nt(c[0] / 2, .5, .15, 'sine'); if (s % 8 === 6) nt(c[1] / 2, .3, .1, 'sine'); if (PAT[s]) for (let i = 1; i < 4; i++) nt(c[i], .3, .035, 'triangle'); if (s % 2 === 0 && R() < .2) nt(SC[R() * 5 | 0], .45, .035, 'triangle'); mStep++; mNext += .125; }
  }
  const num = v => v === true || typeof v === 'string' ? 1 : v ? clamp(+v || 0, 0, 1.5) : 0;
  // extra opcional: fridge (0..1 ou bool) = zumbido da geladeira aberta/próxima
  function update(dt, a = {}){
    chemRef = a.chem || chemRef; cleanT -= dt; tick += dt; if (tick < .04) return; const e = tick; tick = 0; if (!ok()) return; tune();
    const c = a.chem || {}, s = clamp(c.sizzle || 0), T0 = c.temp || 20, fl = num(a.flame), fi = clamp(c.fire || 0), fa = num(a.faucet), sc = num(a.scrubbing), po = num(a.pouring), L = loops, fk = .8 + R() * .4;
    T(L.ext.g, num(a.extinguish) * .42, .03);
    T(L.hiss.g, s * s * .085 + s * .02); T(L.hiss.f, 4200 + 3200 * clamp((T0 - 100) / 200)); T(L.fine.g, s * .75); T(L.fat.g, s * .6 * fk);
    T(L.gas.g, fl * .035); T(L.gasLow.g, fl * .22); T(L.roar.g, fi * 1.1 * fk, .09); T(L.roar.f, 260 + fi * 380 * fk); T(L.fcr.g, fi * .8);
    T(L.tap.g, fa * .11); T(L.tapLow.g, fa * .4); T(L.boil.g, c.water > .02 && T0 > 95 && !(c.oil > .03) ? .5 * fk : 0); T(L.hum.g, num(a.fridge) * .1, .25);
    { const v = clamp((a.lift || 0) / 7); T(L.lift.g, v > .01 ? .05 + v * .16 : 0, .07); T(L.lift.r, .55 + v * .9, .08); T(L.chain.g, v > .015 ? .10 + v * .3 : 0, .04); T(L.chain.r, .35 + v * 1.7, .06); }
    { const v = clamp(a.grind || 0), k = clamp(a.crunch || 0), s2 = clamp(a.scraping || 0); T(L.grind.g, v * (.3 - k * .06), .08); T(L.grind.r, .4 + v * (2.1 - k * .55 * R()), .1); T(L.grit.g, v * .55, .08); T(L.crun.g, v * k * (.8 + R() * .7), .03); T(L.scrape.g, s2 * .13 * (.6 + R() * .8), .02); T(L.scrape.f, 2600 + s2 * 900 + R() * 700, .03); }
    scrubLv += (sc - scrubLv) * Math.min(1, e * 14); T(L.scrub.g, scrubLv * .2 * (.55 + R() * .9), .02); T(L.scrub.f, 1300 + scrubLv * 900 + clean * 700 + R() * 300, .03);
    pT += e * (5 + R() * 9); T(L.pour.g, po ? .75 : 0, .05); T(L.pour.f, (a.pouring === 'oil' ? 380 : 780) + Math.sin(pT) * 170, .03);
  }

  // --- eventos ---
  const heat = () => chemRef ? clamp((chemRef.temp - 110) / 110) * (chemRef.oil > .02 ? 1 : .5) : 0;
  ev.on('chem:splatter', d => play('splatter', { gain: .4 + (d.power ?? .5) * .8 }));
  ev.on('chem:flare', d => play('explosion', { gain: .35 + (d.power ?? .5) * .8, rate: 1.25 - (d.power ?? .5) * .4 }));
  ev.on('chem:fire', () => play('flare', { gain: .8 })); ev.on('chem:fireOut', () => play('puff', { gain: 1.2 }));
  ev.on('chem:steam', d => { if (!d.soft) play('steam', { gain: .3 + (d.power ?? .4) * .9 }); });
  ev.on('food:land', d => { const s = clamp((d.speed ?? 3) / 12), m = d.item && d.item.def ? d.item.def.mass : 1, h = heat(); if (s < .08) return; play('thud', { gain: .25 + s, rate: 1.35 - m * .25 }); if (d.item && d.item.inPan !== false){ play('clang', { gain: s * .7, rate: 1.1 - m * .1 }); if (h > .1) play('sizzle', { gain: .35 + h * .9 }); } });
  ev.on('food:flip', d => play('whoosh', { gain: .7, rate: 1 + (d.turns || 1) * .08 })); ev.on('food:catch', () => play('combo', { gain: .6 })); ev.on('food:done', () => play('ding')); ev.on('food:burnt', () => play('puff'));
  ev.on('food:fell', () => play('error', { gain: .7 }));
  const SP = { squeak: 'duck', ring: 'alarm', pop: 'pop', spark: 'spark', crack: 'crack', rubber: 'boing', shine: 'ding', spit: 'splatter', melt: 'drip', puff: 'puff', curl: 'sizzle', sizzle: 'sizzle', caramel: 'sizzle', ooze: 'splat' }, GAP = { pop: .05, ring: .62, rubber: 1.5 };
  ev.on('food:special', d => { if (!ac) return; const n = SP[d.type], t = now(); if (!n || t - (spT[d.type] ?? -9) < (GAP[d.type] || .3)) return; spT[d.type] = t; play(n, { gain: d.type === 'rubber' ? .35 : .8, rate: .9 + R() * .25 }); });
  ev.on('wash:scrub', d => { clean = d.clean; if (d.clean > .93 && d.speed > 2 && cleanT <= 0){ cleanT = .38 + R() * .5; play('squeak', { gain: .55, rate: .85 + clamp(d.speed / 14) * .4 }); } });
  ev.on('sink:clear', () => play('gurgle', { gain: 1 })); ev.on('sink:flake', () => play('click', { gain: .12, rate: .5 + R() * .5 }));
  ev.on('fridge:clunk', () => play('clunk', { gain: .75 })); ev.on('fridge:click', d => play('tick', { gain: .25 + Math.min(.35, d.speed * .05), rate: .8 }));
  ev.on('wash:spotless', () => play('spotless'));
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else if (on) ac.resume(); });

  return {
    unlock(){ try { if (!ac) init(); if (ac && ac.state !== 'running') ac.resume(); } catch (e){ console.warn('audio', e); } },
    update, play,
    setEnabled(b){ on = !!b; if (ac){ T(out.gain, on ? .85 : 0, .03); if (on && ac.state !== 'running') ac.resume(); } },
    setMusic(b){ musicOn = !!b; if (mBus) T(mBus.gain, b ? .5 : 0, .2); },
    names: Object.keys(SND), get context(){ return ac; }
  };
}
