// Kit · mundo «comun»: atrezo que vale para cualquier época: cajas, vallas, carteles, alfombras, cuadros, lámparas, muebles sencillos.
import { Pieza } from '../src/ayudas.js';
import { tex, texturaPropia, FUENTE } from '../src/pintura.js';
import { registrar, hacer } from '../src/registro.js';
import { tono, mezclaColor, azar } from '../src/util.js';

const M = 'comun';
const HIERRO = '#3f4254', MADERA = '#a56c3a', G = Math.PI / 180;

function texReloj(color) {
  return texturaPropia(`reloj:${color}`, null, [256, 256], (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = color; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
    g.fillStyle = '#2a1a2e';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.save(); g.translate(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); g.rotate(a); g.fillRect(-4, -12, 8, i % 3 ? 16 : 26); g.restore(); }
  });
}
function texEspejo() {
  return texturaPropia('espejo', null, [256, 384], (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#d9f1ff'); gr.addColorStop(0.5, '#a9d4f2'); gr.addColorStop(1, '#8dbfe6'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.moveTo(w * 0.12, h * 0.42); g.lineTo(w * 0.5, h * 0.08); g.lineTo(w * 0.66, h * 0.08); g.lineTo(w * 0.12, h * 0.6); g.fill();
    g.beginPath(); g.moveTo(w * 0.3, h * 0.7); g.lineTo(w * 0.86, h * 0.2); g.lineTo(w * 0.86, h * 0.27); g.lineTo(w * 0.3, h * 0.77); g.fill();
  });
}
function texCarton(color) {
  return texturaPropia(`carton:${color}`, null, [256, 256], (g, w, h, r) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    g.strokeStyle = tono(color, 0.86); g.lineWidth = 2; for (let x = 6; x < w; x += 9) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = mezclaColor(color, '#fff0c8', 0.55); g.fillRect(w * 0.42, 0, w * 0.16, h);
    g.fillStyle = tono(color, 0.55); g.font = `900 30px ${FUENTE}, sans-serif`; g.fillText('↑↑', 24, h - 30); g.strokeStyle = tono(color, 0.55); g.lineWidth = 5; g.strokeRect(w - 86, h - 76, 56, 46);
  });
}

registrar('caja', { mundo: M, desc: 'Caja de embalaje (0,8 m; `tam` un número o [ancho, alto, fondo]). `tipo`: "madera" (tablas con marco y aspa) o "carton" (con precinto).', op: { tam: 0.8, tipo: 'madera', color: null } }, (o) => {
  const p = new Pieza('caja');
  const [W, H, D] = Array.isArray(o.tam) ? o.tam : [o.tam, o.tam, o.tam];
  if (o.tipo === 'carton') {
    const c = o.color || '#c79a5e';
    p.caja({ tam: [W, H, D], textura: texCarton(c) });
    p.caja({ tam: [W * 0.16, 0.012, D + 0.012], en: [0, H, 0], color: mezclaColor(c, '#fff0c8', 0.55), tinta: false });
  } else {
    const c = o.color || '#b98a55', g = Math.min(W, H, D) * 0.1;
    p.caja({ tam: [W - g * 0.6, H - g * 0.6, D - g * 0.6], en: [0, g * 0.3, 0], textura: tex.tablones({ color: c, tablas: 4, metros: Math.max(W, H) }) });
    const liston = tono(c, 0.78);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.caja({ tam: [g, H, g], en: [sx * (W / 2 - g / 2), 0, sz * (D / 2 - g / 2)], color: liston });
    for (const y of [0, H - g]) { for (const sz of [-1, 1]) p.caja({ tam: [W - g * 2, g, g], en: [0, y, sz * (D / 2 - g / 2)], color: liston, funde: true }); for (const sx of [-1, 1]) p.caja({ tam: [g, g, D - g * 2], en: [sx * (W / 2 - g / 2), y, 0], color: liston, funde: true }); }
    const diag = Math.hypot(W - g * 2, H - g * 2), ang = Math.atan2(H - g * 2, W - g * 2) / G;
    p.caja({ tam: [diag, g * 0.8, g * 0.4], en: [0, H / 2, D / 2 - g * 0.2], centro: true, gira: [0, 0, ang], color: liston });
  }
  return p.fin();
});

