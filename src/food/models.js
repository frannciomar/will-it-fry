// Modelos procedurais das comidas. getModel(id, quality) -> { parts:[{geo, mat}], col, ext, faces, ... }
// G: modelo GLB já carregado (glb.js) que substitui as partes procedurais; colisão, faces e comportamento são os mesmos.
// col: esferas de colisão [x,y,z,r]. faces: 2 (cima/baixo), 4 (em volta do eixo X) ou 6 (todo lado).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { n3, fbm, rng } from './noise.js';
import { C, M, part, join, sculpt, ball, lathe, tube, slab, sheet, rrect, planar, canvasTex } from './geo.js';
import { TAU, sm, disc, curve, leaf, WAXY, CLEAR } from './shapes.js';
import { JUNK } from './modelsJunk.js';
const PI = Math.PI, { sin, cos, abs, max, min, pow, sqrt, hypot } = Math;

// Ovos: s = tamanho da clara, t = espessura, y = raio da gema; r,h = casca inteira.
export const EGGS = { egg: { s: 1, t: 1, y: .215, r: .235, h: .31 }, ostrichegg: { s: 1.42, t: 1.7, y: .37, r: .5, h: .6 } };
function friedEgg(k, E){ // frito; a casca é montada em eggShell
    const S = E.s, H = E.t, R = a => S*(.60 + .085*sin(a*2+.6) + .05*sin(a*3+2.1) + .035*sin(a*5+.4) + .02*sin(a*11));
    const w = slab(R, (x,z,r) => H*(.035 + .055*Math.exp(-pow(hypot(x/S-.03,z/S+.02)/.30,4)) + .02*(n3(x*6,z*6)-.5)*(1-r) + .012*sm(.8,1,r)), () => -.035*H, { na: 72*k, nr: 16*k, pow: 7 });
    const white = part(w, (x,y,z,o) => o.set(0xfffdf6).lerp(C(0xf3efe2), n3(x*5,z*5,3)*.6), (x,y,z) => { const r = hypot(x,z)/R(Math.atan2(z,x)); return [1, .72 + .75*sm(.72,1,r)]; });
    const y = sculpt(ball(E.y, 30*k*Math.sqrt(S), 20*k*Math.sqrt(S)), v => { v.y = v.y > 0 ? v.y*(S > 1 ? .66 : .82) : v.y*.2; v.x += .03*S; v.z -= .02*S; v.y += .05*H; });
    return { parts: [
      { geo: white, mat: { roughness: .28, transparent: true, gold: 0xb87527, brown: 0x4d260b, par: [.72,.045,.5,.05], physical: { clearcoat: .7, clearcoatRoughness: .2 } } },
      { geo: part(y, C(0xff9d0a), [.3,.42]), mat: { roughness: .12, gold: 0xf0a02c, brown: 0x9a5a16, par: [.75,0,0,.03], physical: { clearcoat: 1, clearcoatRoughness: .06 } } }
    ], col: [[0,0,0,.05*H], ...Array.from({ length: 16 }, (_,i) => { const a = i/16*TAU, r = R(a)-.045*H; return [cos(a)*r,0,sin(a)*r,.045*H]; }), ...disc(.5*S,.05*H,S > 1 ? 9 : 6)], ext: [.62*S,.06*H,.62*S], faces: 2, flop: S > 1 ? .7 : 1, mu: .32 };
}
const FOOD = {
  egg: k => friedEgg(k, EGGS.egg), ostrichegg: k => friedEgg(k, EGGS.ostrichegg),
  pastel(k){
    const d = (u,v) => min((1-abs(u))*.74, (1-abs(v))*.47), rim = .1;
    const top = (u,v) => { const e = d(u,v), side = (1-abs(u))*.74 < (1-abs(v))*.47; return e < rim ? .026 + .016*sin((side ? v*.47 : u*.74)*62)*sm(0,.03,e) : .03 + .16*pow(sm(rim,.40,e),.6) + .012*(n3(u*5,v*4)-.5); };
    const g = sheet(.74,.47, 74*k, 46*k, top, (u,v) => -top(u,v)*.92);
    return { parts: [{ geo: part(g, (x,y,z,o) => o.set(0xf4dfae).lerp(C(0xffefcc), n3(x*4,z*4)*.7), (x,y,z) => { const e = min(.74-abs(x), .47-abs(z)); return [sm(.1,.3,e), 1.12 - .2*sm(0,.12,e)]; }),
      mat: { roughness: .55, gold: 0xd9912f, brown: 0x6a3410, par: [.95,.12,0,.35], physical: { clearcoat: .25, clearcoatRoughness: .4 } } }],
      col: [-.62,-.2,.2,.62].flatMap(x => [-.36,0,.36].map(z => [x,0,z, abs(x)<.4&&!z ? .14 : .07])), ext: [.74,.15,.47], faces: 2 };
  },
  riceball(k){
    const r = rng(5), core = part(sculpt(ball(.345, 34*k, 24*k), v => v.multiplyScalar(1 + .09*(fbm(v.x*6+9,v.y*6,v.z*6)-.5))), C(0xf0e4c4));
    const a = [core], N = Math.round(210*k), gr = new THREE.SphereGeometry(1, 6, 4);
    for (let i = 0; i < N; i++) { const y = 1-2*(i+.5)/N, t = i*2.39996+r()*.4, q = sqrt(1-y*y), green = r() < .13, orange = !green && r() < .06;
      a.push(part(gr.clone(), green ? C(0x3f7d22) : orange ? C(0xe2701c) : C(0xfff8e6).multiplyScalar(.88+.12*r()), [0, .95+.25*r()], M(q*cos(t)*.35, y*.35, q*sin(t)*.35, r()*3, r()*3, r()*3, green?.028:.052, green?.012:.021, green?.022:.023))); }
    return { parts: [{ geo: join(a), mat: { roughness: .6, gold: 0xc9832c, brown: 0x5b2c0d, par: [.9,.05,0,.4] } }], col: [[0,0,0,.375]], ext: [.37,.37,.37], faces: 6, roll: 2.2, e: .2 };
  },
  corn(k){
    const rows = 14, cols = 25, L = .8, prof = t => .245*pow(max(0,1-pow(abs(t*2-1.02),6)),.35)*(1-.18*t) + .015;
    const g = tube((t,o) => o.set((t*2-1)*L, 0, 0), (t,a) => { const u = abs(sin(a*rows/2)), v = abs(sin(t*cols*PI)); return prof(t) * (.86 + .15*pow(u,.45)*pow(v,.45)); }, cols*Math.max(4,Math.round(6*k)), rows*Math.max(4,Math.round(6*k)));
    const a = [part(g, (x,y,z,o) => { const t = x/L*.5+.5, q = Math.atan2(z,y), id = n3(Math.floor(t*cols)*3.1, Math.floor(q/TAU*rows)*2.7, 4), h = hypot(y,z)/prof(t); o.set(0xffc21f).lerp(C(0xffe06a), id*.8).multiplyScalar(.45+.55*sm(.86,.97,h)); }),
      part(new THREE.CylinderGeometry(.1,.075,.16,14), C(0xb7c46a), [0,.8], M(-L-.05,0,0,0,0,PI/2))];
    for (let i = 0; i < 6; i++) a.push(part(leaf(.42,.1,k), (x,y,z,o) => o.set(0x7fae3a).lerp(C(0xd4db8a), sm(-.75,-1,x)), [0,1.2], M(-L-.06,0,0,i/6*TAU,0,0).multiply(M(0,.1,0,0,0,.32))));
    return { parts: [{ geo: join(a), mat: { side: 2, roughness: .32, gold: 0xd98a1c, brown: 0x4a2308, par: [.72,.02,0,.12], physical: CLEAR } }], col: [-.72,-.5,-.25,0,.25,.5,.72].map((x,i) => [x,0,0,i===6?.18:.225]), ext: [.85,.235,.235], faces: 4, roll: 1.6, e: .16 };
  },
  fish(k){ // deitado: cabeça em +X, dorso em -Z
    const hz = t => .30*pow(sin(PI*pow(min(1,max(0,t*.93+.07)),.78)),.75) *(.35+.65*sqrt(sm(0,.16,t))) + .012, path = (t,o) => o.set(.74 - t*1.28, 0, .02*sin(t*PI));
    const bodyG = tube(path, (t,a) => { const w = hz(t), th = w*.56, c = cos(a), s = sin(a); return 1/sqrt(c*c/(th*th) + s*s/(w*w)); }, 54*k, 30*k);
    const f = (x,y,z,o) => { const w = hz((.74-x)/1.28), v = z/w; o.set(0x3f6273).lerp(C(0xa9bcc2), sm(-.95,-.15,v)).lerp(C(0xf0ebe0), sm(-.05,.6,v));
      if (x > .36) o.lerp(C(0x7d8f92), .35); if (abs(x-.36-.06*cos(v*2)) < .016) o.multiplyScalar(.35);
      if (abs(v+.1) < .05 && x < .34) o.multiplyScalar(.8); };
    const P = [part(planar(bodyG,.5,.5), f)];
    const fin = (n, pts, m, c1) => part(sheet(1,1,n*k+3,7,()=>.012,()=>-.012,(u,v)=>pts((u+1)/2,(v+1)/2)), (x,y,z,o) => o.set(c1).multiplyScalar(.7+.4*abs(sin(Math.atan2(z,x+.2)*40))), [0,1.35], m);
    P.push(fin(12, (u,v) => { const s = v*2-1; return [-.52 - u*(.36 - .16*(1-abs(s))), s*(.05 + u*.33)]; }, null, 0x5d7f8b));
    P.push(fin(12, (u,v) => [-.37 + u*.55, -.24 - v*(.17*sin(PI*pow(u,.6)) + .01) + .04*(1-u)], null, 0x4d7180));
    P.push(fin(8, (u,v) => [-.36 + u*.24, .17 + v*(.13*sin(PI*pow(u,.6))+.01) + .05*u], null, 0xa9b6b4));
    for (const s of [1,-1]) P.push(fin(8, (u,v) => [.02 + u*.27 + .05*pow(v*2-1,2)*(1-u), (v-.5)*(.06+.17*pow(sin(PI*pow(1-u,.8)),.7))+.075], M(0, s*.155, 0, s*.12, 0, s*-.1), 0x8fa3a6));
    for (const g of P.slice(1)) g.attributes.uv.array.fill(.95); // nadadeiras sem escamas
    const eye = []; for (const s of [1,-1]) eye.push(part(ball(.052,16,10), C(0xf4e9c8), [0,.5], M(.53, s*.122, -.055, s*-.3,0,0, 1.1,.6,1.1)), part(ball(.032,14,8), C(0x0a0a0c), [0,.3], M(.535, s*.148, -.06, s*-.3,0,0, 1,.5,1)));
    eye.push(part(tube(curve([[.69,.05,.03],[.735,0,.035],[.69,-.05,.03]]), () => .016, 10, 6), C(0x8d5a4c)));
    const map = canvasTex('fish', 512, 512, (c,w) => { c.fillStyle = '#fff'; c.fillRect(0,0,w,w); const s = 24; for (let i = 0; i < 24; i++) for (let j = 24; j >= -1; j--) { const x = i*s*.8, y = j*s + (i%2)*s/2; if (x > w*.84) continue; const g = c.createRadialGradient(x+4,y,2,x,y,s*.66); g.addColorStop(0,'#fff'); g.addColorStop(.7,'#dfe4e6'); g.addColorStop(.93,'#7d898e'); g.addColorStop(1,'#aab4b8'); c.fillStyle = g; c.beginPath(); c.arc(x,y,s*.62,0,TAU); c.fill(); } });
    return { parts: [{ geo: join(P), mat: { map, side: 2, roughness: .3, metalness: .12, gold: 0xc98432, brown: 0x59290c, par: [.82,.07,0,.2], physical: { clearcoat: .5, clearcoatRoughness: .25 } } },
      { geo: join(eye), mat: { roughness: .12, gold: 0xe8dcc0, par: [.5,0,0,0] } }],
      col: [[.55,0,0,.1],[.3,0,-.1,.14],[.3,0,.12,.14],[.05,0,-.13,.15],[.05,0,.13,.15],[-.2,0,0,.14],[-.45,0,0,.07],[-.78,0,.24,.03],[-.78,0,-.24,.03]], ext: [.85,.15,.32], faces: 2, flop: .35 };
  },
  carrot(k){
    const L = .62, rad = t => .165*pow(max(0,1-t),.52)*sm(-.02,.05,t)+.006;
    const g = tube((t,o) => o.set(-L*.75 + t*1.3, .02*sin(t*5), .015*sin(t*7)), (t,a) => rad(t)*(1 - .07*pow(abs(sin(t*46+sin(a*2)*1.2)),14) + .05*(n3(t*9,cos(a)*1.5,sin(a)*1.5)-.5)), 74*k, 22*k);
    const a = [part(g, (x,y,z,o) => { const t = (x+L*.75)/1.3; o.set(0xff7a12).lerp(C(0xe85a06), n3(x*16,y*5,z*5)*.8).lerp(C(0x9a6a1e), .55*sm(.06,0,t)); })], r = rng(3);
    for (let i = 0; i < 9; i++) { const q = i/9*TAU, s = .5+.6*r(), l = .3+.18*r(), P = curve([[-L*.75+.02,cos(q)*.03,sin(q)*.03],[-L*.75-l*.5,cos(q)*.07*s,sin(q)*.09*s],[-L*.75-l,cos(q)*.10*s,sin(q)*.19*s]]); a.push(part(tube(P, t => .012*(1-t*.6), 8, 5), C(0x6da832), [0,1.4]));
      const p = new THREE.Vector3(); for (let j = 2; j < 7; j++) { P(j/6, p); for (const d of [-1,1]) a.push(part(leaf(.09+.03*r(),.03,.5), C(0x3f8a22).multiplyScalar(.8+.5*r()), [0,1.6], M(p.x,p.y,p.z, r()-.5, PI-d*.9, r()-.5))); } }
    return { parts: [{ geo: join(a), mat: { roughness: .42, side: 2, gold: 0xd0681a, brown: 0x4f2208, par: [.55,.02,0,.2], physical: CLEAR } }], col: [[-.42,0,0,.15],[-.25,0,0,.145],[-.05,0,0,.13],[.15,0,0,.115],[.35,0,0,.09],[.55,0,0,.055],[.72,0,0,.03]], ext: [.78,.15,.15], faces: 4, roll: 1.6, e: .2 };
  },
  broccoli(k){
    const a = [], st = (P, r0, r1) => a.push(part(tube(curve(P), t => r0+(r1-r0)*t, 10, 12), (x,y,z,o) => o.set(0xb9d383).lerp(C(0x8fb95a), n3(x*9,y*9,z*9))));
    st([[-.5,0,0],[-.25,0,0],[-.02,0,0]],.125,.13); a.push(part(ball(.123,14,8), C(0xdce8b4), [0,1], M(-.5,0,0,0,0,0,.25,1,1)));
    const heads = [[.2,0,0,.27],[.1,.2,.12,.2],[.12,-.16,.2,.2],[.1,-.2,-.12,.2],[.12,.13,-.22,.2],[.33,.17,-.02,.19],[.33,-.08,.17,.19],[.33,-.1,-.15,.19],[.02,.03,.32,.17],[.02,-.03,-.33,.17]];
    for (const [x,y,z,s] of heads) { st([[-.1,y*.2,z*.2],[x*.4,y*.7,z*.7],[x,y,z]],.06,.07);
      const g = sculpt(new THREE.IcosahedronGeometry(s, Math.round(9*k)), v => { const q = pow(n3(v.x*38+x*9,v.y*38,v.z*38+z*7),1.2), w = n3(v.x*13+x*5,v.y*13+4,v.z*13+z*9); v.multiplyScalar(1 + .17*(w-.5) + .18*(q-.35)); });
      a.push(part(g, (X,Y,Z,o) => o.set(0x1c4d12).lerp(C(0x5e9e2e), sm(.86,1.14,hypot(X,Y,Z)/s)), [0,1.15]).translate(x,y,z)); }
    return { parts: [{ geo: join(a), mat: { roughness: .7, gold: 0x8a7a1e, brown: 0x33210a, par: [.62,.01,0,.45] } }], col: [[-.5,0,0,.12],[-.3,0,0,.12],[.2,0,0,.36],[.05,.2,.14,.19],[.05,-.17,.22,.19],[.05,-.2,-.12,.19],[.05,.14,-.24,.19],[0,.02,.33,.15],[0,-.02,-.34,.15]], ext: [.48,.4,.42], faces: 4, roll: 3 };
  },
  pepper(k){
    const g = sculpt(ball(.44, 56*k, 36*k), v => { const l = v.length(), a = Math.atan2(v.z,v.y), x = v.x/l, q = hypot(v.y,v.z)/l; v.multiplyScalar(.96 + .085*pow(abs(cos(a*2)),.7)*q); v.x *= 1.12; if (x < 0) v.x += .23*pow(max(0,1-q),1.3); else v.x -= .09*pow(max(0,1-q),1.6); const tp = 1 - .16*sm(-.1,.5,v.x); v.y *= tp; v.z *= tp; });
    const a = [part(g, (x,y,z,o) => o.set(0xd1130c).lerp(C(0xf03a14), n3(x*3+1,y*3,z*3)*.55).lerp(C(0x3d7a1c), .7*sm(-.2,-.3,x)*sm(.16,.05,hypot(y,z)))),
      part(tube(curve([[-.22,0,0],[-.38,.01,0],[-.52,.05,.02],[-.6,.11,.02]]), t => t<.2 ? .1-.27*t : .045+.02*sm(.7,1,t), 20, 10), C(0x4f8f28), [0,1.1])];
    return { parts: [{ geo: join(a), mat: { roughness: .22, gold: 0x9c2f0c, brown: 0x2e0d06, par: [.5,.05,0,.04], physical: WAXY } }], col: [[.05,0,0,.41],[-.2,.13,.13,.27],[-.2,-.13,.13,.27],[-.2,.13,-.13,.27],[-.2,-.13,-.13,.27],[-.52,.04,.02,.05]], ext: [.5,.43,.43], faces: 4, roll: 2.6 };
  },
  onion(k){
    const a = [], h = .1; let i = 0;
    for (const [R,w] of [[.5,.05],[.4,.042],[.305,.04],[.21,.036],[.115,.034]]) { const wob = (i++)*1.7, outer = i === 1, g = tube((t,o) => { const q = t*TAU, r = R*(1+.025*sin(q*2+wob)+.015*sin(q*3+wob*2)); o.set(cos(q)*r, .012*sin(q*2+wob), sin(q)*r); }, (t,an) => 1/pow(pow(abs(cos(an))/h,3.2)+pow(abs(sin(an))/w,3.2),1/3.2), 72*k, 14, true);
      a.push(part(g, (x,y,z,o) => { const d = hypot(x,z)/R; o.set(0xf6f3e2).lerp(C(0xe3ecc6), .5*n3(x*9,y*9,z*9)); if (d > 1.035) o.lerp(C(outer ? 0x8a2a5c : 0xc58bb0), outer ? .95 : .55); }, [0,.9+.2*(i%2)])); }
    return { parts: [{ geo: join(a), mat: { roughness: .25, gold: 0xc47a26, brown: 0x4f240a, par: [.8,.01,.12,.06], transparent: true, physical: CLEAR } }], col: disc(.54,.09,10), ext: [.55,.1,.55], faces: 2, flop: .4 };
  },
  bacon(k){
    const g = sheet(.8,.2, 72*k, 16, () => .018, () => -.018, (u,v,x,z) => [x + .02*n3(v*4+9,1)*Math.sign(u), z*(1+.12*sin(u*5)+.1*(n3(u*6+9,v>0?1:5)-.5)) + .025*sin(u*4+1)]); planar(g,.84,.25);
    const map = canvasTex('bacon', 1024, 256, (c,w,h) => { const im = c.createImageData(w,h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x/w, v = y/h + .05*sin(u*7) + .06*(fbm(u*9,y/h*3)-.5); let f = sm(.12,.18,v)*(1-sm(.40,.46,v)) + sm(.60,.64,v)*(1-sm(.80,.86,v)); f = min(1, f*(.78+.5*fbm(u*22,v*16))); const g = fbm(u*50,v*9), i = (y*w+x)*4; im.data[i] = 250-90*f+10*g; im.data[i+1] = 222-168*f+18*g; im.data[i+2] = 200-142*f+14*g; im.data[i+3] = 255; } c.putImageData(im,0,0); });
    return { parts: [{ geo: part(g, C(map ? 0xffffff : 0xc86a58), (x,y,z) => [1, 1+.3*sm(.12,.2,abs(z))]), mat: { map, roughness: .3, side: 2, gold: 0xb14a1e, brown: 0x3d1206, par: [.72,.05,0,.15], physical: CLEAR } }], col: [-.74,-.5,-.25,0,.25,.5,.74].flatMap(x => [[x,0,-.13,.035],[x,0,.13,.035]]), ext: [.8,.04,.2], faces: 2, flop: 1, wave: .075, mu: .4 };
  },
  sausage(k){
    const P = (t,o) => o.set((t*2-1)*.72, 0, .16*(1-pow(t*2-1,2))-.08), g = tube(P, (t,a) => .165*pow(max(0,1-pow(abs(t*2-1),9)),.5)*(1+.03*(n3(t*14,cos(a)*2,sin(a)*2)-.5))+.012, 90*k, 34*k), a = [part(g, (x,y,z,o) => { o.set(0xb5472f).lerp(C(0xd8745a), n3(x*14,y*14,z*14)*.7); o.lerp(C(0xf0c0a6), .75*sm(.66,.8,n3(x*22+30,y*22+30,z*22+30))); })];
    for (const s of [1,-1]) { a.push(part(sculpt(ball(.05,12,8), v => { const q = Math.atan2(v.y,v.z); v.multiplyScalar(1+.25*sin(q*5+v.x*40)); v.x *= 1.3; }), C(0xc98a70), [0,1.3], M(s*.755,0,-.085))); a.push(part(tube(curve([[s*.72,.02,-.075],[s*.735,.045,-.12],[s*.735,-.045,-.12],[s*.72,-.03,-.05],[s*.72,.03,-.05]]), () => .01, 20, 5), C(0xf2ead8), [0,1.2])); }
    return { parts: [{ geo: join(a), mat: { roughness: .3, gold: 0x8f3216, brown: 0x340d05, par: [.7,.07,0,.08], physical: WAXY } }], col: [-.62,-.38,-.13,.13,.38,.62].map(x => [x,0,.16*(1-pow(x/.72,2))-.08,.155]), ext: [.76,.16,.2], faces: 2, roll: 2 };
  },
  pancake(k){
    const R = a => .80 + .010*sin(a*3+1) + .006*sin(a*7), g = slab(R, (x,z) => .055+.012*(n3(x*4,z*4)-.5), () => -.055, { na: 72*k, nr: 16*k, pow: 9 });
    return { parts: [{ geo: part(g, (x,y,z,o) => o.set(0xf7e3ad).lerp(C(0xfff0c8), n3(x*8,z*8)*.8), (x,y,z) => { const r = hypot(x,z)/.8; return [1, 1 - .55*sm(.90,1,r) + .12*sm(.75,.88,r)]; }), mat: { roughness: .62, gold: 0xc27a2c, brown: 0x5a2b0d, par: [.93,.035,0,.12] } }], col: disc(.8,.055,12), ext: [.8,.055,.8], faces: 2, flop: 1.2, mu: .35 };
  },
  shrimp(k){
    const P = (t,o) => { const a = -.35 + t*4.1, R = .27 - .05*t; o.set(cos(a)*R, 0, sin(a)*R); }, rad = t => .125*pow(1-t*.78,.8)*sm(-.06,.07,t);
    const a = [part(tube(P, (t,an) => rad(t)*(.94+.09*pow(abs(sin(t*PI*7)),.4)), 76*k, 16), (x,y,z,o) => { const t = (Math.atan2(z,x)+.35+TAU)%TAU/4.1; o.set(0x9fb0ac).lerp(C(0xd9d6cc), .5+.5*sin(t*PI*14)).lerp(C(0xd98a78), .25+.3*sm(.8,1,t)); })];
    const e = new THREE.Vector3(); P(1,e); const dir = -.35+4.1+PI/2;
    for (const s of [-.55,-.2,.2,.55]) a.push(part(leaf(.17,.05,.7), C(0xe8806a), [0,1.2], M(e.x+cos(dir)*.02, 0, e.z+sin(dir)*.02, 0, -dir+s, s*.4)));
    for (let i = 0; i < 6; i++) { const q = .2+i*.42, R = .2; for (const s of [1,-1]) a.push(part(tube(curve([[cos(q)*R,s*.04,sin(q)*R],[cos(q)*(R-.07),s*.075,sin(q)*(R-.07)],[cos(q+.2)*(R-.12),s*.06,sin(q+.2)*(R-.12)]]), t => .011*(1-t*.6), 6, 5), C(0xe49a86), [0,1.4])); }
    P(0,e); for (const s of [1,-1]) a.push(part(tube(curve([[e.x,s*.04,e.z],[e.x+.12,s*.075,e.z-.18],[e.x-.05,s*.085,e.z-.38],[e.x-.25,s*.06,e.z-.44]]), t => .009*(1-t*.7), 16, 5), C(0xd86f5a), [0,1.5]), part(ball(.026,10,8), C(0x08080a), [0,.2], M(e.x,s*.078,e.z+.04)));
    return { parts: [{ geo: join(a), mat: { side: 2, curlXZ: true, roughness: .26, gold: 0xf5763f, brown: 0x7a2c10, par: [.72,.02,.15,.05], transparent: true, physical: CLEAR } }], col: [-.2,.45,1.1,1.75,2.4,3.05,3.7].map((q,i) => [cos(q)*.25,0,sin(q)*.25,.11-.008*i]), ext: [.36,.11,.36], faces: 2 };
  },
  steak(k){
    const R = a => .70 + .13*cos(a) - .12*cos(a*2+.5) + .05*sin(a*3+.4) + .015*sin(a*9), g = slab(R, (x,z) => .125+.02*(fbm(x*5,z*5)-.5), () => -.125, { na: 84*k, nr: 18*k, pow: 8 }); planar(g,.95,.95);
    const map = canvasTex('steak', 512, 512, (c,w) => { const im = c.createImageData(w,w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const u = x/w*2-1, v = y/w*2-1, rr = hypot(u,v)*.95/R(Math.atan2(v,u)), X = u*5, Y = v*5, wx = fbm(X*1.2,Y*1.2)*2.4, vein = 1-abs(fbm(X*1.3+wx,Y*1.3+wx*.6)-.5)*2; let f = sm(.93,.985,vein)*.75; f = max(f, sm(.84+.05*fbm(u*4,v*4),.90,rr)*sm(.35,-.35,v+u*.4)); const fib = fbm(u*30,v*8), i = (y*w+x)*4; im.data[i] = 178+66*f+26*(fib-.5); im.data[i+1] = 34+188*f+18*(fib-.5); im.data[i+2] = 34+158*f+16*(fib-.5); im.data[i+3] = 255; } c.putImageData(im,0,0); });
    return { parts: [{ geo: part(g, C(map ? 0xffffff : 0xb02a28)), mat: { map, roughness: .36, gold: 0x6b4426, brown: 0x2c1207, par: [.94,.05,0,.5], physical: { clearcoat: .35, clearcoatRoughness: .35 } } }], col: disc(.74,.12,10).map(s => [s[0]*1.02+.05,0,s[2]*.95,s[3]]), ext: [.85,.125,.78], faces: 2, mu: .5, e: .06 };
  },
  cheese(k){
    const h = (u,v) => .12*pow(max(0,1-pow(max(abs(u),abs(v)),16)),.4)+.012, body = sheet(.42,.17, 40*k, 18*k, h, (u,v) => -h(u,v));
    const a = part(body, (x,y,z,o) => { o.set(0xfdf6dd).lerp(C(0xf3e4b4), n3(x*7,y*7,z*7)*.7); if (n3(x*26,y*26,z*26) > .8) o.multiplyScalar(.86); }, [1,1]);
    const stick = part(tube((t,o) => o.set(.2+t*.72,0,0), t => .026*(1-.7*sm(.93,1,t)), 24, 10), (x,y,z,o) => o.set(0xd9b17a).multiplyScalar(.85+.25*n3(x*5,y*60,z*60)), [0,.7]);
    return { parts: [{ geo: a, mat: { roughness: .4, gold: 0xd08a2a, brown: 0x5d2b0b, par: [.86,.06,0,.1], physical: { clearcoat: .3, clearcoatRoughness: .3 } } }, { geo: stick, mat: { roughness: .8, par: [.5,0,0,.1], gold: 0x9a6428 } }], col: [-.32,-.1,.1,.32].flatMap(x => [[x,.03,-.08,.09],[x,.03,.08,.09],[x,-.03,-.08,.09],[x,-.03,.08,.09]]).concat([[.6,0,0,.03],[.88,0,0,.03]]), ext: [.42,.12,.17], faces: 2, melt: .5 };
  },
  banana(k){
    const P = (t,o) => { const a = (t-.5)*1.75; o.set(sin(a)*.72, 0, (cos(a)-.86)*.72); }, rad = t => { const u = t*2-1; return .145*pow(max(0,1-pow(abs(u),4.5)),.6) + (u > 0 ? .028 : .035); };
    const a = [part(tube(P, (t,a) => rad(t)*(1+.055*cos(a*5)), 84*k, 35), (x,y,z,o) => { o.set(0xffd52b).lerp(C(0xe9c01c), n3(x*8,y*8,z*8)*.6).lerp(C(0x9fb03a), sm(-.38,-.55,x)*.5).lerp(C(0x3a2a14), sm(.50,.57,x)); o.lerp(C(0x7a4d16), .7*sm(.76,.86,n3(x*15+30,y*15+30,z*15+30))); }),
      part(tube(curve([[-.52,0,-.16],[-.6,.005,-.26],[-.64,.01,-.36]]), t => .038+.012*sm(.6,1,t), 10, 8), (x,y,z,o) => o.set(0xb9a93a).lerp(C(0x4d3a1a), sm(-.31,-.35,z)))];
    return { parts: [{ geo: join(a), mat: { roughness: .42, gold: 0xb8661a, brown: 0x3a1a08, par: [.82,.05,0,.05], physical: CLEAR } }], col: [.08,.24,.4,.6,.76,.92].map(t => { const p = P(t,new THREE.Vector3()) || (() => { const v = new THREE.Vector3(); P(t,v); return v; })(); return [p.x,0,p.z,min(.14,rad(t))]; }), ext: [.62,.15,.24], faces: 2 };
  },
  coxinha(k){ // gota deitada, bico em +X
    const pr = [[0,-.36],[.1,-.355],[.2,-.325],[.28,-.27],[.335,-.18],[.355,-.08],[.35,.03],[.315,.14],[.26,.24],[.2,.33],[.14,.42],[.09,.5],[.05,.57],[.02,.61],[0,.62]].map(p => new THREE.Vector2(...p)), sp = new THREE.SplineCurve(pr).getPoints(Math.round(44*k)).map(p => [p.x,p.y]);
    const g = sculpt(lathe(sp, 40*k), v => { const f = 1+.03*(n3(v.x*13+9,v.y*13+9,v.z*13+9)-.5)+.06*(n3(v.x*5+9,v.y*5+9,v.z*5+9)-.5); v.x *= f; v.z *= f; }); g.rotateZ(-PI/2); g.translate(-.06,0,0);
    const r = rng(4), a = [part(g, (x,y,z,o) => o.set(0xeccb8a).lerp(C(0xf8e2b2), n3(x*18,y*18,z*18)))], p = a[0].attributes.position, cr = new THREE.TetrahedronGeometry(1,0);
    for (let i = 0; i < 260*k; i++) { const j = Math.floor(r()*p.count); a.push(part(cr.clone(), C(0xf3d79c).multiplyScalar(.8+.35*r()), [0,1.2], M(p.getX(j),p.getY(j),p.getZ(j),r()*6,r()*6,r()*6,.012+.014*r()))); }
    return { parts: [{ geo: join(a), mat: { roughness: .72, gold: 0xcb7f28, brown: 0x57290b, par: [.95,.01,0,.6] } }], col: [[-.1,0,0,.34],[.08,0,0,.27],[.24,0,0,.16],[.4,0,0,.08],[.51,0,0,.035]], ext: [.5,.36,.36], faces: 4, roll: 2.4, e: .18 };
  },
  pumpkin(k){ // fatia em meia-lua: casca por fora (+Z), polpa por dentro
    const P = (t,o) => { const a = (t*2-1)*1.25; o.set(sin(a)*.6, 0, (cos(a)-.62)*.6); }, w = t => pow(max(0,1-pow(abs(t*2-1),2.6)),.6)+.03;
    // sem deformar o quadro da varredura: N = Y, B = para fora/dentro no plano
    const g = tube(P, (t,a) => { const c = cos(a), s = sin(a), W = w(t), inn = s > 0 ? .20 : .17; return W/sqrt(c*c/(.155*.155*(1-.25*max(0,s))) + s*s/(inn*inn)); }, 60*k, 32*k);
    const a = [part(g, (x,y,z,o) => { const r = hypot(x, z+.372); o.set(0xff8a14).lerp(C(0xffa838), fbm(x*12,y*12,z*12)); if (r > .69) o.lerp(C(n3(x*9,y*30,z*9) > .55 ? 0x4f7434 : 0x2f5a2a), sm(.69,.715,r)); else if (r < .5) o.lerp(C(0xf26a08), .7*sm(.5,.44,r)); }, (x,y,z) => [0, 1])], r = rng(7);
    for (let i = 0; i < 11; i++) { const q = (i/10*2-1)*.85+.05*(r()-.5), R = .605-.2*w(q/2.5+.5); a.push(part(ball(1,10,7), C(0xf6e6bd), [0,1.2], M(sin(q)*R, (r()-.5)*.13, cos(q)*R-.372, 0, -q+r()-.5, 0, .024,.014,.045))); if (i%2) a.push(part(tube(curve([[sin(q)*(R+.02),-.06,cos(q)*(R+.02)-.372],[sin(q+.05)*(R-.03),0,cos(q+.05)*(R-.03)-.372],[sin(q+.02)*(R+.02),.07,cos(q)*(R+.02)-.372]]), () => .006, 8, 4), C(0xffb55a), [0,1.4])); }
    return { parts: [{ geo: join(a), mat: { roughness: .38, gold: 0xc9661a, brown: 0x51230a, par: [.66,.04,0,.25], physical: CLEAR } }], col: [-1.02,-.65,-.22,.22,.65,1.02].map((q,i) => [sin(q)*.6,0,(cos(q)-.62)*.6, abs(q)>.9 ? .1 : .145]), ext: [.62,.15,.3], faces: 2 };
  },
  popcorn(){ return { parts: [], col: disc(.45,.09,8).concat(disc(.4,.09,6,.1)), ext: [.45,.12,.45], faces: 2, loose: true, mu: .3, roll: 4 }; }
};

