// Ambiente HDR da cozinha feito em código -> PMREM (reflexos e luz indireta).
import * as THREE from 'three';
import { outsideTex } from './textures.js';

export function createEnvironment(renderer) {
  const s = new THREE.Scene(), geos = [], mats = [];
  const M = (c, k = 1, o = {}) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), ...o }); mats.push(m); return m; };
  const B = (w, h, d, x, y, z, m) => { const g = new THREE.BoxGeometry(w, h, d); geos.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); s.add(o); return o; };
  // sala
  B(44, 0.5, 40, 0, -8, 6, M('#2a1a10', 0.5));                     // chão
  B(44, 0.5, 40, 0, 17, 6, M('#cdb08a', 0.62));                    // teto
  for (let i = 0; i < 5; i++) B(1.1, 1.0, 40, -16 + i * 8, 16.2, 6, M('#4a2c17', 0.5)); // vigas
  B(44, 26, 0.5, 0, 4, -4.2, M('#1d4c4c', 0.42));                  // azulejo
  B(44, 26, 0.5, 0, 4, 25, M('#6d5236', 0.42));                    // parede atrás do jogador
  B(0.5, 26, 40, -21, 4, 6, M('#8d7354', 0.55)); B(0.5, 26, 40, 21, 4, 6, M('#6b5640', 0.4));
  B(44, 0.4, 9, 0, -0.9, 0.5, M('#b9ab95', 0.42));                 // bancada
  // janelas (com caixilho)
  const out = outsideTex();
  const win = (x, y, z, w, h, ry, k) => {
    const g = new THREE.PlaneGeometry(w, h); geos.push(g);
    const m = M('#ffffff', k, { map: out }), p = new THREE.Mesh(g, m); p.position.set(x, y, z); p.rotation.y = ry; s.add(p);
    const f = M('#2b2018', 0.6), c = Math.cos(ry), sn = Math.sin(ry);
    for (const t of [-0.5, 0, 0.5]) { const b = B(0.22, h, 0.2, x + t * w * c + sn * 0.1, y, z - t * w * sn + c * 0.1, f); b.rotation.y = ry; }
    for (const t of [-0.5, 0, 0.5]) { const b = B(w, 0.22, 0.2, x + sn * 0.1, y + t * h, z + c * 0.1, f); b.rotation.y = ry; }
  };
  win(-6, 5.6, -3.8, 5.6, 7, 0, 7); win(8, 5.4, -3.8, 5, 6, 0, 5); win(-20.6, 7, 7, 9, 9, Math.PI / 2, 5.5);
  // luminárias quentes
  const lampG = new THREE.SphereGeometry(0.85, 16, 12); geos.push(lampG);
  for (const [x, y, z, k] of [[-3.2, 11.5, 5, 46], [3.4, 11.5, 5, 46], [9, 11.5, 4, 34]]) { const l = new THREE.Mesh(lampG, M('#ffbe78', k)); l.position.set(x, y, z); s.add(l); }
  B(13, 0.16, 0.3, 0, 5.0, -3.2, M('#ffb266', 14));                // fita sob a prateleira
  B(9, 0.2, 2.4, 2, 15.9, 13, M('#ffe2bd', 5));                    // painel suave do teto
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.012, 0.1, 100, { size: 256, position: new THREE.Vector3(0, 1.4, 0.6) });
  pm.dispose(); geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose());
  return rt.texture;
}
