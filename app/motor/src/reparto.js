// El reparto: cada actor es una tarjeta que mira a la cámara (solo gira en vertical) con el personaje dibujado en
// Canvas2D (`personaje.js`). Aquí está también la evaluación de su estado en un instante: todo es función pura de t.
import * as THREE from './tres.js';
import { CAPA, matTarjeta, matSombraTarjeta, matContacto } from './materiales.js';
import { LIENZO, crearAspecto, dibujarPersonaje, anclas } from './personaje.js';
import { azar, limita, mezcla, escalon, ruido1, semillaDe, CURVAS } from './util.js';

const NIVELES = [0.5, 1, 2];                         // px de textura por unidad de diseño
const CON_TIEMPO = new Set(['saludar', 'teclear', 'celebrar', 'frotar', 'rascar', 'llorando', 'mareado', 'dormido', 'nervioso', 'antorcha', 'bandera']);
const _v = new THREE.Vector3();
const red = (x, n = 100) => Math.round(x * n) / n;

export class Actor {
  constructor(nombre, def = {}) {
    this.nombre = nombre;
    const { altura = 1.7, ...aspecto } = def;
    this.altura = altura;
    this.aspecto = crearAspecto(aspecto);
    this.semilla = semillaDe(nombre);
    this.k = altura / LIENZO.altura;                 // metros por unidad de diseño
    const W = LIENZO.ancho * this.k, H = LIENZO.alto * this.k;
    this.tam = [W, H];
    const geo = new THREE.PlaneGeometry(W, H);
    geo.translate(0, H / 2 - (LIENZO.alto - LIENZO.suelo) * this.k, 0);
    this.lienzos = NIVELES.map(() => null);
    this.mat = matTarjeta(null);
    this.matSombra = matSombraTarjeta(null);
    this.raiz = new THREE.Group(); this.raiz.name = 'actor:' + nombre;
    this.tarjeta = new THREE.Mesh(geo, this.mat);
    this.tarjeta.layers.set(CAPA.SIN_TINTA); this.tarjeta.receiveShadow = true; this.tarjeta.castShadow = false;
    this.raiz.add(this.tarjeta);
    this.raizSombra = new THREE.Group();
    this.sombra = new THREE.Mesh(geo, this.matSombra);
    this.sombra.layers.set(CAPA.SIN_TINTA); this.sombra.castShadow = true;
    this.raizSombra.add(this.sombra);
    this.contacto = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), matContacto());
    this.contacto.layers.set(CAPA.SIN_TINTA); this.contacto.renderOrder = 2;
    this.grupo = new THREE.Group(); this.grupo.add(this.raiz, this.raizSombra, this.contacto);
    // parpadeos: cada 0,6 a 2,6 s, 4 fotogramas
    const r = azar(this.semilla + 5); this.parpadeos = []; let t = r.entre(0.3, 2);
    while (t < 600) { this.parpadeos.push(t); t += r.entre(0.6, 2.6); }
  }

  _lienzo(i) {
    if (!this.lienzos[i]) {
      const c = document.createElement('canvas');
      c.width = Math.round(LIENZO.ancho * NIVELES[i]); c.height = Math.round(LIENZO.alto * NIVELES[i]);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter;
      // `willReadFrequently`: el lienzo vive en memoria normal. Con el lienzo acelerado, en el render repartido alguna subida
      // a la textura salía con el dibujo viejo (un personaje desaparecía o volvía a otra cara en fotogramas sueltos).
      this.lienzos[i] = { c, g: c.getContext('2d', { willReadFrequently: true }), tx, clave: '', resube: 0 };
    }
    return this.lienzos[i];
  }

  parpadeo(t) {
    const p = this.parpadeos; let lo = 0, hi = p.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (p[m] <= t) lo = m; else hi = m - 1; }
    const k = (t - p[lo]) / 0.134;
    return k >= 0 && k < 1 ? (k > 0.2 && k < 0.8 ? 1 : 0.5) : 0;
  }

  /** Estado de dibujo (lo que entiende `dibujarPersonaje`) a partir del estado resuelto. */
  _dibujo(e) {
    const conT = CON_TIEMPO.has(e.pose) || CON_TIEMPO.has(e.expresion) || CON_TIEMPO.has(e.objeto) || (e.poseK < 1 && CON_TIEMPO.has(e.poseDe));
    return {
      expresion: e.expresion, boca: red(e.boca, 20), parpadeo: e.parpadeo, mira: [red(e.cara[0], 20), red(e.cara[1], 20)],
      pose: e.pose, poseDe: e.poseK < 1 ? e.poseDe : null, poseK: red(e.poseK, 20),
      t: conT ? Math.floor(e.t * 15 + 1e-4) / 15 : 0, anda: red(e.anda, 10), paso: red(e.paso, 24), agachado: red(e.agachado, 20),
      inclinacion: red(e.inclinacion, 2), espaldas: !!e.espaldas, objeto: e.objeto || null, mano: e.mano || 'der', colorObjeto: e.colorObjeto || null,
    };
  }

  /** Coloca y redibuja el actor para el estado `e` (ver `evaluarActor`). */
  actualizar(e, camara, altoPx, dirSol) {
    this.grupo.visible = e.visible !== false;
    if (!this.grupo.visible) return;
    const [x, y, z] = e.pos;
    const esc = e.escala ?? 1;
    this.raiz.position.set(x, y + e.salto, z);
    this.raiz.rotation.y = Math.atan2(camara.position.x - x, camara.position.z - z);
    this.tarjeta.scale.set(e.lado * esc * e.estiraX, esc * e.estiraY, 1);
    this.tarjeta.rotation.z = e.rotZ;
    this.raizSombra.position.copy(this.raiz.position);
    this.raizSombra.rotation.y = Math.atan2(dirSol.x, dirSol.z);
    this.sombra.scale.copy(this.tarjeta.scale); this.sombra.rotation.z = e.rotZ;
    const cs = (1 - limita(e.salto / 1.2, 0, 0.6)) * esc * (this.altura / 1.7);
    this.contacto.position.set(x, y + 0.025, z); this.contacto.scale.set(0.95 * cs, 1, 0.5 * cs);
    this.raiz.updateMatrixWorld(true);
    // nivel de detalle según lo que ocupa en pantalla
    const dist = Math.max(0.3, _v.set(x, y + this.altura * 0.6, z).distanceTo(camara.position));
    const pxPorMetro = altoPx / (2 * Math.tan((camara.fov * Math.PI) / 360) * dist);
    const hace = (this.tam[1] * esc * pxPorMetro) / LIENZO.alto;
    let n = NIVELES.length - 1; for (let i = 0; i < NIVELES.length; i++) if (NIVELES[i] >= hace * 0.8) { n = i; break; }
    const L = this._lienzo(n), d = this._dibujo(e), clave = JSON.stringify(d);
    if (L.clave !== clave) {
      L.g.setTransform(NIVELES[n], 0, 0, NIVELES[n], 0, 0); L.g.clearRect(0, 0, LIENZO.ancho, LIENZO.alto);
      dibujarPersonaje(L.g, this.aspecto, d);
      L.g.getImageData(0, 0, 1, 1);   // obliga a terminar el dibujo antes de subirlo a la textura
      L.clave = clave; L.tx.needsUpdate = true; L.resube = 1;
    } else if (L.resube) { L.resube = 0; L.tx.needsUpdate = true; }   // y se vuelve a subir en el fotograma siguiente, por si acaso
    if (this.mat.map !== L.tx) { const nuevo = !this.mat.map; this.mat.map = L.tx; this.matSombra.map = L.tx; if (nuevo) { this.mat.needsUpdate = true; this.matSombra.needsUpdate = true; } }
    this._d = d;
  }

  /** Posición en el mundo de un punto del personaje: 'cabeza', 'ojos', 'coronilla', 'tope', 'boca', 'pecho', 'manoIzq', 'manoDer', 'pies'. */
  ancla(nombre, destino = new THREE.Vector3()) {
    const a = anclas(this.aspecto, this._d || {});
    const p = a[nombre] || a.cabeza;
    destino.set((p[0] - LIENZO.cx) * this.k, (LIENZO.suelo - p[1]) * this.k, 0.02);
    return this.tarjeta.localToWorld(destino);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Estado de un actor en un instante
// ---------------------------------------------------------------------------------------------------------------------
const LADO = { der: 1, izq: -1, derecha: 1, izquierda: -1 };

/**
 * Prepara la ficha de un actor en un plano: tiempos ya absolutos (segundos), posiciones ya resueltas.
 * `T(x)` convierte un tiempo de la historia a segundos y `P(x)` una posición o marca a [x,y,z].
 */
export function prepararFicha(ficha, T, P, t0) {
  const f = { ...ficha };
  f.en = P(f.en);
  f.acciones = (f.acciones || []).map((a) => {
    const b = { ...a, t: T(a.t ?? t0) };
    if (a.anda) b.anda = P(a.anda);
    if (a.en) b.en = P(a.en);
    return b;
  }).sort((a, b) => a.t - b.t);
  if (Array.isArray(f.habla)) f.habla = (typeof f.habla[0] === 'number' || typeof f.habla[0] === 'string' ? [f.habla] : f.habla).map(([a, b]) => [T(a), T(b)]);
  return f;
}

/**
 * Evalúa el estado de un actor en el instante t.
 * `ctx`: { t0 (inicio del plano), palabras ([{ini, fin}]), actor (el Actor) }.
 */
export function evaluarActor(f, t, ctx) {
  const actor = ctx.actor, alt = actor.altura;
  const s = {
    pos: f.en.slice(), lado: LADO[f.mira] ?? (typeof f.mira === 'number' ? Math.sign(f.mira) || 1 : 1), ladoDe: 0, tLado: -99,
    expresion: f.expresion || 'neutro', tExp: -99, pose: f.pose || 'abajo', poseDe: null, tPose: -99,
    objeto: f.objeto ?? null, mano: f.mano || 'der', colorObjeto: f.colorObjeto || null, espaldas: !!f.espaldas,
    agacha: f.agachado ? 1 : 0, agachaDe: f.agachado ? 1 : 0, tAgacha: -99, cara: f.cara ? f.cara.slice() : [0.15, 0], miraA: f.miraA || null,
    visible: f.visible !== false, escala: f.escala ?? 1, escalaDe: f.escala ?? 1, tEscala: -99,
    andando: 0, recorrido: 0, salto: 0, estiraX: 1, estiraY: 1, rotZ: 0, tiembla: 0, inclina: f.inclinacion || 0,
  };
  for (const a of f.acciones) {
    if (a.t > t) break;
    const dt = t - a.t;
    if (a.en) s.pos = a.en.slice();
    if (a.mira !== undefined || a.gira) {
      const nuevo = a.gira ? -s.lado : (LADO[a.mira] ?? s.lado);
      if (nuevo !== s.lado) { s.ladoDe = s.lado; s.lado = nuevo; s.tLado = a.t; }
    }
    if (a.anda) {
      const de = s.pos, a2 = a.anda, dist = Math.hypot(a2[0] - de[0], a2[1] - de[1], a2[2] - de[2]);
      const dur = a.dur ?? Math.max(0.2, dist / (a.vel ?? 1.5 * (alt / 1.7)));
      const k = limita(dt / dur);
      if (a.mira === undefined && Math.abs(a2[0] - de[0]) > 0.05) { const nuevo = Math.sign(a2[0] - de[0]); if (nuevo !== s.lado) { s.ladoDe = s.lado; s.lado = nuevo; s.tLado = a.t; } }
      s.pos = [mezcla(de[0], a2[0], k), mezcla(de[1], a2[1], k), mezcla(de[2], a2[2], k)];
      if (k < 1) { s.andando = Math.min(escalon(0, 0.12, dt), escalon(dur, dur - 0.12, dt)); s.recorrido = dist * k; s.corre = (dist / dur) > 3 * (alt / 1.7); }
    }
    if (a.expresion && a.expresion !== s.expresion) { s.expresion = a.expresion; s.tExp = a.t; }
    if (a.pose && a.pose !== s.pose) { s.poseDe = s.pose; s.pose = a.pose; s.tPose = a.t; }
    if (a.objeto !== undefined) s.objeto = a.objeto;
    if (a.mano) s.mano = a.mano;
    if (a.espaldas !== undefined) s.espaldas = !!a.espaldas;
    if (a.visible !== undefined) s.visible = !!a.visible;
    if (a.cara) s.cara = a.cara.slice();
    if (a.miraA !== undefined) s.miraA = a.miraA;
    if (a.agacha !== undefined) { s.agachaDe = s.agacha; s.agacha = a.agacha ? 1 : 0; s.tAgacha = a.t; }
    if (a.escala !== undefined) { s.escalaDe = s.escala; s.escala = a.escala; s.tEscala = a.t; }
    if (a.inclinacion !== undefined) s.inclina = a.inclinacion;
    if (a.salta) {
      const dur = a.dur ?? 0.5, k = dt / dur;
      if (k < 1) { s.salto = 4 * a.salta * k * (1 - k); const e = Math.sin(k * Math.PI); s.estiraY *= 1 + 0.1 * e; s.estiraX *= 1 - 0.07 * e; }
      else if (k < 1.3) { const q = (k - 1) / 0.3; s.estiraY *= 1 - 0.12 * (1 - q); s.estiraX *= 1 + 0.1 * (1 - q); }
    }
    if (a.cae) { const k = limita(dt / 0.42); const dir = a.cae === 'atras' ? 1 : -1; s.rotZ = dir * s.lado * (Math.PI / 2) * CURVAS.rebote(k) * 0.97; s.caido = true; }
    if (a.levanta) { const k = limita(dt / 0.35); s.rotZ *= 1 - CURVAS.suave(k); s.caido = k < 1; }
    if (a.tiembla) { const dur = a.dur ?? 0.6; if (dt < dur) s.tiembla = a.tiembla === true ? 1 : a.tiembla; }
    if (a.bote) { const k = dt / 0.3; if (k < 1) { const e = Math.sin(k * Math.PI); s.estiraY *= 1 + 0.12 * e * (a.bote === true ? 1 : a.bote); s.estiraX *= 1 - 0.06 * e; } }
  }
  // derivados
  const e = {
    pos: s.pos, expresion: s.expresion, pose: s.pose, poseDe: s.poseDe, poseK: CURVAS.sale(limita((t - s.tPose) / 0.2)),
    objeto: s.objeto, mano: s.mano, colorObjeto: s.colorObjeto, espaldas: s.espaldas, visible: s.visible, cara: s.cara, miraA: s.miraA,
    agachado: mezcla(s.agachaDe, s.agacha, CURVAS.sale(limita((t - s.tAgacha) / 0.18))),
    escala: mezcla(s.escalaDe, s.escala, CURVAS.rebote(limita((t - s.tEscala) / 0.25))),
    salto: s.salto, estiraX: s.estiraX, estiraY: s.estiraY, rotZ: s.rotZ, t, anda: s.andando, paso: 0, inclinacion: s.inclina, ladoFinal: s.lado,
  };
  // media vuelta: la tarjeta se estrecha y se abre del otro lado
  const kv = limita((t - s.tLado) / 0.2);
  let lado = kv < 1 ? mezcla(s.ladoDe, s.lado, CURVAS.suave(kv)) : s.lado;
  if (Math.abs(lado) < 0.14) lado = (kv < 0.5 ? s.ladoDe : s.lado) * 0.14;
  e.lado = lado;
  // pequeño bote al cambiar de expresión (2-5 fotogramas)
  const dExp = t - s.tExp; if (dExp >= 0 && dExp < 0.2) { const b = Math.exp(-dExp * 22) * 0.07; e.estiraY *= 1 + b; e.estiraX *= 1 - b * 0.5; }
  // respiración
  const fase = ruido1(actor.semilla) * 6.28;
  e.estiraY *= 1 + 0.006 * Math.sin((t / 2.7) * 6.283 + fase);
  // andar: pies plantados (un ciclo cada dos zancadas), balanceo y un poco de inclinación
  if (s.andando > 0) {
    const zancada = (s.corre ? 1.0 : 0.72) * (alt / 1.7);
    e.paso = (s.recorrido / (zancada * 2)) % 1;
    e.salto += Math.abs(Math.sin(e.paso * 2 * Math.PI)) * 0.035 * alt * s.andando;
    e.inclinacion += (s.corre ? 9 : 4) * s.andando;
  }
  if (s.rotZ) e.salto += Math.abs(Math.sin(s.rotZ)) * 0.17 * alt;   // tumbado: descansa sobre el suelo, no medio enterrado
  if (s.tiembla) { e.pos = [s.pos[0] + (ruido1(Math.floor(t * 30 + 1e-4), 7) - 0.5) * 0.035 * s.tiembla, s.pos[1], s.pos[2]]; }
  // hablar
  e.boca = 0;
  let habla = f.habla;
  if (habla === true) habla = [[ctx.t0, ctx.t1 ?? 1e9]];
  if (habla && habla.length) for (const [a, b] of habla) if (t >= a && t <= b) {
    const w = ctx.palabraEn ? ctx.palabraEn(t) : true;
    if (w) { const n = Math.floor(t * 12 + 1e-4); e.boca = [0.9, 0.35, 0.65, 1, 0.3, 0.75][(n * 7 + actor.semilla) % 6]; }
  }
  e.parpadeo = actor.parpadeo(t);
  return e;
}
