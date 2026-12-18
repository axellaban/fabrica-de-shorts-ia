// Kit · mundo «naturaleza»: árboles, arbustos, rocas, hierba, flores, agua y terreno.
import { Pieza } from '../src/ayudas.js';
import { tex, texturaPropia } from '../src/pintura.js';
import { registrar, hacer } from '../src/registro.js';
import { tono, mezclaColor, azar } from '../src/util.js';

const M = 'naturaleza';
const TRONCO = '#8a5a33';
const G = Math.PI / 180;

function texAnillos(color) {
  return texturaPropia(`anillos:${color}`, null, [256, 256], (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = tono(color, 0.66); g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill();
    g.strokeStyle = tono(color, 0.74); g.lineWidth = 5;
    for (let r = 18; r < 110; r += 22) { g.beginPath(); g.ellipse(128 + r * 0.06, 128, r, r * 0.94, 0.3, 0, 7); g.stroke(); }
  });
}
/** Verde con matices: mueve un color hacia claro u oscuro de forma estable. */
const matiz = (color, r, d = 0.1) => (r() < 0.5 ? tono(color, 1 - r() * d) : mezclaColor(color, '#eaff8a', r() * d * 1.6));
/** Punta de un palo de largo L que nace en (x, 0, z) inclinado [rx, 0, rz] grados. */
const punta = (x, z, L, inc) => [x - L * Math.sin(inc[2] * G), L * Math.cos(inc[2] * G) * Math.cos(inc[0] * G), z + L * Math.cos(inc[2] * G) * Math.sin(inc[0] * G)];

registrar('arbol', { mundo: M, desc: 'Árbol de dibujos (5 m por defecto). `tipo`: "redondo" (copa de bolas), "pino" (conos) o "palmera". `semilla` cambia la copa; `frutos`: color de los frutos o null.', op: { alto: 5, tipo: 'redondo', color: '#4faa3c', tronco: TRONCO, semilla: 1, frutos: null } }, (o) => {
  const p = new Pieza('arbol');
  const r = azar(o.semilla), H = o.alto;
  if (o.tipo === 'pino') {
    p.cilindro({ radio: H * 0.045, radio2: H * 0.03, alto: H * 0.3, lados: 8, en: [0, 0, 0], color: o.tronco });
    const pisos = 3;
    for (let i = 0; i < pisos; i++) { const k = i / pisos; p.cilindro({ radio: H * (0.26 - k * 0.14), radio2: 0.01, alto: H * 0.36, lados: 9, en: [0, H * (0.2 + k * 0.56), 0], gira: i * 40, color: tono(o.color, 0.82 + i * 0.1) }); }
  } else if (o.tipo === 'palmera') {
    const dx = r.entre(0.3, 0.7) * r.signo() * H * 0.12, top = [dx, H * 0.86, 0];
    p.tubo({ puntos: [[0, 0, 0], [dx * 0.2, H * 0.3, 0], [dx * 0.75, H * 0.62, 0], top], radio: H * 0.03, lados: 8, color: mezclaColor(o.tronco, '#c9a36b', 0.45) });
    // cada hoja son tres tramos planos (conos de 4 lados aplastados) que van cayendo; sin partes sueltas
    const n = 9;
    for (let i = 0; i < n; i++) {
      const az = (i / n) * 360 + r.entre(-10, 10), L = H * r.entre(0.36, 0.46) * (i % 2 ? 0.8 : 1), w = L * 0.15, col = tono(o.color, 0.88 + (i % 3) * 0.1);
      let th = i % 2 ? r.entre(30, 46) : r.entre(6, 20), P = top.slice();
      const tramos = [[0.42, w * 0.45, w], [0.3, w, w * 0.78], [0.34, w * 0.78, 0.004]];
      tramos.forEach(([k, r1, r2], j) => {
        p.cilindro({ radio: r1, radio2: r2, alto: L * k, lados: 4, en: P, gira: [0, az, th - 90], escala: [0.1, 1, 1], color: col, funde: j > 0 });
        P = [P[0] + Math.cos(th * G) * Math.cos(az * G) * L * k, P[1] + Math.sin(th * G) * L * k, P[2] - Math.cos(th * G) * Math.sin(az * G) * L * k];
        th -= r.entre(28, 40);
      });
    }
    for (let i = 0; i < 3; i++) p.esfera({ radio: H * 0.028, en: [top[0] + Math.cos(i * 2.1) * H * 0.04, top[1] - H * 0.03, Math.sin(i * 2.1) * H * 0.04], lados: 8, color: '#6b4428' });
  } else {
    const ht = H * r.entre(0.36, 0.44);
    p.torno({ perfil: [[H * 0.075, 0], [H * 0.045, H * 0.08], [H * 0.038, ht], [H * 0.03, ht + H * 0.12]], lados: 9, color: o.tronco });
    const R = H * 0.23, n = 5 + Math.floor(r() * 2);
    p.esfera({ radio: R * 1.12, en: [0, ht + R * 0.95, 0], lados: 12, color: o.color });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r.entre(-0.3, 0.3), d = R * r.entre(0.7, 0.95), rr = R * r.entre(0.62, 0.84);
      p.esfera({ radio: rr, en: [Math.cos(a) * d, ht + R * r.entre(0.55, 1.25), Math.sin(a) * d * 0.9], lados: 10, color: matiz(o.color, r, 0.14) });
    }
    p.esfera({ radio: R * 0.75, en: [r.entre(-0.2, 0.2) * R, ht + R * 1.75, 0], lados: 10, color: mezclaColor(o.color, '#eaff8a', 0.16) });
    if (o.frutos) for (let i = 0; i < 9; i++) { const a = r() * 6.283, b = r.entre(0.1, 1.2); p.esfera({ radio: H * 0.022, en: [Math.cos(a) * R * 1.25 * Math.cos(b * 0.6), ht + R * (0.7 + b * 0.7), Math.sin(a) * R * 1.2 * Math.cos(b * 0.6) + R * 0.1], lados: 6, color: o.frutos }); }
  }
  return p.fin();
});

