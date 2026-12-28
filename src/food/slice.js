// Corte de malha de verdade: separa os triângulos por uma superfície vertical (reta ou seguindo um traçado curvo),
// fecha o miolo dos dois lados e devolve as peças soltas. Só geometria: roda também em Node (previa/a5-slice.mjs).
import * as THREE from 'three';
const ST = 18, X = 13, F = 16;       // por vértice: pos3 normal3 uv2 cor3 aSC2 mundo3 f s
const LIP = .001, MERGE = .0012;

// Traçado no plano XZ do mundo. field(x,z) -> f (distância com sinal) e s (posição ao longo do traçado).
export function makeCurve(points, closed = false){
  let Q = points.map(p => [p[0], p[1]]);
  if (!closed) { // as pontas seguem retas até bem longe: o corte sempre atravessa a peça
    const n = Q.length, k = Math.min(n - 1, 3), ext = (a, b) => { const dx = a[0]-b[0], dz = a[1]-b[1], l = Math.hypot(dx, dz) || 1; return [a[0] + dx/l*9, a[1] + dz/l*9]; };
    Q = [ext(Q[0], Q[k]), ...Q, ext(Q[n-1], Q[n-1-k])];
    if (n === 2) Q = [Q[0], Q[3]];
  }
  const n = Q.length, m = closed ? n : n - 1, S = [0], T = [], N = [];
  for (let i = 0; i < m; i++) { const a = Q[i], b = Q[(i+1)%n], dx = b[0]-a[0], dz = b[1]-a[1], l = Math.hypot(dx, dz) || 1e-9; T.push([dx/l, dz/l, l]); N.push([dz/l, -dx/l]); S.push(S[i] + l); }
  const VN = Q.map((_, i) => { const a = N[(i - 1 + m) % m], b = N[i % m]; if (!closed && i === 0) return N[0]; if (!closed && i === n-1) return N[m-1]; const x = a[0]+b[0], z = a[1]+b[1], l = Math.hypot(x, z) || 1; return [x/l, z/l]; });
  const len = S[m], out = { f: 0, s: 0 }, at = { x: 0, z: 0, nx: 0, nz: 0, tx: 0, tz: 0 };
  return { straight: m === 1, closed, len, S, m, Q,
    field(x, z){
      let best = 1e9, bi = 0, bu = 0, ex = 0, ez = 0;
      for (let i = 0; i < m; i++) { const a = Q[i], t = T[i], px = x-a[0], pz = z-a[1]; let u = px*t[0] + pz*t[1]; u = u < 0 ? 0 : u > t[2] ? t[2] : u; const qx = px - t[0]*u, qz = pz - t[1]*u, d = qx*qx + qz*qz; if (d < best) { best = d; bi = i; bu = u; ex = qx; ez = qz; } }
      const v = bu <= 0 ? VN[bi] : bu >= T[bi][2] ? VN[(bi+1)%n] : N[bi], sg = ex*v[0] + ez*v[1];
      out.f = (sg < 0 ? -1 : 1) * Math.sqrt(best); out.s = S[bi] + bu; return out;
    },
    at(s){
      let i = 0; if (m > 1) { let lo = 0, hi = m - 1; while (lo < hi) { const c = (lo + hi + 1) >> 1; if (S[c] <= s) lo = c; else hi = c - 1; } i = lo; }
      const t = T[i], u = s - S[i], k = Math.min(1, Math.max(0, u / t[2])), a = VN[i], b = VN[(i+1)%n]; at.x = Q[i][0] + t[0]*u; at.z = Q[i][1] + t[1]*u; at.tx = t[0]; at.tz = t[1];
      const x = a[0] + (b[0]-a[0])*k, z = a[1] + (b[1]-a[1])*k, l = Math.hypot(x, z) || 1; at.nx = x/l; at.nz = z/l; return at;
    } };
}

