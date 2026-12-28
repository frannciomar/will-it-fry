import { shared, foodItems, clamp } from './shared.js';
// Termodinâmica de brinquedo com reações reais. Quantidades 0..1; temperatura em °C.
const AMB = 22, BOIL = 100, SMOKE = 230, AUTO = 300;
export function createChemistry(ctx){
  const S = shared(ctx), ev = ctx.events, P = new ctx.THREE.Vector3();
  let pending = 0, moist = 0, burstT = 0, smokeT = 0, steamT = 0, fuel = 0, smothered = false, wasFire = false, lid = false, hot = 0, sinkArmed = true, suppress = 0;
  const at = extra => { extra.pos = P.clone(); extra.temp = chem.temp; extra.oil = chem.oil; return extra; };

  function setFire(q){
    if (q <= 0 || suppress > 0) return;                        // coberto de pó não reacende na hora
    chem.fire = Math.max(chem.fire, clamp(q));
    if (!wasFire){ wasFire = true; smothered = false; ev.emit('chem:fire', at({ power: chem.fire })); }
  }
  function putOut(by, ext){ chem.fire = 0; fuel = 0; if (wasFire){ wasFire = false; ev.emit('chem:fireOut', at({ bySmother: by, ext: !!ext })); } }

  // Água encontrou óleo quente: vira vapor de uma vez (1700x o volume) e arremessa o óleo.
  function burst(w){
    const T = chem.temp, heat = clamp((T - 160) / 120, .15, 1), oil = .3 + .7 * clamp(chem.oil / .4);
    let p = Math.sqrt(clamp(w / .22)) * oil * heat; if (chem.fire > .05) p = Math.min(1, p * 1.7 + .2);
    chem.water = Math.max(0, chem.water - w); chem.oil = Math.max(0, chem.oil - p * .07); chem.temp -= w * 90;
    ev.emit('chem:splatter', at({ power: p }));
    ev.emit('chem:steam', at({ power: p }));
    // Gotas finas de óleo + chama do queimador = bola de fogo.
    if (chem.fire > .05 || (p > .28 && (chem.flame > .04 && T > 175 || T > 285))){
      ev.emit('chem:flare', at({ power: p })); setFire(chem.fire + p * .75);
    }
    burstT = .16 + (1 - p) * .12;
  }

  const chem = {
    temp: AMB, oil: 0, water: 0, fire: 0, flame: 0, sizzle: 0, inSink: false, lidOn: false,
    addOil(q){ chem.oil = clamp(chem.oil + q); chem.temp += (AMB - chem.temp) * clamp(q * .35); },
    addWater(q){ const a = clamp(chem.water + q); pending += a - chem.water; chem.water = a; },
    // Umidade da comida: chia e cospe; só explode se for muita água (gelo, sorvete).
    addFromFood(q, pos){
      moist = Math.min(.5, moist + q);
      if (q > .12 || (chem.oil < .03 && q > 0) || chem.temp < 160){ chem.addWater(q); }
      else if (chem.oil > .03 && chem.temp > 170 && Math.random() < q * 60) S.particles && S.particles.emit('splatter', pos || P, { count: 2, power: .25 });
    },
    ignite(q = .5){ if (chem.oil < .02) fuel = Math.max(fuel, q * 3); setFire(q); },
    // Extintor de pó: abafa a chama, esfria o óleo e impede a reignição por um instante.
    extinguish(dt){
      suppress = 5; fuel = 0; chem.temp = Math.max(AMB, chem.temp - dt * 90);
      if (chem.fire > 0){ chem.fire -= dt * .75; if (chem.fire <= .03) putOut(false, true); }
    },
    discardLiquids(){ chem.oil = chem.water = pending = moist = 0; if (chem.fire > 0) putOut(false); },
    reset(){ suppress = 0; chem.discardLiquids(); chem.temp = AMB; hot = 0; chem.sizzle = 0; },
    update(dt, a = {}){
      const pan = a.pan, def = (pan && pan.def) || { heat: 1, hold: .5 }, flame = a.onStove === false ? 0 : clamp(a.flame || 0);
      if (pan){ S.pan = pan; pan.group.getWorldPosition(P); }
      chem.flame = flame; chem.inSink = !!a.inSink; chem.lidOn = lid = !!a.lidOn; S.chem = chem;
      let T = chem.temp;
      const mass = 1 + chem.oil * .5 + chem.water * 1.2;
      if (flame > .01){
        const eq = AMB + 375 * Math.pow(flame, .85), tau = 8 * (.6 + .8 * def.hold) / def.heat * mass;
        if (eq > T) T += (eq - T) * (1 - Math.exp(-dt / tau)); else T += (eq - T) * (1 - Math.exp(-dt / (tau * 2)));
      } else T += (AMB - T) * (1 - Math.exp(-dt / (20 * (.4 + def.hold) * mass)));
      if (chem.fire > .02) T += (390 - T) * (1 - Math.exp(-dt * chem.fire * .25));
      if (lid && T > 215) T -= dt * 22;                    // tampa: sem oxigênio, perde calor
      if (chem.inSink){                                      // choque térmico na pia
        if (T > 115 && sinkArmed){ sinkArmed = false; hot = clamp((T - 90) / 200); ev.emit('chem:steam', at({ power: .5 + hot * .5, sink: true })); }
        if (hot > .02 && T > 70){ steamT -= dt; if (steamT < 0){ steamT = .22; ev.emit('chem:steam', at({ power: hot * .5, sink: true, soft: true })); } }
        T += (AMB - T) * (1 - Math.exp(-dt * .9)); hot = Math.max(0, hot - dt * .3);
      } else { sinkArmed = true; hot = 0; }

      // Água + óleo quente
      burstT -= dt; suppress = Math.max(0, suppress - dt);
      if (chem.water > .002 && chem.oil > .03 && T > 160){
        chem.temp = T; const need = Math.min(.05, chem.water * .8);
        if (burstT <= 0 && (pending >= need || chem.water > .004)){ burst(Math.min(chem.water, .24)); pending = 0; }
        T = chem.temp;
      } else {
        pending = 0;
        if (chem.water > 0 && T > BOIL){                      // fervura / Leidenfrost (acima de ~200 evapora devagar)
          const leid = chem.oil < .03 && T > 200 ? .45 : 1, e = Math.min(chem.water, (T - BOIL) * .0035 * leid * dt);
          chem.water -= e; T -= e * 260 * leid; if (T < BOIL && e > 0) T = BOIL;
          steamT -= dt; if (steamT < 0){ steamT = .28; ev.emit('chem:steam', at({ power: clamp(.12 + e / dt * 2, 0, .5), soft: true })); }
        }
        if (chem.water < .0015) chem.water = 0;
      }

      // Fogo
      if (chem.oil > .04 && T > AUTO && !lid && !chem.inSink && chem.fire < .05) setFire(.25);
      if (chem.fire > 0){
        const have = Math.max(clamp(chem.oil / .18), clamp(fuel));
        if (lid){ chem.fire -= dt * 1.1; smothered = true; }
        else if (suppress < 4.85){ smothered = false; const tgt = have * (.55 + .45 * clamp(chem.oil / .5)); chem.fire += (tgt - chem.fire) * (1 - Math.exp(-dt * (tgt > chem.fire ? .7 : .9))); }
        if (chem.fire > .4 && chem.water > .02 && chem.oil < .03){ chem.fire -= dt * chem.water * 6; }
        chem.oil = Math.max(0, chem.oil - dt * .016 * chem.fire); fuel = Math.max(0, fuel - dt * .3);
        if (chem.fire <= .03 || have <= .01) putOut(smothered);
      }
      // Fumaça do óleo
      if (T > SMOKE && chem.oil > .01){ smokeT -= dt; if (smokeT < 0){ smokeT = 1.4; ev.emit('chem:smoking', at({ power: clamp((T - SMOKE) / 80) })); } }
      else smokeT = 0;

      // Intensidade do chiado
      let c = 0; const items = foodItems(ctx);
      for (let i = 0; i < items.length; i++){ const it = items[i]; if (it.inPan && it.def) c += it.def.size * (.3 + it.def.water * 1.4) * (it.state === 'burnt' ? .5 : 1); }
      moist = Math.max(0, moist - dt * .25);
      const h = clamp((T - 95) / 95), tgt = clamp(h * (Math.min(1, c) * (.35 + .65 * clamp(chem.oil * 3)) + moist * 1.5 + clamp(chem.water * 3) * .8 + chem.oil * .06));
      chem.sizzle += (tgt - chem.sizzle) * (1 - Math.exp(-dt * 6));
      chem.temp = T;
    }
  };
  S.chem = chem;
  return chem;
}
