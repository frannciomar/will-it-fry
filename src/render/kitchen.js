import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BUILD, ANCHORS as A, SINK, FRIDGE, SINK_PAN, DRAIN } from '../core/config.js';
import { tileTex, marbleTex, woodTex, brushedTex, castTex, spongeTex, scourTex, noiseTex, blobTex, outsideTex, canvasTex, smooth } from './textures.js';
import { contourSurface, loft, lathe, worldUV, createBatch } from './geom.js';
import { createFlame } from './flame.js';
import { createDisposer } from './disposer.js';
import { createLift } from './lift.js';
import { createPrep } from './prep.js';

const PI = Math.PI, WALL = -3.72, FLOOR = -9;
const F = { x0: FRIDGE.x - 2.0, x1: FRIDGE.x + 2.0, front: 0.2, back: -2.55, top: 5.4, bot: -3.5, rowH: 1.78, cols: 3, dx: 1.16 };

export function createKitchen(ctx) {
  const { scene } = ctx, q0 = ctx.settings?.quality || 'medium', low = q0 === 'low', big = low ? 512 : 1024;
  const root = new THREE.Group(); root.name = 'kitchen'; scene.add(root);
  const stoveG = new THREE.Group(), sinkG = new THREE.Group(), fridgeG = new THREE.Group(); root.add(stoveG, sinkG, fridgeG);
  const pickables = [], objects = {};
  const Std = p => new THREE.MeshStandardMaterial(p), Phy = p => { if (low) { const { clearcoat, clearcoatRoughness, ...r } = p; return Std(r); } return new THREE.MeshPhysicalMaterial(p); };
  const V2 = (a, b = a) => new THREE.Vector2(a, b);
  const RB = (w, h, d, r = 0.05, s = 3) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cyl = (a, b, h, s = 32) => new THREE.CylinderGeometry(a, b, h, s);

  // ---------- materiais ----------
  const tT = tileTex(big), mT = marbleTex(big), wT = woodTex(512), bT = brushedTex(512), cT = castTex(256), sp = spongeTex(), sc = scourTex();
  const M = {
    tile: Std({ map: tT.map, normalMap: tT.normalMap, roughnessMap: tT.roughnessMap, normalScale: V2(0.9), envMapIntensity: 1.25 }),
    marble: Std({ map: mT.map, roughnessMap: mT.roughnessMap, color: '#d9d2c6' }),
    wood: Std({ map: wT.map, normalMap: wT.normalMap, roughnessMap: wT.roughnessMap, color: '#e6bd92' }),
    dark: Std({ map: wT.map, normalMap: wT.normalMap, roughness: 0.5, color: '#7a5238' }),
    inox: Std({ map: bT.map, normalMap: bT.normalMap, normalScale: V2(0.38), roughnessMap: bT.roughnessMap, metalness: 1, roughness: 0.52, color: '#b9bcbe' }),
    chrome: Std({ color: '#eceff1', metalness: 1, roughness: 0.06 }), steel: Std({ color: '#a9adb0', metalness: 1, roughness: 0.24 }),
    iron: Std({ color: '#2a2725', metalness: 0.5, roughness: 0.78, normalMap: cT.normalMap, roughnessMap: cT.roughnessMap }),
    brass: Std({ color: '#c8963e', metalness: 1, roughness: 0.27 }), copper: Std({ color: '#e08a5f', metalness: 1, roughness: 0.2 }),
    black: Phy({ color: '#121213', roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.18 }), well: Std({ color: '#3a3a3c', metalness: 1, roughness: 0.42 }),
    cream: Phy({ color: '#eee6d6', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }), blue: Std({ color: '#234a7d', roughness: 0.2 }),
    floor: Std({ color: '#2b1c13', roughness: 0.65 }), white: Std({ color: '#ece8df', roughness: 0.55 }), liner: Std({ color: '#e9eff2', roughness: 0.35 }),
    leaf: Std({ color: '#3f7a2b', roughness: 0.55, side: THREE.DoubleSide }), lemon: Phy({ color: '#f1c21c', roughness: 0.42, clearcoat: 0.3 }), tomato: Phy({ color: '#c21a0e', roughness: 0.2, clearcoat: 0.9 }),
    terra: Std({ color: '#b4603a', roughness: 0.85 }), cloth: Std({ color: '#c9402f', roughness: 0.95 }), rubber: Std({ color: '#26292c', roughness: 0.7 }), cork: Std({ color: '#a9774a', roughness: 0.9 })
  };
  M.ladle = Std({ color: '#a9adb0', metalness: 1, roughness: 0.24, side: THREE.DoubleSide });
  M.iron.userData.worldUV = 0.7;
  const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });

  // vidro: alfa com fresnel (barato) ou transmissão real em high/ultra
  const glassSwap = [];
  const patchGlass = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float gf = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5); diffuseColor.a = clamp(diffuseColor.a + gf * 0.45 + dot(totalSpecular, vec3(0.34)), 0.0, 1.0);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'wif-glass'; return m; };
  const glass = (color, o = 0.1, att = null, thick = 0.3) => ({
    cheap: patchGlass(Std({ color, transparent: true, opacity: o, roughness: 0.04, metalness: 0, depthWrite: false, envMapIntensity: 1.4 })),
    rich: low ? null : new THREE.MeshPhysicalMaterial({ color: att ? '#ffffff' : color, transmission: 1, roughness: 0.03, thickness: thick, ior: 1.46, attenuationColor: new THREE.Color(att || '#ffffff'), attenuationDistance: att ? 0.55 : 9, envMapIntensity: 1.3 })
  });
  const gMesh = (geo, g, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, g.cheap); m.position.set(x, y, z); parent.add(m); glassSwap.push([m, g]); return m; };
  const G = { clear: { ...glass('#eaf6f4', 0.07), rich: null }, oil: glass('#e8a81c', 0.72, '#f0a010', 0.5), water: glass('#cfe9f2', 0.22, '#d9f3fa', 0.4), green: glass('#38b04a', 0.78, '#2fae3f', 0.5) };
  let curQ = null;
  const applyQuality = q => { curQ = q; const r = q === 'high' || q === 'ultra'; for (const [m, g] of glassSwap) { m.material = r && g.rich ? g.rich : g.cheap; m.castShadow = g === G.green || g === G.oil; } };

  // sombra de contato (barata, em toda qualidade)
  const blobM = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }), blobG = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
  const blob = (parent, x, y, z, w, d = w) => { const m = new THREE.Mesh(blobG, blobM); m.position.set(x, y + 0.008, z); m.scale.set(w, 1, d); m.renderOrder = 1; parent.add(m); return m; };

  const hitM = new THREE.MeshBasicMaterial();
  const hitbox = (parent, kind, w, h, d, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(Box(w, h, d), hitM); m.visible = false; m.position.set(x, y, z); m.userData.interact = kind; parent.add(m); pickables.push(m); return m; };
  const movable = (name, parent) => { const g = new THREE.Group(), a = A[name]; g.name = name; g.position.set(a.x, a.y, a.z); g.userData.home = g.position.clone(); g.userData.interact = name; parent.add(g); objects[name] = g; return g; };
  const shadow = o => { o.traverse(m => { if (m.isMesh && m.visible && !m.material.transparent) { m.castShadow = m.receiveShadow = true; } }); return o; };
  const mesh = (g, m, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; };

  // ==================== PAREDE E ESTRUTURA ====================
  const TS = 1 / 7.2, B0 = createBatch();
  const wall = (x0, x1, y0, y1) => B0.add(worldUV(new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, WALL), TS), M.tile);
  const W = { x0: SINK.x - 1.9, x1: SINK.x + 1.9, y0: 3.0, y1: 7.2 };
  wall(-24, W.x0, FLOOR, 13); wall(W.x0, W.x1, FLOOR, W.y0); wall(W.x0, W.x1, W.y1, 13); wall(W.x1, 5.4, FLOOR, 13); wall(5.4, 22, -9, 13);
  B0.add(new THREE.PlaneGeometry(60, 40), M.floor, 0, FLOOR, 12, -PI / 2);
  B0.build(root, { cast: false });

  // ==================== FOGÃO INDUSTRIAL ====================
  const S = createBatch(), topZ = 0.76, topD = 4.56, topW = 5.6;
  // tampo pesado de inox com borda dobrada
  S.add(worldUV(RB(topW, 0.62, topD, 0.09, 4), 0.32), M.inox, 0, -0.21, topZ);
  for (const s of [-1, 1]) S.add(worldUV(RB(0.16, 0.16, topD, 0.06), 0.32), M.inox, s * (topW / 2 - 0.08), 0.13, topZ);
  S.add(worldUV(RB(topW, 0.16, 0.16, 0.06), 0.32), M.inox, 0, 0.13, topZ + topD / 2 - 0.08); S.add(worldUV(RB(topW, 0.24, 0.12, 0.05), 0.32), M.inox, 0, 0.17, topZ - topD / 2 + 0.06);
  // bacia do queimador
  S.add(lathe([[1.0, 0.112], [1.1, 0.108], [1.2, 0.115], [1.29, 0.14], [1.33, 0.15], [1.37, 0.14], [1.385, 0.095]], 72), M.steel);
  S.add(new THREE.CircleGeometry(1.06, 48), M.well, 0, 0.113, 0, -PI / 2);
  // queimador: coroas de ferro com espalhador de latão
  S.add(lathe([[0.6, 0.1], [0.98, 0.1], [0.99, 0.2], [0.93, 0.25], [0.93, 0.31], [0.88, 0.345], [0.7, 0.345], [0.66, 0.31], [0.64, 0.2]], 56), M.iron);
  S.add(lathe([[0.905, 0.245], [0.945, 0.255], [0.945, 0.3], [0.905, 0.31]], 56), M.brass);
  S.add(lathe([[0.0, 0.33], [0.16, 0.33], [0.3, 0.31], [0.38, 0.275], [0.4, 0.2], [0.43, 0.1]], 40), M.iron); S.add(lathe([[0.385, 0.225], [0.41, 0.235], [0.41, 0.265], [0.385, 0.27]], 40), M.brass);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; S.add(RB(0.12, 0.1, 0.36, 0.03), M.iron, Math.sin(a) * 0.52, 0.17, Math.cos(a) * 0.52, 0, a); }
  // grade de ferro fundido, barras grossas que afinam para o centro
  const GY = 0.40, gr = 1.28;
  for (const s of [-1, 1]) { S.add(RB(gr * 2 + 0.17, 0.15, 0.17, 0.045), M.iron, 0, GY - 0.02, s * gr); S.add(RB(0.17, 0.15, gr * 2 + 0.17, 0.045), M.iron, s * gr, GY - 0.02, 0); }
  for (let i = 0; i < 8; i++) { const a = i * PI / 4, dg = i % 2 ? gr * 1.36 : gr; S.add(loft([{ z: 0.42, y: GY + 0.015, w: 0.035, h: 0.05, e: 4 }, { z: 0.62, y: GY + 0.005, w: 0.055, h: 0.065, e: 4 }, { z: dg, y: GY - 0.005, w: 0.075, h: 0.075, e: 4 }], 12, 2), M.iron, 0, 0, 0, 0, a); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) { S.add(Cyl(0.1, 0.1, 0.3, 16), M.iron, x * gr, 0.24, z * gr); S.add(new THREE.SphereGeometry(0.12, 16, 10), M.iron, x * gr, GY - 0.02, z * gr, 0, 0, 0, [1, 0.62, 1]); }
  // parafusos sextavados
  for (const x of [-2.55, 2.55]) for (const z of [-1.2, 0.75, 2.72]) { S.add(Cyl(0.075, 0.075, 0.05, 6), M.steel, x, 0.12, z); }
  // frente: painel, puxador tubular, porta do forno
  S.add(worldUV(RB(topW - 0.1, 8.6, 0.3, 0.06), 0.2), M.inox, 0, -4.7, 2.78);
  S.add(Cyl(0.085, 0.085, 5.0, 20), M.chrome, 0, -0.28, 3.42, 0, 0, PI / 2); for (const x of [-2.2, 2.2]) S.add(Cyl(0.07, 0.09, 0.5, 16), M.steel, x, -0.28, 3.18, PI / 2);
  S.add(worldUV(RB(4.4, 3.4, 0.14, 0.08), 0.2), M.inox, 0, -3.4, 2.98); S.add(RB(3.2, 1.9, 0.06, 0.1), M.black, 0, -3.5, 3.07);
  // bancada ao redor
  const slab = (x0, x1, z0, z1, parent = S) => parent.add(worldUV(RB(x1 - x0, 0.5, z1 - z0, 0.06).translate((x0 + x1) / 2, -0.25, (z0 + z1) / 2), 1 / 9), M.marble);
  slab(-5.35, 5.35, WALL, -1.545); slab(-5.35, -2.83, -1.545, 3.05); slab(2.83, 5.35, -1.545, 3.05);
  S.add(RB(2.4, 8.4, 4.4, 0.03), M.dark, -4.08, -4.7, 0.75); S.add(RB(2.4, 8.4, 4.4, 0.03), M.dark, 4.08, -4.7, 0.75);
  // prateleira com potes, luz embutida
  S.add(RB(7.6, 0.16, 1.05, 0.04), M.dark, 0, 4.42, WALL + 0.54); for (const x of [-3.1, 3.1]) S.add(loft([{ z: WALL + 0.02, y: 3.75, w: 0.04, h: 0.05, e: 4 }, { z: WALL + 0.3, y: 3.95, w: 0.04, h: 0.05, e: 4 }, { z: WALL + 0.9, y: 4.32, w: 0.04, h: 0.04, e: 4 }], 10, 5), M.brass, x);
  const led = glow('#ffb060', 7); led.userData.noCast = true; S.add(Box(6.8, 0.03, 0.06), led, 0, 4.325, WALL + 0.8);
  const jarG = (h, r) => lathe([[0, 0.02], [r * 0.92, 0.02], [r, 0.08], [r, h * 0.8], [r * 0.8, h * 0.92], [r * 0.8, h]], 28);
  const cont = [['#7b3f1c', 0.6], ['#e3c98d', 0.75], ['#c33a1c', 0.5], ['#3d2414', 0.7], ['#d9a441', 0.62]];
  [-3.1, -2.4, 1.62, 2.32, 3.05].forEach((x, i) => { const h = 0.95 + (i % 3) * 0.2, r = 0.3; gMesh(jarG(h, r), G.clear, stoveG, x, 4.5, WALL + 0.55); S.add(Cyl(r * 0.92, r * 0.9, h * cont[i][1], 24), Std({ color: cont[i][0], roughness: 0.9, normalMap: sp.normalMap }), x, 4.52 + h * cont[i][1] / 2, WALL + 0.55); S.add(Cyl(r * 0.88, r * 0.88, 0.13, 24), M.cork, x, 4.5 + h + 0.05, WALL + 0.55); });
  const mug = lathe([[0, 0.02], [0.2, 0.02], [0.24, 0.06], [0.25, 0.5], [0.22, 0.5], [0.21, 0.08], [0, 0.06]], 28); for (const [x, m] of [[-1.7, 'cream'], [-1.0, 'blue'], [-0.3, 'cream']]) { S.add(mug.clone(), M[m], x, 4.5, WALL + 0.55); S.add(new THREE.TorusGeometry(0.13, 0.035, 8, 18, PI), M[m], x + 0.24, 4.76, WALL + 0.55, 0, 0, -PI / 2); }
  S.add(Cyl(0.34, 0.27, 0.42, 24), M.terra, 0.75, 4.71, WALL + 0.55);
  // utensílios pendurados à direita, facas à esquerda (só paisagem)
  S.add(Cyl(0.04, 0.04, 2.0, 14), M.brass, 3.95, 3.35, WALL + 0.2, 0, 0, PI / 2);
  const hang = (x, fn) => { S.add(new THREE.TorusGeometry(0.07, 0.018, 8, 16), M.steel, x, 3.27, WALL + 0.2, 0, PI / 2); S.add(RB(0.09, 1.5, 0.035, 0.015), M.steel, x, 2.45, WALL + 0.2); fn(x); };
  hang(3.3, x => S.add(new THREE.SphereGeometry(0.3, 24, 12, 0, PI * 2, PI / 2, PI / 2), M.ladle, x, 1.72, WALL + 0.4)); hang(3.95, x => S.add(RB(0.5, 0.62, 0.03, 0.05), M.steel, x, 1.45, WALL + 0.2));
  hang(4.6, x => { for (let i = 0; i < 6; i++) S.add(new THREE.TorusGeometry(0.24, 0.012, 6, 28), M.chrome, x, 1.45, WALL + 0.32, 0, i * PI / 6, 0, [1, 1.5, 1]); });
  S.add(RB(2.0, 0.22, 0.08, 0.03), M.dark, -3.95, 3.0, WALL + 0.06); for (let i = 0; i < 4; i++) { const x = -4.65 + i * 0.47, h = 1.25 - i * 0.15; S.add(RB(0.2 - i * 0.02, h, 0.02, 0.01), M.chrome, x, 3.0 - h / 2 + 0.25, WALL + 0.12); S.add(RB(0.15, 0.6, 0.09, 0.04), M.black, x, 3.52, WALL + 0.12); }
  // laterais: fruteira, moedores, colheres
  S.add(lathe([[0, 0.03], [0.4, 0.03], [0.75, 0.3], [0.82, 0.5], [0.78, 0.5], [0.7, 0.32], [0.38, 0.09], [0, 0.08]], 40), M.cream, -4.55, 0, -2.96, 0, 0, 0, 0.84);
  [[-4.1, 0.38, -0.29, 'lemon'], [-3.83, 0.38, -0.755, 'tomato'], [-4.37, 0.38, -0.755, 'tomato'], [-4.1, 0.79, -0.6, 'lemon']].forEach(([x, y, z, m]) => S.add(new THREE.SphereGeometry(0.21, 24, 16), M[m], -4.55 + (x + 4.1) * 0.84, y * 0.84, -2.96 + (z + 0.6) * 0.84, 0, 0, 0.15, m === 'lemon' ? [1.1, 0.92, 0.92] : [1, 0.88, 1]));
  S.add(lathe([[0, 0], [0.24, 0], [0.25, 0.1], [0.16, 0.5], [0.2, 0.85], [0.13, 0.98], [0.2, 1.15], [0.12, 1.32], [0, 1.36]], 28), M.dark, -3.2, 0, -2.72); S.add(lathe([[0, 0], [0.24, 0], [0.25, 0.1], [0.16, 0.45], [0.2, 0.75], [0.13, 0.86], [0.19, 1.0], [0.1, 1.15], [0, 1.18]], 28), M.wood, -3.5, 0, -3.3);
  blob(stoveG, -4.55, 0, -2.96, 1.6); blob(stoveG, 2.42, 0, -3.27, 1.1); blob(stoveG, -3.2, 0, -2.72, 0.8); blob(stoveG, -3.5, 0, -3.3, 0.8);
  S.build(stoveG);
  blob(stoveG, 0, 0.152, 0, 2.85).material = blobM.clone();
  // plaqueta gravada: nome do jogo, autor e build
  mesh(new THREE.PlaneGeometry(1.18, 0.52), Std({ map: canvasTex(768, 336, (g, w, h) => { g.scale(1.5, 1.5); w /= 1.5; h /= 1.5; g.fillStyle = '#c0954a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3c2a0c'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#2c1e08'; g.textAlign = 'center'; g.font = '900 58px Georgia, serif'; g.fillText('WILL IT FRY?', w / 2, 80); g.font = 'italic 700 38px Georgia, serif'; g.fillText('by Franciomar Silva', w / 2, 134); g.font = '800 38px Helvetica, Arial, sans-serif'; g.fillText('BUILD ' + BUILD, w / 2, 188); }), metalness: 0.85, roughness: 0.36 }), stoveG, 1.83, 0.108, 2.56, -PI / 2);
  // folhas da erva na prateleira
  const leafG = new THREE.SphereGeometry(0.13, 8, 6).scale(1, 0.22, 0.62), herb = (parent, x, y, z, n, r) => { const im = new THREE.InstancedMesh(leafG, M.leaf, n), o = new THREE.Object3D(), c = new THREE.Color(); for (let i = 0; i < n; i++) { const a = i * 2.4, k = Math.sqrt(i / n); o.position.set(x + Math.cos(a) * r * k, y + (1 - k * k) * r * 1.1 + Math.random() * 0.1, z + Math.sin(a) * r * k); o.rotation.set(Math.random() * 0.8 - 0.4, -a, Math.random() * 0.9 - 0.5); o.scale.setScalar(0.8 + Math.random() * 0.7); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHSL(0.26 + Math.random() * 0.05, 0.5, 0.42 + Math.random() * 0.3)); } im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; parent.add(im); };
  herb(stoveG, 0.75, 4.95, WALL + 0.55, low ? 22 : 40, 0.33);

  const leftG = new THREE.Group(), rightG = new THREE.Group(); root.add(leftG, rightG);
  const prep = createPrep(ctx, { left: leftG, right: rightG, M, RB, Cyl, hitbox, blob, objects, low, Std });

  // divisórias retráteis de inox: escondem pia e geladeira do quadro principal em telas largas
  const guards = [-5.42, 5.42].map(x => { const g = new THREE.Group(); g.position.set(x, 0, 0); const m = mesh(worldUV(RB(0.14, 5.2, 6.9, 0.05).translate(0, 2.6, 0), TS), M.tile, g, 0, 0, WALL + 3.5); m.castShadow = false; m.receiveShadow = true; const r = mesh(Cyl(0.1, 0.1, 6.9, 16), M.steel, g, 0, 5.2, WALL + 3.5, PI / 2); root.add(g); return { g, m, r }; });

  // chama
  const flame = createFlame(q0); stoveG.add(flame.group);

  // botão do fogo
  { const a = A.knob, g = new THREE.Group(); g.position.set(a.x, 0.1, a.z); stoveG.add(g); objects.knob = g; g.userData.interact = 'knob'; g.userData.home = g.position.clone();
    const dial = canvasTex(512, 512, (c) => { c.translate(256, 256); c.lineCap = 'round'; for (let i = 0; i <= 24; i++) { const t = i / 24, an = -PI / 2 - PI * 0.75 + t * PI * 1.5; c.strokeStyle = `hsl(${215 - t * 200},90%,${52 - t * 6}%)`; c.lineWidth = 9 + t * 11; c.beginPath(); c.moveTo(Math.cos(an) * 196, Math.sin(an) * 196); c.lineTo(Math.cos(an) * (208 + t * 26), Math.sin(an) * (208 + t * 26)); c.stroke(); } });
    const dm = mesh(new THREE.PlaneGeometry(1.42, 1.42), new THREE.MeshStandardMaterial({ map: dial, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), stoveG, a.x, 0.112, a.z, -PI / 2); dm.receiveShadow = true;
    const kb = createBatch(); kb.add(lathe([[0.44, 0.0], [0.45, 0.05], [0.41, 0.07]], 40), M.chrome); const pts = 14; const sh = new THREE.Shape(); for (let i = 0; i <= pts * 8; i++) { const t = i / (pts * 8) * PI * 2, r = 0.355 + 0.016 * Math.cos(t * pts); i ? sh.lineTo(Math.cos(t) * r, Math.sin(t) * r) : sh.moveTo(r, 0); }
    kb.add(new THREE.ExtrudeGeometry(sh, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 3, curveSegments: 4 }), M.black, 0, 0.09, 0, -PI / 2); kb.add(lathe([[0, 0.41], [0.24, 0.405], [0.26, 0.385]], 36), M.steel); kb.add(RB(0.06, 0.06, 0.3, 0.02), glow('#ff6a2a', 1.3), 0, 0.405, -0.2); kb.build(g);
    blob(stoveG, a.x, 0.112, a.z, 1.25); hitbox(stoveG, 'knob', 1.35, 0.9, 1.35, a.x, 0.4, a.z); }

  // prato
  { const g = movable('plate', stoveG), b = createBatch(); b.add(lathe([[0, 0.03], [0.5, 0.03], [0.55, 0.0], [0.6, 0.03], [0.93, 0.13], [0.96, 0.155], [0.93, 0.165], [0.62, 0.085], [0.55, 0.06], [0, 0.055]], 64), M.cream); b.add(lathe([[0.86, 0.147], [0.9, 0.158]], 64), M.blue); b.add(lathe([[0.8, 0.1315], [0.815, 0.1365]], 64), M.blue); for (const m of b.build(g)) { m.scale.setScalar(0.82); m.position.y = -0.048; } blob(stoveG, A.plate.x, 0, A.plate.z, 2.0); hitbox(g, 'plate', 2.0, 0.7, 1.9, 0, 0.25, 0); }

  // galheteiro de óleo
  const follow = [];
  { const g = movable('oil', stoveG); gMesh(lathe([[0, 0.03], [0.36, 0.03], [0.4, 0.09], [0.4, 0.62], [0.34, 0.8], [0.15, 1.02], [0.11, 1.12], [0.11, 1.3], [0.14, 1.33], [0.13, 1.36], [0.09, 1.34]], 40), G.clear, g).renderOrder = 3; const o = gMesh(lathe([[0, 0.06], [0.33, 0.06], [0.365, 0.11], [0.365, 0.6], [0.345, 0.68], [0, 0.68]], 40), G.oil, g); o.renderOrder = 2;
    const b = createBatch(); b.add(Cyl(0.1, 0.085, 0.16, 20), M.cork, 0, 1.38); b.add(loft([{ z: 0, y: 0, w: 0.035, h: 0.035 }, { z: 0.2, y: 0, w: 0.032, h: 0.032 }, { z: 0.36, y: 0.08, w: 0.026, h: 0.026 }], 12, 4), M.chrome, 0, 1.44, 0, -PI / 2); b.build(g);
    mesh(new THREE.CylinderGeometry(0.405, 0.405, 0.32, 24, 1, true, -0.85, 1.7), Std({ map: canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#f3e7c8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#5b6b1e'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#4c5a16'; c.textAlign = 'center'; c.font = '900 62px Georgia, serif'; c.fillText('OIL', w / 2, 84); }), roughness: 0.8 }), g, 0, 0.36, 0);
    hitbox(g, 'oil', 1.05, 1.7, 1.05, 0, 0.8, 0); follow.push([g, blob(stoveG, A.oil.x, 0, A.oil.z, 1.15), 1.15]); }
  // copo d'água
  { const g = movable('water', stoveG); gMesh(lathe([[0, 0.02], [0.27, 0.02], [0.29, 0.06], [0.36, 0.95], [0.335, 0.95], [0.27, 0.1], [0, 0.09]], 40), G.clear, g).renderOrder = 3; gMesh(lathe([[0, 0.1], [0.262, 0.1], [0.318, 0.72], [0.3, 0.735], [0, 0.73]], 40), G.water, g).renderOrder = 2; hitbox(g, 'water', 1.0, 1.25, 1.0, 0, 0.55, 0); follow.push([g, blob(stoveG, A.water.x, 0, A.water.z, 0.95), 0.95]); }
  // mini extintor de incêndio: cilindro vermelho, válvula de latão, manômetro, gatilho e mangueira virada para a frigideira (-x)
  const alarmM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf33').multiplyScalar(2.2), transparent: true, opacity: 0, depthWrite: false });
  const alarmRing = mesh(new THREE.RingGeometry(0.46, 0.6, 40).rotateX(-PI / 2), alarmM, stoveG, A.ext.x, A.ext.y + 0.03, A.ext.z); alarmRing.visible = false; alarmRing.renderOrder = 2;
  let alarm = 0;
  { const g = movable('ext', stoveG), b = createBatch(), red = Phy({ color: '#c4150c', roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08 });
    b.add(lathe([[0, 0.03], [0.24, 0.03], [0.27, 0.0], [0.3, 0.03], [0.31, 0.1], [0.31, 0.92], [0.28, 1.04], [0.2, 1.12], [0.1, 1.16], [0, 1.16]], 40), red);
    b.add(lathe([[0.311, 0.07], [0.318, 0.08], [0.318, 0.13], [0.311, 0.14]], 40), M.black);
    b.add(Cyl(0.1, 0.11, 0.1, 24), M.brass, 0, 1.19); b.add(RB(0.17, 0.16, 0.15, 0.03), M.black, 0, 1.3, 0);
    b.add(RB(0.44, 0.045, 0.09, 0.02), M.black, 0.16, 1.45, 0, 0, 0, 0.12); b.add(RB(0.36, 0.04, 0.08, 0.018), red, 0.14, 1.36, 0, 0, 0, -0.06);
    b.add(new THREE.TorusGeometry(0.05, 0.012, 8, 20), M.chrome, -0.02, 1.41, 0.09);
    b.add(Cyl(0.075, 0.075, 0.05, 24), M.chrome, 0, 1.28, 0.1, PI / 2); b.add(new THREE.CircleGeometry(0.058, 24), M.white, 0, 1.28, 0.127); b.add(RB(0.012, 0.05, 0.004, 0.002), M.tomato, 0.012, 1.295, 0.131, 0, 0, -0.6);
    b.add(Cyl(0.04, 0.04, 0.2, 14), M.chrome, -0.17, 1.3, 0, 0, 0, PI / 2); b.add(Cyl(0.095, 0.042, 0.26, 20), M.black, -0.39, 1.3, 0, 0, 0, PI / 2); b.add(new THREE.CircleGeometry(0.07, 20), M.rubber, -0.522, 1.3, 0, 0, -PI / 2);   // bico apontado para a frigideira (-x)
    b.build(g);
    mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.56, 32, 1, true, -1.05, 2.1), Std({ map: canvasTex(384, 320, (c, w, h) => {
      c.fillStyle = '#f7f1e4'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4150c'; c.fillRect(0, 0, w, 84); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '900 44px Arial, sans-serif'; c.fillText('EXTINTOR', w / 2, 58);
      c.fillStyle = '#ff8a1e'; c.beginPath(); c.moveTo(w / 2, 106); c.bezierCurveTo(w / 2 + 70, 170, w / 2 + 40, 232, w / 2, 232); c.bezierCurveTo(w / 2 - 50, 232, w / 2 - 66, 180, w / 2 - 22, 148); c.bezierCurveTo(w / 2 - 14, 180, w / 2 + 14, 160, w / 2, 106); c.fill();
      c.fillStyle = '#1c1c1c'; c.font = '900 52px Arial, sans-serif'; c.fillText('ABC', w / 2, 292);
    }), roughness: 0.55 }), g, 0, 0.55, 0);
    g.userData.nozzle = new THREE.Vector3(-0.54, 1.3, 0);
    shadow(g); hitbox(g, 'ext', 1.15, 1.8, 1.0, -0.05, 0.85, 0); follow.push([g, blob(stoveG, A.ext.x, A.ext.y, A.ext.z, 0.95), 0.95]); }

  // colher de pau pendurada pelo cordão num gancho da prateleira: a concha é a origem do grupo, o cabo sobe em +y
  { const h = createBatch(); h.add(Cyl(0.022, 0.022, 0.2, 10), M.brass, A.spoon.x, 4.27, A.spoon.z - 0.03); h.add(new THREE.TorusGeometry(0.06, 0.018, 8, 16, PI * 1.4), M.brass, A.spoon.x, 4.14, A.spoon.z - 0.03, 0, PI / 2, -PI * 0.9); h.build(stoveG);
    const g = movable('spoon', stoveG), b = createBatch(), wd = Std({ color: '#d9a066', roughness: 0.6, normalMap: wT.normalMap });
    b.add(new THREE.SphereGeometry(1, 24, 16).scale(0.2, 0.29, 0.075), wd, 0, 0.24, 0); b.add(Cyl(0.075, 0.055, 1.4, 14), wd, 0, 1.17, 0); b.add(new THREE.SphereGeometry(0.076, 14, 10), wd, 0, 1.87, 0); b.add(new THREE.TorusGeometry(0.07, 0.012, 6, 20), M.cork, 0, 1.96, 0); b.build(g);
    shadow(g); hitbox(g, 'spoon', 0.9, 2.1, 0.7, 0, 1.0, 0); }

  // tampa de vidro: encostada na parede em repouso; ao ser puxada, deita e fica do tamanho da frigideira
  const lidPivot = new THREE.Group();
  // A tampa é moldada pelo contorno da frigideira em uso: aba interna encaixa dentro da borda, aro apoia sobre ela.
  const DOME = 0.6, dome = r => 0.045 + DOME * Math.pow(Math.max(0, 1 - Math.pow(r, 2.6)), 0.6);
  let lidPan = null, lidExt = 1.6; const lidSeg = low ? 64 : 120, lidGlass = gMesh(new THREE.BufferGeometry(), G.clear, lidPivot), lidRim = mesh(new THREE.BufferGeometry(), M.chrome, lidPivot); lidGlass.renderOrder = 6;
  const shapeLid = pan => {
    lidPan = pan; const C = pan.contour, L = Math.min(pan.lip, 0.1), rows = []; for (let i = 0; i <= 22; i++) { const r = Math.sin(i / 22 * PI / 2); rows.push({ f: r, o: r > 0.9 ? -0.03 * (r - 0.9) * 10 : 0, y: dome(r) }); }
    lidGlass.geometry.dispose(); lidRim.geometry.dispose(); lidGlass.geometry = contourSurface(C, rows, lidSeg);
    const p = (o, y) => ({ f: 1, o, y }); lidRim.geometry = contourSurface(C, [p(-0.075, -0.035), p(-0.075, 0.045), p(-0.06, 0.06), p(-0.02, 0.066), p(L - 0.02, 0.058), p(L + 0.008, 0.045), p(L + 0.014, 0.025), p(L + 0.008, 0.006), p(L - 0.015, 0.001), p(-0.045, 0.001), p(-0.052, -0.035), p(-0.075, -0.035)], lidSeg);
    lidExt = C(0) + L + 0.014;
  };
  { const g = movable('lid', stoveG); g.add(lidPivot); const b = createBatch(), T = 0.045 + DOME; b.add(lathe([[0, T - 0.012], [0.2, T - 0.012], [0.2, T + 0.02], [0.08, T + 0.04], [0.08, T + 0.13]], 24), M.chrome); b.add(lathe([[0, T + 0.13], [0.15, T + 0.13], [0.25, T + 0.2], [0.24, T + 0.27], [0.1, T + 0.31], [0, T + 0.31]], 28), M.black); b.add(lathe([[0.03, -0.012], [0.06, -0.012], [0.06, 0.01], [0.03, 0.01]], 16), M.chrome, 0.42, dome(0.29), 0, 0, 0, -0.1); b.build(lidPivot); hitbox(lidPivot, 'lid', 3.0, 0.9, 3.0, 0, 0.45, 0); }

  // livro de receitas
  { const a = A.book, g = new THREE.Group(); g.position.set(a.x, a.y, a.z + 0.22); g.rotation.x = -0.34; stoveG.add(g); objects.book = g; g.userData.interact = 'book';
    const cover = canvasTex(512, 640, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#8e2417'); gr.addColorStop(1, '#5c120b'); c.fillStyle = gr; c.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,190,140'},.05)`; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
      c.strokeStyle = c.fillStyle = '#f0c063'; c.lineWidth = 9; c.strokeRect(30, 30, w - 60, h - 60); c.lineWidth = 3; c.strokeRect(46, 46, w - 92, h - 92); c.textAlign = 'center'; c.font = '900 74px Georgia, serif'; c.fillText('WILL IT', w / 2, 150); c.font = '900 120px Georgia, serif'; c.fillText('FRY?', w / 2, 258);
      c.save(); c.translate(w / 2 - 28, 420); c.beginPath(); c.ellipse(0, 0, 108, 74, 0, 0, 7); c.lineWidth = 12; c.stroke(); c.beginPath(); c.ellipse(0, 4, 84, 54, 0, 0, 7); c.lineWidth = 4; c.stroke(); c.save(); c.rotate(-0.25); c.fillRect(100, -11, 128, 24); c.restore(); c.beginPath(); c.arc(-4, 2, 25, 0, 7); c.fill(); c.restore(); c.font = 'italic 700 34px Georgia, serif'; c.fillText('☰  Menu', w / 2, 560); });
    const b = createBatch(), lea = Std({ color: '#7a1c12', roughness: 0.55 }), pap = Std({ color: '#efe3c6', roughness: 0.9 }); b.add(RB(1.5, 1.9, 0.05, 0.02), lea, 0, 0, 0); b.add(RB(1.42, 1.82, 0.2, 0.02), pap, 0.02, 0, 0.12); b.add(RB(1.5, 1.9, 0.05, 0.02), lea, 0, 0, 0.24); b.add(Cyl(0.135, 0.135, 1.9, 16), lea, -0.72, 0, 0.12); b.add(RB(1.9, 0.09, 0.5, 0.03), M.dark, 0, -1.0, 0.15); b.add(RB(1.9, 0.16, 0.06, 0.02), M.brass, 0, -0.93, 0.4); b.add(RB(0.09, 0.5, 0.02, 0.005), M.cloth, 0.4, -1.05, 0.14); b.build(g);
    const cm = mesh(new THREE.PlaneGeometry(1.44, 1.84), Std({ map: cover, roughness: 0.42 }), g, 0.01, 0, 0.268); cm.receiveShadow = true; hitbox(g, 'book', 1.9, 2.2, 0.7, 0, 0, 0.2); }

  // comanda
  const tc = document.createElement('canvas'); tc.width = 448; tc.height = 576; const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 8; let ticketSwing = 0, ticketKey = null; const ticketPivot = new THREE.Group();
  { const a = A.ticket, g = new THREE.Group(); g.position.set(a.x, a.y, a.z); stoveG.add(g); objects.ticket = g; g.userData.interact = 'ticket'; const b = createBatch(); b.add(RB(2.0, 0.17, 0.2, 0.05), M.inox, 0, 0.93, 0.1); b.add(Cyl(0.05, 0.05, 1.9, 14), M.chrome, 0, 0.86, 0.22, 0, 0, PI / 2); b.build(g);
    ticketPivot.position.set(0, 0.88, 0.2); g.add(ticketPivot); const pg = new THREE.PlaneGeometry(1.5, 1.93, 6, 14), p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i) / 1.93; p.setZ(i, 0.62 * t * t + 0.05 * Math.sin(t * 5)); p.setY(i, -1.93 * t * 0.96); } pg.computeVertexNormals();
    const m = mesh(pg, Std({ map: tt, color: '#cfc6b4', roughness: 0.92, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: tt, emissiveIntensity: 0.1 }), ticketPivot); m.castShadow = m.receiveShadow = true; hitbox(g, 'ticket', 1.8, 2.2, 0.8, 0, -0.05, 0.3); }
  function setTicket(lines = []) {
    const L = (Array.isArray(lines) ? lines : [String(lines)]).map(x => String(x ?? '')), key = L.join('\n'); if (key === ticketKey) return; if (ticketKey !== null && L.length && ticketKey.split('\n').slice(0, 2).join() !== L.slice(0, 2).join()) ticketSwing = 1; ticketKey = key; // só balança em pedido novo, não a cada segundo do relógio
    const c = tc.getContext('2d'), w = tc.width, h = tc.height; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff6dd'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(190,140,70,.13)'; for (let i = 0; i < 26; i++) { c.beginPath(); c.arc((i * 97) % w, (i * 173) % h, 4 + (i % 7) * 5, 0, 7); c.fill(); }
    c.fillStyle = '#c0392b'; c.fillRect(0, 0, w, 12); c.textAlign = 'center'; c.textBaseline = 'middle';
    if (!L.length) { c.fillStyle = 'rgba(70,45,25,.35)'; c.font = '700 60px Georgia, serif'; c.fillText('· · ·', w / 2, h / 2); }
    const fit = (t, f, s, mx) => { do { c.font = f.replace('$', s); s -= 2; } while (c.measureText(t).width > mx && s > 16); };
    const wrap = (t, s, mx) => { c.font = `800 ${s}px "Courier New", monospace`; const o = []; let r = ''; for (const k of t.split(' ')) { const n = r ? r + ' ' + k : k; if (c.measureText(n).width > mx && r) { o.push(r); r = k; } else r = n; } o.push(r); return o; };
    if (L.length) { c.fillStyle = '#a5281b'; fit(L[0], '900 $px Georgia, serif', 62, w - 50); c.fillText(L[0], w / 2, 96); c.strokeStyle = 'rgba(70,45,25,.5)'; c.lineWidth = 4; c.setLineDash([12, 9]); c.beginPath(); c.moveTo(26, 138); c.lineTo(w - 26, 138); c.stroke(); c.setLineDash([]); c.fillStyle = '#2c1c10';
      let s = 50, rows; const body = L.slice(1); for (; s > 20; s -= 3) { rows = body.flatMap(t => wrap(t, s, w - 48)); if (rows.length * s * 1.25 < h - 180 && rows.every(r => c.measureText(r).width <= w - 40)) break; } const lh = s * 1.25; let y = 138 + (h - 160 - rows.length * lh) / 2 + lh / 2; for (const r of rows) { c.fillText(r, w / 2, y); y += lh; } }
    tt.needsUpdate = true;
  }
  setTicket([]); ticketKey = null;

  // ==================== PIA ====================
  // inox da cuba com o furo do ralo recortado
  M.basin = M.inox.clone(); M.basin.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vHole;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHole = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vHole;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (distance(vHole, vec2(${DRAIN.x.toFixed(3)}, ${DRAIN.z.toFixed(3)})) < ${DRAIN.r.toFixed(3)}) discard;`); }; M.basin.customProgramCacheKey = () => 'wif-basin';
  const K = createBatch(), sx = SINK.x, sw = SINK.halfW, sd = SINK.halfD;
  slab(-19, sx - sw - 0.02, WALL, 4.2, K); slab(sx + sw + 0.02, -5.5, WALL, 4.2, K); slab(sx - sw - 0.05, sx + sw + 0.05, WALL, -sd - 0.02, K); slab(sx - sw - 0.05, sx + sw + 0.05, sd + 0.02, 4.2, K);
  K.add(RB(13.4, 8.4, 0.3, 0.05), M.dark, -12.2, -4.7, 4.0);
  const rr = (hw, hd, n = 7) => a => 1 / Math.pow(Math.abs(Math.sin(a) / hw) ** n + Math.abs(Math.cos(a) / hd) ** n, 1 / n);
  K.add(worldUV(contourSurface(rr(sw + 0.04, sd + 0.04), [{ f: 0, y: SINK.y - 0.285 }, { f: 0.5, y: SINK.y - 0.285 }, { f: 0.82, y: SINK.y - 0.275 }, { f: 0.9, y: SINK.y - 0.2 }, { f: 0.955, y: SINK.y }, { f: 0.965, y: -0.15 }, { f: 0.975, y: -0.03 }, { f: 1.0, y: 0.03 }, { f: 1.045, y: 0.032 }, { f: 1.115, y: 0.012 }, { f: 1.125, y: -0.02 }], 120), 0.32), M.basin, sx, 0, 0);
  // grade de apoio (escorredor) onde a frigideira descansa
  for (let i = 0; i < 5; i++) K.add(Cyl(0.035, 0.035, sd * 2 + 0.85, 10), M.chrome, sx - 0.55 + i * 0.35, SINK_PAN.y - 0.115, 0, PI / 2); for (const z of [-sd - 0.29, sd + 0.29]) K.add(RB(1.74, 0.2, 0.14, 0.05), M.rubber, sx + 0.15, 0.115, z);
  // torneira cromada pescoço de ganso
  K.add(lathe([[0.36, 0], [0.36, 0.05], [0.24, 0.1], [0.2, 0.34], [0.15, 0.4]], 32), M.chrome, sx, 0, -2.75);
  { const pts = [[0.35, -2.75], [1.3, -2.75], [2.3, -2.72], [2.9, -2.4], [3.08, -1.85], [2.9, -1.3], [2.45, -1.02], [2.0, -0.95]].map(p => new THREE.Vector3(0, p[0], p[1])); K.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), low ? 28 : 56, 0.115, 16), M.chrome, sx); }
  K.add(Cyl(0.155, 0.14, 0.36, 24), M.chrome, sx, 1.86, -0.93, -0.12); K.add(Cyl(0.12, 0.12, 0.02, 20), M.rubber, sx, 1.68, -0.908, -0.12);
  const lever = new THREE.Group(); lever.position.set(sx + 0.2, 0.3, -2.75); mesh(Cyl(0.1, 0.12, 0.26, 20), M.chrome, lever, 0.08, 0, 0, 0, 0, PI / 2); mesh(loft([{ z: 0, y: 0, w: 0.05, h: 0.05 }, { z: 0.6, y: 0.03, w: 0.045, h: 0.035 }, { z: 0.8, y: 0.05, w: 0.06, h: 0.03 }], 12, 4), M.chrome, lever, 0.2, 0.02, 0, -0.5); sinkG.add(lever); shadow(lever);
  // janela e parapeito
  { const w = W.x1 - W.x0, h = W.y1 - W.y0, cx = sx, cy = (W.y0 + W.y1) / 2, ex = new THREE.MeshBasicMaterial({ map: outsideTex(), color: new THREE.Color(2.3, 2.1, 1.9) }); mesh(new THREE.PlaneGeometry(w + 1, h + 1), ex, sinkG, cx, cy, WALL - 0.55);
    for (const x of [W.x0, cx, W.x1]) K.add(RB(0.16, h + 0.16, x === cx ? 0.14 : 0.62, 0.03), M.white, x, cy, x === cx ? WALL - 0.3 : WALL - 0.22); for (const y of [W.y0 + h * 0.55, W.y1]) K.add(RB(w, 0.14, y === W.y1 ? 0.62 : 0.13, 0.03), M.white, cx, y, y === W.y1 ? WALL - 0.22 : WALL - 0.3); K.add(RB(w + 0.5, 0.14, 1.05, 0.05), M.white, cx, W.y0 - 0.02, WALL + 0.05);
    for (const [x, r] of [[sx - 1.2, 0.34], [sx + 1.2, 0.3]]) { K.add(Cyl(r, r * 0.78, 0.5, 28), M.terra, x, W.y0 + 0.31, WALL + 0.24); K.add(new THREE.TorusGeometry(r, 0.04, 8, 28), M.terra, x, W.y0 + 0.55, WALL + 0.24, PI / 2); herb(sinkG, x, W.y0 + 0.66, WALL + 0.24, low ? 24 : 48, 0.31); } }
  // pano e pratos ao lado
  K.add(RB(1.2, 0.07, 1.6, 0.03), M.cloth, sx - 3.3, 0.04, -0.6, 0, 0.2); for (let i = 0; i < 4; i++) K.add(lathe([[0, 0.03], [0.5, 0.03], [0.85, 0.13], [0.82, 0.16], [0.5, 0.06], [0, 0.06]], 40), M.cream, sx - 3.3, i * 0.09, -2.4);
  K.build(sinkG);
  // esponja
  { const g = movable('sponge', sinkG); const y = mesh(RB(0.96, 0.26, 0.56, 0.07), Std({ map: sp.map, normalMap: sp.normalMap, normalScale: V2(0.6), color: '#ffd640', roughness: 0.95 }), g, 0, 0.045, 0.1), s = mesh(RB(0.95, 0.09, 0.55, 0.035), Std({ map: sc.map, normalMap: sc.normalMap, color: '#3d8f3f', roughness: 0.95 }), g, 0, -0.085, 0.1); worldUV(y.geometry, 1.9); worldUV(s.geometry, 1.4); g.rotation.y = 0.08; shadow(g); hitbox(g, 'sponge', 1.35, 0.8, 1.1, 0, 0.1, 0); follow.push([g, blob(sinkG, A.sponge.x, 0, A.sponge.z, 1.45), 1.45, 0.1]); }
  // detergente
  { const g0 = movable('soap', sinkG), g = new THREE.Group(); g.position.z = 0.16; g0.add(g); const o = rr(0.36, 0.24, 3), ring = [[0, 0.02], [0.9, 0.02], [1, 0.08], [1, 0.5], [0.9, 0.7], [1, 0.92], [0.8, 1.1], [0.42, 1.2], [0.36, 1.26]]; gMesh(contourSurface(o, ring.map(r => ({ f: r[0], y: r[1] })), 48, true), G.green, g).renderOrder = 2; const b = createBatch(); b.add(Cyl(0.13, 0.15, 0.2, 24), M.white, 0, 1.34); b.add(Cyl(0.05, 0.1, 0.16, 20), M.cloth, 0, 1.51); b.build(g);
    mesh(new THREE.PlaneGeometry(0.46, 0.4), Std({ map: canvasTex(256, 220, (c, w, h) => { c.fillStyle = '#fffdf4'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 34); c.fill(); c.fillStyle = '#18803a'; c.textAlign = 'center'; c.font = '900 64px Arial Rounded MT Bold, Arial, sans-serif'; c.fillText('SUDS', w / 2, 100); for (const [x, y, r] of [[70, 160, 22], [120, 172, 15], [165, 155, 26]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#8fdcf0'; c.fill(); } }), roughness: 0.6, transparent: true }), g, 0, 0.36, 0.262); hitbox(g0, 'soap', 1.05, 1.8, 0.95, 0, 0.8, 0); follow.push([g0, blob(sinkG, A.soap.x, 0, A.soap.z, 1.0), 1.0, 0.16]); }
  objects.faucet = hitbox(sinkG, 'faucet', 1.7, 3.0, 2.3, sx, 1.75, -1.85);
  // água corrente
  const faucetOut = new THREE.Vector3(sx, 1.67, -0.91), wU = { uT: { value: 0 }, uK: { value: 0 }, uN: { value: noiseTex() }, uLen: { value: 2 } };
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 24, true).translate(0, -0.5, 0), new THREE.ShaderMaterial({ uniforms: wU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float uT, uK, uLen; varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; float t = -position.y; float a = atan(position.x, position.z); float fl = smoothstep(0.93, 1.0, t); float r = (0.085 - 0.03 * t) * (0.55 + 0.45 * uK) * (1.0 + 0.10 * sin(a * 3.0 + t * 9.0 * uLen - uT * 22.0) + 0.08 * sin(a * 2.0 - t * 17.0 + uT * 31.0) * t) + fl * fl * 0.13;
      vec3 p = vec3(position.x * r, -t * uLen, position.z * r); vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uK, uLen; uniform sampler2D uN; varying vec2 vU; varying vec3 vN, vV; void main(){ float n = texture2D(uN, vec2(vU.x * 2.0, vU.y * 0.35 * uLen + uT * 1.7)).r, n2 = texture2D(uN, vec2(vU.x * 4.0 + 0.3, vU.y * 0.9 * uLen + uT * 2.6)).g; vec3 N = normalize(vN); float f = pow(1.0 - abs(dot(N, vV)), 2.0); float s = pow(max(0.0, N.x * 0.55 + N.y * 0.2 + 0.5 + (n - 0.5)), 9.0);
      vec3 c = mix(vec3(0.42, 0.56, 0.62), vec3(1.0, 0.97, 0.92), clamp(s * 1.3 + f * 0.6, 0.0, 1.0)); float a = (0.20 + 0.45 * f + 0.6 * s + 0.35 * smoothstep(0.5, 0.75, n2)) * smoothstep(0.0, 0.15, uK); gl_FragColor = vec4(c, clamp(a, 0.0, 0.92));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); stream.position.copy(faucetOut); stream.frustumCulled = false; stream.renderOrder = 7; stream.visible = false; sinkG.add(stream);
  // lâmina d'água correndo para o ralo, com ondas
  const film = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-PI / 2), new THREE.ShaderMaterial({ uniforms: wU, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; varying vec3 vV; void main(){ vP = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize((inverse(viewMatrix) * vec4(-mv.xyz, 0.0)).xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uT, uK; uniform sampler2D uN; varying vec2 vP; varying vec3 vV; float h(vec2 p){ float r = length(p - vec2(0.0, -0.45)); return sin(r * 34.0 - uT * 15.0) * exp(-r * 2.2) * 0.5 + texture2D(uN, p * 0.8 + vec2(uT * 0.13, uT * 0.21)).r + texture2D(uN, p * 1.7 - vec2(uT * 0.22, 0.0)).r * 0.6; }
      void main(){ float e = 0.015, a = h(vP); vec3 n = normalize(vec3((a - h(vP + vec2(e, 0.0))) * 1.4, 0.35, (a - h(vP + vec2(0.0, e))) * 1.4)); vec3 r = reflect(-vV, n); float s = pow(max(0.0, dot(normalize(r), normalize(vec3(-0.25, 0.72, -0.64)))), 26.0), f = pow(1.0 - max(0.0, dot(n, vV)), 3.0); float ed = smoothstep(1.0, 0.72, length(vP) + (texture2D(uN, vP * 0.6).r - 0.5) * 0.5);
      gl_FragColor = vec4(vec3(0.55, 0.66, 0.70) * (0.35 + f) + vec3(1.0, 0.92, 0.78) * s * 1.6, clamp((0.22 + f * 0.5 + s) * ed * uK * smoothstep(0.34, 0.46, distance(vP * vec2(1.75, 1.65), vec2(${(DRAIN.x - SINK.x).toFixed(3)}, ${(DRAIN.z - SINK.z).toFixed(3)}))), 0.0, 0.95));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); film.scale.set(1.75, 1, 1.65); film.position.set(sx, SINK.y - 0.2, 0); film.renderOrder = 2; film.visible = false; sinkG.add(film);

  const disposer = createDisposer(ctx, { parent: sinkG, M, RB, Cyl, hitbox, movable, objects, uniforms: wU, low, noise: sp.normalMap });

  // ==================== GELADEIRA ====================
  M.cool = Std({ color: '#cddbe6', metalness: 0.85, roughness: 0.4, roughnessMap: bT.roughnessMap, normalMap: bT.normalMap, normalScale: V2(0.3) });
  M.shaft = Std({ color: '#1b2024', roughness: 0.7, metalness: 0.3 });
  const R = createBatch(), fx = FRIDGE.x, fw = F.x1 - F.x0, fh = F.top - F.bot, fcy = (F.top + F.bot) / 2;
  const ledM = glow('#dcefff', 5.5), rib = [];
  R.add(RB(0.24, 17.5, 3.6, 0.06), M.cool, F.x0 - 0.12, -0.4, -1.6); R.add(RB(0.24, 17.5, 3.6, 0.06), M.cool, F.x1 + 0.12, -0.4, -1.6);
  // painéis frontais finos: atrás deles há poços por onde as plataformas do elevador sobem e descem
  R.add(worldUV(RB(fw, 2.2, 0.12, 0.03).translate(fx, F.top + 2.06, 0.14), 0.3), M.cool); R.add(worldUV(RB(fw, 5.6, 0.12, 0.03).translate(fx, F.bot - 2.8, 0.14), 0.3), M.cool);
  R.add(RB(3.28, 0.09, 0.12, 0.025), M.cool, fx, F.top + 0.05, 0.14);
  for (const [y0, y1] of [[F.top, F.top + 2.6], [F.bot - 3.2, F.bot]]) { const h = y1 - y0, y = (y0 + y1) / 2; R.add(new THREE.PlaneGeometry(fw, h), M.shaft, fx, y, F.back); for (const s of [-1, 1]) R.add(new THREE.PlaneGeometry(F.front - F.back, h), M.shaft, fx + s * (fw / 2 - 0.005), y, (F.front + F.back) / 2, 0, -s * PI / 2); }
  R.add(new THREE.PlaneGeometry(fw, fh), M.liner, fx, fcy, F.back); for (const s of [-1, 1]) { R.add(new THREE.PlaneGeometry(F.front - F.back, fh), M.liner, fx + s * (fw / 2 - 0.005), fcy, (F.front + F.back) / 2, 0, -s * PI / 2); for (let y = F.bot + 0.3; y < F.top; y += 0.32) R.add(RB(0.07, 0.05, 1.4, 0.02), M.white, fx + s * (fw / 2 - 0.03), y, -1.65); }
  for (let i = 0; i < 9; i++) R.add(RB(0.14, fh, 0.05, 0.02), M.white, F.x0 + 0.3 + i * 0.425, fcy, F.back + 0.01);
  for (const s of [-1, 1]) R.add(RB(0.05, fh - 0.3, 0.05, 0.02), ledM, fx + s * 1.84, fcy, F.back + 0.06); R.add(RB(3.1, 0.05, 0.12, 0.02), ledM, fx, F.top - 0.05, -0.3);
  R.add(RB(0.09, fh + 0.2, 0.1, 0.03), M.rubber, F.x0, fcy, F.front + 0.02); R.add(RB(0.09, fh + 0.2, 0.1, 0.03), M.rubber, F.x1, fcy, F.front + 0.02); for (const y of [F.top, F.bot]) R.add(RB(fw + 0.1, 0.09, 0.1, 0.03), M.rubber, fx, y, F.front + 0.02);
  for (let i = 0; i < 9; i++) R.add(RB(3.5, 0.07, 0.05, 0.02), M.rubber, fx, F.bot - 0.75 - i * 0.16, F.front + 0.02);
  // tampa com o nome do jogo, fechando a janela das engrenagens
  R.add(RB(4.0, 0.9, 0.04, 0.015), M.cool, fx, F.top + 0.525, F.front - 0.012);
  R.build(fridgeG);
  mesh(new THREE.PlaneGeometry(3.6, 0.7), Std({ map: canvasTex(1080, 210, (g, w, h) => { g.fillStyle = '#c0954a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3c2a0c'; g.lineWidth = 7; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = '#2c1e08'; for (const x of [50, w - 50]) { g.beginPath(); g.arc(x, h / 2, 13, 0, Math.PI * 2); g.fill(); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 120px Georgia, serif'; g.fillText('WILL IT FRY?', w / 2, h / 2 + 6); }), metalness: 0.85, roughness: 0.36 }), fridgeG, fx, F.top + 0.525, F.front + 0.011);
  mesh(new THREE.PlaneGeometry(1.36, 0.5), new THREE.MeshBasicMaterial({ map: canvasTex(420, 152, (c, w, h) => { c.fillStyle = '#07090b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2b3034'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#5fd8ff'; c.shadowColor = '#2ab4ff'; c.shadowBlur = 20; c.font = '700 92px "Courier New", monospace'; c.textAlign = 'center'; c.fillText('3°C ❄', w / 2, 106); }) }), fridgeG, fx, F.top + 1.32, F.front + 0.022);
  // porta (dobradiça à direita)
  const door = new THREE.Group(); door.position.set(F.x1 + 0.2, 0, F.front + 0.08); fridgeG.add(door);
  { const w = fw + 0.4, b = createBatch(); b.add(worldUV(RB(w, fh + 0.5, 0.34, 0.09).translate(-w / 2, fcy, 0.18), 0.3), M.cool); b.add(RB(w - 0.4, fh, 0.08, 0.03), M.liner, -w / 2, fcy, -0.02); b.add(Cyl(0.1, 0.1, 3.4, 18), M.chrome, -w + 0.42, 1.2, 0.72); for (const y of [-0.25, 2.65]) b.add(Cyl(0.07, 0.07, 0.42, 14), M.chrome, -w + 0.42, y, 0.52, PI / 2); for (let i = 0; i < 4; i++) { const y = F.bot + 0.7 + i * 2.1; b.add(RB(w - 1.25, 0.08, 0.36, 0.03), M.white, -w / 2, y, -0.21); b.add(RB(w - 1.25, 0.4, 0.04, 0.015), M.white, -w / 2, y + 0.2, -0.375); for (let j = 0; j < 4; j++) { const h = 0.62 + (j % 2) * 0.22, bx = -w / 2 - 1.2 + j * 0.8; b.add(lathe([[0, 0], [0.13, 0], [0.14, 0.03], [0.14, h], [0.06, h + 0.16], [0.06, h + 0.24], [0, h + 0.24]], 20), [M.tomato, M.lemon, M.blue, M.cream][(i + j) % 4], bx, y + 0.04, -0.205); b.add(Cyl(0.075, 0.075, 0.1, 16), M.white, bx, y + h + 0.32, -0.205); } } b.build(door); }
  // prateleiras rolantes
  const shelves = new THREE.Group(); fridgeG.add(shelves); let rows = [], scroll = 0, scrollT = 0, scrollMax = 0, idle = 9, vel = 0, sway = 0, swayV = 0, seated = true, clickAt = 0;
  const lift = createLift({ F, fx, M, RB, Cyl, low, parent: fridgeG, noise: bT });
  const shelfG = RB(3.32, 0.05, 1.85, 0.02), edgeG = RB(3.34, 0.11, 0.07, 0.03), silM = Std({ color: '#0c1420', roughness: 0.55, metalness: 0.2 });
  const lockGeo = (() => { const b = createBatch(), t = new THREE.Group(); b.add(RB(0.34, 0.28, 0.13, 0.05), M.brass, 0, 0, 0); b.add(new THREE.TorusGeometry(0.105, 0.03, 10, 20, PI), M.steel, 0, 0.14, 0); b.add(Cyl(0.035, 0.035, 0.02, 12), M.black, 0, 0.02, 0.066, PI / 2); b.build(t); return t; })();
  const cold = Std({ color: '#cfe7ee', transparent: true, opacity: 0.3, roughness: 0.08, depthWrite: false }); patchGlass(cold);
  const bbox = new THREE.Box3(), vs = new THREE.Vector3(), vc = new THREE.Vector3();
  function setPantry(ids = [], makePreview, lockedIds = []) {
    for (const r of rows) { for (const h of r.hits) { const i = pickables.indexOf(h); if (i >= 0) pickables.splice(i, 1); h.geometry.dispose(); } shelves.remove(r.g); } rows = [];
    const lock = new Set(lockedIds), list = [...ids, ...lockedIds.filter(i => !ids.includes(i))], n = Math.max(Math.ceil(list.length / F.cols), Math.ceil(fh / F.rowH) + 1);
    for (let r = 0; r < n; r++) {
      const g = new THREE.Group(), hits = [], cells = []; shelves.add(g); const s = mesh(shelfG, cold, g, fx, 0, -1.495); s.renderOrder = 2; const e = mesh(edgeG, M.chrome, g, fx, 0.0, -0.56); e.receiveShadow = false; const wheels = lift.carriage(g);
      for (let c = 0; c < F.cols; c++) {
        const id = list[r * F.cols + c]; if (id === undefined) continue; const x = fx + (c - (F.cols - 1) / 2) * F.dx, locked = lock.has(id); let o = null; try { o = makePreview?.(id); } catch (err) { console.error('preview', id, err); }
        const cell = new THREE.Group(); cells.push(cell); cell.position.set(x, 0.026, -1.4); g.add(cell);
        if (o) { o.position.set(0, 0, 0); o.updateMatrixWorld(true); bbox.makeEmpty(); if (o.userData.height === undefined) bbox.setFromObject(o, true); /* com height, a miniatura já vem normalizada e apoiada em y=0 */ if (!bbox.isEmpty()) { bbox.getSize(vs); bbox.getCenter(vc); const k = Math.min(1.16 / Math.max(vs.x, 0.01), 1.35 / Math.max(vs.y, 0.01), 1.12 / Math.max(vs.z, 0.01), 1.6); o.scale.multiplyScalar(k); o.position.set(-vc.x * k, -bbox.min.y * k, -vc.z * k); } o.traverse(m => { m.castShadow = false; if (locked && m.isMesh) m.material = silM; }); cell.add(o); }
        const bl = blob(cell, 0, 0.0, 0, 1.25, 1.0); bl.material = blobM; if (locked) { const l = lockGeo.clone(); l.scale.setScalar(1.45); l.position.set(0.24, 0.3, 0.62); l.rotation.y = -0.15; cell.add(l); }
        const h = hitbox(g, 'pantry', F.dx, F.rowH - 0.1, 1.7, x, F.rowH / 2 - 0.05, -1.4); h.userData.foodId = id; h.userData.locked = locked; hits.push(h);
      }
      rows.push({ g, hits, cells, wheels });
    }
    scrollMax = Math.max(0, (Math.ceil(list.length / F.cols) - 5) * F.rowH); scrollT = Math.min(scrollT, scrollMax); compileSoon = 2;
  }
  // vapor frio que escorre ao abrir
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 7.5), new THREE.ShaderMaterial({ uniforms: { ...wU, uA: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uA; uniform sampler2D uN; varying vec2 vU; void main(){ vec2 p = vU * vec2(0.55, 0.42); float n = texture2D(uN, p + vec2(0.02 * uT, 0.10 * uT)).r * 0.6 + texture2D(uN, p * 2.3 + vec2(-0.03 * uT, 0.17 * uT)).r * 0.4; float m = smoothstep(0.0, 0.25, vU.x) * smoothstep(1.0, 0.75, vU.x) * smoothstep(0.0, 0.12, vU.y) * smoothstep(1.0, 0.25, vU.y); gl_FragColor = vec4(vec3(0.80, 0.90, 1.0), smoothstep(0.36, 0.78, n) * m * uA);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` })); mist.position.set(fx, -2.4, F.front + 0.75); mist.renderOrder = 9; fridgeG.add(mist);

  // luz de apoio única que "viaja": sob a prateleira, sobre a pia, dentro da geladeira
  const aux = new THREE.PointLight('#ffae62', 9, 9, 1.7); root.add(aux); const warm = new THREE.Color('#ffae62'), cool = new THREE.Color('#d3ecff'), day = new THREE.Color('#ffd7a3');
  const LAMP = [[day, sx, 4.4, WALL + 0.9, 15], [warm, -4.3, 4.6, 1.4, 11], [warm, 0.2, 3.9, WALL + 1.0, 5], [warm, 4.2, 4.6, 1.4, 6.5], [cool, fx, 3.4, 2.6, 24]].map(([c, x, y, z, i]) => ({ c, p: new THREE.Vector3(x, y, z), i }));

  let time = 0, level = 0, levelT = 0, faucet = 0, faucetT = 0, open = 0, openT = 0, openV = 0, compileSoon = 2, coldBurst = 0;
  applyQuality(q0);
  const wp = new THREE.Vector3();

  const kitchen = {
    group: root, objects, pickables, worldBatches: [S, K, R], fridgeDims: F, get rows() { return rows; }, flameLight: flame.light, faucetOut, disposer, prep, lidDome: dome, lidExt(x, z) { let m = 0; for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2, r = lidPan ? lidPan.contour(a) + lidPan.lip : 1.6; m = Math.max(m, r * (Math.sin(a) * x + Math.cos(a) * z)); } return m; },
    setFlame(v) { levelT = Math.min(1, Math.max(0, v || 0)); },
    setAlarm(v) { alarm = v || 0; },                             // fogo: um anel pisca embaixo do extintor
    setPantry, setTicket,
    scrollPantry(dy) { scrollT = Math.min(scrollMax + 0.6, Math.max(-0.6, scrollT + dy)); idle = 0; },
    get pantryScroll() { return { value: scroll, max: scrollMax }; }, get liftSpeed() { return fridgeG.visible ? Math.abs(vel) : 0; },
    setFridgeOpen(b) { if (b && !openT) coldBurst = 1; openT = b ? 1 : 0; },
    setFaucet(on) { faucetT = on ? 1 : 0; },
    update(dt) {
      time += dt; const q = ctx.settings?.quality; if (q && q !== curQ) { applyQuality(q); compileSoon = 2; }
      const vb = ctx.camera.userData.viewBlend ?? 0, ab = Math.abs(vb);
      // só desenha a área vizinha quando a câmera começa a virar
      const warmup = compileSoon > 0; sinkG.visible = vb < -0.004 || warmup; fridgeG.visible = vb > 0.004 || warmup;
      if (warmup && --compileSoon === 0) { scene.userData.compile?.(); sinkG.visible = vb < -0.004; fridgeG.visible = vb > 0.004; }
      const gh = 1 - smooth(0.0, 0.3, ab); for (const o of guards) { o.m.visible = gh > 0.01; o.m.position.y = -5.3 * (1 - gh); o.r.position.y = 5.25 * gh - 0.05; }   // recolhida, a régua de inox fecha a fresta entre as bancadas
      const wide = ctx.camera.aspect > 0.75; leftG.visible = warmup || wide || vb < 0.35; rightG.visible = warmup || wide || vb > -0.35; prep.update(dt);
      // fogo
      level += (levelT - level) * Math.min(1, dt * 7); if (levelT === 0 && level < 0.01) level = 0; objects.knob.rotation.y = PI * 0.75 - level * PI * 1.5; flame.update(time, level, ctx.activePan); ctx.camera.userData.heat = level;
      // luz de apoio
      { const u = Math.min(3.999, Math.max(0, (vb + 1) * 2)), i = u | 0, k = smooth(0.15, 0.85, u - i), A = LAMP[i], B = LAMP[i + 1]; aux.color.lerpColors(A.c, B.c, k); aux.position.lerpVectors(A.p, B.p, k); aux.intensity = A.i * (i === 4 ? open : 1) * (1 - k) + B.i * (i === 3 ? open : 1) * k; }
      // tampa: em repouso, menor e encostada na parede; em uso, deitada em tamanho real
      const lid = objects.lid, ld = lid.position.distanceTo(lid.userData.home), t = smooth(0.15, 1.7, ld), sc2 = 0.6 + 0.4 * t, an = 1.13 * (1 - t); if (ctx.activePan && ctx.activePan !== lidPan) shapeLid(ctx.activePan); lidPivot.scale.setScalar(sc2); lidPivot.rotation.x = an; lidPivot.position.set(0, Math.sin(an) * lidExt * sc2, -0.5 * (1 - t));
      for (const [o, b, s, dz = 0] of follow) { const h = o.position.y - o.userData.home.y, f = Math.max(0, 1 - Math.abs(h) / 1.6); b.position.x = o.position.x; b.position.z = o.position.z + dz; b.scale.setScalar(s * (1 + Math.max(0, h) * 0.4)); b.visible = f > 0.05 && Math.hypot(o.position.x - o.userData.home.x, o.position.z - o.userData.home.z) < 1.3; }
      { const on = alarm > 0.05 && objects.ext.position.distanceTo(objects.ext.userData.home) < 0.3, k = 0.5 + 0.5 * Math.sin(time * 9); alarmRing.visible = on; if (on) { alarmM.opacity = 0.35 + 0.6 * k; alarmRing.scale.setScalar(0.94 + 0.16 * k); } }
      // comanda balança
      ticketSwing *= Math.exp(-dt * 1.7); ticketPivot.rotation.x = -0.1 + Math.sin(time * 9) * 0.28 * ticketSwing + Math.sin(time * 1.1) * 0.012; ticketPivot.rotation.z = Math.sin(time * 6.1) * 0.05 * ticketSwing;
      wU.uT.value = time % 500;
      if (sinkG.visible) {
        disposer.update(dt, faucet);
        faucet += (faucetT - faucet) * Math.min(1, dt * 6); if (!faucetT && faucet < 0.01) faucet = 0; wU.uK.value = faucet; stream.visible = film.visible = faucet > 0.02; lever.rotation.x = -faucet * 0.7; lever.rotation.z = faucet * 0.15;
        let hy = SINK.y - 0.2; const p = ctx.activePan; if (p) { wp.copy(faucetOut); p.group.updateWorldMatrix(true, false); p.group.worldToLocal(wp); if (p.contains(wp.x, wp.z) && wp.y > 0) { wp.y = p.floorAt(wp.x, wp.z) + 0.02; p.group.localToWorld(wp); hy = wp.y; } } wU.uLen.value = Math.max(0.05, faucetOut.y - hy) * Math.min(1, faucet * 1.6);
      } else if (!faucetT) faucet = 0;
      if (fridgeG.visible) {
        openV += ((openT - open) * 26 - openV * 8.2) * dt; open = Math.min(1.04, Math.max(0, open + openV * dt)); door.rotation.y = open * 1.95; ledM.color.setRGB(4.8, 5.4, 6).multiplyScalar(smooth(0.02, 0.2, open) * 0.95 + 0.02);
        // elevador: motor puxa a corrente (massa + mola), encaixa na trava de cada andar com um tranco
        idle += dt; const drag = idle < 0.22;
        if (!drag) scrollT = Math.min(scrollMax, Math.max(0, Math.round(scrollT / F.rowH) * F.rowH));
        const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, v0 = vel;
        for (let i = 0; i < n; i++) { const err = scrollT - scroll; vel += ((drag ? 190 : 85) * err - (drag ? 24 : 11.5) * vel) * h; vel = Math.min(13, Math.max(-13, vel)); scroll += vel * h; }
        if (Math.abs(vel) > 0.35) seated = false;
        if (!drag && !seated && Math.abs(scrollT - scroll) < 0.035 && Math.abs(vel) < 0.9) { seated = true; swayV += 1.5 * Math.sign(vel || 1); vel *= 0.35; ctx.events?.emit('fridge:clunk', { power: 1 }); }
        if (seated && Math.abs(scrollT - scroll) < 0.0008 && Math.abs(vel) < 0.004) { scroll = scrollT; vel = 0; }
        const step = Math.floor(scroll / 0.46); if (step !== clickAt) { clickAt = step; if (Math.abs(vel) > 0.2) ctx.events?.emit('fridge:click', { speed: Math.abs(vel) }); }
        swayV += (-sway * 900 - swayV * 16 - (vel - v0) / Math.max(dt, 0.004) * 0.05) * dt; sway = Math.min(0.03, Math.max(-0.03, sway + swayV * dt));
        lift.update(scroll);
        for (let r = 0; r < rows.length; r++) { const y = F.top - 1.62 - F.rowH * r + scroll, o = rows[r]; o.g.position.y = y + sway * 0.6; o.g.visible = y < F.top + 0.75 && y > F.bot - 2.6; if (!o.g.visible) continue;
          for (const c of o.cells) c.rotation.x = sway * 0.9; for (const w of o.wheels) w.rotation.z = -w.userData.side * scroll / 0.06;
          const on = open > 0.35 && y > F.bot - 0.5 && y < F.top - 0.5; for (const h of o.hits) on ? h.layers.enable(0) : h.layers.disable(0); }
        coldBurst *= Math.exp(-dt * 0.55); mist.material.uniforms.uA.value = open * (0.13 + coldBurst * 0.6);
      } else if (!openT) { open = 0; openV = 0; }
    }
  };
  return kitchen;
}
