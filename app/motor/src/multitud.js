// Multitudes baratas: cientos de personajes como tarjetas instanciadas que miran a la cámara, con variantes sacadas
// de un personaje base y unos pocos fotogramas de animación en un atlas. Se declaran en el plató:
//
//   multitudes: {
//     ejercito: { tipo: 'formacion', en: [0, 0, 6], filas: 5, columnas: 9, separa: [0.9, 1.0], accion: 'marcha',
//                 base: { ropa: { color: '#8f9aa8', patron: 'escamas' }, sombrero: 'casco', variantes: { colores: ['#8f9aa8', '#a3adba'] } },
//                 estado: { objeto: 'lanza', pose: 'sostener', expresion: 'serio' }, variantes: 6, semilla: 3 },
//   }
//
//   tipo      'formacion' (filas × columnas; `escalon` sube cada fila: gradas), 'grupo' (n repartidos en `zona: [ancho, fondo]`),
//             'fila' (n desde `en` hasta `hasta`: una cola)
//   accion    'quieto' (parpadean), 'marcha' (ciclo de andar sin moverse del sitio; con `mueve` avanzan), 'vitorea' (saltan con los brazos arriba)
//   mira      'der' | 'izq' | 'mezcla' (hacia dónde miran en pantalla); `espaldas: true` los pone de espaldas
//   mueve     { vel: [x, y, z] (m/s), desde: segundos } desplaza la multitud entera
//   altura    estatura media (1.7); `desorden` 0..1 descoloca la formación; `tallas` variación de tamaño (0.08)
// No reciben la sombra arrojada del plató (se tiñen con su luz) y echan una sombra de contacto.
import * as THREE from './tres.js';
import { CAPA, matContacto } from './materiales.js';
import { LIENZO, crearAspecto, variante, dibujarPersonaje } from './personaje.js';
import { azar, semillaDe } from './util.js';

const ALTO_CELDA = 320;
const FOTOGRAMAS = { quieto: 2, marcha: 4, vitorea: 2 };

function sitios(d, r) {
  const L = [];
  const des = d.desorden ?? 0.12;
  if (d.tipo === 'grupo') {
    const [w, f] = d.zona || [6, 4], n = d.n ?? 20, min = d.separa ?? 0.65;
    let intentos = 0;
    while (L.length < n && intentos++ < n * 60) {
      const x = r.entre(-w / 2, w / 2), z = r.entre(-f / 2, f / 2);
      if (L.some((p) => Math.hypot(p[0] - x, p[2] - z) < min)) continue;
      L.push([x, 0, z]);
    }
  } else if (d.tipo === 'fila') {
    const n = d.n ?? 8, h = d.hasta || [d.en[0] + n * 0.8, d.en[1], d.en[2]];
    for (let i = 0; i < n; i++) { const k = n === 1 ? 0 : i / (n - 1); L.push([(h[0] - d.en[0]) * k + r.entre(-des, des) * 0.3, (h[1] - d.en[1]) * k, (h[2] - d.en[2]) * k + r.entre(-des, des) * 0.3]); }
  } else {
    const filas = d.filas ?? 4, cols = d.columnas ?? 6, [dx, dz] = d.separa || [0.9, 1.0], esc = d.escalon || 0;
    for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) L.push([(c - (cols - 1) / 2) * dx + r.entre(-des, des) * dx + (f % 2) * dx * (d.tresbolillo ? 0.5 : 0), f * esc, -(f - (filas - 1) / 2) * dz + r.entre(-des, des) * dz]);
  }
  return L;
}

