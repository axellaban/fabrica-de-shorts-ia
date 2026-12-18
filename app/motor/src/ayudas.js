// Ayudas para escribir piezas: `Pieza` junta cajas, cilindros, tornos, extrusiones, tubos y planos con su color o su
// textura pintada y, al final (`fin()`), los funde en una malla por material. Con esto están hechas las piezas del kit.
//
// Convenios (los mismos en todo el motor):
//   - Metros. Y hacia arriba. El plató mira a la cámara en +Z: el fondo queda en −Z, la derecha del plano es +X.
//   - `en: [x, y, z]` es el centro de la BASE de la parte (lo normal es apoyar cosas); con `centro: true` es su centro.
//     En esferas y planos `en` es siempre el centro.
//   - `gira`: grados. Un número = giro en Y; [rx, ry, rz] = giro completo (alrededor del punto `en`).
//   - `color: '#rrggbb'` o `textura: tex.ladrillo({...})` (con `tinte` opcional). `emite: '#color'` + `fuerza` hace que
//     la parte brille (lo que pasa de 1 lleva resplandor). Con `textura` y `emite: true` emite la textura (pantallas).
//   - Cada parte lleva su propia tinta alrededor. `funde: true` la une a la parte anterior (sin línea entre las dos).
//     `tinta: false` saca la parte del pase de tinta.
import * as THREE from './tres.js';
import { matMundo, matLetrero, CAPA, TINTA } from './materiales.js';
import { tex } from './pintura.js';
import { rad } from './util.js';

const _c = new THREE.Color();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

function matriz(en = [0, 0, 0], gira = 0, escala = 1) {
  const g = Array.isArray(gira) ? gira : [0, gira, 0];
  _e.set(rad(g[0]), rad(g[1]), rad(g[2]), 'YXZ'); _q.setFromEuler(_e);
  const s = Array.isArray(escala) ? escala : [escala, escala, escala];
  return new THREE.Matrix4().compose(_p.set(en[0], en[1], en[2]), _q, _s.set(s[0], s[1], s[2]));
}

/** Escala las uv de una geometría (multiplica u y v). */
function escalaUV(g, ku, kv, desde = 0, hasta = Infinity) {
  const uv = g.attributes.uv; if (!uv) return;
  const n = Math.min(uv.count, hasta);
  for (let i = desde; i < n; i++) uv.setXY(i, uv.getX(i) * ku, uv.getY(i) * kv);
}

/** Funde geometrías sin índice con los mismos atributos. */
function fundir(lista) {
  let n = 0; for (const g of lista) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), emi = new Float32Array(n * 3), tid = new Float32Array(n);
  let o = 0;
  for (const g of lista) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
    col.set(g.attributes.color.array, o * 3); emi.set(g.attributes.emite.array, o * 3); tid.set(g.attributes.tid.array, o);
    o += c;
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  r.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); r.setAttribute('color', new THREE.BufferAttribute(col, 3));
  r.setAttribute('emite', new THREE.BufferAttribute(emi, 3)); r.setAttribute('tid', new THREE.BufferAttribute(tid, 1));
  r.computeBoundingBox(); r.computeBoundingSphere();
  return r;
}

export class Pieza {
  /** `tinta`: 'objeto' (contorno completo, también donde toca el suelo), 'edificio' (sin línea contra el suelo) o 'suelo'. */
  constructor(nombre = 'pieza', { tinta = 'objeto' } = {}) {
    this.nombre = nombre;
    this.tinta = tinta;
    this._cubos = new Map();
    this._tid = 0;
    this._hijos = [];
    this._sueltos = [];
    this._anima = [];
    this._partes = {};
    this._m = new THREE.Matrix4();
  }

