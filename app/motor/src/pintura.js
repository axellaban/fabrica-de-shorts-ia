// Texturas pintadas con Canvas2D. Todas son deterministas (azar con semilla) y se guardan en caché por sus opciones.
//
// Cada función devuelve una THREE.CanvasTexture con `userData.metros`:
//   - [mx, my]  la textura se repite y un mosaico mide mx × my metros (las ayudas de `ayudas.js` calculan las UV en
//               metros, así el ladrillo mide lo mismo en una caseta que en una muralla);
//   - null      la textura NO se repite: se estira a la cara entera (alfombra, pantalla, cartel, cuadro...).
//
// Para una textura nueva: `texturaPropia(clave, metros, tam, (g, w, h, r) => { ...pintar... })`.
import * as THREE from './tres.js';
import { azar, aRgb, aHex, tono, mezclaColor, rgba, semillaDe, limita } from './util.js';

const CACHE = new Map();
export const FUENTE = 'Nunito';

/** Crea (o recupera) una textura pintada. `tam` = lado en px o [ancho, alto]. `pintar(g, w, h, r)` con r = azar con semilla. */
export function texturaPropia(clave, metros, tam, pintar, semilla = 1) {
  if (CACHE.has(clave)) return CACHE.get(clave);
  const c = document.createElement('canvas');
  c.width = Array.isArray(tam) ? tam[0] : tam;
  c.height = Array.isArray(tam) ? tam[1] : tam;
  const g = c.getContext('2d');
  pintar(g, c.width, c.height, azar(semilla));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = metros ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  t.userData.metros = metros ? (Array.isArray(metros) ? metros : [metros, metros]) : null;
  t.userData.clave = clave;
  CACHE.set(clave, t);
  return t;
}
const clave = (nombre, o) => nombre + ':' + JSON.stringify(o);

// ---- pinceles ----
function varia(hex, r, d = 0.08) { return tono(hex, 1 + r.entre(-d, d)); }
/** Llama a fn(x, y) en la posición y en sus copias al otro lado del borde, para que el mosaico case. */
function envuelto(w, h, x, y, radio, fn) {
  for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) {
    const X = x + dx, Y = y + dy;
    if (X > -radio && X < w + radio && Y > -radio && Y < h + radio) fn(X, Y);
  }
}
function motas(g, w, h, r, n, colores, tmin, tmax, alfa = 1) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rx = r.entre(tmin, tmax), ry = rx * r.entre(0.55, 1), a = r() * Math.PI;
    g.fillStyle = rgba(r.elige(colores), alfa);
    envuelto(w, h, x, y, tmax, (X, Y) => { g.beginPath(); g.ellipse(X, Y, rx, ry, a, 0, 7); g.fill(); });
  }
}
function trazos(g, w, h, r, n, colores, lmin, lmax, ang, dAng, grosor, alfa = 1) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, l = r.entre(lmin, lmax), a = ang + r.entre(-dAng, dAng);
    g.strokeStyle = rgba(r.elige(colores), alfa); g.lineWidth = grosor * r.entre(0.7, 1.3);
    envuelto(w, h, x, y, lmax, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); });
  }
}
function manchas(g, w, h, r, n, hex, tmin, tmax, alfa) {
  motas(g, w, h, r, n, [tono(hex, 1.12), tono(hex, 0.9), tono(hex, 1.05), tono(hex, 0.94)], tmin, tmax, alfa);
}
function rectRedondo(g, x, y, w, h, rr) {
  g.beginPath(); g.moveTo(x + rr, y); g.arcTo(x + w, y, x + w, y + h, rr); g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr); g.arcTo(x, y, x + w, y, rr); g.closePath();
}

