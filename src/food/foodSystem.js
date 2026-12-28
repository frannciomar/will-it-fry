// Comidas: aparência, cozimento por face, arremesso e comportamentos especiais.
import * as THREE from 'three';
import { FOODS, PORTION, SHELF } from '../data/foods.js';
import { ANCHORS, counterOf, counterY } from '../core/config.js';
import { createWorld, Body, G } from './physics.js';
import { getModel, shellHalf, scaleOf } from './models.js';
import { makeCookUniforms, makeCookMaterial, makeDepthMaterial, bakeGeo } from './cookMaterial.js';
import { slice, fitBody } from './slice.js';
import { NOCUT, WASTE, capTexture } from './flesh.js';
import { createModelStore } from './glb.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, PI = Math.PI;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = a => (Math.random() * 2 - 1) * a;
const byId = Object.fromEntries(FOODS.map(f => [f.id, f]));
const DIRS = { 2: [V(0,1,0), V(0,-1,0)], 4: [V(0,1,0), V(0,0,1), V(0,-1,0), V(0,0,-1)], 6: [V(1,0,0), V(-1,0,0), V(0,1,0), V(0,-1,0), V(0,0,1), V(0,0,-1)] };
const FACE_RATE = { 2: 1, 4: 1.5, 6: 1.6 };       // comidas roliças têm mais faces: cada uma anda mais rápido
const SOFT = { ice: .1, diamond: 0, clock: .25, phone: .1, sardinecan: .15, duck: 1.5, dishsponge: 1.4 };
export const BURNT = 1.6;                          // cozimento em que uma face conta como queimada
const KERN = 46;
// inclinação das miniaturas para ficarem de frente para quem abre a geladeira
const POSE = { fish: [1.15,0,0], steak: [.95,.2,0], egg: [0,0,.12], pancake: [.7,0,0], pastel: [.95,0,0], onion: [.95,0,0], bacon: [1,.15,0], shrimp: [1,0,0], pumpkin: [1.05,0,0], phone: [1.2,PI/2,0], clock: [1.2,0,0], watermelon: [.62,0,0], sneaker: [0,-.55,0], flipflop: [.7,0,.35], duck: [0,-.7,0], icecream: [0,0,-PI/2+.12], banana: [1,0,0], cheese: [.5,.35,0], cricket: [.25,-.6,0], cockroach: [.75,-.5,0], rat: [.05,-.6,0], mouse: [.6,-.7,0], dollars: [.7,.25,0], soapbar: [.75,.15,0], dishsponge: [.5,.4,0], sardinecan: [.6,.3,0], coxinha: [0,0,PI/2], cactus: [PI/2*.93,PI/2,0], diamond: [.35,0,0], corn: [.2,.3,.1], carrot: [.3,.3,.15], sausage: [.7,.2,0], ostrichegg: [0,0,.1], giantcricket: [.25,-.6,0], giantroach: [.75,-.5,0] };
const dishGeo = new THREE.LatheGeometry([[0,.0],[.22,.0],[.25,.03],[.40,.13],[.47,.24],[.485,.25],[.47,.262],[.44,.24],[.36,.14],[.2,.07],[0,.06]].map(p => new THREE.Vector2(p[0], p[1])), 40);

