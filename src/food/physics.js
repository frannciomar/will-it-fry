// Corpos rígidos feitos de esferas, resolvidos por impulsos sequenciais. Mundo: 1 = 10 cm.
// Colide com frigideira cinemática (piso, parede, borda), bancada, grade do fogão, pia e entre corpos.
import * as THREE from 'three';
import { BURNER, SINK, ANCHORS, BOARD, counterY, counterOf } from '../core/config.js';

export const G = 32;                    // mais leve que a Terra nesta escala: dá tempo de curtir o voo
const MAXC = 700, ITER = 7, SLOP = .004, SPEC = .03;
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _n = V(), _lp = V(), _r = V(), _vr = V(), _t = V(), _im = V(), _sv = V(), _q = new THREE.Quaternion();

// distância de um ponto a um polígono convexo no plano XZ (0 = dentro); guarda em _pg o ponto mais próximo
const _pg = [0, 0];
function polyGap(poly, x, z){
  let inside = true, best = 1e9; _pg[0] = x; _pg[1] = z; let bx = x, bz = z;
  for (let i = 0, n = poly.length; i < n; i++) { const a = poly[i], b = poly[i+1 < n ? i+1 : 0], ex = b[0]-a[0], ez = b[1]-a[1], px = x-a[0], pz = z-a[1]; if (ex*pz - ez*px >= 0) continue; inside = false; const t = Math.max(0, Math.min(1, (px*ex + pz*ez) / (ex*ex + ez*ez || 1))), qx = a[0]+ex*t, qz = a[1]+ez*t, d = (x-qx)*(x-qx) + (z-qz)*(z-qz); if (d < best) { best = d; bx = qx; bz = qz; } }
  if (inside) return 0; _pg[0] = bx; _pg[1] = bz; return Math.sqrt(best);
}
export class Body {
  constructor(mass, spheres, ext, o = {}){
    this.p = V(); this.q = new THREE.Quaternion(); this.v = V(); this.w = V(); this.m = new THREE.Matrix3();
    this.pan = false; this.panT = 9; this.contactT = 9; this.groundT = 9; this.grace = 0; this.kin = false;
    this.mu = o.mu ?? .5; this.e = o.e ?? .12; this.roll = o.roll ?? 1.2; this.stick = 0; this.hit = 0; this.hitPan = false; this.noRot = !!o.noRot;
    this.corr = V(); this.gscale = 1; this.still = 0;
    this.setShape(mass, spheres, ext, o.hull);
  }
  setShape(mass, spheres, ext, hull){
    this.hull = hull || null; this.over = false;
    this.mass = mass; this.im = 1 / mass; this.n = spheres.length;
    this.loc = new Float32Array(this.n * 4); this.wr = new Float32Array(this.n * 3); this.above = new Uint8Array(this.n);
    let rad = 0; this.out = new Uint8Array(this.n); // esferas fora da chapa analítica (sinos, alças, cabos)
    if (hull) spheres.forEach((s, i) => { this.out[i] = (hull.poly ? polyGap(hull.poly, s[0], s[2]) > .02 : hull.round ? Math.hypot(s[0]/hull.x, s[2]/hull.z) > 1.02 : Math.abs(s[0]) > hull.x + .02 || Math.abs(s[2]) > hull.z + .02) || Math.abs(s[1] - (hull.y0 || 0)) + s[3] > hull.y + .04 ? 1 : 0; });
    spheres.forEach((s, i) => { this.loc.set(s, i * 4); rad = Math.max(rad, Math.hypot(s[0], s[1], s[2]) + s[3]); });
    this.rad = rad; this.baseRad = rad; this.scale = 1;
    const [x, y, z] = ext, k = mass * .42;            // inércia um pouco inflada = giro mais legível
    this.ii = V().set(1 / (k * (y*y + z*z) + .004), 1 / (k * (x*x + z*z) + .004), 1 / (k * (x*x + y*y) + .004));
    if (this.noRot) this.ii.set(0, 0, 0);
    this.sync();
  }
  sync(){ // rotação -> matriz e braços das esferas no mundo
    const q = this.q, e = this.m.elements, x = q.x, y = q.y, z = q.z, w = q.w;
    e[0] = 1-2*(y*y+z*z); e[1] = 2*(x*y+z*w); e[2] = 2*(x*z-y*w); e[3] = 2*(x*y-z*w); e[4] = 1-2*(x*x+z*z); e[5] = 2*(y*z+x*w); e[6] = 2*(x*z+y*w); e[7] = 2*(y*z-x*w); e[8] = 1-2*(x*x+y*y);
    const L = this.loc, W = this.wr, s = this.scale;
    for (let i = 0; i < this.n; i++) {
      const a = L[i*4]*s, b = L[i*4+1]*s, c = L[i*4+2]*s;
      W[i*3] = e[0]*a + e[3]*b + e[6]*c; W[i*3+1] = e[1]*a + e[4]*b + e[7]*c; W[i*3+2] = e[2]*a + e[5]*b + e[8]*c;
    }
  }
  iiMul(v, out){ // I^-1 (mundo) * v
    const e = this.m.elements, x = (e[0]*v.x + e[1]*v.y + e[2]*v.z) * this.ii.x, y = (e[3]*v.x + e[4]*v.y + e[5]*v.z) * this.ii.y, z = (e[6]*v.x + e[7]*v.y + e[8]*v.z) * this.ii.z;
    return out.set(e[0]*x + e[3]*y + e[6]*z, e[1]*x + e[4]*y + e[7]*z, e[2]*x + e[5]*y + e[8]*z);
  }
}