registrar('valla', { mundo: M, desc: 'Tramo de valla a lo largo de X (`largo` 4 m, `alto` 1,1). `tipo`: "madera" (postes y dos travesaños), "estacas" (blanca de jardín), "metal" (barrotes) o "obra" (rayas rojas y blancas).', op: { largo: 4, alto: 1.1, tipo: 'madera', color: null } }, (o) => {
  const p = new Pieza('valla');
  const L = o.largo, H = o.alto;
  if (o.tipo === 'metal') {
    const c = o.color || HIERRO, n = Math.round(L / 0.16);
    for (const y of [0.12, H - 0.12]) p.caja({ tam: [L, 0.05, 0.05], en: [0, y, 0], color: c });
    for (let i = 0; i <= n; i++) { const x = -L / 2 + (i * L) / n, gordo = i % Math.round(n / Math.max(1, Math.round(L / 2))) === 0; p.cilindro({ radio: gordo ? 0.035 : 0.016, alto: gordo ? H + 0.1 : H, lados: 6, en: [x, 0, 0], color: c, funde: !gordo }); if (!gordo) p.cilindro({ radio: 0.03, radio2: 0.002, alto: 0.1, lados: 5, en: [x, H, 0], color: c, funde: true }); }
  } else if (o.tipo === 'estacas') {
    const c = o.color || '#f3f0e6', n = Math.round(L / 0.2);
    for (const y of [0.25, H * 0.7]) p.caja({ tam: [L, 0.07, 0.03], en: [0, y, -0.03], color: tono(c, 0.9) });
    for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * (L / n); p.extrusion({ forma: [[-0.07, 0], [0.07, 0], [0.07, H - 0.1], [0, H], [-0.07, H - 0.1]], fondo: 0.03, en: [x, 0, 0], color: c }); }
  } else if (o.tipo === 'obra') {
    for (const sx of [-1, 1]) { p.caja({ tam: [0.07, H, 0.07], en: [sx * (L / 2 - 0.2), 0, 0], color: '#c9cfda' }); p.caja({ tam: [0.1, 0.06, 0.6], en: [sx * (L / 2 - 0.2), 0, 0], color: '#3f4254' }); }
    for (const y of [H * 0.4, H * 0.78]) p.caja({ tam: [L, 0.2, 0.04], en: [0, y, 0.05], textura: tex.tela({ color: '#e23b3b', color2: '#ffffff', rayas: 3, metros: 0.8 }) });
  } else {
    const c = o.color || '#b98a55', n = Math.max(1, Math.round(L / 1.4)), madera = tex.tablones({ color: c, tablas: 2, metros: 0.5, vertical: false });
    for (let i = 0; i <= n; i++) { const x = -L / 2 + (i * L) / n; p.caja({ tam: [0.13, H, 0.13], en: [x, 0, 0], color: tono(c, 0.82) }); p.cilindro({ radio: 0.1, radio2: 0.01, alto: 0.1, lados: 4, en: [x, H, 0], gira: 45, color: tono(c, 0.82), funde: true }); }
    for (const y of [H * 0.32, H * 0.72]) p.caja({ tam: [L, 0.14, 0.05], en: [0, y, 0.04], textura: madera });
  }
  return p.fin();
});

registrar('cartel', { mundo: M, desc: 'Cartel con texto (cara que no recibe luz) sobre poste. `tipo`: "poste" (uno), "dos_postes" (valla publicitaria), "flecha" (indicador que apunta a +X) o "pared" (solo el letrero: trasera en z=0, origen en su centro). Mira a +Z.', op: { texto: 'CARTEL', tipo: 'poste', ancho: 1.5, altoCartel: 0.55, alto: 2.2, fondo: '#a9372b', colorTexto: '#fff6dc', dosCaras: true } }, (o) => {
  const p = new Pieza('cartel');
  const W = o.ancho, hc = o.altoCartel, H = o.alto, yc = o.tipo === 'pared' ? 0 : H - hc / 2;
  if (o.tipo === 'poste' || o.tipo === 'flecha') { p.cilindro({ radio: 0.05, alto: H + 0.08, lados: 8, en: [0, 0, -0.06], color: '#8a5a34' }); }
  if (o.tipo === 'dos_postes') for (const sx of [-1, 1]) p.caja({ tam: [0.1, H, 0.1], en: [sx * (W / 2 - 0.15), 0, -0.08], color: '#8a5a34' });
  const z = o.tipo === 'pared' ? 0.03 : 0;
  if (o.tipo === 'flecha') p.extrusion({ forma: [[-W / 2, -hc / 2], [W / 2 - hc * 0.6, -hc / 2], [W / 2, 0], [W / 2 - hc * 0.6, hc / 2], [-W / 2, hc / 2]], fondo: 0.05, en: [0, yc, z], color: tono(o.fondo, 0.7) });
  else p.caja({ tam: [W + 0.08, hc + 0.08, 0.05], en: [0, yc, z], centro: true, color: tono(o.fondo, 0.6) });
  const wt = o.tipo === 'flecha' ? W - hc * 0.7 : W, xt = o.tipo === 'flecha' ? -hc * 0.3 : 0;
  p.cartel({ texto: o.texto, tam: [wt, hc], en: [xt, yc, z + 0.027], fondo: o.fondo, colorTexto: o.colorTexto, borde: tono(o.fondo, 0.6) });
  if (o.dosCaras && o.tipo !== 'pared') p.cartel({ texto: o.texto, tam: [wt, hc], en: [-xt, yc, z - 0.027], gira: 180, fondo: o.fondo, colorTexto: o.colorTexto, borde: tono(o.fondo, 0.6), funde: true });
  return p.fin();
});

registrar('alfombra', { mundo: M, desc: 'Alfombra con cenefa y rombos sobre el suelo (`ancho` 2 × `largo` 3,2 m; el largo hacia el fondo, eje Z). `redonda` la hace circular y lisa.', op: { ancho: 2, largo: 3.2, color: '#a52a3c', borde: '#e3b33d', motivo: '#7b1a2c', redonda: false } }, (o) => {
  const p = new Pieza('alfombra');
  if (o.redonda) {
    p.cilindro({ radio: o.ancho / 2, alto: 0.02, lados: 24, en: [0, 0.004, 0], color: o.borde, sombra: false });
    p.cilindro({ radio: o.ancho / 2 - 0.12, alto: 0.006, lados: 24, en: [0, 0.022, 0], color: o.color, sombra: false, funde: true });
    p.cilindro({ radio: o.ancho * 0.22, alto: 0.004, lados: 24, en: [0, 0.027, 0], color: o.motivo, sombra: false, funde: true });
  } else {
    p.caja({ tam: [o.ancho, 0.02, o.largo], en: [0, 0.004, 0], color: tono(o.borde, 0.8), sombra: false });
    p.plano({ suelo: true, tam: [o.ancho, o.largo], en: [0, 0.026, 0], textura: tex.alfombra({ color: o.color, borde: o.borde, motivo: o.motivo }), sombra: false, funde: true });
  }
  return p.fin();
});

