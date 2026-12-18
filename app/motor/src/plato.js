// Un plató: su escena de three con cielo, suelo, niebla, fondos, luces y piezas. Se declara como un objeto (ver API.md).
import * as THREE from './tres.js';
import { CAPA, TINTA, UNI } from './materiales.js';
import { Pieza } from './ayudas.js';
import { tex } from './pintura.js';
import { crearCielo, crearNubes, crearFondo } from './cielo.js';
import { resolverLuz } from './luces.js';
import { hacer } from './registro.js';
import { azar, rad, semillaDe } from './util.js';

const MAX_LUCES = 10;
const _v = new THREE.Vector3();

function texturaDe(x, porDefecto) {
  if (!x) return { textura: null, color: porDefecto };
  if (x.isTexture) return { textura: x };
  if (typeof x === 'string') {
    if (x[0] === '#') return { textura: null, color: x };
    if (!tex[x]) throw new Error(`textura desconocida: «${x}»`);
    return { textura: tex[x]() };
  }
  if (typeof x === 'object' && x.tipo) { const { tipo, ...o } = x; if (!tex[tipo]) throw new Error(`textura desconocida: «${tipo}»`); return { textura: tex[tipo](o) }; }
  return { textura: null, color: porDefecto };
}

/** Sala: suelo, tres paredes (fondo, izquierda, derecha) y techo opcional. Centrada en el origen; el fondo en z = −fondo/2. */
function construirSala(s) {
  const o = { ancho: 8, fondo: 7, alto: 3.2, pared: '#d9c7a6', suelo: 'tablones', techo: null, zocalo: null, grosor: 0.25, huecos: [], frente: false, sombra: false, ...s };
  const p = new Pieza('sala', { tinta: 'suelo' });
  const W = o.ancho, D = o.fondo, H = o.alto, G = o.grosor;
  const suelo = texturaDe(o.suelo, '#b98a55');
  p.plano({ suelo: true, tam: [W + G * 2, D + G * 2], en: [0, 0, 0], ...suelo, sombra: false });
  const huecosDe = (pared) => o.huecos.filter((h) => (h.pared || 'fondo') === pared);
  // `lado` = hacia dónde queda el interior respecto al muro (+1 = su +Z local). En las paredes laterales la x de un
  // hueco crece hacia la cámara (+Z); en la del fondo y la del frente, hacia la derecha (+X).
  const pared = (nombre, en, gira, largo, lado) => {
    const mat = texturaDe(o['pared_' + nombre] ?? o.pared, '#d9c7a6');
    p.muro({ tam: [largo, H, G], en, gira, huecos: huecosDe(nombre), ...mat, sombra: o.sombra });
    if (o.zocalo) {
      // el zócalo se parte en los huecos que llegan al suelo
      const puertas = huecosDe(nombre).filter((h) => !(h.y > 0.05)).sort((a, b) => a.x - b.x);
      let x = -largo / 2; const tramos = [];
      for (const h of puertas) { tramos.push([x, h.x - h.ancho / 2]); x = h.x + h.ancho / 2; }
      tramos.push([x, largo / 2]);
      for (const [a, b] of tramos) if (b - a > 0.05) {
        const m = new THREE.Matrix4().makeRotationY(rad(gira));
        _v.set((a + b) / 2, 0, lado * (G / 2 + 0.02)).applyMatrix4(m);
        p.caja({ tam: [b - a, o.zocaloAlto ?? 0.9, 0.05], en: [en[0] + _v.x, 0, en[2] + _v.z], gira, ...texturaDe(o.zocalo, '#8a5a3a'), sombra: false });
      }
    }
  };
  pared('fondo', [0, 0, -D / 2 - G / 2], 0, W + G * 2, 1);
  pared('izq', [-W / 2 - G / 2, 0, 0], -90, D, -1);
  pared('der', [W / 2 + G / 2, 0, 0], -90, D, 1);
  if (o.frente) pared('frente', [0, 0, D / 2 + G / 2], 0, W + G * 2, -1);
  if (o.techo) p.plano({ suelo: true, tam: [W + G * 2, D + G * 2], en: [0, H, 0], gira: [180, 0, 0], ...texturaDe(o.techo, '#efe6d2'), sombra: o.sombra });
  const g = p.fin();
  if (!o.sombra) g.traverse((m) => { if (m.isMesh) m.castShadow = false; });
  return g;
}

