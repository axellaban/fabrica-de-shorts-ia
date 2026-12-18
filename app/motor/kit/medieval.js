// Kit · mundo antiguo y medieval.
// Convenios: metros; cada pieza apoyada en y = 0 y centrada en x/z, mirando a +Z (lo que cuelga de una pared lleva su
// espalda en z = 0). Arquitectura grande = tinta 'edificio' (sin línea contra el suelo); lo demás, 'objeto'.
import { Pieza } from '../src/ayudas.js';
import { tex, texturaPropia } from '../src/pintura.js';
import { registrar, hacer } from '../src/registro.js';
import { tono, mezclaColor, azar } from '../src/util.js';

const M = 'medieval';
const G = 180 / Math.PI;
const HIERRO = '#4a4a60', MADERA = '#a9703c', MADERA_OSC = '#6e4a2c', ORO = '#f2c230', PIEDRA = '#bdb8ae', LLAMA = '#ffb347', CUERDA = '#d9c9a0';

// ---------------------------------------------------------------------------------------------------------------------
// Ayudas del fichero
// ---------------------------------------------------------------------------------------------------------------------
/** Llamas que emiten (sin tinta), con la base en el origen de `q`. k = tamaño; n = lenguas (1 a 3). */
function llamas(q, k = 1, n = 1) {
  const perfil = (s) => [[0, 0], [0.11 * s, 0.08 * s], [0.1 * s, 0.2 * s], [0.045 * s, 0.36 * s], [0, 0.48 * s]];
  q.torno({ perfil: perfil(k), lados: 8, emite: LLAMA, fuerza: 3.2, tinta: false, sombra: false });
  if (n > 1) q.torno({ perfil: perfil(k * 0.62), lados: 7, en: [0.1 * k, 0, 0.04 * k], emite: '#ff8a3c', fuerza: 3, tinta: false, sombra: false });
  if (n > 2) q.torno({ perfil: perfil(k * 0.5), lados: 7, en: [-0.09 * k, 0, -0.05 * k], emite: '#ffd27a', fuerza: 3.4, tinta: false, sombra: false });
}
/** Animación de una parte «llama»: baila con el tiempo (función pura de t). */
const baila = (nombre) => (t, g) => {
  const l = g.userData.partes[nombre]; if (!l) return;
  l.scale.set(1 + 0.08 * Math.sin(t * 17), 1 + 0.14 * Math.sin(t * 11 + 1), 1 + 0.08 * Math.sin(t * 13));
  l.rotation.z = 0.08 * Math.sin(t * 9);
};
/** Rueda de carro con el eje en Z y el centro en el origen de `q` (para girarla: rotation.z). */
function rueda(q, { radio = 0.5, ancho = 0.1, color = MADERA, llanta = HIERRO, radios = 4 } = {}) {
  q.cilindro({ radio, alto: ancho, centro: true, gira: [90, 0, 0], lados: 18, color: llanta });
  q.cilindro({ radio: radio * 0.85, alto: ancho * 1.14, centro: true, gira: [90, 0, 0], lados: 18, color });
  for (let i = 0; i < radios; i++) q.caja({ tam: [radio * 0.13, radio * 1.6, ancho * 1.34], centro: true, gira: [0, 0, (i * 180) / radios], color: tono(color, 0.7) });
  q.cilindro({ radio: radio * 0.2, alto: ancho * 1.75, centro: true, gira: [90, 0, 0], lados: 10, color: llanta });
}
/** Columna clásica en (x, z): basa, fuste con estrías pintadas y capitel. */
function fuste(p, x, z, alto, radio, color) {
  const circ = 2 * Math.PI * radio;
  const estrias = texturaPropia(`estrias:${color}:${radio.toFixed(2)}`, [circ / 4, 1], 128, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { const x0 = (i * w) / 4; g.fillStyle = tono(color, 0.8); g.fillRect(x0, 0, w / 16, h); g.fillStyle = tono(color, 1.1); g.fillRect(x0 + w / 16, 0, w / 16, h); }
  });
  p.caja({ tam: [radio * 3, 0.18, radio * 3], en: [x, 0, z], color: tono(color, 0.93) });
  p.cilindro({ radio: radio * 1.28, alto: 0.14, en: [x, 0.18, z], lados: 14, color });
  p.cilindro({ radio, radio2: radio * 0.86, alto: alto - 0.66, en: [x, 0.32, z], lados: 14, textura: estrias });
  p.cilindro({ radio: radio * 0.9, radio2: radio * 1.32, alto: 0.16, en: [x, alto - 0.34, z], lados: 14, color });
  p.caja({ tam: [radio * 3, 0.18, radio * 3], en: [x, alto - 0.18, z], color: tono(color, 0.93) });
}
/** Arco apuntado (gótico) de ancho w que arranca a la altura hs: lista de puntos de izquierda a derecha. */
function ojiva(w, hs, n = 8) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * (Math.PI / 3); pts.push([w / 2 + w * Math.cos(a), hs + w * Math.sin(a)]); }
  for (let i = 1; i <= n; i++) { const a = Math.PI / 3 - (i / n) * (Math.PI / 3); pts.push([-w / 2 + w * Math.cos(a), hs + w * Math.sin(a)]); }
  return pts;
}

// ---------------------------------------------------------------------------------------------------------------------
// Fortificación
// ---------------------------------------------------------------------------------------------------------------------
registrar('muralla', { mundo: M, desc: 'Lienzo de muralla de sillares con almenas (12 × 6 m, 1,6 de grueso), centrado, mira a +Z. Con puerta: true abre un arco de anchoPuerta × altoPuerta donde encaja la pieza «puerta».', op: { largo: 12, alto: 6, grosor: 1.6, color: PIEDRA, almenas: true, puerta: false, anchoPuerta: 3, altoPuerta: 4, adornos: true, escudo: '#c0392b' } }, (o) => {
  const p = new Pieza('muralla', { tinta: 'edificio' });
  const t = tex.sillares({ color: o.color });
  const huecos = o.puerta ? [{ x: 0, y: 0, ancho: o.anchoPuerta, alto: o.altoPuerta, arco: true }] : [];
  p.muro({ tam: [o.largo, o.alto, o.grosor], textura: t, huecos });
  p.caja({ tam: [o.largo + 0.2, 0.35, o.grosor + 0.3], en: [0, o.alto, 0], color: tono(o.color, 0.92) });
  if (o.almenas) {
    const n = Math.max(2, Math.round(o.largo / 1.4)), paso = o.largo / n;
    for (const z of [o.grosor / 2 - 0.1, -o.grosor / 2 + 0.1]) for (let i = 0; i < n; i++) p.caja({ tam: [paso * 0.55, 0.8, 0.5], en: [-o.largo / 2 + (i + 0.5) * paso, o.alto + 0.35, z], textura: t });
  }
  if (o.puerta) { // dovelas del arco, por las dos caras
    const r = o.anchoPuerta / 2, y1 = o.altoPuerta - r;
    for (const s of [1, -1]) {
      const z = s * (o.grosor / 2 + 0.02), pts = [];
      for (let i = 0; i <= 14; i++) { const a = Math.PI - (i / 14) * Math.PI; pts.push([Math.cos(a) * (r + 0.18), y1 + Math.sin(a) * (r + 0.18), z]); }
      p.tubo({ puntos: [[-r - 0.18, 0, z], ...pts, [r + 0.18, 0, z]], radio: 0.2, lados: 6, color: tono(o.color, 1.12), curva: false });
    }
    p.caja({ tam: [0.5, 0.6, o.grosor + 0.5], en: [0, o.altoPuerta + 0.02, 0], color: tono(o.color, 1.15) }); // clave
    const ke = Math.min(1, (o.alto - 0.62 - o.altoPuerta - 0.72) / 1.05);
    if (o.escudo && ke > 0.45) { // escudo de armas sobre la clave
      const ye = o.altoPuerta + 0.7, zf = o.grosor / 2, e = (pts) => pts.map(([x, y]) => [x * ke, y * ke]);
      p.extrusion({ forma: e([[-0.5, 1.05], [0.5, 1.05], [0.5, 0.4], [0, 0], [-0.5, 0.4]]), fondo: 0.1, en: [0, ye, zf + 0.04], color: ORO });
      p.extrusion({ forma: e([[-0.39, 0.95], [0.39, 0.95], [0.39, 0.44], [0, 0.13], [-0.39, 0.44]]), fondo: 0.06, en: [0, ye, zf + 0.09], color: o.escudo });
      p.extrusion({ forma: e([[-0.2, 0.5], [-0.2, 0.78], [-0.1, 0.66], [0, 0.82], [0.1, 0.66], [0.2, 0.78], [0.2, 0.5]]), fondo: 0.04, en: [0, ye, zf + 0.12], color: ORO });
    }
  }
  if (o.adornos) {
    const zf = o.grosor / 2 + 0.005, osc = '#2b2438', libre = o.puerta ? o.anchoPuerta / 2 + 1.2 : 0;
    const n = Math.max(2, Math.round(o.largo / 1.4)), paso = o.largo / n;
    for (let i = 0; i < n; i++) { const x = -o.largo / 2 + (i + 0.5) * paso; if (o.puerta && o.escudo && Math.abs(x) < 0.7) continue; p.caja({ tam: [paso * 0.34, 0.34, 0.05], en: [x, o.alto - 0.5, zf], color: osc }); }   // matacanes
    const ns = Math.max(1, Math.round(o.largo / 5));
    for (let i = 0; i < ns; i++) { // saeteras en cruz
      const x = -o.largo / 2 + ((i + 0.5) * o.largo) / ns;
      if (Math.abs(x) < libre) continue;
      p.caja({ tam: [0.13, 1.1, 0.05], en: [x, o.alto * 0.5, zf], color: osc }); p.caja({ tam: [0.5, 0.13, 0.05], en: [x, o.alto * 0.5 + 0.58, zf], color: osc, funde: true });
    }
  }
  return p.fin();
});

registrar('torre', { mundo: M, desc: 'Torre redonda de piedra con almenas, tejado cónico opcional y saeteras (radio 2,2 · alto 10 m). `cuadrada: true` la hace de planta cuadrada.', op: { radio: 2.2, alto: 10, color: PIEDRA, tejado: '#b5473a', conTejado: true, ventanas: 2, cuadrada: false, bandera: null } }, (o) => {
  const p = new Pieza('torre', { tinta: 'edificio' });
  const t = tex.sillares({ color: o.color, columnas: 3 }), R = o.radio, H = o.alto;
  if (o.cuadrada) {
    const L = R * 2;
    p.caja({ tam: [L, H, L], textura: t });
    p.caja({ tam: [L + 0.5, 0.9, L + 0.5], en: [0, H - 0.2, 0], textura: t });
    const n = 3, paso = (L + 0.5) / n;
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let i = 0; i < n; i++) {
      const u = -(L + 0.5) / 2 + (i + 0.5) * paso;
      p.caja({ tam: dx ? [0.45, 0.75, paso * 0.55] : [paso * 0.55, 0.75, 0.45], en: [dx ? dx * (L / 2 + 0.02) : u, H + 0.7, dz ? dz * (L / 2 + 0.02) : u], textura: t });
    }
    if (o.conTejado) p.cilindro({ radio: R * 1.2, radio2: 0.02, alto: R * 1.5, lados: 4, gira: 45, plana: true, en: [0, H + 0.7, 0], textura: tex.tejas({ color: o.tejado }) });
  } else {
    p.cilindro({ radio: R, alto: H, lados: 20, textura: t });
    p.cilindro({ radio: R * 1.14, alto: 0.9, lados: 20, en: [0, H - 0.2, 0], textura: t });
    const n = 10;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; p.caja({ tam: [R * 0.42, 0.7, 0.4], en: [Math.sin(a) * R * 1.02, H + 0.7, Math.cos(a) * R * 1.02], gira: a * G, textura: t }); }
    if (o.conTejado) {
      p.cilindro({ radio: R * 0.82, alto: 1.2, en: [0, H + 0.7, 0], textura: t });
      p.cilindro({ radio: R * 1.05, radio2: 0.02, alto: R * 2.1, lados: 20, en: [0, H + 1.9, 0], textura: tex.tejas({ color: o.tejado }) });
    }
  }
  for (let i = 0; i < o.ventanas; i++) p.caja({ tam: [0.35, 1.1, 0.2], en: [0, H * (0.45 + 0.28 * i), R - 0.06], color: '#2b2438' });
  if (o.bandera) {
    const y = H + (o.conTejado ? (o.cuadrada ? 0.7 + R * 1.5 : 1.9 + R * 2.1) : 1.4);
    p.cilindro({ radio: 0.04, alto: 1.8, en: [0, y - 0.1, 0], lados: 6, color: MADERA_OSC });
    p.plano({ tam: [1.1, 0.6], en: [0.57, y + 1.35, 0], color: o.bandera, dobleCara: true });
  }
  return p.fin();
});

