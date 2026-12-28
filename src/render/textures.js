// Texturas procedurais (sem imagens externas). Tudo ladrilhável, gerado uma vez e compartilhado.
import * as THREE from 'three';

const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const mod = (a, n) => ((a % n) + n) % n;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// ruído de valor periódico (px,py = período em células)
export function vnoise(x, y, px, py, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const x0 = mod(xi, px), x1 = mod(xi + 1, px), y0 = mod(yi, py), y1 = mod(yi + 1, py);
  return mix(mix(hash(x0, y0, s), hash(x1, y0, s), u), mix(hash(x0, y1, s), hash(x1, y1, s), u), v);
}
export function fbm(u, v, px, py, oct = 4, s = 0) {
  let a = 0.5, r = 0, n = 0;
  for (let i = 0; i < oct; i++) { r += a * vnoise(u * px, v * py, px, py, s + i * 17); n += a; a *= 0.5; px *= 2; py *= 2; }
  return r / n;
}
// distância à célula mais próxima (Worley periódico)
export function worley(u, v, p, s = 0) {
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y); let d = 9;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const cx = mod(xi + i, p), cy = mod(yi + j, p);
    const dx = xi + i + hash(cx, cy, s) - x, dy = yi + j + hash(cx, cy, s + 9) - y;
    d = Math.min(d, dx * dx + dy * dy);
  }
  return Math.min(1, Math.sqrt(d));
}

function finish(data, size, srgb) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
const clamp8 = v => v < 0 ? 0 : v > 1 ? 255 : v * 255;

// fn(u,v,out) preenche out = {r,g,b,h,rough}; devolve {map, normalMap, roughnessMap}
export function makeSurface(size, strength, fn) {
  const n = size * size, col = new Uint8Array(n * 4), nor = new Uint8Array(n * 4), rou = new Uint8Array(n * 4), h = new Float32Array(n);
  const o = { r: 1, g: 1, b: 1, h: 0, rough: 0.5 };
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    fn(x / size, y / size, o);
    col[i * 4] = clamp8(o.r); col[i * 4 + 1] = clamp8(o.g); col[i * 4 + 2] = clamp8(o.b); col[i * 4 + 3] = 255;
    rou[i * 4 + 1] = clamp8(o.rough); rou[i * 4] = rou[i * 4 + 2] = rou[i * 4 + 3] = 255; h[i] = o.h;
  }
  const k = strength * size / 512;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const dx = (h[y * size + (x + 1) % size] - h[y * size + (x + size - 1) % size]) * k * 50;
    const dy = (h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x]) * k * 50;
    const l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    nor[i * 4] = clamp8(-dx * l * 0.5 + 0.5); nor[i * 4 + 1] = clamp8(-dy * l * 0.5 + 0.5); nor[i * 4 + 2] = clamp8(l * 0.5 + 0.5); nor[i * 4 + 3] = 255;
  }
  return { map: finish(col, size, true), normalMap: finish(nor, size), roughnessMap: finish(rou, size) };
}

const cache = new Map();
const once = (k, f) => cache.get(k) || (cache.set(k, f()), cache.get(k));

// R = fbm, G = grão fino, B = bolhas (Worley), A = manchas largas
export const noiseTex = () => once('noise', () => {
  const S = 256, d = new Uint8Array(S * S * 4);
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
    const u = x / S, v = y / S;
    d[i] = clamp8((fbm(u, v, 6, 6, 5, 3) - 0.5) * 1.7 + 0.5);
    d[i + 1] = clamp8(fbm(u, v, 48, 48, 2, 8));
    d[i + 2] = clamp8(1 - worley(u, v, 14, 5) * 1.25);
    d[i + 3] = clamp8((fbm(u, v, 3, 3, 3, 21) - 0.5) * 2 + 0.5);
  }
  return finish(d, S);
});

