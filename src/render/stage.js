import * as THREE from 'three';
import { createEnvironment } from './env.js';
import { BURNER, PAN_REST_Y, SINK, FRIDGE, BOARD, DISH } from '../core/config.js';

export const QUALITY_CFG = {
  low:    { pr: 1,    post: false, shadow: 1024, samples: 0, dof: 0, heat: 0, bloom: 0 },
  medium: { pr: 1.5,  post: true,  shadow: 1024, samples: 2, dof: 0, heat: 0, bloom: 4 },
  high:   { pr: 2,    post: true,  shadow: 2048, samples: 4, dof: 1, heat: 1, bloom: 5 },
  ultra:  { pr: 2.5,  post: true,  shadow: 4096, samples: 4, dof: 1, heat: 1, bloom: 6 }
};

// Pontos do mundo que TÊM de caber na tela em cada vista [x,y,z]
const FIT = {
  stove: [[-2.72, PAN_REST_Y, 0], [2.72, PAN_REST_Y, 0], [-2.4, 0.3, 2.35], [2.65, 1.0, -1.85], [-2.4, 3.6, -3.6], [1.7, 3.8, -3.6], [1.35, 1.1, 3.6], [-1, 0, 3.4]],
  sink: [[SINK.x - 2.1, 0.3, 2.45], [SINK.x + 2.05, 0.3, 2.45], [SINK.x - 1.95, 1.5, 2.35], [SINK.x - 2.4, 0, 0], [SINK.x + 2.4, 0, 0], [SINK.x, 3.4, -2.2], [SINK.x + 1.3, 0.9, 3.6]],
  board: [[-6.45, 0, 0.6], [-2.45, 0, 0.6], [BOARD.x, 0, 3.15], [-5.2, 0.9, -2.3], [-3, 0.2, -2.9]],
  plate: [[2.45, 0, 0.7], [5.75, 0, 0.7], [DISH.x, 0, 3.3], [DISH.x, 1.25, -2.4]],
  fridge: [[FRIDGE.x - 2.25, 1, 0.3], [FRIDGE.x + 2.25, 1, 0.3], [FRIDGE.x, -4.5, 1.6], [FRIDGE.x, 6.95, 0.3]]
};
const CX = { stove: BURNER.x, sink: SINK.x, fridge: FRIDGE.x, board: -4.45, plate: DISH.x };
const ORDER = ['sink', 'board', 'stove', 'plate', 'fridge'];   // da esquerda para a direita; view = índice/2 - 1

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DOWN = `uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv;
vec3 s(vec2 o){ vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(40.0)); if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.85, 1.9, l); c /= 1.0 + l * 0.12; } return c; }
void main(){ gl_FragColor = vec4(s(vec2(0.0)) * 0.5 + (s(vec2(1.,1.)) + s(vec2(-1.,1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,-1.))) * 0.125, 1.0); }`;
const UP = `uniform sampler2D t; uniform vec2 px; uniform float k; varying vec2 vUv;
void main(){ vec3 c = vec3(0.0);
 c += texture2D(t, vUv + px * vec2(-1.,-1.)).rgb + texture2D(t, vUv + px * vec2(1.,-1.)).rgb + texture2D(t, vUv + px * vec2(-1.,1.)).rgb + texture2D(t, vUv + px * vec2(1.,1.)).rgb;
 c += 2.0 * (texture2D(t, vUv + px * vec2(-1.,0.)).rgb + texture2D(t, vUv + px * vec2(1.,0.)).rgb + texture2D(t, vUv + px * vec2(0.,1.)).rgb + texture2D(t, vUv + px * vec2(0.,-1.)).rgb);
 c += 4.0 * texture2D(t, vUv).rgb; gl_FragColor = vec4(c / 16.0 * k, 1.0); }`;
