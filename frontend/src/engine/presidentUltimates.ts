import { PRESIDENT_ULTIMATES, type UltimateSpec } from '../data/presidentUltimates';
import { betaUltimateFor } from '../data/cumbreBeta';
import type { PresidentData } from '../types/game';

type Point = readonly [x: number, y: number];
type Shape = 'orb' | 'beam' | 'slash' | 'ground' | 'ring' | 'block';
type Anchor = 'caster' | 'target' | 'center';
type Flags = 'pull' | 'slow' | 'clear' | 'reflect' | 'heal' | 'gravity' | 'guard' | 'speed' | 'launch' | 'late';

interface Profile {
  anchor: Anchor;
  travel?: 'sweep' | 'cavalry' | 'lane';
  tempo?: { distance: number; steps: readonly number[]; speed: number; startup: number; fixed: boolean };
  shape: Shape;
  route: readonly Point[];
  description: string;
  flags: readonly Flags[];
}

// Las rutas se expresan en fracciones del alcance, relativas al punto de lanzamiento.
// La misma geometría alimenta la advertencia, los impactos y la capa visual.
const profiles: Record<string, Profile> = {};
function define(id: string, anchor: Anchor, shape: Shape, route: readonly Point[],
  description: string, ...flags: Flags[]) {
  profiles[id] = { anchor, shape, route, description, flags };
}

define('kalam','target','beam',[[-.72,-1],[-.62,.14],[.66,-.94],[.56,.14],[0,-1],[0,.12]],'Tres descensos orbitales marcan primero los flancos y cierran en el centro.');
define('sheinbaum','caster','beam',[[.12,-.28],[.43,-.28],[.77,-.28],[1.07,-.28]],'La columna solar avanza a media altura y elimina proyectiles enemigos al contacto.','clear');
define('noboa','caster','ground',[[.04,-.27],[.43,-.27],[.79,-.27],[1.17,-.27]],'Una salva naval pasa a ras del suelo y expulsa al rival hacia delante. Salta por encima para evitarla.');
define('eisenhower','caster','orb',[[.16,-.82],[.35,.10],[.56,-.47],[.75,.10],[.93,-.24],[1.12,.10]],'Las cápsulas rebotan tres veces hacia delante y cubren alturas distintas.');
define('fdr','caster','block',[[.18,-.22],[.49,-.22],[.81,-.22],[1.16,-.22]],'Un bloque industrial pesado avanza de frente y neutraliza proyectiles en su trayectoria.','clear');
define('duque','caster','slash',[[.18,.18],[.37,-.14],[.59,-.55],[.71,-.96]],'Un crescendo asciende en diagonal. El último impacto lanza al rival verticalmente.','launch');
define('juana','target','beam',[[0,0],[0,0]],'Un pilar nace tras una pausa en la marca inicial y lanza al rival directamente hacia arriba.','launch');
define('cesar','target','slash',[[-.64,-.67],[-.32,.18],[.23,-.65],[.51,.18],[0,-.5],[0,.18]],'Tres descensos de pilum cubren distintos puntos alrededor de la marca.');
define('nkrumah','target','orb',[[.49,0],[0,-.48],[-.49,0],[0,.48],[0,0]],'Una estrella gira alrededor de la marca, atrae con los primeros impactos y expulsa en el centro.','pull');
define('cardenas','caster','beam',[[.1,.28],[.1,-.78],[.5,.28],[.5,-.78],[.91,.28],[.91,-.78]],'Tres columnas suben a distancias crecientes para castigar saltos al frente.');
define('ataturk','caster','ground',[[.18,.23],[.49,.23],[.82,.23],[1.18,.23]],'La barrera recorre el suelo y borra proyectiles enemigos al contacto.','clear');
define('bukele','target','block',[[0,0],[0,0]],'Los cubos se acumulan en el punto marcado. La detonación solo golpea después de la espera, así que puedes salir de la zona.');
define('simo','target','beam',[[0,0],[0,0]],'Fija una mira durante 0.70 s. Puedes salir de la marca antes del disparo, que hace menos daño a más de 240 px.');
define('sunyatsen','target','orb',[[-.56,.28],[.52,.28],[0,-.64],[0,0]],'Tres soles recorren la base, el vértice y el centro de la marca. El remate prolonga el aturdimiento.','slow');
define('teddy','target','beam',[[0,0],[0,0]],'Un géiser estalla tras una pausa en la marca inicial y lanza al rival verticalmente.','launch');

