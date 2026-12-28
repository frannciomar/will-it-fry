// Ruídos determinísticos usados na modelagem e uma textura de ruído ladrilhável para os shaders.
import * as THREE from 'three';
function h3(x, y, z){ let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }
const s = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
export function n3(x, y, z = 0){
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = s(x - i), v = s(y - j), w = s(z - k);
  return mix(mix(mix(h3(i,j,k), h3(i+1,j,k), u), mix(h3(i,j+1,k), h3(i+1,j+1,k), u), v),
             mix(mix(h3(i,j,k+1), h3(i+1,j,k+1), u), mix(h3(i,j+1,k+1), h3(i+1,j+1,k+1), u), v), w);
}
export const fbm = (x, y, z = 0) => n3(x,y,z) * .55 + n3(x*2.1+7, y*2.1, z*2.1) * .3 + n3(x*4.3, y*4.3+3, z*4.3) * .15;
export function rng(seed = 1){ let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let tex;
export function noiseTexture(){
  if (tex) return tex;
  const N = 256, d = new Uint8Array(N * N * 4);
  const tile = (x, y, f, o) => { // valor suave periódico
    const X = x / N * f, Y = y / N * f, i = Math.floor(X), j = Math.floor(Y), u = s(X - i), v = s(Y - j), a = (p, q) => h3((p % f + f) % f, (q % f + f) % f, o);
    return mix(mix(a(i,j), a(i+1,j), u), mix(a(i,j+1), a(i+1,j+1), u), v);
  };
  const cell = (x, y, f, o) => { // Worley periódico: distância ao centro mais próximo (bolhas)
    const X = x / N * f, Y = y / N * f, i = Math.floor(X), j = Math.floor(Y); let m = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const p = ((i+a) % f + f) % f, q = ((j+b) % f + f) % f; const dx = i + a + h3(p,q,o) - X, dy = j + b + h3(p,q,o+9) - Y; m = Math.min(m, dx*dx + dy*dy); }
    return Math.sqrt(m);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    d[o]   = 255 * (tile(x,y,6,1) * .5 + tile(x,y,13,2) * .3 + tile(x,y,29,3) * .2);
    d[o+1] = 255 * (tile(x,y,32,4) * .55 + tile(x,y,71,5) * .45);
    d[o+2] = 255 * Math.max(0, 1 - cell(x,y,14,6) * 1.5);
    d[o+3] = 255 * Math.max(0, 1 - cell(x,y,40,7) * 1.35);
  }
  tex = new THREE.DataTexture(d, N, N); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  return tex;
}
