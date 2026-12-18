// Kit · mundo actual y tecnológico: oficina, casa, ciudad y cacharros con pantalla.
//
// Convenios de este fichero: metros reales; la pieza apoyada en y = 0 y centrada en x/z; «mira a +Z» = su cara buena
// (la pantalla, los cajones, por donde se sienta uno) da a la cámara. Lo que va en una pared tiene su cara de atrás
// en z = 0. Coches y furgonetas van a lo largo de X con el morro hacia +X (se ven de perfil desde la cámara).
// Las luces puntuales vienen apagadas por defecto en lo pequeño (`luz: true` las enciende: un plató admite 10).
import { Pieza } from '../src/ayudas.js';
import { tex, texturaPropia } from '../src/pintura.js';
import { registrar, hacer } from '../src/registro.js';
import { tono, mezclaColor, azar, ruido1 } from '../src/util.js';

const M = 'actual';
const OSCURO = '#2c2e3a', METAL = '#8d96a6', GOMA = '#23232c', CRISTAL = '#a9dcff', BLANCO = '#f3f1ea';

// ---------------------------------------------------------------------------------------------------------------------
// Texturas propias
// ---------------------------------------------------------------------------------------------------------------------
/** Fachada: un mosaico = un vano (ancho) × un piso (alto), con su ventana. */
function texFachada({ color, ventana, vano, piso, estilo }) {
  return texturaPropia('fachada:' + JSON.stringify({ color, ventana, vano, piso, estilo }), [vano, piso], [256, 320], (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    if (estilo === 'cristal') {
      // muro cortina: paños de vidrio con montantes claros y una banda opaca entre pisos
      g.fillStyle = ventana; g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(255,255,255,0.28)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,40,0.18)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(w * 0.15, h * 0.75); g.lineTo(w * 0.45, h * 0.2); g.lineTo(w * 0.6, h * 0.2); g.lineTo(w * 0.3, h * 0.75); g.fill();
      g.fillStyle = color; g.fillRect(0, h * 0.84, w, h * 0.16);
      g.fillStyle = tono(color, 0.72); g.fillRect(0, h * 0.84, w, 5);
      g.fillStyle = tono(color, 1.25); g.fillRect(0, 0, 7, h); g.fillRect(w - 7, 0, 7, h);
    } else {
      g.fillStyle = tono(color, 0.9); g.fillRect(0, h - 10, w, 10);                 // línea de forjado
      const x = w * 0.2, y = h * 0.2, ww = w * 0.6, hh = h * 0.52;
      g.fillStyle = tono(color, 0.62); g.fillRect(x - 7, y - 7, ww + 14, hh + 14);    // marco
      g.fillStyle = ventana; g.fillRect(x, y, ww, hh);
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.moveTo(x, y + hh * 0.7); g.lineTo(x + ww * 0.55, y); g.lineTo(x + ww * 0.8, y); g.lineTo(x, y + hh); g.fill();
      g.fillStyle = tono(color, 0.62); g.fillRect(x + ww / 2 - 3, y, 6, hh);
      g.fillStyle = tono(color, 1.12); g.fillRect(x - 12, y + hh + 7, ww + 24, 10);   // alféizar
    }
  });
}
/** Pizarra blanca con garabatos de reunión (o un texto). */
function texPizarra({ texto, semilla }) {
  return texturaPropia('pizarra:' + JSON.stringify({ texto, semilla }), null, [512, 320], (g, w, h, r) => {
    g.fillStyle = '#fbfbf6'; g.fillRect(0, 0, w, h);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (texto) {
      const lineas = String(texto).split('\n'); let tam = Math.floor((h * 0.7) / lineas.length);
      g.fillStyle = '#23324f'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const mide = () => { g.font = `900 ${tam}px Nunito, sans-serif`; return Math.max(...lineas.map((l) => g.measureText(l).width)); };
      while (mide() > w - 50 && tam > 12) tam -= 3;
      lineas.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lineas.length - 1) / 2) * tam * 1.1));
    } else {
      // gráfica que sube, cajas con flechas y renglones
      g.strokeStyle = '#23324f'; g.lineWidth = 5; g.beginPath(); g.moveTo(40, 40); g.lineTo(40, 190); g.lineTo(250, 190); g.stroke();
      g.strokeStyle = '#e23b3b'; g.lineWidth = 7; g.beginPath(); let y = 170; g.moveTo(52, y);
      for (let i = 1; i <= 6; i++) { y -= r.entre(4, 34); g.lineTo(52 + i * 30, y); } g.stroke();
      g.strokeStyle = '#2468d8'; g.lineWidth = 5;
      for (const [x, yy] of [[300, 46], [400, 120], [300, 196]]) g.strokeRect(x, yy, 86, 46);
      g.beginPath(); g.moveTo(386, 70); g.lineTo(440, 118); g.moveTo(400, 166); g.lineTo(386, 208); g.stroke();
      g.strokeStyle = '#23324f'; g.lineWidth = 5;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(50, 226 + i * 28); g.lineTo(50 + r.entre(110, 230), 226 + i * 28); g.stroke(); }
      g.fillStyle = '#2aa84a'; g.beginPath(); g.arc(452, 262, 22, 0, 7); g.fill();
    }
  }, semilla);
}
/** Cara de una señal de tráfico (fondo transparente). */
function texSenal({ tipo, texto }) {
  return texturaPropia('senal:' + JSON.stringify({ tipo, texto }), null, [256, 256], (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, R = 118;
    const poli = (n, giro, rr) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = giro + (i / n) * 6.2832; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); };
    const letras = (t, tam, color, dy = 0) => { g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = tam; g.font = `900 ${s}px Nunito, sans-serif`; while (g.measureText(t).width > w * 0.7 && s > 10) { s -= 3; g.font = `900 ${s}px Nunito, sans-serif`; } g.fillText(t, cx, cy + dy + s * 0.04); };
    if (tipo === 'stop') { poli(8, Math.PI / 8, R); g.fillStyle = '#ffffff'; g.fill(); poli(8, Math.PI / 8, R - 12); g.fillStyle = '#d8232a'; g.fill(); letras(texto || 'STOP', 78, '#ffffff'); }
    else if (tipo === 'prohibido') { g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = '#d8232a'; g.fill(); g.fillStyle = '#ffffff'; g.fillRect(cx - 78, cy - 22, 156, 44); }
    else if (tipo === 'ceda') { poli(3, Math.PI / 2, R + 6); g.fillStyle = '#d8232a'; g.fill(); poli(3, Math.PI / 2, R - 42); g.fillStyle = '#ffffff'; g.fill(); }
    else if (tipo === 'aviso') { poli(3, -Math.PI / 2, R + 6); g.fillStyle = '#d8232a'; g.fill(); poli(3, -Math.PI / 2, R - 34); g.fillStyle = '#ffd23a'; g.fill(); letras(texto || '!', 110, '#23232c', 26); }
    else if (tipo === 'limite') { g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = '#d8232a'; g.fill(); g.beginPath(); g.arc(cx, cy, R - 24, 0, 7); g.fillStyle = '#ffffff'; g.fill(); letras(texto || '50', 110, '#23232c'); }
    else { g.fillStyle = '#ffffff'; g.fillRect(8, 48, w - 16, h - 96); g.fillStyle = '#1f5fd0'; g.fillRect(18, 58, w - 36, h - 116); letras(texto || 'CENTRO', 70, '#ffffff'); }
  });
}
/** Asfalto con raya (carretera) y paso de cebra. */
function texAsfalto(color) {
  return tex.hormigon({ color, metros: 4 });
}

// ayudas locales
const led = (p, en, color, fuerza = 3.2, tam = 0.03) => p.caja({ tam: [tam, tam, 0.012], en, emite: color, fuerza, funde: true, sombra: false });
function ruedaEn(p, nombre, en, radio, ancho, llanta = '#c9ced8') {
  const r = p.parte(nombre, { en });
  r.cilindro({ radio, alto: ancho, centro: true, gira: [90, 0, 0], lados: 18, color: GOMA });
  r.cilindro({ radio: radio * 0.58, alto: ancho + 0.03, centro: true, gira: [90, 0, 0], lados: 12, color: llanta });
  r.caja({ tam: [radio * 0.95, radio * 0.16, ancho + 0.045], centro: true, color: tono(llanta, 0.7), funde: true });
  r.caja({ tam: [radio * 0.16, radio * 0.95, ancho + 0.045], centro: true, color: tono(llanta, 0.7), funde: true });
  return r;
}

// ---------------------------------------------------------------------------------------------------------------------
// Oficina y casa
// ---------------------------------------------------------------------------------------------------------------------
registrar('escritorio', { mundo: M, desc: 'Mesa de trabajo de 1,5 × 0,75 m y 0,75 de alto, con cajonera a la derecha. Los cajones y la silla dan a +Z.', op: { ancho: 1.5, fondo: 0.75, alto: 0.75, color: '#c79a66', patas: '#3a3d4a', cajones: true } }, (o) => {
  const p = new Pieza('escritorio');
  const { ancho: w, fondo: d, alto: h } = o;
  p.caja({ tam: [w, 0.055, d], en: [0, h - 0.055, 0], textura: tex.madera({ color: o.color }) });
  p.caja({ tam: [0.05, h - 0.055, d - 0.12], en: [-w / 2 + 0.07, 0, 0], color: o.patas });
  p.caja({ tam: [w - 0.2, 0.34, 0.03], en: [0, h - 0.42, -d / 2 + 0.09], color: tono(o.color, 0.82) });
  if (o.cajones) {
    const cw = 0.42, ch = h - 0.13;
    p.caja({ tam: [cw, ch, d - 0.1], en: [w / 2 - cw / 2 - 0.04, 0.07, 0], color: tono(o.color, 0.9) });
    for (let i = 0; i < 3; i++) {
      const y = 0.1 + i * (ch - 0.04) / 3;
      p.caja({ tam: [cw - 0.05, (ch - 0.04) / 3 - 0.03, 0.025], en: [w / 2 - cw / 2 - 0.04, y, d / 2 - 0.05], color: tono(o.color, 1.06) });
      p.caja({ tam: [0.14, 0.022, 0.03], en: [w / 2 - cw / 2 - 0.04, y + (ch - 0.04) / 6 - 0.03, d / 2 - 0.028], color: o.patas });
    }
    for (const dx of [-cw / 2 + 0.03, cw / 2 - 0.03]) p.caja({ tam: [0.05, 0.07, d - 0.2], en: [w / 2 - cw / 2 - 0.04 + dx, 0, 0], color: o.patas, funde: true });
  } else p.caja({ tam: [0.05, h - 0.055, d - 0.12], en: [w / 2 - 0.07, 0, 0], color: o.patas });
  return p.fin();
});

