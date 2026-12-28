import { FOODS } from '../data/foods.js';
import { PANS } from '../data/pans.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { t, nm } from '../ui/i18n.js';
// Pontuação, combo, conquistas e a reação do jogo a cada evento das comidas e da química.
const VEG = new Set(['corn', 'carrot', 'broccoli', 'pepper', 'onion', 'pumpkin']);
const COMBO_TIME = 32, HIGH = 3, LIVES = 3;
export function createRules(app) {
  const { events, save } = app, S = save.data.stats;
  let comboLeft = 0, lastBoom = -9, lastFire = -9, wasSmoking = -9;
  const r = {
    score: 0, combo: 0, lives: LIVES, running: false, clock: 0, tally: null,
    start() { r.score = 0; r.combo = 0; r.lives = LIVES; comboLeft = 0; r.running = true; r.tally = { orders: 0, served: 0, combo: 0, best: S.bestScore, unlocked: [] }; app.ui.score(0); app.ui.combo(0, 0); app.ui.lives(save.data.mode === 'shift' ? r.lives : 0); app.orders.reset(); },
    add(points, pos, label, cls) {
      const p = Math.round(points); if (!p && !label) return;
      r.score = Math.max(0, r.score + p); app.ui.score(r.score);
      app.ui.float((label ? label + ' ' : '') + (p ? (p > 0 ? '+' : '') + p : ''), pos, cls || (p < 0 ? 'bad' : ''));
      if (r.score > S.bestScore) { S.bestScore = r.score; check('bestScore'); }
    },
    mult: () => 1 + Math.max(0, r.combo - 1) * 0.25,
    comboUp() {
      r.combo++; comboLeft = COMBO_TIME; r.tally.combo = Math.max(r.tally.combo, r.combo);
      if (r.combo > S.bestCombo) { S.bestCombo = r.combo; check('bestCombo'); }
      app.ui.combo(r.combo, 1); if (r.combo > 1) app.play('combo', { rate: Math.min(2, 0.9 + r.combo * 0.08) });
    },
    comboBreak(pos) { if (r.combo > 1) app.ui.float(t('combo_lost'), pos || app.panPos(1), 'bad'); r.combo = 0; comboLeft = 0; app.ui.combo(0, 0); },
    serve(item, group = [item]) {
      const m = app.meta(item), def = item.def, pos = app.at(item), avg = f => group.reduce((s, i) => s + f(i), 0) / group.length, d = avg(i => i.doneness()), part = m.portion?.cut ? group.reduce((s, i) => s + (i.frac || 0), 0) : m.portion ? group.length / m.portion.n : 1;
      let q = avg(i => Math.max(0, Math.min(1, i.quality()))); const charred = group.filter(i => i.state === 'burnt').length * 2 > group.length;
      const dirt = app.wash.dirtiness(), soapy = dirt.soap > 0.12, dirty = dirt.burnt > 0.22;
      if (charred || d > 1.7) { r.add(-30, pos, t('charcoal'), 'bad'); r.comboBreak(pos); app.play('fail'); return 'burnt'; }
      if (d < 0.6) { r.add(-20, pos, t('raw'), 'bad'); r.comboBreak(pos); app.play('fail'); return 'raw'; }
      if (soapy) { q *= 0.5; app.ui.float(t('soapy'), pos, 'bad', 0.5); } else if (dirty) { q *= 0.75; app.ui.float(t('dirty'), pos, 'bad', 0.5); }
      const good = q >= 0.55, perfect = q >= 0.82;
      if (good) {
        r.comboUp(); r.tally.served++;
        S.served++; if (def.id === 'cricket') { S.crickets++; check('crickets'); } if (def.id === 'cockroach') { S.roaches++; check('roaches'); } if (VEG.has(def.id)) S.veg++;
        check('served'); check('veg'); fried(item);
      }
      const extra = 1 + Math.min(4, m.flips) * 0.1 + (m.flambe ? 0.5 : 0);
      for (const i of group) if (i !== item) app.meta(i).counted = true;
      r.add(def.points * part * q * extra * r.mult(), pos, m.flambe ? t('flambe') : perfect ? t('perfect') : good ? t('done') : d > 1.2 ? t('over') : t('nearly'), perfect ? 'gold' : good ? 'good' : '');
      app.particles.emit(perfect ? 'confetti' : 'sparkle', pos, { count: perfect ? 50 : 16 });
      app.play(perfect ? 'perfect' : good ? 'serve' : 'fail'); app.buzz(perfect ? [15, 40, 25] : 15);
      if (!good) r.comboBreak(pos);
      app.orders.event('serve', { id: def.id, q, flips: m.flips, flambe: m.flambe });
      save.touch(); return good ? 'good' : 'meh';
    },
    // prato montado: { groups: [{ item, list, part, q, burnt }], ids, neat, waste, stars }
    dish(d, pos) {
      const dirt = app.wash.dirtiness(), taste = dirt.soap > 0.12 ? 0.5 : dirt.burnt > 0.22 ? 0.75 : 1; let sum = 0, good = 0, bad = 0; const n = d.ids.length;
      for (const g of d.groups) {
        const def = g.item.def; if (g.burnt || g.q < 0.3) { bad++; sum -= 20; continue; } sum += def.points * Math.min(1, g.part) * g.q * taste;
        if (g.q * taste < 0.55) continue; good++; S.served++; r.tally.served++; if (VEG.has(def.id)) S.veg++; if (def.id === 'cricket') S.crickets++; if (def.id === 'cockroach') S.roaches++;
        for (const i of g.list) if (i !== g.item) app.meta(i).counted = true; fried(g.item); if (g.part > 0.2) app.orders.event('serve', { id: def.id, q: g.q * taste, flips: Math.max(...g.list.map(i => app.meta(i).flips)), flambe: g.list.some(i => app.meta(i).flambe) });
      }
      for (const k of ['served', 'veg', 'crickets', 'roaches']) check(k); if (good) r.comboUp(); if (bad) r.comboBreak(pos);
      if (d.stars >= 2) { S.dishes++; check('dishes'); }
      if (d.waste) app.ui.float(t('d_waste'), pos, 'bad'); if (n > 1) app.ui.float(t('d_kinds', { n }), pos, 'good');
      r.add(sum * (1 + 0.25 * Math.min(4, n - 1)) * (0.7 + 0.6 * d.neat) * (sum > 0 ? r.mult() : 1) - 15 * d.waste, pos, '★'.repeat(d.stars) + '☆'.repeat(3 - d.stars) + ' ' + t('d_' + d.stars), d.stars === 3 ? 'gold' : d.stars ? 'good' : 'bad');
      app.particles.emit(d.stars > 1 ? 'confetti' : 'sparkle', pos, { count: 16 + d.stars * 14 }); app.play(d.stars === 3 ? 'perfect' : d.stars ? 'serve' : 'fail'); app.buzz(d.stars > 1 ? [15, 40, 25] : 15);
      app.orders.event('dish', { ids: d.groups.filter(g => g.q * taste >= 0.55).map(g => g.item.def.id).filter((x, i, a) => a.indexOf(x) === i), stars: d.stars }); save.touch();
    },
    cut(root) { S.cuts++; check('cuts'); app.orders.event('cut', { id: root.id, n: root.n }); save.touch(); },
    orderDone(ok, o) {
      if (ok) {
        r.tally.orders++; const fast = Math.round(80 * o.left / o.time);
        r.add((o.bonus + fast) * r.mult(), app.panPos(1.6), t('order_ok'), 'gold'); app.play('order');
      } else {
        r.lives--; app.ui.lives(r.lives); app.ui.float(t('order_fail'), app.panPos(1.6), 'bad'); r.comboBreak(); app.play('fail');
        if (r.lives <= 0) { r.running = false; save.touch(); setTimeout(() => app.endShift({ score: r.score, ...r.tally }), 900); }
      }
    },
    checkAll() { for (const a of ACHIEVEMENTS) test(a, true); save.touch(); },
    update(dt) {
      r.clock += dt;
      if (r.combo && r.running) {
        comboLeft -= dt; app.ui.comboTime(comboLeft / COMBO_TIME);
        if (comboLeft <= 0) r.comboBreak();
      }
      const c = app.chem;
      if (c.fire > 0.15) for (const it of app.food.items) { const m = app.meta(it); if (it.inPan && !m.flambe && (m.fireT = (m.fireT || 0) + dt) > 0.6) m.flambe = true; }
      for (const it of app.food.items) {                      // aviso de virar só para quem ainda está aprendendo
        const m = app.meta(it);
        if (!m.told && !m.portion && S.served < 4 && it.inPan && it.faces.length > 1) { let hi = 0, lo = 9; for (const f of it.faces) { if (f > hi) hi = f; if (f < lo) lo = f; } if (hi > 0.9 && lo < 0.5) { m.told = true; app.ui.float(t('flip_now'), app.at(it), 'gold'); app.play('ding', { gain: 0.5 }); } }
      }
    }
  };
  function fried(item) {
    const m = app.meta(item), id = item.def.id; if (m.counted) return; m.counted = true;
    save.data.fried[id] = (save.data.fried[id] || 0) + 1; S.distinct = Object.keys(save.data.fried).length; check('distinct');
    if (item.def.kind === 'junk') { S.junk++; check('junk'); }
    save.touch();
  }
  function test(a, quiet) {
    if (save.data.ach.includes(a.id) || S[a.stat] < a.goal) return;
    save.data.ach.push(a.id); save.touch();
    const got = [...FOODS.filter(f => f.unlock === a.id), ...PANS.filter(p => p.unlock === a.id)];
    if (r.tally) r.tally.unlocked.push(...got);
    if (quiet) return;
    app.ui.toast({ kicker: t('achieved'), title: nm(a), text: got.length ? t('unlocked') + ': ' + got.map(nm).join(', ') : '' });
    app.play('achievement'); app.particles.emit('confetti', app.panPos(1.5), { count: 60 });
    if (got.some(g => 'cook' in g)) app.refreshPantry();
    events.emit('achievement', { id: a.id });
  }
  const check = stat => { for (const a of ACHIEVEMENTS) if (a.stat === stat) test(a); };

  const jumpy = i => (i.def.special === 'hop' || i.def.special === 'scuttle') && !i.air?.tossed;
  events.on('food:flip', ({ item, turns = 0.5, height = 0 }) => {
    if (jumpy(item)) { app.meta(item).flips++; return; }        // bicho que pula sozinho cozinha dos dois lados, mas não dá ponto
    const n = Math.max(1, Math.round(turns * 2)),   // turns vem em voltas completas; meia volta = uma virada
      m = app.meta(item); m.flips++; if (m.portion) { if (r.clock - m.portion.flipT < 1.2) return; m.portion.flipT = r.clock; } S.flips++; check('flips'); save.touch();
    r.add((12 * n + 10 * Math.min(4, height)) * r.mult(), app.at(item), n === 1 ? t('flip') : n === 2 ? t('dflip') : t('tflip', { n }), n > 1 ? 'gold' : 'good');
    if (m.flips <= 2 || n > 1) r.comboUp(); else if (r.combo) comboLeft = COMBO_TIME;
    app.buzz(12);
  });
  events.on('food:catch', ({ item, height = 0 }) => {
    if (height < HIGH || jumpy(item)) return; const po = app.meta(item).portion; if (po) { if (r.clock - (po.highT ?? -9) < 1.5) return; po.highT = r.clock; }
    S.highToss++; check('highToss'); r.add(30 * r.mult(), app.at(item, 0.6), t('high'), 'gold'); app.orders.event('high');
  });
  // numa porção, só o primeiro aviso conta
  const once = (item, k) => { const p = app.meta(item).portion; if (!p) return true; if (p[k]) return false; return p[k] = true; };
  events.on('food:done', ({ item }) => { if (!once(item, 'done')) return; app.ui.float(t('done'), app.at(item), 'good'); if (item.def.kind === 'junk') fried(item); if (item.def.special === 'melt') app.orders.event('melt', { id: item.def.id }); });
  events.on('food:burnt', ({ item }) => { if (!once(item, 'burnt')) return; app.ui.float(t('burnt'), app.at(item), 'bad'); app.buzz(30); });
  events.on('food:special', ({ item, type }) => { if (type === 'melt' && item) { const m = app.meta(item); if (!m.melt) { m.melt = true; fried(item); app.orders.event('melt', { id: item.def.id }); } } });
  events.on('food:fell', ({ item }) => {
    const m = app.meta(item); if (m.fell || m.plated) return; m.fell = true;
    if (m.trash) { app.ui.float(t('trash'), app.at(item)); return; }
    if (m.portion?.cut) { app.ui.float(t(item.waste ? 'trash' : 'dropped'), app.at(item), item.waste ? '' : 'bad'); if (!item.waste && item.frac > 0.3) r.comboBreak(); return; }
    if (m.portion && ++m.portion.fell < m.portion.n) { if (r.clock - (m.portion.fledT ?? -9) > 1.5) { m.portion.fledT = r.clock; app.ui.float(t('fled'), app.at(item)); } return; }   // um fugiu, o resto da porção segue
    app.ui.float(t('dropped'), app.at(item), 'bad'); r.comboBreak();
  });
  events.on('chem:flare', ({ power = 1, pos }) => {
    app.shake(0.4 + power); app.buzz([40, 30, 60]);
    if (r.clock - lastBoom > 4) { lastBoom = r.clock; r.add(25, pos || app.panPos(1.4), t('boom'), 'gold'); app.slow(0.45, 0.5); }
  });
  events.on('chem:splatter', ({ power = 0 }) => { if (power > 0.15) app.orders.event('splash'); });
  events.on('chem:fire', () => { if (r.clock - lastFire > 6) { lastFire = r.clock; app.ui.float(t('fire'), app.panPos(1.8), 'bad'); } });
  events.on('chem:smoking', () => { if (r.clock - wasSmoking > 14) { wasSmoking = r.clock; app.ui.float(t('smoking'), app.panPos(1.2)); } });
  events.on('chem:fireOut', ({ bySmother, ext }) => {
    if (!bySmother && !ext && app.state.flame > 0.05) return;         // só conta se o jogador apagou
    S.firesOut++; check('firesOut'); r.add(40 * r.mult(), app.panPos(1.4), t('fireout'), 'good');
    if (bySmother) app.orders.event('fireout'); save.touch();
  });
  events.on('sink:clear', ({ power, pos }) => { if (power < 0.4) return; S.grinds++; check('grinds'); r.add(60 * power * r.mult(), pos, t('drain_ok'), 'gold'); app.particles.emit('sparkle', pos, { count: 14 }); save.touch(); });
  events.on('wash:spotless', () => {
    S.washes++; check('washes'); r.add(120 * r.mult(), app.panPos(0.8), t('spotless'), 'gold'); if (r.running) r.comboUp();
    app.particles.emit('sparkle', app.panPos(0.2), { count: 40 }); app.buzz([10, 30, 10, 30, 30]); app.orders.event('wash'); save.touch();
  });
  return r;
}
