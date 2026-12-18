// Preajustes de luz. Luz cálida y sombras azules o violetas, nunca marrones.
//
// Un preajuste es un objeto de números y colores; `mezclarLuz(a, b, k)` interpola entre dos (para cambiar de luz dentro
// de un plano). En la historia se usa por nombre (`luz: 'atardecer'`), o por nombre con retoques:
// `luz: { base: 'dia', sol: { az: 120 }, niebla: { lejos: 200 } }`.
//
//   sol        az/el en grados: hacia dónde está el sol (o la luna, o la luz principal de un interior).
//              az 0 = detrás de la cámara (+Z, luz de frente), 90 = a la derecha (+X), 180 = al fondo (−Z, contraluz).
//              color = multiplicador LINEAL [r,g,b]; fuerza lo escala. Es la única luz que arroja sombras.
//   ambiente   cielo/suelo = multiplicadores LINEALES de la luz de relleno: ES el color de las sombras.
//   cielo      colores EN PANTALLA (#hex) de arriba, medio y horizonte; disco del sol o la luna; estrellas 0..1.
//   niebla     del color del horizonte; cerca/lejos en metros.
//   tarjeta    cuánto de la luz directa y de la ambiente llega a los personajes (dir, amb).
//   puntuales  cuánto cuentan las luces puntuales de las piezas (antorchas, lámparas, pantallas): de día casi nada.
//   grado      corrección final: exposicion, saturacion, contraste, vineta, resplandor.
import { mezcla, mezcla3, mezclaColor } from './util.js';

export const LUCES = {
  dia: {
    sol: { az: 48, el: 44, color: [1.04, 0.94, 0.80], fuerza: 1.12 },
    ambiente: { cielo: [0.38, 0.46, 0.70], suelo: [0.34, 0.29, 0.32] },
    cielo: { arriba: '#2466d2', medio: '#589ce8', horizonte: '#c9e0f8', disco: '#fff4d2', tamDisco: 2.5, halo: 0.45, estrellas: 0 },
    niebla: { color: '#c9e0f8', cerca: 42, lejos: 420 },
    atm: { color: '#b7d4f6', cerca: 7, lejos: 48, fuerza: 0.20, particulas: '#fff8e6' },
    nubes: { luz: '#ffffff', sombra: '#b8c4ec' },
    tarjeta: { dir: 0.5, amb: 1.48 }, puntuales: 0.25,
    letrero: '#ffffff',
    fondo: { tinte: '#ffffff', bruma: 0.42 },
    grado: { exposicion: 1.0, saturacion: 1.12, contraste: 1.09, vineta: 0.22, resplandor: 0.62 },
  },
  amanecer: {
    sol: { az: 128, el: 13, color: [1.06, 0.70, 0.48], fuerza: 1.1 },
    ambiente: { cielo: [0.40, 0.40, 0.68], suelo: [0.40, 0.28, 0.34] },
    cielo: { arriba: '#577fd4', medio: '#f0b2c0', horizonte: '#ffe0ae', disco: '#fff0c8', tamDisco: 3.4, halo: 0.95, estrellas: 0 },
    niebla: { color: '#f6d2be', cerca: 18, lejos: 230 },
    atm: { color: '#f8cba8', cerca: 5, lejos: 36, fuerza: 0.28, particulas: '#ffe4b8' },
    nubes: { luz: '#ffe0cf', sombra: '#b5a2dc' },
    tarjeta: { dir: 0.5, amb: 1.52 }, puntuales: 0.55,
    letrero: '#fff1e6',
    fondo: { tinte: '#f3d2d2', bruma: 0.52 },
    grado: { exposicion: 1.0, saturacion: 1.14, contraste: 1.08, vineta: 0.24, resplandor: 0.82 },
  },
  atardecer: {
    sol: { az: 152, el: 9, color: [1.08, 0.50, 0.20], fuerza: 1.65 },
    ambiente: { cielo: [0.28, 0.25, 0.60], suelo: [0.31, 0.18, 0.34] },
    cielo: { arriba: '#453f9e', medio: '#ee7880', horizonte: '#ffc670', disco: '#fff0b0', tamDisco: 4.4, halo: 1.25, estrellas: 0.12 },
    niebla: { color: '#f2a884', cerca: 22, lejos: 260 },
    atm: { color: '#f6a478', cerca: 5, lejos: 38, fuerza: 0.30, particulas: '#ffd08a' },
    nubes: { luz: '#ffc49a', sombra: '#876ec4' },
    tarjeta: { dir: 0.42, amb: 1.85 }, puntuales: 0.8,
    letrero: '#ffe3cf',
    fondo: { tinte: '#c98bb4', bruma: 0.48 },
    grado: { exposicion: 1.02, saturacion: 1.18, contraste: 1.10, vineta: 0.28, resplandor: 0.92 },
  },
  noche: {
    sol: { az: 140, el: 40, color: [0.46, 0.58, 1.06], fuerza: 0.88, luna: true },
    ambiente: { cielo: [0.12, 0.16, 0.46], suelo: [0.10, 0.09, 0.28] },
    cielo: { arriba: '#090f3f', medio: '#192678', horizonte: '#3a49ac', disco: '#f3f1ff', tamDisco: 3.1, halo: 0.65, estrellas: 1 },
    niebla: { color: '#27337e', cerca: 20, lejos: 230 },
    atm: { color: '#3b4fb8', cerca: 4.5, lejos: 30, fuerza: 0.32, particulas: '#99b8ff' },
    nubes: { luz: '#5f6fc4', sombra: '#28317c' },
    tarjeta: { dir: 0.55, amb: 2.55 }, puntuales: 1.08,
    letrero: '#8f9ae0',
    fondo: { tinte: '#4a57b8', bruma: 0.44 },
    grado: { exposicion: 1.02, saturacion: 1.18, contraste: 1.10, vineta: 0.32, resplandor: 1.02 },
  },
  interior_calido: {
    sol: { az: 24, el: 58, color: [1.04, 0.84, 0.60], fuerza: 0.86 },
    ambiente: { cielo: [0.44, 0.34, 0.40], suelo: [0.25, 0.18, 0.31] },
    cielo: { arriba: '#2c6fd6', medio: '#5fa2ec', horizonte: '#c6ddf6', disco: '#fff4d2', tamDisco: 2.4, halo: 0.35, estrellas: 0 },
    niebla: { color: '#c6ddf6', cerca: 48, lejos: 420 },
    atm: { color: '#d8a67c', cerca: 4.2, lejos: 22, fuerza: 0.24, particulas: '#ffe4b4' },
    nubes: { luz: '#ffffff', sombra: '#bcc8ee' },
    tarjeta: { dir: 0.5, amb: 1.52 }, puntuales: 1.05,
    letrero: '#ffeeda',
    fondo: { tinte: '#ffffff', bruma: 0.4 },
    grado: { exposicion: 1.0, saturacion: 1.14, contraste: 1.10, vineta: 0.28, resplandor: 0.88 },
  },
  interior_frio: {
    sol: { az: 10, el: 62, color: [0.50, 0.68, 1.06], fuerza: 0.48 },
    ambiente: { cielo: [0.14, 0.19, 0.46], suelo: [0.10, 0.09, 0.28] },
    cielo: { arriba: '#0b1246', medio: '#1c2a7e', horizonte: '#3d4cae', disco: '#f3f1ff', tamDisco: 3.0, halo: 0.6, estrellas: 1 },
    niebla: { color: '#2b3784', cerca: 34, lejos: 260 },
    atm: { color: '#4564c8', cerca: 4.0, lejos: 20, fuerza: 0.30, particulas: '#8cc4ff' },
    nubes: { luz: '#5f6fc4', sombra: '#2c3582' },
    tarjeta: { dir: 0.55, amb: 2.38 }, puntuales: 1.12,
    letrero: '#9aa6ea',
    fondo: { tinte: '#4a57b8', bruma: 0.42 },
    grado: { exposicion: 1.02, saturacion: 1.18, contraste: 1.10, vineta: 0.34, resplandor: 1.08 },
  },
};
LUCES.interior_calido.sol.luna = false;
LUCES.interior_frio.sol.luna = true;
/** Nombres de los preajustes. */
export const NOMBRES_LUZ = Object.keys(LUCES);

