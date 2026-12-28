// Ruídos periódicos em CPU -> texturas 2D/3D reutilizadas por fogo, líquidos, partículas e sujeira.
function rng(seed){ return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
export function makeNoise2(period, seed = 7){
  const r = rng(seed), g = new Float32Array(period * period); for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const m = v => ((v % period) + period) % period, x0 = m(xi), x1 = m(xi + 1), y0 = m(yi) * period, y1 = m(yi + 1) * period;
    return (g[y0 + x0] * (1 - fx) + g[y0 + x1] * fx) * (1 - fy) + (g[y1 + x0] * (1 - fx) + g[y1 + x1] * fx) * fy;
  };
}
export function fbmTile(size, base, oct, seed){
  const out = new Float32Array(size * size); let amp = 1, tot = 0, p = base;
  for (let o = 0; o < oct; o++, amp *= .5, p *= 2){
    const n = makeNoise2(p, seed + o * 13); tot += amp;
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) out[i] += amp * n(x / size * p, y / size * p);
  }
  let lo = 9, hi = -9; for (const v of out){ if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}
let tex2, tex3;
export function noiseTexture2D(THREE){
  if (tex2) return tex2;
  const S = 128, a = fbmTile(S, 4, 4, 11), b = fbmTile(S, 4, 4, 91), c = fbmTile(S, 8, 3, 37), d = fbmTile(S, 16, 2, 53), u = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++){ u[i * 4] = a[i] * 255; u[i * 4 + 1] = b[i] * 255; u[i * 4 + 2] = c[i] * 255; u[i * 4 + 3] = d[i] * 255; }
  tex2 = new THREE.DataTexture(u, S, S, THREE.RGBAFormat); tex2.wrapS = tex2.wrapT = THREE.RepeatWrapping;
  tex2.magFilter = THREE.LinearFilter; tex2.minFilter = THREE.LinearMipmapLinearFilter; tex2.generateMipmaps = true; tex2.needsUpdate = true;
  return tex2;
}
export function noiseTexture3D(THREE){
  if (tex3) return tex3;
  const S = 32, u = new Uint8Array(S * S * S * 2), f = new Float32Array(S * S * S * 2);
  for (let ch = 0; ch < 2; ch++){
    let amp = 1;
    for (let o = 0, p = 4; o < 3; o++, p *= 2, amp *= .5){
      const r = rng(5 + ch * 77 + o * 19), g = new Float32Array(p * p * p); for (let i = 0; i < g.length; i++) g[i] = r();
      const at = (x, y, z) => g[(z % p) * p * p + (y % p) * p + (x % p)], sm = t => t * t * (3 - 2 * t), L = (a, b, t) => a + (b - a) * t;
      for (let z = 0, i = ch; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, i += 2){
        const X = x / S * p, Y = y / S * p, Z = z / S * p, a = X | 0, b = Y | 0, c = Z | 0, fx = sm(X - a), fy = sm(Y - b), fz = sm(Z - c);
        f[i] += amp * L(L(L(at(a, b, c), at(a + 1, b, c), fx), L(at(a, b + 1, c), at(a + 1, b + 1, c), fx), fy),
                        L(L(at(a, b, c + 1), at(a + 1, b, c + 1), fx), L(at(a, b + 1, c + 1), at(a + 1, b + 1, c + 1), fx), fy), fz);
      }
    }
  }
  for (let i = 0; i < f.length; i++) u[i] = Math.max(0, Math.min(255, ((f[i] / 1.75 - .5) * 1.7 + .5) * 255));
  tex3 = new THREE.Data3DTexture(u, S, S, S); tex3.format = THREE.RGFormat; tex3.type = THREE.UnsignedByteType;
  tex3.wrapS = tex3.wrapT = tex3.wrapR = THREE.RepeatWrapping; tex3.minFilter = tex3.magFilter = THREE.LinearFilter; tex3.unpackAlignment = 1; tex3.needsUpdate = true;
  return tex3;
}
