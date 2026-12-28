// Coisas que ninguém deveria fritar.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { n3, fbm, rng } from './noise.js';
import { C, M, part, join, sculpt, ball, lathe, tube, slab, sheet, rrect, planar, outward, canvasTex } from './geo.js';
import { TAU, sm, disc, curve, leaf, footprint, WAXY, CLEAR } from './shapes.js';
const PI = Math.PI, { sin, cos, abs, max, min, pow, sqrt, hypot } = Math;
const font = 'system-ui,-apple-system,sans-serif';

export const JUNK = {
  ice(k){
    const g = sculpt(new RoundedBoxGeometry(.56,.52,.56,Math.round(5*k)+1,.09), v => { v.multiplyScalar(1 + .06*(n3(v.x*5+3,v.y*5+3,v.z*5+3)-.5)); if (v.y > .15) v.y -= .05*(1-sm(0,.24,hypot(v.x,v.z))); });
    const r = rng(8), inn = []; for (let i = 0; i < 34; i++) inn.push(part(ball(1,7,5), C(0xffffff), [0,0], M((r()-.5)*.34,(r()-.5)*.3,(r()-.5)*.34,0,0,0,.012+.03*r()*r())));
    for (let i = 0; i < 6; i++) inn.push(part(new THREE.PlaneGeometry(.2+.18*r(), .12+.1*r()), C(0xdff4ff), [0,0], M((r()-.5)*.2,(r()-.5)*.2,(r()-.5)*.2, r()*3,r()*3,r()*3)));
    const c = .2, col = []; for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) col.push([x*c,y*(c-.02),z*c,.075]);
    return { parts: [
      { geo: join(inn), mat: { roughness: .4, transparent: true, opacity: .5, side: 2, depthWrite: false, par: [0,0,0,0] }, noShadow: true },
      { geo: part(g, C(0xd5f1ff), [0,0]), mat: { roughness: .05, transparent: true, opacity: .42, envMapIntensity: 1.6, par: [0,0,0,0], physical: { clearcoat: 1, clearcoatRoughness: .03, ior: 1.31 } } }],
      col, ext: [.28,.26,.28], faces: 6, mu: .06, e: .22, slick: true };
  },
  sneaker(k){ // em pé, bico em +X
    const half = x => { const t = (x+.88)/1.76; return .285*pow(max(0,sin(PI*pow(min(1,max(0,t)),.92))),.38)*(.82+.24*sm(.35,.75,t)); };
    const sole = part(slab(footprint(half,.88), x => -.17 + .05*sm(.45,.88,x) + .03*sm(-.5,-.85,x), x => -.36 + .055*sm(.5,.9,x), { na: 84*k, nr: 9, pow: 26 }), (x,y,z,o,nx,ny) => { o.set(0xf7f4ec); if (ny < -.5) o.set(0xc98f4e).multiplyScalar(sin(x*40)*sin(z*40)>0?1.1:.8); else if (y < -.25 && ny < .4) o.set(0x1d3fae); }, [.9,.9]);
    // cabedal: arcos transversais do calcanhar ao bico; a pintura vem de um canvas em UV (comprimento, volta)
    const H = t => .47*(1-sm(.30,.72,t))*(.93+.07*sin(t*9)) + .20*pow(max(0,1-pow(max(0,(t-.55)/.45),2.6)),.5) + .02, nx = Math.round(56*k), ns = Math.round(36*k), pos = [], idx = [], uv = [];
    const surf = (t, v) => { const a = PI*v, c = cos(a), s = max(0,sin(a)), x = -.84 + t*1.68, h = H(t) * (t < .06 ? .82+.18*sqrt(t/.06) : 1), taper = 1 - .30*sm(.12,.4,h)*s*s, q = (t-.255)/.185, wd = .25*sqrt(max(0,1-q*q)), dip = abs(q) < 1 ? sm(wd, wd*.55, abs(v-.5)) : 0; return [x, -.2 + h*pow(s,.62) - .30*dip, -half(x)*.9*Math.sign(c)*pow(abs(c),.75)*taper]; };
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ns; j++) { pos.push(...surf(i/nx, j/ns)); uv.push(i/nx, j/ns); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ns; j++) { const A = i*(ns+1)+j, D = A+ns+1; idx.push(A, A+1, D, A+1, D+1, D); }
    const up = new THREE.BufferGeometry(); up.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); up.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2)); up.setIndex(idx); up.computeVertexNormals();
    const paint = canvasTex('sneaker', 1024, 1024, (c,W) => { // x = calcanhar->bico, y = volta
      c.fillStyle = '#d81f26'; c.fillRect(0,0,W,W); c.fillStyle = 'rgba(0,0,0,.13)'; for (let y = 0; y < W; y += 12) for (let x = (y/12%2)*6; x < W; x += 12) c.fillRect(x,y,6,6);
      for (const m of [0,1]) { c.save(); if (m) { c.translate(0,W); c.scale(1,-1); }
        c.fillStyle = '#fff'; for (const [x,l] of [[250,250],[350,215],[450,180],[550,145]]) { c.beginPath(); c.moveTo(x,60); c.bezierCurveTo(x-60,60+l*.4,x+60,60+l*.6,x+15,60+l); c.bezierCurveTo(x+85,60+l*.7,x+75,60+l*.3,x+62,60); c.fill(); }     // chamas laterais
        c.fillStyle = '#b3141b'; c.beginPath(); c.moveTo(470,400); c.quadraticCurveTo(600,340,790,390); c.lineTo(790,512); c.lineTo(470,512); c.fill(); c.restore(); }
      c.fillStyle = '#f0ece2'; c.beginPath(); c.moveTo(500,440); c.lineTo(770,460); c.lineTo(770,564); c.lineTo(500,584); c.fill();                                    // língua
      c.fillStyle = '#f6f2e8'; c.beginPath(); c.moveTo(W,0); c.lineTo(860,0); c.quadraticCurveTo(770,512,860,W); c.lineTo(W,W); c.fill(); c.strokeStyle = '#c9c2b2'; c.lineWidth = 5; c.setLineDash([12,9]); c.beginPath(); c.moveTo(874,0); c.quadraticCurveTo(786,512,874,W); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#1d3fae'; c.fillRect(0,0,96,W); c.fillStyle = '#17181d'; c.beginPath(); c.ellipse(261,512,178,232,0,0,TAU); c.fill(); });
    const upper = part(up, C(paint ? 0xffffff : 0xd81f26), [1,1]);
    const collar = part(tube((t,o) => { const q = t*TAU, r = surf(.255 + .187*cos(q), .5 + .252*sin(q)); o.set(r[0], r[1]+.012, r[2]); }, () => .034, 48*k, 8, true), C(0x1d3fae), [1,1]);
    const w = [part(sculpt(ball(1,16,12), v => v.set(v.x*.17, v.y*.045, v.z*.115)), C(0xeeeae0), [1,1], M(-.06,.2,0,0,0,-.7)), part(new RoundedBoxGeometry(.03,.16,.09,2,.012), C(0xffffff), [1,1], M(-.835,.16,0,0,0,.1)), sole];
    const topY = x => -.2 + H((x+.84)/1.68);
    for (let i = 0; i < 5; i++) { const x = .04+i*.085, y = topY(x)+.012, q = .125-.008*i; for (const s of [1,-1]) w.push(part(tube(curve([[x-.035*s,y-.06,-q],[x-.015*s,y+.0,-q*.5],[x+.01*s,y+.018,0],[x+.02*s,y+.0,q*.5],[x+.04*s,y-.06,q]]), () => .0165, 14, 6), C(0xffffff), [1,1.1])); }
    const ky = topY(.02)+.02; for (const s of [1,-1]) w.push(part(tube(curve([[.02,ky,0],[-.03,ky+.08,s*.07],[0,ky+.05,s*.15],[.04,ky,s*.06],[.02,ky,0]]), () => .015, 24, 6), C(0xffffff), [1,1.1]), part(tube(curve([[.02,ky,0],[.09,ky-.02,s*.1],[.13,ky-.13,s*.2],[.16,-.05,s*.245]]), () => .014, 16, 6), C(0xffffff), [1,1.1]));
    const burn = { gold: 0x7a4a2a, brown: 0x1c1512, roughness: .62, side: 2 };
    return { parts: [{ geo: upper, mat: { ...burn, map: paint, bumpMap: paint, bumpScale: .8, par: [.45,.09,0,.05] } }, { geo: join([...w, collar]), mat: { ...burn, par: [.4,.1,0,.05] } }],
      col: [[-.7,-.27,-.16,.09],[-.7,-.27,.16,.09],[-.2,-.27,-.18,.09],[-.2,-.27,.18,.09],[.3,-.27,-.2,.09],[.3,-.27,.2,.09],[.72,-.25,-.1,.09],[.72,-.25,.1,.09],[-.65,.15,0,.14],[-.3,.1,0,.16],[.2,-.02,0,.16],[.6,-.12,0,.14]], ext: [.88,.34,.28], faces: 2, e: .34, mu: .6, low: .36 };
  },
  flipflop(k){
    const half = x => { const t = min(1,max(0,(x+.92)/1.84)); return .30*pow(max(0,sin(PI*pow(t,.95))),.42)*(.80+.26*sm(.4,.8,t)); }, R = footprint(half,.92);
    const layer = (t,b,f) => part(slab(R, () => t, () => b, { na: 80*k, nr: 14*k, pow: 30 }), f, [1,1]);
    const a = [layer(0,-.12,(x,y,z,o,nx,ny) => o.set(ny < -.5 ? 0x0c7a3a : 0x109447)), layer(.055,-.02,(x,y,z,o,nx,ny) => { o.set(0xffd21c); if (ny > .6) { const f = max(Math.exp(-(pow((x-.45)/.26,2)+pow(z/.17,2))*1.4), Math.exp(-(pow((x+.55)/.22,2)+pow(z/.15,2))*1.4)); o.lerp(C(0xc99a10), f*.45); } })];
    for (const s of [1,-1]) a.push(part(tube(curve([[.50,.04,.01],[.44,.16,s*.05],[.25,.235,s*.14],[-.02,.19,s*.225],[-.18,.05,s*.25]]), (t,an) => { const w = .05+.018*sin(t*PI); return 1/hypot(cos(an)/.026, sin(an)/w); }, 32*k, 12), C(0x1550c8), [1,1.1]));
    a.push(part(new THREE.CylinderGeometry(.028,.028,.16,10), C(0x1550c8), [1,1], M(.5,.1,0)), part(ball(.045,12,8), C(0x1550c8), [1,1], M(.5,-.12,0,0,0,0,1,.4,1)));
    return { parts: [{ geo: join(a), mat: { roughness: .6, gold: 0x7d5a20, brown: 0x1a1410, par: [.45,.12,0,.06] } }], col: [-.78,-.4,0,.4,.76].flatMap(x => { const h = max(.05,half(x)-.07); return [[x,-.04,h,.075],[x,-.04,-h,.075]]; }).concat([[.3,.14,.1,.06],[.3,.14,-.1,.06],[0,.12,.2,.05],[0,.12,-.2,.05]]), ext: [.92,.1,.31], faces: 2, e: .32, flop: .5, mu: .55, low: .12 };
  },
  duck(k){
    const Y = C(0xffcf12), a = [
      part(sculpt(ball(.4, 40*k, 26*k), v => { v.x *= 1.22; v.y *= .78; v.z *= .95; const t = sm(-.2,-.5,v.x); v.y += t*.17; v.z *= 1-.45*t; if (v.y < -.24) v.y = -.24 + (v.y+.24)*.25; v.y -= .1; }), Y, [1,1]),
      part(sculpt(ball(.255, 32*k, 22*k), v => { v.x += .25; v.y += .34; }), Y, [1,1]),
      part(sculpt(ball(.12, 20, 12), v => { v.y *= v.y > 0 ? .42 : .3; v.z *= 1.05; v.x *= 1.15; v.y += .045*sm(.03,.13,v.x); v.x += .52; v.y += .30; }), C(0xff6a0c), [1,1])];
    for (const s of [1,-1]) a.push(part(sculpt(ball(.2, 22*k, 14*k), v => { v.x *= 1.15; v.y *= .72; v.z *= .35; v.y += .08*sm(0,-.22,v.x); v.x -= .1; v.y -= .04; v.z += s*.345; }), C(0xf5be08), [1,1]),
      part(ball(.05,14,10), C(0x0b0b0d), [.3,.4], M(.43,.41,s*.135,0,0,0,.7,1,.7)), part(ball(.016,8,6), C(0xffffff), [.3,.2], M(.468,.432,s*.142)));
    return { parts: [{ geo: join(a), mat: { roughness: .26, gold: 0xb9831a, brown: 0x2a1c10, par: [.45,.12,0,.02], physical: WAXY } }], col: [[0,-.1,0,.29],[.22,-.1,.08,.25],[.22,-.1,-.08,.25],[-.2,-.08,.08,.24],[-.2,-.08,-.08,.24],[.25,.34,0,.25],[.55,.3,0,.07],[-.45,.08,0,.1]], ext: [.5,.45,.38], faces: 4, e: .42, roll: 1.8, low: .36 };
  },
  icecream(k){
    const cone = part(new THREE.CylinderGeometry(.235,.03,.72,Math.round(48*k),Math.round(26*k)), (x,y,z,o) => { const a = Math.atan2(z,x), q = abs(sin(a*5+y*13)) < .22 || abs(sin(a*5-y*13)) < .22; o.set(q ? 0xb9772c : 0xe5ab5a); }, [0,1.1]); cone.rotateZ(-PI/2); cone.rotateY(PI);
    const rim = part(new THREE.TorusGeometry(.235,.035,10,Math.round(36*k)), C(0xd9984a), [0,1.1], M(-.34,0,0,0,PI/2,0));
    const scoop = (x,y,z,r,c,c2,q) => part(sculpt(ball(r, 34*k, 24*k), v => { v.multiplyScalar(1+.11*(fbm(v.x*8+q,v.y*8+9,v.z*8+9)-.5) + (v.x > r*.45 ? .12*(n3(Math.atan2(v.z,v.y)*3+q,3)-.2) : 0)); v.x += x; v.y += y; v.z += z; }), (X,Y,Z,o) => o.set(c).lerp(C(c2), fbm(X*9+q,Y*9+9,Z*9+9)), [1,.35]);
    const S = [scoop(-.46,0,0,.27,0xff9fbd,0xffc4d5,12), scoop(-.76,.02,0,.225,0xfff3d6,0xffe6b4,9)], r = rng(6);
    for (let i = 0; i < 34; i++) { const q = r()*TAU, h = r(), s = sqrt(1-h*h); S.push(part(new THREE.CapsuleGeometry(.009,.035,2,5), C([0xff3355,0x2f8cff,0x35c94a,0xffcf12,0x8a4bff][i%5]), [1,.3], M(-.76-h*.228, .02+cos(q)*s*.228, sin(q)*s*.228, r()*3,r()*3,r()*3))); }
    S.push(part(ball(.075,18,12), C(0xc80a1e), [1,.3], M(-1.02,.03,0)), part(tube(curve([[-1.08,.04,0],[-1.17,.1,.02],[-1.22,.2,.03]]), () => .008, 8, 5), C(0x4c7a22), [1,.6]));
    const P = [{ geo: join([cone, rim]), mat: { roughness: .7, gold: 0xb06a22, brown: 0x46200a, par: [.85,.01,0,.25], side: 2 } }, { geo: join(S), mat: { roughness: .35, gold: 0xe8c79a, brown: 0x8a5a30, par: [.4,.02,0,.06], physical: { clearcoat: .5, clearcoatRoughness: .3 } } }];
    P.forEach(q => { q.geo.translate(.36,0,0); q.geo.scale(.8,.8,.8); });
    return { parts: P, col: [[-.08,0,0,.2],[-.32,.01,0,.175],[-.52,.02,0,.055],[.12,0,0,.15],[.3,0,0,.1],[.5,0,0,.05]], ext: [.62,.21,.21], faces: 4, roll: 3, low: .21 };
  },
  phone(k){
    const W = .37, L = .76, body = part(slab(rrect(L,W,9), () => .042, () => -.042, { na: 72, nr: 6, pow: 16 }), (x,y,z,o,nx,ny) => o.set(abs(ny) > .8 ? 0x14161c : 0x9aa0aa), [.6,.8]);
    const cam = [part(new RoundedBoxGeometry(.3,.03,.3,3,.012), C(0x20232c), [.5,.8], M(.54,-.05,-.13))]; for (const [x,z] of [[.61,-.06],[.61,-.2],[.47,-.13]]) cam.push(part(new THREE.CylinderGeometry(.055,.055,.03,20), C(0x3b404c), [.5,.7], M(x,-.068,z)), part(new THREE.CylinderGeometry(.036,.036,.034,18), C(0x05060a), [.5,.4], M(x,-.07,z)));
    const sc = slab(rrect(L-.03,W-.03,10), () => .0445, () => .041, { na: 72, nr: 5, pow: 40 }); planar(sc, L, W);
    // o topo da tela aponta para +X; a pintura é girada para isso
    const paint = cracked => (c,w,h) => { c.save(); c.translate(w,0); c.rotate(PI/2); const X = h, Y = w, g = c.createLinearGradient(0,0,X,Y); g.addColorStop(0,'#2b1055'); g.addColorStop(.5,'#c2306b'); g.addColorStop(1,'#ffb347'); c.fillStyle = g; c.fillRect(0,0,X,Y);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `700 118px ${font}`; c.fillText('12:34', X/2, 230);
      c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.roundRect(50,320,X-100,190,40); c.fill(); c.fillStyle = '#ff4030'; c.beginPath(); c.moveTo(130,360); c.lineTo(185,465); c.lineTo(75,465); c.fill(); c.fillStyle = '#fff'; c.font = `800 70px ${font}`; c.fillText('!', 130, 455); c.font = `700 76px ${font}`; c.fillText(cracked ? '999 °C' : '180 °C', 325, 442);
      const cl = ['#34c759','#0a84ff','#ff9f0a','#ff375f','#5e5ce6','#64d2ff','#ffd60a','#bf5af2','#30d158','#ff453a','#40c8e0','#ac8e68']; for (let i = 0; i < 12; i++) { c.fillStyle = cl[i]; c.beginPath(); c.roundRect(48+(i%4)*110, 580+Math.floor(i/4)*125, 84, 84, 22); c.fill(); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(90+(i%4)*110, 622+Math.floor(i/4)*125, 20, 0, TAU); c.fill(); }
      c.fillStyle = '#000'; c.beginPath(); c.roundRect(X/2-65,24,130,36,18); c.fill();
      if (cracked) { const r = rng(5); c.strokeStyle = 'rgba(235,245,255,.95)'; for (let i = 0; i < 17; i++) { let a = i/17*TAU, x = 190, y = 640; c.lineWidth = 1+3*r(); c.beginPath(); c.moveTo(x,y); for (let j = 0; j < 9; j++) { a += (r()-.5)*.8; const l = 30+70*r(); x += cos(a)*l; y += sin(a)*l; c.lineTo(x,y); } c.stroke(); } for (let q = 1; q < 5; q++) { c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 14; i++) { const R = q*48*(.8+.4*r()); c.lineTo(190+cos(i/14*TAU)*R, 640+sin(i/14*TAU)*R); } c.stroke(); } c.fillStyle = '#000'; c.fillRect(300,700,212,324); }
      c.restore(); };
    const map = canvasTex('phone', 1024, 512, paint(false)), map2 = canvasTex('phone2', 1024, 512, paint(true));
    return { parts: [{ geo: join([body, ...cam]), mat: { roughness: .25, metalness: .55, gold: 0x3a2a20, brown: 0x0d0a09, par: [.5,.04,0,.02], physical: WAXY } }, { geo: part(sc, C(0x111111), [.5,.7]), mat: { roughness: .06, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: map ? .85 : .1, gold: 0x101010, brown: 0x050505, par: [.5,.05,0,0] }, glow: true, map2 }],
      col: [-.68,-.23,.23,.68].flatMap(x => [[x,0,-.3,.055],[x,0,0,.055],[x,0,.3,.055]]), ext: [.76,.06,.37], faces: 2, e: .25, mu: .25 };
  },
  watermelon(k){ // meia melancia, corte em +Y
    const R = .74, g = sculpt(new THREE.SphereGeometry(R, Math.round(80*k), Math.round(30*k), 0, TAU, PI/2, PI/2), v => { v.y = v.y*.84 + .27; v.x *= 1.1; });
    const rind = part(g, (x,y,z,o) => { const s = sin(Math.atan2(z,x)*9 + (fbm(x*6+9,y*6+9,z*6+9)-.5)*4.2 + (n3(x*14+9,y*14+9,z*14+9)-.5)*1.5); o.set(0x8fc25a).lerp(C(0x14501c), sm(-.15,.25,s)); });
    const flesh = part(slab(a => R/hypot(cos(a)/1.1, sin(a)), () => .285, () => .25, { na: 64*k, nr: 24*k, pow: 40 }), (x,y,z,o) => { const r = hypot(x/1.1,z)/R; o.set(0xee2436).lerp(C(0xff5c5c), fbm(x*9+9,z*9+9)*.8).lerp(C(0xff9a90), sm(.76,.85,r)).lerp(C(0xf3f6d8), sm(.85,.90,r)).lerp(C(0xb7d97e), sm(.95,.985,r)).lerp(C(0x2c6a2a), sm(.985,1,r)); });
    const a = [rind, flesh], r = rng(9); for (let i = 0; i < 46; i++) { const t = i*2.39996, q = .2+.36*sqrt(r()); a.push(part(ball(1,10,7), C(0x17100c), [0,.4], M(cos(t)*q*1.1,.287,sin(t)*q, 0,-t,0, .034,.012,.02))); }
    const col = [[0,-.02,0,.32]]; for (let i = 0; i < 6; i++) col.push([cos(i/6*TAU)*.34,.02,sin(i/6*TAU)*.32,.26]); for (let i = 0; i < 12; i++) col.push([cos(i/12*TAU)*.7,.215,sin(i/12*TAU)*.64,.07]);
    return { parts: [{ geo: join(a), mat: { roughness: .3, gold: 0xc04a24, brown: 0x4a160c, par: [.6,.03,0,.12], physical: CLEAR } }], col, ext: [.8,.33,.74], faces: 2, roll: 3, low: .34 };
  },
  clock(k){ // mostrador para +Y, 12h em -Z
    const RED = C(0xd42a2a), CH = C(0xdadde2), a = [part(lathe([[0,-.17],[.42,-.17],[.455,-.15],[.47,-.12],[.47,.11],[.455,.14],[.43,.16],[.4,.16],[.395,.12],[0,.12]], 56*k), RED, [.5,.9])], m = [part(new THREE.TorusGeometry(.425,.03,10,Math.round(56*k)), CH, [0,.75], M(0,.15,0,PI/2,0,0))];
    for (const s of [1,-1]) { m.push(part(sculpt(ball(.19, 28*k, 18*k), v => { if (v.y < 0) v.y *= .12; }), CH, [0,.75], M(s*.31,0,-.5,-PI/2,0,0).multiply(M(0,0,0,0,0,-s*.55))));
      m.push(part(ball(.035,10,8), RED, [0,.8], M(s*.415,0,-.665)), part(new THREE.CylinderGeometry(.018,.018,.16,8), CH, [0,.8], M(s*.26,0,-.42,PI/2,0,0).multiply(M(0,0,0,0,0,-s*.55))), part(tube(curve([[s*.25,0,.36],[s*.33,0,.5],[s*.37,0,.57]]), t => .035-.01*t, 8, 10), CH, [0,.8]), part(ball(.04,10,8), C(0x222222), [0,.8], M(s*.37,0,.57))); }
    m.push(part(new THREE.CylinderGeometry(.013,.013,.2,8), CH, [0,.8], M(0,0,-.55,PI/2,0,0)), part(new THREE.CylinderGeometry(.045,.045,.07,14), CH, [0,.8], M(0,0,-.63,0,0,PI/2)), part(tube(curve([[-.2,0,-.66],[-.12,0,-.80],[0,0,-.84],[.12,0,-.80],[.2,0,-.66]]), () => .02, 24, 8), CH, [0,.8]),
      part(new THREE.CylinderGeometry(.09,.09,.05,18), CH, [0,.8], M(.12,-.19,.05)), part(new THREE.CylinderGeometry(.07,.07,.05,18), CH, [0,.8], M(-.15,-.19,-.1)));
    const dial = planar(slab(() => .4, () => .128, () => .12, { na: 48, nr: 5, pow: 40 }),.4,.4);
    const map = canvasTex('clock', 512, 512, (c,w) => { const h = w/2; c.fillStyle = '#fbf6e6'; c.fillRect(0,0,w,w); c.translate(h,h); c.fillStyle = '#1b1b1f'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 54px Georgia,serif'; for (let i = 1; i <= 12; i++) c.fillText(i, sin(i/12*TAU)*180, -cos(i/12*TAU)*180); for (let i = 0; i < 60; i++) { c.save(); c.rotate(i/60*TAU); c.fillRect(-2,-240,i%5?3:6,i%5?12:20); c.restore(); } const hand = (a,l,t,q) => { c.save(); c.rotate(a); c.fillStyle = q; c.beginPath(); c.moveTo(-t,20); c.lineTo(-t*.5,-l); c.lineTo(t*.5,-l); c.lineTo(t,20); c.fill(); c.restore(); }; hand(TAU*.585,105,11,'#1b1b1f'); hand(TAU*.02,165,8,'#1b1b1f'); hand(TAU*.5,90,4,'#d42a2a'); c.fillStyle = '#d42a2a'; c.beginPath(); c.arc(0,0,13,0,TAU); c.fill(); });
    return { parts: [{ geo: join(a), mat: { roughness: .25, metalness: .2, gold: 0x6d2a18, brown: 0x180b08, par: [.5,.05,0,.03], physical: WAXY } }, { geo: join(m), mat: { roughness: .14, metalness: .95, gold: 0xb28a4a, brown: 0x2a2018, par: [.6,0,0,.02] } }, { geo: part(dial, C(0xffffff), [0,.75]), mat: { map, roughness: .3, gold: 0xb98a4a, par: [.7,.03,0,.02], physical: WAXY } }],
      col: disc(.47,.1,8).flatMap(s => [[s[0],.07,s[2],.1],[s[0],-.08,s[2],.1]]).concat([[.33,0,-.56,.14],[-.33,0,-.56,.14],[.37,0,.57,.05],[-.37,0,.57,.05]]), ext: [.5,.18,.62], faces: 2, e: .28, low: .2 };
  },
  cactus(k){
    const a = [], sp = [], r = rng(12), limb = (P, rad, rb, ns) => { const seg = max(4,Math.round(6*k)), nr = rb*seg, rows = Math.round(ns*k), g = tube(P, (t,an) => rad(t)*(.83+.17*pow(abs(cos(an*rb/2)),.8)), rows, nr), p = g.attributes.position, n = g.attributes.normal;
      for (let i = 3; i < rows-1; i += 3) for (let q = 0; q < rb; q++) { const id = i*nr + q*seg, N = new THREE.Vector3().fromBufferAttribute(n,id); for (let s = 0; s < 3; s++) { const d = N.clone().add(new THREE.Vector3(r()-.5,r()-.5,r()-.5).multiplyScalar(1.1)).normalize(), c = new THREE.ConeGeometry(.0065,.09,3); c.translate(0,.038,0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), d)); c.translate(p.getX(id),p.getY(id),p.getZ(id)); sp.push(part(c, C(0xfff1c9), [0,1.5])); } }
      a.push(part(g, (x,y,z,o,nx,ny,nz,i) => o.set(0x1f5a24).lerp(C(0x6bb04a), pow(abs(cos((i%nr)/nr*PI*rb)),.8)))); };
    limb((t,o) => o.set((t*2-1)*.5,0,0), t => .235*pow(max(0,1-pow(abs(t*2-1),5)),.45)+.004, 11, 40);
    limb(curve([[.02,0,.18],[.02,0,.36],[.14,0,.42],[.32,0,.42]]), t => .092*pow(max(0,1-pow(t,7)),.45)+.004, 7, 24);
    limb(curve([[-.12,0,-.18],[-.12,0,-.32],[-.02,0,-.38],[.12,0,-.38]]), t => .085*pow(max(0,1-pow(t,7)),.45)+.004, 7, 22);
    for (let i = 0; i < 14; i++) { const inn = i > 6; a.push(part(leaf(inn?.12:.17,.05,.7), C(inn ? 0xffb0d0 : 0xff3f8e), [0,1.3], M(.48,0,0,i/7*TAU+(inn?.4:0),0,0).multiply(M(0,0,0,0,0,inn?.5:1)))); } a.push(part(ball(.035,10,8), C(0xffd84a), [0,1], M(.53,0,0)));
    return { parts: [{ geo: join([...a, ...sp]), mat: { side: 2, roughness: .5, gold: 0x8c7a26, brown: 0x33200a, par: [.62,.04,0,.12], physical: { clearcoat: .25, clearcoatRoughness: .4 } } }], col: [[-.33,0,0,.22],[-.11,0,0,.23],[.11,0,0,.23],[.33,0,0,.22],[.05,0,.36,.09],[.22,0,.42,.09],[-.08,0,-.32,.085],[.05,0,-.38,.085]], ext: [.55,.24,.42], faces: 2, roll: 2.6 };
  },
  diamond(){
    const pos = [], ring = (r,y,o,m=16) => Array.from({ length: m }, (_,i) => [cos((i+o)/m*TAU)*r, y, sin((i+o)/m*TAU)*r]), T = (a,b,c) => { const u = b.map((v,i) => v-a[i]), w = c.map((v,i) => v-a[i]), n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]], d = n.reduce((s,v,i) => s+v*(a[i]+b[i]+c[i]), 0); d >= 0 ? pos.push(...a,...b,...c) : pos.push(...a,...c,...b); };
    const t = ring(.25,.24,0,8), s = ring(.36,.17,.5,8), g = ring(.45,.06,0), l = ring(.45,.03,0), pv = ring(.2,-.21,.5,8), cu = [0,-.38,0];
    for (let i = 0; i < 8; i++) { const j = (i+1)%8, e = 2*i, f = (e+1)%16, h = (e+2)%16; T([0,.24,0],t[i],t[j]); T(t[i],t[j],s[i]); T(t[i],s[i],g[e]); T(t[j],s[i],g[h]); T(s[i],g[e],g[f]); T(s[i],g[f],g[h]); T(l[e],l[f],pv[i]); T(l[f],l[h],pv[i]); T(l[h],pv[i],pv[j]); T(pv[i],pv[j],cu); }
    for (let i = 0; i < 16; i++) { const j = (i+1)%16; T(g[i],g[j],l[i]); T(g[j],l[i],l[j]); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); geo.computeVertexNormals();
    const r = rng(2), facet = Array.from({ length: pos.length/9 }, r);
    return { parts: [{ geo: part(geo, (x,y,z,o,nx,ny,nz,i) => { const f = facet[Math.floor(i/3)]; o.setHSL(.52+.1*f, .35+.5*f, .62+.34*f); }, [0,.25]), mat: { roughness: .02, metalness: .72, envMapIntensity: 2.6, par: [0,0,0,0], flatShading: true, emissive: 0x4a7f99, emissiveIntensity: .3, physical: { iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 620, clearcoat: 1, clearcoatRoughness: 0 } } }],
      col: [[0,-.32,0,.045],[0,0,0,.24],...ring(.4,.045,0,10).map(p => [...p,.05]),...ring(.22,.2,0,6).map(p => [...p,.04])], ext: [.45,.3,.45], faces: 6, e: .35, mu: .2, low: .34 };
  },
  // ---------------------------------------------------------------- bichos de desenho animado
  cricket(k){
    const G1 = C(0x6f9a2c), a = [], leg = (pts, r, c = 0x5d7f24) => a.push(part(tube(curve(pts), typeof r === 'function' ? r : () => r, 14, 7), C(c), [0,1.3]));
    a.push(part(sculpt(ball(.1, 28*k, 18*k), v => { v.x = v.x*2.5 - .05; v.z *= 1-.25*sm(0,-.3,v.x); v.y *= .92; }), (x,y,z,o) => o.set(0xa8bf52).lerp(G1, sm(-.05,.05,y)).multiplyScalar(.82+.18*abs(cos(x*38)))));
    a.push(part(sculpt(ball(.105, 22*k, 16*k), v => { v.x = v.x*.85 + .2; }), C(0x59801f)), part(sculpt(ball(.095, 24*k, 18*k), v => { v.x = v.x*.9 + .33; v.y = v.y*1.12 + .02; }), C(0x86b03a)));
    for (const s of [1,-1]) {
      a.push(part(leaf(.44,.075,k), (x,y,z,o) => o.set(0x8a6a2c).lerp(C(0xc9a552), abs(sin(x*60))*.5), [0,1.2], M(.16,.1,s*.035,s*.5,PI,0)));
      a.push(part(ball(.05,16,12), C(0xffffff), [0,.4], M(.385,.075,s*.06)), part(ball(.027,12,8), C(0x101010), [0,.3], M(.425,.082,s*.068)));
      leg([[-.02,.0,s*.08],[-.12,.14,s*.15],[-.25,.25,s*.17]], t => .042*(1-t*.62)); leg([[-.25,.25,s*.17],[-.3,.05,s*.2],[-.34,-.1,s*.21],[-.44,-.105,s*.22]], .013, 0x7a5a26);
      for (const x of [.1,.22]) leg([[x,-.03,s*.07],[x+.03,.03,s*.17],[x+.05,-.1,s*.23]], .012);
      leg([[.39,.1,s*.03],[.5,.27,s*.09],[.62,.25,s*.2],[.70,.12,s*.27]], t => .008*(1-t*.6), 0x4d3a1a);
    }
    a.push(part(tube(curve([[.405,-.03,-.035],[.42,-.045,0],[.405,-.03,.035]]), () => .008, 8, 5), C(0x3a2a10)));
    return { parts: [{ geo: join(a), mat: { side: 2, roughness: .35, gold: 0xb07a26, brown: 0x3b1d08, par: [.75,.02,0,.15], physical: CLEAR } }], col: [[-.2,0,0,.09],[0,0,0,.1],[.2,0,0,.105],[.34,.02,0,.09],[-.3,-.08,.2,.025],[-.3,-.08,-.2,.025],[.2,-.08,.2,.025],[.2,-.08,-.2,.025]], ext: [.4,.12,.2], faces: 2, roll: 4, low: .105 };
  },
  cockroach(k){
    const a = [], half = x => .17*pow(max(0,1-pow((x+.06)/.37,2)),.45);
    a.push(part(slab(footprint(half,.43), (x,z) => .03+.075*sqrt(max(0,1-pow(z/.19,2)))*sm(-.44,-.2,x), () => -.05, { na: 56*k, nr: 12*k, pow: 4 }), (x,y,z,o,nx,ny) => { o.set(0x7a3412).lerp(C(0xa8541f), fbm(x*8+9,z*20+9)*.8); if (ny > .2) { if (abs(z - .02*sin(x*9)) < .008) o.multiplyScalar(.35); o.multiplyScalar(.86+.14*abs(sin(z*70))); } else o.set(0x9a5a2a).multiplyScalar(.7+.4*abs(sin(x*30))); }));
    a.push(part(sculpt(ball(.15, 24*k, 16*k), v => { v.x = v.x*.68 + .25; v.y = v.y*.5 + .02; }), (x,y,z,o) => o.set(0xc27a35).lerp(C(0x5b2409), sm(.10,.06,hypot((x-.24)*1.3,abs(z)-.05)))));
    a.push(part(ball(.075,18,12), C(0x8a4316), [0,1], M(.36,.02,0,0,0,0,.85,.8,1.1)));
    for (const s of [1,-1]) {
      a.push(part(ball(.043,16,12), C(0xffffff), [0,.4], M(.405,.06,s*.043)), part(ball(.023,12,8), C(0x101010), [0,.3], M(.44,.066,s*.047)));
      a.push(part(tube(curve([[.41,.04,s*.03],[.55,.17,s*.12],[.72,.16,s*.26],[.82,.04,s*.33]]), t => .008*(1-t*.55), 20, 5), C(0x5a260c), [0,1.4]));
      for (const [x,d] of [[.2,.13],[.02,.02],[-.14,-.15]]) a.push(part(tube(curve([[x,-.02,s*.11],[x+d*.4,.04,s*.23],[x+d,-.07,s*.31],[x+d*1.35,-.075,s*.33]]), t => .017*(1-t*.6), 14, 6), C(0x6b2f10), [0,1.4]));
    }
    a.push(part(tube(curve([[.415,-.012,-.035],[.435,-.028,0],[.415,-.012,.035]]), () => .007, 8, 5), C(0x2a1005)));
    return { parts: [{ geo: join(a), mat: { side: 2, roughness: .22, gold: 0x6a2f0e, brown: 0x1e0c04, par: [.55,.02,0,.08], physical: WAXY } }], col: [[-.28,0,0,.08],[-.05,0,.07,.085],[-.05,0,-.07,.085],[.2,0,.04,.085],[.2,0,-.04,.085],[.36,.02,0,.07],[.25,-.055,.29,.022],[.25,-.055,-.29,.022],[-.26,-.055,.29,.022],[-.26,-.055,-.29,.022]], ext: [.43,.09,.2], faces: 2, roll: 5, low: .08 };
  },
  rat(k){ // ratinho de pelúcia, orelhudo
    const fur = (x,y,z,o) => o.set(0x8d8f9c).lerp(C(0xb4b6c0), fbm(x*22+9,y*22+9,z*22+9)).lerp(C(0xe6e3de), sm(-.06,-.18,y)), a = [], P = C(0xf2a0a8);
    a.push(part(sculpt(ball(.24, 36*k, 24*k), v => { v.x = v.x*1.45 - .1; const t = sm(-.05,.25,v.x); v.y *= 1-.22*t; v.z *= 1-.2*t; v.multiplyScalar(1+.05*(n3(v.x*40+20,v.y*40+20,v.z*40+20)-.5)); }), fur));
    a.push(part(sculpt(ball(.165, 32*k, 22*k), v => { const t = sm(0,.17,v.x); v.x *= 1+.65*t; v.y = v.y*(1-.5*t) - .03*t; v.z *= 1-.5*t; v.x += .31; v.y += .06; }), fur));
    a.push(part(ball(.036,14,10), C(0xff6f86), [0,.7], M(.592,.035,0)));
    for (const s of [1,-1]) {
      const e = M(.23,.24,s*.135,0,s*.35,0); a.push(part(ball(.115,22,14), C(0x8a8c99), [0,1.1], e.clone().multiply(M(0,0,0,0,0,0,.3,1,1))), part(ball(.085,20,12), P, [0,1], e.clone().multiply(M(.022,0,0,0,0,0,.25,1,1))));
      a.push(part(ball(.047,16,12), C(0xffffff), [0,.4], M(.425,.13,s*.068)), part(ball(.028,12,8), C(0x121216), [0,.3], M(.455,.135,s*.078)));
      for (const x of [.12,-.24]) a.push(part(sculpt(ball(.055,12,8), v => { v.x *= 1.5; v.y *= .5; }), P, [0,1.1], M(x+.04,-.2,s*.13)));
      for (let i = -1; i < 2; i++) a.push(part(tube(curve([[.53,.02+i*.012,s*.04],[.56,.04+i*.04,s*.14],[.55,.02+i*.07,s*.24]]), () => .0035, 6, 4), C(0xf4f4f4), [0,1.6]));
      a.push(part(new RoundedBoxGeometry(.012,.05,.022,2,.004), C(0xffffff), [0,.6], M(.53,-.045,s*.012)));
    }
    a.push(part(tube(curve([[-.4,-.1,0],[-.56,-.15,.06],[-.68,-.14,-.04],[-.8,-.06,-.12],[-.88,.05,-.06]]), t => .032*(1-t*.75)*(1+.12*sin(t*120)), 60*k, 8), P, [0,1.2]));
    return { parts: [{ geo: join(a), mat: { roughness: .8, gold: 0x8a6236, brown: 0x2c190c, par: [.6,0,0,.5] } }], col: [[-.24,-.01,0,.22],[0,-.01,0,.21],[.2,0,0,.18],[.4,.05,0,.12],[.23,.24,.13,.08],[.23,.24,-.13,.08],[-.7,-.13,0,.03],[.15,-.19,.13,.035],[.15,-.19,-.13,.035],[-.22,-.19,.13,.035],[-.22,-.19,-.13,.035]], ext: [.55,.24,.24], faces: 4, roll: 3.5, e: .3, low: .23 };
  },
  // ---------------------------------------------------------------- casa e escritório
  dishsponge(k){
    const por = (x,y,z) => sm(.60,.78,n3(x*24+20,y*24+20,z*24+20)) + .7*sm(.62,.75,n3(x*52+20,y*52+20,z*52+20));
    // chapa densa para as covinhas aparecerem
    const edge = (u,v) => pow(max(0,1-pow(max(abs(u),abs(v)),22)),.35), yel = sheet(.5,.33, 72*k, 48*k, (u,v) => .06*edge(u,v)+.0, (u,v) => -.17*edge(u,v) - .0 + .028*edge(u,v)*por(u*.5,-.17,v*.33));
    const a = [part(yel, (x,y,z,o) => o.set(0xffd42a).multiplyScalar(1-.42*min(1,por(x,y,z))), [.5,1])], sc = sheet(.497,.327, 60*k, 40*k, (u,v) => .125 + .022*(n3(u*50+60,v*36+60)-.4), () => .055);
    a.push(part(sc, (x,y,z,o) => o.set(0x1c6b34).lerp(C(0x3fa85a), n3(x*90+90,y*90+90,z*90+90)), [.5,1]));
    return { parts: [{ geo: join(a), mat: { roughness: .92, gold: 0xb5842a, brown: 0x2c1b0a, par: [.55,.03,0,.5] } }], col: [-.42,-.14,.14,.42].flatMap(x => [-.25,0,.25].flatMap(z => [[x,-.09,z,.08],[x,.05,z,.08]])), ext: [.5,.15,.33], faces: 2, e: .42, mu: .6, low: .17, flop: .25 };
  },
  soapbar(k){
    const R = rrect(.52,.34,3.6), g = slab(R, (x,z,r) => .13+.03*(1-r*r), (x,z,r) => -.13-.03*(1-r*r), { na: 80*k, nr: 18*k, pow: 4 }); planar(g,.56,.38);
    const map = canvasTex('soap', 512, 352, (c,w,h) => { c.fillStyle = '#fff'; c.fillRect(0,0,w,h); c.strokeStyle = '#8f8f8f'; c.lineWidth = 7; c.beginPath(); c.ellipse(w/2,h/2,w*.36,h*.30,0,0,TAU); c.stroke(); c.fillStyle = '#8f8f8f'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 96px Georgia,serif'; c.fillText('SOAP', w/2, h/2+6); }, true);
    const a = [part(g, (x,y,z,o) => o.set(0xff9ec4).lerp(C(0xffd3e4), .8*sm(.4,.6,fbm(x*5+9+z*4,y*5+9,z*5+9))), [1,1])];
    return { parts: [{ geo: join(a), mat: { map, bumpMap: map, bumpScale: 5, roughness: .24, gold: 0xc98a4a, brown: 0x4a2412, par: [.65,.1,0,.02], physical: WAXY } }], col: [-.36,0,.36].flatMap(x => [-.19,.19].map(z => [x,0,z,.145])), ext: [.52,.15,.34], faces: 2, mu: .05, e: .22, slick: true };
  },
  sardinecan(k){ // aberta e vazia; tampa enrolada em -X
    const hx = .58, hz = .4, R = rrect(hx,hz,4.5), na = Math.round(64*k), prof = [[-.4,-.125],[-.06,-.125],[-.035,-.14],[0,-.12],[.004,.09],[.022,.10],[.024,.125],[.0,.135],[-.018,.12],[-.022,-.09],[-.05,-.105],[-.4,-.105]], pos = [], idx = [];
    for (const [d,y] of prof) for (let j = 0; j < na; j++) { const a = j/na*TAU, q = d === -.4 ? 0 : R(a)+d; pos.push(cos(a)*q, y, sin(a)*q); }
    for (let i = 0; i < prof.length-1; i++) for (let j = 0; j < na; j++) { const A = i*na+j, B2 = i*na+(j+1)%na; idx.push(A,A+na,B2, B2,A+na,B2+na); }
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); g0.setIndex(idx); const g = outward(g0.toNonIndexed());
    const steel = C(0xc9ccd0), a = [part(g, (x,y,z,o) => { o.copy(steel).multiplyScalar(.9+.1*n3(x*30+30,y*30+30,z*30+30)); })];
    const lid = sheet(1,1, 40*k, 14, () => 0, () => 0, (u,v) => [u,v]), p = lid.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getX(i)+1)/2, v = p.getZ(i), th = i < p.count/2 ? .004 : -.004, an = t*TAU*1.7, r = .115-.045*t; p.setXYZ(i, -hx+.07 + sin(an)*(r+th), .13+r0(r,an,th), v*.33); } outward(lid); a.push(part(lid, C(0xe0b64a)));
    a.push(part(new THREE.TorusGeometry(.06,.011,8,24), steel, [0,.8], M(-hx+.06,.30,0,.5,0,0)));
    const bg = sheet(1,1,na,2,() => 0,() => 0), bp = bg.attributes.position, uv = new Float32Array(bp.count*2); for (let i = 0; i < bp.count; i++) { const an = bp.getX(i)*PI, y = bp.getZ(i)*.085-.012, q = R(an)+(i < bp.count/2 ? .009 : .006); uv[i*2] = (bp.getX(i)+1)*2; uv[i*2+1] = .5+bp.getZ(i)*-.5*-1; bp.setXYZ(i, cos(an)*q, y, -sin(an)*q); } bg.setAttribute('uv', new THREE.BufferAttribute(uv,2)); outward(bg);
    const map = canvasTex('sardine', 512, 128, (c,w,h) => { c.fillStyle = '#c8202b'; c.fillRect(0,0,w,h); c.fillStyle = '#f7d14a'; c.fillRect(0,0,w,12); c.fillRect(0,h-12,w,12); c.fillStyle = '#1c4c9c'; c.beginPath(); c.ellipse(130,h/2,86,38,0,0,TAU); c.fill(); c.fillStyle = '#dfe9f2'; c.beginPath(); c.ellipse(122,h/2,52,16,0,0,TAU); c.fill(); c.beginPath(); c.moveTo(165,h/2); c.lineTo(196,h/2-18); c.lineTo(196,h/2+18); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(90,h/2-4,4,0,TAU); c.fill(); c.fillStyle = '#fff'; c.font = `800 44px ${font}`; c.textBaseline = 'middle'; c.fillText('SARDINE', 250, h/2+3); });
    return { parts: [{ geo: join(a), mat: { side: 2, roughness: .24, metalness: 1, gold: 0xb08a4e, brown: 0x3a2c22, par: [.75,0,0,.04] } }, { geo: part(bg, C(0xffffff)), mat: { side: 2, map, roughness: .35, metalness: .25, gold: 0x8a4a22, brown: 0x1c100a, par: [.5,.03,0,.02] } }],
      col: [[-.45,-.09,-.28],[-.45,-.09,.28],[.45,-.09,-.28],[.45,-.09,.28],[0,-.09,.34],[0,-.09,-.34],[-.45,.08,-.28],[-.45,.08,.28],[.45,.08,-.28],[.45,.08,.28],[0,.08,.34],[0,.08,-.34],[.53,.08,0],[.53,-.09,0]].map(s => [...s,.055]).concat([[-.5,.14,0,.11],[-.5,.14,.22,.11],[-.5,.14,-.22,.11],[0,-.1,0,.045]]), ext: [.58,.15,.4], faces: 2, e: .45, mu: .22, roll: .8 };
  },
  mouse(k){ // mouse de computador, botões em +X
    const half = x => .27*pow(max(0,1-pow(abs(x)/.47,3.2)),.4)*(1-.06*cos(x*7)), dome = (x,z) => .02 + .20*pow(max(0,1-pow((x+.08)/.62,2)),.8)*(1-.35*pow(abs(z)/.3,2.4));
    const g = slab(footprint(half,.47), dome, () => -.12, { na: 80*k, nr: 22*k, pow: 7 });
    const a = [part(g, (x,y,z,o,nx,ny) => { o.set(0x23262e).lerp(C(0x343945), sm(.2,.9,ny)); if (ny > .1 && x > .0 && abs(z) < .011) o.set(0x050507); if (ny > .1 && abs(x-.02+.05*z*z*8) < .012) o.set(0x050507); if (ny < -.6) o.set(0x111318); }, [1,1])];
    a.push(part(new THREE.CylinderGeometry(.075,.075,.055,24), (x,y,z,o) => o.set(0x5b606c).multiplyScalar(.6+.5*(sin(Math.atan2(y-.13,x-.24)*18)>0)), [1,.9], M(.24,.13,0,PI/2,0,0)));
    a.push(part(tube(curve([[.45,-.05,0],[.6,-.09,.02],[.68,-.09,.16],[.55,-.09,.33],[.3,-.09,.41],[.12,-.09,.38]]), t => t < .09 ? .032 : .02, 60*k, 8), C(0x17181c), [1,1.2]), part(new RoundedBoxGeometry(.15,.05,.075,2,.01), C(0xc8ccd2), [.4,.8], M(.03,-.09,.375,0,.12,0)));
    const led = part(slab(footprint(x => half(x)+.006,.476), () => -.055, () => -.082, { na: 80*k, nr: 4, pow: 40 }), (x,y,z,o) => o.setHSL((Math.atan2(z,x)/TAU+1)%1, 1, .55), [1,.7]);
    const logo = part(slab(a => .05*(1+.35*cos(a*3)), () => .222, () => .16, { na: 30, nr: 4 }), C(0x35e0ff), [1,.7], M(-.22,-.005,0));
    return { parts: [{ geo: join(a), mat: { roughness: .42, gold: 0x4a3526, brown: 0x100c0a, par: [.5,.11,0,.03], physical: { clearcoat: .25, clearcoatRoughness: .4 } } }, { geo: join([led, logo]), mat: { roughness: .3, emissive: 0x9fb8c8, emissiveIntensity: .75, par: [.3,.03,0,0], gold: 0x504030 }, glow: true }],
      col: [[-.3,-.02,.1,.1],[-.3,-.02,-.1,.1],[0,.0,.13,.12],[0,.0,-.13,.12],[.32,-.04,.12,.08],[.32,-.04,-.12,.08],[-.08,.08,0,.13],[.62,-.09,.18,.025],[.3,-.09,.41,.025]], ext: [.47,.18,.28], faces: 2, e: .28, low: .125 };
  },
  dollars(k){ // maço cintado; desenho estilizado
    const L = .62, W = .27, H = .11, g = sheet(L,W, 40*k, 20*k, (u,v) => H + .012*(1+sin(u*2+1)) + .006*n3(u*6+20,v*4+20), (u,v) => -H, (u,v,x,z) => [x,z]); planar(g,L,W);
    // laterais em folhas soltas
    const sides = [], r = rng(15); for (let i = 0; i < 13; i++) { const y = -H+.012 + i/12*(2*H-.02), dx = (r()-.5)*.03, dz = (r()-.5)*.02; const s = new THREE.BoxGeometry(L*2+.012, .0085, W*2+.012); sides.push(part(s, C(i%2 ? 0xdfe8cf : 0xa9c094), [0,1.25], M(dx,y,dz,0,(r()-.5)*.02,0))); }
    const map = canvasTex('dollar', 1024, 448, (c,w,h) => { c.fillStyle = '#dbe7cc'; c.fillRect(0,0,w,h); c.strokeStyle = '#3f6b45'; c.lineWidth = 12; c.strokeRect(24,24,w-48,h-48); c.lineWidth = 3; for (let i = 0; i < 26; i++) { c.globalAlpha = .28; c.beginPath(); for (let x = 40; x < w-40; x += 8) c.lineTo(x, h/2 + sin(x*.02+i*.5)*(150-i*5)); c.stroke(); } c.globalAlpha = 1; c.fillStyle = '#e8f0db'; c.beginPath(); c.ellipse(w/2,h/2,118,150,0,0,TAU); c.fill(); c.lineWidth = 8; c.stroke(); c.fillStyle = '#2f5a38'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 210px Georgia,serif'; c.fillText('$', w/2, h/2+10); c.font = '900 84px Georgia,serif'; for (const [x,y] of [[118,88],[w-118,88],[118,h-84],[w-118,h-84]]) c.fillText('100', x, y); c.font = '700 34px Georgia,serif'; c.fillText('FRYING RESERVE', w/2, 58); });
    const a = [part(g, C(map ? 0xffffff : 0x9fc08c), [0,1])], band = part(new RoundedBoxGeometry(.2, 2*H+.06, 2*W+.03, 2, .008), C(0xd9a441), [0,.95], M(.0,.0,0));
    return { parts: [{ geo: join(a), mat: { map, roughness: .82, gold: 0xa88a4a, brown: 0x33200e, par: [.6,0,0,.05] } }, { geo: join([...sides, band]), mat: { roughness: .85, gold: 0xa88a4a, brown: 0x33200e, par: [.6,0,0,.05] } }],
      col: [-.52,0,.52].flatMap(x => [-.18,.18].map(z => [x,0,z,.115])), ext: [.62,.12,.28], faces: 2, mu: .6, e: .08, noteTex: map };
  }
};
const r0 = (r, an, th) => (r + th) * -cos(an) + .10;