define('abelardo','target','slash',[[.46,-.13],[-.48,-.13],[-.18,.15],[0,0]],'El tigre cruza detrás de la marca y vuelve por delante antes de que el mazo lance verticalmente.','launch');
define('alejandro','target','beam',[[0,0],[0,0]],'Un solo tajo vertical cae sobre la marca inicial y lanza al rival hacia arriba.');
define('sucre','target','ring',[[-.62,.18],[0,-.58],[.62,.18],[0,0]],'Marca una pinza triangular. Los primeros impactos atraen hacia el centro para preparar el remate.','pull');
define('aquiles','caster','slash',[[0,0],[.46,0],[.92,0],[1.22,0]],'La lanza solar impulsa a Aquiles hacia delante sin suspender su caída. El último impacto eleva al rival.','speed','launch');
define('ohiggins','caster','beam',[[.12,.10],[.47,.10],[.56,-.49],[.59,-.96]],'Avanza y convierte el final de la carga en un lanzador vertical.');
define('milei','target','slash',[[-.58,.14],[.58,.14],[.24,-.57],[-.27,-.57],[0,0]],'Atraviesa la marca a ras del suelo, vuelve por arriba y remata en el centro.','speed');
define('artigas','target','ring',[[.48,.2],[-.4,-.15],[.35,.11],[-.21,-.18],[0,0]],'Las boleadoras rodean la marca en zigzag y arrastran al rival hacia ella sin mover a Artigas.','pull');
define('musashi','target','slash',[[-.56,.21],[.56,-.48],[.56,.18],[-.56,-.48],[0,0]],'Cruza la marca con desplazamientos rápidos en X y remata en el centro.','speed');
define('elcid','caster','ground',[[.08,.18],[.46,.18],[.82,.18],[1.14,.18]],'Una llamarada baja avanza sin arrastrar al luchador. Salta para esquivarla.');
define('bolivar','target','slash',[[0,-.81],[.55,.38],[-.71,-.19],[.71,-.19],[-.55,.38],[0,-.81],[0,0]],'Cinco tajos aéreos trazan una estrella tricolor y el último cae al centro.');
define('kekkonen','caster','slash',[[0,.02],[.25,-.83],[.65,-.7],[1.18,0]],'Salta hacia delante y golpea al descender, con un remate que lanza verticalmente.','late','launch');
define('wallace','caster','ground',[[.08,.17],[.32,.17],[.64,.17],[.94,.17]],'Un surco eléctrico recorre el suelo y prolonga el aturdimiento al conectar.','slow');

