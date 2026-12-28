// Mecanismo do elevador da geladeira: correntes de rolos dos dois lados, trem de engrenagens no topo, roldanas-guia e trilhos.
// Tudo gira em função direta do deslocamento, então dentes, elos e plataformas andam sempre engrenados.
import * as THREE from 'three';
import { createBatch } from './geom.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, PITCH = 0.115, T1 = 21, T2 = 14, R1 = T1 * PITCH / (2 * PI), R2 = T2 * PITCH / (2 * PI);
export function createLift({ F, fx, M, RB, Cyl, low, parent }) {
  const root = new THREE.Group(); root.name = 'lift'; parent.add(root);
  const gx = R1 + 4 * R2, cx = gx + R1, gy = F.top + 0.53, zc = 0.03;      // centro das coroas, corrente e plano do mecanismo
  const chainM = new THREE.MeshStandardMaterial({ color: '#8b8f92', metalness: 1, roughness: 0.3 }), darkM = new THREE.MeshStandardMaterial({ color: '#4b4f53', metalness: 1, roughness: 0.42 });

  // ---- engrenagem: dentes trapezoidais, furos de alívio e cubo ----
  const gear = (n, r, holes, mat) => {
    const s = new THREE.Shape(), ad = 0.028, de = 0.034;
    for (let i = 0; i < n; i++) for (const [k, q] of [[-0.29, r - de], [-0.13, r + ad], [0.13, r + ad], [0.29, r - de]]) { const a = (i + k) / n * PI * 2, x = Math.cos(a) * q, y = Math.sin(a) * q; i || k > -0.29 ? s.lineTo(x, y) : s.moveTo(x, y); }
    s.closePath();
    for (let i = 0; i < holes; i++) { const a = (i + 0.5) / holes * PI * 2, h = new THREE.Path(); h.absarc(Math.cos(a) * r * 0.57, Math.sin(a) * r * 0.57, r * (holes > 5 ? 0.17 : 0.18), 0, PI * 2, true); s.holes.push(h); }
    const g = new THREE.Group(), b = createBatch();
    b.add(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: !low, bevelThickness: 0.007, bevelSize: 0.005, bevelSegments: 1, curveSegments: 14 }), mat, 0, 0, -0.025);
    b.add(Cyl(r * 0.27, r * 0.3, 0.05, 28), M.steel, 0, 0, 0.045, PI / 2); b.add(Cyl(r * 0.12, r * 0.12, 0.03, 6), M.brass, 0, 0, 0.075, PI / 2);
    b.build(g, { cast: false }); root.add(g); return g;
  };
  const gears = [];
  for (let i = 0; i < 6; i++) {
    const big = i === 0 || i === 5, g = gear(big ? T1 : T2, big ? R1 : R2, big ? 6 : 5, big ? M.steel : M.brass);
    g.position.set(fx + (big ? (i ? gx : -gx) : -3 * R2 + (i - 1) * 2 * R2), gy, zc);
    gears.push({ g, r: big ? R1 : R2, dir: i % 2 ? 1 : -1, off: i === 1 || i === 3 ? PI / T2 : 0 });
  }

  // ---- corrente de rolos: um período = elo externo + elo interno ----
  const plate = (y, z) => { const s = new THREE.Shape(), h = PITCH / 2, r = 0.036, w = 0.021, N = low ? 5 : 8; for (let i = 0; i <= N; i++) { const a = i / N * PI; const x = Math.cos(a) * r, q = h + Math.sin(a) * r; i ? s.lineTo(x, q) : s.moveTo(x, q); } s.lineTo(-w, 0); for (let i = 0; i <= N; i++) { const a = PI + i / N * PI; s.lineTo(Math.cos(a) * r, -h + Math.sin(a) * r); } s.lineTo(w, 0); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }); g.translate(0, y, z - 0.005); return g.index ? g.toNonIndexed() : g; };
  const pin = y => { const g = new THREE.CylinderGeometry(0.017, 0.017, 0.088, low ? 6 : 10).toNonIndexed(); g.rotateX(PI / 2); g.translate(0, y, 0); return g; };
  const per = PITCH * 2, linkA = mergeGeometries([plate(PITCH / 2, 0.036), plate(PITCH / 2, -0.036), pin(0), pin(PITCH)]), linkB = mergeGeometries([plate(PITCH * 1.5, 0.023), plate(PITCH * 1.5, -0.023)]);
  const y0 = F.bot - 1.3, count = Math.ceil((F.top + 1.6 - y0) / per), base = gy - Math.round((gy - y0) / per) * per, chain = new THREE.Group(); root.add(chain);
  for (const [geo, mat] of [[linkA, chainM], [linkB, darkM]]) { const im = new THREE.InstancedMesh(geo, mat, count * 2), m = new THREE.Matrix4(); for (let i = 0; i < count * 2; i++) { m.makeTranslation(fx + (i % 2 ? cx : -cx), base + (i >> 1) * per, zc); im.setMatrixAt(i, m); } im.frustumCulled = false; chain.add(im); }

  // ---- roldanas-guia (sulcadas) com suporte preso à lateral ----
  const pulleys = [], PR = 0.085, pg = (() => { const g = new THREE.LatheGeometry([[0.02, -0.03], [PR + 0.012, -0.03], [PR + 0.012, -0.02], [PR - 0.012, -0.008], [PR - 0.012, 0.008], [PR + 0.012, 0.02], [PR + 0.012, 0.03], [0.02, 0.03]].map(p => new THREE.Vector2(...p)), 24); g.rotateX(PI / 2); return g; })();
  const S = createBatch(), px = cx - 0.036 - PR - 0.014;
  for (const s of [-1, 1]) {
    for (const y of [F.top - 0.3, (F.top + F.bot) / 2 + 0.25, F.bot + 0.26]) {
      const p = new THREE.Group(), m = new THREE.Mesh(pg, M.brass); p.add(m); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2, d = new THREE.Mesh(Cyl(0.012, 0.012, 0.066, 8), M.black); d.rotation.x = PI / 2; d.position.set(Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0); p.add(d); }
      p.position.set(fx + s * px, y, zc); root.add(p); pulleys.push([p, s]);
      S.add(RB(2.0 - px + 0.05, 0.07, 0.022, 0.008), M.steel, fx + s * (2.0 + px - 0.05) / 2, y, zc + 0.075); S.add(Cyl(0.02, 0.02, 0.1, 12), M.steel, fx + s * px, y, zc + 0.04, PI / 2); S.add(Cyl(0.032, 0.032, 0.02, 6), M.brass, fx + s * px, y, zc + 0.095, PI / 2);
    }
    // trilho em U na lateral
    const h = F.top - F.bot + 3.4, y = (F.top + F.bot) / 2; S.add(RB(0.03, h, 0.16, 0.006), M.steel, fx + s * 1.925, y, -0.09); for (const z of [-0.165, -0.015]) S.add(RB(0.05, h, 0.014, 0.005), M.steel, fx + s * 1.892, y, z);
    for (let q = F.bot + 0.55; q < F.top; q += 1.78) S.add(Cyl(0.022, 0.022, 0.02, 6), M.brass, fx + s * 1.955, q, 0.0, PI / 2);
  }
  // janela de máquinas: fundo escuro, moldura e vidro
  S.add(RB(3.2, 0.86, 0.03, 0.01), M.black, fx, gy, -0.075);
  for (const [i, g] of gears.entries()) S.add(Cyl(i % 5 ? 0.03 : 0.045, i % 5 ? 0.03 : 0.045, 0.1, 14), M.steel, g.g.position.x, gy, -0.03, PI / 2);
  S.build(root, { cast: false });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.96, 0.86), new THREE.MeshStandardMaterial({ color: '#dff1f7', transparent: true, opacity: 0.07, roughness: 0.05, depthWrite: false })); glass.position.set(fx, gy, 0.17); glass.renderOrder = 4; root.add(glass);

  // ---- braço e carro de cada plataforma ----
  const armB = createBatch(), arm = new THREE.Group();
  for (const s of [-1, 1]) { armB.add(RB(0.045, 0.1, 2.32, 0.012), M.steel, s * 1.7, 0, -1.24); armB.add(RB(0.18, 0.24, 0.03, 0.01), M.steel, s * 1.765, 0, -0.07); for (const y of [-0.075, 0.075]) armB.add(Cyl(0.017, 0.017, 0.02, 6), M.brass, s * 1.715, y, -0.047, PI / 2); armB.add(Cyl(0.02, 0.02, 0.09, 10), M.brass, s * cx, 0, -0.03, PI / 2); }
  armB.add(RB(3.4, 0.07, 0.05, 0.015), M.steel, 0, -0.03, -2.38); armB.build(arm, { cast: false }); arm.position.x = fx;
  const wheelG = mergeGeometries([Cyl(0.032, 0.032, 0.03, 16).toNonIndexed().rotateX(PI / 2), new THREE.BoxGeometry(0.05, 0.01, 0.034).toNonIndexed()]);

  return {
    group: root, chainX: cx,
    carriage(g) { g.add(arm.clone()); const w = []; for (const s of [-1, 1]) for (const y of [-0.085, 0.085]) { const m = new THREE.Mesh(wheelG, M.rubber); m.position.set(fx + s * 1.875, y, -0.09); m.userData.side = s; g.add(m); w.push(m); } return w; },
    update(s) {
      chain.position.y = ((s % per) + per) % per;
      for (const q of gears) q.g.rotation.z = q.dir * s / q.r + q.off;
      for (const [p, side] of pulleys) p.rotation.z = -side * s / PR;
    }
  };
}
