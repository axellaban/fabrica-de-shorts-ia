// =====================================================================================================================
// personaje.js — el dibujante de personajes (Canvas2D) del motor de shorts animados.
//
// Módulo ES sin dependencias. Pinta UN personaje de cabeza redonda en un CanvasRenderingContext2D; el motor 3D usa el
// resultado como textura de una tarjeta. Todo es función pura de (aspecto, estado): ni relojes, ni azar sin semilla,
// ni filtros, ni sombras, ni imágenes. Solo trazos y rellenos de color plano.
//
// LIENZO DE DISEÑO: 900 x 1100 unidades. x = 450 es el eje del personaje; las suelas pisan en y = 1060; un adulto de
// pie mide ~860 u (coronilla en y ≈ 200). Quien llama ya ha hecho ctx.setTransform(k,0,0,k,0,0) y clearRect: aquí no
// se limpia el lienzo ni se toca la transformación base (todo va entre save/restore).
//
// El personaje mira de frente y un poco hacia la DERECHA. «izq» y «der» son SIEMPRE los lados del lienzo (der = x
// mayor = el lado hacia el que mira), no la anatomía: si el motor voltea la tarjeta, se voltean con ella.
//
// ---------------------------------------------------------------------------------------------------------------------
// API
//   LIENZO                                 { ancho, alto, cx, suelo, altura }
//   EXPRESIONES, POSES, SOMBREROS, PELOS, PATRONES, OBJETOS      listas de nombres válidos
//   crearAspecto(def)                      rellena valores por defecto → aspecto completo (objeto plano, serializable)
//   variante(aspectoBase, semilla)         otro aspecto parecido, determinista con la semilla (multitudes)
//   dibujarPersonaje(ctx, aspecto, estado) pinta. PURA.
//   anclas(aspecto, estado)                puntos (unidades de diseño) para enganchar cosas:
//                                          { coronilla, cabeza, ojos, boca, pecho, manoIzq, manoDer, pies } + { tope }
//                                          (tope = punto más alto contando el sombrero)
//
// Los nombres se aceptan con o sin tildes/eñes y en mayúsculas o minúsculas ('guiño' = 'guino', 'señalar' = 'senalar',
// 'moño' = 'mono', 'túnica' = 'tunica'). Un nombre desconocido cae en el valor por defecto (nunca lanza).
//
// ---------------------------------------------------------------------------------------------------------------------
// ASPECTO (lo estático). crearAspecto acepta cualquier subconjunto.
//   piel: '#ffffff'            relleno de la cabeza
//   tinta: '#2a1a2e'           contorno (ciruela oscuro) de todo
//   cuerpo: 'tubo'|'tunica'    'tubo': alubia corta y dos piernas de palo; 'tunica': la ropa llega casi al suelo y
//                              asoman los pies
//   ancho: 1                   anchura del cuerpo (0.8 flaco … 1.3 gordo)
//   talla: 1                   [extra] largo de torso y piernas (0.7 niño … 1.1 alto); la cabeza no cambia de tamaño
//   ropa: {
//     color: '#c0392b', color2: '#f1c40f',
//     patron: 'liso'           'liso' | 'franjas' (horizontales, color2) | 'rayas' (verticales, color2) |
//                              'rombos' (acolchado, líneas en tono oscuro del color) | 'cuadros' (color2) |
//                              'puntos' (color2; tachuelas de brigantina) | 'escamas' (armadura) |
//                              'traje' (solapas; color2 = camisa) | 'peto' (color2 = peto sobre camisa color) |
//                              'botones' (color2) | 'remiendos' (color2) |
//                              [extra] 'mitades' (media prenda en color2) | 'chaleco' (color2 sobre camisa color) |
//                              'delantal' (color2) | 'banda' (banda cruzada color2)
//     cinturon: null|'#color'  cinturón con hebilla
//     cuello: null|'#color'    cuello de camisa (dos solapitas bajo la barbilla)
//     corbata: null|'#color'
//     letra: null|'K'          letra (o texto muy corto) en el pecho, en color2
//   }
//   brazos: '#231a2b'          [extra] color de los brazos y las manos (palos casi negros)
//   piernas: '#231a2b', pies: '#231a2b'
//   sombrero: null|nombre      ver SOMBREROS. colorSombrero / colorSombrero2: si faltan, los propios de cada sombrero
//                              (color2 = banda, visera, pluma, pompón… según el sombrero)
//   pelo: null|nombre          ver PELOS. colorPelo: '#4a3020'
//   gafas: null|'redondas'|'cuadradas'|'sol'
//   barba: null|'corta'|'larga'|'perilla', bigote: null|'fino'|'grande', colorBarba (por defecto, colorPelo)
//   cejas: 'normal'|'gruesas', pestanas: false
//   variantes: { sombreros: [...], pelos: [...], colores: ['#…'] }   opcional: de dónde saca variante(); en las listas
//                              de sombreros y pelos vale null («sin»).
//
// ESTADO (lo que cambia en el tiempo). Todo opcional.
//   expresion: 'neutro'        ver EXPRESIONES
//   boca: 0                    0..1 apertura al HABLAR (0 = la boca propia de la expresión)
//   parpadeo: 0                0..1 (1 = ojos cerrados)
//   mira: [0, 0]               −1..1 en x e y: desplaza los rasgos dentro de la cabeza (tres cuartos) y la mirada
//   pose: 'abajo', poseDe: null, poseK: 1    pose actual, anterior y mezcla 0..1 (interpola manos y codos)
//   t: 0                       segundos, para lo cíclico (saludo, tecleo, lágrimas, espiral, respiración, llama, bandera)
//   anda: 0, paso: 0           anda 0..1 = cuánto camina; paso = fase 0..1 del ciclo (piernas y brazos alternos)
//   agachado: 0                0..1
//   inclinacion: 0             grados (−30..30): + hacia delante (derecha), − hacia atrás; la cabeza acompaña a medias
//   espaldas: false            visto por detrás: sin cara, pelo y sombrero por detrás
//   objeto: null, mano: 'der'  objeto en la mano (ver OBJETOS) y en cuál. `mano` decide también el brazo que actúa en
//                              las poses de un solo brazo (sostener, saludar, pensar, llamar, alto, rascar).
//   colorObjeto: null          cambia el color principal del objeto
//
// EXPRESIONES  las 14 de la casa: neutro, contento, risa (ojos en arco, boca abierta), sorpresa (ojos de círculo con
//   pupila, boca en o), miedo, enfado, triste, pensativo, sospecha (párpados a medias, mirada de lado), dormido (respira
//   con t), guino, pillo, llorando (lágrimas con t), mareado (espirales con t). Extras: serio (el gesto «de párpado
//   caído» de la referencia), grito, asco, dolor, aburrido, orgulloso, nervioso, codicia (ojos de $).
//   Con boca > 0 cada una abre SU boca de habla (la contenta enseña dientes, la triste se arquea, la del susurro es chica).
// POSES  abajo, jarras, senalar (el brazo del lado al que mira: el derecho, o el izquierdo si mira[0] < −0.25), arriba,
//   sostener, teclear (con t), empujar, cruzados, saludar (con t), pensar (mano a la barbilla), encoger, taparse,
//   celebrar (con t), atras. Extras: ofrecer, llamar (mano a la oreja), frotar (con t), rascar (con t), alto, abrir.
//   Con anda > 0 los brazos que cuelgan se balancean; al mezclar dos poses se interpolan mano y codo.
// OBJETOS  largos, que siguen al brazo (espada, lanza, antorcha, bandera, martillo: derechos en guardia, tendidos al
//   señalar o empujar); los que cuelgan de la mano (saco, maletin, cubo) y los que se enseñan (escudo, moneda, billete,
//   telefono, portatil, libro, taza, llave, pergamino, lupa, megafono). El portátil se ve de canto en la pose 'teclear'
//   y de frente, enseñando la pantalla, en las demás. La antorcha y la bandera se mueven con t.
// LO QUE NO SE SALE  todo cabe en el lienzo: si una mano (o lo que lleva) fuese a salirse, el brazo se encoge; la lanza,
//   la espada y el asta de la bandera se acortan contra el borde. Por eso `inclinacion` está limitada a ±30°.
// CAPAS  de frente: melena/coleta, brazos a la espalda, piernas, torso y ropa, brazos, cabeza (pelo, sombrero y cara,
//   con las cejas siempre encima) y, lo último, las manos que tapan la cara. De espaldas, al revés.
// RENDIMIENTO  medido en Chrome, rasterizado por software, lienzo de 900 x 1100: 0,3 – 1 ms por personaje (2 ms el peor
//   caso, túnica de escamas); a 450 x 550, algo más de la mitad. `anclas` cuesta ~1 µs.
//
// Créditos: las proporciones y varias ideas de construcción (contorno superelíptico de la cabeza, anillo de tinta de
// grosor variable, trazo afilado de las cejas) salen del estudio y de `toon.ts` de la skill pública «claude-animated-
// shorts» de Mr omi (MIT). El código está reescrito para este contrato.
// =====================================================================================================================

export const LIENZO = Object.freeze({ ancho: 900, alto: 1100, cx: 450, suelo: 1060, altura: 860 });

// ---------------------------------------------------------------------------------------------------------------------
// Medidas de diseño
// ---------------------------------------------------------------------------------------------------------------------
const CX = 450, SUELO = 1060;
const CW = 268, CH = 252;                 // cabeza: ancho x alto (un pelín más ancha que alta)
const CA = CW / 2, CB = CH / 2;
const U = CW / 100;                       // 1 % del ancho de la cabeza: la unidad de los rasgos
const N_SUP = 1.95, N_INF = 2.2, HUEVO = -0.07; // superelipse: coronilla, mandíbula y estrechamiento de la barbilla
const G = 12.6;                           // contorno principal (≈ 4,7 % del ancho de la cabeza)
const G2 = 11;                            // sombreros, pelo, objetos
const G3 = 5.5;                           // costuras y líneas interiores
const G_BRAZO = 18.5, G_PIERNA = 17, R_MANO = 17, G_PIE = 20, L_PIE = 46;
const L_BRAZO = 250;
const Y_SOMB = -0.5 * CB;                 // altura (local a la cabeza) a la que se asienta un sombrero
const BOCA_DENTRO = '#5a1e28', LENGUA = '#e8707c', BLANCO = '#ffffff', LAGRIMA = '#7fd0ff';
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const DETRAS = 0, LADO = 1, FRENTE = 2, CARA = 3; // capas de un brazo

// ---------------------------------------------------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------------------------------------------------
const limitar = (x, a, b) => (x < a ? a : x > b ? b : x);
const mezclar = (a, b, t) => a + (b - a) * t;
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const color = (v, d) => (typeof v === 'string' && v ? v : d);

