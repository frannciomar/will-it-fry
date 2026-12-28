import { shared, level, clamp } from './shared.js';
import { fbmTile } from './noise.js';
// Mapa de sujeira RGBA8 por frigideira: R crosta, G gordura, B espuma. Arredondamento estocástico = desgaste granulado.
export function createWash(ctx){
  const { THREE } = ctx, S = shared(ctx), N = level(ctx) === 0 ? 128 : 256, n = N * N;
  const na = fbmTile(256, 8, 5, 401), nb = fbmTile(256, 32, 3, 502), step = 256 / N, nz = new Float32Array(n), nf = new Float32Array(n), rad = new Float32Array(n), disc = new Uint8Array(n); let area = 0;
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++){ const k = (y * step | 0) * 256 + (x * step | 0); nz[i] = na[k]; nf[i] = nb[k]; const r = Math.hypot((x + .5) / N * 2 - 1, (y + .5) / N * 2 - 1); rad[i] = r; disc[i] = r < 1 ? 1 : 0; area += disc[i]; }
  const store = new Map(), mk = () => ({ d: new Uint8Array(n * 4), peak: 0 });
  let def = { id: '_', scrub: 1, dirt: 1 }, cur = mk(), d = cur.d; store.set('_', cur);
  const texture = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.flipY = false; texture.needsUpdate = true;
  let dirty = false, stat = true, statT = 0, upT = 0, wet = 0, rins = 0, rinsing = 0, bakeT = 0, lx = 0, lz = 0, lt = 0, sponge = 0, sparkT = 0, fxT = 0, assist = false, rinseFx = 0;
  const D = { burnt: 0, grease: 0, soap: 0, clean: true }, wp = new THREE.Vector3(), q8 = v => { const f = v | 0; return f + (Math.random() < v - f ? 1 : 0); };
  const touch = () => { dirty = true; stat = true; };
  function measure(){ let r = 0, g = 0, b = 0; for (let i = 0, j = 0; i < n; i++, j += 4) if (disc[i]){ r += d[j]; g += d[j + 1]; b += d[j + 2]; } const k = 1 / (255 * area); D.burnt = r * k; D.grease = g * k; D.soap = b * k; D.clean = D.burnt < .004 && D.grease < .006 && D.soap < .012; cur.peak = Math.max(cur.peak, D.burnt + D.grease * .6); stat = false; }
  function usePan(p){ def = p; cur = store.get(p.id); if (!cur) store.set(p.id, cur = mk()); d = cur.d; texture.image.data = d; texture.needsUpdate = true; sponge = wet = 0; assist = false; measure(); }
  const B = { x0: 0, x1: 0, y0: 0, y1: 0, cx: 0, cz: 0, r: 1 };
  function box(x, z, r, R){ const cx = (x / (2 * R) + .5) * N, cz = (z / (2 * R) + .5) * N, rr = r / (2 * R) * N; B.x0 = Math.max(0, Math.floor(cx - rr)); B.x1 = Math.min(N - 1, Math.ceil(cx + rr)); B.y0 = Math.max(0, Math.floor(cz - rr)); B.y1 = Math.min(N - 1, Math.ceil(cz + rr)); B.cx = cx; B.cz = cz; B.r = rr; }
  const world = (x, z, y = .06) => { wp.set(x, y, z); return S.pan ? S.pan.group.localToWorld(wp) : wp; };

  function addResidue(x, z, o, r, R = 1.5){
    box(x, z, r * 1.2, R); const bu = (o.burnt || 0) * 255 * def.dirt, gr = (o.grease || 0) * 255 * def.dirt;
    for (let y = B.y0; y <= B.y1; y++) for (let k = B.x0; k <= B.x1; k++){ const i = y * N + k, l = Math.hypot(k + .5 - B.cx, y + .5 - B.cz) / B.r * 1.2 + (nz[i] - .5) * .7; if (l > 1) continue; const f = clamp((1 - l) * 3.2), ring = .65 + .5 * clamp(1 - Math.abs(l - .72) * 5), j = i * 4;
      if (bu > 0) d[j] = Math.min(255, d[j] + q8(bu * f * ring * (.45 + .9 * nf[i]))); if (gr > 0) d[j + 1] = Math.min(255, d[j + 1] + q8(gr * f * (.5 + .8 * nz[i]))); }
    touch();
  }
  function soap(x, z, q, R = 1.5){ box(x, z, .3 + q * .15, R); for (let y = B.y0; y <= B.y1; y++) for (let k = B.x0; k <= B.x1; k++){ const i = y * N + k, l = Math.hypot(k + .5 - B.cx, y + .5 - B.cz) / B.r + (nf[i] - .5) * .4; if (l < 1){ const j = i * 4 + 2; d[j] = Math.min(255, d[j] + q8(q * 330 * (1 - l) * (.5 + nf[i]))); } } sponge = Math.min(1, sponge + q * .25); touch(); }

  const bubO = { count: 1, size: .8, power: .7, radius: .2 }, crO = { count: 1, power: .35 }, spO = { count: 1, size: .55, radius: .12 }, drO = { count: 1, power: .45 }, res = { removed: 0, clean: 0, soapy: false, speed: 0 };
  function dab(x, z, amt, R){
    box(x, z, .46, R); let out = 0, left = 0, foam = 0, c = 0; const ease = def.scrub, sh = (x * 40 | 0) * 131 + n * 8;
    for (let y = B.y0; y <= B.y1; y++) for (let k = B.x0; k <= B.x1; k++){
      const l = Math.hypot(k + .5 - B.cx, y + .5 - B.cz) / B.r; if (l > 1) continue; const i = y * N + k, j = i * 4, f = 1 - l * l, br = .35 + 1.3 * nf[(i * 7 + sh) % n], so = d[j + 2] / 255, s = Math.max(so, sponge * .75); c++; foam += so;
      // com sabão a crosta sai fatia por fatia; sem sabão, quase nada
      if (d[j]){ const rm = Math.min(d[j], q8(amt * f * br * ease * (.04 + .78 * clamp(s * 2.2)) * (1.35 - .55 * d[j] / 255) * (1.5 - nz[i]) * 255)); d[j] -= rm; out += rm; }
      if (d[j + 1]){ const rm = Math.min(d[j + 1], q8(amt * f * br * ease * (.12 + 2.1 * clamp(s * 2.5)) * 255)); d[j + 1] -= rm; out += rm * .5; }
      const tg = sponge * 205 * f * (.45 + .75 * nf[i]); if (tg > d[j + 2]) d[j + 2] = Math.min(255, d[j + 2] + q8((tg - d[j + 2]) * Math.min(1, amt * 5)));
      left += d[j] + d[j + 1] * .5;
    }
    if (c){ sponge = clamp(Math.max(sponge - amt * .035, foam / c * 1.35)); res.clean = 1 - clamp(left / c / 90); } touch(); return out;
  }
  // devolve a fração removida (0..1 do fundo inteiro)
  function scrub(x, z, v, R = 1.5){
    const now = performance.now() / 1000, dt = Math.min(.05, now - lt), fresh = now - lt > .15; lt = now; if (fresh){ lx = x; lz = z; }
    const amt = (fresh ? .012 : dt) * 3.4 * clamp(Math.abs(v || 0) / 3.5, 0, 1.4); let out = 0;
    if (amt > 0){ const m = Math.min(4, 1 + (Math.hypot(x - lx, z - lz) / .22 | 0)); for (let i = 1; i <= m; i++) out += dab(lx + (x - lx) * i / m, lz + (z - lz) * i / m, amt / m * (1 + (m - 1) * .5), R); }
    lx = x; lz = z; if (amt <= 0) return 0;
    out /= 255 * area; fxT -= dt; sparkT -= dt; assist = true;
    if (S.particles && fxT < 0){ fxT = .06; world(x, z); if (sponge > .12) S.particles.emit('bubble', wp, bubO); if (out > .0006) S.particles.emit('crumb', wp, crO); }
    if (S.particles && sparkT < 0 && res.clean > .97 && cur.peak > .04 && out > 0){ sparkT = .18; S.particles.emit('sparkle', world(x, z, .08), spO); }
    res.removed = out; res.speed = Math.abs(v); res.soapy = sponge > .12; ctx.events.emit('wash:scrub', res);
    return out;
  }
  // Espátula: arranca o grosso da crosta sem sabão, deixa uma película e a gordura para a esponja. Devolve a fração arrancada.
  let sx = 0, sz = 0, sT = 0;
  function scrape(x, z, v, R = 1.5){
    const now = performance.now() / 1000, dt = Math.min(.05, now - sT), fresh = now - sT > .15; sT = now; if (fresh){ sx = x; sz = z; }
    const amt = (fresh ? .01 : dt) * 5.5 * clamp(Math.abs(v || 0) / 3, 0, 1.5); let out = 0; if (amt <= 0){ sx = x; sz = z; return 0; }
    const m = Math.min(5, 1 + (Math.hypot(x - sx, z - sz) / .12 | 0));
    for (let s = 1; s <= m; s++){ const cx = sx + (x - sx) * s / m, cz = sz + (z - sz) * s / m; box(cx, cz, .33, R); const k = N / (2 * R);
      for (let yy = B.y0; yy <= B.y1; yy++) for (let q = B.x0; q <= B.x1; q++){ const dx = (q + .5 - B.cx) / k, dz = (yy + .5 - B.cz) / k; if (Math.abs(dx) > .31 || dz < -.08 || dz > .16) continue; const i = yy * N + q, j = i * 4, keep = 14 + 34 * nz[i]; if (d[j] <= keep) continue;
        const rm = Math.min(d[j] - keep, q8(Math.min(1, (.32 - Math.abs(dx)) * 9 * (.4 + nz[i])) * amt * (.35 + 1.4 * nf[i]) * (.6 + .4 * def.scrub) * 255)); d[j] -= rm; out += rm; } }
    sx = x; sz = z; if (!out) return 0; touch(); return out / (255 * area);
  }
  function rinse(dt){
    rinsing = .2; wet = Math.min(1, wet + dt * 3); rins = Math.min(2.6, rins + dt * 1.5); sponge = Math.max(0, sponge - dt * .15);
    if (D.soap > 0 || stat){ const k = dt * 255 * 1.5; for (let i = 0, j = 2; i < n; i++, j += 4) if (d[j]){ const f = rins - rad[i] * .9 - (nz[i] - .5) * 1.1; if (f > 0){ const v = q8(k * Math.min(1.6, f * 1.6)); d[j] = v > d[j] ? 0 : d[j] - v; } } touch(); }
    rinseFx -= dt; if (rinseFx < 0 && S.particles){ rinseFx = .05; world((Math.random() - .5) * .5, -.2 + (Math.random() - .5) * .5, .08); S.particles.emit('drop', wp, drO); if (D.soap > .03 && Math.random() < .4) S.particles.emit('bubble', wp, bubO); }
  }
  function update(dt, a = {}){
    const chem = a.chem; if (rinsing > 0) rinsing -= dt; else { wet = Math.max(0, wet - dt * (chem && chem.temp > 80 ? 1.5 : .12)); rins = Math.max(0, rins - dt * 2); }
    // óleo velho e fogo vão carimbando a frigideira
    if (chem && (bakeT += dt) > .5){
      const T = chem.temp, g = chem.oil > .03 && T > 130 ? .5 * bakeT : 0, r = ((chem.oil > .01 && T > 262 ? .008 * (T - 262) / 60 : 0) + chem.fire * .055) * bakeT * def.dirt * 255; bakeT = 0;
      if (r > 0 || g > 0 || (T > 250 && D.grease > .01)){ for (let i = 0, j = 0; i < n; i++, j += 4){ if (!disc[i]) continue; const e = clamp(nz[i] * 1.5 - .55 + rad[i] * rad[i] * .75);
        if (g && d[j + 1] < 95 * e) d[j + 1] += q8(g * 5 * e * def.dirt); if (r && d[j] < 235 * e) d[j] = Math.min(255, d[j] + q8(r * 1.7 * e));
        if (T > 250 && d[j + 1] > 20 && Math.random() < .25){ d[j + 1] -= 3; d[j] = Math.min(255, d[j] + 2); } } touch(); }
    }
    // ajuda final: o restinho some sozinho para não virar caça ao pixel
    if (assist && cur.peak > .04 && !D.clean && D.burnt + D.grease * .6 < cur.peak * .09){ let any = false; for (let j = 0; j < n * 4; j += 4){ if (d[j]){ any = true; d[j] = Math.max(0, d[j] - q8(dt * 130)); } if (d[j + 1]){ any = true; d[j + 1] = Math.max(0, d[j + 1] - q8(dt * 130)); } } if (any) touch(); }
    statT += dt; if (stat && statT > .1){ statT = 0; measure();
      if (D.clean){ if (cur.peak > .06 && assist){ cur.peak = 0; assist = false; ctx.events.emit('wash:spotless', { pan: def, pos: world(0, 0, 0).clone() }); } else if (!D.burnt && !D.grease) cur.peak = 0; } }
    upT += dt; if (dirty && upT > .03){ upT = 0; dirty = false; texture.needsUpdate = true; }
  }
  return S.wash = { texture, usePan, addResidue, scrub, scrape, soap, rinse, update, dirtiness(){ if (stat) measure(); return D; }, get wet(){ return wet; }, get sponge(){ return sponge; } };
}
