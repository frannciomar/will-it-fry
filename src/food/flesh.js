// O miolo de cada coisa: cor em qualquer ponto DENTRO do sólido (x,y,z do modelo original, d = distância até a casca).
// Como é uma textura sólida, qualquer corte, em qualquer ângulo, mostra o interior certo.
import * as THREE from 'three';
import { n3, fbm } from './noise.js';
const { sin, cos, abs, max, min, hypot, atan2, floor } = Math, H = h => [(h>>16&255)/255, (h>>8&255)/255, (h&255)/255];
const sm = (a, b, x) => { const t = min(1, max(0, (x-a)/(b-a))); return t*t*(3-2*t); };
const N = (x, y, z, f) => n3(x*f+40, y*f+40, z*f+40);
const set = (o, c, k = 1) => { o[0] = c[0]*k; o[1] = c[1]*k; o[2] = c[2]*k; }, mix = (o, c, t) => { o[0] += (c[0]-o[0])*t; o[1] += (c[1]-o[1])*t; o[2] += (c[2]-o[2])*t; }, mul = (o, k) => { o[0] *= k; o[1] *= k; o[2] *= k; };
// pontos espalhados numa grade 3D com desvio: devolve a distância ao mais próximo (0..1) e um sorteio por célula
const cellv = [0, 0], dots = (x, y, z, f) => { const X = floor(x*f), Y = floor(y*f), Z = floor(z*f); let b = 9, id = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = X+i, c = Y+j, e = Z+k, q = abs(sin(a*12.98 + c*78.2 + e*37.7)*43758.5), r = q-floor(q), r2 = (q*17)%1, r3 = (q*31)%1, d = hypot(a+r-x*f, c+r2-y*f, e+r3-z*f); if (d < b) { b = d; id = (q*7)%1; } } cellv[0] = b; cellv[1] = id; return cellv; };
const C = {}; const c = h => C[h] ??= H(h);
const mince = (x, y, z, o) => { const [d, r] = dots(x, y, z, 17); set(o, c(0x8a4a2a)); mix(o, c(0x5a2a16), r); mul(o, 1.12 - .45*sm(.35, .75, d)); if (r > .86) set(o, c(0x4f7a24)); else if (r > .76) set(o, c(0xe2b02a)); };
const pcb = (x, y, z, o) => { set(o, c(0x0f5a34)); if (abs((x*23)%1) < .12 || abs((z*19)%1) < .1) set(o, c(0xc9a23a)); if (N(floor(x*14), 1, floor(z*14), 1.7) > .62) set(o, c(0x15171c)); };

