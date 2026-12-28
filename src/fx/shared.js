// Estado partilhado entre os módulos de efeitos (um por ctx), para não exigir fiação do integrador.
const map = new WeakMap();
export function shared(ctx){
  let s = map.get(ctx);
  if (!s) map.set(ctx, s = { particles: null, chem: null, wash: null, pan: null, fire: 0, flash: 0, firePos: new ctx.THREE.Vector3(), ctx });
  return s;
}
const EMPTY = [];
export function foodItems(ctx){
  const f = ctx.food || (typeof window !== 'undefined' && window.__game && window.__game.food);
  return (f && f.items) || EMPTY;
}
export const LEVEL = { low: 0, medium: 1, high: 2, ultra: 3 };
export const level = ctx => LEVEL[ctx.settings && ctx.settings.quality] ?? 1;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
