// Pequenos auxiliares compartilhados pelos modelos.
import * as THREE from 'three';
import { sheet } from './geo.js';
export const TAU = Math.PI * 2;
export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const disc = (R, r, n = 10, y = 0) => { const a = [[0, y, 0, r]]; for (let i = 0; i < n; i++) a.push([Math.cos(i/n*TAU)*(R-r), y, Math.sin(i/n*TAU)*(R-r), r]); for (let i = 0; i < 6; i++) a.push([Math.cos(i/6*TAU+.3)*R*.5, y, Math.sin(i/6*TAU+.3)*R*.5, r]); return a; };
export const curve = (pts, closed) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), !!closed); return (t, o) => c.getPoint(t, o); };
export const CLEAR = { clearcoat: .55, clearcoatRoughness: .25 }, WAXY = { clearcoat: .8, clearcoatRoughness: .18 };
// folha/pétala: nasce na origem e cresce em +X
export const leaf = (l, w, k = 1) => sheet(1, 1, Math.max(4, 8*k), 4, () => .006, () => -.006, (u, v) => { const t = (u+1)/2; return [t*l, v*w*Math.pow(Math.sin(Math.PI*Math.min(.97, Math.max(.06, Math.pow(t, .75)))), .8)]; });
// contorno polar a partir da meia-largura half(x), para |x| < L
export const footprint = (half, L) => a => { let lo = 0, hi = L * 1.1; for (let i = 0; i < 18; i++) { const m = (lo+hi)/2, x = Math.cos(a)*m, z = Math.sin(a)*m; if (Math.abs(x) < L && Math.abs(z) < half(x)) lo = m; else hi = m; } return Math.max(lo, .05); };