registrar('ordenador', { mundo: M, desc: 'Ordenador de sobremesa para poner SOBRE una mesa (y = tablero): monitor de 62 cm con pantalla que emite, teclado, ratón y torre a la derecha. La pantalla mira a +Z.', op: { pantalla: 'codigo', texto: '', acento: '#5cf2c2', fondo: '#0f1b3d', sube: true, ancho: 0.62, color: '#2e3140', torre: true, teclado: true, luz: false, colorLuz: '#8fc2ff', fuerza: 1.5, semilla: 1 } }, (o) => {
  const p = new Pieza('ordenador');
  const w = o.ancho, h = w * 0.6;
  p.cilindro({ radio: 0.11, alto: 0.018, lados: 14, color: o.color });
  p.caja({ tam: [0.05, 0.16, 0.035], en: [0, 0.018, -0.02], color: tono(o.color, 1.3) });
  p.caja({ tam: [w, h, 0.035], en: [0, 0.14, 0], color: o.color });
  p.pantalla({ tam: [w - 0.045, h - 0.05], en: [0, 0.14 + h / 2 + 0.004, 0.019], tipo: o.pantalla, texto: o.texto, acento: o.acento, fondo: o.fondo, sube: o.sube, semilla: o.semilla });
  if (o.teclado) {
    p.caja({ tam: [0.42, 0.022, 0.14], en: [-0.04, 0, 0.26], gira: [4, 0, 0], color: '#d9dce4' });
    for (let f = 0; f < 3; f++) p.caja({ tam: [0.38, 0.008, 0.03], en: [-0.04, 0.024, 0.22 + f * 0.04], gira: [4, 0, 0], color: '#f6f6f8', funde: true });
    p.esfera({ radio: 0.035, achata: 0.55, lados: 10, en: [0.27, 0.014, 0.27], escala: [0.8, 1, 1.3], color: '#f0f0f4' });
  }
  if (o.torre) {
    const x = w / 2 + 0.2;
    p.caja({ tam: [0.19, 0.42, 0.4], en: [x, 0, -0.02], color: o.color });
    p.caja({ tam: [0.15, 0.3, 0.012], en: [x, 0.09, 0.181], color: tono(o.color, 1.35) });
    led(p, [x + 0.05, 0.36, 0.19], '#49ffa1');
    p.cilindro({ radio: 0.018, alto: 0.012, centro: true, gira: [90, 0, 0], lados: 10, en: [x - 0.04, 0.366, 0.186], emite: '#7fd1ff', fuerza: 2.6, sombra: false });
  }
  if (o.luz) p.luz({ en: [0, 0.4, 0.55], color: o.colorLuz, fuerza: o.fuerza, alcance: 4.5 });
  return p.fin();
});

registrar('portatil', { mundo: M, desc: 'Portátil abierto de 36 cm con pantalla que emite, mirando a +Z. `partes.tapa` gira para cerrarlo (rotation.x = π/2 cerrado).', op: { pantalla: 'codigo', texto: '', acento: '#5cf2c2', fondo: '#0f1b3d', sube: true, color: '#c5cad4', abierto: 108, luz: false, colorLuz: '#8fc2ff', fuerza: 1.2, semilla: 2 } }, (o) => {
  const p = new Pieza('portatil');
  p.caja({ tam: [0.36, 0.018, 0.25], color: o.color });
  p.caja({ tam: [0.31, 0.004, 0.12], en: [0, 0.018, -0.035], color: '#3a3d49', funde: true });
  p.caja({ tam: [0.1, 0.003, 0.06], en: [0, 0.018, 0.075], color: tono(o.color, 0.86), funde: true });
  const tapa = p.parte('tapa', { en: [0, 0.018, -0.123], gira: [-(o.abierto - 90), 0, 0] });
  tapa.caja({ tam: [0.36, 0.24, 0.012], en: [0, 0, -0.006], color: o.color });
  tapa.pantalla({ tam: [0.33, 0.205], en: [0, 0.122, 0.001], tipo: o.pantalla, texto: o.texto, acento: o.acento, fondo: o.fondo, sube: o.sube, semilla: o.semilla });
  if (o.luz) p.luz({ en: [0, 0.25, 0.35], color: o.colorLuz, fuerza: o.fuerza, alcance: 3.5 });
  return p.fin();
});

registrar('rack', { mundo: M, desc: 'Armario de servidores de 0,6 × 0,8 m y 2 m de alto: bandejas con pilotos que emiten y parpadean. El frente mira a +Z.', op: { alto: 2.0, ancho: 0.6, fondo: 0.8, unidades: 9, color: '#2b2f3c', colorLuz: '#3dffb0', color2: '#4db8ff', luz: false, fuerza: 1.3, semilla: 1 } }, (o) => {
  const p = new Pieza('rack');
  const { alto: h, ancho: w, fondo: d } = o, r = azar(o.semilla), zf = d / 2;
  p.caja({ tam: [w, h, d], color: o.color });
  p.caja({ tam: [w + 0.04, 0.05, d + 0.04], en: [0, h, 0], color: tono(o.color, 1.25) });
  p.caja({ tam: [w + 0.04, 0.06, d + 0.04], color: tono(o.color, 0.8), funde: true });
  const uh = (h - 0.2) / o.unidades, grupos = [0, 1, 2].map((i) => p.parte('luces' + i, { en: [0, 0, 0] }));
  for (let u = 0; u < o.unidades; u++) {
    const y = 0.12 + u * uh;
    p.caja({ tam: [w - 0.08, uh - 0.035, 0.02], en: [0, y, zf], color: u % 3 === 2 ? '#454b5c' : '#373c4b' });
    for (let k = 0; k < 5; k++) p.caja({ tam: [0.05, uh * 0.3, 0.006], en: [-w / 2 + 0.1 + k * 0.065, y + uh * 0.28, zf + 0.021], color: '#22252f', funde: true });   // rejilla
    led(p, [w / 2 - 0.085, y + uh * 0.42, zf + 0.024], o.colorLuz, 3.4);                                                                                   // fijo
    for (let k = 0; k < 3; k++) { const g = grupos[r.entero(0, 2)]; g.caja({ tam: [0.03, 0.03, 0.012], en: [w / 2 - 0.13 - k * 0.045, y + uh * 0.42, zf + 0.024], emite: r() < 0.25 ? '#ffb347' : o.color2, fuerza: 3.4, funde: true, sombra: false }); }
  }
  for (let i = 0; i < 6; i++) p.caja({ tam: [0.012, 0.03, d * 0.6], en: [w / 2 + 0.001, h * 0.25 + i * 0.07, 0], color: '#1c1e27', funde: true });         // ventilación lateral
  if (o.luz) p.luz({ en: [0, h * 0.55, zf + 0.5], color: o.colorLuz, fuerza: o.fuerza, alcance: 4 });
  const s = o.semilla;
  p.anima((t, g) => { const n = Math.floor(t * 7); for (let i = 0; i < 3; i++) { const l = g.userData.partes['luces' + i]; if (l) l.visible = ruido1(n + i * 31, s + i) > 0.38; } });
  return p.fin();
});

registrar('silla_oficina', { mundo: M, desc: 'Silla de oficina giratoria (asiento a 0,48 m, 1 m de alto). Quien se sienta mira a +Z.', op: { color: '#3a6fd8', base: '#2c2e3a', brazos: true } }, (o) => {
  const p = new Pieza('silla_oficina');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, x = Math.sin(a) * 0.3, z = Math.cos(a) * 0.3;
    p.tubo({ puntos: [[0, 0.1, 0], [x, 0.065, z]], radio: 0.022, lados: 6, curva: false, color: o.base, funde: i > 0, tapas: false });
    p.esfera({ radio: 0.038, lados: 8, en: [x, 0.038, z], color: '#16161c' });
  }
  p.cilindro({ radio: 0.03, alto: 0.33, en: [0, 0.09, 0], lados: 8, color: METAL });
  p.caja({ tam: [0.48, 0.09, 0.46], en: [0, 0.42, 0.02], color: o.color });
  p.caja({ tam: [0.06, 0.34, 0.03], en: [0, 0.46, -0.24], gira: [-8, 0, 0], color: o.base });
  p.caja({ tam: [0.44, 0.5, 0.07], en: [0, 0.62, -0.27], gira: [-8, 0, 0], color: o.color });
  if (o.brazos) for (const s of [-1, 1]) {
    p.caja({ tam: [0.03, 0.2, 0.03], en: [s * 0.25, 0.48, -0.02], color: o.base });
    p.caja({ tam: [0.055, 0.03, 0.28], en: [s * 0.25, 0.67, 0.0], color: o.base, funde: true });
  }
  return p.fin();
});

registrar('sofa', { mundo: M, desc: 'Sofá de 2 m con cojines; el asiento da a +Z.', op: { ancho: 2.0, color: '#d9534f', cojines: 2, patas: '#5b3a29' } }, (o) => {
  const p = new Pieza('sofa');
  const w = o.ancho;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cilindro({ radio: 0.035, alto: 0.1, lados: 8, en: [sx * (w / 2 - 0.1), 0, sz * 0.33], color: o.patas, funde: sx + sz > -2 });
  p.caja({ tam: [w, 0.3, 0.85], en: [0, 0.1, 0], color: tono(o.color, 0.9) });
  p.caja({ tam: [w, 0.62, 0.22], en: [0, 0.4, -0.315], gira: [-6, 0, 0], color: o.color });
  for (const s of [-1, 1]) {
    p.caja({ tam: [0.2, 0.26, 0.85], en: [s * (w / 2 - 0.1), 0.4, 0], color: o.color });
    p.cilindro({ radio: 0.12, alto: 0.85, centro: true, gira: [90, 0, 0], lados: 12, en: [s * (w / 2 - 0.1), 0.66, 0], color: tono(o.color, 1.06), funde: true });
  }
  const cw = (w - 0.44) / o.cojines;
  for (let i = 0; i < o.cojines; i++) {
    const x = -w / 2 + 0.22 + cw * (i + 0.5);
    p.caja({ tam: [cw - 0.03, 0.14, 0.6], en: [x, 0.4, 0.1], color: tono(o.color, 1.1) });
    p.caja({ tam: [cw - 0.05, 0.36, 0.13], en: [x, 0.54, -0.12], gira: [-6, 0, 0], color: tono(o.color, 1.1) });
  }
  return p.fin();
});

registrar('estanteria', { mundo: M, desc: 'Estantería de 1 × 2 m y 0,32 de fondo, llena de libros de colores (cambian con `semilla`). El frente mira a +Z.', op: { ancho: 1.0, alto: 2.0, fondo: 0.32, baldas: 4, color: '#b8854f', libros: true, semilla: 1 } }, (o) => {
  const p = new Pieza('estanteria');
  const { ancho: w, alto: h, fondo: d } = o, g = 0.035, r = azar(o.semilla), mad = tex.madera({ color: o.color });
  p.caja({ tam: [w, h, 0.02], en: [0, 0, -d / 2 + 0.01], color: tono(o.color, 0.72) });
  for (const s of [-1, 1]) p.caja({ tam: [g, h, d], en: [s * (w / 2 - g / 2), 0, 0], textura: mad });
  const n = o.baldas + 1, paso = (h - g) / n;
  for (let i = 0; i <= n; i++) p.caja({ tam: [w - g * 2, g, d - 0.02], en: [0, i * paso, 0.01], textura: mad, funde: i > 0 });
  if (o.libros) {
    const colores = ['#e23b3b', '#2e7fd9', '#f2b632', '#2fa866', '#8e44ad', '#f08a3c', '#22a6b3', '#f3efe6', '#d6336c', '#34495e'];
    for (let i = 0; i < n; i++) {
      let x = -w / 2 + g + 0.015; const y = i * paso + g, tope = w / 2 - g - 0.02;
      const hueco = r() < 0.4 ? r.entre(0.12, 0.3) : 0;
      while (x < tope - hueco) {
        const bw = r.entre(0.03, 0.065), bh = Math.min(paso - g - 0.03, r.entre(0.19, 0.3)), bd = r.entre(0.17, 0.23);
        if (x + bw > tope - hueco) break;
        const inclina = r() < 0.08 ? r.entre(6, 12) : 0;
        p.caja({ tam: [bw - 0.004, bh, bd], en: [x + bw / 2, y, d / 2 - bd / 2 - 0.03], gira: [0, 0, -inclina], color: r.elige(colores), funde: r() < 0.5 });
        x += bw + (inclina ? 0.04 : 0);
      }
      if (hueco > 0.2 && r() < 0.6) p.caja({ tam: [0.14, 0.11, 0.16], en: [tope - 0.1, y, 0.02], color: r.elige(['#f3efe6', '#c79a66', '#7fb6e8']) });
    }
  }
  return p.fin();
});