const _claves = new Map();
/** nombre normalizado: minúsculas, sin tildes ni eñes, espacios y guiones como '_' */
function clave(v) {
  if (typeof v !== 'string') return '';
  let k = _claves.get(v);
  if (k === undefined) {
    k = v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/[\s-]+/g, '_');
    if (_claves.size > 500) _claves.clear();
    _claves.set(v, k);
  }
  return k;
}
const tiene = (tabla, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(tabla, k);
const elegir = (v, tabla, def) => { const k = clave(v); return tiene(tabla, k) ? k : def; };

const _rgb = new Map();
function rgb(c) {
  let v = _rgb.get(c);
  if (v) return v;
  let h = String(c).trim().replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  v = h.length >= 6 && Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [128, 128, 128];
  if (_rgb.size > 500) _rgb.clear();
  _rgb.set(c, v);
  return v;
}
const h2 = (v) => { const n = limitar(Math.round(v), 0, 255); return (n < 16 ? '0' : '') + n.toString(16); };
const aHex = (r, g, b) => '#' + h2(r) + h2(g) + h2(b);
const _mez = new Map();
/** mezcla de dos colores #hex */
function mezcla(a, b, t) {
  const k = a + b + t;
  let v = _mez.get(k);
  if (v) return v;
  const A = rgb(a), B = rgb(b);
  v = aHex(mezclar(A[0], B[0], t), mezclar(A[1], B[1], t), mezclar(A[2], B[2], t));
  if (_mez.size > 800) _mez.clear();
  _mez.set(k, v);
  return v;
}
const claro = (c, t) => mezcla(c, '#ffffff', t);
const luz = (c) => { const v = rgb(c); return (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255; };

function aHsl(c) {
  const [R, Gc, B] = rgb(c).map((v) => v / 255), mx = Math.max(R, Gc, B), mn = Math.min(R, Gc, B), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === R ? (Gc - B) / d + (Gc < B ? 6 : 0) : mx === Gc ? (B - R) / d + 2 : (R - Gc) / d + 4;
  return [h * 60, s, l];
}
function deHsl(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return aHex(f(0), f(8), f(4));
}

/** azar determinista en [0, 1) a partir de una semilla entera y un índice */
function azar(semilla, k) {
  let h = (Math.imul(semilla | 0, 0x9e3779b1) ^ Math.imul((k + 1) | 0, 0x85ebca6b)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function entero(semilla) {
  if (typeof semilla === 'number' && Number.isFinite(semilla)) return Math.round(semilla * 7919) | 0;
  const s = String(semilla);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h | 0;
}

/** aplica una matriz afín [a,b,c,d,e,f] (la de canvas) a un punto */
const ap = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];

// ---------------------------------------------------------------------------------------------------------------------
// Tablas
// ---------------------------------------------------------------------------------------------------------------------

// --- Expresiones. Unidades: u = 1 % del ancho de la cabeza. Cejas [interior, exterior] (+ = abajo).
// ojo: { t: tipo, c: corte del párpado 0..1, inc: caída del párpado (grados; + = hacia la nariz, enfado), e: escala }
const OV = (c = 0, inc = 0, e = 1) => ({ t: 'ovalo', c, inc, e });
const HN = { w: 21, sup: 4, inf: 9.5, dientes: true, lengua: true };                       // boca de habla neutra
const HF = { w: 24, sup: -1.5, inf: 12, dientes: true, lengua: true }; // feliz
const HT = { w: 16, sup: 7, inf: 3.5 };                       // triste
const HE = { w: 21, sup: 5.5, inf: 7, dientes: true };        // enfadada
const HO = { w: 9.5, sup: 5, inf: 6 };                          // en «o»
const EXP = {
  neutro: { ojos: OV(), cejas: [0, -1.2], boca: { t: 'raya', w: 10, g: -0.5 }, habla: HN },
  contento: { ojos: OV(), cejas: [-2.5, -3.2], boca: { t: 'curva', w: 17, c: 5 }, habla: HF },
  risa: { ojos: { t: 'arco' }, cejas: [-3, -4.5], boca: { t: 'abierta', w: 25, sup: -1.5, inf: 13, dientes: true, lengua: true }, habla: HF },
  sorpresa: { ojos: { t: 'circulo', r: 10.5, p: 3 }, cejas: [-8.5, -8.5], arq: 3.2, boca: { t: 'abierta', w: 11, sup: 6.5, inf: 8 }, habla: HO },
  miedo: { ojos: { t: 'circulo', r: 10, p: 2.1 }, cejas: [-7.5, 1.5], boca: { t: 'dientes', w: 23, h: 10.5 }, habla: { w: 15, sup: 6, inf: 5, dientes: true } },
  enfado: { ojos: OV(0.22, 14), cejas: [5.5, -3.8], alza: 3.2, boca: { t: 'curva', w: 14, c: -4.5 }, habla: HE },
  triste: { ojos: OV(0.26, -14), mirada: [0, 0.5], cejas: [-5.5, 3], boca: { t: 'curva', w: 12, c: -4 }, habla: HT, ladeo: 3, baja: 2 },
  pensativo: { ojos: OV(), mirada: [0.55, -0.8], cejaI: [1.5, 0.5], cejaD: [-4.5, -6.5], boca: { t: 'raya', w: 8, g: -1.6, dx: 3 }, habla: HN },
  sospecha: { ojos: OV(0.5), mirada: [0.95, 0], cejaI: [3.2, 1.2], cejaD: [-0.5, -3.5], alza: 2, boca: { t: 'raya', w: 9, g: 0.8 }, habla: { w: 10, sup: 2, inf: 5 } },
  dormido: { ojos: { t: 'valle' }, cejas: [1, 2.5], boca: { t: 'pico' }, habla: HO, ladeo: 6, baja: 3, respira: true },
  guino: { ojoI: OV(), ojoD: { t: 'arco' }, cejaI: [-3, -4], cejaD: [2.5, 0.5], boca: { t: 'curva', w: 16, c: 5, g: -2.5 }, habla: HF },
  pillo: { ojos: OV(0.38, 8), mirada: [0.5, 0], cejaI: [4.5, -1.5], cejaD: [-2, -6], alza: 1.5, boca: { t: 'curva', w: 15, c: 3.5, g: -4.5 }, habla: { w: 14, sup: -1, inf: 7, dientes: true } },
  llorando: { ojos: { t: 'aprieto' }, cejas: [-6.5, 3], boca: { t: 'abierta', w: 18, sup: 9, inf: 3.5, lengua: true }, habla: { w: 18, sup: 9, inf: 4, lengua: true }, lagrimas: true, baja: 1 },
  mareado: { ojos: { t: 'espiral' }, cejaI: [-3.5, 2], cejaD: [2, -3.5], boca: { t: 'onda', w: 18 }, habla: HN, mareo: true },
  // --- extras
  serio: { ojos: OV(0.3), cejas: [1.5, 0], alza: 2, boca: { t: 'raya', w: 11, g: 0 }, habla: HN },
  grito: { ojos: OV(0.2, 16), cejas: [6, -4], alza: 2.5, boca: { t: 'abierta', w: 25, sup: 9, inf: 12, dientes: true, lengua: true }, habla: { w: 25, sup: 9, inf: 12, dientes: true, lengua: true } },
  asco: { ojoI: OV(0.55), ojoD: OV(0.35, 10), cejaI: [4, 0], cejaD: [-2.5, -4.5], boca: { t: 'onda', w: 14, lengua: true }, habla: HT },
  dolor: { ojos: { t: 'aprieto' }, cejas: [-5.5, 3], boca: { t: 'dientes', w: 22, h: 11 }, habla: { w: 16, sup: 5, inf: 5, dientes: true } },
  aburrido: { ojos: OV(0.58), mirada: [0, 0.15], cejas: [-0.5, 0.5], alza: -1.5, boca: { t: 'raya', w: 12, g: 1.2, dx: -1 }, habla: { w: 10, sup: 2, inf: 5 } },
  orgulloso: { ojos: { t: 'valle' }, cejas: [-4, -5.5], boca: { t: 'curva', w: 14, c: 4, g: -2.8 }, habla: { w: 14, sup: -1, inf: 7, dientes: true }, ladeo: -5, baja: -1.5 },
  nervioso: { ojos: OV(0, 0, 0.8), cejas: [-5.5, 2], boca: { t: 'dientes', w: 24, h: 10.5 }, habla: { w: 16, sup: 3, inf: 6, dientes: true } },
  codicia: { ojos: { t: 'dolar' }, cejas: [-5, -6], boca: { t: 'abierta', w: 24, sup: -2, inf: 11, dientes: true }, habla: HF },
};
export const EXPRESIONES = Object.freeze(Object.keys(EXP));

// --- Poses. Cada brazo: mano [x, y] y codo [x, y] respecto a su hombro, en largos de brazo; x positiva = hacia fuera
// (con abs: true, x positiva = hacia la derecha del lienzo, para las poses que apuntan hacia donde mira).
const br = (mx, my, cx, cy, capa, extra) => Object.assign({ mx, my, cx, cy, capa, abs: false, cuelga: 0, bal: 0, sube: 0, obj: 10, mov: null }, extra);
const B_ABAJO = br(0.22, 0.94, 0.16, 0.46, LADO, { cuelga: 1, bal: 1, obj: 8 });
const B_ABAJO_OBJ = br(0.4, 0.86, 0.3, 0.4, LADO, { cuelga: 1, bal: 0.4, obj: 4 });
const POSE = {
  abajo: { ambos: B_ABAJO },
  jarras: { ambos: br(0.12, 0.6, 0.48, 0.24, LADO, { obj: 30 }) },
  senalar: { actor: br(0.97, -0.1, 0.5, -0.02, LADO, { obj: 80 }), otro: B_ABAJO, haciaMirada: true },
  arriba: { ambos: br(0.5, -0.86, 0.34, -0.38, LADO, { obj: 4 }) },
  sostener: { actor: br(0.5, 0.16, 0.14, 0.46, FRENTE, { obj: 12 }), otro: B_ABAJO },
  teclear: { d: br(0.5, 0.44, 0.1, 0.48, FRENTE, { abs: true, mov: 'teclas' }), i: br(0.8, 0.46, 0.4, 0.42, FRENTE, { abs: true, mov: 'teclas' }) },
  empujar: { d: br(0.95, 0.04, 0.48, 0.1, LADO, { abs: true, obj: 75 }), i: br(1.02, 0.1, 0.5, 0.18, FRENTE, { abs: true, obj: 75 }) },
  cruzados: { d: br(-0.5, 0.3, 0.04, 0.42, FRENTE), i: br(-0.5, 0.37, 0.04, 0.46, FRENTE) },
  saludar: { actor: br(0.6, -0.66, 0.44, 0.02, LADO, { mov: 'saludo', obj: 6 }), otro: B_ABAJO },
  pensar: { actor: br(-0.1, -0.1, 0.26, 0.36, CARA, { obj: 20 }), otro: br(-0.66, 0.42, -0.02, 0.5, FRENTE) },
  encoger: { ambos: br(0.66, 0.26, 0.3, 0.4, LADO, { sube: 14, obj: 0 }) },
  taparse: { ambos: br(-0.11, -0.58, 0.34, -0.02, CARA) },
  celebrar: { ambos: br(0.62, -0.8, 0.42, -0.28, LADO, { mov: 'festejo', obj: -4 }) },
  atras: { ambos: br(-0.16, 0.66, 0.26, 0.38, DETRAS) },
  // --- extras
  ofrecer: { d: br(0.66, 0.3, 0.22, 0.44, FRENTE, { abs: true, obj: 20 }), i: br(0.92, 0.36, 0.46, 0.4, FRENTE, { abs: true, obj: 20 }) },
  llamar: { actor: br(0.27, -0.56, 0.5, 0.02, CARA, { obj: -8 }), otro: B_ABAJO },
  frotar: { ambos: br(-0.25, 0.36, 0.14, 0.44, FRENTE, { mov: 'frote' }) },
  rascar: { actor: br(0.27, -0.84, 0.52, -0.3, CARA, { mov: 'rasca' }), otro: B_ABAJO },
  alto: { actor: br(0.86, -0.26, 0.46, 0.06, LADO, { obj: 0 }), otro: B_ABAJO },
  abrir: { ambos: br(0.92, 0.08, 0.46, 0.1, LADO, { obj: 30 }) },
};
const B_SENALAR_OBJ = br(0.6, -0.06, 0.28, 0.14, LADO, { obj: 80 });
export const POSES = Object.freeze(Object.keys(POSE));

// --- Sombreros: [color, color2] propios y altura sobre el centro de la cabeza (para el ancla `tope`); ala = baja las cejas
const SOMB = {
  casco: { c: ['#aeb6c0', '#77818e'], tope: 168, ala: true },
  yelmo: { c: ['#aeb6c0', '#c0392b'], tope: 222, ala: true },
  corona: { c: ['#f2c230', '#d63a3a'], tope: 180, ala: false },
  capucha: { c: ['#6b4a34', '#4e3525'], tope: 174, ala: false },
  gorra: { c: ['#2f6fb5', '#234f86'], tope: 148, ala: true },
  chistera: { c: ['#2e2836', '#b23a48'], tope: 254, ala: true },
  visera: { c: ['#2e9e5b', '#2e2836'], tope: 126, ala: true },
  turbante: { c: ['#f1ede4', '#d63a3a'], tope: 196, ala: true },
  gorro: { c: ['#c0392b', '#f1ede4'], tope: 207, ala: true },
  sombrero: { c: ['#b98a52', '#5b3a26'], tope: 173, ala: true },
  casco_obra: { c: ['#f5c518', '#d9a90f'], tope: 145, ala: true },
  cinta: { c: ['#f1ede4', '#d63a3a'], tope: 126, ala: false },
  bonete: { c: ['#7a2e3a', '#e2b23c'], tope: 178, ala: true },
  // --- extras
  boina: { c: ['#34304a', '#34304a'], tope: 190, ala: true },
  cocinero: { c: ['#ffffff', '#e9e6df'], tope: 249, ala: true },
  policia: { c: ['#2b3f6b', '#1c2a4a'], tope: 171, ala: true },
  birrete: { c: ['#2e2836', '#f2c230'], tope: 186, ala: true },
  auriculares: { c: ['#3a3f4b', '#e74c3c'], tope: 150, ala: false },
};
export const SOMBREROS = Object.freeze(Object.keys(SOMB));

// pelos: altura de lo más alto sobre el centro de la cabeza (para el ancla `tope`)
const PELO = { corto: 141, largo: 141, rizado: 178, mono: 204, coleta: 141, flequillo: 141, calvo: 133, pincho: 182, tupe: 190 };
export const PELOS = Object.freeze(Object.keys(PELO));
const PELO_COLORES = ['#4a3020', '#2b2227', '#7a4a22', '#b8792e', '#d9b25c', '#8c8f96', '#a33c22'];

const PATRON = { liso: 1, franjas: 1, rayas: 1, rombos: 1, cuadros: 1, puntos: 1, escamas: 1, traje: 1, peto: 1, botones: 1, remiendos: 1, mitades: 1, chaleco: 1, delantal: 1, banda: 1 };
export const PATRONES = Object.freeze(Object.keys(PATRON));

// --- Objetos: tipo ('largo' sigue al brazo, 'cuelga' pende de la mano, 'plano' va derecho), color principal, escala e
// y lo que ocupa, para que no se corte en el borde del lienzo: márgenes m [izq, der, arriba, abajo] alrededor de la mano
// (la mano no se acerca más que eso al borde) o, en los largos, que giran, puntos pts [x, y, …] de su silueta mínima
const M_MANO = [24, 24, 24, 4];
const OBJ = {
  espada: { tipo: 'largo', c: '#e4ebf2', pts: [0, -98, 0, 46, -48, -26, 48, -26] },
  lanza: { tipo: 'largo', c: '#8a5a2b', firme: true, pts: [-24, -128, 24, -128, 0, 10] },
  escudo: { tipo: 'plano', c: '#b5352d', tapa: true, e: 1.05, m: [104, 104, 146, 150] },
  antorcha: { tipo: 'largo', c: '#8a5a2b', firme: true, pts: [0, -216, 0, 64, -48, -150, 48, -150] },
  bandera: { tipo: 'largo', c: '#c0392b', firme: true, pts: [0, -172, 86, -172, 86, -30, 0, 34] },
  moneda: { tipo: 'plano', c: '#f4c430', e: 1.3, m: [58, 58, 98, 22] },
  saco: { tipo: 'cuelga', c: '#c8a165', e: 1.12, m: [130, 130, 18, 260] },
  billete: { tipo: 'plano', c: '#7cc47a', e: 1.3, m: [64, 168, 122, 26] },
  boleto: { tipo: 'plano', c: '#fff1c9', e: 1.3, m: [64, 168, 122, 26] },   // boleto de lotería o entrada (sin «$»)
  maletin: { tipo: 'cuelga', c: '#7a4e2d', e: 1.12, m: [114, 114, 28, 168] },
  telefono: { tipo: 'plano', c: '#2b2633', e: 1.25, m: [44, 54, 140, 22] },
  portatil: { tipo: 'plano', c: '#b9c2cc', e: 1.15, m: [140, 140, 152, 36] },
  libro: { tipo: 'plano', c: '#9b2f3a', e: 1.2, m: [64, 80, 150, 26] },
  taza: { tipo: 'plano', c: '#f4f1ea', e: 1.3, m: [56, 108, 130, 14] },
  llave: { tipo: 'plano', c: '#f1c232', e: 1.3, m: [44, 86, 208, 18] },
  martillo: { tipo: 'largo', c: '#8c96a3', e: 1.15, pts: [-64, -220, 64, -220, 0, 64] },
  pergamino: { tipo: 'plano', c: '#f0deb0', e: 1.15, m: [36, 138, 188, 54] },
  lupa: { tipo: 'plano', c: '#6b4a2f', e: 1.3, m: [26, 128, 194, 28] },
  megafono: { tipo: 'plano', c: '#e74c3c', e: 1.4, m: [82, 134, 160, 28] },
  cubo: { tipo: 'cuelga', c: '#9aa7b4', e: 1.2, m: [76, 76, 12, 202] },
  bolsa: { tipo: 'cuelga', c: '#c9955a', e: 1.12, m: [110, 110, 30, 236] },   // bolsa de papel de comida para llevar
};
export const OBJETOS = Object.freeze(Object.keys(OBJ));

// ---------------------------------------------------------------------------------------------------------------------
// Aspecto
// ---------------------------------------------------------------------------------------------------------------------
const lista = (v, tabla) => (Array.isArray(v) ? v.map((x) => (x == null ? null : elegir(x, tabla, undefined))).filter((x) => x !== undefined) : []);

/** Rellena valores por defecto y devuelve un aspecto completo (objeto plano, serializable). */
export function crearAspecto(def) {
  const d = def || {}, r = d.ropa || {}, v = d.variantes;
  const sombrero = elegir(d.sombrero, SOMB, null);
  const colorPelo = color(d.colorPelo, '#4a3020');
  const cs = sombrero ? SOMB[sombrero].c : ['#aeb6c0', '#77818e'];
  return {
    piel: color(d.piel, '#ffffff'),
    tinta: color(d.tinta, '#2a1a2e'),
    cuerpo: clave(d.cuerpo) === 'tunica' ? 'tunica' : 'tubo',
    ancho: limitar(num(d.ancho, 1), 0.6, 1.5),
    talla: limitar(num(d.talla, 1), 0.6, 1.1),
    ropa: {
      color: color(r.color, '#c0392b'),
      color2: color(r.color2, '#f1c40f'),
      patron: elegir(r.patron, PATRON, 'liso'),
      cinturon: color(r.cinturon, null),
      cuello: color(r.cuello, null),
      corbata: color(r.corbata, null),
      letra: r.letra == null || r.letra === '' ? null : String(r.letra),
    },
    brazos: color(d.brazos, '#231a2b'),
    piernas: color(d.piernas, '#231a2b'),
    pies: color(d.pies, '#231a2b'),
    sombrero,
    colorSombrero: color(d.colorSombrero, cs[0]),
    colorSombrero2: color(d.colorSombrero2, cs[1]),
    pelo: elegir(d.pelo, PELO, null),
    colorPelo,
    gafas: elegir(d.gafas, { redondas: 1, cuadradas: 1, sol: 1 }, null),
    barba: elegir(d.barba, { corta: 1, larga: 1, perilla: 1 }, null),
    bigote: elegir(d.bigote, { fino: 1, grande: 1 }, null),
    colorBarba: color(d.colorBarba, colorPelo),
    cejas: clave(d.cejas) === 'gruesas' ? 'gruesas' : 'normal',
    pestanas: !!d.pestanas,
    variantes: v && typeof v === 'object'
      ? { sombreros: lista(v.sombreros, SOMB), pelos: lista(v.pelos, PELO), colores: Array.isArray(v.colores) ? v.colores.filter((c) => typeof c === 'string' && c) : [] }
      : null,
  };
}

/** ¿es un aspecto ya completo y con nombres válidos? (si no, se pasa por crearAspecto) */
const completo = (a) => a && a.ropa && tiene(PATRON, a.ropa.patron) && typeof a.ancho === 'number' && typeof a.talla === 'number' && a.tinta && a.piel && a.colorSombrero && a.colorBarba && a.brazos &&
  (a.sombrero === null || tiene(SOMB, a.sombrero)) && (a.pelo === null || tiene(PELO, a.pelo)) && (a.cuerpo === 'tubo' || a.cuerpo === 'tunica');

/**
 * Otro aspecto parecido al base (para multitudes), determinista con la semilla (número o texto).
 * Cambia: el color de la ropa (uno de `variantes.colores`, o si no hay, el del base con el tono corrido ±25° y algo de
 * luz), el sombrero y el pelo (entre los de `variantes.sombreros` / `variantes.pelos`; null vale «sin»), el color del
 * pelo (gama natural, solo si hay `variantes.pelos`), el ancho ±8 % y la talla ±4 %.
 */
export function variante(aspectoBase, semilla) {
  const b = crearAspecto(aspectoBase), s = entero(semilla), v = b.variantes || { sombreros: [], pelos: [], colores: [] };
  const o = { ...b, ropa: { ...b.ropa }, variantes: b.variantes ? { sombreros: [...v.sombreros], pelos: [...v.pelos], colores: [...v.colores] } : null };
  const de = (l, k) => l[Math.min(l.length - 1, Math.floor(azar(s, k) * l.length))];
  if (v.colores.length) o.ropa.color = de(v.colores, 1);
  else {
    const [h, sa, l] = aHsl(b.ropa.color);
    o.ropa.color = deHsl(h + (azar(s, 1) - 0.5) * 50, limitar(sa * (0.85 + 0.3 * azar(s, 2)), 0, 1), limitar(l + (azar(s, 3) - 0.5) * 0.16, 0.12, 0.88));
  }
  if (v.sombreros.length) {
    const propio = !b.sombrero || (b.colorSombrero === SOMB[b.sombrero].c[0] && b.colorSombrero2 === SOMB[b.sombrero].c[1]);
    o.sombrero = de(v.sombreros, 4);
    if (o.sombrero && propio) { o.colorSombrero = SOMB[o.sombrero].c[0]; o.colorSombrero2 = SOMB[o.sombrero].c[1]; }
  }
  if (v.pelos.length) {
    o.pelo = de(v.pelos, 5);
    o.colorPelo = de(PELO_COLORES, 6);
    if (b.colorBarba === b.colorPelo) o.colorBarba = o.colorPelo;
  }
  o.ancho = limitar(b.ancho * (1 + (azar(s, 7) - 0.5) * 0.16), 0.6, 1.5);
  o.talla = limitar(b.talla * (1 + (azar(s, 8) - 0.5) * 0.08), 0.6, 1.1);
  return o;
}

// ---------------------------------------------------------------------------------------------------------------------
// Estado y esqueleto (lo comparten dibujarPersonaje y anclas)
// ---------------------------------------------------------------------------------------------------------------------
function leerEstado(e) {
  e = e || {};
  const m = Array.isArray(e.mira) ? e.mira : [0, 0], paso = num(e.paso, 0);
  const objeto = e.objeto ? elegir(e.objeto, OBJ, null) : null;
  return {
    expresion: elegir(e.expresion, EXP, 'neutro'),
    boca: limitar(num(e.boca, 0), 0, 1),
    parpadeo: limitar(num(e.parpadeo, 0), 0, 1),
    mx: limitar(num(m[0], 0), -1, 1), my: limitar(num(m[1], 0), -1, 1),
    pose: elegir(e.pose, POSE, 'abajo'),
    poseDe: e.poseDe ? elegir(e.poseDe, POSE, null) : null,
    poseK: limitar(num(e.poseK, 1), 0, 1),
    t: num(e.t, 0),
    anda: limitar(num(e.anda, 0), 0, 1),
    paso: paso - Math.floor(paso),
    agachado: limitar(num(e.agachado, 0), 0, 1),
    inclinacion: limitar(num(e.inclinacion, 0), -30, 30),
    espaldas: !!e.espaldas,
    objeto,
    mano: clave(e.mano) === 'izq' ? 0 : 1,
    colorObjeto: color(e.colorObjeto, null),
  };
}

/** los dos brazos [izq, der] de una pose, ya resueltos (quién actúa, ajustes por objeto) */
function brazosDe(nombre, E) {
  const P = POSE[nombre], largo = E.objeto && OBJ[E.objeto].tipo === 'largo';
  let r;
  if (P.ambos) r = [P.ambos, P.ambos];
  else if (P.actor) {
    const lado = P.haciaMirada ? (E.mx < -0.25 ? 0 : 1) : E.mano;
    r = lado ? [P.otro, P.actor] : [P.actor, P.otro];
  } else r = [P.i, P.d];
  if (largo) {
    const m = E.mano;
    if (r[m] === B_ABAJO) r = m ? [r[0], B_ABAJO_OBJ] : [B_ABAJO_OBJ, r[1]];
    else if (nombre === 'senalar' && r[m] !== B_ABAJO) r = m ? [r[0], B_SENALAR_OBJ] : [B_SENALAR_OBJ, r[1]];
  }
  return r;
}

/** mano y codo de un brazo en el marco del cuerpo (u, respecto al hombro), con sus movimientos cíclicos */
function resolverBrazo(b, s, L, t, out) {
  const kx = b.abs ? 1 : s;
  let mx = b.mx * L * kx, my = b.my * L, cx = b.cx * L * kx, cy = b.cy * L;
  if (b.mov === 'saludo') { const w = Math.sin(t * 9.5); mx += 26 * w * s; my += 7 * w * w; }
  else if (b.mov === 'teclas') { my -= 11 * Math.abs(Math.sin(t * 11 + (s > 0 ? 0 : 1.6))); }
  else if (b.mov === 'festejo') { const w = Math.sin(t * 10 + (s > 0 ? 0 : 1.3)); my += 13 * w; mx += 5 * w * s; }
  else if (b.mov === 'frote') { const a = t * 9 + (s > 0 ? 0 : Math.PI); mx += 7 * Math.cos(a); my += 9 * Math.sin(a); }
  else if (b.mov === 'rasca') { my += 9 * Math.sin(t * 13); }
  out.mx = mx; out.my = my; out.cx = cx; out.cy = cy;
  return out;
}

function armar(A, E) {
  const tunica = A.cuerpo === 'tunica', talla = A.talla, ancho = A.ancho, X = EXP[E.expresion];
  const largoTorso = 1.1 * CH * talla, largoPiernas = 1.31 * CH * talla;
  const yBajo = SUELO - largoPiernas;            // bajo del torso (tubo)
  const yBarbilla = yBajo - largoTorso;
  const ySup = yBarbilla - 0.22 * CH;            // la prenda empieza escondida bajo la cabeza
  const yFin = tunica ? SUELO - 30 : yBajo;
  const ta = (tunica ? 97 : 104) * ancho, tb = (yFin - ySup) / 2, tcy = (yFin + ySup) / 2;
  const yHombro = yBarbilla + 0.1 * CH, xHombro = (tunica ? 67 : 80) * ancho;
  const L = L_BRAZO * (0.35 + 0.65 * talla);
  const yCadera = yBajo - 0.09 * CH * talla;

  const anda = E.anda, fase = TAU * E.paso, ag = E.agachado;
  const inc = (E.inclinacion + 3 * anda) * RAD;
  const bote = 9 * anda * Math.abs(Math.sin(fase));
  let M;
  if (tunica) {
    const sy = 1 - 0.3 * ag, sx = 1 + 0.08 * ag, k = Math.tan(inc * 0.65) * sy;
    M = [sx, 0, -k, sy, CX - sx * CX + k * yFin, yFin - sy * yFin - bote];
  } else {
    const c = Math.cos(inc), s = Math.sin(inc), dy = ag * 0.5 * largoPiernas - bote;
    M = [c, s, -s, c, CX - c * CX + s * yCadera, yCadera - s * CX - c * yCadera + dy];
  }

  // cabeza: gira sobre la barbilla, la mitad que el cuerpo
  const rotCab = inc * 0.5 + ((X.ladeo || 0) + (X.mareo ? 5 * Math.sin(E.t * 3.1) : 0)) * RAD;
  const barb = ap(M, CX, yBarbilla);
  const cabX = barb[0] + Math.sin(rotCab) * CB;
  const cabY = barb[1] - Math.cos(rotCab) * CB + (X.respira ? 3 * Math.sin(E.t * 1.7) : 0);
  const cr = Math.cos(rotCab), sr = Math.sin(rotCab);
  const enCab = (x, y) => [cabX + x * cr - y * sr, cabY + x * sr + y * cr];
  const fx = (4 + 9 * E.mx) * U, fy = (5 * E.my + (X.baja || 0)) * U;   // desplazamiento de los rasgos
  const ojoY = fy + 4.5 * U, bocaX = fx * 1.12, bocaY = ojoY + 20.5 * U;

  // brazos
  const pa = brazosDe(E.pose, E), k = E.poseK, pb = E.poseDe && k < 1 ? brazosDe(E.poseDe, E) : null;
  const brazos = [], ra = {}, rb = {};
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, a = pa[i];
    resolverBrazo(a, s, L, E.t, ra);
    let mx = ra.mx, my = ra.my, cx = ra.cx, cy = ra.cy, cuelga = a.cuelga, bal = a.bal, sube = a.sube, obj = a.obj * (a.abs ? 1 : s), capa = a.capa;
    if (pb) {
      const b = pb[i];
      resolverBrazo(b, s, L, E.t, rb);
      mx = mezclar(rb.mx, mx, k); my = mezclar(rb.my, my, k); cx = mezclar(rb.cx, cx, k); cy = mezclar(rb.cy, cy, k);
      cuelga = mezclar(b.cuelga, cuelga, k); bal = mezclar(b.bal, bal, k); sube = mezclar(b.sube, sube, k);
      obj = mezclar(b.obj * (b.abs ? 1 : s), obj, k);
      if (k < 0.5) capa = b.capa;
    }
    if (anda && bal) {   // balanceo al andar, alterno con las piernas
      const q = -0.27 * Math.cos(fase) * anda * bal, c = Math.cos(q), sn = Math.sin(q);
      [mx, my, cx, cy] = [mx * c - my * sn, mx * sn + my * c, cx * c - cy * sn, cx * sn + cy * c];
    }
    const h = ap(M, CX + s * xHombro, yHombro - sube);
    const giro = (x, y) => [mezclar(M[0] * x + M[2] * y, x, cuelga), mezclar(M[1] * x + M[3] * y, y, cuelga)];
    const m = giro(mx, my), c = giro(cx, cy);
    // la mano (y lo que lleve) no se sale del lienzo: si hace falta, el brazo se encoge
    const mg = (E.objeto && i === E.mano && OBJ[E.objeto].m) || M_MANO;
    let f = 1;
    if (m[0] > 0) f = Math.min(f, (LIENZO.ancho - mg[1] - h[0]) / m[0]); else if (m[0] < 0) f = Math.min(f, (mg[0] - h[0]) / m[0]);
    if (m[1] > 0) f = Math.min(f, (SUELO - mg[3] - h[1]) / m[1]); else if (m[1] < 0) f = Math.min(f, (mg[2] - h[1]) / m[1]);
    f = limitar(f, 0, 1);
    brazos.push({ hx: h[0], hy: h[1], cx: h[0] + c[0] * f, cy: h[1] + c[1] * f, mx: h[0] + m[0] * f, my: h[1] + m[1] * f, capa, obj });
  }

  // piernas y pies
  const piernas = [], Lp = Math.hypot(56 - 36 * Math.min(ancho, 1.25), SUELO - G_PIE / 2 - yCadera);   // largo de la pierna de pie
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, f = fase + (i ? Math.PI : 0);
    const avance = Math.cos(f) * anda, alza = Math.max(0, -Math.sin(f)) * anda;
    const p = { cad: null, rod: null, ax: 0, ay: 0, px: 0, py: 0 };
    if (tunica) {
      p.ax = CX + s * 40 * ancho + 30 * avance * talla;
      p.ay = SUELO - G_PIE / 2 - 14 * alza;
    } else {
      p.cad = ap(M, CX, yCadera);                 // las caderas no giran con el torso: siguen niveladas
      p.cad[0] += s * mezclar(36, 14, anda) * Math.min(ancho, 1.25);
      p.ax = CX + s * mezclar(56 + 18 * ag, 18, anda) + 62 * avance * talla;
      p.ay = SUELO - G_PIE / 2 - 36 * alza * talla;
      const dx = p.ax - p.cad[0], dy = p.ay - p.cad[1], d = Math.hypot(dx, dy) || 1;
      const h = d < Lp ? Math.sqrt(Lp * Lp / 4 - d * d / 4) * 0.85 : 0;
      let nx = -dy / d, ny = dx / d;
      if (nx < 0) { nx = -nx; ny = -ny; }          // normal que mira a la derecha
      const lado = s * (1 - anda) + anda;          // de pie la rodilla sale hacia fuera; andando, hacia delante
      p.rod = [(p.cad[0] + p.ax) / 2 + nx * h * lado, (p.cad[1] + p.ay) / 2 + ny * h * lado];
    }
    const lp = tunica ? 34 : L_PIE, q = -0.5 * alza * Math.cos(f);
    p.px = p.ax + mezclar(s * lp, lp * Math.cos(q), anda);
    p.py = p.ay + mezclar(0, lp * Math.sin(q), anda);
    piernas.push(p);
  }

  // objeto en la mano
  let objeto = null;
  if (E.objeto) {
    const O = OBJ[E.objeto], b = brazos[E.mano];
    let ang = 0;
    if (O.tipo === 'largo') {
      ang = b.obj;
      if (E.objeto === 'lanza') { const q = limitar((Math.abs(ang) - 30) / 40, 0, 1); ang *= 0.15 + 0.85 * q * q * (3 - 2 * q); }   // en guardia va derecha; al señalar, tendida
      else if (O.firme) ang *= E.objeto === 'bandera' ? 0.14 : 0.35;   // antorcha y bandera casi no se tumban
      ang = ang * RAD + inc * (O.firme ? 0.2 : 0.5);
      // el objeto girado tiene que caber: se corre la mano lo que haga falta
      const c = Math.cos(ang), sn = Math.sin(ang);
      let dx = 0, dy = 0;
      for (let j = 0; j < O.pts.length; j += 2) {
        const px = b.mx + O.pts[j] * c - O.pts[j + 1] * sn, py = b.my + O.pts[j] * sn + O.pts[j + 1] * c;
        if (px + dx > LIENZO.ancho - 14) dx = LIENZO.ancho - 14 - px; else if (px + dx < 14) dx = 14 - px;
        if (py + dy > SUELO - 2) dy = SUELO - 2 - py; else if (py + dy < 14) dy = 14 - py;
      }
      b.mx += dx; b.my += dy; b.cx += dx / 2; b.cy += dy / 2;
    }
    objeto = { nombre: E.objeto, O, x: b.mx, y: b.my, ang, capa: b.capa, s: E.mano ? 1 : -1, c: E.colorObjeto || O.c, t: E.t, abierto: E.pose !== 'teclear' };
  }

  return {
    tunica, talla, ancho, M, inc, ta, tb, tcy, yBarbilla, yFin, largoTorso, X,
    cab: { x: cabX, y: cabY, rot: rotCab }, enCab, fx, fy, ojoY, bocaX, bocaY,
    asim: 0.03 + 0.04 * E.mx,
    brazos, piernas, objeto,
  };
}

/**
 * Puntos de enganche en unidades de diseño: { coronilla, cabeza (centro), ojos, boca, pecho, manoIzq, manoDer, pies }
 * y además `tope` (lo más alto, contando el sombrero).
 */
export function anclas(aspecto, estado) {
  const A = completo(aspecto) ? aspecto : crearAspecto(aspecto), E = leerEstado(estado), S = armar(A, E);
  const tope = Math.max(CB + G / 2, A.sombrero ? SOMB[A.sombrero].tope : 0, A.pelo ? PELO[A.pelo] : 0);
  return {
    coronilla: S.enCab(0, -CB),
    cabeza: [S.cab.x, S.cab.y],
    ojos: S.enCab(S.fx, S.ojoY),
    boca: S.enCab(S.bocaX, S.bocaY),
    pecho: ap(S.M, CX, S.yBarbilla + 0.38 * S.largoTorso),
    manoIzq: [S.brazos[0].mx, S.brazos[0].my],
    manoDer: [S.brazos[1].mx, S.brazos[1].my],
    pies: [CX, SUELO],
    tope: S.enCab(0, -tope),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Primitivas de dibujo
// ---------------------------------------------------------------------------------------------------------------------
const _tmp = [0, 0];
function puntoContorno(t, a, b, nSup, nInf, huevo, asim, out, i) {
  const c = Math.cos(t), s = Math.sin(t), e = 2 / (s < 0 ? nSup : nInf);
  const X0 = Math.sign(c) * Math.pow(Math.abs(c), e), Y = Math.sign(s) * Math.pow(Math.abs(s), e);
  out[i] = a * X0 * (1 + huevo * Y) * (1 + asim * Math.sign(X0));
  out[i + 1] = b * Y;
}
/** contorno superelíptico (alubia) centrado en 0,0; puntos en sentido horario en pantalla, empezando por la derecha */
function contorno(a, b, nSup, nInf, huevo, asim, n) {
  const p = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) puntoContorno((i / n) * TAU, a, b, nSup, nInf, huevo, asim, p, i * 2);
  return p;
}
/** curva cerrada suave por los puntos medios */
function cerrada(ctx, p) {
  const n = p.length >> 1;
  ctx.moveTo((p[2 * n - 2] + p[0]) / 2, (p[2 * n - 1] + p[1]) / 2);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    ctx.quadraticCurveTo(p[2 * i], p[2 * i + 1], (p[2 * i] + p[2 * j]) / 2, (p[2 * i + 1] + p[2 * j + 1]) / 2);
  }
  ctx.closePath();
}
/**
 * Relleno + anillo de tinta de grosor variable: g(θ) = g0·(1 + k·cos(θ − grueso)). El contorno va centrado en 0,0.
 * Devuelve el contorno interior (para recortar la ropa).
 */
function anillo(ctx, p, g0, k, grueso, tinta, relleno) {
  const n = p.length >> 1, ext = new Float64Array(n * 2), int = new Float64Array(n * 2);
  const cg = Math.cos(grueso), sg = Math.sin(grueso);
  for (let i = 0; i < n; i++) {
    const x = p[2 * i], y = p[2 * i + 1], ia = (i + n - 1) % n, ib = (i + 1) % n;
    let nx = p[2 * ib + 1] - p[2 * ia + 1], ny = p[2 * ia] - p[2 * ib];
    const l = Math.hypot(nx, ny) || 1, r = Math.hypot(x, y) || 1;
    nx /= l; ny /= l;
    const h = 0.5 * g0 * (1 + (k * (x * cg + y * sg)) / r);
    ext[2 * i] = x + nx * h; ext[2 * i + 1] = y + ny * h;
    int[2 * i] = x - nx * h; int[2 * i + 1] = y - ny * h;
  }
  ctx.beginPath(); cerrada(ctx, ext); ctx.fillStyle = tinta; ctx.fill();
  ctx.beginPath(); cerrada(ctx, int); ctx.fillStyle = relleno; ctx.fill();
  return int;
}
function rellenaTraza(ctx, relleno, tinta, g) {
  if (relleno) { ctx.fillStyle = relleno; ctx.fill(); }
  if (tinta && g) { ctx.strokeStyle = tinta; ctx.lineWidth = g; ctx.stroke(); }
}
function linea(ctx, x0, y0, x1, y1, g, c) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.strokeStyle = c; ctx.lineWidth = g; ctx.stroke();
}
function curva(ctx, x0, y0, cx, cy, x1, y1, g, c) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.strokeStyle = c; ctx.lineWidth = g; ctx.stroke();
}
function disco(ctx, x, y, r, c) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = c; ctx.fill(); }
function ovalo(ctx, x, y, rx, ry, rot, relleno, tinta, g) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); rellenaTraza(ctx, relleno, tinta, g);
}
function caja(ctx, x, y, w, h, r, relleno, tinta, g) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  rellenaTraza(ctx, relleno, tinta, g);
}
function poli(ctx, pts, relleno, tinta, g) {
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath(); rellenaTraza(ctx, relleno, tinta, g);
}
/** palo con borde de tinta (mangos, astas) */
function palo(ctx, x0, y0, x1, y1, g, c, tinta, borde) {
  ctx.lineCap = 'butt';
  linea(ctx, x0, y0, x1, y1, g + 2 * borde, tinta);
  ctx.lineCap = 'round';
  linea(ctx, x0, y0, x1, y1, g, c);
}
/** trazo afilado: grueso wa en a, wb en b (cejas, bigotes) */
function afilado(ctx, ax, ay, bx, by, wa, wb, c) {
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  ctx.beginPath();
  ctx.moveTo(ax + (nx * wa) / 2, ay + (ny * wa) / 2); ctx.lineTo(bx + (nx * wb) / 2, by + (ny * wb) / 2);
  ctx.arc(bx, by, wb / 2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
  ctx.lineTo(ax - (nx * wa) / 2, ay - (ny * wa) / 2);
  ctx.arc(ax, ay, wa / 2, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
  ctx.closePath(); ctx.fillStyle = c; ctx.fill();
}
/** signo de dólar hecho con trazos (sin texto) */
function dolar(ctx, x, y, h, c, g) {
  ctx.beginPath();
  ctx.moveTo(x + 0.3 * h, y - 0.26 * h);
  ctx.bezierCurveTo(x + 0.2 * h, y - 0.52 * h, x - 0.42 * h, y - 0.5 * h, x - 0.34 * h, y - 0.2 * h);
  ctx.bezierCurveTo(x - 0.28 * h, y + 0.02 * h, x + 0.3 * h, y - 0.04 * h, x + 0.34 * h, y + 0.22 * h);
  ctx.bezierCurveTo(x + 0.4 * h, y + 0.5 * h, x - 0.24 * h, y + 0.52 * h, x - 0.34 * h, y + 0.26 * h);
  ctx.moveTo(x, y - 0.62 * h); ctx.lineTo(x, y + 0.62 * h);
  ctx.strokeStyle = c; ctx.lineWidth = g; ctx.stroke();
}
/** semiancho de la cabeza a la altura local y (lado = ±1) */
function semi(y, S, lado) {
  const Y = limitar(y / CB, -0.999, 0.999), n = Y < 0 ? N_SUP : N_INF;
  return CA * Math.pow(1 - Math.pow(Math.abs(Y), n), 1 / n) * (1 + HUEVO * Y) * (1 + S.asim * lado);
}
/** añade al camino un arco del contorno de la cabeza, de g0 a g1 grados (0 = derecha, 90 = abajo, 270 = arriba), empujado d hacia fuera */
function arco(ctx, S, g0, g1, d, mover, n = 16) {
  for (let i = 0; i <= n; i++) {
    puntoContorno((g0 + ((g1 - g0) * i) / n) * RAD, CA, CB, N_SUP, N_INF, HUEVO, S.asim, _tmp, 0);
    const r = Math.hypot(_tmp[0], _tmp[1]) || 1, k = 1 + d / r;
    if (i === 0 && mover) ctx.moveTo(_tmp[0] * k, _tmp[1] * k); else ctx.lineTo(_tmp[0] * k, _tmp[1] * k);
  }
}
function puntoCab(S, g, d) {
  puntoContorno(g * RAD, CA, CB, N_SUP, N_INF, HUEVO, S.asim, _tmp, 0);
  const r = Math.hypot(_tmp[0], _tmp[1]) || 1, k = 1 + d / r;
  return [_tmp[0] * k, _tmp[1] * k];
}

// ---------------------------------------------------------------------------------------------------------------------
// Cuerpo: piernas, torso y ropa
// ---------------------------------------------------------------------------------------------------------------------
function dibPiernas(ctx, A, S) {
  for (let i = 0; i < 2; i++) {
    const p = S.piernas[i];
    if (p.cad) {
      ctx.beginPath(); ctx.moveTo(p.cad[0], p.cad[1]);
      ctx.quadraticCurveTo(2 * p.rod[0] - (p.cad[0] + p.ax) / 2, 2 * p.rod[1] - (p.cad[1] + p.ay) / 2, p.ax, p.ay);
      ctx.strokeStyle = A.piernas; ctx.lineWidth = G_PIERNA; ctx.stroke();
    }
    linea(ctx, p.ax, p.ay, p.px, p.py, G_PIE, A.pies);
  }
}

function dibTorso(ctx, A, S, atras) {
  const R = A.ropa, ta = S.ta, tb = S.tb, M = S.M;
  ctx.save();
  ctx.transform(M[0], M[1], M[2], M[3], M[4], M[5]);
  ctx.translate(CX, S.tcy);
  const p = S.tunica ? contorno(ta, tb, 3, 6, 0.2, 0, 48) : contorno(ta, tb, 2.6, 2.9, 0.06, 0.02, 44);
  const int = anillo(ctx, p, G, 0.24, 80 * RAD, A.tinta, R.color);
  ctx.save();
  ctx.beginPath(); cerrada(ctx, int); ctx.clip();
  dibRopa(ctx, A, S, atras);
  ctx.restore();
  ctx.restore();
}

function dibRopa(ctx, A, S, atras) {
  const R = A.ropa, ta = S.ta, tb = S.tb, c1 = R.color, c2 = R.color2, tinta = A.tinta;
  const yN = S.yBarbilla - S.tcy;               // la barbilla, en coordenadas del torso
  const W = ta * 1.3, sombra = mezcla(c1, tinta, 0.34), fino = luz(c1) < 0.2 ? claro(c1, 0.3) : tinta;
  const cx = atras ? 0 : 4;                     // el frente va un pelín hacia donde mira
  switch (R.patron) {
    case 'franjas':
      ctx.fillStyle = c2;
      for (let y = yN + 34; y < tb; y += 78) ctx.fillRect(-W, y, 2 * W, 39);
      break;
    case 'rayas':
      ctx.fillStyle = c2;
      for (let x = -260 + 14; x < W; x += 52) if (x > -W - 30) ctx.fillRect(x, -tb, 24, 2 * tb);
      break;
    case 'rombos': {
      ctx.strokeStyle = sombra; ctx.lineWidth = G3; ctx.beginPath();
      const inc = tb * 0.75;
      for (let x = -W - inc; x < W + inc; x += 46) { ctx.moveTo(x - inc, -tb); ctx.lineTo(x + inc, tb); ctx.moveTo(x + inc, -tb); ctx.lineTo(x - inc, tb); }
      ctx.stroke();
      break;
    }
    case 'cuadros':
      ctx.fillStyle = c2; ctx.globalAlpha = 0.5;
      for (let x = -260 + 10; x < W; x += 64) if (x > -W - 34) ctx.fillRect(x, -tb, 28, 2 * tb);
      for (let y = yN + 30; y < tb; y += 64) ctx.fillRect(-W, y, 2 * W, 28);
      ctx.globalAlpha = 1;
      break;
    case 'puntos':
      ctx.fillStyle = c2; ctx.beginPath();
      for (let j = 0, y = yN + 34; y < tb + 10; y += 40, j++) for (let x = -264 + (j % 2 ? 23 : 0); x < W; x += 46) if (x > -W) { ctx.moveTo(x + 8.5, y); ctx.arc(x, y, 8.5, 0, TAU); }
      ctx.fill();
      break;
    case 'escamas': {
      const filas = Math.ceil((tb - yN) / 31) + 1, lz = claro(c1, 0.14);
      ctx.strokeStyle = sombra; ctx.lineWidth = G3;
      for (let j = filas; j >= 0; j--) {
        const y = yN - 4 + j * 31;
        ctx.fillStyle = j % 2 ? c1 : lz; ctx.beginPath();
        for (let x = -250 + (j % 2 ? 25 : 0); x < W + 28; x += 50) if (x > -W - 28) { ctx.moveTo(x + 27, y); ctx.arc(x, y, 27, 0, Math.PI); }
        ctx.fill(); ctx.stroke();
      }
      break;
    }
    case 'mitades':
      ctx.fillStyle = c2; ctx.fillRect(atras ? -W : cx - 4, -tb, W + 4, 2 * tb);
      break;
    case 'banda':
      ctx.lineCap = 'butt';
      linea(ctx, (atras ? 1 : -1) * ta * 1.05, yN - 20, (atras ? -1 : 1) * ta * 1.05, yN + 0.86 * S.largoTorso, 44 + 2 * G3, tinta);
      linea(ctx, (atras ? 1 : -1) * ta * 1.05, yN - 20, (atras ? -1 : 1) * ta * 1.05, yN + 0.86 * S.largoTorso, 44, c2);
      ctx.lineCap = 'round';
      break;
    case 'remiendos': {
      const rem = [[-0.42 * ta, yN + 0.42 * S.largoTorso, 50, 0.2, c2], [0.4 * ta, yN + 0.74 * S.largoTorso, 44, -0.14, sombra], [0.36 * ta, yN + 0.2 * S.largoTorso, 34, 0.3, claro(c2, 0.25)]];
      for (const [x, y, l, a, c] of rem) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.fillStyle = c; ctx.fillRect(-l / 2, -l / 2, l, l);
        ctx.setLineDash([9, 8]); ctx.strokeStyle = fino; ctx.lineWidth = G3 * 0.8; ctx.strokeRect(-l / 2 + 5, -l / 2 + 5, l - 10, l - 10); ctx.setLineDash([]);
        ctx.restore();
      }
      break;
    }
    case 'peto': {
      const y0 = yN + 0.3 * S.largoTorso, y1 = yN + 0.56 * S.largoTorso, hw = ta * 0.6;
      ctx.lineCap = 'butt';
      for (const s of [-1, 1]) { const x1 = atras ? -s * hw * 0.5 : s * hw * 0.85; linea(ctx, s * hw * 0.8, y0 + 8, x1, -tb, 26 + 2 * G3, tinta); linea(ctx, s * hw * 0.8, y0 + 8, x1, -tb, 26, c2); }
      ctx.lineCap = 'round';
      poli(ctx, [-hw, y0, hw, y0, hw, y1, W, y1, W, tb + 30, -W, tb + 30, -W, y1, -hw, y1], c2, tinta, G3);
      if (!atras) {
        for (const s of [-1, 1]) disco(ctx, s * hw * 0.78, y0 + 16, 8.5, claro(c2, 0.55));
        caja(ctx, cx - 26, y0 + 34, 52, 40, 8, null, mezcla(c2, tinta, 0.45), G3);
      }
      break;
    }
    case 'chaleco':
      if (!atras) {
        for (const s of [-1, 1]) poli(ctx, [s * W, -tb, cx + s * 24, yN - 6, cx + s * 15, yN + 0.72 * S.largoTorso, cx + s * 44, yN + 0.9 * S.largoTorso, s * W, yN + 0.9 * S.largoTorso], c2, tinta, G3);
        for (let i = 0; i < 3; i++) disco(ctx, cx, yN + (0.24 + 0.2 * i) * S.largoTorso, 6.5, fino);
      } else { ctx.fillStyle = c2; ctx.fillRect(-W, -tb, 2 * W, yN + 0.9 * S.largoTorso + tb); linea(ctx, -W, yN + 0.9 * S.largoTorso, W, yN + 0.9 * S.largoTorso, G3, tinta); }
      break;
    case 'delantal':
      if (!atras) {
        for (const s of [-1, 1]) linea(ctx, s * ta * 0.5, yN + 0.24 * S.largoTorso, s * ta * 0.3, -tb, 10, c2);
        caja(ctx, -ta * 0.66, yN + 0.22 * S.largoTorso, ta * 1.32, S.tunica ? S.largoTorso * 1.3 : S.largoTorso, 16, c2, tinta, G3);
        caja(ctx, cx - 30, yN + 0.56 * S.largoTorso, 60, 40, 8, null, mezcla(c2, tinta, 0.4), G3);
      } else { linea(ctx, -W, yN + 0.5 * S.largoTorso, W, yN + 0.5 * S.largoTorso, 10, c2); for (const s of [-1, 1]) curva(ctx, 0, yN + 0.5 * S.largoTorso, s * 26, yN + 0.5 * S.largoTorso + 30, s * 12, yN + 0.5 * S.largoTorso + 44, 8, c2); }
      break;
    case 'traje':
      if (!atras) {
        const yv = yN + 0.4 * S.largoTorso, solapa = mezcla(c1, tinta, 0.2);
        poli(ctx, [cx - 34, yN - 14, cx + 34, yN - 14, cx, yv], c2, null, 0);
        for (const s of [-1, 1]) poli(ctx, [cx + s * 34, yN - 14, cx, yv, cx + s * 24, yv - 16, cx + s * 62, yN + 0.14 * S.largoTorso, cx + s * 52, yN - 2], solapa, fino, G3);
        linea(ctx, cx, yv, cx, tb, G3, fino);
        for (let i = 0; i < 2; i++) disco(ctx, cx + 11, yv + 26 + i * 40, 6, fino);
        linea(ctx, cx - 0.62 * ta, yv - 6, cx - 0.3 * ta, yv - 8, G3, fino);
      } else linea(ctx, 0, yN + 0.3 * S.largoTorso, 0, tb, G3, fino);
      break;
    case 'botones':
      if (!atras) {
        linea(ctx, cx, yN, cx, tb, G3, sombra);
        const n = S.tunica ? 6 : 4, paso = S.tunica ? 0.3 : 0.22;
        for (let i = 0; i < n; i++) ovalo(ctx, cx, yN + (0.2 + paso * i) * S.largoTorso, 8.5, 8.5, 0, c2, tinta, G3 * 0.7);
      }
      break;
    default:
  }
  // cinturón
  if (R.cinturon) {
    const y = yN + 0.69 * CH * S.talla, h = 26;
    ctx.fillStyle = R.cinturon; ctx.fillRect(-W, y - h / 2, 2 * W, h);
    ctx.strokeStyle = tinta; ctx.lineWidth = G3; ctx.beginPath();
    ctx.moveTo(-W, y - h / 2); ctx.lineTo(W, y - h / 2); ctx.moveTo(-W, y + h / 2); ctx.lineTo(W, y + h / 2); ctx.stroke();
    if (!atras) { caja(ctx, cx - 16, y - 18, 32, 36, 6, '#ecc65a', tinta, G3); caja(ctx, cx - 6, y - 8, 12, 16, 3, R.cinturon, null, 0); }
  }
  if (atras) return;
  // cuello, corbata y letra
  if (R.cuello) for (const s of [-1, 1]) poli(ctx, [cx, yN + 4, cx + s * 66, yN - 12, cx + s * 40, yN + 46], R.cuello, tinta, G3);
  if (R.corbata) {
    const yt = yN + 0.6 * S.largoTorso;
    poli(ctx, [cx - 8, yN + 26, cx + 8, yN + 26, cx + 21, yt - 24, cx, yt, cx - 21, yt - 24], R.corbata, tinta, G3);
    poli(ctx, [cx - 13, yN + 2, cx + 13, yN + 2, cx + 9, yN + 28, cx - 9, yN + 28], R.corbata, tinta, G3);
  }
  if (R.letra) {
    const n = Math.max(1, R.letra.length), tam = Math.round(Math.min(96, (ta * 1.7) / (0.66 * n)));
    ctx.font = '900 ' + tam + 'px Nunito, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = c2; ctx.fillText(R.letra, cx, yN + 0.42 * S.largoTorso);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Brazos y objetos
// ---------------------------------------------------------------------------------------------------------------------
function dibBrazo(ctx, A, b) {
  ctx.beginPath(); ctx.moveTo(b.hx, b.hy);
  ctx.quadraticCurveTo(2 * b.cx - (b.hx + b.mx) / 2, 2 * b.cy - (b.hy + b.my) / 2, b.mx, b.my);
  ctx.strokeStyle = A.brazos; ctx.lineWidth = G_BRAZO; ctx.stroke();
  disco(ctx, b.mx, b.my, R_MANO, A.brazos);
}

/** cuánto se puede avanzar desde (x,y) en la dirección (dx,dy) sin salirse del lienzo */
function alcance(x, y, dx, dy, max) {
  let t = max;
  if (dx > 1e-6) t = Math.min(t, (LIENZO.ancho - 28 - x) / dx); else if (dx < -1e-6) t = Math.min(t, (28 - x) / dx);
  if (dy > 1e-6) t = Math.min(t, (SUELO - 4 - y) / dy); else if (dy < -1e-6) t = Math.min(t, (16 - y) / dy);
  return Math.max(0, t);
}

function dibObjeto(ctx, A, S) {
  const o = S.objeto, tinta = A.tinta, c = o.c, g = G2 * 0.8;
  const ux = Math.sin(o.ang), uy = -Math.cos(o.ang);       // «arriba» del objeto en el lienzo
  ctx.save();
  ctx.translate(o.x, o.y); ctx.rotate(o.ang);
  if (o.O.e) ctx.scale(o.O.e, o.O.e);
  switch (o.nombre) {
    case 'espada': {
      const hoja = Math.max(60, alcance(o.x, o.y, ux, uy, 266) - 34);
      poli(ctx, [-14, -30, -14, -hoja, 0, -hoja - 30, 14, -hoja, 14, -30], c, tinta, g);
      linea(ctx, 0, -44, 0, -hoja + 4, G3 * 0.8, mezcla(c, tinta, 0.3));
      caja(ctx, -44, -34, 88, 17, 7, '#e2b23c', tinta, g);
      palo(ctx, 0, -16, 0, 26, 12, '#6b4a2f', tinta, g / 2);
      ovalo(ctx, 0, 34, 10, 10, 0, '#e2b23c', tinta, g);
      break;
    }
    case 'lanza': {
      const arriba = Math.max(120, alcance(o.x, o.y, ux, uy, 560)), abajo = alcance(o.x, o.y, -ux, -uy, 345);
      palo(ctx, 0, abajo - 8, 0, -arriba + 56, 13, c, tinta, g / 2);
      poli(ctx, [0, -arriba, 17, -arriba + 50, 0, -arriba + 70, -17, -arriba + 50], '#dfe6ee', tinta, g);
      break;
    }
    case 'escudo': {
      ctx.translate(-o.s * 4, 6);
      ctx.beginPath(); ctx.moveTo(-86, -112); ctx.quadraticCurveTo(0, -130, 86, -112); ctx.lineTo(86, -14);
      ctx.bezierCurveTo(86, 62, 32, 108, 0, 126); ctx.bezierCurveTo(-32, 108, -86, 62, -86, -14); ctx.closePath();
      rellenaTraza(ctx, c, tinta, G2);
      const cl = '#f6e7b4';
      ctx.fillStyle = cl; ctx.fillRect(-13, -108, 26, 208); ctx.fillRect(-76, -52, 152, 26);
      ovalo(ctx, 0, -39, 17, 17, 0, '#e2b23c', tinta, G3);
      break;
    }
    case 'antorcha': {
      palo(ctx, 0, 58, 0, -72, 14, c, tinta, g / 2);
      const h = 104 + 10 * Math.sin(o.t * 13 + 1), px = 9 * Math.sin(o.t * 9), y0 = -94;
      ctx.beginPath(); ctx.moveTo(px, y0 - h);
      ctx.bezierCurveTo(36 + px * 0.4, y0 - h * 0.55, 42, y0 - h * 0.08, 0, y0 + 6);
      ctx.bezierCurveTo(-42, y0 - h * 0.08, -32 + px * 0.4, y0 - h * 0.5, px, y0 - h); ctx.closePath();
      rellenaTraza(ctx, '#ff8a1e', tinta, g);
      ctx.beginPath(); ctx.moveTo(px * 0.6, y0 - h * 0.58);
      ctx.bezierCurveTo(19, y0 - h * 0.34, 21, y0 - h * 0.06, 0, y0 - 2);
      ctx.bezierCurveTo(-21, y0 - h * 0.06, -17, y0 - h * 0.3, px * 0.6, y0 - h * 0.58); ctx.closePath();
      ctx.fillStyle = '#ffd84a'; ctx.fill();
      caja(ctx, -18, -106, 36, 38, 8, '#4a3b32', tinta, g);
      break;
    }
    case 'bandera': {
      let arriba = alcance(o.x, o.y, ux, uy, 640) - 215 * Math.abs(ux);
      if (ux > 0.02) arriba = Math.min(arriba, (LIENZO.ancho - 112 - o.x) / ux);     // que a la tela le quede sitio
      arriba = Math.max(160, arriba);
      const abajo = alcance(o.x, o.y, -ux, -uy, 345);
      const y0 = -arriba + 22, w = limitar((LIENZO.ancho - 18 - (o.x + ux * arriba)) / Math.max(0.3, -uy), 70, 200), alto = 122;
      const onda = (s) => 13 * Math.sin(s * 5.2 - o.t * 5) * s;
      ctx.beginPath(); ctx.moveTo(0, y0);
      for (let i = 1; i <= 10; i++) ctx.lineTo((w * i) / 10, y0 + onda(i / 10));
      for (let i = 10; i >= 0; i--) ctx.lineTo((w * i) / 10, y0 + alto + onda(i / 10));
      ctx.closePath(); rellenaTraza(ctx, c, tinta, g);
      ovalo(ctx, w * 0.46, y0 + alto / 2 + onda(0.46), Math.min(34, w * 0.2), 34, 0, luz(c) > 0.7 ? '#c0392b' : '#f6d55c', null, 0);
      palo(ctx, 0, abajo - 8, 0, -arriba + 8, 12, '#8a5a2b', tinta, g / 2);
      ovalo(ctx, 0, -arriba + 4, 11, 11, 0, '#e2b23c', tinta, g);
      break;
    }
    case 'moneda':
      ovalo(ctx, 0, -30, 36, 36, 0, c, tinta, g);
      ovalo(ctx, 0, -30, 26, 26, 0, null, mezcla(c, tinta, 0.35), G3 * 0.8);
      dolar(ctx, 0, -30, 27, mezcla(c, tinta, 0.5), G3);
      break;
    case 'bolsa':   // bolsa de papel con asas y una hamburguesa pintada
      ctx.beginPath(); ctx.moveTo(-28, 34); ctx.quadraticCurveTo(0, -24, 28, 34); ctx.strokeStyle = tinta; ctx.lineWidth = 10; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-60, 28); ctx.lineTo(60, 28); ctx.lineTo(72, 204); ctx.lineTo(-72, 204); ctx.closePath(); rellenaTraza(ctx, c, tinta, G2);
      linea(ctx, -60, 52, 60, 52, 8, mezcla(c, tinta, 0.4));
      caja(ctx, -36, 98, 72, 26, 12, '#eeaa3c', tinta, G3);
      caja(ctx, -41, 124, 82, 13, 4, '#6b3a1e', tinta, G3);
      caja(ctx, -36, 137, 72, 18, 7, '#eeaa3c', tinta, G3);
      break;
    case 'saco':
      ctx.beginPath(); ctx.moveTo(-22, 26); ctx.bezierCurveTo(-92, 62, -108, 192, -60, 208); ctx.quadraticCurveTo(0, 224, 60, 208);
      ctx.bezierCurveTo(108, 192, 92, 62, 22, 26); ctx.closePath(); rellenaTraza(ctx, c, tinta, G2);
      ctx.beginPath(); ctx.moveTo(-22, 26); ctx.lineTo(-36, -8); ctx.quadraticCurveTo(0, 8, 36, -8); ctx.lineTo(22, 26); ctx.closePath();
      rellenaTraza(ctx, c, tinta, G2);
      linea(ctx, -22, 27, 22, 27, 10, mezcla(c, tinta, 0.5));
      dolar(ctx, 0, 128, 74, mezcla(c, tinta, 0.62), G2);
      break;
    case 'boleto':   // papel crema con franja naranja y cuatro bolas de colores
      ctx.translate(40, -36); ctx.rotate(-0.14);
      caja(ctx, -76, -40, 152, 80, 6, c, tinta, g);
      caja(ctx, -76, -40, 152, 24, 6, '#f08a24', tinta, G3);
      [['#e8443a', -45], ['#2e7fd9', -15], ['#2fa866', 15], ['#1f5fa8', 45]].forEach(([col, x]) => ovalo(ctx, x, 6, 11, 11, 0, col, tinta, G3 * 0.6));
      linea(ctx, -52, 27, 52, 27, 5, mezcla(c, tinta, 0.4));
      break;
    case 'billete':
      ctx.translate(40, -36); ctx.rotate(-0.14);
      caja(ctx, -76, -40, 152, 80, 6, c, tinta, g);
      caja(ctx, -62, -27, 124, 54, 3, null, mezcla(c, tinta, 0.4), G3 * 0.8);
      ovalo(ctx, 0, 0, 20, 20, 0, claro(c, 0.4), mezcla(c, tinta, 0.4), G3 * 0.8);
      dolar(ctx, 0, 0, 19, mezcla(c, tinta, 0.55), G3 * 0.8);
      break;
    case 'maletin':
      ctx.beginPath(); ctx.moveTo(-28, 18); ctx.quadraticCurveTo(-28, -16, 0, -16); ctx.quadraticCurveTo(28, -16, 28, 18);
      ctx.strokeStyle = tinta; ctx.lineWidth = 12; ctx.stroke();
      caja(ctx, -94, 14, 188, 128, 14, c, tinta, G2);
      linea(ctx, -90, 54, 90, 54, G3, mezcla(c, tinta, 0.5));
      caja(ctx, -13, 42, 26, 24, 4, '#ecc65a', tinta, G3);
      break;
    case 'telefono':
      caja(ctx, -28, -104, 64, 116, 12, c, tinta, g);
      caja(ctx, -20, -92, 48, 86, 5, '#8fdcff', null, 0);
      break;
    case 'portatil':
      if (o.abierto) {          // de frente, enseñando la pantalla
        caja(ctx, -94, -124, 188, 124, 10, '#3a3f4b', tinta, g);
        caja(ctx, -82, -112, 164, 100, 4, '#8fdcff', null, 0);
        poli(ctx, [-96, 0, 96, 0, 114, 24, -114, 24], c, tinta, g);
      } else {                  // tecleando: de canto, la pantalla hacia el personaje
        poli(ctx, [52, 14, 100, -118, 114, -113, 68, 20], c, tinta, g);
        linea(ctx, 53, 4, 95, -108, 6, '#8fdcff');
        caja(ctx, -118, 8, 190, 19, 8, c, tinta, g);
      }
      break;
    case 'libro':
      caja(ctx, -46, -118, 106, 134, 6, c, tinta, g);
      ctx.fillStyle = mezcla(c, tinta, 0.35); ctx.fillRect(-41, -113, 17, 124);
      ctx.fillStyle = '#f3ead7'; ctx.fillRect(46, -110, 9, 118);
      caja(ctx, -12, -92, 46, 24, 3, claro(c, 0.72), mezcla(c, tinta, 0.5), G3 * 0.7);
      break;
    case 'taza':
      ctx.beginPath(); ctx.moveTo(30, -66); ctx.bezierCurveTo(74, -70, 70, -18, 26, -24);
      ctx.strokeStyle = tinta; ctx.lineWidth = 20; ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = 7; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-37, -84); ctx.lineTo(-30, -8); ctx.quadraticCurveTo(0, 4, 30, -8); ctx.lineTo(37, -84); ctx.closePath();
      rellenaTraza(ctx, c, tinta, g);
      ovalo(ctx, 0, -84, 37, 9.5, 0, '#5a3a22', tinta, g * 0.8);
      break;
    case 'llave':
      ctx.rotate(0.2);
      poli(ctx, [-7, -44, -7, -150, 30, -150, 30, -136, 7, -136, 7, -122, 24, -122, 24, -108, 7, -108, 7, -44], c, tinta, g);
      ctx.beginPath(); ctx.arc(0, -22, 27, 0, TAU); ctx.moveTo(11, -22); ctx.arc(0, -22, 11, 0, TAU, true);
      ctx.fillStyle = c; ctx.fill('evenodd'); ctx.strokeStyle = tinta; ctx.lineWidth = g; ctx.stroke();
      break;
    case 'martillo':
      palo(ctx, 0, 54, 0, -150, 15, '#a06a35', tinta, g / 2);
      caja(ctx, -54, -190, 108, 54, 9, c, tinta, g);
      linea(ctx, 30, -182, 30, -144, G3, mezcla(c, tinta, 0.4));
      break;
    case 'pergamino': {
      ctx.translate(44, -58);
      caja(ctx, -56, -80, 112, 160, 3, c, tinta, g);
      const tx = mezcla(c, tinta, 0.5);
      for (let i = 0; i < 4; i++) curva(ctx, -36, -44 + i * 28, -4, -52 + i * 28 + (i % 2 ? 12 : 0), 34 - (i === 3 ? 26 : 0), -44 + i * 28, G3 * 0.8, tx);
      caja(ctx, -68, -98, 136, 24, 12, mezcla(c, tinta, 0.14), tinta, g);
      caja(ctx, -68, 74, 136, 24, 12, mezcla(c, tinta, 0.14), tinta, g);
      break;
    }
    case 'lupa':
      palo(ctx, 16, -40, -4, 10, 14, c, tinta, g / 2);
      ctx.beginPath(); ctx.arc(42, -92, 44, 0, TAU);
      ctx.fillStyle = 'rgba(190,232,255,0.6)'; ctx.fill(); ctx.strokeStyle = tinta; ctx.lineWidth = 13; ctx.stroke();
      break;
    case 'megafono':
      palo(ctx, -2, -32, 0, 8, 14, '#3a3f4b', tinta, g / 2);
      caja(ctx, -52, -64, 20, 30, 5, '#f4f1ea', tinta, g);
      poli(ctx, [-36, -62, 74, -106, 74, 2, -36, -38], c, tinta, g);
      ovalo(ctx, 76, -52, 13, 56, 0, '#f4f1ea', tinta, g);
      break;
    case 'cubo':
      ctx.beginPath(); ctx.moveTo(-53, 50); ctx.quadraticCurveTo(0, -44, 53, 50); ctx.strokeStyle = tinta; ctx.lineWidth = 7; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-57, 46); ctx.lineTo(-44, 150); ctx.quadraticCurveTo(0, 162, 44, 150); ctx.lineTo(57, 46); ctx.closePath();
      rellenaTraza(ctx, c, tinta, g);
      curva(ctx, -50, 98, 0, 110, 50, 98, G3, mezcla(c, tinta, 0.4));
      ovalo(ctx, 0, 46, 57, 12, 0, '#58b4e8', tinta, g);
      break;
    default:
  }
  ctx.restore();
}