registrar('puerta', { mundo: M, desc: 'Portón de madera de dos hojas con herrajes (3 × 4 m; encaja en el arco de «muralla»), mira a +Z. Para abrirlo hacia dentro: partes.hoja_izq.rotation.y = a y partes.hoja_der.rotation.y = -a (radianes), o la opción `abierta` en grados.', op: { ancho: 3, alto: 4, grosor: 0.16, color: '#9a6535', herraje: HIERRO, arco: true, abierta: 0 } }, (o) => {
  const p = new Pieza('puerta');
  const r = o.ancho / 2, y1 = o.arco ? o.alto - r : o.alto, t = tex.tablones({ color: o.color, tablas: 4, metros: 1.3 });
  for (const lado of [-1, 1]) {
    const h = p.parte(lado < 0 ? 'hoja_izq' : 'hoja_der', { en: [lado * r, 0, 0], gira: lado < 0 ? o.abierta : -o.abierta });
    const s = -lado, canto = s * (r - 0.02); // la bisagra en x = 0; la hoja se extiende hacia s
    const forma = [[0, 0], [canto, 0]];
    if (o.arco) { forma.push([canto, y1 + r - 0.01]); for (let i = 1; i <= 8; i++) { const a = Math.PI / 2 + s * (i / 8) * (Math.PI / 2); forma.push([s * r + r * Math.cos(a), y1 + r * Math.sin(a)]); } }
    else forma.push([canto, o.alto], [0, o.alto]);
    h.extrusion({ forma, fondo: o.grosor, textura: t });
    for (const y of [o.alto * 0.16, y1 * 0.82]) {
      h.caja({ tam: [r * 0.86, 0.16, o.grosor + 0.06], en: [s * r * 0.47, y, 0], color: o.herraje });
      for (const k of [0.2, 0.5, 0.8]) h.esfera({ radio: 0.045, en: [s * r * 0.86 * k + s * 0.04, y + 0.08, o.grosor / 2 + 0.04], lados: 8, color: tono(o.herraje, 1.5) });
    }
    const cx = s * (r - 0.32), cy = o.alto * 0.4, z = o.grosor / 2 + 0.05, aro = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; aro.push([cx + Math.cos(a) * 0.14, cy + Math.sin(a) * 0.14, z]); }
    h.tubo({ puntos: aro, radio: 0.028, lados: 6, cerrado: true, color: tono(o.herraje, 1.4) });
    h.caja({ tam: [0.12, 0.12, 0.05], en: [cx, cy + 0.1, o.grosor / 2], color: o.herraje });
  }
  return p.fin();
});

registrar('castillo', { mundo: M, desc: 'Castillo entero: recinto de murallas (26 × 22 m) con cuatro torres, puerta con portón al frente (+Z) y torre del homenaje. Para un fondo o un plano general; el patio queda libre.', op: { ancho: 26, fondo: 22, alto: 7, color: PIEDRA, tejado: '#b5473a', homenaje: true, bandera: '#c0392b' } }, (o) => {
  const p = new Pieza('castillo', { tinta: 'edificio' });
  const W = o.ancho, D = o.fondo, rt = 2.3, m = (largo, extra) => hacer('muralla', { largo, alto: o.alto, color: o.color, ...extra });
  p.pon(m(W - rt * 1.4, { puerta: true }), { en: [0, 0, D / 2] });
  p.pon(hacer('puerta'), { en: [0, 0, D / 2] });
  p.pon(m(W - rt * 1.4), { en: [0, 0, -D / 2], gira: 180 });
  p.pon(m(D - rt * 1.4), { en: [W / 2, 0, 0], gira: 90 });
  p.pon(m(D - rt * 1.4), { en: [-W / 2, 0, 0], gira: -90 });
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) p.pon(hacer('torre', { radio: rt, alto: o.alto + 3.6, color: o.color, tejado: o.tejado, bandera: sz > 0 ? o.bandera : null }), { en: [(sx * W) / 2, 0, (sz * D) / 2] });
  if (o.homenaje) p.pon(hacer('torre', { cuadrada: true, radio: 3.4, alto: o.alto * 1.9, color: tono(o.color, 1.04), tejado: o.tejado, ventanas: 3, bandera: o.bandera }), { en: [0, 0, -D * 0.14] });
  for (const sx of [-1, 1]) p.pon(hacer('estandarte', { color: o.bandera, emblema: 'corona' }), { en: [sx * 3.4, o.alto - 0.9, D / 2 + 0.82] });
  return p.fin();
});

// ---------------------------------------------------------------------------------------------------------------------
// Casas y construcciones
// ---------------------------------------------------------------------------------------------------------------------
registrar('casa', { mundo: M, desc: 'Casa medieval de entramado de madera con tejado a dos aguas, puerta, ventanas y chimenea (5 × 4,4 m; alero a 2,8 m por piso). La fachada mira a +Z. Cambia con `semilla`; `luces: true` enciende las ventanas.', op: { ancho: 5, fondo: 4.4, alto: 2.8, pisos: 1, color: '#f2e4c6', madera: MADERA_OSC, tejado: '#bf4a38', cubierta: 'tejas', chimenea: true, luces: false, semilla: 1 } }, (o) => {
  const p = new Pieza('casa', { tinta: 'edificio' });
  const r = azar(o.semilla + 17);
  const W = o.ancho, D = o.fondo, h1 = o.alto, dos = o.pisos > 1, vuelo = dos ? 0.36 : 0;
  const Wt = W + vuelo, Dt = D + vuelo, H = h1 * (dos ? 2 : 1), hr = Dt * 0.5;
  const yeso = tex.enlucido({ color: o.color }), mad = o.madera;
  p.caja({ tam: [W, h1, D], textura: yeso });
  if (dos) p.caja({ tam: [Wt, h1, Dt], en: [0, h1, 0], textura: yeso });
  p.extrusion({ forma: [[-Dt / 2, 0], [Dt / 2, 0], [0, hr]], fondo: Wt, en: [0, H, 0], gira: 90, textura: yeso, funde: true });
  // tejado: dos faldones con alero y cumbrera
  const paja = o.cubierta === 'paja', alero = 0.45, fi = Math.atan2(hr, Dt / 2), media = (Dt / 2 + alero) / 2, L = (Dt / 2 + alero) / Math.cos(fi);
  const cub = paja ? tex.paja() : tex.tejas({ color: o.tejado });
  for (const s of [1, -1]) p.caja({ tam: [Wt + alero * 2, paja ? 0.3 : 0.16, L + 0.12], centro: true, en: [0, H + hr - media * Math.tan(fi) + 0.1, s * media], gira: [fi * G, s > 0 ? 0 : 180, 0], textura: cub });
  p.cilindro({ radio: paja ? 0.2 : 0.12, alto: Wt + alero * 2 + 0.06, centro: true, en: [0, H + hr + 0.14, 0], gira: [0, 0, 90], lados: 8, color: paja ? '#b8923f' : tono(o.tejado, 0.78) });
  // entramado de la fachada
  const viga = (x0, y0, x1, y1, z) => p.caja({ tam: [Math.hypot(x1 - x0, y1 - y0), 0.17, 0.07], centro: true, en: [(x0 + x1) / 2, (y0 + y1) / 2, z], gira: [0, 0, Math.atan2(y1 - y0, x1 - x0) * G], color: mad });
  const ventana = (cx, cy, z, a) => {
    p.caja({ tam: [a + 0.16, a + 0.16, 0.05], en: [cx, cy - a / 2 - 0.08, z], color: mad });
    p.caja({ tam: [a, a, 0.05], en: [cx, cy - a / 2, z + 0.02], ...(o.luces ? { color: '#ffd98a', emite: '#ffc45e', fuerza: 1.5 } : { color: '#3b5a94' }) });
    p.caja({ tam: [a, 0.05, 0.05], en: [cx, cy - 0.025, z + 0.04], color: mad }); p.caja({ tam: [0.05, a, 0.05], en: [cx, cy - a / 2, z + 0.04], color: mad });
    if (r() < 0.45) { p.caja({ tam: [a + 0.14, 0.14, 0.18], en: [cx, cy - a / 2 - 0.24, z + 0.1], color: tono(mad, 1.3) }); for (let i = 0; i < 4; i++) p.esfera({ radio: 0.07, en: [cx - a / 2 + 0.1 + (i * (a - 0.2)) / 3, cy - a / 2 - 0.07, z + 0.1], lados: 6, color: i % 2 ? '#e8455a' : '#f2c230' }); }
  };
  const fachada = (Wp, Dp, y0, baja) => {
    const z = Dp / 2 + 0.03, x0 = -Wp / 2 + 0.085, x1 = Wp / 2 - 0.085, vanos = Math.max(2, Math.round(Wp / 1.7)), av = (x1 - x0) / vanos;
    viga(-Wp / 2, y0 + 0.085, Wp / 2, y0 + 0.085, z); viga(-Wp / 2, y0 + h1 - 0.085, Wp / 2, y0 + h1 - 0.085, z);
    for (let i = 0; i <= vanos; i++) viga(x0 + av * i, y0 + 0.17, x0 + av * i, y0 + h1 - 0.17, z);
    const iPuerta = baja ? r.entero(0, vanos - 1) : -1;
    for (let i = 0; i < vanos; i++) {
      const cx = x0 + av * (i + 0.5);
      if (i === iPuerta) {
        const ap = Math.min(1.05, av - 0.34);
        p.caja({ tam: [ap, 2.0, 0.08], en: [cx, 0, z], textura: tex.tablones({ color: tono(mad, 1.45), tablas: 3, metros: 1 }) });
        viga(cx - ap / 2 - 0.085, 2.08, cx + ap / 2 + 0.085, 2.08, z);
        p.esfera({ radio: 0.055, en: [cx + ap * 0.32, 1.0, z + 0.07], lados: 8, color: ORO });
        p.caja({ tam: [ap + 0.5, 0.1, 0.5], en: [cx, 0, z + 0.25], color: tono(PIEDRA, 0.95) }); // escalón
      } else if (r() < 0.62) ventana(cx, y0 + h1 * 0.66, z, Math.min(0.85, av - 0.5));
      else if (r() < 0.5) viga(cx - av / 2 + 0.085, y0 + 0.17, cx + av / 2 - 0.085, y0 + h1 - 0.17, z);
      else viga(cx - av / 2 + 0.085, y0 + h1 - 0.17, cx + av / 2 - 0.085, y0 + 0.17, z);
    }
  };
  fachada(W, D, 0, true);
  if (dos) fachada(Wt, Dt, h1, false);
  // costados: durmiente, carrera, postes y pendolón del hastial
  const costado = (Wp, Dp, y0) => { for (const sx of [-1, 1]) { const x = sx * (Wp / 2 + 0.02); p.caja({ tam: [0.07, 0.17, Dp], en: [x, y0, 0], color: mad }); p.caja({ tam: [0.07, 0.17, Dp], en: [x, y0 + h1 - 0.17, 0], color: mad }); for (const z of [-Dp / 2 + 0.085, 0, Dp / 2 - 0.085]) p.caja({ tam: [0.07, h1 - 0.34, 0.17], en: [x, y0 + 0.17, z], color: mad }); } };
  costado(W, D, 0); if (dos) costado(Wt, Dt, h1);
  for (const sx of [-1, 1]) { p.caja({ tam: [0.07, hr - 0.5, 0.17], en: [sx * (Wt / 2 + 0.02), H, 0], color: mad }); p.caja({ tam: [0.07, 0.17, Dt * 0.5], en: [sx * (Wt / 2 + 0.02), H + hr * 0.42, 0], color: mad }); }
  if (o.chimenea) {
    const sx = r.signo(), yc = H + hr * 0.25;
    p.caja({ tam: [0.62, hr * 0.85 + 0.6, 0.62], en: [sx * Wt * 0.27, yc, -Dt * 0.17], textura: tex.ladrillo({ metros: 1.1 }) });
    p.caja({ tam: [0.78, 0.13, 0.78], en: [sx * Wt * 0.27, yc + hr * 0.85 + 0.6, -Dt * 0.17], color: tono(PIEDRA, 0.9) });
  }
  return p.fin();
});

