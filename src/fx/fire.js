import { shared, level, clamp } from './shared.js';
import { noiseTexture3D } from './noise.js';
// Chamas volumétricas (raymarching em ruído 3D) presas à frigideira, com luz própria.
const STEPS = [10, 20, 34, 50];
export function createPanFire(ctx){
  const { THREE } = ctx, S = shared(ctx);
  const U = { tN: { value: noiseTexture3D(THREE) }, uO: { value: new THREE.Vector3() }, uR: { value: 1.3 }, uH: { value: 1 }, uI: { value: 0 }, uT: { value: 0 }, uB: { value: new THREE.Vector3(1, 1, 1) }, uLean: { value: new THREE.Vector2() } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide, premultipliedAlpha: true, defines: { STEPS: STEPS[level(ctx)] },
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `precision highp sampler3D; uniform sampler3D tN; uniform vec3 uO,uB; uniform float uR,uH,uI,uT; uniform vec2 uLean; varying vec3 vW;
    vec4 flame(vec3 p){
      float y=p.y/uH; p.xz-=uLean*y*y*uH;
      float a=texture(tN,p*vec3(.21,.13,.21)-vec3(0.,uT*.42,uT*.03)).r;
      float b=texture(tN,p*vec3(.21,.13,.21)+vec3(.47,-uT*.42,.31)).r;
      p.xz+=(vec2(a,b)-.5)*(1.05*y+.16)*uR;
      float r=length(p.xz)/uR;
      float tong=texture(tN,vec3(p.x*.27,uT*.2,p.z*.27)).g;
      float n=texture(tN,p*vec3(.52,.26,.52)-vec3(0.,uT*.95,0.)).g;
      float d=(1.-r*r)*(.55+tong*1.1)-y*1.25+(n-.5)*(1.1+1.1*y);
      float s=smoothstep(.02,.42,d)*smoothstep(0.,.05,y+.03);
      vec3 c=mix(vec3(.95,.11,.008),vec3(1.,.40,.055),smoothstep(.1,.5,d)); c=mix(c,vec3(1.,.66,.24),smoothstep(.45,1.,d));
      c=mix(c,vec3(.22,.20,.62),smoothstep(.13,0.,y)*(1.-smoothstep(.2,.7,d))*.4);
      return vec4(c,s);
    }
    void main(){
      vec3 ro=cameraPosition-uO, rd=normalize(vW-cameraPosition), inv=1./rd;
      vec3 t0=(vec3(-uB.x,0.,-uB.z)-ro)*inv, t1=(uB-ro)*inv, a=min(t0,t1), b=max(t0,t1);
      float n=max(max(a.x,a.y),max(a.z,0.)), f=min(b.x,min(b.y,b.z)); if(f<=n) discard;
      float st=(f-n)/float(STEPS), j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uT*7.13);
      vec3 col=vec3(0.); float tr=1.;
      for(int i=0;i<STEPS;i++){ vec4 q=flame(ro+rd*(n+(float(i)+.2+j*.6)*st)); float k=q.a*st; col+=q.rgb*k*tr*1.9; tr*=exp(-k*1.5); if(tr<.03) break; }
      col*=uI*1.15; float al=(1.-tr)*.94*min(uI,1.);
      gl_FragColor=vec4(col,al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 28; mesh.raycast = () => {}; mesh.name = 'fx-fire'; ctx.scene.add(mesh);
  // Fica sempre visível com intensidade 0: ligar/desligar luz recompilaria os materiais no meio do jogo.
  const light = new THREE.PointLight(0xff8a35, 0, 16, 2); light.name = 'fx-fire-light'; ctx.scene.add(light);
  let t = 0, burst = 0, vis = 0, emT = 0, px = 0, pz = 0; const p = new THREE.Vector3(), eopt = { count: 1, size: 1, radius: .8, up: 3, speed: .5, alpha: .7 }, sopt = { count: 2, up: 5, speed: 1.4, radius: .9 }, bopt = { count: 1, size: 1.1, radius: .6, up: 3.4, alpha: .55 };
  return { mesh, light, update(dt, pan, chem){
    t += dt; const L = level(ctx); if (mat.defines.STEPS !== STEPS[L]){ mat.defines.STEPS = STEPS[L]; mat.needsUpdate = true; }
    if (S.flare){ burst = Math.max(burst, S.flare); S.flare = 0; }
    burst *= Math.exp(-dt * 1.9); if (burst < .01) burst = 0;
    const f = chem.fire; vis += (f - vis) * (1 - Math.exp(-dt * 7)); if (f <= 0 && vis < .01) vis = 0;
    pan.group.getWorldPosition(p); S.fire = vis; S.flash = Math.max(0, S.flash - dt * 2.6);
    const I = clamp(vis * 1.6 + burst * 1.2, 0, 1.5), H = .5 + vis * 2.7 + burst * 3.3;
    mesh.visible = I > .015;
    if (mesh.visible){
      const r = (pan.radius || 1.5) * (.55 + .35 * clamp(vis * 1.6 + burst)), k = Math.min(1, dt * 5), l = U.uLean.value; U.uR.value = r; U.uH.value = H; U.uI.value = I; U.uT.value = t;
      l.x += (clamp((px - p.x) / Math.max(dt, .004) * .05, -.4, .4) - l.x) * k; l.y += (clamp((pz - p.z) / Math.max(dt, .004) * .05, -.4, .4) - l.y) * k;
      const w = r * 1.45; U.uB.value.set(w, H * 1.15, w); U.uO.value.set(p.x, p.y + .03, p.z);
      mesh.scale.set(w * 2, H * 1.15, w * 2); mesh.position.set(p.x, p.y + .03 + H * .575, p.z);
      emT -= dt;
      if (emT < 0 && S.particles && f > .05){ emT = .09; const y = p.y; p.y = y + .4; eopt.size = .4 + f * .7; S.particles.emit('fire', p, eopt); if (Math.random() < .5) S.particles.emit('spark', p, sopt); p.y = y + .4 + H * .55; if (Math.random() < .55) S.particles.emit('blacksmoke', p, bopt); p.y = y; }
    }
    px = p.x; pz = p.z;
    const fl = .8 + .2 * Math.sin(t * 23) * Math.sin(t * 13.7) + .12 * Math.sin(t * 41);
    light.position.set(p.x + Math.sin(t * 9) * .12, p.y + 1.9 + vis * .7, p.z + Math.cos(t * 11) * .12);
    light.intensity = (vis * 30 + S.flash * 60) * fl; S.firePos.copy(light.position);
  } };
}
