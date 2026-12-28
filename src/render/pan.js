import * as THREE from 'three';
import { noiseTex, woodTex, castTex, brushedTex } from './textures.js';
import { contourSurface, loft } from './geom.js';
import { PAN_REST_Y } from '../core/config.js';

const TAU = Math.PI * 2;
// f: fração do contorno que é piso; H: altura; th: espessura; R: raio máximo; p: curva da parede
const SHAPES = {
  round:  { R: 1.55, f: 0.82, H: 0.46, th: 0.055, p: 1.7 },
  square: { R: 1.50, f: 0.88, H: 0.40, th: 0.075, p: 2.0 },
  wok:    { R: 1.72, f: 0.86, H: 0.86, th: 0.04,  p: 1.0 },
  heart:  { R: 1.68, f: 0.86, H: 0.46, th: 0.075, p: 1.8 },
  clay:   { R: 1.55, f: 0.80, H: 0.60, th: 0.12,  p: 1.55 }
};

function heartTable() {
  const N = 720, t = new Float32Array(N), c = new Float32Array(N).fill(-1), s = 0.104;
  for (let i = 0; i < 20000; i++) {
    const a = i / 20000 * TAU, x = 16 * Math.sin(a) ** 3 * s, y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 3.2) * s;
    let th = Math.atan2(x, -y); if (th < 0) th += TAU; const k = Math.floor(th / TAU * N) % N; c[k] = Math.max(c[k], Math.hypot(x, y));
  }
  for (let i = 0; i < N; i++) if (c[i] < 0) { let a = i, b = i; while (c[(a + N) % N] < 0) a--; while (c[b % N] < 0) b++; const u = (i - a) / (b - a); t[i] = c[(a + N) % N] * (1 - u) + c[b % N] * u; } else t[i] = c[i];
  let q = t; for (let k = 0; k < 3; k++) { const o = new Float32Array(N); for (let i = 0; i < N; i++) { let v = 0; for (let j = -9; j <= 9; j++) v += q[(i + j + N) % N]; o[i] = v / 19; } q = o; }
  return q;
}
let HEART = null;
function contourOf(shape, R) {
  if (shape === 'square') { const h = 1.36, n = 7; return a => h / Math.pow(Math.abs(Math.sin(a)) ** n + Math.abs(Math.cos(a)) ** n, 1 / n); }
  if (shape === 'heart') { HEART ||= heartTable(); const N = HEART.length; return a => { let u = (a / TAU) % 1; if (u < 0) u += 1; const x = u * N, i = Math.floor(x), f = x - i; return HEART[i % N] * (1 - f) + HEART[(i + 1) % N] * f; }; }
  return () => R;
}

// KIND: 0 liso, 1 escovado circular, 2 granulado, 3 martelado, 4 pátina azulada, 5 barro, 6 salpicado, 7 espelhado
const LOOK = {
  aluminum: { in: { color: '#d9dcde', metalness: 1, roughness: 0.27, anisotropy: 0.75 }, out: { color: '#c9cdd0', metalness: 1, roughness: 0.33, anisotropy: 0.6 }, kin: 1, kout: 1, handle: 'stick', temper: 0.55 },
  teflon:   { in: { color: '#17181a', metalness: 0.15, roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.28 }, out: { color: '#a5140d', metalness: 0.0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }, kin: 6, kout: 0, handle: 'bakelite', temper: 0 },
  castiron: { in: { color: '#26231f', metalness: 0.55, roughness: 0.44 }, out: { color: '#1f1d1b', metalness: 0.45, roughness: 0.62 }, kin: 2, kout: 2, handle: 'cast', temper: 0 },
  steel:    { in: { color: '#eef0f1', metalness: 1, roughness: 0.085 }, out: { color: '#f2f3f4', metalness: 1, roughness: 0.05 }, kin: 7, kout: 0, handle: 'steel', temper: 0.8 },
  copper:   { in: { color: '#f0a080', metalness: 1, roughness: 0.22, anisotropy: 0.45 }, out: { color: '#ee9672', metalness: 1, roughness: 0.13 }, kin: 1, kout: 3, handle: 'brass', temper: 0.7 },
  carbon:   { in: { color: '#6d7076', metalness: 1, roughness: 0.3, anisotropy: 0.35 }, out: { color: '#4c4f55', metalness: 1, roughness: 0.42 }, kin: 4, kout: 4, handle: 'wood', temper: 1 },
  ceramic:  { in: { color: '#efe6d3', metalness: 0, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.07 }, out: { color: '#c22a3c', metalness: 0, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05 }, kin: 6, kout: 0, handle: 'woodpale', temper: 0 },
  clay:     { in: { color: '#6e2f17', metalness: 0, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.3 }, out: { color: '#a5522c', metalness: 0, roughness: 0.86 }, kin: 5, kout: 5, handle: 'clay', temper: 0 },
  gold:     { in: { color: '#ffc65c', metalness: 1, roughness: 0.11, anisotropy: 0.4 }, out: { color: '#ffbf4d', metalness: 1, roughness: 0.09 }, kin: 1, kout: 3, handle: 'gold', temper: 0.15 }
};