export function createFoodSystem(ctx){
  const { scene, events } = ctx, world = createWorld(), items = [], root = new THREE.Group(); root.name = 'food'; scene.add(root);
  const q = () => ctx.settings?.quality || 'medium', models = createModelStore(ctx);
  // GLB se estiver pronto; se ele der defeito ao montar, volta ao procedural e não tenta mais
  function modelOf(id, quality = q()){ const G = models.get(id); if (G) try { return getModel(id, quality, G); } catch (e) { models.broken(id, e); } return getModel(id, quality); }
  const _a = V(), _b = V(), _c = V(), _ray = V(), _s = V(), _y = V(0,1,0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qx = new THREE.Quaternion(1,0,0,0), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _vy = new Float64Array(64);
  let lid = false, time = 0, pan = null, uid = 0, chem = null;
  const emit = (n, d) => events?.emit(n, d);
  const special = (it, type, extra) => emit('food:special', { item: it, type, pos: it.body.p.clone(), ...extra });

  // ------------------------------------------------------------------ aparência
  function buildVisual(model, quality, size, preview){
    const U = makeCookUniforms(model.ext, size), g = new THREE.Group(), mats = []; U.uLow.value = model.low;
    for (const p of model.parts) {
      const mat = makeCookMaterial(p.mat, U, preview ? 'low' : quality), mesh = new THREE.Mesh(p.geo, mat); mat.userData.glb = !!p.glb;
      if (p.glow) { mat.userData.glow = mat.emissiveIntensity; mat.userData.map2 = p.map2; }
      if (!p.noShadow && !preview) { mesh.castShadow = true; mesh.customDepthMaterial = makeDepthMaterial(U, p.mat.curlXZ); mats.push(mesh.customDepthMaterial); }
      mesh.receiveShadow = !p.mat.transparent; mats.push(mat); g.add(mesh);
    }
    return { g, U, mats };
  }
  const bigShellMat = { roughness: .42, par: [.5,0,0,.55], gold: 0xb98a4a }, eggMat = { roughness: .5, par: [.5,0,0,.1], gold: 0xa8743c };
  function shellMesh(model, U, quality){ const base = model.egg.s > 1 ? bigShellMat : eggMat, m = new THREE.Mesh(model.shell, makeCookMaterial(model.glb ? { ...base, par: [.5,0,0,.1], ...model.shellMat } : base, U, quality)); m.material.userData.glb = !!model.glb; return m; }
  function popVisual(model, U, quality){
    const g = new THREE.Group(), mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, makeCookMaterial(mat, U, quality), KERN); m.castShadow = true; m.frustumCulled = false; g.add(m); return m; };
    const pc = { roughness: .75, gold: 0xf0d79a, brown: 0x6a3a12, par: [.35,0,0,.1] }, k = mk(model.kernel, { roughness: .25, gold: 0xc06a10, par: [.6,0,0,0] }), a = mk(model.popped[0], pc), b = mk(model.popped[1], pc), st = [];
    for (let i = 0; i < KERN; i++) { const t = i * 2.39996, r = .42 * Math.sqrt((i + .5) / KERN); st.push({ x: Math.cos(t)*r, y: -.055, z: Math.sin(t)*r, h: 0, vh: 0, tx: 0, ty: 0, tz: 0, rot: i*1.7, vr: 0, pop: 0, s: 0 }); }
    return { g, k, a, b, st, mats: [k.material, a.material, b.material], popped: 0 };
  }
  function layKernels(P, spread){
    for (let i = 0; i < KERN; i++) {
      const s = P.st[i], use = i % 2 ? P.a : P.b, other = i % 2 ? P.b : P.a, f = 1 + spread * .35;
      _a.set(s.x * f, s.y + s.h + (s.pop ? .05 : 0) + spread * (.45 * Math.sin(i * 12.9) + .1), s.z * f); _q.setFromAxisAngle(_b.set(Math.sin(i), Math.cos(i*3), Math.sin(i*5)).normalize(), s.rot);
      _m.compose(_a, _q, _s.setScalar(s.pop ? s.s : 1)); if (s.pop) use.setMatrixAt(i, _m); else P.k.setMatrixAt(i, _m);
      _m.compose(_c.set(0,-9,0), _q, _s.setScalar(0)); if (s.pop) P.k.setMatrixAt(i, _m); else use.setMatrixAt(i, _m); other.setMatrixAt(i, _m);
    }
    P.k.instanceMatrix.needsUpdate = P.a.instanceMatrix.needsUpdate = P.b.instanceMatrix.needsUpdate = true;
  }

  // Miniatura (~0.55 de raio) com a base em y = 0: assenta direto na prateleira. live: troca sozinha pelo GLB quando ele chegar.
  function createPreview(foodId, live){
    let o = miniature(foodId); if (!live || !models.has(foodId) || o.userData.glb) return o;
    const out = new THREE.Group(), take = () => { out.userData.foodId = foodId; out.userData.height = o.userData.height; out.add(o); }; take();
    const off = models.onReady(id => { if (id !== foodId) return; off(); if (!models.get(id) || o.userData.locked?.()) return; const n = miniature(id); out.remove(o); o.userData.dispose(); o = n; take(); });
    out.userData.dispose = () => { off(); o.userData.dispose(); }; return out;
  }
  function miniature(foodId){
    const model = modelOf(foodId, 'low'), def = byId[foodId], out = new THREE.Group(), tilt = new THREE.Group(), wrap = new THREE.Group(); let mats;
    if (model.egg) { const m = shellMesh(model, makeCookUniforms([model.egg.r,model.egg.h,model.egg.r], .3), 'low'); tilt.add(m); mats = [m.material]; }
    else if (foodId === 'popcorn') { const P = popVisual(model, makeCookUniforms(model.ext, .45), 'low'); for (const i of [2,7,11,16,20,27,33,38]) { P.st[i].pop = 1; P.st[i].s = 1.25; } layKernels(P, 0); tilt.add(P.g); mats = P.mats; }
    else if (PORTION[foodId]) { // punhado num pires
      const v = buildVisual(model, 'low', def.size, true), n = PORTION[foodId] + 6, dish = new THREE.Mesh(dishGeo, new THREE.MeshStandardMaterial({ color: 0x3f7f86, roughness: .25 })); tilt.add(dish); mats = [...v.mats, dish.material];
      for (let i = 0; i < n; i++) { const g = v.g.clone(), a = i * 2.39996, l = i < 6 ? 0 : i < 10 ? 1 : 2, r = [.30, .17, .05][l]; g.position.set(Math.cos(a) * r, .17 + l * .085, Math.sin(a) * r); g.rotation.set((i % 3 - 1) * .22, a * 1.7, (i % 2 - .5) * .3); tilt.add(g); } }
    else { const v = buildVisual(model, 'low', def.size, true); tilt.add(v.g); mats = v.mats; }
    if (POSE[foodId] && !PORTION[foodId]) tilt.rotation.set(...POSE[foodId]);
    tilt.updateMatrixWorld(true);
    const box = new THREE.Box3(); if (foodId === 'popcorn') box.set(V(-.48,-.1,-.48), V(.48,.2,.48)); else tilt.traverse(o => { if (o.isMesh) box.expandByObject(o, true); });
    const c = box.getCenter(V()), d = box.getSize(V()), s = (SHELF[foodId] || .9) / Math.max(d.x, d.y, d.z);
    tilt.position.set(-c.x, -box.min.y, -c.z); wrap.add(tilt); wrap.scale.setScalar(s); out.add(wrap);
    out.userData.foodId = foodId; out.userData.height = d.y * s; out.userData.glb = !!model.glb; out.userData.dispose = () => mats.forEach(m => m.dispose());
    { let first = null; out.traverse(o => { first ??= o.isMesh ? o : null; }); const own = first.material; out.userData.locked = () => first.material !== own; } // a geladeira troca o material dos bloqueados pela silhueta
    return out;
  }

  // ------------------------------------------------------------------ item
  // Procura na frigideira a posição e o giro com menos sobreposição. pen = quanto (em unidades) ainda se atravessaria.
  const plans = new Map();
  function freeSpot(what, pan, self, extra){ // what: id da comida ou o modelo de uma peça já cortada; extra: lugares já prometidos (tigela)
    const model = typeof what === 'string' ? modelOf(what) : what, S = model.col, occ = [], d = V(), best = { x: 0, z: 0, yaw: 0, over: Infinity, zone: pan.zone || '', col: S };
    if (extra) for (const o of extra) { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); for (const e of o.col) occ.push([o.x + e[0]*c + e[2]*s, o.z - e[0]*s + e[2]*c, e[3]]); }
    pan.group.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(pan.group.matrixWorld).invert();
    for (const it of items) {
      const plan = plans.get(it), b = it.body; if (it.gone || it.onPlate || it === self) continue;
      if (plan ? (plan.zone || '') !== (pan.zone || '') : pan.zone && (it.held || counterOf(b.p.x, b.p.z) !== pan.zone)) continue;
      if (plan) { const c = Math.cos(plan.yaw), s = Math.sin(plan.yaw); for (const e of it.model.col) occ.push([plan.x + e[0]*c + e[2]*s, plan.z - e[0]*s + e[2]*c, e[3]]); continue; }
      if (!pan.zone && !it.inPan && !(it.air && it.air.tossed)) continue;
      if (it.phase === 'shell' || it.spread < 1) { d.copy(b.p).applyMatrix4(inv); for (const e of it.model.col) occ.push([d.x + e[0], d.z + e[2], e[3]]); continue; }
      for (let i = 0; i < b.n; i++) { d.set(b.p.x + b.wr[i*3], b.p.y + b.wr[i*3+1], b.p.z + b.wr[i*3+2]).applyMatrix4(inv); occ.push([d.x, d.z, b.loc[i*4+3] * b.scale]); }
    }
    const turns = model.egg ? 1 : 8, off = Math.random() * PI, R = pan.floorRadius || pan.radius * .85;
    for (let k = 0; k < 72; k++) {
      const r = R * .92 * Math.sqrt(k / 72), a = k * 2.39996 + off, x = Math.cos(a) * r, z = Math.sin(a) * r;
      for (let t = 0; t < turns; t++) {
        const yaw = off + t * PI * 2 / turns, c = Math.cos(yaw), s = Math.sin(yaw); let pen = 0, wall = 0;
        for (const e of S) {
          const ex = x + e[0]*c + e[2]*s, ez = z - e[0]*s + e[2]*c, w = pan.clampInside(ex, ez, e[3]); wall = Math.max(wall, Math.hypot(w.x - ex, w.z - ez));
          for (const o of occ) { const p = e[3] + o[2] - Math.hypot(ex - o[0], ez - o[1]); if (p > pen) pen = p; }
          if (Math.max(pen, wall) >= best.over) break;
        }
        const over = Math.max(pen, wall) + r * .02; if (over < best.over) { best.x = x; best.z = z; best.yaw = yaw; best.over = over; best.pen = pen; }
      }
    }
    return best;
  }
  function spawn(foodId, pos, spot){
    const def = byId[foodId]; if (!def) return null;
    const model = modelOf(foodId), E = model.egg, it = make(foodId, def, model, E ? new Body(def.mass, [[0,0,0,E.r],[0,E.r*.34,0,E.r*.9],[0,-E.r*.34,0,E.r*.9]], [E.r,E.h,E.r], { mu: .4, e: .1 }) : new Body(def.mass, model.col, model.ext, { mu: model.mu, e: model.e, roll: model.roll, noRot: model.loose, hull: model.hull }), def.size), body = it.body;
    body.p.copy(pos); if (E) body.q.setFromEuler(_e.set(.5, 0, 1.2));
    else if (!model.loose) { body.q.setFromEuler(_e.set(rnd(.16), spot ? spot.yaw : rnd(model.ext[0] > .6 ? .6 : 1.2), rnd(.16))); body.w.set(rnd(1), rnd(1.4), rnd(1)); }
    body.sync(); if (spot) plans.set(it, spot); world.bodies.push(body); items.push(it); root.add(it.object3D); syncObj(it);
    emit('food:spawn', { item: it }); return it;
  }
  function make(foodId, def, model, body, size){
    const quality = q(), E = model.egg, egg = !!E;
    const it = { id: foodId, uid: ++uid, def, model, object3D: new THREE.Group(), faces: new Array(model.faces).fill(0), temp: 22, inPan: false, flips: 0, state: 'raw', phase: egg ? 'shell' : 'whole', stuck: 0, contactFace: 0, onPlate: false,
      air: null, off: true, fell: false, held: false, t: 0, landT: 9, water: 0, melt: 0, fx: 0, soot: 0, bend: 0, bendV: 0, sq: 0, sqV: 0, settle: 0, side: 1, spread: 1, scale: 1, thin: 1, oily: 0, loose: 0, everPan: false, gone: false, notes: 0, down: V(0,-1,0), local: V(), target: V(), extra: {} };
    it.doneness = () => { let s = 0; for (const f of it.faces) s += f; return s / it.faces.length; };
    it.quality = () => quality01(it);
    it.body = body; body.item = it; it.visual = new THREE.Group(); it.object3D.add(it.visual); it.object3D.userData.item = it;
    if (egg) { it.U = makeCookUniforms([E.r,E.h,E.r], .3); const m = shellMesh(model, it.U, quality); m.castShadow = true; it.visual.add(m); it.mats = [m.material]; }
    else if (foodId === 'popcorn') { it.U = makeCookUniforms(model.ext, .45); it.pop = popVisual(model, it.U, quality); layKernels(it.pop, 0); it.visual.add(it.pop.g); it.mats = it.pop.mats; }
    else { const v = buildVisual(model, quality, size); it.visual.add(v.g); it.U = v.U; it.mats = v.mats; }
    if (model.glb) it.free = models.hold(model.glb, T => { for (const m of it.mats) if (m.userData.glb) Object.assign(m, T); }); // nasce com a textura leve; a cheia entra assim que decodifica
    return it;
  }

  // ------------------------------------------------------------------ corte
  const CALM = new Set(['puff', 'hop', 'scuttle', 'ring', 'crack']), MELTS = new Set(['ooze', 'melt', 'rubber', 'squeak', 'foam', 'spark']);
  const drop = p => { p.geo.dispose(); const t = p.mat.map; if (p.cap && t && --t.userData.refs <= 0) t.dispose(); };
  const maxPieces = () => q() === 'low' ? 16 : 26;
  const canCut = it => it && !it.gone && !it.held && it.phase === 'whole' && !NOCUT.has(it.id);
  // Parte o item pelo traçado (curve de slice.js, em coordenadas do mundo). Devolve as peças novas ou null.
  function cut(it, curve){
    if (!canCut(it) || items.length >= maxPieces()) return null;
    const M = it.model, b = it.body, U = it.U, W = new THREE.Matrix4().compose(b.p, b.q, _s.set(1,1,1)), S = scaleOf(it.id), org = it.org || V();
    const parts = M.parts.map((p, i) => ({ geo: bakeGeo(p.geo, U, it.scale, p.mat.curlXZ), open: !!p.open || it.id === 'ice' && !i && !it.org && !M.glb }));
    const r = slice(parts, W, curve, { band: it.id === 'sneaker' && !M.glb ? .035 : 0, softCap: MELTS.has(it.def.special) ? 1 : 0 }); parts.forEach(p => p.geo.dispose()); if (!r) return null;
    const ck = [...U.uCk.value], done = it.doneness(), inv = W.clone().invert(), tex = capTexture(it.id, r, (s, y, o) => { const c = curve.at(s); _a.set(c.x, y, c.z).applyMatrix4(inv).divideScalar(it.scale).add(org).divideScalar(S); o[0] = _a.x; o[1] = _a.y; o[2] = _a.z; }, q(), done); tex.userData.refs = 0;
    const wet = { phone: 1, mouse: 1, clock: 1 }[it.id], capPart = { cap: true, mat: { map: tex, roughness: wet ? .4 : .62, gold: it.model.parts[0].mat.gold, brown: it.model.parts[0].mat.brown, par: [.6, .02, 0, .2], cut: ck } }, out = [], nf = it.faces.length, avg = done, D0 = U.uDef.value;
    const base = it.base ? it.base.clone().add(D0) : D0.clone(), baseWave = (it.baseWave || 0) + U.uWave.value; it.rootInfo ??= { uid: it.uid, id: it.id, n: 1, points: 0 }; it.rootInfo.n += r.pieces.length - 1;
    r.pieces.sort((a, b) => b.vol - a.vol);
    for (const pc of r.pieces) {
      const pp = pc.geos.map(g => { if (g.part < 0) { tex.userData.refs++; return { ...capPart, geo: g.geo }; } const o = M.parts[g.part]; if (o.cap) o.mat.map.userData.refs++; return { ...o, geo: g.geo }; });
      const flat = M.hull ? M.hull.y : 0, B = fitBody(pc.geos.map(g => g.geo), flat), E = B.ext, chunky = E[1] > Math.min(E[0], E[2]) * .55, f6 = nf !== 2 || chunky, frac = pc.frac * (it.frac || 1);
      const model = { id: it.id, parts: pp, col: B.col, ext: E, faces: f6 ? 6 : 2, low: B.low, hull: !chunky && B.hull ? B.hull : null, mu: Math.max(M.mu ?? .5, .3), e: Math.min(M.e ?? .12, .15), roll: Math.max(M.roll ?? 1.2, 2.5), flop: M.flop, wave: M.wave, slick: M.slick, glb: M.glb, piece: true };
      const def = { ...it.def, size: Math.max(.14, Math.hypot(...E) * .8), mass: Math.max(.07, it.def.mass * frac), cook: it.def.cook * (.55 + .45 * Math.cbrt(frac)), burn: it.def.burn * (.6 + .4 * Math.cbrt(frac)), water: it.def.water * Math.cbrt(frac), special: CALM.has(it.def.special) ? null : it.def.special };
      const c = V(...pc.center), n = make(it.id, def, model, new Body(def.mass, model.col, model.ext, { mu: model.mu, e: model.e, roll: model.roll, hull: model.hull }), it.def.size);
      n.body.p.copy(c).applyMatrix4(W); n.body.q.copy(b.q); n.org = org.clone().add(c.divideScalar(it.scale)); n.U.uOrg.value.copy(n.org); n.U.uDown.value.copy(U.uDown.value); n.base = base; n.baseWave = baseWave; n.D = new THREE.Vector4(); n.frac = frac; n.rootInfo = it.rootInfo; n.piece = true;
      // faces: as da peça original; as novas herdam a média (o miolo exposto é que aparece cru)
      if (f6) { const F = it.faces; n.faces = nf === 6 ? [...F] : nf === 4 ? [avg, avg, F[0], F[2], F[1], F[3]] : [avg, avg, F[0], F[1], avg, avg]; } else n.faces = [it.faces[0], it.faces[1]];
      Object.assign(n, { temp: it.temp, state: it.state, flips: it.flips, melt: it.melt, oily: it.oily, soot: it.soot, everPan: it.everPan, off: true, t: 1, notes: it.notes, landT: 0, extra: { ...it.extra } }); n.U.uOil.value = U.uOil.value;
      const w = WASTE[it.id]; let k = 0, m = 0; if (w) for (let i = 0; i < B.samples.length; i += 6) { m++; if (w((B.samples[i] + n.org.x) / S, (B.samples[i+1] + n.org.y) / S, (B.samples[i+2] + n.org.z) / S)) k++; } n.waste = w && k / m > .5 || frac < .025;
      const at = curve.at(curve.field(n.body.p.x, n.body.p.z).s), sg = pc.side ? -1 : 1; if (!curve.closed || pc !== r.pieces[0]) n.body.v.set(at.nx * sg * 1.25, 0, at.nz * sg * 1.25);
      n.body.sync(); world.bodies.push(n.body); items.push(n); root.add(n.object3D); visuals(n, 0, 0); out.push(n);
    }
    if (!tex.userData.refs) tex.dispose(); it.wasCut = true; remove(it); emit('food:cut', { from: it, pieces: out, crumbs: r.crumbs.length }); return out;
  }

  const score1 = c => c < 1 ? smooth(.25, .92, c) : 1 - smooth(1.3, 1.85, c);
  function quality01(it){
    if (it.phase === 'shell') return 0;
    let s = 0, m = 1; for (const f of it.faces) { const v = score1(f); s += v; m = Math.min(m, v); }
    let k = .6 * s / it.faces.length + .4 * m; if (it.def.special === 'melt') k *= 1 - .4 * it.melt;
    if (it.pop) k *= .3 + .7 * it.pop.popped / KERN;
    return clamp(k * (1 - .35 * it.soot), 0, 1);
  }
  const syncObj = it => { it.object3D.position.copy(it.body.p); it.object3D.quaternion.copy(it.body.q); };
  function remove(it){
    const i = items.indexOf(it); if (i < 0) return; items.splice(i, 1); it.gone = true; plans.delete(it);
    const b = world.bodies.indexOf(it.body); if (b >= 0) world.bodies.splice(b, 1);
    it.free?.(); root.remove(it.object3D); it.mats.forEach(m => m.dispose()); if (it.model.piece) it.model.parts.forEach(drop); if (it.pop) { it.pop.k.dispose(); it.pop.a.dispose(); it.pop.b.dispose(); }
  }
  function clear(){ while (items.length) remove(items[0]); for (const d of debris) d.m.visible = false; }

  // ------------------------------------------------------------------ cacos de casca e notas voando
  const debris = [], kinds = {};
  function debrisKind(kind){
    if (kind === 'note') { const g = new THREE.PlaneGeometry(1.1,.48,8,1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, .05*Math.sin(p.getX(i)*6)); g.computeVertexNormals(); g.rotateX(-PI/2); return { g, m: () => new THREE.MeshStandardMaterial({ map: getModel('dollars', q()).noteTex, side: 2, roughness: .85, emissive: 0xff5a10, emissiveIntensity: 0 }) }; }
    if (kind === 'bit') return { g: new THREE.TetrahedronGeometry(.045), m: () => new THREE.MeshStandardMaterial({ color: 0xefc79c, roughness: .6 }) };
    return { g: shellHalf(kind.endsWith('shellA'), kind.startsWith('big')), m: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: 2 }) };
  }
  function debrisMesh(kind){
    let d = debris.find(d => d.kind === kind && !d.m.visible);
    if (!d) { if (debris.length > 40) return null; const K = kinds[kind] ??= debrisKind(kind), m = new THREE.Mesh(K.g, K.m()); m.castShadow = true; root.add(m); d = { kind, m, v: V(), w: V(), life: 0, max: 1, flutter: 0 }; debris.push(d); }
    d.m.visible = true; d.m.scale.setScalar(1); d.s = 1; d.life = 0; return d;
  }
  function updateDebris(dt){
    for (const d of debris) {
      if (!d.m.visible) continue; d.life += dt; const p = d.m.position, k = d.life / d.max;
      if (d.flutter) { d.v.multiplyScalar(Math.exp(-1.6*dt)); d.v.y += (1.3 - d.life*1.5) * dt * 6; d.v.x += Math.sin(d.life*5 + d.flutter) * dt * 9; d.v.z += Math.cos(d.life*4 + d.flutter) * dt * 6; const b = smooth(.15, .9, k); d.m.material.color.setRGB(1-.96*b, 1-.97*b, 1-.98*b); d.m.material.emissiveIntensity = 2.4 * Math.sin(PI*clamp(k,0,1)); }
      else d.v.y -= G * dt;
      p.addScaledVector(d.v, dt); const w = d.w.length(); if (w > .01) { _q.setFromAxisAngle(_a.copy(d.w).divideScalar(w), w*dt); d.m.quaternion.premultiply(_q); }
      if (p.y < .04 && p.x > -5.8 && d.v.y < 0) { p.y = .04; d.v.y *= -.25; d.v.x *= .6; d.v.z *= .6; d.w.multiplyScalar(.5); if (d.v.y < .6) d.v.y = 0; }
      d.m.scale.setScalar(d.s * (k > .8 ? Math.max(.001, (1-k)/.2) : 1)); if (k >= 1) d.m.visible = false;
    }
  }

  function crack(it, speed){ // casca parte ao meio, clara se espalha
    const b = it.body, vis = buildVisual(it.model, q(), it.def.size), E = it.model.egg, big = E.s > 1, low = b.p.y - E.r;
    it.phase = 'whole'; it.visual.remove(it.visual.children[0]); it.mats.forEach(m => m.dispose()); it.visual.add(vis.g); it.U = vis.U; it.mats = vis.mats;
    b.setShape(it.def.mass, it.model.col, it.model.ext, it.model.hull); b.mu = it.model.mu; b.e = .05; b.above.fill(1);
    b.q.setFromAxisAngle(_y, rnd(3)); b.w.set(0,0,0); b.v.multiplyScalar(.15); it.spread = .34; b.scale = .34; b.p.y = low + .05 * E.t; b.sync();
    for (const [k, s] of [['shellA', 1], ['shellB', -1]]) { const d = debrisMesh(big ? 'big' + k : k); if (!d) continue; d.s = E.r / .235; d.m.position.copy(b.p); d.m.position.y += .3; d.m.quaternion.setFromEuler(_e.set(rnd(1), rnd(3), s*1.3)); d.v.set(s*(5+Math.random()*2), 8+Math.random()*3, rnd(1.5)-1); d.w.set(rnd(9), rnd(9), -s*10); d.max = 1.7; }
    for (let i = 0; i < (big ? 14 : 7); i++) { const d = debrisMesh('bit'); if (!d) break; d.s = big ? 1.7 : 1; d.m.position.copy(b.p); d.m.position.y += .15; d.v.set(rnd(5), 4+Math.random()*4, rnd(5)); d.w.set(rnd(15), rnd(15), rnd(15)); d.max = .8; }
    special(it, 'crack', { speed });
  }

  // ------------------------------------------------------------------ arremesso
  function toss({ power = .5, dirX = 0, dirZ = 0, spin = 1 } = {}){
    power = clamp(power, 0, 1); let n = 0; const P = world.P; if (!P.pan) return 0;
    let crowd = 0; for (const it of items) if (it.inPan && !it.held) crowd++;
    for (const it of items) {
      const b = it.body; if (!it.inPan || it.held || b.panT > .12) continue;
      // com companhia, cada uma volta para o próprio canto em vez de todas caírem empilhadas no centro
      const hx = crowd > 1 ? clamp((b.p.x - P.p.x) * 1.05, -.85, .85) : 0, hz = crowd > 1 ? clamp((b.p.z - P.p.z) * 1.05, -.85, .85) : 0;
      const hold = it.stuck; it.stuck = Math.max(0, it.stuck - .25 - power * .6); if (hold > .75 && power < .55) { it.sqV -= 3; special(it, 'stuck'); continue; } // agarrou no fundo: precisa de mais força
      const H = lid ? .12 : lerp(.55, 5.2, Math.pow(power, 1.25)) * (1 - .45 * hold) * (1 - .06 * clamp(b.mass - 1, 0, 2)) * (1 + rnd(.035)), vy = Math.sqrt(2 * G * H), T = 2 * vy / G;
      // sai com um pouco do movimento da frigideira e volta para perto do centro dela
      b.v.set(clamp(P.v.x, -5, 5) * .22 + clamp(dirX, -1, 1) * 1.3 * power + (P.p.x + hx - b.p.x) / T * .75 + rnd(.12), vy, clamp(P.v.z, -5, 5) * .22 + clamp(dirZ, -1, 1) * 1.3 * power + (P.p.z + hz - b.p.z) / T * .75 + rnd(.12));
      b.grace = .13; it.sqV += 5;
      const half = lid || power < .1 ? 0 : 1 + 2 * Math.round(power * power * Math.min(3, Math.abs(spin || 1)) * 1.05); // sempre nº ímpar de meias-voltas = virou
      const a = it.air = { t: 0, y0: b.p.y, maxY: b.p.y, face: it.contactFace, tossed: true, hx, hz, axis: V(1, 0, -clamp(dirX, -1, 1) * .8).normalize(), left: 0, rot: 0, half };
      a.left = (spin < 0 ? -1 : 1) * half * PI - (it.model.faces === 2 ? tiltAbout(b, a.axis) : rnd(.5));
      b.w.copy(a.axis).multiplyScalar(a.left / T); if (half) b.w.y += rnd(.5); if (it.pop) b.w.set(0, 0, 0);
      a.side = Math.sign(_a.set(0,1,0).applyQuaternion(b.q).dot(P.up)) * (half % 2 ? -1 : 1) || 1; it.settle = 0; it.off = true; n++;
    }
    return n;
  }
  // ângulo do eixo Y local contra a vertical em torno de axis, dobrado para o plano mais próximo
  function tiltAbout(b, axis){ _a.set(0,1,0).applyQuaternion(b.q); const s = _b.crossVectors(_y, _a).dot(axis); let t = Math.atan2(s, _a.y); if (t > PI/2) t -= PI; else if (t < -PI/2) t += PI; return t; }

  // colher de pau: empurra e rola o que a concha encontra no fundo da frigideira
  function stir(tip, vx, vz, dt){
    let hit = false; const k = 1 - Math.exp(-18 * dt), sp = Math.hypot(vx, vz);
    for (const it of items) {
      if (it.held || !it.inPan) continue; const b = it.body; let best = 9, dx = 0, dz = 0;
      for (let i = 0; i < b.n; i++) { const x = b.p.x + b.wr[i*3] - tip.x, z = b.p.z + b.wr[i*3+2] - tip.z, d = Math.hypot(x, z) - b.loc[i*4+3] * b.scale; if (d < best) { best = d; dx = x; dz = z; } }
      if (best > 0.24) continue; hit = true; const L = Math.hypot(dx, dz) || 1;
      b.v.x += (vx * 0.85 + dx / L * 1.2 - b.v.x) * k; b.v.z += (vz * 0.85 + dz / L * 1.2 - b.v.z) * k;
      b.w.x += (vz * 1.5 - b.w.x) * k * 0.6; b.w.z += (-vx * 1.5 - b.w.z) * k * 0.6;                        // rola no sentido do movimento
      if (sp > 2.5 && b.panT < 0.05) b.v.y = Math.max(b.v.y, Math.min(1.6, sp * 0.4));                      // mexida forte dá um pulinho e pode virar
      // perto da parede a colher não empurra para fora: a comida escorre pela borda em vez de pular
      const pan = world.P.pan; if (pan) { const ox = b.p.x - world.P.p.x, oz = b.p.z - world.P.p.z, d = Math.hypot(ox, oz); if (d > pan.radius * 0.45) { const nx = ox / d, nz = oz / d, out = b.v.x * nx + b.v.z * nz; if (out > 0) { b.v.x -= nx * out; b.v.z -= nz * out; } if (d > pan.radius * 0.65) { b.v.x -= nx * 1.2; b.v.z -= nz * 1.2; } } }
      b.still = 0; it.stuck = 0;
    }
    return hit;
  }
  function pre(b, h){ // a cada subpasso da física: assistência discreta no voo
    const it = b.item, a = it.air;
    if (it.settle > 0) { // logo após pegar: assenta no lado certo em vez de capotar de novo
      it.settle -= h; _a.set(0, it.side, 0).applyQuaternion(b.q); _b.crossVectors(_a, world.P.up); if (_a.dot(world.P.up) < -.6) it.settle = 0; b.w.addScaledVector(_b, 95 * h).multiplyScalar(1 - 7 * h);
    }
    if (!a || !a.tossed || b.contactT < .02 && b.grace <= 0) return;
    const P = world.P; a.t += h; if (!P.pan) return;
    const dx = P.p.x + a.hx - b.p.x, dz = P.p.z + a.hz - b.p.z, near = dx*dx + dz*dz < 7, d = b.v.y*b.v.y + 2*G*(b.p.y - P.p.y - it.model.low * .8), tl = d > 0 ? (b.v.y + Math.sqrt(d)) / G : 0;
    if (near && tl > .02) { const k = Math.min(1, h * 4.2); b.v.x += (clamp(P.v.x, -4, 4) * .5 + dx / tl * .8 - b.v.x) * k; b.v.z += (clamp(P.v.z, -4, 4) * .5 + dz / tl * .8 - b.v.z) * k; }
    const wa = b.w.dot(a.axis); a.left -= wa * h; a.rot += Math.abs(wa) * h;
    if (near && !it.pop && tl > .03) { const want = clamp(a.left / Math.max(tl - .04, .05), -16, 16), k = Math.min(1, h * 14); _a.copy(b.w).addScaledVector(a.axis, -wa).multiplyScalar(1 - Math.min(1, h * 3)); b.w.copy(_a).addScaledVector(a.axis, wa + (want - wa) * k); }
  }

  // ------------------------------------------------------------------ interação
  function pick(rc){
    const o = rc.ray.origin, d = rc.ray.direction; let best = null, bt = Infinity;
    for (const it of items) { const b = it.body, W = b.wr, slack = it.def.size < .5 ? .2 : .12;
      for (let i = 0; i < b.n; i++) { _ray.set(b.p.x + W[i*3] - o.x, b.p.y + W[i*3+1] - o.y, b.p.z + W[i*3+2] - o.z); const t = _ray.dot(d); if (t < 0) continue; const r = b.loc[i*4+3]*b.scale + slack, m2 = _ray.lengthSq() - t*t; if (m2 < r*r) { const s = t + Math.sqrt(m2) * 1.5; if (s < bt) { bt = s; best = it; } } } }
    return best;
  }
  function grab(it){ if (!it || it.gone) return; const b = it.body; it.held = true; b.kin = true; it.target.copy(b.p); it.air = null; it.inPan = false; it.off = true; b.v.set(0,0,0); it.stuck = 0; it.onPlate = it.fell = false; it.sqV += 4; if (it.def.special === 'squeak') special(it, 'squeak', { speed: 3 }); }
  function dragTo(it, w){ if (it?.held) it.target.copy(w); }
  function release(it, v){
    if (!it?.held) return; it.held = false; const b = it.body; b.kin = false; b.contactT = b.panT = 9; b.above.fill(0);
    if (v) b.v.copy(v); if (b.v.length() > 14) b.v.setLength(14); b.w.set(clamp(b.v.z * .3, -4, 4), 0, clamp(-b.v.x * .3, -4, 4));
    // solto dentro da frigideira: sobe até a superfície em vez de nascer enterrado
    if (pan) { let lift = 0; for (let i = 0; i < b.n; i++) { _a.set(b.p.x + b.wr[i*3], b.p.y + b.wr[i*3+1], b.p.z + b.wr[i*3+2]).sub(world.P.p); if (pan.contains(_a.x, _a.z)) lift = Math.max(lift, pan.floorAt(_a.x, _a.z) + b.loc[i*4+3] * b.scale - _a.y); } if (lift > 0 && lift < 1.2) b.p.y += lift; }
    it.air = { t: 0, y0: b.p.y, maxY: b.p.y, face: it.contactFace, tossed: false, rot: 0, half: 0 };
  }
  function updateHeld(it, dt){
    const b = it.body; _a.subVectors(it.target, b.p).multiplyScalar(16); if (_a.length() > 30) _a.setLength(30); b.v.lerp(_a, Math.min(1, dt * 22)); b.p.addScaledVector(b.v, dt); { const f = it.model.low + counterY(b.p.x, b.p.z); if (b.p.y < f) b.p.y = f; }
    // pendura e balança conforme o arraste, mantendo o lado que estava para cima
    _q.setFromEuler(_e.set(clamp(b.v.z * .05, -.7, .7), 0, clamp(-b.v.x * .05, -.7, .7))); _a.set(1,0,0).applyQuaternion(b.q); _q2.setFromAxisAngle(_y, Math.atan2(-_a.z, _a.x)); if (_b.set(0,1,0).applyQuaternion(b.q).y < 0) _q2.multiply(_qx);
    b.q.slerp(_q.multiply(_q2), Math.min(1, dt * 8)); b.w.set(0,0,0); b.contactT = b.panT = b.groundT = 9; b.sync();
  }

  // ------------------------------------------------------------------ cozimento
  function heatFace(it, i, rate, dt){ const c = it.faces[i], d = it.def; it.faces[i] = Math.min(2, c + (c < 1 ? dt / d.cook : dt * (BURNT - 1) / (d.burn || d.cook)) * rate); }
  function lowestFace(it){ const D = DIRS[it.model.faces]; _q.copy(it.body.q).invert(); _a.copy(world.P.up).negate().applyQuaternion(_q); let bi = 0, bv = -2; for (let i = 0; i < D.length; i++) { const v = D[i].dot(_a); if (v > bv) { bv = v; bi = i; } } return bi; } // deixa em _a o "para baixo" local
  function cook(it, dt){
    const T = chem?.temp ?? 22, oil = chem?.oil ?? 0, fire = chem?.fire ?? 0, b = it.body, D = DIRS[it.model.faces], touching = b.panT < .15 && it.inPan;
    it.temp += ((touching ? T : 24) - it.temp) * Math.min(1, dt * (touching ? .5 : .12));
    if (it.phase === 'shell') return;
    if (touching || fire > .1 && it.inPan) {
      const heat = clamp((T - 85) / 95, 0, 2.4) * (.82 + .35 * oil) * (1 - .55 * clamp((chem?.water ?? 0) * 1.5, 0, 1)) * FACE_RATE[it.model.faces];
      it.contactFace = lowestFace(it);
      for (let i = 0; i < D.length; i++) { const dn = D[i].dot(_a), c = Math.max(0, dn); heatFace(it, i, heat * (c * c * (touching ? 1 : 0) + (D.length > 2 ? .40 + .14 * oil : .16 * clamp(oil * 1.6, 0, 1)) * (1 - Math.abs(dn)) + (lid ? .3 : it.def.special === 'scuttle' ? .22 : .025)) + fire * .55, dt); } // óleo sobe pelos lados, tampa assa por cima; roliças cozinham em volta
      // sem óleo gruda; óleo e antiaderente soltam
      const goal = clamp((pan.def?.stick ?? .3) * 1.5 * (1 - smooth(.03, .22, oil)), 0, 1) * smooth(90, 150, T); it.stuck += (goal - it.stuck) * Math.min(1, dt * .35); if (it.model.slick) it.stuck = 0;
      if (it.def.water && T > 100 && it.def.special !== 'melt') { it.water += it.def.water * .5 * heat * dt / it.def.cook * (1 - smooth(.8, 1.4, it.doneness())); flushWater(it, .02); }
    } else it.stuck = Math.max(0, it.stuck - dt);
    b.stick = it.stuck;
    const av = it.doneness(), prev = it.state; let mn = 9, mx = 0; for (const f of it.faces) { mn = Math.min(mn, f); mx = Math.max(mx, f); }
    if (it.def.special !== 'shine' && it.id !== 'ice' && mx >= BURNT && (it.faces.length === 2 || av > 1.3 || mx >= 1.95 && it.def.special !== 'melt')) it.state = 'burnt';
    else if (prev !== 'burnt') it.state = av >= .85 && mn >= (it.def.special === 'melt' ? .4 : it.faces.length === 2 ? .7 : .6) ? 'done' : mx > .12 ? 'cooking' : 'raw';
    if (it.state !== prev) { if (it.state === 'done') { it.sqV += 3; emit('food:done', { item: it }); } if (it.state === 'burnt') emit('food:burnt', { item: it }); }
  }
  function flushWater(it, min){ if (it.water > 0 && it.water >= min && chem?.addFromFood) { chem.addFromFood(it.water, it.body.p.clone()); it.water = 0; } }

  // ------------------------------------------------------------------ comportamentos
  function kick(it, vx, vy, vz, w){ const b = it.body; if (lid) vy = Math.min(vy, 4.6); /* bate na tampa */ b.v.x += vx; b.v.y = Math.max(b.v.y, vy); b.v.z += vz; b.w.x += rnd(w); b.w.y += rnd(w); b.w.z += rnd(w); }
  const toCenter = (it, s) => _b.set(world.P.p.x - it.body.p.x, 0, world.P.p.z - it.body.p.z).multiplyScalar(s);
  function specials(it, dt){ // devolve true se o item sumiu
    const U = it.U, b = it.body, sp = it.def.special, c = it.doneness(), T = chem?.temp ?? 22, hot = it.inPan && b.panT < .15 ? clamp((T - 90) / 100, 0, 2) : 0, D = it.D || U.uDef.value;
    it.fx -= dt; const every = s => it.fx <= 0 && hot > .2 ? (it.fx = s * (.7 + Math.random() * .6), true) : false;
    switch (sp) {
      case 'crack': if (it.phase === 'shell') { if (b.contactT < .02 && (b.hit > 1 || it.t > .8)) crack(it, b.hit); break; }
        it.spread += (1 - it.spread) * Math.min(1, dt * (hot > .3 ? 2.6 : 4)); if (it.spread > .995) it.spread = 1; it.scale = b.scale = it.spread; it.thin = lerp(1.7, 1, it.spread); b.sync(); break;
      case 'puff': { const p = smooth(.2, .85, Math.max(it.faces[0], it.faces[1])); D.x = .13 * p * (1 + .03 * Math.sin(time * 9)); if (p > .5 && !it.extra.puff) { it.extra.puff = 1; it.sqV += 6; special(it, 'puff'); } break; }
      case 'crisp': case 'sizzle': if (it.id === 'fish') D.y = .14 * smooth(.3, 1.2, it.faces[1]) - .14 * smooth(.3, 1.2, it.faces[0]); if (every(1.1)) special(it, 'sizzle'); break;
      case 'curl': if (it.model.wave) U.uWave.value = Math.max(0, it.model.wave * smooth(.15, 1.1, c) - (it.baseWave || 0)); else D.y = smooth(.1, .9, c); if (every(1)) special(it, 'sizzle'); break;
      case 'spit': if (c > .55 && every(.9)) { if (Math.random() < .5) kick(it, rnd(.8), 1.4 + Math.random(), rnd(.8), 2); special(it, 'spit'); chem?.addFromFood?.(.012, b.p.clone()); } break;
      case 'ooze': D.z = .34 * smooth(.6, 1.5, c); if (c > .8 && !it.extra.ooze) { it.extra.ooze = 1; special(it, 'ooze'); } break;
      case 'caramel': if (c > .75 && every(1)) special(it, 'caramel'); break;
      case 'melt': {
        const m0 = it.melt;
        if (it.id === 'ice') { it.melt = clamp(it.melt + hot * dt / (it.def.cook * 2.1) + (it.inPan && T > 25 ? dt * .004 : 0), 0, 1); it.faces.fill(it.melt * 2); it.scale = b.scale = Math.cbrt(Math.max(.004, 1 - it.melt)); b.sync(); if (hot > .3) { b.v.x += rnd(9) * dt; b.v.z += rnd(9) * dt; } } // patina no próprio vapor
        else { it.melt = clamp(it.melt + hot * dt / (it.def.cook * 2), 0, 1); D.z = .95 * smooth(0, .9, it.melt); }
        it.water += (it.melt - m0) * it.def.water; flushWater(it, .025); if (hot > .3 && every(.8)) special(it, 'melt');
        if (it.id === 'ice' && it.melt >= .985) { special(it, 'melted'); flushWater(it, 0); remove(it); return true; } break; }
      case 'rubber': D.z = .75 * smooth(.75, 1.9, c); if (c > .55 && every(.45)) special(it, 'rubber', { intensity: clamp(c - .4, 0, 1) }); it.soot = smooth(1.2, 1.9, c); break;
      case 'squeak': D.z = .6 * smooth(1.1, 1.9, c); if (c > .9 && every(.7)) special(it, 'rubber', { intensity: .5 }); break;
      case 'flat': if (it.faces[it.contactFace] > .4 && it.faces[it.contactFace] < 1.2 && every(.6)) special(it, 'bubble'); break;
      case 'pop': popcorn(it, dt, hot, c); break;
      case 'shine': if (every(.5)) special(it, 'shine'); break;
      case 'spark': {
        if (it.id === 'mouse') D.z = .45 * smooth(1.1, 1.9, c);
        for (const m of it.mats) if (m.userData.glow != null) { m.emissiveIntensity = m.userData.glow * (c > .4 && Math.random() < .12 * c ? .15 : 1) * (1 - smooth(1.2, 1.5, c)); if (c > .5 && m.userData.map2 && m.emissiveMap !== m.userData.map2) { m.emissiveMap = m.userData.map2; special(it, 'glass'); } }
        if (it.id === 'phone' && c > .1 && c < .45) { if (every(.8)) { kick(it, rnd(.5), .7, rnd(.5), 3); special(it, 'buzz'); } }
        else if (c > .45 && every(lerp(.8, .22, clamp(c, 0, 1)))) { special(it, 'spark', { intensity: clamp(c, .3, 1) }); kick(it, rnd(1), .8, rnd(1), 3); }
        if (c > 1.05 && !it.extra.fire) { it.extra.fire = 1; special(it, 'ignite'); chem?.ignite?.(.55); kick(it, rnd(1), 5, rnd(1), 9); } break; }
      case 'ring': if (c > .45 && c < 1.7) { if (every(1)) special(it, 'ring', { intensity: clamp(c, 0, 1) }); if (b.contactT < .03) { toCenter(it, .06); b.v.y += Math.random(); b.w.y += rnd(3); b.v.x += rnd(.5) + _b.x; b.v.z += rnd(.5) + _b.z; } } break;
      case 'hop': // grilo: esquenta, reclama e pula
        if (c < 1 && b.panT < .05 && every(lerp(1.1, .5, clamp(hot, 0, 1)))) { toCenter(it, .55); const mini = PORTION[it.id] ? 2.1 : .7; kick(it, _b.x + rnd(mini), 4.5 + Math.random() * (PORTION[it.id] ? 3.6 : 4.5), _b.z + rnd(mini), 5); it.sqV += 4; special(it, 'hop'); }
        else if (it.fx < -1.6 && c < .9) { it.fx = 0; special(it, 'chirp'); if (b.contactT < .05) kick(it, 0, 1.6, 0, 1); } break;
      case 'scuttle': // barata e rato correm em círculos e dão pulinhos
        if (c < .95 && b.panT < .06) { const P = world.P, mini = PORTION[it.id]; it.extra.a = (it.extra.a ?? (mini ? it.uid * 2.4 : 0)) + dt * (it.id === 'rat' ? 2.6 : it.id === 'giantroach' ? 3 : mini && it.uid % 2 ? -4.4 : 4.4); const R = mini ? .35 + it.uid % 3 * .28 : .6, k = Math.min(1, dt * 7) * clamp(.35 + hot, 0, 1);
          b.v.x += (clamp((P.p.x + Math.cos(it.extra.a) * R - b.p.x) * 6, -4, 4) - (b.v.x - P.v.x)) * k; b.v.z += (clamp((P.p.z + Math.sin(it.extra.a) * R - b.p.z) * 6, -4, 4) - (b.v.z - P.v.z)) * k;
          _a.set(1,0,0).applyQuaternion(b.q); const d = Math.atan2(P.v.z - b.v.z, b.v.x - P.v.x) - Math.atan2(-_a.z, _a.x); b.w.y += (Math.atan2(Math.sin(d), Math.cos(d)) * 9 - b.w.y) * k; it.sq += Math.sin(time * 46) * .012;
          if (every(1.5)) { special(it, 'scuttle'); if (Math.random() < .55) { toCenter(it, .5); kick(it, _b.x, 4 + Math.random() * 3, _b.z, 3); special(it, 'hop'); } } } break;
      case 'foam': if (c > .08 && every(lerp(.5, .16, clamp(c, 0, 1)))) special(it, 'foam', { intensity: clamp(.4 + c, 0, 1) }); D.z = (it.id === 'soapbar' ? .7 : .35) * smooth(.6, 1.8, c); break;
      case 'clank': if (c > .5 && every(1.6)) { kick(it, rnd(.6), 1.6, rnd(.6), 4); special(it, 'clank', { speed: 1.5 }); } break;
      case 'burnmoney': if (c > .35 && it.notes < 16 && every(.42)) { const d = debrisMesh('note'); it.notes++; if (d) { d.m.position.copy(b.p); d.m.position.y += .2; d.m.quaternion.copy(b.q); d.v.set(rnd(3), 5 + Math.random() * 4, rnd(2) - 1); d.w.set(rnd(5), rnd(4), rnd(5)); d.max = 1.9 + Math.random(); d.flutter = 1 + Math.random() * 6; } special(it, 'burnmoney'); if (c > .9 && !it.extra.fire) { it.extra.fire = 1; chem?.ignite?.(.4); special(it, 'ignite'); } } break;
    }
    if (it.D) { const u = U.uDef.value; u.x = 0; u.y = D.y - it.base.y; u.z = Math.max(0, D.z - it.base.z); } // só o que mudou depois do corte
    return false;
  }
  function popcorn(it, dt, hot, c){
    const P = it.pop; if (P.popped < KERN && Math.random() < smooth(.42, 1, c) * hot * 11 * dt) {
      const s = P.st[Math.floor(Math.random() * KERN)]; if (!s.pop) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * .55; s.pop = 1; s.s = .3; s.vh = 5 + Math.random() * (lid ? 1 : 6); s.tx = Math.cos(a) * r; s.tz = Math.sin(a) * r; s.ty = .02 + Math.random() * .22 * P.popped / KERN; s.vr = 8 + rnd(6); P.popped++; it.sqV += .6; special(it, 'pop', { count: P.popped }); }
    }
    for (const s of P.st) {
      if (s.pop) s.s += (1.25 - s.s) * Math.min(1, dt * 14);
      if (s.vh || s.h > 0) { s.vh -= G * dt; s.h += s.vh * dt; const k = Math.min(1, dt * 4); s.x += (s.tx - s.x) * k; s.z += (s.tz - s.z) * k; s.y += (s.ty - s.y) * k; s.rot += s.vr * dt; if (s.h <= 0) { s.h = 0; if (s.vh < -3) s.vh *= -.32; else s.vh = 0; } }
      else if (hot > .3 && !s.pop && c > .3) s.rot += rnd(3) * dt * c * 6;
    }
    const want = it.air && it.body.contactT > .05 ? 1 : 0; it.loose += (want - it.loose) * Math.min(1, dt * (want ? 5 : 14)); if (it.loose > .02) for (const s of P.st) s.rot += dt * 7 * it.loose; else it.loose = 0;
    layKernels(P, it.loose);
  }

  // ------------------------------------------------------------------ quadro
  function update(dt, env = {}){
    if (!(dt > 0)) return; dt = Math.min(dt, 1/30); time += dt; pan = env.pan || null; chem = env.chem || null;
    world.setPan(pan, chem?.oil ?? 0);
    items.forEach((it, i) => { it.body.hit = 0; if (it.held) updateHeld(it, dt); _vy[i] = it.body.v.y; });
    world.update(dt, pre);
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i], b = it.body, acc = clamp((b.v.y - _vy[i]) / dt, -400, 400); it.t += dt; it.landT += dt;
      track(it, dt); cook(it, dt); if (it.def.special && specials(it, dt)) continue; visuals(it, dt, acc);
    }
    updateDebris(dt);
  }

  function track(it, dt){
    const b = it.body, P = world.P; if (it.held) return;
    if (P.pan) { const wh = P.pan.wallHeight || .4; it.local.subVectors(b.p, P.p).applyQuaternion(P.qi); const l = it.local, inside = P.pan.contains(l.x, l.z) && l.y > -.15; it.inPan = inside && b.panT < .3 && l.y < wh + it.def.size + .3; b.pan = it.inPan || inside && b.above[0] === 1 && l.y < wh; } else it.inPan = b.pan = false;
    if (!it.held && plans.has(it) && counterOf(b.p.x, b.p.z) && b.groundT < .03) plans.delete(it);
    if (it.inPan) { plans.delete(it); it.everPan = true; it.onPlate = it.fell = false; }
    if (b.hit > .9 && it.landT > .09) { // batidas
      it.landT = 0; it.sqV -= Math.min(9, b.hit * 1.1); emit('food:land', { item: it, speed: b.hit, inPan: b.hitPan });
      if (it.def.special === 'squeak' && b.hit > 1.6 || it.def.special === 'clank') special(it, it.def.special, { speed: b.hit });
      if (b.hitPan && it.def.water && (chem?.temp ?? 0) > 120 && it.phase !== 'shell') { it.water += it.def.water * .06 * Math.min(1.5, b.hit / 5); flushWater(it, 0); }
    }
    if (b.contactT > .06 && !it.air) { it.air = { t: 0, y0: b.p.y, maxY: b.p.y, face: it.contactFace, tossed: false, rot: 0, half: 0, fromPan: it.everPan && !it.off }; it.off = true; }
    const a = it.air;
    if (a) { // voo
      a.maxY = Math.max(a.maxY, b.p.y); if (!a.tossed) { a.t += dt; a.rot += b.w.length() * dt; }
      if (b.contactT < .02 && b.grace <= 0 && (a.t > .1 || !a.tossed)) {
        if (b.panT < .03 && it.inPan) {
          const h = a.maxY - a.y0;
          if (a.tossed && it.model.faces === 2 && !it.pop) { it.settle = .4; it.side = a.side; b.w.multiplyScalar(.45); }
          if (a.tossed || a.fromPan) {
            const f = lowestFace(it), loose = it.pop && a.tossed; if (loose) { const s = it.faces[0]; it.faces[0] = it.faces[1]; it.faces[1] = s; }
            if (loose || f !== a.face && h > .2 && a.rot > 1.2) { it.flips++; it.contactFace = f; emit('food:flip', { item: it, turns: Math.max(.5, Math.round(a.rot / PI) / 2), height: h }); }
            if (h > .5) emit('food:catch', { item: it, height: h });
          }
          it.air = null; it.off = false;
        } else if (b.groundT < .03 || a.t > 2.5) it.air = null;
      }
    }
    if (b.groundT < .03 && !it.inPan) { // caiu fora (ou no prato)
      const px = b.p.x - ANCHORS.plate.x, pz = b.p.z - ANCHORS.plate.z;
      if (px*px + pz*pz < 1) { if (!it.onPlate) { it.onPlate = true; emit('food:plate', { item: it }); } } else if (!it.fell && !counterOf(b.p.x, b.p.z)) { it.fell = true; emit('food:fell', { item: it }); }
    }
  }

  function visuals(it, dt, acc){
    const b = it.body, U = it.U, m = it.model, k = U.uCk.value, f = it.faces; syncObj(it);
    if (it.phase !== 'shell') {
      if (f.length === 2) { k[2] = f[0]; k[3] = f[1]; k[0] = k[1] = k[4] = k[5] = Math.min(1.7, (f[0] + f[1]) * .46); }
      if (it.model.egg) { k[2] = Math.max(k[2], .45 * Math.min(1, f[1])); k[3] = Math.max(k[3], .45 * Math.min(1, f[0])); } // a clara coagula de baixo para cima
      if (f.length === 4) { k[2] = f[0]; k[4] = f[1]; k[3] = f[2]; k[5] = f[3]; k[0] = k[1] = (f[0]+f[1]+f[2]+f[3]) * .23; }
      else if (f.length === 6) for (let i = 0; i < 6; i++) k[i] = f[i];
      if (m.flop) { // chapas moles dobram com a aceleração
        const fl = m.flop * (1 - .55 * smooth(.9, 1.7, it.doneness())), s = 1 - 2 * (b.q.x*b.q.x + b.q.z*b.q.z), free = b.contactT > .04 || it.held, goal = free ? clamp((it.held ? -.34 * s : clamp(b.v.y * .045, -.3, .3) * -s) - acc * .0008 * s, -.42, .42) * fl : 0;
        it.bendV += ((goal - it.bend) * 190 - it.bendV * 15) * dt; it.bend += it.bendV * dt; if (!free) { it.bend = s > 0 ? Math.max(0, it.bend) : Math.min(0, it.bend); } U.uDef.value.w = clamp(it.bend, -.5, .5); // no fundo só dobra para cima
      }
      if (b.panT < .1) { _q.copy(b.q).invert(); _a.copy(world.P.up).negate().applyQuaternion(_q); it.down.lerp(_a, Math.min(1, dt * 5)).normalize(); U.uDown.value.copy(it.down); }
      const oil = chem?.oil ?? 0; if (it.inPan && oil > .02) it.oily = Math.min(Math.max(it.oily, Math.min(1, .35 + oil)), it.oily + dt * .7); U.uOil.value = m.slick ? 0 : it.oily;
      U.uHot.value += ((it.inPan ? smooth(180, 330, chem?.temp ?? 0) + (chem?.fire ?? 0) * .8 : 0) - U.uHot.value) * Math.min(1, dt * 1.2);
    }
    if (it.model.egg && it.phase !== 'shell') { // de cabeça para baixo a gema achata em vez de furar o fundo
      const up = 1 - 2 * (b.q.x*b.q.x + b.q.z*b.q.z), y = it.visual.children[0]?.children[1]; if (y) y.scale.y += ((b.contactT < .1 && up < -.3 ? .16 : 1) - y.scale.y) * Math.min(1, dt * 22);
    }
    U.uTime.value = time;
    // esmaga e estica no eixo vertical do mundo; ao esmagar, a base continua apoiada
    it.sqV += (-it.sq * 420 - it.sqV * 17) * dt; it.sq = clamp(it.sq + it.sqV * dt, -.28, .28);
    const s = it.sq * (it.phase === 'shell' ? .15 : SOFT[it.id] ?? .8), bs = it.scale; _a.set(0,1,0).applyQuaternion(_q.copy(b.q).invert());
    it.visual.scale.set(bs * (1 + s * (_a.x*_a.x*1.5 - .5)), bs * it.thin * (1 + s * (_a.y*_a.y*1.5 - .5)), bs * (1 + s * (_a.z*_a.z*1.5 - .5)));
    it.visual.position.copy(_a).multiplyScalar(b.contactT < .05 ? s * m.low * bs : 0);
  }

  // malhas mínimas com os mesmos mapas dos GLB: compilam o shader atrás da tela de carregamento
  function warmModels(){
    const g = new THREE.Group(); if (q() === 'low') return g; const t = new THREE.DataTexture(new Uint8Array([128,128,255,255]), 1, 1); t.needsUpdate = true;
    const geo = new THREE.TetrahedronGeometry(.02); geo.setAttribute('aSC', new THREE.Float32BufferAttribute(new Float32Array(24), 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(36), 3));
    const maps = { map: t, normalMap: t, roughnessMap: t, metalnessMap: t, aoMap: t }, U = makeCookUniforms([1,1,1], 1);
    for (const o of [{}, { physical: { clearcoat: .5 } }, { physical: { clearcoat: .5 }, curlXZ: true }, { curlXZ: true }]) { const m = new THREE.Mesh(geo, makeCookMaterial({ ...maps, ...o }, U, q())); m.frustumCulled = false; m.position.y = .6; m.receiveShadow = true; g.add(m); }
    scene.add(g); g.userData.dispose = () => { scene.remove(g); g.children.forEach(m => m.material.dispose()); geo.dispose(); t.dispose(); }; return g;
  }

  return { items, models, warmModels, createPreview, freeSpot, spawn, cut, canCut, maxPieces, plan(it, spot){ plans.set(it, spot); }, update, toss, stir, pick, grab, dragTo, release, remove, clear, coverWithLid(v){ lid = !!v; }, world, group: root };
}
