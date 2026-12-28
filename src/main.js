import * as THREE from 'three';
import { createEvents } from './core/events.js';
import { ANCHORS, SINK, DRAIN, BOARD, counterOf } from './core/config.js';
import { NOCUT } from './food/flesh.js';
import { createBowl } from './game/bowl.js';
import { makeCurve } from './food/slice.js';
import { FOODS, PORTION, WEIGHT } from './data/foods.js';
import { PANS } from './data/pans.js';
import { t, nm, setLang, getLang, detectLang } from './ui/i18n.js';
import { loadSave } from './game/save.js';
import { guessQuality, createAutoQuality, isMobile } from './game/quality.js';

const root = document.getElementById('ui'), canvas = document.getElementById('c');
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// nomes do jogo -> sons que o módulo de áudio sabe tocar
const SOUND = { pickup: 'tap', lid: 'clink', fail: 'error', order: 'coin', perfect: 'unlock', tick: 'click', knob: 'click' };
const save = loadSave(), D = save.data;
D.lang = D.lang || detectLang(); setLang(D.lang);
root.innerHTML = `<div class="load">${t('loading')}</div>`;

async function boot() {
  const [stageM, kitchenM, panM, foodM, chemM, liqM, partM, washM, audioM, uiM, gestM, motionM, rulesM, ordersM, tutM] = await Promise.all([
    import('./render/stage.js'), import('./render/kitchen.js'), import('./render/pan.js'), import('./food/foodSystem.js'), import('./fx/chemistry.js'), import('./fx/liquids.js'), import('./fx/particles.js'), import('./fx/wash.js'), import('./audio/audio.js'),
    import('./ui/ui.js'), import('./game/gestures.js'), import('./game/panMotion.js'), import('./game/rules.js'), import('./game/orders.js'), import('./game/tutorial.js')]);

  const settings = { quality: D.quality === 'auto' ? D.autoQ || (D.autoQ = guessQuality()) : D.quality, lang: D.lang, sound: D.sound };
  const stage = stageM.createStage(canvas, settings), events = createEvents();
  const ctx = { THREE, renderer: stage.renderer, scene: stage.scene, camera: stage.camera, events, settings, time: 0, stage };
  const state = { flame: 0, lastFlame: 0.4, faucet: false, lidOn: false, all: false };
  const metas = new WeakMap(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const app = {
    ctx, events, save, state, stage, view: 'stove', clear: () => 0,
    meta(i) { let m = metas.get(i); if (!m) metas.set(i, m = { flips: 0, flambe: false, held: false, out: 0 }); return m; },
    at(i, dy = 0.3) { const v = i.object3D.getWorldPosition(new THREE.Vector3()); v.y += dy; return v; },
    panPos(dy = 0) { const p = app.motion.pos; return new THREE.Vector3(p.x, p.y + dy, p.z); },
    isUnlocked: d => state.all || !d.unlock || D.ach.includes(d.unlock),
    play(n, o = {}) { try { app.audio.play(SOUND[n] || n, o); } catch (e) { /* som ausente não para o jogo */ } },
    buzz(p) { if (D.sound) try { navigator.vibrate?.(p); } catch (e) { /* sem vibração */ } }
  };
  events.on('fridge:clunk', () => app.buzz(9));
  app.kitchen = kitchenM.createKitchen(ctx); app.particles = partM.createParticles(ctx); app.chem = chemM.createChemistry(ctx); app.liquids = liqM.createLiquids(ctx); app.wash = washM.createWash(ctx);
  // dirtiness() zera a marca interna que dispara wash:spotless; o objeto devolvido é vivo, então basta lê-lo
  { const live = app.wash.dirtiness(); if (live === app.wash.dirtiness()) app.wash.dirtiness = () => live; }
  app.food = ctx.food = foodM.createFoodSystem(ctx); app.audio = audioM.createAudio(ctx); app.audio.setEnabled(D.sound); app.motion = motionM.createPanMotion(app);

  // ---- câmera lenta e tremor ----
  let slowT = 0, slowV = 1, scale = 1, shake = 0;
  app.slow = (v, d) => { slowV = v; slowT = d; };
  app.shake = p => { shake = Math.min(1.2, Math.max(shake, p)); };

  // ---- frigideira ----
  app.usePan = (id, force) => {
    const def = PANS.find(p => p.id === id && app.isUnlocked(p)) || PANS[0];
    if (app.pan) { if (app.pan.def === def && !force) return; ctx.scene.remove(app.pan.group); app.pan.dispose(); if (!force) app.chem.discardLiquids(); }
    if (!force) app.setLid?.(false);
    app.pan = panM.createPan(ctx, def); if (!app.pan.group.parent) ctx.scene.add(app.pan.group);
    ctx.activePan = app.pan; app.wash.usePan(def); app.pan.setDirtMap(app.wash.texture); app.motion.update(0, app.pan.group); D.pan = def.id; save.touch();
  };
  app.setFlame = v => {
    const was = state.flame; state.flame = clamp(v, 0, 1); app.kitchen.setFlame(state.flame);
    if (state.flame > 0.05) { state.lastFlame = Math.max(0.25, state.flame); if (app.gestures?.enabled) app.tutorial.learn('knob'); if (was <= 0.03) app.play('ignite'); }
  };
  app.showHeat = () => { const k = ANCHORS.knob; app.ui.gauge(state.flame > 0.03 ? Math.round(app.chem.temp) + ' °C' : t('off_flame'), tmp.set(k.x + 0.2, k.y + 0.5, k.z), state.flame > 0.7 ? 'bad' : ''); };
  app.setFaucet = v => { if (state.faucet === v) return; state.faucet = v; app.kitchen.setFaucet(v); app.play('knob', { gain: 0.5 }); };
  const box = new THREE.Box3(); app.lidRaise = () => 0;             // gestures.js inclina a tampa quando a comida é alta
  app.setLid = v => { if (state.lidOn === v) return; if (v && app.chem.fire > 0.05) app.tutorial.learn('lid'); state.lidOn = v; app.food.coverWithLid(v); if (v) app.play('lid'); };
  app.onClang = g => { app.play('clang', { gain: g }); if (g > 0.6) app.shake(g * 0.15); };

  // ---- áreas ----
  const AREAS = ['sink', 'board', 'stove', 'plate', 'fridge']; let fetchTo = 'pan', wantPan = 'stove', carried = [], dirt0 = 0;
  const show = v => { if (app.view === v) return; if (v === 'fridge') { app.play('fridge'); app.particles.emit('coldmist', tmp.set(ANCHORS.pantry.x, 0.6, ANCHORS.pantry.z + 1), { count: 14 }); } else if (app.view === 'fridge') { app.play('fridgeClose', { gain: 0.6 }); fetchTo = 'pan'; } app.view = v; stage.setView(v); app.kitchen.setFridgeOpen?.(v === 'fridge'); if (v !== 'sink') app.setFaucet(false); app.ui.edges(); events.emit('view', { view: v }); };
  app.look = d => {
    const v = AREAS[clamp(AREAS.indexOf(app.view) + d, 0, 4)]; if (v !== app.view) app.goto(v);
  };
  app.goto = v => {
    if (v === app.view) return;
    if (app.view === 'sink' && wantPan === 'sink') { app.carryPan('stove'); return; }        // voltar traz a frigideira junto
    app.play('whoosh', { gain: 0.25 }); show(v);
  };
  app.travel = d => { const v = AREAS[clamp(AREAS.indexOf(app.view) + d, 0, 3)]; if (v === app.view || v === 'sink' && app.view !== 'board') return; app.play('whoosh', { gain: 0.25 }); show(v); };   // comida na mão: vai até a pia ou até o prato
  app.toFridge = to => { show('fridge'); fetchTo = to; app.ui.toast({ title: t('b_pick'), time: 1.8 }); };
  app.pick = (def, from) => { if (fetchTo !== 'board') return app.fetch(def.id, from); if (NOCUT.has(def.id)) { app.ui.toast({ title: t('nocut'), time: 1.6 }); app.play('fail', { gain: 0.4 }); return; } app.toBoard(def.id, from); };
  app.carryPan = where => {
    wantPan = where; show(where);
    if (app.motion.travelling || app.motion.where === where) return;
    app.setLid(false); carried = [];
    for (const it of app.food.items) if (it.inPan) { const o = it.object3D.getWorldPosition(new THREE.Vector3()).sub(app.panPos()); app.food.grab(it); carried.push([it, o]); }
    if (where === 'stove') app.chem.discardLiquids();
    app.motion.go(where); app.play('whoosh', { gain: 0.4 });
  };
  app.inSink = () => app.motion.where === 'sink' && !app.motion.travelling;
  app.onArrive = where => {
    for (const [it, o] of carried) if (app.food.items.includes(it)) { it.body.p.copy(app.motion.pos).add(o); it.body.sync(); app.food.release(it, tmp.set(0, 0, 0)); } carried = [];
    app.play('clang', { gain: 0.4 });
    if (where === 'sink') { app.chem.discardLiquids(); const d = app.wash.dirtiness(); dirt0 = d.burnt + d.grease; if (app.food.items.some(i => i.inPan)) app.ui.float(t('foodfirst'), app.panPos(0.8)); }
    else if (app.wash.dirtiness().clean) app.tutorial.learn('back');
    if (wantPan !== where) app.carryPan(wantPan);
  };

  // ---- comida ----
  const live = () => { const seen = new Set(); let n = 0; for (const i of app.food.items) { const m = app.meta(i); if (m.plated || !i.inPan && m.dest !== 'pan' && counterOf(i.body.p.x, i.body.p.z)) continue; if (m.portion) { if (seen.has(m.portion)) continue; seen.add(m.portion); } n += m.portion ? 1 : WEIGHT(i.def); } return n; };
  const maxLoad = () => settings.quality === 'low' ? 4 : 6, byId = Object.fromEntries(FOODS.map(f => [f.id, f]));
  const flights = [], CROWD = 0.3;                                // acima disso uma comida atravessaria a outra: não cabe mais
  const refuse = () => { if (app.view === 'fridge') app.ui.toast({ title: t('full'), time: 1.6 }); else app.ui.float(t('full'), app.panPos(1), 'bad'); return null; };
  // devolve a lista de itens criados: um só, ou uma porção de bichos miúdos
  const batch = (id, at) => {
    if (live() + WEIGHT(byId[id]) > maxLoad()) return refuse();
    const n = PORTION[id] || 1, list = [], portion = n > 1 ? { list, n, flipT: -9, fell: 0 } : null;
    for (let i = 0; i < n; i++) {
      const s = app.food.freeSpot(id, app.pan); if (s.pen > (n > 1 ? 0.08 : CROWD)) { if (!i) return refuse(); if (n > 1 && s.pen > 0.2) break; }
      const it = app.food.spawn(id, at(s, i), s); if (!it) break; app.meta(it).portion = portion; list.push([it, s]);
    }
    if (portion) { portion.list = list.map(l => l[0]); portion.n = list.length; } return list;
  };
  app.spawn = (id, pos) => { const l = batch(id, (s, i) => pos ? pos.clone().add(tmp.set(i % 3 * 0.3, i * 0.06, (i % 2) * 0.3)) : app.panPos(1.7 + i * 0.12).add(tmp.set(s.x, 0, s.z))); return l && l[0]?.[0] || null; };
  app.fetch = (id, from) => {                                   // da geladeira para a frigideira
    app.food.models.want(id);
    const l = batch(id, (s, i) => from.clone().add(tmp.set(Math.cos(i * 2.4) * 0.22 * Math.min(1, i), 0.03 * i, Math.sin(i * 2.4) * 0.2))); if (!l || !l.length) return;
    l.forEach(([it, s], i) => { launch(it, s, -i * 0.07); });
    app.play('whoosh', { gain: 0.5 }); app.setLid(false); show('stove');
  };
  const launch = (it, s, t, to = 'pan', hop = false) => { const m = app.meta(it); m.flying = true; m.dest = to; app.food.grab(it); flights.push({ it, m, t, from: it.body.p.clone(), ox: s.x, oz: s.z, to, hop }); };
  // ---- tigela: vários de uma vez ----
  app.panSig = () => fetchTo + D.pan + app.food.items.map(i => i.uid).join();
  // lugares livres para mais um, contando o que já está na tigela; null (com aviso) se não couber
  app.canTake = (id, held, quiet) => {
    const say = k => { if (!quiet) { app.ui.toast({ title: t(k), time: 1.6 }); app.play('fail', { gain: 0.3 }); } return null; }, board = fetchTo === 'board', n = PORTION[id] || 1, spots = [], used = held.flatMap(e => e.spots);
    if (board && NOCUT.has(id)) return say('nocut'); const full = board ? 'counterfull' : 'full';
    if (board ? app.food.items.length + held.length >= app.food.maxPieces() : live() + held.reduce((s, e) => s + WEIGHT(byId[e.id]), WEIGHT(byId[id])) > maxLoad()) return say(full);
    for (let i = 0; i < n; i++) { let s = null; for (let k = 0; k < 3 && !(s && s.pen <= 0.02); k++) { const c = app.food.freeSpot(id, board ? slab : app.pan, null, used.concat(spots)); if (!s || c.over < s.over) s = c; } if (Math.max(s.pen, s.over - 0.04) > (n > 1 ? 0.12 : 0.05)) return say(full); spots.push(s); }
    return spots;
  };
  // despeja: devolve os que couberam (os outros ficam na tigela)
  app.takeAll = (list, from) => {
    const to = fetchTo, sig = app.panSig(), sent = []; let k = 0; if (to === 'pan' && app.motion.where !== 'stove') app.carryPan('stove');
    for (const e of [...list]) {
      const spots = e.sig === sig ? e.spots : app.canTake(e.id, [], true); if (!spots) continue; app.food.models.want(e.id); const mine = [], portion = spots.length > 1 ? { list: [], n: 0, flipT: -9, fell: 0 } : null;
      for (const s of spots) { const it = app.food.spawn(e.id, from.clone().add(tmp.set(Math.cos(k * 2.4) * 0.3, 0.7 + (k / 6 | 0) * 0.25, Math.sin(k * 2.4) * 0.3)), s); if (!it) break; app.meta(it).portion = portion; mine.push(it); launch(it, s, -k++ * 0.09, to); }
      if (portion) { portion.list = mine; portion.n = mine.length; } if (mine.length) sent.push(e);
    }
    if (sent.length < list.length) app.ui.toast({ title: t(to === 'board' ? 'counterfull' : 'full'), time: 1.8 }); if (!sent.length) { app.play('fail', { gain: 0.3 }); return null; }
    app.play('whoosh', { gain: 0.6 }); if (to === 'pan') app.setLid(false); show(to === 'pan' ? 'stove' : 'board'); return sent;
  };
  // a tábua como se fosse uma frigideira quadrada: serve ao mesmo buscador de espaço livre
  const slab = { zone: 'board', group: new THREE.Group(), radius: 1.3, floorRadius: 0.95, clampInside(x, z, r) { const w = Math.max(0, BOARD.halfW - 0.05 - r), d = Math.max(0, BOARD.halfD - 0.05 - r); return { x: clamp(x, -w, w), z: clamp(z, -d, d) }; } }; slab.group.position.set(BOARD.x, BOARD.y, BOARD.z);
  app.toBoard = (id, from) => {
    app.food.models.want(id);
    const s = app.food.freeSpot(id, slab); if (s.pen > 0.05 || app.food.items.length >= app.food.maxPieces()) { app.ui.toast({ title: t('counterfull'), time: 1.6 }); return; }
    const it = app.food.spawn(id, from.clone(), s); if (!it) return; launch(it, s, 0, 'board'); app.play('whoosh', { gain: 0.5 }); show('board'); return it;
  };
  // cabo da tábua: os pedaços bons saltam para a frigideira; as sobras ficam
  app.pourBoard = () => {
    if (app.motion.where !== 'stove' || app.motion.travelling) return; let n = 0, any = false;
    for (const it of [...app.food.items]) { const m = app.meta(it); if (it.held || m.flying || it.waste || counterOf(it.body.p.x, it.body.p.z) !== 'board') continue; any = true; const s = app.food.freeSpot(it.model, app.pan, it); if (s.pen > 0.14 || !it.piece && live() + WEIGHT(it.def) > maxLoad()) continue; app.food.plan(it, s); launch(it, s, -n++ * 0.08, 'pan', true); }
    if (!n) { app.ui.float(t(any ? 'full' : 'nopour'), tmp.set(BOARD.x, 0.8, BOARD.z + 0.8)); app.play('fail', { gain: 0.3 }); return; }
    app.setLid(false); app.play('whoosh', { gain: 0.5 }); app.tutorial.learn('pour'); show('stove');
  };
  app.onCut = roots => { let n = 0; for (const r of roots.keys()) { app.rules.cut(r); n += r.n; } const it = [...roots.values()][0]; app.ui.float(t('cut_n', { n }), app.at(it, 0.5), 'good'); };   // um golpe, um aviso só
  // os pedaços formam uma porção: aviso único, um só lugar na frigideira e servidos juntos
  events.on('food:cut', ({ from, pieces }) => { const a = app.meta(from), P = a.portion || { list: [], n: 0, cut: true, flipT: -9, fell: 0 }; P.list = P.list.filter(i => i !== from).concat(pieces); P.n = P.list.length; for (const i of pieces) Object.assign(app.meta(i), { flips: a.flips, flambe: a.flambe, counted: a.counted, portion: P }); });
  const fly = dt => {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i], ok = app.food.items.includes(f.it); f.t = Math.min(1, f.t + dt / 0.95);
      if (ok && f.t > 0) { const u = f.t * f.t * (3 - 2 * f.t), p = f.to === 'board' ? slab.group.position : app.motion.pos, H = f.to === 'board' ? 0.75 : 1.35;
        if (f.hop) { app.food.dragTo(f.it, tmp.set(f.from.x + (p.x + f.ox - f.from.x) * u, f.from.y + (p.y + H - f.from.y) * u + Math.sin(Math.PI * u) * 1.7, f.from.z + (p.z + f.oz - f.from.z) * u)); } else {
        // primeiro sai reto pela porta da geladeira, depois cruza por cima da bancada
        const out = clamp(f.t / 0.3, 0, 1), go = clamp((f.t - 0.22) / 0.78, 0, 1), g = go * go * (3 - 2 * go);
        app.food.dragTo(f.it, tmp.set(f.from.x + (p.x + f.ox - f.from.x) * g, f.from.y + (p.y + H - f.from.y) * u + Math.sin(Math.PI * g) * 1.3, f.from.z + (2.2 - f.from.z) * out * (2 - out) + (p.z + f.oz - 2.2) * g * g)); } }
      if (f.t >= 1 || !ok) { flights.splice(i, 1); f.m.flying = false; if (ok) app.food.release(f.it, tmp.set(0, f.to === 'board' ? -0.4 : -1.5, 0)); app.tutorial.learn('food'); }
    }
  };
  app.toss = (power, dirX = 0) => {
    if (app.motion.where !== 'stove' || app.motion.travelling) return;
    if (state.lidOn) { app.setLid(false); app.ui.float(t('lidpop'), app.panPos(1.2)); app.play('lid'); }
    let any = false; for (const i of app.food.items) if (i.inPan) { app.meta(i).tossed = true; any = true; }
    app.motion.kick(power); app.play('whoosh', { gain: 0.35 + power * 0.5 }); if (any) { app.food.toss({ power, dirX, dirZ: 0, spin: 1 }); app.buzz(10); }
  };
  app.verdict = i => { const d = i.doneness(), q = i.quality(); return i.state === 'burnt' || d > 1.7 ? 'burnt' : d < 0.6 ? 'raw' : q >= 0.82 ? 'perfect' : q >= 0.55 ? 'done' : d > 1.2 ? 'over' : 'nearly'; };
  const plated = [];
  app.plate = it => {
    const m = app.meta(it); if (m.plated) return; const g = m.portion ? m.portion.list.filter(i => app.food.items.includes(i) && !app.meta(i).plated && (i === it || (i.inPan || app.meta(i).tossed) && !i.waste)) : [it];   // a porção vai inteira
    for (const i of g) { app.meta(i).plated = true; app.food.grab(i); }
    const r = app.rules.serve(it, g); if (r === 'good') app.tutorial.learn('serve');
    for (const p of plated) p.t = 9;                              // um por vez no prato
    g.forEach((i, k) => { box.setFromObject(i.object3D); const a = k * 2.39996, d = g.length > 1 ? 0.16 + 0.42 * Math.sqrt(k / g.length) : 0; plated.push({ it: i, t: 0, x: Math.cos(a) * d, z: Math.sin(a) * d, y: i.object3D.getWorldPosition(tmp).y - box.min.y + 0.1 }); });
  };
  const plates = dt => {
    const P = ANCHORS.plate;
    for (let i = plated.length - 1; i >= 0; i--) {
      const p = plated[i]; p.t += dt; if (!app.food.items.includes(p.it)) { plated.splice(i, 1); continue; }
      app.food.dragTo(p.it, tmp.set(P.x + p.x, P.y + p.y, P.z + p.z));
      if (p.t > 2.4) { app.particles.emit('sparkle', app.at(p.it), { count: 8 }); app.food.remove(p.it); plated.splice(i, 1); }
    }
  };
  const strays = dt => {                                        // recolhe o que caiu fora; mira suave para pegar no ar
    let ax = 0, az = 0, best = 9, high = false; const p = app.motion.pos;
    for (let i = app.food.items.length - 1; i >= 0; i--) {
      const it = app.food.items[i], m = app.meta(it);
      if (it.inPan) { m.dest = ''; if (m.fell) { m.fell = false; app.ui.float(t('five'), app.at(it)); } m.out = 0; m.tossed = false; continue; }
      if (m.held || m.flying || m.plated) { m.out = 0; continue; }
      it.object3D.getWorldPosition(tmp2); if (it.body.groundT < 0.1 && counterOf(tmp2.x, tmp2.z) && tmp2.y > -0.2 && !m.trash) { m.out = 0; m.tossed = false; m.dest = ''; continue; }   // apoiada na tábua ou no prato: fica
      if (m.tossed && !m.fell) { const dx = tmp2.x - p.x, dz = tmp2.z - p.z, d = Math.hypot(dx, dz); if (tmp2.y > p.y && d < best && d < 2.3) { best = d; ax = clamp(dx, -0.6, 0.6); az = clamp(dz, -0.6, 0.6); } if (tmp2.y > p.y + 1.5) high = true; }
      // caiu na cuba: o triturador engole; sem ele, desmancha e vai entupir o ralo
      const inBowl = Math.abs(tmp2.x - SINK.x) < SINK.halfW && Math.abs(tmp2.z - SINK.z) < SINK.halfD && tmp2.y < 0.1;
      if (inBowl) { if (!m.bowl) { m.bowl = 1; app.food.steer?.(it); } if (m.out > (dsp.rpm > 0.5 ? 0.7 : 3)) { dsp.addFlakes(tmp2, Math.min(22, 6 + Math.round(it.def.size * 14)), { size: 1.25, color: it.state === 'burnt' ? '#1a100a' : '#7a5230' }); app.particles.emit('crumb', tmp2, { count: 14, power: 0.8, radius: 0.3 }); app.play('splat'); if (m.portion?.cut) { const L = m.portion.list, k = L.indexOf(it); if (k >= 0) { L.splice(k, 1); m.portion.n = L.length; } } if (it.waste) app.rules.add(10, tmp2, t('trash'), 'good'); app.food.remove(it); continue; } }
      if ((m.out += dt) > (m.trash && !inBowl ? 2 : 7) || tmp2.y < -4) { app.particles.emit('smoke', tmp2, { count: 4, size: 0.6 }); app.food.remove(it); }
    }
    app.motion.assist(ax, az); if (high && slowT <= 0) app.slow(0.6, 0.12);
  };

  // ---- líquidos e limpeza ----
  app.pour = (kind, from, to, dt) => {
    app.liquids.pour(kind, from, to, true);
    if (kind === 'oil') { app.chem.addOil(0.25 * dt); if (app.chem.oil > 0.14) app.tutorial.learn('oil'); }
    else if (kind === 'water') app.chem.addWater(0.3 * dt);
    else { tmp.copy(to); app.pan.group.worldToLocal(tmp); app.wash.soap(tmp.x, tmp.z, 0.9 * dt, app.pan.radius); }
  };
  app.stopPour = kind => app.liquids.pour(kind, tmp, tmp, false);
  // pó do extintor: um jato do bico até a frigideira e uma nuvem onde ele bate
  let puffT = 0, cloudT = 0; const jet = { count: 3, dir: { x: 0, y: 0, z: 0 }, up: 0, speed: 0.45, radius: 0.05 };
  app.extinguish = (from, to, dt) => {
    app.chem.extinguish(dt); app.tutorial.learn('extinguisher');
    if ((puffT -= dt) <= 0) { puffT = 0.028; tmp2.subVectors(to, from); const d = tmp2.length() || 1, v = Math.max(5, d * 3.4) / d; jet.dir.x = tmp2.x * v; jet.dir.y = tmp2.y * v; jet.dir.z = tmp2.z * v; app.particles.emit('powder', from, jet); }
    if ((cloudT -= dt) <= 0) { cloudT = 0.12; app.particles.emit('powdercloud', to, { count: 2, radius: 0.8 }); app.buzz(8); }
  };
  let scrubT = 0, soapHint = -9;
  app.onScrub = (got, pos) => {
    if (ctx.time < scrubT) return; scrubT = ctx.time + 0.16;
    const d = app.wash.dirtiness(), left = d.burnt + d.grease; dirt0 = Math.max(dirt0, left, 0.01);

    if (left > 0.008) app.ui.gauge(t('clean_pct', { n: Math.round(100 * (1 - left / dirt0)) }), pos);
    if (ctx.time - soapHint > 4) { const k = d.burnt > 0.03 && d.soap < 0.03 ? 'scrub_soap' : left < 0.012 && d.soap > 0.05 && !state.faucet ? 'rinse' : ''; if (k) { soapHint = ctx.time; app.ui.float(t(k), app.panPos(1)); } }
  };
  // espátula e triturador
  const dsp = app.kitchen.disposer; let chipQ = 0, buzzT = 0;
  app.onScrape = (got, pos) => {
    chipQ += got * 330; const n = Math.min(4, chipQ | 0); if (n > 0) { chipQ -= n; dsp.addFlakes(tmp.copy(pos).setY(pos.y + 0.08), n); app.particles.emit('crumb', tmp, { count: 2, power: 0.4 }); app.tutorial.learn('scrape'); }
    if (ctx.time < scrubT) return; scrubT = ctx.time + 0.16; const d = app.wash.dirtiness(), left = d.burnt + d.grease; dirt0 = Math.max(dirt0, left, 0.01); if (left > 0.008) app.ui.gauge(t('clean_pct', { n: Math.round(100 * (1 - left / dirt0)) }), pos);
  };
  app.toggleGrinder = () => { dsp.toggle(); app.play('knob', { gain: 0.8, rate: 0.7 }); app.tutorial.learn('grind'); if (dsp.on && !state.faucet && dsp.clog > 0.1) app.ui.float(t('grind_dry'), tmp.set(DRAIN.x + 0.4, 0.7, DRAIN.z)); };
  events.on('sink:clog', ({ pos }) => { app.ui.float(t('clogged'), pos, 'bad'); app.play('gurgle'); });
  events.on('sink:grind', ({ pos, wet, load }) => { app.particles.emit('crumb', pos, { count: 1, power: 0.55, radius: 0.2 }); if (wet) app.particles.emit('drop', pos, { count: 2, power: 0.4 + load * 0.3, radius: 0.22 }); app.shake(0.1); if (ctx.time > buzzT) { buzzT = ctx.time + 0.25; app.buzz(18); } });
  let resT = 0;
  const residue = dt => {
    if ((resT += dt) < 0.25) return; const s = resT; resT = 0; const c = app.chem;
    if (c.temp < 110 || app.motion.where !== 'stove') return;
    for (const it of app.food.items) {
      if (!it.inPan) continue; let hi = 0; for (const f of it.faces) if (f > hi) hi = f;
      it.object3D.getWorldPosition(tmp); app.pan.group.worldToLocal(tmp);
      const burnt = (Math.max(0, hi - 1.1) * 0.16 + (c.oil < 0.04 ? 0.02 * app.pan.def.stick : 0.003)) * s;
      app.wash.addResidue(tmp.x + (Math.random() - 0.5) * 0.3, tmp.z + (Math.random() - 0.5) * 0.3, { burnt: burnt * (app.meta(it).portion ? 0.35 : 1), grease: 0.02 * s * (app.meta(it).portion ? 0.25 : 1) }, it.def.size * 0.8, app.pan.radius);
    }
  };

  // ---- despensa e ajustes ----
  let minis = [];
  app.refreshPantry = () => { for (const o of minis) o.userData.dispose?.(); minis = []; const open = [], shut = []; for (const f of FOODS) (app.isUnlocked(f) ? open : shut).push(f.id); app.kitchen.setPantry(open.concat(shut), id => { const o = app.food.createPreview(id, true); minis.push(o); return o; }, shut); app.food.models.prefetch(open); };
  app.lockedHint = def => { const a = app.achName(def.unlock); app.ui.toast({ kicker: t('locked'), title: nm(def), text: a, time: 3 }); app.play('fail', { gain: 0.4 }); app.buzz(20); };
  const { ACHIEVEMENTS } = await import('./data/achievements.js');
  app.achName = id => { const a = ACHIEVEMENTS.find(x => x.id === id); return a ? `${nm(a)}: ${a.desc[getLang()]} (${Math.min(a.goal, D.stats[a.stat])}/${a.goal})` : ''; };
  const applyQuality = q => { if (settings.quality === q) return; const low = (settings.quality === 'low') !== (q === 'low'); settings.quality = q; stage.setQuality(q); if (low) { app.usePan(D.pan, true); app.refreshPantry(); } app.food.models.quality(); events.emit('settings:quality', { quality: q }); };
  const auto = createAutoQuality(q => { D.autoQ = q; save.touch(); applyQuality(q); });
  app.setQualityMode = q => { D.quality = q; save.touch(); auto.pause(); applyQuality(q === 'auto' ? D.autoQ || (D.autoQ = guessQuality()) : q); };
  app.setLanguage = l => { setLang(l); D.lang = settings.lang = l; save.touch(); app.orders.refresh(); app.ui.edges(0); app.tutorial.relabel(); events.emit('settings:lang', { lang: l }); };
  app.setSound = b => { D.sound = settings.sound = b; app.audio.setEnabled(b); save.touch(); };
  app.setMode = m => { if (D.mode === m) return; D.mode = m; save.touch(); app.rules.start(); };
  app.resetProgress = () => { save.reset(); app.food.clear(); app.bowl.clear(); plated.length = flights.length = carried.length = 0; app.usePan('aluminum'); app.setFlame(0); app.refreshPantry(); app.rules.start(); };
  app.openBook = () => { app.gestures.cancelAll(); app.gestures.enabled = false; app.ui.ghost(null); app.play('page'); app.ui.openBook(); };
  app.onBookClosed = () => { app.gestures.enabled = started; auto.pause(); app.tutorial.relabel(); app.play('page'); };
  app.toggleBook = () => { if (app.ui.bookOpen) app.ui.closeBook(); else if (started && !app.ui.modal) app.openBook(); };
  app.endShift = s => { app.gestures.cancelAll(); app.gestures.enabled = false; app.setFlame(0); if (app.ui.bookOpen) app.ui.closeBook(); app.gestures.enabled = false; app.play('bell'); app.ui.showReceipt(s, () => { app.food.clear(); app.bowl.clear(); plated.length = flights.length = 0; app.chem.discardLiquids(); app.rules.start(); app.gestures.enabled = true; }); };

  app.ui = uiM.createUI(app, root); app.orders = ordersM.createOrders(app); app.rules = rulesM.createRules(app); app.tutorial = tutM.createTutorial(app);
  app.bowl = createBowl(app); app.usePan(D.pan); app.gestures = gestM.createGestures(app, canvas); app.refreshPantry(); app.orders.ticket(); app.rules.checkAll(); app.setFlame(0.25);

  // ---- laço principal ----
  let started = false, last = performance.now(), hidden = false;
  const STEP = 1 / 30, chemArg = {}, foodArg = {}, liqArg = {}, washArg = {}, audioArg = {};
  function sim(dt) {
    const M = app.motion, inSink = app.inSink();
    M.update(dt, app.pan.group);
    for (const [it, o] of carried) { app.food.dragTo(it, tmp.set(M.pos.x + o.x, M.pos.y + o.y, M.pos.z + o.z)); if (it.held) { it.body.p.copy(tmp); it.body.v.set(0, 0, 0); } }   // colada na frigideira: não fica para trás
    fly(dt); plates(dt); strays(dt);
    if (inSink && state.faucet) { app.wash.rinse(dt * (dsp.level > 0.8 ? 0.3 : 1)); if (app.chem.water < 0.4) app.chem.addWater(0.2 * dt); }
    chemArg.pan = app.pan; chemArg.flame = state.flame * M.proximity; chemArg.onStove = M.where === 'stove'; chemArg.inSink = inSink; chemArg.lidOn = state.lidOn; app.chem.update(dt, chemArg);
    foodArg.pan = app.pan; foodArg.chem = app.chem; foodArg.onStove = M.where === 'stove'; foodArg.stoveContact = M.contact; app.food.update(dt, foodArg);
    residue(dt); app.rules.update(dt); if (app.tutorial.basicsDone) app.orders.update(dt);
  }
  function frame(now) {
    requestAnimationFrame(frame); if (hidden) return;
    const raw = (now - last) / 1000; last = now; if (raw <= 0) return;
    const real = Math.min(raw, 0.1), paused = app.ui.modal;
    ctx.time += real;
    if (slowT > 0) slowT -= real; scale += ((slowT > 0 ? slowV : 1) - scale) * (1 - Math.exp(-14 * real));
    const wdt = real * scale, view = Math.min(wdt, STEP);
    if (started && !paused) {
      app.gestures.update(Math.min(real, STEP));
      const n = Math.ceil(wdt / STEP - 1e-6); for (let i = 0; i < n; i++) sim(wdt / n);
      app.tutorial.update(real, app.gestures.busy);
      if (D.quality === 'auto') auto.update(raw, settings.quality);
    } else app.motion.update(Math.min(real, STEP), app.pan.group);
    app.pan.setHeat(app.chem.temp);
    liqArg.pan = washArg.pan = app.pan; liqArg.chem = washArg.chem = app.chem;
    if (!paused || !started) { app.wash.update(view, washArg); app.liquids.update(view, liqArg); app.particles.update(view); }
    app.kitchen.update(Math.min(real, STEP)); app.bowl.update(Math.min(real, STEP));
    audioArg.fridge = app.view === 'fridge' ? 1 : 0; audioArg.lift = app.kitchen.liftSpeed; audioArg.grind = app.view === 'sink' ? dsp.rpm : dsp.rpm * 0.3; audioArg.crunch = dsp.crunch; audioArg.scraping = app.gestures.scraping; audioArg.chem = app.chem; audioArg.flame = state.flame; audioArg.faucet = state.faucet; audioArg.scrubbing = app.gestures.scrubbing; audioArg.pouring = app.gestures.pouring; audioArg.extinguish = app.gestures.extinguishing; app.kitchen.setAlarm(app.chem.fire); app.audio.update(real, audioArg);
    if (shake > 0.01) { shake *= Math.exp(-5 * real); const a = shake * 9; canvas.style.transform = `translate(${((Math.random() - 0.5) * a).toFixed(1)}px,${((Math.random() - 0.5) * a).toFixed(1)}px) scale(${(1 + shake * 0.02).toFixed(4)})`; } else if (shake) { shake = 0; canvas.style.transform = ''; }
    stage.render(Math.min(real, STEP)); app.ui.update(real);
  }
  addEventListener('resize', () => { stage.resize(); auto.pause(); });
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; app.audio.setEnabled(!hidden && D.sound); if (hidden) { app.gestures.cancelAll(); save.flush(); } else { last = performance.now(); auto.pause(); } });
  addEventListener('pagehide', () => save.flush());
  // o navegador só libera áudio depois de um toque
  const unlock = () => { try { app.audio.unlock(); } catch (e) { console.warn(e); } }; addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });

  window.__game = {
    ctx, get pan() { return app.pan; }, food: app.food, chem: app.chem, wash: app.wash, state, app, isMobile,
    spawn: id => app.spawn(id), setFlame: app.setFlame, view: v => v === 'fridge' ? show(v) : app.carryPan(v), usePan: app.usePan, toss: app.toss,
    unlockAll() { state.all = true; app.refreshPantry(); }, sim
  };
  const load = root.querySelector('.load') || root.appendChild(Object.assign(document.createElement('div'), { className: 'load', textContent: t('loading') }));
  app.ui.showTitle(() => {
    started = true; app.gestures.enabled = true; app.ui.play(true); app.setFlame(D.learned.oil ? 0.38 : 0); app.rules.start(); app.ui.edges(0); app.play('ding'); auto.pause();
  });
  // atrás da tela de carregamento: uma comida de cada tipo de material (e um corte) para compilar antes de jogar
  const warm = ['fish', 'shrimp', 'cheese', 'popcorn', 'phone', 'soapbar', 'diamond', 'egg', 'pastel', 'clock', 'carrot'].map((id, i) => app.food.spawn(id, new THREE.Vector3((i % 4 - 1.5) * 0.5, 1.4, (i >> 2) * 0.5 - 0.3)));
  app.food.cut(warm[0], makeCurve([[-0.75, -1.5], [-0.75, 1]])); app.food.update(0.001, Object.assign(foodArg, { pan: app.pan, chem: app.chem, onStove: false, stoveContact: 0 }));
  const warmG = app.food.warmModels();
  requestAnimationFrame(n => { last = n; frame(n + 16); stage.render(1 / 60); app.food.clear(); warmG.userData.dispose?.(); app.food.models.start(); load.classList.add('out'); setTimeout(() => load.remove(), 600); });
}
boot().catch(e => { console.error(e); const d = document.createElement('div'); d.className = 'load'; d.textContent = t('fail'); root.append(d); });