registrar('arbusto', { mundo: M, desc: 'Arbusto redondo de bolas (1,1 m de alto, 1,6 de ancho). `flores`: color de las florecillas o null.', op: { alto: 1.1, color: '#4c9f3e', flores: null, semilla: 1 } }, (o) => {
  const p = new Pieza('arbusto');
  const r = azar(o.semilla), R = o.alto * 0.52;
  p.esfera({ radio: R, en: [0, R * 0.8, 0], lados: 10, color: o.color });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + r.entre(-0.4, 0.4); p.esfera({ radio: R * r.entre(0.6, 0.8), en: [Math.cos(a) * R * 0.8, R * r.entre(0.45, 0.7), Math.sin(a) * R * 0.6], lados: 9, color: matiz(o.color, r, 0.14) }); }
  if (o.flores) for (let i = 0; i < 10; i++) { const a = r() * 6.283, b = r.entre(0.2, 1.1); p.esfera({ radio: R * 0.09, en: [Math.cos(a) * R * 1.15 * Math.cos(b * 0.5), R * (0.5 + b * 0.75), Math.sin(a) * R * 0.95 * Math.cos(b * 0.5) + R * 0.15], lados: 6, color: i % 4 === 0 ? '#fff6dc' : o.flores, tinta: false }); }
  return p.fin();
});