registrar('ventana', { mundo: M, desc: 'Ventana para un hueco de `sala.huecos` (ponla en el centro del muro: x del hueco, y = su base, z = eje del muro): marco, cruz, cristal, alféizar y cortinas opcionales. El interior es +Z.', op: { ancho: 1.4, alto: 1.3, marco: '#f3efe6', grosor: 0.25, cruz: true, cristal: true, cortinas: null, alfeizar: true } }, (o) => {
  const p = new Pieza('ventana');
  const { ancho: w, alto: h } = o, m = 0.07, f = 0.1;
  p.caja({ tam: [w, m, f], color: o.marco });
  p.caja({ tam: [w, m, f], en: [0, h - m, 0], color: o.marco, funde: true });
  for (const s of [-1, 1]) p.caja({ tam: [m, h - m * 2, f], en: [s * (w / 2 - m / 2), m, 0], color: o.marco, funde: true });
  if (o.cruz) { p.caja({ tam: [0.045, h - m * 2, 0.05], en: [0, m, 0], color: o.marco, funde: true }); p.caja({ tam: [w - m * 2, 0.045, 0.05], en: [0, h * 0.55, 0], color: o.marco, funde: true }); }
  if (o.cristal) p.cristal({ tam: [w - m * 2, h - m * 2], en: [0, h / 2, 0], opacidad: 0.22 });
  if (o.alfeizar) p.caja({ tam: [w + 0.16, 0.04, o.grosor / 2 + 0.1], en: [0, -0.04, o.grosor / 4 + 0.05], color: tono(o.marco, 0.92) });
  if (o.cortinas) {
    const z = o.grosor / 2 + 0.16, tela = tex.tela({ color: o.cortinas, metros: 0.6 });
    p.cilindro({ radio: 0.018, alto: w + 0.5, centro: true, gira: [0, 0, 90], lados: 8, en: [0, h + 0.14, z], color: '#5b3a29' });
    for (const s of [-1, 1]) {
      const cw = w * 0.3, x0 = s * (w / 2 + 0.16);
      // tres pliegues: cajas finas escalonadas
      for (let k = 0; k < 3; k++) p.caja({ tam: [cw / 3 + 0.02, h + 0.26, 0.05], en: [x0 - s * (k + 0.5) * (cw / 3), -0.14, z + (k % 2 ? 0.025 : 0)], textura: tela, tinte: k % 2 ? '#dedede' : '#ffffff', funde: k > 0 });
    }
  }
  return p.fin();
});

registrar('cama', { mundo: M, desc: 'Cama de 2 × 1,4 m a lo largo de X: cabecero en −X (izquierda), pies en +X. Colchón a 0,5 m.', op: { ancho: 1.4, largo: 2.0, color: '#4f7fd9', madera: '#a56c3a', almohadas: 1, sabana: '#f6f3ea' } }, (o) => {
  const p = new Pieza('cama');
  const { ancho: w, largo: L } = o, mad = tex.madera({ color: o.madera });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.caja({ tam: [0.08, 0.26, 0.08], en: [sx * (L / 2 - 0.06), 0, sz * (w / 2 - 0.06)], color: tono(o.madera, 0.8), funde: sx + sz > -2 });
  p.caja({ tam: [L, 0.14, w], en: [0, 0.18, 0], textura: mad });
  p.caja({ tam: [0.07, 0.95, w + 0.06], en: [-L / 2 - 0.02, 0, 0], textura: mad });
  p.caja({ tam: [0.06, 0.5, w + 0.04], en: [L / 2 + 0.02, 0, 0], textura: mad });
  p.caja({ tam: [L - 0.06, 0.2, w - 0.06], en: [0, 0.32, 0], color: o.sabana });
  p.caja({ tam: [L * 0.64, 0.085, w + 0.02], en: [L * 0.16, 0.48, 0], color: o.color });
  p.caja({ tam: [0.16, 0.09, w + 0.03], en: [-L * 0.16 + 0.07, 0.482, 0], color: tono(o.color, 1.2), funde: true });
  const n = o.almohadas, aw = (w - 0.2) / n;
  for (let i = 0; i < n; i++) p.esfera({ radio: 0.5, lados: 12, en: [-L / 2 + 0.3, 0.59, -w / 2 + 0.1 + aw * (i + 0.5)], escala: [0.42, 0.16, aw * 0.92], color: '#ffffff' });
  return p.fin();
});

// ---------------------------------------------------------------------------------------------------------------------
// Ciudad
// ---------------------------------------------------------------------------------------------------------------------
function ventanasEncendidas(p, r, { ancho, fondo, pisos, piso, vano, proporcion, y0, color, tamV }) {
  if (!proporcion) return;
  const caras = [[0, fondo / 2, 0, ancho], [90, ancho / 2, 0, fondo], [-90, ancho / 2, 0, fondo]];   // [giro, distancia, _, largo]
  for (const [giro, dist, , largo] of caras) {
    const n = Math.round(largo / vano);
    for (let f = 0; f < pisos; f++) for (let b = 0; b < n; b++) {
      if (r() >= proporcion) continue;
      const u = -largo / 2 + (b + 0.5) * (largo / n), y = y0 + f * piso + piso * tamV[2];
      const en = giro === 0 ? [u, y, dist + 0.03] : giro === 90 ? [dist + 0.03, y, -u] : [-dist - 0.03, y, u];
      p.plano({ tam: [(largo / n) * tamV[0], piso * tamV[1]], en, gira: giro, emite: color, fuerza: r.entre(1.3, 1.9), funde: true, sombra: false, tinta: false });
    }
  }
}

registrar('edificio', { mundo: M, desc: 'Bloque de oficinas o viviendas con ventanas pintadas (14 × 10 m y 6 pisos por defecto) y portal en +Z. `encendidas` = proporción de ventanas con luz (para la noche).', op: { ancho: 14, fondo: 10, pisos: 6, altoPiso: 3.2, color: '#d7c7b0', ventana: '#7db3e6', encendidas: 0, colorLuz: '#ffe08a', azotea: true, portal: true, semilla: 1 } }, (o) => {
  const p = new Pieza('edificio', { tinta: 'edificio' });
  const r = azar(o.semilla), n = Math.max(2, Math.round(o.ancho / 2.8)), vano = o.ancho / n, nf = Math.max(1, Math.round(o.fondo / vano)), fondo = nf * vano;
  const bajo = 3.6, h = bajo + o.pisos * o.altoPiso;
  p.caja({ tam: [o.ancho, bajo, fondo], color: tono(o.color, 0.78) });
  p.caja({ tam: [o.ancho, o.pisos * o.altoPiso, fondo], en: [0, bajo, 0], textura: texFachada({ color: o.color, ventana: o.ventana, vano, piso: o.altoPiso, estilo: 'muro' }) });
  p.caja({ tam: [o.ancho + 0.3, 0.25, fondo + 0.3], en: [0, bajo - 0.12, 0], color: tono(o.color, 1.1) });
  p.caja({ tam: [o.ancho + 0.4, 0.5, fondo + 0.4], en: [0, h, 0], color: tono(o.color, 1.1) });
  if (o.portal) {
    p.caja({ tam: [2.2, 2.7, 0.12], en: [0, 0, fondo / 2 + 0.02], color: '#3d4660' });
    p.caja({ tam: [1.8, 2.4, 0.06], en: [0, 0.05, fondo / 2 + 0.07], color: '#8fc4ee' });
    p.caja({ tam: [0.06, 2.4, 0.08], en: [0, 0.05, fondo / 2 + 0.08], color: '#3d4660', funde: true });
    p.caja({ tam: [3.0, 0.16, 1.1], en: [0, 2.85, fondo / 2 + 0.5], color: '#c0392b' });
    for (const s of [-1, 1]) for (let k = 0; k < Math.floor((n - 1) / 2); k++) p.caja({ tam: [vano * 0.7, 1.9, 0.06], en: [s * (2.4 + vano * 0.45 + k * vano), 0.75, fondo / 2 + 0.02], color: '#8fc4ee' });
  }
  if (o.azotea) {
    p.caja({ tam: [2.4, 1.6, 2.2], en: [o.ancho * 0.22, h + 0.5, -fondo * 0.15], color: tono(o.color, 0.88) });
    p.cilindro({ radio: 0.7, alto: 1.5, lados: 12, en: [-o.ancho * 0.25, h + 0.5, fondo * 0.1], color: '#8d96a6' });
    p.cilindro({ radio: 0.74, radio2: 0.05, alto: 0.5, lados: 12, en: [-o.ancho * 0.25, h + 2.0, fondo * 0.1], color: '#6f7786', funde: true });
  }
  ventanasEncendidas(p, r, { ancho: o.ancho, fondo, pisos: o.pisos, piso: o.altoPiso, vano, proporcion: o.encendidas, y0: bajo, color: o.colorLuz, tamV: [0.58, 0.5, 0.54] });
  return p.fin();
});

registrar('rascacielos', { mundo: M, desc: 'Torre de cristal de 16 × 16 m y 28 pisos (~100 m) con retranqueo arriba y aguja. `encendidas` = proporción de paños con luz.', op: { ancho: 16, fondo: 16, pisos: 28, altoPiso: 3.5, color: '#3f5f9a', cristal: '#6fb8ee', encendidas: 0, colorLuz: '#fff2b8', aguja: true, semilla: 2 } }, (o) => {
  const p = new Pieza('rascacielos', { tinta: 'edificio' });
  const r = azar(o.semilla), n = Math.max(3, Math.round(o.ancho / 2.6)), vano = o.ancho / n, nf = Math.max(1, Math.round(o.fondo / vano)), fondo = nf * vano;
  const t = texFachada({ color: o.color, ventana: o.cristal, vano, piso: o.altoPiso, estilo: 'cristal' });
  const pisos1 = Math.round(o.pisos * 0.78), h1 = 5 + pisos1 * o.altoPiso, pisos2 = o.pisos - pisos1, a2 = (n - 2) * vano, f2 = Math.max(1, nf - 2) * vano;
  p.caja({ tam: [o.ancho + 0.6, 5, fondo + 0.6], color: tono(o.color, 0.8) });
  p.caja({ tam: [o.ancho * 0.5, 3.6, 0.2], en: [0, 0, fondo / 2 + 0.32], color: '#9fd3f5' });
  p.caja({ tam: [o.ancho, pisos1 * o.altoPiso, fondo], en: [0, 5, 0], textura: t });
  p.caja({ tam: [o.ancho + 0.3, 0.6, fondo + 0.3], en: [0, h1, 0], color: tono(o.color, 1.2) });
  p.caja({ tam: [a2, pisos2 * o.altoPiso, f2], en: [0, h1 + 0.6, 0], textura: t });
  const h2 = h1 + 0.6 + pisos2 * o.altoPiso;
  p.caja({ tam: [a2 + 0.3, 0.6, f2 + 0.3], en: [0, h2, 0], color: tono(o.color, 1.2) });
  if (o.aguja) { p.cilindro({ radio: 0.9, radio2: 0.5, alto: 3, lados: 8, en: [0, h2 + 0.6, 0], color: METAL }); p.cilindro({ radio: 0.16, radio2: 0.03, alto: 14, lados: 6, en: [0, h2 + 3.6, 0], color: '#c9ced8' }); p.esfera({ radio: 0.28, lados: 8, en: [0, h2 + 17.6, 0], emite: '#ff4040', fuerza: 3, sombra: false }); }
  ventanasEncendidas(p, r, { ancho: o.ancho, fondo, pisos: pisos1, piso: o.altoPiso, vano, proporcion: o.encendidas, y0: 5, color: o.colorLuz, tamV: [0.86, 0.8, 0.44] });
  return p.fin();
});

