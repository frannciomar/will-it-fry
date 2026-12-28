// Bancadas de trabalho: à esquerda a tábua de corte com faca e cutelo; à direita o prato de montagem, a sineta e a cloche.
import * as THREE from 'three';
import { BOARD, DISH } from '../core/config.js';
import { canvasTex, smooth } from './textures.js';
import { loft, lathe, worldUV, createBatch } from './geom.js';
const PI = Math.PI;

// Lâminas: ponta/fio em y = 0 olhando para baixo, comprimento em +X, cabo no fim. Espessura em Z com gume afinado.
function bladeGeo(outline, thick, bevelH) {
  const pos = [], uv = [], n = outline.length, x1 = Math.max(...outline.map(p => p[0])), y1 = Math.max(...outline.map(p => p[1]));
  const edgeY = x => { let y = 9; for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n], lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]); if (x < lo - 1e-6 || x > hi + 1e-6) continue; const k = hi - lo < 1e-6 ? 0 : (x - a[0]) / (b[0] - a[0]); y = Math.min(y, a[1] + (b[1] - a[1]) * k, hi - lo < 1e-6 ? Math.min(a[1], b[1]) : 9); } return y; };
  // faces planas subdivididas em faixas: a de baixo afina até o gume
  const rows = [0, bevelH * 0.45, bevelH, 1], cols = 40, P = (i, r, s) => { const x = x1 * i / cols, lo = edgeY(x); let hi = -9; for (let j = 0; j < n; j++) { const a = outline[j], b = outline[(j + 1) % n], l = Math.min(a[0], b[0]), h = Math.max(a[0], b[0]); if (x < l - 1e-6 || x > h + 1e-6) continue; hi = Math.max(hi, h - l < 1e-6 ? Math.max(a[1], b[1]) : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } const y = r === 3 ? hi : Math.min(hi, lo + rows[r]), t = r === 0 ? 0.0015 : r === 1 ? thick * 0.28 : thick * 0.5; return [x, y, s * t]; };
  const quad = (a, b, c, d) => { for (const v of [a, b, c, a, c, d]) { pos.push(...v); uv.push(v[0] / x1, v[1] / y1); } };
  for (let i = 0; i < cols; i++) { for (let r = 0; r < 3; r++) { quad(P(i, r, 1), P(i + 1, r, 1), P(i + 1, r + 1, 1), P(i, r + 1, 1)); quad(P(i + 1, r, -1), P(i, r, -1), P(i, r + 1, -1), P(i + 1, r + 1, -1)); } quad(P(i, 3, 1), P(i + 1, 3, 1), P(i + 1, 3, -1), P(i, 3, -1)); quad(P(i, 0, -1), P(i + 1, 0, -1), P(i + 1, 0, 1), P(i, 0, 1)); }
  for (const i of [0, cols]) for (let r = 0; r < 3; r++) i ? quad(P(i, r, 1), P(i, r, -1), P(i, r + 1, -1), P(i, r + 1, 1)) : quad(P(i, r, -1), P(i, r, 1), P(i, r + 1, 1), P(i, r + 1, -1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}

export function createPrep(ctx, { left, right, M, RB, Cyl, hitbox, blob, objects, low, Std }) {
  const mesh = (g, m, p, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  // ==================== TÁBUA ====================
  const B = BOARD, fw = B.halfW, fd = B.halfD, handleEnd = fd + 0.7, TW = low ? 384 : 768, TH = Math.round(TW * (fd + handleEnd) / (fw * 2));
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const top = canvasTex(TW, TH, (c, w, h) => { // ripas de bordo e nogueira, veios e canaleta
    const cols = ['#c98f55', '#d9a66b', '#b97c46', '#d2995c', '#8a5532', '#d6a167', '#c58a50', '#cf9558']; const n = cols.length, sw = w / n;
    for (let i = 0; i < n; i++) { c.fillStyle = cols[i]; c.fillRect(i * sw, 0, sw + 1, h); for (let k = 0; k < 90; k++) { const x = i * sw + rnd() * sw, a = rnd() * 0.13; c.strokeStyle = rnd() < 0.6 ? `rgba(70,34,12,${a})` : `rgba(255,220,170,${a})`; c.lineWidth = 0.6 + rnd() * 2.2 * w / 768; c.beginPath(); const ph = rnd() * 7, am = rnd() * 5; for (let y = 0; y <= h; y += h / 16) c.lineTo(Math.min((i + 1) * sw - 1, Math.max(i * sw + 1, x + Math.sin(y / h * 5 + ph) * am)), y); c.stroke(); } c.fillStyle = 'rgba(50,22,6,.45)'; c.fillRect(i * sw - 1, 0, 2, h); }
    const u = w / (fw * 2), g = 0.13 * u, gh = (fd * 2 - 0.26) * u; c.lineJoin = 'round'; for (const [o, col, l] of [[0, 'rgba(60,26,8,.75)', 0.055], [0.012, 'rgba(255,214,160,.35)', 0.018]]) { c.strokeStyle = col; c.lineWidth = l * u; c.beginPath(); c.roundRect(g + o * u, g + o * u, w - 2 * g, gh, 0.1 * u); c.stroke(); }
    for (let i = 0; i < 26; i++) scratch(c, w * (0.2 + rnd() * 0.6), h * (0.1 + rnd() * 0.5), rnd() * PI, (0.15 + rnd() * 0.5) * u, 0.25);
  });
  function scratch(c, x, y, a, l, k) { const dx = Math.cos(a) * l / 2, dy = Math.sin(a) * l / 2; c.lineCap = 'round'; c.lineWidth = 2.2; c.strokeStyle = `rgba(60,28,8,${0.5 * k})`; c.beginPath(); c.moveTo(x - dx, y - dy); c.lineTo(x + dx, y + dy); c.stroke(); c.lineWidth = 1; c.strokeStyle = `rgba(255,226,180,${0.6 * k})`; c.beginPath(); c.moveTo(x - dx + 1, y - dy + 1.4); c.lineTo(x + dx + 1, y + dy + 1.4); c.stroke(); }
  const board = new THREE.Group(); board.position.set(B.x, 0, B.z); left.add(board);
  { const s = new THREE.Shape(), r = 0.2, x = fw - 0.03, y0 = -fd + 0.03, y1 = fd - 0.03, hw = 0.27, he = handleEnd - 0.03; // (x, z)
    s.moveTo(-x + r, y0); s.lineTo(x - r, y0); s.quadraticCurveTo(x, y0, x, y0 + r); s.lineTo(x, y1 - r); s.quadraticCurveTo(x, y1, x - r, y1); s.lineTo(hw + 0.16, y1); s.quadraticCurveTo(hw, y1, hw, y1 + 0.16); s.lineTo(hw, he - 0.2); s.quadraticCurveTo(hw, he, hw - 0.2, he); s.lineTo(-hw + 0.2, he); s.quadraticCurveTo(-hw, he, -hw, he - 0.2); s.lineTo(-hw, y1 + 0.16); s.quadraticCurveTo(-hw, y1, -hw - 0.16, y1); s.lineTo(-x + r, y1); s.quadraticCurveTo(-x, y1, -x, y1 - r); s.lineTo(-x, y0 + r); s.quadraticCurveTo(-x, y0, -x + r, y0);
    const hole = new THREE.Path(); hole.absarc(0, he - 0.26, 0.095, 0, PI * 2, true); s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth: B.y - 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: low ? 2 : 3, curveSegments: 10 }); g.rotateX(PI / 2); g.translate(0, B.y - 0.03, 0);
    const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + fw) / (fw * 2), 1 - (p.getZ(i) + fd) / (fd + handleEnd)); mesh(g, Std({ map: top, roughness: 0.58, roughnessMap: M.wood.roughnessMap }), board); }
  blob(left, B.x, 0, B.z + 0.25, 3.0, 4.4); hitbox(board, 'board', fw * 2, 0.16, fd * 2, 0, 0.07, 0); hitbox(board, 'paddle', 0.9, 0.3, 0.85, 0, 0.12, fd + 0.38);

  // descanso das lâminas
  const T = createBatch(); T.add(worldUV(RB(2.4, 0.08, 1.45, 0.035), 0.25), M.dark, -4.1, 0.04, -1.5); for (const x of [-4.95, -4.25]) { T.add(RB(0.09, 0.055, 1.3, 0.02), M.cork, x, 0.105, -1.5); } T.build(left); blob(left, -4.1, 0, -1.5, 3.3, 2.1);
  const steel = Std({ color: '#c9ced2', metalness: 1, roughness: 0.2, roughnessMap: M.inox.roughnessMap, normalMap: M.inox.normalMap, normalScale: new THREE.Vector2(0.18, 0.18), side: THREE.DoubleSide });
  const mk = (kind, geo, build) => { const g = new THREE.Group(); g.userData.interact = kind; g.rotation.order = 'YXZ'; mesh(geo, steel, g); const b = createBatch(); build(b); b.build(g); left.add(g); objects[kind] = g; return g; };
  const N = (x0, x1, f, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, f(x)]; });
  // faca do chef: gume curvo que sobe até a ponta
  const knife = mk('knife', bladeGeo([...N(0, 1.35, x => 0.13 * Math.pow(1 - x / 1.35, 2.4), 22), ...N(1.35, 0, x => 0.13 + 0.15 * Math.pow(x / 1.35, 0.55), 22).slice(0, -1)], 0.022, 0.085), b => {
    b.add(RB(0.07, 0.2, 0.05, 0.02), M.steel, 1.36, 0.17, 0); b.add(loft([{ z: 1.38, y: 0.18, w: 0.034, h: 0.075, e: 3 }, { z: 1.6, y: 0.185, w: 0.05, h: 0.07, e: 3 }, { z: 1.95, y: 0.175, w: 0.05, h: 0.078, e: 3 }, { z: 2.2, y: 0.15, w: 0.055, h: 0.095, e: 3 }, { z: 2.27, y: 0.145, w: 0.03, h: 0.06, e: 3 }], 16, 5).rotateY(PI / 2), M.black); for (const x of [1.55, 1.78, 2.02]) b.add(Cyl(0.02, 0.02, 0.112, 10), M.brass, x, 0.18, 0, PI / 2); });
  // cutelo
  const cleaver = mk('cleaver', bladeGeo([[0, 0.03], ...N(0.06, 1.44, x => 0.03 * Math.pow(Math.abs(x - 0.75) / 0.75, 2.2), 12), [1.5, 0.03], [1.5, 0.74], [1.46, 0.78], [0.05, 0.78], [0, 0.72]], 0.05, 0.13), b => {
    b.add(RB(0.12, 0.26, 0.09, 0.03), M.steel, 1.53, 0.56, 0); b.add(loft([{ z: 1.55, y: 0.57, w: 0.05, h: 0.09, e: 3 }, { z: 1.75, y: 0.565, w: 0.065, h: 0.085, e: 3 }, { z: 2.1, y: 0.55, w: 0.065, h: 0.095, e: 3 }, { z: 2.32, y: 0.52, w: 0.07, h: 0.115, e: 3 }, { z: 2.38, y: 0.515, w: 0.04, h: 0.075, e: 3 }], 16, 5).rotateY(PI / 2), M.dark); for (const x of [1.72, 1.98, 2.22]) b.add(Cyl(0.024, 0.024, 0.142, 10), M.brass, x, 0.555, 0, PI / 2); b.add(new THREE.TorusGeometry(0.05, 0.012, 8, 20), M.steel, 0.16, 0.62, 0.0); });
  // em repouso: deitadas, gume para a frente
  const rest = { knife: { p: new THREE.Vector3(-5.18, 0.172, -0.9), e: new THREE.Euler(-PI / 2, 0, 0, 'YXZ') }, cleaver: { p: new THREE.Vector3(-5.2, 0.172, -1.24), e: new THREE.Euler(-PI / 2, 0, 0, 'YXZ') } };
  for (const k in rest) { const o = objects[k]; o.position.copy(rest[k].p); o.rotation.copy(rest[k].e); o.userData.rest = { p: rest[k].p, q: o.quaternion.clone() }; }
  hitbox(left, 'cleaver', 2.45, 0.2, 0.9, -4.05, 0.13, -1.72); hitbox(left, 'knife', 2.45, 0.2, 0.52, -4.05, 0.13, -1.0);

  // marca permanente do gume na madeira
  function mark(pts, k = 1) { const c = top.image.getContext('2d'), w = TW, h = TH; const X = x => (x - B.x + fw) / (fw * 2) * w, Y = z => (z - B.z + fd) / (fd + handleEnd) * h; for (const [col, l, o] of [[`rgba(60,28,8,${0.55 * k})`, 2.6, 0], [`rgba(255,226,180,${0.5 * k})`, 1, 1.5]]) { c.strokeStyle = col; c.lineWidth = l * w / 768; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => { const x = Math.min(w - 4, Math.max(4, X(p[0]))) + o, y = Math.min(h * 2 * fd / (fd + handleEnd) - 4, Math.max(4, Y(p[1]))) + o; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); } top.needsUpdate = true; }

  // ==================== MONTAGEM DO PRATO ====================
  const D = DISH, P = createBatch(); P.add(worldUV(RB(D.halfW * 2, D.y, D.halfD * 2, 0.06), 0.25), M.wood, D.x, D.y / 2, D.z); P.build(right); blob(right, D.x, 0, D.z, 3.4, 3.6);
  const plate = new THREE.Group(); plate.position.set(D.x, D.y, D.z); right.add(plate); objects.dish = plate; plate.userData.interact = 'dish';
  const b = createBatch(); b.add(lathe([[0, 0.02], [0.6, 0.02], [0.63, 0.002], [0.7, 0.002], [0.72, 0.03], [1.17, 0.165], [1.2, 0.195], [1.185, 0.21], [1.16, 0.205], [0.775, 0.108], [0.69, 0.075], [0, 0.072]], low ? 56 : 88), M.cream); const ringM = Std({ color: '#234a7d', roughness: 0.2, polygonOffset: true, polygonOffsetFactor: -1 }); b.add(lathe([[1.115, 0.1985], [1.06, 0.1845]], 88), ringM); b.add(lathe([[1.01, 0.1722], [0.985, 0.1655]], 88), M.brass.clone()); b.build(plate); hitbox(plate, 'dish', 2.44, 0.2, 2.6, 0, 0.0, 0);
  // sineta de balcão
  const bell = new THREE.Group(); bell.position.set(4.86, 0, 2.5); right.add(bell); objects.bell = bell; bell.userData.interact = 'bell';
  { const k = createBatch(); k.add(lathe([[0, 0.0], [0.4, 0.0], [0.42, 0.03], [0.4, 0.07], [0.34, 0.08], [0, 0.08]], 40), M.black); k.add(lathe([[0.36, 0.1], [0.375, 0.13], [0.35, 0.24], [0.26, 0.35], [0.13, 0.405], [0, 0.415]], 40), M.brass); k.build(bell); } const btn = mesh(lathe([[0, 0.0], [0.05, 0.0], [0.05, 0.09], [0.085, 0.1], [0.075, 0.135], [0, 0.145]], 20), Std({ color: '#d9d6cf', metalness: 0.35, roughness: 0.32 }), bell, 0, 0.41, 0);
  blob(right, 4.86, 0, 2.5, 1.2); hitbox(bell, 'bell', 1.15, 0.95, 1.1, 0, 0.35, 0);
  // cloche
  const cloche = new THREE.Group(), CR = { p: new THREE.Vector3(4.1, 0.004, -2.36), y: 0.004 }; cloche.position.copy(CR.p); right.add(cloche); objects.cloche = cloche; const dome = new THREE.Group(); cloche.add(dome);
  { const cm = Std({ color: '#dfe3e6', metalness: 1, roughness: 0.09, side: THREE.DoubleSide }), pr = [[1.215, 0], [1.24, 0.012], [1.215, 0.035], [1.19, 0.05]]; for (let i = 1; i <= 16; i++) { const a = i / 16 * PI / 2; pr.push([1.19 * Math.pow(Math.cos(a), 0.8), 0.05 + 0.95 * Math.sin(a)]); } pr[pr.length - 1][0] = 0; mesh(lathe(pr, low ? 48 : 80), cm, dome); const k = createBatch(); k.add(lathe([[0, 0.99], [0.1, 0.995], [0.1, 1.02], [0.04, 1.05], [0.04, 1.1], [0.11, 1.15], [0.12, 1.21], [0.07, 1.26], [0, 1.27]], 28), M.brass); k.build(cloche); }
  const cBlob = blob(right, CR.p.x, 0, CR.p.z, 3.1);

  // anima a cloche: vai até o prato, cobre, espera, sobe e volta. onCover(): some com a comida; onDone(): fim
  const from = new THREE.Vector3(), at = new THREE.Vector3(); let ring = 0, show = null;
  const over = new THREE.Vector3(D.x, D.y + 0.004, D.z);
  function cover(tall, onCover, onDone) { show = { t: 0, k: Math.max(1, tall), onCover, onDone, hid: false }; }
  // t: 0–.55 vai por cima; .55–.95 desce; .95–1.6 coberto; 1.6–2 sobe; 2–2.7 volta
  function run(dt) {
    if (!show) return; const s = show; s.t += dt; const t = s.t, H = 1.75 + s.k * 0.35, up = smooth(0, 0.32, t); from.copy(CR.p);
    if (t < 1.6) { at.lerpVectors(from, over, smooth(0.12, 0.62, t)); at.y += H * up * (1 - Math.pow(smooth(0.6, 0.95, t), 1.5)); if (t > 1.02 && !s.hid) { s.hid = true; s.onCover?.(); } }
    else { const u = smooth(1.6, 1.98, t), v = smooth(1.9, 2.5, t); at.lerpVectors(over, from, v); at.y += H * u * (1 - smooth(2.35, 2.8, t)); if (t >= 2.8) { at.copy(from); show = null; s.onDone?.(); } }
    cloche.position.copy(at); const sy = 1 + (s.k - 1) * smooth(0.2, 0.6, t) * (1 - smooth(1.7, 2.4, t)); cloche.scale.y = sy; cloche.rotation.z = show ? Math.sin(Math.min(PI, t * 2.2)) * -0.05 * (t < 0.9 ? 1 : 0) : 0; const h = at.y; cBlob.position.x = at.x; cBlob.position.z = at.z; cBlob.scale.setScalar(3.1 * (1 + h * 0.12)); cBlob.visible = h < 1.2 && Math.abs(at.z - over.z) > 1;
  }
  return {
    board, mark, cover, get covering() { return !!show; }, press() { ring = 1; },
    update(dt) { run(dt); if (ring > 0.001) { ring *= Math.exp(-7 * dt); btn.position.y = 0.41 - 0.05 * ring; bell.rotation.z = Math.sin(performance.now() / 14) * 0.02 * ring; } }
  };
}