registrar('roca', { mundo: M, desc: 'Roca facetada (1 m por defecto con `tam`). `semilla` cambia la forma; `musgo` le pone una mancha verde.', op: { tam: 1, color: '#9a98a6', semilla: 1, musgo: false } }, (o) => {
  const p = new Pieza('roca');
  const r = azar(o.semilla), s = o.tam;
  const n = 1 + Math.floor(r() * 2.6);
  let ky0 = 0.7;
  for (let i = 0; i < n; i++) {
    const k = i === 0 ? 1 : r.entre(0.45, 0.7), a = r() * 6.283;
    const x = i === 0 ? 0 : Math.cos(a) * s * 0.42, z = i === 0 ? 0 : Math.sin(a) * s * 0.3;
    p.esfera({ radio: s * 0.5 * k, lados: 7, plana: true, en: [x, s * 0.26 * k, z], escala: [r.entre(0.95, 1.3), i === 0 ? (ky0 = r.entre(0.6, 0.85)) : r.entre(0.6, 0.85), r.entre(0.8, 1.1)], gira: [r.entre(-14, 14), r() * 360, r.entre(-14, 14)], color: tono(o.color, r.entre(0.92, 1.08)) });
  }
  if (o.musgo) p.esfera({ radio: s * 0.34, lados: 8, en: [s * 0.02, s * (0.26 + 0.5 * ky0) - s * 0.11, s * 0.02], escala: [1.2, 0.5, 1.05], media: true, color: '#5fa64a' });
  return p.fin();
});

registrar('hierba', { mundo: M, desc: 'Mata de briznas altas (0,5 m) para primer término y bordes; sin tinta. `n` briznas, `ancho` de la mata.', op: { alto: 0.5, ancho: 0.7, n: 24, color: '#5db33c', semilla: 1 } }, (o) => {
  const p = new Pieza('hierba');
  const r = azar(o.semilla);
  for (let i = 0; i < o.n; i++) {
    const x = r.entre(-0.5, 0.5) * o.ancho, z = r.entre(-0.3, 0.3) * o.ancho, h = o.alto * r.entre(0.55, 1.1);
    p.cilindro({ radio: 0.02, radio2: 0.002, alto: h, lados: 4, en: [x, 0, z], gira: [r.entre(-16, 16), r() * 180, (x / o.ancho) * -38 + r.entre(-12, 12)], color: matiz(o.color, r, 0.24), tinta: false, sombra: false });
  }
  return p.fin();
});

registrar('flores', { mundo: M, desc: 'Macizo de flores (1,2 m de ancho, 0,5 de alto) sobre una mata verde. `colores` de los pétalos, `n` flores.', op: { ancho: 1.2, n: 12, colores: ['#ff5d73', '#ffd23f', '#ffffff', '#b06cff'], color: '#4c9f3e', semilla: 1 } }, (o) => {
  const p = new Pieza('flores');
  const r = azar(o.semilla), W = o.ancho, R = W * 0.5, ky = 0.5, kz = 0.66;
  p.esfera({ radio: R * 1.08, en: [0, 0, 0], escala: [1, ky * 0.55, kz * 1.06], media: true, lados: 16, color: tono(o.color, 0.84) });
  p.esfera({ radio: R, en: [0, 0, 0], escala: [1, ky, kz], media: true, lados: 16, color: o.color });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + 0.4, d = 0.55 + (i % 3) * 0.14; p.cilindro({ radio: 0.035, radio2: 0.002, alto: 0.2, lados: 4, en: [Math.cos(a) * d * R, R * ky * Math.sqrt(1 - d * d) - 0.03, Math.sin(a) * d * R * kz], gira: [Math.sin(a) * 30, i * 50, -Math.cos(a) * 30], color: mezclaColor(o.color, '#eaff8a', 0.25), tinta: false, sombra: false }); }
  for (let i = 0; i < o.n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.86, x = Math.cos(a) * d * R, z = Math.sin(a) * d * R * kz;
    const y = R * ky * Math.sqrt(Math.max(0, 1 - d * d)), h = r.entre(0.07, 0.17), col = o.colores[i % o.colores.length];
    p.cilindro({ radio: 0.012, alto: h + 0.04, lados: 4, en: [x, y - 0.04, z], color: tono(o.color, 0.78), tinta: false, sombra: false });
    p.esfera({ radio: 0.075, en: [x, y + h + 0.02, z], escala: [1, 0.55, 1], lados: 8, color: col });
    p.esfera({ radio: 0.032, en: [x, y + h + 0.052, z], lados: 6, color: col === '#ffd23f' ? '#b5651d' : '#ffd23f', tinta: false });
  }
  return p.fin();
});