export const FLESH = {
  carrot(x, y, z, d, o){ const h = hypot(y, z), u = h/(h+d+1e-4), a = atan2(z, y); set(o, c(0xff8a1c)); mix(o, c(0xffa63c), .5*N(x, y, z, 14)); if (u < .5) { set(o, c(0xffbf52)); mix(o, c(0xf6a030), .6*abs(sin(a*7+N(x,y,z,6)*3))); } mix(o, c(0xffd98a), .8*(1-sm(.02, .07, abs(u-.5)))); if (u > .52) mix(o, c(0xf06a08), .35*abs(sin(a*15))); mix(o, c(0xe85a06), sm(.86, 1, u)); if (x < -.47) set(o, c(0x7fb04a)); },
  corn(x, y, z, d, o){ const h = hypot(y, z), a = atan2(z, y), u = h/(h+d+1e-4); if (u < .3) { set(o, c(0xf3ecd2)); mix(o, c(0xd9cba0), .7*N(x, y, z, 45)); } else if (u < .5) { set(o, c(0xe2cf9a)); mix(o, c(0xb39358), sm(.4, .5, u)); } else { const w = abs(sin(a*7)), v = abs(sin((x/.8*.5+.5)*25*Math.PI)); set(o, c(0xffd23e)); mix(o, c(0xfff0a8), sm(.8, .55, u)); mul(o, .62 + .38*Math.pow(min(w, v), .35)); } if (x < -.79) { set(o, c(0xd4dba0)); mul(o, .8+.3*abs(sin(a*12+h*60))); } },
  fish(x, y, z, d, o){ const h = hypot(y, z+.02); set(o, c(0xf6dccb)); mix(o, c(0xe9b7a2), .55*abs(sin((abs(z)*1.3 + abs(y)*.7 + x*.25)*34))*sm(.03, .09, d)); mix(o, c(0xc8705f), .7*sm(.05, .0, abs(y))*sm(.06, .1, h)*sm(.2, .12, h)); if (h < .05) set(o, c(h < .018 ? 0x7a2a22 : 0xfaf4e4)); if (x > .36) { mix(o, c(0xb85a50), .6); if (h < .09) set(o, c(0xf2ead6)); } mix(o, c(0x9db0b5), sm(.02, .006, d)); if (x < -.5) set(o, c(0xa9b8ba)); },
  pastel(x, y, z, d, o){ if (d < .032) { set(o, c(0xf6dfa8)); mul(o, .88+.2*N(x, y, z, 40)); } else { mince(x, y, z, o); if (N(x, y, z, 7) > .66) { set(o, c(0xf7e3a0)); mul(o, .92+.1*N(x,y,z,30)); } mul(o, .45+.55*sm(.03, .06, d)); } },
  riceball(x, y, z, d, o){ const [q, r] = dots(x*.7, y, z, 19); set(o, c(0xfffaf0)); mul(o, 1.03 - .3*sm(.35, .8, q)); if (r > .93) set(o, c(0x3f7d22)); if (hypot(x, y, z) < .15 + .03*N(x,y,z,9)) { set(o, c(0xffc940)); mix(o, c(0xffe79a), N(x, y, z, 12)); } },
  broccoli(x, y, z, d, o){ set(o, c(0xd9e8a8)); mix(o, c(0xb7cf7c), .8*N(x, y, z, 11)); if (x > -.12) { mix(o, c(0x9cc257), sm(.12, .06, d)); mix(o, c(0x2f6a1a), sm(.055, .015, d)); mul(o, .9+.2*N(x, y, z, 60)); } else mix(o, c(0x86ab4c), sm(.035, .0, d)); },
  pepper(x, y, z, d, o){ const h = hypot(y, z), a = atan2(z, y); if (x < -.33) { set(o, c(0xb5d07a)); return; } if (d < .055) { set(o, c(0xe8261a)); mix(o, c(0xff6a4a), sm(.02, .055, d)); } else { set(o, c(0x8c1410)); mul(o, 1.05 - .5*sm(.06, .2, d)); const rib = abs(sin(a*2)); if (rib < .16 && d < .22) { set(o, c(0xf7c9b4)); mul(o, .85+.15*sm(.2,.06,d)); } if (h < .15 && x < .14) { const [q] = dots(x, y, z, 13); set(o, c(0xf5dcc0)); if (q < .42) set(o, c(0xfff1c4)); else mul(o, .86); } } },
  onion(x, y, z, d, o){ set(o, c(0xf9f8ea)); mix(o, c(0xdfe8bf), .6*abs(sin(d*170))); mix(o, c(0xc99ab8), .5*sm(.012, .0, d)); },
  bacon(x, y, z, d, o){ const v = z/.4+.5+.05*sin(x*8), f = sm(.12, .18, v)*(1-sm(.40, .46, v)) + sm(.60, .64, v)*(1-sm(.80, .86, v)); set(o, c(0xfae0cc)); mix(o, c(0xb0453a), f); mul(o, .92+.16*N(x, y, z, 50)); },
  sausage(x, y, z, d, o){ const [q, r] = dots(x, y, z, 21); set(o, c(0xc4604a)); mix(o, c(0xe08a70), r); if (r > .7) { set(o, c(0xf7dfd0)); } mul(o, 1.05 - .32*sm(.4, .85, q)); mix(o, c(0x8e3422), sm(.016, .006, d)); },
  pancake(x, y, z, d, o){ const [q, r] = dots(x, y*1.4, z, 26); set(o, c(0xfbe9b8)); mix(o, c(0xf0cf86), .5*N(x, y, z, 18)); if (q < .28+.2*r) mul(o, .74); },
  shrimp(x, y, z, d, o){ const h = hypot(x, z); set(o, c(0xfbe6dc)); mix(o, c(0xf4b8a4), .8*sm(.04, .0, d)); mix(o, c(0xffffff), .5*abs(sin(atan2(z, x)*22))); if (abs(h-.33) < .013 && abs(y) < .016) set(o, c(0x4a3a30)); },
  steak(x, y, z, d, o){ const fib = fbm(x*26+9, z*7+9), v = 1-abs(fbm(x*7+9+y*3, z*7+9+y*2)-.5)*2; set(o, c(0xc42f36)); mix(o, c(0x8e1822), .7*fib); mul(o, .9+.18*sin(y*90+x*14)); mix(o, c(0xf8dcca), .85*sm(.94, .985, v)); mix(o, c(0x7a1c1c), .5*sm(.03, .0, d)); },
  cheese(x, y, z, d, o){ if (x > .42 || hypot(y, z) < .027 && x > .19) { set(o, c(0xe0bd86)); mul(o, .85+.25*N(x*.1, y, z, 90)); return; } const [q, r] = dots(x, y, z, 15); set(o, c(0xfffbe8)); mix(o, c(0xf4e6b8), .5*N(x, y, z, 10)); if (r > .55 && q < .3) mul(o, .82); },
  banana(x, y, z, d, o){ if (d < .02) { set(o, c(d < .009 ? 0xf2c428 : 0xfbf0c4)); return; } const a = atan2(x, z+.62), R = hypot(x, z+.62), h = hypot(R-.72, y), q = atan2(y, R-.72); set(o, c(0xfff3cc)); mix(o, c(0xf6dd9a), sm(.03, .075, h)*.8); if (h < .05) { mix(o, c(0xecc878), .6*abs(cos(q*1.5))); if (abs(cos(q*1.5)) > .82 && h > .014 && h < .034 && (a*30)%1 > .2) set(o, c(0x6b4a26)); } },
  coxinha(x, y, z, d, o){ if (d < .022) { set(o, c(0xe9b566)); mul(o, .85+.3*N(x, y, z, 60)); } else if (d < .1) { set(o, c(0xfbe7b2)); mul(o, .94+.1*N(x, y, z, 22)); } else { const s = N(x*.35, y, z, 34); set(o, c(0xf2dcb8)); mix(o, c(0xd98a4a), .8*s); if (N(x, y, z, 24) > .78) set(o, c(0x4f8a2a)); if (N(x+3, y, z, 20) > .8) set(o, c(0xd8402a)); mul(o, .78+.22*sm(.1, .13, d)); } },
  pumpkin(x, y, z, d, o){ const r = hypot(x, z+.372); set(o, c(0xffa22e)); mix(o, c(0xffc25a), .8*N(x, y, z, 16)); mul(o, .92+.1*sin(r*110)); if (r < .5) { mix(o, c(0xf47a10), .6); mul(o, .85+.25*N(x, y, z, 40)); } mix(o, c(0xffe08a), sm(.66, .69, r)*.6); if (r > .70) set(o, c(0x3a6a30)); },
  ice(x, y, z, d, o){ set(o, c(0xcfeeff)); mix(o, c(0xffffff), .7*N(x, y, z, 9)); if (dots(x, y, z, 14)[0] < .22) set(o, c(0xffffff)); },
  sneaker(x, y, z, d, o){ if (y < -.12) { set(o, c(0xfaf8f0)); if (dots(x, y, z, 30)[0] < .3) mul(o, .84); if (y < -.31) set(o, c(0xc98f4e)); if (abs(y+.24) < .012) set(o, c(0xe2453a)); } else if (d < .018) set(o, c(0xb3141b)); else { set(o, c(0xe9d9b0)); mul(o, .8+.3*N(x, y, z, 40)); } },
  flipflop(x, y, z, d, o){ const [q] = dots(x, y, z, 34); set(o, c(y < 0 ? 0x14a24e : 0xffdb3a)); if (q < .33) mul(o, .8); if (y > .07) set(o, c(0x1f5cd8)); },
  duck(x, y, z, d, o){ if (d < .035) { set(o, c(0xffd634)); mix(o, c(0xffb300), sm(.015, .035, d)); } else { set(o, c(0xc07a06)); mul(o, .95 - .72*sm(.03, .2, d)); } if (x > .42 && y > .2 && y < .36) set(o, c(0xff7a1c)); },
  icecream(x, y, z, d, o){ const X = x/.8 - .36; if (X > -.33) { if (d < .022) { set(o, c(0xe0a254)); return; } set(o, c(0xffc3d3)); } else set(o, c(X < -.6 ? 0xfff2d2 : 0xffa8c2)); mul(o, .93+.12*N(x, y, z, 50)); if (N(x, y, z, 13) > .72) mix(o, c(X < -.6 ? 0x6a3a1e : 0xe0305a), .8); },
  phone(x, y, z, d, o){ if (y > .03) set(o, c(0x1b2230)); else if (abs(x) < .4 && abs(z) < .27) { set(o, c(0x2b2f3a)); if (abs((y*60)%1) < .3) set(o, c(0xb8bec8)); if (abs(z) > .245 || abs(x) > .375) set(o, c(0xffb52e)); } else pcb(x, y, z, o); if (d < .008) set(o, c(0xaab0ba)); },
  watermelon(x, y, z, d, o){ const r = .74 - hypot(x/1.1, (min(y, .27)-.27)/.84, z); if (r < .028) { set(o, c(0x1f6a28)); return; } set(o, c(0xee2a3c)); mix(o, c(0xff6666), .8*N(x, y, z, 9)); mul(o, .94+.1*N(x, y, z, 48)); mix(o, c(0xffb0a4), sm(.16, .09, r)); mix(o, c(0xf6fbe0), sm(.10, .06, r)); mix(o, c(0x9fd06a), sm(.05, .03, r)); const [q, s] = dots(x, y, z, 6.5); if (r > .17 && s > .45 && q < .2) set(o, c(q < .15 ? 0x1c120d : 0xffc8c0)); },
  clock(x, y, z, d, o){ if (d < .022) { set(o, c(0xc22424)); return; } set(o, c(0x231d18)); for (const [a, b, r, t, h] of [[0, 0, .2, 22, 0xd9a83a], [.24, .12, .13, 15, 0xb8bcc2], [-.2, .2, .12, 14, 0xc98a3a], [-.12, -.25, .11, 13, 0xd9a83a], [.2, -.2, .1, 12, 0xb8bcc2]]) { const e = hypot(x-a, z-b), q = atan2(z-b, x-a); if (e < r + .012*(sin(q*t) > 0 ? 1 : -1) && abs(y) < .09) { set(o, c(h)); if (e > r*.55 && e < r*.78) mul(o, .6); if (e < .025) set(o, c(0xc22424)); if (abs((y*30)%1) < .35) mul(o, .7); } } },
  cactus(x, y, z, d, o){ const h = hypot(y, z); set(o, c(0xd3eaa6)); mix(o, c(0xeef7cf), .7*N(x, y, z, 10)); mix(o, c(0x3f8a34), sm(.05, .012, d)); if (abs(z) < .2 && h < .085) { set(o, c(0xf4efc8)); if (h > .06) mul(o, .82); } if (dots(x, y, z, 30)[0] < .22) mul(o, 1.08); if (x > .47) set(o, c(0xff5fa0)); },
  dishsponge(x, y, z, d, o){ const [q, r] = dots(x, y, z, y > .055 ? 40 : 24); set(o, c(y > .055 ? 0x2b8a48 : 0xffda3c)); if (y <= .055 ? q < .3+.25*r : q < .5) mul(o, .62); },
  soapbar(x, y, z, d, o){ const f = fbm(x*5+9+z*4, y*5+9, z*5+9); set(o, c(0xffa3c8)); mix(o, c(0xfff0f6), sm(.4, .6, f)); mix(o, c(0xf57fb0), .4*sm(.56, .7, f)); },
  sardinecan(x, y, z, d, o){ set(o, c(0xd5d8dc)); mul(o, .85+.2*N(x, y, z, 60)); },
  mouse(x, y, z, d, o){ if (x > .47 || d < .022) { set(o, c(0x2a2e38)); return; } if (y > -.045 && y < -.02) pcb(x, y, z, o); else { set(o, c(0x0c0d11)); if (hypot(x-.24, y-.13) < .07) set(o, c(0x7a808c)); if (N(floor(x*9), 2, floor(z*9), 1.3) > .6 && y < .06 && y > -.02) set(o, c(N(floor(x*9), 5, floor(z*9), 2.1) > .5 ? 0x3a6ad0 : 0xc0c4cc)); } },
  rat(x, y, z, d, o){ // pelúcia: enchimento de algodão
    if (x < -.42) { set(o, c(0xf6b0b6)); return; } if (d < .02) { set(o, c(0x9496a2)); return; } set(o, c(0xffffff)); mul(o, .8+.24*fbm(x*13+20, y*13+20, z*13+20)); mix(o, c(0xe6d9c8), .3*N(x, y, z, 26)); },
  dollars(x, y, z, d, o){ const k = y*95+.4*sin(x*7); set(o, c(0xdfe8d2)); mul(o, abs(k%1) < .35 ? .58 : 1); if (N(floor(k), floor(x*6), 3, 1.7) > .55) mix(o, c(0x6f9a68), .55); if (abs(x) < .07) set(o, c(0xc9a24a)); },
  cricket(x, y, z, d, o){ set(o, c(0xe6ecb0)); mix(o, c(0xb9cf6a), .8*N(x, y, z, 26)); if (dots(x, y, z, 30)[0] < .3) mul(o, .84); mix(o, c(0x5d8a22), sm(.02, .008, d)); },
  cockroach(x, y, z, d, o){ set(o, c(0xfff0cf)); mix(o, c(0xf0c98a), .8*N(x, y, z, 24)); if (dots(x, y, z, 26)[0] < .28) set(o, c(0xffffff)); mix(o, c(0x6a2c0e), sm(.018, .006, d)); }
};
FLESH.giantcricket = FLESH.cricket; FLESH.giantroach = FLESH.cockroach;
FLESH.egg = FLESH.ostrichegg = (x, y, z, d, o) => { const h = hypot(x, z); set(o, c(0xfffdf4)); if (y > .02 && h < .36 && d > .012) set(o, c(0xffa41c)); };