// Dedo tremido -> traçado limpo. Se o risco se cruza, vira um recorte fechado. null = curto demais ou impossível.
export function cleanPath(raw, step = .05){
  if (raw.length < 2) return null; let P = raw.map(p => [p[0], p[1]]);
  for (let k = 0; k < 2 && P.length > 3; k++) P = P.map((p, i) => i && i < P.length-1 ? [(P[i-1][0] + 2*p[0] + P[i+1][0])/4, (P[i-1][1] + 2*p[1] + P[i+1][1])/4] : p);
  const R = [P[0]]; let last = P[0], len = 0;
  for (let i = 1; i < P.length; i++) { let d = Math.hypot(P[i][0]-last[0], P[i][1]-last[1]); while (d >= step) { const k = step/d; last = [last[0] + (P[i][0]-last[0])*k, last[1] + (P[i][1]-last[1])*k]; R.push(last); len += step; d -= step; } }
  if (Math.hypot(P.at(-1)[0]-last[0], P.at(-1)[1]-last[1]) > step*.4) R.push(P.at(-1));
  if (len < .15) return null;
  const cross = (a, b, c, d) => { const o = (p, q, r) => (q[0]-p[0])*(r[1]-p[1]) - (q[1]-p[1])*(r[0]-p[0]); return o(a,b,c)*o(a,b,d) < 0 && o(c,d,a)*o(c,d,b) < 0; };
  const area = L => { let s = 0; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i+1)%L.length]; s += a[0]*b[1] - b[0]*a[1]; } return Math.abs(s/2); };
  const loop = L => { // fechado: suaviza a emenda
    for (let k = 0; k < 3; k++) L = L.map((p, i) => { const a = L[(i-1+L.length)%L.length], b = L[(i+1)%L.length]; return [(a[0]+2*p[0]+b[0])/4, (a[1]+2*p[1]+b[1])/4]; }); return { points: L, closed: true }; };
  for (let i = 0; i < R.length-1; i++) for (let j = i+2; j < R.length-1; j++) if (cross(R[i], R[i+1], R[j], R[j+1])) { const L = R.slice(i+1, j+1); if (L.length > 5 && area(L) > .03) return loop(L); R.splice(i+1, j-i); j = i+1; }
  const gap = Math.hypot(R[0][0]-R.at(-1)[0], R[0][1]-R.at(-1)[1]); if (len > .9 && gap < .22 && area(R) > .05) return loop(R);
  // quase reto: usa a reta exata
  const a = R[0], b = R.at(-1), L = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1; let bow = 0; for (const p of R) bow = Math.max(bow, Math.abs((p[0]-a[0])*(b[1]-a[1]) - (p[1]-a[1])*(b[0]-a[0]))/L); if (bow < .03) return { points: [a, b], closed: false };
  // as pontas prolongadas não podem voltar por cima do próprio risco
  const C = makeCurve(R), q = C.Q, e = q.length-1; for (let i = 1; i < e; i++) if (i > 1 && cross(q[0], q[1], q[i], q[i+1]) || i < e-1 && cross(q[e-1], q[e], q[i], q[i+1])) return L > .3 ? { points: [a, b], closed: false } : null;
  if (cross(q[0], q[1], q[e-1], q[e])) return loop(R);
  return { points: R, closed: false };
}