registrar('rio', { mundo: M, desc: 'Tramo de río con orillas de tierra: `largo` a lo ancho del plano (eje X; gíralo 90 para que venga hacia cámara) y `ancho` del agua. El agua corre sola.', op: { largo: 40, ancho: 5, color: '#2f8fd8', orilla: '#c9a068', velocidad: 0.25 } }, (o) => {
  const p = new Pieza('rio', { tinta: 'suelo' });
  const agua = tex.agua({ color: o.color, metros: 5 });
  if (o.orilla) p.plano({ suelo: true, tam: [o.largo, o.ancho + 1.4], en: [0, 0.012, 0], textura: tex.tierra({ color: o.orilla, piedras: 60 }), sombra: false });
  p.plano({ suelo: true, tam: [o.largo, o.ancho], en: [0, 0.024, 0], textura: agua, sombra: false });
  p.anima((t) => { agua.offset.x = -(t * o.velocidad) / 5; });
  return p.fin();
});

registrar('mar', { mundo: M, desc: 'Mar: plano grande de agua (400×300 m) con oleaje que se mueve; ponlo con su borde donde acabe la tierra (p. ej. en: [0, 0, -160]).', op: { ancho: 400, fondo: 300, color: '#2b86d6', velocidad: 0.6 } }, (o) => {
  const p = new Pieza('mar', { tinta: 'suelo' });
  const agua = tex.agua({ color: o.color, metros: 9 });
  p.plano({ suelo: true, tam: [o.ancho, o.fondo], en: [0, 0.03, 0], textura: agua, sombra: false });
  p.anima((t) => { agua.offset.y = (t * o.velocidad) / 9; agua.offset.x = Math.sin(t * 0.4) * 0.03; });
  return p.fin();
});

registrar('colina', { mundo: M, desc: 'Montículo suave de hierba que se apoya en el suelo (`radio` 8 m, `alto` 2,5). Va sin tinta (como el terreno): no lleva línea ni contra el suelo ni contra el cielo.', op: { radio: 8, alto: 2.5, color: '#58a83a', fondo: 1 } }, (o) => {
  const p = new Pieza('colina', { tinta: 'suelo' });
  p.esfera({ radio: o.radio, en: [0, -0.02, 0], escala: [1, o.alto / o.radio, o.fondo], media: true, lados: 28, textura: tex.hierba({ color: o.color }), sombra: false, tinta: false });
  return p.fin();
});

registrar('montana', { mundo: M, desc: 'Montaña facetada de fondo medio (`radio` 30 m, `alto` 38) con la cumbre nevada; con tinta en la silueta. Ponla lejos (z de −80 a −200).', op: { radio: 30, alto: 38, color: '#7d8fc0', nieve: '#f4f7ff', semilla: 1 } }, (o) => {
  const p = new Pieza('montana', { tinta: 'edificio' });
  const r = azar(o.semilla), g = r() * 360;
  p.cilindro({ radio: o.radio, radio2: o.radio * 0.02, alto: o.alto, lados: 7, plana: true, en: [0, -0.5, 0], gira: g, color: o.color, sombra: false });
  for (const [k, a] of [[0.62, g + 40], [0.5, g + 205]]) p.cilindro({ radio: o.radio * 0.7, radio2: o.radio * 0.02, alto: o.alto * k, lados: 6, plana: true, en: [Math.cos(a * G) * o.radio * 0.62, -0.5, Math.sin(a * G) * o.radio * 0.4], gira: a, color: tono(o.color, 0.94), sombra: false, funde: true });
  if (o.nieve) p.cilindro({ radio: o.radio * 0.31, radio2: o.radio * 0.012, alto: o.alto * 0.3, lados: 7, plana: true, en: [0, o.alto * 0.705 - 0.5, 0], gira: g, color: o.nieve, sombra: false, funde: true });
  return p.fin();
});