// Zellige: azulejo artesanal esmaltado. 8x8 por repetição; cada peça com tom e inclinação próprios.
export const tileTex = (size = 1024) => once('tile' + size, () => makeSurface(size, 0.55, (u, v, o) => {
  const N = 8, tx = Math.floor(u * N), ty = Math.floor(v * N), fx = u * N - tx, fy = v * N - ty;
  const a = hash(tx, ty, 1), b = hash(tx, ty, 2), c = hash(tx, ty, 3), d = hash(tx, ty, 4);
  const wob = (vnoise(u * 40, v * 40, 40, 40, 5) - 0.5) * 0.02;
  const e = Math.min(fx, 1 - fx, fy, 1 - fy) + wob, m = smooth(0.022, 0.05, e);
  const w = fbm(u, v, 14, 14, 3, 11), pool = smooth(0.02, 0.2, e);
  const t = 0.62 + a * 0.5 + (w - 0.5) * 0.45, k = b < 0.13 ? 0.55 : 1;
  const r = mix(0.10, 0.17, c) * t * k, g = mix(0.33, 0.42, a) * t * k, bl = mix(0.33, 0.40, d) * t * k;
  o.r = mix(0.52, r + (1 - pool) * 0.05, m); o.g = mix(0.47, g + (1 - pool) * 0.06, m); o.b = mix(0.40, bl + (1 - pool) * 0.05, m);
  o.rough = mix(0.95, 0.09 + w * 0.12, m);
  o.h = m * 0.30 + smooth(0.03, 0.16, e) * 0.10 + m * ((fx - 0.5) * (c - 0.5) + (fy - 0.5) * (d - 0.5)) * 0.42 + w * 0.13 * m;
}));

// Mármore creme com veios
export const marbleTex = (size = 1024) => once('marble' + size, () => makeSurface(size, 0.02, (u, v, o) => {
  const q = fbm(u, v, 4, 4, 5, 31), q2 = fbm(u, v, 3, 3, 4, 47);
  const s = fbm(mod(u + q * 0.35, 1), mod(v + q2 * 0.35, 1), 4, 4, 5, 71), s2 = fbm(mod(u + q2 * 0.3, 1), mod(v + q * 0.3, 1), 7, 7, 4, 91);
  const vein = Math.pow(1 - Math.min(1, Math.abs(s - 0.5) * 13), 2) * smooth(0.35, 0.6, q), fine = Math.pow(1 - Math.min(1, Math.abs(s2 - 0.5) * 24), 2) * 0.35;
  const cloud = (q - 0.5) * 0.16, k = Math.min(1, vein * 0.75 + fine);
  o.r = mix(0.83 + cloud, 0.42, k); o.g = mix(0.795 + cloud, 0.34, k); o.b = mix(0.735 + cloud, 0.27, k);
  o.rough = 0.2 + q * 0.14 + k * 0.1; o.h = -k * 0.4;
}));

// Madeira: veio ao longo de U
export const woodTex = (size = 512) => once('wood' + size, () => makeSurface(size, 0.10, (u, v, o) => {
  const warp = fbm(u, v, 2, 5, 4, 7), g = fbm(u, v, 3, 70, 3, 13), ring = 0.5 + 0.5 * Math.sin((v * 7 + warp * 2.6) * Math.PI * 2);
  const pore = smooth(0.66, 0.85, vnoise(u * 18, v * 240, 18, 240, 19)), t = ring * 0.45 + g * 0.55;
  o.r = mix(0.50, 0.78, t) - pore * 0.08; o.g = mix(0.31, 0.55, t) - pore * 0.07; o.b = mix(0.17, 0.34, t) - pore * 0.05;
  o.rough = 0.42 + g * 0.2 + pore * 0.15; o.h = t * 0.2 - pore * 0.22;
}));