registrar('choza', { mundo: M, desc: 'Choza redonda de adobe con tejado cónico de paja y puerta oscura al frente (+Z). Radio 1,8 · alto 3,8 m.', op: { radio: 1.8, alto: 1.7, color: '#dcbd8c', semilla: 1 } }, (o) => {
  const p = new Pieza('choza', { tinta: 'edificio' });
  const R = o.radio;
  p.cilindro({ radio: R, alto: o.alto, lados: 16, textura: tex.enlucido({ color: o.color, semilla: o.semilla }) });
  p.cilindro({ radio: R * 1.28, radio2: 0.06, alto: R * 1.2, lados: 16, en: [0, o.alto - 0.12, 0], textura: tex.paja() });
  p.cilindro({ radio: 0.16, alto: 0.3, en: [0, o.alto + R * 1.2 - 0.3, 0], lados: 8, color: '#b8923f' });
  const hp = Math.min(1.5, o.alto - 0.15), arco = [[-0.42, 0], [0.42, 0], [0.42, hp - 0.42]];
  for (let i = 1; i < 8; i++) { const a = (i / 8) * Math.PI; arco.push([0.42 * Math.cos(a), hp - 0.42 + 0.42 * Math.sin(a)]); }
  arco.push([-0.42, hp - 0.42]);
  p.extrusion({ forma: arco, fondo: 0.12, en: [0, 0, R - 0.02], color: '#3a2a30' });
  p.caja({ tam: [0.36, 0.36, 0.1], en: [R * 0.72, o.alto * 0.5, R * 0.69], gira: 46, color: '#3a2a30' });
  return p.fin();
});

registrar('molino', { mundo: M, desc: 'Molino de viento de torre encalada con caperuza y cuatro aspas que giran solas (alto ~9 m). Las aspas miran a +Z; `velocidad` en vueltas por segundo (0 = paradas); partes.aspas.', op: { alto: 7, color: '#f3ead7', tejado: '#8a5a33', velocidad: 0.12 } }, (o) => {
  const p = new Pieza('molino', { tinta: 'edificio' });
  const H = o.alto;
  p.cilindro({ radio: 2.3, radio2: 1.7, alto: H, lados: 18, textura: tex.enlucido({ color: o.color }) });
  p.cilindro({ radio: 2.0, radio2: 0.1, alto: 2.0, lados: 18, en: [0, H, 0], textura: tex.tablones({ color: o.tejado, metros: 1.2 }) });
  p.caja({ tam: [0.95, 1.9, 0.14], en: [0, 0, 2.27], gira: [-5, 0, 0], textura: tex.tablones({ color: MADERA, tablas: 3, metros: 1 }) });
  p.caja({ tam: [0.55, 0.7, 0.12], en: [0, H * 0.52, 2.0], gira: [-5, 0, 0], color: '#3b5a94' });
  p.cilindro({ radio: 0.16, alto: 1.0, centro: true, en: [0, H - 0.5, 1.9], gira: [90, 0, 0], lados: 10, color: MADERA_OSC });
  const a = p.parte('aspas', { en: [0, H - 0.5, 2.45] });
  a.cilindro({ radio: 0.3, alto: 0.25, centro: true, gira: [90, 0, 0], lados: 10, color: MADERA_OSC });
  for (let i = 0; i < 4; i++) {
    const ang = i * 90, c = Math.cos((ang * Math.PI) / 180), s = Math.sin((ang * Math.PI) / 180);
    a.caja({ tam: [0.14, 4.3, 0.1], en: [0, 0, 0.08], gira: [0, 0, ang], color: MADERA_OSC });
    a.caja({ tam: [1.0, 3.3, 0.04], en: [c * 0.55 - s * 0.85, s * 0.55 + c * 0.85, 0.06], gira: [0, 0, ang], textura: tex.tela({ color: '#efe6d0', color2: '#d6c9a8', rayas: 3, metros: 1 }) });
  }
  if (o.velocidad) p.anima((t, g) => { g.userData.partes.aspas.rotation.z = -t * o.velocidad * Math.PI * 2; });
  return p.fin();
});

registrar('tienda', { mundo: M, desc: 'Tienda de campaña de pabellón, de rayas, con entrada al frente (+Z) y banderín (radio 1,7 · alto 3,2 m).', op: { radio: 1.7, alto: 3.2, color: '#f3e8cf', color2: '#c0392b' } }, (o) => {
  const p = new Pieza('tienda');
  const R = o.radio, hp = 1.5, vueltas = Math.max(4, Math.round((2 * Math.PI * R) / 1.5));
  const tela = tex.tela({ color: o.color, color2: o.color2, rayas: 2, metros: (2 * Math.PI * R) / vueltas });
  p.cilindro({ radio: R, alto: hp, lados: 14, textura: tela });
  p.cilindro({ radio: R * 1.14, radio2: 0.07, alto: o.alto - hp, lados: 14, en: [0, hp - 0.03, 0], textura: tela });
  p.cilindro({ radio: R * 1.15, alto: 0.16, lados: 14, en: [0, hp - 0.14, 0], color: o.color2 });
  p.extrusion({ forma: [[-0.5, 0], [0.5, 0], [0.1, hp - 0.12], [-0.1, hp - 0.12]], fondo: 0.08, en: [0, 0, R - 0.01], color: '#3a2a35' });
  for (const s of [-1, 1]) p.extrusion({ forma: [[s * 0.5, 0], [s * 0.86, 0], [s * 0.1, hp - 0.12]], fondo: 0.05, en: [0, 0, R + 0.03], color: tono(o.color, 0.9) });
  p.cilindro({ radio: 0.03, alto: 0.7, en: [0, o.alto - 0.1, 0], lados: 6, color: MADERA_OSC });
  p.esfera({ radio: 0.09, en: [0, o.alto + 0.62, 0], lados: 8, color: ORO });
  p.extrusion({ forma: [[0, 0], [0.62, 0.14], [0, 0.3]], fondo: 0.02, en: [0.03, o.alto + 0.2, 0], color: o.color2 });
  return p.fin();
});

registrar('puente', { mundo: M, desc: 'Puente de piedra de un arco con pretiles y rampas (vano de 7 m + 3,5 m de rampa a cada lado; 3 de ancho; tablero a 2,2 m). Se cruza a lo largo de X; el arco se ve desde +Z. Los actores suben con `anda` a y = alto.', op: { largo: 7, ancho: 3, alto: 2.2, color: PIEDRA, rampas: 3.5 } }, (o) => {
  const p = new Pieza('puente', { tinta: 'edificio' });
  const L = o.largo, A = o.ancho, H = o.alto, t = tex.sillares({ color: o.color }), rr = Math.min(L / 2 - 0.8, H - 0.7), vano = rr * 2;
  for (const s of [1, -1]) {
    const z = s * (A / 2 - 0.2);
    p.muro({ tam: [L, H + 0.8, 0.4], en: [0, 0, z], textura: t, huecos: [{ x: 0, y: 0, ancho: vano, alto: rr + 0.3, arco: true }] });
    p.caja({ tam: [L + 0.1, 0.13, 0.52], en: [0, H + 0.8, z], color: tono(o.color, 1.1) });
    const pts = []; for (let i = 0; i <= 12; i++) { const a = Math.PI - (i / 12) * Math.PI; pts.push([Math.cos(a) * (rr + 0.14), 0.3 + Math.sin(a) * (rr + 0.14), z + s * 0.21]); }
    p.tubo({ puntos: [[-rr - 0.14, 0, z + s * 0.21], ...pts, [rr + 0.14, 0, z + s * 0.21]], radio: 0.14, lados: 6, color: tono(o.color, 1.13), curva: false });
    if (o.rampas) for (const sx of [1, -1]) {
      p.extrusion({ forma: [[sx * L / 2, H], [sx * (L / 2 + o.rampas), 0], [sx * (L / 2 + o.rampas), 0.55], [sx * L / 2, H + 0.8]], fondo: 0.4, en: [0, 0, z], textura: t });
    }
  }
  p.caja({ tam: [L, 0.3, A - 0.8], en: [0, H - 0.3, 0], textura: tex.adoquin({ color: tono(o.color, 0.9) }) });
  for (const sx of [1, -1]) {
    p.caja({ tam: [(L - vano) / 2, H - 0.3, A - 0.8], en: [sx * (vano / 2 + (L - vano) / 4), 0, 0], textura: t });
    if (o.rampas) p.extrusion({ forma: [[sx * L / 2, 0], [sx * (L / 2 + o.rampas), 0], [sx * L / 2, H]], fondo: A - 0.8, en: [0, 0, 0], textura: tex.adoquin({ color: tono(o.color, 0.9) }) });
  }
  return p.fin();
});

registrar('pozo', { mundo: M, desc: 'Pozo de piedra con brocal, torno, cuerda, cubo y tejadillo (radio 0,8 · alto 2,9 m).', op: { radio: 0.8, alto: 0.85, color: PIEDRA, tejado: '#bf4a38', conTejado: true } }, (o) => {
  const p = new Pieza('pozo');
  const R = o.radio, h = o.alto, xp = R * 1.08 + 0.09;
  p.cilindro({ radio: R, alto: h, lados: 14, textura: tex.sillares({ color: o.color, columnas: 3, filas: 3, metros: 1.5 }) });
  p.cilindro({ radio: R * 1.09, alto: 0.13, lados: 14, en: [0, h, 0], color: tono(o.color, 1.1) });
  p.cilindro({ radio: R * 0.78, alto: 0.02, lados: 14, en: [0, h + 0.125, 0], color: '#22335e' });
  for (const s of [-1, 1]) p.caja({ tam: [0.15, 2.25, 0.15], en: [s * xp, 0, 0], color: MADERA_OSC });
  p.cilindro({ radio: 0.07, alto: xp * 2 + 0.5, centro: true, en: [0.1, 1.85, 0], gira: [0, 0, 90], lados: 8, color: MADERA });
  p.tubo({ puntos: [[xp + 0.34, 1.85, 0], [xp + 0.34, 1.6, 0], [xp + 0.56, 1.6, 0]], radio: 0.03, lados: 6, curva: false, color: HIERRO });
  p.cilindro({ radio: 0.022, alto: 0.62, en: [0, 1.22, 0], lados: 6, color: CUERDA });
  p.torno({ perfil: [[0.001, 0], [0.13, 0], [0.17, 0.26], [0.15, 0.26], [0.12, 0.04], [0.001, 0.04]], lados: 10, en: [0, 0.98, 0], color: MADERA });
  p.cilindro({ radio: 0.165, alto: 0.04, en: [0, 1.12, 0], lados: 10, color: HIERRO });
  if (o.conTejado) {
    const tj = tex.tejas({ color: o.tejado, metros: 1.1 }), fi = Math.atan2(0.55, 0.75), Ls = 0.95 / Math.cos(fi);
    p.extrusion({ forma: [[-0.72, 0], [0.72, 0], [0, 0.53]], fondo: xp * 2 + 0.1, en: [0, 2.25, 0], gira: 90, color: tono(MADERA, 1.1) });
    for (const s of [1, -1]) p.caja({ tam: [xp * 2 + 0.7, 0.1, Ls], centro: true, en: [0, 2.25 + 0.55 - 0.475 * Math.tan(fi) + 0.07, s * 0.475], gira: [fi * G, s > 0 ? 0 : 180, 0], textura: tj });
  }
  return p.fin();
});

