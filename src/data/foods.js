// size: raio aproximado (unidade 10 cm). cook: segundos por face no fogo médio (~180 °C) até o ponto.
// burn: segundos por face ALÉM do ponto até queimar. water: água que solta (0..1, causa respingo). 
// kind: 'food' | 'junk' (absurdo). special: comportamento químico/físico.
const f = (id, kind, size, mass, cook, burn, water, special, unlock, points, pt, en, es) =>
  ({ id, kind, size, mass, cook, burn, water, special, unlock, points, name: { pt, en, es } });
export const FOODS = [
  f('egg',       'food', 0.55, 0.6, 9, 8, 0.25, 'crack',   null, 100, 'Ovo', 'Egg', 'Huevo'),
  f('ostrichegg','food', 0.95, 2.4, 16, 13, 0.35, 'crack', null, 320, 'Ovo de avestruz', 'Ostrich egg', 'Huevo de avestruz'),
  f('pastel',    'food', 0.75, 0.8, 8, 7, 0.1,  'puff',    null, 140, 'Pastel', 'Pastel (fried pie)', 'Empanada brasileña'),
  f('riceball',  'food', 0.38, 0.6, 7, 11, 0.2,  'roll',    null, 90,  'Bolinho de arroz', 'Rice fritter', 'Bolita de arroz'),
  f('corn',      'food', 0.9,  1.2, 7, 9, 0.15, 'roll',    null, 130, 'Espiga de milho', 'Corn cob', 'Mazorca'),
  f('fish',      'food', 0.95, 1.1, 10, 7, 0.35, 'crisp',  null, 160, 'Peixe', 'Fish', 'Pescado'),
  f('ice',       'junk', 0.35, 0.5, 6, 0, 1.0,  'melt',    null, 60,  'Gelo', 'Ice cube', 'Hielo'),
  f('sneaker',   'junk', 0.95, 2.0, 12, 8, 0.0, 'rubber',  null, 200, 'Tênis', 'Sneaker', 'Zapatilla'),
  f('carrot',    'food', 0.6,  0.5, 9, 9, 0.2,  'roll',    null, 80,  'Cenoura', 'Carrot', 'Zanahoria'),
  f('broccoli',  'food', 0.5,  0.4, 8, 7, 0.3,  null,      'first_flip', 80, 'Brócolis', 'Broccoli', 'Brócoli'),
  f('pepper',    'food', 0.55, 0.4, 7, 11, 0.3,  null,      'first_flip', 80, 'Pimentão', 'Bell pepper', 'Pimiento'),
  f('onion',     'food', 0.5,  0.4, 7, 6, 0.35, 'sizzle',  'first_flip', 80, 'Cebola', 'Onion ring', 'Aro de cebolla'),
  f('bacon',     'food', 0.8,  0.3, 7, 5, 0.1,  'curl',    'cook_3', 110, 'Bacon', 'Bacon', 'Tocino'),
  f('sausage',   'food', 0.75, 0.7, 9, 7, 0.2,  'spit',    'cook_3', 110, 'Linguiça', 'Sausage', 'Salchicha'),
  f('pancake',   'food', 0.85, 0.7, 6, 5, 0.05, 'flat',    'cook_10', 120, 'Panqueca', 'Pancake', 'Panqueque'),
  f('shrimp',    'food', 0.45, 0.3, 5, 4, 0.3,  'curl',    'cook_10', 140, 'Camarão', 'Shrimp', 'Camarón'),
  f('steak',     'food', 0.95, 1.5, 11, 8, 0.2, 'crisp',   'combo_3', 180, 'Bife', 'Steak', 'Bistec'),
  f('cheese',    'food', 0.55, 0.6, 6, 6, 0.1,  'ooze',    'combo_3', 110, 'Queijo coalho', 'Grilling cheese', 'Queso a la plancha'),
  f('popcorn',   'food', 0.45, 0.3, 7, 6, 0.0,  'pop',     'veg_8', 150, 'Milho de pipoca', 'Popcorn', 'Palomitas'),
  f('banana',    'food', 0.75, 0.7, 7, 6, 0.2,  'caramel', 'wash_1', 100, 'Banana', 'Banana', 'Plátano'),
  f('coxinha',   'food', 0.55, 0.8, 8, 7, 0.1,  'roll',    'wash_1', 130, 'Coxinha', 'Coxinha', 'Coxinha'),
  f('flipflop',  'junk', 0.95, 0.9, 9, 7, 0.0,  'rubber',  'junk_3', 180, 'Chinelo', 'Flip-flop', 'Chancla'),
  f('duck',      'junk', 0.65, 0.5, 10, 8, 0.0, 'squeak',  'junk_3', 190, 'Patinho de borracha', 'Rubber duck', 'Patito de goma'),
  f('icecream',  'junk', 0.55, 0.6, 5, 13, 0.7,  'melt',    'fire_out_1', 170, 'Sorvete', 'Ice cream', 'Helado'),
  f('phone',     'junk', 0.8,  1.0, 9, 6, 0.0,  'spark',   'score_2000', 250, 'Celular', 'Smartphone', 'Celular'),
  f('watermelon','junk', 0.95, 2.2, 10, 9, 0.8, null,      'high_toss', 220, 'Melancia', 'Watermelon', 'Sandía'),
  f('clock',     'junk', 0.65, 1.0, 10, 8, 0.0, 'ring',    'score_5000', 260, 'Despertador', 'Alarm clock', 'Despertador'),
  f('cactus',    'junk', 0.6,  0.8, 9, 8, 0.5,  'roll',    'junk_8', 240, 'Cacto', 'Cactus', 'Cactus'),
  f('diamond',   'junk', 0.45, 0.9, 20, 20, 0.0,'shine',   'junk_8', 500, 'Diamante', 'Diamond', 'Diamante'),
  f('cricket',   'junk', 0.2,  0.12,3, 9, 0.1,  'hop',     null, 150, 'Porção de grilos', 'Crickets', 'Porción de grillos'),
  f('pumpkin',   'food', 0.7,  0.8, 10,9, 0.25, 'crisp',   null, 90,  'Fatia de abóbora', 'Pumpkin slice', 'Rodaja de calabaza'),
  f('dishsponge','junk', 0.6,  0.3, 8, 7, 0.6,  'foam',    'wash_1', 160, 'Esponja de louça', 'Dish sponge', 'Esponja de cocina'),
  f('soapbar',   'junk', 0.55, 0.5, 7, 6, 0.3,  'foam',    'wash_1', 170, 'Barra de sabão', 'Bar of soap', 'Pastilla de jabón'),
  f('sardinecan','junk', 0.65, 0.4, 9, 9, 0.0,  'clank',   'junk_3', 160, 'Lata de sardinha vazia', 'Empty sardine can', 'Lata de sardinas vacía'),
  f('cockroach', 'junk', 0.22, 0.15, 6, 7, 0.1, 'scuttle', 'junk_3', 210, 'Porção de baratas', 'Cockroaches', 'Porción de cucarachas'),
  f('mouse',     'junk', 0.6,  0.6, 9, 7, 0.0,  'spark',   'junk_3', 200, 'Mouse de computador', 'Computer mouse', 'Ratón de computadora'),
  f('rat',       'junk', 0.7,  0.8, 10,13, 0.1,  'scuttle', 'junk_8', 260, 'Rato', 'Rat', 'Rata'),
  f('dollars',   'junk', 0.7,  0.5, 6, 4, 0.0,  'burnmoney','score_2000', 300, 'Maço de dólares', 'Stack of dollars', 'Fajo de dólares'),
  f('giantcricket','junk', 0.85, 1.6, 5, 12, 0.12, 'hop',   'cricket_3', 420, 'Grilo gigante', 'Giant cricket', 'Grillo gigante'),
  f('giantroach','junk', 0.9,  1.9, 10, 10, 0.3, 'scuttle','roach_3', 480, 'Barata gigante', 'Giant cockroach', 'Cucaracha gigante')
];
// Bichos miúdos vêm em porção: um pires com vários; cada um frita e foge por conta própria.
export const PORTION = { cricket: 6, cockroach: 5 };
// Pequenos: dá para juntar vários na tigela da geladeira. Os menores ocupam meio lugar na frigideira.
export const SMALL = new Set(FOODS.filter(d => d.size <= 0.56).map(d => d.id)), WEIGHT = d => d.size <= 0.5 && !PORTION[d.id] ? 0.5 : 1;
// Maior dimensão de cada item na prateleira (vão de uma célula = 1,2): proporção crível entre eles.
export const SHELF = { egg: .42, ostrichegg: .86, pastel: .95, riceball: .4, corn: .98, fish: 1.1, ice: .32, sneaker: 1.16, carrot: .88, broccoli: .7, pepper: .6, onion: .52, bacon: .98, sausage: .86, pancake: .95, shrimp: .44, steak: 1.02, cheese: .76, popcorn: .52, banana: .9, coxinha: .52, flipflop: 1.1, duck: .62, icecream: .82, phone: .78, watermelon: 1.18, clock: .74, cactus: .8, diamond: .36, cricket: .78, pumpkin: .92, dishsponge: .56, soapbar: .5, sardinecan: .6, cockroach: .8, mouse: .6, rat: .98, dollars: .76, giantcricket: 1.18, giantroach: 1.2 };
