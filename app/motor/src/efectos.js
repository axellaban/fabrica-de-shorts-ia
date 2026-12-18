// Efectos: tarjetas planas dentro del mundo (miran a la cámara), dibujadas con Canvas2D en un atlas y animadas como
// función pura del tiempo desde su arranque. Un plano los declara así:
//   efectos: [{ tipo: 'exclamacion', sobre: 'rey', t: 'p14' }, { tipo: 'polvo', en: [1, 0, -2], t: 'p20' }]
// Dónde: `sobre: 'actor'` (encima de la cabeza), `junto: 'actor'` (al lado de la cabeza), `actor: 'x', ancla: 'manoDer'`
// (cualquier ancla del personaje) o `en: [x, y, z]` / una marca del plató. Comunes: `t`, `dur` (o `hasta`), `escala`,
// `color`, `n` (cuántas partículas), `semilla`, `dir` (−1 izquierda, 1 derecha), `desplaza: [x, y, z]`.
import * as THREE from './tres.js';
import { CAPA } from './materiales.js';
import { FUENTE } from './pintura.js';
import { ruido1, limita, escalon, CURVAS } from './util.js';

const TINTA = '#2a1a2e';
const CELDA = 256, COLS = 8;

// ---- glifos: cada uno se dibuja en una celda de 256 con el origen en el centro ----
function borde(g, relleno, ancho = 12) { g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = ancho; g.strokeStyle = TINTA; g.stroke(); g.fillStyle = relleno; g.fill(); }
function estrella(g, n, r1, r2, giro = -Math.PI / 2) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = giro + (i / (n * 2)) * Math.PI * 2, r = i % 2 ? r2 : r1; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }
function letra(g, txt, color, tam = 190) { g.font = `900 ${tam}px ${FUENTE}, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = TINTA; g.strokeText(txt, 0, 8); g.fillStyle = color; g.fillText(txt, 0, 8); }
const GLIFOS = {
  zeta(g) { letra(g, 'Z', '#ffffff', 180); },
  gota(g) { g.beginPath(); g.moveTo(0, -92); g.bezierCurveTo(70, 0, 62, 86, 0, 86); g.bezierCurveTo(-62, 86, -70, 0, 0, -92); borde(g, '#7fd4ff'); g.beginPath(); g.ellipse(-20, 30, 12, 22, 0.3, 0, 7); g.fillStyle = '#e8f8ff'; g.fill(); },
  exclamacion(g) { letra(g, '!', '#ff4b4b', 220); },
  interrogacion(g) { letra(g, '?', '#ffd23f', 210); },
  estrella(g) { estrella(g, 5, 96, 44); borde(g, '#ffd23f'); },
  chispa(g) { estrella(g, 4, 100, 22); g.fillStyle = '#fff2b0'; g.fill(); },
  humo(g) { g.beginPath(); for (const [x, y, r] of [[-38, 14, 52], [30, 22, 56], [0, -30, 58], [44, -22, 40], [-46, -26, 38]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.fillStyle = '#eceaf2'; g.fill(); g.beginPath(); g.arc(8, 26, 40, 0, 7); g.fillStyle = '#cfcbe0'; g.fill(); },
  llama(g) { g.beginPath(); g.moveTo(0, -108); g.bezierCurveTo(62, -30, 84, 30, 44, 78); g.bezierCurveTo(20, 104, -24, 104, -46, 78); g.bezierCurveTo(-84, 34, -40, -8, -34, -52); g.bezierCurveTo(-14, -30, -6, -60, 0, -108); g.fillStyle = '#ff8a1f'; g.fill(); g.beginPath(); g.moveTo(2, -36); g.bezierCurveTo(34, 10, 40, 44, 20, 70); g.bezierCurveTo(4, 88, -22, 84, -28, 60); g.bezierCurveTo(-34, 32, -8, 14, 2, -36); g.fillStyle = '#ffe07a'; g.fill(); },
  polvo(g) { g.beginPath(); for (const [x, y, r] of [[-40, 20, 46], [26, 26, 50], [0, -18, 50], [48, -10, 34]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.fillStyle = '#e9d8b8'; g.fill(); },
  salpica(g) { g.beginPath(); g.moveTo(0, -84); g.bezierCurveTo(56, 0, 50, 70, 0, 70); g.bezierCurveTo(-50, 70, -56, 0, 0, -84); g.fillStyle = '#9fe0ff'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#3f8fd0'; g.stroke(); },
  nota(g) { g.beginPath(); g.ellipse(-34, 62, 40, 30, -0.4, 0, 7); borde(g, TINTA, 4); g.beginPath(); g.moveTo(0, 56); g.lineTo(0, -92); g.lineTo(64, -66); g.lineTo(64, -30); g.lineTo(18, -48); g.lineWidth = 20; g.strokeStyle = TINTA; g.lineJoin = 'round'; g.stroke(); },
  linea(g) { g.beginPath(); g.moveTo(-116, 0); g.quadraticCurveTo(0, -12, 116, 0); g.quadraticCurveTo(0, 12, -116, 0); g.fillStyle = '#ffffff'; g.fill(); },
  moneda(g) { g.beginPath(); g.arc(0, 0, 96, 0, 7); borde(g, '#ffc928'); g.beginPath(); g.arc(0, 0, 70, 0, 7); g.lineWidth = 8; g.strokeStyle = '#d99a10'; g.stroke(); g.font = `900 110px ${FUENTE}, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#b97e08'; g.fillText('$', 0, 8); },
  billete(g) { g.beginPath(); g.rect(-110, -60, 220, 120); borde(g, '#6ccb7d'); g.beginPath(); g.rect(-88, -40, 176, 80); g.lineWidth = 7; g.strokeStyle = '#2f8f4a'; g.stroke(); g.beginPath(); g.arc(0, 0, 28, 0, 7); g.fillStyle = '#2f8f4a'; g.fill(); },
  // un boleto de lotería: crema con franja naranja y cuatro bolitas (para el efecto `boletos`)
  boleto(g) { g.beginPath(); g.rect(-112, -58, 224, 116); borde(g, '#fff1c9'); g.fillStyle = '#f08a1c'; g.fillRect(-106, -52, 212, 34); const cs = ['#e23b3b', '#2e86de', '#2fae4f', '#f2b705']; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-66 + i * 44, 16, 15, 0, 7); g.fillStyle = cs[i]; g.fill(); } },
  destello(g) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 120); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,246,200,0.9)'); gr.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = gr; g.fillRect(-128, -128, 256, 256); estrella(g, 8, 124, 26); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill(); },
  explosion(g) { estrella(g, 11, 118, 74); borde(g, '#ff7a1a', 10); estrella(g, 11, 86, 50, -1.3); g.fillStyle = '#ffd23f'; g.fill(); estrella(g, 9, 50, 26, -1.1); g.fillStyle = '#fff6d0'; g.fill(); },
  anillo(g) { g.beginPath(); g.arc(0, 0, 104, 0, 7); g.lineWidth = 18; g.strokeStyle = '#ffffff'; g.stroke(); },
  corazon(g) { g.beginPath(); g.moveTo(0, 86); g.bezierCurveTo(-120, 0, -86, -96, 0, -40); g.bezierCurveTo(86, -96, 120, 0, 0, 86); borde(g, '#ff4d6d'); },
  enfado(g) { g.lineCap = 'round'; g.lineJoin = 'round'; for (const [w, c] of [[40, TINTA], [20, '#ff3b3b']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); for (const s of [1, -1]) for (const q of [1, -1]) { g.moveTo(s * 26, q * 92); g.quadraticCurveTo(s * 26, q * 26, s * 92, q * 26); } g.stroke(); } },
  bombilla(g) { g.beginPath(); g.arc(0, -22, 74, Math.PI * 0.82, Math.PI * 0.18); g.lineTo(34, 60); g.lineTo(-34, 60); g.closePath(); borde(g, '#ffe14d'); g.beginPath(); g.rect(-30, 62, 60, 40); borde(g, '#9aa3b5', 10); },
  brillo(g) { estrella(g, 4, 110, 16); g.fillStyle = '#ffffff'; g.fill(); g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill(); },
};
const NOMBRES = Object.keys(GLIFOS);
const IDX = Object.fromEntries(NOMBRES.map((n, i) => [n, i]));