/** Bloques en aparejo (sillares y ladrillos comparten dibujo). */
function aparejo(g, w, h, r, { color, junta, filas, columnas, grosor, redondeo, variacion, relieve }) {
  g.fillStyle = junta; g.fillRect(0, 0, w, h);
  const bh = h / filas, bw = w / columnas;
  for (let f = 0; f < filas; f++) {
    const desfase = (f % 2) * bw * 0.5;
    for (let c = -1; c <= columnas; c++) {
      const x = c * bw + desfase, y = f * bh;
      const rc = azar(semillaDe(`${f}/${((c % columnas) + columnas) % columnas}`) + Math.floor(r.semilla0 || 0));
      const col = tono(color, 1 + rc.entre(-variacion, variacion));
      g.fillStyle = col; rectRedondo(g, x + grosor / 2, y + grosor / 2, bw - grosor, bh - grosor, redondeo); g.fill();
      if (relieve) {
        g.fillStyle = rgba(tono(col, 1.18), 0.55); g.fillRect(x + grosor, y + grosor / 2, bw - grosor * 2, Math.max(2, bh * 0.07));
        g.fillStyle = rgba(tono(col, 0.78), 0.45); g.fillRect(x + grosor, y + bh - grosor / 2 - Math.max(2, bh * 0.08), bw - grosor * 2, Math.max(2, bh * 0.08));
      }
      // motas propias del bloque
      for (let k = 0; k < 3; k++) {
        g.fillStyle = rgba(tono(col, rc() < 0.5 ? 0.88 : 1.1), 0.5);
        g.beginPath(); g.ellipse(x + grosor + rc() * (bw - grosor * 2), y + grosor + rc() * (bh - grosor * 2), rc.entre(2, bw * 0.06), rc.entre(1.5, bh * 0.08), 0, 0, 7); g.fill();
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Mosaicos (se repiten)
// ---------------------------------------------------------------------------------------------------------------------
export const tex = {
  /** Sillares de piedra en aparejo. */
  sillares(o = {}) {
    const p = { color: '#b9b4aa', junta: '#4a4658', filas: 4, columnas: 2, metros: 2, semilla: 1, ...o };
    return texturaPropia(clave('sillares', p), p.metros, 512, (g, w, h, r) => {
      r.semilla0 = p.semilla;
      aparejo(g, w, h, r, { ...p, grosor: 7, redondeo: 5, variacion: 0.09, relieve: true });
    }, p.semilla);
  },
  /** Ladrillo. */
  ladrillo(o = {}) {
    const p = { color: '#b9553a', junta: '#5e2a26', filas: 8, columnas: 4, metros: 1.6, semilla: 1, ...o };
    return texturaPropia(clave('ladrillo', p), p.metros, 512, (g, w, h, r) => {
      r.semilla0 = p.semilla;
      aparejo(g, w, h, r, { ...p, grosor: 5, redondeo: 3, variacion: 0.13, relieve: false });
    }, p.semilla);
  },
  /** Tablones de madera con vetas y juntas oscuras. `vertical:false` los tumba. */
  tablones(o = {}) {
    const p = { color: '#b8854f', junta: '#4a2f24', tablas: 5, vertical: true, metros: 1.5, semilla: 1, ...o };
    return texturaPropia(clave('tablones', p), p.metros, 512, (g, w, h, r) => {
      if (!p.vertical) { g.translate(w, 0); g.rotate(Math.PI / 2); }
      const tw = w / p.tablas;
      for (let i = 0; i < p.tablas; i++) {
        const col = varia(p.color, r, 0.1);
        g.fillStyle = col; g.fillRect(i * tw, 0, tw, h);
        g.strokeStyle = rgba(tono(col, 0.72), 0.5); g.lineWidth = 2; g.lineCap = 'round';
        for (let k = 0; k < 5; k++) {
          const x = i * tw + r.entre(tw * 0.12, tw * 0.88), y0 = r() * h, l = r.entre(h * 0.2, h * 0.7);
          for (const dy of [0, -h]) { g.beginPath(); g.moveTo(x, y0 + dy); g.bezierCurveTo(x + r.entre(-5, 5), y0 + dy + l * 0.3, x + r.entre(-5, 5), y0 + dy + l * 0.6, x, y0 + dy + l); g.stroke(); }
        }
        if (r() < 0.45) { const x = i * tw + tw * r.entre(0.3, 0.7), y = r.entre(30, h - 30); g.fillStyle = rgba(tono(col, 0.62), 0.8); g.beginPath(); g.ellipse(x, y, tw * 0.07, tw * 0.11, 0, 0, 7); g.fill(); }
        g.fillStyle = rgba(tono(col, 1.2), 0.35); g.fillRect(i * tw + 3, 0, 3, h);
      }
      g.fillStyle = p.junta; for (let i = 0; i < p.tablas; i++) g.fillRect(i * tw - 2.5, 0, 5, h);
      g.fillRect(w - 2.5, 0, 5, h);
    }, p.semilla);
  },
  /** Madera fina (muebles): veta continua, sin juntas. */
  madera(o = {}) {
    const p = { color: '#a56c3a', metros: 1.2, semilla: 1, ...o };
    return texturaPropia(clave('madera', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        const y = r() * h, amp = r.entre(2, 9), f = r.entre(1, 3);
        g.strokeStyle = rgba(tono(p.color, r() < 0.6 ? 0.78 : 1.15), r.entre(0.25, 0.6)); g.lineWidth = r.entre(1.5, 4);
        for (const dy of [0, -h, h]) { g.beginPath(); for (let x = 0; x <= w; x += 16) { const yy = y + dy + Math.sin((x / w) * Math.PI * 2 * f + i) * amp; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); }
      }
    }, p.semilla);
  },
  /** Tejas en escama. */
  tejas(o = {}) {
    const p = { color: '#c9573a', junta: '#5a2320', filas: 6, columnas: 6, metros: 1.6, semilla: 1, ...o };
    return texturaPropia(clave('tejas', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = tono(p.color, 0.7); g.fillRect(0, 0, w, h);
      const th = h / p.filas, tw = w / p.columnas;
      for (let f = -1; f <= p.filas; f++) for (let c = -1; c <= p.columnas; c++) {
        const x = c * tw + (((f % 2) + 2) % 2) * tw * 0.5, y = f * th;
        const rc = azar(semillaDe(`${((f % p.filas) + p.filas) % p.filas}/${((c % p.columnas) + p.columnas) % p.columnas}`) + p.semilla);
        const col = tono(p.color, 1 + rc.entre(-0.12, 0.1));
        g.fillStyle = col; g.strokeStyle = p.junta; g.lineWidth = 4.5;
        g.beginPath(); g.moveTo(x, y - 2); g.lineTo(x, y + th * 0.75); g.quadraticCurveTo(x + tw / 2, y + th * 1.5, x + tw, y + th * 0.75); g.lineTo(x + tw, y - 2); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = rgba(tono(col, 1.22), 0.5); g.fillRect(x + tw * 0.18, y + th * 0.1, tw * 0.12, th * 0.6);
      }
    }, p.semilla);
  },
  /** Paja (tejados humildes). */
  paja(o = {}) {
    const p = { color: '#d2ac55', metros: 1.5, semilla: 1, ...o };
    return texturaPropia(clave('paja', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      trazos(g, w, h, r, 520, [tono(p.color, 0.7), tono(p.color, 1.2), tono(p.color, 0.85)], 40, 110, Math.PI / 2, 0.14, 3.5, 0.8);
    }, p.semilla);
  },
  /** Enlucido (cal, estuco): liso con manchas y alguna grieta. */
  enlucido(o = {}) {
    const p = { color: '#ead9bc', metros: 3, semilla: 1, ...o };
    return texturaPropia(clave('enlucido', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      manchas(g, w, h, r, 26, p.color, 30, 90, 0.35);
      motas(g, w, h, r, 90, [tono(p.color, 0.84), tono(p.color, 1.1)], 1.5, 4, 0.55);
      trazos(g, w, h, r, 9, [tono(p.color, 0.66)], 14, 46, Math.PI / 2, 1.2, 2.2, 0.55);
    }, p.semilla);
  },
  /** Hierba: briznas claras y oscuras. */
  hierba(o = {}) {
    const p = { color: '#69a53a', metros: 4, semilla: 1, ...o };
    return texturaPropia(clave('hierba', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      manchas(g, w, h, r, 30, p.color, 30, 80, 0.4);
      trazos(g, w, h, r, 520, [tono(p.color, 0.78), tono(p.color, 0.86), mezclaColor(p.color, '#d8f27a', 0.32), mezclaColor(p.color, '#f2f5a0', 0.22)], 10, 26, -Math.PI / 2, 0.45, 3.4, 0.6);
    }, p.semilla);
  },
  /** Tierra batida, arena o nieve (cambia el color): manchas, piedrecillas y rodadas suaves. */
  tierra(o = {}) {
    const p = { color: '#c9a068', metros: 3, piedras: 40, semilla: 1, ...o };
    return texturaPropia(clave('tierra', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      manchas(g, w, h, r, 34, p.color, 26, 80, 0.4);
      trazos(g, w, h, r, 60, [tono(p.color, 0.8), tono(p.color, 1.14)], 14, 50, 0, 0.3, 3, 0.45);
      for (let i = 0; i < p.piedras; i++) {
        const x = r() * w, y = r() * h, s = r.entre(3, 9), col = tono(p.color, r.entre(0.6, 0.85));
        envuelto(w, h, x, y, 12, (X, Y) => { g.fillStyle = col; g.beginPath(); g.ellipse(X, Y, s, s * 0.7, r() * 3, 0, 7); g.fill(); g.fillStyle = rgba(tono(p.color, 1.25), 0.7); g.beginPath(); g.ellipse(X - s * 0.2, Y - s * 0.25, s * 0.45, s * 0.25, 0, 0, 7); g.fill(); });
      }
    }, p.semilla);
  },
  /** Adoquín: piedras redondeadas con junta oscura. */
  adoquin(o = {}) {
    const p = { color: '#9c9aa8', junta: '#48465a', n: 6, metros: 2, semilla: 1, ...o };
    return texturaPropia(clave('adoquin', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.junta; g.fillRect(0, 0, w, h);
      const s = w / p.n;
      for (let f = -1; f <= p.n; f++) for (let c = -1; c <= p.n; c++) {
        const rc = azar(semillaDe(`${((f % p.n) + p.n) % p.n}/${((c % p.n) + p.n) % p.n}`) + p.semilla);
        const x = c * s + (((f % 2) + 2) % 2) * s * 0.5 + rc.entre(-3, 3), y = f * s + rc.entre(-3, 3);
        const col = tono(p.color, 1 + rc.entre(-0.14, 0.12)), m = rc.entre(4, 7);
        g.fillStyle = col; rectRedondo(g, x + m, y + m, s - m * 2, s - m * 2, s * 0.24); g.fill();
        g.fillStyle = rgba(tono(col, 1.2), 0.5); rectRedondo(g, x + m + 4, y + m + 3, s * 0.4, s * 0.13, 4); g.fill();
      }
    }, p.semilla);
  },
  /** Baldosas en damero. */
  baldosa(o = {}) {
    const p = { color: '#e9e2cf', color2: '#3f4c6b', junta: '#2f2c3d', n: 4, metros: 2, semilla: 1, ...o };
    return texturaPropia(clave('baldosa', p), p.metros, 512, (g, w, h, r) => {
      const s = w / p.n;
      for (let f = 0; f < p.n; f++) for (let c = 0; c < p.n; c++) {
        g.fillStyle = varia((f + c) % 2 ? p.color2 : p.color, r, 0.04); g.fillRect(c * s, f * s, s, s);
        g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(c * s, f * s); g.lineTo(c * s + s * 0.6, f * s); g.lineTo(c * s, f * s + s * 0.6); g.fill();
      }
      g.strokeStyle = p.junta; g.lineWidth = 4;
      for (let i = 0; i <= p.n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
    }, p.semilla);
  },
  /** Chapa metálica con remaches. */
  chapa(o = {}) {
    const p = { color: '#8e9aa8', junta: '#3b4252', paneles: 2, metros: 2, semilla: 1, ...o };
    return texturaPropia(clave('chapa', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      trazos(g, w, h, r, 160, [tono(p.color, 1.14), tono(p.color, 0.88)], 60, 200, Math.PI / 2, 0.02, 2.5, 0.35);
      const s = w / p.paneles; g.strokeStyle = p.junta; g.lineWidth = 5;
      for (let i = 0; i <= p.paneles; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
      for (let f = 0; f < p.paneles; f++) for (let c = 0; c < p.paneles; c++) for (const [ux, uy] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9], [0.5, 0.1], [0.5, 0.9]]) {
        const x = (c + ux) * s, y = (f + uy) * s;
        g.fillStyle = tono(p.color, 0.62); g.beginPath(); g.arc(x, y + 1.5, 6, 0, 7); g.fill();
        g.fillStyle = tono(p.color, 1.25); g.beginPath(); g.arc(x, y - 1, 5, 0, 7); g.fill();
      }
    }, p.semilla);
  },
  /** Hormigón o asfalto (cambia el color). */
  hormigon(o = {}) {
    const p = { color: '#a8a9b0', metros: 3, semilla: 1, ...o };
    return texturaPropia(clave('hormigon', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      manchas(g, w, h, r, 30, p.color, 30, 100, 0.3);
      motas(g, w, h, r, 260, [tono(p.color, 0.8), tono(p.color, 1.14)], 1, 3.2, 0.6);
      trazos(g, w, h, r, 6, [tono(p.color, 0.6)], 30, 90, 0.6, 1.4, 2, 0.6);
    }, p.semilla);
  },
  /** Papel pintado de rayas con un motivo pequeño. */
  papel(o = {}) {
    const p = { color: '#7fae8a', color2: '#6c9c79', rayas: 8, metros: 1.6, semilla: 1, ...o };
    return texturaPropia(clave('papel', p), p.metros, 512, (g, w, h, r) => {
      const s = w / p.rayas;
      for (let i = 0; i < p.rayas; i++) { g.fillStyle = i % 2 ? p.color2 : p.color; g.fillRect(i * s, 0, s, h); }
      g.fillStyle = rgba(tono(p.color, 1.25), 0.5);
      for (let i = 0; i < p.rayas; i += 2) for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(i * s + s / 2, (k + 0.5) * h / 4, s * 0.12, 0, 7); g.fill(); }
    }, p.semilla);
  },
  /** Mármol con vetas. */
  marmol(o = {}) {
    const p = { color: '#ece7e0', veta: '#a3a0b4', metros: 3, semilla: 1, ...o };
    return texturaPropia(clave('marmol', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      manchas(g, w, h, r, 18, p.color, 40, 110, 0.35);
      g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        let x = r() * w, y = r() * h, a = r() * 6.28; g.strokeStyle = rgba(p.veta, r.entre(0.3, 0.7)); g.lineWidth = r.entre(1.2, 3.5);
        const pts = [[x, y]]; for (let k = 0; k < 9; k++) { a += r.entre(-0.7, 0.7); x += Math.cos(a) * 36; y += Math.sin(a) * 36; pts.push([x, y]); }
        for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) { g.beginPath(); pts.forEach(([X, Y], k) => (k ? g.lineTo(X + dx, Y + dy) : g.moveTo(X + dx, Y + dy))); g.stroke(); }
      }
    }, p.semilla);
  },
  /** Agua de dibujos: ondas claras sobre azul. */
  agua(o = {}) {
    const p = { color: '#2f8fd8', metros: 6, semilla: 1, ...o };
    return texturaPropia(clave('agua', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      manchas(g, w, h, r, 20, p.color, 40, 120, 0.3);
      g.lineCap = 'round';
      for (let i = 0; i < 46; i++) {
        const x = r() * w, y = r() * h, l = r.entre(26, 80);
        g.strokeStyle = rgba(r() < 0.6 ? mezclaColor(p.color, '#ffffff', 0.6) : tono(p.color, 0.72), 0.75); g.lineWidth = r.entre(3, 5.5);
        envuelto(w, h, x, y, 90, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + l / 2, Y - 9, X + l, Y); g.stroke(); });
      }
    }, p.semilla);
  },
  /** Roca: facetas. */
  roca(o = {}) {
    const p = { color: '#8d8a96', metros: 2.5, semilla: 1, ...o };
    return texturaPropia(clave('roca', p), p.metros, 512, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) {
        const x = r() * w, y = r() * h, s = r.entre(24, 70), n = r.entero(3, 5), a0 = r() * 6.28, col = rgba(tono(p.color, r.entre(0.78, 1.2)), 0.7);
        envuelto(w, h, x, y, 80, (X, Y) => { g.fillStyle = col; g.beginPath(); for (let k = 0; k < n; k++) { const a = a0 + (k / n) * 6.28; g.lineTo(X + Math.cos(a) * s, Y + Math.sin(a) * s * 0.7); } g.fill(); });
      }
      trazos(g, w, h, r, 16, [tono(p.color, 0.55)], 20, 60, 0.8, 1.5, 2.4, 0.6);
    }, p.semilla);
  },
  /** Tela con trama (toldos, cortinas, tapices). `rayas` > 0 la hace de rayas con color2. */
  tela(o = {}) {
    const p = { color: '#c0392b', color2: '#f3ead7', rayas: 0, metros: 1.5, semilla: 1, ...o };
    return texturaPropia(clave('tela', p), p.metros, 256, (g, w, h, r) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      if (p.rayas) { const s = w / (p.rayas * 2); g.fillStyle = p.color2; for (let i = 0; i < p.rayas; i++) g.fillRect((i * 2 + 1) * s, 0, s, h); }
      g.strokeStyle = 'rgba(0,0,0,0.07)'; g.lineWidth = 1;
      for (let i = 0; i < w; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
    }, p.semilla);
  },

  // -------------------------------------------------------------------------------------------------------------------
  // Imágenes (no se repiten: metros = null)
  // -------------------------------------------------------------------------------------------------------------------
  /** Alfombra con cenefa y rombos. */
  alfombra(o = {}) {
    const p = { color: '#a52a3c', borde: '#e3b33d', motivo: '#7b1a2c', semilla: 1, ...o };
    return texturaPropia(clave('alfombra', p), null, [384, 640], (g, w, h) => {
      g.fillStyle = p.borde; g.fillRect(0, 0, w, h);
      g.fillStyle = p.motivo; g.fillRect(14, 14, w - 28, h - 28);
      g.fillStyle = p.color; g.fillRect(30, 30, w - 60, h - 60);
      g.strokeStyle = p.borde; g.lineWidth = 5; g.strokeRect(46, 46, w - 92, h - 92);
      g.fillStyle = p.motivo;
      for (let i = 0; i < 4; i++) { const cy = 110 + i * ((h - 220) / 3); g.beginPath(); g.moveTo(w / 2, cy - 54); g.lineTo(w / 2 + 70, cy); g.lineTo(w / 2, cy + 54); g.lineTo(w / 2 - 70, cy); g.closePath(); g.fill(); }
      g.fillStyle = p.borde;
      for (let i = 0; i < 4; i++) { const cy = 110 + i * ((h - 220) / 3); g.beginPath(); g.moveTo(w / 2, cy - 22); g.lineTo(w / 2 + 28, cy); g.lineTo(w / 2, cy + 22); g.lineTo(w / 2 - 28, cy); g.closePath(); g.fill(); }
    });
  },
  /**
   * Pantalla encendida (para caras que emiten). tipo: 'codigo' | 'grafica' | 'tabla' | 'terminal' | 'escritorio' |
   * 'texto' | 'barras' | 'alerta' | 'camara'. `texto` se usa en 'texto', 'alerta' y como título.
   */
  pantalla(o = {}) {
    const p = { tipo: 'codigo', fondo: '#0f1b3d', acento: '#5cf2c2', color2: '#ffd166', texto: '', sube: true, semilla: 1, ...o };
    return texturaPropia(clave('pantalla', p), null, [512, 320], (g, w, h, r) => {
      g.fillStyle = p.fondo; g.fillRect(0, 0, w, h);
      const lineas = (x0, y0, n, anchoMax, alto, paso, colores) => { for (let i = 0; i < n; i++) { let x = x0 + (r() < 0.4 ? 24 : 0) + (r() < 0.2 ? 24 : 0); while (x < x0 + anchoMax * r.entre(0.35, 1)) { const l = r.entre(18, 70); g.fillStyle = r.elige(colores); g.fillRect(x, y0 + i * paso, l, alto); x += l + 9; } } };
      if (p.tipo === 'codigo' || p.tipo === 'terminal') {
        g.fillStyle = tono(p.fondo, 1.7); g.fillRect(0, 0, w, 30);
        for (let i = 0; i < 3; i++) { g.fillStyle = ['#ff5f57', '#febc2e', '#28c840'][i]; g.beginPath(); g.arc(18 + i * 20, 15, 6, 0, 7); g.fill(); }
        lineas(22, 48, 13, w - 60, 9, 20, p.tipo === 'terminal' ? [p.acento] : [p.acento, p.color2, '#ff7eb6', '#9ecbff', '#e6e6f0']);
      } else if (p.tipo === 'grafica' || p.tipo === 'barras') {
        g.strokeStyle = rgba('#ffffff', 0.16); g.lineWidth = 2;
        for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(20, (i * h) / 5); g.lineTo(w - 20, (i * h) / 5); g.stroke(); }
        const n = 12, pts = []; let v = p.sube ? 0.22 : 0.78;
        for (let i = 0; i < n; i++) { v = limita(v + (p.sube ? 0.055 : -0.055) + r.entre(-0.09, 0.09), 0.08, 0.92); pts.push([30 + (i * (w - 60)) / (n - 1), h - 26 - v * (h - 70)]); }
        const col = p.sube ? p.acento : '#ff5d6c';
        if (p.tipo === 'barras') { pts.forEach(([x, y], i) => { g.fillStyle = i % 2 ? col : tono(col, 0.75); g.fillRect(x - 12, y, 24, h - 26 - y); }); }
        else {
          g.fillStyle = rgba(col, 0.22); g.beginPath(); g.moveTo(pts[0][0], h - 26); pts.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(pts[n - 1][0], h - 26); g.fill();
          g.strokeStyle = col; g.lineWidth = 8; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
          const [ex, ey] = pts[n - 1]; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex, ey, 9, 0, 7); g.fill();
        }
        if (p.texto) { g.fillStyle = '#ffffff'; g.font = `900 34px ${FUENTE}, sans-serif`; g.textBaseline = 'top'; g.fillText(p.texto, 26, 14); }
      } else if (p.tipo === 'tabla') {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? rgba('#ffffff', 0.05) : rgba('#ffffff', 0.1); g.fillRect(14, 16 + i * 37, w - 28, 31);
          g.fillStyle = '#e6e6f0'; g.fillRect(26, 27 + i * 37, r.entre(60, 130), 10);
          const sube = r() < 0.55; g.fillStyle = sube ? p.acento : '#ff5d6c'; g.fillRect(w - 150, 27 + i * 37, r.entre(40, 80), 10);
          g.beginPath(); const x = w - 44, y = 32 + i * 37; if (sube) { g.moveTo(x - 9, y + 7); g.lineTo(x + 9, y + 7); g.lineTo(x, y - 8); } else { g.moveTo(x - 9, y - 7); g.lineTo(x + 9, y - 7); g.lineTo(x, y + 8); } g.fill();
        }
      } else if (p.tipo === 'escritorio') {
        const grad = g.createLinearGradient(0, 0, w, h); grad.addColorStop(0, '#3b6fe0'); grad.addColorStop(1, '#8a4fd6'); g.fillStyle = grad; g.fillRect(0, 0, w, h);
        g.fillStyle = rgba('#ffffff', 0.92); rectRedondo(g, 70, 46, 300, 190, 10); g.fill(); g.fillStyle = '#d7dcea'; g.fillRect(70, 46, 300, 26);
        lineas(88, 90, 6, 250, 9, 21, ['#8c96b5', '#b8bfd6']);
        g.fillStyle = rgba('#000000', 0.35); g.fillRect(0, h - 30, w, 30);
        for (let i = 0; i < 6; i++) { g.fillStyle = ['#ff5f57', '#febc2e', '#28c840', '#5ac8fa', '#ffffff', '#ff9f0a'][i]; rectRedondo(g, 150 + i * 36, h - 25, 22, 20, 5); g.fill(); }
      } else if (p.tipo === 'camara') {
        g.fillStyle = '#1e2a24'; g.fillRect(0, 0, w, h); g.strokeStyle = rgba(p.acento, 0.5); g.lineWidth = 2;
        for (let i = 0; i < h; i += 8) { g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
        g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(36, 34, 11, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.font = `900 30px ${FUENTE}, sans-serif`; g.textBaseline = 'middle'; g.fillText('REC', 56, 36);
      } else {
        const alerta = p.tipo === 'alerta';
        if (alerta) { g.fillStyle = '#b3121f'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd166'; g.beginPath(); g.moveTo(w / 2, 34); g.lineTo(w / 2 + 62, 140); g.lineTo(w / 2 - 62, 140); g.closePath(); g.fill(); g.fillStyle = '#b3121f'; g.fillRect(w / 2 - 6, 70, 12, 40); g.beginPath(); g.arc(w / 2, 124, 7, 0, 7); g.fill(); }
        g.fillStyle = alerta ? '#ffffff' : p.acento; g.textAlign = 'center'; g.textBaseline = 'middle';
        let tam = alerta ? 56 : 84; g.font = `900 ${tam}px ${FUENTE}, sans-serif`;
        while (g.measureText(p.texto || ' ').width > w - 40 && tam > 16) { tam -= 4; g.font = `900 ${tam}px ${FUENTE}, sans-serif`; }
        g.fillText(p.texto || '', w / 2, alerta ? 220 : h / 2);
      }
      // brillo de cristal
      g.fillStyle = rgba('#ffffff', 0.06); g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.55, 0); g.lineTo(w * 0.2, h); g.lineTo(0, h); g.fill();
    }, p.semilla);
  },
  /**
   * Cartel con texto (para caras que no reciben luz). `texto` puede llevar saltos de línea. `forma`: 'recto' | 'redondo'.
   * El lienzo mide `ancho × alto` px: dale la misma proporción que la cara donde va.
   */
  cartel(o = {}) {
    const p = { texto: 'CARTEL', color: '#fff6dc', fondo: '#a9372b', borde: '#2a1a2e', ancho: 512, alto: 192, forma: 'recto', marco: 10, ...o };
    return texturaPropia(clave('cartel', p), null, [p.ancho, p.alto], (g, w, h) => {
      g.fillStyle = p.borde; g.fillRect(0, 0, w, h);
      g.fillStyle = p.fondo; rectRedondo(g, p.marco, p.marco, w - p.marco * 2, h - p.marco * 2, p.forma === 'redondo' ? h * 0.3 : 6); g.fill();
      g.fillStyle = rgba('#ffffff', 0.12); g.fillRect(p.marco, p.marco, w - p.marco * 2, (h - p.marco * 2) * 0.42);
      const lineas = String(p.texto).split('\n');
      let tam = Math.floor(((h - p.marco * 4) / lineas.length) * 0.82);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const mide = () => { g.font = `900 ${tam}px ${FUENTE}, sans-serif`; return Math.max(...lineas.map((l) => g.measureText(l).width)); };
      while (mide() > w - p.marco * 5 && tam > 10) tam -= 2;
      lineas.forEach((l, i) => { const y = h / 2 + (i - (lineas.length - 1) / 2) * tam * 1.08 + tam * 0.04; g.fillStyle = rgba('#000000', 0.3); g.fillText(l, w / 2 + 2, y + 3); g.fillStyle = p.color; g.fillText(l, w / 2, y); });
    });
  },
  /** Estandarte / bandera colgante. emblema: 'leon' | 'cruz' | 'estrella' | 'rombo' | 'corona' | 'moneda' | 'torre' | 'sol' | null. */
  estandarte(o = {}) {
    const p = { color: '#2456c8', color2: '#f2c230', emblema: 'rombo', pico: true, ...o };
    return texturaPropia(clave('estandarte', p), null, [256, 512], (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h - (p.pico ? 70 : 0)); if (p.pico) g.lineTo(w / 2, h); g.lineTo(0, h - (p.pico ? 70 : 0)); g.closePath();
      g.fillStyle = p.color; g.fill(); g.save(); g.clip();
      g.strokeStyle = p.color2; g.lineWidth = 16; g.stroke(); g.lineWidth = 6; g.strokeStyle = tono(p.color, 0.7); g.strokeRect(22, 22, w - 44, h - 44 - (p.pico ? 60 : 0));
      const cx = w / 2, cy = h * 0.4, s = 62; g.fillStyle = p.color2; g.strokeStyle = tono(p.color2, 0.6); g.lineWidth = 5;
      const poli = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * s, cy + y * s) : g.moveTo(cx + x * s, cy + y * s))); g.closePath(); g.fill(); g.stroke(); };
      if (p.emblema === 'rombo') { poli([[0, -1.1], [0.8, 0], [0, 1.1], [-0.8, 0]]); }
      else if (p.emblema === 'cruz') { poli([[-0.3, -1.1], [0.3, -1.1], [0.3, -0.3], [1, -0.3], [1, 0.3], [0.3, 0.3], [0.3, 1.3], [-0.3, 1.3], [-0.3, 0.3], [-1, 0.3], [-1, -0.3], [-0.3, -0.3]]); }
      else if (p.emblema === 'estrella' || p.emblema === 'sol') { const n = p.emblema === 'sol' ? 12 : 5, pts = []; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 6.283 - 1.5708, rr = i % 2 ? (p.emblema === 'sol' ? 0.72 : 0.45) : 1.1; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); } poli(pts); }
      else if (p.emblema === 'corona') { poli([[-1, 0.6], [-1, -0.6], [-0.5, 0], [0, -0.9], [0.5, 0], [1, -0.6], [1, 0.6]]); }
      else if (p.emblema === 'moneda') { g.beginPath(); g.arc(cx, cy, s, 0, 7); g.fill(); g.stroke(); g.fillStyle = tono(p.color2, 0.6); g.font = `900 ${s * 1.3}px ${FUENTE}, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', cx, cy + 4); }
      else if (p.emblema === 'torre') { poli([[-0.8, 1.1], [-0.8, -0.9], [-0.45, -0.9], [-0.45, -0.5], [-0.15, -0.5], [-0.15, -0.9], [0.15, -0.9], [0.15, -0.5], [0.45, -0.5], [0.45, -0.9], [0.8, -0.9], [0.8, 1.1]]); }
      else if (p.emblema === 'leon') { const pts = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, rr = i % 2 ? 0.82 : 1.12; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); } poli(pts); g.fillStyle = tono(p.color2, 1.15); g.beginPath(); g.arc(cx, cy, s * 0.62, 0, 7); g.fill(); g.stroke(); g.fillStyle = tono(p.color2, 0.45); g.beginPath(); g.arc(cx - s * 0.24, cy - s * 0.12, s * 0.08, 0, 7); g.arc(cx + s * 0.24, cy - s * 0.12, s * 0.08, 0, 7); g.fill(); g.beginPath(); g.moveTo(cx - s * 0.14, cy + s * 0.12); g.lineTo(cx + s * 0.14, cy + s * 0.12); g.lineTo(cx, cy + s * 0.3); g.fill(); }
      // galones
      g.strokeStyle = p.color2; g.lineWidth = 12; g.lineJoin = 'miter';
      g.beginPath(); g.moveTo(cx - 60, h * 0.66); g.lineTo(cx, h * 0.72); g.lineTo(cx + 60, h * 0.66); g.stroke();
      g.restore();
    });
  },
  /** Cuadro para colgar. tipo: 'paisaje' | 'retrato' | 'abstracto' | 'mapa'. */
  cuadro(o = {}) {
    const p = { tipo: 'paisaje', semilla: 1, ...o };
    return texturaPropia(clave('cuadro', p), null, [320, 256], (g, w, h, r) => {
      if (p.tipo === 'paisaje') {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#6aa7ee'); gr.addColorStop(0.6, '#cfe6fb'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(w * 0.72, h * 0.3, 26, 0, 7); g.fill();
        g.fillStyle = '#7d8fc0'; g.beginPath(); g.moveTo(0, h * 0.7); g.lineTo(w * 0.3, h * 0.32); g.lineTo(w * 0.52, h * 0.62); g.lineTo(w * 0.74, h * 0.4); g.lineTo(w, h * 0.7); g.fill();
        g.fillStyle = '#5fae3f'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.72); g.quadraticCurveTo(w / 2, h * 0.56, w, h * 0.74); g.lineTo(w, h); g.fill();
      } else if (p.tipo === 'retrato') {
        g.fillStyle = r.elige(['#3d5a80', '#6d3b47', '#3f6b4f']); g.fillRect(0, 0, w, h);
        g.fillStyle = r.elige(['#c0392b', '#2e86c1', '#8e44ad']); g.beginPath(); g.ellipse(w / 2, h * 1.02, 82, 92, 0, 0, 7); g.fill();
        g.fillStyle = '#ffffff'; g.strokeStyle = '#2a1a2e'; g.lineWidth = 7; g.beginPath(); g.ellipse(w / 2, h * 0.42, 62, 58, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#1c1420'; g.beginPath(); g.ellipse(w / 2 - 20, h * 0.42, 6, 8, 0, 0, 7); g.ellipse(w / 2 + 20, h * 0.42, 6, 8, 0, 0, 7); g.fill();
      } else if (p.tipo === 'mapa') {
        g.fillStyle = '#e9d9ae'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fc07a';
        for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(r.entre(40, w - 40), r.entre(40, h - 40), r.entre(26, 70), r.entre(18, 46), r() * 3, 0, 7); g.fill(); }
        g.strokeStyle = '#b3472f'; g.lineWidth = 4; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(30, h - 40); g.quadraticCurveTo(w / 2, 20, w - 40, h / 2); g.stroke(); g.setLineDash([]);
      } else {
        g.fillStyle = '#f3ead7'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 9; i++) { g.fillStyle = r.elige(['#e63946', '#f4a261', '#2a9d8f', '#264653', '#e9c46a', '#7b2cbf']); if (r() < 0.5) { g.beginPath(); g.arc(r() * w, r() * h, r.entre(18, 60), 0, 7); g.fill(); } else g.fillRect(r() * w, r() * h, r.entre(30, 120), r.entre(30, 120)); }
      }
    }, p.semilla);
  },
};

/** Lista de nombres de `tex` (para la documentación y las comprobaciones). */
export const TEXTURAS = Object.keys(tex);