function dibBrazos(ctx, A, S, capa) {
  const o = S.objeto, toca = o && o.capa === capa;
  if (toca && !o.O.tapa) dibObjeto(ctx, A, S);
  for (let i = 0; i < 2; i++) if (S.brazos[i].capa === capa) dibBrazo(ctx, A, S.brazos[i]);
  if (toca && o.O.tapa) dibObjeto(ctx, A, S);
}

// ---------------------------------------------------------------------------------------------------------------------
// Pelo
// ---------------------------------------------------------------------------------------------------------------------
/** discos unidos con un solo contorno (rizos) */
function nube(ctx, ds, relleno, tinta, g) {
  ctx.beginPath();
  for (const d of ds) { ctx.moveTo(d[0] + d[2] + g, d[1]); ctx.arc(d[0], d[1], d[2] + g, 0, TAU); }
  ctx.fillStyle = tinta; ctx.fill();
  ctx.beginPath();
  for (const d of ds) { ctx.moveTo(d[0] + d[2], d[1]); ctx.arc(d[0], d[1], d[2], 0, TAU); }
  ctx.fillStyle = relleno; ctx.fill();
}
function discosRizo(S, g0, g1, todo) {
  const ds = [];
  for (let g = g0; g <= g1 + 0.1; g += 17) { const p = puntoCab(S, g, 6); ds.push([p[0], p[1], 33]); }
  if (!todo) {
    ds.push([0, -104, 36], [-58, -98, 33], [58, -98, 33]);
    for (let i = -2; i <= 2; i++) ds.push([i * 46, -88 + Math.abs(i) * 6, 21]);
  }
  return ds;
}