// Parte que o cozinheiro joga fora: talo, cabeça, rabo, fio, cadarço... (coordenadas do modelo original)
export const WASTE = {
  carrot: x => x < -.46, corn: x => x < -.77, fish: x => x > .37 || x < -.5, pepper: x => x < -.25, broccoli: x => x < -.33, banana: (x, y, z) => x < -.49 || x > .56, watermelon: (x, y, z) => .74 - hypot(x/1.1, (min(y, .27)-.27)/.84, z) < .03 && y < 0,
  sausage: x => abs(x) > .72, cheese: x => x > .43, cactus: x => x > .46, rat: x => x < -.42, mouse: (x, y, z) => x > .47 || z > .31, shrimp: (x, y, z) => atan2(z, x) < .1 && atan2(z, x) > -1, giantcricket: (x, y, z) => x > .42 || abs(z) > .13, giantroach: (x, y, z) => x > .44 || abs(z) > .2
};
// O cutelo dá conta de tudo menos do diamante; a faca só corta o que é macio.
export const HARD = new Set(['ice', 'phone', 'clock', 'mouse', 'sardinecan']), NOCUT = new Set(['egg', 'ostrichegg', 'popcorn', 'cricket', 'cockroach', 'diamond']);

// Pinta a face do corte. cap: { quads, bounds } de slice(); toModel(s, y, out[3]) leva ao espaço do modelo.
const COOKED = { steak: [.9, .62, .5, .5], fish: [1, .95, .88, .55], shrimp: [1, .78, .66, .4], bacon: [.8, .5, .36, .4], sausage: [.78, .5, .4, .4] };
export function capTexture(id, cap, toModel, quality, done = 0){
  const { s0, s1, y0, y1 } = cap.bounds, w0 = max(.01, s1-s0), h0 = max(.01, y1-y0), big = { low: 96, medium: 160, high: 224, ultra: 288 }[quality] || 160, px = max(w0, h0) / big, W = max(8, Math.round(w0/px)), Hh = max(8, Math.round(h0/px)), dx = w0/W, dy = h0/Hh, D = new Float32Array((W+2)*(Hh+2)), R = W+2;
  for (const [a, b, p0, p1, q0, q1] of cap.quads) for (let i = max(0, Math.ceil((a-s0)/dx-.5)); i < W && s0+(i+.5)*dx <= b; i++) { const k = (s0+(i+.5)*dx-a)/(b-a || 1), lo = p0+(p1-p0)*k, hi = q0+(q1-q0)*k; for (let j = max(0, Math.ceil((lo-y0)/dy-.5)); j < Hh && y0+(j+.5)*dy <= hi; j++) D[(j+1)*R+i+1] = 99; }
  const g = hypot(dx, dy); // distância até a borda em duas passadas
  for (let j = 1; j <= Hh; j++) for (let i = 1; i <= W; i++) { const p = j*R+i; if (D[p]) D[p] = min(D[p], D[p-1]+dx, D[p-R]+dy, D[p-R-1]+g, D[p-R+1]+g); }
  for (let j = Hh; j; j--) for (let i = W; i; i--) { const p = j*R+i; if (D[p]) D[p] = min(D[p], D[p+1]+dx, D[p+R]+dy, D[p+R+1]+g, D[p+R-1]+g); }
  const data = new Uint8Array(W*Hh*4), fn = FLESH[id] || FLESH.riceball, o = [0, 0, 0], m = [0, 0, 0], K = COOKED[id] || [1, .9, .7, .16], kt = K[3]*min(1.2, done);
  for (let i = 0; i < W; i++) for (let j = 0; j < Hh; j++) { toModel(s0+(i+.5)*dx, y0+(j+.5)*dy, m); fn(m[0], m[1], m[2], max(0, D[(j+1)*R+i+1]-min(dx,dy)*.5), o); const q = (j*W+i)*4; for (let k = 0; k < 3; k++) data[q+k] = min(255, max(0, (o[k]+(K[k]*(.35+.65*o[k])-o[k])*kt)*255)); data[q+3] = 255; }
  const t = new THREE.DataTexture(data, W, Hh); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
