// Demo del motor: 20 s, tres platós, todas las transiciones, una multitud, efectos y subtítulos.
import { crearCorto } from './motor/src/motor.js';
import castillo from './platos/castillo.js';
import cuarto from './platos/cuarto.js';
import banco from './platos/banco.js';

crearCorto({
  duracion: 20,
  palabras: './palabras.json',
  platos: { castillo, cuarto, banco },
  reparto: {
    rey: { cuerpo: 'tunica', ropa: { color: '#7b2d8e', patron: 'banda', color2: '#f2c230' }, sombrero: 'corona', barba: 'larga', colorBarba: '#e6dfd2', cejas: 'gruesas' },
    guardia: { ropa: { color: '#8f9aa8', patron: 'escamas', cinturon: '#5b3a29' }, sombrero: 'casco', bigote: 'grande' },
    progra: { ropa: { color: '#2e86de', letra: 'A', color2: '#ffd23f' }, pelo: 'coleta', colorPelo: '#8a4b2a', gafas: 'redondas', pestanas: true },
    banquero: { ropa: { color: '#2f3545', patron: 'traje', color2: '#f3f0e8', corbata: '#c0392b' }, sombrero: 'chistera', bigote: 'fino', ancho: 1.15 },
  },
  planos: [
    // 1 · «En el año mil, el rey Bermudo guardaba su oro» — general del castillo y ráfaga hasta el rey
    { plato: 'castillo', de: 0, multitudes: [],
      camara: [
        { a: 'muralla', alto: 19, apunta: 0.4, lado: -9, altura: 7, focal: 40 },
        { t: 'p4', a: 'rey', plano: 'medio', lado: 18, focal: 45 },
      ],
      actores: {
        rey: { en: 'rey', pose: 'jarras', expresion: 'orgulloso', acciones: [{ t: 'p8', pose: 'senalar', mira: 'izq', expresion: 'codicia' }] },
        guardia: { en: [2.7, 0, -0.6], mira: 'izq', objeto: 'lanza', pose: 'sostener', expresion: 'serio' },
      },
      efectos: [{ tipo: 'brillos', en: [-1.7, 0.75, 1.0], t: 'p8', hasta: 'p10', n: 6 }] },
    // 2 · «tras la muralla más alta del reino» — contrapicado con inclinación holandesa
    { plato: 'castillo', de: 'p10', multitudes: [],
      camara: [
        { pos: [3.4, 0.5, 3.2], mira: [0, 5.6, -9], focal: 24, balanceo: -8 },
        { t: 'p12', pos: [2.2, 0.45, 0.2], mira: [0, 7.6, -9], focal: 24, balanceo: -4, mov: 'suave', dur: 1.7 },
      ],
      actores: { guardia: { en: [1.9, 0, -7.4], mira: 'izq', objeto: 'lanza', pose: 'sostener' } } },
    // 3 · «¡Nadie pasa!, gritó a su ejército» — destello, primer plano, sacudida y la tropa
    { plato: 'castillo', de: 'p17', transicion: 'destello', multitudes: ['ejercito'], sacudidas: ['p17', 'p18'],
      camara: [
        { a: 'rey', plano: 'primer', lado: -22, focal: 50 },
        { t: 'p19+0.12', pos: [-2.6, 2.5, -0.8], mira: [0.4, 1.0, 10], focal: 30, mov: 'corte' },
      ],
      actores: {
        rey: { en: 'rey', pose: 'alto', expresion: 'grito', habla: ['p17', 'p18f'], acciones: [{ t: 'p19', pose: 'senalar', expresion: 'enfado' }] },
        guardia: { en: [-1.1, 0, 3.4], mira: 'der', espaldas: true, objeto: 'lanza', pose: 'sostener', acciones: [{ t: 'p19+0.2', anda: [0.1, 0, 6.8], dur: 1.8 }] },
      },
      efectos: [
        { tipo: 'exclamacion', sobre: 'rey', t: 'p17' },
        { tipo: 'polvo', en: [-3, 0, 7.4], t: 'p20' }, { tipo: 'polvo', en: [2.5, 0, 7.4], t: 'p20+0.3' }, { tipo: 'polvo', en: [0, 0, 7.4], t: 'p21+0.2' },
      ] },
    // 4 · «Mil años después, una programadora sin dormir encontró la puerta de atrás» — fundido a otro sitio y otra época
    { plato: 'cuarto', de: 'p23', transicion: 'fundido',
      camara: [
        { pos: [-1.6, 1.75, 3.4], mira: [1.0, 1.05, -1.8], focal: 26 },
        { t: 'p26', a: 'progra', plano: 'medio', lado: -30, focal: 45 },
        { t: 'p30', a: 'progra', plano: 'primer', lado: -14, focal: 50 },
      ],
      actores: {
        progra: { en: 'puesto', mira: 'der', pose: 'teclear', expresion: 'aburrido',
          acciones: [{ t: 'p28', expresion: 'nervioso' }, { t: 'p30', expresion: 'sorpresa', pose: 'arriba', bote: true }, { t: 'p32', expresion: 'pillo', pose: 'frotar' }] },
      },
      efectos: [{ tipo: 'sudor', sobre: 'progra', t: 'p28', hasta: 'p30' }, { tipo: 'bombilla', sobre: 'progra', t: 'p30' }] },
    // 5 · «una contraseña de cuatro letras» — detalle de la pantalla
    { plato: 'cuarto', de: 'p35', foco: 'pantalla', desenfoque: 10, sacudidas: ['p39'],
      camara: [{ pos: [0.5, 1.22, -0.95], mira: [1.7, 1.2, -1.2], focal: 45, empuje: 0.09 }],
      efectos: [{ tipo: 'chispas', en: 'pantalla', t: 'p38', color: '#8ff7d6' }, { tipo: 'destello', en: 'pantalla', t: 'p39', color: '#bff9ea', escala: 0.6 }] },
    // 6 · «Y al atardecer, el banco más seguro del mundo estaba vacío» — barrido, general y ráfaga al banquero
    { plato: 'banco', de: 'p40', transicion: 'barrido',
      camara: [
        { a: 'banco', alto: 17, apunta: 0.3, lado: 10, altura: 3, focal: 30 },
        { t: 'p49', a: 'banquero', plano: 'medio', lado: 12, focal: 45, sigue: true },
      ],
      actores: {
        banquero: { en: 'puerta', mira: 'der', expresion: 'miedo', pose: 'arriba',
          acciones: [{ t: 'p43', anda: 'plaza', dur: 1.5 }, { t: 'p49', expresion: 'llorando', pose: 'taparse' }, { t: 'p50', cae: true, expresion: 'mareado', pose: 'abajo' }] },
      },
      efectos: [
        { tipo: 'billetes', en: [0.4, 0.4, -1.4], t: 'p43', dur: 3.2, n: 14 },
        { tipo: 'sudor', sobre: 'banquero', t: 'p44', hasta: 'p49' },
        { tipo: 'polvo', en: 'plaza', t: 'p50+0.3' }, { tipo: 'estrellas', sobre: 'banquero', t: 'p50+0.35', dur: 1.0 },
      ] },
    // 7 · «¿La contraseña? Oro.» — corte, y la luz se va a la noche
    { plato: 'banco', de: 'p51', luz: { de: { base: 'atardecer', sol: { az: 52, el: 14 } }, a: 'noche', desde: 'p51', hasta: 'p53f' },
      camara: [
        { a: 'progra', plano: 'medio', lado: -16, focal: 45 },
        { t: 'p53', a: 'progra', plano: 'primer', lado: -8, focal: 50 },
      ],
      actores: {
        progra: { en: 'huida', mira: 'der', objeto: 'saco', pose: 'sostener', expresion: 'pillo', habla: ['p53', 'p53f'],
          acciones: [{ t: 'p53', expresion: 'guino', bote: true }] },
      },
      efectos: [{ tipo: 'monedas', actor: 'progra', ancla: 'manoDer', desplaza: [0.25, -0.1, 0.15], escala: 0.7, t: 'p53', n: 14 }, { tipo: 'notas', junto: 'progra', t: 'p51', dur: 1.6, dir: -1 }] },
  ],
});
