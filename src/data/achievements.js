// stat = contador no save; goal = meta. O que cada uma desbloqueia vem do campo unlock em pans.js/foods.js.
const a = (id, stat, goal, pt, en, es) => ({ id, stat, goal, name: { pt: pt[0], en: en[0], es: es[0] }, desc: { pt: pt[1], en: en[1], es: es[1] } });
export const ACHIEVEMENTS = [
  a('first_flip','flips',1, ['Primeira virada','Vire algo no ar'], ['First flip','Flip something mid-air'], ['Primer giro','Voltea algo en el aire']),
  a('cook_3','served',3, ['Pegando o jeito','Sirva 3 frituras no ponto'], ['Getting it','Serve 3 well-fried items'], ['Agarrando la mano','Sirve 3 frituras en su punto']),
  a('cook_10','served',10, ['Cozinheiro','Sirva 10 frituras no ponto'], ['Cook','Serve 10 well-fried items'], ['Cocinero','Sirve 10 frituras en su punto']),
  a('veg_8','veg',8, ['Horta frita','Sirva 8 legumes'], ['Fried garden','Serve 8 veggies'], ['Huerta frita','Sirve 8 verduras']),
  a('combo_3','bestCombo',3, ['Embalado','Combo x3'], ['On a roll','x3 combo'], ['Inspirado','Combo x3']),
  a('combo_5','bestCombo',5, ['Mestre do combo','Combo x5'], ['Combo master','x5 combo'], ['Maestro del combo','Combo x5']),
  a('wash_1','washes',1, ['Brilhou!','Deixe uma frigideira queimada brilhando'], ['Sparkling!','Scrub a burnt pan spotless'], ['¡Reluciente!','Deja brillante una sartén quemada']),
  a('wash_5','washes',5, ['Esponja de ouro','Lave 5 vezes até brilhar'], ['Golden sponge','Get it spotless 5 times'], ['Esponja de oro','Déjala brillante 5 veces']),
  a('grind_1','grinds',1, ['Fome de aço','Desentupa a pia com o triturador'], ['Steel appetite','Unclog the sink with the disposal'], ['Hambre de acero','Destapa el fregadero con el triturador']),
  a('cricket_3','crickets',3, ['Enxame crocante','Sirva 3 porções de grilos'], ['Crunchy swarm','Serve 3 portions of crickets'], ['Enjambre crujiente','Sirve 3 porciones de grillos']),
  a('roach_3','roaches',3, ['Dedetização','Sirva 3 porções de baratas'], ['Pest control','Serve 3 portions of cockroaches'], ['Control de plagas','Sirve 3 porciones de cucarachas']),
  a('chop_25','cuts',25, ['Mão de cutelo','Corte 25 vezes na tábua'], ['Cleaver hand','Make 25 cuts on the board'], ['Mano de cuchilla','Corta 25 veces en la tabla']),
  a('dish_3','dishes',3, ['Prato assinado','Monte 3 pratos de duas estrelas ou mais'], ['Signature dish','Plate 3 dishes with two stars or more'], ['Plato de autor','Monta 3 platos de dos estrellas o más']),
  a('high_toss','highToss',1, ['Para o alto','Jogue uma fritura bem alto e pegue de volta'], ['Sky high','Toss something really high and catch it'], ['Por los aires','Lanza algo muy alto y atrápalo']),
  a('fire_out_1','firesOut',1, ['Bombeiro','Apague um fogo'], ['Firefighter','Put out a fire'], ['Bombero','Apaga un fuego']),
  a('fire_out_3','firesOut',3, ['Coração quente','Apague 3 fogos'], ['Warm heart','Put out 3 fires'], ['Corazón caliente','Apaga 3 fuegos']),
  a('junk_3','junk',3, ['Isso frita?','Frite 3 coisas absurdas'], ['Does it fry?','Fry 3 absurd things'], ['¿Se fríe?','Fríe 3 cosas absurdas']),
  a('junk_8','junk',8, ['Cientista maluco','Frite 8 coisas absurdas'], ['Mad scientist','Fry 8 absurd things'], ['Científico loco','Fríe 8 cosas absurdas']),
  a('score_2000','bestScore',2000, ['Turno cheio','Faça 2000 pontos'], ['Busy shift','Score 2000'], ['Turno lleno','Logra 2000 puntos']),
  a('score_5000','bestScore',5000, ['Chef estrelado','Faça 5000 pontos'], ['Star chef','Score 5000'], ['Chef estrella','Logra 5000 puntos']),
  a('fry_all','distinct',20, ['Frita tudo','Frite 20 coisas diferentes'], ['Fry it all','Fry 20 different things'], ['Fríelo todo','Fríe 20 cosas distintas'])
];