let _atlas = null;
function atlas() {
  if (_atlas) return _atlas;
  const c = document.createElement('canvas'); c.width = CELDA * COLS; c.height = CELDA * Math.ceil(NOMBRES.length / COLS);
  const g = c.getContext('2d');
  NOMBRES.forEach((n, i) => { g.save(); g.beginPath(); g.rect((i % COLS) * CELDA, Math.floor(i / COLS) * CELDA, CELDA, CELDA); g.clip(); g.translate((i % COLS) * CELDA + CELDA / 2, Math.floor(i / COLS) * CELDA + CELDA / 2); g.scale(0.94, 0.94); GLIFOS[n](g); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  _atlas = { t, filas: Math.ceil(NOMBRES.length / COLS) };
  return _atlas;
}

// ---- los efectos: (e, s, pon) con s = segundos desde que arranca; pon(glifo, x, y, z, tam, giro, alfa, brillo, color) ----
const R = (i, k) => ruido1(i * 13 + 7, k);
const DEF = {
  zetas: { dur: 2.4, f(e, s, pon) { for (let i = 0; i < 3; i++) { const k = ((s / 1.5 + i / 3) % 1); pon('zeta', 0.12 + k * 0.5 * (e.dir || 1), 0.1 + k * 0.75, 0, (0.14 + k * 0.2), Math.sin(k * 6 + i) * 0.15, Math.min(k * 5, 1) * (1 - escalon(0.75, 1, k))); } } },
  sudor: { dur: 1.2, f(e, s, pon) { for (let i = 0; i < 3; i++) { const k = ((s / 0.55 + i / 3) % 1), d = (i % 2 ? 1 : -1); pon('gota', d * (0.28 + k * 0.3), 0.02 + k * 0.22 - k * k * 0.3, 0, 0.14 * (1 - k * 0.4), -d * (0.5 + k), 1 - escalon(0.6, 1, k)); } } },
  exclamacion: { dur: 0.9, f(e, s, pon) { const k = s / this.dur; const a = CURVAS.rebote(limita(s / 0.16)) * (1 - escalon(0.82, 1, k)); pon('exclamacion', 0, 0.26, 0, 0.5 * a, Math.sin(s * 30) * 0.05 * (1 - k), 1); } },
  interrogacion: { dur: 1.1, f(e, s, pon) { const k = s / this.dur; const a = CURVAS.rebote(limita(s / 0.16)) * (1 - escalon(0.82, 1, k)); pon('interrogacion', 0, 0.26, 0, 0.48 * a, Math.sin(s * 5) * 0.14, 1); } },
  estrellas: { dur: 1.6, f(e, s, pon) { const n = e.n || 4; for (let i = 0; i < n; i++) { const a = s * 5 + (i / n) * 6.283; pon('estrella', Math.cos(a) * 0.36, 0.14 + Math.sin(a) * 0.07, Math.sin(a) * 0.2, 0.17, a, limita(s * 6) * (1 - escalon(this.dur - 0.25, this.dur, s))); } } },
  chispas: { dur: 0.5, f(e, s, pon) { const n = e.n || 10, k = s / this.dur; for (let i = 0; i < n; i++) { const a = R(i, e.semilla) * 6.283, v = 1.2 + R(i, 3) * 1.6; pon('chispa', Math.cos(a) * v * s, Math.sin(a) * v * s - 1.6 * s * s + 0.05, 0, 0.16 * (1 - k), a, 1 - k * k, 3.2, e.color); } } },
  humo: { dur: 2.5, f(e, s, pon) { const n = e.n || 7; for (let i = 0; i < n; i++) { const vida = 1.4, nac = (i / n) * vida, k = (((s - nac) / vida) % 1 + 1) % 1; if (s < nac || s - (k * vida) > this.dur - vida * 0.2) continue; pon('humo', (R(i, 1) - 0.5) * 0.3 + Math.sin(k * 3 + i) * 0.12, k * 1.5, (R(i, 2) - 0.5) * 0.2, 0.3 + k * 0.6, R(i, 4) * 6, Math.min(k * 6, 1) * (1 - k) * 0.85, 1, e.color); } } },
  fuego: { dur: 3, f(e, s, pon) { const n = e.n || 5; for (let i = 0; i < n; i++) { const k = ((s * (1.6 + R(i, 1)) + R(i, 2)) % 1); pon('llama', (R(i, 3) - 0.5) * 0.36, 0.2 + k * 0.42, (R(i, 5) - 0.5) * 0.1, (0.62 - k * 0.3) * (0.8 + R(i, 4) * 0.4), (R(i, 6) - 0.5) * 0.3, Math.min(k * 8, 1) * (1 - k * k), 2.6); } } },
  polvo: { dur: 0.7, f(e, s, pon) { const n = e.n || 6, k = s / this.dur; for (let i = 0; i < n; i++) { const d = (i / (n - 1) - 0.5) * 2; pon('polvo', d * (0.25 + CURVAS.sale(k) * 0.7), 0.08 + CURVAS.sale(k) * 0.22 * (1 - Math.abs(d) * 0.5), 0, 0.22 + k * 0.3, R(i, 1) * 6, (1 - k) * 0.9, 1, e.color); } } },
  salpicadura: { dur: 0.7, f(e, s, pon) { const n = e.n || 9, k = s / this.dur; for (let i = 0; i < n; i++) { const a = Math.PI * (0.15 + 0.7 * (i / (n - 1))), v = 2.2 + R(i, 2) * 1.4; const vx = Math.cos(a) * v, vy = Math.sin(a) * v; pon('salpica', vx * s, vy * s - 4.5 * s * s + 0.05, 0, 0.13 * (1 - k * 0.5), Math.atan2(-vx, vy - 9 * s), 1 - escalon(0.7, 1, k), 1, e.color); } } },
  notas: { dur: 2.5, f(e, s, pon) { const n = e.n || 4; for (let i = 0; i < n; i++) { const vida = 1.6, k = ((s / vida + i / n) % 1); pon('nota', 0.3 * (e.dir || 1) + Math.sin(k * 6 + i * 2) * 0.16 + k * 0.3 * (e.dir || 1), 0.1 + k * 0.9, 0, 0.2, Math.sin(k * 5 + i) * 0.3, Math.min(k * 5, 1) * (1 - escalon(0.7, 1, k))); } } },
  velocidad: { dur: 0.8, f(e, s, pon) { const n = e.n || 9, d = e.dir || 1; for (let i = 0; i < n; i++) { const k = ((s * 3.2 + R(i, 1)) % 1); pon('linea', -d * (0.4 + k * 1.6) + d * 0.3, (R(i, 2) - 0.3) * 1.5, -0.1, 0.5 + R(i, 3) * 0.5, 0, Math.sin(k * Math.PI) * 0.9 * (1 - escalon(this.dur - 0.2, this.dur, s))); } } },
  monedas: { dur: 1.3, f(e, s, pon) { const n = e.n || 12, k = s / this.dur; for (let i = 0; i < n; i++) { const a = Math.PI * (0.25 + 0.5 * R(i, e.semilla)), v = 2.6 + R(i, 2) * 2.2, vx = Math.cos(a) * v * (0.7 + R(i, 3)), vy = Math.sin(a) * v; const y = Math.max(vy * s - 4.9 * s * s, -0.05); pon('moneda', vx * s, y + 0.1, (R(i, 4) - 0.5) * 0.5, 0.2 * Math.abs(Math.cos(s * 9 + i)) * 0.6 + 0.08, s * 3 + i, 1 - escalon(0.85, 1, k), 1.25); } } },
  billetes: { dur: 2.4, f(e, s, pon) { const n = e.n || 10, k = s / this.dur; for (let i = 0; i < n; i++) { const x0 = (R(i, e.semilla) - 0.5) * 1.8, v = 0.5 + R(i, 2) * 0.5; pon('billete', x0 + Math.sin(s * 3 + i * 2) * 0.3, 1.3 - v * s * 1.1 + Math.cos(s * 6 + i) * 0.05, (R(i, 4) - 0.5) * 0.6, 0.3, Math.sin(s * 3 + i * 2) * 0.7, Math.min(s * 6, 1) * (1 - escalon(0.8, 1, k))); } } },
  // como `billetes`, pero llueven boletos de lotería
  boletos: { dur: 2.4, f(e, s, pon) { const n = e.n || 10, k = s / this.dur; for (let i = 0; i < n; i++) { const x0 = (R(i, e.semilla) - 0.5) * 1.8, v = 0.5 + R(i, 2) * 0.5; pon('boleto', x0 + Math.sin(s * 3 + i * 2) * 0.3, 1.3 - v * s * 1.1 + Math.cos(s * 6 + i) * 0.05, (R(i, 4) - 0.5) * 0.6, 0.3, Math.sin(s * 3 + i * 2) * 0.7, Math.min(s * 6, 1) * (1 - escalon(0.8, 1, k))); } } },
  destello: { dur: 0.34, f(e, s, pon) { const k = s / this.dur; pon('destello', 0, 0, 0.05, (0.5 + CURVAS.sale(k) * 1.4), s * 2, 1 - k * k, 3.5, e.color); } },
  explosion: { dur: 1.1, f(e, s, pon) { const k = s / this.dur; if (s < 0.2) pon('destello', 0, 0.3, 0.1, 1 + s * 9, 0, 1 - s / 0.2, 4); if (s < 0.55) { const q = s / 0.55; pon('explosion', 0, 0.3, 0.05, 0.5 + CURVAS.sale(q) * 1.6, s * 0.6, 1 - q * q * q, 2.4); } for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + 0.4, d = CURVAS.sale(k) * 1.2; pon('humo', Math.cos(a) * d, 0.35 + Math.sin(a) * d * 0.7 + k * 0.4, -0.05, 0.4 + k * 0.6, i, limita((s - 0.08) * 8) * (1 - k) * 0.9, 1, '#6d6578'); } for (let i = 0; i < 10; i++) { const a = R(i, 9) * 6.283, v = 2.5 + R(i, 8) * 2; pon('chispa', Math.cos(a) * v * s, 0.3 + Math.sin(a) * v * s - 2 * s * s, 0, 0.16 * (1 - k), a, 1 - k, 3); } } },
  onda: { dur: 0.5, f(e, s, pon) { const k = s / this.dur; pon('anillo', 0, 0, 0, 0.3 + CURVAS.sale(k) * 2.2, 0, (1 - k) * 0.9, 1.5, e.color); } },
  corazones: { dur: 2, f(e, s, pon) { const n = e.n || 3; for (let i = 0; i < n; i++) { const k = ((s / 1.3 + i / n) % 1); pon('corazon', Math.sin(k * 5 + i * 2) * 0.15 + (i - 1) * 0.16, 0.12 + k * 0.7, 0, 0.12 + k * 0.14, Math.sin(k * 4 + i) * 0.2, Math.min(k * 5, 1) * (1 - escalon(0.7, 1, k))); } } },
  enfado: { dur: 1.2, f(e, s, pon) { const k = s / this.dur; pon('enfado', 0.3 * (e.dir || 1), 0.05, 0.02, 0.22 * (1 + 0.18 * Math.sin(s * 22)) * CURVAS.rebote(limita(s / 0.14)) * (1 - escalon(0.85, 1, k)), 0.3, 1); } },
  bombilla: { dur: 1.1, f(e, s, pon) { const k = s / this.dur, a = CURVAS.rebote(limita(s / 0.18)) * (1 - escalon(0.85, 1, k)); pon('bombilla', 0, 0.3, 0, 0.44 * a, 0, 1, 1.5); pon('destello', 0, 0.36, -0.02, 0.9 * a, s, 0.5, 1.6); } },
  brillos: { dur: 2, f(e, s, pon) { const n = e.n || 5; for (let i = 0; i < n; i++) { const k = ((s * 1.3 + R(i, 1)) % 1); pon('brillo', (R(i, 2) - 0.5) * 1.1, (R(i, 3) - 0.3) * 0.9, 0.1, 0.26 * Math.sin(k * Math.PI), k * 1.5, Math.sin(k * Math.PI), 2.6, e.color); } } },
};
/** Nombres de los efectos disponibles. */
export const EFECTOS = Object.keys(DEF);

const MAX = 320;
const _v = new THREE.Vector3(), _der = new THREE.Vector3(), _del = new THREE.Vector3(), _col = new THREE.Color();

export class Efectos {
  constructor() {
    const A = atlas();
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);     // xyz + giro
    this.aDat = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);     // tamaño, celda, alfa, brillo
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    for (const a of [this.aPos, this.aDat, this.aCol]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', this.aPos); geo.setAttribute('iDat', this.aDat); geo.setAttribute('iCol', this.aCol);
    geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { mapa: { value: A.t }, uCols: { value: COLS }, uFilas: { value: A.filas } },
      vertexShader: /* glsl */ `
        attribute vec4 iPos; attribute vec4 iDat; attribute vec3 iCol;
        uniform float uCols; uniform float uFilas;
        varying vec2 vUv; varying vec4 vCol;
        void main() {
          float c = cos( iPos.w ), s = sin( iPos.w );
          vec2 p = vec2( position.x * c - position.y * s, position.x * s + position.y * c ) * iDat.x;
          vec4 mv = viewMatrix * vec4( iPos.xyz, 1.0 );
          mv.xy += p;
          gl_Position = projectionMatrix * mv;
          float col = mod( iDat.y, uCols ), fil = floor( iDat.y / uCols );
          vUv = vec2( ( col + uv.x ) / uCols, 1.0 - ( fil + 1.0 - uv.y ) / uFilas );
          vCol = vec4( iCol * iDat.w, iDat.z );
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D mapa; varying vec2 vUv; varying vec4 vCol;
        void main() { vec4 t = texture2D( mapa, vUv ); if ( t.a < 0.02 ) discard; gl_FragColor = vec4( t.rgb * vCol.rgb, t.a * vCol.a ); }`,
    });
    this.malla = new THREE.Mesh(geo, this.mat);
    this.malla.frustumCulled = false; this.malla.layers.set(CAPA.SIN_TINTA); this.malla.renderOrder = 20;
    this.grupo = new THREE.Group(); this.grupo.add(this.malla);
    this.lista = [];
  }

  /**
   * Coloca los efectos activos en t. `ancla(actor, nombre, v)` devuelve la posición de un ancla de un actor (o null).
   */
  actualizar(efectos, t, camara, ancla) {
    const L = this.lista; L.length = 0;
    _der.set(1, 0, 0).applyQuaternion(camara.quaternion); _del.set(0, 0, 1).applyQuaternion(camara.quaternion);
    for (const e of efectos) {
      const d = DEF[e.tipo];
      if (!d) throw new Error(`efecto desconocido: «${e.tipo}». Los que hay: ${EFECTOS.join(', ')}`);
      const s = t - e.t, dur = e.dur ?? d.dur;
      if (s < 0 || s >= dur) continue;
      let o = null;
      const actor = e.sobre || e.junto || e.actor;
      if (actor) { o = ancla(actor, e.sobre ? 'tope' : e.junto ? 'cabeza' : (e.ancla || 'cabeza'), _v); if (!o) continue; if (e.junto) o.addScaledVector(_der, 0.36 * (e.dir || 1)); }
      else if (Array.isArray(e.en)) o = _v.set(e.en[0], e.en[1], e.en[2]);
      else continue;
      const ox = o.x + (e.desplaza ? e.desplaza[0] : 0), oy = o.y + (e.desplaza ? e.desplaza[1] : 0), oz = o.z + (e.desplaza ? e.desplaza[2] : 0);
      const esc = e.escala ?? 1, propio = { ...e, dur };
      const efecto = { ...d, dur };
      efecto.f(propio, s, (g, x, y, z, tam, giro, alfa, brillo = 1, color) => {
        if (alfa <= 0.003 || tam <= 0 || L.length >= MAX) return;
        L.push({ g: IDX[g], x: ox + (_der.x * x + _del.x * z) * esc, y: oy + y * esc, z: oz + (_der.z * x + _del.z * z) * esc, tam: tam * esc, giro, alfa: Math.min(alfa, 1), brillo, color });
      });
    }
    // de atrás adelante
    for (const p of L) p.d = (p.x - camara.position.x) * _del.x + (p.y - camara.position.y) * _del.y + (p.z - camara.position.z) * _del.z;
    L.sort((a, b) => a.d - b.d);
    const P = this.aPos.array, D = this.aDat.array, C = this.aCol.array;
    L.forEach((p, i) => {
      P[i * 4] = p.x; P[i * 4 + 1] = p.y; P[i * 4 + 2] = p.z; P[i * 4 + 3] = p.giro;
      D[i * 4] = p.tam; D[i * 4 + 1] = p.g; D[i * 4 + 2] = p.alfa; D[i * 4 + 3] = p.brillo;
      if (p.color) { _col.set(p.color); C[i * 3] = _col.r; C[i * 3 + 1] = _col.g; C[i * 3 + 2] = _col.b; } else { C[i * 3] = 1; C[i * 3 + 1] = 1; C[i * 3 + 2] = 1; }
    });
    this.malla.geometry.instanceCount = L.length;
    this.malla.visible = L.length > 0;
    this.aPos.needsUpdate = true; this.aDat.needsUpdate = true; this.aCol.needsUpdate = true;
  }
}