registrar('templo', { mundo: M, desc: 'Templo clásico: gradas, columnas estriadas, frontón y tejado (9 × 12 m, ~8 de alto). El frontón mira a +Z.', op: { ancho: 9, fondo: 12, alto: 5, columnas: 6, color: '#ece6da', tejado: '#c8573a' } }, (o) => {
  const p = new Pieza('templo', { tinta: 'edificio' });
  const W = o.ancho, D = o.fondo, c = o.color, yb = 0.75, rc = 0.36;
  for (let i = 0; i < 3; i++) p.caja({ tam: [W + 1.8 - i * 0.6, 0.25, D + 1.8 - i * 0.6], en: [0, i * 0.25, 0], textura: tex.marmol({ color: tono(c, 0.97 - i * 0.02 + 0.04) }) });
  p.caja({ tam: [W - 2.6, o.alto, D - 2.8], en: [0, yb, 0], textura: tex.marmol({ color: tono(c, 0.9) }) });
  p.caja({ tam: [1.5, o.alto * 0.62, 0.2], en: [0, yb, D / 2 - 1.35], color: '#3a2a35' });
  const n = o.columnas, nl = Math.max(2, Math.round(D / 2.2));
  const sub = new Pieza('columnata', { tinta: 'edificio' });
  for (let i = 0; i < n; i++) for (const z of [D / 2 - 0.6, -D / 2 + 0.6]) fuste(sub, -W / 2 + 0.6 + (i * (W - 1.2)) / (n - 1), z, o.alto, rc, c);
  for (let j = 1; j < nl; j++) for (const x of [-W / 2 + 0.6, W / 2 - 0.6]) fuste(sub, x, -D / 2 + 0.6 + (j * (D - 1.2)) / nl, o.alto, rc, c);
  p.pon(sub.fin(), { en: [0, yb, 0] });
  const ye = yb + o.alto, hf = W * 0.17, fi = Math.atan2(hf, W / 2 + 0.25), Ls = (W / 2 + 0.5) / Math.cos(fi);
  p.caja({ tam: [W, 0.35, D], en: [0, ye, 0], color: c });
  p.caja({ tam: [W + 0.2, 0.3, D + 0.2], en: [0, ye + 0.35, 0], color: tono(c, 0.92) });
  p.tejado({ tam: [W + 0.2, hf, D + 0.2], en: [0, ye + 0.65, 0], color: c });
  p.extrusion({ forma: [[-W * 0.36, 0.12], [W * 0.36, 0.12], [0, hf * 0.78]], fondo: 0.08, en: [0, ye + 0.65, D / 2 + 0.11], color: mezclaColor(c, '#4f7fd0', 0.55) });
  for (const s of [1, -1]) p.caja({ tam: [D + 0.7, 0.14, Ls], centro: true, en: [s * (W / 2 + 0.5) / 2, ye + 0.65 + hf - ((W / 2 + 0.5) / 2) * Math.tan(fi) + 0.1, 0], gira: [fi * G, s * 90, 0], textura: tex.tejas({ color: o.tejado }) });
  return p.fin();
});

registrar('columna', { mundo: M, desc: 'Columna clásica de mármol con basa, fuste estriado y capitel (4 m). `rota: true` la deja partida a media altura.', op: { alto: 4, radio: 0.34, color: '#ece6da', rota: false } }, (o) => {
  const p = new Pieza('columna');
  if (!o.rota) { fuste(p, 0, 0, o.alto, o.radio, o.color); return p.fin(); }
  const h = o.alto * 0.42, R = o.radio;
  p.caja({ tam: [R * 3, 0.18, R * 3], color: tono(o.color, 0.93) });
  p.cilindro({ radio: R * 1.28, alto: 0.14, en: [0, 0.18, 0], lados: 14, color: o.color });
  p.cilindro({ radio: R, radio2: R * 0.94, alto: h, en: [0, 0.32, 0], lados: 14, color: o.color });
  p.caja({ tam: [0.3, 0.2, 0.26], en: [-R * 2.4, 0, 0.5], gira: [0, 25, 8], color: tono(o.color, 0.92) });
  p.caja({ tam: [0.2, 0.14, 0.18], en: [-R * 1.2, 0, 0.95], gira: 60, color: tono(o.color, 0.96) });
  p.cilindro({ radio: R * 0.9, alto: 1.1, centro: true, en: [R * 3.2, R * 0.9, 0.3], gira: [90, 35, 0], lados: 12, color: o.color });
  return p.fin();
});

registrar('piramide', { mundo: M, desc: 'Pirámide de bloques de piedra (base 30 m · alto 19 m): para fondos del mundo antiguo. `escalones` > 0 la hace escalonada.', op: { base: 30, alto: 19, color: '#e3c47c', escalones: 0 } }, (o) => {
  const p = new Pieza('piramide', { tinta: 'edificio' });
  const t = tex.sillares({ color: o.color, junta: tono(o.color, 0.62), filas: 4, columnas: 2, metros: 5 });
  if (o.escalones > 0) { const n = o.escalones; for (let i = 0; i < n; i++) { const k = 1 - i / n; p.caja({ tam: [o.base * k, o.alto / n, o.base * k], en: [0, (i * o.alto) / n, 0], textura: t }); } }
  else p.cilindro({ radio: o.base / Math.SQRT2, radio2: 0.01, alto: o.alto, lados: 4, gira: 45, plana: true, textura: t });
  return p.fin();
});

registrar('obelisco', { mundo: M, desc: 'Obelisco de piedra con la punta dorada (alto 8 m).', op: { alto: 8, color: '#d9b98a' } }, (o) => {
  const p = new Pieza('obelisco', { tinta: 'edificio' });
  p.caja({ tam: [1.7, 0.5, 1.7], color: tono(o.color, 0.9) });
  p.cilindro({ radio: 0.78, radio2: 0.48, alto: o.alto - 1.3, lados: 4, gira: 45, plana: true, en: [0, 0.5, 0], color: o.color });
  p.cilindro({ radio: 0.48, radio2: 0.01, alto: 0.8, lados: 4, gira: 45, plana: true, en: [0, o.alto - 0.8, 0], color: ORO, emite: ORO, fuerza: 0.25 });
  for (let i = 0; i < 5; i++) p.caja({ tam: [0.34, 0.22, 0.04], en: [0, 1.4 + i * 0.95, 0.5 - i * 0.03], color: tono(o.color, 0.68) });
  return p.fin();
});

registrar('estatua', { mundo: M, desc: 'Estatua de piedra sobre pedestal: un personaje de cabeza redonda con la espada en alto (3,2 m). Mira a +Z.', op: { color: '#cfcabf', alto: 3.2, espada: true } }, (o) => {
  const p = new Pieza('estatua');
  const c = o.color, k = o.alto / 3.2, y0 = 1.0 * k;
  p.caja({ tam: [1.2 * k, 0.2 * k, 1.2 * k], color: tono(c, 0.88) });
  p.caja({ tam: [0.95 * k, 0.65 * k, 0.95 * k], en: [0, 0.2 * k, 0], textura: tex.marmol({ color: tono(c, 0.96), metros: 2 }) });
  p.caja({ tam: [1.1 * k, 0.15 * k, 1.1 * k], en: [0, 0.85 * k, 0], color: tono(c, 0.88) });
  p.torno({ perfil: [[0.001, 0], [0.36 * k, 0], [0.3 * k, 0.5 * k], [0.24 * k, 1.1 * k], [0.16 * k, 1.28 * k], [0.001, 1.3 * k]], lados: 12, en: [0, y0, 0], color: c });
  p.esfera({ radio: 0.36 * k, en: [0, y0 + 1.58 * k, 0], lados: 14, color: tono(c, 1.04) });
  p.tubo({ puntos: [[-0.22 * k, y0 + 1.1 * k, 0], [-0.5 * k, y0 + 0.75 * k, 0.1 * k], [-0.3 * k, y0 + 0.5 * k, 0.22 * k]], radio: 0.055 * k, lados: 6, color: c });
  p.tubo({ puntos: [[0.22 * k, y0 + 1.1 * k, 0], [0.52 * k, y0 + 1.4 * k, 0.05 * k], [0.6 * k, y0 + 1.85 * k, 0.05 * k]], radio: 0.055 * k, lados: 6, color: c });
  if (o.espada) { p.caja({ tam: [0.07 * k, 0.9 * k, 0.03 * k], en: [0.6 * k, y0 + 1.85 * k, 0.05 * k], color: tono(c, 1.08) }); p.caja({ tam: [0.3 * k, 0.05 * k, 0.05 * k], en: [0.6 * k, y0 + 1.86 * k, 0.05 * k], color: tono(c, 0.85) }); }
  return p.fin();
});

// ---------------------------------------------------------------------------------------------------------------------
// Muebles y enseres
// ---------------------------------------------------------------------------------------------------------------------
registrar('trono', { mundo: M, desc: 'Trono dorado de respaldo alto con cojines rojos sobre una tarima de dos peldaños (2,2 m de ancho la tarima; 3 m de alto). Mira a +Z; el asiento queda a y ≈ 1,05 (con tarima).', op: { alto: 2.6, ancho: 1.15, color: '#b3202c', oro: ORO, tarima: true } }, (o) => {
  const p = new Pieza('trono');
  const W = o.ancho, y0 = o.tarima ? 0.42 : 0, hr = o.alto - 0.55;
  if (o.tarima) { p.caja({ tam: [2.3, 0.21, 1.9], en: [0, 0, 0.15], textura: tex.marmol({ color: '#d8d2c8', metros: 2 }) }); p.caja({ tam: [1.8, 0.21, 1.4], en: [0, 0.21, 0], textura: tex.marmol({ color: '#e6e0d6', metros: 2 }) }); p.caja({ tam: [0.8, 0.012, 1.0], en: [0, 0.21, 0.72], color: o.color }); p.caja({ tam: [0.8, 0.012, 0.52], en: [0, 0.42, 0.44], color: o.color }); }
  p.caja({ tam: [W, 0.52, 0.86], en: [0, y0, -0.05], color: o.oro });
  p.caja({ tam: [W * 0.76, 0.13, 0.7], en: [0, y0 + 0.52, 0.02], color: o.color });
  p.extrusion({ forma: [[-W / 2, 0], [W / 2, 0], [W / 2, hr * 0.78], [0, hr], [-W / 2, hr * 0.78]], fondo: 0.16, en: [0, y0 + 0.52, -0.4], color: o.oro });
  p.extrusion({ forma: [[-W * 0.36, 0.12], [W * 0.36, 0.12], [W * 0.36, hr * 0.7], [0, hr * 0.86], [-W * 0.36, hr * 0.7]], fondo: 0.05, en: [0, y0 + 0.52, -0.31], color: o.color });
  for (const s of [-1, 1]) {
    p.caja({ tam: [0.15, 0.34, 0.8], en: [s * (W / 2 - 0.075), y0 + 0.52, -0.02], color: o.oro });
    p.esfera({ radio: 0.11, en: [s * (W / 2 - 0.075), y0 + 0.9, 0.36], lados: 10, color: tono(o.oro, 1.1) });
    p.esfera({ radio: 0.1, en: [s * W / 2, y0 + 0.52 + hr * 0.78 + 0.08, -0.4], lados: 10, color: tono(o.oro, 1.1) });
  }
  p.esfera({ radio: 0.13, en: [0, y0 + 0.52 + hr + 0.1, -0.4], lados: 10, color: '#e8455a', emite: '#e8455a', fuerza: 0.3 });
  return p.fin();
});