class Contact {
  constructor(){ this.a = null; this.b = null; this.n = V(); this.ra = V(); this.rb = V(); this.vs = V(); this.jt = V(); }
}

export function createWorld(){
  const bodies = [], C = Array.from({ length: MAXC }, () => new Contact());
  let nc = 0;
  // pose da frigideira: anterior, atual e interpolada no subpasso
  const P = { pan: null, p0: V(), q0: new THREE.Quaternion(), p1: V(), q1: new THREE.Quaternion(), p: V(), q: new THREE.Quaternion(), qi: new THREE.Quaternion(), v: V(), w: V(), dv: V(), pv: V(), up: V().set(0,1,0), fresh: true, oil: 0, id: null };
  const _s = V(), _c1 = V(), _c2 = V();

  function add(a, b, n, pen, ra, rb, vs, mu, e){
    if (nc >= MAXC) return null;
    const c = C[nc++]; c.a = a; c.b = b; c.n.copy(n); c.pen = pen; c.ra.copy(ra); if (b) c.rb.copy(rb);
    if (vs) c.vs.copy(vs); else c.vs.set(0,0,0);
    c.mu = mu; c.jn = 0; c.jt.set(0,0,0); c.lift = 0;
    velAt(c, _vr); const vn = _vr.dot(n);
    c.vn0 = vn; c.bias = pen < 0 ? pen * c.hinv : 0;
    if (vn < -1.1) c.bias = Math.max(c.bias, -e * vn);
    _c1.crossVectors(c.ra, n); a.iiMul(_c1, _c2); let k = a.im + _c2.cross(c.ra).dot(n);
    if (b) { _c1.crossVectors(c.rb, n); b.iiMul(_c1, _c2); k += b.im + _c2.cross(c.rb).dot(n); }
    c.k = 1 / k; return c;
  }
  function velAt(c, out){
    out.crossVectors(c.a.w, c.ra).add(c.a.v).sub(c.vs);
    if (c.b) { _t.crossVectors(c.b.w, c.rb).add(c.b.v); out.sub(_t); }
    return out;
  }
  function impulse(c, j){
    c.a.v.addScaledVector(j, c.a.im); _c1.crossVectors(c.ra, j); c.a.iiMul(_c1, _c2); c.a.w.add(_c2);
    if (c.b) { c.b.v.addScaledVector(j, -c.b.im); _c1.crossVectors(c.rb, j); c.b.iiMul(_c1, _c2); c.b.w.sub(_c2); }
  }

  function panContacts(b, hinv){
    const pan = P.pan; if (!pan) return;
    _s.subVectors(b.p, P.p); const R = pan.radius + b.rad + .6;
    if (_s.lengthSq() > R * R) { b.above.fill(0); return; }
    const mu = b.mu * (1 - .72 * Math.min(1, P.oil * 1.6)) * (1 + (P.oil < .12 ? b.stick : 0));
    const wh = pan.wallHeight || .4;
    _lp.copy(_s).applyQuaternion(P.qi); b.over = _lp.y > -.1 && pan.contains(_lp.x, _lp.z);
    for (let i = 0; i < b.n; i++) {
      const r = b.loc[i*4+3] * b.scale;
      _r.set(b.wr[i*3], b.wr[i*3+1], b.wr[i*3+2]);
      _lp.copy(b.p).add(_r).sub(P.p).applyQuaternion(P.qi);
      const inside = pan.contains(_lp.x, _lp.z), fl = inside ? pan.floorAt(_lp.x, _lp.z) : 0, dy = _lp.y - fl;
      if (inside && dy > -.02) b.above[i] = 1; else if (dy < -1.2 || (!inside && _lp.y < 0)) b.above[i] = 0;
      if (inside && b.above[i] && dy - r < SPEC) {
        // normal do piso (wok e barro são curvos)
        const e = .05, sx = (pan.floorAt(_lp.x + e, _lp.z) - pan.floorAt(_lp.x - e, _lp.z)) / (2*e), sz = (pan.floorAt(_lp.x, _lp.z + e) - pan.floorAt(_lp.x, _lp.z - e)) / (2*e);
        _n.set(isFinite(sx) ? -THREE.MathUtils.clamp(sx,-1.5,1.5) : 0, 1, isFinite(sz) ? -THREE.MathUtils.clamp(sz,-1.5,1.5) : 0).normalize();
        const pen = r - dy * _n.y; if (pen > -SPEC) push(b, pen, r, mu, b.e, hinv, true);
      }
      // parede e borda. A normal sai do deslocamento, seja qual for a convenção de nx/nz.
      if (b.over && _lp.y > wh - .02 && _lp.y < wh + .45) {
        // centro de massa dentro: a borda funciona como funil e a peça escorrega para dentro, sem atravessar a parede
        const cl = pan.clampInside(_lp.x, _lp.z, r); let dx = cl.x - _lp.x, dz = cl.z - _lp.z; const d = Math.hypot(dx, dz), slack = Math.max(0, _lp.y - wh) * 1.1;
        if (cl.hit && d > slack && d > 1e-5) { _n.set(dx/d * .74, .67, dz/d * .74).normalize(); push(b, Math.min(.3, (d - slack) * .74), r, .12, b.e * .5, hinv, true); }
      } else if (_lp.y < wh + r && _lp.y > -.4) {
        const cl = pan.clampInside(_lp.x, _lp.z, r); let dx = cl.x - _lp.x, dz = cl.z - _lp.z, d = Math.hypot(dx, dz);
        if (cl.hit && d > 1e-5) {
          dx /= d; dz /= d; const dist = r - d; // distância até a parede (negativa = do lado de fora)
          if (_lp.y <= wh && (b.above[i] || b.pan)) {
            if (d < .9) { _n.set(dx * .95, .3, dz * .95).normalize(); push(b, d * .95, r, mu * .6, b.e, hinv, true); }
          } else if (_lp.y > wh) { // apoiado na borda
            const ox = dx * dist, oy = _lp.y - wh, oz = dz * dist, L = Math.hypot(ox, oy, oz);
            if (L < r && L > 1e-4) { _n.set(ox/L, oy/L, oz/L); push(b, r - L, r, mu * .7, b.e, hinv, true); }
          } else if (dist < 0 && -dist < r + .07) { _n.set(-dx, .15, -dz).normalize(); push(b, r + .07 + dist, r, .3, .1, hinv, false); }
        }
      }
    }
  }
  function push(b, pen, r, mu, e, hinv, inside){ // _n em espaço local da frigideira -> contato no mundo
    _n.applyQuaternion(P.q); _a.copy(_r).addScaledVector(_n, -r);
    _b.copy(b.p).add(_a).sub(P.p); _sv.crossVectors(P.w, _b).add(P.v);
    const L = _sv.length(); if (L > 22) _sv.multiplyScalar(22 / L);
    if (b.grace > 0) { // acabou de ser arremessada: a frigideira acompanha, mas não dá um segundo empurrão
      if (inside && pen > 0) { b.p.addScaledVector(_n, pen); if (_n.y < .9) { const vn = b.v.dot(_n); if (vn < 0) b.v.addScaledVector(_n, -vn); } }
      return;
    }
    // sacudir com a mão lança pouco; quem lança de verdade é o toss()
    if (_sv.y > 5.5) _sv.y = 5.5;
    if (nc < MAXC) C[nc].hinv = hinv;
    const c = add(b, null, _n, pen, _a, null, _sv, mu, e);
    if (c && pen > -.012 && inside) { b.panT = 0; b.contactT = 0; if (-c.vn0 > b.hit) { b.hit = -c.vn0; b.hitPan = true; } }
  }
  const NY = V().set(0,1,0);
  function groundY(x, z){
    if (Math.abs(x - SINK.x) < SINK.halfW && Math.abs(z - SINK.z) < SINK.halfD) return SINK.y;
    const px = x - ANCHORS.plate.x, pz = z - ANCHORS.plate.z; if (px*px + pz*pz < .8) return ANCHORS.plate.y + .09;
    return counterY(x, z);
  }
  function worldContacts(b, hinv){
    if (b.p.y - b.rad > 1.2) return;
    for (let i = 0; i < b.n; i++) {
      const r = b.loc[i*4+3] * b.scale; _r.set(b.wr[i*3], b.wr[i*3+1], b.wr[i*3+2]);
      const x = b.p.x + _r.x, y = b.p.y + _r.y, z = b.p.z + _r.z; let gy = groundY(x, z);
      const bx = x - BURNER.x, bz = z - BURNER.z; if (bx*bx + bz*bz < 2.4 && y > .2) gy = .4; // grade de ferro
      const pen = gy + r - y;
      if (pen > -SPEC) {
        if (nc < MAXC) C[nc].hinv = hinv;
        _a.copy(_r); _a.y -= r; const c = add(b, null, NY, Math.min(pen, .5), _a, null, null, b.mu * 1.1, b.e);
        if (c && pen > -.012) { b.groundT = 0; b.contactT = 0; if (-c.vn0 > b.hit) { b.hit = -c.vn0; b.hitPan = false; } }
      }
    }
    // borda da pia: não deixa atravessar a cuba
    if (b.p.y < 0 && Math.abs(b.p.x - SINK.x) < SINK.halfW + .3) {
      const mx = SINK.halfW - b.rad * .5, mz = SINK.halfD - b.rad * .5;
      const cx = THREE.MathUtils.clamp(b.p.x, SINK.x - mx, SINK.x + mx), cz = THREE.MathUtils.clamp(b.p.z, SINK.z - mz, SINK.z + mz);
      if (cx !== b.p.x) { b.p.x = cx; b.v.x *= -.2; } if (cz !== b.p.z) { b.p.z = cz; b.v.z *= -.2; }
    }
  }
  function pairContacts(a, b, hinv){
    _s.subVectors(a.p, b.p); const R = a.rad + b.rad; if (_s.lengthSq() > R * R) return;
    if (a.hull || b.hull) { if (b.hull) hullContacts(a, b, hinv); if (a.hull) hullContacts(b, a, hinv); }
    const some = !!(a.hull || b.hull);
    for (let i = 0; i < a.n; i++) for (let j = 0; j < b.n; j++) {
      if (some && !(a.out[i] || b.out[j])) continue;
      const ra = a.loc[i*4+3] * a.scale, rb = b.loc[j*4+3] * b.scale;
      const dx = _s.x + a.wr[i*3] - b.wr[j*3], dy = _s.y + a.wr[i*3+1] - b.wr[j*3+1], dz = _s.z + a.wr[i*3+2] - b.wr[j*3+2], d2 = dx*dx + dy*dy + dz*dz, rr = ra + rb;
      if (d2 > rr * rr || d2 < 1e-8) continue;
      const d = Math.sqrt(d2); _n.set(dx/d, dy/d, dz/d);
      _a.set(a.wr[i*3], a.wr[i*3+1], a.wr[i*3+2]).addScaledVector(_n, -ra); _b.set(b.wr[j*3], b.wr[j*3+1], b.wr[j*3+2]).addScaledVector(_n, rb);
      if (nc < MAXC) C[nc].hinv = hinv;
      const c = add(a, b, _n, Math.min(rr - d, .12), _a, _b, null, .3, Math.min(a.e, b.e));
      if (c) touch(a, b);
    }
  }

  // quem está dormindo só acorda com uma batida de verdade ou se ficou enterrado
  function wake(b, by){ let deep = 0; for (let i = nc-1; i >= 0 && (C[i].a === b || C[i].b === b); i--) deep = Math.max(deep, C[i].pen); if (by.v.lengthSq() > .05 || deep > .02) b.still = 0; }
  function touch(a, b){ a.contactT = 0; b.contactT = 0; if (a.panT > .05 && b.panT < .1) a.panT = .04; if (b.panT > .05 && a.panT < .1) b.panT = .04; }
  // esferas de a contra a chapa (caixa ou disco elíptico) de b: comidas planas não são furadas pelas vizinhas
  function hullContacts(a, b, hinv){
    const h = b.hull, k = b.scale, e = b.m.elements;
    for (let i = 0; i < a.n; i++) {
      const r = a.loc[i*4+3] * a.scale, wx = a.p.x + a.wr[i*3] - b.p.x, wy = a.p.y + a.wr[i*3+1] - b.p.y, wz = a.p.z + a.wr[i*3+2] - b.p.z;
      const x = e[0]*wx + e[1]*wy + e[2]*wz, y = e[3]*wx + e[4]*wy + e[5]*wz - (h.y0 || 0)*k, z = e[6]*wx + e[7]*wy + e[8]*wz, hx = h.x*k, hy = h.y*k, hz = h.z*k;
      let cx, cy = Math.max(-hy, Math.min(hy, y)), cz;
      if (h.poly) { polyGap(h.poly, x/k, z/k); cx = _pg[0]*k; cz = _pg[1]*k; } else if (h.round) { const q = Math.hypot(x/hx, z/hz), f = q > 1 ? 1/q : 1; cx = x*f; cz = z*f; } else { cx = Math.max(-hx, Math.min(hx, x)); cz = Math.max(-hz, Math.min(hz, z)); }
      let nx = x-cx, ny = y-cy, nz = z-cz, d = Math.hypot(nx, ny, nz), pen;
      if (d > r) continue;
      if (d < 1e-5) { ny = y >= 0 ? 1 : -1; nx = nz = 0; cy = hy * ny; pen = hy - Math.abs(y) + r; } else { nx /= d; ny /= d; nz /= d; pen = r - d; }
      cy += (h.y0 || 0)*k; _n.set(e[0]*nx + e[3]*ny + e[6]*nz, e[1]*nx + e[4]*ny + e[7]*nz, e[2]*nx + e[5]*ny + e[8]*nz);
      _a.set(a.wr[i*3], a.wr[i*3+1], a.wr[i*3+2]).addScaledVector(_n, -r); _b.set(e[0]*cx + e[3]*cy + e[6]*cz, e[1]*cx + e[4]*cy + e[7]*cz, e[2]*cx + e[5]*cy + e[8]*cz);
      if (nc < MAXC) C[nc].hinv = hinv;
      if (add(a, b, _n, Math.min(pen, .2), _a, _b, null, .3, Math.min(a.e, b.e))) touch(a, b);
    }
  }

  function step(h, pre){
    const hinv = 1 / h; nc = 0;
    for (const b of bodies) {
      if (b.kin) { b.still = 0; continue; }
      if (b.still > .6) { b.groundT = b.contactT = 0; continue; } // dormindo na bancada
      if (b.grace > 0) b.grace -= h;
      b.v.y -= G * h * b.gscale; b.panT += h; b.contactT += h; b.groundT += h;
      if (pre) pre(b, h);
      // carga: a frigideira leva a comida junto quando o jogador a desloca de lado
      if (b.pan && b.grace <= 0) { b.v.x += P.dv.x * .7; b.v.z += P.dv.z * .7; }
    }
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]; if (b.kin) continue; const zz = b.still > .6;
      if (!zz) { panContacts(b, hinv); worldContacts(b, hinv); }
      for (let j = i + 1; j < bodies.length; j++) { const o = bodies[j]; if (o.kin || zz && o.still > .6) continue; const n0 = nc; pairContacts(b, o, hinv); if (nc > n0) { if (zz) wake(b, o); else if (o.still > .6) wake(o, b); } }
    }
    for (let it = 0; it < ITER; it++) for (let i = 0; i < nc; i++) {
      const c = C[i]; velAt(c, _vr);
      const vn = _vr.dot(c.n); let dj = (c.bias - vn) * c.k; const j0 = c.jn; c.jn = Math.max(0, j0 + dj); dj = c.jn - j0;
      if (dj) impulse(c, _im.copy(c.n).multiplyScalar(dj));
      if (c.jn > 0) { // atrito de Coulomb
        velAt(c, _vr); _vr.addScaledVector(c.n, -_vr.dot(c.n));
        _im.copy(c.jt); c.jt.addScaledVector(_vr, -c.k * .8); const L = c.jt.length(), mx = c.mu * c.jn; if (L > mx) c.jt.multiplyScalar(mx / L);
        _im.subVectors(c.jt, _im); impulse(c, _im);
      }
    }
    for (const b of bodies) b.corr.set(0,0,0);
    for (let i = 0; i < nc; i++) {
      const c = C[i]; let rem = c.pen - SLOP - c.a.corr.dot(c.n); if (c.b) rem += c.b.corr.dot(c.n);
      if (rem <= 0) continue;
      if (c.b) { const s = c.a.im + c.b.im; c.a.corr.addScaledVector(c.n, rem * .45 * c.a.im / s); c.b.corr.addScaledVector(c.n, -rem * .45 * c.b.im / s); }
      else c.a.corr.addScaledVector(c.n, rem * .5);
    }
    for (const b of bodies) {
      if (b.kin) continue;
      if (b.still > .6) { b.v.set(0,0,0); b.w.set(0,0,0); if (b.corr.lengthSq() > 1e-6) { b.p.add(b.corr); b.still = 0; } continue; }
      if (b.groundT < .03 && b.panT > .1 && counterOf(b.p.x, b.p.z)) { const k = Math.exp(-7*h); b.v.x *= k; b.v.z *= k; b.w.multiplyScalar(k); const ex = b.p.x - BOARD.x, ez = b.p.z - BOARD.z, m = .22; if (Math.abs(ex) < BOARD.halfW && Math.abs(ez) < BOARD.halfD) { if (Math.abs(ex) > BOARD.halfW - m && ex * b.v.x > 0) b.v.x = 0; if (Math.abs(ez) > BOARD.halfD - m && ez * b.v.z > 0) b.v.z = 0; } b.still = b.v.lengthSq() < .012 && b.w.lengthSq() < .06 ? b.still + h : 0; } else b.still = 0; // madeira segura a comida: nada sai rolando da tábua
      const cont = b.contactT < .03;
      if (cont) { // atrito de rolamento relativo à superfície
        const k = Math.exp(-b.roll * h * (b.v.lengthSq() < .15 ? 4 : 1)); _sv.set(0,0,0); if (b.panT < .03) _sv.copy(P.w);
        b.w.sub(_sv).multiplyScalar(k).add(_sv);
        if (b.panT < .03) { const f = Math.exp(-.5 * h); b.v.x = P.v.x + (b.v.x - P.v.x) * f; b.v.z = P.v.z + (b.v.z - P.v.z) * f; }
      }
      const W = b.w.length(); if (W > 26) b.w.multiplyScalar(26 / W);
      const S = b.v.length(); if (S > 40) b.v.multiplyScalar(40 / S);
      b.p.addScaledVector(b.v, h).add(b.corr);
      if (W > 1e-5) { _q.set(b.w.x*h*.5, b.w.y*h*.5, b.w.z*h*.5, 0).multiply(b.q); b.q.set(b.q.x+_q.x, b.q.y+_q.y, b.q.z+_q.z, b.q.w+_q.w).normalize(); }
      if (!isFinite(b.p.x + b.p.y + b.p.z + b.q.w)) { b.p.copy(P.p); b.p.y += 1; b.v.set(0,0,0); b.w.set(0,0,0); b.q.identity(); } // rede de segurança
      b.sync();
    }
  }

  const _dq = new THREE.Quaternion(), _sc = V();
  return {
    bodies, P,
    setPan(pan, oil){
      if (!pan) { P.pan = null; return; }
      pan.group.updateWorldMatrix(true, false);
      pan.group.matrixWorld.decompose(P.p1, P.q1, _sc);
      if (P.pan !== pan || P.p1.distanceToSquared(P.p) > 16) { P.p.copy(P.p1); P.q.copy(P.q1); P.v.set(0,0,0); P.w.set(0,0,0); } // troca/teleporte
      P.pan = pan; P.oil = oil;
    },
    update(dt, pre){
      const n = Math.max(1, Math.ceil(dt * 200)), h = dt / n;
      P.p0.copy(P.p); P.q0.copy(P.q); P.pv.copy(P.v);
      // velocidade média do quadro, constante nos subpassos
      if (P.pan) {
        P.v.subVectors(P.p1, P.p0).divideScalar(dt);
        _dq.copy(P.q0).invert().premultiply(P.q1); if (_dq.w < 0) _dq.set(-_dq.x,-_dq.y,-_dq.z,-_dq.w);
        P.w.set(_dq.x, _dq.y, _dq.z).multiplyScalar(2 / dt);
        P.dv.subVectors(P.v, P.pv).divideScalar(n);
      }
      for (let i = 1; i <= n; i++) {
        if (P.pan) { P.p.lerpVectors(P.p0, P.p1, i / n); P.q.slerpQuaternions(P.q0, P.q1, i / n); P.qi.copy(P.q).invert(); P.up.set(0,1,0).applyQuaternion(P.q); }
        step(h, pre);
      }
    }
  };
}