/** Devuelve las posiciones de una repetición: fila, rejilla o dispersión con semilla. Cada una: { en, gira, escala }. */
function repeticiones(o, nombre) {
  const lista = [];
  if (o.fila) {
    const { desde, hasta, n = 2, gira = 0 } = o.fila;
    for (let i = 0; i < n; i++) { const k = n === 1 ? 0 : i / (n - 1); lista.push({ en: [desde[0] + (hasta[0] - desde[0]) * k, desde[1] + (hasta[1] - desde[1]) * k, desde[2] + (hasta[2] - desde[2]) * k], gira: o.gira ?? gira, escala: o.escala ?? 1 }); }
  } else if (o.rejilla) {
    const { origen = [0, 0, 0], nx = 2, nz = 2, dx = 1, dz = 1 } = o.rejilla;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) lista.push({ en: [origen[0] + i * dx, origen[1], origen[2] + j * dz], gira: o.gira ?? 0, escala: o.escala ?? 1 });
  } else if (o.dispersa) {
    const { n = 10, zona = [-20, -20, 20, 20], semilla = semillaDe(nombre), escala = [0.85, 1.2], gira = true, libre = [], y = 0, separa = 0 } = o.dispersa;
    const r = azar(semilla);
    let intentos = 0;
    while (lista.length < n && intentos++ < n * 40) {
      const x = r.entre(zona[0], zona[2]), z = r.entre(zona[1], zona[3]);
      if (libre.some(([lx, lz, lr]) => Math.hypot(x - lx, z - lz) < lr)) continue;
      if (separa && lista.some((q) => Math.hypot(x - q.en[0], z - q.en[2]) < separa)) continue;
      lista.push({ en: [x, y, z], gira: gira === true ? r.entre(0, 360) : gira || 0, escala: Array.isArray(escala) ? r.entre(escala[0], escala[1]) : escala });
    }
  }
  return lista;
}

function colocar(g, { en = [0, 0, 0], gira = 0, escala = 1 }) {
  const gg = Array.isArray(gira) ? gira : [0, gira, 0];
  g.position.set(en[0], en[1], en[2]);
  g.rotation.set(rad(gg[0]), rad(gg[1]), rad(gg[2]), 'YXZ');
  if (Array.isArray(escala)) g.scale.set(...escala); else g.scale.setScalar(escala);
  g.updateMatrixWorld(true);
}