/** lo que queda por detrás de todo el cuerpo (melena, coleta, moño) — solo de frente */
function dibPeloDetras(ctx, A, S) {
  const c = A.colorPelo, tinta = A.tinta, a = CA, b = CB;
  ctx.save(); ctx.translate(S.cab.x, S.cab.y); ctx.rotate(S.cab.rot);
  if (A.pelo === 'largo') {
    ctx.beginPath(); ctx.moveTo(-1.1 * a, -0.1 * b);
    ctx.bezierCurveTo(-1.2 * a, -1.24 * b, 1.2 * a, -1.24 * b, 1.1 * a, -0.1 * b);
    ctx.bezierCurveTo(1.22 * a, 0.6 * b, 1.16 * a, 1.2 * b, 0.98 * a, b + 0.28 * CH); ctx.quadraticCurveTo(0.74 * a, b + 0.38 * CH, 0.5 * a, b + 0.2 * CH);
    ctx.lineTo(-0.5 * a, b + 0.2 * CH); ctx.quadraticCurveTo(-0.74 * a, b + 0.38 * CH, -0.98 * a, b + 0.28 * CH);
    ctx.bezierCurveTo(-1.16 * a, 1.2 * b, -1.22 * a, 0.6 * b, -1.1 * a, -0.1 * b); ctx.closePath();
    rellenaTraza(ctx, c, tinta, G2);
  } else if (A.pelo === 'coleta') {
    ctx.beginPath(); ctx.moveTo(-0.62 * a, -0.84 * b);
    ctx.bezierCurveTo(-1.6 * a, -0.95 * b, -1.82 * a, 0.1 * b, -1.36 * a, 0.7 * b);
    ctx.bezierCurveTo(-1.3 * a, 0.2 * b, -1.24 * a, -0.2 * b, -0.82 * a, -0.4 * b); ctx.closePath();
    rellenaTraza(ctx, c, tinta, G2);
  } else if (A.pelo === 'mono') {
    ovalo(ctx, -0.1 * a, -b - 30, 44, 40, 0, c, tinta, G2);
  }
  ctx.restore();
}

