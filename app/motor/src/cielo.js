// Cielo (degradado, sol o luna, estrellas), nubes de dibujos y fondos baratos por capas (montañas, colinas, ciudad,
// muralla, bosque, pueblo, dunas). Nada de esto lleva tinta: va en la capa SIN_TINTA.
import * as THREE from './tres.js';
import { CAPA } from './materiales.js';
import { texturaPropia } from './pintura.js';
import { azar, tono, mezclaColor, rad, rgba } from './util.js';

// ---------------------------------------------------------------------------------------------------------------------
// Bóveda
// ---------------------------------------------------------------------------------------------------------------------
export function crearCielo() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: {
      uArriba: { value: new THREE.Color() }, uMedio: { value: new THREE.Color() }, uHorizonte: { value: new THREE.Color() },
      uDisco: { value: new THREE.Color() }, uSol: { value: new THREE.Vector3(0, 1, 0) }, uTam: { value: 0.04 }, uHalo: { value: 0.3 },
      uEstrellas: { value: 0 }, uLuna: { value: 0 },
    },
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uArriba, uMedio, uHorizonte, uDisco, uSol;
      uniform float uTam, uHalo, uEstrellas, uLuna;
      varying vec3 vDir;
      float h31( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
      void main() {
        vec3 d = normalize( vDir );
        float h = d.y;
        vec3 c = mix( uHorizonte, uMedio, smoothstep( 0.0, 0.22, h ) );
        c = mix( c, uArriba, smoothstep( 0.16, 0.75, h ) );
        c = mix( c, uHorizonte, smoothstep( 0.0, -0.08, h ) );
        float a = acos( clamp( dot( d, normalize( uSol ) ), -1.0, 1.0 ) );
        // estrellas
        vec3 q = d * 70.0; vec3 ce = floor( q ); float hs = h31( ce );
        float s = step( 0.986, hs ) * smoothstep( 0.32, 0.06, length( fract( q ) - 0.5 ) ) * smoothstep( 0.02, 0.25, h );
        c += vec3( 0.9, 0.92, 1.0 ) * s * uEstrellas * ( 0.6 + 0.8 * fract( hs * 91.7 ) );
        // halo y disco
        c += uDisco * uHalo * ( exp( -a * 5.5 ) * 0.55 + exp( -a * 22.0 ) * 0.6 );
        float disco = smoothstep( uTam, uTam * 0.9, a );
        vec3 cd = uDisco * mix( 2.6, 1.5, uLuna );
        if ( uLuna > 0.5 ) { // cráteres planos
          vec2 uvl = vec2( dot( d - uSol, normalize( cross( uSol, vec3( 0.0, 1.0, 0.0 ) ) ) ), ( d - uSol ).y ) / uTam;
          float cr = smoothstep( 0.2, 0.17, length( uvl - vec2( 0.3, 0.25 ) ) ) + smoothstep( 0.13, 0.1, length( uvl - vec2( -0.35, -0.2 ) ) ) + smoothstep( 0.1, 0.08, length( uvl - vec2( 0.1, -0.5 ) ) );
          cd *= 1.0 - 0.14 * clamp( cr, 0.0, 1.0 );
        }
        c = mix( c, cd, disco );
        gl_FragColor = vec4( c, 1.0 );
      }`,
  });
  const malla = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  malla.frustumCulled = false; malla.renderOrder = -1000; malla.layers.set(CAPA.SIN_TINTA);
  malla.matrixAutoUpdate = true;
  return {
    malla,
    /** Aplica un preajuste de luz al cielo. */
    aplicar(luz, dirSol) {
      const u = mat.uniforms, c = luz.cielo;
      u.uArriba.value.set(c.arriba); u.uMedio.value.set(c.medio); u.uHorizonte.value.set(c.horizonte); u.uDisco.value.set(c.disco);
      u.uSol.value.copy(dirSol); u.uTam.value = rad(c.tamDisco); u.uHalo.value = c.halo; u.uEstrellas.value = c.estrellas; u.uLuna.value = luz.sol.luna ? 1 : 0;
    },
    seguir(camara) { malla.position.copy(camara.position); },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Nubes
// ---------------------------------------------------------------------------------------------------------------------
function texNube(variante) {
  return texturaPropia('nube3:' + variante, null, [512, 256], (g, w, h, r) => {
    g.clearRect(0, 0, w, h);
    const base = h - 56, n = 5 + variante, bolas = [];
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, rr = (30 + 52 * Math.sin(u * Math.PI)) * r.entre(0.86, 1.08);
      bolas.push([64 + u * (w - 128), base - rr * 0.72, rr]);
    }
    const forma = (dy, color) => {
      g.fillStyle = color; g.beginPath();
      for (const [x, y, rr] of bolas) { g.moveTo(x + rr, y + dy); g.arc(x, y + dy, rr, 0, 7); }
      g.rect(64, base - 44 + dy, w - 128, 44); g.fill();
    };
    forma(0, '#b7c4ee');                                   // la sombra de debajo...
    g.globalCompositeOperation = 'source-atop'; forma(-20, '#ffffff');   // ...y el blanco, 20 px más arriba
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, base, w, h - base);                     // base plana
  }, 11 + variante * 7);
}

export function crearNubes(cantidad, semilla = 3) {
  const grupo = new THREE.Group();
  const r = azar(semilla);
  const nubes = [];
  for (let i = 0; i < cantidad; i++) {
    const mat = new THREE.SpriteMaterial({ map: texNube(i % 3), transparent: true, depthWrite: false, fog: false });
    const s = new THREE.Sprite(mat);
    const tam = r.entre(90, 210);
    s.scale.set(tam, tam * 0.5, 1);
    const ang = r.entre(-Math.PI, Math.PI), dist = r.entre(380, 720);
    s.userData = { ang, dist, alto: r.entre(70, 260), vel: r.entre(0.0012, 0.003) };
    s.layers.set(CAPA.SIN_TINTA); s.renderOrder = -900;
    grupo.add(s); nubes.push(s);
  }
  return {
    grupo,
    aplicar(luz) { for (const s of nubes) s.material.color.set(luz.nubes.luz); },
    mover(t) {
      for (const s of nubes) {
        const a = s.userData.ang + t * s.userData.vel;
        s.position.set(Math.sin(a) * s.userData.dist, s.userData.alto, -Math.cos(a) * s.userData.dist);
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Fondos por capas
// ---------------------------------------------------------------------------------------------------------------------
function perfil(r, w, base, amp, picos, rugoso) {
  // perfil que casa en los bordes: suma de senos con fases de la semilla
  const fases = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
  return (x) => {
    const u = (x / w) * Math.PI * 2;
    let y = Math.sin(u * picos + fases[0]) * 0.5 + Math.sin(u * picos * 2 + fases[1]) * 0.28 + Math.sin(u * picos * 5 + fases[2]) * 0.12 * rugoso + Math.sin(u * picos * 11 + fases[3]) * 0.06 * rugoso;
    return base - (y * 0.5 + 0.5) * amp;
  };
}

const PINTORES = {
  montanas(g, w, h, r, p) {
    const f = perfil(r, w, h * 0.62, h * 0.52, p.picos ?? 3, 1.6);
    const triang = (x) => { const k = w / ((p.picos ?? 3) * 4); const m = (x % k) / k; return Math.abs(m - 0.5) * 2; };
    const y = (x) => f(x) + triang(x) * h * 0.1;
    g.fillStyle = p.color; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 4) g.lineTo(x, y(x)); g.lineTo(w, h); g.fill();
    // caras en sombra y nieve
    g.fillStyle = rgba(tono(p.color, 0.78), 0.8);
    for (let x = 0; x < w; x += 4) { const d = y(x + 4) - y(x); if (d > 0.4) g.fillRect(x, y(x), 4, h - y(x)); }
    if (p.nieve !== false) { g.fillStyle = p.color2 || '#f4f7ff'; for (let x = 0; x < w; x += 2) { const yy = y(x), lim = h * 0.3; if (yy < lim) g.fillRect(x, yy, 2, Math.min((lim - yy) * 0.7, 26) + (Math.sin(x * 0.21) + 1) * 4); } }
  },
  colinas(g, w, h, r, p) {
    const f = perfil(r, w, h * 0.7, h * 0.42, p.picos ?? 2, 0.3);
    g.fillStyle = p.color; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 4) g.lineTo(x, f(x)); g.lineTo(w, h); g.fill();
    g.fillStyle = rgba(tono(p.color, 1.14), 0.8); g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 4) g.lineTo(x, f(x) + 14 + (h - f(x)) * 0.5); g.lineTo(w, h); g.fill();
    if (p.arboles !== false) for (let i = 0; i < 46; i++) { const x = r() * w, yy = f(x) + r.entre(2, (h - f(x)) * 0.5), s = r.entre(7, 15); g.fillStyle = tono(p.color2 || tono(p.color, 0.66), r.entre(0.85, 1.1)); g.beginPath(); g.arc(x, yy - s * 0.6, s, 0, 7); g.fill(); }
  },
  bosque(g, w, h, r, p) {
    g.fillStyle = p.color; g.fillRect(0, h * 0.62, w, h);
    for (let i = 0; i < 90; i++) {
      const x = (i / 90) * w + r.entre(-8, 8), alto = r.entre(h * 0.22, h * 0.52), s = r.entre(16, 30), yb = h * 0.66;
      g.fillStyle = tono(p.color, r.entre(0.8, 1.15));
      for (const dx of [0, -w, w]) {
        g.beginPath();
        if (p.pinos) { g.moveTo(x + dx - s, yb); g.lineTo(x + dx, yb - alto); g.lineTo(x + dx + s, yb); }
        else g.ellipse(x + dx, yb - alto * 0.5, s * 1.1, alto * 0.55, 0, 0, 7);
        g.fill();
      }
    }
  },
  ciudad(g, w, h, r, p) {
    let x = 0;
    while (x < w) {
      const bw = r.entre(38, 96), bh = r.entre(h * 0.25, h * 0.88), y = h - bh, col = tono(p.color, r.entre(0.82, 1.12));
      g.fillStyle = col; g.fillRect(x, y, Math.min(bw, w - x), bh);
      if (r() < 0.35) { g.fillRect(x + bw * 0.42, y - r.entre(14, 40), 4, 44); }
      if (r() < 0.3) { g.fillRect(x + bw * 0.2, y - 12, bw * 0.6, 14); }
      const vw = 7, vh = 9;
      for (let yy = y + 12; yy < h - 14; yy += 20) for (let xx = x + 8; xx < x + bw - 10 && xx < w - 8; xx += 15) {
        const enc = r() < (p.encendidas ?? 0.4);
        g.fillStyle = enc ? '#ffe680' : tono(col, 0.72); g.fillRect(xx, yy, vw, vh);
      }
      x += bw + r.entre(0, 6);
    }
  },
  muralla(g, w, h, r, p) {
    const y0 = h * 0.5, col = p.color;
    g.fillStyle = col; g.fillRect(0, y0, w, h);
    for (let x = 0; x < w; x += 26) g.fillRect(x, y0 - 12, 14, 14);
    g.strokeStyle = rgba(tono(col, 0.72), 0.7); g.lineWidth = 2;
    for (let yy = y0 + 18; yy < h; yy += 22) { g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke(); for (let x = ((yy / 22) % 2) * 22; x < w; x += 44) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x, yy + 22); g.stroke(); } }
    const torres = p.torres ?? 4;
    for (let i = 0; i < torres; i++) {
      const x = ((i + 0.5) / torres) * w, tw = 70, th = h * 0.36;
      g.fillStyle = tono(col, 1.06); g.fillRect(x - tw / 2, y0 - th, tw, th + h);
      for (let k = 0; k < 4; k++) g.fillRect(x - tw / 2 - 6 + k * 22, y0 - th - 12, 14, 14);
      g.fillStyle = p.color2 || '#b5483a'; g.beginPath(); g.moveTo(x - tw / 2 - 10, y0 - th - 10); g.lineTo(x, y0 - th - 86); g.lineTo(x + tw / 2 + 10, y0 - th - 10); g.fill();
      g.fillStyle = tono(col, 0.5); g.fillRect(x - 6, y0 - th + 30, 12, 26);
    }
  },
  pueblo(g, w, h, r, p) {
    let x = 0;
    while (x < w) {
      const bw = r.entre(60, 120), bh = r.entre(h * 0.22, h * 0.4), y = h - bh, col = tono(p.color, r.entre(0.88, 1.1));
      g.fillStyle = col; g.fillRect(x, y, bw, bh);
      g.fillStyle = tono(p.color2 || '#b5483a', r.entre(0.85, 1.1)); g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + bw / 2, y - bh * r.entre(0.5, 0.8)); g.lineTo(x + bw + 6, y); g.fill();
      g.fillStyle = r() < (p.encendidas ?? 0) ? '#ffe680' : tono(col, 0.6); g.fillRect(x + bw * 0.25, y + bh * 0.3, 12, 14); g.fillRect(x + bw * 0.6, y + bh * 0.3, 12, 14);
      x += bw + r.entre(-4, 12);
    }
  },
  dunas(g, w, h, r, p) {
    for (let k = 0; k < 3; k++) {
      const f = perfil(r, w, h * (0.6 + k * 0.13), h * 0.3, 2 + k, 0.1);
      g.fillStyle = tono(p.color, 0.88 + k * 0.09); g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 4) g.lineTo(x, f(x)); g.lineTo(w, h); g.fill();
    }
  },
};
export const FONDOS = Object.keys(PINTORES);
const COLOR_FONDO = { montanas: '#7f93c9', colinas: '#6fae52', bosque: '#3f8a4a', ciudad: '#56618f', muralla: '#b9b3a6', pueblo: '#e6d3b0', dunas: '#e2bd7a' };

const MAT_FONDO_V = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;
const MAT_FONDO_F = /* glsl */ `
  uniform sampler2D mapa; uniform vec3 uTinte, uHorizonte; uniform float uBruma, uLuces;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D( mapa, vUv );
    if ( c.a < 0.5 ) discard;
    float enc = step( 0.9, c.r ) * step( 0.8, c.g ) * step( c.b, 0.62 ) * uLuces;
    vec3 col = mix( c.rgb * uTinte, uHorizonte, uBruma * ( 1.0 - 0.35 * vUv.y ) );
    col = mix( col, c.rgb * 1.5, enc );
    gl_FragColor = vec4( col, 1.0 );
  }`;

/**
 * Un fondo: una banda pintada sobre un cilindro alrededor del plató.
 *   tipo        'montanas' | 'colinas' | 'bosque' | 'ciudad' | 'muralla' | 'pueblo' | 'dunas'
 *   distancia   radio en metros (más lejos = menos paralaje);  alto = altura de la banda;  base = y de su borde inferior
 *   color, color2, semilla, repite (veces que se repite el dibujo en la vuelta), bruma (0..1, cuánto se funde con el horizonte)
 *   luces       ventanas encendidas que brillan (ciudad, pueblo); encendidas = proporción
 */
export function crearFondo(o = {}) {
  const p = { tipo: 'colinas', distancia: 260, alto: 60, base: -1, semilla: 1, repite: 2, luces: false, ...o };
  if (!PINTORES[p.tipo]) throw new Error(`fondo desconocido: «${p.tipo}». Los que hay: ${FONDOS.join(', ')}`);
  p.color = p.color || COLOR_FONDO[p.tipo];
  const { distancia, alto, base, repite, bruma, ...pinta } = p;
  const t = texturaPropia('fondo:' + JSON.stringify(pinta), [1, 1], [2048, 512], (g, w, h, r) => { g.clearRect(0, 0, w, h); PINTORES[p.tipo](g, w, h, r, p); }, p.semilla);
  t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true;
  const geo = new THREE.CylinderGeometry(distancia, distancia, alto, 64, 1, true);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * repite);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: false, uniforms: { mapa: { value: t }, uTinte: { value: new THREE.Color(1, 1, 1) }, uHorizonte: { value: new THREE.Color() }, uBruma: { value: 0.4 }, uLuces: { value: p.luces ? 1 : 0 } },
    vertexShader: MAT_FONDO_V, fragmentShader: MAT_FONDO_F,
  });
  const malla = new THREE.Mesh(geo, mat);
  malla.position.y = base + alto / 2; malla.layers.set(CAPA.SIN_TINTA); malla.renderOrder = -800 + Math.round(-distancia / 10); malla.frustumCulled = false;
  return {
    malla,
    aplicar(luz) { mat.uniforms.uTinte.value.set(luz.fondo.tinte); mat.uniforms.uHorizonte.value.set(luz.niebla.color); mat.uniforms.uBruma.value = bruma ?? luz.fondo.bruma; },
  };
}
