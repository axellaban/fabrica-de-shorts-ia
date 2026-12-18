// Ayudas para los `alFotograma` de los actos. Todo es función pura del tiempo (las hizo silbato-telefonos; las usaron
// opus-atracos y opus-inventos).
//
// Cada pieza con `id` (y sus partes) VUELVE SOLA a su sitio, giro, escala y visibilidad de montaje antes de cada fotograma
// (`motor/API.md` § 7): lo que un plano mueve no se queda movido en otro plano. Así que en `alFotograma` se escribe solo lo
// que ese plano cambia, como función de `t` (segundos absolutos del vídeo: el `t` del segundo argumento).
//
//   import { rampa, anclaDe, lleva, porCamino, tiende, esconde } from '../ayudas.js';
//   alFotograma(_, { t, piezas, camara }) {
//     const k = rampa(t, 'p3', 'p6');                                  // 0 → 1 entre el inicio de la palabra 3 y el de la 6
//     lleva(piezas.auricular, anclaDe('nino', 'manoDer'), { camara, acerca: 0.06, gira: [0, 0, 80] });
//     lleva(piezas.nota, porCamino([anclaDe('nino', 'boca'), [0.4, 1.3, 0.2], [0.6, 0.8, 0]], k), { camara, escala: 1 + k });
//     tiende(piezas.cable, [0.5, 0.8, 0.1], piezas.auricular.position.toArray());
//   }
import { THREE } from './motor/src/motor.js';

const corto = () => window.__corto;
const _v = new THREE.Vector3(), _x = new THREE.Vector3(1, 0, 0), _d = new THREE.Vector3();

/** Tiempo de la historia → segundos absolutos: T('p32'), T('p32f'), T('p32+0.2'). */
export const T = (x) => (typeof x === 'number' ? x : corto().tiempo(x));
export const limita = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** 0 antes de `a`, 1 después de `b`, lineal en medio. `a` y `b`: segundos o 'p12'. */
export const rampa = (t, a, b) => limita((t - T(a)) / Math.max(1e-4, T(b) - T(a)));
/** Como `rampa`, pero arranca y frena suave. */
export const suave = (t, a, b) => { const k = rampa(t, a, b); return k * k * (3 - 2 * k); };
/** ¿Está t entre a y b? */
export const entre = (t, a, b) => t >= T(a) && t < T(b);
/** Sube de 0 a 1 y vuelve a 0 entre a y b (un latido, un bote). */
export const pulso = (t, a, b) => Math.sin(rampa(t, a, b) * Math.PI);

/** Posición en el mundo de un ancla de un actor DEL PLANO: cabeza, ojos, boca, pecho, manoIzq, manoDer, pies, coronilla, tope. */
export function anclaDe(actor, cual = 'boca') {
  const a = corto().reparto[actor];
  if (!a) throw new Error(`anclaDe: no hay actor «${actor}» en el reparto`);
  return a.ancla(cual, new THREE.Vector3()).toArray();
}

/** Punto a lo largo de una línea de puntos (k de 0 a 1), con curva suave. `puntos`: [[x,y,z], ...]. */
export function porCamino(puntos, k) {
  if (puntos.length === 1) return puntos[0].slice();
  const c = new THREE.CatmullRomCurve3(puntos.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.35);
  return c.getPoint(limita(k)).toArray();
}

/**
 * Coloca una pieza en un punto (y la hace visible). Opciones: `camara` (la gira en Y para que mire a la cámara y, con
 * `acerca` m, la trae hacia la cámara: 0.06 para que quede por delante de la tarjeta de un personaje), `gira: [rx, ry, rz]`
 * en grados (encima del giro hacia la cámara), `escala` (número o [x, y, z]).
 */
export function lleva(pieza, en, { camara = null, gira = null, escala = null, acerca = 0 } = {}) {
  if (!pieza) return;
  pieza.visible = true;
  pieza.position.set(en[0], en[1], en[2]);
  let ry = pieza.rotation.y;
  if (camara) {
    ry = Math.atan2(camara.position.x - en[0], camara.position.z - en[2]);
    if (acerca) { _d.copy(camara.position).sub(pieza.position).normalize(); pieza.position.addScaledVector(_d, acerca); }
  }
  const g = gira || [0, 0, 0];
  pieza.rotation.set((g[0] * Math.PI) / 180, ry + (g[1] * Math.PI) / 180, (g[2] * Math.PI) / 180, 'YXZ');
  if (escala !== null) { if (Array.isArray(escala)) pieza.scale.set(...escala); else pieza.scale.setScalar(escala); }
}

/** Esconde una pieza en este fotograma. */
export function esconde(pieza) { if (pieza) pieza.visible = false; }

/** Estira un `cable_rizado` (1 m a lo largo de +X) del punto a al punto b. */
export function tiende(cable, a, b) {
  if (!cable) return;
  cable.visible = true;
  _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const largo = Math.max(0.05, _v.length());
  cable.position.set(a[0], a[1], a[2]);
  cable.quaternion.setFromUnitVectors(_x, _v.normalize());
  cable.scale.set(largo, 1, 1);
}

/** Gira una pieza en Y para que mire a la cámara. */
export function deCara(pieza, camara) { if (pieza) pieza.rotation.y = Math.atan2(camara.position.x - pieza.position.x, camara.position.z - pieza.position.z); }