registrar('cuadro', { mundo: M, desc: 'Cuadro enmarcado para colgar (1×0,8 m): trasera en z=0 y origen en su centro. `tipo`: "paisaje", "retrato", "abstracto" o "mapa"; `semilla` cambia el dibujo.', op: { ancho: 1.0, alto: 0.8, tipo: 'paisaje', marco: '#c9962f', semilla: 1 } }, (o) => {
  const p = new Pieza('cuadro');
  const W = o.ancho, H = o.alto, g = 0.07;
  p.caja({ tam: [W + g * 2, H + g * 2, 0.05], en: [0, 0, 0.025], centro: true, color: o.marco });
  p.caja({ tam: [W + g * 0.6, H + g * 0.6, 0.02], en: [0, 0, 0.055], centro: true, color: tono(o.marco, 0.72), funde: true });
  p.plano({ tam: [W, H], en: [0, 0, 0.067], textura: tex.cuadro({ tipo: o.tipo, semilla: o.semilla }), funde: true });
  return p.fin();
});

registrar('lampara', { mundo: M, desc: 'Lámpara que emite y da luz cálida. `tipo`: "techo" (colgante: el origen es el punto del techo y cuelga `alto` m), "pie" (1,6 m) o "mesa" (0,45 m). `luz: false` la deja sin luz puntual; `encendida: false` la apaga.', op: { tipo: 'techo', alto: null, color: '#2f7d5b', luz: true, fuerza: 1.6, alcance: 6, colorLuz: '#ffd9a0', encendida: true } }, (o) => {
  const p = new Pieza('lampara');
  const on = o.encendida, brillo = on ? { emite: '#ffe9b0', fuerza: 3.0 } : { color: '#d9d2c0' };
  if (o.tipo === 'techo') {
    const h = o.alto ?? 0.9;
    p.cilindro({ radio: 0.07, alto: 0.03, lados: 8, en: [0, -0.03, 0], color: HIERRO });
    p.cilindro({ radio: 0.012, alto: h - 0.24, lados: 5, en: [0, -h + 0.24, 0], color: HIERRO, tinta: false });
    p.cilindro({ radio: 0.34, radio2: 0.07, alto: 0.24, lados: 16, en: [0, -h, 0], color: o.color });
    p.cilindro({ radio: 0.3, alto: 0.012, lados: 16, en: [0, -h - 0.004, 0], gira: [180, 0, 0], color: undefined, ...brillo, sombra: false, tinta: false });
    p.esfera({ radio: 0.085, en: [0, -h - 0.02, 0], lados: 8, ...brillo, sombra: false, tinta: false });
    if (o.luz && on) p.luz({ en: [0, -h - 0.25, 0], color: o.colorLuz, fuerza: o.fuerza, alcance: o.alcance });
  } else {
    const mesa = o.tipo === 'mesa', H = o.alto ?? (mesa ? 0.45 : 1.6), rp = mesa ? 0.17 : 0.24, hp = mesa ? 0.17 : 0.28;
    p.cilindro({ radio: mesa ? 0.1 : 0.17, radio2: mesa ? 0.07 : 0.12, alto: mesa ? 0.03 : 0.04, lados: 12, en: [0, 0, 0], color: HIERRO });
    if (mesa) p.torno({ perfil: [[0.03, 0.03], [0.07, 0.1], [0.05, 0.2], [0.02, H - hp]], lados: 10, color: tono(o.color, 1.0) });
    else p.cilindro({ radio: 0.022, alto: H - hp - 0.04, lados: 6, en: [0, 0.04, 0], color: HIERRO });
    p.cilindro({ radio: rp, radio2: rp * 0.62, alto: hp, lados: 14, en: [0, H - hp, 0], color: on ? '#fff0c4' : '#e8dfc6', ...(on ? { emite: '#ffdf9a', fuerza: 1.35 } : {}) });
    if (o.luz && on) p.luz({ en: [0, H - hp * 0.5, rp + 0.1], color: o.colorLuz, fuerza: o.fuerza * (mesa ? 0.45 : 1), alcance: o.alcance * (mesa ? 0.6 : 1) });
  }
  return p.fin();
});

registrar('mesa_simple', { mundo: M, desc: 'Mesa de madera de cuatro patas (1,4×0,8 m, 0,75 de alto). `redonda` la hace circular con un pie central; `mantel`: color del mantel o null.', op: { ancho: 1.4, fondo: 0.8, alto: 0.75, color: MADERA, redonda: false, mantel: null } }, (o) => {
  const p = new Pieza('mesa_simple');
  const W = o.ancho, D = o.fondo, H = o.alto, mad = tex.madera({ color: o.color });
  if (o.redonda) {
    p.cilindro({ radio: W / 2, alto: 0.05, lados: 20, en: [0, H - 0.05, 0], textura: mad });
    p.cilindro({ radio: 0.06, alto: H - 0.09, lados: 8, en: [0, 0.04, 0], color: tono(o.color, 0.8) });
    p.cilindro({ radio: W * 0.28, radio2: 0.07, alto: 0.05, lados: 12, en: [0, 0, 0], color: tono(o.color, 0.8) });
    if (o.mantel) p.cilindro({ radio: W / 2 + 0.03, radio2: W / 2 + 0.02, alto: 0.2, lados: 20, en: [0, H - 0.19, 0], color: o.mantel });
  } else {
    p.caja({ tam: [W, 0.05, D], en: [0, H - 0.05, 0], textura: mad });
    p.caja({ tam: [W - 0.16, 0.09, D - 0.16], en: [0, H - 0.14, 0], color: tono(o.color, 0.8) });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.caja({ tam: [0.07, H - 0.05, 0.07], en: [sx * (W / 2 - 0.09), 0, sz * (D / 2 - 0.09)], color: tono(o.color, 0.86) });
    if (o.mantel) p.caja({ tam: [W + 0.06, 0.2, D + 0.06], en: [0, H - 0.19, 0], color: o.mantel });
  }
  return p.fin();
});

