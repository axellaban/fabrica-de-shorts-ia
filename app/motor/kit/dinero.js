// Kit · mundo «dinero»: bancos, cajas, oro, billetes y cotizaciones.
import { Pieza } from '../src/ayudas.js';
import { tex, texturaPropia, FUENTE } from '../src/pintura.js';
import { registrar, hacer } from '../src/registro.js';
import { tono, mezclaColor, azar } from '../src/util.js';

const M = 'dinero';
const ORO = '#f6c32c', ORO2 = '#d8961a', ACERO = '#a9b3c2', ACERO2 = '#6f7a8c', VERDE = '#6dbf6a', TINTA = '#2a1a2e';
const grados = (r) => (r * 180) / Math.PI;
const circulo = (cx, cy, r, n = 24) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });

// ---- texturas propias ----
function texSimbolo(simbolo, color) {
  return texturaPropia(`simbolo:${simbolo}:${color}`, null, [256, 256], (g, w, h) => {
    g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 220px ${FUENTE}, sans-serif`;
    g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = tono(color, 0.55); g.strokeText(simbolo, w / 2, h / 2 + 10);
    g.fillStyle = color; g.fillText(simbolo, w / 2, h / 2 + 10);
  });
}
function texMoneda(simbolo, color) {
  return texturaPropia(`moneda:${simbolo}:${color}`, null, [256, 256], (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = tono(color, 0.72); g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill();
    g.strokeStyle = tono(color, 0.72); g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.stroke();
    g.fillStyle = mezclaColor(color, '#ffffff', 0.5); g.beginPath(); g.ellipse(88, 76, 34, 16, -0.7, 0, 7); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 150px ${FUENTE}, sans-serif`;
    g.fillStyle = tono(color, 0.62); g.fillText(simbolo, 128, 140);
  });
}
function texBillete(color, valor) {
  return texturaPropia(`billete:${color}:${valor}`, null, [512, 224], (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    g.strokeStyle = tono(color, 0.62); g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = mezclaColor(color, '#ffffff', 0.45); g.lineWidth = 4; g.strokeRect(30, 30, w - 60, h - 60);
    g.fillStyle = mezclaColor(color, '#ffffff', 0.55); g.beginPath(); g.ellipse(w / 2, h / 2, 78, 84, 0, 0, 7); g.fill();
    g.strokeStyle = tono(color, 0.62); g.lineWidth = 6; g.stroke();
    // retrato: una cabeza redonda cualquiera
    g.fillStyle = '#ffffff'; g.strokeStyle = TINTA; g.lineWidth = 6; g.beginPath(); g.ellipse(w / 2, h / 2 - 6, 40, 38, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = TINTA; g.beginPath(); g.ellipse(w / 2 - 13, h / 2 - 8, 4, 6, 0, 0, 7); g.ellipse(w / 2 + 13, h / 2 - 8, 4, 6, 0, 0, 7); g.fill();
    g.fillStyle = tono(color, 0.55); g.font = `900 58px ${FUENTE}, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(valor, 84, 70); g.fillText(valor, w - 84, h - 62);
    g.font = `900 46px ${FUENTE}, sans-serif`; g.fillText('$', 76, h - 62); g.fillText('$', w - 76, 70);
  });
}
function texTiza(sube, texto) {
  return texturaPropia(`tiza:${sube}:${texto}`, null, [512, 320], (g, w, h, r) => {
    g.fillStyle = '#2f5d4a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${r.entre(0.02, 0.06)})`; g.beginPath(); g.ellipse(r() * w, r() * h, r.entre(30, 90), r.entre(8, 26), r() * 3, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(50, 40); g.lineTo(50, h - 40); g.lineTo(w - 30, h - 40); g.stroke();
    const n = 9, pts = []; let v = sube ? 0.2 : 0.8;
    for (let i = 0; i < n; i++) { v = Math.min(0.92, Math.max(0.08, v + (sube ? 0.075 : -0.075) + r.entre(-0.1, 0.1))); pts.push([80 + (i * (w - 140)) / (n - 1), h - 56 - v * (h - 130)]); }
    g.strokeStyle = sube ? '#fff3a8' : '#ffb3b3'; g.lineWidth = 8; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    const [ex, ey] = pts[n - 1], [px, py] = pts[n - 2], a = Math.atan2(ey - py, ex - px);
    g.beginPath(); g.moveTo(ex + Math.cos(a) * 26, ey + Math.sin(a) * 26); g.lineTo(ex + Math.cos(a + 2.4) * 22, ey + Math.sin(a + 2.4) * 22); g.lineTo(ex + Math.cos(a - 2.4) * 22, ey + Math.sin(a - 2.4) * 22); g.closePath(); g.fillStyle = g.strokeStyle; g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = `900 44px ${FUENTE}, sans-serif`; g.textBaseline = 'top'; g.fillText(texto, 74, 24);
  }, sube ? 3 : 4);
}
function texCajitas(color) {
  return texturaPropia(`cajitas:${color}`, [1.2, 0.9], [512, 384], (g, w, h) => {
    g.fillStyle = tono(color, 0.55); g.fillRect(0, 0, w, h);
    const nx = 4, ny = 3, cw = w / nx, ch = h / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = i * cw + 6, y = j * ch + 6;
      g.fillStyle = tono(color, (i + j) % 2 ? 1.0 : 1.08); g.fillRect(x, y, cw - 12, ch - 12);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x, y, cw - 12, 8);
      g.fillStyle = ORO; g.fillRect(x + 14, y + 16, cw - 40, 22);
      g.fillStyle = tono(color, 0.4); g.beginPath(); g.arc(x + cw * 0.3, y + ch * 0.66, 9, 0, 7); g.arc(x + cw * 0.62, y + ch * 0.66, 9, 0, 7); g.fill();
    }
  });
}
function texTarjeta(color) {
  return texturaPropia(`tarjeta:${color}`, null, [512, 320], (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, mezclaColor(color, '#ffffff', 0.2)); gr.addColorStop(1, tono(color, 0.75)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(w * 0.85, h * 0.1, 190, 0, 7); g.fill();
    g.fillStyle = ORO; g.fillRect(52, 96, 84, 64); g.strokeStyle = ORO2; g.lineWidth = 4; g.strokeRect(52, 96, 84, 64); g.beginPath(); g.moveTo(52, 128); g.lineTo(136, 128); g.moveTo(94, 96); g.lineTo(94, 160); g.stroke();
    g.fillStyle = '#ffffff'; for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(60 + k * 108 + i * 22, 208, 8, 0, 7); g.fill(); }
    g.fillRect(52, 250, 190, 16);
    g.fillStyle = '#ff5f57'; g.beginPath(); g.arc(w - 120, 262, 34, 0, 7); g.fill(); g.fillStyle = 'rgba(255,196,60,0.9)'; g.beginPath(); g.arc(w - 80, 262, 34, 0, 7); g.fill();
  });
}
function texContrato() {
  return texturaPropia('contrato', null, [320, 448], (g, w, h, r) => {
    g.fillStyle = '#f3e7c6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5a4a3a'; g.font = `900 40px ${FUENTE}, sans-serif`; g.textAlign = 'center'; g.fillText('CONTRATO', w / 2, 62);
    g.fillStyle = '#8a7a62'; for (let i = 0; i < 11; i++) g.fillRect(36, 96 + i * 24, (w - 72) * (i === 10 ? 0.5 : r.entre(0.8, 1)), 8);
    g.strokeStyle = '#2a3a8a'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(40, h - 56); g.bezierCurveTo(80, h - 110, 100, h - 20, 130, h - 60); g.bezierCurveTo(150, h - 90, 170, h - 40, 200, h - 62); g.stroke();
  });
}
function texLed(texto, color) {
  return texturaPropia(`led:${texto}:${color}`, [4, 0.4], [1024, 96], (g, w, h) => {
    g.fillStyle = '#12141f'; g.fillRect(0, 0, w, h);
    let tam = 70; g.font = `900 ${tam}px ${FUENTE}, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left';
    const frase = texto + '   ';
    while (g.measureText(frase).width > w && tam > 20) { tam -= 2; g.font = `900 ${tam}px ${FUENTE}, sans-serif`; }
    const k = Math.max(1, Math.floor(w / g.measureText(frase).width)), paso = w / k;
    for (let i = 0; i < k; i++) { g.fillStyle = color; g.fillText(texto, i * paso + 12, h / 2 + 4); }
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
  });
}

// ---- trozos que comparten varias piezas ----
/** Un lingote (trapecio extruido) con su brillo. s = tamaño (largo). */
function lingote(p, en, gira, s, color, o = {}) {
  const a = s * 0.21, b = s * 0.14, h = s * 0.2;
  p.extrusion({ forma: [[-a, 0], [a, 0], [b, h], [-b, h]], fondo: s, en, gira, color, emite: color, fuerza: 0.22, ...o });
}
/** Un fajo de billetes con su faja. */
function fajo(p, en, gira, s, color, o = {}) {
  p.caja({ tam: [s, s * 0.22, s * 0.46], en, gira, color, ...o });
  p.caja({ tam: [s * 0.2, s * 0.235, s * 0.475], en: [en[0], en[1], en[2]], gira, color: '#fff6dc', funde: true });
}

// ---------------------------------------------------------------------------------------------------------------------
registrar('banco', { mundo: M, desc: 'Banco clásico (unos 13 m de ancho, 10 de alto y 10 de fondo): escalinata, columnas, frontón y rótulo. Mira a +Z; puerta en el centro.', op: { ancho: 12, alto: 6.2, fondo: 8, columnas: 6, color: '#ece5d3', texto: 'BANCO', tejado: '#7f93ad', escalones: 4, puerta: '#6b4226' } }, (o) => {
  const p = new Pieza('banco', { tinta: 'edificio' });
  const W = o.ancho, H = o.alto, D = o.fondo, pe = 0.24, ne = o.escalones, yb = ne * pe, porche = 2.3;
  const piedra = tex.marmol({ color: o.color, metros: 4 });
  for (let i = 0; i < ne; i++) { const k = ne - 1 - i; p.caja({ tam: [W + 0.7 + k * 0.5, pe, D + 0.7 + k * 0.75], en: [0, i * pe, k * 0.375], color: tono(o.color, i % 2 ? 0.93 : 0.86) }); }
  // cuerpo
  const zf = D / 2 - porche;
  p.caja({ tam: [W - 1.0, H, D - porche], en: [0, yb, -porche / 2], textura: piedra });
  p.caja({ tam: [W - 0.9, 0.5, D - porche + 0.1], en: [0, yb, -porche / 2], color: tono(o.color, 0.84) });
  // puerta y ventanas
  p.caja({ tam: [2.5, 3.9, 0.2], en: [0, yb, zf + 0.02], color: tono(o.color, 0.8) });
  p.caja({ tam: [1.9, 3.5, 0.2], en: [0, yb, zf + 0.09], textura: tex.tablones({ color: o.puerta, tablas: 4, metros: 1.9 }) });
  p.caja({ tam: [0.06, 3.5, 0.03], en: [0, yb, zf + 0.2], color: tono(o.puerta, 0.5), funde: true });
  for (const sx of [-0.25, 0.25]) p.esfera({ radio: 0.09, en: [sx, yb + 1.6, zf + 0.24], color: ORO, emite: ORO, fuerza: 0.3 });
  const nv = Math.max(1, Math.round((W - 5) / 3.2));
  for (const lado of [-1, 1]) for (let i = 0; i < nv; i++) {
    const x = lado * (2.3 + (i + 0.5) * ((W / 2 - 0.9 - 2.3) / nv));
    p.caja({ tam: [1.25, 2.5, 0.12], en: [x, yb + 1.3, zf + 0.02], color: tono(o.color, 0.8) });
    p.caja({ tam: [0.95, 2.2, 0.12], en: [x, yb + 1.45, zf + 0.06], color: '#4c6da8' });
    p.caja({ tam: [0.95, 0.06, 0.04], en: [x, yb + 2.5, zf + 0.13], color: tono(o.color, 0.8), funde: true });
  }
  // columnas
  const nc = Math.max(2, o.columnas), zc = D / 2 - 0.6;
  for (let i = 0; i < nc; i++) {
    const x = -(W / 2 - 0.75) + (i * (W - 1.5)) / (nc - 1);
    p.caja({ tam: [0.95, 0.28, 0.95], en: [x, yb, zc], color: tono(o.color, 0.9) });
    p.cilindro({ radio: 0.36, radio2: 0.3, alto: H - 0.62, lados: 12, en: [x, yb + 0.28, zc], color: mezclaColor(o.color, '#ffffff', 0.25) });
    p.caja({ tam: [0.95, 0.34, 0.95], en: [x, yb + H - 0.34, zc], color: tono(o.color, 0.9) });
  }
  // entablamento, rótulo y frontón
  const ye = yb + H;
  p.caja({ tam: [W + 0.4, 1.0, D + 0.4], en: [0, ye, 0], textura: piedra });
  p.caja({ tam: [W + 0.7, 0.18, D + 0.7], en: [0, ye + 1.0, 0], color: tono(o.color, 0.9) });
  if (o.texto) p.cartel({ texto: o.texto, tam: [Math.min(W * 0.5, 2.2 + String(o.texto).length * 0.62), 0.74], en: [0, ye + 0.5, D / 2 + 0.215], fondo: '#2b3558', colorTexto: ORO, borde: '#1b2038' });
  const a = (W + 0.7) / 2, hf = Math.max(1.6, W * 0.17);
  p.tejado({ tam: [W + 0.7, hf, D + 0.5], en: [0, ye + 1.18, 0], textura: piedra });
  const largo = Math.hypot(a, hf), ang = grados(Math.atan2(hf, a));
  for (const s of [-1, 1]) p.caja({ tam: [largo + 0.35, 0.16, D + 1.0], en: [s * (a / 2 + 0.03), ye + 1.18 + hf / 2 + 0.02, 0], gira: [0, 0, -s * ang], color: o.tejado });
  p.cilindro({ radio: hf * 0.3, alto: 0.1, lados: 20, en: [0, ye + 1.18 + hf * 0.4, D / 2 + 0.25], gira: [90, 0, 0], color: ORO, emite: ORO, fuerza: 0.25 });
  p.plano({ tam: [hf * 0.44, hf * 0.44], en: [0, ye + 1.18 + hf * 0.4, D / 2 + 0.365], textura: texSimbolo('$', ORO2), alfa: 0.5, tinta: false, sombra: false });
  return p.fin();
});

registrar('camara_acorazada', { mundo: M, desc: 'Muro de acero (5×4 m) con la puerta redonda de la cámara y su volante. Mira a +Z. `abierta`: grados; partes.puerta gira en Y (negativo = abre hacia la cámara) y partes.volante en Z.', op: { ancho: 5, alto: 4, grosor: 0.5, radio: 1.3, color: '#8a94a8', acero: ACERO, abierta: 0, oro: true } }, (o) => {
  const p = new Pieza('camara_acorazada', { tinta: 'edificio' });
  const W = o.ancho, H = o.alto, G = o.grosor, R = o.radio, cy = R + 0.55, zf = G / 2;
  p.extrusion({ forma: [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]], agujeros: [circulo(0, cy, R, 28)], fondo: G, textura: tex.chapa({ color: o.color, paneles: 2, metros: 2.5 }) });
  // interior oscuro (se ve al abrir) con algo de oro
  p.caja({ tam: [R * 2 + 0.3, R * 2 + 0.3, 0.06], en: [0, cy - R - 0.15, -zf - 0.08], color: '#1c2030', tinta: false });
  if (o.oro) for (let i = 0; i < 5; i++) for (let j = 0; j < 3 - Math.floor(Math.abs(i - 2) / 1.01); j++) lingote(p, [(i - 2) * 0.14, cy - R + 0.32 + j * 0.062, -zf + 0.16], 0, 0.3, j % 2 ? '#ffd95a' : ORO);
  p.tubo({ puntos: circulo(0, cy, R + 0.1, 24).map(([x, y]) => [x, y, zf + 0.02]), radio: 0.13, lados: 8, cerrado: true, color: tono(o.acero, 0.82) });
  // bisagras
  for (const dy of [-0.55, 0.55]) p.caja({ tam: [0.34, 0.3, 0.34], en: [-R - 0.3, cy + dy - 0.15, zf], color: ACERO2 });
  // la puerta, con el pivote en la bisagra
  const d = p.parte('puerta', { en: [-R - 0.3, 0, zf + 0.12], gira: -o.abierta });
  const cx = R + 0.3;
  d.cilindro({ radio: R + 0.04, alto: 0.3, lados: 32, en: [cx, cy, 0], gira: [90, 0, 0], color: o.acero });
  d.cilindro({ radio: R * 0.8, alto: 0.07, lados: 32, en: [cx, cy, 0.3], gira: [90, 0, 0], color: tono(o.acero, 1.1) });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; d.cilindro({ radio: 0.075, alto: 0.07, lados: 8, en: [cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9, 0.3], gira: [90, 0, 0], color: ACERO2 }); }
  for (const dy of [-0.55, 0.55]) d.caja({ tam: [0.9, 0.2, 0.1], en: [0.4, cy + dy - 0.1, 0.3], color: ACERO2 });
  const v = d.parte('volante', { en: [cx, cy, 0.37] });
  v.cilindro({ radio: 0.16, alto: 0.24, lados: 12, en: [0, 0, 0], gira: [90, 0, 0], color: ACERO2 });
  v.tubo({ puntos: circulo(0, 0, 0.52, 18).map(([x, y]) => [x, y, 0.22]), radio: 0.055, lados: 8, cerrado: true, color: '#e0503a' });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; v.tubo({ puntos: [[0, 0, 0.2], [Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.22]], radio: 0.04, lados: 6, curva: false, tapas: false, color: tono(o.acero, 0.8), funde: true }); }
  return p.fin();
});

registrar('caja_fuerte', { mundo: M, desc: 'Caja fuerte de suelo (0,9×1,1×0,8 m) con dial y manivela. Mira a +Z. `abierta`: grados; partes.puerta gira en Y (negativo = abre). `oro`: lingotes y fajos dentro.', op: { ancho: 0.9, alto: 1.1, fondo: 0.8, color: '#5b6c88', abierta: 0, oro: true } }, (o) => {
  const p = new Pieza('caja_fuerte');
  const W = o.ancho, H = o.alto, D = o.fondo, g = 0.07, y0 = 0.08;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cilindro({ radio: 0.06, alto: y0, lados: 8, en: [sx * (W / 2 - 0.1), 0, sz * (D / 2 - 0.1)], color: '#2f3545' });
  p.caja({ tam: [W, H, g], en: [0, y0, -D / 2 + g / 2], color: o.color });
  p.caja({ tam: [g, H, D], en: [-W / 2 + g / 2, y0, 0], color: o.color, funde: true });
  p.caja({ tam: [g, H, D], en: [W / 2 - g / 2, y0, 0], color: o.color, funde: true });
  p.caja({ tam: [W, g, D], en: [0, y0, 0], color: o.color, funde: true });
  p.caja({ tam: [W, g, D], en: [0, y0 + H - g, 0], color: o.color, funde: true });
  p.caja({ tam: [W - g * 2, H - g * 2, 0.02], en: [0, y0 + g, -D / 2 + g + 0.01], color: '#232838', tinta: false });
  p.caja({ tam: [W - g * 2, 0.03, D - g * 2], en: [0, y0 + H * 0.5, 0], color: tono(o.color, 0.7) });
  if (o.oro) {
    for (let i = 0; i < 3; i++) lingote(p, [(i - 1) * 0.2, y0 + g, 0.02], 0, 0.3, ORO);
    for (let i = 0; i < 2; i++) lingote(p, [(i - 0.5) * 0.2, y0 + g + 0.06, 0.02], 0, 0.3, ORO);
    for (let i = 0; i < 3; i++) fajo(p, [(i - 1) * 0.24, y0 + H * 0.5 + 0.03, 0.05], 90, 0.3, VERDE);
  }
  const d = p.parte('puerta', { en: [-W / 2, y0, D / 2], gira: -o.abierta });
  d.caja({ tam: [W, H, 0.09], en: [W / 2, 0, 0.045], color: tono(o.color, 1.12) });
  d.caja({ tam: [W - 0.2, H - 0.2, 0.02], en: [W / 2, 0.1, 0.1], color: o.color });
  d.cilindro({ radio: 0.13, alto: 0.05, lados: 16, en: [W * 0.62, H * 0.62, 0.11], gira: [90, 0, 0], color: '#e9edf3' });
  d.cilindro({ radio: 0.05, alto: 0.05, lados: 10, en: [W * 0.62, H * 0.62, 0.16], gira: [90, 0, 0], color: '#2f3545' });
  d.caja({ tam: [0.06, 0.34, 0.05], en: [W * 0.62, H * 0.2, 0.12], color: ORO, emite: ORO, fuerza: 0.2 });
  d.cilindro({ radio: 0.06, alto: 0.08, lados: 10, en: [W * 0.62, H * 0.36, 0.11], gira: [90, 0, 0], color: ORO, emite: ORO, fuerza: 0.2, funde: true });
  for (const k of [0.25, 0.75]) p.caja({ tam: [0.07, 0.16, 0.07], en: [-W / 2 - 0.02, y0 + H * k - 0.08, D / 2 + 0.02], color: '#2f3545' });
  return p.fin();
});

registrar('mostrador', { mundo: M, desc: 'Mostrador de banco (3×1,05×0,75 m) con encimera de mármol y mampara de cristal con ventanilla. El público delante (+Z).', op: { largo: 3, alto: 1.05, fondo: 0.75, color: '#8a5a34', encimera: '#e8e2d6', mampara: true, texto: '' } }, (o) => {
  const p = new Pieza('mostrador');
  const L = o.largo, H = o.alto, D = o.fondo;
  p.caja({ tam: [L, H - 0.07, D - 0.1], en: [0, 0, 0], textura: tex.tablones({ color: o.color, tablas: 4, metros: 1.2 }) });
  p.caja({ tam: [L, 0.14, D - 0.06], en: [0, 0, 0], color: tono(o.color, 0.62) });
  const n = Math.max(1, Math.round(L / 1.0));
  for (let i = 0; i < n; i++) p.caja({ tam: [L / n - 0.16, H - 0.42, 0.03], en: [-L / 2 + (i + 0.5) * (L / n), 0.22, D / 2 - 0.05], color: tono(o.color, 1.16) });
  p.caja({ tam: [L + 0.12, 0.07, D + 0.1], en: [0, H - 0.07, 0], textura: tex.marmol({ color: o.encimera, metros: 2 }) });
  if (o.mampara) {
    const hm = 0.95, zc = 0.08;
    for (let i = 0; i <= n; i++) p.caja({ tam: [0.06, hm, 0.06], en: [-L / 2 + 0.03 + (i * (L - 0.06)) / n, H, zc], color: ORO2 });
    p.caja({ tam: [L, 0.07, 0.08], en: [0, H + hm, zc], color: ORO2 });
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + (i + 0.5) * (L / n), w = L / n - 0.06;
      p.cristal({ tam: [w, hm - 0.22, 1], en: [x, H + 0.22 + (hm - 0.22) / 2, zc], opacidad: 0.26 });
      p.caja({ tam: [w * 0.5, 0.03, 0.2], en: [x, H, zc + 0.02], color: ORO2 });
    }
    if (o.texto) p.cartel({ texto: o.texto, tam: [Math.min(L * 0.5, 1.4), 0.3], en: [0, H + hm + 0.24, zc + 0.045], fondo: '#2b3558', colorTexto: ORO });
  }
  return p.fin();
});

registrar('lingotes', { mundo: M, desc: 'Pila de lingotes de oro en pirámide (cada uno ~0,4 m con `tam`). `n` lingotes; brillan un poco.', op: { n: 10, tam: 0.4, color: ORO } }, (o) => {
  const p = new Pieza('lingotes');
  const s = o.tam, an = s * 0.44, al = s * 0.2;
  let base = 1; while ((base * (base + 1)) / 2 < o.n) base++;
  let quedan = o.n;
  for (let f = 0; f < base && quedan > 0; f++) {
    const enFila = Math.min(base - f, quedan);
    for (let i = 0; i < enFila; i++) lingote(p, [(i - (enFila - 1) / 2) * an, f * al, 0], f % 2 ? 0 : 0, s, f % 2 ? mezclaColor(o.color, '#ffe680', 0.25) : o.color);
    quedan -= enFila;
  }
  return p.fin();
});

registrar('monedas', { mundo: M, desc: 'Monedas de oro: `tipo` "pilas" (columnas de distinta altura), "monton" (montículo desordenado) o "fila". Cada moneda ~12 cm (`radio`).', op: { n: 24, tipo: 'pilas', radio: 0.06, color: ORO, semilla: 1 } }, (o) => {
  const p = new Pieza('monedas');
  const r = azar(o.semilla), R = o.radio, g = R * 0.32;
  const moneda = (x, y, z, gira, k) => p.cilindro({ radio: R, alto: g, lados: 12, en: [x, y, z], gira, color: k % 2 ? o.color : tono(o.color, 0.86), emite: o.color, fuerza: 0.18 });
  if (o.tipo === 'monton') {
    const radio = R * Math.sqrt(o.n) * 0.75;
    for (let i = 0; i < o.n; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * radio, h = Math.max(0, (1 - d / radio) * radio * 0.75 * r.entre(0.5, 1));
      moneda(Math.cos(a) * d, h, Math.sin(a) * d, [r.entre(-24, 24), r() * 360, r.entre(-24, 24)], i);
    }
  } else {
    const pilas = o.tipo === 'fila' ? Math.max(1, Math.round(o.n / 6)) : Math.max(1, Math.round(Math.sqrt(o.n / 2.2)));
    let quedan = o.n;
    for (let k = 0; k < pilas; k++) {
      const alto = k === pilas - 1 ? quedan : Math.max(1, Math.min(quedan - (pilas - 1 - k), Math.round((o.n / pilas) * r.entre(0.5, 1.5))));
      const a = (k / pilas) * 6.283 + r.entre(-0.3, 0.3), d = pilas === 1 ? 0 : R * (1.25 + 0.7 * (k % 2));
      const x = o.tipo === 'fila' ? (k - (pilas - 1) / 2) * R * 2.25 : Math.cos(a) * d, z = o.tipo === 'fila' ? 0 : Math.sin(a) * d;
      for (let i = 0; i < alto; i++) moneda(x + r.entre(-0.006, 0.006), i * g, z + r.entre(-0.006, 0.006), 0, i);
      quedan -= alto; if (quedan <= 0) break;
    }
    for (let i = 0; i < 3; i++) { const a = r() * 6.283; moneda(Math.cos(a) * R * 4, 0, Math.sin(a) * R * 3.4 + R, 0, i); }
  }
  return p.fin();
});

registrar('fajos', { mundo: M, desc: 'Montón de fajos de billetes con su faja (cada fajo ~0,36 m con `tam`). `n` fajos en pila compacta de 2×2 por capa.', op: { n: 10, tam: 0.36, color: VERDE, semilla: 1 } }, (o) => {
  const p = new Pieza('fajos');
  const r = azar(o.semilla), s = o.tam;
  for (let i = 0; i < o.n; i++) {
    const capa = Math.floor(i / 4), k = i % 4, resto = o.n - capa * 4;
    const sola = resto === 1 && k === 0;
    const x = sola ? 0 : (k % 2 - 0.5) * s * 1.03, z = sola ? 0 : (Math.floor(k / 2) - 0.5) * s * 0.49;
    fajo(p, [x + r.entre(-0.012, 0.012), capa * s * 0.225, z + r.entre(-0.012, 0.012)], r.entre(-4, 4) + (sola ? 24 : 0), s, (i + capa) % 3 === 0 ? tono(o.color, 0.88) : o.color);
  }
  return p.fin();
});

registrar('saco_dinero', { mundo: M, desc: 'Saco de dinero atado (0,7 m de alto) con el símbolo delante. Mira a +Z. `abierto` deja asomar monedas.', op: { alto: 0.7, color: '#c7a467', simbolo: '$', colorSimbolo: '#3f7d3a', abierto: false } }, (o) => {
  const p = new Pieza('saco_dinero');
  const h = o.alto, r = h * 0.42;
  p.torno({ perfil: [[0.02, 0], [r * 0.8, 0.02 * h], [r, h * 0.22], [r * 0.96, h * 0.42], [r * 0.6, h * 0.66], [r * 0.3, h * 0.76]], lados: 14, color: o.color });
  p.cilindro({ radio: r * 0.33, alto: h * 0.05, lados: 10, en: [0, h * 0.74, 0], color: '#8a5a34' });
  p.torno({ perfil: [[r * 0.3, h * 0.79], [r * 0.46, h * 0.9], [r * 0.56, h], [r * 0.2, h * 0.94], [0.01, h * 0.9]], lados: 12, color: tono(o.color, 1.08) });
  if (o.abierto) for (let i = 0; i < 5; i++) p.cilindro({ radio: r * 0.2, alto: 0.03, lados: 10, en: [Math.cos(i * 2.2) * r * 0.24, h * 0.93 + i * 0.012, Math.sin(i * 2.2) * r * 0.24], gira: [i * 9, i * 40, 12], color: ORO, emite: ORO, fuerza: 0.25 });
  p.plano({ tam: [r * 1.0, r * 1.0], en: [0, h * 0.3, r * 0.985], gira: [-6, 0, 0], textura: texSimbolo(o.simbolo, o.colorSimbolo), alfa: 0.5, tinta: false, sombra: false });
  return p.fin();
});

registrar('pantalla_cotizaciones', { mundo: M, desc: 'Panel grande (3,2×1,9 m) que emite una gráfica de bolsa. `sube` verde hacia arriba o rojo hacia abajo; `pie` lo monta sobre un pie (si no, cuelga: trasera en z=0 y origen en su borde inferior). Mira a +Z.', op: { ancho: 3.2, alto: 1.9, sube: true, texto: 'ORO', tipo: 'grafica', pie: true, luz: true, fuerza: 1.2 } }, (o) => {
  const p = new Pieza('pantalla_cotizaciones');
  const W = o.ancho, H = o.alto, y0 = o.pie ? 1.15 : 0, z0 = o.pie ? -0.07 : 0;
  if (o.pie) {
    p.caja({ tam: [W * 0.5, 0.07, 0.6], en: [0, 0, 0], color: '#2c3040' });
    for (const sx of [-1, 1]) p.caja({ tam: [0.1, y0 + 0.2, 0.1], en: [sx * W * 0.16, 0.07, 0], color: '#3b4052' });
  }
  p.caja({ tam: [W + 0.16, H + 0.16, 0.14], en: [0, y0, z0 + 0.07], color: '#23273a' });
  const color = o.sube ? '#39e08f' : '#ff5d6c';
  p.pantalla({ tam: [W, H], en: [0, y0 + 0.08 + H / 2, z0 + 0.145], tipo: o.tipo, sube: o.sube, texto: o.texto, acento: '#39e08f', fondo: '#0d1630', fuerza: 1.7 });
  if (o.luz) p.luz({ en: [0, y0 + H * 0.5, z0 + 1.2], color, fuerza: o.fuerza, alcance: 6 });
  return p.fin();
});

registrar('pizarra_cotizaciones', { mundo: M, desc: 'Pizarra de tiza (2,2×1,4 m) con una gráfica dibujada, en caballete (`caballete: false` = de pared, trasera en z=0 y origen en su borde inferior). Mira a +Z.', op: { ancho: 2.2, alto: 1.4, sube: true, texto: 'ORO', caballete: true, marco: '#9a6a3c' } }, (o) => {
  const p = new Pieza('pizarra_cotizaciones');
  const W = o.ancho, H = o.alto, y0 = o.caballete ? 0.75 : 0, inc = o.caballete ? -9 : 0, z0 = o.caballete ? 0.0 : 0.03;
  if (o.caballete) {
    for (const sx of [-1, 1]) p.tubo({ puntos: [[sx * W * 0.4, 0, 0.16], [sx * W * 0.32, y0 + H + 0.3, -0.16]], radio: 0.04, lados: 6, curva: false, color: tono(o.marco, 0.8) });
    p.tubo({ puntos: [[0, 0, -0.75], [0, y0 + H + 0.2, -0.1]], radio: 0.04, lados: 6, curva: false, color: tono(o.marco, 0.8) });
    p.caja({ tam: [W * 0.9, 0.06, 0.2], en: [0, y0 - 0.06, 0.2], color: o.marco });
  }
  const t = p.parte('tablero', { en: [0, y0, o.caballete ? 0.18 : 0], gira: [inc, 0, 0] });
  t.caja({ tam: [W + 0.14, H + 0.14, 0.06], en: [0, 0, z0], textura: tex.madera({ color: o.marco }) });
  t.plano({ tam: [W, H], en: [0, 0.07 + H / 2, z0 + 0.035], textura: texTiza(o.sube, o.texto) });
  t.caja({ tam: [W * 0.5, 0.03, 0.08], en: [0, 0.0, z0 + 0.07], color: tono(o.marco, 1.15) });
  t.caja({ tam: [0.12, 0.03, 0.03], en: [W * 0.1, 0.03, z0 + 0.08], color: '#ffffff' });
  return p.fin();
});

registrar('maletin', { mundo: M, desc: 'Maletín (0,5 m). Cerrado va de pie con el asa arriba; `abierto` va tumbado con la tapa levantada y, con `lleno`, lleno de fajos. partes.tapa gira en X.', op: { color: '#4a3020', abierto: false, lleno: true, angulo: 105, contenido: 'fajos' } }, (o) => {
  const p = new Pieza('maletin');
  const W = 0.52, D = 0.36, h = 0.07;
  const cuerpo = p.parte('cuerpo', o.abierto ? { en: [0, 0, 0] } : { en: [0, D / 2, 0], gira: [-90, 0, 0] });
  cuerpo.caja({ tam: [W, h, D], en: [0, 0, 0], color: o.color });
  cuerpo.caja({ tam: [W - 0.05, 0.012, D - 0.05], en: [0, h - 0.004, 0], color: '#2a1d16', tinta: false });
  if (o.abierto && o.lleno) {
    if (o.contenido === 'oro') for (let i = 0; i < 3; i++) lingote(cuerpo, [(i - 1) * 0.15, h, 0], 0, 0.28, ORO);
    else for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) fajo(cuerpo, [(i - 1) * 0.16, h, (j - 0.5) * 0.16], 90, 0.15 / 0.46, VERDE);
  }
  for (const sx of [-1, 1]) cuerpo.caja({ tam: [0.05, 0.03, 0.02], en: [sx * 0.15, h - 0.01, D / 2], color: ORO, emite: ORO, fuerza: 0.2 });
  const tapa = cuerpo.parte('tapa', { en: [0, h, -D / 2], gira: [o.abierto ? -o.angulo : 0, 0, 0] });
  tapa.caja({ tam: [W, h * 0.8, D], en: [0, 0, D / 2], color: tono(o.color, 1.12) });
  for (const sx of [-1, 1]) tapa.caja({ tam: [0.05, 0.03, 0.02], en: [sx * 0.15, 0.0, D + 0.005], color: ORO, emite: ORO, fuerza: 0.2 });
  // asa (en el canto delantero)
  cuerpo.tubo({ puntos: [[-0.09, h * 0.9, D / 2], [-0.08, h * 0.9, D / 2 + 0.07], [0.08, h * 0.9, D / 2 + 0.07], [0.09, h * 0.9, D / 2]], radio: 0.014, lados: 6, color: '#241812' });
  return p.fin();
});

registrar('billete', { mundo: M, desc: 'Billete de atrezo grande (1 m de ancho por defecto), de pie y un poco inclinado; `tumbado` lo deja sobre el suelo. Dos caras.', op: { ancho: 1.0, color: '#7ccf7a', valor: '100', tumbado: false } }, (o) => {
  const p = new Pieza('billete');
  const W = o.ancho, H = W * 0.44, t = texBillete(o.color, o.valor);
  if (o.tumbado) p.plano({ tam: [W, H], en: [0, 0.012, 0], suelo: true, textura: t });
  else {
    const b = p.parte('hoja', { en: [0, 0, 0], gira: [-8, 0, 0] });
    b.plano({ tam: [W, H], en: [0, H / 2 + 0.01, 0], textura: t, dobleCara: true });
  }
  return p.fin();
});

registrar('hucha', { mundo: M, desc: 'Hucha de cerdito (0,45 m de largo) con su ranura; mira a +X (de perfil a cámara). `moneda` deja una moneda entrando.', op: { color: '#f58fb0', tam: 0.45, moneda: true } }, (o) => {
  const p = new Pieza('hucha');
  const s = o.tam, r = s * 0.36, yc = s * 0.2 + r * 0.82;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cilindro({ radio: s * 0.075, radio2: s * 0.09, alto: s * 0.26, lados: 8, en: [sx * s * 0.2, 0, sz * s * 0.15], color: tono(o.color, 0.9) });
  p.esfera({ radio: r, en: [0, yc, 0], escala: [1.32, 0.98, 1], lados: 18, color: o.color });
  p.cilindro({ radio: r * 0.36, alto: s * 0.13, lados: 12, en: [r * 1.2, yc - r * 0.06, 0], gira: [0, 0, -90], color: tono(o.color, 1.1) });
  for (const sz of [-1, 1]) { p.esfera({ radio: s * 0.018, en: [r * 1.2 + s * 0.135, yc - r * 0.06, sz * r * 0.13], color: '#8a2f52', lados: 6 }); p.esfera({ radio: s * 0.03, en: [r * 1.0, yc + r * 0.36, sz * r * 0.42], color: TINTA, lados: 8 }); }
  for (const sz of [-1, 1]) p.cilindro({ radio: s * 0.1, radio2: 0.005, alto: s * 0.17, lados: 6, en: [r * 0.6, yc + r * 0.72, sz * r * 0.5], gira: [sz * 22, 0, -24], color: tono(o.color, 0.92) });
  p.caja({ tam: [s * 0.24, 0.012, s * 0.035], en: [-s * 0.02, yc + r * 0.975, 0], color: '#5a1f3a', tinta: false });
  p.tubo({ puntos: [[-r * 1.3, yc + r * 0.1, 0], [-r * 1.5, yc + r * 0.25, 0.03], [-r * 1.42, yc + r * 0.42, -0.02], [-r * 1.55, yc + r * 0.5, 0.02]], radio: s * 0.018, lados: 6, color: tono(o.color, 0.9) });
  if (o.moneda) p.cilindro({ radio: s * 0.11, alto: s * 0.03, lados: 14, en: [-s * 0.02, yc + r * 1.02, -s * 0.015], gira: [90, 0, 0], color: ORO, emite: ORO, fuerza: 0.25 });
  return p.fin();
});

// ---- más ----
registrar('cofre_tesoro', { mundo: M, desc: 'Cofre del tesoro (0,95×0,8×0,6 m) de madera con herrajes. `abierto` levanta la tapa (partes.tapa gira en X) y enseña oro que brilla. Mira a +Z.', op: { ancho: 0.95, color: '#96592d', abierto: true, angulo: 70, oro: true, luz: false } }, (o) => {
  const p = new Pieza('cofre_tesoro');
  const W = o.ancho, D = W * 0.62, H = W * 0.46, madera = tex.tablones({ color: o.color, tablas: 5, metros: 0.9, vertical: false });
  p.caja({ tam: [W, H, D], en: [0, 0, 0], textura: madera });
  for (const sx of [-1, 0, 1]) p.caja({ tam: [0.07, H + 0.01, D + 0.03], en: [sx * (W / 2 - 0.06), 0, 0], color: '#4a4658' });
  p.caja({ tam: [0.12, 0.14, 0.03], en: [0, H - 0.16, D / 2 + 0.02], color: ORO, emite: ORO, fuerza: 0.2 });
  if (o.oro && o.abierto) {
    p.esfera({ radio: W * 0.44, en: [0, H - 0.02, 0], escala: [1, 0.36, D / W], media: true, lados: 12, color: ORO, emite: ORO, fuerza: 0.5 });
    const r = azar(7);
    for (let i = 0; i < 12; i++) p.cilindro({ radio: 0.05, alto: 0.016, lados: 10, en: [r.entre(-W * 0.36, W * 0.36), H + r.entre(0.05, 0.13), r.entre(-D * 0.3, D * 0.3)], gira: [r.entre(-40, 40), r() * 360, r.entre(-40, 40)], color: i % 2 ? ORO : ORO2, emite: ORO, fuerza: 0.4 });
    if (o.luz) p.luz({ en: [0, H + 0.5, 0.2], color: '#ffd76a', fuerza: 1.2, alcance: 4 });
  }
  const t = p.parte('tapa', { en: [0, H, -D / 2], gira: [o.abierto ? -o.angulo : 0, 0, 0] });
  t.cilindro({ radio: D / 2, alto: W, lados: 14, arco: 180, en: [W / 2, 0, D / 2], gira: [0, 0, 90], textura: madera });
  t.caja({ tam: [W, 0.02, D], en: [0, 0, D / 2], color: '#3a2416', funde: true });
  for (const sx of [-1, 0, 1]) t.cilindro({ radio: D / 2 + 0.012, alto: 0.07, lados: 14, arco: 180, en: [sx * (W / 2 - 0.06) + 0.035, 0, D / 2], gira: [0, 0, 90], color: '#4a4658' });
  return p.fin();
});

registrar('balanza', { mundo: M, desc: 'Balanza de dos platos (0,9 m de alto). `inclina`: grados (positivo baja el plato derecho); partes.brazo gira en Z. `oro` pone monedas en el plato derecho.', op: { alto: 0.9, color: ORO2, inclina: 0, oro: true } }, (o) => {
  const p = new Pieza('balanza');
  const H = o.alto, L = H * 0.5;
  p.cilindro({ radio: H * 0.2, radio2: H * 0.16, alto: H * 0.06, lados: 16, en: [0, 0, 0], color: o.color });
  p.cilindro({ radio: H * 0.035, alto: H * 0.9, lados: 8, en: [0, H * 0.06, 0], color: tono(o.color, 1.12) });
  p.esfera({ radio: H * 0.055, en: [0, H * 0.98, 0], color: o.color, lados: 10 });
  const b = p.parte('brazo', { en: [0, H * 0.9, 0], gira: [0, 0, -o.inclina] });
  b.caja({ tam: [L * 2, H * 0.035, H * 0.035], en: [0, 0, 0], color: o.color, centro: true });
  const k = Math.sin((o.inclina * Math.PI) / 180);
  for (const s of [-1, 1]) {
    // el plato cuelga recto aunque el brazo se incline
    const pl = b.parte(s < 0 ? 'platoIzq' : 'platoDer', { en: [s * L, 0, 0], gira: [0, 0, o.inclina] });
    const hy = -H * 0.45;
    for (const a of [0, 2.094, 4.189]) pl.tubo({ puntos: [[0, 0, 0], [Math.cos(a) * H * 0.16, hy, Math.sin(a) * H * 0.16]], radio: 0.006, lados: 4, curva: false, tapas: false, color: tono(o.color, 0.7), tinta: false });
    pl.torno({ perfil: [[0.01, hy - H * 0.05], [H * 0.12, hy - H * 0.04], [H * 0.18, hy], [H * 0.17, hy + 0.012], [0.01, hy - H * 0.02]], lados: 14, color: tono(o.color, 1.1) });
    if (o.oro && s > 0) for (let i = 0; i < 4; i++) pl.cilindro({ radio: H * 0.05, alto: H * 0.016, lados: 10, en: [(i % 2) * 0.03 - 0.015, hy - H * 0.02 + i * H * 0.016, 0], color: ORO, emite: ORO, fuerza: 0.3 });
  }
  return p.fin();
});

registrar('caja_registradora', { mundo: M, desc: 'Caja registradora (0,45 m) con visor que emite y cajón (partes.cajon se desliza en Z; `abierta` lo saca con billetes). Mira a +Z.', op: { color: '#c8402f', texto: '$9.99', abierta: false } }, (o) => {
  const p = new Pieza('caja_registradora');
  const W = 0.45, D = 0.42;
  p.caja({ tam: [W, 0.14, D], en: [0, 0, 0], color: tono(o.color, 0.8) });
  p.extrusion({ forma: [[-D / 2, 0], [D / 2, 0], [D / 2, 0.1], [-D * 0.1, 0.3], [-D / 2, 0.3]], fondo: W, en: [0, 0.14, 0], gira: -90, color: o.color });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) p.caja({ tam: [0.055, 0.02, 0.045], en: [-0.12 + i * 0.08, 0.44 - (0.22 + j * 0.27) * 0.2 + 0.004, -0.042 + (0.22 + j * 0.27) * 0.252], gira: [38, 0, 0], color: j === 0 && i === 3 ? '#39e08f' : '#f3ead7' });
  p.caja({ tam: [W * 0.7, 0.13, 0.08], en: [0, 0.44, -D * 0.34], color: '#2c3040' });
  p.pantalla({ tam: [W * 0.62, 0.09], en: [0, 0.505, -D * 0.34 + 0.042], tipo: 'texto', texto: o.texto, acento: '#39e08f', fondo: '#0d1a14', fuerza: 1.6 });
  const c = p.parte('cajon', { en: [0, 0.02, o.abierta ? 0.24 : 0] });
  c.caja({ tam: [W - 0.06, 0.1, D - 0.04], en: [0, 0, 0.035], color: '#3b4052' });
  c.caja({ tam: [0.1, 0.02, 0.03], en: [0, 0.04, D / 2 + 0.025], color: ORO, emite: ORO, fuerza: 0.2 });
  if (o.abierta) for (let i = 0; i < 3; i++) c.caja({ tam: [0.1, 0.012, 0.16], en: [(i - 1) * 0.12, 0.1, D / 2 - 0.12], color: i === 1 ? ORO : VERDE, tinta: false });
  return p.fin();
});

registrar('moneda_gigante', { mundo: M, desc: 'Moneda de oro enorme de canto (1,2 m de diámetro) con su símbolo en las dos caras, para planos detalle. Cara hacia +Z; `tumbada` la deja en el suelo.', op: { radio: 0.6, color: ORO, simbolo: '$', tumbada: false } }, (o) => {
  const p = new Pieza('moneda_gigante');
  const R = o.radio, g = R * 0.16, t = texMoneda(o.simbolo, o.color);
  const m = p.parte('disco', o.tumbada ? { en: [0, 0, 0] } : { en: [0, R, 0], gira: [90, 0, 0] });
  m.cilindro({ radio: R, alto: g, lados: 28, en: [0, -g / 2, 0], color: tono(o.color, 0.9), emite: o.color, fuerza: 0.2 });
  m.plano({ tam: [R * 2, R * 2], en: [0, g / 2 + 0.004, 0], suelo: true, textura: t, alfa: 0.5, tinta: false, sombra: false, emite: undefined });
  m.plano({ tam: [R * 2, R * 2], en: [0, -g / 2 - 0.004, 0], suelo: true, gira: [180, 0, 0], textura: t, alfa: 0.5, tinta: false, sombra: false });
  return p.fin();
});

registrar('tarjeta', { mundo: M, desc: 'Tarjeta de crédito gigante de atrezo (1,3 m de ancho), de pie e inclinada, con chip y números. Mira a +Z.', op: { ancho: 1.3, color: '#3565d8' } }, (o) => {
  const p = new Pieza('tarjeta');
  const W = o.ancho, H = W * 0.63, r = W * 0.06;
  const esquina = (cx, cy, a0) => Array.from({ length: 5 }, (_, i) => { const a = a0 + (i / 4) * (Math.PI / 2); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  const forma = [...esquina(W / 2 - r, r, -Math.PI / 2), ...esquina(W / 2 - r, H - r, 0), ...esquina(-W / 2 + r, H - r, Math.PI / 2), ...esquina(-W / 2 + r, r, Math.PI)];
  const h = p.parte('hoja', { en: [0, 0, 0], gira: [-10, 0, 0] });
  h.extrusion({ forma, fondo: 0.03, en: [0, 0.01, 0], color: tono(o.color, 0.8) });
  h.plano({ tam: [W * 0.985, H * 0.985], en: [0, H / 2 + 0.01, 0.017], textura: texTarjeta(o.color), funde: true });
  h.caja({ tam: [W * 0.985, H * 0.2, 0.004], en: [0, H * 0.62, -0.017], color: '#1c1c28', funde: true });
  return p.fin();
});

registrar('ticker', { mundo: M, desc: 'Rótulo corrido de bolsa: tira de LED (`largo`×0,4 m) cuyo texto emite y se desplaza solo. Trasera en z=0, origen en el centro. Mira a +Z.', op: { largo: 6, texto: 'ORO +12%  ▲  BANCO -3%  ▼  BTC +40%  ▲', color: '#ffb000', velocidad: 0.35 } }, (o) => {
  const p = new Pieza('ticker');
  const t = texLed(o.texto, o.color);
  p.caja({ tam: [o.largo + 0.12, 0.52, 0.1], en: [0, 0, 0.05], centro: true, color: '#23273a' });
  p.plano({ tam: [o.largo, 0.4], en: [0, 0, 0.105], textura: t, emite: true, fuerza: 1.8 });
  p.anima((tt) => { t.offset.x = (tt * o.velocidad) % 1; });
  return p.fin();
});

registrar('cajas_seguridad', { mundo: M, desc: 'Pared de cajas de seguridad (`ancho`×`alto` m, 0,35 de fondo) con sus placas doradas. Mira a +Z; trasera en z=-0,35.', op: { ancho: 3.6, alto: 2.7, color: '#8f9bb0' } }, (o) => {
  const p = new Pieza('cajas_seguridad', { tinta: 'edificio' });
  const W = Math.round(o.ancho / 1.2) * 1.2 || 1.2, H = Math.round(o.alto / 0.9) * 0.9 || 0.9;
  p.caja({ tam: [W + 0.2, H + 0.2, 0.35], en: [0, 0, -0.175], color: tono(o.color, 0.6) });
  p.plano({ tam: [W, H], en: [0, 0.1 + H / 2, 0.002], textura: texCajitas(o.color), funde: true });
  return p.fin();
});

registrar('carretilla_oro', { mundo: M, desc: 'Carretilla de obra (1,5 m de largo) cargada de lingotes (`oro: false` la deja vacía). La rueda hacia +X.', op: { color: '#3f8f5a', oro: true } }, (o) => {
  const p = new Pieza('carretilla_oro');
  p.cilindro({ radio: 0.2, alto: 0.09, lados: 14, en: [0.62, 0.2, -0.045], gira: [90, 0, 0], color: '#2f2f3a' });
  p.cilindro({ radio: 0.07, alto: 0.11, lados: 8, en: [0.62, 0.2, -0.055], gira: [90, 0, 0], color: '#c9cfda' });
  for (const sz of [-1, 1]) {
    p.tubo({ puntos: [[0.62, 0.2, sz * 0.08], [0.2, 0.32, sz * 0.24], [-0.85, 0.55, sz * 0.3]], radio: 0.022, lados: 6, color: '#8a5a34' });
    p.tubo({ puntos: [[-0.3, 0.4, sz * 0.26], [-0.34, 0, sz * 0.28]], radio: 0.02, lados: 6, curva: false, color: '#3b4052' });
  }
  p.extrusion({ forma: [[-0.36, 0], [0.3, 0], [0.5, 0.34], [-0.5, 0.34]], fondo: 0.62, en: [0, 0.34, 0], color: o.color });
  p.caja({ tam: [0.92, 0.02, 0.56], en: [0, 0.67, 0], color: tono(o.color, 0.6), tinta: false });
  if (o.oro) { for (let i = 0; i < 4; i++) lingote(p, [(i - 1.5) * 0.19, 0.68, 0], 0, 0.42, ORO); for (let i = 0; i < 3; i++) lingote(p, [(i - 1) * 0.19, 0.76, 0], 0, 0.42, mezclaColor(ORO, '#ffe680', 0.25)); }
  return p.fin();
});

registrar('diamante', { mundo: M, desc: 'Diamante tallado enorme (0,5 m) que brilla, sobre un cojín (`cojin: false` lo quita). Para tesoros y planos detalle.', op: { tam: 0.5, color: '#7fe3ff', cojin: true } }, (o) => {
  const p = new Pieza('diamante');
  const s = o.tam, y0 = o.cojin ? 0.13 : 0;
  if (o.cojin) { p.esfera({ radio: s * 0.62, en: [0, 0.07, 0], escala: [1, 0.24, 0.9], lados: 12, color: '#a5283c' }); }
  p.cilindro({ radio: 0.005, radio2: s * 0.5, alto: s * 0.55, lados: 8, en: [0, y0, 0], plana: true, color: o.color, emite: o.color, fuerza: 0.45 });
  p.cilindro({ radio: s * 0.5, radio2: s * 0.3, alto: s * 0.2, lados: 8, en: [0, y0 + s * 0.55, 0], plana: true, color: mezclaColor(o.color, '#ffffff', 0.4), emite: o.color, fuerza: 0.6, funde: true });
  return p.fin();
});

registrar('contrato', { mundo: M, desc: 'Contrato de atrezo (0,5×0,7 m) con sello de lacre y firma, de pie e inclinado; `tumbado` lo deja sobre una mesa. Mira a +Z.', op: { ancho: 0.5, tumbado: false } }, (o) => {
  const p = new Pieza('contrato');
  const W = o.ancho, H = W * 1.4;
  const h = p.parte('hoja', o.tumbado ? { en: [0, 0.012, H / 2], gira: [-90, 0, 0] } : { en: [0, 0, 0], gira: [-10, 0, 0] });
  h.plano({ tam: [W, H], en: [0, H / 2 + 0.005, 0], textura: texContrato(), dobleCara: true });
  h.cilindro({ radio: W * 0.11, alto: 0.02, lados: 12, en: [W * 0.26, H * 0.16, 0.002], gira: [90, 0, 0], color: '#c0392b' });
  h.cilindro({ radio: W * 0.06, alto: 0.01, lados: 10, en: [W * 0.26, H * 0.16, 0.022], gira: [90, 0, 0], color: '#e0604f', funde: true });
  return p.fin();
});

registrar('cartel_precio', { mundo: M, desc: 'Etiqueta de precio gigante en un palo (1,3 m de alto): estrella de oferta con el `texto` en una cara que no recibe luz. Mira a +Z.', op: { texto: '-50%', color: '#e83f3f', colorTexto: '#fff6a8', alto: 1.3, tam: 0.7 } }, (o) => {
  const p = new Pieza('cartel_precio');
  const R = o.tam / 2, yc = o.alto - R;
  p.cilindro({ radio: 0.025, alto: yc, lados: 6, en: [0, 0, -0.02], color: '#8a5a34' });
  p.cilindro({ radio: 0.14, radio2: 0.03, alto: 0.05, lados: 10, en: [0, 0, -0.02], color: '#6b4428' });
  const pts = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, rr = i % 2 ? R * 0.8 : R; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  p.extrusion({ forma: pts, fondo: 0.04, en: [0, yc, 0], color: o.color });
  p.cartel({ texto: o.texto, tam: [R * 1.15, R * 0.6], en: [0, yc, 0.024], fondo: o.color, colorTexto: o.colorTexto, borde: o.color });
  return p.fin();
});

registrar('ventanilla', { mundo: M, desc: 'Ventanilla de caja: tramo de pared (2,2×2,8 m) con hueco en arco, reja dorada, repisa y rótulo. El público delante (+Z); el cajero detrás.', op: { ancho: 2.2, alto: 2.8, color: '#d9c7a6', texto: 'CAJA', reja: true } }, (o) => {
  const p = new Pieza('ventanilla', { tinta: 'edificio' });
  const W = o.ancho, H = o.alto, G = 0.22;
  p.muro({ tam: [W, H, G], huecos: [{ x: 0, y: 1.05, ancho: 1.1, alto: 1.2, arco: true }], textura: tex.enlucido({ color: o.color }) });
  p.caja({ tam: [W, 1.0, 0.04], en: [0, 0, G / 2], textura: tex.tablones({ color: '#8a5a34', tablas: 6, metros: 1.4 }) });
  p.caja({ tam: [1.4, 0.08, 0.56], en: [0, 0.985, 0.06], textura: tex.marmol({ color: '#e8e2d6', metros: 2 }) });
  if (o.reja) { for (let i = 0; i < 5; i++) p.cilindro({ radio: 0.018, alto: i === 0 || i === 4 ? 0.7 : 1.05, lados: 6, en: [(i - 2) * 0.22, 1.35, 0], color: ORO2 }); p.caja({ tam: [1.1, 0.04, 0.04], en: [0, 1.33, 0], color: ORO2 }); }
  if (o.texto) p.cartel({ texto: o.texto, tam: [1.0, 0.32], en: [0, H - 0.3, G / 2 + 0.01], fondo: '#2b3558', colorTexto: ORO });
  return p.fin();
});

registrar('grafica_barras', { mundo: M, desc: 'Gráfica de barras 3D de atrezo (~1,8 m) con flecha: `valores` (0..1) da las alturas; `sube` elige flecha verde arriba o roja abajo.', op: { valores: [0.25, 0.4, 0.35, 0.6, 0.8, 1.0], alto: 1.6, sube: true, color: '#3f7fe0' } }, (o) => {
  const p = new Pieza('grafica_barras');
  const n = o.valores.length, an = 0.26, W = n * an + 0.2, col = o.sube ? '#39c97f' : '#f0505e';
  p.caja({ tam: [W, 0.06, 0.5], en: [0, 0, 0], color: '#2c3040' });
  o.valores.forEach((v, i) => p.caja({ tam: [an * 0.72, Math.max(0.05, v * o.alto), 0.3], en: [-W / 2 + 0.1 + (i + 0.5) * an, 0.06, 0], color: i === n - 1 ? col : mezclaColor(o.color, '#ffffff', (i % 2) * 0.18) }));
  const y0 = 0.06 + o.valores[0] * o.alto + 0.3, y1 = 0.06 + o.valores[n - 1] * o.alto + 0.35, x0 = -W / 2 + 0.2, x1 = W / 2 - 0.25;
  p.tubo({ puntos: [[x0, y0, 0.2], [(x0 + x1) / 2, (y0 + y1) / 2 + (o.sube ? -0.1 : 0.1), 0.2], [x1, y1, 0.2]], radio: 0.035, lados: 6, color: col, emite: col, fuerza: 0.5 });
  const ang = grados(Math.atan2(y1 - y0, x1 - x0));
  p.cilindro({ radio: 0.1, radio2: 0.003, alto: 0.24, lados: 8, en: [x1, y1, 0.2], gira: [0, 0, ang - 90], color: col, emite: col, fuerza: 0.5, funde: true });
  return p.fin();
});

registrar('calculadora', { mundo: M, desc: 'Calculadora de atrezo gigante (0,6×0,9 m) con visor que emite el `texto`; de pie e inclinada. Mira a +Z.', op: { texto: '1.000.000', color: '#39405a' } }, (o) => {
  const p = new Pieza('calculadora');
  const h = p.parte('cuerpo', { en: [0, 0, 0], gira: [-14, 0, 0] });
  h.caja({ tam: [0.6, 0.9, 0.07], en: [0, 0, 0], color: o.color });
  h.pantalla({ tam: [0.5, 0.17], en: [0, 0.75, 0.037], tipo: 'texto', texto: o.texto, acento: '#bfffd0', fondo: '#1f3a2c', fuerza: 1.5 });
  const col = ['#f3ead7', '#f3ead7', '#f3ead7', '#ff9f43'];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) h.caja({ tam: [0.105, 0.105, 0.03], en: [-0.195 + i * 0.13, 0.07 + j * 0.14, 0.035], color: j === 0 && i === 3 ? '#39c97f' : col[i] });
  return p.fin();
});