registrar('mesa', { mundo: M, desc: 'Mesa de madera de tablones con cuatro patas y travesaño (1,8 × 0,9 m; alto 0,78). `largo: 4` hace una mesa de banquete; `mantel: "#color"` le pone un camino de mesa.', op: { largo: 1.8, ancho: 0.9, alto: 0.78, color: MADERA, mantel: null } }, (o) => {
  const p = new Pieza('mesa');
  const L = o.largo, A = o.ancho, h = o.alto;
  p.caja({ tam: [L, 0.08, A], en: [0, h - 0.08, 0], textura: tex.tablones({ color: o.color, tablas: 4, vertical: false, metros: 1.1 }) });
  const xs = L > 2.6 ? [-L / 2 + 0.16, 0, L / 2 - 0.16] : [-L / 2 + 0.16, L / 2 - 0.16];
  for (const x of xs) for (const z of [-A / 2 + 0.12, A / 2 - 0.12]) p.caja({ tam: [0.1, h - 0.08, 0.1], en: [x, 0, z], color: tono(o.color, 0.8) });
  p.caja({ tam: [L - 0.32, 0.07, 0.07], en: [0, 0.2, 0], color: tono(o.color, 0.72) });
  for (const x of xs) p.caja({ tam: [0.07, 0.07, A - 0.24], en: [x, 0.2, 0], color: tono(o.color, 0.72) });
  if (o.mantel) { p.caja({ tam: [L * 0.42, 0.015, A + 0.02], en: [0, h, 0], color: o.mantel }); for (const s of [-1, 1]) p.caja({ tam: [L * 0.42, 0.3, 0.015], en: [0, h - 0.29, s * (A / 2 + 0.012)], color: o.mantel, funde: true }); }
  return p.fin();
});

registrar('banco_madera', { mundo: M, desc: 'Banco corrido de madera (1,6 m; asiento a 0,45).', op: { largo: 1.6, color: MADERA } }, (o) => {
  const p = new Pieza('banco_madera');
  p.caja({ tam: [o.largo, 0.07, 0.36], en: [0, 0.4, 0], textura: tex.tablones({ color: o.color, tablas: 2, vertical: false, metros: 0.8 }) });
  for (const s of [-1, 1]) p.caja({ tam: [0.07, 0.4, 0.3], en: [s * (o.largo / 2 - 0.2), 0, 0], color: tono(o.color, 0.8) });
  p.caja({ tam: [o.largo - 0.4, 0.06, 0.06], en: [0, 0.16, 0], color: tono(o.color, 0.72) });
  return p.fin();
});

registrar('taburete', { mundo: M, desc: 'Taburete de tres patas (alto 0,45).', op: { color: MADERA } }, (o) => {
  const p = new Pieza('taburete');
  p.cilindro({ radio: 0.2, alto: 0.06, en: [0, 0.4, 0], lados: 12, color: o.color });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; p.tubo({ puntos: [[Math.sin(a) * 0.1, 0.4, Math.cos(a) * 0.1], [Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2]], radio: 0.025, lados: 6, curva: false, color: tono(o.color, 0.75) }); }
  return p.fin();
});

registrar('cofre', { mundo: M, desc: 'Cofre de madera con herrajes dorados y tapa abombada (0,95 × 0,6 × 0,6 m). partes.tapa: rotation.x negativo la abre (o `abierto` en grados); `tesoro: true` lo llena de oro que brilla.', op: { ancho: 0.95, alto: 0.6, fondo: 0.6, color: '#9a6535', herraje: ORO, abierto: 0, tesoro: false } }, (o) => {
  const p = new Pieza('cofre');
  const W = o.ancho, D = o.fondo, hb = o.alto * 0.58, hl = o.alto - hb, t = tex.tablones({ color: o.color, tablas: 3, vertical: false, metros: 0.7 });
  p.caja({ tam: [W, hb, D], textura: t });
  for (const s of [-1, 1]) p.caja({ tam: [0.075, hb + 0.012, D + 0.035], en: [s * W * 0.32, 0, 0], color: o.herraje });
  p.caja({ tam: [0.15, 0.17, 0.035], en: [0, hb - 0.2, D / 2 + 0.01], color: o.herraje });
  p.caja({ tam: [W - 0.1, 0.012, D - 0.1], en: [0, hb, 0], color: '#3a2a22' });
  if (o.tesoro) {
    p.esfera({ radio: W * 0.42, achata: 0.42, en: [0, hb, 0], lados: 12, color: '#f6c531', emite: '#f6c531', fuerza: 0.45 });
    const r = azar(5); for (let i = 0; i < 7; i++) p.cilindro({ radio: 0.05, alto: 0.015, en: [r.entre(-W * 0.3, W * 0.3), hb + 0.13 + r() * 0.04, r.entre(-D * 0.25, D * 0.25)], gira: [r.entre(-30, 30), 0, r.entre(-30, 30)], lados: 8, color: '#ffe066', emite: '#ffd23c', fuerza: 0.6 });
  }
  const tapa = p.parte('tapa', { en: [0, hb, -D / 2], gira: [-o.abierto, 0, 0] });
  const arco = (dr) => { const f = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; f.push([-D / 2 + (D / 2 + dr) * Math.cos(a), (hl + dr) * Math.sin(a) + (dr ? 0.004 : 0)]); } return f; };
  tapa.extrusion({ forma: arco(0), fondo: W, gira: 90, textura: t });
  for (const s of [-1, 1]) tapa.extrusion({ forma: arco(0.018), fondo: 0.075, en: [s * W * 0.32, 0, 0], gira: 90, color: o.herraje });
  return p.fin();
});

registrar('barril', { mundo: M, desc: 'Barril de duelas con aros de hierro (alto 1 m).', op: { alto: 1.0, radio: 0.38, color: MADERA, aros: HIERRO } }, (o) => {
  const p = new Pieza('barril');
  const r = o.radio, h = o.alto;
  p.torno({ perfil: [[0.001, 0], [r * 0.8, 0], [r * 0.95, h * 0.2], [r, h * 0.5], [r * 0.95, h * 0.8], [r * 0.8, h], [r * 0.7, h], [r * 0.7, h - 0.05]], lados: 16, textura: tex.tablones({ color: o.color, tablas: 6, metros: 0.8 }) });
  p.cilindro({ radio: r * 0.7, alto: 0.02, en: [0, h - 0.07, 0], lados: 16, color: tono(o.color, 0.82) });
  for (const k of [0.2, 0.8]) p.cilindro({ radio: r * 0.965, alto: 0.07, en: [0, h * k - 0.035, 0], color: o.aros, lados: 16 });
  return p.fin();
});

registrar('jarra', { mundo: M, desc: 'Vasija pequeña para mesas y puestos. tipo: "jarra" (de barro con asa, 0,3 m), "anfora" (0,8 m) o "copa" (cáliz dorado, 0,22 m).', op: { tipo: 'jarra', color: null } }, (o) => {
  const p = new Pieza('jarra');
  if (o.tipo === 'copa') {
    const c = o.color || ORO;
    p.torno({ perfil: [[0.001, 0], [0.06, 0], [0.06, 0.015], [0.015, 0.03], [0.015, 0.1], [0.05, 0.13], [0.065, 0.22], [0.055, 0.22], [0.04, 0.14], [0.001, 0.13]], lados: 12, color: c });
  } else if (o.tipo === 'anfora') {
    const c = o.color || '#c9744a';
    p.torno({ perfil: [[0.001, 0], [0.07, 0], [0.2, 0.25], [0.22, 0.45], [0.12, 0.62], [0.08, 0.72], [0.11, 0.8], [0.09, 0.8], [0.06, 0.72], [0.001, 0.7]], lados: 14, color: c });
    for (const s of [-1, 1]) p.tubo({ puntos: [[s * 0.09, 0.74, 0], [s * 0.22, 0.7, 0], [s * 0.2, 0.5, 0]], radio: 0.018, lados: 6, color: tono(c, 0.85) });
    p.cilindro({ radio: 0.226, alto: 0.045, en: [0, 0.4, 0], lados: 14, color: tono(c, 0.7) });
  } else {
    const c = o.color || '#b9673f';
    p.torno({ perfil: [[0.001, 0], [0.08, 0], [0.11, 0.1], [0.1, 0.2], [0.07, 0.26], [0.085, 0.3], [0.07, 0.3], [0.055, 0.26], [0.001, 0.25]], lados: 12, color: c });
    p.tubo({ puntos: [[0.08, 0.27, 0], [0.17, 0.23, 0], [0.12, 0.1, 0]], radio: 0.015, lados: 6, color: tono(c, 0.85) });
  }
  return p.fin();
});

registrar('fardo', { mundo: M, desc: 'Montón de sacos de arpillera atados (n sacos; ~0,9 m).', op: { n: 3, color: '#d2b38a', semilla: 1 } }, (o) => {
  const p = new Pieza('fardo');
  const r = azar(o.semilla + 3), sitios = [[-0.3, 0, 0], [0.32, 0, 0.05], [0, 0, -0.38], [0.02, 0.42, -0.08], [-0.45, 0, -0.5], [0.5, 0, -0.45]];
  for (let i = 0; i < Math.min(o.n, sitios.length); i++) {
    const [x, y, z] = sitios[i], c = tono(o.color, r.entre(0.9, 1.08));
    p.esfera({ radio: 0.3, achata: 1.25, en: [x, y + 0.36, z], lados: 14, color: c });
    p.cilindro({ radio: 0.07, radio2: 0.13, alto: 0.14, en: [x, y + 0.7, z], lados: 8, color: tono(c, 0.93) });
    p.cilindro({ radio: 0.075, alto: 0.03, en: [x, y + 0.71, z], lados: 8, color: '#8a6a45' });
  }
  return p.fin();
});

registrar('escala_asalto', { mundo: M, desc: 'Escala de asalto de madera apoyada en un muro que esté en z = 0 (alto 6,2 m: llega a las almenas de «muralla»; el pie queda en +Z). Con `alto: 3` es una escalera de mano.', op: { alto: 6.2, ancho: 0.6, inclinacion: 16, color: MADERA } }, (o) => {
  const p = new Pieza('escala_asalto');
  const a = (o.inclinacion * Math.PI) / 180, L = o.alto / Math.cos(a), z0 = L * Math.sin(a);
  for (const s of [-1, 1]) p.caja({ tam: [0.06, L, 0.05], en: [(s * o.ancho) / 2, 0, z0], gira: [-o.inclinacion, 0, 0], color: o.color });
  for (let d = 0.32; d < L - 0.1; d += 0.34) p.caja({ tam: [o.ancho + 0.06, 0.04, 0.04], centro: true, en: [0, d * Math.cos(a), z0 - d * Math.sin(a)], color: tono(o.color, 0.82) });
  return p.fin();
});

