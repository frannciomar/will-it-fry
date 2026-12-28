const KEY = 'willitfry.v1';
const fresh = () => ({
  v: 1, lang: null, quality: 'auto', autoQ: null, sound: true, mode: 'shift', pan: 'aluminum', learned: {},
  stats: { flips: 0, served: 0, veg: 0, bestCombo: 0, washes: 0, highToss: 0, firesOut: 0, junk: 0, grinds: 0, crickets: 0, roaches: 0, dishes: 0, cuts: 0, bestScore: 0, distinct: 0 },
  fried: {}, ach: []
});
export function loadSave() {
  const s = fresh();
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (o && o.v === 1) { const st = { ...s.stats, ...o.stats }; Object.assign(s, o); s.stats = st; }
  } catch (e) { /* save ilegível ou armazenamento bloqueado: começa do zero */ }
  let timer = 0;
  const write = () => { timer = 0; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* modo privado */ } };
  return {
    data: s,
    touch() { if (!timer) timer = setTimeout(write, 400); },
    flush: write,
    reset() { const f = fresh(); Object.assign(s.stats, f.stats); for (const k in s.learned) delete s.learned[k]; s.fried = {}; s.ach = []; s.pan = f.pan; write(); }   // stats e learned são referências vivas
  };
}
