// heat: velocidade de aquecimento; hold: retenção de calor; stick: quanto gruda (0..1);
// dirt: quanto suja/queima; scrub: facilidade de lavar. unlock: id de conquista (null = inicial).
const p = (id, shape, material, heat, hold, stick, dirt, scrub, unlock, pt, en, es) =>
  ({ id, shape, material, heat, hold, stick, dirt, scrub, unlock, name: { pt, en, es } });
export const PANS = [
  p('aluminum', 'round', 'aluminum', 1.15, 0.5, 0.55, 1.0, 1.0, null, 'Alumínio de guerra', 'Trusty aluminum', 'Aluminio de batalla'),
  p('nonstick', 'round', 'teflon',   1.0,  0.6, 0.08, 0.6, 1.4, 'first_flip', 'Antiaderente', 'Non-stick', 'Antiadherente'),
  p('castiron', 'round', 'castiron', 0.65, 1.0, 0.3,  0.9, 0.7, 'cook_10', 'Ferro fundido', 'Cast iron', 'Hierro fundido'),
  p('steel',    'round', 'steel',    0.9,  0.7, 0.45, 1.0, 1.0, 'wash_5', 'Inox espelhada', 'Mirror steel', 'Acero espejo'),
  p('clay',     'clay',  'clay',     0.5,  1.0, 0.35, 0.8, 0.8, 'veg_8', 'Panela de barro', 'Clay pan', 'Cazuela de barro'),
  p('square',   'square','castiron', 0.7,  0.9, 0.3,  0.9, 0.8, 'combo_5', 'Grelha quadrada', 'Square skillet', 'Sartén cuadrada'),
  p('wok',      'wok',   'carbon',   1.3,  0.4, 0.3,  0.8, 1.0, 'high_toss', 'Wok de aço carbono', 'Carbon wok', 'Wok de acero'),
  p('copper',   'round', 'copper',   1.5,  0.35,0.4,  1.0, 1.0, 'score_5000', 'Cobre de chef', 'Chef copper', 'Cobre de chef'),
  p('heart',    'heart', 'ceramic',  0.85, 0.8, 0.15, 0.7, 1.3, 'fire_out_3', 'Coração de cerâmica', 'Ceramic heart', 'Corazón de cerámica'),
  p('gold',     'round', 'gold',     1.4,  0.8, 0.05, 0.4, 2.0, 'fry_all', 'Frigideira de ouro', 'Golden pan', 'Sartén de oro')
];