let blank = null;
const blankDirt = () => { if (!blank) { blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; } return blank; };

function panMaterial(props, kind, inner, U, low) {
  const p = { ...props }; if (low) { delete p.anisotropy; delete p.clearcoat; delete p.clearcoatRoughness; if (props.clearcoat) p.roughness *= 0.75; }
  const m = p.anisotropy || p.clearcoat ? new THREE.MeshPhysicalMaterial(p) : new THREE.MeshStandardMaterial(p);
  m.defines = { ...m.defines, KIND: kind }; if (inner) m.defines.INNER = 1; if (low) m.defines.LOWQ = 1;
  m.customProgramCacheKey = () => `wif-pan-${kind}-${inner}-${low}`;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc; varying vec3 vLocN; varying vec3 vPanO, vPanUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position; vLocN = normal; vPanO = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vPanUp = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vLoc; varying vec3 vLocN; varying vec3 vPanO, vPanUp;
      uniform sampler2D uNoise, uDirt; uniform float uRad, uTemp, uTemper, uRidge; uniform mat3 normalMatrix;
      float gCrust, gGrease, gFoam; vec3 gGrad; vec4 gN1, gN2;
      vec4 crumb(vec2 p){ // ruído sem repetição visível
        #ifdef LOWQ
          return texture2D(uNoise, p * 1.37);
        #else
          return texture2D(uNoise, p * 1.37) * 0.55 + texture2D(uNoise, mat2(0.80, 0.60, -0.60, 0.80) * p * 2.61 + 0.37) * 0.45;
        #endif
      }
      vec4 trip(float k){ // projeção planar no fundo, cilíndrica nas paredes
        vec3 n = abs(vLocN); return n.y > 0.55 ? texture2D(uNoise, vLoc.xz * k) : texture2D(uNoise, vec2(atan(vLoc.x, vLoc.z) * 1.55, vLoc.y) * k); }`)
    .replace('#include <map_fragment>', `
      float rr = length(vLoc.xz); vec2 rd = rr > 1e-4 ? vLoc.xz / rr : vec2(0.0);
      gGrad = vec3(0.0); gCrust = gGrease = gFoam = 0.0; float gRough = 0.0, gMetal = 1.0;
      gN1 = trip(0.55); gN2 = trip(2.3);
      #if KIND == 1
        { float w = texture2D(uNoise, vec2(rr * 1.9, 0.37)).g + texture2D(uNoise, vec2(rr * 5.3, 0.71)).g - 1.0;
          diffuseColor.rgb *= 1.0 + w * 0.16; gRough += w * 0.22 + (gN1.r - 0.5) * 0.10;
          float f = rr * 95.0, aa = 1.0 - smoothstep(0.6, 2.2, fwidth(f)); gGrad.xz += rd * cos(f) * 0.03 * aa; }
      #elif KIND == 2
        { float e = 0.012; float h0 = texture2D(uNoise, vLoc.xz * 1.35).g, hx = texture2D(uNoise, (vLoc.xz + vec2(e, 0.0)) * 1.35).g, hz = texture2D(uNoise, (vLoc.xz + vec2(0.0, e)) * 1.35).g;
          if (abs(vLocN.y) > 0.4) gGrad.xz += vec2(hx - h0, hz - h0) * 1.25; diffuseColor.rgb *= 0.72 + gN1.r * 0.5; gRough += (gN1.a - 0.5) * 0.24 + (gN2.r - 0.5) * 0.16; }
      #elif KIND == 3
        { vec2 q = abs(vLocN.y) > 0.75 ? vLoc.xz * 5.0 : vec2(atan(vLoc.x, vLoc.z) * 7.64, vLoc.y * 6.2 + 0.2); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 c = fract(q) - 0.5; float d = dot(c, c);
          float k = (1.0 - smoothstep(0.12, 0.26, d)); vec3 tg = vec3(rd.y, 0.0, -rd.x); gGrad += (abs(vLocN.y) > 0.75 ? vec3(c.x, 0.0, c.y) : tg * c.x + vec3(0.0, c.y, 0.0)) * 0.62 * k; gRough += (gN1.r - 0.5) * 0.12; }
      #elif KIND == 4
        { float a = clamp(rr / uRad + (gN1.r - 0.5) * 0.45, 0.0, 1.0); vec3 straw = vec3(0.78, 0.56, 0.30), pur = vec3(0.42, 0.26, 0.44), blu = vec3(0.20, 0.31, 0.50), gr = vec3(0.34, 0.35, 0.37);
          vec3 t = mix(gr, blu, smoothstep(0.1, 0.45, a)); t = mix(t, pur, smoothstep(0.5, 0.68, a)); t = mix(t, straw, smoothstep(0.68, 0.92, a)); diffuseColor.rgb = mix(diffuseColor.rgb, t, 0.72) * (0.75 + gN2.r * 0.4); gRough += (gN1.a - 0.5) * 0.22;
          vec2 q = fract(vLoc.xz * 3.1 + 0.3 * gN1.xy) - 0.5; gGrad.xz += q * 0.09 * (1.0 - smoothstep(0.1, 0.25, dot(q, q))); }
      #elif KIND == 5
        { float b = texture2D(uNoise, vec2(0.13, vLoc.y * 0.9 + gN1.r * 0.03)).g; diffuseColor.rgb *= 0.66 + gN1.r * 0.42 + (b - 0.5) * 0.35; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.03), smoothstep(0.5, 0.85, gN1.a + smoothstep(0.25, -0.12, vLoc.y) * 0.28) * 0.7);
          gRough += (gN2.r - 0.5) * 0.3; gGrad += vec3(rd.x * 0.02 * sin(rr * 60.0 + gN1.r * 6.0), (b - 0.5) * 0.35, rd.y * 0.02 * sin(rr * 60.0 + gN1.r * 6.0)); }
      #elif KIND == 6
        { float s = smoothstep(0.80, 0.90, texture2D(uNoise, vLoc.xz * 1.7).b * 0.6 + texture2D(uNoise, vLoc.xz * 4.1 + 0.3).g * 0.62); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.r > 0.4 ? vec3(0.42, 0.33, 0.25) : vec3(0.30, 0.31, 0.32), s * 0.55); gRough += (gN1.r - 0.5) * 0.10; }
      #elif KIND == 7
        { float f = rr * 70.0, aa = 1.0 - smoothstep(0.6, 2.2, fwidth(f)); gGrad.xz += rd * cos(f) * 0.006 * aa; gRough += (gN1.r - 0.5) * 0.07; diffuseColor.rgb *= 0.97 + gN1.a * 0.05; }
      #endif
      if (uRidge > 0.5) { float q = vLoc.x * 4.6, f = fract(q) - 0.5; float in1 = smoothstep(1.16, 1.10, max(abs(vLoc.x), abs(vLoc.z))); float k = smoothstep(0.40, 0.31, abs(f)) * smoothstep(0.13, 0.22, abs(f)); gGrad.x += -sign(f) * k * 1.15 * in1; diffuseColor.rgb *= mix(1.0, 0.45 + 0.8 * smoothstep(0.38, 0.2, abs(f)), in1); }
      // tons de revenimento (palha -> púrpura -> azul) no metal muito quente
      if (uTemper > 0.0) { float t = clamp((uTemp - 215.0) / 190.0, 0.0, 1.0); float a = t * 1.5 - rr / uRad * 0.75 + (gN1.r - 0.5) * 0.3 * t;
        #ifndef INNER
          a *= 0.7;
        #endif
        vec3 c = mix(vec3(1.0), vec3(1.0, 0.80, 0.48), smoothstep(0.0, 0.25, a)); c = mix(c, vec3(0.80, 0.45, 0.62), smoothstep(0.28, 0.5, a)); c = mix(c, vec3(0.36, 0.50, 0.98), smoothstep(0.5, 0.8, a)); diffuseColor.rgb *= mix(vec3(1.0), c, uTemper * 0.85); }
      #ifdef INNER
      { vec2 du = vLoc.xz / (2.0 * uRad) + 0.5; vec3 d0 = texture2D(uDirt, du).rgb;
        if (d0.r + d0.g + d0.b > 0.004) {
          vec4 k1 = texture2D(uNoise, vLoc.xz * 0.9), k2 = crumb(vLoc.xz);
          float br = (k1.r - 0.5) * 0.75 + (k2.r - 0.5) * 0.7;
          gGrease = smoothstep(0.02, 0.75, d0.g + d0.g * br * 0.9);
          gCrust = smoothstep(0.16, 0.52, d0.r + br * min(d0.r * 2.2, 0.8));
          float stain = smoothstep(0.02, 0.4, d0.r + br * d0.r);
          gFoam = smoothstep(0.10, 0.42, d0.b + ((k2.b - 0.4) * 0.9 + br * 0.5) * min(d0.b * 2.0, 0.6));
          float e = 0.016; vec2 px = vec2(e, 0.0);
          vec3 dx = texture2D(uDirt, du + px / (2.0 * uRad)).rgb, dz = texture2D(uDirt, du + px.yx / (2.0 * uRad)).rgb;
          vec4 nx = crumb(vLoc.xz + px), nz = crumb(vLoc.xz + px.yx);
          // gordura: película âmbar em gotículas
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.74, 0.50, 0.24) + vec3(0.03, 0.017, 0.004), gGrease * 0.85); gMetal = mix(gMetal, 0.62, gGrease); gRough = mix(gRough, 0.24 - roughness * 0.75, gGrease * 0.85);
          gGrad.xz += (vec2(nx.a - k2.a, nz.a - k2.a) * 0.4 + vec2(nx.r - k2.r, nz.r - k2.r) * 0.25) * gGrease;
          // mancha caramelo e crosta carbonizada
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.062, 0.016) * (0.6 + k2.r), stain * 0.88); gMetal = mix(gMetal, 0.12, stain * 0.9); gRough = mix(gRough, 0.5 - roughness, stain * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.013, 0.010, 0.008) + vec3(0.03, 0.018, 0.01) * smoothstep(0.5, 0.8, k2.r), gCrust); gMetal = mix(gMetal, 0.0, gCrust); gRough = mix(gRough, 0.92 - roughness - 0.35 * smoothstep(0.55, 0.8, k1.g), gCrust);
          gGrad.xz += (vec2(dx.r - d0.r, dz.r - d0.r) * 1.6 + vec2(nx.r - k2.r, nz.r - k2.r) * 4.2 + vec2(nx.g - k2.g, nz.g - k2.g) * 1.0) * max(gCrust, stain * 0.25);
          // espuma
          vec4 fo = texture2D(uNoise, vLoc.xz * 1.6), fx = texture2D(uNoise, (vLoc.xz + px) * 1.6), fz = texture2D(uNoise, (vLoc.xz + px.yx) * 1.6);
          float bb = fo.b * 0.6 + k2.b * 0.4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.90) * (0.70 + bb * 0.42), gFoam * 0.96); gMetal = mix(gMetal, 0.0, gFoam); gRough = mix(gRough, 0.22 - roughness, gFoam);
          gGrad.xz = mix(gGrad.xz, vec2(fx.b - fo.b, fz.b - fo.b) * -3.4 + vec2(nx.b - k2.b, nz.b - k2.b) * -2.4 + vec2(dx.b - d0.b, dz.b - d0.b) * -2.0, gFoam);
        }
      }
      #endif`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + gRough, 0.035, 1.0);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * gMetal;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal - normalMatrix * (gGrad - vLocN * dot(gGrad, vLocN)) * faceDirection);')
    .replace('#include <emissivemap_fragment>', `{ float t = clamp((uTemp - 330.0) / 330.0, 0.0, 1.0), c = smoothstep(1.15, 0.1, rr / uRad); totalEmissiveRadiance += vec3(1.0, 0.13, 0.02) * t * t * 2.4 * c * (0.6 + 0.6 * gN1.r) * (1.0 - gFoam); }`)
    // a luz do queimador vem de baixo: não pode atravessar o metal e iluminar o interior
    .replace('#include <lights_fragment_begin>', inner ? THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= smoothstep(-0.05, 0.1, dot(pointLight.position - vPanO, vPanUp));') : '#include <lights_fragment_begin>')
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #if defined(USE_CLEARCOAT) && defined(INNER)
        material.clearcoat *= (1.0 - gCrust) * (1.0 - gFoam);
      #endif`);
  };
  return m;
}