registrar('yunque', { mundo: M, desc: 'Yunque de hierro sobre un tocón, con un martillo encima (0,95 m).', op: { color: '#62647a', martillo: true } }, (o) => {
  const p = new Pieza('yunque');
  p.cilindro({ radio: 0.33, radio2: 0.3, alto: 0.5, lados: 12, textura: tex.tablones({ color: '#8a6238', tablas: 5, metros: 0.7 }) });
  p.cilindro({ radio: 0.3, alto: 0.015, en: [0, 0.5, 0], lados: 12, color: '#c79a62' });
  p.extrusion({ forma: [[-0.26, 0], [0.26, 0], [0.2, 0.09], [0.11, 0.13], [0.11, 0.24], [0.4, 0.3], [0.4, 0.4], [-0.28, 0.4], [-0.56, 0.36], [-0.28, 0.27], [-0.11, 0.24], [-0.11, 0.13], [-0.2, 0.09]], fondo: 0.24, en: [0, 0.515, 0], color: o.color });
  if (o.martillo) { p.cilindro({ radio: 0.022, alto: 0.42, centro: true, en: [0.08, 0.94, 0.02], gira: [90, 25, 0], lados: 6, color: MADERA }); p.caja({ tam: [0.1, 0.09, 0.2], centro: true, en: [-0.01, 0.96, -0.17], gira: 25 + 90, color: '#3b3a48' }); }
  return p.fin();
});

registrar('armero', { mundo: M, desc: 'Armero de madera con tres lanzas, dos escudos redondos y una espada (1,8 m de ancho; lanzas a 2,3 m). Mira a +Z.', op: { color: MADERA_OSC, color2: '#c0392b', color3: '#2456c8' } }, (o) => {
  const p = new Pieza('armero');
  for (const s of [-1, 1]) { p.caja({ tam: [0.1, 1.6, 0.1], en: [s * 0.85, 0, 0], color: o.color }); p.caja({ tam: [0.12, 0.08, 0.6], en: [s * 0.85, 0, 0.1], color: o.color }); }
  for (const y of [0.45, 1.45]) p.caja({ tam: [1.8, 0.09, 0.07], en: [0, y, 0], color: tono(o.color, 1.15) });
  const inc = 9, a = (inc * Math.PI) / 180, L = 2.25;
  for (const x of [-0.55, -0.05, 0.6]) {
    p.cilindro({ radio: 0.025, alto: L, en: [x, 0, 0.42], gira: [-inc, 0, 0], lados: 6, color: '#c79a62' });
    p.cilindro({ radio: 0.055, radio2: 0.001, alto: 0.26, en: [x, L * Math.cos(a), 0.42 - L * Math.sin(a)], gira: [-inc, 0, 0], lados: 4, plana: true, color: '#b9bfd0' });
  }
  [[-0.32, o.color2], [0.3, o.color3]].forEach(([x, c]) => {
    p.cilindro({ radio: 0.33, alto: 0.05, centro: true, en: [x, 0.92, 0.1], gira: [90, 0, 0], lados: 14, color: c });
    p.cilindro({ radio: 0.35, alto: 0.03, centro: true, en: [x, 0.92, 0.09], gira: [90, 0, 0], lados: 14, color: HIERRO });
    p.esfera({ radio: 0.08, achata: 0.7, en: [x, 0.92, 0.14], lados: 8, color: '#d5d9e6' });
  });
  p.caja({ tam: [0.06, 0.85, 0.02], en: [0.74, 0.5, 0.07], color: '#c9cede' }); p.caja({ tam: [0.26, 0.05, 0.05], en: [0.74, 1.33, 0.07], color: ORO }); p.caja({ tam: [0.05, 0.18, 0.04], en: [0.74, 1.38, 0.07], color: '#6e4a2c' });
  return p.fin();
});

// ---------------------------------------------------------------------------------------------------------------------
// Fuego y luz
// ---------------------------------------------------------------------------------------------------------------------
registrar('antorcha', { mundo: M, desc: 'Antorcha de pared (espalda en z = 0; la llama a +0,85 m) con llama que emite y luz cálida que parpadea. `pie: true` la planta en el suelo sobre un poste de 1,7 m. partes.llama.', op: { luz: true, fuerza: 2.2, alcance: 7, pie: false } }, (o) => {
  const p = new Pieza('antorcha');
  let base;
  if (o.pie) {
    p.cilindro({ radio: 0.2, radio2: 0.08, alto: 0.12, lados: 8, color: HIERRO });
    p.cilindro({ radio: 0.04, alto: 1.6, en: [0, 0.1, 0], lados: 6, color: MADERA_OSC });
    p.cilindro({ radio: 0.07, radio2: 0.14, alto: 0.2, en: [0, 1.62, 0], lados: 8, color: HIERRO });
    base = [0, 1.8, 0];
  } else {
    p.caja({ tam: [0.14, 0.34, 0.07], en: [0, -0.04, 0.035], color: HIERRO });
    p.cilindro({ radio: 0.045, alto: 0.72, en: [0, 0.03, 0.18], gira: [24, 0, 0], lados: 6, color: MADERA_OSC });
    p.cilindro({ radio: 0.07, radio2: 0.12, alto: 0.18, en: [0, 0.66, 0.46], gira: [24, 0, 0], lados: 8, color: HIERRO });
    base = [0, 0.83, 0.53];
  }
  llamas(p.parte('llama', { en: base }), 1, 2);
  if (o.luz) p.luz({ en: [base[0], base[1] + 0.25, base[2] + 0.2], color: '#ffb35a', fuerza: o.fuerza, alcance: o.alcance, parpadea: 0.22 });
  p.anima(baila('llama'));
  return p.fin();
});

registrar('hoguera', { mundo: M, desc: 'Hoguera de campamento: corro de piedras, leños y llamas que emiten, con luz cálida que parpadea (1,3 m de diámetro). partes.llama.', op: { luz: true, fuerza: 2.8, alcance: 10, tam: 1 } }, (o) => {
  const p = new Pieza('hoguera');
  const k = o.tam, r = azar(9);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; p.esfera({ radio: 0.13 * k * r.entre(0.85, 1.2), achata: 0.7, en: [Math.sin(a) * 0.56 * k, 0.07 * k, Math.cos(a) * 0.56 * k], lados: 7, plana: true, color: tono('#9a98a6', r.entre(0.85, 1.12)) }); }
  for (let i = 0; i < 4; i++) p.cilindro({ radio: 0.065 * k, alto: 0.85 * k, centro: true, en: [0, 0.16 * k + i * 0.02, 0], gira: [72, i * 47, 0], lados: 7, color: i % 2 ? '#6e4a2c' : '#5a3a22' });
  p.esfera({ radio: 0.26 * k, achata: 0.35, en: [0, 0.1 * k, 0], lados: 8, emite: '#ff7a2a', fuerza: 2.2, tinta: false, sombra: false });
  llamas(p.parte('llama', { en: [0, 0.16 * k, 0] }), 2.0 * k, 3);
  if (o.luz) p.luz({ en: [0, 0.9 * k, 0], color: '#ffa850', fuerza: o.fuerza, alcance: o.alcance, parpadea: 0.26 });
  p.anima(baila('llama'));
  return p.fin();
});

registrar('brasero', { mundo: M, desc: 'Brasero de hierro sobre trípode con ascuas y llama (alto 1,1 m). Luz cálida opcional. partes.llama.', op: { luz: true, fuerza: 2.0, alcance: 7 } }, (o) => {
  const p = new Pieza('brasero');
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; p.tubo({ puntos: [[Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36], [Math.sin(a) * 0.14, 0.7, Math.cos(a) * 0.14]], radio: 0.025, lados: 6, curva: false, color: HIERRO }); }
  p.torno({ perfil: [[0.001, 0], [0.1, 0], [0.3, 0.1], [0.38, 0.26], [0.34, 0.26], [0.26, 0.12], [0.001, 0.08]], lados: 12, en: [0, 0.66, 0], color: tono(HIERRO, 1.15) });
  p.esfera({ radio: 0.3, achata: 0.4, en: [0, 0.86, 0], lados: 10, emite: '#ff6a1f', fuerza: 2.6, tinta: false, sombra: false });
  llamas(p.parte('llama', { en: [0, 0.9, 0] }), 1.1, 3);
  if (o.luz) p.luz({ en: [0, 1.4, 0], color: '#ff9a45', fuerza: o.fuerza, alcance: o.alcance, parpadea: 0.2 });
  p.anima(baila('llama'));
  return p.fin();
});

registrar('candelabro', { mundo: M, desc: 'Candelabro dorado de pie con tres velas encendidas (1,5 m). `palmatoria: true` lo cambia por una vela sola en su platillo (0,3 m, para mesas). Luz suave opcional. partes.llama.', op: { luz: true, fuerza: 1.1, alcance: 3.5, palmatoria: false } }, (o) => {
  const p = new Pieza('candelabro');
  const velas = [];
  if (!o.palmatoria) {
    p.cilindro({ radio: 0.22, radio2: 0.05, alto: 0.1, lados: 10, color: ORO });
    p.cilindro({ radio: 0.03, alto: 1.1, en: [0, 0.08, 0], lados: 8, color: ORO });
    p.tubo({ puntos: [[-0.3, 1.22, 0], [-0.28, 1.05, 0], [0, 0.98, 0], [0.28, 1.05, 0], [0.3, 1.22, 0]], radio: 0.022, lados: 6, color: ORO });
    velas.push([-0.3, 1.22], [0, 1.18], [0.3, 1.22]);
  } else {
    p.torno({ perfil: [[0.001, 0], [0.1, 0], [0.12, 0.03], [0.04, 0.03], [0.04, 0.05], [0.001, 0.05]], lados: 10, color: ORO });
    p.tubo({ puntos: [[0.1, 0.02, 0], [0.17, 0.05, 0], [0.12, 0.08, 0]], radio: 0.012, lados: 5, color: ORO });
    velas.push([0, 0.04]);
  }
  for (const [x, y] of velas) { p.cilindro({ radio: 0.07, alto: 0.02, en: [x, y, 0], lados: 8, color: ORO }); p.cilindro({ radio: 0.028, alto: 0.2, en: [x, y + 0.02, 0], lados: 8, color: '#f6efd8' }); }
  const yl = velas[0][1] + 0.23, ll = p.parte('llama', { en: [0, yl, 0] });
  for (const [x, y] of velas) ll.torno({ perfil: [[0.001, 0], [0.022, 0.025], [0.016, 0.06], [0.001, 0.1]], lados: 6, en: [x, y + 0.23 - yl, 0], emite: '#ffd27a', fuerza: 4, tinta: false, sombra: false });
  if (o.luz) p.luz({ en: [0, velas[0][1] + 0.45, 0.1], color: '#ffc477', fuerza: o.fuerza, alcance: o.alcance, parpadea: 0.12 });
  p.anima((t, g) => { const l = g.userData.partes.llama; if (l) l.scale.y = 1 + 0.12 * Math.sin(t * 12) + 0.06 * Math.sin(t * 19.3); });
  return p.fin();
});

// ---------------------------------------------------------------------------------------------------------------------
// Telas y vidrios
// ---------------------------------------------------------------------------------------------------------------------
registrar('estandarte', { mundo: M, desc: 'Estandarte colgado de una barra: `en` es la barra, la tela cuelga 2,4 m hacia abajo; espalda en z = 0. Con `mastil: true` va en un asta de 4 m clavada en el suelo. emblema: leon, cruz, estrella, rombo, corona, moneda, torre, sol.', op: { ancho: 1.1, alto: 2.4, color: '#2456c8', color2: ORO, emblema: 'corona', mastil: false } }, (o) => {
  const p = new Pieza('estandarte');
  const y0 = o.mastil ? 4 : 0, z = o.mastil ? 0.06 : 0.12;
  if (o.mastil) { p.cilindro({ radio: 0.045, alto: 4.25, lados: 8, color: MADERA_OSC }); p.esfera({ radio: 0.09, en: [0, 4.3, 0], lados: 8, color: ORO }); }
  else for (const s of [-1, 1]) p.caja({ tam: [0.06, 0.1, 0.16], en: [s * (o.ancho / 2 + 0.06), -0.05, 0.08], color: HIERRO });
  p.cilindro({ radio: 0.035, alto: o.ancho + 0.3, centro: true, en: [0, y0, z], gira: [0, 0, 90], lados: 8, color: HIERRO });
  p.plano({ tam: [o.ancho, o.alto], en: [0, y0 - o.alto / 2, z], textura: tex.estandarte({ color: o.color, color2: o.color2, emblema: o.emblema }), alfa: 0.5, dobleCara: true });
  return p.fin();
});

