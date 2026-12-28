import * as THREE from 'three';
import { BOARD as B, counterOf } from '../core/config.js';
import { cleanPath, makeCurve } from '../food/slice.js';
import { HARD, NOCUT, FLESH } from '../food/flesh.js';
import { t } from '../ui/i18n.js';
// Tábua de corte. Um toque ergue a lâmina. FACA: o dedo desenha o traçado e a faca o percorre. CUTELO: uma linha reta projetada mostra onde ele vai bater.
const damp = (k, dt) => 1 - Math.exp(-k * dt), V = () => new THREE.Vector3(), clamp = THREE.MathUtils.clamp;
export function createBoard(app, { aim, ray }) {
  const O = app.kitchen.objects, prep = app.kitchen.prep, blades = { knife: O.knife, cleaver: O.cleaver }, a = V(), X = V(), Y = V(), Z = V(), m4 = new THREE.Matrix4(), v = V();
  let active = null, act = null, bob = 0; const pose = { on: false, p: V(), q: new THREE.Quaternion(), k: 18 };

  // ---- mapa de alturas do que está na tábua: a linha escorre por cima das coisas ----
  const C = 0.035, X0 = B.x - 1.5, Z0 = B.z - 1.85, NX = Math.ceil(3 / C), NZ = Math.ceil(3.7 / C), H = new Float32Array(NX * NZ), ID = new Int16Array(NX * NZ); let list = [];
  const px = new Float32Array(9);
  function scan() {
    H.fill(-1); ID.fill(-1); list = app.food.items.filter(i => !i.held && !app.meta(i).flying && counterOf(i.body.p.x, i.body.p.z) === 'board' && i.body.p.y < 2);
    list.forEach((it, n) => { it.object3D.updateMatrixWorld(true); it.visual.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh) return; const P = o.geometry.attributes.position, I = o.geometry.index, c = I ? I.count : P.count;
      for (let k = 0; k < c; k += 3) {
        for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, I ? I.getX(k + j) : k + j).applyMatrix4(o.matrixWorld); px[j * 3] = (v.x - X0) / C; px[j * 3 + 1] = v.y; px[j * 3 + 2] = (v.z - Z0) / C; }
        const x0 = Math.max(0, Math.floor(Math.min(px[0], px[3], px[6]))), x1 = Math.min(NX - 1, Math.floor(Math.max(px[0], px[3], px[6]))), z0 = Math.max(0, Math.floor(Math.min(px[2], px[5], px[8]))), z1 = Math.min(NZ - 1, Math.floor(Math.max(px[2], px[5], px[8]))), D = (px[5] - px[8]) * (px[0] - px[6]) + (px[6] - px[3]) * (px[2] - px[8]);
        for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { let y; if (Math.abs(D) < 1e-6 || (x0 === x1 && z0 === z1)) y = Math.max(px[1], px[4], px[7]); else { const u = ((px[5] - px[8]) * (i + 0.5 - px[6]) + (px[6] - px[3]) * (j + 0.5 - px[8])) / D, w = ((px[8] - px[2]) * (i + 0.5 - px[6]) + (px[0] - px[6]) * (j + 0.5 - px[8])) / D, s = 1 - u - w; if (u < -0.2 || w < -0.2 || s < -0.2) continue; y = clamp(u * px[1] + w * px[4] + s * px[7], Math.min(px[1], px[4], px[7]), Math.max(px[1], px[4], px[7])); }
          const q = j * NX + i; if (y > H[q]) { H[q] = y; ID[q] = n; } }
      } }); });
  }
  const cell = (x, z) => { const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
  const height = (x, z) => { const q = cell(x, z); return Math.max(q < 0 ? 0 : H[q], Math.abs(x - B.x) < B.halfW && Math.abs(z - B.z) < B.halfD ? B.y : 0); };
  // onde o dedo toca de verdade: por cima da comida, não no tampo atrás dela
  function touch(p, out) { aim(p.x, p.y); const o = ray.ray.origin, d = ray.ray.direction; let s = (1.9 - o.y) / d.y; for (let k = 0; k < 400; k++, s += 0.02) { out.copy(o).addScaledVector(d, s); if (out.y <= height(out.x, out.z)) break; } return out; }

  // ---- linha luminosa ----
  const MAXP = 420, pos = new Float32Array(MAXP * 6), uv = new Float32Array(MAXP * 4), idx = []; for (let i = 0; i < MAXP - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)); lg.setIndex(idx);
  const lm = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uDash: { value: 0 }, uC: { value: new THREE.Color('#ffc400') }, uA: { value: 1 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uDash, uA; uniform vec3 uC; varying vec2 vU; void main(){ float e = abs(vU.y * 2.0 - 1.0); float core = 1.0 - smoothstep(0.3, 0.42, e), edge = (1.0 - smoothstep(0.62, 1.0, e)) * 0.62; float d = mix(1.0, smoothstep(0.32, 0.4, abs(fract(vU.x * 6.0 - uT * 1.4) - 0.5) * 2.0), uDash); gl_FragColor = vec4(mix(vec3(0.05, 0.02, 0.0), uC, core), max(core, edge) * mix(1.0, 0.18 + 0.82 * d, uDash) * uA);   // contorno escuro: aparece em comida clara e escura
      #include <colorspace_fragment>
    }` });
  const line = new THREE.Mesh(lg, lm); line.frustumCulled = false; line.renderOrder = 30; line.visible = false; app.ctx.scene.add(line);
  let fade = 0;
  function draw(pts, dash, closed) { // pts [x,z]; reamostra, sobe na superfície e engrossa em fita
    let n = 0, s = 0; const put = (x, z, nx, nz) => { if (n >= MAXP) return; const y = height(x, z) + 0.025, k = n * 6, u = n * 4, w = 0.055; pos[k] = x + nx * w; pos[k + 1] = y; pos[k + 2] = z + nz * w; pos[k + 3] = x - nx * w; pos[k + 4] = y; pos[k + 5] = z - nz * w; uv[u] = uv[u + 2] = s; uv[u + 1] = 0; uv[u + 3] = 1; n++; };
    const L = closed ? [...pts, pts[0]] : pts; for (let i = 0; i < L.length - 1; i++) { const p = L[i], q = L[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1e-6, m = Math.max(1, Math.ceil(l / 0.03)), c = L[i + 2] || q, ex = c[0] - p[0], ez = c[1] - p[1], el = Math.hypot(ex, ez) || 1; for (let k = 0; k < m; k++) { put(p[0] + dx * k / m, p[1] + dz * k / m, -ez / el, ex / el); s += l / m; } if (i === L.length - 2) put(q[0], q[1], -dz / l, dx / l); }
    lg.setDrawRange(0, Math.max(0, n - 1) * 6); lg.attributes.position.needsUpdate = lg.attributes.uv.needsUpdate = true; lm.uniforms.uDash.value = dash ? 1 : 0; lm.uniforms.uA.value = 1; line.visible = n > 1; fade = 0;
  }
  const hide = slow => { if (slow) fade = 1; else line.visible = false; };

  // ---- lâminas ----
  function basis(tx, tz, pitch) { // cabo inclina na direção do corte; pitch = PI/2 deixa a lâmina em pé
    if (pitch === null) { X.set(tx, 0, tz); Y.set(0, 1, 0); } else { const c = Math.cos(pitch), s = Math.sin(pitch); X.set(tx * c, s, tz * c); Y.set(-tx * s, c, -tz * s); }
    Z.crossVectors(X, Y); pose.q.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
  }
  const hoverQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.12, 0, 0.05)), hoverP = { knife: V().set(-5.15, 0.8, -0.42), cleaver: V().set(-5.15, 0.85, -1.35) };
  function choose(k) { if (act) return; active = active === k ? null : k; app.play('clink', { gain: 1.3, rate: k === 'cleaver' ? 0.6 : 1 }); app.buzz(8); if (active) app.tutorial.learn('blade'); }
  function put() { active = null; }

  // quais itens estão embaixo do traçado (pts já dentro da tábua)
  function under(pts) { const S = new Set(); for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.03)); for (let k = 0; k <= n; k++) { const c = cell(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n); if (c >= 0 && ID[c] >= 0) S.add(ID[c]); } } return [...S].map(i => list[i]).filter(i => i && !i.gone); }
  const say = (k, i, cls = 'bad') => app.ui.float(t(k), i ? app.at(i, 0.4) : v.set(B.x, 0.8, B.z), cls);
  const rgb = [0, 0, 0];
  function commit(kind, curve, items, pts) { // o corte em si
    let made = 0; const at = V(), roots = new Map();
    for (const it of items) {
      if (it.gone || it.held) continue; const c = it.body.p; at.copy(c).setY(c.y + 0.1);
      if (NOCUT.has(it.id) || it.phase === 'shell') { say('nocut', it); app.play('clink'); continue; }
      if (kind === 'knife' && HARD.has(it.id)) { say('hard', it); app.play('clang', { gain: 0.5, rate: 1.6 }); app.particles.emit('spark', at, { count: 14 }); app.buzz([10, 20, 10]); continue; }
      if (app.food.items.length + 1 > app.food.maxPieces()) { say('boardfull', it); continue; }
      const id = it.id, r = app.food.cut(it, curve); if (!r) continue; made += r.length - 1;
      FLESH[id]?.(0.02, 0, 0.03, 0.12, rgb); app.particles.emit(id === 'phone' || id === 'mouse' || id === 'clock' || id === 'sardinecan' ? 'spark' : 'crumb', at, { count: kind === 'cleaver' ? 12 : 7, power: kind === 'cleaver' ? 0.7 : 0.35, radius: 0.2, ...(HARD.has(id) ? {} : { color: rgb.map(q => q * q) }) }); roots.set(r[0].rootInfo, r[0]);
    }
    if (roots.size) app.onCut(roots);
    prep.mark(pts, kind === 'cleaver' ? 1 : 0.6); return made;
  }

  // ---- gestos ----
  const outside = p => Math.max(Math.abs(p.x - B.x) - B.halfW, Math.abs(p.z - B.z) - B.halfD);
  // começa sobre a tábua com uma lâmina erguida. carry(item) devolve o gesto de carregar; swipe() vira a cabeça.
  function gesture(item, carry, swipe) {
    return p => {
      if (act) return { type: 'blade' }; scan(); const kind = active, raw = [], s = touch(p, V()), e = s.clone(); let g = null, gone = false, cv = null; raw.push([s.x, s.z]); if (kind === 'cleaver') lineAt();
      function lineAt() { // reta pelo dedo; arrastar gira
        let dx = e.x - s.x, dz = e.z - s.z, l = Math.hypot(dx, dz); if (l < 0.22) { const it = item || list[ID[cell(e.x, e.z)]]; dx = 0; dz = 1; if (it) { const ax = a.set(1, 0, 0).applyQuaternion(it.body.q), az = V().set(0, 0, 1).applyQuaternion(it.body.q), E = it.model.ext, q = E[0] >= E[2] ? ax : az; dx = -q.z; dz = q.x; } l = Math.hypot(dx, dz) || 1; }
        dx /= l; dz /= l; if (dz < 0 || dz < 0.02 && dx < 0) { dx = -dx; dz = -dz; } let lo = -9, hi = 9; for (const [c, o, d, h] of [[e.x, B.x, dx, B.halfW - 0.03], [e.z, B.z, dz, B.halfD - 0.03]]) if (Math.abs(d) > 1e-4) { const u = (o - h - c) / d, w = (o + h - c) / d; lo = Math.max(lo, Math.min(u, w)); hi = Math.min(hi, Math.max(u, w)); } if (hi < lo) { cv = null; hide(); return; }
        const pts = [[e.x + dx * lo, e.z + dz * lo], [e.x + dx * hi, e.z + dz * hi]]; let mid = clamp(0, lo, hi), n = 0, sum = 0; for (let u = lo; u < hi; u += 0.04) { const c = cell(e.x + dx * u, e.z + dz * u); if (c >= 0 && ID[c] >= 0 && Math.abs(u) < 1.1) { sum += u; n++; } } if (n) mid = sum / n;
        cv = { dx, dz, pts, x: e.x + dx * mid, z: e.z + dz * mid }; let top = B.y; for (let u = -0.8; u < 0.8; u += 0.05) top = Math.max(top, height(cv.x + dx * u, cv.z + dz * u)); draw(pts, true); basis(dx, dz, null); pose.on = true; pose.k = 16; pose.p.set(cv.x - dx * 0.75, top + 0.55, cv.z - dz * 0.75); }
      return {
        get type() { return g ? g.type : 'blade'; }, get item() { return g?.item; },
        move() {
          if (g) { g.move?.(); return; } if (gone || act) return; touch(p, e);
          if (!p.tap && outside(e) > 0.35) { hide(); pose.on = false; if (item && app.food.items.includes(item)) { g = carry(item)(p); return; } if (swipe(p)) gone = true; return; }
          if (kind === 'cleaver') { lineAt(); return; }
          const q = raw[raw.length - 1], d = Math.hypot(e.x - q[0], e.z - q[1]); if (d > 0.02 && raw.length < 260) { if (d < 1.2) raw.push([e.x, e.z]); draw(raw, false); }
        },
        tick(dt) { g?.tick?.(dt); },
        end(cancel) {
          if (g) { g.end?.(cancel); return; } if (gone) return; pose.on = false;
          if (cancel || act || outside(e) > 0.35) { hide(); return; }
          if (kind === 'cleaver') { if (!cv) { hide(); return; } if (p.tap && !list.length) { hide(); app.toFridge('board'); return; } act = { kind, t: 0, cv, done: false, items: under([[cv.x - cv.dx * 0.78, cv.z - cv.dz * 0.78], [cv.x + cv.dx * 0.78, cv.z + cv.dz * 0.78]]) }; return; }
          if (p.tap) { hide(); if (!list.length) app.toFridge('board'); else say('drawline', item, ''); return; }
          const path = cleanPath(raw); if (!path) { hide(); return; }
          const items = under(path.points.length > 2 ? path.points : raw); if (!items.length) { hide(true); return; } let P = path.points; if (!path.closed && P[P.length - 1][1] < P[0][1]) P = P.slice().reverse();
          if (path.closed) P = [...P, P[0]]; draw(P, false); const C2 = makeCurve(path.points, path.closed), S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); act = { kind, t: 0, P, S, len: S[S.length - 1], curve: C2, items, dur: clamp(S[S.length - 1] / 2.6, 0.38, 1.7), snd: 0 };
        }
      };
    };
  }

  // ---- quadro ----
  function update(dt) {
    bob += dt; lm.uniforms.uT.value = bob; if (fade > 0) { fade -= dt * 3; lm.uniforms.uA.value = Math.max(0, fade); if (fade <= 0) line.visible = false; }
    if (act) { act.t += dt; const A = act;
      if (A.kind === 'knife') {
        const u = clamp((A.t - 0.24) / A.dur, 0, 1), s = u * A.len; let i = 1; while (i < A.S.length - 1 && A.S[i] < s) i++; const p = A.P[i - 1], q = A.P[i], l = A.S[i] - A.S[i - 1] || 1, k = clamp((s - A.S[i - 1]) / l, 0, 1), o = A.P[Math.max(0, i - 3)], w = A.P[Math.min(A.P.length - 1, i + 2)], ex = w[0] - o[0], ez = w[1] - o[1], el = Math.hypot(ex, ez) || 1;
        basis(ex / el, ez / el, 0.95); pose.on = true; pose.k = A.t < 0.24 ? 20 : 45; pose.p.set(p[0] + (q[0] - p[0]) * k, B.y + 0.012 + (A.t < 0.24 ? 0.9 * (1 - A.t / 0.24) : 0), p[1] + (q[1] - p[1]) * k);
        if (A.t > 0.24 && (A.snd -= dt) < 0) { A.snd = 0.11; app.play('slice', { gain: 0.7 }); }
        if (u >= 1) { act = null; pose.on = false; hide(true); const n = commit('knife', A.curve, A.items, A.P); app.buzz(12); if (n) app.tutorial.learn('cut'); }
      } else {
        const c = A.cv, up = A.t < 0.13 ? Math.sin(A.t / 0.13 * Math.PI / 2) * 0.35 : 0.35, d = clamp((A.t - 0.13) / 0.075, 0, 1); basis(c.dx, c.dz, null); if (A.t < 0.02) A.y0 = blades.cleaver.position.y; const y = (A.y0 ?? 1) + up; pose.on = true; pose.k = 60; pose.p.set(c.x - c.dx * 0.75, y + (B.y + 0.004 - y) * d * d, c.z - c.dz * 0.75);
        if (d >= 1 && !A.done) { A.done = true; blades.cleaver.position.copy(pose.p); hide(true); const w = [[c.x - c.dx * 0.74, c.z - c.dz * 0.74], [c.x + c.dx * 0.74, c.z + c.dz * 0.74]], n = commit('cleaver', makeCurve(c.pts), A.items, w); app.play('chop', { gain: 1.1 }); app.shake(0.32); app.buzz(28); if (n) app.tutorial.learn('chop'); for (const i of app.food.items) if (counterOf(i.body.p.x, i.body.p.z) === 'board' && !i.held) { i.body.still = 0; i.body.v.y += 1.1; } }
        if (A.t > 0.42) { act = null; pose.on = false; }
      }
    }
    if (app.view !== 'board' && !act) active = null;
    for (const k in blades) { const o = blades[k], R = o.userData.rest;
      if (pose.on && k === (act?.kind || active)) { const f = damp(pose.k, dt); o.position.lerp(pose.p, f); o.quaternion.slerp(pose.q, f); }
      else if (k === active) { a.copy(hoverP[k]); a.y += Math.sin(bob * 2.4) * 0.03; o.position.lerp(a, damp(9, dt)); o.quaternion.slerp(hoverQ, damp(10, dt)); }
      else { const d = Math.hypot(o.position.x - R.p.x, o.position.z - R.p.z); a.copy(R.p); a.y += Math.min(1.2, d * 1.6); o.position.lerp(a, damp(10, dt)); o.quaternion.slerp(R.q, damp(12, dt)); } }
  }
  return { get active() { return active; }, get busy() { return !!act; }, choose, put, gesture, update, scan, height, cancel() { hide(); pose.on = false; } };
}
