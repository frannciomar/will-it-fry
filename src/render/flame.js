// Chama do queimador: fitas voltadas para a câmera seguindo a trajetória do gás (sobe livre ou se espalha sob a panela).
import * as THREE from 'three';
import { noiseTex } from './textures.js';

export function createFlame(quality) {
  const group = new THREE.Group(), low = quality === 'low', nOut = low ? 26 : 40, nIn = low ? 8 : 14, N = nOut + nIn;
  const SEG = 9, pos = [], idx = [];
  for (let j = 0; j <= SEG; j++) for (const s of [-1, 1]) pos.push(s, j / SEG, 0);
  for (let j = 0; j < SEG; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = N;
  const inst = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { const o = i < nOut; inst.set([(o ? i / nOut : (i - nOut) / nIn) * Math.PI * 2 + (o ? 0 : 0.2), o ? 0.86 : 0.36, Math.random() * 100, o ? 1 : 0], i * 4); }
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(inst, 4));
  const U = { uT: { value: 0 }, uL: { value: 0 }, uPan: { value: 0 }, uPanR: { value: 1.3 }, uPanY: { value: 0.46 }, uN: { value: noiseTex() } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aI; uniform float uT, uL, uPan, uPanR, uPanY; varying vec2 vP; varying float vS, vO; varying float vRad;
      float fl(float t){ return 0.5 + 0.5 * sin(uT * 11.0 + aI.z * 7.0 + t * 3.0) * sin(uT * 7.3 + aI.z * 3.1); }
      vec3 path(float t){
        float len = (aI.w > 0.5 ? 1.0 : 0.62) * (0.22 + uL * 0.95) * (0.80 + 0.32 * fl(t));
        float w = sin(uT * 6.0 + aI.z * 5.0 + t * 5.0) * 0.07 * t * (0.4 + uL); float an = aI.x + w / max(aI.y, 0.3);
        // livre: sobe levemente aberta
        float rF = aI.y + 0.16 * sqrt(t) * (0.4 + uL) - 0.12 * t * t * uL, yF = 0.29 + len * 1.15 * t;
        // sob a panela: sobe, bate no fundo e escorre para fora, lambendo a lateral
        float reach = len * 1.2; float rP = aI.y + reach * t; float yP = 0.29 + (uPanY - 0.31) * (1.0 - exp(-t * 5.0)); yP += max(0.0, rP - uPanR - 0.40) * 1.5 + 0.10 * smoothstep(uPanR + 0.1, uPanR + 0.4, rP) + 0.03 * sin(uT * 9.0 + aI.z + t * 9.0) * t;
        float r = mix(rF, rP, uPan), y = mix(yF, yP, uPan); return vec3(sin(an) * r, y, cos(an) * r); }
      void main(){ float t = position.y; vec3 p = path(t), q = path(t + 0.04); vec4 mp = modelMatrix * vec4(p, 1.0); vec3 tg = normalize(q - p); vec3 vd = normalize(cameraPosition - mp.xyz);
        vec3 sd = cross(tg, vd); sd /= max(length(sd), 0.25); float w = (aI.w > 0.5 ? 0.125 : 0.10) * (0.75 + uL * 0.45) * (1.0 + uPan * t * 0.75);
        mp.xyz += sd * position.x * w; vP = vec2(position.x, t); vS = aI.z; vO = aI.w; vRad = length(p.xz); gl_Position = projectionMatrix * viewMatrix * mp; }`,
    fragmentShader: `uniform float uT, uL, uPan; uniform sampler2D uN; varying vec2 vP; varying float vS, vO; varying float vRad;
      void main(){ float t = vP.y, x = abs(vP.x);
        float n = texture2D(uN, vec2(vP.x * 0.22 + vS, t * 0.55 - uT * 1.35)).r, n2 = texture2D(uN, vec2(vP.x * 0.5 + vS * 1.7, t * 1.1 - uT * 2.1)).r;
        float wid = pow(t + 0.03, 0.38) * pow(max(1.0 - t, 0.0), 0.75) * 1.45; float e = x + (n - 0.5) * mix(0.75, 0.45, uPan) * t;
        float body = smoothstep(wid, wid * mix(0.35, 0.0, uPan), e) * smoothstep(1.02, 0.55 - 0.2 * uPan, t + (n2 - 0.5) * 0.45);
        float edge = smoothstep(wid * 0.35, wid * 0.8, e);
        float cone = smoothstep(0.36, 0.05, t) * smoothstep(0.55, 0.12, x);
        float warm = smoothstep(0.35, 0.95, t + (n - 0.5) * 0.7) * smoothstep(0.25, 0.95, uL);
        vec3 c = mix(vec3(0.0, 0.20, 0.72), vec3(0.03, 0.52, 1.15), edge) * (0.55 + 0.75 * edge);
        c = mix(c * (1.0 - 0.4 * smoothstep(0.3, 0.8, t) * uL), mix(vec3(0.55, 0.62, 0.50), vec3(1.15, 0.42, 0.05), smoothstep(0.25, 0.7, warm)), smoothstep(0.0, 0.45, warm)); c += vec3(0.35, 0.95, 1.5) * cone * 1.5;
        float a = body * (0.55 + 0.45 * uL) * smoothstep(0.0, 0.06, uL) * smoothstep(0.0, 0.05, t + 0.03);
        gl_FragColor = vec4(c * mix(1.35, 0.95, uL) * a, a * 0.55);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 4; group.add(mesh);
  // clarão refletido no inox em volta do queimador
  const gm = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uL; uniform sampler2D uN; varying vec2 vP; void main(){ float r = length(vP), a = atan(vP.y, vP.x); float n = texture2D(uN, vec2(a * 0.95, uT * 0.5 + r * 0.05)).r;
      float k = exp(-pow((r - 1.02) * 2.1, 2.0)) + 0.35 * exp(-r * 1.1); vec3 c = mix(vec3(0.0, 0.22, 0.55), vec3(0.95, 0.42, 0.08), smoothstep(0.3, 1.0, uL) * smoothstep(1.0, 1.7, r + n * 0.5) * 0.9);
      gl_FragColor = vec4(c * k * (0.55 + n * 0.8) * uL * 0.4 * smoothstep(2.5, 1.8, r) * smoothstep(1.45, 1.2, vP.y), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const glow = new THREE.Mesh(new THREE.CircleGeometry(2.5, 48), gm); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.158; glow.renderOrder = 3; group.add(glow);
  const light = new THREE.PointLight('#3f9cff', 0, 7, 1.8); light.position.set(0, 0.34, 0.15); group.add(light);
  const cB = new THREE.Color('#3f9cff'), cO = new THREE.Color('#ff8a35');
  return {
    group, light,
    update(t, level, pan) {
      U.uT.value = t % 1000; U.uL.value = level; mesh.visible = glow.visible = level > 0.004;
      let k = 0; if (pan) { const p = pan.group.position, d = Math.hypot(p.x, p.z); k = (1 - Math.min(1, Math.max(0, (d - 0.5) / 1.0))) * (1 - Math.min(1, Math.max(0, (p.y - 0.75) / 0.7))); U.uPanR.value = pan.floorRadius * 1.0; U.uPanY.value = p.y - 0.10; }
      U.uPan.value = k; const f = 0.86 + 0.09 * Math.sin(t * 17.3) + 0.06 * Math.sin(t * 29.1 + 1.3) + 0.05 * Math.sin(t * 7.7);
      light.color.lerpColors(cB, cO, Math.min(1, Math.max(0, level * 1.25 - 0.25))); light.intensity = level * f * 10 * (1 - 0.5 * k); light.distance = 7 - 2.4 * k;
    }
  };
}
