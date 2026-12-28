// Modelos GLB (assets/models/) sobre os procedurais: manifesto, fila de carga, texturas em dois tamanhos e descarte.
// Nada aqui é obrigatório: sem manifesto, sem arquivo ou no gráfico "low", get() devolve null e fica o modelo procedural.
//
// manifest.json: { "models": [ "corn", { "id": "fish", "mat": {...} } ] }. Só "id" é necessário. Opcionais:
//   file  nome do arquivo sem .glb (padrão: o id; giantcricket usa "cricket")      v     muda para furar o cache do navegador
//   mat   gold, brown, par, physical, normalScale... (padrão: os do modelo procedural, com menos grão)
//   keep  índices das partes procedurais que continuam junto                              scale 1 = já no tamanho final (padrão: decide pela caixa)
import * as THREE from 'three';
import { PORTION } from '../data/foods.js';

const DIR = new URL('../../assets/models/', import.meta.url), THUMB = 256, FULL = { medium: 512, high: 1024, ultra: 1024 }, KEEP = { medium: 3, high: 6, ultra: 8 };
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

// Leitor mínimo: 1 malha, 1 material, sem compressão.
export function parseGLB(buf){
  const dv = new DataView(buf); if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546C67) throw new Error('não é GLB');
  const jl = dv.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), base = 20 + jl + 8;
  const read = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], o = base + (v.byteOffset || 0) + (a.byteOffset || 0), A = TYPES[a.componentType], n = a.count * SIZE[a.type]; if (v.byteStride && v.byteStride !== A.BYTES_PER_ELEMENT * SIZE[a.type]) throw new Error('atributos intercalados'); return new THREE.BufferAttribute(new A(buf.slice(o, o + n * A.BYTES_PER_ELEMENT)), SIZE[a.type]); };
  const p = J.meshes[0].primitives[0], at = p.attributes, g = new THREE.BufferGeometry(), sc = at._ASC ?? at._asc;
  g.setAttribute('position', read(at.POSITION)); g.setAttribute('normal', read(at.NORMAL)); g.setAttribute('uv', read(at.TEXCOORD_0)); const n = g.attributes.position.count;
  const S = sc !== undefined ? read(sc) : new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => i & 1), 2); if (!(S.array instanceof Float32Array)) throw new Error('_ASC precisa ser float'); g.setAttribute('aSC', S);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); // makeCookMaterial e slice() exigem
  g.setIndex(p.indices !== undefined ? read(p.indices) : [...Array(n).keys()]);
  const m = J.materials?.[p.material] || {}, pbr = m.pbrMetallicRoughness || {}, bytes = t => { if (!t) return null; const im = J.images[J.textures[t.index].source], v = J.bufferViews[im.bufferView]; return new Blob([new Uint8Array(buf, base + (v.byteOffset || 0), v.byteLength)], { type: im.mimeType }); };
  return { geo: g, blobs: { map: bytes(pbr.baseColorTexture), normalMap: bytes(m.normalTexture), orm: bytes(pbr.metallicRoughnessTexture), emissiveMap: bytes(m.emissiveTexture) } };
}

