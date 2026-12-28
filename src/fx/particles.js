import { shared, level, clamp } from './shared.js';
import { fbmTile } from './noise.js';
import { SINK } from '../core/config.js';
// Um único draw call: quads instanciados com alpha pré-multiplicado (mistura aditivo e opaco no mesmo lote).
const MAX = 1800, CAP = [260, 620, 1150, MAX], AMT = [.4, .7, 1, 1.35];
// cell, ncell, vida, tam0, tam1, gravidade, arrasto, turbulência, alfa, aditivo, cor0, cor1, estica, giro, erosão
const T = {
  steam:     { c: 0, n: 4, life: 1.9, s0: .22, s1: 1.25, g: 1.5,  drag: 1.1, turb: 1.5, a: .2,  add: 0,  k0: [.93,.95,.98], k1: [.9,.92,.95], st: 0, spin: .5, ero: .55, n0: 8,  sp: 1.1, up: 1.7 },
  smoke:     { c: 0, n: 4, life: 2.8, s0: .25, s1: 1.7,  g: 1.2,  drag: .9,  turb: 1.7, a: .22, add: 0,  k0: [.5,.5,.52],   k1: [.38,.39,.42], st: 0, spin: .5, ero: .6, n0: 6, sp: .6, up: 1.6 },
  blacksmoke:{ c: 0, n: 4, life: 3.0, s0: .3,  s1: 2.0,  g: 1.8,  drag: .8,  turb: 1.9, a: .5,  add: 0,  k0: [.045,.04,.038], k1: [.1,.1,.105], st: 0, spin: .7, ero: .6, n0: 6, sp: .7, up: 2.2 },
  spark:     { c: 9, n: 1, life: .7,  s0: .07, s1: .02,  g: -14,  drag: .4,  turb: 0,   a: 1,   add: 1,  k0: [6,3.6,1.3],   k1: [4,.9,.12],  st: .06, spin: 0, ero: 0, n0: 14, sp: 5, up: 4 },
  splatter:  { c: 8, n: 1, life: 1.5, s0: .085,s1: .065, g: -26,  drag: .15, turb: 0,   a: .92, add: 0,  k0: [.95,.6,.13],  k1: [.8,.45,.08], st: .022, spin: 0, ero: 0, n0: 14, sp: 3, up: 6.5, land: 1 },
  bubble:    { c: 11,n: 1, life: 2.4, s0: .08, s1: .17,  g: .55,  drag: 1.4, turb: 1.4, a: .85, add: 0,  k0: [.95,.98,1],   k1: [.95,.98,1], st: 0, spin: .2, ero: 0, n0: 5, sp: .6, up: .8 },
  powder:    { c: 0, n: 4, life: .55, s0: .08, s1: .55,  g: -1.2, drag: 2.4, turb: .8,  a: .85, add: 0,  k0: [1.25,1.25,1.22], k1: [1,1,.98], st: 0, spin: 1.2, ero: .5, n0: 3, sp: .4, up: 0 },
  powdercloud:{ c: 0, n: 4, life: 1.5, s0: .25, s1: 1.15, g: .35, drag: 1.6, turb: 1.2, a: .42, add: 0,  k0: [1.05,1.05,1.02], k1: [.82,.82,.82], st: 0, spin: .5, ero: .55, n0: 2, sp: .8, up: .5 },
  fire:      { c: 4, n: 4, life: .75, s0: .5,  s1: 1.5,  g: 4.5,  drag: 1.8, turb: 2.2, a: .72, add: .4, k0: [1.7,.62,.1], k1: [.42,.045,.008], st: 0, spin: 1.6, ero: .8, n0: 10, sp: 2, up: 3.4 },
  sparkle:   { c: 10,n: 1, life: .95, s0: .05, s1: .5,   g: 0,    drag: 2,   turb: 0,   a: 1,   add: 1,  k0: [3,2.9,2.5],   k1: [2.4,2.5,3], st: 0, spin: .9, ero: 0, n0: 6, sp: .15, up: .1, tw: 1 },
  confetti:  { c: 13,n: 1, life: 3.2, s0: .13, s1: .13,  g: -6,   drag: 1.6, turb: 3,   a: 1,   add: 0,  k0: [1,1,1],       k1: [1,1,1],     st: 0, spin: 7, ero: 0, n0: 40, sp: 5, up: 9, land: 1, flip: 1 },
  crumb:     { c: 12,n: 1, life: 1.4, s0: .07, s1: .06,  g: -24,  drag: .4,  turb: 0,   a: 1,   add: 0,  k0: [.13,.075,.04],k1: [.13,.075,.04], st: 0, spin: 8, ero: 0, n0: 6, sp: 2, up: 3, land: 1 },
  drop:      { c: 8, n: 1, life: 1.0, s0: .075,s1: .05,  g: -26,  drag: .15, turb: 0,   a: .7,  add: 0,  k0: [.8,.9,1],     k1: [.8,.9,1],   st: .022, spin: 0, ero: 0, n0: 8, sp: 2.2, up: 4, land: 1 },
  coldmist:  { c: 0, n: 4, life: 3.2, s0: .5,  s1: 2.1,  g: -.75, drag: .9,  turb: .8,  a: .17, add: 0,  k0: [.86,.94,1],   k1: [.8,.9,1],   st: 0, spin: .25, ero: .6, n0: 7, sp: .7, up: .1 }
};
const TYPES = Object.values(T); TYPES.forEach((t, i) => t.i = i);
const CONF = [[1,.22,.2],[1,.75,.12],[.2,.75,.4],[.2,.55,1],[.95,.4,.8]];