export class Multitud {
  constructor(nombre, def) {
    this.nombre = nombre; this.def = def;
    const r = azar(def.semilla ?? semillaDe(nombre));
    const accion = FOTOGRAMAS[def.accion] ? def.accion : 'quieto';
    const V = Math.min(def.variantes ?? 6, 8), F = FOTOGRAMAS[accion];
    const k = ALTO_CELDA / LIENZO.alto, cw = Math.round(LIENZO.ancho * k);
    // atlas: una columna por variante, una fila por fotograma
    const c = document.createElement('canvas'); c.width = cw * V; c.height = ALTO_CELDA * F;
    const g = c.getContext('2d');
    const base = crearAspecto(def.base || {});
    for (let v = 0; v < V; v++) {
      const asp = v === 0 ? base : variante(base, (def.semilla ?? 1) * 97 + v);
      for (let f = 0; f < F; f++) {
        const est = { expresion: 'neutro', pose: 'abajo', ...(def.estado || {}), espaldas: !!def.espaldas };
        if (accion === 'marcha') { est.anda = 1; est.paso = f / F; }
        else if (accion === 'vitorea') { est.pose = f ? 'arriba' : 'celebrar'; est.expresion = est.expresion === 'neutro' ? 'contento' : est.expresion; est.boca = f ? 0.9 : 0.4; est.t = f * 0.2; }
        else est.parpadeo = f;
        g.save(); g.beginPath(); g.rect(v * cw, f * ALTO_CELDA, cw, ALTO_CELDA); g.clip();
        g.setTransform(k, 0, 0, k, v * cw, f * ALTO_CELDA);
        dibujarPersonaje(g, asp, est);
        g.restore(); g.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    // instancias
    const P = sitios(def, r), n = P.length;
    this.n = n;
    const alt = def.altura ?? 1.7, m = alt / LIENZO.altura, W = LIENZO.ancho * m, H = LIENZO.alto * m, pie = (LIENZO.alto - LIENZO.suelo) / LIENZO.alto;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -pie, 0, 0.5, -pie, 0, 0.5, 1 - pie, 0, -0.5, 1 - pie, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const iPos = new Float32Array(n * 4), iDat = new Float32Array(n * 4);
    const lado = (i) => (def.mira === 'izq' ? -1 : def.mira === 'mezcla' ? (r() < 0.5 ? -1 : 1) : 1);
    P.forEach((p, i) => {
      iPos.set([p[0], p[1], p[2], r()], i * 4);
      iDat.set([Math.floor(r() * V) % V, 1 + r.entre(-1, 1) * (def.tallas ?? 0.08), lado(i), r()], i * 4);
    });
    geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 4));
    geo.setAttribute('iDat', new THREE.InstancedBufferAttribute(iDat, 4));
    geo.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      alphaToCoverage: true, side: THREE.DoubleSide,
      uniforms: {
        mapa: { value: tx }, uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uTam: { value: new THREE.Vector2(W, H) }, uVF: { value: new THREE.Vector2(V, F) },
        uModo: { value: accion === 'marcha' ? 1 : accion === 'vitorea' ? 2 : 0 }, uTinte: { value: new THREE.Color(1, 1, 1) },
        uNiebla: { value: new THREE.Color() }, uNieblaR: { value: new THREE.Vector2(50, 400) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 iPos; attribute vec4 iDat;
        uniform float uT; uniform vec3 uCam; uniform vec2 uTam; uniform vec2 uVF; uniform float uModo;
        varying vec2 vUv; varying float vProf;
        void main() {
          vec3 base = ( modelMatrix * vec4( iPos.xyz, 1.0 ) ).xyz;
          vec2 d = normalize( uCam.xz - base.xz );
          vec3 der = vec3( d.y, 0.0, -d.x );
          float fase = iPos.w, cuadro = 0.0, bote = 0.0, ey = 1.0;
          if ( uModo > 1.5 ) { float k = uT * 2.6 + fase * 6.283; bote = abs( sin( k ) ) * 0.22; cuadro = step( 0.0, sin( k * 2.0 ) ); }
          else if ( uModo > 0.5 ) { float k = uT * 1.9 + floor( fase * 2.0 ) * 0.5; cuadro = floor( mod( k * uVF.y, uVF.y ) ); bote = abs( sin( k * 6.283 ) ) * 0.05; }
          else { cuadro = step( 0.965, fract( uT * 0.37 + fase ) ); ey = 1.0 + 0.008 * sin( uT * 2.3 + fase * 6.283 ); }
          vec3 p = base + der * ( position.x * uTam.x * iDat.y * iDat.z ) + vec3( 0.0, position.y * uTam.y * iDat.y * ey + bote, 0.0 );
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          vProf = -mv.z;
          gl_Position = projectionMatrix * mv;
          vUv = vec2( ( iDat.x + uv.x ) / uVF.x, 1.0 - ( cuadro + 1.0 - uv.y ) / uVF.y );
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D mapa; uniform vec3 uTinte; uniform vec3 uNiebla; uniform vec2 uNieblaR;
        varying vec2 vUv; varying float vProf;
        void main() {
          vec4 t = texture2D( mapa, vUv );
          if ( t.a < 0.5 ) discard;
          vec3 c = t.rgb * uTinte;
          c = mix( c, uNiebla, smoothstep( uNieblaR.x, uNieblaR.y, vProf ) );
          gl_FragColor = vec4( c, 1.0 );
        }`,
    });
    this.malla = new THREE.Mesh(geo, this.mat);
    this.malla.frustumCulled = false; this.malla.layers.set(CAPA.SIN_TINTA);
    // sombras de contacto
    this.contactos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), matContacto(), n);
    const o = new THREE.Object3D();
    P.forEach((p, i) => { o.position.set(p[0], p[1] + 0.03, p[2]); o.scale.set(0.9 * alt / 1.7, 1, 0.48 * alt / 1.7); o.updateMatrix(); this.contactos.setMatrixAt(i, o.matrix); });
    this.contactos.layers.set(CAPA.SIN_TINTA); this.contactos.frustumCulled = false; this.contactos.renderOrder = 2;
    this.grupo = new THREE.Group(); this.grupo.name = 'multitud:' + nombre;
    this.grupo.add(this.contactos, this.malla);
    this.en = def.en || [0, 0, 0];
    this.grupo.position.set(this.en[0], this.en[1], this.en[2]);
  }

  /** Antes de pintar: tiempo, cámara y la luz del plató (preajuste resuelto + su niebla). */
  actualizar(t, camara, plato) {
    const u = this.mat.uniforms, d = this.def, luz = plato.luzActual;
    u.uT.value = t; u.uCam.value.copy(camara.position);
    if (d.mueve) { const dt = Math.max(0, t - (d.mueve.desde ?? 0)), v = d.mueve.vel || [0, 0, 0]; this.grupo.position.set(this.en[0] + v[0] * dt, this.en[1] + v[1] * dt, this.en[2] + v[2] * dt); }
    this.grupo.updateMatrixWorld(true);
    const a = luz.ambiente, s = luz.sol, tj = luz.tarjeta;
    const amb = [(a.cielo[0] + a.suelo[0]) / 2, (a.cielo[1] + a.suelo[1]) / 2, (a.cielo[2] + a.suelo[2]) / 2], ma = (amb[0] + amb[1] + amb[2]) / 3;
    const sol = [s.color[0] * s.fuerza, s.color[1] * s.fuerza, s.color[2] * s.fuerza], ms = (sol[0] + sol[1] + sol[2]) / 3;
    u.uTinte.value.setRGB(
      (ma + (amb[0] - ma) * 0.45) * tj.amb + (ms + (sol[0] - ms) * 0.55) * tj.dir,
      (ma + (amb[1] - ma) * 0.45) * tj.amb + (ms + (sol[1] - ms) * 0.55) * tj.dir,
      (ma + (amb[2] - ma) * 0.45) * tj.amb + (ms + (sol[2] - ms) * 0.55) * tj.dir);
    u.uNiebla.value.set(luz.niebla.color); u.uNieblaR.value.set(luz.niebla.cerca, luz.niebla.lejos);
  }
}