registrar('silla', { mundo: M, desc: 'Silla de madera con respaldo (asiento a 0,46 m, 0,95 de alto). Mira a +Z (el respaldo queda detrás).', op: { color: MADERA, cojin: null } }, (o) => {
  const p = new Pieza('silla');
  const c = o.color, pata = tono(c, 0.84);
  for (const sx of [-1, 1]) { p.caja({ tam: [0.05, 0.46, 0.05], en: [sx * 0.19, 0, 0.18], color: pata }); p.caja({ tam: [0.05, 0.95, 0.05], en: [sx * 0.19, 0, -0.19], color: pata }); }
  p.caja({ tam: [0.46, 0.05, 0.44], en: [0, 0.43, 0], textura: tex.madera({ color: c }) });
  for (const y of [0.62, 0.8]) p.caja({ tam: [0.36, 0.1, 0.03], en: [0, y, -0.19], color: c });
  if (o.cojin) p.caja({ tam: [0.4, 0.05, 0.38], en: [0, 0.48, 0.01], color: o.cojin });
  return p.fin();
});

registrar('puerta_interior', { mundo: M, desc: 'Puerta de interior con marco (0,95×2,05 m), centrada en el plano z=0 para taparle el hueco a una pared. `abierta`: grados; partes.hoja gira en Y (negativo = abre hacia +Z).', op: { ancho: 0.95, alto: 2.05, color: '#b98a55', marco: '#efe6d2', abierta: 0, pomo: '#f6c32c' } }, (o) => {
  const p = new Pieza('puerta_interior', { tinta: 'edificio' });
  const W = o.ancho, H = o.alto, g = 0.09;
  for (const sx of [-1, 1]) p.caja({ tam: [g, H + g, 0.16], en: [sx * (W / 2 + g / 2), 0, 0], color: o.marco });
  p.caja({ tam: [W + g * 2, g, 0.16], en: [0, H, 0], color: o.marco, funde: true });
  const h = p.parte('hoja', { en: [-W / 2, 0, 0], gira: -o.abierta });
  h.caja({ tam: [W, H, 0.05], en: [W / 2, 0, 0], color: o.color });
  for (const y of [0.18, H * 0.52]) for (const z of [0.027, -0.027]) h.caja({ tam: [W - 0.24, H * 0.4, 0.012], en: [W / 2, y, z], color: tono(o.color, 1.14), tinta: z > 0 ? undefined : false });
  for (const z of [0.05, -0.05]) h.esfera({ radio: 0.045, en: [W - 0.1, H * 0.48, z], lados: 8, color: o.pomo, emite: o.pomo, fuerza: 0.2 });
  return p.fin();
});

registrar('escalera', { mundo: M, desc: 'Escalera maciza de peldaños que sube hacia el fondo (−Z): `peldanos` de `huella` 0,3 × `contrahuella` 0,18 m y `ancho` 1,4. El primer peldaño empieza en z=0.', op: { ancho: 1.4, peldanos: 6, huella: 0.3, contrahuella: 0.18, color: '#b9b4aa', textura: null, barandilla: false } }, (o) => {
  const p = new Pieza('escalera', { tinta: 'edificio' });
  const mat = o.textura && tex[o.textura] ? { textura: tex[o.textura]({ color: o.color }) } : { color: o.color };
  for (let i = 0; i < o.peldanos; i++) p.caja({ tam: [o.ancho, o.contrahuella * (i + 1), o.huella], en: [0, 0, -(i + 0.5) * o.huella], ...mat, ...(mat.color ? { color: tono(o.color, i % 2 ? 0.95 : 1.03) } : {}) });
  if (o.barandilla) for (const sx of [-1, 1]) {
    const x = sx * (o.ancho / 2 - 0.04), n = o.peldanos, y1 = n * o.contrahuella, z1 = -(n - 0.5) * o.huella;
    p.tubo({ puntos: [[x, o.contrahuella + 0.9, -o.huella / 2], [x, y1 + 0.9, z1]], radio: 0.035, lados: 6, curva: false, color: '#8a5a34' });
    for (let i = 0; i < n; i += 2) p.cilindro({ radio: 0.022, alto: 0.9, lados: 5, en: [x, (i + 1) * o.contrahuella, -(i + 0.5) * o.huella], color: '#8a5a34', funde: true });
  }
  return p.fin();
});

registrar('escalera_mano', { mundo: M, desc: 'Escalera de mano de madera (3 m) apoyada con inclinación hacia el fondo: los pies en z=0 y la cabeza hacia −Z.', op: { alto: 3, ancho: 0.5, inclina: 14, color: '#b98a55' } }, (o) => {
  const p = new Pieza('escalera_mano');
  const e = p.parte('cuerpo', { en: [0, 0, 0], gira: [-o.inclina, 0, 0] });
  for (const sx of [-1, 1]) e.caja({ tam: [0.06, o.alto, 0.04], en: [sx * o.ancho / 2, 0, 0], color: o.color });
  const n = Math.round(o.alto / 0.32);
  for (let i = 1; i < n; i++) e.cilindro({ radio: 0.022, alto: o.ancho, lados: 6, en: [-o.ancho / 2, (i * o.alto) / n, 0], gira: [0, 0, -90], color: tono(o.color, 0.84) });
  return p.fin();
});

