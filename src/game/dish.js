import * as THREE from 'three';
import { DISH as D, counterOf } from '../core/config.js';
import { t } from '../ui/i18n.js';
// Montagem do prato: o que estiver na louça quando a sineta toca vai para a mesa, coberto pela cloche.
export function createDish(app) {
  const v = new THREE.Vector3(), onPlate = i => !i.held && !app.meta(i).flying && !app.meta(i).plated && counterOf(i.body.p.x, i.body.p.z) === 'plate' && Math.hypot(i.body.p.x - D.x, i.body.p.z - D.z) < D.r + 0.1;
  const reach = i => { let r = 0, y = 0; const b = i.body; for (let k = 0; k < b.n; k++) { const s = b.loc[k * 4 + 3] * b.scale; r = Math.max(r, Math.hypot(b.p.x + b.wr[k * 3] - D.x, b.p.z + b.wr[k * 3 + 2] - D.z) + s); y = Math.max(y, b.p.y + b.wr[k * 3 + 1] + s); } return [r, y]; };
  const say = (k, cls = 'bad', o) => app.ui.float(t(k, o), v.set(D.x, 0.9, D.z), cls);
  function serve() {
    const prep = app.kitchen.prep; if (prep.covering) return; prep.press(); app.play('bell'); app.buzz(10);
    const list = app.food.items.filter(onPlate); if (!list.length) { say('d_empty', ''); return; }
    let tall = 0; for (const i of list) { const [r, y] = reach(i); if (r > D.r + 0.09) { say('d_out'); return; } tall = Math.max(tall, y - D.y); }
    // grupos: pedaços do mesmo ingrediente contam como um só
    const G = new Map(); for (const i of list) { const k = i.rootInfo || app.meta(i).portion || i; let g = G.get(k); if (!g) G.set(k, g = { item: i, list: [], part: 0, q: 0, d: 0 }); g.list.push(i); const w = i.frac ?? (app.meta(i).portion ? 1 / app.meta(i).portion.n : 1); g.part += w; g.q += w * Math.max(0, Math.min(1, i.quality())); g.d += w * i.doneness(); }
    const groups = [...G.values()]; for (const g of groups) { g.q /= g.part; g.d /= g.part; g.burnt = g.list.filter(i => i.state === 'burnt').length * 2 > g.list.length; }
    // capricho: composição centrada, dentro do fundo do prato, sem montes
    let cx = 0, cz = 0, W = 0, rim = 0; for (const i of list) { const w = i.body.mass; cx += (i.body.p.x - D.x) * w; cz += (i.body.p.z - D.z) * w; W += w; if (reach(i)[0] > 1.0) rim++; }
    let pile = 0; for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) { const p = list[a].body.p, q = list[b].body.p; if (Math.hypot(p.x - q.x, p.z - q.z) < 0.5 * Math.min(list[a].body.rad, list[b].body.rad)) pile++; }
    const neat = Math.max(0, 1 - Math.hypot(cx, cz) / W / 0.75) * 0.6 + (1 - rim / list.length) * 0.25 + Math.max(0, 1 - pile / list.length) * 0.15, ids = [...new Set(groups.map(g => g.item.def.id))], waste = list.filter(i => i.waste).length, share = groups.reduce((s, g) => s + g.part, 0), q = groups.reduce((s, g) => s + g.q * g.part, 0) / share;
    const value = 0.52 * q + 0.2 * Math.min(1, (ids.length - 1) / 2) + 0.28 * neat - 0.12 * Math.min(3, waste), stars = q < 0.3 ? 0 : value >= 0.78 ? 3 : value >= 0.58 ? 2 : value >= 0.36 ? 1 : 0;
    for (const i of list) app.meta(i).plated = true; app.play('whoosh', { gain: 0.4 });
    prep.cover(tall / 0.86, () => { app.play('clink', { gain: 1.2, rate: 0.7 }); app.rules.dish({ groups, ids, neat, waste, stars, q }, v.set(D.x, 1.5, D.z).clone()); for (const i of list) app.food.remove(i); });
    app.tutorial.learn('bell');
  }
  return { serve, any: () => app.food.items.some(onPlate) };
}