registrar('tapiz', { mundo: M, desc: 'Tapiz de pared con cenefa y emblema, colgado de una barra (1,6 × 2,4 m). `en` es la barra; espalda en z = 0.', op: { ancho: 1.6, alto: 2.4, color: '#7b1a2c', color2: ORO, emblema: 'sol' } }, (o) => {
  const p = new Pieza('tapiz');
  p.cilindro({ radio: 0.035, alto: o.ancho + 0.3, centro: true, en: [0, 0, 0.06], gira: [0, 0, 90], lados: 8, color: MADERA_OSC });
  for (const s of [-1, 1]) p.esfera({ radio: 0.06, en: [s * (o.ancho / 2 + 0.15), 0, 0.06], lados: 8, color: ORO });
  p.plano({ tam: [o.ancho, o.alto], en: [0, -o.alto / 2, 0.05], textura: tex.estandarte({ color: o.color, color2: o.color2, emblema: o.emblema, pico: false }) });
  return p.fin();
});

const texVidriera = (semilla) => texturaPropia('vidriera:' + semilla, null, [256, 512], (g, w, h, r) => {
  const cols = ['#e8394a', '#2a9df4', '#f6c531', '#2ecc71', '#9b5de5', '#ff8c42'];
  g.fillStyle = '#2f5fd0'; g.fillRect(0, 0, w, h);
  const n = 4, s = w / n; g.strokeStyle = '#1b1830'; g.lineWidth = 6; g.lineJoin = 'round';
  for (let f = 0; f <= h / s; f++) for (let c = 0; c < n; c++) {
    const cx = c * s + s / 2, cy = f * s + s / 2;
    g.fillStyle = r.elige(cols); g.beginPath(); g.moveTo(cx, cy - s / 2); g.lineTo(cx + s / 2, cy); g.lineTo(cx, cy + s / 2); g.lineTo(cx - s / 2, cy); g.closePath(); g.fill(); g.stroke();
  }
  const ry = h * 0.36;
  g.fillStyle = '#1b1830'; g.beginPath(); g.arc(w / 2, ry, 86, 0, 7); g.fill();
  for (let i = 0; i < 8; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); g.moveTo(w / 2, ry); g.arc(w / 2, ry, 78, (i / 8) * 6.283 + 0.05, ((i + 1) / 8) * 6.283 - 0.05); g.closePath(); g.fill(); }
  g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(w / 2, ry, 22, 0, 7); g.fill(); g.stroke();
}, semilla);

registrar('vidriera', { mundo: M, desc: 'Ventanal gótico de arco apuntado con vidriera de colores que brilla un poco (1,6 × 3,4 m). Para paredes: espalda en z = 0, mira a +Z. `luz: true` añade un charco de luz de color.', op: { ancho: 1.6, alto: 3.4, color: PIEDRA, fuerza: 1.25, luz: false, semilla: 1 } }, (o) => {
  const p = new Pieza('vidriera');
  const w = o.ancho, hs = o.alto - w * 0.866, m = 0.2, wi = w - m * 2, hsi = hs + (w - wi) * 0.2;
  const arco = (ancho, arranque, base) => [[-ancho / 2, base], [ancho / 2, base], [ancho / 2, arranque], ...ojiva(ancho, arranque).reverse().slice(1, -1), [-ancho / 2, arranque]];
  p.extrusion({ forma: arco(w, hs, 0), agujeros: [arco(wi, hsi, m)], fondo: 0.26, en: [0, 0, 0.13], color: o.color });
  p.extrusion({ forma: arco(wi + 0.12, hsi - 0.02, m - 0.06), fondo: 0.03, en: [0, 0, 0.08], textura: texVidriera(o.semilla), emite: true, fuerza: o.fuerza, uv: [0.5, 0, 1 / w, 1 / o.alto] });
  p.caja({ tam: [0.07, hsi + wi * 0.8, 0.1], en: [0, m, 0.1], color: tono(o.color, 0.8) });
  p.caja({ tam: [w + 0.3, 0.16, 0.4], en: [0, -0.16, 0.2], color: tono(o.color, 1.08) });
  if (o.luz) p.luz({ en: [0, o.alto * 0.5, 1.2], color: '#b9a0ff', fuerza: 1.4, alcance: 7 });
  return p.fin();
});

// ---------------------------------------------------------------------------------------------------------------------
// Transporte, comercio y guerra
// ---------------------------------------------------------------------------------------------------------------------
registrar('carro', { mundo: M, desc: 'Carro de dos ruedas con varas (caja de 2,4 × 1,3 m; avanza hacia +X; se ve de lado desde +Z). partes.rueda_izq / rueda_der: rotation.z para que rueden (−distancia / 0,55). carga: null, "heno", "barriles", "sacos" u "oro".', op: { largo: 2.4, ancho: 1.3, color: MADERA, carga: null } }, (o) => {
  const p = new Pieza('carro');
  const L = o.largo, A = o.ancho, R = 0.55, yb = R + 0.1, t = tex.tablones({ color: o.color, tablas: 4, vertical: false, metros: 0.9 });
  p.caja({ tam: [L, 0.1, A], en: [0, yb, 0], textura: t });
  for (const s of [-1, 1]) p.caja({ tam: [L, 0.42, 0.07], en: [0, yb + 0.1, s * (A / 2 - 0.035)], textura: t });
  for (const s of [-1, 1]) p.caja({ tam: [0.07, s > 0 ? 0.42 : 0.3, A - 0.14], en: [s * (L / 2 - 0.035), yb + 0.1, 0], textura: t });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.caja({ tam: [0.09, 0.62, 0.09], en: [sx * (L / 2 - 0.045), yb, sz * (A / 2 + 0.01)], color: tono(o.color, 0.72) });
  p.cilindro({ radio: 0.055, alto: A + 0.36, centro: true, en: [-L * 0.08, R, 0], gira: [90, 0, 0], lados: 8, color: HIERRO });
  p.caja({ tam: [0.1, yb - 0.02, 0.1], en: [L / 2 - 0.2, 0, 0], color: tono(o.color, 0.72) });
  for (const s of [-1, 1]) p.tubo({ puntos: [[L / 2, yb + 0.05, s * 0.42], [L / 2 + 1.5, 0.78, s * 0.42]], radio: 0.045, lados: 6, curva: false, color: tono(o.color, 0.85) });
  rueda(p.parte('rueda_izq', { en: [-L * 0.08, R, -(A / 2 + 0.13)] }), { radio: R, color: o.color });
  rueda(p.parte('rueda_der', { en: [-L * 0.08, R, A / 2 + 0.13] }), { radio: R, color: o.color });
  const ys = yb + 0.1;
  if (o.carga === 'heno') p.esfera({ radio: L * 0.46, media: true, escala: [1, 0.85, (A / 2 + 0.12) / (L * 0.46)], en: [0, ys, 0], lados: 12, textura: tex.paja({ metros: 1.2 }) });
  else if (o.carga === 'barriles') { p.pon(hacer('barril', { alto: 0.85, radio: 0.33 }), { en: [-0.5, ys, 0.1] }); p.pon(hacer('barril', { alto: 0.85, radio: 0.33 }), { en: [0.4, ys, -0.12] }); }
  else if (o.carga === 'sacos') p.pon(hacer('fardo', { n: 4 }), { en: [0, ys, 0.15], escala: 0.9 });
  else if (o.carga === 'oro') { p.esfera({ radio: L * 0.42, media: true, escala: [1, 0.6, (A / 2 - 0.1) / (L * 0.42)], en: [0, ys, 0], lados: 12, color: '#f6c531', emite: '#f6c531', fuerza: 0.4 }); const r = azar(3); for (let i = 0; i < 10; i++) p.cilindro({ radio: 0.07, alto: 0.02, en: [r.entre(-0.6, 0.6), ys + 0.5 + r() * 0.06, r.entre(-0.25, 0.25)], gira: [r.entre(-35, 35), 0, r.entre(-35, 35)], lados: 8, color: '#ffe066', emite: '#ffd23c', fuerza: 0.6 }); }
  return p.fin();
});

registrar('puesto', { mundo: M, desc: 'Puesto de mercado: mostrador de madera, toldo de rayas y género a la vista (2,4 × 1,3 m; alto 2,4). Se compra por +Z. genero: "fruta", "pan", "telas" o "jarras".', op: { ancho: 2.4, fondo: 1.3, color: '#c0392b', color2: '#f6eedb', genero: 'fruta', semilla: 1 } }, (o) => {
  const p = new Pieza('puesto');
  const W = o.ancho, D = o.fondo, r = azar(o.semilla + 11), hm = 0.86;
  p.caja({ tam: [W, hm, D * 0.62], en: [0, 0, 0.08], textura: tex.tablones({ color: MADERA, tablas: 5, metros: 1.1 }) });
  p.caja({ tam: [W + 0.12, 0.06, D * 0.72], en: [0, hm, 0.08], color: tono(MADERA, 1.15) });
  for (const sx of [-1, 1]) { p.cilindro({ radio: 0.045, alto: 2.0, en: [sx * (W / 2 + 0.02), 0, D / 2], lados: 6, color: MADERA_OSC }); p.cilindro({ radio: 0.045, alto: 2.45, en: [sx * (W / 2 + 0.02), 0, -D / 2], lados: 6, color: MADERA_OSC }); }
  const tela = tex.tela({ color: o.color, color2: o.color2, rayas: 2, metros: (W + 0.5) / 3 }), fi = Math.atan2(0.45, D), Lt = (D + 0.6) / Math.cos(fi);
  p.caja({ tam: [W + 0.5, 0.05, Lt], centro: true, en: [0, 2.24, 0.06], gira: [fi * G, 0, 0], textura: tela });
  p.caja({ tam: [W + 0.5, 0.24, 0.035], en: [0, 1.76, D / 2 + 0.33], textura: tela });
  const ym = hm + 0.06, z0 = 0.08;
  if (o.genero === 'pan') {
    p.caja({ tam: [W * 0.8, 0.02, D * 0.5], en: [0, ym, z0], color: '#f3ead7' });
    for (let i = 0; i < 7; i++) p.esfera({ radio: 0.13, achata: 0.6, en: [-W * 0.33 + (i % 4) * W * 0.22, ym + 0.09, z0 + (i > 3 ? -0.2 : 0.14)], gira: r.entre(0, 180), lados: 8, color: tono('#d99a4e', r.entre(0.88, 1.1)) });
    for (let i = 0; i < 3; i++) p.cilindro({ radio: 0.05, alto: 0.6, centro: true, en: [W * 0.3, ym + 0.08 + i * 0.07, z0 - 0.02 + i * 0.03], gira: [90, 70 + i * 12, 0], lados: 7, color: '#e0ad62' });
  } else if (o.genero === 'telas') {
    const cols = ['#2456c8', '#8e44ad', '#2e9e6b', '#e8a23a', '#c0392b'];
    for (let i = 0; i < 5; i++) p.cilindro({ radio: 0.09, alto: D * 0.56, centro: true, en: [-W * 0.36 + i * W * 0.18, ym + 0.09, z0], gira: [90, 0, 0], lados: 10, color: cols[i] });
    for (let i = 0; i < 3; i++) p.cilindro({ radio: 0.09, alto: D * 0.56, centro: true, en: [-W * 0.27 + i * W * 0.18, ym + 0.25, z0], gira: [90, 0, 0], lados: 10, color: cols[(i + 2) % 5] });
  } else if (o.genero === 'jarras') {
    for (let i = 0; i < 5; i++) p.pon(hacer('jarra', { tipo: i === 2 ? 'anfora' : 'jarra', color: tono('#b9673f', r.entre(0.85, 1.15)) }), { en: [-W * 0.36 + i * W * 0.18, ym, z0 + (i % 2 ? -0.12 : 0.1)], gira: r.entre(0, 360), escala: i === 2 ? 0.7 : 1 });
  } else {
    const cajas = [['#e8455a', -W * 0.3], ['#f39c2b', 0], ['#7ac74f', W * 0.3]];
    for (const [c, x] of cajas) {
      p.caja({ tam: [W * 0.26, 0.13, D * 0.42], en: [x, ym, z0], gira: [10, 0, 0], color: tono(MADERA, 1.2) });
      for (let i = 0; i < 9; i++) p.esfera({ radio: 0.075, en: [x - W * 0.085 + (i % 3) * W * 0.085, ym + 0.17 + (1 - Math.floor(i / 3)) * 0.02, z0 - 0.14 + Math.floor(i / 3) * 0.14], lados: 7, color: tono(c, r.entre(0.9, 1.1)) });
    }
  }
  return p.fin();
});