registrar('tarima', { mundo: M, desc: 'Tarima o escenario bajo de tablas (`ancho` 5 × `fondo` 3 m, 0,5 de alto) con faldón de tela delante y un escalón a la derecha.', op: { ancho: 5, fondo: 3, alto: 0.5, color: '#b98a55', faldon: '#a52a3c' } }, (o) => {
  const p = new Pieza('tarima', { tinta: 'edificio' });
  const W = o.ancho, D = o.fondo, H = o.alto;
  p.caja({ tam: [W, H - 0.06, D - 0.1], en: [0, 0, 0], color: tono(o.color, 0.6) });
  p.caja({ tam: [W + 0.1, 0.07, D + 0.06], en: [0, H - 0.07, 0], textura: tex.tablones({ color: o.color, tablas: 6, metros: 1.5 }) });
  if (o.faldon) p.caja({ tam: [W, H - 0.07, 0.03], en: [0, 0, D / 2 - 0.02], textura: tex.tela({ color: o.faldon, metros: 1 }) });
  p.caja({ tam: [0.9, H / 2, 0.4], en: [W / 2 - 0.7, 0, D / 2 + 0.2], color: tono(o.color, 0.9) });
  return p.fin();
});

registrar('cortina', { mundo: M, desc: 'Cortina con pliegues colgada de su barra (`ancho` 2 × `alto` 2,6 m): trasera en z=0, nace en el suelo. `abierta` la recoge a los dos lados dejando el centro libre.', op: { ancho: 2, alto: 2.6, color: '#a52a3c', abierta: false, barra: '#c9962f' } }, (o) => {
  const p = new Pieza('cortina');
  const W = o.ancho, H = o.alto;
  const pano = (x0, x1) => {
    const n = Math.max(3, Math.round((x1 - x0) / 0.16)), a = [], b = [];
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = 0.07 + 0.05 * Math.sin(i * Math.PI); a.push([x, y + (i % 2 ? 0.05 : 0)]); b.push([x, y + (i % 2 ? 0.05 : 0) - 0.03]); }
    p.extrusion({ forma: [...a, ...b.reverse()], fondo: H - 0.1, en: [0, (H - 0.1) / 2, 0], gira: [90, 0, 0], color: o.color });
  };
  if (o.abierta) { pano(-W / 2, -W / 2 + W * 0.2); pano(W / 2 - W * 0.2, W / 2); } else pano(-W / 2, W / 2);
  p.cilindro({ radio: 0.03, alto: W + 0.3, lados: 8, en: [-W / 2 - 0.15, H - 0.06, 0.1], gira: [0, 0, -90], color: o.barra });
  for (const sx of [-1, 1]) p.esfera({ radio: 0.06, en: [sx * (W / 2 + 0.15), H - 0.06, 0.1], lados: 8, color: o.barra, funde: true });
  return p.fin();
});

registrar('reloj_pared', { mundo: M, desc: 'Reloj de pared redondo (0,6 m): trasera en z=0 y origen en su centro. `hora` decimal (10.17 = las 10 y 10); con `anda` las agujas avanzan con el vídeo (`velocidad` 60 = un minuto por segundo). partes.horaria y partes.minutero giran en Z.', op: { radio: 0.3, hora: 10.17, anda: true, velocidad: 1, color: '#fff9ea', marco: '#3f4254' } }, (o) => {
  const p = new Pieza('reloj_pared');
  const R = o.radio;
  p.cilindro({ radio: R, alto: 0.05, lados: 24, en: [0, 0, 0], gira: [90, 0, 0], color: o.marco });
  p.plano({ tam: [R * 1.84, R * 1.84], en: [0, 0, 0.052], textura: texReloj(o.color), alfa: 0.5, funde: true });
  const hh = p.parte('horaria', { en: [0, 0, 0.058] }), mm = p.parte('minutero', { en: [0, 0, 0.066] });
  hh.caja({ tam: [R * 0.09, R * 0.5, 0.008], en: [0, -R * 0.06, 0], color: '#2a1a2e', tinta: false, sombra: false });
  mm.caja({ tam: [R * 0.06, R * 0.78, 0.008], en: [0, -R * 0.06, 0], color: '#2a1a2e', tinta: false, sombra: false });
  p.cilindro({ radio: R * 0.07, alto: 0.02, lados: 8, en: [0, 0, 0.06], gira: [90, 0, 0], color: '#e23b3b', tinta: false });
  const pon = (t, g) => { const h = o.hora + (o.anda ? (t * o.velocidad) / 3600 : 0); const P = g.userData.partes; P.horaria.rotation.z = -((h % 12) / 12) * Math.PI * 2; P.minutero.rotation.z = -(h % 1) * Math.PI * 2; };
  p.anima(pon);
  return p.fin();
});

registrar('espejo', { mundo: M, desc: 'Espejo de pared con marco dorado (0,7×1,1 m): trasera en z=0 y origen en su centro. `de_pie` lo pone sobre patas en el suelo, inclinado.', op: { ancho: 0.7, alto: 1.1, marco: '#c9962f', de_pie: false } }, (o) => {
  const p = new Pieza('espejo');
  const W = o.ancho, H = o.alto;
  const e = p.parte('luna', o.de_pie ? { en: [0, H / 2 + 0.12, 0], gira: [-8, 0, 0] } : { en: [0, 0, 0] });
  e.caja({ tam: [W + 0.14, H + 0.14, 0.05], en: [0, 0, 0.025], centro: true, color: o.marco });
  e.plano({ tam: [W, H], en: [0, 0, 0.052], textura: texEspejo(), funde: true, emite: undefined });
  if (o.de_pie) for (const sx of [-1, 1]) p.tubo({ puntos: [[sx * (W / 2 + 0.02), 0, 0.2], [sx * (W / 2 + 0.02), H * 0.5, 0], [sx * (W / 2 + 0.02), 0, -0.3]], radio: 0.025, lados: 6, curva: false, color: o.marco });
  return p.fin();
});