registrar('tronco', { mundo: M, desc: 'Tronco caído (2,4 m de largo, 0,35 de radio) con anillos en los cortes y una rama. A lo largo de X.', op: { largo: 2.4, radio: 0.35, color: TRONCO } }, (o) => {
  const p = new Pieza('tronco');
  const L = o.largo, R = o.radio, t = texAnillos('#d9b382');
  p.cilindro({ radio: R, alto: L, lados: 12, en: [-L / 2, R * 0.92, 0], gira: [0, 0, -90], textura: tex.tablones({ color: o.color, tablas: 6, metros: 1.2 }) });
  for (const s of [-1, 1]) p.plano({ tam: [R * 2, R * 2], en: [s * (L / 2 + 0.004), R * 0.92, 0], gira: s * 90, textura: t, alfa: 0.5, funde: true });
  p.cilindro({ radio: R * 0.3, radio2: R * 0.22, alto: R * 1.3, lados: 7, en: [L * 0.18, R * 1.5, 0], gira: [20, 0, -25], color: o.color });
  return p.fin();
});

registrar('tocon', { mundo: M, desc: 'Tocón de árbol (0,5 m de alto) con anillos arriba y raíces; sirve de asiento. `hacha` le clava un hacha.', op: { alto: 0.5, radio: 0.38, color: TRONCO, hacha: false } }, (o) => {
  const p = new Pieza('tocon');
  const R = o.radio, H = o.alto;
  p.torno({ perfil: [[R * 1.35, 0], [R * 1.05, H * 0.2], [R, H]], lados: 11, textura: tex.tablones({ color: o.color, tablas: 6, metros: 1.2 }) });
  p.plano({ suelo: true, tam: [R * 2, R * 2], en: [0, H + 0.003, 0], textura: texAnillos('#d9b382'), alfa: 0.5, funde: true });
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; p.cilindro({ radio: R * 0.3, radio2: 0.03, alto: R * 1.1, lados: 6, en: [Math.cos(a) * R * 0.85, R * 0.12, Math.sin(a) * R * 0.85], gira: [0, -a / G, -78], color: o.color, funde: true }); }
  if (o.hacha) { p.cilindro({ radio: 0.025, alto: 0.7, lados: 6, en: [0.05, H - 0.02, 0], gira: [0, 0, -38], color: '#b98a55' }); p.caja({ tam: [0.22, 0.16, 0.03], en: [0.04, H - 0.02, 0], gira: [0, 0, -38], color: '#aab4c3' }); }
  return p.fin();
});

registrar('seta', { mundo: M, desc: 'Seta de cuento (0,4 m) de sombrero rojo con lunares. `tam` la escala.', op: { tam: 0.4, color: '#e23b3b', lunares: '#fff6dc' } }, (o) => {
  const p = new Pieza('seta');
  const s = o.tam;
  p.torno({ perfil: [[s * 0.2, 0], [s * 0.14, s * 0.3], [s * 0.16, s * 0.58]], lados: 10, color: '#f3ead7' });
  p.esfera({ radio: s * 0.5, en: [0, s * 0.52, 0], escala: [1, 0.72, 1], media: true, lados: 14, color: o.color });
  p.cilindro({ radio: s * 0.5, radio2: s * 0.16, alto: s * 0.06, lados: 14, en: [0, s * 0.52, 0], gira: [180, 0, 0], color: '#f0d9c0', funde: true });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, b = 0.35 + (i % 2) * 0.32; p.esfera({ radio: s * 0.075, en: [Math.cos(a) * s * 0.5 * Math.cos(b), s * 0.52 + Math.sin(b) * s * 0.36, Math.sin(a) * s * 0.5 * Math.cos(b)], escala: [1, 0.5, 1], lados: 7, color: o.lunares, tinta: false }); }
  return p.fin();
});