const FINAL = `uniform sampler2D tScene, tBloom; uniform float bloomK, uTime, aspect, uHeat; uniform vec3 heatPos; uniform vec2 px; varying vec2 vUv;
#ifdef DOF
uniform sampler2D tDepth; uniform float near, far, focus, pxDof;
float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return near * far / (far - d * (far - near)); }
float coc(vec2 uv){ float z = viewZ(uv); return smoothstep(focus + 3.2, focus + 11.0, z) * 0.9 + smoothstep(focus - 4.0, focus - 8.0, z) * 0.6; }
#endif
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  vec2 uv = vUv;
  #ifdef HEAT
  if (uHeat > 0.01) {
    vec2 d = (uv - heatPos.xy) * vec2(aspect, 1.0) / heatPos.z;
    float m = smoothstep(1.25, 0.2, abs(d.x)) * smoothstep(-0.5, 0.25, d.y) * smoothstep(2.4, 0.5, d.y) * uHeat;
    float t = uTime * 3.2;
    uv.x += m * (sin(d.y * 13.0 - t * 2.3 + sin(d.x * 7.0 + t)) + 0.6 * sin(d.y * 27.0 - t * 3.7 + d.x * 11.0)) * 0.0013;
    uv.y += m * sin(d.x * 17.0 + d.y * 9.0 - t * 2.9) * 0.0009;
  }
  #endif
  vec3 c = texture2D(tScene, uv).rgb;
  #ifdef DOF
  float r = coc(uv);
  if (r > 0.02) {
    vec3 a = c; float w = 1.0; float ph = h21(gl_FragCoord.xy) * 6.283;
    for (int i = 0; i < 14; i++) { float f = float(i); float an = f * 2.39996 + ph; vec2 o = vec2(cos(an), sin(an)) * sqrt((f + 0.5) / 14.0) * r * pxDof;
      vec2 q = uv + o * px; float k = clamp(coc(q) * 1.4, 0.03, 1.0); a += min(texture2D(tScene, q).rgb, vec3(12.0)) * k; w += k; }
    c = a / w;
  }
  #endif
  c += texture2D(tBloom, uv).rgb * bloomK;
  vec2 v = (vUv - 0.5) * vec2(min(aspect, 1.0) * 0.55 + 0.45, 1.0);
  c *= mix(1.0, 0.45, smoothstep(0.32, 0.88, length(v) * 1.25));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  // leve gradação: sombras frias, altas quentes
  float l = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
  gl_FragColor.rgb = mix(gl_FragColor.rgb * vec3(0.95, 1.0, 1.06), gl_FragColor.rgb * vec3(1.035, 1.0, 0.95), smoothstep(0.05, 0.6, l));
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.018;
}`;