  // ---- interno ----
  _mete(geo, o, uvHecho) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (geo.index) geo.dispose();
    if (o.plana) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    const t = o.textura || null;
    if (t && t.userData.metros && !uvHecho) escalaUV(g, 1 / t.userData.metros[0], 1 / t.userData.metros[1]);
    if (o.uv) { const uv = g.attributes.uv; for (let i = 0; i < n; i++) uv.setXY(i, uv.getX(i) * (o.uv[2] ?? 1) + o.uv[0], uv.getY(i) * (o.uv[3] ?? 1) + o.uv[1]); }
    g.applyMatrix4(matriz(o.en, o.gira, o.escala));
    // color
    const emiteMapa = !!(t && o.emite === true);
    _c.set(t ? (o.tinte || '#ffffff') : (o.color || '#c8c8d0'));
    const col = new Float32Array(n * 3), emi = new Float32Array(n * 3), tid = new Float32Array(n);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    if (o.emite && o.emite !== true) {
      _c.set(o.emite); const f = o.fuerza ?? 1.6;
      for (let i = 0; i < n; i++) { emi[i * 3] = _c.r * f; emi[i * 3 + 1] = _c.g * f; emi[i * 3 + 2] = _c.b * f; }
      if (!o.color && !t) col.fill(0);
    }
    if (!o.funde || this._tid === 0) this._tid++;
    tid.fill(o.tid ?? this._tid);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('emite', new THREE.BufferAttribute(emi, 3)); g.setAttribute('tid', new THREE.BufferAttribute(tid, 1));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'emite', 'tid'].includes(k)) g.deleteAttribute(k);
    // cubo por material
    const letrero = !!o.letrero, cristal = o.cristal || 0, conTinta = o.tinta !== false && !cristal, sombra = o.sombra !== false && !cristal && !emiteMapa;
    const clave = [t ? t.uuid : '-', emiteMapa ? (o.fuerza ?? 1.5) : 0, o.alfa || 0, cristal, letrero ? 1 : 0, conTinta ? 1 : 0, sombra ? 1 : 0].join('|');
    let cubo = this._cubos.get(clave);
    if (!cubo) {
      const mat = letrero ? matLetrero(t, { alfa: o.alfa || 0 }) : matMundo({ mapa: t, emiteMapa, fuerza: o.fuerza ?? 1.5, alfa: o.alfa || 0, cristal });
      cubo = { mat, geos: [], conTinta, sombra, cristal };
      this._cubos.set(clave, cubo);
    }
    cubo.geos.push(g);
    return this;
  }

  // ---- sólidos ----
  /** Caja. `tam: [ancho, alto, fondo]`. */
  caja(o = {}) {
    const [w, h, d] = o.tam || [1, 1, 1];
    const g = new THREE.BoxGeometry(w, h, d);
    if (!o.centro) g.translate(0, h / 2, 0);
    const t = o.textura;
    if (t && t.userData.metros) {
      const [mx, my] = t.userData.metros, uv = g.attributes.uv;
      const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let c = 0; c < 6; c++) for (let i = c * 4; i < c * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * dims[c][0]) / mx, (uv.getY(i) * dims[c][1]) / my);
    }
    return this._mete(g, o, true);
  }
  /** Cilindro o cono. `radio`, `radio2` (arriba; 0 = cono), `alto`, `lados`, `abierto`, `arco` (grados). */
  cilindro(o = {}) {
    const r1 = o.radio ?? 0.5, r2 = o.radio2 ?? r1, h = o.alto ?? 1, lados = o.lados ?? 18;
    const g = new THREE.CylinderGeometry(r2, r1, h, lados, 1, !!o.abierto, 0, rad(o.arco ?? 360));
    if (!o.centro) g.translate(0, h / 2, 0);
    const t = o.textura;
    if (t && t.userData.metros) {
      const [mx, my] = t.userData.metros, nLado = (lados + 1) * 2;
      escalaUV(g, (2 * Math.PI * Math.max(r1, r2)) / mx, h / my, 0, nLado);
      escalaUV(g, (2 * Math.max(r1, r2)) / mx, (2 * Math.max(r1, r2)) / my, nLado);
    }
    return this._mete(g, o, true);
  }
  /** Esfera (centro en `en`). `achata` aplasta en Y; `media: true` = cúpula con la base en `en`. */
  esfera(o = {}) {
    const r = o.radio ?? 0.5, lados = o.lados ?? 20;
    const g = new THREE.SphereGeometry(r, lados, Math.max(6, Math.round(lados * 0.6)), 0, Math.PI * 2, 0, o.media ? Math.PI / 2 : Math.PI);
    if (o.achata) g.scale(1, o.achata, 1);
    const t = o.textura;
    if (t && t.userData.metros) escalaUV(g, (2 * Math.PI * r) / t.userData.metros[0], (Math.PI * r) / t.userData.metros[1]);
    return this._mete(g, o, true);
  }
  /** Torno: gira un perfil `[[radio, y], ...]` (de abajo arriba) alrededor del eje Y. */
  torno(o = {}) {
    const pts = (o.perfil || [[0.5, 0], [0.5, 1]]).map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y));
    const g = new THREE.LatheGeometry(pts, o.lados ?? 20);
    const t = o.textura;
    if (t && t.userData.metros) {
      let largo = 0, rmax = 0; for (let i = 1; i < pts.length; i++) largo += pts[i].distanceTo(pts[i - 1]); for (const p of pts) rmax = Math.max(rmax, p.x);
      escalaUV(g, (2 * Math.PI * rmax) / t.userData.metros[0], largo / t.userData.metros[1]);
    }
    return this._mete(g, o, true);
  }
  /**
   * Extrusión: una silueta 2D `forma: [[x, y], ...]` (x a la derecha, y arriba) con `agujeros: [[[x,y],...], ...]`,
   * a la que se da `fondo` (grosor en Z, centrado). `bisel` redondea el canto.
   */
  extrusion(o = {}) {
    const forma = new THREE.Shape((o.forma || [[0, 0], [1, 0], [1, 1], [0, 1]]).map(([x, y]) => new THREE.Vector2(x, y)));
    for (const a of o.agujeros || []) forma.holes.push(new THREE.Path(a.map(([x, y]) => new THREE.Vector2(x, y))));
    const fondo = o.fondo ?? 0.2, bisel = o.bisel || 0;
    const g = new THREE.ExtrudeGeometry(forma, { depth: fondo, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, -fondo / 2);
    if (o.textura && !o.textura.userData.metros) { // textura que no se repite: se ajusta a la caja de la silueta
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of o.forma || [[0, 0], [1, 1]]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - x0) / (x1 - x0 || 1), (pos.getY(i) - y0) / (y1 - y0 || 1));
    }
    return this._mete(g, o, false); // las uv de la extrusión ya van en metros
  }
  /** Tubo que sigue unos puntos `[[x,y,z], ...]`. `curva: false` lo hace a tramos rectos. */
  tubo(o = {}) {
    const pts = (o.puntos || [[0, 0, 0], [0, 1, 0]]).map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const camino = o.curva === false ? (() => { const c = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) c.add(new THREE.LineCurve3(pts[i - 1], pts[i])); return c; })() : new THREE.CatmullRomCurve3(pts, !!o.cerrado, 'catmullrom', 0.4);
    const r = o.radio ?? 0.05, lados = o.lados ?? 8;
    const g = new THREE.TubeGeometry(camino, o.tramos ?? Math.max(8, pts.length * 6), r, lados, !!o.cerrado);
    const t = o.textura;
    if (t && t.userData.metros) escalaUV(g, camino.getLength() / t.userData.metros[0], (2 * Math.PI * r) / t.userData.metros[1]);
    this._mete(g, o, true);
    if (!o.cerrado && o.tapas !== false) { // tapas redondas para que no se vea hueco
      for (const p of [pts[0], pts[pts.length - 1]]) {
        const tapa = new THREE.SphereGeometry(r, lados, 6); tapa.translate(p.x, p.y, p.z);
        this._mete(tapa, { ...o, funde: true }, false);
      }
    }
    return this;
  }
  /** Plano (centro en `en`). De pie mirando a +Z; `suelo: true` lo tumba mirando arriba. `dobleCara` lo hace visible por detrás. */
  plano(o = {}) {
    const [w, h] = o.tam || [1, 1];
    const g = new THREE.PlaneGeometry(w, h);
    const t = o.textura;
    if (t && t.userData.metros) escalaUV(g, w / t.userData.metros[0], h / t.userData.metros[1]);
    if (o.suelo) g.rotateX(-Math.PI / 2);
    this._mete(g, o, true);
    if (o.dobleCara) { const g2 = new THREE.PlaneGeometry(w, h); if (t && t.userData.metros) escalaUV(g2, w / t.userData.metros[0], h / t.userData.metros[1]); g2.rotateY(Math.PI); if (o.suelo) g2.rotateX(-Math.PI / 2); this._mete(g2, { ...o, funde: true }, true); }
    return this;
  }
  /** Tejado a dos aguas (prisma triangular). `tam: [ancho, alto, fondo]`, cumbrera a lo largo de Z. */
  tejado(o = {}) {
    const [w, h, d] = o.tam || [2, 1, 2];
    return this.extrusion({ ...o, forma: [[-w / 2, 0], [w / 2, 0], [0, h]], fondo: d });
  }
  /**
   * Muro con huecos (puertas, ventanas, arcos). `tam: [ancho, alto, grosor]`, la base centrada en `en`.
   * `huecos: [{ x, y, ancho, alto, arco }]`: x = centro del hueco respecto al centro del muro, y = su base
   * (0 = puerta), `arco: true` lo remata en medio punto.
   */
  muro(o = {}) {
    const [w, h, d] = o.tam || [4, 3, 0.3];
    const forma = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
    const agujeros = [], puertas = [];
    for (const hu of o.huecos || []) {
      const x0 = hu.x - hu.ancho / 2, x1 = hu.x + hu.ancho / 2, y0 = hu.y || 0, rr = hu.ancho / 2;
      const y1 = y0 + hu.alto - (hu.arco ? rr : 0);
      const pts = [[x0, y0], [x0, y1]];
      if (hu.arco) for (let i = 1; i < 12; i++) { const a = Math.PI - (i / 12) * Math.PI; pts.push([hu.x + Math.cos(a) * rr, y1 + Math.sin(a) * rr]); }
      pts.push([x1, y1], [x1, y0]);
      if (y0 <= 0.001) puertas.push(pts); else agujeros.push(pts.reverse());
    }
    // los huecos que llegan al suelo se recortan del contorno (un agujero no puede tocar el borde)
    let contorno = forma;
    if (puertas.length) {
      puertas.sort((a, b) => a[0][0] - b[0][0]);
      contorno = [[-w / 2, 0]];
      for (const pu of puertas) { for (const p of pu) contorno.push([p[0], Math.max(p[1], 0)]); }
      contorno.push([w / 2, 0], [w / 2, h], [-w / 2, h]);
    }
    return this.extrusion({ ...o, forma: contorno, agujeros, fondo: d });
  }

  // ---- superficies con imagen ----
  /** Cartel con texto en una cara que no recibe luz. `tam: [ancho, alto]`; opciones de `tex.cartel` (texto, color, fondo, borde). */
  cartel(o = {}) {
    const [w, h] = o.tam || [1.6, 0.6];
    const alto = 192, ancho = Math.max(64, Math.round((alto * w) / h / 16) * 16);
    const t = tex.cartel({ texto: o.texto ?? 'CARTEL', color: o.colorTexto || '#fff6dc', fondo: o.fondo || '#a9372b', borde: o.borde || '#2a1a2e', ancho, alto, forma: o.forma || 'recto' });
    return this.plano({ en: o.en, gira: o.gira, tam: [w, h], textura: t, letrero: true, dobleCara: o.dobleCara, sombra: false, funde: o.funde });
  }
  /** Pantalla encendida: un plano que emite una textura de `tex.pantalla`. `tam: [ancho, alto]`. */
  pantalla(o = {}) {
    const { en, gira, tam, fuerza, ...resto } = o;
    return this.plano({ en, gira, tam: tam || [0.5, 0.31], textura: tex.pantalla(resto), emite: true, fuerza: fuerza ?? 1.7 });
  }
  /** Cristal translúcido con brillo (va sin tinta). */
  cristal(o = {}) {
    return this.plano({ color: '#cfeaff', ...o, cristal: o.opacidad ?? 0.3, dobleCara: true });
  }

  // ---- lo que no es geometría ----
  /** Luz puntual: el charco de luz de una lámpara, una pantalla o una antorcha. También tiñe a los personajes. */
  luz(o = {}) {
    const l = new THREE.PointLight(o.color || '#ffd9a0', o.fuerza ?? 1.5, o.alcance ?? 6, o.caida ?? 1.3);
    l.position.set(...(o.en || [0, 1, 0]));
    l.userData.fuerza = l.intensity; l.userData.parpadea = o.parpadea || 0;
    this._sueltos.push(l);
    return l;
  }
  /** Parte suelta con su propio pivote (para animarla): devuelve otra `Pieza`; queda en `grupo.userData.partes[nombre]`. */
  parte(nombre, { en = [0, 0, 0], gira = 0 } = {}) {
    const h = new Pieza(nombre, { tinta: this.tinta });
    h._pivote = { en, gira };
    this._hijos.push(h);
    return h;
  }
  /** Mete dentro otra pieza ya construida (un `THREE.Group`). */
  pon(grupo, { en = [0, 0, 0], gira = 0, escala = 1 } = {}) {
    grupo.applyMatrix4(matriz(en, gira, escala));
    this._sueltos.push(grupo);
    return grupo;
  }
  /** Animación propia de la pieza: `fn(t, grupo)` se llama en cada fotograma con el tiempo del vídeo. Función pura de t. */
  anima(fn) { this._anima.push(fn); return this; }

  /** Termina la pieza y devuelve su `THREE.Group`. */
  fin() {
    const grupo = new THREE.Group();
    grupo.name = this.nombre;
    for (const cubo of this._cubos.values()) {
      const geo = fundir(cubo.geos);
      for (const g of cubo.geos) g.dispose();
      const malla = new THREE.Mesh(geo, cubo.mat);
      malla.castShadow = cubo.sombra; malla.receiveShadow = !cubo.cristal;
      malla.userData.tinta = TINTA[this.tinta] || 1;
      malla.userData.tids = this._tid + 1;
      if (!cubo.conTinta) malla.layers.set(CAPA.SIN_TINTA);
      if (cubo.cristal) malla.renderOrder = 5;
      grupo.add(malla);
    }
    const partes = {};
    for (const h of this._hijos) {
      const g = h.fin();
      const m = matriz(h._pivote.en, h._pivote.gira, 1);
      g.applyMatrix4(m);
      grupo.add(g); partes[h.nombre] = g;
      Object.assign(partes, g.userData.partes || {});
    }
    for (const s of this._sueltos) grupo.add(s);
    grupo.userData.pieza = this.nombre;
    grupo.userData.partes = partes;
    grupo.userData.anima = this._anima.slice();
    return grupo;
  }
}

/** Atajo: `pieza('nombre', (p) => { p.caja(...); ... })` devuelve el grupo terminado. */
export function pieza(nombre, fn, opciones) {
  const p = new Pieza(nombre, opciones);
  fn(p);
  return p.fin();
}

/** Caja envolvente de un grupo en su propio espacio: { min:[x,y,z], max:[x,y,z], tam:[x,y,z] }. */
export function medidas(grupo) {
  const b = new THREE.Box3().setFromObject(grupo);
  return { min: b.min.toArray(), max: b.max.toArray(), tam: [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z] };
}