/** Motas atmosféricas 3D (dust motes) alrededor de la cámara: dan paralaje 3D y profundidad bokeh instantánea. */
function crearAtmosfera(semilla, { n = 150, fuerza = 0.55 } = {}) {
  const r = azar(semilla + 913);
  const pos = new Float32Array(n * 3);
  const par = new Float32Array(n * 3); // tam, fase, velocidad
  for (let i = 0; i < n; i++) {
    pos[i * 3] = r.entre(0, 14);
    pos[i * 3 + 1] = r.entre(0.3, 6.2);
    pos[i * 3 + 2] = r.entre(0, 14);
    par[i * 3] = r.entre(0.6, 1.9);
    par[i * 3 + 1] = r.entre(0, 6.283);
    par[i * 3 + 2] = r.entre(0.25, 0.85);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPar', new THREE.BufferAttribute(par, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTiempo: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uColor: { value: new THREE.Color('#ffe8c4') },
      uFuerza: { value: fuerza },
      uEscalaPx: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aPar;
      uniform float uTiempo; uniform vec3 uCam; uniform float uEscalaPx;
      varying float vAlfa;
      void main() {
        vec3 base = position;
        base.x += sin( uTiempo * 0.35 * aPar.z + aPar.y ) * 0.45;
        base.y += uTiempo * 0.14 * aPar.z + cos( uTiempo * 0.5 + aPar.y ) * 0.18;
        base.z += cos( uTiempo * 0.31 * aPar.z + aPar.y * 1.7 ) * 0.45;
        vec3 caja = vec3( 14.0, 6.0, 14.0 );
        vec3 rel = mod( base - uCam + caja * 0.5, caja ) - caja * 0.5;
        vec3 mundo = uCam + rel;
        mundo.y = max( 0.15, mundo.y );
        vec4 mv = viewMatrix * vec4( mundo, 1.0 );
        float dist = max( 0.1, -mv.z );
        float cerca = smoothstep( 1.2, 2.6, dist );
        float lejos = 1.0 - smoothstep( 7.5, 13.0, dist );
        float pulso = 0.65 + 0.35 * sin( uTiempo * 1.7 * aPar.z + aPar.y * 3.1 );
        vAlfa = cerca * lejos * pulso;
        gl_PointSize = clamp( ( 18.0 * aPar.x * uEscalaPx ) / dist, 1.5, 14.0 );
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uFuerza;
      varying float vAlfa;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length( d ) * 2.0;
        if ( r > 1.0 ) discard;
        float disco = smoothstep( 1.0, 0.15, r );
        float a = disco * disco * vAlfa * uFuerza * 0.32;
        gl_FragColor = vec4( uColor * 1.35, a );
      }`,
  });
  const puntos = new THREE.Points(geo, mat);
  puntos.frustumCulled = false;
  puntos.layers.set(CAPA.SIN_TINTA);
  puntos.renderOrder = 15;
  return {
    puntos,
    aplicar(luz) {
      const col = (luz.atm && luz.atm.particulas) || '#fff4dc';
      mat.uniforms.uColor.value.set(col);
    },
    actualizar(t, camara, pxEsc = 1) {
      mat.uniforms.uTiempo.value = t;
      mat.uniforms.uCam.value.copy(camara.position);
      mat.uniforms.uEscalaPx.value = pxEsc;
    },
  };
}

export class Plato {
  constructor(nombre, def, { calidad }) {
    this.nombre = nombre;
    this.def = def;
    this.escena = new THREE.Scene();
    this.escena.name = nombre;
    this.piezas = {};
    this._reposo = new Map();   // objeto → { p, q, s, v }: cómo quedó al montarse (ver `reposo` y `restaurar`)
    this.marcas = def.marcas || {};
    this._anima = [];
    this._puntuales = [];
    this._tintaBase = 1;
    this.luz = resolverLuz(def.luz || 'dia');
    this.interior = !!def.sala;

    // luces
    this.sol = new THREE.DirectionalLight(0xffffff, 1);
    this.sol.castShadow = true;
    const n = calidad === 'baja' ? 2048 : 4096;
    this.sol.shadow.mapSize.set(n, n);
    this.sol.shadow.bias = -0.0004; this.sol.shadow.normalBias = 0.03; this.sol.shadow.radius = 2.6;
    this.amb = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    this.escena.add(this.sol, this.sol.target, this.amb);
    this.escena.fog = new THREE.Fog(0xffffff, 50, 400);

    // cielo, nubes, fondos
    this.cielo = crearCielo(); this.escena.add(this.cielo.malla);
    const cd = def.cielo || {};
    const nNubes = cd.nubes ?? (this.interior ? 4 : 9);
    this.nubes = nNubes ? crearNubes(nNubes, cd.semilla ?? semillaDe(nombre)) : null;
    if (this.nubes) this.escena.add(this.nubes.grupo);
    this.fondos = (def.fondos || []).map((f) => crearFondo(typeof f === 'string' ? { tipo: f } : f));
    for (const f of this.fondos) this.escena.add(f.malla);
    this.atmosfera = def.atmosfera === false ? null : crearAtmosfera(semillaDe(nombre), typeof def.atmosfera === 'object' ? def.atmosfera : {});
    if (this.atmosfera) this.escena.add(this.atmosfera.puntos);

    // suelo
    if (def.suelo !== false && !(this.interior && def.suelo === undefined)) {
      const sd = def.suelo && typeof def.suelo === 'object' && !def.suelo.isTexture ? def.suelo : {};
      const mat = texturaDe(def.suelo && def.suelo.textura ? def.suelo.textura : (def.suelo ?? 'hierba'), '#6ab04c');
      const p = new Pieza('suelo', { tinta: 'suelo' });
      const tam = sd.tam ?? 900;
      p.plano({ suelo: true, tam: [tam, tam], en: [0, sd.y ?? 0, 0], ...mat, tinte: sd.tinte, sombra: false });
      this._mete(p.fin(), 'suelo');
    }
    if (def.sala) this._mete(construirSala(def.sala), 'sala');

    // piezas
    for (const entrada of def.piezas || []) this.pon(entrada);
    if (typeof def.montar === 'function') def.montar(this);

    // luces puntuales: como mucho MAX_LUCES (las más fuertes)
    const luces = [];
    this.escena.traverse((o) => { if (o.isPointLight) luces.push(o); });
    luces.sort((a, b) => b.intensity * b.distance - a.intensity * a.distance);
    luces.slice(MAX_LUCES).forEach((l) => { l.parent.remove(l); });
    if (luces.length > MAX_LUCES) console.warn(`[motor] plató «${nombre}»: ${luces.length} luces puntuales; se quedan las ${MAX_LUCES} más fuertes`);
    this._puntuales = luces.slice(0, MAX_LUCES);
    this._puntuales.forEach((l, i) => { l.userData.fase = i * 2.39; });
    this.aplicarLuz(this.luz);
    // el reposo de cada pieza con id (y de sus partes): `restaurar()` las devuelve ahí antes de cada fotograma
    for (const g of Object.values(this.piezas)) this.reposo(g);
    this._montado = true;
  }

  /**
   * Apunta (o vuelve a apuntar) el reposo de una pieza y de sus partes, tal como están ahora: sitio, giro, escala y
   * visibilidad. `{ visible: false }` la deja oculta en reposo (la saca solo el plano que la use). Las piezas con `id`
   * lo tienen solo; esto es para cambiar el reposo de una pieza creada después, desde un plano.
   */
  reposo(g, { visible } = {}) {
    if (!g) return g;
    g.traverse((o) => { this._reposo.set(o, { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), v: o === g && visible !== undefined ? !!visible : o.visible }); });
    return g;
  }

  /**
   * Devuelve las piezas con id a su reposo (y llama a `userData.reposo(g)` si la pieza lo trae). El motor lo hace al
   * empezar cada fotograma: lo que mueve `alFotograma` en un plano no se queda movido en otro plano del mismo plató,
   * aunque los fotogramas se pidan salteados (el render repartido los pide así).
   */
  restaurar() {
    for (const [o, r] of this._reposo) { o.position.copy(r.p); o.quaternion.copy(r.q); o.scale.copy(r.s); o.visible = r.v; }
    for (const g of Object.values(this.piezas)) if (typeof g.userData.reposo === 'function') g.userData.reposo(g);
  }

  /**
   * Las animaciones de las piezas (`anima`) en el instante t. Van al final de `preparar`, con la luz del fotograma ya puesta:
   * hay piezas que leen la fuerza de sus luces (día o noche) y la reparten (el tablero de todos-los-boletos).
   */
  animar(t) {
    for (const a of this._anima) a.fn(t, a.g);
  }

  /** Registra las mallas de un grupo (ids de tinta, animaciones) y lo añade a la escena. */
  _mete(g, id) {
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (o.isMesh) { o.userData.tintaBase = this._tintaBase; this._tintaBase += (o.userData.tids || 1) + 1; if (o.userData.tinta === undefined) o.userData.tinta = TINTA.objeto; }
      if (o.userData && o.userData.anima && o.userData.anima.length) for (const fn of o.userData.anima) this._anima.push({ fn, g: o });
    });
    this.escena.add(g);
    if (id) {
      if (this.piezas[id]) console.warn(`[motor] plató «${this.nombre}»: id de pieza repetido «${id}»`);
      this.piezas[id] = g;
      if (this._montado) this.reposo(g);   // una pieza puesta desde un plano también vuelve a su reposo
    }
    return g;
  }

  _punto(en) {
    if (typeof en === 'string') { const m = this.marcas[en]; if (!m) throw new Error(`plató «${this.nombre}»: no hay marca «${en}»`); return m; }
    return en || [0, 0, 0];
  }

  /**
   * Pone una pieza: `['nombre', { en, gira, escala, id, ...opciones de la pieza }]`, o con repetición
   * (`fila`, `rejilla`, `dispersa`). En vez del nombre vale un THREE.Group ya hecho o una función `() => grupo`.
   */
  pon(entrada) {
    const [que, o = {}] = Array.isArray(entrada) ? entrada : [entrada, {}];
    const { en, gira, escala, id, fila, rejilla, dispersa, ...propias } = o;
    const nombre = typeof que === 'string' ? que : 'pieza';
    const crea = (extra) => (typeof que === 'string' ? hacer(que, { ...propias, ...extra }) : typeof que === 'function' ? que({ ...propias, ...extra }) : que);
    if (fila || rejilla || dispersa) {
      const sitios = repeticiones(o, nombre + (id || ''));
      const muestra = crea();
      let viva = false;
      muestra.traverse((x) => { if (x.isLight || (x.userData.anima && x.userData.anima.length)) viva = true; });
      if (viva || sitios.length < 4) {
        sitios.forEach((s, i) => { const g = i === 0 ? muestra : crea(); colocar(g, s); this._mete(g, id ? `${id}${i}` : null); });
        return muestra;
      }
      // instancias: una malla por material para todas las copias
      const grupo = new THREE.Group(); grupo.name = nombre + '×' + sitios.length;
      muestra.updateMatrixWorld(true);
      const ayuda = new THREE.Object3D();
      muestra.traverse((x) => {
        if (!x.isMesh) return;
        const im = new THREE.InstancedMesh(x.geometry, x.material, sitios.length);
        sitios.forEach((s, i) => { colocar(ayuda, s); im.setMatrixAt(i, ayuda.matrix.clone().multiply(x.matrixWorld)); });
        im.castShadow = x.castShadow; im.receiveShadow = x.receiveShadow; im.layers.mask = x.layers.mask; im.renderOrder = x.renderOrder;
        im.userData = { tinta: x.userData.tinta, tids: (x.userData.tids || 1) + sitios.length * 3 };
        im.frustumCulled = false; im.instanceMatrix.needsUpdate = true;
        grupo.add(im);
      });
      grupo.userData.sitios = sitios;
      return this._mete(grupo, id);
    }
    const g = crea();
    colocar(g, { en: this._punto(en), gira, escala });
    return this._mete(g, id);
  }

  /** Aplica un preajuste de luz (ya resuelto) a las luces, el cielo, la niebla y los uniformes compartidos. */
  aplicarLuz(luz) {
    this.luzActual = luz;
    const s = luz.sol, az = rad(s.az), el = rad(s.el);
    this.dirSol = (this.dirSol || new THREE.Vector3()).set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.sol.color.setRGB(s.color[0], s.color[1], s.color[2]); this.sol.intensity = s.fuerza;
    this.amb.color.setRGB(...luz.ambiente.cielo); this.amb.groundColor.setRGB(...luz.ambiente.suelo); this.amb.intensity = 1;
    this.escena.fog.color.set(luz.niebla.color); this.escena.fog.near = luz.niebla.cerca; this.escena.fog.far = luz.niebla.lejos;
    this.cielo.aplicar(luz, this.dirSol);
    if (this.nubes) this.nubes.aplicar(luz);
    for (const f of this.fondos) f.aplicar(luz);
    if (this.atmosfera) this.atmosfera.aplicar(luz);
  }

  /** Antes de pintar este plató: uniformes compartidos, sombras centradas en lo que mira la cámara, luces y animaciones. */
  preparar(t, camara, centro, radio, pxEsc = 1) {
    const luz = this.luzActual;
    UNI.uTarjetaDir.value = luz.tarjeta.dir; UNI.uTarjetaAmb.value = luz.tarjeta.amb;
    UNI.uSolDir.value.copy(this.dirSol); UNI.uLetrero.value.set(luz.letrero);
    // sombras: caja ortográfica centrada, ajustada a la rejilla de texels para que no tiemble
    const r = radio, sc = this.sol.shadow.camera;
    const paso = (r * 2) / this.sol.shadow.mapSize.x * 4;
    const cx = Math.round(centro.x / paso) * paso, cy = Math.round(centro.y / paso) * paso, cz = Math.round(centro.z / paso) * paso;
    this.sol.target.position.set(cx, cy, cz);
    this.sol.position.set(cx, cy, cz).addScaledVector(this.dirSol, 120);
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 260; sc.updateProjectionMatrix();
    this.sol.target.updateMatrixWorld(); this.sol.updateMatrixWorld();
    this.cielo.seguir(camara);
    if (this.nubes) this.nubes.mover(t);
    if (this.atmosfera) this.atmosfera.actualizar(t, camara, pxEsc);
    for (const l of this._puntuales) {
      const a = l.userData.parpadea || 0;
      l.intensity = l.userData.fuerza * (luz.puntuales ?? 1) * (a ? 1 + a * (Math.sin(t * 13.1 + l.userData.fase) * 0.5 + Math.sin(t * 7.3 + l.userData.fase * 2.1) * 0.35 + Math.sin(t * 23.7 + l.userData.fase) * 0.15) : 1);
    }
    this.animar(t);
  }
}