export function createStage(canvas, settings) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#120c08');
  scene.environment = createEnvironment(renderer); scene.environmentIntensity = 0.62;
  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 60); scene.add(camera);

  // Sol de fim de tarde pela janela (única luz com sombra) + preenchimento quente de cima
  const sun = new THREE.DirectionalLight('#ffdfba', 3.0); sun.castShadow = true;
  const SUN = new THREE.Vector3(-5.2, 10.5, -4.6);
  Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 7, bottom: -7, near: 1, far: 26 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.022; sun.shadow.radius = 3.2; sun.shadow.intensity = 0.86;
  scene.add(sun, sun.target);
  const fill = new THREE.PointLight('#ffcb98', 32, 22, 2); scene.add(fill);

  // ---------- pós ----------
  const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad);
  const mk = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const down = mk(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  const up = mk(UP, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
  const fin = mk(FINAL, { tScene: { value: null }, tBloom: { value: null }, tDepth: { value: null }, bloomK: { value: 0.2 }, uTime: { value: 0 }, aspect: { value: 1 }, uHeat: { value: 0 }, heatPos: { value: new THREE.Vector3(0.5, 0.5, 0.2) }, px: { value: new THREE.Vector2() }, near: { value: 0.5 }, far: { value: 60 }, focus: { value: 10 }, pxDof: { value: 6 } }, { toneMapped: true });
  let rt = null, chain = [], cfg = QUALITY_CFG.medium, W = 1, H = 1;
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, cam2); };
  const freeTargets = () => { if (rt) { rt.depthTexture?.dispose(); rt.dispose(); rt = null; } chain.forEach(c => c.dispose()); chain = []; };

  function allocate() {
    freeTargets(); if (!cfg.post) return;
    const w = Math.max(1, Math.floor(W * renderer.getPixelRatio())), h = Math.max(1, Math.floor(H * renderer.getPixelRatio()));
    rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: cfg.samples });
    if (cfg.dof) rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    let a = w >> 1, b = h >> 1;
    for (let i = 0; i < cfg.bloom && a > 8 && b > 8; i++, a >>= 1, b >>= 1) chain.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false }));
    fin.uniforms.px.value.set(1 / w, 1 / h); fin.uniforms.pxDof.value = h / 300;
  }

  // ---------- câmera ----------
  let view = 0, target = 0, vel = 0, time = 0, tick = 0;
  const mkPose = () => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), d: 10 }), poses = Object.fromEntries(ORDER.map(k => [k, mkPose()]));
  const v = new THREE.Vector3(), dir = new THREE.Vector3(), upv = new THREE.Vector3(), look = new THREE.Vector3(), tmpC = new THREE.PerspectiveCamera();
  function solve(name, aspect) {
    const o = poses[name], pts = FIT[name], port = Math.min(1, Math.max(0, (1.25 - aspect) / 0.75));
    const pitch = THREE.MathUtils.degToRad(name === 'fridge' ? 9 : THREE.MathUtils.lerp(43, 50, port) + (name === 'sink' ? 5 : name === 'board' ? 9 : name === 'plate' ? 7 : 0));
    tmpC.fov = camera.fov; tmpC.aspect = aspect; tmpC.near = camera.near; tmpC.far = camera.far; tmpC.updateProjectionMatrix();
    dir.set(0, -Math.sin(pitch), -Math.cos(pitch)); upv.set(0, Math.cos(pitch), -Math.sin(pitch));
    const cx = CX[name], th = Math.tan(THREE.MathUtils.degToRad(tmpC.fov / 2));
    let lo = 4, hi = 34;
    for (let k = 0; k < 18; k++) {
      const D = (lo + hi) / 2; o.t.set(cx, 0.6, 0); let ok = true;
      for (let i = 0; i < 6; i++) {
        tmpC.position.copy(o.t).addScaledVector(dir, -D); tmpC.lookAt(o.t); tmpC.updateMatrixWorld();
        let mn = 9, mx = -9, xx = 0;
        for (const p of pts) { v.set(p[0], p[1], p[2]).project(tmpC); mn = Math.min(mn, v.y); mx = Math.max(mx, v.y); xx = Math.max(xx, Math.abs(v.x)); }
        if (i < 5) o.t.addScaledVector(upv, (mn + mx) / 2 * th * D * 0.95); else ok = mn > -0.95 && mx < 0.93 && xx < 0.985;
      }
      if (ok) hi = D; else lo = D;
    }
    o.d = hi; o.p.copy(o.t).addScaledVector(dir, -hi);
  }
  function placeCamera(dt) {
    // as cinco paradas num trilho só: Catmull-Rom entre as poses, sem tranco ao passar direto por uma delas
    const u = THREE.MathUtils.clamp((view + 1) * 2, 0, 4), i = Math.min(3, u | 0), f = u - i, q = k => poses[ORDER[THREE.MathUtils.clamp(k, 0, 4)]], A = q(i), B = q(i + 1), Z = q(i - 1), Y = q(i + 2), hop = Math.sin(f * Math.PI);
    const cr = (a, b, c, d) => { let m1 = (c - a) / 2, m2 = (d - b) / 2; const g = c - b; if (m1 * g <= 0) m1 = 0; else if (Math.abs(m1) > 2.5 * Math.abs(g)) m1 = 2.5 * g; if (m2 * g <= 0) m2 = 0; else if (Math.abs(m2) > 2.5 * Math.abs(g)) m2 = 2.5 * g; const t2 = f * f, t3 = t2 * f; return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + f) * m1 + (3 * t2 - 2 * t3) * c + (t3 - t2) * m2; };
    for (const k of ['x', 'y', 'z']) { camera.position[k] = cr(Z.p[k], A.p[k], B.p[k], Y.p[k]); look[k] = cr(Z.t[k], A.t[k], B.t[k], Y.t[k]); }
    camera.position.y += hop * hop * 0.12; camera.position.z += hop * hop * 0.18;
    camera.position.x += Math.sin(time * 0.43) * 0.045 + Math.sin(time * 0.91) * 0.012; camera.position.y += Math.sin(time * 0.62) * 0.035;
    camera.lookAt(look); camera.rotateZ(Math.sin(time * 0.37) * 0.0016); camera.updateMatrixWorld();
    const cx = Math.round(THREE.MathUtils.clamp(look.x * 0.94 + 0.4 * (1 - Math.abs(view)), SINK.x + 0.6, FRIDGE.x - 0.5) * 40) / 40, fr = THREE.MathUtils.smoothstep(view, 0.5, 1);
    sun.target.position.set(cx, 0, 0.4); sun.position.copy(sun.target.position).add(SUN);
    fill.position.set(cx + 1.2 * (1 - Math.abs(view)), 7.2, THREE.MathUtils.lerp(3.6, 7.5, fr));
    fin.uniforms.focus.value = THREE.MathUtils.lerp(A.d, B.d, f);
  }

  // segura os programas já compilados: sem isto cada comida que some leva o seu junto e a próxima engasga recompilando
  const keep = () => { const P = renderer.info.programs; for (let i = P.length - 1; i >= 0 && !P[i].kept; i--) { P[i].kept = true; P[i].usedTimes++; } };
  const stage = {
    renderer, scene, camera, sun, fill, viewBlend: 0,
    setView(n) { const i = ORDER.indexOf(n); target = i < 0 ? 0 : i / 2 - 1; }, get settled() { return Math.abs(target - view) < 0.04; },
    setQuality(q) {
      cfg = QUALITY_CFG[q] || QUALITY_CFG.medium; if (settings) settings.quality = q;
      if (sun.shadow.mapSize.x !== cfg.shadow) { sun.shadow.mapSize.set(cfg.shadow, cfg.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
      fin.defines = {}; if (cfg.dof) fin.defines.DOF = 1; if (cfg.heat) fin.defines.HEAT = 1; fin.needsUpdate = true;
      renderer.shadowMap.autoUpdate = true; this.resize();
    },
    resize() {
      const p = canvas.parentElement; W = canvas.clientWidth || p?.clientWidth || innerWidth; H = canvas.clientHeight || p?.clientHeight || innerHeight;
      if (W < 2 || H < 2) { W = innerWidth || 390; H = innerHeight || 844; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.pr)); renderer.setSize(W, H, false);
      const a = W / H; camera.aspect = a; camera.fov = a < 1 ? 52 : 40; camera.updateProjectionMatrix();
      for (const k in poses) solve(k, a); fin.uniforms.aspect.value = a; allocate(); placeCamera(0);
    },
    render(dt = 1 / 60) {
      time += dt;
      // mola amortecida: arranca macio e assenta sem passar do ponto
      for (let n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; n > 0; n--) { vel += ((target - view) * 60 - vel * 15.6) * h; vel = THREE.MathUtils.clamp(vel, -2.6, 2.6); view += vel * h; } if (Math.abs(target - view) < 0.0008 && Math.abs(vel) < 0.01) { view = target; vel = 0; } view = THREE.MathUtils.clamp(view, -1, 1);
      this.viewBlend = view; camera.userData.viewBlend = this.viewBlend; placeCamera(dt);
      if (!cfg.post) { // low: sombra atualizada em quadros alternados
        renderer.shadowMap.autoUpdate = false; if ((tick ^= 1)) renderer.shadowMap.needsUpdate = true;
        renderer.setRenderTarget(null); renderer.render(scene, camera); keep(); return;
      }
      renderer.setRenderTarget(rt); renderer.render(scene, camera);
      const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      let src = rt;
      for (let i = 0; i < chain.length; i++) { down.uniforms.t.value = src.texture; down.uniforms.first.value = i ? 0 : 1; down.uniforms.px.value.set(1 / src.width, 1 / src.height); pass(down, chain[i]); src = chain[i]; }
      const ac = renderer.autoClear; renderer.autoClear = false;
      for (let i = chain.length - 1; i > 0; i--) { up.uniforms.t.value = chain[i].texture; up.uniforms.px.value.set(1 / chain[i].width, 1 / chain[i].height); up.uniforms.k.value = 0.85; pass(up, chain[i - 1]); }
      renderer.autoClear = ac;
      const u = fin.uniforms; u.tScene.value = rt.texture; u.tBloom.value = chain[0]?.texture || null; u.tDepth.value = rt.depthTexture || null; u.uTime.value = time % 100;
      if (cfg.heat) {
        u.uHeat.value = (camera.userData.heat || 0) * Math.max(0, 1 - 2 * Math.abs(this.viewBlend));
        v.set(BURNER.x, PAN_REST_Y + 0.4, BURNER.z).project(camera); u.heatPos.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, 1.7 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * poses.stove.d));
      }
      pass(fin, null); renderer.shadowMap.autoUpdate = auto;
      keep();
    }
  };
  // compila tudo que está visível já no formato de saída certo (evita engasgo ao virar para a pia/geladeira)
  scene.userData.compile = () => { const o = renderer.getRenderTarget(); renderer.setRenderTarget(cfg.post ? rt : null); renderer.compile(scene, camera); renderer.setRenderTarget(o); };
  stage.setQuality(settings?.quality && QUALITY_CFG[settings.quality] ? settings.quality : 'medium');
  return stage;
}
