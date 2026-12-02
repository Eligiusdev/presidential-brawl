import { Fighter, move } from '../combat/Fighter.js';
import { BODY_BUILD_PRESETS, makeColorRamp, SIGNATURE_TEMPLATES } from './presidents';
import type { UltimateSpec } from './presidentUltimates';
import type { AnatomicalProfile, BodyBuild, PresidentData, StageDef } from '../types/game';

type Design = {
  id: string; name: string; title: string; faction: string; mandate: string; weakness: string;
  suit: string; accent: string; skin: string; hair: string; build: BodyBuild;
  outfit: AnatomicalProfile['outfitStyle']; head: AnatomicalProfile['hatOrHair'];
  weapon: AnatomicalProfile['weaponType']; cape?: boolean; stats: PresidentData['stats'];
  moves: [string, string, string, string]; beats: [string, string, string, string];
  superName: string; primitive: UltimateSpec['primitive']; anchor: 'caster' | 'target' | 'center';
  shape: 'orb' | 'beam' | 'slash' | 'ground' | 'ring' | 'block';
  route: ReadonlyArray<readonly [number, number]>;
  reach: number; hits: number; description: string;
};

const designs: Design[] = [
  {id:'vena-lumbre', name:'Vena Lumbre', title:'Canciller del Umbral', faction:'Consulado del Umbral',
    mandate:'Corta el avance con orbes y encierra el salto.', weakness:'Pierde espacio si la presionan en corto.',
    suit:'#512d83', accent:'#c688fa', skin:'#9c674e', hair:'#ebe1ff', build:'lean', outfit:'robe', head:'tophat', weapon:'staff', cape:true,
    stats:{speed:3.8,weight:.89,jumpForce:13.9,power:.96}, moves:['Toque de lacre','Orbe de audiencia','Cúpula ascendente','Sello rasante'],
    beats:['punta','orbe pausa orbe','alto arco','suelo'], superName:'Cláusula del Umbral', primitive:'spawnZone', anchor:'target',
    shape:'block', route:[[-.52,.15],[.52,.15],[.52,-.5],[-.52,-.5],[0,0]], reach:225,hits:3,description:'Cuatro sellos dibujan un rectángulo y la marca central lo cierra.'},
  {id:'aurel-brezal', name:'Aurel Brezal', title:'Regente del Faro', faction:'Custodia del Faro',
    mandate:'Domina el suelo con golpes pesados que cubren sus flancos.', weakness:'Sus golpes tienen recuperación larga.',
    suit:'#18565e', accent:'#ffd06b', skin:'#b47856', hair:'#283b2f', build:'heavy', outfit:'armored', head:'helmet', weapon:'gavel',
    stats:{speed:3.15,weight:1.25,jumpForce:11.8,power:1.16}, moves:['Maza de bronce','Doble aldabón','Campanario','Base firme'],
    beats:['martillo','martillo pausa retorno','gancho','bajo martillo'], superName:'Audiencia de Bronce', primitive:'arenaEffect', anchor:'caster',
    shape:'ring',route:[[0,0],[.3,0],[-.4,0],[.78,.12]],reach:240,hits:3,description:'Tres pulsos salen del regente y alternan entre sus dos flancos.'},
  {id:'nera-veloz', name:'Nera Veloz', title:'Correo de la Altura', faction:'Cartógrafos del Cielo',
    mandate:'Entra y sale con desplazamientos y ataques en altura.', weakness:'El bajo peso hace que salga despedida antes.',
    suit:'#176873', accent:'#6af5e4', skin:'#85563c', hair:'#ff7d5e', build:'lean', outfit:'tactical', head:'ponytail', weapon:'claws',
    stats:{speed:5.05,weight:.82,jumpForce:15.7,power:.87},moves:['Ala de cobre','Cruce del correo','Impulso alisio','Giro en falso'],
    beats:['toque punta','cruce retorno','carga alto','reverso bajo'],superName:'Ruta sin Escalas',primitive:'dashStrike',anchor:'caster',
    shape:'slash',route:[[.12,.05],[.38,-.68],[.85,-.54],[1.23,.12]],reach:258,hits:3,description:'Una trayectoria ascendente cambia de altura y remata por delante.'},
  {id:'iora-carbona', name:'Iora Carbona', title:'Mariscala de Ceniza', faction:'Forja de la Linde',
    mandate:'Abre espacio con golpes amplios y cierra el aterrizaje.', weakness:'Le cuesta perseguir a rivales móviles.',
    suit:'#823a39', accent:'#ff9569', skin:'#c78a6e', hair:'#222027', build:'titan', outfit:'armored', head:'beret', weapon:'axe',cape:true,
    stats:{speed:3.35,weight:1.15,jumpForce:12.8,power:1.1},moves:['Codo de fragua','Corte de hollín','Chispa vertical','Escoria viva'],
    beats:['alto','barrido alto','martillo gancho','suelo barrido'],superName:'Falla de la Linde',primitive:'spawnZone',anchor:'center',
    shape:'ground',route:[[0,.2],[-.34,.34],[.34,.34],[-.85,.1],[.85,.1]],reach:255,hits:4,description:'Grietas alternadas se abren desde el centro hacia las orillas.'},
  {id:'vale-mareo', name:'Vale Mareo', title:'Custodio del Arrecife', faction:'Asamblea de Bajamar',
    mandate:'Traza arcos y castiga aproximaciones previsibles.', weakness:'Sus tiros viajan por huecos que un rival paciente puede cruzar.',
    suit:'#254774', accent:'#89d7fb', skin:'#c7834c', hair:'#a4d4df', build:'athletic', outfit:'leather', head:'bicorne_hair', weapon:'saber',
    stats:{speed:4.05,weight:.97,jumpForce:13.6,power:.98},moves:['Punta de marea','Arco del arrecife','Vela al viento','Rasante de espuma'],
    beats:['punta','arco pausa onda','alto punta','suelo reverso'],superName:'Rosario de Boyas',primitive:'spawnProjectile',anchor:'caster',
    shape:'orb',route:[[.12,-.25],[.34,.06],[.6,-.52],[.9,-.15],[1.19,-.48]],reach:280,hits:4,description:'Cinco boyas de luz rebotan hacia delante a alturas alternas.'},
  {id:'mira-runa', name:'Mira Runa', title:'Árbitra de Prismas', faction:'Liga de los Prismas',
    mandate:'Castiga el mal espaciado con estocadas precisas.', weakness:'Los ataques rectos exigen apuntar a la altura correcta.',
    suit:'#503576', accent:'#f297df', skin:'#754430', hair:'#faf1bd', build:'athletic', outfit:'gala', head:'fedora',weapon:'baton',
    stats:{speed:4.25,weight:.94,jumpForce:13.4,power:1.03},moves:['Punta prismática','Destello recto','Refracción alta','Retorno facetado'],
    beats:['punta alto','rayo pausa punta','gancho punta','retorno'],superName:'Ángulos de Espejo',primitive:'spawnProjectile',anchor:'target',
    shape:'beam',route:[[0,-.5],[.6,.28],[-.6,.28],[0,-.5]],reach:214,hits:3,description:'Tres haces triangulan la zona marcada y dejan ventanas laterales.'},
  {id:'bram-junco', name:'Bram Junco', title:'Brazo de la Comuna', faction:'Comuna de los Juncos',
    mandate:'Acorta la distancia y encadena impactos corporales.', weakness:'No tiene proyectiles para responder desde lejos.',
    suit:'#425b2f', accent:'#bbef7f', skin:'#a3654c', hair:'#28242c', build:'heavy', outfit:'tactical', head:'cap',weapon:'gloves',
    stats:{speed:4.32,weight:1.09,jumpForce:12.1,power:1.08},moves:['Nudillo de junco','Acometida de ronda','Gancho de guardia','Tropiezo y vuelta'],
    beats:['toque toque','carga carga martillo','gancho alto','bajo cruce'],superName:'Marcha de la Comuna',primitive:'spawnEntity',anchor:'caster',
    shape:'block',route:[[.1,.14],[.42,.14],[.73,.14],[1.08,.14]],reach:260,hits:3,description:'Una fila de estandartes de madera avanza por la plataforma inferior.'},
  {id:'sibil-orla', name:'Sibil Orla', title:'Notaria de las Estrellas', faction:'Archivo de las Orlas',
    mandate:'Controla entradas lentas con ataques retardados.', weakness:'Los huecos entre ataques dejan ventanas de castigo.',
    suit:'#253365', accent:'#f9ae80', skin:'#97634f', hair:'#9676ce', build:'titan',outfit:'robe',head:'wild',weapon:'staff',cape:true,
    stats:{speed:3.55,weight:1.04,jumpForce:14.2,power:.95},moves:['Margen de tinta','Orbe demorado','Notación celeste','Pie de página'],
    beats:['toque alto','orbe pausa rayo','arco gancho','pausa suelo pausa suelo'],superName:'Ascenso de las Orlas',primitive:'arenaEffect',anchor:'center',
    shape:'orb',route:[[-.68,.4],[-.33,.15],[0,-.56],[.34,.15],[.68,.4]],reach:250,hits:4,description:'Una curva luminosa recorre los balcones y corona el centro.'},
];

