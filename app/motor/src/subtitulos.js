// Subtítulos: una palabra cada vez (dos o tres si son muy cortas), blanca, sans redonda muy gruesa, contorno negro
// fino y sombra, centrada hacia el 70 % de la altura, cambio en seco y nada durante los silencios.
// Se pintan en un lienzo 2D encima del de three (no son texto del DOM: `check` no los audita como texto).
import { FUENTE } from './pintura.js';

const FIN_FRASE = /[.!?…:;,)»"]$/;

/** Agrupa las palabras en lo que se enseña cada vez: [{ texto, ini, fin }]. */
export function agruparPalabras(palabras, { maxLetras = 9, maxPalabras = 3, hueco = 0.16, silencio = 0.32 } = {}) {
  const grupos = [];
  let i = 0;
  while (i < palabras.length) {
    const g = [palabras[i]]; let letras = palabras[i].texto.length;
    while (g.length < maxPalabras && i + g.length < palabras.length) {
      const ant = g[g.length - 1], sig = palabras[i + g.length];
      const corta = sig.texto.length <= 3 || ant.texto.length <= 3;
      if (!corta || letras + sig.texto.length > maxLetras || sig.ini - ant.fin > hueco || FIN_FRASE.test(ant.texto)) break;
      g.push(sig); letras += sig.texto.length;
    }
    grupos.push({ texto: g.map((w) => w.texto).join(' '), ini: g[0].ini, fin: g[g.length - 1].fin });
    i += g.length;
  }
  // cada grupo aguanta hasta el siguiente, salvo que haya un silencio
  for (let k = 0; k < grupos.length; k++) {
    const sig = grupos[k + 1];
    grupos[k].hasta = sig && sig.ini - grupos[k].fin <= silencio ? sig.ini : grupos[k].fin + 0.1;
  }
  return grupos;
}

export class Subtitulos {
  /** `o`: { activo, y (0..1, por defecto 0.70), tam (fracción de la altura, 0.0375), color, borde, mayusculas, maxLetras... } */
  constructor(lienzo, ancho, alto, palabras, o = {}) {
    this.c = lienzo; this.g = lienzo.getContext('2d'); this.w = ancho; this.h = alto;
    this.o = { activo: true, y: 0.7, tam: 0.0375, color: '#ffffff', borde: '#0b0b0d', mayusculas: false, ...o };
    this.grupos = this.o.activo ? agruparPalabras(palabras, this.o) : [];
    this.actual = -2;
  }
  _indice(t) {
    const g = this.grupos; let lo = 0, hi = g.length - 1, r = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (g[m].ini <= t) { r = m; lo = m + 1; } else hi = m - 1; }
    return r >= 0 && t < g[r].hasta ? r : -1;
  }
  /** Texto visible en t (o '' si no hay). */
  textoEn(t) { const i = this._indice(t); return i < 0 ? '' : this.grupos[i].texto; }
  pintar(t) {
    const i = this._indice(t);
    if (i === this.actual) return;
    this.actual = i;
    const g = this.g, o = this.o;
    g.clearRect(0, 0, this.w, this.h);
    if (i < 0) return;
    let texto = this.grupos[i].texto; if (o.mayusculas) texto = texto.toUpperCase();
    let tam = Math.round(this.h * o.tam);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
    g.font = `900 ${tam}px ${FUENTE}, sans-serif`;
    const max = this.w * 0.86, ancho = g.measureText(texto).width;
    if (ancho > max) { tam = Math.floor((tam * max) / ancho); g.font = `900 ${tam}px ${FUENTE}, sans-serif`; }
    const x = this.w / 2, y = this.h * o.y;
    g.lineWidth = tam * 0.2; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.strokeText(texto, x, y + tam * 0.09);
    g.lineWidth = tam * 0.17; g.strokeStyle = o.borde; g.strokeText(texto, x, y);
    g.fillStyle = o.color; g.fillText(texto, x, y);
  }
}