define('lincoln','caster','ground',[[0,0],[1,0]],'La locomotora recorre el carril bajo y lanza verticalmente al conectar.','launch');
define('ricaurte','caster','ring',[[0,0],[0,0]],'Una mecha visible arde durante 0,65 s. La explosión golpea alrededor del punto de activación y deja 0,40 s de recuperación.');
define('juarez','caster','ring',[[0,0],[0,0]],'El decreto fija un círculo en el punto de activación y prolonga el aturdimiento de quienes entren.','slow');
define('degaulle','caster','beam',[[.1,-.72],[.33,-.53],[.62,-.68],[1.03,-.49]],'Una transmisión recorre el frente a media altura y cubre los saltos de aproximación.');
define('sarmiento','target','orb',[[-.51,-.24],[.51,-.24],[0,.28],[0,-.23]],'Las páginas convergen hacia la marca. Los primeros impactos atraen y la pluma remata hacia arriba.','pull','launch');
define('vargas','caster','ground',[[.2,.23],[.5,.23],[.78,.23],[.78,.23]],'El acero fundido avanza por el suelo y se queda al frente, donde puede golpear varias veces.');
define('petro','target','beam',[[-.55,.2],[.55,.2],[0,.08],[0,-.24]],'Dos corrientes laterales convergen en un géiser que lanza al rival verticalmente en el remate.','launch');
define('chirac','target','block',[[0,-.96],[0,-.96],[0,.16]],'Un tótem cae sobre la marca y el impacto final lanza al rival hacia arriba.','launch');
define('batlle','target','beam',[[0,-.48],[.36,-.29],[.48,0],[.36,.29],[0,.48],[-.36,.29],[-.48,0],[-.36,-.29],[0,-.48]],'La manecilla gira alrededor de la marca y prolonga el aturdimiento al acertar.','slow');
define('santos','caster','ring',[[0,0],[0,0]],'La campana cubre el punto de activación y elimina los proyectiles enemigos que atraviesan su zona.','clear');
define('kubitschek','target','orb',[[-.36,.32],[-.36,-.35],[.36,-.35],[.36,.32]],'La primera cúpula sube por un flanco. La segunda cae por el lado opuesto.');
define('lula','target','block',[[-.58,0],[-.24,0],[.57,0],[.24,0],[0,0]],'Las prensas se cierran desde ambos lados: el primer impacto atrae y el remate lanza hacia arriba.','pull','launch');
define('policarpa','target','slash',[[-.54,-.28],[.53,.25],[.55,-.28],[-.53,.25],[0,0]],'Dos cruces de hilo pasan por encima y por debajo de la marca. Los primeros impactos atraen al rival.','pull');
define('masaryk','target','beam',[[.56,0],[.3,-.47],[-.3,-.47],[-.56,0],[-.3,.47],[.3,.47],[0,0]],'Las agujas recorren el perímetro de la marca y los primeros impactos arrastran hacia el centro.','pull');

define('uribe','caster','slash',[[.12,.18],[.52,-.32],[.87,-.60],[1.18,.18]],'Una estampida espectral cruza por encima del suelo y vuelve a caer por delante del luchador.');
define('trump','caster','block',[[.58,-.94],[.58,-.94],[.58,.14]],'La torre cae a una distancia fija frente a Trump y castiga a quien permanezca bajo ella.');
define('alfaro','caster','block',[[.15,.16],[.53,.16],[.39,-.31],[.88,-.31],[.74,-.61],[1.23,-.61]],'El tren sube por tres tramos en zigzag y cubre distintas alturas sin mover a Alfaro.');
define('espartaco','caster','ground',[[.1,.21],[.48,.21],[.95,.21],[1.19,.21]],'La formación avanza desde Espartaco a ras del suelo. Su choque devuelve los proyectiles enemigos.','reflect');
define('washington','caster','ground',[[.07,.33],[.44,.31],[.74,.27],[1.21,.05]],'El rompehielos cubre el carril bajo, despeja proyectiles y prolonga el aturdimiento al conectar.','slow','clear');
define('biden','caster','block',[[.05,-.36],[.51,-.36],[.99,-.36],[1.4,-.36]],'El expreso cruza la arena a media altura y lanza hacia arriba en el remate.','launch');
define('kast','caster','block',[[.08,0],[.39,0],[.72,0],[1.03,0]],'La falange devuelve proyectiles enemigos mientras avanza por el carril bajo. Los rebotes no prolongan su duración.','reflect');
define('mujica','caster','ground',[[0,-.62],[.88,-.37],[1.02,.23],[1.02,.23]],'El Fusca toma una rampa y golpea al aterrizar. El impacto prolonga el aturdimiento.','slow','late');
define('walesa','caster','block',[[.18,-.74],[.46,-.74],[.79,-.74],[.79,.14]],'La grúa mueve la carga por encima del suelo y solo golpea al bajarla en el extremo.','late');
define('sankara','caster','beam',[[.2,.24],[.2,-.51],[.63,.24],[.63,-.51],[1.04,.24],[1.04,-.51]],'Tres baobabs se alzan cada vez más lejos y el último impacto lanza al rival hacia arriba.','launch');