function atlas(THREE){
  const C = 128, S = 512, d = new Uint8Array(S * S * 4), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const put = (cell, fn) => { const ox = (cell % 4) * C, oy = (cell >> 2) * C;
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++){ const u = (x + .5) / C * 2 - 1, v = (y + .5) / C * 2 - 1, r = fn(u, v, x, y), i = ((oy + y) * S + ox + x) * 4;
      const e = sm(1, .93, Math.max(Math.abs(u), Math.abs(v))); d[i] = clamp(r[0]) * 255 * e; d[i + 1] = clamp(r[1]) * 255; d[i + 2] = clamp(r[2]) * 255; d[i + 3] = 255; } };
  for (let k = 0; k < 4; k++){
    const n = fbmTile(C, 3, 5, 21 + k * 31), m = fbmTile(C, 5, 4, 77 + k * 17), at = (x, y) => n[((y + C) % C) * C + (x + C) % C];
    put(k, (u, v, x, y) => { const r = Math.hypot(u, v), i = y * C + x, q = sm(1, .05, r + (m[i] - .5) * .55) * (.35 + .9 * n[i]);
      const l = .5 + (at(x, y - 5) - at(x, y + 5)) * 1.5 + v * .3 + (at(x + 4, y) - at(x - 4, y)) * .7; return [q, l, m[i]]; });
    put(4 + k, (u, v, x, y) => { const i = y * C + x, r = Math.hypot(u * 1.15, v) + (m[i] - .5) * .75, f = 1 - Math.abs(n[i] * 2 - 1); const q = sm(.98, .05, r) * (.45 + .75 * f); return [q, sm(.1, .95, q), n[i]]; });
  }
  put(8, (u, v) => { const r = Math.hypot(u, v) / .8; return [sm(1, .88, r), .35 + .6 * sm(-.9, .9, -v + u * .3) * (.6 + .4 * r), sm(.28, .1, Math.hypot(u + .28, v - .34)) + .5 * sm(.16, .04, Math.abs(r - .8)) * sm(.1, .9, -v)]; });
  put(9, (u, v) => { const r = Math.hypot(u, v), q = Math.exp(-r * r * 9) * sm(1, .7, r); return [q, 1, 0]; });
  put(10, (u, v) => { const r = Math.hypot(u, v), a = Math.exp(-Math.abs(u) * 38 - Math.abs(v) * 3.6) + Math.exp(-Math.abs(v) * 38 - Math.abs(u) * 3.6) + Math.exp(-r * r * 60) + .12 * Math.exp(-r * 6); return [a * sm(1, .8, r), 1, 0]; });
  put(11, (u, v) => { const r = Math.hypot(u, v) / .86, rim = sm(.72, .97, r) * sm(1, .96, r); return [rim * .75 + .1 * sm(1, .95, r) + sm(.2, .08, Math.hypot(u + .3, v - .36)), 1, sm(.2, .08, Math.hypot(u + .3, v - .36))]; });
  { const n = fbmTile(C, 4, 4, 5); put(12, (u, v, x, y) => { const q = n[y * C + x]; return [sm(.72, .66, Math.hypot(u, v) + (q - .5) * .7), .3 + q * .7, q > .72 ? .12 : 0]; }); }
  put(13, (u, v) => [sm(.8, .74, Math.abs(u)) * sm(.52, .46, Math.abs(v)), .7 + .3 * v, 0]);
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function createParticles(ctx){
  const { THREE } = ctx, S = shared(ctx), ev = ctx.events;
  // simulação em SoA
  const F = () => new Float32Array(MAX), px = F(), py = F(), pz = F(), vx = F(), vy = F(), vz = F(), age = F(), life = F(), sz = F(), rot = F(), spin = F(), seed = F(), cr = F(), cg = F(), cb = F(), al = F(), flags = new Uint8Array(MAX), type = new Uint8Array(MAX), trail = F();
  const all = [px, py, pz, vx, vy, vz, age, life, sz, rot, spin, seed, cr, cg, cb, al, flags, type, trail];
  let n = 0, time = 0;
  const geo = new THREE.InstancedBufferGeometry(); geo.setIndex([0, 1, 2, 2, 1, 3]);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1,-1,0, 1,-1,0, -1,1,0, 1,1,0]), 3));
  const mk = name => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const A = mk('iPos'), B = mk('iCol'), C = mk('iMisc'), D = mk('iVel'), attrs = [A, B, C, D]; geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.NormalBlending,
    uniforms: { map: { value: atlas(THREE) }, uFireP: { value: S.firePos }, uFireI: { value: 0 } },
    vertexShader: `attribute vec4 iPos,iCol,iMisc,iVel; varying vec2 vUv; varying vec4 vCol; varying vec3 vM; varying vec3 vGlow; uniform vec3 uFireP; uniform float uFireI;
    void main(){
      vec4 mv=viewMatrix*vec4(iPos.xyz,1.); vec2 q=position.xy; vec3 v=(viewMatrix*vec4(iVel.xyz,0.)).xyz; float st=length(v.xy);
      if(iVel.w>0.&&st>.01){ vec2 d=v.xy/st; float l=1.+min(st*iVel.w/max(iPos.w,.01)*.6,5.); q=vec2(q.x/sqrt(l),q.y*l); q=vec2(q.x*d.y+q.y*d.x,-q.x*d.x+q.y*d.y); }
      else { float c=cos(iMisc.x),s=sin(iMisc.x); q=vec2(q.x*c-q.y*s,q.x*s+q.y*c); }
      if(iMisc.y>12.5) q.y*=abs(sin(iMisc.x*1.7))*.9+.1;
      mv.xy+=q*iPos.w; mv.z+=.03; gl_Position=projectionMatrix*mv;
      float cell=floor(iMisc.y+.5); vUv=(vec2(mod(cell,4.),floor(cell/4.))+position.xy*.496+.5)*.25;
      vCol=iCol; vM=iMisc.yzw; float dd=length(iPos.xyz-uFireP); vGlow=vec3(1.,.38,.08)*uFireI*exp(-dd*.55);
    }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vCol; varying vec3 vM; varying vec3 vGlow;
    void main(){ vec4 t=texture2D(map,vUv); float a=t.r; 
      if(vM.z>0.) a=smoothstep(vM.z*.6,vM.z*.6+.8,t.r)*(vM.x<3.5?(.2+.8*t.r)*1.9:1.7);
      a=min(a,1.)*vCol.a; if(a<.003) discard;
      vec3 c=vCol.rgb*mix(.5,1.2,t.g)+t.b*step(7.5,vM.x)*vec3(1.1);
      if(vM.x>3.5&&vM.x<7.5) c=vCol.rgb*mix(vec3(.55,.28,.15),vec3(1.35,1.45,1.6),t.g*t.g);
      if(vM.y<.5) c+=vGlow*(vCol.rgb*.8+.12);
      gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-vM.y));
    }`
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 30; mesh.raycast = () => {}; mesh.name = 'fx-particles'; ctx.scene.add(mesh);

  function kill(i){ n--; if (i !== n) for (let k = 0; k < all.length; k++) all[k][i] = all[k][n]; }
  const rnd = (a = 1) => (Math.random() * 2 - 1) * a, NO = {};
  // opts: count, power (escala força), size, speed, up, radius (espalha a origem), life, color[r,g,b], dir{x,y,z}, alpha, burning
  function emit(name, pos, o = NO){
    const t = T[name]; if (!t || !pos) return;
    const lv = level(ctx), cap = CAP[lv]; let c = (o.count ?? t.n0) * (t.st || name === 'fire' ? Math.max(.6, AMT[lv]) : AMT[lv]); c = Math.floor(c) + (Math.random() < c % 1 ? 1 : 0);
    const pw = o.power ?? 1, sp = (o.speed ?? t.sp) * (.4 + .6 * pw), up = (o.up ?? t.up) * (.35 + .65 * pw), rad = o.radius || 0, size = o.size || 1;
    while (c-- > 0){
      if (n >= cap){ const v = (Math.random() * n) | 0; if (type[v] > 2 && !o.force) return; kill(v); }
      const i = n++, an = Math.random() * 6.283, rr = Math.sqrt(Math.random()), h = sp * rr;
      const pr = rad * Math.sqrt(Math.random()), pa = Math.random() * 6.283;
      px[i] = pos.x + Math.cos(pa) * pr + rnd(.03); py[i] = pos.y + (o.height || 0) * Math.random(); pz[i] = pos.z + Math.sin(pa) * pr + rnd(.03);
      vx[i] = Math.cos(an) * h + (o.dir ? o.dir.x : 0); vz[i] = Math.sin(an) * h + (o.dir ? o.dir.z : 0); vy[i] = up * (.45 + .75 * Math.random()) + (o.dir ? o.dir.y || 0 : 0);
      age[i] = o.delay ? -Math.random() * o.delay : 0; life[i] = (o.life ?? t.life) * (.65 + .6 * Math.random()); sz[i] = size * (.7 + .6 * Math.random());
      rot[i] = t.tw ? rnd(.4) : Math.random() * 6.283; spin[i] = rnd(t.spin); seed[i] = Math.random() * 40; type[i] = t.i; al[i] = o.alpha ?? 1; flags[i] = o.burning ? 2 : 0; trail[i] = 0;
      const k = o.color || (name === 'confetti' ? CONF[(Math.random() * 5) | 0] : null); cr[i] = k ? k[0] : -1; if (k){ cg[i] = k[1]; cb[i] = k[2]; }
    }
  }
  const tp = new THREE.Vector3(), trailOpt = { count: 1, size: .22, up: .6, speed: .2, life: .35 };
  function update(dt){
    time += dt; const a = A.array, b = B.array, c = C.array, d = D.array;
    for (let i = n - 1; i >= 0; i--){
      age[i] += dt; if (age[i] >= life[i]){ kill(i); continue; } if (age[i] < 0) continue;
      const t = TYPES[type[i]];
      if (flags[i] & 1) continue;
      const k = Math.exp(-t.drag * dt); vx[i] *= k; vz[i] *= k; vy[i] = vy[i] * k + t.g * dt;
      if (t.turb){ const s = seed[i]; vx[i] += Math.sin(py[i] * 1.9 + time * 1.3 + s) * t.turb * dt; vz[i] += Math.cos(py[i] * 1.6 - time * 1.1 + s * 1.7) * t.turb * dt; }
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt; rot[i] += spin[i] * dt;
      if (flags[i] & 2){ trail[i] -= dt; if (trail[i] < 0 && n < CAP[level(ctx)] - 4){ trail[i] = .035; emit('fire', tp.set(px[i], py[i], pz[i]), trailOpt); } }
      if (t.land && vy[i] < 0){ const g = Math.abs(px[i] - SINK.x) < SINK.halfW && Math.abs(pz[i] - SINK.z) < SINK.halfD ? SINK.y + .05 : .03;
        if (py[i] < g && py[i] > g - 1.2){ py[i] = g; if (t.flip){ flags[i] |= 1; } else if (t.c === 12 && vy[i] < -3){ vy[i] *= -.3; vx[i] *= .5; vz[i] *= .5; } else { flags[i] |= 1; vx[i] = vy[i] = vz[i] = 0; life[i] = age[i] + .5 + Math.random() * .8; } } }
    }
    for (let i = 0, j = 0; i < n; i++, j += 4){
      const t = TYPES[type[i]], u = clamp(age[i] / life[i]), g = t.i === 9 ? 1 : 0, grow = 1 - (1 - u) * (1 - u);
      let s = (t.s0 + (t.s1 - t.s0) * grow) * sz[i], al0 = t.a * al[i], add = t.add, r, gg, bb;
      if (t.tw){ s = t.s1 * sz[i] * Math.sin(u * Math.PI); } 
      if (cr[i] >= 0){ r = cr[i]; gg = cg[i]; bb = cb[i]; } else { r = t.k0[0] + (t.k1[0] - t.k0[0]) * u; gg = t.k0[1] + (t.k1[1] - t.k0[1]) * u; bb = t.k0[2] + (t.k1[2] - t.k0[2]) * u; }
      if (t.ero) al0 *= Math.min(1, u * 8) * (1 - u * u);
      else al0 *= u > .75 ? (1 - u) * 4 : 1;
      if (t.c === 4) add = t.add * (1 - u * .8);
      if (age[i] < 0) s = 0;
      a[j] = px[i]; a[j + 1] = py[i]; a[j + 2] = pz[i]; a[j + 3] = s;
      b[j] = r; b[j + 1] = gg; b[j + 2] = bb; b[j + 3] = al0;
      c[j] = rot[i]; c[j + 1] = t.c + (t.n > 1 ? (seed[i] | 0) % t.n : 0); c[j + 2] = add; c[j + 3] = t.ero * u;
      d[j] = vx[i]; d[j + 1] = vy[i]; d[j + 2] = vz[i]; d[j + 3] = t.st;
    }
    geo.instanceCount = n; mesh.visible = n > 0; mat.uniforms.uFireI.value = S.fire * 1.2 + S.flash * 2;
    if (n) for (let k = 0; k < 4; k++){ const q = attrs[k]; q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; }
  }

  // ---- reações automáticas aos eventos do jogo ----
  const p0 = new THREE.Vector3(), wp = d => { if (d.pos) return p0.copy(d.pos); if (d.item && d.item.object3D) return d.item.object3D.getWorldPosition(p0); if (S.pan) return S.pan.group.getWorldPosition(p0); return p0.set(0, .6, 0); };
  ev.on('chem:splatter', d => { const p = d.power ?? .5, q = wp(d); q.y += .12;
    emit('splatter', q, { count: 10 + p * 46, power: .45 + p * .75, radius: .8, burning: false }); if (p > .3) emit('drop', q, { count: 10 * p, power: p, radius: .7 }); });
  ev.on('chem:flare', d => { const p = d.power ?? .5, q = wp(d); q.y += .3; S.flash = Math.max(S.flash, .35 + p); S.flare = Math.max(S.flare || 0, p);
    emit('fire', q, { count: 10 + 22 * p, size: .8 + p * 1.15, radius: .9, up: 4 + 6.5 * p, speed: 2 + 2.4 * p, life: .55 + .5 * p, force: true });
    emit('splatter', q, { count: 4 + 9 * p, power: .7 + p * .5, burning: true, color: [3.5, 1.5, .3], force: true });
    emit('spark', q, { count: 14 + 26 * p, up: 5 + 5 * p, speed: 5, radius: .7 });
    q.y += .9; emit('blacksmoke', q, { count: 6 + 9 * p, size: 1 + p * .6, up: 4, radius: .7, delay: .45, alpha: .8 }); });
  ev.on('chem:steam', d => { const p = d.power ?? .4, q = wp(d); q.y += .15; if (d.soft) emit('steam', q, { count: 1.5 + p * 7, size: .7 + p * .6, radius: 1, alpha: .75 }); else emit('steam', q, { count: 6 + p * 24, size: .9 + p * 1.1, power: .7 + p, radius: 1, speed: 1.8, alpha: 1.1 }); });
  ev.on('chem:fireOut', d => { const q = wp(d); q.y += .2; emit('smoke', q, { count: 14, radius: 1, delay: .5, alpha: 1.2 }); });
  ev.on('food:land', d => { const q = wp(d), s = clamp((d.speed ?? 3) / 12), ch = S.chem; if (ch && ch.oil > .04){ emit('splatter', q, { count: 3 + 22 * s * Math.min(1, ch.oil * 2.5), power: .25 + s * .5, radius: .35 }); if (ch.temp > 130) emit('steam', q, { count: 3 + 5 * s, size: .6, radius: .4 }); } else if (s > .4) emit('crumb', q, { count: 4 * s, power: .5 }); });
  ev.on('food:burnt', d => emit('blacksmoke', wp(d), { count: 9, delay: .6 }));
  ev.on('food:done', d => emit('sparkle', wp(d), { count: 5, radius: .5, height: .4, delay: .3, size: .8 }));
  ev.on('food:special', d => { const q = wp(d); switch (d.type){
    case 'spark': emit('spark', q, { count: 12 }); if (Math.random() < .4) emit('blacksmoke', q, { count: 2, size: .6 }); break;
    case 'pop': emit('crumb', q, { count: 2, color: [.95, .85, .6], power: .6 }); emit('steam', q, { count: 1, size: .5 }); break;
    case 'rubber': emit('blacksmoke', q, { count: 2, radius: .4 }); break;
    case 'melt': emit('drop', q, { count: 2, power: .3 }); break;
    case 'crack': emit('crumb', q, { count: 6, color: [.93, .8, .68], power: .7 }); break;
    case 'spit': case 'curl': case 'sizzle': emit('splatter', q, { count: 4, power: .4 }); break;
    case 'puff': emit('steam', q, { count: 4, size: .7 }); break;
    case 'caramel': emit('smoke', q, { count: 1, size: .5, alpha: .6 }); break;
    case 'shine': emit('sparkle', q, { count: 4, radius: .4, delay: .3 }); } });
  ev.on('wash:spotless', d => { const q = wp(d); q.y += .12; emit('sparkle', q, { count: 34, radius: 1.35, delay: .9, size: 1.35, force: true }); emit('bubble', q, { count: 14, radius: 1, power: 1.5 }); });

  return S.particles = { emit, update, mesh, get count(){ return n; }, clear(){ n = 0; } };
}
