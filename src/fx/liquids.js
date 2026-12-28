import { shared, foodItems, level, clamp } from './shared.js';
import { noiseTexture2D } from './noise.js';
import { createPanFire } from './fire.js';
// Lâmina líquida simulada (águas rasas em grade escalonada) dentro da frigideira + filetes de despejo.
const GRID = [30, 42, 56, 64], OIL_D = .15, WAT_D = .17;

// Material PBR em que o brilho especular não some com a transparência.
function wet(THREE, params, hook){
  const m = new THREE.MeshPhysicalMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, metalness: 0, roughness: .06, ior: 1.46, ...params });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'float wetSpec=1.;\nvoid main() {')
      .replace('#include <opaque_fragment>', 'gl_FragColor=vec4((totalDiffuse+totalEmissiveRadiance)*diffuseColor.a+totalSpecular*wetSpec,diffuseColor.a);').replace('#include <premultiplied_alpha_fragment>', '');
    hook && hook(s);
  };
  m.customProgramCacheKey = () => hook ? 'wif-pool' : 'wif-wet';
  return m;
}

export function createLiquids(ctx){
  const { THREE } = ctx, S = shared(ctx), fire = createPanFire(ctx), noise = noiseTexture2D(THREE), half = THREE.DataUtils.toHalfFloat;
  const U = { tH: { value: null }, tN: { value: noise }, uTx: { value: 1 / 42 }, uDx: { value: .07 }, uT: { value: 0 }, uHeat: { value: 0 }, uOld: { value: 0 }, uWet: { value: 0 }, uRun: { value: new THREE.Vector2() }, uFizz: { value: 0 } };
  const mat = wet(THREE, { color: 0xffffff }, s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tH; varying vec2 vP; varying vec2 vL;')
      .replace('#include <begin_vertex>', 'vP=uv; vL=position.xz; vec4 hh=texture2D(tH,uv); vec3 transformed=position; transformed.y+=hh.r+hh.g+.006;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tH,tN; uniform float uTx,uDx,uT,uHeat,uOld,uWet,uFizz; uniform vec2 uRun; uniform mat3 normalMatrix; varying vec2 vP; varying vec2 vL;
      vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
      // bolhas: cúpulas que crescem e estouram. xy=inclinação z=borda w=cobertura
      vec4 bub(vec2 p,float dens,float sp){ vec2 c=floor(p),f=p-c; vec4 o=vec4(0.);
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 id=c+g; float ph=h2(id+3.7).x; float k=uT*sp*(.6+ph)+ph*9.; float ep=mod(floor(k),61.); vec2 r=h2(id+ep*7.13); float a=fract(k);
          if(r.x>dens) continue; vec2 d=g+.2+.6*h2(id+ep*3.1)-f; float R=(.2+.28*r.y)*smoothstep(0.,.55,a)*(1.-smoothstep(.93,1.,a)); float l=length(d)/max(R,.001);
          if(l<1.&&R>.01){ o=vec4(-d/R*l*l,smoothstep(.62,.95,l),1.); } }
        return o; }`)
    .replace('#include <color_fragment>', `
      vec4 H=texture2D(tH,vP); vec2 e=vec2(uTx,0.);
      vec4 Hx=texture2D(tH,vP+e.xy)-texture2D(tH,vP-e.xy), Hz=texture2D(tH,vP+e.yx)-texture2D(tH,vP-e.yx);
      vec4 n1=texture2D(tN,vL*.31+vec2(uT*.021,-uT*.013)), n2=texture2D(tN,vL*.83-vec2(uT*.03,uT*.019));
      float oil=max(H.r,0.), wat=max(H.g,0.);
      float film=uWet*smoothstep(.38,.62,texture2D(tN,vL*.42+uRun).r+uWet*.25);
      float tot=oil+wat+film*.02, wf=clamp((wat+film*.02)/max(tot,1e-4),0.,1.);
      float cov=smoothstep(.0008,.0045,tot+(n2.b-.5)*.0025*step(tot,.012))*smoothstep(.4,.62,H.a);
      if(cov<.01) discard;
      vec2 sl=vec2(Hx.r+Hx.g,Hz.r+Hz.g)/(2.*uDx)*2.2;
      // convecção do óleo quente (trama que treme) e ondulação
      float amp=(.05+.13*uHeat*(1.-wf)*smoothstep(0.,.03,oil))+.25*film;
      vec2 q0=vL*.9+vec2(uT*.05,n1.r*.3), q1=vL*.9+vec2(n1.g*.3,-uT*.045);
      sl+=vec2(texture2D(tN,q0*.6).r-texture2D(tN,q0*.6+vec2(.05,0.)).r,texture2D(tN,q1*.6).r-texture2D(tN,q1*.6+vec2(0.,.05)).r)*amp*2.2;
      if(film>.01) sl+=(vec2(texture2D(tN,vL*1.3+uRun*3.).r,texture2D(tN,vL*1.3+uRun*3.+.5).r)-.5)*film*.9;
      float bi=clamp(H.b+uFizz*wf*step(.004,wat),0.,1.); vec4 bb=vec4(0.);
      if(bi>.03){ vec4 b1=bub(vL*6.,bi*.95,1.7), b2=bub(vL*14.+3.3,bi,2.6); bb=b1.w>.5?b1:b2; bb*=smoothstep(.0,.012,tot); sl=mix(sl,-bb.xy*1.5,bb.w*.85); }
      float froth=bi*bi*.45*n2.a;
      vec3 oc=mix(vec3(.30,.15,.012),vec3(.10,.04,.010),uOld), c=mix(oc,vec3(.09,.14,.16),wf);
      float al=mix(1.-exp(-tot*mix(.7,4.,uOld)),1.-exp(-tot*2.0),wf)*.9+.02; al=max(al,bb.z*.42+froth+bb.w*.05);
      c=mix(c,mix(vec3(.62,.44,.2),vec3(.42,.48,.5),wf),clamp(bb.z*.4+froth*.6,0.,.55));
      float ca=pow(1.-abs(texture2D(tN,vL*.55+sl*.12+uT*.012).r*2.-1.),7.);
      diffuseColor=vec4(c*(1.+ca*.10*smoothstep(.01,.08,tot)),al*cov); wetSpec=cov*mix(1.,.6,wf)*mix(1.,.3,film*(1.-smoothstep(0.,.01,oil+wat)));`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.12,.13,wf)+froth*.4+.22*film*(1.-smoothstep(0.,.01,oil+wat));')
    .replace('#include <normal_fragment_maps>', 'normal=normalize(normalMatrix*vec3(-sl.x,1.,-sl.y));');
  });
  // Passe de absorção: multiplica o que está atrás. É o que faz o óleo ser âmbar TRANSLÚCIDO em vez de tinta.
  const tint = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    vertexShader: `uniform sampler2D tH; varying vec2 vP,vL; void main(){ vP=uv; vL=position.xz; vec4 hh=texture2D(tH,uv); vec3 p=position; p.y+=hh.r+hh.g+.005; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform sampler2D tH,tN; uniform float uOld,uT; varying vec2 vP,vL; void main(){ vec4 H=texture2D(tH,vP); float o=max(H.r,0.),w=max(H.g,0.),c=smoothstep(.0008,.0045,o+w)*smoothstep(.4,.62,H.a);
      vec3 T=exp(-(o*mix(vec3(1.1,5.6,22.),vec3(9.,21.,44.),uOld)+w*vec3(1.4,.6,.5))*1.35);
      float n=texture2D(tN,vL*.5+vec2(uT*.02,-uT*.016)).r+texture2D(tN,vL*.8-vec2(uT*.017,uT*.023)).g-1.; T*=1.+n*.35*smoothstep(.01,.07,o+w);
      gl_FragColor=vec4(mix(vec3(1.),T,c),1.); }` });
  let under = null;
  let N = 0, h, w, b, ux, uz, ok, frac, bed, buf, tex = null, mesh = null, curPan = null, dx = .07, cells = 0, X0 = 0;

  function build(pan){
    N = GRID[level(ctx)]; curPan = pan; const R = pan.radius * 1.04, n = N * N; dx = 2 * R / N; X0 = -R + dx / 2;
    h = new Float32Array(n); w = new Float32Array(n); b = new Float32Array(n); ux = new Float32Array(n); uz = new Float32Array(n); ok = new Uint8Array(n); frac = new Uint16Array(n); bed = new Float32Array(n); buf = new Uint16Array(n * 4); cells = 0;
    const geo = new THREE.PlaneGeometry(2 * R - dx, 2 * R - dx, N - 1, N - 1); geo.rotateX(-Math.PI / 2);
    const P = geo.attributes.position, V = geo.attributes.uv; let lo = 9;
    for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++){ const x = X0 + k * dx, z = X0 + j * dx; let f = 0; for (let v = 0; v < 25; v++) f += pan.contains(x + (v % 5 - 2) * dx * .3, z + ((v / 5 | 0) - 2) * dx * .3) ? .04 : 0; frac[i] = half(f); ok[i] = f > .3 ? 1 : 0; cells += ok[i]; bed[i] = pan.floorAt ? pan.floorAt(x, z) || 0 : 0; if (ok[i]) lo = Math.min(lo, bed[i]); P.setXYZ(i, x, bed[i], z); V.setXY(i, (k + .5) / N, (j + .5) / N); }
    // área molhável efetiva (wok/barro: só o fundo segura líquido)
    let eff = 0; for (let i = 0; i < n; i++) if (ok[i] && bed[i] < lo + .12) eff++; cells = Math.max(20, Math.min(cells, eff));
    for (let i = 0; i < n; i++) if (!ok[i]){ const k = i % N, j = (i / N) | 0; let s = 0, c = 0; for (const q of [k > 0 ? i - 1 : -1, k < N - 1 ? i + 1 : -1, j > 0 ? i - N : -1, j < N - 1 ? i + N : -1]) if (q >= 0 && ok[q]){ s += bed[q]; c++; } P.setY(i, c ? s / c : lo); }
    if (tex) tex.dispose(); tex = new THREE.DataTexture(buf, N, N, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    U.tH.value = tex; U.uTx.value = 1 / N; U.uDx.value = dx;
    if (mesh){ mesh.removeFromParent(); mesh.geometry.dispose(); }
    mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 5; mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.frustumCulled = false; mesh.name = 'fx-liquid'; pan.group.add(mesh);
    if (under) under.removeFromParent(); under = new THREE.Mesh(geo, tint); under.renderOrder = 4.5; under.raycast = () => {}; under.frustumCulled = false; under.name = 'fx-tint'; mesh.add(under);
  }
  // deposita/retira volume até igualar o alvo da química
  let sx = 0, sz = 0, srcOn = 0;
  function match(f, target){
    let sum = 0; const n = N * N; for (let i = 0; i < n; i++) sum += f[i];
    const need = target - sum; if (Math.abs(need) < 1e-6) return;
    if (need < 0){ const k = target <= 0 ? 0 : target / sum; for (let i = 0; i < n; i++) f[i] *= k; return; }
    const src = srcOn > 0, cx = src ? sx : 0, cz = src ? sz : 0, s2 = src ? .04 : .3, r = Math.ceil(2.4 * Math.sqrt(s2) / dx), ci = clamp(Math.round((cx - X0) / dx), 0, N - 1), cj = clamp(Math.round((cz - X0) / dx), 0, N - 1); let ws = 0;
    for (let pass = 0; pass < 2; pass++) for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let k = Math.max(0, ci - r); k <= Math.min(N - 1, ci + r); k++){ const i = j * N + k; if (!ok[i]) continue; const g = Math.exp(-((k - ci) * (k - ci) + (j - cj) * (j - cj)) * dx * dx / s2); if (!pass) ws += g; else if (ws > 0) f[i] += need * g / ws; }
    if (ws <= 0) for (let i = 0; i < n; i++) if (ok[i]) f[i] += need / cells;
  }
  function step(dt, ax, az, ay){
    const g = 48 * ay, n = N, k = dt / dx, l = .23 / k;
    for (let j = 0; j < n; j++) for (let i = 0, q = j * n; i < n; i++, q++){
      if (!ok[q]){ ux[q] = uz[q] = 0; continue; }
      const d = h[q] + w[q], A = bed[q] + d;
      if (i < n - 1 && ok[q + 1]){ const e = q + 1, D = h[e] + w[e], m = d > D ? d : D; let u = (ux[q] + dt * (ax - g * (bed[e] + D - A) / dx)) / (1 + dt * .24 / (m + .008)); ux[q] = u > l ? l : u < -l ? -l : u; } else ux[q] = 0;
      if (j < n - 1 && ok[q + n]){ const e = q + n, D = h[e] + w[e], m = d > D ? d : D; let u = (uz[q] + dt * (az - g * (bed[e] + D - A) / dx)) / (1 + dt * .24 / (m + .008)); uz[q] = u > l ? l : u < -l ? -l : u; } else uz[q] = 0;
    }
    for (let q = 0; q < n * n; q++){
      let u = ux[q]; if (u !== 0){ const e = q + 1, s = u > 0 ? q : e, f = u * k, a = h[s] * f, c = w[s] * f; h[q] -= a; h[e] += a; w[q] -= c; w[e] += c; }
      u = uz[q]; if (u !== 0){ const e = q + n, s = u > 0 ? q : e, f = u * k, a = h[s] * f, c = w[s] * f; h[q] -= a; h[e] += a; w[q] -= c; w[e] += c; }
    }
  }

  // ---- filetes ----
  const SEG = 22, RAD = 9;
  function makeStream(col, op, r0, visc){
    const g = new THREE.CylinderGeometry(1, 1, 1, RAD, SEG, true), m = new THREE.Mesh(g, wet(THREE, { color: col, opacity: op, roughness: .04, side: THREE.DoubleSide }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 6; m.raycast = () => {}; ctx.scene.add(m); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    return { m, r0, visc, on: false, head: 0, tail: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), seen: 0, sp: 0 };
  }
  const streams = { oil: makeStream(0xc48a12, .8, .085, 1), water: makeStream(0x40545e, .22, .1, 0), soap: makeStream(0x3fc46a, .82, .06, 1.4) }, KINDS = Object.keys(streams);
  let clock = 0;
  function pour(kind, from, to, active){
    const s = streams[kind]; if (!s) return;
    if (active){ if (!s.on && s.tail > 0) s.head = s.tail = 0; s.on = true; s.seen = clock; if (from) s.a.copy(from); if (to) s.b.copy(to); }
    else s.on = false;
  }
  const lp = new THREE.Vector3(), dropO = { count: 1, power: .28 };
  function updStream(kind, s, dt, pan){
    if (s.on && clock - s.seen > .12) s.on = false;                       // quem chamou parou de despejar
    if (!s.on && s.head <= 0){ s.m.visible = false; return; }
    const sp = 9 / Math.max(.3, s.a.distanceTo(s.b)) * dt; s.head = Math.min(1, s.head + sp);
    if (!s.on){ s.tail += sp; if (s.tail >= 1) s.head = s.tail = 0; }
    s.m.visible = s.head > s.tail + .01; if (!s.m.visible) return;
    const P = s.m.geometry.attributes.position, Q = s.m.geometry.attributes.normal, dX = s.b.x - s.a.x, dY = s.b.y - s.a.y, dZ = s.b.z - s.a.z;
    for (let j = 0, i = 0; j <= SEG; j++){
      const u = s.tail + (s.head - s.tail) * j / SEG, y = s.a.y + dY * (u * .3 + u * u * .7), wob = Math.max(.1, 1 - s.visc * .7) * u * .03;
      const cx = s.a.x + dX * u + Math.sin(u * 11 - clock * 17) * wob, cz = s.a.z + dZ * u + Math.cos(u * 9 - clock * 14) * wob;
      let r = s.r0 / Math.sqrt(1 + u * 2.6) * (1 + (.06 + .22 * u * (1 - Math.min(1, s.visc))) * Math.sin(u * 24 - clock * 32));
      if (u > .94 && s.head >= 1) r *= 1 + (u - .94) * 22; if ((j === 0 && s.tail > 0) || (j === SEG && s.head < 1)) r *= .15;
      for (let k = 0; k <= RAD; k++, i++){ const a = k / RAD * 6.28318, c = Math.cos(a), q = Math.sin(a); P.setXYZ(i, cx + c * r, y, cz + q * r); Q.setXYZ(i, c, .15, q); }
    }
    P.needsUpdate = Q.needsUpdate = true;
    if (s.head >= 1){
      lp.copy(s.b); pan.group.worldToLocal(lp); if (kind !== 'soap' && pan.contains(lp.x, lp.z)){ sx = lp.x; sz = lp.z; srcOn = .15; }
      s.sp -= dt; if (s.sp < 0 && S.particles){ s.sp = kind === 'water' ? .04 : .1; S.particles.emit(kind === 'oil' ? 'splatter' : kind === 'water' ? 'drop' : 'bubble', s.b, dropO); }
    }
  }

  // ---- gotas de Leidenfrost: água em metal seco muito quente patina em vez de ferver ----
  const NB = 18, beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), wet(THREE, { color: 0x3a4c55, opacity: .2, roughness: .02, ior: 1.33 }), NB), bs = new Float32Array(NB * 5), M = new THREE.Matrix4();
  beads.visible = false; beads.frustumCulled = false; beads.renderOrder = 6; beads.raycast = () => {}; beads.name = 'fx-beads'; beads.matrixAutoUpdate = false; ctx.scene.add(beads); let beadOn = false;
  function updBeads(dt, pan, chem, ax, az){
    const on = chem.water > .002 && chem.oil < .03 && chem.temp > (beadOn ? 175 : 195);
    if (on && !beadOn) for (let q = 0; q < NB * 5; q += 5){ const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * (srcOn > 0 ? .4 : .9); bs[q] = (srcOn > 0 ? sx : 0) + Math.cos(a) * r; bs[q + 1] = (srcOn > 0 ? sz : 0) + Math.sin(a) * r; bs[q + 2] = Math.cos(a) * 2; bs[q + 3] = Math.sin(a) * 2; bs[q + 4] = .4 + Math.random() * .9; }
    beadOn = beads.visible = on; if (!on) return;
    const R = .19 * Math.cbrt(Math.min(1, chem.water * 2.2)); beads.matrix.copy(pan.group.matrixWorld); beads.matrixWorldNeedsUpdate = true;
    for (let i = 0, q = 0; i < NB; i++, q += 5){
      bs[q + 2] += (ax * .6 + (Math.random() - .5) * 26 - bs[q] * 1.2) * dt; bs[q + 3] += (az * .6 + (Math.random() - .5) * 26 - bs[q + 1] * 1.2) * dt; const x = bs[q] + bs[q + 2] * dt, z = bs[q + 1] + bs[q + 3] * dt;
      if (pan.contains(x * 1.08, z * 1.08)){ bs[q] = x; bs[q + 1] = z; } else { bs[q + 2] *= -.8; bs[q + 3] *= -.8; bs[q] *= .985; bs[q + 1] *= .985; }
      const r = R * bs[q + 4], wv = Math.sin(clock * 19 + i * 2) * .12; M.makeScale(r * (1 + wv), r * .72 * (1 - wv), r * (1 - wv)); M.setPosition(bs[q], (pan.floorAt ? pan.floorAt(bs[q], bs[q + 1]) || 0 : 0) + r * .7 + .01, bs[q + 1]); beads.setMatrixAt(i, M);
    }
    beads.instanceMatrix.needsUpdate = true;
  }

  const qt = new THREE.Quaternion(), dn = new THREE.Vector3(), pos = new THREE.Vector3(), lastP = new THREE.Vector3(), vel = new THREE.Vector3(), lastV = new THREE.Vector3(), acl = new THREE.Vector3(), ip = new THREE.Vector3();
  let first = true, emT = 0, old = 0, spitT = 0; const steamO = { count: 1, size: .6, radius: .3, alpha: .8 }, smokeO = { count: 1, radius: .9, alpha: .5, size: 1 }, spitO = { count: 1, power: .3 };
  function update(dt, a){
    const pan = a.pan, chem = a.chem; if (!pan || !chem) return; S.pan = pan; S.chem = chem; clock += dt; U.uT.value = clock;
    if (pan !== curPan || N !== GRID[level(ctx)]){ build(pan); first = true; }
    if (mesh.parent !== pan.group) pan.group.add(mesh);
    for (let i = 0; i < 3; i++) updStream(KINDS[i], streams[KINDS[i]], dt, pan);
    // gravidade aparente no referencial da frigideira
    pan.group.getWorldPosition(pos); pan.group.getWorldQuaternion(qt).invert();
    if (first){ lastP.copy(pos); lastV.set(0, 0, 0); first = false; }
    const id = 1 / Math.max(dt, .004); vel.subVectors(pos, lastP).multiplyScalar(id); if (vel.lengthSq() > 3600) vel.set(0, 0, 0); acl.subVectors(vel, lastV).multiplyScalar(-.28 * id).clampLength(0, 60); lastP.copy(pos); lastV.copy(vel);
    dn.set(acl.x, -60 + acl.y, acl.z).applyQuaternion(qt);
    const ax = clamp(dn.x, -45, 45), az = clamp(dn.z, -45, 45), ay = clamp(-dn.y / 60, .15, 1.8);
    updBeads(dt, pan, chem, ax, az);
    const ot = chem.oil * OIL_D * cells, wt = beadOn ? 0 : chem.water * WAT_D * cells, items = foodItems(ctx), hot = clamp((chem.temp - 105) / 70);
    srcOn = Math.max(0, srcOn - dt); match(h, ot); match(w, wt);
    const wetN = S.wash ? S.wash.wet : 0, any = ot + wt > 1e-4 || wetN > .02, n = N * N;
    if (any){
      // fonte de bolhas: comida em contato + água fervendo + óleo em chamas
      const k = Math.exp(-dt * 5), base = (chem.water > .01 && chem.temp > 98 ? .75 * clamp((chem.temp - 96) / 20) : 0) + (chem.fire > .1 ? .25 : 0); for (let i = 0; i < n; i++){ const v = b[i] * k; b[i] = v > base ? v : base; }
      if (hot > 0) for (let t = 0; t < items.length; t++){
        const it = items[t]; if (!it.inPan || !it.object3D || !it.def) continue; it.object3D.getWorldPosition(ip); pan.group.worldToLocal(ip); const R = it.def.size * .95 + .12; if (ip.y > R + .5) continue;
        const st = hot * (.45 + it.def.water * 1.3) * (it.state === 'burnt' ? .35 : 1), r = Math.ceil(R * 1.3 / dx), ci = Math.round((ip.x - X0) / dx), cj = Math.round((ip.z - X0) / dx);
        for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(N - 1, ci + r); i++){ const d = Math.sqrt((i - ci) * (i - ci) + (j - cj) * (j - cj)) * dx / R, e = j * N + i, v = Math.min(1, st * 1.3) * clamp((1.3 - d) / .45); if (v > b[e]) b[e] = v; if (v > .3 && Math.random() < dt * 5){ ux[e] += (Math.random() - .5) * .7; uz[e] += (Math.random() - .5) * .7; } }
        spitT -= dt; if (S.particles && spitT < 0 && chem.oil > .03){ spitT = .16 / (.2 + st); const an = Math.random() * 6.28; ip.x += Math.cos(an) * R; ip.z += Math.sin(an) * R; ip.y = .06; pan.group.localToWorld(ip); if (Math.random() < .55) S.particles.emit('splatter', ip, spitO); if (Math.random() < .5 * st + .1) S.particles.emit('steam', ip, steamO); }
      }
      if (ot + wt > 1e-4){ const c = dt > .02 ? 3 : 2; for (let i = 0; i < c; i++) step(dt / c, ax, az, ay); }
      for (let i = 0, j = 0; i < n; i++, j += 4){
        if (ok[i]){ buf[j] = half(h[i]); buf[j + 1] = half(w[i]); buf[j + 2] = half(b[i]); buf[j + 3] = frac[i]; continue; }
        // sangra uma célula além da borda para a interpolação não cavar um vão junto à parede
        const x = i % N; let s = 0, s1 = 0, s2 = 0, s3 = 0; for (let v = 0; v < 4; v++){ const e = v === 0 ? (x > 0 ? i - 1 : -1) : v === 1 ? (x < N - 1 ? i + 1 : -1) : v === 2 ? i - N : i + N; if (e >= 0 && e < n && ok[e]){ s++; s1 += h[e]; s2 += w[e]; s3 += b[e]; } }
        if (s){ buf[j] = half(s1 / s); buf[j + 1] = half(s2 / s); buf[j + 2] = half(s3 / s); buf[j + 3] = frac[i]; } else buf[j] = buf[j + 1] = buf[j + 2] = buf[j + 3] = 0;
      }
      tex.needsUpdate = true;
    }
    mesh.visible = any;
    old = chem.oil < .01 ? 0 : clamp(old + dt * (clamp((chem.temp - 215) / 90) * .03 + chem.fire * .06) - (streams.oil.on ? dt * .3 : 0), 0, .9);
    U.uOld.value = old; U.uHeat.value = clamp((chem.temp - 60) / 170); U.uFizz.value = chem.temp > 97 ? .5 : 0; U.uWet.value = wetN; U.uRun.value.x += dt * (.02 + ax * .004); U.uRun.value.y += dt * (.05 + az * .004);
    // fumaça contínua do óleo passando do ponto
    emT -= dt; if (emT < 0 && S.particles && chem.temp > 215 && chem.oil > .01){ const s = clamp((chem.temp - 215) / 90); emT = .32 - s * .2; smokeO.alpha = .35 + s * .7; smokeO.size = .8 + s * .5; pos.y += .15; S.particles.emit('smoke', pos, smokeO); pos.y -= .15; }
    fire.update(dt, pan, chem);
  }
  return { update, pour, fire, get mesh(){ return mesh; } };
}
