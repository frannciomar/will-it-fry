import { FOODS } from '../data/foods.js';
import { NOCUT } from '../food/flesh.js';
import { t, nm, STR, getLang } from '../ui/i18n.js';
// Comandas: sorteia pedidos possíveis com o que o jogador já tem e confere o progresso por eventos.
const MELT = new Set(['ice', 'icecream']);
const pick = a => a[Math.random() * a.length | 0];
export function createOrders(app) {
  let cur = null, n = 0, lastKey = '', gap = 1.5, shown = -1;
  const known = () => FOODS.filter(f => app.isUnlocked(f));
  function make() {
    const lv = n, foods = known(), solid = foods.filter(f => !MELT.has(f.id)), easy = solid.filter(f => f.cook <= 10);
    const never = solid.filter(f => !app.save.data.fried[f.id]);
    const f = never.length && Math.random() < 0.5 ? pick(never) : pick(lv < 2 ? easy : solid);
    const d = app.wash.dirtiness(), bag = [['serve', 4]];
    if (lv >= 1) bag.push(['flips', 3], ['high', 1]);
    if (lv >= 2) bag.push(['two', 2], ['multi', 3], ['melt', 1.2]);
    if (lv >= 3) bag.push(['perfect', 3], ['splash', 1.3], ['fireout', 1]);
    if (lv >= 4) bag.push(['flambe', 1.5]);
    if (d.burnt > 0.07 && lv >= 1) bag.push(['wash', 6]);
    if (app.save.data.learned.cut && lv >= 1) bag.push(['cut', 2.4]);
    if (app.save.data.learned.bell && lv >= 1) bag.push(['dish', 3]);
    let r = Math.random() * bag.reduce((s, b) => s + b[1], 0), type = 'serve';
    for (const b of bag) if ((r -= b[1]) <= 0) { type = b[0]; break; }
    const o = { type, food: f.id, need: 1, got: 0, bonus: 100 + lv * 15, time: 0, left: 0 };
    let cook = f.cook * 2;
    if (type === 'two') { o.need = 2; o.bonus += 80; cook *= 1.5; }
    if (type === 'multi') { o.food2 = pick(solid.filter(x => x !== f)).id; o.hit = {}; o.need = 2; o.bonus += 90; cook += 14; }
    if (type === 'flips') { o.flips = 2 + (lv > 4 ? 1 : 0) + (lv > 9 ? 1 : 0); o.bonus += o.flips * 30; }
    if (type === 'perfect') o.bonus += 80;
    if (type === 'flambe') { o.bonus += 200; cook += 20; }
    if (type === 'melt') { o.food = pick(foods.filter(x => MELT.has(x.id))).id; o.bonus += 20; cook = 15; }
    if (type === 'splash' || type === 'fireout') { o.food = null; cook = 28; o.bonus += 60; }
    if (type === 'high') { o.food = null; cook = 18; }
    if (type === 'wash') { o.food = null; cook = 30; o.bonus += 60; }
    if (type === 'dish') { if (lv >= 5 && Math.random() < 0.5) { o.n = 3; o.food = null; o.bonus += 220; cook += 44; } else { o.food2 = pick(solid.filter(x => x !== f)).id; o.bonus += 150; cook += 32; } }
    if (type === 'cut') { o.food = pick(solid.filter(x => !NOCUT.has(x.id))).id; o.n = 3 + (lv > 4 ? 1 : 0) + (lv > 8 ? 1 : 0); o.bonus += o.n * 12; cook = 16; }
    o.time = o.left = Math.round((cook * 1.5 + 34) * Math.max(0.68, 1 - lv * 0.022));
    const key = type + o.food;
    if (key === lastKey && foods.length > 1) return make();
    lastKey = key; return o;
  }
  const text = o => {
    const F = id => nm(FOODS.find(x => x.id === id));
    const k = { serve: 'o_serve', two: 'o_two', multi: 'o_multi', flips: 'o_flips', perfect: 'o_perfect', flambe: 'o_flambe', melt: 'o_melt', wash: 'o_wash', splash: 'o_splash', fireout: 'o_fireout', high: 'o_high', cut: 'o_cut', dish: o.n ? 'o_dishn' : 'o_dish' }[o.type];
    return t(k, { f: o.food ? F(o.food) : '', g: o.food2 ? F(o.food2) : '', n: o.flips || o.n });
  };
  const wrap = (s, w) => { const out = ['']; for (const x of s.split(' ')) { const i = out.length - 1; if ((out[i] + ' ' + x).trim().length > w) out.push(x); else out[i] = (out[i] + ' ' + x).trim(); } return out.filter(Boolean); };
  const note = o => STR[getLang()].fnotes[o.food] || STR[getLang()].notes[o.note];
  function ticket() {
    if (!cur) { app.kitchen.setTicket(app.save.data.mode === 'free' ? wrap(t('freeticket'), 17) : ['WILL IT FRY?']); return; }
    const s = Math.max(0, Math.ceil(cur.left));
    app.kitchen.setTicket([t('order') + ' ' + n, ...wrap(text(cur), 17), cur.need > 1 ? cur.got + ' / ' + cur.need : '', (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0')].filter(Boolean));
  }
  function finish(ok) {
    const o = cur; cur = null; shown = -1; gap = ok ? 1.6 : 2.4;
    app.ui.order(null); app.rules.orderDone(ok, o); ticket();
  }
  const hit = () => { cur.got++; if (cur.got >= cur.need) finish(true); else { ticket(); app.ui.order(cur, text(cur)); } };
  return {
    get current() { return cur; }, get count() { return n; }, text, ticket,
    note() { return cur ? { title: t('order') + ' ' + n, text: text(cur), note: note(cur) } : { title: 'WILL IT FRY?', text: t(app.save.data.mode === 'free' ? 'freeticket' : 'ready'), note: '' }; },
    reset() { cur = null; n = 0; gap = 1.2; app.ui.order(null); ticket(); },
    refresh() { ticket(); app.ui.order(cur, cur && text(cur)); },
    // tipo: 'serve' {id,q,flips,flambe} | 'melt' {id} | 'high' | 'wash' | 'splash' | 'fireout'
    event(type, e) {
      const o = cur; if (!o) return false;
      if (type === 'serve') {
        const good = e.q >= 0.55;
        if (o.type === 'multi') { if (good && (e.id === o.food || e.id === o.food2) && !o.hit[e.id]) { o.hit[e.id] = 1; hit(); return true; } return false; }
        if (o.food !== e.id || !good) return false;
        if (o.type === 'serve' || o.type === 'two' || (o.type === 'perfect' && e.q >= 0.82) || (o.type === 'flips' && e.flips >= o.flips) || (o.type === 'flambe' && e.flambe)) { hit(); return true; }
        return false;
      }
      if (type === 'cut') { if (o.type === 'cut' && e.id === o.food && e.n >= o.n) { hit(); return true; } return false; }
      if (type === 'dish') { if (o.type === 'dish' && e.stars > 0 && (o.n ? e.ids.length >= o.n : e.ids.includes(o.food) && e.ids.includes(o.food2))) { hit(); return true; } return false; }
      if (o.type === type && (type !== 'melt' || e.id === o.food)) { hit(); return true; }
      return false;
    },
    update(dt) {
      if (app.save.data.mode !== 'shift' || !app.rules.running) return;
      if (!cur) {
        if ((gap -= dt) > 0) return;
        n++; cur = make(); cur.note = Math.random() * 8 | 0; shown = -1;
        app.ui.order(cur, text(cur)); app.ui.slip(this.note()); app.play('bell'); app.events.emit('order:new', { order: cur }); ticket();
      }
      cur.left -= dt;
      const s = Math.ceil(cur.left);
      if (s !== shown) { shown = s; app.ui.orderTime(cur.left / cur.time, s <= 10); if (s % 5 === 0 || s <= 10) ticket(); if (s <= 5 && s > 0) app.play('tick', { gain: 0.4 }); }
      if (cur.left <= 0) finish(false);
    }
  };
}
