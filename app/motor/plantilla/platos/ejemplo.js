// Un plató = un fichero que exporta su declaración. Se prueba solo, sin tocar historia.js:
//   node banco.mjs platos/ejemplo.js            (fotos en fotos-banco/ejemplo/)
//   node banco.mjs platos/ejemplo.js --luz noche
// Convenios: metros, Y arriba, el fondo en −Z y la cámara mirando desde +Z; x a la derecha del plano.
export default {
  luz: 'dia',                                   // dia | amanecer | atardecer | noche | interior_calido | interior_frio
  cielo: { nubes: 9 },
  suelo: 'hierba',                              // una textura por nombre, un color '#...' o { textura: { tipo, ... } }
  fondos: [{ tipo: 'montanas', distancia: 480, alto: 140, base: -8 }, { tipo: 'colinas', distancia: 280, alto: 50, base: -3 }],
  marcas: { centro: [0, 0, 0], puerta: [0, 0, -6] },   // sitios con nombre: valen como `en:` en piezas, actores y efectos
  piezas: [
    ['casa', { en: [-4, 0, -7], gira: 12 }],
    ['casa', { en: [4.5, 0, -8], gira: -10, pisos: 2, semilla: 4 }],
    ['pozo', { en: [3, 0, -1.5] }],
    ['valla', { en: [-5, 0, 1], largo: 5, gira: 20 }],
    ['cartel', { en: [-2.2, 0, -2.5], texto: 'PLANTILLA' }],
    ['arbol', { dispersa: { n: 10, zona: [-30, -30, 30, 8], semilla: 3, libre: [[0, -2, 9]], separa: 5 } }],
    ['flores', { dispersa: { n: 8, zona: [-8, -5, 8, 4], semilla: 2, libre: [[0, 0, 2]] } }],
  ],
  banco: { centro: [0, 0, -2], amplitud: 13 },  // cómo lo fotografía el banco de pruebas (opcional)
};