registrar('barco', { mundo: M, desc: 'Velero de madera de un palo con vela cuadrada de rayas, castillo de popa, escudos y banderín (7 m de eslora; la proa a +X; se ve de costado desde +Z). Se hunde `calado` metros bajo y = 0 para flotar en un agua puesta a esa altura.', op: { largo: 7, manga: 2.3, color: '#9a6535', vela: '#f6eedb', color2: '#c0392b', calado: 0.35, escudos: true } }, (o) => {
  const p = new Pieza('barco');
  const L = o.largo, B = o.manga, y0 = -o.calado;
  const planta = (k, kb) => [[-L / 2 * k, -B / 2 * 0.55 * kb], [-L / 2 * 0.62 * k, -B / 2 * kb], [L / 2 * 0.25 * k, -B / 2 * kb], [L / 2 * k, 0], [L / 2 * 0.25 * k, B / 2 * kb], [-L / 2 * 0.62 * k, B / 2 * kb], [-L / 2 * k, B / 2 * 0.55 * kb]];
  const t = tex.tablones({ color: o.color, tablas: 4, vertical: false, metros: 1.2 });
  p.extrusion({ forma: planta(0.88, 0.74), fondo: 0.6, en: [0, y0 + 0.3, 0], gira: [-90, 0, 0], color: tono(o.color, 0.7) });
  p.extrusion({ forma: planta(1, 1), fondo: 0.72, en: [0, y0 + 0.96, 0], gira: [-90, 0, 0], textura: t });
  p.extrusion({ forma: planta(1.03, 1.05), fondo: 0.1, en: [0, y0 + 1.32, 0], gira: [-90, 0, 0], color: tono(o.color, 0.78) });
  p.extrusion({ forma: planta(0.93, 0.86), fondo: 0.04, en: [0, y0 + 1.375, 0], gira: [-90, 0, 0], color: tono(o.color, 1.25) });
  const yc = y0 + 1.37;
  p.caja({ tam: [L * 0.2, 0.62, B * 0.84], en: [-L * 0.36, yc, 0], textura: t });
  p.caja({ tam: [L * 0.22, 0.07, B * 0.9], en: [-L * 0.36, yc + 0.62, 0], color: tono(o.color, 0.78) });
  p.tubo({ puntos: [[L * 0.44, y0 + 0.7, 0], [L * 0.5, yc + 0.1, 0], [L * 0.56, yc + 0.75, 0], [L * 0.5, yc + 1.15, 0]], radio: 0.08, lados: 6, color: tono(o.color, 0.72) });
  p.tubo({ puntos: [[-L * 0.47, y0 + 0.9, 0], [-L * 0.5, yc + 0.5, 0], [-L * 0.53, yc + 1.05, 0]], radio: 0.07, lados: 6, color: tono(o.color, 0.72) });
  const xm = L * 0.04, hm = 5.2, giro = 68;
  p.cilindro({ radio: 0.1, radio2: 0.07, alto: hm, en: [xm, yc, 0], lados: 8, color: MADERA_OSC });
  p.cilindro({ radio: 0.05, alto: 3.5, centro: true, en: [xm + 0.12, yc + hm - 0.75, 0], gira: [90, giro, 0], lados: 6, color: MADERA_OSC });
  p.caja({ tam: [3.2, 3.3, 0.05], centro: true, en: [xm + 0.16, yc + hm - 2.45, 0], gira: giro - 90, textura: tex.tela({ color: o.vela, color2: o.color2, rayas: 2, metros: 1.6 }) });
  p.extrusion({ forma: [[0, 0], [0.8, 0.17], [0, 0.36]], fondo: 0.02, en: [xm + 0.05, yc + hm - 0.3, 0], color: o.color2 });
  if (o.escudos) { const cols = [o.color2, '#f2c230', '#2456c8', '#f6eedb']; for (let i = 0; i < 4; i++) for (const s of [1, -1]) { const x = -L * 0.26 + i * L * 0.11; p.cilindro({ radio: 0.24, alto: 0.06, centro: true, en: [x, y0 + 1.08, s * (B / 2 + 0.03)], gira: [90, 0, 0], lados: 12, color: cols[i] }); p.esfera({ radio: 0.07, en: [x, y0 + 1.08, s * (B / 2 + 0.07)], lados: 6, color: '#d5d9e6' }); } }
  return p.fin();
});

registrar('catapulta', { mundo: M, desc: 'Catapulta de contrapeso sobre ruedas (3,4 m de largo; dispara hacia +X). partes.brazo: rotation.z = 0,45 cargada (cuchara abajo) y −1,0 disparada; `cargada` la deja armada con su piedra.', op: { color: MADERA, cargada: true } }, (o) => {
  const p = new Pieza('catapulta');
  const c = o.color, osc = tono(c, 0.72), yb = 0.42;
  for (const s of [-1, 1]) p.caja({ tam: [3.4, 0.2, 0.2], en: [0, yb, s * 0.72], color: c });
  for (const x of [-1.5, 0.2, 1.5]) p.caja({ tam: [0.2, 0.18, 1.64], en: [x, yb + 0.01, 0], color: osc });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const q = new Pieza('r'); rueda(q, { radio: 0.36, ancho: 0.12, color: c }); p.pon(q.fin(), { en: [sx * 1.25, 0.36, sz * 0.95] }); }
  for (const s of [-1, 1]) {
    p.caja({ tam: [0.18, 1.75, 0.18], en: [0.2, yb + 0.2, s * 0.72], color: c });
    p.caja({ tam: [0.14, 1.75, 0.14], en: [1.35, yb + 0.2, s * 0.72], gira: [0, 0, 38], color: osc });
    p.caja({ tam: [0.14, 1.75, 0.14], en: [-0.95, yb + 0.2, s * 0.72], gira: [0, 0, -38], color: osc });
  }
  const ye = yb + 1.85;
  p.cilindro({ radio: 0.07, alto: 1.8, centro: true, en: [0.2, ye, 0], gira: [90, 0, 0], lados: 8, color: HIERRO });
  const b = p.parte('brazo', { en: [0.2, ye, 0], gira: [0, 0, o.cargada ? 26 : -57] });
  b.caja({ tam: [3.6, 0.16, 0.16], centro: true, en: [-0.75, 0, 0], color: tono(c, 1.12) });
  b.torno({ perfil: [[0.001, 0], [0.16, 0.02], [0.27, 0.16], [0.24, 0.16], [0.14, 0.06], [0.001, 0.05]], lados: 10, en: [-2.5, 0.06, 0], color: osc });
  if (o.cargada) b.esfera({ radio: 0.2, en: [-2.5, 0.27, 0], lados: 8, plana: true, color: '#9a98a6' });
  b.caja({ tam: [0.62, 0.62, 0.56], centro: true, en: [0.98, -0.42, 0], textura: tex.sillares({ color: '#a9a5a0', filas: 2, columnas: 1, metros: 0.7 }) });
  b.caja({ tam: [0.1, 0.3, 0.1], centro: true, en: [0.98, -0.1, 0], color: HIERRO });
  return p.fin();
});

registrar('canon', { mundo: M, desc: 'Cañón de bronce sobre cureña de madera con dos ruedas y su pila de balas (2 m; apunta a +X). partes.rueda_izq / rueda_der.', op: { color: '#b98a3a', madera: MADERA, balas: true } }, (o) => {
  const p = new Pieza('canon');
  const R = 0.4, c = o.color;
  for (const s of [-1, 1]) p.extrusion({ forma: [[-0.95, 0.12], [0.5, 0.3], [0.5, 0.62], [0.1, 0.62], [-0.95, 0.3]], fondo: 0.09, en: [0, 0, s * 0.27], color: o.madera });
  p.caja({ tam: [0.9, 0.08, 0.5], en: [-0.25, 0.2, 0], gira: [0, 0, 7], color: tono(o.madera, 0.8) });
  p.cilindro({ radio: 0.045, alto: 0.95, centro: true, en: [0.25, R, 0], gira: [90, 0, 0], lados: 8, color: HIERRO });
  p.torno({ perfil: [[0.001, -0.08], [0.1, -0.06], [0.07, 0], [0.2, 0.02], [0.19, 0.5], [0.21, 0.52], [0.21, 0.6], [0.16, 0.62], [0.13, 1.5], [0.16, 1.52], [0.16, 1.62], [0.1, 1.62], [0.1, 1.2], [0.001, 1.2]], lados: 12, en: [-0.45, 0.66, 0], gira: [0, 0, -80], color: c });
  rueda(p.parte('rueda_izq', { en: [0.25, R, -0.42] }), { radio: R, ancho: 0.1, color: o.madera });
  rueda(p.parte('rueda_der', { en: [0.25, R, 0.42] }), { radio: R, ancho: 0.1, color: o.madera });
  if (o.balas) { for (const [x, z] of [[0, 0], [0.24, 0], [0.12, 0.21]]) p.esfera({ radio: 0.12, en: [1.0 + x, 0.12, 0.55 + z], lados: 10, color: '#3f3e4d' }); p.esfera({ radio: 0.12, en: [1.12, 0.31, 0.62], lados: 10, color: '#4a4a60' }); }
  return p.fin();
});

registrar('tablon', { mundo: M, desc: 'Tablón de anuncios de madera con tejadillo y pergaminos clavados (1,5 × 2,3 m). Mira a +Z. `texto` va en el pergamino grande (en una cara que no recibe luz).', op: { texto: 'SE BUSCA', color: MADERA } }, (o) => {
  const p = new Pieza('tablon');
  for (const s of [-1, 1]) p.caja({ tam: [0.12, 2.1, 0.12], en: [s * 0.7, 0, 0], color: tono(o.color, 0.75) });
  p.caja({ tam: [1.3, 1.0, 0.07], en: [0, 0.95, 0], textura: tex.tablones({ color: o.color, tablas: 4, metros: 1 }) });
  p.tejado({ tam: [0.5, 0.22, 1.8], en: [0, 2.1, 0], gira: 90, color: tono(o.color, 0.62) });
  p.cartel({ texto: o.texto, tam: [0.56, 0.7], en: [-0.26, 1.48, 0.045], fondo: '#f3e6c2', colorTexto: '#3a2a22', borde: '#b89a66' });
  p.plano({ tam: [0.36, 0.3], en: [0.34, 1.68, 0.042], gira: [0, 0, -5], color: '#f3e6c2' });
  p.plano({ tam: [0.32, 0.38], en: [0.36, 1.26, 0.042], gira: [0, 0, 4], color: '#e9d8ac' });
  for (const [x, y] of [[-0.26, 1.8], [0.34, 1.8], [0.36, 1.42]]) p.esfera({ radio: 0.022, en: [x, y, 0.06], lados: 6, color: '#c0392b' });
  return p.fin();
});
