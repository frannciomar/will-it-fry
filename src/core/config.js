// Versão mostrada na plaquinha do fogão e nos créditos. Mudança pequena: 1.0 -> 1.1. Mudança grande: 1.x -> 2.0.
export const BUILD = '1.4';
// Unidade do mundo = 10 cm. Y para cima. Jogador olha para -Z.
export const BURNER = { x: 0, z: 0 };
export const PAN_REST_Y = 0.55;          // altura do fundo interno da frigideira apoiada na grade
export const SINK = { x: -8, z: 0, y: -0.6, halfW: 2.1, halfD: 2.0 };
export const SINK_PAN = { x: -8, y: 0.35, z: 0.1 };   // onde a frigideira repousa dentro da pia
// Geladeira à DIREITA, fora do enquadramento principal; é de onde saem os ingredientes.
export const FRIDGE = { x: 8, z: -1.0, y: 0, halfW: 2.2 };
export const ANCHORS = {
  knob:   { x: -1.95, y: 0.15, z: 2.35 },
  plate:  { x: -1.75, y: 0.05, z: -2.35 },
  oil:    { x:  1.45, y: 0.0,  z: -2.55 },
  water:  { x:  2.25, y: 0.0,  z: -1.85 },
  lid:    { x:  0.15, y: 0.05, z: -2.75 },
  ext:    { x:  2.42, y: 0.0,  z: -3.2 },     // mini extintor no canto de trás, à direita
  spoon:  { x:  2.3,  y: 2.22, z: -2.62 },    // colher de pau pendurada na prateleira, acima do extintor (concha para baixo)
  pantry: { x:  8.0,  y: 0.0,  z: -1.0 },  // prateleiras DENTRO da geladeira (rolam na vertical)
  book:   { x: -1.6,  y: 2.6,  z: -3.6 },  // livro de receitas = menu (opções, conquistas, frigideiras)
  ticket: { x:  0.9,  y: 2.8,  z: -3.6 },  // comanda = desafio atual
  faucet: { x: -8.0,  y: 1.9,  z: -1.7 },
  sponge: { x: -6.45, y: 0.15, z: 2.45 },
  soap:   { x: -9.55, y: 0.0,  z: 2.35 },
  spatula: { x: -9.45, y: 0.5, z: -3.5 },  // pendurada na parede da pia
  grinder: { x: -8.55, y: 0.0, z: 3.0 }    // interruptor do triturador
};
// Ralo com triturador: fora da sombra da frigideira e da grade, à frente e à esquerda da cuba.
export const DRAIN = { x: -9.28, z: 0.95, r: 0.42 };
export const QUALITY = ['low', 'medium', 'high', 'ultra'];
// Bancada da ESQUERDA (entre a pia e o fogão): tábua de corte. Bancada da DIREITA (entre o fogão e a geladeira): montagem do prato.
export const BOARD = { x: -4.2, z: 0.85, halfW: 1.05, halfD: 1.38, y: 0.14 };
export const DISH = { x: 4.1, z: 0.7, r: 1.2, y: 0.14, halfW: 1.22, halfD: 1.3 };
// Em qual bancada de trabalho um ponto está ('' = nenhuma).
export const counterOf = (x, z) => z > 3.2 || z < -2.15 ? '' : x > -5.55 && x < -2.86 ? 'board' : x > 2.86 && x < 5.5 ? 'plate' : '';
export const onBoard = (x, z, m = 0) => Math.abs(x - BOARD.x) < BOARD.halfW + m && Math.abs(z - BOARD.z) < BOARD.halfD + m;
// Altura do tampo nas bancadas: tábua, tábua de serviço e o perfil do prato (fundo raso, aba subindo).
export function counterY(x, z) {
  if (onBoard(x, z)) return BOARD.y;
  const dx = x - DISH.x, dz = z - DISH.z; if (Math.abs(dx) > DISH.halfW || Math.abs(dz) > DISH.halfD) return 0;
  const r = Math.hypot(dx, dz), k = (a, b) => (r - a) / (b - a);
  return DISH.y + (r < 0.69 ? 0.075 : r < 0.775 ? 0.075 + 0.033 * k(0.69, 0.775) : r < 1.16 ? 0.108 + 0.1 * k(0.775, 1.16) : r < DISH.r ? 0.208 : 0);
}