registrar('nenufar', { mundo: M, desc: 'Nenúfar (hoja de 0,6 m con su muesca) para poner sobre el agua; `flor` añade la flor rosa.', op: { radio: 0.3, color: '#4c9f3e', flor: true } }, (o) => {
  const p = new Pieza('nenufar');
  p.cilindro({ radio: o.radio, alto: 0.02, lados: 16, arco: 320, en: [0, 0.03, 0], color: o.color, sombra: false });
  if (o.flor) {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 360; p.cilindro({ radio: 0.03, radio2: 0.002, alto: 0.13, lados: 5, en: [Math.cos(a * G) * 0.02, 0.05, Math.sin(a * G) * 0.02], gira: [0, -a, -48], color: i % 2 ? '#ff9fc2' : '#ffd0e0', funde: i > 0 }); }
    p.esfera({ radio: 0.03, en: [0, 0.08, 0], lados: 6, color: '#ffd23f', tinta: false });
  }
  return p.fin();
});

registrar('cactus', { mundo: M, desc: 'Cactus de desierto con dos brazos (2,2 m). `flor` pone una flor arriba.', op: { alto: 2.2, color: '#4f9d57', flor: true } }, (o) => {
  const p = new Pieza('cactus');
  const H = o.alto, R = H * 0.1;
  p.cilindro({ radio: R, alto: H - R, lados: 10, en: [0, 0, 0], color: o.color });
  p.esfera({ radio: R, en: [0, H - R, 0], lados: 10, color: o.color, funde: true });
  for (const [s, y0, y1] of [[-1, 0.42, 0.74], [1, 0.3, 0.62]]) p.tubo({ puntos: [[s * R * 0.6, H * y0, 0], [s * R * 2.6, H * y0, 0], [s * R * 2.9, H * (y0 + 0.08), 0], [s * R * 2.9, H * y1, 0]], radio: R * 0.62, lados: 8, color: tono(o.color, 1.06) });
  if (o.flor) p.esfera({ radio: R * 0.42, en: [0, H + R * 0.1, 0], escala: [1, 0.6, 1], lados: 8, color: '#ff5d9e' });
  return p.fin();
});

registrar('juncos', { mundo: M, desc: 'Mata de juncos de ribera (1,3 m) con sus espigas marrones, para orillas de río o charca.', op: { alto: 1.3, n: 7, color: '#5aa046', semilla: 1 } }, (o) => {
  const p = new Pieza('juncos');
  const r = azar(o.semilla);
  for (let i = 0; i < o.n; i++) {
    const x = r.entre(-0.3, 0.3), z = r.entre(-0.2, 0.2), h = o.alto * r.entre(0.65, 1), inc = [r.entre(-7, 7), 0, r.entre(-9, 9)];
    p.cilindro({ radio: 0.016, alto: h, lados: 5, en: [x, 0, z], gira: inc, color: matiz(o.color, r, 0.2), tinta: false });
    if (i % 2 === 0) p.cilindro({ radio: 0.04, alto: 0.2, lados: 7, en: punta(x, z, h * 0.78, inc), gira: inc, color: '#6b4428' });
  }
  for (let i = 0; i < 6; i++) p.cilindro({ radio: 0.03, radio2: 0.002, alto: o.alto * r.entre(0.3, 0.55), lados: 4, en: [r.entre(-0.32, 0.32), 0, r.entre(-0.2, 0.2)], gira: [r.entre(-20, 20), r() * 180, r.entre(-28, 28)], color: matiz(o.color, r, 0.2), tinta: false, sombra: false });
  return p.fin();
});

registrar('charco', { mundo: M, desc: 'Charco o charca de agua (óvalo de `ancho`×`fondo` m) pegado al suelo, con su borde de barro.', op: { ancho: 2.2, fondo: 1.4, color: '#4a9fe0', borde: '#8a6a45' } }, (o) => {
  const p = new Pieza('charco', { tinta: 'suelo' });
  if (o.borde) p.cilindro({ radio: 0.5, alto: 0.012, lados: 18, en: [0, 0.004, 0], escala: [o.ancho * 1.12, 1, o.fondo * 1.15], color: o.borde, sombra: false });
  p.cilindro({ radio: 0.5, alto: 0.012, lados: 18, en: [0, 0.014, 0], escala: [o.ancho, 1, o.fondo], color: o.color, sombra: false });
  p.cilindro({ radio: 0.5, alto: 0.004, lados: 12, en: [-o.ancho * 0.12, 0.026, -o.fondo * 0.1], escala: [o.ancho * 0.36, 1, o.fondo * 0.2], color: mezclaColor(o.color, '#ffffff', 0.55), sombra: false, tinta: false });
  return p.fin();
});