// Inox escovado ao longo de U (cor quase branca, para tingir pelo material)
export const brushedTex = (size = 512) => once('brushed' + size, () => makeSurface(size, 0.035, (u, v, o) => {
  const a = vnoise(u * 5, v * 512, 5, 512, 3), b = vnoise(u * 11, v * 230, 11, 230, 5), sm = fbm(u, v, 4, 4, 4, 23), t = a * 0.6 + b * 0.4;
  o.r = o.g = o.b = 0.92 + (t - 0.5) * 0.07; o.rough = 0.62 + (t - 0.5) * 0.24 + (sm - 0.5) * 0.6; o.h = t * 0.45;
}));

// Ferro fundido / granulado
export const castTex = (size = 256) => once('cast' + size, () => makeSurface(size, 0.13, (u, v, o) => {
  const a = fbm(u, v, 40, 40, 3, 3), b = fbm(u, v, 6, 6, 3, 9); o.r = o.g = o.b = 0.75 + b * 0.4; o.rough = 0.7 + (b - 0.5) * 0.5; o.h = a;
}));

// Esponja: furos
export const spongeTex = (size = 256) => once('sponge', () => makeSurface(size, 0.5, (u, v, o) => {
  const w = Math.min(worley(u, v, 9, 3) * 1.1, worley(u, v, 22, 7) * 1.7), h = smooth(0.18, 0.5, w), f = fbm(u, v, 40, 40, 2, 4);
  const k = 0.45 + 0.55 * h + (f - 0.5) * 0.2; o.r = k; o.g = k * (0.9 + 0.1 * h); o.b = k * (0.75 + 0.25 * h); o.rough = 0.95; o.h = h * 0.8 + f * 0.2;
}));

export const scourTex = (size = 256) => once('scour', () => makeSurface(size, 0.6, (u, v, o) => {
  const a = 1 - Math.abs(fbm(u, v, 24, 24, 3, 3) - 0.5) * 5, b = fbm(u, v, 60, 60, 2, 7), k = 0.45 + a * 0.3 + b * 0.4; o.r = o.g = o.b = k; o.rough = 0.9; o.h = a * 0.5 + b;
}));

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export const blobTex = () => once('blob', () => canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,.95)'); r.addColorStop(0.5, 'rgba(0,0,0,.7)'); r.addColorStop(0.75, 'rgba(0,0,0,.25)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
}));

// Entardecer desfocado, visto pela janela
export const outsideTex = () => once('outside', () => canvasTex(512, 512, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, '#7fa6c9'); s.addColorStop(0.35, '#f1d3a4'); s.addColorStop(0.58, '#ffc070'); s.addColorStop(0.72, '#c98a4a'); s.addColorStop(1, '#3d4a24');
  g.fillStyle = s; g.fillRect(0, 0, w, h);
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const sun = g.createRadialGradient(150, 270, 5, 150, 270, 210); sun.addColorStop(0, 'rgba(255,250,225,1)'); sun.addColorStop(0.2, 'rgba(255,225,160,.8)'); sun.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = sun; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w, e = Math.abs(x / w - 0.42), y = h * (0.92 - rnd() * (0.18 + e * 0.75)), q = 10 + rnd() * 34, l = 20 + rnd() * 30;
    const c = g.createRadialGradient(x, y, 0, x, y, q); const col = `${60 + rnd() * 70 | 0},${70 + rnd() * 60 | 0},${l | 0}`;
    c.addColorStop(0, `rgba(${col},.55)`); c.addColorStop(0.8, `rgba(${col},.4)`); c.addColorStop(1, `rgba(${col},0)`); g.fillStyle = c; g.fillRect(x - q, y - q, q * 2, q * 2);
  }
  for (let i = 0; i < 50; i++) { const x = rnd() * w, y = h * (0.35 + rnd() * 0.6), q = 4 + rnd() * 13; g.fillStyle = `rgba(255,${200 + rnd() * 40 | 0},140,${0.08 + rnd() * 0.22})`; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
}));