registrar('farola', { mundo: M, desc: 'Farola de calle de 4,2 m con brazo hacia +X; la cabeza emite y da un charco de luz cálida.', op: { alto: 4.2, color: '#2f3340', luz: true, colorLuz: '#ffd9a0', fuerza: 2.6, alcance: 12, brazo: 1.1 } }, (o) => {
  const p = new Pieza('farola');
  const h = o.alto, b = o.brazo;
  p.cilindro({ radio: 0.14, radio2: 0.09, alto: 0.5, lados: 10, color: o.color });
  p.cilindro({ radio: 0.055, radio2: 0.045, alto: h - 0.5, lados: 8, en: [0, 0.5, 0], color: o.color, funde: true });
  p.tubo({ puntos: [[0, h - 0.05, 0], [b * 0.25, h + 0.28, 0], [b * 0.7, h + 0.32, 0], [b, h + 0.2, 0]], radio: 0.04, lados: 6, color: o.color, funde: true });
  p.caja({ tam: [0.5, 0.1, 0.24], en: [b + 0.12, h + 0.12, 0], color: o.color });
  p.caja({ tam: [0.4, 0.05, 0.18], en: [b + 0.12, h + 0.07, 0], emite: o.colorLuz, fuerza: 3.4, sombra: false });
  if (o.luz) p.luz({ en: [b + 0.12, h - 0.4, 0], color: o.colorLuz, fuerza: o.fuerza, alcance: o.alcance });
  return p.fin();
});

function carroceria(p, o, perfil, cabina, ventanas, ancho) {
  p.extrusion({ forma: perfil, fondo: ancho, color: o.color });
  p.extrusion({ forma: cabina, agujeros: ventanas, fondo: ancho - 0.04, color: o.color });
  // el cristal: la misma cabina, un poco más estrecha, vista por los huecos
  const cx = cabina.reduce((s, q) => s + q[0], 0) / cabina.length, cy = cabina.reduce((s, q) => s + q[1], 0) / cabina.length;
  p.extrusion({ forma: cabina.map(([x, y]) => [cx + (x - cx) * 0.97, cy + (y - cy) * 0.94]), fondo: ancho - 0.1, color: o.cristal, funde: true });
  // lunas: un paño fino sobre cada cara inclinada (cabina = [atrás abajo, delante abajo, delante arriba, atrás arriba])
  const luna = (A, B) => {
    const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy);
    if (Math.abs(dx) < 0.05) return;                                   // cara vertical (la trasera de una furgoneta): sin luna
    let nx = dy / l, ny = -dx / l; if ((A[0] + B[0]) / 2 < cx) { nx = -nx; ny = -ny; } if (ny < 0) { nx = -nx; ny = -ny; }
    const a = [A[0] + dx * 0.09, A[1] + dy * 0.09], b = [A[0] + dx * 0.91, A[1] + dy * 0.91];
    p.extrusion({ forma: [[a[0] - nx * 0.01, a[1] - ny * 0.01], [a[0] + nx * 0.018, a[1] + ny * 0.018], [b[0] + nx * 0.018, b[1] + ny * 0.018], [b[0] - nx * 0.01, b[1] - ny * 0.01]], fondo: ancho - 0.3, color: o.cristal });
  };
  luna(cabina[1], cabina[2]); luna(cabina[0], cabina[3]);
}

registrar('coche', { mundo: M, desc: "Turismo de 4 × 1,7 m a lo largo de X, morro hacia +X. Ruedas en `partes` (rueda_di, rueda_dd, rueda_ti, rueda_td: giran con rotation.z). `faros: true` los enciende; `techo`: 'taxi' | 'sirena' (policía: `partes.sirena_a/b` alternan solas).", op: { color: '#e23b3b', cristal: '#a9dcff', faros: false, luz: false, techo: null } }, (o) => {
  const p = new Pieza('coche');
  const W = 1.7, R = 0.34, arco = (cx) => { const a = []; for (let i = 0; i <= 8; i++) { const t = Math.PI - (i / 8) * Math.PI; a.push([cx + Math.cos(t) * (R + 0.09), 0.3 + Math.sin(t) * (R + 0.09)]); } return a; };
  const perfil = [[-2.0, 0.46], [-1.96, 0.3], ...arco(-1.25), ...arco(1.25), [1.97, 0.3], [2.0, 0.5], [2.0, 0.74], [1.9, 0.86], [0.8, 0.95], [-1.6, 0.95], [-1.95, 0.9], [-2.0, 0.8]];
  const cabina = [[-1.6, 0.93], [0.82, 0.93], [0.22, 1.45], [-1.25, 1.45]];
  const ventanas = [[[-1.42, 1.0], [-0.42, 1.0], [-0.42, 1.38], [-1.17, 1.38]], [[-0.32, 1.0], [0.62, 1.0], [0.2, 1.38], [-0.32, 1.38]]];
  carroceria(p, o, perfil, cabina, ventanas, W);
  p.caja({ tam: [0.08, 0.16, W + 0.06], en: [1.97, 0.32, 0], color: '#3a3d4a' });
  p.caja({ tam: [0.08, 0.16, W + 0.06], en: [-1.97, 0.34, 0], color: '#3a3d4a' });
  for (const s of [-1, 1]) {
    p.caja({ tam: [0.05, 0.11, 0.34], en: [2.0, 0.6, s * 0.56], ...(o.faros ? { emite: '#fff4c8', fuerza: 3.2 } : { color: '#fff6d8' }), sombra: false });
    p.caja({ tam: [0.05, 0.1, 0.3], en: [-2.0, 0.66, s * 0.58], emite: '#ff3030', fuerza: o.faros ? 2.4 : 1.1, sombra: false });
    p.caja({ tam: [0.14, 0.03, 0.03], en: [-0.5, 0.86, s * (W / 2 + 0.01)], color: '#3a3d4a' });
    p.caja({ tam: [0.14, 0.03, 0.03], en: [0.45, 0.86, s * (W / 2 + 0.01)], color: '#3a3d4a', funde: true });
    p.caja({ tam: [0.1, 0.07, 0.12], en: [0.62, 0.96, s * (W / 2 + 0.07)], color: o.color });
  }
  ruedaEn(p, 'rueda_di', [1.25, R, W / 2 - 0.08], R, 0.22); ruedaEn(p, 'rueda_dd', [1.25, R, -W / 2 + 0.08], R, 0.22);
  ruedaEn(p, 'rueda_ti', [-1.25, R, W / 2 - 0.08], R, 0.22); ruedaEn(p, 'rueda_td', [-1.25, R, -W / 2 + 0.08], R, 0.22);
  if (o.techo === 'taxi') { p.caja({ tam: [0.5, 0.16, 0.22], en: [-0.5, 1.45, 0], emite: '#ffd23a', fuerza: 1.5, sombra: false }); for (const s of [-1, 1]) p.cartel({ texto: 'TAXI', tam: [0.44, 0.13], en: [-0.5, 1.53, s * 0.112], gira: s > 0 ? 0 : 180, fondo: '#ffd23a', colorTexto: '#23232c', borde: '#23232c' }); }
  if (o.techo === 'sirena') {
    p.caja({ tam: [0.2, 0.06, 1.0], en: [-0.45, 1.45, 0], color: '#3a3d4a' });
    const a = p.parte('sirena_a', { en: [-0.45, 1.51, 0.3] }), b = p.parte('sirena_b', { en: [-0.45, 1.51, -0.3] });
    a.caja({ tam: [0.18, 0.1, 0.36], emite: '#3d7bff', fuerza: 3.4, sombra: false }); b.caja({ tam: [0.18, 0.1, 0.36], emite: '#ff3030', fuerza: 3.4, sombra: false });
    p.anima((t, g) => { const k = Math.floor(t * 5) % 2 === 0, pa = g.userData.partes; if (pa.sirena_a) { pa.sirena_a.visible = k; pa.sirena_b.visible = !k; } });
  }
  if (o.luz) p.luz({ en: [3.2, 0.7, 0], color: '#fff0c0', fuerza: 2.2, alcance: 9 });
  return p.fin();
});

registrar('furgoneta', { mundo: M, desc: 'Furgoneta de reparto de 5 × 1,9 m y 2,2 de alto a lo largo de X, morro hacia +X; `rotulo` pone un cartel en los dos costados. Ruedas en `partes` como el coche.', op: { color: '#f4f4f0', cristal: '#a9dcff', rotulo: '', colorRotulo: '#1f6fd0', faros: false } }, (o) => {
  const p = new Pieza('furgoneta');
  const W = 1.9, R = 0.36, arco = (cx) => { const a = []; for (let i = 0; i <= 8; i++) { const t = Math.PI - (i / 8) * Math.PI; a.push([cx + Math.cos(t) * (R + 0.09), 0.32 + Math.sin(t) * (R + 0.09)]); } return a; };
  const perfil = [[-2.5, 0.5], [-2.46, 0.32], ...arco(-1.5), ...arco(1.55), [2.46, 0.32], [2.5, 0.55], [2.5, 0.9], [2.38, 1.08], [1.2, 1.1], [1.0, 2.2], [-2.5, 2.2]];
  const cabina = [[1.02, 1.08], [2.36, 1.1], [1.75, 1.95], [1.02, 1.95]];
  const ventanas = [[[1.12, 1.18], [2.12, 1.2], [1.68, 1.86], [1.12, 1.86]]];
  carroceria(p, o, perfil, cabina, ventanas, W);
  p.caja({ tam: [0.8, 0.07, W - 0.02], en: [1.4, 1.93, 0], color: o.color, funde: true });
  p.caja({ tam: [0.08, 0.18, W + 0.06], en: [2.47, 0.34, 0], color: '#3a3d4a' });
  p.caja({ tam: [0.08, 0.18, W + 0.06], en: [-2.47, 0.36, 0], color: '#3a3d4a' });
  for (const s of [-1, 1]) {
    p.caja({ tam: [0.05, 0.14, 0.36], en: [2.5, 0.72, s * 0.62], ...(o.faros ? { emite: '#fff4c8', fuerza: 3.2 } : { color: '#fff6d8' }), sombra: false });
    p.caja({ tam: [0.05, 0.3, 0.14], en: [-2.5, 0.9, s * 0.8], emite: '#ff3030', fuerza: o.faros ? 2.4 : 1.1, sombra: false });
    p.caja({ tam: [0.1, 0.12, 0.14], en: [2.0, 1.2, s * (W / 2 + 0.08)], color: '#3a3d4a' });
    p.caja({ tam: [0.025, 1.55, 0.02], en: [0.62, 0.5, s * (W / 2 + 0.004)], color: tono(o.color, 0.7) });
    if (o.rotulo) p.cartel({ texto: o.rotulo, tam: [2.4, 0.8], en: [-0.95, 1.5, s * (W / 2 + 0.012)], gira: s > 0 ? 0 : 180, fondo: o.colorRotulo, borde: tono(o.colorRotulo, 0.6) });
  }
  ruedaEn(p, 'rueda_di', [1.55, R, W / 2 - 0.08], R, 0.24, '#d9dce4'); ruedaEn(p, 'rueda_dd', [1.55, R, -W / 2 + 0.08], R, 0.24, '#d9dce4');
  ruedaEn(p, 'rueda_ti', [-1.5, R, W / 2 - 0.08], R, 0.24, '#d9dce4'); ruedaEn(p, 'rueda_td', [-1.5, R, -W / 2 + 0.08], R, 0.24, '#d9dce4');
  return p.fin();
});

