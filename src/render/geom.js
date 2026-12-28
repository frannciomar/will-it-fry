// Utilitários de geometria: superfícies por contorno polar, lofts e junção por material.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// rings: [{f: fração do contorno, o: deslocamento radial, y}], contour(θ)->raio. (θ=0 é +Z, π/2 é +X)
export function contourSurface(contour, rings, seg = 96, flip = false) {
  const n = rings.length, pos = [], uv = [], idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, r = Math.max(0, contour(a) * rings[j].f + (rings[j].o || 0));
    pos.push(Math.sin(a) * r, rings[j].y, Math.cos(a) * r); uv.push(i / seg, j / (n - 1));
  }
  const w = seg + 1;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); const N = g.attributes.normal;
  for (let j = 0; j < n; j++) { // costura e polo
    const a = j * w, b = a + seg, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1;
    N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l);
    if (rings[j].f === 0 && !rings[j].o) { const s = Math.sign(N.getY(a + w * (j ? -1 : 1) + 3)) || 1; for (let i = 0; i <= seg; i++) N.setXYZ(a + i, 0, s, 0); }
  }
  return g;
}

// path: [{x,y,z,w,h,e}] seções superelípticas (w,h meias-medidas; e expoente) interpoladas por Catmull-Rom
export function loft(path, seg = 20, sub = 6) {
  const P = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const K = ['x', 'y', 'z', 'w', 'h', 'e'], q = path.map(p => ({ x: 0, e: 2, ...p }));
  for (let i = 0; i < q.length - 1; i++) for (let s = 0; s < sub; s++) {
    const a = q[Math.max(0, i - 1)], b = q[i], c = q[i + 1], d = q[Math.min(q.length - 1, i + 2)], o = {};
    for (const k of K) o[k] = cr(a[k], b[k], c[k], d[k], s / sub); o.w = Math.max(0.004, o.w); o.h = Math.max(0.004, o.h); P.push(o);
  }
  P.push(q[q.length - 1]);
  const pos = [], uv = [], idx = [], T = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(0, 1, 0);
  let len = 0;
  P.forEach((p, j) => {
    const a = P[Math.max(0, j - 1)], b = P[Math.min(P.length - 1, j + 1)]; T.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
    if (j) len += Math.hypot(p.x - P[j - 1].x, p.y - P[j - 1].y, p.z - P[j - 1].z);
    R.crossVectors(up, T); if (R.lengthSq() < 1e-4) R.set(1, 0, 0); R.normalize(); U.crossVectors(T, R).normalize();
    for (let i = 0; i <= seg; i++) {
      const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / p.e, cx = Math.sign(c) * Math.abs(c) ** e * p.w, sy = Math.sign(s) * Math.abs(s) ** e * p.h;
      pos.push(p.x + R.x * cx + U.x * sy, p.y + R.y * cx + U.y * sy, p.z + R.z * cx + U.z * sy); uv.push(len * 0.5, i / seg);
    }
  });
  const w = seg + 1, n = P.length;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); }
  for (const j of [0, n - 1]) { const p = P[j], k = pos.length / 3; pos.push(p.x, p.y, p.z); uv.push(0, 0); for (let i = 0; i < seg; i++) { const a = j * w + i; j ? idx.push(a, a + 1, k) : idx.push(a + 1, a, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j < n; j++) { const a = j * w, b = a + seg, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}

export const lathe = (pts, seg = 48) => toCreasedNormals(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), 0.85); // quinas vivas sem normais borradas

// UV planar em unidades do mundo (evita esticar textura em caixas grandes)
export function worldUV(g, scale = 1) {
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) u.setXY(i, p.getX(i) * scale, -p.getZ(i) * scale); else if (az >= ax) u.setXY(i, p.getX(i) * scale, p.getY(i) * scale); else u.setXY(i, p.getZ(i) * scale, p.getY(i) * scale);
  }
  return g;
}

// Acumula peças estáticas e funde numa malha por material
export function createBatch() {
  const m = new Map(), o = new THREE.Object3D();
  return {
    add(geom, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
      const g = geom.index ? geom.toNonIndexed() : geom.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      o.position.set(x, y, z); o.rotation.set(rx, ry, rz); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.updateMatrix(); g.applyMatrix4(o.matrix);
      if (mat.userData.worldUV) worldUV(g, mat.userData.worldUV);
      (m.get(mat) || m.set(mat, []).get(mat)).push(g); geom.dispose();
      if (globalThis.__wifParts) { g.computeBoundingBox(); globalThis.__wifParts.push({ batch: this, line: new Error().stack.split('\n')[2]?.match(/:(\d+):\d+/)?.[1], pos: [x, y, z], box: g.boundingBox.clone(), geo: g.clone() }); } return this;
    },
    build(parent, { cast = true, receive = true } = {}) {
      const out = [];
      for (const [mat, gs] of m) {
        const g = mergeGeometries(gs); gs.forEach(x => x.dispose()); const me = new THREE.Mesh(g, mat);
        me.castShadow = cast && !mat.userData.noCast; me.receiveShadow = receive; parent.add(me); out.push(me);
      }
      m.clear(); return out;
    }
  };
}
