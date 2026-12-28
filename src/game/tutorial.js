import { ANCHORS as A, SINK_PAN, PAN_REST_Y, BOARD, DISH, counterOf } from '../core/config.js';
import { t } from '../ui/i18n.js';
// Dicas contextuais: uma por vez, só quando fazem falta. O "dedo" é um círculo brilhante que repete o gesto.
const P = (a, dy = 0) => [a.x, a.y + dy, a.z], PAN = [0, PAN_REST_Y + 0.2, 0], HANDLE = [0.7, PAN_REST_Y + 0.3, 2.3], SP = [SINK_PAN.x, SINK_PAN.y, SINK_PAN.z];
const CXS = { stove: 0, board: -4.3, plate: 4.2 };
export function createTutorial(app) {
  const L = app.save.data.learned;
  let cur = '', idle = 0;
  const inPan = () => app.food.items.some(i => i.inPan);
  const flipReady = () => app.food.items.some(i => i.inPan && Math.max(...i.faces) > 0.8 && Math.min(...i.faces) < 0.55 && i.def.special !== 'melt');
  const ready = () => app.food.items.some(i => i.inPan && i.state === 'done');
  const learn = k => { if (!L[k]) { L[k] = 1; app.save.touch(); } };
  const zone = (z, f) => app.food.items.find(i => !i.held && counterOf(i.body.p.x, i.body.p.z) === z && (!f || f(i))), ON = z => app.view === z, blade = () => app.gestures?.board.active;
  const pt = (i, dx = 0, dy = 0.2, dz = 0) => i ? [i.body.p.x + dx, i.body.p.y + dy, i.body.p.z + dz] : [BOARD.x, 0.4, BOARD.z];
  // [id, condição, texto, trajeto do dedo, gesto]
  const steps = [
    ['lid', () => !L.lid && app.chem.fire > 0.2 && !app.state.lidOn && app.view === 'stove', 't_lid', [P(A.lid, 0.3), PAN]],
    ['knob', () => !L.knob && app.state.flame < 0.05 && app.view === 'stove', 't_knob', [P(A.knob, 0.2), [A.knob.x + 1.1, A.knob.y + 0.2, A.knob.z]]],
    ['oil', () => !L.oil && app.view === 'stove' && !inPan(), 't_oil', [P(A.oil, 0.7), PAN]],
    ['fridge', () => !L.food && (ON('stove') || ON('plate')) && !inPan(), 't_fridge', () => { const x = CXS[app.view]; return [[x + 1.4, 0, 3.3], [x - 1.4, 0, 3.3]]; }],
    ['pick', () => !L.food && app.view === 'fridge', 't_pick', null],
    ['bowlgo', () => !L.bowlgo && ON('fridge') && app.bowl.count > 0, 't_bowlgo', () => { const b = app.bowl.pos, q = [b.x, b.y + 0.4, b.z]; return [q, q]; }, 'tap'],
    ['bowl', () => !L.bowl && !!L.food && ON('fridge') && !app.bowl.count, 't_bowl', () => { const q = app.bowl.sample(); return q && [q, q]; }, 'tap'],
    ['serve', () => !L.serve && L.food && app.view === 'stove' && ready(), 't_serve', [PAN, P(A.plate, 0.1)]],
    ['flip', () => !L.flip && L.food && app.view === 'stove' && flipReady(), 't_flip', [HANDLE, [0.7, PAN_REST_Y + 2.6, 1.6]], 'flick'],
    ['wait', () => !L.serve && L.food && app.view === 'stove' && inPan() && !L.flip, 't_wait', null],
    ['blade', () => !L.blade && ON('board') && zone('board', app.food.canCut) && !blade(), 't_blade', [[-4.0, 0.3, -1.0], [-4.0, 0.3, -1.0]], 'tap'],
    ['cut', () => !L.cut && ON('board') && blade() === 'knife' && !!zone('board', app.food.canCut), 't_cut', () => { const i = zone('board', app.food.canCut); return [pt(i, 0.05, 0.25, -0.75), pt(i, -0.05, 0.25, 0.75)]; }],
    ['chop', () => !L.chop && ON('board') && blade() === 'cleaver' && !!zone('board', app.food.canCut), 't_chop', () => { const i = zone('board', app.food.canCut); return [pt(i, 0.35, 0.25, -0.5), pt(i, 0.05, 0.25, 0.5)]; }],
    ['scrap', () => !L.scrap && ON('board') && !blade() && !!zone('board', i => i.waste), 't_scrap', () => [pt(zone('board', i => i.waste)), [-6.3, 0.4, 0.6]]],
    ['pour', () => !L.pour && L.cut && ON('board') && !!zone('board', i => i.piece && !i.waste), 't_pour', [[BOARD.x, 0.3, 2.6], [BOARD.x, 0.3, 2.6]], 'tap'],
    ['board', () => !L.cut && ON('board') && !zone('board'), 't_board', [[BOARD.x, 0.2, BOARD.z], [BOARD.x, 0.2, BOARD.z]], 'tap'],
    ['arrange', () => !L.bell && ON('plate') && !!zone('plate'), 't_arrange', [[4.86, 0.5, 2.5], [4.86, 0.5, 2.5]], 'tap'],
    ['toplate', () => !L.bell && L.serve && ON('stove') && L.pour && ready(), 't_toplate', [PAN, [2.7, 0.8, 0.7]]],
    ['toboard', () => !L.cut && !L.toboard && L.serve && ON('stove') && !inPan() && app.save.data.stats.served >= 2 && app.wash.dirtiness().burnt < 0.12, 't_toboard', [[-1.4, 0, 3.7], [1.6, 0, 3.7]]],
    ['sink', () => !L.wash && L.serve && app.view === 'stove' && app.wash.dirtiness().burnt > 0.07 && !inPan(), 't_sink', [HANDLE, [-3.0, PAN_REST_Y + 0.5, 1.8]]],
    ['grind', () => !L.grind && app.view === 'sink' && app.kitchen.disposer.clog > 0.5 && !app.kitchen.disposer.on, 't_grind', [P(A.grinder, 0.1), P(A.grinder, 0.1)], 'tap'],
    ['scrape', () => !L.scrape && app.inSink() && D().burnt > 0.05, 't_scrape', [P(A.spatula, 0.8), SP]],
    ['soap', () => !L.wash && app.inSink() && D().burnt > 0.02 && D().soap < 0.05, 't_soap', [P(A.soap, 0.8), SP]],
    ['scrub', () => !L.wash && app.inSink() && D().burnt > 0.01, 't_scrub', [[SP[0] - 0.8, SP[1], SP[2]], [SP[0] + 0.8, SP[1], SP[2] + 0.2]], 'rub'],
    ['faucet', () => !L.wash && app.inSink() && !app.state.faucet && D().soap > 0.05, 't_faucet', [P(A.faucet), P(A.faucet)], 'tap'],
    ['back', () => !L.back && L.wash && app.inSink() && D().clean, 't_back', [[SP[0] + 0.7, SP[1] + 0.3, SP[2] + 2.2], [SP[0] + 3, SP[1] + 0.5, SP[2] + 2]]]
  ];
  app.events.on('view', ({ view }) => { if (view === 'board') learn('toboard'); });
  const D = () => app.wash.dirtiness();
  app.events.on('food:flip', () => learn('flip'));
  app.events.on('wash:spotless', () => learn('wash'));
  return {
    learn, get basicsDone() { return !!L.serve; },
    relabel() { if (cur) { app.ui.ghost(null); cur = ''; } },
    skip() { for (const k of ['knob', 'oil', 'food', 'flip', 'serve']) learn(k); },
    reset() { for (const k in L) delete L[k]; cur = ''; },
    update(dt, busy) {
      idle = busy ? 0 : idle + dt;
      if (busy || idle < 0.5) { if (busy && cur) { app.ui.ghost(null); cur = ''; } return; }
      let s = null; for (const x of steps) if (x[1]()) { s = x; break; }
      const id = s ? s[0] : '';
      if (id !== cur) { cur = id; app.ui.edges({ fridge: 'fridge', sink: 'sink', toboard: 'board', toplate: 'plate' }[id] || ''); app.ui.ghost(s ? { text: t(s[2]), path: typeof s[3] === 'function' ? s[3]() : s[3], mode: s[4] || 'drag', high: id.startsWith('bowl') } : null); }
    }
  };
}