registrar('estante', { mundo: M, desc: 'Balda de pared con escuadras (`ancho` 1,2 m): trasera en z=0, la tabla en y=0. `lleno` le pone libros, un jarrón y una caja.', op: { ancho: 1.2, fondo: 0.26, color: MADERA, lleno: true, semilla: 1 } }, (o) => {
  const p = new Pieza('estante');
  const W = o.ancho, D = o.fondo, r = azar(o.semilla);
  p.caja({ tam: [W, 0.04, D], en: [0, -0.04, D / 2], textura: tex.madera({ color: o.color }) });
  for (const sx of [-1, 1]) p.extrusion({ forma: [[0, -0.04], [D * 0.8, -0.04], [0, -0.26]], fondo: 0.03, en: [sx * (W / 2 - 0.12), 0, 0], gira: -90, color: HIERRO });
  if (o.lleno) {
    let x = -W / 2 + 0.08; const col = ['#c0392b', '#2e86ab', '#e9c46a', '#6a4c93', '#2a9d8f', '#e76f51'];
    for (let i = 0; i < 6 && x < -0.05; i++) { const g = r.entre(0.035, 0.06), h = r.entre(0.2, 0.28); p.caja({ tam: [g, h, D * 0.72], en: [x + g / 2, 0, D * 0.42], color: col[i % col.length] }); x += g + 0.004; }
    p.torno({ perfil: [[0.05, 0], [0.08, 0.07], [0.04, 0.17], [0.055, 0.22]], lados: 10, en: [W * 0.18, 0, D * 0.5], color: '#5aa9e6' });
    p.caja({ tam: [0.2, 0.13, D * 0.7], en: [W * 0.36, 0, D * 0.45], color: '#c79a5e' });
  }
  return p.fin();
});

registrar('jarron', { mundo: M, desc: 'Jarrón de cerámica (0,5 m) con franja; `flores` le pone un ramo. Para mesas y suelos.', op: { alto: 0.5, color: '#3d7fd9', franja: '#f6c32c', flores: true } }, (o) => {
  const p = new Pieza('jarron');
  const H = o.alto, R = H * 0.3;
  p.torno({ perfil: [[R * 0.5, 0], [R, H * 0.3], [R * 0.9, H * 0.5], [R * 0.4, H * 0.8], [R * 0.55, H]], lados: 14, color: o.color });
  p.cilindro({ radio: R * 1.0, radio2: R * 0.92, alto: H * 0.07, lados: 14, en: [0, H * 0.34, 0], color: o.franja });
  if (o.flores) {
    const col = ['#ff5d73', '#ffd23f', '#ffffff', '#ff8fc7', '#b06cff'];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, inc = [Math.cos(a) * 16, 0, Math.sin(a) * 16], L = H * (0.55 + (i % 2) * 0.15); p.cilindro({ radio: 0.01, alto: L, lados: 4, en: [0, H * 0.9, 0], gira: inc, color: '#4c9f3e', tinta: false, sombra: false }); p.esfera({ radio: H * 0.11, en: [-L * Math.sin(inc[2] * G), H * 0.9 + L * Math.cos(inc[2] * G) * Math.cos(inc[0] * G), L * Math.cos(inc[2] * G) * Math.sin(inc[0] * G)], escala: [1, 0.7, 1], lados: 8, color: col[i] }); }
  }
  return p.fin();
});

registrar('libros', { mundo: M, desc: 'Libros: `apilados` en un montón torcido (por defecto) o de pie en fila. `n` libros de colores; cada uno ~0,22×0,3 m.', op: { n: 5, apilados: true, semilla: 1 } }, (o) => {
  const p = new Pieza('libros');
  const r = azar(o.semilla), col = ['#c0392b', '#2e86ab', '#e9c46a', '#6a4c93', '#2a9d8f', '#e76f51', '#3f4254'];
  let y = 0, x = -(o.n * 0.05) / 2;
  for (let i = 0; i < o.n; i++) {
    const g = r.entre(0.035, 0.065), c = col[(i + o.semilla) % col.length];
    if (o.apilados) { const gi = r.entre(-14, 14); p.caja({ tam: [0.3, g, 0.22], en: [r.entre(-0.015, 0.015), y, 0], gira: gi, color: c }); p.caja({ tam: [0.285, g * 0.7, 0.21], en: [0.012, y + g * 0.15, 0.008], gira: gi, color: '#fff6dc', tinta: false }); y += g; }
    else { p.caja({ tam: [g, r.entre(0.24, 0.3), 0.2], en: [x + g / 2, 0, 0], color: c }); x += g + 0.003; }
  }
  return p.fin();
});