registrar('telefono', { mundo: M, desc: 'Móvil de atrezo GRANDE (0,5 m de alto por defecto, para que se vea), de pie y algo inclinado, con pantalla que emite hacia +Z. `tumbado: true` lo deja sobre la mesa.', op: { alto: 0.5, color: '#22242e', pantalla: 'texto', texto: '', acento: '#5cf2c2', fondo: '#10204a', tumbado: false, luz: false, semilla: 3 } }, (o) => {
  const p = new Pieza('telefono');
  const h = o.alto, w = h * 0.5, g = h * 0.05;
  const c = p.parte('cuerpo', { en: [0, o.tumbado ? g : 0, 0], gira: [o.tumbado ? -90 : -9, 0, 0] });
  c.extrusion({ forma: [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], fondo: g, bisel: g * 0.3, color: o.color });
  c.pantalla({ tam: [w * 0.88, h * 0.86], en: [0, h / 2, g * 0.82], tipo: o.pantalla, texto: o.texto, acento: o.acento, fondo: o.fondo, semilla: o.semilla });
  c.caja({ tam: [w * 0.24, h * 0.022, g * 0.2], en: [0, h * 0.945, g * 0.8], color: '#0c0c12', funde: true });
  if (o.luz) p.luz({ en: [0, h * 0.6, h * 0.8], color: '#8fc2ff', fuerza: 1.1, alcance: 3 });
  return p.fin();
});

registrar('cabina', { mundo: M, desc: 'Cabina telefónica de 1 × 1 m y 2,5 de alto, acristalada, con rótulo arriba y el teléfono dentro. La entrada mira a +Z.', op: { color: '#d62f2f', texto: 'TELÉFONO', luz: false } }, (o) => {
  const p = new Pieza('cabina');
  const w = 1.0, h = 2.5, m = 0.07;
  p.caja({ tam: [w + 0.1, 0.1, w + 0.1], color: tono(o.color, 0.7) });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.caja({ tam: [m, h - 0.5, m], en: [sx * (w / 2 - m / 2), 0.1, sz * (w / 2 - m / 2)], color: o.color, funde: sx + sz > -2 });
  for (const y of [0.1, 0.75, h - 0.5]) for (const [gx, gz, giro] of [[0, -1, 0], [-1, 0, 90], [1, 0, 90]]) p.caja({ tam: [w - m, m, m * 0.8], en: [gx * (w / 2 - m / 2), y, gz * (w / 2 - m / 2)], gira: giro, color: o.color, funde: true });
  p.caja({ tam: [w - m, 0.62, 0.03], en: [0, 0.14, -w / 2 + m / 2], color: tono(o.color, 0.86) });
  for (const s of [-1, 1]) p.caja({ tam: [0.03, 0.62, w - m], en: [s * (w / 2 - m / 2), 0.14, 0], color: tono(o.color, 0.86), funde: true });
  p.cristal({ tam: [w - m * 2, h - 1.4], en: [0, 0.8 + (h - 1.4) / 2, -w / 2 + m / 2], opacidad: 0.25 });
  for (const s of [-1, 1]) p.cristal({ tam: [w - m * 2, h - 1.4], en: [s * (w / 2 - m / 2), 0.8 + (h - 1.4) / 2, 0], gira: 90, opacidad: 0.25 });
  p.caja({ tam: [w + 0.06, 0.42, w + 0.06], en: [0, h - 0.5, 0], color: o.color });
  p.caja({ tam: [w + 0.16, 0.08, w + 0.16], en: [0, h - 0.08, 0], color: tono(o.color, 0.8) });
  p.cartel({ texto: o.texto, tam: [w - 0.1, 0.28], en: [0, h - 0.29, w / 2 + 0.035], fondo: '#fff6dc', colorTexto: '#2a1a2e', borde: tono(o.color, 0.6) });
  // el aparato
  p.caja({ tam: [0.34, 0.5, 0.14], en: [0, 1.05, -w / 2 + m + 0.07], color: '#3a3d4a' });
  p.caja({ tam: [0.2, 0.2, 0.02], en: [0.02, 1.12, -w / 2 + m + 0.15], color: '#c9ced8', funde: true });
  p.tubo({ puntos: [[-0.12, 1.48, -w / 2 + m + 0.17], [-0.12, 1.34, -w / 2 + m + 0.2], [-0.12, 1.2, -w / 2 + m + 0.17]], radio: 0.03, lados: 6, color: '#16161c' });
  if (o.luz) p.luz({ en: [0, h - 0.7, 0], color: '#ffe9b8', fuerza: 1.4, alcance: 4 });
  return p.fin();
});

registrar('cajero', { mundo: M, desc: 'Cajero automático de 0,9 × 0,6 m y 2 de alto: rótulo arriba, pantalla que emite, teclado y ranuras. El frente mira a +Z.', op: { color: '#2a57c9', texto: 'CAJERO', pantalla: 'texto', mensaje: '€', acento: '#5cf2c2', luz: false, semilla: 4 } }, (o) => {
  const p = new Pieza('cajero');
  const w = 0.9, d = 0.6, zf = d / 2;
  p.caja({ tam: [w, 2.0, d], color: o.color });
  p.caja({ tam: [w - 0.12, 0.34, 0.03], en: [0, 1.6, zf], color: tono(o.color, 0.7) });
  p.cartel({ texto: o.texto, tam: [w - 0.18, 0.26], en: [0, 1.77, zf + 0.018], fondo: '#fff6dc', colorTexto: o.color, borde: tono(o.color, 0.55) });
  p.caja({ tam: [w - 0.12, 0.62, 0.05], en: [0, 0.92, zf], color: '#d9dce4' });
  p.pantalla({ tam: [0.46, 0.34], en: [-0.08, 1.31, zf + 0.027], tipo: o.pantalla, texto: o.mensaje, acento: o.acento, semilla: o.semilla, fuerza: 1.5 });
  // repisa con teclado
  p.caja({ tam: [w - 0.1, 0.07, 0.24], en: [0, 0.88, zf + 0.08], gira: [14, 0, 0], color: '#bfc5d1' });
  for (let f = 0; f < 3; f++) for (let c = 0; c < 3; c++) p.caja({ tam: [0.045, 0.02, 0.04], en: [-0.2 + c * 0.065, 0.955 + f * 0.012, zf + 0.21 - f * 0.055], gira: [14, 0, 0], color: '#3a3d4a', funde: true });
  p.caja({ tam: [0.2, 0.025, 0.012], en: [0.27, 1.38, zf + 0.027], emite: '#49ffa1', fuerza: 2.8, sombra: false });
  p.caja({ tam: [0.2, 0.06, 0.02], en: [0.27, 1.22, zf + 0.026], color: '#22242e' });
  p.caja({ tam: [0.5, 0.05, 0.02], en: [0.0, 0.7, zf + 0.012], color: '#22242e' });
  if (o.luz) p.luz({ en: [0, 1.3, zf + 0.6], color: '#9fd0ff', fuerza: 1.3, alcance: 4 });
  return p.fin();
});

registrar('camara_seguridad', { mundo: M, desc: 'Cámara de vigilancia de pared (la placa en z = 0, apunta hacia +Z y abajo) con piloto rojo que parpadea (`partes.piloto`). `gira` de la pieza la orienta.', op: { color: '#eef0f4', inclinacion: 24, lado: 0 } }, (o) => {
  const p = new Pieza('camara_seguridad');
  p.caja({ tam: [0.14, 0.14, 0.03], en: [0, -0.07, 0.015], color: tono(o.color, 0.8) });
  p.tubo({ puntos: [[0, 0, 0.03], [0, 0.02, 0.16], [0, -0.03, 0.24]], radio: 0.022, lados: 6, color: tono(o.color, 0.8) });
  const c = p.parte('cabeza', { en: [0, -0.04, 0.25], gira: [o.inclinacion, o.lado, 0] });
  c.caja({ tam: [0.13, 0.12, 0.32], en: [0, -0.06, 0.08], color: o.color });
  c.caja({ tam: [0.16, 0.02, 0.38], en: [0, 0.06, 0.09], color: tono(o.color, 0.86) });
  c.cilindro({ radio: 0.045, alto: 0.05, centro: true, gira: [90, 0, 0], lados: 12, en: [0, 0, 0.255], color: '#16161c' });
  c.cilindro({ radio: 0.026, alto: 0.02, centro: true, gira: [90, 0, 0], lados: 10, en: [0, 0, 0.285], color: '#3d6fd0', funde: true });
  const pi = c.parte('piloto', { en: [0.045, 0.04, 0.245] });
  pi.esfera({ radio: 0.012, lados: 6, emite: '#ff2a2a', fuerza: 4, sombra: false });
  p.anima((t, g) => { const l = g.userData.partes.piloto; if (l) l.visible = (t % 1.2) < 0.6; });
  return p.fin();
});

// ---------------------------------------------------------------------------------------------------------------------
// Más oficina
// ---------------------------------------------------------------------------------------------------------------------
registrar('mesa_reuniones', { mundo: M, desc: 'Mesa de reuniones ovalada de 2,8 × 1,2 m (0,75 de alto) a lo largo de X.', op: { largo: 2.8, ancho: 1.2, alto: 0.75, color: '#b98a5a', pata: '#3a3d4a' } }, (o) => {
  const p = new Pieza('mesa_reuniones');
  const L = o.largo, W = o.ancho, r = W / 2, pts = [];
  for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI; pts.push([L / 2 - r + Math.cos(a) * r, Math.sin(a) * r]); }
  for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI; pts.push([-L / 2 + r + Math.cos(a) * r, Math.sin(a) * r]); }
  p.extrusion({ forma: pts, fondo: 0.06, en: [0, o.alto - 0.03, 0], gira: [-90, 0, 0], textura: tex.madera({ color: o.color }) });
  for (const s of [-1, 1]) {
    p.caja({ tam: [0.12, o.alto - 0.1, 0.5], en: [s * (L / 2 - 0.7), 0.04, 0], color: o.pata });
    p.caja({ tam: [0.5, 0.04, 0.8], en: [s * (L / 2 - 0.7), 0, 0], color: o.pata, funde: true });
  }
  return p.fin();
});

registrar('pizarra', { mundo: M, desc: 'Pizarra blanca de 1,8 × 1,1 m con garabatos de reunión o un `texto`. Con `pie: true` va sobre patas con ruedas; con `pie: false` es de pared (su espalda en z = 0, base en y = 0). Mira a +Z.', op: { ancho: 1.8, alto: 1.1, texto: '', pie: true, marco: '#c9ced8', semilla: 1 } }, (o) => {
  const p = new Pieza('pizarra');
  const { ancho: w, alto: h } = o, y0 = o.pie ? 0.85 : 0, z = o.pie ? 0 : 0.03;
  if (o.pie) for (const s of [-1, 1]) {
    p.caja({ tam: [0.05, y0 + h, 0.04], en: [s * (w / 2 + 0.03), 0.08, 0], color: METAL });
    p.caja({ tam: [0.06, 0.05, 0.6], en: [s * (w / 2 + 0.03), 0.05, 0], color: METAL, funde: true });
    for (const sz of [-1, 1]) p.esfera({ radio: 0.04, lados: 8, en: [s * (w / 2 + 0.03), 0.04, sz * 0.27], color: '#16161c' });
  }
  p.caja({ tam: [w, h, 0.04], en: [0, y0, z], color: o.marco });
  p.plano({ tam: [w - 0.1, h - 0.1], en: [0, y0 + h / 2, z + 0.022], textura: texPizarra({ texto: o.texto, semilla: o.semilla }), sombra: false });
  p.caja({ tam: [w * 0.6, 0.03, 0.08], en: [0, y0 - 0.01, z + 0.05], color: o.marco });
  ['#e23b3b', '#2468d8', '#23232c'].forEach((c, i) => p.caja({ tam: [0.12, 0.025, 0.025], en: [-0.2 + i * 0.18, y0 + 0.02, z + 0.06], color: c }));
  return p.fin();
});