export function eggShell(k = 1, big){
  if (big) { // avestruz: quase esférica, creme, com poros fundos
    const pr = []; for (let i = 0; i <= 40; i++) { const a = i/40*PI; pr.push([.5*sin(a)*(1+.045*cos(a)), -.6*cos(a)]); }
    return part(sculpt(lathe(pr, 60*k), v => v.multiplyScalar(1 - .010*sm(.74,.86,n3(v.x*17,v.y*17,v.z*17)))), (x,y,z,o) => { o.set(0xefdfb6).lerp(C(0xfbf2d6), fbm(x*4,y*4,z*4)); const p = n3(x*17,y*17,z*17); o.multiplyScalar(1 - .42*sm(.74,.88,p) - .10*sm(.8,.9,n3(x*46,y*46,z*46))); });
  }
  const pr = []; for (let i = 0; i <= 28; i++) { const a = i/28*PI; pr.push([.235*sin(a)*(1+.10*cos(a)), -.31*cos(a)]); }
  return part(lathe(pr, 36*k), (x,y,z,o) => o.set(0xe9b98a).lerp(C(0xf4d3b0), fbm(x*9,y*9,z*9)).multiplyScalar(n3(x*60,y*60,z*60) > .82 ? .86 : 1));
}
export function shellHalf(up, big){ // casca quebrada com borda em zigue-zague
  const g = new THREE.SphereGeometry(.24, 26, 9, 0, TAU, 0, PI/2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z,x), e = 1-y/.24; p.setXYZ(i, x, y*(up?1.4:1.15) - e*e*.05*(sin(a*7)+sin(a*11+1)), z); }
  g.computeVertexNormals(); return part(g, C(big ? 0xf3e6c4 : 0xefc79c));
}
const kernelGeo = () => part(sculpt(ball(.05, 10, 8), v => { const t = sm(-.05,.05,v.y); v.x *= .6+.5*t; v.z *= .45+.35*t; }), (x,y,z,o) => o.set(0xe79a12).lerp(C(0xfff0b8), sm(-.02,-.05,y)));
function poppedGeo(seed, k){
  const r = rng(seed*77), a = [];
  for (let i = 0; i < 7; i++) { const t = i*2.4+r(), y = r()*2-1, q = sqrt(1-y*y)*.055, s = .05+.03*r(), g = sculpt(ball(s, 12*k+2, 8*k+2), v => v.multiplyScalar(1+.35*(n3(v.x*30+i*7,v.y*30,v.z*30+seed)-.5))); g.translate(cos(t)*q, y*.05, sin(t)*q); a.push(part(g, (x,y,z,o) => o.set(0xffe9a6).lerp(C(0xfffdf4), sm(.03,.075,hypot(x,y,z))))); }
  a.push(part(ball(.028,8,6), C(0xb86a12), [0,1], M(0,-.055,0))); return join(a);
}
// chapa analítica para contato entre comidas planas: meia-largura x, y, z; 1 = elíptica
const HULL = { egg: [.64,.05,.62,1], ostrichegg: [.9,.085,.88,1], pancake: [.8,.055,.8,1], steak: [.8,.12,.72,1], onion: [.55,.1,.55,1], pastel: [.72,.1,.45], bacon: [.79,.035,.2], phone: [.75,.055,.36], soapbar: [.5,.145,.32], dishsponge: [.5,.15,.33], sardinecan: [.58,.13,.4], dollars: [.62,.115,.28], cheese: [.41,.12,.17], flipflop: [.9,.1,.28], fish: [.72,.13,.27,1], clock: [.47,.17,.47,1], cockroach: [.4,.08,.17,1], mouse: [.46,.1,.27,1] };
// Onde a malha passa das esferas de colisão, acrescenta esferinhas nos pontos extremos: nada afunda no metal.
const FIT = ['duck','pepper','watermelon','pastel','clock','phone','onion','sausage','icecream','banana','fish','coxinha','flipflop','soapbar','sneaker','diamond','dollars','rat','corn','ice','carrot','cricket','cockroach','shrimp','mouse','bacon','cactus','steak','cheese','sardinecan','dishsponge','pumpkin'];
function fitSpheres(m){
  const col = m.col = m.col.map(s => [...s]), r = .035, N = 90, E = 36;
  for (let i = 0; i < N + 2*E; i++) { // esfera inteira + leque fino em volta da vertical (peças planas)
    const j = i - N, y = j < 0 ? 1 - 2*(i+.5)/N : cos(.02 + .33*(j%E)/E) * (j < E ? 1 : -1), q = sqrt(max(0,1-y*y)), a = i*2.39996, dx = q*cos(a), dz = q*sin(a); let best = -9, bx = 0, by = 0, bz = 0;
    for (const p of m.parts) { const A = p.geo.attributes.position.array, S = p.geo.attributes.aSC.array; for (let j = 0, k = 0; j < A.length; j += 3, k += 2) { if (m.id === 'cactus' && S[k+1] > 1.45) continue; const d = A[j]*dx + A[j+1]*y + A[j+2]*dz; if (d > best) { best = d; bx = A[j]; by = A[j+1]; bz = A[j+2]; } } }
    let have = -9; for (const s of col) have = max(have, s[0]*dx + s[1]*y + s[2]*dz + s[3]);
    if (best > have + .006 && col.length < 60) col.push([bx-dx*r, by-y*r, bz-dz*r, r]);
  }
}
// Escala por item: miúdos de verdade em porção, e as versões gigantes feitas da mesma malha.
const SCALE = { cricket: .37, cockroach: .37, giantcricket: 1.5, giantroach: 1.45, carrot: .86, diamond: .78, riceball: .88 }, BASE = { giantcricket: 'cricket', giantroach: 'cockroach' };
const ALL = { ...FOOD, ...JUNK, giantcricket: JUNK.cricket, giantroach: JUNK.cockroach }, cache = new Map();
export const scaleOf = id => SCALE[id] || 1;
export const detail = q => q === 'low' ? .55 : q === 'medium' ? .8 : q === 'ultra' ? 1.25 : 1;
export const modelIds = Object.keys(ALL);
// GLB no lugar da malha procedural. Bichos e afins com SCALE podem vir na escala original ou na final: a caixa decide.
function useGLB(m, G, S){
  if (!G.fit) { G.geo.computeBoundingBox(); const a = new THREE.Vector3(), b = new THREE.Box3(), big = v => max(v.x, v.y, v.z), sz = big(G.geo.boundingBox.getSize(a)); for (const p of m.parts) { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); } const r = Math.log(sz / big(b.getSize(a)));
    G.fit = G.scale ?? (S !== 1 && abs(r + Math.log(S)) < abs(r) ? S : 1); if (G.fit !== 1) G.geo.scale(G.fit, G.fit, G.fit); }
  const o = m.parts[0].mat, par = o.par || [.85,.05,0,.3], mat = { gold: o.gold, brown: o.brown, par: [par[0], par[1], 0, min(par[3], .05)], physical: o.physical, curlXZ: o.curlXZ, ...G.maps, ...G.mat };
  m.parts = [{ geo: G.geo, glb: true, mat, ...(G.maps.emissiveMap ? { glow: true } : {}) }, ...(G.keep || []).map(i => m.parts[i]).filter(Boolean)]; m.glb = G;
}
export function getModel(id, quality, G){
  if (G && id === 'popcorn') G = null; const key = id + '|' + (G ? 'glb' + (EGGS[id] ? quality : '') : quality); if (cache.has(key)) return cache.get(key);
  const k = G && !EGGS[id] && !G.keep ? .45 : detail(quality), m = ALL[id](SCALE[id] < .5 ? k * .7 : k), S = SCALE[id] || 1; m.id = id; m.low ??= m.ext[1];
  if (S !== 1) { for (const p of m.parts) p.geo.scale(S, S, S); m.col = m.col.map(s => s.map(v => v * S)); m.ext = m.ext.map(v => v * S); m.low *= S; }
  if (G && !EGGS[id]) useGLB(m, G, S);
  for (const p of m.parts) p.geo.computeBoundingSphere();
  if (EGGS[id]) { m.shell = G ? G.geo : eggShell(k, id === 'ostrichegg'); m.egg = EGGS[id]; if (G) { m.glb = G; m.shellMat = { ...G.maps, ...G.mat }; } }
  if (id === 'popcorn') { m.kernel = kernelGeo(); m.popped = [poppedGeo(1, k), poppedGeo(2, k)]; }
  const base = BASE[id] || id; if ((FIT.includes(base) || m.glb && !m.egg) && !(S < .5)) fitSpheres(m);
  if (HULL[base]) { const [x,y,z,round] = HULL[base]; m.hull = { x: x*S, y: y*S, z: z*S, round: !!round }; }
  cache.set(key, m); return m;
}