// ---------- cabos (ao longo de +Z, z=0 na borda da frigideira) ----------
function buildHandle(style, H, low) {
  const g = new THREE.Group(), mats = [], add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const std = p => { if (low) { delete p.clearcoat; delete p.clearcoatRoughness; } const m = p.clearcoat ? new THREE.MeshPhysicalMaterial(p) : new THREE.MeshStandardMaterial(p); mats.push(m); return m; };
  const y0 = H * (style === 'woodpale' ? 0.32 : 0.72); // no coração a ponta é curta: encaixe baixo para a tampa passar por cima
  const rivets = (mat, z, n = 2, dx = 0.12) => { for (let i = 0; i < n; i++) add(new THREE.SphereGeometry(0.04, 12, 8), mat, (i - (n - 1) / 2) * dx * 2, y0 + 0.055, z); };
  const strap = (mat, len = 0.5) => { add(loft([{ z: -0.1, y: y0 - 0.12, w: 0.24, h: 0.02, e: 5 }, { z: 0.0, y: y0, w: 0.24, h: 0.028, e: 5 }, { z: 0.16, y: y0 + 0.07, w: 0.16, h: 0.035, e: 4 }, { z: len, y: y0 + 0.17, w: 0.11, h: 0.05, e: 3 }]), mat); };
  const ringEnd = (mat, y, z, r = 0.1, t = 0.026) => add(new THREE.TorusGeometry(r, t, 10, 24), mat, 0, y, z, Math.PI / 2 - 0.12);
  if (style === 'stick' || style === 'steel' || style === 'gold') {
    const c = style === 'gold' ? { color: '#ffbf4d', metalness: 1, roughness: 0.14 } : style === 'steel' ? { color: '#e9ebec', metalness: 1, roughness: 0.12 } : { color: '#bfc3c6', metalness: 1, roughness: 0.5, roughnessMap: brushedTex().roughnessMap };
    const m = std(c), r = std({ color: style === 'gold' ? '#fff0c0' : '#8f9294', metalness: 1, roughness: 0.25 });
    add(loft([{ z: -0.06, y: y0 - 0.08, w: 0.27, h: 0.02, e: 5 }, { z: 0.02, y: y0 + 0.01, w: 0.26, h: 0.028, e: 5 }, { z: 0.24, y: y0 + 0.1, w: 0.12, h: 0.045, e: 3 }, { z: 0.65, y: y0 + 0.22, w: 0.105, h: 0.05, e: 3 }, { z: 1.25, y: y0 + 0.36, w: 0.15, h: 0.055, e: 2.6 }, { z: 1.68, y: y0 + 0.42, w: 0.14, h: 0.045, e: 2.6 }, { z: 1.82, y: y0 + 0.43, w: 0.06, h: 0.03, e: 2.2 }]), m);
    ringEnd(m, y0 + 0.435, 1.9); rivets(r, 0.05, 3, 0.075);
    if (style === 'gold') { const ru = std({ color: '#a3001c', metalness: 0.1, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, flatShading: true }); for (const [z, s] of [[0.78, 0.045], [1.0, 0.065], [1.25, 0.09], [1.48, 0.065]]) { const yy = y0 + 0.30 + (z - 0.78) * 0.21; add(new THREE.IcosahedronGeometry(s, 1), ru, 0, yy + 0.02, z).scale.y = 0.7; add(new THREE.TorusGeometry(s * 1.05, 0.013, 8, 20), m, 0, yy + 0.005, z, Math.PI / 2 - 0.2); } }
  } else if (style === 'bakelite') {
    const s = std({ color: '#c9cccf', metalness: 1, roughness: 0.2 }), b = std({ color: '#141414', roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    strap(s, 0.46); rivets(s, 0.06);
    add(loft([{ z: 0.4, y: y0 + 0.15, w: 0.12, h: 0.075, e: 3 }, { z: 0.55, y: y0 + 0.19, w: 0.15, h: 0.095, e: 2.6 }, { z: 1.0, y: y0 + 0.31, w: 0.14, h: 0.10, e: 2.6 }, { z: 1.5, y: y0 + 0.40, w: 0.18, h: 0.105, e: 2.6 }, { z: 1.82, y: y0 + 0.42, w: 0.15, h: 0.07, e: 2.6 }, { z: 1.9, y: y0 + 0.42, w: 0.07, h: 0.035 }]), b);
    ringEnd(s, y0 + 0.43, 1.93, 0.08, 0.02); const red = std({ color: '#a5140d', roughness: 0.3 }); add(new THREE.SphereGeometry(0.055, 16, 10), red, 0, y0 + 0.405, 1.02).scale.y = 0.4;
  } else if (style === 'cast') {
    const t = castTex(), m = std({ color: '#2b2826', metalness: 0.45, roughness: 0.75, normalMap: t.normalMap, roughnessMap: t.roughnessMap });
    add(loft([{ z: -0.08, y: y0 - 0.1, w: 0.33, h: 0.07 }, { z: 0.08, y: y0, w: 0.24, h: 0.075 }, { z: 0.35, y: y0 + 0.07, w: 0.12, h: 0.07 }, { z: 0.8, y: y0 + 0.14, w: 0.13, h: 0.065 }, { z: 1.08, y: y0 + 0.18, w: 0.16, h: 0.06 }]), m);
    add(new THREE.TorusGeometry(0.15, 0.062, 12, 28), m, 0, y0 + 0.2, 1.24, Math.PI / 2 - 0.14).scale.set(1, 1.5, 1);
  } else if (style === 'brass') {
    const m = std({ color: '#c99a45', metalness: 1, roughness: 0.24 }), r = std({ color: '#ee9672', metalness: 1, roughness: 0.2 });
    add(loft([{ z: -0.05, y: y0 - 0.1, w: 0.34, h: 0.03, e: 3 }, { z: 0.05, y: y0 + 0.02, w: 0.28, h: 0.045, e: 3 }, { z: 0.26, y: y0 + 0.12, w: 0.1, h: 0.07 }, { z: 0.8, y: y0 + 0.27, w: 0.085, h: 0.055 }, { z: 1.45, y: y0 + 0.4, w: 0.13, h: 0.05 }, { z: 1.75, y: y0 + 0.42, w: 0.12, h: 0.045 }, { z: 1.86, y: y0 + 0.42, w: 0.05, h: 0.03 }]), m);
    ringEnd(m, y0 + 0.425, 1.93, 0.1, 0.03); rivets(r, 0.07, 3, 0.09);
  } else if (style === 'wood' || style === 'woodpale') {
    const w = woodTex(), s = std({ color: style === 'wood' ? '#55585c' : '#d8d3c8', metalness: 1, roughness: 0.3 });
    const m = std({ map: w.map, normalMap: w.normalMap, roughness: 0.42, color: style === 'wood' ? '#b98a62' : '#ffe2b8', clearcoat: 0.4, clearcoatRoughness: 0.35 });
    strap(s, 0.5); rivets(s, 0.06); add(new THREE.CylinderGeometry(0.115, 0.13, 0.16, 24), s, 0, y0 + 0.18, 0.52, Math.PI / 2 - 0.25);
    add(loft([{ z: 0.56, y: y0 + 0.19, w: 0.10, h: 0.10 }, { z: 0.72, y: y0 + 0.235, w: 0.115, h: 0.11 }, { z: 1.2, y: y0 + 0.34, w: 0.15, h: 0.14 }, { z: 1.62, y: y0 + 0.41, w: 0.125, h: 0.115 }, { z: 1.84, y: y0 + 0.44, w: 0.135, h: 0.12 }, { z: 1.95, y: y0 + 0.45, w: 0.06, h: 0.055 }]), m);
  } else { // barro: cabo tubular modelado à mão
    const t = castTex(), m = std({ color: '#b25a31', roughness: 0.88, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), map: t.map });
    add(loft([{ z: -0.12, y: y0 - 0.16, w: 0.36, h: 0.17 }, { z: 0.1, y: y0 - 0.04, w: 0.24, h: 0.16 }, { z: 0.45, y: y0 + 0.05, w: 0.165, h: 0.14 }, { z: 0.95, y: y0 + 0.14, w: 0.165, h: 0.14 }, { z: 1.3, y: y0 + 0.2, w: 0.2, h: 0.165 }, { z: 1.42, y: y0 + 0.22, w: 0.19, h: 0.155 }, { z: 1.47, y: y0 + 0.225, w: 0.12, h: 0.1 }]), m);
  }
  return { group: g, mats, y0 };
}

export function createPan(ctx, def) {
  const low = ctx.settings?.quality === 'low', S = SHAPES[def.shape] || SHAPES.round, L = LOOK[def.material] || LOOK.aluminum;
  const C = contourOf(def.shape, S.R), H = S.H, f = S.f, wok = def.shape === 'wok';
  const profile = r => wok ? H * Math.pow(Math.min(1, r), 2.3) : r <= f ? 0 : H * Math.pow(Math.min(1, (r - f) / (1 - f)), S.p);
  const seg = low ? 56 : def.shape === 'round' ? 112 : 144, nw = low ? 8 : 14;
  const inner = [], outer = [];
  for (let i = 0; i <= 10; i++) inner.push({ f: f * i / 10, y: profile(f * i / 10) });
  for (let i = 1; i <= nw; i++) { const r = f + (1 - f) * i / nw; inner.push({ f: r, y: profile(r) }); }
  const th = S.th, lip = def.shape === 'clay' ? 0.05 : 0.022;
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; outer.push({ f: 1, o: (th + lip) * (1 - Math.cos(a)) / 2, y: H + Math.sin(a) * th * 0.45 }); }
  outer.push({ f: 1, o: th + lip * 0.6, y: H - th * 0.6 });
  for (let i = nw - 1; i >= 0; i--) { const u = i / nw, r = f + (1 - f) * u; outer.push({ f: r, o: th, y: Math.max(-0.08, Math.min(profile(r) - th * (wok ? 0.6 : 1 - u), H - th)) }); }
  if (wok) for (let i = 8; i >= 0; i--) outer.push({ f: f * i / 8, o: th * i / 8, y: i <= 3 ? -0.08 : Math.max(-0.08, profile(f * i / 8) - th - 0.02) }); // fundo chato: assenta na grade
  else outer.push({ f, o: 0, y: -0.075 }, { f: f * 0.92, y: -0.08 }, { f: 0, y: -0.08 });

  const radius = def.shape === 'square' ? 1.66 : S.R;
  const U = { uNoise: { value: noiseTex() }, uDirt: { value: blankDirt() }, uRad: { value: radius }, uTemp: { value: 20 }, uTemper: { value: L.temper }, uRidge: { value: def.shape === 'square' ? 1 : 0 } };
  const mi = panMaterial(L.in, L.kin, true, U, low), mo = panMaterial(L.out, L.kout, false, { ...U, uRidge: { value: 0 } }, low);
  const group = new THREE.Group(); group.name = 'pan-' + def.id; group.position.set(0, PAN_REST_Y, 0);
  const surface = new THREE.Mesh(contourSurface(C, inner, seg), mi), body = new THREE.Mesh(contourSurface(C, outer, seg), mo);
  surface.name = 'pan-surface'; surface.userData.interact = 'pan'; body.userData.interact = 'pan';
  surface.receiveShadow = body.receiveShadow = true; body.castShadow = true; group.add(surface, body);

  const yaw = 0.30, hs = buildHandle(L.handle, H, low), handle = hs.group; handle.rotation.y = yaw; const hr = C(yaw) + th;
  handle.position.set(Math.sin(yaw) * (hr - 0.02), 0, Math.cos(yaw) * (hr - 0.02)); handle.name = 'pan-handle'; group.add(handle);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.8, 2.15), new THREE.MeshBasicMaterial()); hit.visible = false; hit.position.set(0, H * 0.72 + 0.3, 1.02); handle.add(hit);
  handle.traverse(o => { o.userData.interact = 'handle'; });
  if (def.shape === 'clay') { const p = new THREE.Group(), ear = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.075, 10, 20, Math.PI), hs.mats[0]); ear.rotation.x = Math.PI / 2; ear.castShadow = true; p.add(ear); p.rotation.y = yaw + Math.PI; p.position.set(-Math.sin(yaw) * (S.R + 0.1), H * 0.72, -Math.cos(yaw) * (S.R + 0.1)); group.add(p); }

  // o encaixe do cabo termina dentro da espessura da parede: nunca aparece por dentro da frigideira
  const rhoAt = y => wok ? Math.pow(Math.max(0, y / H), 1 / 2.3) : f + (1 - f) * Math.pow(Math.min(1, Math.max(0, y / H)), 1 / S.p), vv = new THREE.Vector3(), im = new THREE.Matrix4(); group.updateMatrixWorld(true);
  const gi = group.matrixWorld.clone().invert();
  group.traverse(o => { if (!o.isMesh || o === surface || o === body || o === hit) return; const P = o.geometry.attributes.position, m = gi.clone().multiply(o.matrixWorld); im.copy(m).invert(); let ch = false;
    for (let i = 0; i < P.count; i++) { vv.fromBufferAttribute(P, i).applyMatrix4(m); const r = Math.hypot(vv.x, vv.z), a = Math.atan2(vv.x, vv.z), lim = C(a) * Math.min(1, rhoAt(vv.y)) + th * 0.55; if (r < lim) { vv.x *= lim / r; vv.z *= lim / r; vv.applyMatrix4(im); P.setXYZ(i, vv.x, vv.y, vv.z); ch = true; } }
    if (ch) P.needsUpdate = true; });

  const out = { x: 0, z: 0, nx: 0, nz: 0, hit: false }, ang = Math.atan2;
  const pan = {
    group, def, radius, wallHeight: H, handle, surface, floorRadius: S.R * f, rimY: H + th * 0.45, lip: th + lip, contour: C, floorFraction: f,
    floorAt(x, z) { const r = Math.hypot(x, z); return r < 1e-5 ? 0 : profile(r / C(ang(x, z))); },
    contains(x, z) { return Math.hypot(x, z) <= C(ang(x, z)); },
    // mantém (x,z) a `m` da parede. (nx,nz) = normal da parede apontando PARA DENTRO. O objeto devolvido é reutilizado.
    clampInside(x, z, m = 0) {
      out.x = x; out.z = z; out.nx = out.nz = 0; out.hit = false; const k = wok ? 0.97 : f + (1 - f) * 0.5;
      for (let i = 0; i < 3; i++) {
        const r = Math.hypot(out.x, out.z); if (r < 1e-5) break; const a = ang(out.x, out.z), e = 0.02, R = C(a) * k, dR = (C(a + e) - C(a - e)) * k / (2 * e);
        const sx = out.x / r, sz = out.z / r; let gx = sx - dR / r * sz, gz = sz + dR / r * sx; const l = Math.hypot(gx, gz); gx /= l; gz /= l;
        const d = (R - r) / l; if (d >= m) break; out.x -= gx * (m - d); out.z -= gz * (m - d); out.nx = -gx; out.nz = -gz; out.hit = true;
        if (out.x * sx + out.z * sz < 0) { out.x = out.z = 0; break; }
      }
      return out;
    },
    setDirtMap(t) { if (t) t.flipY = false; U.uDirt.value = t || blankDirt(); },
    setHeat(c) { U.uTemp.value = c; },
    dispose() {
      group.removeFromParent(); group.traverse(o => o.geometry?.dispose()); mi.dispose(); mo.dispose(); hs.mats.forEach(m => m.dispose()); hit.material.dispose();
      if (ctx.activePan === pan) ctx.activePan = null;
    }
  };
  group.userData.pan = pan; ctx.activePan = pan; // a cozinha usa para moldar a chama e a água da torneira
  return pan;
}