const books = new Map(designs.map(({id,moves,beats,stats}) => [id,
  new Fighter({
    jab:move(moves[0],beats[0]), neutral:move(moves[1],beats[1]),
    up:move(moves[2],beats[2],{hop:{t:1,vy:-stats.jumpForce-2}}), down:move(moves[3],beats[3]),
  }),
]));
export const betaMovesFor = (id:string) => books.get(id) ?? null;

const definitions = new Map(designs.map(d => [d.id, {
  spec: {id:`ult_${d.id}`,name:d.superName,primitive:d.primitive,damage:29,knockback:690,rangePx:d.reach,
    durationMs:1250,hits:d.hits,colors:[d.accent,d.suit] as const,vfxKey:d.id,pattern:d.id},
  profile: {anchor:d.anchor,shape:d.shape,route:d.route,description:d.description,flags:[] as const},
}]));
export const betaUltimateFor = (id:string) => definitions.get(id);

export const CUMBRE_BETA_FIGHTERS = designs.map((d, i) => ({
  id:d.id, name:d.name, title:d.title, era:'Cumbre ficticia', role:d.faction, taunt:'Que empiece la audiencia.',
  stats:d.stats, ultimateId:`ult_${d.id}`, signatureType:d.weapon==='staff'?'pulse':d.weapon==='saber'?'fencing':'breaker',
  sigName:d.moves[1], sig:SIGNATURE_TEMPLATES.breaker,
  palette:{skin:makeColorRamp(d.skin),suit:makeColorRamp(d.suit),accent:makeColorRamp(d.accent),
    hair:d.hair,hairShadow:'#28243a',boots:'#202238'},
  anatomy:{...BODY_BUILD_PRESETS[d.build],bodyBuild:d.build,outfitStyle:d.outfit,hasCapeOrCoat:Boolean(d.cape),
    capeColor:d.cape?d.suit:undefined,capeShadow:d.cape?'#252131':undefined,weaponType:d.weapon,hatOrHair:d.head,
    tieOrSash:i%2===0?'tactical':'gold_sash',glasses:false,holster:false,kneepads:i%2===0,
    face:{faceShape:i%3===0?'angular':i%3===1?'broad':'oval',eyeStyle:i%3===1?'visor':'sharp',
      eyeColor:d.accent,noseStyle:'small',mouthStyle:i%2===0?'calm':'serious',facialHair:'none'}},
  ult:{name:d.superName,cry:d.superName.toUpperCase(),sigDesc:d.mandate,ultDesc:d.description,dodgeTip:'Sal de la trayectoria marcada o esquiva en el momento del impacto.'},
  mandate:d.mandate,weakness:d.weakness,moves:d.moves,
} satisfies PresidentData & {mandate:string;weakness:string;moves:Design['moves']}));