registrar('televisor', { mundo: M, desc: 'Televisor plano de 1,3 m con pantalla que emite (gráfica, tabla, texto...). `pie: true` lo apoya en su peana (sobre un mueble); `pie: false` es de pared (espalda en z = 0). Mira a +Z.', op: { ancho: 1.3, pantalla: 'grafica', texto: '', acento: '#5cf2c2', fondo: '#0f1b3d', sube: true, pie: true, color: '#22242e', luz: false, colorLuz: '#9fc6ff', fuerza: 1.6, semilla: 5 } }, (o) => {
  const p = new Pieza('televisor');
  const w = o.ancho, h = w * 0.58, y0 = o.pie ? 0.07 : 0, z = o.pie ? 0 : 0.04;
  if (o.pie) { p.caja({ tam: [w * 0.4, 0.025, 0.24], color: o.color }); p.caja({ tam: [0.1, 0.07, 0.05], en: [0, 0.02, 0], color: o.color, funde: true }); }
  p.caja({ tam: [w, h, 0.05], en: [0, y0, z], color: o.color });
  p.pantalla({ tam: [w - 0.05, h - 0.05], en: [0, y0 + h / 2, z + 0.027], tipo: o.pantalla, texto: o.texto, acento: o.acento, fondo: o.fondo, sube: o.sube, semilla: o.semilla });
  led(p, [w / 2 - 0.05, y0 + 0.012, z + 0.027], '#ff3b30', 3, 0.014);
  if (o.luz) p.luz({ en: [0, y0 + h / 2, z + 0.8], color: o.colorLuz, fuerza: o.fuerza, alcance: 5 });
  return p.fin();
});

registrar('monitor_pared', { mundo: M, desc: 'Pantalla grande de pared de 2,4 × 1,35 m (sala de control, bolsa): espalda en z = 0, base en y = 0 (súbela con `en`). Emite; `luz: true` añade su charco azulado.', op: { ancho: 2.4, alto: 1.35, pantalla: 'tabla', texto: '', acento: '#5cf2c2', fondo: '#0c1638', sube: true, color: '#1c1e27', luz: false, colorLuz: '#8fc2ff', fuerza: 1.8, semilla: 6 } }, (o) => {
  const p = new Pieza('monitor_pared');
  p.caja({ tam: [o.ancho * 0.3, o.alto * 0.4, 0.05], en: [0, o.alto * 0.3, 0.025], color: '#3a3d4a' });
  p.caja({ tam: [o.ancho, o.alto, 0.05], en: [0, 0, 0.075], color: o.color });
  p.pantalla({ tam: [o.ancho - 0.06, o.alto - 0.06], en: [0, o.alto / 2, 0.102], tipo: o.pantalla, texto: o.texto, acento: o.acento, fondo: o.fondo, sube: o.sube, semilla: o.semilla });
  if (o.luz) p.luz({ en: [0, o.alto / 2, 1.2], color: o.colorLuz, fuerza: o.fuerza, alcance: 6 });
  return p.fin();
});

registrar('router', { mundo: M, desc: 'Router wifi de 24 cm con dos antenas y pilotos que parpadean (`partes.pilotos`). Mira a +Z.', op: { color: '#f0f0f4', colorLuz: '#49ffa1' } }, (o) => {
  const p = new Pieza('router');
  p.caja({ tam: [0.24, 0.04, 0.16], color: o.color });
  for (const s of [-1, 1]) p.cilindro({ radio: 0.008, alto: 0.18, lados: 6, en: [s * 0.09, 0.04, -0.06], gira: [-8, 0, -s * 12], color: '#23232c' });
  led(p, [-0.08, 0.012, 0.08], o.colorLuz, 3.2, 0.014);
  const pi = p.parte('pilotos', { en: [0, 0, 0] });
  for (let k = 0; k < 3; k++) pi.caja({ tam: [0.014, 0.014, 0.012], en: [-0.04 + k * 0.035, 0.012, 0.08], emite: k === 2 ? '#ffb347' : o.colorLuz, fuerza: 3.2, funde: true, sombra: false });
  p.anima((t, g) => { const l = g.userData.partes.pilotos; if (l) l.visible = ruido1(Math.floor(t * 9), 3) > 0.35; });
  return p.fin();
});

registrar('regleta', { mundo: M, desc: 'Regleta de enchufes de 40 cm con interruptor rojo que emite y un cable que sale hacia −X.', op: { largo: 0.4, cable: 1.2, color: '#f0f0f4' } }, (o) => {
  const p = new Pieza('regleta');
  const L = o.largo;
  p.caja({ tam: [L, 0.045, 0.07], color: o.color });
  for (let k = 0; k < 4; k++) p.cilindro({ radio: 0.022, alto: 0.004, lados: 10, en: [-L / 2 + 0.11 + k * 0.075, 0.045, 0], color: '#3a3d4a', funde: true });
  p.caja({ tam: [0.03, 0.012, 0.035], en: [-L / 2 + 0.035, 0.045, 0], emite: '#ff3b30', fuerza: 2.6, sombra: false });
  const c = o.cable;
  p.tubo({ puntos: [[-L / 2, 0.02, 0], [-L / 2 - c * 0.3, 0.012, 0.1], [-L / 2 - c * 0.6, 0.012, -0.12], [-L / 2 - c, 0.012, 0.05]], radio: 0.009, lados: 6, color: '#23232c' });
  return p.fin();
});

registrar('lampara_flexo', { mundo: M, desc: 'Flexo de escritorio de 0,5 m: la pantalla apunta hacia +Z y abajo, la bombilla emite y (con `luz`) da su charco cálido.', op: { color: '#e23b3b', luz: true, colorLuz: '#ffe2a8', fuerza: 1.5, alcance: 3.5 } }, (o) => {
  const p = new Pieza('lampara_flexo');
  p.cilindro({ radio: 0.09, alto: 0.025, lados: 14, color: o.color });
  p.tubo({ puntos: [[0, 0.025, 0], [0, 0.3, -0.1], [0, 0.46, 0.08]], radio: 0.012, lados: 6, curva: false, color: METAL });
  const c = p.parte('pantalla', { en: [0, 0.46, 0.08], gira: [125, 0, 0] });
  c.torno({ perfil: [[0.03, 0], [0.04, 0.03], [0.1, 0.16], [0.105, 0.16], [0.035, 0.035], [0.001, 0.03]], lados: 14, color: o.color });
  c.esfera({ radio: 0.035, lados: 8, en: [0, 0.09, 0], emite: o.colorLuz, fuerza: 2.0, sombra: false, tinta: false });
  if (o.luz) p.luz({ en: [0, 0.22, 0.34], color: o.colorLuz, fuerza: o.fuerza, alcance: o.alcance });
  return p.fin();
});

registrar('papelera', { mundo: M, desc: 'Papelera de oficina de 35 cm con bolas de papel.', op: { color: '#5d6578', papeles: 3, semilla: 1 } }, (o) => {
  const p = new Pieza('papelera');
  const r = azar(o.semilla);
  p.torno({ perfil: [[0.11, 0], [0.15, 0.34], [0.16, 0.35], [0.14, 0.34], [0.105, 0.02], [0.001, 0.02]], lados: 14, color: o.color });
  for (let i = 0; i < o.papeles; i++) p.esfera({ radio: r.entre(0.04, 0.055), lados: 6, plana: true, en: [r.entre(-0.05, 0.05), 0.28 + i * 0.03, r.entre(-0.05, 0.05)], color: '#f6f3ea' });
  if (o.papeles > 2) p.esfera({ radio: 0.045, lados: 6, plana: true, en: [0.26, 0.045, 0.1], color: '#f6f3ea' });
  return p.fin();
});

registrar('planta', { mundo: M, desc: 'Planta de interior en maceta, de ~1,1 m (cambia con `semilla`).', op: { alto: 1.1, maceta: '#c96f4a', color: '#45b356', hojas: 11, semilla: 1 } }, (o) => {
  const p = new Pieza('planta');
  const r = azar(o.semilla), hm = o.alto * 0.3;
  p.torno({ perfil: [[0.13, 0], [0.19, hm], [0.21, hm], [0.21, hm + 0.04], [0.17, hm + 0.04], [0.16, hm - 0.02], [0.001, hm - 0.02]], lados: 14, color: o.maceta });
  p.cilindro({ radio: 0.165, alto: 0.01, lados: 12, en: [0, hm - 0.02, 0], color: '#5b3a29', funde: true });
  for (let i = 0; i < o.hojas; i++) {
    const a = (i / o.hojas) * 360 + r.entre(-15, 15), alza = i % 3 === 0 ? r.entre(68, 84) : r.entre(30, 58), largo = (o.alto - hm) * r.entre(0.55, 1) * 0.62;
    const ra = (alza * Math.PI) / 180, ar = (a * Math.PI) / 180, d = Math.cos(ra) * largo * 0.55, y = hm + Math.sin(ra) * largo * 0.55;
    p.esfera({ radio: largo * 0.6, lados: 8, en: [Math.sin(ar) * d, y, Math.cos(ar) * d], gira: [-alza, a, 0], escala: [0.3, 0.06, 1], color: tono(o.color, r.entre(0.9, 1.25)), funde: i % 2 === 1 });
  }
  return p.fin();
});

registrar('archivador', { mundo: M, desc: 'Archivador metálico de 4 cajones (0,47 × 0,6 m y 1,32 de alto). Los cajones dan a +Z.', op: { color: '#9aa3b2', cajones: 4 } }, (o) => {
  const p = new Pieza('archivador');
  const w = 0.47, d = 0.6, ch = 0.31, h = o.cajones * ch + 0.08;
  p.caja({ tam: [w, h, d], color: o.color });
  for (let i = 0; i < o.cajones; i++) {
    const y = 0.05 + i * ch;
    p.caja({ tam: [w - 0.05, ch - 0.035, 0.02], en: [0, y, d / 2], color: tono(o.color, 1.1) });
    p.caja({ tam: [0.14, 0.025, 0.03], en: [0, y + ch * 0.55, d / 2 + 0.02], color: '#3a3d4a' });
    p.caja({ tam: [0.09, 0.05, 0.006], en: [0, y + ch * 0.28, d / 2 + 0.021], color: '#f6f3ea', funde: true });
  }
  return p.fin();
});