async function bitmap(blob, size){
  try { return await createImageBitmap(blob, { resizeWidth: size, resizeHeight: size, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { /* navegador antigo: pela tela */ }
  const im = new Image(), u = URL.createObjectURL(blob); try { im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(im, 0, 0, size, size); return c; } finally { URL.revokeObjectURL(u); }
}
const frame = () => new Promise(r => document.hidden ? setTimeout(r, 16) : requestAnimationFrame(r)), idle = () => new Promise(r => self.requestIdleCallback ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 60));

export function createModelStore(ctx){
  const all = new Map(), subs = new Set(), lru = [], q = () => ctx.settings?.quality || 'medium'; let queue = [], active = 0, started = false;
  const lazy = () => !!globalThis.navigator?.connection?.saveData;             // economia de dados: só o que for tocado
  // Uma textura por quadro para a placa: nunca as três de uma vez no meio do jogo.
  async function textures(blobs, size){
    const T = {}, tex = async (b, srgb) => { const t = new THREE.Texture(await bitmap(b, size)); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = size > THUMB ? 4 : 2; t.needsUpdate = true; return t; };
    const L = await Promise.all(Object.keys(blobs).filter(k => blobs[k]).map(async k => [k, await tex(blobs[k], k === 'map' || k === 'emissiveMap')]));
    for (const [k, t] of L) { if (ctx.renderer) { await frame(); ctx.renderer.initTexture(t); } if (k === 'orm') T.roughnessMap = T.metalnessMap = T.aoMap = t; else T[k] = t; }
    return T;
  }
  const free = T => { for (const t of new Set(Object.values(T))) { t.dispose(); t.image?.close?.(); } };

  async function load(G){
    G.state = 'loading'; active++;
    try {
      const ab = new AbortController(), to = setTimeout(() => ab.abort(), 45000); let buf;
      try { const r = await fetch(new URL(`${G.file}.glb${G.v ? '?v=' + G.v : ''}`, DIR), { signal: ab.signal }); if (!r.ok) { G.tries = 9; throw new Error('HTTP ' + r.status); } buf = await r.arrayBuffer(); } finally { clearTimeout(to); }
      const { geo, blobs } = parseGLB(buf); await idle(); G.thumb = await textures(blobs, THUMB); G.geo = geo; G.blobs = blobs; G.tris = geo.index.count / 3; G.maps = { ...G.thumb, roughness: G.thumb.roughnessMap ? 1 : .55, metalness: G.thumb.metalnessMap ? 1 : 0, ...(G.thumb.emissiveMap ? { emissive: 0xffffff } : {}) };
      await idle(); G.state = 'ready'; for (const f of [...subs]) { try { f(G.id); } catch (e) { console.warn('modelo', G.id, e); } }
    } catch (e) { G.state = ++G.tries > 2 ? 'failed' : 'idle'; console.warn('modelo GLB', G.id, String(e)); }
    active--; pump();
  }
  function pump(){
    if (!started || q() === 'low') return;
    while (queue.length) { const G = all.get(queue[0].id), fast = queue[0].fast; if (!G || G.state !== 'idle') { queue.shift(); continue; } if (active >= (fast ? 3 : 1)) return; queue.shift(); load(G); }
  }
  const store = {
    async start(){
      try { const r = await fetch(new URL('manifest.json', DIR), { cache: 'no-cache' }); if (!r.ok) return; const J = await r.json();
        for (const e of J.models || []) { const o = typeof e === 'string' ? { id: e } : e; if (o?.id && !all.has(o.id)) all.set(o.id, { file: o.id, ...o, state: 'idle', tries: 0, refs: 0 }); } } catch (e) { console.warn('manifesto de modelos', e); return; }
      started = true; pump();
    },
    has: id => all.has(id),
    // modelo pronto para usar já, ou null
    get(id){ const G = all.get(id), l = q(); if (!G || G.state !== 'ready' || l === 'low') return null; return l === 'medium' && PORTION[id] && G.tris * (PORTION[id] + 6) > 60000 ? null : G; },
    broken(id, e){ const G = all.get(id); if (G) G.state = 'failed'; console.warn('modelo GLB', id, e); },
    prefetch(ids){ if (!lazy()) for (const id of ids) if (!queue.some(o => o.id === id)) queue.push({ id }); pump(); },
    want(id){ queue = queue.filter(o => o.id !== id); queue.unshift({ id, fast: true }); pump(); },
    onReady(f){ subs.add(f); return () => subs.delete(f); },
    // Texturas em tamanho cheio só para o que está em jogo; o último usado fica mais um pouco.
    hold(G, apply){
      const size = FULL[q()] || 512; let on = true; G.refs++; { const i = lru.indexOf(G); if (i >= 0) lru.splice(i, 1); }
      const go = async () => { if (!G.full) G.full = await (G.job ??= textures(G.blobs, size).finally(() => { G.job = null; })); if (on) apply(G.full); else store.trim(); };
      if (G.full) apply(G.full); else go().catch(e => console.warn('textura', G.id, e));
      return () => { if (!on) return; on = false; if (!--G.refs) { lru.push(G); store.trim(); } };
    },
    trim(){ const max = KEEP[q()] ?? 0; for (let i = 0; lru.length - i > max; i++) { const G = lru[i]; if (!G.full) continue; free(G.full); G.full = null; lru.splice(i--, 1); } },
    // entrou ou saiu do "low": solta a memória da placa (volta sozinha se for usada de novo)
    quality(){ if (q() === 'low') for (const G of all.values()) if (G.thumb && !G.refs) for (const t of Object.values(G.thumb)) t.dispose(); store.trim(); pump(); },
    stats: () => [...all.values()].map(G => `${G.id}:${G.state}${G.full ? ':cheia' : ''}${G.refs ? ':' + G.refs : ''}`)
  };
  return store;
}
