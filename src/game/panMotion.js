import { PAN_REST_Y, SINK_PAN } from '../core/config.js';
// Pose da frigideira: base (fogão ou pia) + deslocamento do dedo, com mola, balanço e viagem entre os dois lugares.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const STOVE = { x: 0, y: PAN_REST_Y, z: 0 };
export function createPanMotion(app) {
  const T = { x: 0, lift: 0, z: 0, pitch: 0 };            // alvo
  const C = { x: 0, lift: 0, z: 0, pitch: 0, roll: 0 };   // atual
  let vx = 0, vl = 0, kick = 0, kickV = 0, maxLift = 0, travel = null, assist = { x: 0, z: 0 };
  const pos = { x: 0, y: PAN_REST_Y, z: 0 };
  const m = {
    where: 'stove', held: false, pos, target: T, cur: C, contact: true, proximity: 1,
    get travelling() { return !!travel; },
    set(x, lift, z, pitch) { T.x = clamp(x, -3.4, 1.7); T.lift = clamp(lift, 0, 2.1); T.z = clamp(z, -0.3, 0.6); T.pitch = clamp(pitch, -0.2, 0.55); },
    settle() { T.x = T.lift = T.z = T.pitch = 0; },
    kick(p) { kickV += 3 + 5 * p; T.lift = Math.min(T.lift, 1.25); },
    assist(x, z) { assist.x = x; assist.z = z; },
    go(where) {
      if (travel || where === m.where) return false;
      travel = { x: pos.x, y: pos.y, z: pos.z, to: where, t: 0 };
      m.where = where; m.settle(); C.x = C.lift = C.z = 0; vx = vl = 0;
      return true;
    },
    snap(where) { travel = null; m.where = where; m.settle(); C.x = C.lift = C.z = C.pitch = C.roll = 0; },
    update(dt, group) {
      const B = m.where === 'sink' ? SINK_PAN : STOVE;
      const k = m.held ? 420 : 130, d = m.held ? 38 : 20;    // firme na mão, macia ao pousar
      // sobe para passar por cima de garrafa, copo e detergente; na pia não encosta no bico da torneira
      const need = travel ? 0 : app.clear(B.x + C.x, B.z + C.z, app.pan.radius, 'pan') + 0.12 - B.y, top = m.where === 'sink' ? app.kitchen.faucetOut ? app.kitchen.faucetOut.y - B.y - app.pan.wallHeight - 0.15 : 0.7 : 2.1;
      const lift = Math.min(top, Math.max(T.lift, need > 0.02 ? need : 0));
      const tx = T.x + (T.lift > 0.15 || !m.held ? assist.x : 0), tz = T.z + assist.z;
      vx += ((tx - C.x) * k - vx * d) * dt; C.x += vx * dt;
      vl += ((lift - C.lift) * k - vl * d) * dt; C.lift += vl * dt;
      C.z += (tz - C.z) * (1 - Math.exp(-16 * dt));
      if (C.lift < 0) {
        const hit = -vl; C.lift = 0; vl = 0;
        if (maxLift > 0.18 && hit > 0.6 && !travel) app.onClang(clamp(hit / 6, 0.15, 1));
        maxLift = 0;
      }
      maxLift = Math.max(maxLift, C.lift);
      kickV += (-kick * 260 - kickV * 19) * dt; kick += kickV * dt;
      C.pitch += (T.pitch - C.pitch) * (1 - Math.exp(-14 * dt));
      C.roll += (clamp(-vx * 0.045, -0.3, 0.3) * Math.min(1, C.lift * 3) - C.roll) * (1 - Math.exp(-12 * dt));
      if (travel) {
        travel.t = Math.min(1, travel.t + dt / 1.05);
        const u = travel.t, e = u * u * (3 - 2 * u), arc = Math.pow(Math.sin(Math.PI * u), 0.6) * 1.5;
        pos.x = travel.x + (B.x - travel.x) * e; pos.z = travel.z + (B.z - travel.z) * e + Math.pow(Math.sin(Math.PI * u), 0.6) * 1.7;   // contorna a torneira pela frente
        pos.y = travel.y + (B.y - travel.y) * e + arc;
        if (u >= 1) { const to = travel.to; travel = null; app.onArrive(to); }
      } else { pos.x = B.x + C.x; pos.y = B.y + C.lift; pos.z = B.z + C.z; }
      group.position.set(pos.x, pos.y, pos.z);
      group.rotation.set(C.pitch + clamp(kick, -0.2, 0.5), 0, C.roll);
      const off = Math.hypot(C.x, C.z);
      const stove = m.where === 'stove' && !travel;
      m.contact = stove && C.lift < 0.06 && off < 0.6;
      m.proximity = stove ? clamp(1.35 - off, 0, 1) * clamp(1 - C.lift / 1.3, 0, 1) : 0;
    }
  };
  return m;
}