define('macron','caster','ring',[[0,0],[0,-.1]],'Doce estrellas acompañan a Macron y eliminan proyectiles durante 1,2 s.','clear','guard');
define('mitterrand','caster','beam',[[0,-.58],[.57,0],[0,.58],[-.57,0],[0,-.58]],'El prisma recorre los cuatro lados alrededor del punto de activación y amenaza también la retaguardia.');
define('nyerere','caster','ring',[[-.45,0],[.45,0],[0,0]],'Los anillos barren ambos flancos y el pulso central añade nueve puntos de daño al conectar.');
define('havel','caster','block',[[-.66,0],[-.31,0],[.62,0],[.31,0],[0,0]],'El telón cubre primero la retaguardia y luego el frente antes de cerrarse en el centro.');

define('kennedy','center','ring',[[0,-.94],[0,-.73],[0,-.23],[0,.03]],'El módulo baja por el centro mientras la gravedad se reduce durante su descenso.','gravity');
define('sanmartin','caster','slash',[[.12,-.74],[.39,-.36],[.70,-.09],[1.15,.16]],'Una ventisca diagonal borra proyectiles al contacto y abre paso al avance.','clear');
define('robinson','caster','beam',[[.15,.22],[.52,-.07],[.84,-.32],[1.2,-.53]],'Un tornado cruza en diagonal y arrastra al rival.','pull');
define('mandela','caster','ring',[[0,0],[0,0]],'Una onda defensiva estalla alrededor de la posición inicial y, si conecta, recupera ocho puntos de daño una vez por vida.','heal');
define('allende','center','ground',[[0,0],[.92,.08],[0,0],[-.92,.08]],'Una oleada baja sale del centro a la derecha y otra regresa hacia la izquierda.');
define('pertini','target','block',[[-.72,-.83],[-.72,-.83],[-.26,-.43],[.4,.29],[.58,.32]],'La avalancha baja en diagonal y golpea una sola vez en el tramo final.','late');

define('maduro','caster','ground',[[.16,.22],[.96,.22],[.45,.22],[.16,.22]],'Las notas graves avanzan por el suelo y regresan hacia el punto de salida.');
define('putin','caster','block',[[.32,0],[.32,0]],'El escudo de hielo queda fijo al frente y devuelve los proyectiles enemigos que lo tocan.','reflect');
define('obama','caster','ring',[[.16,-.45],[.46,-.31],[.78,.12],[1.13,.22]],'El eco sale alto y desciende hacia el suelo mientras se aleja del micrófono.','slow');
define('napoleon','caster','slash',[[.16,-.68],[.5,-.59],[.89,-.27],[1.13,.24]],'El águila atraviesa el aire y se lanza en picado hacia delante mientras Napoleón conserva su posición.');
define('antoinette','caster','orb',[[.44,0],[0,-.48],[-.44,0],[0,.32],[.44,0]],'El abanico recorre un círculo alrededor del punto de activación y disipa proyectiles enemigos al contacto.','clear');
define('bathory','target','ring',[[.46,-.16],[.46,-.16],[-.46,-.16],[-.46,-.16]],'El espejo aparece en un flanco y se desplaza al opuesto antes de golpear una sola vez.','late');
define('xiomara','target','beam',[[0,.42],[0,.08],[0,-.53]],'La ceiba crece en el lugar marcado. Sus primeros impactos atraen hacia el tronco y el remate levanta al rival.','pull','launch');
define('diazcanel','caster','ground',[[.14,.25],[.45,.25],[.8,.25],[1.14,.25]],'La marea recorre el suelo desde el punto de salida y arrastra los proyectiles enemigos que encuentra.','clear');
define('ortega','target','block',[[.27,-.8],[.27,-.8],[0,-.46],[0,.15]],'La obsidiana queda suspendida sobre la marca y golpea una sola vez al caer.','late');