function funde(base, extra) {
  const r = {};
  for (const k of Object.keys(base)) {
    const b = base[k], e = extra ? extra[k] : undefined;
    if (b && typeof b === 'object' && !Array.isArray(b)) r[k] = funde(b, e && typeof e === 'object' ? e : null);
    else r[k] = e === undefined ? b : e;
  }
  return r;
}

/** Resuelve una luz dada por nombre, o `{ base: 'dia', ...retoques }`, a un preajuste completo. */
export function resolverLuz(luz) {
  if (!luz) return funde(LUCES.dia);
  if (typeof luz === 'string') {
    if (!LUCES[luz]) throw new Error(`luz desconocida: «${luz}». Las que hay: ${NOMBRES_LUZ.join(', ')}`);
    return funde(LUCES[luz]);
  }
  const base = LUCES[luz.base || 'dia'];
  if (!base) throw new Error(`luz base desconocida: «${luz.base}»`);
  return funde(base, luz);
}

function mez(a, b, k) {
  if (typeof a === 'number') return mezcla(a, b, k);
  if (typeof a === 'string') return a[0] === '#' && typeof b === 'string' && b[0] === '#' ? mezclaColor(a, b, k) : (k < 0.5 ? a : b);
  if (typeof a === 'boolean') return k < 0.5 ? a : b;
  if (Array.isArray(a)) return mezcla3(a, b, k);
  const r = {}; for (const c of Object.keys(a)) r[c] = mez(a[c], b[c], k); return r;
}
/** Interpola dos preajustes completos (k = 0 → a, 1 → b). */
export function mezclarLuz(a, b, k) { return k <= 0 ? a : k >= 1 ? b : mez(a, b, k); }