registrar('impresora', { mundo: M, desc: 'Impresora de oficina de 45 cm con bandeja, hoja saliendo y piloto verde. El frente mira a +Z.', op: { color: '#e9ebf0' } }, (o) => {
  const p = new Pieza('impresora');
  p.caja({ tam: [0.45, 0.2, 0.36], color: o.color });
  p.caja({ tam: [0.41, 0.05, 0.3], en: [0, 0.2, -0.01], color: tono(o.color, 0.84) });
  p.caja({ tam: [0.32, 0.012, 0.2], en: [0, 0.06, 0.25], color: tono(o.color, 0.84) });
  p.caja({ tam: [0.25, 0.004, 0.17], en: [0, 0.074, 0.25], color: '#ffffff' });
  p.caja({ tam: [0.3, 0.035, 0.012], en: [0, 0.11, 0.181], color: '#22242e' });
  p.caja({ tam: [0.09, 0.05, 0.008], en: [0.13, 0.215, 0.14], gira: [-30, 0, 0], emite: '#7fd1ff', fuerza: 1.8, sombra: false });
  led(p, [-0.17, 0.16, 0.181], '#49ffa1', 3, 0.016);
  p.plano({ tam: [0.21, 0.26], en: [0, 0.37, -0.12], gira: [-12, 0, 0], color: '#ffffff', dobleCara: true });
  return p.fin();
});

registrar('puerta_oficina', { mundo: M, desc: 'Puerta de 0,92 × 2,05 m con marco, para un hueco de `sala.huecos` (ponla en el eje del muro). La hoja es `partes.hoja` (bisagra a la izquierda; abre con rotation.y negativa) y `abierta` la deja abierta de entrada (grados).', op: { ancho: 0.92, alto: 2.05, color: '#7fa6d6', marco: '#f3efe6', cristal: true, grosor: 0.25, abierta: 0 } }, (o) => {
  const p = new Pieza('puerta_oficina');
  const { ancho: w, alto: h } = o, m = 0.08, f = o.grosor + 0.04;
  for (const s of [-1, 1]) p.caja({ tam: [m, h + m, f], en: [s * (w / 2 + m / 2), 0, 0], color: o.marco, funde: s > 0 });
  p.caja({ tam: [w + m * 2, m, f], en: [0, h, 0], color: o.marco, funde: true });
  const hoja = p.parte('hoja', { en: [-w / 2, 0, 0], gira: -o.abierta });
  hoja.caja({ tam: [w - 0.01, h - 0.01, 0.045], en: [w / 2, 0.005, 0], color: o.color });
  if (o.cristal) hoja.caja({ tam: [w * 0.5, h * 0.3, 0.05], en: [w / 2, h * 0.58, 0], color: '#bfe6ff' });
  else for (const y of [0.18, h * 0.55]) hoja.caja({ tam: [w * 0.66, h * 0.33, 0.05], en: [w / 2, y, 0], color: tono(o.color, 1.1) });
  for (const s of [-1, 1]) { hoja.cilindro({ radio: 0.018, alto: 0.07, centro: true, gira: [90, 0, 0], lados: 8, en: [w - 0.09, 1.0, s * 0.045], color: METAL }); hoja.caja({ tam: [0.13, 0.025, 0.02], en: [w - 0.14, 0.99, s * 0.085], color: METAL, funde: true }); }
  return p.fin();
});

registrar('aire_acondicionado', { mundo: M, desc: 'Unidad exterior de aire acondicionado de 0,85 × 0,6 m para una fachada (espalda en z = 0, sobre dos escuadras). El ventilador mira a +Z.', op: { color: '#e9ebf0' } }, (o) => {
  const p = new Pieza('aire_acondicionado');
  for (const s of [-1, 1]) p.caja({ tam: [0.04, 0.04, 0.36], en: [s * 0.3, -0.04, 0.18], color: METAL, funde: s > 0 });
  p.caja({ tam: [0.85, 0.6, 0.32], en: [0, 0, 0.18], color: o.color });
  p.cilindro({ radio: 0.24, alto: 0.02, centro: true, gira: [90, 0, 0], lados: 16, en: [-0.12, 0.3, 0.345], color: '#3a3d4a' });
  p.cilindro({ radio: 0.07, alto: 0.03, centro: true, gira: [90, 0, 0], lados: 10, en: [-0.12, 0.3, 0.35], color: METAL });
  for (let k = 0; k < 4; k++) p.caja({ tam: [0.46, 0.012, 0.012], en: [-0.12, 0.3, 0.358], centro: true, gira: [0, 0, k * 45], color: METAL, funde: true });
  for (let k = 0; k < 5; k++) p.caja({ tam: [0.16, 0.02, 0.01], en: [0.3, 0.16 + k * 0.07, 0.341], color: '#3a3d4a', funde: k > 0 });
  return p.fin();
});

registrar('maquina_vending', { mundo: M, desc: 'Máquina expendedora de 1 × 0,8 m y 1,9 de alto: escaparate iluminado con productos, botonera y rótulo. El frente mira a +Z.', op: { color: '#d62f2f', texto: 'SNACKS', luz: false, colorLuz: '#dff4ff', semilla: 1 } }, (o) => {
  const p = new Pieza('maquina_vending');
  const w = 1.0, h = 1.9, d = 0.8, zf = d / 2, r = azar(o.semilla);
  p.caja({ tam: [w, h, d], color: o.color });
  p.cartel({ texto: o.texto, tam: [w - 0.1, 0.22], en: [0, h - 0.15, zf + 0.012], fondo: '#fff6dc', colorTexto: o.color, borde: tono(o.color, 0.55) });
  const vw = 0.62, vh = 1.12, vx = -0.14, vy = 0.48;
  p.caja({ tam: [vw + 0.06, vh + 0.06, 0.02], en: [vx, vy - 0.03, zf], color: '#22242e' });
  p.plano({ tam: [vw, vh], en: [vx, vy + vh / 2, zf + 0.012], emite: o.colorLuz, fuerza: 1.25, sombra: false });
  const colores = ['#e23b3b', '#2e7fd9', '#f2b632', '#2fa866', '#8e44ad', '#f08a3c', '#22a6b3', '#d6336c'];
  for (let f = 0; f < 5; f++) {
    p.caja({ tam: [vw, 0.015, 0.03], en: [vx, vy + 0.02 + f * 0.22, zf + 0.02], color: '#5d6578', funde: f > 0 });
    for (let c = 0; c < 5; c++) p.caja({ tam: [0.085, r.entre(0.11, 0.17), 0.03], en: [vx - vw / 2 + 0.065 + c * 0.123, vy + 0.035 + f * 0.22, zf + 0.025], color: r.elige(colores), funde: c > 0 });
  }
  p.caja({ tam: [0.22, 0.5, 0.02], en: [0.33, 0.95, zf], color: '#d9dce4' });
  p.caja({ tam: [0.15, 0.08, 0.008], en: [0.33, 1.32, zf + 0.012], emite: '#49ffa1', fuerza: 2.2, sombra: false });
  for (let f = 0; f < 3; f++) for (let c = 0; c < 3; c++) p.caja({ tam: [0.035, 0.035, 0.012], en: [0.285 + c * 0.045, 1.1 + f * 0.055, zf + 0.012], color: '#3a3d4a', funde: f + c > 0 });
  p.caja({ tam: [0.05, 0.012, 0.012], en: [0.33, 1.02, zf + 0.012], color: '#16161c' });
  p.caja({ tam: [0.7, 0.2, 0.03], en: [vx + 0.03, 0.14, zf], color: '#22242e' });
  if (o.luz) p.luz({ en: [vx, 1.1, zf + 0.7], color: o.colorLuz, fuerza: 1.5, alcance: 4.5 });
  return p.fin();
});

// ---------------------------------------------------------------------------------------------------------------------
// Más calle
// ---------------------------------------------------------------------------------------------------------------------
registrar('semaforo', { mundo: M, desc: "Semáforo de 3,2 m; las luces miran a +Z. `estado`: 'rojo' | 'ambar' | 'verde'; con `ciclo` (segundos) va cambiando solo. Las tres luces son `partes` (rojo, ambar, verde: visible sí/no).", op: { alto: 3.2, estado: 'rojo', ciclo: 0, color: '#2f3340' } }, (o) => {
  const p = new Pieza('semaforo');
  const h = o.alto;
  p.cilindro({ radio: 0.11, radio2: 0.07, alto: 0.35, lados: 10, color: o.color });
  p.cilindro({ radio: 0.05, alto: h - 1.25, lados: 8, en: [0, 0.35, 0], color: o.color, funde: true });
  p.caja({ tam: [0.34, 0.95, 0.26], en: [0, h - 0.95, 0], color: o.color });
  p.caja({ tam: [0.44, 0.05, 0.36], en: [0, h, 0], color: tono(o.color, 1.3) });
  const luces = [['rojo', '#ff3030', 0.76], ['ambar', '#ffb020', 0.475], ['verde', '#3dff7a', 0.19]];
  for (const [nombre, color, y] of luces) {
    p.cilindro({ radio: 0.105, alto: 0.02, centro: true, gira: [90, 0, 0], lados: 14, en: [0, h - 0.95 + y, 0.135], color: tono(color, 0.22) });
    p.caja({ tam: [0.26, 0.02, 0.13], en: [0, h - 0.95 + y + 0.11, 0.19], color: tono(o.color, 1.3) });
    const l = p.parte(nombre, { en: [0, h - 0.95 + y, 0.15] });
    l.cilindro({ radio: 0.09, alto: 0.015, centro: true, gira: [90, 0, 0], lados: 14, emite: color, fuerza: 3.4, sombra: false, tinta: false });
  }
  const { estado, ciclo } = o;
  p.anima((t, g) => {
    let e = estado;
    if (ciclo > 0) { const k = (t % ciclo) / ciclo; e = k < 0.45 ? 'verde' : k < 0.55 ? 'ambar' : 'rojo'; }
    for (const n of ['rojo', 'ambar', 'verde']) { const l = g.userData.partes[n]; if (l) l.visible = n === e; }
  });
  return p.fin();
});

registrar('banco_calle', { mundo: M, desc: 'Banco de calle de listones de 1,6 m; se sienta uno mirando a +Z.', op: { largo: 1.6, color: '#b8854f', metal: '#2f3340' } }, (o) => {
  const p = new Pieza('banco_calle');
  const L = o.largo, mad = tex.madera({ color: o.color, metros: 0.8 });
  for (const s of [-1, 1]) {
    p.caja({ tam: [0.05, 0.42, 0.05], en: [s * (L / 2 - 0.15), 0, 0.16], color: o.metal, funde: s > 0 });
    p.caja({ tam: [0.05, 0.85, 0.05], en: [s * (L / 2 - 0.15), 0, -0.2], gira: [-8, 0, 0], color: o.metal, funde: true });
    p.caja({ tam: [0.05, 0.04, 0.44], en: [s * (L / 2 - 0.15), 0.4, -0.01], color: o.metal, funde: true });
  }
  for (let k = 0; k < 3; k++) p.caja({ tam: [L, 0.035, 0.115], en: [0, 0.44, -0.14 + k * 0.14], textura: mad, funde: k > 0 });
  for (let k = 0; k < 2; k++) p.caja({ tam: [L, 0.12, 0.03], en: [0, 0.58 + k * 0.16, -0.25 - k * 0.022], gira: [-8, 0, 0], textura: mad, funde: true });
  return p.fin();
});

registrar('contenedor', { mundo: M, desc: 'Contenedor de basura de calle de 1,3 × 0,8 m y 1,2 de alto, con tapa curva y ruedas.', op: { color: '#2fa866', tapa: null } }, (o) => {
  const p = new Pieza('contenedor');
  p.extrusion({ forma: [[-0.34, 0.14], [0.34, 0.14], [0.4, 0.95], [-0.4, 0.95]], fondo: 1.3, gira: 90, color: o.color });
  p.cilindro({ radio: 0.44, alto: 1.36, centro: true, gira: [0, 0, 90], lados: 16, en: [0, 0.93, 0], escala: [0.36, 1, 1], color: o.tapa || tono(o.color, 0.82) });
  p.caja({ tam: [0.9, 0.04, 0.05], en: [0, 0.9, 0.44], color: tono(o.color, 0.6) });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cilindro({ radio: 0.08, alto: 0.06, centro: true, gira: [0, 0, 90], lados: 10, en: [sx * 0.52, 0.08, sz * 0.28], color: GOMA, funde: sx + sz > -2 });
  p.caja({ tam: [0.5, 0.05, 0.03], en: [0, 0.7, 0.41], color: tono(o.color, 0.7) });
  return p.fin();
});

