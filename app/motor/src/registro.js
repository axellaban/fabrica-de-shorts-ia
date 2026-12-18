// Registro del kit de piezas. Cada fichero de `kit/` llama a `registrar(nombre, ficha, fn)`.
//   ficha: { mundo: 'medieval' | 'actual' | 'dinero' | 'naturaleza' | 'comun', desc: 'una línea', op: { opción: valor por defecto, ... } }
//   fn(o): recibe las opciones ya mezcladas con los valores por defecto y devuelve un THREE.Group (una `Pieza` terminada).
export const KIT = {};
export const FICHAS = {};

export function registrar(nombre, ficha, fn) {
  if (KIT[nombre]) throw new Error(`pieza repetida en el kit: «${nombre}»`);
  FICHAS[nombre] = { mundo: 'comun', desc: '', op: {}, ...ficha };
  KIT[nombre] = (o = {}) => {
    const g = fn({ ...FICHAS[nombre].op, ...o });
    if (!g || !g.isObject3D) throw new Error(`la pieza «${nombre}» no ha devuelto un grupo (¿falta "return p.fin()"?)`);
    g.userData.pieza = nombre;
    return g;
  };
}

/** Construye una pieza del kit por su nombre. */
export function hacer(nombre, opciones) {
  const fn = KIT[nombre];
  if (!fn) {
    const n = Object.keys(KIT);
    const parecidas = n.filter((k) => k.includes(nombre) || nombre.includes(k)).slice(0, 6);
    throw new Error(`no hay pieza «${nombre}» en el kit.${parecidas.length ? ' ¿Querías: ' + parecidas.join(', ') + '?' : ''} (hay ${n.length}: ver API.md)`);
  }
  return fn(opciones);
}