registrar('cubo', { mundo: M, desc: 'Cubo de metal o madera con asa (0,34 m de alto). `agua`: color del contenido (agua, pintura…) o null vacío.', op: { alto: 0.34, color: '#9aa4b2', agua: '#4a9fe0' } }, (o) => {
  const p = new Pieza('cubo');
  const H = o.alto, R = H * 0.48;
  p.cilindro({ radio: R * 0.74, radio2: R, alto: H, lados: 14, en: [0, 0, 0], color: o.color });
  p.cilindro({ radio: R * 1.04, alto: H * 0.07, lados: 14, en: [0, H * 0.93, 0], color: tono(o.color, 0.8) });
  p.cilindro({ radio: R * 0.9, alto: 0.008, lados: 14, en: [0, H + 0.002, 0], color: o.agua || tono(o.color, 0.45), tinta: false, sombra: false });
  const pts = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push([Math.cos(a) * R * 1.02, H * 0.95 + Math.sin(a) * R * 0.9, 0]); }
  p.tubo({ puntos: pts, radio: 0.008, lados: 5, color: '#3f4254', tinta: false });
  return p.fin();
});

registrar('saco', { mundo: M, desc: 'Saco de arpillera lleno (grano, harina, patatas), 0,8 m de alto, atado arriba. `tumbado` lo acuesta.', op: { alto: 0.8, color: '#c9ab78', tumbado: false, parche: true } }, (o) => {
  const p = new Pieza('saco');
  const h = o.alto, r = h * 0.34;
  const s = p.parte('cuerpo', o.tumbado ? { en: [-h * 0.4, r * 0.86, 0], gira: [0, 0, -90] } : { en: [0, 0, 0] });
  s.torno({ perfil: [[0.02, 0], [r * 0.85, h * 0.03], [r, h * 0.3], [r * 0.92, h * 0.62], [r * 0.5, h * 0.82], [r * 0.3, h * 0.88]], lados: 12, color: o.color });
  s.cilindro({ radio: r * 0.32, alto: h * 0.04, lados: 8, en: [0, h * 0.86, 0], color: '#8a5a34' });
  s.torno({ perfil: [[r * 0.3, h * 0.9], [r * 0.5, h], [0.01, h * 0.96]], lados: 10, color: tono(o.color, 1.08) });
  if (o.parche) s.caja({ tam: [r * 0.6, r * 0.5, 0.01], en: [r * 0.15, h * 0.26, r * 0.97], gira: [-4, 8, 6], color: tono(o.color, 0.78), tinta: false });
  return p.fin();
});

registrar('pancarta', { mundo: M, desc: 'Pancarta de tela con texto tendida entre dos postes (`ancho` 4 m, `alto` 3). Mira a +Z; el texto va en una cara que no recibe luz.', op: { ancho: 4, alto: 3, texto: '¡BIENVENIDOS!', fondo: '#f3ead7', colorTexto: '#a9372b', postes: true } }, (o) => {
  const p = new Pieza('pancarta');
  const W = o.ancho, H = o.alto, hb = Math.min(0.9, W * 0.2);
  if (o.postes) for (const sx of [-1, 1]) { p.cilindro({ radio: 0.05, alto: H + 0.1, lados: 8, en: [sx * (W / 2), 0, 0], color: '#8a5a34' }); p.esfera({ radio: 0.08, en: [sx * (W / 2), H + 0.12, 0], lados: 8, color: '#f6c32c' }); }
  p.caja({ tam: [W - 0.2, hb + 0.06, 0.02], en: [0, H - hb / 2 - 0.1, 0], centro: true, color: tono(o.fondo, 0.8) });
  p.cartel({ texto: o.texto, tam: [W - 0.26, hb], en: [0, H - hb / 2 - 0.1, 0.012], fondo: o.fondo, colorTexto: o.colorTexto, borde: tono(o.fondo, 0.8), funde: true });
  p.cartel({ texto: o.texto, tam: [W - 0.26, hb], en: [0, H - hb / 2 - 0.1, -0.012], gira: 180, fondo: o.fondo, colorTexto: o.colorTexto, borde: tono(o.fondo, 0.8), funde: true });
  return p.fin();
});

registrar('atril', { mundo: M, desc: 'Atril de orador (1,15 m) con el tablero inclinado y un escudo delante; el orador se pone detrás (−Z). `texto` rotula el frente.', op: { color: MADERA, alto: 1.15, texto: '' } }, (o) => {
  const p = new Pieza('atril');
  const H = o.alto;
  p.caja({ tam: [0.62, 0.06, 0.5], en: [0, 0, 0], color: tono(o.color, 0.7) });
  p.caja({ tam: [0.5, H - 0.16, 0.36], en: [0, 0.06, 0], textura: tex.madera({ color: o.color }) });
  p.caja({ tam: [0.7, 0.05, 0.5], en: [0, H - 0.08, -0.02], gira: [-16, 0, 0], color: tono(o.color, 0.84) });
  if (o.texto) p.cartel({ texto: o.texto, tam: [0.4, 0.2], en: [0, H * 0.6, 0.184], fondo: '#2b3558', colorTexto: '#f6c32c' });
  else p.cilindro({ radio: 0.13, alto: 0.02, lados: 12, en: [0, H * 0.6, 0.18], gira: [90, 0, 0], color: '#f6c32c', emite: '#f6c32c', fuerza: 0.2 });
  return p.fin();
});

registrar('podio', { mundo: M, desc: 'Podio de ganadores de tres alturas (2,7 m de ancho) con los números 1, 2 y 3 al frente. Mira a +Z; el 1 en el centro (0,9 m de alto).', op: { color: '#e9e2cf', colorNumero: '#2b3558' } }, (o) => {
  const p = new Pieza('podio');
  [[0, 0.9, '1', '#f6c32c'], [-0.9, 0.6, '2', '#c9cfda'], [0.9, 0.4, '3', '#d08a4a']].forEach(([x, h, n, c]) => {
    p.caja({ tam: [0.9, h, 0.8], en: [x, 0, 0], color: o.color });
    p.caja({ tam: [0.94, 0.07, 0.84], en: [x, h - 0.03, 0], color: c });
    p.cartel({ texto: n, tam: [0.4, Math.min(0.34, h * 0.6)], en: [x, h * 0.45, 0.403], fondo: o.color, colorTexto: o.colorNumero, borde: o.color });
  });
  return p.fin();
});

