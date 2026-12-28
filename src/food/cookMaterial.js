// Shader de cozimento: cru -> dourado -> marrom -> carvão, POR FACE, com bolhas, óleo, brasas e deformações
// (estufar, enrolar, derreter, dobrar). É um remendo sobre os materiais PBR do three, então aceita luz, sombra e IBL.
import * as THREE from 'three';
import { noiseTexture } from './noise.js';

// Uniformes compartilhados por todas as partes de uma comida.
export function makeCookUniforms(ext, size){
  return {
    uCk: { value: [0,0,0,0,0,0] },                       // cozimento em +x -x +y -y +z -z
    uDef: { value: new THREE.Vector4(0, 0, 0, 0) },                // estufar, enrolar, derreter, dobrar
    uWave: { value: 0 }, uTime: { value: 0 }, uOil: { value: 0 }, uHot: { value: 0 },
    uDown: { value: new THREE.Vector3(0,-1,0) }, uLow: { value: ext[1] },
    uExt: { value: new THREE.Vector3(...ext) }, uSize: { value: size }, uNz: { value: noiseTexture() }, uOrg: { value: new THREE.Vector3() }
  };
}
const VERT_HEAD = /* glsl */`
attribute vec2 aSC; uniform vec3 uOrg; varying vec3 vNP; varying vec3 vLP; varying vec3 vLN; varying float vCk;
uniform vec4 uDef; uniform float uWave, uTime, uLow, uSize; uniform vec3 uDown, uExt;
vec3 cookDeform(vec3 p, vec3 n, float soft){
  p += n * uDef.x * soft * (0.75 + 0.25*sin(p.x*11.+p.z*13.));
  #ifdef CURL_XZ
    float k = uDef.y/uSize; float a = atan(p.z, p.x); p.xz *= 1. - uDef.y*.22; 
  #else
    float k = uDef.y/uSize;
    if (abs(k) > .001) { float a = p.x*k, r = 1./k; p = vec3(sin(a)*(r-p.y), r-cos(a)*(r-p.y), p.z); }
  #endif
  p.y += uWave*(sin(p.x*7.5+1.)*.8 + sin(p.x*13.+p.z*6.)*.35 + sin(p.z*9.+p.x*3.)*.25);
  p.y += uDef.w*dot(p.xz,p.xz)/uSize;
  float m = uDef.z*soft;
  if (m > .001) {
    vec3 up = -uDown; float d = dot(p, up); vec3 lat = p - up*d;
    float hh = max(d + uLow, 0.);
    float sag = .5 + .5*sin(lat.x*7.+lat.z*5.+1.3);
    lat *= 1. + m*(.42 + .2*sag)*exp(-hh*3.5/uSize);
    hh *= 1. - m*(.62 + .25*sag);
    p = lat + up*(hh - uLow);
  }
  return p;
}
`;
const FRAG_HEAD = /* glsl */`
varying vec3 vNP; varying vec3 vLP; uniform float uCut[6]; varying vec3 vLN; varying float vCk;
uniform float uCk[6]; float ck(int i){ return max(0., uCk[i]-uCut[i]); } uniform float uOil, uHot, uTime, uSize; uniform vec3 uExt;
uniform sampler2D uNz; uniform vec3 uGold, uBrown; uniform vec4 uPar; // força do dourado, bolhas, translucidez crua, grão
float gCook; float gH; float gChar;
vec4 nz(vec3 p){ return texture2D(uNz, p.xz + p.y*vec2(.61,.37)); }
vec3 cookBump(vec3 sp, vec3 N, float h){
  vec3 sx = dFdx(sp), sy = dFdy(sp), R1 = cross(sy,N), R2 = cross(N,sx); float det = dot(sx,R1);
  return normalize(abs(det)*N - sign(det)*(dFdx(h)*R1 + dFdy(h)*R2));
}
`;
const FRAG_COLOR = /* glsl */`
{
  vec3 d = normalize(normalize(vLN) + .55*vLP/uExt); vec3 w = d*d;
  float c = w.x*(d.x>0.?ck(0):ck(1)) + w.y*(d.y>0.?ck(2):ck(3)) + w.z*(d.z>0.?ck(4):ck(5));
  vec4 n1 = nz(vNP*.55), n2 = nz(vNP*1.7+.31);
  float mott = (n1.r-.5)*.9 + (n2.g-.5)*.45;
  c *= vCk; c += mott*.55*smoothstep(.05,.7,c);
  gCook = max(c,0.);
  float g = smoothstep(.12,1.,gCook), b = smoothstep(1.02,1.6,gCook), k = smoothstep(1.4,1.95,gCook);
  gChar = k;
  vec3 base = diffuseColor.rgb; float lum = dot(base, vec3(.3,.55,.15));
  vec3 gold = uGold*(.62+.6*lum)*(.86+.3*n2.r);
  base = mix(base, gold, g*uPar.x);
  base = mix(base, uBrown*(.7+.6*n2.r), b*.88);
  float blister = n2.b*smoothstep(.25,.95,gCook);
  base *= 1. - .28*blister*g*(1.-k)*min(uPar.y*8.,1.);          // bolhas tostam primeiro
  base = mix(base, vec3(.012,.010,.009)*(.6+1.4*n2.g), k*.97);
  diffuseColor.rgb = base;
  if (uPar.z > 0.) diffuseColor.a *= mix(1.-uPar.z, 1., smoothstep(.02,.42,gCook));
  gH = max(uPar.w-.08*(1.-g),0.)*((n2.g-.5)*.05 + n2.a*.03) + uPar.y*(n2.b*.16*g + nz(vNP*3.1).b*.06*g) + k*(n1.g*.05 + n2.a*.04);
}
`;
const FRAG_ROUGH = /* glsl */`
{
  float wet = clamp(uOil*1.4,0.,1.)*(.45+.55*smoothstep(.35,.7,nz(vNP*1.1+.7).r))*(1.-.85*gChar);
  roughnessFactor = mix(roughnessFactor, .2, wet*.8);
  roughnessFactor = mix(roughnessFactor, .95, gChar);
}
`;
const FRAG_EMIS = /* glsl */`
{
  // rachaduras em brasa: cristas finas do ruído, pulsando devagar
  vec3 ep = vec3(vNP.x*1.13+vNP.z*.41, vNP.y*1.2, vNP.z*1.13-vNP.x*.41); float cr = (1.-smoothstep(.0,.045, abs(nz(ep).r-.5)))*smoothstep(.42,.62, nz(vNP*.83+.4).r)*(.7+.3*sin(uTime*2.6+vLP.x*7.+vLP.z*5.));
  totalEmissiveRadiance *= 1.-gChar;
  totalEmissiveRadiance += vec3(1.6,.28,.03)*cr*uHot*smoothstep(1.65,2.,gCook);
}
`;
// opts: color, map, roughness, metalness, gold, brown, par:[dourado, bolhas, translucidez, grão], physical:{}, side, transparent, curlXZ, flat, emissive...
export function makeCookMaterial(opts, U, quality){
  const phys = opts.physical && quality !== 'low';
  const p = { color: 0xffffff, vertexColors: true, roughness: opts.roughness ?? .55, metalness: opts.metalness ?? 0, side: opts.side ?? THREE.FrontSide };
  for (const k of ['map','bumpMap','bumpScale','emissive','emissiveMap','emissiveIntensity','transparent','opacity','flatShading','depthWrite','envMapIntensity','normalMap','roughnessMap','metalnessMap','aoMap','aoMapIntensity']) if (opts[k] != null) p[k] = opts[k];
  if (opts.normalMap && opts.normalScale != null) p.normalScale = new THREE.Vector2().setScalar(opts.normalScale);
  if (phys) Object.assign(p, opts.physical);
  const m = phys ? new THREE.MeshPhysicalMaterial(p) : new THREE.MeshStandardMaterial(p);
  const own = { uGold: { value: new THREE.Color(opts.gold ?? 0xc9822b) }, uBrown: { value: new THREE.Color(opts.brown ?? 0x4a2209) }, uPar: { value: new THREE.Vector4(...(opts.par ?? [.85,.05,0,.3])) }, uCut: { value: opts.cut || [0,0,0,0,0,0] } };
  if (opts.curlXZ) m.defines = { ...(m.defines || {}), CURL_XZ: 1 };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, own);
    patchVertex(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FRAG_ROUGH)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = cookBump(-vViewPosition, normal, gH);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG_EMIS);
  };
  m.customProgramCacheKey = () => 'cook4' + (opts.curlXZ ? 'x' : '');
  return m;
}
function patchVertex(sh){
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position; vNP = position + uOrg; vLN = normal; vCk = aSC.y; transformed = cookDeform(transformed, normal, aSC.x);');
}
// Sombra que acompanha a deformação.
export function makeDepthMaterial(U, curlXZ){
  const m = new THREE.MeshDepthMaterial();
  if (curlXZ) m.defines = { ...(m.defines || {}), CURL_XZ: 1 };
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); patchVertex(sh); };
  m.customProgramCacheKey = () => 'cookDepth2' + (curlXZ ? 'x' : '');
  return m;
}

