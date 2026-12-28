// Ferramentas de modelagem procedural: tudo sai com position, normal, uv, color e aSC (x = mole, y = quanto cozinha).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const col = new THREE.Color(), tmp = new THREE.Color();
export const C = h => new THREE.Color(h);
export const mixC = (a, b, t) => tmp.copy(a).lerp(b, Math.min(1, Math.max(0, t)));
// Finaliza uma parte. color: cor fixa ou fn(x,y,z,out,nx,ny,nz,i). sc: [mole, cozimento] ou fn(x,y,z)->[a,b]
export function part(g, color, sc = [0, 1], matrix){
  if (matrix) g.applyMatrix4(matrix);
  const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3), s = new Float32Array(n * 2), nr = g.attributes.normal;
  const fixed = typeof color === 'function' ? null : (color.isColor ? color : new THREE.Color(color));
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (fixed) col.copy(fixed); else color(x, y, z, col, nr.getX(i), nr.getY(i), nr.getZ(i), i);
    c[i*3] = col.r; c[i*3+1] = col.g; c[i*3+2] = col.b;
    const q = typeof sc === 'function' ? sc(x, y, z) : sc; s[i*2] = q[0]; s[i*2+1] = q[1];
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aSC', new THREE.BufferAttribute(s, 2));
  if (!g.attributes.uv) planar(g);
  for (const k of Object.keys(g.attributes)) if (!['position','normal','uv','color','aSC'].includes(k)) g.deleteAttribute(k);
  if (!g.index) { const idx = []; for (let i = 0; i < n; i++) idx.push(i); g.setIndex(idx); }
  return g;
}
export function planar(g, sx = 1, sz = 1){
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i*2] = p.getX(i) / (2*sx) + .5; uv[i*2+1] = .5 - p.getZ(i) / (2*sz); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
export const join = a => { const g = mergeGeometries(a, false); a.forEach(x => x.dispose()); return g; };
export const M = (px=0, py=0, pz=0, rx=0, ry=0, rz=0, sx=1, sy=sx, sz=sx) => new THREE.Matrix4().compose(new THREE.Vector3(px,py,pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)), new THREE.Vector3(sx,sy,sz));
// Desloca vértices e refaz normais sem costura.
export function sculpt(g, fn){
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
export const ball = (r, w = 28, h = 18) => new THREE.SphereGeometry(r, Math.round(w), Math.round(h));
export function lathe(pts, seg = 32){ const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(p[0], 0), p[1])), Math.round(seg)); return sculpt(g, () => {}); }
// Tubo ao longo de path(t) com raio radius(t, ang).
export function tube(path, radius, ns = 40, nr = 16, closed = false){
  ns = Math.round(ns); nr = Math.round(nr);
  const pos = [], idx = [], p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), T0 = new THREE.Vector3(), q = new THREE.Quaternion();
  const e = 1e-3;
  for (let i = 0; i < ns + (closed ? 0 : 1); i++) {
    const t = i / ns; path(t, p); path(closed ? (t + e) % 1 : Math.min(1, t + e), a); path(closed ? (t - e + 1) % 1 : Math.max(0, t - e), b); T.subVectors(a, b).normalize();
    if (!i) { N.set(0, 1, 0); if (Math.abs(T.y) > .9) N.set(1, 0, 0); N.addScaledVector(T, -N.dot(T)).normalize(); }
    else { q.setFromUnitVectors(T0, T); N.applyQuaternion(q); }
    T0.copy(T); B.crossVectors(T, N);
    for (let j = 0; j < nr; j++) { const an = j / nr * Math.PI * 2, r = radius(t, an); pos.push(p.x + (N.x*Math.cos(an) + B.x*Math.sin(an)) * r, p.y + (N.y*Math.cos(an) + B.y*Math.sin(an)) * r, p.z + (N.z*Math.cos(an) + B.z*Math.sin(an)) * r); }
  }
  for (let i = 0; i < ns; i++) for (let j = 0; j < nr; j++) { const A = i*nr + j, Bq = i*nr + (j+1)%nr, Cc = (A + nr) % (closed ? ns*nr : 1e9), D = (Bq + nr) % (closed ? ns*nr : 1e9); idx.push(A, Bq, Cc, Bq, D, Cc); }
  const c0 = pos.length / 3; if (!closed) { path(0, p); pos.push(p.x, p.y, p.z); path(1, p); pos.push(p.x, p.y, p.z); }
  if (!closed) for (let j = 0; j < nr; j++) { idx.push(c0, (j+1)%nr, j); idx.push(c0 + 1, ns*nr + j, ns*nr + (j+1)%nr); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// Corpo achatado fechado. R(ang) = contorno; top/bot(x,z,rho) = altura; canto arredondado.
export function slab(R, top, bot, { na = 56, nr = 14, pow = 5, cx = 0 } = {}){
  na = Math.round(na); nr = Math.round(nr);
  const rho = []; for (let i = 1; i <= nr; i++) { const t = i / nr; rho.push(1 - Math.pow(1 - t, 1.7)); }
  const pos = [cx, top(cx, 0, 0), 0], idx = [], edge = r => Math.pow(Math.max(0, 1 - Math.pow(r, pow)), 1 / 2.2);
  const ring = (r, up) => { for (let j = 0; j < na; j++) { const a = j / na * Math.PI * 2, q = R(a) * r, x = cx + Math.cos(a) * q, z = Math.sin(a) * q; const t = top(x, z, r), b = bot(x, z, r), m = (t + b) / 2; pos.push(x, m + ((up ? t : b) - m) * edge(r), z); } };
  rho.forEach(r => ring(r, true)); for (let i = nr - 2; i >= 0; i--) ring(rho[i], false);
  pos.push(cx, bot(cx, 0, 0), 0); const last = pos.length / 3 - 1, rings = 2 * nr - 1;
  for (let j = 0; j < na; j++) idx.push(0, 1 + (j+1)%na, 1 + j);
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < na; j++) { const A = 1 + i*na + j, B = 1 + i*na + (j+1)%na, D = A + na, E = B + na; idx.push(A, B, D, B, E, D); }
  for (let j = 0; j < na; j++) idx.push(last, 1 + (rings-1)*na + j, 1 + (rings-1)*na + (j+1)%na);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// Garante faces para fora (volume positivo) e normais válidas, mesmo se a deformação espelhou a peça.
export function outward(g){
  const p = g.attributes.position.array, I = g.index?.array, n = I ? I.length : p.length / 3, at = i => (I ? I[i] : i) * 3; let v = 0;
  for (let t = 0; t < n; t += 3) { const a = at(t), b = at(t+1), c = at(t+2); v += p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1]) + p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2]) + p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]); }
  if (v < 0) for (let t = 0; t < n; t += 3) { if (I) { const k = I[t+1]; I[t+1] = I[t+2]; I[t+2] = k; } else for (let q = 0; q < 3; q++) { const k = p[(t+1)*3+q]; p[(t+1)*3+q] = p[(t+2)*3+q]; p[(t+2)*3+q] = k; } }
  g.computeVertexNormals(); const N = g.attributes.normal.array; for (let i = 0; i < N.length; i += 3) if (!(N[i]*N[i] + N[i+1]*N[i+1] + N[i+2]*N[i+2] > .5)) { N[i] = N[i+2] = 0; N[i+1] = 1; }
  return g;
}
// Contorno de retângulo arredondado em coordenadas polares.
export const rrect = (hx, hz, p = 6) => a => 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)) / hx, p) + Math.pow(Math.abs(Math.sin(a)) / hz, p), 1 / p);
// Chapa fechada em grade regular (bacon, pastel).
export function sheet(hx, hz, nx, nz, top, bot, warp){
  const pos = [], idx = []; nx = Math.round(nx); nz = Math.round(nz);
  for (const up of [1, 0]) for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const u = i/nx*2-1, v = j/nz*2-1; let x = u*hx, z = v*hz; if (warp) [x, z] = warp(u, v, x, z); pos.push(x, up ? top(u, v) : bot(u, v), z); }
  const W = nz + 1, O = (nx + 1) * W;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const A = i*W + j, B = A + 1, D = A + W, E = D + 1; idx.push(A, B, D, B, E, D, O+A, O+D, O+B, O+B, O+D, O+E); }
  const side = (a, b) => idx.push(a, O+a, b, b, O+a, O+b);
  for (let i = 0; i < nx; i++) { side((i+1)*W, i*W); side(i*W + nz, (i+1)*W + nz); }
  for (let j = 0; j < nz; j++) { side(j, j+1); side(nx*W + j + 1, nx*W + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return outward(g);
}
// Textura de canvas (em Node, onde não há canvas, devolve null e a peça fica só com a cor de vértice).
const cache = new Map();
export function canvasTex(key, w, h, draw, srgb = true){
  if (typeof document === 'undefined') return null;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; cache.set(key, t); return t;
}
