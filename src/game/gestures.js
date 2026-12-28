import * as THREE from 'three';
import { ANCHORS, FRIDGE, SINK, BOARD, DISH, counterOf, counterY } from '../core/config.js';
import { FOODS } from '../data/foods.js';
import { t } from '../ui/i18n.js';
import { createBoard } from './board.js';
import { createDish } from './dish.js';
// Toda a entrada do jogo. Cada dedo agarra uma coisa; cada coisa é um gesto {move, tick, end}.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const V = () => new THREE.Vector3();
const HOVER = 0.85;            // a coisa segurada flutua acima do ponto do dedo, para o dedo não cobrir
export function createGestures(app, canvas) {
  const { camera } = app.ctx, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ptrs = new Map(), a = V(), b = V(), c = V(), local = V(), hits = [];
  const G = { enabled: false, get busy() { return ptrs.size > 0; }, scrubbing: 0, scraping: 0, extinguishing: 0, pouring: null };
  let W = 1, H = 1, rect = { left: 0, top: 0 }, scrollV = 0, lastTap = 0;

  const aim = (x, y) => { ndc.set(x / W * 2 - 1, 1 - y / H * 2); ray.setFromCamera(ndc, camera); };
  const onPlane = (p, y, out) => { aim(p.x, p.y); plane.normal.set(0, 1, 0); plane.constant = -y; if (!ray.ray.intersectPlane(plane, out)) ray.ray.at(12, out).setY(y); return out; };
  const shelfY = p => { aim(p.x, p.y); plane.normal.set(0, 0, 1); plane.constant = -FRIDGE.z; return ray.ray.intersectPlane(plane, a) ? clamp(a.y, -20, 20) : null; };
  const tag = o => { while (o) { if (o.userData?.interact) return o; o = o.parent; } return null; };
  const at = v => app.view === v;
  const panHere = () => app.motion.where === app.view && !app.motion.travelling;
  const panY = () => app.motion.pos.y;
  const inPan = (v, slack = 0) => { const p = app.motion.pos; return Math.hypot(v.x - p.x, v.z - p.z) < app.pan.radius + slack; };

  // ---- objetos móveis: voltam sozinhos ao lugar ----
  const movers = {}, box = new THREE.Box3();
  for (const k of ['oil', 'water', 'lid', 'sponge', 'soap', 'spatula', 'ext', 'spoon']) {
    const o = app.kitchen.objects[k]; if (!o) continue;
    const home = (o.userData.home || o.position).clone();
    o.updateWorldMatrix(true, true);
    let top = -1e9; o.traverseVisible(q => { if (q.isMesh && !q.userData.interact) top = Math.max(top, box.setFromObject(q, true).max.y); });
    const h = clamp(top - o.getWorldPosition(a).y || 1, 0.3, 2.2);
    movers[k] = { o, home, h, r: { oil: 0.42, water: 0.38, soap: 0.38, sponge: 0.55, lid: 0, spatula: 0, ext: 0.4, spoon: 0 }[k], held: false, tilt: 0, pouring: false, rot: o.rotation.clone() };
  }
  // Altura livre: quão alto o fundo de algo com raio r precisa passar em (x,z) para não atravessar nada.
  const soft = (d, m) => clamp(1 - d / m, 0, 1);
  app.clear = (x, z, r, skip) => {
    let y = 0;
    for (const k in movers) { const m = movers[k]; if (k === skip || m.held || !m.r) continue; const p = m.o.position; y = Math.max(y, (p.y + m.h + 0.08) * Math.min(1, soft(Math.hypot(x - p.x, z - p.z) - m.r - r, 0.45) * 1.6)); }
    if (skip !== 'pan') { const p = app.motion.pos; y = Math.max(y, (p.y + app.pan.wallHeight + 0.08) * Math.min(1, soft(Math.hypot(x - p.x, z - p.z) - app.pan.radius - r - 0.1, 0.45) * 1.6)); }
    for (const i of app.food.items) { // comida nas bancadas: passa por cima
      if (i === skip || i.held || !i.body.still) continue; const q = i.body.p; if (counterOf(q.x, q.z)) y = Math.max(y, (q.y + Math.min(i.body.rad, i.model.ext[1] * 1.3) + 0.06) * Math.min(1, soft(Math.hypot(x - q.x, z - q.z) - i.body.rad - r, 0.3) * 1.8));
    }
    return Math.max(y, counterY(x, z));
  };
  // parede do fundo e a tampa encostada nela
  const wallZ = (x, r) => (!movers.lid?.held && !app.state.lidOn && Math.abs(x - ANCHORS.lid.x) < 0.95 + r ? -2.3 : -3.3) + r;
  const place = (m, x, y, z, k, dt) => { a.set(x, y, z); if (m.o.parent) m.o.parent.worldToLocal(a); m.o.position.lerp(a, damp(k, dt)); };

  // ---- navegação: arrastar o cenário vira a cabeça ----
  const swipeBy = p => {
    const dx = p.x - p.sx, dy = p.y - p.sy, fast = Math.abs(p.vx) > W * 0.9;
    if (Math.abs(dx) < W * (fast ? 0.07 : 0.16) || Math.abs(dx) < Math.abs(dy) * 1.3) return false;
    p.sx = p.x; p.sy = p.y; return app.look(dx < 0 ? 1 : -1), true;
  };
  // um deslize curto anda uma área; continuar arrastando, ou um peteleco rápido, anda duas
  const look = tap => p => { let n = 0, dir = 0, x0 = 0; return { type: 'look',
    move() { if (p.tap) return; if (!n) { const s = p.sx; if (swipeBy(p)) { n = 1; dir = p.x < s ? 1 : -1; x0 = p.x; } } else if (n < 4 && (x0 - p.x) * dir > W * 0.45) { n++; x0 = p.x; app.look(dir); } },
    end(cancel) { if (cancel) return; if (p.tap) tap?.(); else if (n === 1 && -p.vx * dir > W * 2.6) app.look(dir); } }; };

  // ---- frigideira ----
  const handle = p => {
    const M = app.motion; M.held = true;
    const s = onPlane(p, 0.9, V()).x, x0 = M.cur.x, l0 = M.cur.lift, home = M.where, unit = Math.min(H, 900);
    let peak = 0, peakVx = 0, cool = 0, edge = 0, ended = false;
    const fling = () => { const w = Math.pow(clamp((peak - 0.85) / 2.5, 0, 1), 0.85); app.toss(Math.max(0.2, w), clamp(peakVx / peak * 0.5, -0.45, 0.45)); peak = 0; cool = 0.28; };
    // da boca do fogão a pia fica à esquerda; da pia o fogão fica à direita
    const toward = () => (home === 'stove' ? p.sx - p.x : p.x - p.sx) / W;
    const leave = () => { ended = true; M.held = false; app.carryPan(home === 'stove' ? 'sink' : 'stove'); };
    return {
      type: 'handle',
      move() {
        if (ended) return;
        const dx = onPlane(p, 0.9, a).x - s, up = (p.sy - p.y) / unit;
        const lift = up > 0.015 ? l0 + Math.pow(up - 0.015, 0.85) * 4.6 : l0;
        M.set(x0 + dx, Math.max(lift, Math.abs(dx) > 0.45 ? 0.25 : 0), up > 0 ? -0.22 * lift : -up * 1.6, up < 0 ? -up * 2.4 : 0);
      },
      tick(dt) {
        if (ended) return;
        cool -= dt; const v = -p.vy / unit;
        if (cool <= 0) { if (v > peak) { peak = v; peakVx = p.vx / unit; } if (peak > 1 && v < peak * 0.62) fling(); else if (v < 0.3) peak = 0; }
        edge = toward() > 0.16 && (home === 'stove' ? p.x < W * 0.1 : p.x > W * 0.9) ? edge + dt : 0;
        if (edge > 0.1) leave();
      },
      end(cancel) {
        if (ended) return; M.held = false;
        if (!cancel && peak > 1 && cool <= 0) fling();
        else if (!cancel && toward() > 0.24 && (home === 'stove' ? p.x < W * 0.24 : p.x > W * 0.76) && Math.abs(p.x - p.sx) > Math.abs(p.y - p.sy) * 1.2) { leave(); return; }
        M.settle(); if (!cancel && p.tap) doubleTap();
      }
    };
  };
  // no corpo da frigideira: puxar para cima ou para baixo pega a frigideira, deslizar de lado vira a cabeça
  const panBody = p => {
    let g = null;
    return {
      get type() { return g ? g.type : 'pan'; },
      move() {
        if (!g && !p.tap) g = Math.abs(p.x - p.sx) > Math.abs(p.y - p.sy) * 1.2 || taken('handle') ? look()(p) : handle(p);
        g?.move?.();
      },
      tick(dt) { g?.tick?.(dt); },
      end(cancel) { if (g) g.end?.(cancel); else if (!cancel && p.tap) doubleTap(); }
    };
  };
  const doubleTap = () => { const n = performance.now(); if (n - lastTap < 330 && at('stove')) { app.toss(0.32, 0); lastTap = 0; } else lastTap = n; };

  const knob = p => {
    let level = app.state.flame, rot = null, px = p.x, py = p.y;
    app.kitchen.objects.knob.getWorldPosition(a).project(camera);
    const cx = (a.x + 1) / 2 * W, cy = (1 - a.y) / 2 * H;
    return {
      type: 'knob',
      move() {
        if (p.tap) return;
        const dx = p.x - px, dy = p.y - py; px = p.x; py = p.y;
        if (rot === null) { const rx = p.sx - cx, ry = p.sy - cy, r0 = Math.hypot(rx, ry); rot = r0 > 24 && Math.abs(rx * (p.y - p.sy) - ry * (p.x - p.sx)) / r0 > 0.8 * Math.hypot(p.x - p.sx, p.y - p.sy); }
        if (rot) { const qx = p.x - cx, qy = p.y - cy, r = Math.max(28, Math.hypot(qx, qy)); level += (qx * dy - qy * dx) / r / r / 4.4; }
        else level += (dx - dy) / (0.34 * Math.min(W, H));
        level = clamp(level, 0, 1); app.setFlame(level < 0.04 ? 0 : level); app.showHeat();
      },
      end(cancel) { if (!cancel && p.tap) { app.setFlame(app.state.flame > 0.03 ? 0 : app.state.lastFlame || 0.6); app.showHeat(); } }
    };
  };

  // ---- líquidos ----
  const bottle = kind => p => {
    const m = movers[kind]; m.held = true; app.play('pickup', { gain: 0.5 });
    const stop = () => { if (m.pouring) { m.pouring = false; app.stopPour(kind); } };
    return {
      type: kind,
      tick(dt) {
        if (p.tap) return;
        onPlane(p, panHere() ? panY() : 0.6, b);
        const over = panHere() && inPan(b, 0.15) && !(app.state.lidOn && kind !== 'soap');
        m.tilt += ((over ? (kind === 'soap' ? 2.5 : 2.05) : 0) - m.tilt) * damp(over ? 9 : 14, dt);
        // o bico fica sempre logo acima do dedo, qualquer que seja a inclinação
        const s = Math.sin(m.tilt), k = Math.cos(m.tilt), up = Math.max(0, m.h * k);
        // o ponto mais baixo do frasco passa acima da borda da frigideira e dos outros utensílios
        const free = Math.max(app.clear(b.x + m.h * s, b.z, m.r, kind), app.clear(b.x, b.z, 0.1, kind)), y = Math.max(panY() + 1, free + 0.1 + up + m.r * s);
        b.z = Math.max(b.z, wallZ(b.x + m.h * s, m.r)); place(m, b.x + m.h * s, y - m.h * k, b.z, 26, dt); m.o.rotation.set(m.rot.x, m.rot.y, m.rot.z + m.tilt);
        if (over && m.tilt > 1.35) {
          m.o.updateWorldMatrix(true, false); a.set(0, m.h * 0.98, 0).applyMatrix4(m.o.matrixWorld);
          c.set(b.x, panY() + 0.03, b.z); m.pouring = true; G.pouring = kind; app.pour(kind, a, c, dt);
        } else stop();
      },
      end() { m.held = false; stop(); if (p.tap && kind === 'soap' && app.motion.where !== 'sink') app.carryPan('sink'); }
    };
  };
  const lid = p => {
    const m = movers.lid, was = app.state.lidOn; let over = false;
    m.held = true; seat.on = false; seat.ang = 0; app.setLid(false); app.play('pickup', { gain: 0.5 });
    return {
      type: 'lid',
      tick(dt) {
        if (p.tap) return;
        lidFit(); onPlane(p, 0.6, b); over = panHere() && inPan(b, 0.35); m.o.quaternion.slerp(tq.identity(), damp(14, dt));
        if (over) { b.x += (app.motion.pos.x - b.x) * 0.6; b.z += (app.motion.pos.z - b.z) * 0.6; }
        place(m, b.x, Math.max(panY() + 0.95 + app.lidRaise(), app.clear(b.x, b.z, 1.5, 'lid') + 0.1), Math.max(b.z, -1.9), 22, dt);
      },
      end(cancel) { m.held = false; if (cancel ? was : p.tap ? !was : over) app.setLid(true); }
    };
  };

  // ---- tampa apoiada: comida alta inclina a tampa, com um lado ainda na borda da frigideira ----
  const seat = { ang: 0, dx: -1, dz: 0, on: false, need: 0 }, im = new THREE.Matrix4(), tq = new THREE.Quaternion();
  app.lidRaise = () => seat.need;
  const lidFit = () => {
    const P = app.pan; im.copy(P.group.matrixWorld).invert(); let need = 0, bx = 0, bz = 0; const pts = lidFit.p; let n = 0;
    for (const it of app.food.items) { const B = it.body; if (it.held || app.meta(it).plated) continue;
      for (let i = 0; i < B.n; i++) { a.set(B.p.x + B.wr[i * 3], B.p.y + B.wr[i * 3 + 1], B.p.z + B.wr[i * 3 + 2]).applyMatrix4(im); const r = Math.hypot(a.x, a.z), C = P.contour(Math.atan2(a.x, a.z)); if (r > C + 0.5 || a.y > 3) continue;
        const h = a.y + B.loc[i * 4 + 3] * B.scale - P.rimY - app.kitchen.lidDome(Math.min(1, r / C)) + 0.02; if (h > 0) { if (n < 600) { pts[n++] = a.x; pts[n++] = a.z; pts[n++] = h; } if (h > need) { need = h; bx = a.x; bz = a.z; } } } }
    seat.need = need; if (!n) return 0;
    if (seat.ang < 0.02) { const r = Math.hypot(bx, bz); if (r > 0.15) { seat.dx = bx / r; seat.dz = bz / r; } else { seat.dx = -0.96; seat.dz = -0.28; } }
    const e = app.kitchen.lidExt(-seat.dx, -seat.dz); let w = 0; for (let i = 0; i < n; i += 3) w = Math.max(w, Math.atan2(pts[i + 2], Math.max(0.2, pts[i] * seat.dx + pts[i + 1] * seat.dz + e))); return Math.min(0.62, w);
  };
  lidFit.p = new Float32Array(603);
  const lidSeat = (m, dt) => {
    const want = lidFit(); seat.ang += (want - seat.ang) * damp(want > seat.ang ? 45 : 11, dt);
    const g = app.pan.group, e = app.kitchen.lidExt(-seat.dx, -seat.dz), s = Math.sin(seat.ang), k = 1 - Math.cos(seat.ang);
    local.set(-seat.dx * e * k, app.pan.rimY + e * s, -seat.dz * e * k); g.localToWorld(local); const x = local.x, y = local.y, z = local.z, off = Math.hypot(m.o.position.x - x, m.o.position.y - y, m.o.position.z - z), flat = Math.hypot(m.o.position.x - x, m.o.position.z - z);
    if (off < 0.05) seat.on = true;                               // assentou: anda junto, sem atraso
    if (seat.on) place(m, x, y, z, 1e4, dt); else place(m, x, y + Math.min(0.5, flat * 2), z, 26, dt);
    tq.setFromAxisAngle(c.set(-seat.dz, 0, seat.dx), seat.ang); m.o.quaternion.copy(g.quaternion).multiply(tq);
  };

  // ---- extintor: arraste até o fogo, ou só toque que ele vai sozinho ----
  const EXT_UP = 1.45, EXT_MID = 0.75, nz = V(), aim2 = V(), lean = V(); let autoExt = 0;
  // leva o extintor até (x,z), vira o bico para a frigideira e solta o pó
  const useExt = (x, z, spraying, dt) => {
    const m = movers.ext, P = app.motion.pos;
    x = clamp(x, -1.75, 1.9);                                   // não sai pela lateral da tela do celular
    // o bico (-x local) encara a frigideira e o cilindro tomba para ela, girando pelo meio do corpo
    const o = m.o, yaw = Math.atan2(P.z - o.position.z, o.position.x - P.x); m.tilt += ((spraying ? 0.72 : 0.12) - m.tilt) * damp(11, dt); o.rotation.set(0, yaw, m.tilt);
    lean.set(0, EXT_MID, 0).applyQuaternion(o.quaternion);
    place(m, x - lean.x, Math.max(panY() + EXT_UP, app.clear(x, z, 0.45, 'ext') + 0.9) - lean.y, Math.max(z, wallZ(x, 0.45)) - lean.z, 16, dt);
    if (!spraying) return;
    m.o.updateWorldMatrix(true, false); nz.copy(m.o.userData.nozzle).applyMatrix4(m.o.matrixWorld); aim2.set(P.x, P.y + 0.15, P.z); app.extinguish(nz, aim2, dt); G.extinguishing = 1;
  };
  const extinguisher = p => {
    const m = movers.ext; m.held = true; autoExt = 0; app.play('pickup', { gain: 0.6 });
    return {
      type: 'ext',
      tick(dt) {
        if (p.tap || !panHere()) return;
        onPlane(p, panY() + 0.4, b); const P = app.motion.pos, burning = app.chem.fire > 0.02, near = inPan(b, 1.5);
        // o extintor fica sempre ao lado da boca, nunca dentro do fogo
        let dx = b.x - P.x, dz = b.z - P.z; const d = Math.hypot(dx, dz), min = app.pan.radius + 0.45; if (d < min) { if (d < 0.05) { dx = 1; dz = 0; } else { dx /= d; dz /= d; } b.x = P.x + dx * min; b.z = P.z + dz * min; }
        useExt(b.x, b.z, near || burning && d < app.pan.radius + 2.6, dt);
      },
      end(cancel) { m.held = false; if (cancel || !p.tap) return; if (app.chem.fire > 0.02 && panHere()) { autoExt = 4; m.held = true; } else app.ui.toast({ title: t('t_ext'), time: 2.2 }); }
    };
  };

  // ---- colher de pau: mexe o que está na frigideira ----
  const sdir = V(), UPY = new THREE.Vector3(0, 1, 0), sq = new THREE.Quaternion(), tip = V();
  const spoon = p => {
    const m = movers.spoon; let px = null, pz = 0, knockT = 0; m.held = true; app.play('pickup', { gain: 0.5 });
    return {
      type: 'spoon',
      tick(dt) {
        if (p.tap || !panHere()) return; knockT -= dt;
        onPlane(p, panY() + 0.12, b); const over = inPan(b, 0.15) && !app.state.lidOn;
        if (!over) { px = null; m.o.quaternion.slerp(sq.setFromAxisAngle(sdir.set(1, 0, 0), 0.9), damp(12, dt)); place(m, b.x, app.clear(b.x, b.z, 0.3, 'spoon') + 0.35, b.z, 26, dt); return; }
        local.copy(b); app.pan.group.worldToLocal(local); const q = app.pan.clampInside(local.x, local.z, 0.24), qx = q.x, qz = q.z;
        // cabo sempre para o lado de quem joga, apoiando acima da borda
        let front = 0.3; while (front < 3 && app.pan.contains(qx, qz + front)) front += 0.08;
        const th = clamp(Math.atan2(app.pan.wallHeight + 0.3, front), 0.55, 1.2); sdir.set(-0.22, Math.sin(th), Math.cos(th)).normalize();
        m.o.quaternion.slerp(sq.setFromUnitVectors(UPY, sdir), damp(16, dt));
        a.set(qx, app.pan.floorAt(qx, qz) + 0.05, qz); app.pan.group.localToWorld(a); tip.copy(a); place(m, tip.x, tip.y, tip.z, 30, dt);
        if (px !== null) {
          const vx = clamp((tip.x - px) / Math.max(dt, 1e-3), -3.5, 3.5), vz = clamp((tip.z - pz) / Math.max(dt, 1e-3), -3.5, 3.5), sp = Math.hypot(vx, vz);
          if (sp > 0.4 && app.food.stir(tip, vx, vz, dt)) { if (knockT <= 0) { knockT = 0.2; app.play('tick', { gain: 0.35, rate: 0.55 }); if (app.chem.temp > 130) app.play('sizzle', { gain: 0.25 }); app.buzz(6); } }
        }
        px = tip.x; pz = tip.z;
      },
      end() { m.held = false; if (p.tap) app.ui.toast({ title: t('t_spoon'), time: 2.2 }); }
    };
  };

  // ---- comida ----
  const dragFood = item => p => {
    const m = app.meta(item), P = ANCHORS.plate; let onPlate = false, label = '', moved = false, edgeT = 0, armed = p.x > W * 0.13 && p.x < W * 0.87;
    m.trash = false;
    const target = () => onPlane(p, panHere() ? panY() : 0.5, b);
    return {
      type: 'food', item,
      tick(dt) {
        if (p.tap || !app.food.items.includes(item)) return;
        if (!moved) { moved = m.held = true; app.food.grab(item); app.play('pickup', { gain: 0.4 }); }
        // segurar a comida na beira da tela leva junto para a área vizinha
        const ex = p.x / W; if (ex > 0.13 && ex < 0.87) armed = true; edgeT = armed && (ex < 0.075 || ex > 0.925) ? edgeT + dt : 0; if (edgeT > 0.17) { edgeT = 0; armed = false; app.travel(ex < 0.5 ? -1 : 1); }
        target(); onPlate = at('stove') && Math.hypot(b.x - P.x, b.z - P.z) < 1.3;
        c.set(b.x, 0, b.z); if (onPlate) { c.x += (P.x - c.x) * 0.6; c.z += (P.z - c.z) * 0.6; }
        const r = item.def.size * 0.8; c.z = Math.max(c.z, wallZ(c.x, r)); const near = counterOf(c.x, c.z) && !at('stove'); c.y = Math.max((inPan(b) ? panY() : 0.4) + (near ? 0.35 : HOVER), app.clear(c.x, c.z, Math.min(r, item.body.rad), item) + Math.min(item.body.rad, r) + (near ? 0.08 : 0));
        app.food.dragTo(item, c);
        const s = onPlate ? app.verdict(item) : ''; if (s !== label) { label = s; app.ui.gauge(s ? t(s) : '', c, s === 'done' || s === 'perfect' ? 'good' : 'bad'); }
      },
      end(cancel) {
        m.held = false; if (label) app.ui.gauge('');
        if (!app.food.items.includes(item)) return;
        if (!moved) { if (!cancel) doubleTap(); return; }
        if (onPlate && !cancel) { app.plate(item); return; }
        target(); const min = Math.min(W, H), sp = Math.hypot(p.vx, p.vy) / min;
        // da tábua: por cima da cuba, ou um peteleco para a esquerda, vai para a pia; no resto da bancada pousa na madeira
        const q = item.body.p; if (!cancel && (at('board') || at('sink')) && (b.x < SINK.x + SINK.halfW + 0.35 || at('board') && p.vx < -W * 1.5)) {
          if (Math.abs(q.x - SINK.x) < SINK.halfW - 0.3 && Math.abs(q.z - SINK.z) < SINK.halfD - 0.3) c.set(0, -0.5, 0); else { const T = 0.55; c.set((SINK.x + 0.9 - q.x) / T, (SINK.y + 0.3 - q.y) / T + 0.5 * 32 * T, (clamp(q.z, -0.8, 1) - q.z) / T); }
          m.trash = true; app.food.release(item, c); app.play('whoosh', { gain: 0.5 }); app.tutorial.learn('scrap'); return;
        }
        const zone = at('board') || at('plate') ? app.view : counterOf(b.x, b.z);
        if (zone && !inPan(b, 0.1) && (at('board') || at('plate') || sp < 2.4)) { settleOn(item, zone); app.food.release(item, c.set(0, -0.4, 0)); return; }
        if (cancel || (sp < 2.4 && inPan(b, 0.1))) { app.food.release(item, c.set(0, -0.4, 0)); return; }
        // arremessado: velocidade do dedo convertida para o plano da bancada
        const s = 5.5 / min; m.trash = sp > 0.8;
        app.food.release(item, c.set(clamp(p.vx * s, -11, 11), sp > 0.8 ? clamp(2 + sp * 1.4, 2, 6) : 0, clamp(p.vy * s, -11, 11)));
        if (m.trash) app.play('whoosh', { gain: 0.6 });
      }
    };
  };

  // mantém a peça inteira dentro da tábua ou do prato ao soltar
  function settleOn(item, zone) {
    const q = item.body.p, B = item.body; let x0 = 0, x1 = 0, z0 = 0, z1 = 0, R = 0; for (let i = 0; i < B.n; i++) { const x = B.wr[i * 3], z = B.wr[i * 3 + 2], r = B.loc[i * 4 + 3] * B.scale; x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); R = Math.max(R, Math.hypot(x, z) + r); }
    if (zone === 'board') { const f = (v, o, h, a, d) => { const lo = o - h - a, hi = o + h - d; return lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi); }; q.x = f(q.x, BOARD.x, BOARD.halfW - 0.04, x0, x1); q.z = f(q.z, BOARD.z, BOARD.halfD - 0.04, z0, z1); }
    else { const dx = q.x - DISH.x, dz = q.z - DISH.z, d = Math.hypot(dx, dz) || 1, mx = Math.max(0, 1.08 - R); if (d > mx) { q.x = DISH.x + dx / d * mx; q.z = DISH.z + dz / d * mx; } }
    q.y = Math.max(q.y, app.clear(q.x, q.z, R * 0.7, item) + item.model.low); B.sync();
  }
  const board = G.board = createBoard(app, { aim, ray }), dish = G.dish = createDish(app);

  // ---- geladeira: vertical rola, horizontal volta, toque escolhe ----
  const pantry = obj => p => {
    const def = FOODS.find(f => f.id === obj?.userData.foodId); let mode = '', last = null, hold = 0, filled = 0; scrollV = 0; const mini = def && app.bowl.small(def.id) && !obj.userData.locked && app.isUnlocked(def);
    if (obj) obj.getWorldPosition(c); const from = c.clone();
    return {
      type: 'pantry',
      move() {
        if (p.tap || filled || mode === 'gone') return;
        const dx = Math.abs(p.x - p.sx), dy = Math.abs(p.y - p.sy);
        if (!mode && dy >= dx) mode = 'scroll';
        if (mode === 'scroll') { const y = shelfY(p); if (y !== null) { if (last !== null) { const d = clamp(y - last, -1, 1); app.kitchen.scrollPantry(d); G.scrolled += Math.abs(d); } last = y; } }
        else if (swipeBy(p)) mode = 'gone';
      },
      // segurar um item pequeno vai enchendo a tigela
      tick(dt) { if (!mini || !p.tap || mode) return; hold += dt; if (hold < (filled ? 0.32 : 0.4)) return; hold = 0; if (app.bowl.add(def.id, from)) filled++; else { filled++; mode = 'gone'; } },
      end(cancel) {
        if (cancel || filled) return;
        if (mode === 'scroll') { const y0 = shelfY(p); aim(p.x, p.y + 10); const y1 = shelfY({ x: p.x, y: p.y + 10 }); if (y0 !== null && y1 !== null) scrollV = clamp(-p.vy * (y0 - y1) / 10, -14, 14); return; }
        if (!p.tap || !def) return;
        if (obj.userData.locked || !app.isUnlocked(def)) app.lockedHint(def); else if (mini && app.bowl.count) app.bowl.add(def.id, from); else { app.pick(def, from); if (app.bowl.count && !at('fridge')) app.bowl.pour(); }
      }
    };
  };
  // tigela: tocar (ou puxar na direção do fogão) despeja, segurar devolve um a um
  const bowl = p => { let hold = 0, n = 0, done = false; return { type: 'bowl',
    move() { if (p.tap || n || done) return; if (p.x - p.sx > W * 0.1 && app.bowl.count) { done = true; app.bowl.pour(); } else if (swipeBy(p)) done = true; },
    tick(dt) { if (!p.tap || done || !app.bowl.count) return; hold += dt; if (hold > (n ? 0.26 : 0.45)) { hold = 0; n++; app.bowl.undo(); } },
    end(cancel) { if (cancel || n || done || !p.tap) return; if (!app.bowl.count) app.ui.toast({ title: t('t_bowl'), time: 2.2 }); else app.bowl.pour(); } }; };
  G.scrolled = 0;

  // ---- lavar ----
  const scrub = p => {
    const m = movers.sponge; let px = null, pz = 0;
    return {
      type: 'scrub',
      tick(dt) {
        if (app.motion.where !== 'sink') return;
        if (m) m.held = true;
        onPlane(p, panY() + 0.04, b); const over = inPan(b, 0.1);
        if (m) {
          // dentro da frigideira a esponja encosta no fundo sem entrar na parede; fora, passa por cima da borda
          local.copy(b); app.pan.group.worldToLocal(local);
          const q = app.pan.clampInside(local.x, local.z, 0.4), qx = q.x, qz = q.z, near = Math.hypot(m.o.position.x - app.motion.pos.x, m.o.position.z - app.motion.pos.z) < app.pan.radius - 0.35;
          if (over) { a.set(qx, app.pan.floorAt(qx, qz) + (near ? 0.2 : app.pan.wallHeight + 0.35), qz); app.pan.group.localToWorld(a); } else a.set(b.x, app.clear(b.x, b.z, 0.5, 'sponge') + 0.35, b.z);
          const X = a.x, Y = a.y, Z = a.z; place(m, X, Y, Z, 30, dt); m.o.rotation.z = m.rot.z;
        }
        if (!over || app.motion.travelling) { px = null; return; }
        local.copy(b); app.pan.group.worldToLocal(local);
        if (px !== null) {
          const dx = local.x - px, dz = local.z - pz, d = Math.hypot(dx, dz), sp = d / Math.max(dt, 1e-3);
          if (d > 0.004) { G.scrubbing = Math.min(1, G.scrubbing + 0.25 + sp * 0.03); app.onScrub(app.wash.scrub(local.x, local.z, sp, app.pan.radius), b); }   // o módulo interpola o traço
        }
        px = local.x; pz = local.z;
      },
      end() { if (m) m.held = false; if (p.tap && app.motion.where !== 'sink') app.carryPan('sink'); }
    };
  };

  // ---- espátula: raspa a crosta em lascas ----
  const scrape = p => {
    const m = movers.spatula; let px = null, pz = 0, tilt = 0.4;
    return {
      type: 'spatula',
      tick(dt) {
        if (p.tap || app.motion.where !== 'sink') return; m.held = true;
        onPlane(p, panY() + 0.04, b); const over = !app.motion.travelling && inPan(b, 0.1);
        if (over) {
          local.copy(b); app.pan.group.worldToLocal(local); const q = app.pan.clampInside(local.x, local.z, 0.36), qx = q.x, qz = q.z;
          // o cabo sai por cima da borda da frente: quanto mais perto dela, mais em pé fica a espátula
          let front = 0.3; while (front < 3 && app.pan.contains(qx, qz + front)) front += 0.08;
          const want = clamp(Math.atan2(app.pan.wallHeight + 0.16, front - 0.12), 0.34, 1.25); tilt += (want - tilt) * damp(14, dt); m.o.userData.tilt = tilt;
          const near = Math.hypot(m.o.position.x - app.motion.pos.x, m.o.position.z - app.motion.pos.z) < app.pan.radius - 0.25;
          a.set(qx, app.pan.floorAt(qx, qz) + (near ? 0.012 : app.pan.wallHeight + 0.35), qz); app.pan.group.localToWorld(a); const X = a.x, Y = a.y, Z = a.z; place(m, X, Y, Z, 30, dt);
          if (px !== null && near) { const dx = qx - px, dz = qz - pz, d = Math.hypot(dx, dz), sp = d / Math.max(dt, 1e-3); if (d > 0.004) { G.scraping = Math.min(1, G.scraping + 0.3 + sp * 0.03); app.onScrape(app.wash.scrape(qx, qz, sp, app.pan.radius), m.o.position); } }
          px = qx; pz = qz;
        } else { px = null; m.o.userData.tilt = tilt += (0.5 - tilt) * damp(8, dt); place(m, b.x, app.clear(b.x, b.z, 0.35, 'spatula') + 0.5, Math.max(b.z, -3.1), 26, dt); }
      },
      end() { m.held = false; if (p.tap && app.motion.where !== 'sink') app.carryPan('sink'); }
    };
  };

  // ---- o que está embaixo do dedo ----
  function probe(x, y) {
    aim(x, y); hits.length = 0;
    ray.intersectObjects(app.kitchen.pickables, true, hits);
    if (panHere()) ray.intersectObject(app.pan.handle, true, hits);
    let near = null, o = null;
    for (const h of hits) { if (near && h.distance >= near.distance) continue; const g = tag(h.object); if (g) { near = h; o = g; } }
    let food = at('fridge') ? null : app.food.pick(ray); if (food && (at('board') || at('plate')) && counterOf(food.body.p.x, food.body.p.z) !== app.view && !food.fell) food = null;
    if (food && !app.meta(food).plated && !app.meta(food).flying && !(app.state.lidOn && food.inPan)) {
      const d = food.object3D.getWorldPosition(a).distanceTo(ray.ray.origin);
      if (!near || d - food.def.size < near.distance || o.userData.interact === 'plate') return { food };
    }
    if (near) return { kind: o.userData.interact, obj: o };
    if (!panHere()) return null;
    hits.length = 0; ray.intersectObject(app.pan.group, true, hits);
    return hits.length ? { kind: 'pan' } : null;
  }
  const RING = []; for (const r of [13, 26]) for (let i = 0; i < 8; i++) RING.push([Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r]);
  function find(x, y, fat) {
    let f = probe(x, y); if (f || !fat) return f;
    for (const [dx, dy] of RING) { const g = probe(x + dx, y + dy); if (g && g.kind !== 'pan' && g.kind !== 'handle') return g; f = f || (g?.kind === 'pan' ? g : null); }
    return f;
  }
  const taken = type => { for (const p of ptrs.values()) if (p.g?.type === type) return true; return false; };
  function start(p) {
    const f = find(p.sx, p.sy, p.touch);
    if (at('fridge') && f?.kind === 'bowl') return bowl;
    if (at('fridge')) return pantry(f?.kind === 'pantry' ? f.obj : null);
    if (at('board')) {
      if (board.busy) return null;
      if (board.active && (f?.food || f?.kind === 'board')) return board.gesture(f.food, dragFood, swipeBy);
      if (f?.food) return dragFood(f.food);
      return look({ knife: () => board.choose('knife'), cleaver: () => board.choose('cleaver'), paddle: () => app.pourBoard(), board: () => app.toFridge('board') }[f?.kind]);
    }
    if (at('plate')) return f?.food ? dragFood(f.food) : look({ bell: () => dish.serve(), cloche: () => dish.serve() }[f?.kind]);
    if (!f) return look(() => { if (at('sink') && app.motion.where !== 'sink') app.carryPan('sink'); });
    if (f.food) return dragFood(f.food);
    switch (f.kind) {
      case 'handle': return taken('handle') ? null : handle;
      case 'pan': return at('sink') ? scrub : panBody;
      case 'knob': return knob;
      case 'oil': case 'water': case 'soap': return movers[f.kind] && !movers[f.kind].held ? bottle(f.kind) : null;
      case 'lid': return movers.lid && !movers.lid.held ? lid : null;
      case 'sponge': return scrub;
      case 'spoon': return movers.spoon && !movers.spoon.held ? spoon : null;
      case 'ext': return movers.ext && !taken('ext') ? extinguisher : null;
      case 'spatula': return movers.spatula && !movers.spatula.held ? scrape : null;
      case 'grinder': return look(() => app.toggleGrinder());
      case 'faucet': return look(() => app.setFaucet(!app.state.faucet));
      case 'book': return look(() => app.openBook());
      case 'ticket': return look(() => app.ui.slip(app.orders.note()));
      case 'board': case 'knife': case 'cleaver': case 'paddle': return look(() => app.goto('board'));
      case 'dish': case 'bell': case 'cloche': return look(() => app.goto('plate'));
      default: return look();
    }
  }

  // ---- Pointer Events ----
  const measure = () => { rect = canvas.getBoundingClientRect(); W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; };
  const speed = (p, now) => {                         // velocidade na janela dos últimos 55 ms
    const n = p.hist[p.hi]; let old = null;
    for (const s of p.hist) if (s.t && now - s.t <= 55 && (!old || s.t < old.t)) old = s;
    const dt = old ? (n.t - old.t) / 1000 : 0;
    if (dt > 0.004) { p.vx = (n.x - old.x) / dt; p.vy = (n.y - old.y) / dt; } else if (now - n.t > 55) p.vx = p.vy = 0;
  };
  const push = (p, e) => { p.hi = (p.hi + 1) % p.hist.length; const s = p.hist[p.hi]; s.x = e.clientX - rect.left; s.y = e.clientY - rect.top; s.t = e.timeStamp; };
  const sample = (p, e) => {
    const list = e.getCoalescedEvents?.(); if (list?.length) for (const q of list) push(p, q); else push(p, e);
    const s = p.hist[p.hi]; p.x = s.x; p.y = s.y; speed(p, s.t);
    if (p.tap && Math.hypot(p.x - p.sx, p.y - p.sy) > (p.touch ? 9 : 5)) p.tap = false;
  };
  canvas.addEventListener('pointerdown', e => {
    if (!G.enabled || ptrs.size > 3 || (e.pointerType === 'mouse' && e.button)) return;
    e.preventDefault(); measure();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const p = { x, y, sx: x, sy: y, vx: 0, vy: 0, tap: true, touch: e.pointerType !== 'mouse', t0: performance.now(), hi: 0, hist: Array.from({ length: 24 }, () => ({ x, y, t: 0 })), g: null };
    p.hist[0].t = e.timeStamp;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ponteiro sintético */ }
    const mk = start(p); if (!mk) return;
    ptrs.set(e.pointerId, p); p.g = mk(p); canvas.style.cursor = 'grabbing'; app.ui.touch(x, y);
  });
  let hoverT = 0;
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (p) { sample(p, e); p.g.move?.(); return; }
    if (e.pointerType !== 'mouse' || !G.enabled || e.timeStamp - hoverT < 90) return;
    hoverT = e.timeStamp; measure(); const f = find(e.clientX - rect.left, e.clientY - rect.top, false);
    canvas.style.cursor = !f ? 'default' : ['book', 'ticket', 'faucet', 'pantry', 'grinder', 'knife', 'cleaver', 'paddle', 'bell', 'dish', 'bowl'].includes(f.kind) ? 'pointer' : 'grab';
  });
  const up = cancel => e => {
    const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId);
    if (!cancel) { if (Math.hypot(e.clientX - rect.left - p.x, e.clientY - rect.top - p.y) > 0.5) sample(p, e); else speed(p, e.timeStamp); }
    if (performance.now() - p.t0 > 700) p.tap = false;
    p.g.end?.(cancel); if (!ptrs.size) canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointerup', up(false)); canvas.addEventListener('pointercancel', up(true)); canvas.addEventListener('lostpointercapture', up(true));
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  for (const n of ['touchstart', 'touchmove', 'gesturestart']) document.addEventListener(n, e => { if (e.target === canvas) e.preventDefault(); }, { passive: false });
  const nudge = d => { if (at('fridge')) { scrollV = clamp(scrollV - d * 3.5, -10, 10); } else if (at('stove')) { app.setFlame(clamp(app.state.flame + d * 0.07, 0, 1)); app.showHeat(); } };
  canvas.addEventListener('wheel', e => { if (!G.enabled) return; e.preventDefault(); if (e.deltaY) nudge(-Math.sign(e.deltaY)); }, { passive: false });
  let charge = 0;
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { app.toggleBook(); return; }
    if (!G.enabled) return;
    if (e.code === 'Space') { e.preventDefault(); if (!charge) charge = performance.now(); }
    if (e.key === 'ArrowRight' && !e.repeat) app.look(1);
    if (e.key === 'ArrowLeft' && !e.repeat) app.look(-1);
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge(e.key === 'ArrowUp' ? 1 : -1); }
  });
  addEventListener('keyup', e => { if (e.code !== 'Space' || !charge) return; const w = clamp(0.35 + (performance.now() - charge) / 900, 0.35, 1); charge = 0; if (G.enabled && at('stove')) app.toss(w, 0); });

  G.cancelAll = () => { if (autoExt) { autoExt = 0; movers.ext.held = false; } board.cancel(); for (const [id, p] of [...ptrs]) { ptrs.delete(id); p.g.end?.(true); } };
  G.update = dt => {
    G.pouring = null; G.scrubbing = Math.max(0, G.scrubbing - dt * 3.5); G.scraping = Math.max(0, G.scraping - dt * 5);
    const now = performance.now(); board.update(dt); G.extinguishing = 0;
    if (autoExt > 0) {                                             // toque: voa até a boca e só volta com o fogo apagado
      autoExt -= dt; if (app.chem.fire <= 0.02) autoExt = Math.min(autoExt, 0.45);
      if (autoExt <= 0 || !panHere()) { autoExt = 0; movers.ext.held = false; } else useExt(app.motion.pos.x + app.pan.radius + 0.45, app.motion.pos.z + 0.55, true, dt);
    }
    for (const p of ptrs.values()) { if (now - p.hist[p.hi].t > 55) p.vx = p.vy = 0; p.g.tick?.(dt); }
    if (Math.abs(scrollV) > 0.02) { app.kitchen.scrollPantry(scrollV * dt); scrollV *= Math.exp(-3.5 * dt); }
    for (const k in movers) {
      const m = movers[k]; if (m.held) continue;
      m.tilt -= m.tilt * damp(10, dt);
      if (k === 'lid' && app.state.lidOn) lidSeat(m, dt);
      else { if (k === 'lid') seat.on = false; const d = Math.hypot(m.o.position.x - m.home.x, m.o.position.z - m.home.z); a.copy(m.home); if (k === 'spoon') a.z += Math.min(0.9, Math.abs(m.o.position.x - m.home.x) + Math.abs(m.o.position.y - m.home.y) * 0.5); else a.y += Math.min(1.8, d * 2.6);   // a colher volta pela frente, sem atravessar a prateleira
        m.o.position.lerp(a, damp(9, dt));   // volta por cima e só desce perto do lugar
        m.o.rotation.set(m.rot.x, m.rot.y, m.rot.z + m.tilt); }
    }
  };
  return G;
}