define('xijinping','caster','ground',[[.15,.22],[.44,.22],[.74,.22],[1.13,.22]],'Las ondas de jade avanzan a ras del suelo y despejan los proyectiles enemigos que tocan.','clear');
define('kimjongun','caster','slash',[[0,0],[.18,0],[.31,0],[.39,0]],'Una embestida terrestre cierra la distancia. Solo el golpe de trueno final inflige daño y prolonga el aturdimiento.','late','slow');

define('gengis','caster','slash',[[.14,.2],[.37,-.46],[.74,-.73],[1.18,.04]],'Un jinete espectral se desprende de Gengis, arquea por encima del suelo y cae al frente.');

const sweepingUltimates: Record<string, { travel: 'sweep' | 'cavalry'; durationMs: number; hits: number; description: string } | undefined> = {
  lincoln: { travel: 'sweep', durationMs: 750, hits: 1, description: 'La locomotora cruza toda la plataforma a ras del suelo y lanza al rival verticalmente al contacto.' },
  robinson: { travel: 'sweep', durationMs: 900, hits: 3, description: 'Un tornado cruza la arena, arrastra al rival hacia el vórtice y lo expulsa.' },
  bolivar: { travel: 'cavalry', durationMs: 430, hits: 1, description: 'Bolívar dirige una carga de caballería tricolor y embiste con un dash terrestre.' },
};

// Velocidades en unidades del mundo por tick para las rutas dibujadas por cada definitiva.
const tempos = {
  spawnProjectile: { speed: 24, startup: 24, min: 21, max: 64 },
  dashStrike: { speed: 22, startup: 25, min: 20, max: 64 },
  spawnZone: { speed: 17, startup: 27, min: 22, max: 63 },
  spawnEntity: { speed: 22, startup: 27, min: 24, max: 67 },
  counterStance: { speed: 16, startup: 25, min: 24, max: 60 },
  arenaEffect: { speed: 18, startup: 26, min: 24, max: 64 },
} as const;

const laneHeights: Record<string, number | undefined> = {
  washington: 54, biden: 132, kast: 70, };
const fixedEffects = new Set(['simo', 'ricaurte', 'kennedy', 'macron', 'nkrumah', 'batlle', 'cardenas', 'kalam', 'bukele', 'trump', 'teddy', 'chirac', 'mitterrand', 'allende', 'vargas', 'mujica', 'kubitschek', 'nyerere', 'sankara', 'pertini', 'walesa', 'masaryk', 'juana', 'antoinette', 'bathory', 'maduro', 'ortega', 'sarmiento', 'alfaro']);

export function ultimateLaneHeight(id: string) {
  return laneHeights[id.replace(/^ult_/, '')];
}

function withTempo(spec: UltimateSpec, profile: Profile, fighterId: string): Profile {
  const preset = tempos[spec.primitive];
  const steps = [0];
  for (let i = 1; i < profile.route.length; i++) {
    const [x, y] = profile.route[i];
    const [previousX, previousY] = profile.route[i - 1];
    steps.push(steps[i - 1] + Math.hypot(x - previousX, y - previousY));
  }
  return {
    ...profile,
    travel: laneHeights[fighterId] !== undefined ? 'lane' : profile.travel,
    tempo: { distance: steps[steps.length - 1], steps, speed: preset.speed,
      startup: preset.startup, fixed: fixedEffects.has(fighterId) || spec.primitive === 'counterStance' },
  };
}

export function ultimateFor(data: PresidentData, sweeping = true, paced = true): { spec: UltimateSpec; profile: Profile } | undefined {
  const beta = betaUltimateFor(data.id);
  if (beta) return { spec: beta.spec, profile: paced ? withTempo(beta.spec, beta.profile, data.id) : beta.profile };
  const candidate = PRESIDENT_ULTIMATES[data.id];
  const spec = candidate && (!data.ultimateId || candidate.id === data.ultimateId) ? candidate : undefined;
  const profile = profiles[data.id];
  if (!spec || !profile) return undefined;
  const redesign = sweeping ? sweepingUltimates[data.id] : undefined;
  if (!redesign) return { spec, profile: paced ? withTempo(spec, profile, data.id) : profile };
  const { travel, durationMs, hits, description } = redesign;
  return {
    spec: { ...spec, durationMs, hits },
    profile: { ...profile, travel, description, route: [[0, 0], [1, 0]] as readonly Point[] },
  };
}