class Verts { // vértices que crescem
  constructor(n){ this.a = new Float32Array(Math.max(64, n) * ST); this.n = 0; }
  add(){ if ((this.n + 1) * ST > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } return this.n++; }
  mix(i, j, t){ const k = this.add(), a = this.a, p = k*ST, q = i*ST, r = j*ST; for (let c = 0; c < F; c++) a[p+c] = a[q+c] + (a[r+c] - a[q+c]) * t; const l = Math.hypot(a[p+3], a[p+4], a[p+5]) || 1; a[p+3] /= l; a[p+4] /= l; a[p+5] /= l; return k; }
}
const _v = new THREE.Vector3();
function load(geo, W, C){
  const A = geo.attributes, n = A.position.count, V = new Verts(n + 512), a = V.a, g = (at, i, c, d = 0) => at ? at.array[i*at.itemSize + c] : d;
  for (let i = 0; i < n; i++) { const p = i*ST; for (let c = 0; c < 3; c++) { a[p+c] = g(A.position, i, c); a[p+3+c] = g(A.normal, i, c); a[p+8+c] = g(A.color, i, c, 1); } a[p+6] = g(A.uv, i, 0); a[p+7] = g(A.uv, i, 1); a[p+11] = g(A.aSC, i, 0); a[p+12] = g(A.aSC, i, 1, 1);
    _v.set(a[p], a[p+1], a[p+2]).applyMatrix4(W); a[p+13] = _v.x; a[p+14] = _v.y; a[p+15] = _v.z; }
  V.n = n; for (let i = 0; i < n; i++) sign(V, i, C); return V;
}
function sign(V, i, C){ const p = i*ST, r = C.field(V.a[p+13], V.a[p+15]); V.a[p+16] = r.f > -1e-5 && r.f < 1e-5 ? 1e-5 : r.f; V.a[p+17] = r.s; }

// Perto de um traçado curvo, quebra triângulos grandes para a borda acompanhar a curva. Decide só pela posição da aresta: vizinhos concordam.
function refine(V, tris, C, h){
  for (let pass = 0; pass < 5; pass++) {
    const mids = new Map(), out = []; let any = false; const a = () => V.a;
    const mid = (i, j) => { const k = i < j ? i*4194304 + j : j*4194304 + i; let m = mids.get(k); if (m !== undefined) return m; const A = a(), p = i*ST, q = j*ST, L = Math.hypot(A[p+13]-A[q+13], A[p+14]-A[q+14], A[p+15]-A[q+15]); m = -1; if (L > h && Math.min(Math.abs(A[p+16]), Math.abs(A[q+16])) < L) { m = V.mix(i, j, .5); sign(V, m, C); any = true; } mids.set(k, m); return m; };
    for (let t = 0; t < tris.length; t += 3) { const i = tris[t], j = tris[t+1], k = tris[t+2], x = mid(i, j), y = mid(j, k), z = mid(k, i), c = (x >= 0) + (y >= 0) + (z >= 0);
      if (!c) out.push(i, j, k); else if (c === 3) out.push(i, x, z, x, j, y, z, y, k, x, y, z);
      else if (c === 1) { if (x >= 0) out.push(i, x, k, x, j, k); else if (y >= 0) out.push(i, j, y, i, y, k); else out.push(i, j, z, z, j, k); }
      else if (x < 0) out.push(i, j, y, i, y, z, z, y, k); else if (y < 0) out.push(i, x, z, x, j, k, x, k, z); else out.push(i, x, k, x, y, k, x, j, y); }
    tris = out; if (!any) break;
  }
  return tris;
}

