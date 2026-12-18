// La historia de un corto. La referencia completa está en motor/API.md.
// Fotos:   npx hyperframes@<versión> snapshot . --at 0.5,2.8 --no-end --timeout 90000      (la versión, en version-hyperframes.txt)
// Puerta:  npx hyperframes@<versión> check .
// OJO: la duración del vídeo es el `data-duration` de index.html (HyperFrames la lee del HTML): cámbiala allí.
import { crearCorto } from './motor/src/motor.js';
import ejemplo from './platos/ejemplo.js';

crearCorto({
  duracion: 4,                       // la misma que data-duration
  palabras: './palabras.json',       // [{ i, texto, ini, fin }]: los tiempos de la historia se atan al índice i ('p3', 'p3f', 'p3+0.2')
  platos: { ejemplo },
  reparto: {
    ana: { ropa: { color: '#2e86de', cinturon: '#5b3a29' }, pelo: 'coleta', colorPelo: '#8a4b2a' },
    luis: { cuerpo: 'tunica', ropa: { color: '#c0392b', patron: 'franjas', color2: '#f6e7b8' }, sombrero: 'gorro' },
  },
  planos: [
    { plato: 'ejemplo', de: 0,
      camara: [
        { a: ['ana', 'luis'], plano: 'entero', lado: -8 },            // la primera clave es la pose inicial
        { t: 'p1', a: 'ana', plano: 'medio', lado: 14 },               // en la palabra 1, ráfaga hasta Ana
      ],
      actores: {
        ana: { en: [-0.7, 0, 0], mira: 'der', pose: 'saludar', expresion: 'contento', habla: ['p0', 'p4f'] },
        luis: { en: [0.9, 0, 0.2], mira: 'izq', expresion: 'pensativo', acciones: [{ t: 'p4', expresion: 'sorpresa', pose: 'arriba' }] },
      } },
    { plato: 'ejemplo', de: 'p5', transicion: 'destello',
      camara: [{ a: 'luis', plano: 'primer', lado: -10 }],
      actores: { luis: { en: [0.9, 0, 0.2], mira: 'izq', expresion: 'pillo', pose: 'pensar', habla: true } },
      efectos: [{ tipo: 'interrogacion', sobre: 'luis', t: 'p5' }] },
  ],
});