export function ultimateText(data: PresidentData) {
  const ultimate = ultimateFor(data);
  return ultimate ? { ...data.ult, name: ultimate.spec.name, ultDesc: ultimate.profile.description,
    dodgeTip: 'Sal de la zona marcada o esquiva al contacto.' } : data.ult;
}

export type PresidentUltimate = NonNullable<ReturnType<typeof ultimateFor>>;

export interface UltimateOrigin {
  x: number;
  y: number;
  face: number;
  endX?: number;
}

const hitSizes: Record<Shape, Point> = {
  orb: [.36, .35], beam: [.15, .74], slash: [.33, .28],
  ground: [.41, .19], ring: [.61, .56], block: [.32, .5],
};

export function ultimatePoint(ultimate: PresidentUltimate, origin: UltimateOrigin, progress: number) {
  const t = Math.max(0, Math.min(1, progress));
  const { route, tempo, travel } = ultimate.profile;
  if (origin.endX !== undefined && travel !== 'lane') {
    return { x: origin.x + (origin.endX - origin.x) * t, y: origin.y };
  }
  const segment = t * (route.length - 1);
  let index = Math.floor(segment);
  let blend = segment - index;
  if (tempo && tempo.distance > 0 && travel !== 'lane') {
    const goal = tempo.distance * t;
    const next = tempo.steps.findIndex(step => step > goal);
    index = next < 0 ? route.length - 1 : next - 1;
    blend = next < 0 ? 0 : (goal - tempo.steps[index]) / (tempo.steps[next] - tempo.steps[index]);
  }
  const [x, y] = route[index];
  const [nextX, nextY] = route[Math.min(index + 1, route.length - 1)];
  const range = ultimate.spec.rangePx;
  if (origin.endX !== undefined) {
    return { x: origin.x + (origin.endX - origin.x) * t, y: origin.y + (y + (nextY - y) * blend) * range * .55 };
  }
  return {
    x: origin.x + (x + (nextX - x) * blend) * range * origin.face,
    y: origin.y + (y + (nextY - y) * blend) * range,
  };
}

export function ultimateBox(ultimate: PresidentUltimate, point: { x: number; y: number }) {
  if (ultimate.profile.travel && ultimate.profile.travel !== 'lane') {
    const [w, h] = ultimate.spec.id === 'ult_robinson' ? [104, 220] : ultimate.profile.travel === 'cavalry' ? [112, 104] : [170, 100];
    return { x: point.x - w / 2, y: point.y - h / 2, w, h };
  }
  const [width, height] = hitSizes[ultimate.profile.shape];
  const w = ultimate.spec.rangePx * width * 2;
  const h = ultimate.spec.rangePx * height * 2;
  return { x: point.x - w / 2, y: point.y - h / 2, w, h };
}

export function ultimateDuration(spec: UltimateSpec) {
  return Math.round(spec.durationMs * 60 / 1000);
}

export function pacedUltimateDuration(ultimate: PresidentUltimate, origin: UltimateOrigin) {
  const { spec, profile } = ultimate;
  const base = ultimateDuration(spec);
  const tempo = profile.tempo;
  if (!tempo || tempo.fixed) return base;
  const bounds = tempos[spec.primitive];
  const distance = origin.endX === undefined ? tempo.distance * spec.rangePx : Math.abs(origin.endX - origin.x);
  const budget = Math.ceil(distance / tempo.speed) + Math.min(14, 3 * spec.hits);
  return Math.min(base, Math.max(bounds.min, Math.min(bounds.max, budget)));
}