registrar('banderines', { mundo: M, desc: 'Guirnalda de banderines triangulares a lo largo de X (`largo` 6 m) que cuelga `caida` m en el centro. El origen es la altura de los extremos: ponla alta (y de 3 a 5).', op: { largo: 6, n: 11, caida: 0.6, colores: ['#e23b3b', '#f6c32c', '#3d7fd9', '#4faa3c', '#ffffff'] } }, (o) => {
  const p = new Pieza('banderines');
  const L = o.largo, y = (x) => -o.caida * (1 - Math.pow((2 * x) / L, 2));
  const pts = []; for (let i = 0; i <= 12; i++) { const x = -L / 2 + (i * L) / 12; pts.push([x, y(x), 0]); }
  p.tubo({ puntos: pts, radio: 0.012, lados: 4, color: '#3f4254', tinta: false, sombra: false });
  for (let i = 0; i < o.n; i++) {
    const x = -L / 2 + ((i + 0.5) * L) / o.n, w = (L / o.n) * 0.42, pend = Math.atan((8 * o.caida * x) / (L * L)) / G;
    p.extrusion({ forma: [[-w, 0], [w, 0], [0, -w * 2.3]], fondo: 0.012, en: [x, y(x) - 0.01, 0], gira: [0, 0, pend], color: o.colores[i % o.colores.length] });
  }
  return p.fin();
});

registrar('maceta', { mundo: M, desc: 'Planta de interior en maceta (1,1 m): tiesto de barro y hojas grandes. `tipo`: "hojas" o "cactus".', op: { alto: 1.1, color: '#4faa3c', tiesto: '#c9683f', tipo: 'hojas', semilla: 1 } }, (o) => {
  const p = new Pieza('maceta');
  const H = o.alto, R = H * 0.17, ht = H * 0.3, r = azar(o.semilla);
  p.cilindro({ radio: R * 0.72, radio2: R, alto: ht, lados: 12, en: [0, 0, 0], color: o.tiesto });
  p.cilindro({ radio: R * 1.1, alto: ht * 0.18, lados: 12, en: [0, ht * 0.84, 0], color: tono(o.tiesto, 1.1) });
  p.cilindro({ radio: R * 0.95, alto: 0.01, lados: 12, en: [0, ht * 1.02, 0], color: '#5a4226', tinta: false, sombra: false });
  if (o.tipo === 'cactus') { p.cilindro({ radio: R * 0.5, alto: H * 0.5, lados: 9, en: [0, ht, 0], color: o.color }); p.esfera({ radio: R * 0.5, en: [0, ht + H * 0.5, 0], lados: 9, color: o.color, funde: true }); p.esfera({ radio: R * 0.2, en: [0, ht + H * 0.5 + R * 0.5, 0], lados: 6, color: '#ff5d9e' }); }
  else for (let i = 0; i < 9; i++) {
    // hojas: elipsoides aplastados que salen del tiesto, las de dentro más tiesas
    const az = (i / 9) * 360 * 2 + r.entre(-15, 15), dentro = i < 4, L = H * (dentro ? r.entre(0.55, 0.7) : r.entre(0.4, 0.55)), th = dentro ? r.entre(66, 82) : r.entre(34, 54);
    const d = [Math.cos(th * G) * Math.cos(az * G), Math.sin(th * G), -Math.cos(th * G) * Math.sin(az * G)];
    p.esfera({ radio: 0.5, lados: 8, en: [d[0] * L * 0.5, ht * 0.95 + d[1] * L * 0.5, d[2] * L * 0.5], gira: [0, az, th], escala: [L, 0.03, L * 0.3], color: tono(o.color, 0.86 + (i % 3) * 0.1) });
  }
  return p.fin();
});

registrar('vela', { mundo: M, desc: 'Vela encendida en palmatoria (0,3 m): la llama emite, parpadea y da un charco de luz pequeño. `luz: false` la deja sin luz puntual.', op: { alto: 0.3, color: '#fff3d6', luz: true, fuerza: 0.6, alcance: 3.5 } }, (o) => {
  const p = new Pieza('vela');
  const H = o.alto;
  p.cilindro({ radio: 0.09, radio2: 0.11, alto: 0.025, lados: 12, en: [0, 0, 0], color: '#c9962f' });
  p.cilindro({ radio: 0.035, alto: H * 0.75, lados: 8, en: [0, 0.025, 0], color: o.color });
  const ll = p.parte('llama', { en: [0, 0.03 + H * 0.75, 0] });
  ll.torno({ perfil: [[0.001, 0], [0.028, 0.03], [0.022, 0.07], [0.001, 0.12]], lados: 7, emite: '#ffb347', fuerza: 3.4, tinta: false, sombra: false });
  if (o.luz) p.luz({ en: [0, H + 0.12, 0.05], color: '#ffb35a', fuerza: o.fuerza, alcance: o.alcance, parpadea: 0.2 });
  p.anima((t, g) => { const l = g.userData.partes.llama; if (l) { l.scale.set(1 + 0.1 * Math.sin(t * 17), 1 + 0.16 * Math.sin(t * 11 + 1), 1); l.rotation.z = 0.1 * Math.sin(t * 9); } });
  return p.fin();
});
