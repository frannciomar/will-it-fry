import * as THREE from 'three';
// Miniaturas da despensa: renderiza cada comida uma vez num alvo pequeno e guarda como imagem.
const N = 160;
export function createThumbs(app) {
  const cache = new Map(); let rt, scene, cam, buf, cv, lut;
  function init() {
    rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 }); scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
    scene.environment = app.ctx.scene.environment; scene.environmentIntensity = 1;
    const k = new THREE.DirectionalLight(0xfff0d8, 2.6); k.position.set(-2, 4, 3); scene.add(k, new THREE.HemisphereLight(0xffffff, 0x998877, 0.8));
    buf = new Uint8Array(N * N * 4); cv = document.createElement('canvas'); cv.width = cv.height = N;
    lut = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) lut[i] = Math.pow(i / 255, 1 / 2.2) * 255;
  }
  app.food?.models?.onReady(id => { if (app.food.models.get(id)) cache.delete(id); });   // chegou o modelo detalhado: refaz
  return {
    get: id => cache.get(id),
    make(id) {
      if (cache.has(id)) return cache.get(id);
      let url = null;
      const { renderer } = app.ctx, old = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()).clone(), al = renderer.getClearAlpha(), auto = renderer.autoClear;
      try {
        if (!rt) init();
        const o = app.food.createPreview(id), box = new THREE.Box3().setFromObject(o), s = box.getBoundingSphere(new THREE.Sphere());
        const g = new THREE.Group(); g.add(o); o.position.sub(s.center); scene.add(g);
        const d = s.radius / Math.sin(14 * Math.PI / 180) * 0.98; cam.position.set(d * 0.28, d * 0.62, d * 0.74); cam.lookAt(0, 0, 0);
        renderer.autoClear = true; renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam);
        renderer.readRenderTargetPixels(rt, 0, 0, N, N, buf); scene.remove(g); o.userData.dispose?.();
        const x = cv.getContext('2d'), im = x.createImageData(N, N);
        for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
          const a = ((N - 1 - y) * N + i) * 4, b = (y * N + i) * 4, al2 = buf[a + 3];
          const un = al2 ? 255 / al2 : 0; im.data[b] = lut[Math.min(255, buf[a] * un) | 0]; im.data[b + 1] = lut[Math.min(255, buf[a + 1] * un) | 0]; im.data[b + 2] = lut[Math.min(255, buf[a + 2] * un) | 0]; im.data[b + 3] = al2;
        }
        x.putImageData(im, 0, 0); url = cv.toDataURL();
      } catch (e) { console.warn('miniatura', id, e); }
      renderer.setRenderTarget(old); renderer.setClearColor(col, al); renderer.autoClear = auto;
      cache.set(id, url); return url;
    }
  };
}
// Frigideiras em SVG: material por gradiente, formato por silhueta.
const MAT = { aluminum: ['#f4f6f7', '#aab1b6'], teflon: ['#4a4d52', '#1c1e21'], castiron: ['#55524f', '#232120'], steel: ['#ffffff', '#8f9ba3'], copper: ['#ffc39a', '#b2592c'], carbon: ['#6d7480', '#2b2f38'], ceramic: ['#ff9d92', '#d8352f'], clay: ['#d58a5c', '#8d4425'], gold: ['#fff0a0', '#d99a12'] };
const HANDLE = { teflon: '#2a2523', castiron: '#2c2a29', clay: '', aluminum: '#30343a', ceramic: '#e9ddc8', carbon: '#7a4d2b', copper: '#5d5148', gold: '#c98c10', steel: '#a4afb6' };
export function panSvg(def) {
  const [a, b] = MAT[def.material] || MAT.steel, id = 'g' + def.id;
  const body = def.shape === 'square' ? '<rect x="18" y="8" width="64" height="58" rx="9"/>' : def.shape === 'heart' ? '<path d="M50 68C22 50 14 38 18 24C22 9 42 8 50 22C58 8 78 9 82 24C86 38 78 50 50 68Z"/>' : `<circle cx="50" cy="38" r="${def.shape === 'wok' ? 34 : 31}"/>`;
  const inner = def.shape === 'wok' ? 'scale(.5)' : 'scale(.82)';
  const h = def.shape === 'clay' ? `<rect x="8" y="31" width="14" height="14" rx="6" fill="${b}"/><rect x="78" y="31" width="14" height="14" rx="6" fill="${b}"/>` : `<rect x="45" y="62" width="10" height="35" rx="5" fill="${HANDLE[def.material] || b}"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><linearGradient id="${id}i" x1="1" y1="1" x2="0" y2="0"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${h}<g fill="url(#${id})">${body}</g><g fill="url(#${id}i)" transform="translate(50 38) ${inner} translate(-50 -38)">${body}</g></svg>`;
}
