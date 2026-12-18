// Utilidades sin estado: azar con semilla, curvas, colores. Nada aquí mira un reloj.

/** Generador con semilla (mulberry32). `const r = azar(7); r()` da siempre la misma serie en [0,1). */
export function azar(semilla = 1) {
  let a = (Math.floor(semilla * 2654435761) ^ 0x9e3779b9) >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.entre = (lo, hi) => lo + (hi - lo) * f();
  f.entero = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.elige = (lista) => lista[Math.floor(f() * lista.length) % lista.length];
  f.signo = () => (f() < 0.5 ? -1 : 1);
  return f;
}

/** Número pseudoaleatorio en [0,1) a partir de uno o dos números (sin estado). */
export function ruido1(n, m = 0) {
  let h = (Math.imul(Math.floor(n) | 0, 374761393) + Math.imul(Math.floor(m) | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Semilla numérica a partir de un texto. */
export function semillaDe(texto) {
  let h = 2166136261;
  const s = String(texto);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 1000003;
}

export const limita = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const mezcla = (a, b, k) => a + (b - a) * k;
export const mezcla3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const escalon = (a, b, x) => { const t = limita((x - a) / (b - a || 1e-9)); return t * t * (3 - 2 * t); };
export const rad = (g) => (g * Math.PI) / 180;

/** Curvas de 0..1 a 0..1. `rafaga`: rápido al empezar y frena; `latigo`: whip-pan/crash-zoom; `golpe`: impacto con micro-rebote. */
export const CURVAS = {
  lineal: (k) => k,
  rafaga: (k) => 1 - Math.pow(1 - k, 3.2),
  suave: (k) => k * k * k * (k * (k * 6 - 15) + 10),
  entra: (k) => k * k * k,
  sale: (k) => 1 - Math.pow(1 - k, 3),
  rebote: (k) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
  latigo: (k) => (k < 0.5 ? 0.5 * Math.pow(2 * k, 4.2) : 1 - 0.5 * Math.pow(2 * (1 - k), 4.2)),
  golpe: (k) => (k >= 1 ? 1 : 1 - Math.pow(1 - k, 4.2) * Math.cos(k * Math.PI * 1.15)),
  elastico: (k) => 1 + 1.35 * Math.pow(k - 1, 3) + 0.35 * Math.pow(k - 1, 2),
};
export const curva = (nombre, k) => (CURVAS[nombre] || CURVAS.rafaga)(limita(k));

// ---- colores (#rrggbb en sRGB) ----
export function aRgb(hex) {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const aHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(limita(v, 0, 255)).toString(16).padStart(2, '0')).join('');
/** Aclara (k>1) u oscurece (k<1) multiplicando. */
export function tono(hex, k) { const [r, g, b] = aRgb(hex); return aHex(r * k, g * k, b * k); }
/** Mezcla dos colores (t=0 → a, t=1 → b). */
export function mezclaColor(a, b, t) { const A = aRgb(a), B = aRgb(b); return aHex(mezcla(A[0], B[0], t), mezcla(A[1], B[1], t), mezcla(A[2], B[2], t)); }
/** Sombra de dibujos de un color: más oscuro y girado hacia el azul violeta (nunca hacia el marrón). */
export function sombraDe(hex, k = 0.62) { return mezclaColor(tono(hex, k), '#3a3a8c', 0.18); }
export function rgba(hex, a) { const [r, g, b] = aRgb(hex); return `rgba(${r},${g},${b},${a})`; }
