// Tigela da geladeira: junta vários itens pequenos (de um ou mais tipos) e despeja tudo de uma vez.
// Segurar um item pequeno enche; com algo dentro, cada toque soma mais um. Tocar na tigela despeja; segurar a tigela devolve um a um.
import * as THREE from 'three';
import { FRIDGE } from '../core/config.js';
import { SMALL, PORTION } from '../data/foods.js';
const HOME = new THREE.Vector3(FRIDGE.x, -4.42, 1.3), R = 0.66, H = 0.42, UNIT = 0.46;
const ease = t => t * t * (3 - 2 * t);
export function createBowl(app) {
  const { scene, camera } = app.ctx, root = new THREE.Group(), body = new THREE.Group(), list = [], gone = [], v = new THREE.Vector3();
  root.position.copy(HOME); root.add(body); scene.add(root); root.visible = false;
  const std = o => new THREE.MeshStandardMaterial(o), mesh = (g, m, p, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
  const prof = [[0, 0.03], [0.26, 0.03], [0.27, 0], [0.31, 0], [0.32, 0.04], [0.52, 0.17], [0.62, 0.32], [R, H], [R + 0.025, H + 0.012], [R + 0.01, H + 0.03], [R - 0.02, H + 0.015], [0.585, 0.32], [0.48, 0.19], [0.3, 0.075], [0, 0.065]].map(p => new THREE.Vector2(p[0], p[1]));
  mesh(new THREE.LatheGeometry(prof, 56), std({ color: 0xf1ead9, roughness: 0.2 }), body);
  const rim = mesh(new THREE.TorusGeometry(R + 0.012, 0.02, 8, 56), std({ color: 0x234a7d, roughness: 0.25 }), body, 0, H + 0.018); rim.rotation.x = Math.PI / 2;
  // aro cromado preso ao painel de baixo: a tigela descansa nele
  const chrome = std({ color: 0xd5dadd, metalness: 1, roughness: 0.18 }), ring = mesh(new THREE.TorusGeometry(0.6, 0.028, 10, 48), chrome, root, 0, 0.255); ring.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { const a = mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.75, 10), chrome, root, s * 0.36, 0.255, -0.82); a.rotation.x = Math.PI / 2; }
  // contador pintado na frente
  const cv = document.createElement('canvas'); cv.width = 192; cv.height = 128; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const tag = mesh(new THREE.PlaneGeometry(0.6, 0.4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthTest: false }), body, 0, 0.3, R - 0.02); tag.renderOrder = 20;
  const hit = mesh(new THREE.BoxGeometry(1.7, 1.25, 1.4), new THREE.MeshBasicMaterial(), root, 0, 0.45, 0); hit.visible = false; hit.userData.interact = 'bowl'; app.kitchen.pickables.push(hit);
  let bump = 0, tip = 0;
  const label = () => { const c = cv.getContext('2d'), n = list.length; c.clearRect(0, 0, 192, 128); c.fillStyle = n ? '#234a7d' : '#234a7d99'; c.beginPath(); c.roundRect(n ? 22 : 54, 18, n ? 148 : 84, 92, 46); c.fill(); c.fillStyle = n ? '#ffd45c' : '#fff'; c.font = '900 70px "Arial Rounded MT Bold", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n ? '×' + n : '+', 96, 67); tex.needsUpdate = true; };
  // lugar de cada um no monte: rodadas de seis, cada camada um pouco mais alta
  const seat = i => { const k = i % 6, l = i / 6 | 0, r = l ? 0.2 : k ? 0.31 : 0, a = k * 1.2566 + l * 0.6; return v.set(Math.cos(a) * r, 0.1 + (k ? 0.08 : 0) + l * 0.24, Math.sin(a) * r); };
  const drop = e => { root.remove(e.mini); e.mini.userData.dispose?.(); };
  const B = {
    get count() { return list.length; }, list, small: id => SMALL.has(id), pos: HOME,
    countOf: id => list.reduce((n, e) => n + (e.id === id), 0),
    add(id, from) {
      const spots = app.canTake(id, list); if (!spots) return false;
      const mini = app.food.createPreview(id); mini.scale.setScalar(UNIT / Math.max(0.5, mini.userData.height || 0.5, PORTION[id] ? 0.9 : 0)); root.add(mini);
      const e = { id, spots, sig: app.panSig(), mini, t: 0, from: from.clone().sub(HOME), yaw: list.length * 2.1, back: false }; mini.position.copy(e.from); list.push(e); label();
      app.play('pickup', { gain: 0.5, rate: 1 + Math.min(12, list.length) * 0.05 }); app.buzz(8); app.ui.float('×' + B.countOf(id), v.copy(from).setY(from.y + 0.3).clone(), 'gold'); app.tutorial.learn('bowl'); return true;
    },
    undo() { const e = list.pop(); if (!e) return false; e.back = true; e.t = 0; e.at = e.mini.position.clone(); gone.push(e); label(); bump = 0.4; app.play('pickup', { gain: 0.4, rate: 0.8 }); return true; },
    pour() {
      if (!list.length) return false; const sent = app.takeAll(list, HOME); if (!sent) return false;
      for (const e of sent) { list.splice(list.indexOf(e), 1); drop(e); } tip = 1; label(); app.tutorial.learn('bowlgo'); return true;
    },
    clear() { for (const e of list.concat(gone)) drop(e); list.length = gone.length = 0; label(); },
    // um item pequeno à vista, para a dica apontar
    sample() { for (const h of app.kitchen.pickables) { const u = h.userData; if (u.interact !== 'pantry' || u.locked || !SMALL.has(u.foodId)) continue; h.getWorldPosition(v); if (v.y > -2.6 && v.y < 4.6) return [v.x, v.y - 0.3, v.z + 0.6]; } return null; },
    update(dt) {
      root.visible = (camera.userData.viewBlend ?? 0) > 0.004; if (!root.visible && !list.some(e => e.t < 1) && !gone.length) return;
      list.forEach((e, i) => { if (e.t < 1) { const was = e.t; e.t = Math.min(1, e.t + dt / 0.36); if (was < 1 && e.t >= 1) bump = 1; } const u = ease(e.t), s = seat(i); e.mini.position.lerpVectors(e.from, s, u); e.mini.position.y += Math.sin(Math.PI * u) * 0.35; e.mini.position.z += Math.sin(Math.PI * u) * 0.7; e.mini.rotation.set(0.12 * Math.sin(i * 3), e.yaw * u, 0.12 * Math.cos(i * 5)); });
      for (let i = gone.length - 1; i >= 0; i--) { const e = gone[i]; e.t += dt / 0.32; if (e.t >= 1) { drop(e); gone.splice(i, 1); continue; } const u = ease(e.t); e.mini.position.lerpVectors(e.at, e.from, u); e.mini.position.z += Math.sin(Math.PI * u) * 0.7; }
      bump *= Math.exp(-9 * dt); tip *= Math.exp(-3.2 * dt); body.scale.set(1 + bump * 0.05, 1 - bump * 0.08, 1 + bump * 0.05); body.rotation.z = tip * 1.1; body.position.y = Math.sin(Math.min(1, tip) * Math.PI) * 0.4 + tip * 0.35;
    }
  };
  label(); return B;
}