/** el casquete de pelo sobre la cabeza (en coordenadas de la cabeza) */
function dibPelo(ctx, A, S, atras) {
  const c = A.colorPelo, tinta = A.tinta, a = CA, b = CB, brillo = claro(c, 0.26);
  const mechas = () => {
    curva(ctx, -0.56 * a, -0.74 * b, -0.22 * a, -1.0 * b, 0.2 * a, -0.95 * b, G3, brillo);
    curva(ctx, -0.74 * a, -0.5 * b, -0.6 * a, -0.74 * b, -0.36 * a, -0.84 * b, G3, brillo);
  };
  if (atras) {
    if (A.pelo === 'calvo') {
      ctx.beginPath(); arco(ctx, S, 2, 178, 9, true, 22);
      ctx.quadraticCurveTo(0, -0.3 * b, puntoCab(S, 2, 9)[0], puntoCab(S, 2, 9)[1]); ctx.closePath();
      rellenaTraza(ctx, c, tinta, G2);
      return;
    }
    if (A.pelo === 'largo') {
      ctx.beginPath(); ctx.moveTo(-1.1 * a, -0.1 * b);
      ctx.bezierCurveTo(-1.2 * a, -1.24 * b, 1.2 * a, -1.24 * b, 1.1 * a, -0.1 * b);
      ctx.bezierCurveTo(1.22 * a, 0.6 * b, 1.16 * a, 1.2 * b, 0.96 * a, b + 0.26 * CH); ctx.quadraticCurveTo(0, b + 0.46 * CH, -0.96 * a, b + 0.26 * CH);
      ctx.bezierCurveTo(-1.16 * a, 1.2 * b, -1.22 * a, 0.6 * b, -1.1 * a, -0.1 * b); ctx.closePath();
      rellenaTraza(ctx, c, tinta, G2);
      for (const s of [-1, 1]) curva(ctx, s * 0.4 * a, -0.5 * b, s * 0.5 * a, 0.5 * b, s * 0.42 * a, b + 0.24 * CH, G3, brillo);
      return;
    }
    if (A.pelo === 'rizado') { nube(ctx, discosRizo(S, 0, 350, true).concat([[0, 0, 110]]), c, tinta, G2); return; }
    if (A.pelo === 'mono') ovalo(ctx, 0, -b - 26, 44, 40, 0, c, tinta, G2);
    ctx.beginPath();
    if (A.pelo === 'pincho') {
      const n = 9;
      { const q = puntoCab(S, 150, 9); ctx.moveTo(q[0], q[1]); arco(ctx, S, 150, 196, 9, false, 6); }
      for (let i = 0; i <= 2 * n; i++) { const p = puntoCab(S, 196 + (148 * i) / (2 * n), i % 2 ? 46 : 8); ctx.lineTo(p[0], p[1]); }
      arco(ctx, S, 344, 390, 9, false, 6);
      { const q = puntoCab(S, 390, 9); ctx.lineTo(q[0], q[1]); } ctx.quadraticCurveTo(0, 0.86 * b, puntoCab(S, 150, 9)[0], puntoCab(S, 150, 9)[1]);
    } else { arco(ctx, S, 150, 390, 9, true, 36); ctx.quadraticCurveTo(0, 0.86 * b, puntoCab(S, 150, 9)[0], puntoCab(S, 150, 9)[1]); }
    ctx.closePath(); rellenaTraza(ctx, c, tinta, G2);
    if (A.pelo === 'coleta') {
      ctx.beginPath(); ctx.moveTo(-0.2 * a, -0.42 * b); ctx.bezierCurveTo(-0.5 * a, 0.3 * b, -0.3 * a, 1.2 * b, 0, b + 0.3 * CH);
      ctx.bezierCurveTo(0.3 * a, 1.2 * b, 0.5 * a, 0.3 * b, 0.2 * a, -0.42 * b); ctx.closePath(); rellenaTraza(ctx, c, tinta, G2);
      ovalo(ctx, 0, -0.42 * b, 0.26 * a, 11, 0, brillo, tinta, G3);
    }
    mechas();
    return;
  }
  let pd, pi;
  switch (A.pelo) {
    case 'corto':
      ctx.beginPath(); arco(ctx, S, 192, 348, 9, true);
      ctx.quadraticCurveTo(0.84 * a, -0.3 * b, 0.7 * a, -0.5 * b);
      ctx.quadraticCurveTo(0.46 * a, -0.7 * b, 0.28 * a, -0.62 * b);
      ctx.quadraticCurveTo(-0.25 * a, -0.42 * b, -0.72 * a, -0.47 * b);
      pi = puntoCab(S, 192, 9); ctx.quadraticCurveTo(-0.86 * a, -0.32 * b, pi[0], pi[1]); ctx.closePath();
      rellenaTraza(ctx, c, tinta, G2); mechas();
      break;
    case 'flequillo': {
      ctx.beginPath(); arco(ctx, S, 170, 370, 9, true, 22);
      ctx.quadraticCurveTo(0.84 * a, 0.12 * b, 0.78 * a, -0.34 * b);
      const n = 4, x0 = 0.78 * a, x1 = -0.78 * a;
      for (let i = 1; i <= n; i++) { const xa = x0 + ((x1 - x0) * (i - 0.5)) / n, xb = x0 + ((x1 - x0) * i) / n; ctx.quadraticCurveTo(xa, -0.16 * b, xb, -0.34 * b); }
      pi = puntoCab(S, 170, 9); ctx.quadraticCurveTo(-0.84 * a, 0.12 * b, pi[0], pi[1]); ctx.closePath();
      rellenaTraza(ctx, c, tinta, G2); mechas();
      break;
    }
    case 'largo':
      ctx.beginPath(); arco(ctx, S, 184, 356, 9, true, 18);
      ctx.quadraticCurveTo(0.84 * a, -0.3 * b, 0.62 * a, -0.52 * b);
      ctx.quadraticCurveTo(0.3 * a, -0.74 * b, 0.1 * a, -0.86 * b);
      ctx.quadraticCurveTo(-0.28 * a, -0.72 * b, -0.62 * a, -0.5 * b);
      pi = puntoCab(S, 184, 9); ctx.quadraticCurveTo(-0.84 * a, -0.3 * b, pi[0], pi[1]); ctx.closePath();
      rellenaTraza(ctx, c, tinta, G2); mechas();
      break;
    case 'rizado': {
      const ds = discosRizo(S, 180, 360, false);
      nube(ctx, ds, c, tinta, G2);
      ctx.strokeStyle = mezcla(c, tinta, 0.3); ctx.lineWidth = G3 * 0.8; ctx.beginPath();
      for (let i = 1; i < ds.length; i += 2) if (ds[i][2] < 36) { ctx.moveTo(ds[i][0] + 13, ds[i][1] + 2); ctx.arc(ds[i][0], ds[i][1] + 2, 13, 0, 3.6); }
      ctx.stroke();
      break;
    }
    case 'mono': case 'coleta': case 'tupe':
      if (A.pelo === 'tupe') { ctx.save(); ctx.rotate(-0.2); ovalo(ctx, 0.3 * a, -b + 2, 0.66 * a, 0.36 * b, 0, c, tinta, G2 * 2); ctx.restore(); }
      ctx.beginPath(); arco(ctx, S, 190, 350, 9, true);
      ctx.quadraticCurveTo(0.8 * a, -0.34 * b, 0.6 * a, -0.52 * b);
      ctx.quadraticCurveTo(0, -0.8 * b, -0.6 * a, -0.52 * b);
      pi = puntoCab(S, 190, 9); ctx.quadraticCurveTo(-0.8 * a, -0.34 * b, pi[0], pi[1]); ctx.closePath();
      if (A.pelo === 'tupe') { ctx.strokeStyle = tinta; ctx.lineWidth = G2 * 2; ctx.stroke(); ctx.fillStyle = c; ctx.fill(); ctx.save(); ctx.rotate(-0.2); ovalo(ctx, 0.3 * a, -b + 2, 0.66 * a, 0.36 * b, 0, c, null, 0); ctx.restore(); curva(ctx, -0.1 * a, -1.02 * b, 0.36 * a, -1.26 * b, 0.8 * a, -0.98 * b, G3, brillo); } else { rellenaTraza(ctx, c, tinta, G2); mechas(); }
      break;
    case 'calvo':
      for (const s of [-1, 1]) {
        const g0 = s < 0 ? 156 : 384, g1 = s < 0 ? 216 : 324;
        pd = puntoCab(S, g0, 10);
        ctx.beginPath(); arco(ctx, S, g0, g1, 10, true, 10); ctx.quadraticCurveTo(s * 0.64 * a, -0.08 * b, pd[0], pd[1]); ctx.closePath();
        rellenaTraza(ctx, c, tinta, G2);
      }
      break;
    case 'pincho': {
      const n = 8;
      ctx.beginPath();
      for (let i = 0; i <= 2 * n; i++) { const p = puntoCab(S, 190 + (160 * i) / (2 * n) + (i % 2 ? 5 : 0), i % 2 ? 50 : 8); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
      ctx.quadraticCurveTo(0.8 * a, -0.3 * b, 0.66 * a, -0.5 * b);
      for (let i = 1; i <= 5; i++) ctx.lineTo(0.66 * a - (1.32 * a * i) / 5, -0.5 * b - (i % 2 ? 0.16 * b : 0) + (i === 5 ? 0 : 0));
      pi = puntoCab(S, 190, 8); ctx.quadraticCurveTo(-0.8 * a, -0.3 * b, pi[0], pi[1]); ctx.closePath();
      rellenaTraza(ctx, c, tinta, G2);
      break;
    }
    default:
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Sombreros (en coordenadas de la cabeza)
// ---------------------------------------------------------------------------------------------------------------------
function dibSombrero(ctx, A, S, atras) {
  const c1 = A.colorSombrero, c2 = A.colorSombrero2, tinta = A.tinta, a = CA, b = CB, yb = Y_SOMB;
  const hw = (semi(yb, S, 1) + semi(yb, S, -1)) / 2 + 7;
  const dx = atras ? 0 : S.fx * 0.5;                 // lo que mira al frente se corre con la cara
  const som = mezcla(c1, tinta, 0.28);
  const cupula = (d, y0, comba) => {                 // casquete que sigue el cráneo, de y0 hacia arriba
    const g = Math.asin(limitar(-y0 / b, -1, 1)) / RAD;   // grados sobre la horizontal (aprox.)
    ctx.beginPath(); arco(ctx, S, 180 + g, 360 - g, d, true, 18);
    const p = puntoCab(S, 180 + g, d); ctx.quadraticCurveTo(0, y0 + comba + (p[1] - y0), p[0], p[1]); ctx.closePath();
  };
  switch (A.sombrero) {
    case 'casco': {
      ctx.beginPath(); ctx.moveTo(-hw * 0.94, yb + 2);
      ctx.bezierCurveTo(-hw, yb - 96, -hw * 0.56, -b - 36, 0, -b - 36);
      ctx.bezierCurveTo(hw * 0.56, -b - 36, hw, yb - 96, hw * 0.94, yb + 2);
      ctx.quadraticCurveTo(0, yb + 16, -hw * 0.94, yb + 2); ctx.closePath();
      rellenaTraza(ctx, c1, tinta, G2);
      curva(ctx, -hw * 0.9, yb - 20, 0, yb - 6, hw * 0.9, yb - 20, 9, c2);
      for (let i = -2; i <= 2; i++) disco(ctx, i * hw * 0.36, yb - 13 - Math.abs(i) * 3.2, 4.6, claro(c1, 0.6));
      ovalo(ctx, dx, yb + 7, hw + 62, 17, 0, claro(c1, 0.16), tinta, G2);
      break;
    }
    case 'yelmo': {
      // penacho
      ctx.beginPath(); ctx.moveTo(8, -b - 10); ctx.bezierCurveTo(30, -b - 86, -40, -b - 96, -86, -b - 50);
      ctx.bezierCurveTo(-60, -b - 52, -40, -b - 40, -22, -b - 10); ctx.closePath(); rellenaTraza(ctx, c2, tinta, G2);
      ctx.beginPath();
      if (atras) { arco(ctx, S, 148, 392, 13, true, 30); ctx.quadraticCurveTo(0, 0.86 * b, puntoCab(S, 148, 13)[0], puntoCab(S, 148, 13)[1]); } else {
        arco(ctx, S, 142, 398, 13, true, 30);
        ctx.lineTo(0.6 * a, 0.56 * b); ctx.quadraticCurveTo(0.66 * a, yb + 14, 0.5 * a, yb + 12);
        ctx.quadraticCurveTo(dx, yb + 2, -0.5 * a, yb + 12); ctx.quadraticCurveTo(-0.66 * a, yb + 14, -0.6 * a, 0.56 * b);
      }
      ctx.closePath(); rellenaTraza(ctx, c1, tinta, G2);
      curva(ctx, 0, -b - 12, 0, yb - 40, atras ? 0 : dx, yb + 6, G3, som);
      if (!atras) caja(ctx, S.fx - 9, yb + 4, 18, 0.26 * b - yb, 8, c1, tinta, G3 * 1.3);
      break;
    }
    case 'corona': {
      const yc = -b + 0.17 * CH, w = (semi(yc, S, 1) + semi(yc, S, -1)) / 2 + 6, yt = yc - 80;
      ctx.beginPath(); ctx.moveTo(-w, yc); ctx.lineTo(-w - 8, yt + 6);
      ctx.lineTo(-w * 0.58, yc - 36); ctx.lineTo(-w * 0.3, yt); ctx.lineTo(0, yc - 38); ctx.lineTo(w * 0.3, yt); ctx.lineTo(w * 0.58, yc - 36);
      ctx.lineTo(w + 8, yt + 6); ctx.lineTo(w, yc); ctx.quadraticCurveTo(0, yc + 18, -w, yc); ctx.closePath();
      rellenaTraza(ctx, c1, tinta, G2);
      curva(ctx, -w + 4, yc - 22, 0, yc - 5, w - 4, yc - 22, G3, mezcla(c1, tinta, 0.45));
      for (const x of [-w - 8, -w * 0.3, w * 0.3, w + 8]) ovalo(ctx, x, (Math.abs(x) > w ? yt + 6 : yt) - 3, 8, 8, 0, c1, tinta, G3);
      if (!atras) for (let i = -1; i <= 1; i++) ovalo(ctx, i * w * 0.5 + dx * 0.5, yc - 7 - Math.abs(i) * 3, 8.5, 8.5, 0, c2, tinta, G3);
      break;
    }
    case 'capucha': {
      // pico hacia atrás
      ctx.beginPath(); ctx.moveTo(-0.1 * a, -1.12 * b); ctx.quadraticCurveTo(-0.7 * a, -1.5 * b, -1.16 * a, -1.2 * b);
      ctx.quadraticCurveTo(-0.96 * a, -1.02 * b, -1.0 * a, -0.5 * b); ctx.closePath(); rellenaTraza(ctx, c1, tinta, G2);
      // sigue la cabeza con holgura y cae en esclavina sobre los hombros
      ctx.beginPath(); arco(ctx, S, 152, 388, 24, true, 30);
      ctx.quadraticCurveTo(1.14 * a, 0.98 * b, 1.04 * a, b + 0.25 * CH);
      ctx.quadraticCurveTo(0, b + 0.36 * CH, -1.04 * a, b + 0.25 * CH);
      { const p = puntoCab(S, 152, 24); ctx.quadraticCurveTo(-1.14 * a, 0.98 * b, p[0], p[1]); }
      ctx.closePath();
      if (!atras) { ctx.moveTo(dx * 1.2 + 0.85 * a, 0.05 * b); ctx.ellipse(dx * 1.2, 0.05 * b, 0.85 * a, 0.89 * b, 0, 0, TAU, true); }
      ctx.fillStyle = c1; ctx.fill('evenodd'); ctx.strokeStyle = tinta; ctx.lineWidth = G2; ctx.stroke();
      if (atras) curva(ctx, -0.2 * a, -1.1 * b, 0.08 * a, 0, 0, b + 0.2 * CH, G3, som);
      else for (const s of [-1, 1]) curva(ctx, s * 0.9 * a, 0.86 * b, s * 0.56 * a, 1.16 * b, s * 0.62 * a, b + 0.26 * CH, G3, som);
      break;
    }
    case 'gorra': {
      cupula(10, yb, 13); rellenaTraza(ctx, c1, tinta, G2);
      if (atras) { ctx.beginPath(); ctx.ellipse(0, yb + 6, 34, 20, 0, Math.PI, TAU); ctx.closePath(); rellenaTraza(ctx, A.colorPelo && A.pelo ? A.colorPelo : A.piel, tinta, G3 * 1.3); } else {
        curva(ctx, dx, -b - 8, dx + 0.5 * a, -0.9 * b, dx + 0.62 * a, yb + 6, G3, som);
        ctx.beginPath(); ctx.moveTo(dx - 0.1 * hw, yb + 12); ctx.quadraticCurveTo(0.75 * hw, yb - 10, hw + 70, yb + 12);
        ctx.quadraticCurveTo(hw + 80, yb + 24, hw + 62, yb + 29); ctx.quadraticCurveTo(0.7 * hw, yb + 38, dx - 0.1 * hw, yb + 25); ctx.closePath();
        rellenaTraza(ctx, c2, tinta, G2);
      }
      ovalo(ctx, 0, -b - 10, 9, 6, 0, c2, tinta, G3);
      break;
    }
    case 'chistera': {
      ctx.beginPath(); ctx.moveTo(-86, yb + 2); ctx.lineTo(-95, yb - 176); ctx.quadraticCurveTo(0, yb - 194, 95, yb - 176); ctx.lineTo(86, yb + 2);
      ctx.quadraticCurveTo(0, yb + 14, -86, yb + 2); ctx.closePath(); rellenaTraza(ctx, c1, tinta, G2);
      ctx.beginPath(); ctx.moveTo(-87, yb - 14); ctx.lineTo(-89, yb - 50); ctx.quadraticCurveTo(0, yb - 38, 89, yb - 50); ctx.lineTo(87, yb - 14);
      ctx.quadraticCurveTo(0, yb - 2, -87, yb - 14); ctx.closePath(); rellenaTraza(ctx, c2, tinta, G3);
      ovalo(ctx, dx * 0.6, yb + 4, hw + 36, 14, 0, c1, tinta, G2);
      break;
    }
    case 'visera': {
      ctx.beginPath(); ctx.moveTo(-hw + 1, yb - 12); ctx.quadraticCurveTo(0, yb + 2, hw - 1, yb - 12); ctx.lineTo(hw, yb + 6);
      ctx.quadraticCurveTo(0, yb + 20, -hw, yb + 6); ctx.closePath(); rellenaTraza(ctx, c2, tinta, G3 * 1.3);
      if (!atras) {
        ctx.beginPath(); ctx.moveTo(-hw - 14, yb + 2); ctx.quadraticCurveTo(dx * 2, yb + 100, hw + 30, yb + 2);
        ctx.quadraticCurveTo(dx, yb + 20, -hw - 8, yb + 2); ctx.closePath();
        ctx.globalAlpha = 0.78; ctx.fillStyle = c1; ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = tinta; ctx.lineWidth = G2 * 0.85; ctx.stroke();
      }
      break;
    }
    case 'turbante': {
      ctx.beginPath(); ctx.moveTo(-hw - 6, yb + 8);
      ctx.bezierCurveTo(-hw - 50, yb - 40, -hw - 20, -b - 64, 0, -b - 64);
      ctx.bezierCurveTo(hw + 20, -b - 64, hw + 50, yb - 40, hw + 6, yb + 8);
      ctx.quadraticCurveTo(0, yb + 26, -hw - 6, yb + 8); ctx.closePath(); rellenaTraza(ctx, c1, tinta, G2);
      const px = dx + 8, py = yb - 6;
      curva(ctx, -hw - 16, yb - 36, -30, yb - 70, px, py, G3, som);
      curva(ctx, -hw + 6, -b - 30, 0, -b - 16, px, py, G3, som);
      curva(ctx, hw + 16, yb - 40, 50, yb - 60, px, py, G3, som);
      curva(ctx, hw - 20, -b - 44, 40, -b - 20, px, py, G3, som);
      if (!atras) ovalo(ctx, px, py - 4, 12, 13, 0, c2, tinta, G3);
      break;
    }
    case 'gorro': {
      ovalo(ctx, 0, -b - 52, 23, 23, 0, c2, tinta, G2);
      ctx.beginPath(); ctx.moveTo(-hw - 4, yb - 10); ctx.bezierCurveTo(-hw - 6, yb - 92, -64, -b - 46, 0, -b - 46);
      ctx.bezierCurveTo(64, -b - 46, hw + 6, yb - 92, hw + 4, yb - 10); ctx.closePath(); rellenaTraza(ctx, c1, tinta, G2);
      ctx.beginPath(); ctx.moveTo(-hw - 7, yb - 30); ctx.quadraticCurveTo(0, yb - 16, hw + 7, yb - 30); ctx.lineTo(hw + 7, yb + 4);
      ctx.quadraticCurveTo(0, yb + 20, -hw - 7, yb + 4); ctx.closePath(); rellenaTraza(ctx, c2, tinta, G2);
      ctx.strokeStyle = mezcla(c2, tinta, 0.35); ctx.lineWidth = G3 * 0.8; ctx.beginPath();
      for (let i = -4; i <= 4; i++) { const x = (i * hw) / 4.6, k = 1 - (x * x) / (hw * hw); ctx.moveTo(x, yb - 30 + 14 * k + 6); ctx.lineTo(x, yb + 4 + 16 * k - 6); }
      ctx.stroke();
      break;
    }
    case 'sombrero': {
      ctx.beginPath(); ctx.moveTo(-94, yb + 2); ctx.bezierCurveTo(-104, yb - 60, -88, yb - 108, -42, yb - 102);
      ctx.quadraticCurveTo(0, yb - 86, 42, yb - 102); ctx.bezierCurveTo(88, yb - 108, 104, yb - 60, 94, yb + 2);
      ctx.quadraticCurveTo(0, yb + 14, -94, yb + 2); ctx.closePath(); rellenaTraza(ctx, c1, tinta, G2);
      ctx.beginPath(); ctx.moveTo(-96, yb - 12); ctx.lineTo(-98, yb - 40); ctx.quadraticCurveTo(0, yb - 28, 98, yb - 40); ctx.lineTo(96, yb - 12);
      ctx.quadraticCurveTo(0, yb, -96, yb - 12); ctx.closePath(); rellenaTraza(ctx, c2, tinta, G3);
      ctx.beginPath(); ctx.moveTo(-hw - 76 + dx, yb - 14); ctx.quadraticCurveTo(dx, yb + 30, hw + 82 + dx, yb - 14);
      ctx.quadraticCurveTo(hw + 92 + dx, yb - 2, hw + 70 + dx, yb + 6); ctx.quadraticCurveTo(dx, yb + 46, -hw - 64 + dx, yb + 6);
      ctx.quadraticCurveTo(-hw - 86 + dx, yb - 2, -hw - 76 + dx, yb - 14); ctx.closePath(); rellenaTraza(ctx, claro(c1, 0.1), tinta, G2);
      break;
    }
    case 'casco_obra': {
      cupula(13, yb, 12); rellenaTraza(ctx, c1, tinta, G2);
      for (const s of [-1, 1]) curva(ctx, s * 15, -b - 12, s * 20, -0.8 * b, s * 16 + dx * 0.5, yb, G3, mezcla(c1, tinta, 0.35));
      if (!atras) { ctx.beginPath(); ctx.moveTo(hw * 0.2, yb + 2); ctx.quadraticCurveTo(hw + 10, yb - 8, hw + 50, yb + 12); ctx.quadraticCurveTo(hw + 10, yb + 28, hw * 0.2, yb + 18); ctx.closePath(); rellenaTraza(ctx, c2, tinta, G2); }
      ovalo(ctx, dx * 0.5, yb + 6, hw + 18, 11, 0, c2, tinta, G2);
      break;
    }
    case 'cinta': {
      const y0 = yb - 6, sl = semi(y0 + 12, S, -1) + 7, sd = semi(y0 + 12, S, 1) + 7;
      if (atras) { for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, y0 + 14); ctx.quadraticCurveTo(s * 30, y0 + 50, s * 18, y0 + 96); ctx.lineTo(s * 40, y0 + 88); ctx.quadraticCurveTo(s * 46, y0 + 44, 6 * s, y0 + 8); ctx.closePath(); rellenaTraza(ctx, c1, tinta, G3 * 1.3); } } else {
        for (const k of [0, 1]) { ctx.beginPath(); ctx.moveTo(-sl + 4, y0 + 10); ctx.quadraticCurveTo(-sl - 40, y0 + 20 + k * 30, -sl - 54 + k * 14, y0 + 60 + k * 26); ctx.lineTo(-sl - 34 + k * 14, y0 + 66 + k * 22); ctx.quadraticCurveTo(-sl - 22, y0 + 34 + k * 20, -sl + 2, y0 + 22); ctx.closePath(); rellenaTraza(ctx, c1, tinta, G3 * 1.3); }
      }
      ctx.beginPath(); ctx.moveTo(-sl, y0); ctx.quadraticCurveTo(0, y0 + 15, sd, y0); ctx.lineTo(sd, y0 + 24); ctx.quadraticCurveTo(0, y0 + 40, -sl, y0 + 24); ctx.closePath();
      rellenaTraza(ctx, c1, tinta, G2 * 0.85);
      if (atras) ovalo(ctx, 0, y0 + 20, 13, 12, 0, c1, tinta, G3 * 1.3); else ovalo(ctx, -sl, y0 + 13, 11, 13, 0, c1, tinta, G3 * 1.3);
      break;
    }
    case 'bonete': {
      ctx.beginPath(); ctx.moveTo(-hw - 2, yb + 2); ctx.bezierCurveTo(-hw - 26, yb - 50, -hw - 12, -b - 44, -52, -b - 42);
      ctx.quadraticCurveTo(0, -b - 30, 52, -b - 42); ctx.bezierCurveTo(hw + 12, -b - 44, hw + 26, yb - 50, hw + 2, yb + 2);
      ctx.quadraticCurveTo(0, yb + 16, -hw - 2, yb + 2); ctx.closePath(); rellenaTraza(ctx, c1, tinta, G2);
      for (const s of [-1, 1]) curva(ctx, s * 54, -b - 40, s * 40, -0.9 * b, s * 34, yb - 22, G3, som);
      ctx.beginPath(); ctx.moveTo(-hw - 5, yb - 22); ctx.quadraticCurveTo(0, yb - 8, hw + 5, yb - 22); ctx.lineTo(hw + 2, yb + 2);
      ctx.quadraticCurveTo(0, yb + 16, -hw - 2, yb + 2); ctx.closePath(); rellenaTraza(ctx, c2, tinta, G3 * 1.3);
      ovalo(ctx, 0, -b - 40, 9, 8, 0, c2, tinta, G3);
      break;
    }
    case 'boina': {
      linea(ctx, 12, -b - 40, 20, -b - 58, 8, tinta);
      ctx.beginPath(); ctx.moveTo(-hw - 4, yb - 2); ctx.bezierCurveTo(-hw - 34, yb - 70, -44, -b - 46, 30, -b - 42);
      ctx.bezierCurveTo(hw + 56, -b - 36, hw + 56, yb - 30, hw + 6, yb); ctx.quadraticCurveTo(0, yb + 16, -hw - 4, yb - 2); ctx.closePath();
      rellenaTraza(ctx, c1, tinta, G2);
      curva(ctx, -hw + 2, yb - 8, 0, yb + 6, hw, yb - 6, G3, mezcla(c2, tinta, 0.45));
      break;
    }
    case 'cocinero': {
      ctx.beginPath(); ctx.moveTo(-hw + 8, yb - 40); ctx.bezierCurveTo(-hw - 46, yb - 60, -hw - 34, yb - 156, -52, yb - 144);
      ctx.bezierCurveTo(-32, yb - 192, 42, yb - 192, 56, yb - 144); ctx.bezierCurveTo(hw + 38, yb - 156, hw + 46, yb - 60, hw - 8, yb - 40); ctx.closePath();
      rellenaTraza(ctx, c1, tinta, G2);
      for (const s of [-1, 0.2]) curva(ctx, s * 50, yb - 132, s * 40 - 10, yb - 90, s * 44, yb - 50, G3, mezcla(c1, tinta, 0.22));
      ctx.beginPath(); ctx.moveTo(-hw + 2, yb - 44); ctx.quadraticCurveTo(0, yb - 30, hw - 2, yb - 44); ctx.lineTo(hw + 2, yb + 2);
      ctx.quadraticCurveTo(0, yb + 16, -hw - 2, yb + 2); ctx.closePath(); rellenaTraza(ctx, c2, tinta, G2);
      break;
    }
    case 'policia': {
      ctx.beginPath(); ctx.moveTo(-hw - 2, yb - 26); ctx.lineTo(-hw - 30, yb - 82); ctx.quadraticCurveTo(0, yb - 122, hw + 30, yb - 82); ctx.lineTo(hw + 2, yb - 26);
      ctx.quadraticCurveTo(0, yb - 14, -hw - 2, yb - 26); ctx.closePath(); rellenaTraza(ctx, c1, tinta, G2);
      ctx.beginPath(); ctx.moveTo(-hw - 3, yb - 30); ctx.quadraticCurveTo(0, yb - 16, hw + 3, yb - 30); ctx.lineTo(hw + 2, yb + 2);
      ctx.quadraticCurveTo(0, yb + 16, -hw - 2, yb + 2); ctx.closePath(); rellenaTraza(ctx, c2, tinta, G2);
      if (!atras) {
        ctx.beginPath(); ctx.moveTo(-hw * 0.7 + dx, yb + 6); ctx.quadraticCurveTo(dx * 1.6, yb + 46, hw * 0.86 + dx, yb + 6); ctx.quadraticCurveTo(dx, yb + 18, -hw * 0.7 + dx, yb + 6); ctx.closePath();
        rellenaTraza(ctx, mezcla(c2, tinta, 0.6), tinta, G2 * 0.85);
        ovalo(ctx, dx, yb - 58, 14, 16, 0, '#ecc65a', tinta, G3);
      }
      break;
    }
    case 'birrete': {
      cupula(9, yb, 12); rellenaTraza(ctx, c1, tinta, G2);
      poli(ctx, [-hw - 44, -b - 20, dx, -b - 54, hw + 44, -b - 20, dx, -b + 10], c1, tinta, G2);
      ctx.beginPath(); ctx.moveTo(dx, -b - 22); ctx.lineTo(hw + 24, -b - 14); ctx.lineTo(hw + 26, -b + 36); ctx.strokeStyle = c2; ctx.lineWidth = G3 * 1.2; ctx.stroke();
      ovalo(ctx, hw + 26, -b + 44, 8, 13, 0, c2, tinta, G3 * 0.8);
      ovalo(ctx, dx, -b - 22, 7, 5, 0, c2, tinta, G3 * 0.8);
      break;
    }
    case 'auriculares': {
      ctx.beginPath(); arco(ctx, S, 184, 356, 14, true, 20); ctx.strokeStyle = tinta; ctx.lineWidth = 20; ctx.stroke(); ctx.strokeStyle = c1; ctx.lineWidth = 9; ctx.stroke();
      for (const s of [-1, 1]) caja(ctx, s * (semi(0, S, s) + 6) - 15, -32, 30, 64, 12, c1, tinta, G2);
      if (!atras) { const x0 = semi(0, S, 1) + 6; curva(ctx, x0, 26, x0 - 6, S.bocaY + 30, S.bocaX + 44, S.bocaY + 8, G3 * 1.2, tinta); ovalo(ctx, S.bocaX + 40, S.bocaY + 8, 9, 7, 0, c2, tinta, G3); }
      break;
    }
    default:
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Cara (en coordenadas de la cabeza)
// ---------------------------------------------------------------------------------------------------------------------
function bocaAbierta(ctx, x, y, B, k, tinta) {
  const hw = (B.w * U) / 2, sup = B.sup * U * (0.55 + 0.45 * k), inf = B.inf * U * (0.3 + 0.7 * k);
  // labio de arriba: si sube, redondo (comisuras verticales); si baja (sonrisa), en arco con las comisuras en punta
  const traza = () => {
    ctx.beginPath(); ctx.moveTo(x - hw, y);
    if (sup > 0.4 * U) ctx.bezierCurveTo(x - hw, y - 1.33 * sup, x + hw, y - 1.33 * sup, x + hw, y); else ctx.quadraticCurveTo(x, y - 2 * sup, x + hw, y);
    ctx.bezierCurveTo(x + hw, y + 1.33 * inf, x - hw, y + 1.33 * inf, x - hw, y); ctx.closePath();
  };
  traza(); ctx.fillStyle = BOCA_DENTRO; ctx.fill();
  const alto = Math.max(sup, 0) + inf;
  if ((B.dientes || B.lengua) && alto > 3.2 * U) {
    ctx.save(); ctx.clip();
    if (B.lengua) ovalo(ctx, x + 0.08 * hw, y + inf * 1.02, hw * 0.62, inf * 0.52, 0, LENGUA, null, 0);
    if (B.dientes) { const y0 = y - Math.max(sup, 0); ctx.fillStyle = BLANCO; ctx.fillRect(x - hw, y0 - 4, 2 * hw, 4 + Math.max(0, -sup) + alto * 0.3); }
    ctx.restore(); traza();
  }
  ctx.strokeStyle = tinta; ctx.lineWidth = 3.5 * U; ctx.stroke();
}

function dibBoca(ctx, A, E, S, x, y) {
  const X = S.X, B = X.boca, tinta = A.tinta, u = U, gl = 3.7 * u, k = E.boca;
  if (k > 0.04) {                                    // hablando
    if (B.t === 'abierta') bocaAbierta(ctx, x, y, B, 0.55 + 0.5 * k, tinta);
    else bocaAbierta(ctx, x + (B.dx || 0) * u, y, X.habla, k, tinta);
    return;
  }
  const bx = x + (B.dx || 0) * u;
  switch (B.t) {
    case 'raya': linea(ctx, bx - (B.w * u) / 2, y - (B.g * u) / 2, bx + (B.w * u) / 2, y + (B.g * u) / 2, gl, tinta); break;
    case 'curva': {
      const hw = (B.w * u) / 2, g = (B.g || 0) * u;
      curva(ctx, bx - hw, y - B.c * u * 0.5 - g * 0.2, bx + g * 0.2, y + B.c * u * 1.5, bx + hw, y - B.c * u * 0.5 + g, gl, tinta);
      break;
    }
    case 'onda': {
      const hw = (B.w * u) / 2;
      if (B.lengua) ovalo(ctx, bx + hw * 0.45, y + 5.2 * u, 3.6 * u, 4.6 * u, 0, LENGUA, tinta, 1.8 * u);
      ctx.beginPath(); ctx.moveTo(bx - hw, y + 0.8 * u);
      ctx.bezierCurveTo(bx - hw * 0.6, y - 3.4 * u, bx - hw * 0.3, y + 3.6 * u, bx, y);
      ctx.bezierCurveTo(bx + hw * 0.3, y - 3.6 * u, bx + hw * 0.6, y + 3.4 * u, bx + hw, y - 0.8 * u);
      ctx.strokeStyle = tinta; ctx.lineWidth = gl * 0.9; ctx.stroke();
      break;
    }
    case 'pico': {
      const e = X.respira ? 1 + 0.22 * Math.sin(E.t * 1.7) : 1;
      ovalo(ctx, bx + 2 * u, y + u, 3.3 * u * e, 3.9 * u * e, 0, BOCA_DENTRO, tinta, 2.8 * u);
      break;
    }
    case 'dientes': {
      const w = B.w * u, h = B.h * u;
      caja(ctx, bx - w / 2, y - h / 2, w, h, h * 0.42, BLANCO, tinta, 3.2 * u);
      ctx.strokeStyle = tinta; ctx.lineWidth = 1.7 * u; ctx.beginPath();
      for (const q of [-0.25, 0, 0.25]) { ctx.moveTo(bx + q * w, y - h / 2); ctx.lineTo(bx + q * w, y + h / 2); }
      ctx.moveTo(bx - w / 2, y); ctx.lineTo(bx + w / 2, y); ctx.stroke();
      break;
    }
    case 'abierta': bocaAbierta(ctx, bx, y, B, 1, tinta); break;
    default:
  }
}

function dibOjo(ctx, A, E, S, O, x, y, lado, gx, gy) {
  const u = U, tinta = A.tinta, gl = 3.8 * u, p = E.parpadeo;
  switch (O.t) {
    case 'ovalo': {
      const e = O.e || 1, rx = 5 * u * e, ry = 7 * u * e, corte = O.c + (1 - O.c) * p;
      const ox = x + gx * 1.6 * u, oy = y + gy * 1.4 * u;
      if (corte >= 0.9) { linea(ctx, x - 7 * u, y + 1.5 * u, x + 7 * u, y + 1.5 * u, gl, tinta); break; }
      if (corte <= 0.02) { ctx.beginPath(); ctx.ellipse(ox, oy, rx, ry, 0, 0, TAU); ctx.fillStyle = tinta; ctx.fill(); break; }
      const yl = -ry + corte * 2 * ry * 0.94, q = Math.asin(limitar(yl / ry, -1, 1));
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(-lado * O.inc * RAD);
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, q, Math.PI - q); ctx.closePath(); ctx.fillStyle = tinta; ctx.fill();
      linea(ctx, -rx - 2.4 * u, yl, rx + 2.4 * u, yl, 3.4 * u, tinta);
      ctx.restore();
      break;
    }
    case 'arco': curva(ctx, x - 7.5 * u, y + 2.5 * u, x, y - 8.5 * u, x + 7.5 * u, y + 2.5 * u, gl, tinta); break;
    case 'valle': curva(ctx, x - 7.5 * u, y - 1 * u, x, y + 8 * u, x + 7.5 * u, y - 1 * u, gl, tinta); break;
    case 'aprieto':
      ctx.beginPath(); ctx.moveTo(x + 6.5 * u * lado, y - 5.5 * u); ctx.lineTo(x - 5 * u * lado, y); ctx.lineTo(x + 6.5 * u * lado, y + 5.5 * u);
      ctx.strokeStyle = tinta; ctx.lineWidth = gl; ctx.stroke();
      break;
    case 'circulo': {
      const r = O.r * u, xc = x - lado * 1.2 * u;      // casi se tocan
      if (p >= 0.9) { linea(ctx, xc - r * 0.8, y + 2 * u, xc + r * 0.8, y + 2 * u, gl, tinta); break; }
      ovalo(ctx, xc, y, r, r, 0, BLANCO, tinta, 2.8 * u);
      disco(ctx, xc + gx * (r - 5.2 * u) + 0.6 * u, y + gy * (r - 5.2 * u) + 0.6 * u, O.p * u, tinta);
      if (p > 0.03) {
        const yl = -r + p * 2 * r, q = Math.asin(limitar(yl / (r + 1.4 * u), -1, 1));
        ctx.beginPath(); ctx.arc(xc, y, r + 1.5 * u, Math.PI - q, TAU + q); ctx.closePath(); ctx.fillStyle = A.piel; ctx.fill();
        linea(ctx, xc - r - u, y + yl, xc + r + u, y + yl, 3 * u, tinta);
      }
      break;
    }
    case 'espiral': {
      ctx.beginPath();
      const f = E.t * 5 * lado;
      for (let i = 0; i <= 26; i++) { const a = (i / 26) * TAU * 2.1 + f, r = (0.8 + (8.2 * i) / 26) * u; if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      ctx.strokeStyle = tinta; ctx.lineWidth = 2.5 * u; ctx.stroke();
      break;
    }
    case 'dolar': dolar(ctx, x, y, 13 * u, '#1f8a4c', 3 * u); break;
    default:
  }
}

function dibCara(ctx, A, E, S) {
  const X = S.X, u = U, tinta = A.tinta, a = CA, b = CB;
  const fx = S.fx, ey = S.ojoY, mxB = S.bocaX, myB = S.bocaY;
  const conAla = A.sombrero && SOMB[A.sombrero].ala;
  const gx = limitar(E.mx + (X.mirada ? X.mirada[0] : 0), -1, 1), gy = limitar(E.my + (X.mirada ? X.mirada[1] : 0), -1, 1);
  const cb = A.colorBarba;

  // barba (por debajo de la boca)
  if (A.barba === 'perilla') {
    ctx.beginPath(); ctx.moveTo(mxB - 9 * u, myB + 8.5 * u); ctx.quadraticCurveTo(mxB, myB + 5 * u, mxB + 9 * u, myB + 8.5 * u);
    ctx.quadraticCurveTo(mxB + 9 * u, b + 2, mxB, b + 16); ctx.quadraticCurveTo(mxB - 9 * u, b + 2, mxB - 9 * u, myB + 8.5 * u); ctx.closePath();
    rellenaTraza(ctx, cb, tinta, G3 * 1.4);
  } else if (A.barba) {
    // de patilla a patilla por fuera de la mandíbula; por dentro rodea la boca (la boca queda sobre la piel)
    const pd = puntoCab(S, 2, 8), yi = myB + 11.5 * u;
    ctx.beginPath();
    if (A.barba === 'larga') {
      arco(ctx, S, 2, 56, 8, true, 8);
      ctx.bezierCurveTo(0.6 * a, 1.25 * b, 0.26 * a, 1.72 * b, mxB * 0.5, b + 0.42 * CH);
      const q = puntoCab(S, 124, 8); ctx.bezierCurveTo(-0.26 * a, 1.72 * b, -0.6 * a, 1.25 * b, q[0], q[1]);
      arco(ctx, S, 124, 178, 8, false, 8);
    } else arco(ctx, S, 2, 178, 8, true, 24);
    ctx.quadraticCurveTo(-0.8 * a, 0.12 * b, -0.52 * a, 0.3 * b);
    ctx.bezierCurveTo(-0.34 * a, 0.42 * b, -0.36 * a + mxB, yi, mxB, yi);
    ctx.bezierCurveTo(0.36 * a + mxB, yi, 0.34 * a + mxB, 0.42 * b, 0.52 * a + mxB, 0.3 * b);
    ctx.quadraticCurveTo(0.8 * a, 0.12 * b, pd[0], pd[1]); ctx.closePath();
    rellenaTraza(ctx, cb, tinta, G2 * 0.85);
  }

  dibBoca(ctx, A, E, S, mxB, myB);

  if (A.bigote === 'fino') {
    for (const s of [-1, 1]) afilado(ctx, mxB + s * 1.6 * u, myB - 8.2 * u, mxB + s * 12.5 * u, myB - 6 * u, 3.4 * u, 1.3 * u, cb);
  } else if (A.bigote === 'grande') {
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(mxB - s * u, myB - 9.4 * u); ctx.quadraticCurveTo(mxB + s * 9 * u, myB - 12.5 * u, mxB + s * 18.5 * u, myB - 2.6 * u);
      ctx.quadraticCurveTo(mxB + s * 9 * u, myB - 1.4 * u, mxB - s * u, myB - 3.6 * u); ctx.closePath();
      rellenaTraza(ctx, cb, tinta, G3);
    }
  }

  // ojos (los cristales de las gafas van por debajo; la montura, por encima)
  const sep = 13.5 * u, rg = 11 * u, sol = A.gafas === 'sol';
  const cristal = (x, relleno, borde) => {
    if (A.gafas === 'redondas') ovalo(ctx, x, ey, rg, rg, 0, relleno, borde, 3.1 * u);
    else if (sol) { ctx.beginPath(); ctx.moveTo(x - rg * 1.08, ey - rg * 0.7); ctx.lineTo(x + rg * 1.08, ey - rg * 0.7); ctx.quadraticCurveTo(x + rg * 1.1, ey + rg * 0.95, x, ey + rg * 0.9); ctx.quadraticCurveTo(x - rg * 1.1, ey + rg * 0.95, x - rg * 1.08, ey - rg * 0.7); ctx.closePath(); rellenaTraza(ctx, relleno, borde, 3.1 * u); } else caja(ctx, x - rg * 1.05, ey - rg * 0.82, rg * 2.1, rg * 1.64, rg * 0.36, relleno, borde, 3.1 * u);
  };
  if (A.gafas) for (const lado of [-1, 1]) cristal(fx + lado * (sep + 0.4 * u), sol ? '#1d1622' : mezcla(A.piel, '#bfe2ff', 0.42), null);
  if (!sol) {
    for (const lado of [-1, 1]) {
      const O = (lado < 0 ? X.ojoI : X.ojoD) || X.ojos, x = fx + lado * sep;
      dibOjo(ctx, A, E, S, O, x, ey, lado, gx, gy);
      if (A.pestanas && O.t === 'ovalo' && O.c + (1 - O.c) * E.parpadeo < 0.6) {
        for (const k of [0, 1]) linea(ctx, x + lado * (2.5 + 2.6 * k) * u + gx * 1.6 * u, ey - (5.8 - 1.8 * k) * u + gy * 1.4 * u, x + lado * (5 + 3.8 * k) * u + gx * 1.6 * u, ey - (9.6 - 3 * k) * u + gy * 1.4 * u, 1.9 * u, tinta);
      }
    }
  }
  if (X.lagrimas) {
    for (const lado of [-1, 1]) for (let k = 0; k < 2; k++) {
      const q = E.t * 0.9 + k * 0.5 + (lado > 0 ? 0.27 : 0), f = q - Math.floor(q), r = (2.2 + 2.6 * Math.sin(f * Math.PI)) * u;
      const x = fx + lado * (sep + (4 + 5 * f) * u), y = ey + (5 + 30 * f) * u;
      ctx.beginPath(); ctx.moveTo(x, y - r * 1.9); ctx.quadraticCurveTo(x + r * 1.5, y + r * 0.4, x, y + r); ctx.quadraticCurveTo(x - r * 1.5, y + r * 0.4, x, y - r * 1.9); ctx.closePath();
      rellenaTraza(ctx, LAGRIMA, tinta, 1.5 * u);
    }
  }

  // gafas
  if (A.gafas) {
    const r = rg, gm = 3.1 * u;
    linea(ctx, fx - sep - r, ey - 2 * u, -semi(ey - 5 * u, S, -1) + 3, ey - 6 * u, gm, tinta);
    linea(ctx, fx + sep + r, ey - 2 * u, semi(ey - 5 * u, S, 1) - 3, ey - 6 * u, gm, tinta);
    for (const lado of [-1, 1]) cristal(fx + lado * (sep + 0.4 * u), null, tinta);
    linea(ctx, fx - sep + r, ey - 2.5 * u, fx + sep - r, ey - 2.5 * u, gm, tinta);
  }

  // cejas (lo último: pasan por encima del flequillo y del ala)
  const gruesas = A.cejas === 'gruesas', wi = (gruesas ? 7.4 : 5.2) * u, we = (gruesas ? 5.2 : 3.6) * u, hl = (gruesas ? 9.4 : 8.6) * u;
  const by = ey - (conAla ? 15.2 : 17.6) * u + (X.alza || 0) * u + (A.gafas ? -1.5 * u : 0);
  for (const lado of [-1, 1]) {
    const c = (lado < 0 ? X.cejaI : X.cejaD) || X.cejas, x = fx + lado * sep;
    if (X.arq) {
      ctx.beginPath(); ctx.moveTo(x - hl, by + c[0] * u + X.arq * u); ctx.quadraticCurveTo(x, by + c[0] * u - X.arq * u, x + hl, by + c[1] * u + X.arq * u);
      ctx.strokeStyle = tinta; ctx.lineWidth = (wi + we) / 2; ctx.stroke();
    } else afilado(ctx, x - lado * hl, by + c[0] * u, x + lado * hl, by + c[1] * u, wi, we, tinta);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Cabeza completa
// ---------------------------------------------------------------------------------------------------------------------
function dibCabeza(ctx, A, E, S, atras) {
  ctx.save();
  ctx.translate(S.cab.x, S.cab.y); ctx.rotate(S.cab.rot);
  anillo(ctx, contorno(CA, CB, N_SUP, N_INF, HUEVO, S.asim, 44), G, 0.3, 75 * RAD, A.tinta, A.piel);
  if (A.pelo) dibPelo(ctx, A, S, atras);
  if (A.sombrero) dibSombrero(ctx, A, S, atras);
  if (!atras) dibCara(ctx, A, E, S);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------------
// El dibujante
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Pinta el personaje. PURA: mismo (aspecto, estado) ⇒ mismos trazos. No limpia el lienzo ni cambia la transformación
 * base (quien llama ya ha hecho ctx.setTransform(k,0,0,k,0,0) y clearRect).
 */
export function dibujarPersonaje(ctx, aspecto, estado) {
  const A = completo(aspecto) ? aspecto : crearAspecto(aspecto), E = leerEstado(estado), S = armar(A, E);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = 1; ctx.setLineDash([]);
  if (E.espaldas) {
    dibBrazos(ctx, A, S, CARA);
    dibBrazos(ctx, A, S, FRENTE);
    dibPiernas(ctx, A, S);
    dibTorso(ctx, A, S, true);
    dibBrazos(ctx, A, S, LADO);
    dibBrazos(ctx, A, S, DETRAS);
    dibCabeza(ctx, A, E, S, true);
  } else {
    if (A.pelo) dibPeloDetras(ctx, A, S);
    dibBrazos(ctx, A, S, DETRAS);
    dibPiernas(ctx, A, S);
    dibTorso(ctx, A, S, false);
    dibBrazos(ctx, A, S, LADO);
    dibBrazos(ctx, A, S, FRENTE);
    dibCabeza(ctx, A, E, S, false);
    dibBrazos(ctx, A, S, CARA);
  }
  ctx.restore();
}