registrar('camino', { mundo: M, desc: 'Banda de camino pegada al suelo: `largo` hacia el fondo (eje Z; gíralo 90 para cruzar el plano) por `ancho`. `textura`: "tierra", "adoquin", "hormigon", "baldosa", "tablones"...', op: { largo: 30, ancho: 3, textura: 'tierra', color: null } }, (o) => {
  const p = new Pieza('camino', { tinta: 'suelo' });
  const fn = tex[o.textura] || tex.tierra;
  p.plano({ suelo: true, tam: [o.ancho, o.largo], en: [0, 0.014, 0], textura: fn(o.color ? { color: o.color } : {}), sombra: false });
  return p.fin();
});

registrar('trigal', { mundo: M, desc: 'Parcela de trigo maduro (8 m de ancho, 5 de fondo y 0,8 de alto): surcos dorados a lo largo de X con espigas sueltas en el borde de delante.', op: { ancho: 8, fondo: 5, alto: 0.8, color: '#e2b84a', semilla: 1 } }, (o) => {
  const p = new Pieza('trigal');
  const r = azar(o.semilla), W = o.ancho, D = o.fondo, H = o.alto, filas = Math.max(2, Math.round(D / 0.55)), paso = D / filas;
  const paja = tex.paja({ color: o.color, metros: 1.2 });
  for (let f = 0; f < filas; f++) p.cilindro({ radio: 0.5, alto: W, lados: 8, arco: 180, en: [W / 2, 0, -D / 2 + (f + 0.5) * paso], gira: [0, 0, 90], escala: [H * r.entre(1.5, 1.8), 1, paso * 1.06], textura: paja, tinte: f % 2 ? '#ffffff' : '#f2e2c0' });
  const n = Math.round(W * 6);
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + ((i + r()) / n) * W, z = D / 2 + r.entre(-0.1, 0.25), h = H * r.entre(0.9, 1.25), inc = [r.entre(-8, 8), 0, r.entre(-10, 10)];
    p.cilindro({ radio: 0.012, alto: h, lados: 4, en: [x, 0, z], gira: inc, color: tono(o.color, 0.85), tinta: false, sombra: false });
    p.esfera({ radio: 0.05, en: punta(x, z, h, inc), escala: [0.55, 1.7, 0.55], lados: 5, color: mezclaColor(o.color, '#fff0a0', 0.3), tinta: false, sombra: false });
  }
  return p.fin();
});

registrar('enredadera', { mundo: M, desc: 'Hiedra que trepa por una pared (`ancho`×`alto` m): trasera en z=0, nace en el suelo. `semilla` cambia el dibujo.', op: { ancho: 2, alto: 3, color: '#3f8f3a', semilla: 1 } }, (o) => {
  const p = new Pieza('enredadera');
  const r = azar(o.semilla);
  for (let k = 0; k < 3; k++) {
    let x = r.entre(-0.3, 0.3) * o.ancho, y = 0; const pts = [[x, 0, 0.03]];
    const tope = o.alto * r.entre(0.6, 1);
    while (y < tope) { y += r.entre(0.3, 0.5); x = Math.max(-o.ancho / 2, Math.min(o.ancho / 2, x + r.entre(-0.35, 0.35))); pts.push([x, y, 0.03]); }
    p.tubo({ puntos: pts, radio: 0.018, lados: 4, color: '#5a4226', tinta: false, sombra: false });
    for (const [px, py] of pts) for (let i = 0; i < 3; i++) p.esfera({ radio: r.entre(0.1, 0.17), en: [px + r.entre(-0.22, 0.22), py + r.entre(-0.15, 0.15), 0.05], escala: [1, 0.9, 0.3], lados: 6, color: matiz(o.color, r, 0.26), funde: i > 0 });
  }
  return p.fin();
});