registrar('buzon', { mundo: M, desc: 'Buzón de correos cilíndrico de 1,3 m con su boca hacia +Z.', op: { color: '#f2c230', texto: 'CORREOS' } }, (o) => {
  const p = new Pieza('buzon');
  p.cilindro({ radio: 0.26, alto: 0.12, lados: 14, color: tono(o.color, 0.7) });
  p.cilindro({ radio: 0.23, alto: 0.95, lados: 14, en: [0, 0.12, 0], color: o.color });
  p.esfera({ radio: 0.25, lados: 14, media: true, en: [0, 1.07, 0], achata: 0.7, color: o.color });
  p.cilindro({ radio: 0.275, alto: 0.06, lados: 14, en: [0, 1.03, 0], color: tono(o.color, 0.8) });
  p.caja({ tam: [0.24, 0.035, 0.03], en: [0, 0.88, 0.225], color: '#23232c' });
  p.cartel({ texto: o.texto, tam: [0.26, 0.09], en: [0, 0.7, 0.236], fondo: tono(o.color, 0.9), colorTexto: '#1f3f8f', borde: tono(o.color, 0.6) });
  return p.fin();
});

registrar('senal', { mundo: M, desc: "Señal de tráfico en su poste (2,6 m). `tipo`: 'stop' | 'prohibido' | 'ceda' | 'aviso' | 'limite' (con `texto` = número) | 'cartel' (rectangular azul con `texto`). La cara mira a +Z.", op: { tipo: 'stop', texto: '', alto: 2.6, tam: 0.7 } }, (o) => {
  const p = new Pieza('senal');
  p.cilindro({ radio: 0.035, alto: o.alto - o.tam * 0.2, lados: 8, color: '#9aa3b2' });
  const t = texSenal({ tipo: o.tipo, texto: o.texto });
  p.plano({ tam: [o.tam, o.tam], en: [0, o.alto - o.tam / 2, 0.045], textura: t, alfa: 0.5, letrero: true, sombra: false });
  p.plano({ tam: [o.tam, o.tam], en: [0, o.alto - o.tam / 2, 0.04], gira: 180, textura: t, alfa: 0.5, tinte: '#8d96a6', funde: true });
  return p.fin();
});

registrar('kiosco', { mundo: M, desc: 'Quiosco de prensa de 2,2 × 1,8 m y 2,8 de alto con toldo de rayas, mostrador y rótulo. El mostrador mira a +Z.', op: { color: '#2a8f6f', toldo: '#e23b3b', texto: 'PRENSA' } }, (o) => {
  const p = new Pieza('kiosco', { tinta: 'edificio' });
  const w = 2.2, d = 1.8, h = 2.3;
  p.muro({ tam: [w, h, 0.1], en: [0, 0, d / 2 - 0.05], huecos: [{ x: 0, y: 0.95, ancho: w - 0.5, alto: 1.0 }], color: o.color });
  p.caja({ tam: [w, h, 0.1], en: [0, 0, -d / 2 + 0.05], color: o.color });
  for (const s of [-1, 1]) p.caja({ tam: [0.1, h, d - 0.2], en: [s * (w / 2 - 0.05), 0, 0], color: o.color, funde: true });
  p.caja({ tam: [w - 0.2, 0.08, d - 0.2], en: [0, 0.3, 0], color: '#3a3d4a', sombra: false });
  p.caja({ tam: [w + 0.3, 0.14, d + 0.3], en: [0, h, 0], color: tono(o.color, 0.8) });
  p.caja({ tam: [w - 0.3, 0.22, d - 0.3], en: [0, h + 0.14, 0], color: o.color });
  p.caja({ tam: [w - 0.3, 0.06, 0.4], en: [0, 0.92, d / 2 + 0.12], color: '#f3efe6' });
  p.caja({ tam: [w + 0.2, 0.05, 1.0], en: [0, h - 0.12, d / 2 + 0.42], gira: [18, 0, 0], textura: tex.tela({ color: o.toldo, rayas: 3, metros: 0.8 }) });
  p.cartel({ texto: o.texto, tam: [w - 0.6, 0.3], en: [0, h + 0.25, d / 2 - 0.14], fondo: '#fff6dc', colorTexto: o.color, borde: tono(o.color, 0.55) });
  const colores = ['#e23b3b', '#2e7fd9', '#f2b632', '#8e44ad', '#f08a3c', '#22a6b3'];
  for (let k = 0; k < 6; k++) p.caja({ tam: [0.22, 0.3, 0.02], en: [-0.75 + k * 0.3, 0.42, d / 2 + 0.012], color: colores[k], funde: k > 0 });
  return p.fin();
});

registrar('antena', { mundo: M, desc: 'Antena parabólica de 1,2 m de diámetro sobre un mástil corto (para azoteas); apunta hacia +Z y arriba.', op: { radio: 0.6, mastil: 1.0, color: '#e9ebf0' } }, (o) => {
  const p = new Pieza('antena');
  const r = o.radio;
  p.cilindro({ radio: 0.16, alto: 0.05, lados: 10, color: METAL });
  p.cilindro({ radio: 0.035, alto: o.mastil, lados: 8, color: METAL, funde: true });
  const d = p.parte('plato', { en: [0, o.mastil, 0], gira: [55, 0, 0] });
  d.torno({ perfil: [[0.02, 0], [r * 0.5, r * 0.07], [r * 0.85, r * 0.24], [r, r * 0.4], [r * 0.98, r * 0.43], [r * 0.82, r * 0.28], [r * 0.48, r * 0.11], [0.001, r * 0.045]], lados: 18, color: o.color });
  d.tubo({ puntos: [[r * 0.6, r * 0.14, 0], [0, r * 0.8, 0]], radio: 0.012, lados: 5, curva: false, color: METAL });
  d.tubo({ puntos: [[-r * 0.6, r * 0.14, 0], [0, r * 0.8, 0]], radio: 0.012, lados: 5, curva: false, color: METAL, funde: true });
  d.cilindro({ radio: 0.05, alto: 0.12, lados: 8, en: [0, r * 0.74, 0], color: '#3a3d4a' });
  return p.fin();
});

registrar('dron', { mundo: M, desc: 'Dron cuadricóptero de 60 cm flotando a `altura` (se mece solo); las hélices (`partes.helice0..3`) giran. La cámara mira a +Z.', op: { altura: 1.6, color: '#f0f0f4' } }, (o) => {
  const p = new Pieza('dron');
  const c = p.parte('cuerpo', { en: [0, o.altura, 0] });
  c.caja({ tam: [0.22, 0.07, 0.3], centro: true, color: o.color });
  c.esfera({ radio: 0.045, lados: 8, en: [0, -0.05, 0.12], color: '#23232c' });
  c.caja({ tam: [0.02, 0.02, 0.012], en: [0.06, -0.02, 0.152], emite: '#ff3030', fuerza: 3.2, sombra: false, funde: true });
  const brazos = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
  brazos.forEach(([sx, sz], i) => {
    c.tubo({ puntos: [[sx * 0.08, 0, sz * 0.1], [sx * 0.26, 0.01, sz * 0.26]], radio: 0.014, lados: 5, curva: false, color: '#3a3d4a', funde: i > 0 });
    c.cilindro({ radio: 0.03, alto: 0.05, lados: 8, en: [sx * 0.26, -0.01, sz * 0.26], color: '#3a3d4a', funde: true });
    c.tubo({ puntos: [[sx * 0.1, -0.035, sz * 0.1], [sx * 0.14, -0.14, sz * 0.12]], radio: 0.008, lados: 4, curva: false, color: '#3a3d4a', funde: true, tapas: false });
    const hl = c.parte('helice' + i, { en: [sx * 0.26, 0.05, sz * 0.26] });
    hl.caja({ tam: [0.26, 0.006, 0.03], centro: true, color: '#8d96a6', sombra: false });
  });
  c.caja({ tam: [0.34, 0.012, 0.012], en: [0, -0.14, 0.12], centro: true, color: '#3a3d4a', funde: true });
  c.caja({ tam: [0.34, 0.012, 0.012], en: [0, -0.14, -0.12], centro: true, color: '#3a3d4a', funde: true });
  const h0 = o.altura;
  p.anima((t, g) => {
    const pa = g.userData.partes; if (!pa.cuerpo) return;
    pa.cuerpo.position.y = h0 + 0.05 * Math.sin(t * 2.1); pa.cuerpo.rotation.z = 0.04 * Math.sin(t * 1.3); pa.cuerpo.rotation.x = 0.03 * Math.sin(t * 1.7 + 1);
    for (let i = 0; i < 4; i++) if (pa['helice' + i]) pa['helice' + i].rotation.y = t * (i % 2 ? -47 : 47) + i;
  });
  return p.fin();
});

registrar('carretera', { mundo: M, desc: 'Tramo de carretera de 60 × 7 m a lo largo de X, con raya discontinua, líneas de borde y aceras opcionales. Va pegada al suelo (sin tinta alrededor).', op: { largo: 60, ancho: 7, color: '#4c4f5e', aceras: true, anchoAcera: 2.2, raya: '#f6f3ea' } }, (o) => {
  const p = new Pieza('carretera', { tinta: 'suelo' });
  const L = o.largo, W = o.ancho;
  p.plano({ suelo: true, tam: [L, W], en: [0, 0.02, 0], textura: texAsfalto(o.color), sombra: false });
  const n = Math.floor(L / 4);
  for (let i = 0; i < n; i++) p.plano({ suelo: true, tam: [2, 0.16], en: [-L / 2 + 2 + i * 4, 0.03, 0], color: o.raya, sombra: false, tinta: false, funde: i > 0 });
  for (const s of [-1, 1]) p.plano({ suelo: true, tam: [L, 0.14], en: [0, 0.03, s * (W / 2 - 0.35)], color: o.raya, sombra: false, tinta: false, funde: true });
  if (o.aceras) for (const s of [-1, 1]) {
    p.caja({ tam: [L, 0.16, o.anchoAcera], en: [0, 0, s * (W / 2 + o.anchoAcera / 2)], textura: tex.baldosa({ color: '#d9d5cb', color2: '#cfcabf', junta: '#9a968c', metros: 1.6 }), sombra: false });
    p.caja({ tam: [L, 0.17, 0.16], en: [0, 0, s * (W / 2 + 0.08)], color: '#b9b6ad', sombra: false, funde: true });
  }
  return p.fin();
});

registrar('paso_cebra', { mundo: M, desc: 'Paso de cebra pintado en el suelo: cruza una calzada de `ancho` m (en Z) con `rayas` franjas repartidas en `largo` m (en X). Ponlo encima de `carretera`.', op: { ancho: 6.2, largo: 4, rayas: 7, color: '#f6f3ea' } }, (o) => {
  const p = new Pieza('paso_cebra', { tinta: 'suelo' });
  const paso = o.largo / o.rayas;
  for (let i = 0; i < o.rayas; i++) p.plano({ suelo: true, tam: [paso * 0.55, o.ancho], en: [-o.largo / 2 + (i + 0.5) * paso, 0.035, 0], color: o.color, sombra: false, tinta: false, funde: i > 0 });
  return p.fin();
});
