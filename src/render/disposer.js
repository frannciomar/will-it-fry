// Triturador da pia: ralo com lâminas, lascas físicas, entupimento, água que sobe e escoa em redemoinho, interruptor e espátula.
import * as THREE from 'three';
import { ANCHORS as A, SINK, DRAIN } from '../core/config.js';
import { createBatch, lathe, loft } from './geom.js';
import { smooth, canvasTex } from './textures.js';

const PI = Math.PI, FLOOR = SINK.y - 0.285, PLATE = FLOOR - 0.27, R0 = DRAIN.r, G = 16, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = a => (Math.random() * 2 - 1) * a;
const LO = FLOOR + 0.03, HI = -0.16;

export function createDisposer(ctx, { parent, M, RB, Cyl, hitbox, movable, objects, uniforms, low, noise }) {
  const root = new THREE.Group(); root.name = 'disposer'; parent.add(root);
  const B = createBatch(), X = DRAIN.x, Z = DRAIN.z;

  // ---------- boca do ralo: flange cromado, garganta e câmara ----------
  B.add(lathe([[R0 - 0.035, -0.05], [R0 - 0.03, 0.0], [R0 + 0.0, 0.022], [R0 + 0.07, 0.024], [R0 + 0.105, 0.012], [R0 + 0.115, -0.01]], 56), M.chrome, X, FLOOR, Z);
  const wallM = new THREE.MeshStandardMaterial({ color: '#6d7276', metalness: 0.9, roughness: 0.38, side: THREE.DoubleSide });
  B.add(new THREE.CylinderGeometry(R0 - 0.03, R0 - 0.03, 0.36, 48, 1, true), wallM, X, FLOOR - 0.18, Z);
  for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; B.add(RB(0.03, 0.13, 0.03, 0.008), M.steel, X + Math.cos(a) * (R0 - 0.045), PLATE + 0.08, Z + Math.sin(a) * (R0 - 0.045), 0, -a); }
  B.add(new THREE.CircleGeometry(R0, 40), M.black, X, PLATE - 0.07, Z, -PI / 2);
  B.build(root, { cast: false });

  // ---------- disco girante com martelos ----------
  const rotor = new THREE.Group(); rotor.position.set(X, PLATE, Z); root.add(rotor);
  { const b = createBatch(), s = new THREE.Shape(); s.absarc(0, 0, R0 - 0.065, 0, PI * 2); for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * PI * 2, h = new THREE.Path(); h.absarc(Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0.028, 0, PI * 2, true); s.holes.push(h); }
    b.add(new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: false, curveSegments: 40 }), M.steel, 0, -0.025, 0, -PI / 2); b.add(Cyl(0.05, 0.065, 0.06, 20), M.chrome, 0, 0.03, 0); b.add(Cyl(0.03, 0.03, 0.03, 6), M.brass, 0, 0.07, 0);
    // quatro lâminas curvas, com fio inclinado
    for (let i = 0; i < 4; i++) { const g = new THREE.BufferGeometry(), p = [], id = [], n = 7; for (let k = 0; k <= n; k++) { const t = k / n, r = 0.07 + t * 0.235, a = i * PI / 2 + t * 0.75, w = 0.052 * (1 - t * 0.35), nx = -Math.sin(a), nz = Math.cos(a), cx = Math.cos(a) * r, cz = Math.sin(a) * r; p.push(cx - nx * w, 0.012, cz - nz * w, cx + nx * w * 0.2, 0.085 - t * 0.02, cz + nz * w * 0.2, cx + nx * w, 0.012, cz + nz * w); if (k) { const q = (k - 1) * 3; for (const [u, v] of [[0, 1], [1, 2]]) id.push(q + u, q + v, q + 3 + u, q + v, q + 3 + v, q + 3 + u); } }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(id); const f = g.toNonIndexed(); f.computeVertexNormals(); b.add(f, bladeM(), 0, 0, 0); }
    b.build(rotor, { cast: false }); }
  function bladeM() { return M.blade || (M.blade = new THREE.MeshStandardMaterial({ color: '#dfe4e8', metalness: 1, roughness: 0.16, side: THREE.DoubleSide })); }
  const pit = new THREE.PointLight('#ffd2a0', 0, 1.6, 1.6); pit.position.set(X, FLOOR + 0.1, Z + 0.1); root.add(pit);

  // ---------- interruptor físico na bancada ----------
  const sw = new THREE.Group(); sw.position.set(A.grinder.x, 0, A.grinder.z); root.add(sw); objects.grinder = sw;
  const swLed = new THREE.MeshStandardMaterial({ color: '#3a0a06', emissive: '#ff3a18', emissiveIntensity: 0.15, roughness: 0.3 }), swBtn = new THREE.Group(); sw.add(swBtn);
  { const b = createBatch(); b.add(lathe([[0, 0.0], [0.33, 0.0], [0.33, 0.035], [0.31, 0.055], [0.225, 0.06], [0.22, 0.03]], 48), M.chrome); b.build(sw);
    const c = createBatch(); c.add(lathe([[0.205, 0.0], [0.205, 0.09], [0.18, 0.12], [0.1, 0.112], [0, 0.108]], 40), M.black); c.build(swBtn);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.213, 0.014, 8, 40).rotateX(PI / 2), swLed); ring.position.y = 0.062; sw.add(ring);
    const ic = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.27).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, roughness: 0.5, map: canvasTex(128, 128, c => { c.translate(64, 64); c.strokeStyle = c.fillStyle = '#ffe9c8'; c.lineWidth = 9; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { c.rotate(PI * 2 / 3); c.beginPath(); c.moveTo(8, 0); c.quadraticCurveTo(34, -4, 40, -30); c.stroke(); } c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); }) })); ic.position.y = 0.125; swBtn.add(ic);
    hitbox(sw, 'grinder', 0.85, 0.5, 0.85, 0, 0.15, 0); }

  // ---------- espátula ----------
  const spat = movable('spatula', root), pivot = new THREE.Group(); spat.add(pivot); spat.userData.tilt = 0.4;
  { const b = createBatch(), s = new THREE.Shape(); s.moveTo(-0.29, 0); s.lineTo(0.29, 0); s.quadraticCurveTo(0.31, 0, 0.31, 0.03); s.lineTo(0.27, 0.62); s.quadraticCurveTo(0.25, 0.74, 0.09, 0.8); s.lineTo(-0.09, 0.8); s.quadraticCurveTo(-0.25, 0.74, -0.27, 0.62); s.lineTo(-0.31, 0.03); s.quadraticCurveTo(-0.31, 0, -0.29, 0);
    for (const x of [-0.14, 0, 0.14]) { const h = new THREE.Path(); h.absarc(x, 0.55, 0.028, 0, PI); h.lineTo(x - 0.028, 0.24); h.absarc(x, 0.24, 0.028, PI, PI * 2); h.lineTo(x + 0.028, 0.55); s.holes.push(h); }
    b.add(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 8 }), M.steel, 0, 0.018, 0, PI / 2);
    b.add(loft([{ z: 0.7, y: 0.012, w: 0.085, h: 0.012, e: 3 }, { z: 0.86, y: 0.045, w: 0.05, h: 0.02 }, { z: 1.05, y: 0.12, w: 0.036, h: 0.026 }, { z: 1.4, y: 0.19, w: 0.034, h: 0.026 }], 14, 6), M.steel);
    b.add(loft([{ z: 1.34, y: 0.18, w: 0.055, h: 0.045, e: 2.6 }, { z: 1.5, y: 0.205, w: 0.082, h: 0.062, e: 2.6 }, { z: 1.8, y: 0.25, w: 0.07, h: 0.055, e: 2.6 }, { z: 2.02, y: 0.28, w: 0.078, h: 0.058, e: 2.6 }, { z: 2.08, y: 0.288, w: 0.05, h: 0.035 }], 18, 6), M.wood); for (const z of [1.52, 1.86]) b.add(Cyl(0.02, 0.02, 0.012, 12), M.brass, 0, 0.27 + (z - 1.52) * 0.13, z);
    b.add(new THREE.TorusGeometry(0.07, 0.014, 8, 20), M.steel, 0, 0.292, 2.14, PI / 2); for (const m of b.build(pivot)) m.castShadow = true;
    hitbox(pivot, 'spatula', 0.9, 0.5, 2.3, 0, 0.12, 1.1);
    // gancho na parede
    const k = createBatch(); k.add(Cyl(0.09, 0.09, 0.03, 20), M.brass, A.spatula.x, A.spatula.y + 2.2, -3.69, PI / 2); k.add(Cyl(0.018, 0.018, 0.32, 10), M.brass, A.spatula.x, A.spatula.y + 2.2, -3.53, PI / 2 - 0.12); k.build(root); }

  // ---------- água acumulada na cuba ----------
  const wU = { ...uniforms, uV: { value: 0 }, uA: { value: 0 }, uF: { value: 0.9 }, uMurk: { value: 0 } };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(SINK.halfW * 2 + 0.08, SINK.halfD * 2 + 0.08, 44, 42).rotateX(-PI / 2), new THREE.ShaderMaterial({ uniforms: wU, transparent: true, depthWrite: false,
    vertexShader: `uniform float uV; varying vec2 vP; varying vec3 vV; void main(){ vec3 p = position; vP = p.xz; float d = length(p.xz - vec2(${(X - SINK.x).toFixed(3)}, ${(Z - SINK.z).toFixed(3)})); p.y -= uV * 0.30 * exp(-d * d * 11.0) + uV * 0.05 * exp(-d * 1.6); vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = normalize((inverse(viewMatrix) * vec4(-mv.xyz, 0.0)).xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uV, uA, uF, uMurk, uK; uniform sampler2D uN; varying vec2 vP; varying vec3 vV; const vec2 D = vec2(${(X - SINK.x).toFixed(3)}, ${(Z - SINK.z).toFixed(3)});
      float h(vec2 p){ vec2 q = p - D; float r = length(q), a = atan(q.y, q.x); float s = uV * exp(-r * 0.9); vec2 w = p + vec2(-q.y, q.x) * s * 0.7; return texture2D(uN, w * 0.33 + vec2(uT * 0.03, uT * 0.05)).r + texture2D(uN, w * 0.8 - vec2(uT * 0.06, 0.0)).r * 0.5 + uV * 0.55 * sin(a * 3.0 + log(r + 0.05) * 7.0 + uT * 9.0) * exp(-r * 2.0) + uK * 0.35 * sin(length(p) * 13.0 - uT * 9.0) * exp(-length(p) * 0.9); }
      void main(){ vec2 k = abs(vP) / vec2(${(SINK.halfW + 0.04).toFixed(3)}, ${(SINK.halfD + 0.04).toFixed(3)}) / uF; float edge = pow(pow(k.x, 7.0) + pow(k.y, 7.0), 1.0 / 7.0); if (edge > 1.0) discard;
      float e = 0.03, a = h(vP); vec3 n = normalize(vec3((a - h(vP + vec2(e, 0.0))) * (0.09 + 0.16 * uV), 0.35, (a - h(vP + vec2(0.0, e))) * (0.09 + 0.16 * uV))); vec3 r = reflect(-vV, n); float s = pow(max(0.0, dot(normalize(r), normalize(vec3(-0.25, 0.72, -0.64)))), 220.0), f = pow(1.0 - max(0.0, dot(n, vV)), 3.0);
      float dd = length(vP - D), foam = smoothstep(0.78, 1.15, texture2D(uN, vP * 0.9 + vec2(uT * 0.03)).r + 0.42 * smoothstep(0.86, 1.0, edge)) * 0.4 + uV * smoothstep(0.42, 0.75, texture2D(uN, vec2(atan(vP.y - D.y, vP.x - D.x) * 0.6 + uT * 0.8, dd * 1.4)).r) * exp(-dd * 2.2) * 0.8;
      vec3 c = mix(vec3(0.16, 0.22, 0.23), vec3(0.17, 0.115, 0.055), uMurk) * (0.95 + 0.12 * a) + vec3(0.55, 0.62, 0.64) * f * 0.8 + vec3(1.0, 0.92, 0.78) * s * 0.7; c *= 1.0 - 0.5 * uV * exp(-dd * 1.3) * smoothstep(-0.2, 0.9, sin(atan(vP.y - D.y, vP.x - D.x) * 3.0 + log(dd + 0.05) * 7.0 + uT * 9.0)); c = mix(c, vec3(0.72, 0.66, 0.55), foam); c *= 1.0 - 0.75 * uV * exp(-dd * dd * 26.0);
      gl_FragColor = vec4(c, clamp((0.42 + 0.42 * uMurk + f * 0.4 + s * 0.6 + foam) * uA, 0.0, 0.97));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); water.position.set(SINK.x, LO, SINK.z); water.renderOrder = 3; water.visible = false; water.raycast = () => {}; root.add(water);

  // ---------- lascas ----------
  const N = low ? 48 : 96, chipG = (() => { const g = new THREE.CylinderGeometry(1, 0.92, 0.24, 7, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), k = r > 0.1 ? 0.72 + 0.38 * Math.sin(a * 3 + 1) * Math.sin(a * 2.3 + 0.4) : 1; p.setXYZ(i, x * k * 1.25, p.getY(i) + (r > 0.1 ? 0.14 * Math.sin(a * 2) : 0), z * k); } const f = g.toNonIndexed(); f.computeVertexNormals(); return f; })();
  const chips = new THREE.InstancedMesh(chipG, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, normalMap: noise || null, normalScale: new THREE.Vector2(0.5, 0.5) }), N); chips.frustumCulled = false; chips.castShadow = !low; chips.receiveShadow = true; chips.raycast = () => {}; chips.count = 0; root.add(chips);
  const L = [], pool = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: 0.1, st: 0, a: 0, r: 0, t: 0, c: new THREE.Color() }));
  const m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), dq = new THREE.Quaternion(), ax = new THREE.Vector3(), tmp = new THREE.Vector3();
  let inDrain = 0, fxT = 0, idleT = 0, was = false, told = false, jam = 0;

  const D = {
    root, on: false, rpm: 0, clog: 0, level: 0, crunch: 0, spatula: spat,
    // solta n lascas em pos; elas voam por cima da borda e caem na cuba, perto do ralo
    addFlakes(pos, n = 1, o = {}) {
      while (n-- > 0) {
        const f = pool.pop(); if (!f) { D.clog = Math.min(1, D.clog + 1 / 40); continue; }   // sem lasca livre: conta como sujeira dissolvida
        f.p.copy(pos); f.p.x += rnd(0.12); f.p.z += rnd(0.12); f.st = 0; f.t = 0; f.s = (o.size || 1) * (0.045 + Math.random() * 0.075); f.floor = 0;
        const T = 0.74 + Math.random() * 0.2, tx = clamp(X + 0.1 + rnd(0.62), SINK.x - 1.85, SINK.x - 0.95), tz = clamp(Z + rnd(0.6), -1.2, 1.65);
        f.v.set((tx - f.p.x) / T, (FLOOR - f.p.y) / T + 0.5 * G * T, (tz - f.p.z) / T); f.w.set(rnd(14), rnd(14), rnd(14)); f.q.setFromEuler(new THREE.Euler(rnd(3), rnd(3), rnd(3)));
        if (o.color) f.c.set(o.color).multiplyScalar(0.7 + Math.random() * 0.5); else f.c.setRGB(0.028 + Math.random() * 0.035, 0.016 + Math.random() * 0.02, 0.008 + Math.random() * 0.012); L.push(f);
      }
    },
    near: p => Math.hypot(p.x - X, p.z - Z) < 0.95 && p.y < 0.3,
    setOn(v) { if (D.on === v) return; D.on = v; idleT = 0; ctx.events?.emit('sink:grinder', { on: v }); },
    toggle() { D.setOn(!D.on); },
    update(dt, faucet) {
      // espátula: pendurada na parede em repouso; fora do gancho deita na pose de raspar
      const d = spat.position.distanceTo(spat.userData.home), t = smooth(0.05, 1.3, d); pivot.rotation.x = -PI / 2 + (PI / 2 - spat.userData.tilt) * t;
      D.rpm += ((D.on ? 1 : 0) - D.rpm) * Math.min(1, dt * (D.on ? 3.2 : 1.5)); if (!D.on && D.rpm < 0.004) D.rpm = 0;
      const busy = D.rpm > 0.3 && (inDrain > 0 || D.clog > 0.02), load = busy ? 0.72 + 0.28 * Math.random() : 1; rotor.rotation.y -= D.rpm * 34 * load * dt; rotor.position.y = PLATE + (D.rpm > 0.1 ? rnd(0.004) * D.rpm : 0);
      D.crunch += ((busy ? 1 : 0) - D.crunch) * Math.min(1, dt * 9); swBtn.position.y = D.on ? -0.045 : 0; swLed.emissiveIntensity = D.on ? 3.2 : D.clog > 0.5 ? 1.2 + Math.sin(performance.now() / 160) : 0.15; pit.intensity = 0.9 + D.rpm * 1.6 * (0.8 + 0.2 * Math.random());

      // água: entra pela torneira; sai pelo ralo conforme ele está livre
      const wet = faucet > 0.1 || D.level > 0.04, free = Math.max(0, 1 - D.clog * 1.35), out = (free * 0.5 + D.rpm * (0.18 + 0.4 * free)) * (0.22 + D.level * 0.75); D.level = clamp(D.level + (faucet * 0.17 - out) * dt, 0, 1); if (faucet < 0.05 && D.level < 0.012) D.level = 0;
      const vortex = D.level > 0.01 ? clamp(D.rpm * 0.9 + free * 0.45, 0, 1) * smooth(0, 0.12, D.level) : 0, y = LO + (HI - LO) * D.level;
      wU.uV.value += (vortex - wU.uV.value) * Math.min(1, dt * 3); wU.uA.value = smooth(0.0, 0.07, D.level); wU.uF.value = 0.865 + 0.098 * smooth(0, 0.3, D.level); wU.uMurk.value += ((D.clog > 0.08 || L.length > 6 ? 0.9 : 0.15) - wU.uMurk.value) * Math.min(1, dt * 0.8); water.position.y = y; water.visible = D.level > 0.004;

      // trituração: com água sai rápido; a seco engasga
      if (D.rpm > 0.4) { D.clog = Math.max(0, D.clog - dt * (wet ? 0.3 : 0.07) * D.rpm); }
      inDrain = 0; const flow = 0.35 + faucet * 1.4 + D.rpm * 1.3 + vortex * 1.2;
      for (let i = L.length - 1; i >= 0; i--) {
        const f = L[i], dx = X - f.p.x, dz = Z - f.p.z, r = Math.hypot(dx, dz) || 1e-3; f.t += dt; let gone = false;
        if (f.st === 0) {                                              // no ar
          f.v.y -= G * dt; f.p.addScaledVector(f.v, dt); const w = f.w.length(); if (w > 0.1) f.q.premultiply(dq.setFromAxisAngle(ax.copy(f.w).divideScalar(w), w * dt));
          const g = r < R0 - 0.06 && D.level < 0.05 ? PLATE + 0.03 : Math.max(FLOOR + 0.012, D.level > 0.02 ? y : -9);
          if (f.p.y < g && f.v.y < 0) { f.p.y = g; if (f.v.y < -2.2 && D.level < 0.02) { f.v.y *= -0.28; f.v.x *= 0.45; f.v.z *= 0.45; f.w.multiplyScalar(0.5); ctx.events?.emit('sink:flake', {}); } else { f.st = r < R0 - 0.06 && D.level < 0.05 ? 2 : 1; f.v.y = 0; } }
        } else if (f.st === 1) {                                       // na cuba: escorre (ou boia) até o ralo
          const float = D.level > 0.03, sp = float ? 0.3 + vortex * 1.9 : 0.12 + flow * 0.42, tang = float ? vortex * 2.4 / (0.5 + r) : 0.12;
          f.v.x += ((dx / r * sp + dz / r * tang) - f.v.x) * Math.min(1, dt * 3.5); f.v.z += ((dz / r * sp - dx / r * tang) - f.v.z) * Math.min(1, dt * 3.5); f.p.x = clamp(f.p.x + f.v.x * dt, SINK.x - 1.88, SINK.x + 1.88); f.p.z = clamp(f.p.z + f.v.z * dt, SINK.z - 1.78, SINK.z + 1.78);
          f.p.y += ((float ? y + 0.01 + Math.sin(f.t * 3 + f.s * 90) * 0.012 - wU.uV.value * 0.30 * Math.exp(-r * r * 11) : FLOOR + 0.016) - f.p.y) * Math.min(1, dt * 14); ax.set(0, 1, 0).applyQuaternion(f.q); dq.setFromUnitVectors(ax, tmp.set(0, ax.y < 0 ? -1 : 1, 0)); f.q.slerp(dq.multiply(f.q), Math.min(1, dt * 9));
          if (r < R0 - 0.05 && (!float || D.rpm > 0.3 || free > 0.5)) { f.st = 2; f.v.y = -0.5; f.a = Math.atan2(f.p.z - Z, f.p.x - X); f.r = r; if (!f.floor) { f.floor = 1; D.clog = Math.min(1, D.clog + 1 / 26); } }
        } else {                                                       // na câmara
          if (!f.floor) { f.floor = 1; D.clog = Math.min(1, D.clog + 1 / 26); f.a = Math.atan2(f.p.z - Z, f.p.x - X); f.r = r; }
          inDrain++; f.a -= D.rpm * 21 * dt * (0.6 + f.s * 3); f.r += ((D.rpm > 0.2 ? 0.27 : Math.min(f.r, 0.26)) - f.r) * Math.min(1, dt * 5);
          const rest = PLATE + 0.045 + (f.s * 37 % 1) * 0.14 * D.clog + (D.rpm > 0.2 ? Math.random() * 0.1 : 0); f.p.set(X + Math.cos(f.a) * f.r, f.p.y + (rest - f.p.y) * Math.min(1, dt * 9), Z + Math.sin(f.a) * f.r);
          if (D.rpm > 0.35) { f.q.premultiply(dq.setFromAxisAngle(ax.set(0.5, 0.7, 0.5).normalize(), dt * 22)); f.s -= dt * (wet ? 0.10 : 0.028) * D.rpm; if (f.s < 0.014) gone = true; }
        }
        if (gone) { pool.push(f); L.splice(i, 1); }
      }
      for (let i = 0; i < L.length; i++) { const f = L[i]; chips.setMatrixAt(i, m4.compose(f.p, f.q, sc.setScalar(f.s))); chips.setColorAt(i, f.c); } chips.count = L.length; chips.visible = L.length > 0; if (L.length) { chips.instanceMatrix.needsUpdate = true; if (chips.instanceColor) chips.instanceColor.needsUpdate = true; }

      if (busy && (fxT -= dt) < 0) { fxT = 0.09; tmp.set(X, FLOOR + 0.02, Z); ctx.events?.emit('sink:grind', { pos: tmp, wet, load: D.clog }); }
      jam = Math.max(jam, D.clog); if (D.clog > 0.62 && !told) { told = true; ctx.events?.emit('sink:clog', { pos: tmp.set(X, 0.5, Z) }); }
      if (D.clog < 0.02 && inDrain === 0 && jam > 0.12 && D.rpm > 0.3) { ctx.events?.emit('sink:clear', { power: jam, pos: tmp.set(X, 0.3, Z) }); jam = 0; told = false; }
      if (D.on && D.clog < 0.02 && !L.length && D.level < 0.05) { if ((idleT += dt) > 1.6) D.setOn(false); } else idleT = 0;   // esvaziou: desarma sozinho
    }
  };
  return D;
}