// parts: [{geo, open}] em coordenadas locais; W: local -> mundo. Devolve { pieces, crumbs, quads, bounds } ou null se nada foi separado.
export function slice(parts, W, C, { band = 0, softCap = 0 } = {}){
  const inv = new THREE.Matrix4().copy(W).invert(), toN = new THREE.Matrix3().setFromMatrix4(W).transpose(), segs = [], src = [], half = C.len / 2;
  let cut = false; const seg = (s0, y0, s1, y1, Ns, Ny) => { let d = s1 - s0; if (C.closed && Math.abs(d) > half) { // atravessa a emenda do traçado fechado
      if (s0 > s1) { const L = C.len, k = (L - s0) / (s1 + L - s0), y = y0 + (y1-y0)*k; seg(s0, y0, L, y, Ns, Ny); seg(0, y, s1, y1, Ns, Ny); } else seg(s1, y1, s0, y0, Ns, Ny); return; }
    if (d < 0) { let t = s0; s0 = s1; s1 = t; t = y0; y0 = y1; y1 = t; d = -d; } if (d < 1e-7) return; segs.push([s0, y0, s1, y1, Ns * -(y1-y0) + Ny * d > 0]); };
  parts.forEach((part, pi) => {
    const V = load(part.geo, W, C), I = part.geo.index; let tris = I ? Array.from(I.array) : Array.from({ length: V.n }, (_, i) => i);
    if (!C.straight) tris = refine(V, tris, C, .055);
    const side = [[], []], xs = new Map();
    const cross = (i, j) => { // i do lado +, j do lado -
      const k = i*4194304 + j; let m = xs.get(k); if (m !== undefined) return m; const A = V.a, fa = A[i*ST+F], fb = A[j*ST+F]; let lo = 0, hi = 1, t = fa / (fa - fb);
      if (!C.straight) { const p = i*ST, q = j*ST; let fl = fa, fh = fb; for (let n = 0; n < 9; n++) { const f = C.field(A[p+13] + (A[q+13]-A[p+13])*t, A[p+15] + (A[q+15]-A[p+15])*t).f; if (Math.abs(f) < 2e-6) break; if (f > 0) { lo = t; fl = f; } else { hi = t; fh = f; } t = n % 3 === 2 ? (lo+hi)/2 : lo + (hi-lo) * fl / (fl - fh); } }
      m = V.mix(i, j, t); sign(V, m, C); xs.set(k, m); return m; };
    for (let t = 0; t < tris.length; t += 3) {
      let i = tris[t], j = tris[t+1], k = tris[t+2]; const A = V.a, a = A[i*ST+F] > 0, b = A[j*ST+F] > 0, c = A[k*ST+F] > 0;
      if (a === b && b === c) { side[a ? 0 : 1].push(i, j, k); continue; }
      if (b !== a && b !== c) { const q = i; i = j; j = k; k = q; } else if (c !== a && c !== b) { const q = k; k = j; j = i; i = q; } // i = o vértice sozinho
      const lone = V.a[i*ST+F] > 0 ? 0 : 1, x1 = lone ? cross(j, i) : cross(i, j), x2 = lone ? cross(k, i) : cross(i, k), B = V.a;
      side[lone].push(i, x1, x2); side[1-lone].push(x1, j, k, x1, k, x2); if (part.open) continue; cut = true;
      const p = i*ST+X, q = j*ST+X, r = k*ST+X, ux = B[q]-B[p], uy = B[q+1]-B[p+1], uz = B[q+2]-B[p+2], vx = B[r]-B[p], vy = B[r+1]-B[p+1], vz = B[r+2]-B[p+2], nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx, l = Math.hypot(nx, ny, nz); if (l < 1e-12) continue;
      const m1 = x1*ST, m2 = x2*ST, tn = C.at(B[m1+17]); seg(B[m1+17], B[m1+14], B[m2+17], B[m2+14], (nx*tn.tx + nz*tn.tz)/l, ny/l);
    }
    src.push({ pi, V, side });
  });
  if (!cut || !segs.length) return null;

  // miolo por fatias verticais: soma as cascas sobrepostas (regra do enrolamento) e não depende de contornos perfeitos
  let ss = []; for (const g of segs) ss.push(g[0], g[2]); const s0 = segs.reduce((m, g) => Math.min(m, g[0]), 1e9), s1 = segs.reduce((m, g) => Math.max(m, g[2]), -1e9);
  if (!C.straight) for (const s of C.S) if (s > s0 && s < s1) ss.push(s);
  ss.sort((a, b) => a - b); const uq = [ss[0]]; for (const s of ss) if (s - uq.at(-1) > MERGE) uq.push(s); if (s1 > uq.at(-1)) uq.push(s1); ss = uq;
  segs.sort((a, b) => a[0] - b[0]); const quads = []; let act = [], next = 0, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < ss.length - 1; i++) {
    const a = ss[i], b = ss[i+1], m = (a+b)/2; while (next < segs.length && segs[next][0] <= m) act.push(segs[next++]); act = act.filter(g => g[2] >= m); const L = [];
    for (const g of act) { const k = (g[3]-g[1]) / (g[2]-g[0]), lo = Math.min(g[1], g[3]), hi = Math.max(g[1], g[3]), Y = s => Math.min(hi, Math.max(lo, g[1] + k*(s-g[0]))); L.push([Y(m), Y(a), Y(b), g[4]]); }
    L.sort((p, q) => p[0] - q[0]); let w = 0, st = null;
    const emit = (p, q) => { quads.push([a, b, p[1]-LIP, p[2]-LIP, q[1]+LIP, q[2]+LIP]); y0 = Math.min(y0, p[1], p[2]); y1 = Math.max(y1, q[1], q[2]); };
    for (const e of L) if (!e[3]) { if (!w++) st = e; } else if (w > 0) { if (!--w) emit(st, e); } else if (band) emit([0, e[1]-band, e[2]-band], e); // casca aberta (cabedal): só a espessura
    if (w > 0 && !band && st) { let e = null; for (const g of L) if (g[3]) e = g; if (e && e[0] > st[0]) emit(st, e); } // tampa sem emenda com a casca (melancia)
  }
  const bounds = { s0, s1, y0, y1 }, caps = [new Verts(quads.length*4), new Verts(quads.length*4)], ct = [[], []];
  for (const [a, b, p0, p1, q0, q1] of quads) for (const sd of [0, 1]) { // o lado + olha para o -, e vice-versa
    const V = caps[sd], id = [], sg = sd ? 1 : -1;
    for (const [s, y] of [[a-(i0(a)), p0], [b+(i1(b)), p1], [b+(i1(b)), q1], [a-(i0(a)), q0]]) { const c = C.at(s), k = V.add(), v = V.a, p = k*ST; _v.set(c.x, y, c.z); v[p+13] = c.x; v[p+14] = y; v[p+15] = c.z; _v.applyMatrix4(inv); v[p] = _v.x; v[p+1] = _v.y; v[p+2] = _v.z; _v.set(c.nx*sg, 0, c.nz*sg).applyMatrix3(toN).normalize(); v[p+3] = _v.x; v[p+4] = _v.y; v[p+5] = _v.z; v[p+6] = (s-s0)/(s1-s0 || 1); v[p+7] = (y-y0)/(y1-y0 || 1); v[p+8] = v[p+9] = v[p+10] = 1; v[p+11] = softCap; v[p+12] = 1; id.push(k); }
    // tangente x cima = para o lado -n; então (s, y) anti-horário olha para -n
    if (sd) ct[1].push(id[0], id[2], id[1], id[0], id[3], id[2]); else ct[0].push(id[0], id[1], id[2], id[0], id[2], id[3]);
  }
  function i0(s){ return s > s0 + 1e-6 ? LIP*.5 : 0; } function i1(s){ return s < s1 - 1e-6 ? LIP*.5 : 0; }

  // ilhas: cada lado pode ter mais de um pedaço solto
  const pieces = [], crumbs = []; let total = 0;
  for (const sd of [0, 1]) {
    const lists = src.map(o => ({ pi: o.pi, V: o.V, t: o.side[sd] })); lists.push({ pi: -1, V: caps[sd], t: ct[sd] });
    const H = .075, cells = new Map(), par = [], find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, cell = (x, y, z) => { const k = (Math.floor(x/H)+4096) * 67108864 + (Math.floor(y/H)+4096) * 8192 + Math.floor(z/H)+4096; let c = cells.get(k); if (c === undefined) { c = par.length; par.push(c); cells.set(k, c); } return c; };
    const own = lists.map(({ V, t }) => { const o = new Int32Array(t.length/3), a = V.a; for (let i = 0; i < t.length; i += 3) { const p = t[i]*ST+X, q = t[i+1]*ST+X, r = t[i+2]*ST+X, L = Math.max(Math.hypot(a[p]-a[q], a[p+1]-a[q+1], a[p+2]-a[q+2]), Math.hypot(a[r]-a[q], a[r+1]-a[q+1], a[r+2]-a[q+2]), Math.hypot(a[p]-a[r], a[p+1]-a[r+1], a[p+2]-a[r+2])), n = Math.min(40, Math.ceil(L/.07)); let c = -1;
        if (n <= 1) c = cell((a[p]+a[q]+a[r])/3, (a[p+1]+a[q+1]+a[r+1])/3, (a[p+2]+a[q+2]+a[r+2])/3);
        else for (let u = 0; u <= n; u++) for (let v = 0; v <= n-u; v++) { const e = u/n, f = v/n, g = 1-e-f, d = cell(a[p]*g + a[q]*e + a[r]*f, a[p+1]*g + a[q+1]*e + a[r+1]*f, a[p+2]*g + a[q+2]*e + a[r+2]*f); if (c < 0) c = d; else par[find(d)] = find(c); }
        o[i/3] = c; } return o; });
    for (const [k, c] of cells) for (let dx = 0; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) { if (!dx && (dy < 0 || !dy && dz <= 0)) continue; const d = cells.get(k + dx*67108864 + dy*8192 + dz); if (d !== undefined) par[find(d)] = find(c); }
    const comps = new Map();
    lists.forEach(({ V, t }, li) => { const a = V.a; for (let i = 0; i < t.length; i += 3) { const r = find(own[li][i/3]); let c = comps.get(r); if (!c) comps.set(r, c = { side: sd, vol: 0, cx: 0, cy: 0, cz: 0, A: 0, nx: 0, ny: 0, nz: 0, tris: new Map(), o: null }); let L = c.tris.get(li); if (!L) c.tris.set(li, L = []); L.push(t[i], t[i+1], t[i+2]);
        const p = t[i]*ST, q = t[i+1]*ST, s = t[i+2]*ST; c.o ??= [a[p], a[p+1], a[p+2]]; const [ox, oy, oz] = c.o, ax = a[p]-ox, ay = a[p+1]-oy, az = a[p+2]-oz, bx = a[q]-ox, by = a[q+1]-oy, bz = a[q+2]-oz, dx = a[s]-ox, dy = a[s+1]-oy, dz = a[s+2]-oz, v = (ax*(by*dz-bz*dy) + ay*(bz*dx-bx*dz) + az*(bx*dy-by*dx))/6; c.vol += v; { const ux = bx-ax, uy = by-ay, uz = bz-az, vx = dx-ax, vy = dy-ay, vz = dz-az, nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx; c.nx += nx; c.ny += ny; c.nz += nz; c.A += Math.hypot(nx, ny, nz); } c.cx += v*(ax+bx+dx)/4; c.cy += v*(ay+by+dy)/4; c.cz += v*(az+bz+dz)/4; } });
    for (const c of comps.values()) { c.lists = lists; pieces.push(c); }
  }
  for (const c of pieces) { let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const [li, L] of c.tris) { const a = c.lists[li].V.a; for (const i of L) for (let k = 0; k < 3; k++) { const v = a[i*ST+k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
    c.lo = lo; c.hi = hi; if (Math.hypot(c.nx, c.ny, c.nz) > c.A * .15) { c.loose = true; c.vol = .5 * (hi[0]-lo[0]) * (hi[1]-lo[1]) * (hi[2]-lo[2]); } total += Math.max(0, c.vol); }
  const good = []; for (const c of pieces) { const { lo, hi } = c, size = Math.max(hi[0]-lo[0], hi[1]-lo[1], hi[2]-lo[2]); (c.vol > total * .006 && size > .09 && c.tris.size ? good : crumbs).push(c); }
  if (good.length < 2) return null;
  for (const c of good) { const k = c.vol > 1e-7 && !c.loose ? 1/c.vol : 0; c.center = [0, 1, 2].map(i => Math.min(c.hi[i], Math.max(c.lo[i], k ? c.o[i] + [c.cx, c.cy, c.cz][i]*k : (c.lo[i]+c.hi[i])/2))); c.frac = c.vol / total;
    c.geos = []; for (const [li, L] of c.tris) c.geos.push({ part: c.lists[li].pi, geo: build(c.lists[li].V, L, c.center) }); delete c.tris; delete c.lists; }
  return { pieces: good, crumbs: crumbs.map(c => [(c.lo[0]+c.hi[0])/2, (c.lo[1]+c.hi[1])/2, (c.lo[2]+c.hi[2])/2]), quads, bounds };
}
function build(V, tris, c){ // compacta os vértices usados, com a origem no centro da peça
  const map = new Int32Array(V.n).fill(-1), idx = new Uint32Array(tris.length), a = V.a; let n = 0; for (let i = 0; i < tris.length; i++) { let m = map[tris[i]]; if (m < 0) m = map[tris[i]] = n++; idx[i] = m; }
  const P = new Float32Array(n*3), N = new Float32Array(n*3), U = new Float32Array(n*2), K = new Float32Array(n*3), S = new Float32Array(n*2);
  for (let i = 0; i < V.n; i++) { const m = map[i]; if (m < 0) continue; const p = i*ST; for (let k = 0; k < 3; k++) { P[m*3+k] = a[p+k] - c[k]; N[m*3+k] = a[p+3+k]; K[m*3+k] = a[p+8+k]; } U[m*2] = a[p+6]; U[m*2+1] = a[p+7]; S[m*2] = a[p+11]; S[m*2+1] = a[p+12]; }
  const g = new THREE.BufferGeometry(), B = (x, k) => new THREE.BufferAttribute(x, k); g.setAttribute('position', B(P, 3)); g.setAttribute('normal', B(N, 3)); g.setAttribute('uv', B(U, 2)); g.setAttribute('color', B(K, 3)); g.setAttribute('aSC', B(S, 2)); g.setIndex(B(n < 65536 ? new Uint16Array(idx) : idx, 1)); g.computeBoundingSphere(); return g;
}

// Colisão da peça: esferas que cabem dentro dela (as maiores primeiro) e bolinhas nas pontas; peças chatas ganham também um polígono.
export function fitBody(geos, flat){
  const S = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; // amostras da superfície: x y z nx ny nz
  for (const g of geos) { const P = g.attributes.position.array, I = g.index.array, big = I.length > 9000 ? Math.ceil(I.length/9000) : 1;
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i+k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    for (let t = 0; t < I.length; t += 3) { const a = I[t]*3, b = I[t+1]*3, c = I[t+2]*3, ux = P[b]-P[a], uy = P[b+1]-P[a+1], uz = P[b+2]-P[a+2], vx = P[c]-P[a], vy = P[c+1]-P[a+1], vz = P[c+2]-P[a+2], nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx, l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue;
      const L = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux-vx, uy-vy, uz-vz)), n = Math.min(16, Math.ceil(L/.07)); if (n <= 1) { if ((t/3) % big) continue; S.push((P[a]+P[b]+P[c])/3, (P[a+1]+P[b+1]+P[c+1])/3, (P[a+2]+P[b+2]+P[c+2])/3, nx/l, ny/l, nz/l); continue; }
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n-i; j++) { const e = i/n, f = j/n; S.push(P[a]+ux*e+vx*f, P[a+1]+uy*e+vy*f, P[a+2]+uz*e+vz*f, nx/l, ny/l, nz/l); } } }
  const ext = [0, 1, 2].map(k => (hi[k]-lo[k])/2), mid = [0, 1, 2].map(k => (hi[k]+lo[k])/2), h = Math.max(.075, Math.max(...ext)*2/7), cnt = ext.map(e => Math.max(1, Math.round(e*2/h))), cand = [];
  for (let i = 0; i < cnt[0]; i++) for (let j = 0; j < cnt[1]; j++) for (let k = 0; k < cnt[2]; k++) { const x = lo[0]+(i+.5)/cnt[0]*ext[0]*2, y = lo[1]+(j+.5)/cnt[1]*ext[1]*2, z = lo[2]+(k+.5)/cnt[2]*ext[2]*2; let b = 1e9, bi = 0; for (let s = 0; s < S.length; s += 6) { const dx = S[s]-x, dy = S[s+1]-y, dz = S[s+2]-z, d = dx*dx+dy*dy+dz*dz; if (d < b) { b = d; bi = s; } }
    if ((S[bi]-x)*S[bi+3] + (S[bi+1]-y)*S[bi+4] + (S[bi+2]-z)*S[bi+5] > 0 && b > 4e-4) cand.push([x, y, z, Math.min(Math.sqrt(b), x-lo[0]+.004, hi[0]-x+.004, y-lo[1]+.004, hi[1]-y+.004, z-lo[2]+.004, hi[2]-z+.004)]); }
  cand.sort((a, b) => b[3]-a[3]); const col = []; for (const c of cand) { if (col.length >= 14) break; if (col.every(o => Math.hypot(o[0]-c[0], o[1]-c[1], o[2]-c[2]) > o[3]*.8)) col.push(c); }
  if (!col.length) col.push([mid[0], mid[1], mid[2], Math.max(.012, Math.min(...ext)*.8)]);
  const r = Math.max(.012, Math.min(.03, Math.min(...ext)*.8)), dir = []; for (let i = 0; i < 44; i++) { const y = 1-2*(i+.5)/44, q = Math.sqrt(1-y*y), a = i*2.39996; dir.push([q*Math.cos(a), y, q*Math.sin(a)]); } for (const s of [1, -1]) for (let i = 0; i < 12; i++) { const a = i/12*Math.PI*2; dir.push([Math.sin(.2)*Math.cos(a), s*Math.cos(.2), Math.sin(.2)*Math.sin(a)]); }
  for (const [dx, dy, dz] of dir) { let b = -9, bi = 0; for (let s = 0; s < S.length; s += 6) { const d = S[s]*dx + S[s+1]*dy + S[s+2]*dz; if (d > b) { b = d; bi = s; } } let have = -9; for (const c of col) have = Math.max(have, c[0]*dx + c[1]*dy + c[2]*dz + c[3]); if (b > have + .01 && col.length < 38) col.push([S[bi]-dx*r, S[bi+1]-dy*r, S[bi+2]-dz*r, r]); }
  let hull = null; if (flat) { const pts = []; for (let s = 0; s < S.length; s += 6) pts.push([S[s], S[s+2]]); pts.sort((a, b) => a[0]-b[0] || a[1]-b[1]); const hf = L => { const o = []; for (const p of L) { while (o.length > 1 && (o.at(-1)[0]-o.at(-2)[0])*(p[1]-o.at(-2)[1]) - (o.at(-1)[1]-o.at(-2)[1])*(p[0]-o.at(-2)[0]) <= 1e-5) o.pop(); o.push(p); } o.pop(); return o; }; const poly = hf(pts).concat(hf(pts.reverse())); let A = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i+1)%poly.length]; A += a[0]*b[1]-b[0]*a[1]; } if (poly.length > 2) hull = { poly, x: ext[0], z: ext[2], y: Math.min(flat, ext[1]), y0: mid[1], area: A/2 }; }
  return { col, ext: ext.map(e => Math.max(.02, e)), hull, low: -lo[1], samples: S };
}