export const CUMBRE_BETA_STAGES: StageDef[] = [
  { id:'cumbre-beta-archivo',name:'Archivo del Lucero',country:'Cumbre ficticia',city:'Lucero',
    main:{x:400,y:590,w:640,h:78},plats:[{x:280,y:454,w:194},{x:966,y:454,w:194},{x:627,y:331,w:186}],
    palette:{skyTop:'#17143a',skyBottom:'#a15a9f',platformMain:'#49306e',platformTop:'#af75d0',platformTrim:'#ffd198',
      floatMain:'#524271',floatTop:'#b998db',ambientTint:'rgba(159,103,232,.12)'},
    hazard:'bell',hazardName:'',hazardMsg:'',hazardDur:0 },
  { id:'cumbre-beta-faro',name:'Faro de la Bruma',country:'Cumbre ficticia',city:'Bruma',
    main:{x:400,y:590,w:640,h:78},plats:[{x:421,y:466,w:220},{x:799,y:466,w:220},{x:612,y:359,w:216}],
    palette:{skyTop:'#092f4e',skyBottom:'#2e9295',platformMain:'#263c56',platformTop:'#6eafb6',platformTrim:'#f1ca7c',
      floatMain:'#2d4e64',floatTop:'#93c6be',ambientTint:'rgba(77,215,206,.12)'},
    hazard:'bell',hazardName:'',hazardMsg:'',hazardDur:0 },
];