// Mesma deformação do shader, aplicada de vez na malha: quem foi cortado já estufado, torto ou derretido fica assim.
export function bakeGeo(geo, U, scale, curlXZ){
  const D = U.uDef.value, size = U.uSize.value, low = U.uLow.value, wave = U.uWave.value, dn = U.uDown.value, g = geo.clone(), P = g.attributes.position, N = g.attributes.normal, S = g.attributes.aSC, { sin, cos, exp, abs, max } = Math;
  for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const soft = S ? S.getX(i) : 0, u = D.x*soft*(.75+.25*sin(x*11+z*13)); x += N.getX(i)*u; y += N.getY(i)*u; z += N.getZ(i)*u;
    if (curlXZ) { const k = 1-D.y*.22; x *= k; z *= k; } else { const k = D.y/size; if (abs(k) > .001) { const a = x*k, r = 1/k; x = sin(a)*(r-y); y = r-cos(a)*(r-y); } }
    y += wave*(sin(x*7.5+1)*.8 + sin(x*13+z*6)*.35 + sin(z*9+x*3)*.25); const m = D.z*soft;
    if (m > .001) { const d = -(x*dn.x+y*dn.y+z*dn.z); let lx = x+dn.x*d, ly = y+dn.y*d, lz = z+dn.z*d, h = max(d+low, 0); const sag = .5+.5*sin(lx*7+lz*5+1.3), f = 1+m*(.42+.2*sag)*exp(-h*3.5/size); lx *= f; ly *= f; lz *= f; h = h*(1-m*(.62+.25*sag))-low; x = lx-dn.x*h; y = ly-dn.y*h; z = lz-dn.z*h; }
    P.setXYZ(i, x*scale, y*scale, z*scale); }
  return g;
}
