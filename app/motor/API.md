# El motor de la fábrica de shorts · referencia

Un corto es un proyecto de HyperFrames con tres cosas tuyas: `historia.js` (el reparto y los planos), `platos/<nombre>.js` (un
plató por fichero) y `palabras.json` (la marca de tiempo de cada palabra de la voz). El motor (`motor/`, una copia congelada)
monta mundos 3D de dibujos con tinta negra, personajes planos de cabeza redonda, cámara, efectos y subtítulos, y pinta
exactamente el instante que HyperFrames le pide: **mismo t, mismos píxeles**.

```
escena/
  index.html                 la composición (1080x1920, data-duration = duración del vídeo, data-no-timeline)
  historia.js                crearCorto({ palabras, platos, reparto, planos })
  palabras.json              [{ "i": 0, "texto": "A", "ini": 0.04, "fin": 0.116 }, ...]
  platos/<nombre>.js         export default { luz, cielo, suelo, fondos, piezas, ... }
  banco.mjs                  banco de pruebas de UN plató
  version-hyperframes.txt    la versión fijada de HyperFrames
  motor/{src,kit,vendor,fuentes}   el motor (no se edita aquí)
```

```bash
V=$(cat version-hyperframes.txt)
node banco.mjs platos/castillo.js                                     # fotos de un plató solo → fotos-banco/castillo/
npx hyperframes@$V snapshot . --at 1.2,4.5,9 --no-end --timeout 90000 # fotos de la historia → snapshots/
npx hyperframes@$V check .                                            # la puerta: tiene que pasar
npx hyperframes@$V render . --quality looks --fps 30 --workers 4 --browser-gpu --output renders/corto.mp4
```

## 1. Convenios

- **Metros**, Y hacia arriba. **El plató mira a la cámara en +Z**: el fondo queda en −Z y la derecha del plano es +X. Un
  personaje mide 1,7 m. Las piezas miran a +Z y se apoyan en y = 0.
- **Tiempos**: un número son segundos; `'p12'` es el inicio de la palabra 12 de `palabras.json`, `'p12f'` su final,
  `'p12+0.2'` 0,2 s después; `'+0.5'` es medio segundo desde el inicio del plano. Ata a palabras todo lo que acompañe a la
  voz: si se regenera la voz, nada se descoloca.
- **Posiciones**: `[x, y, z]` o el nombre de una **marca** del plató (`marcas: { trono: [0, 0, -3] }`).
- **Lados**: `'der'` e `'izq'` son siempre lados de la PANTALLA. Los personajes son tarjetas que miran a la cámara.
- **Colores**: `'#rrggbb'`, saturados y claros: el sombreado ya los oscurece y las sombras tiran a azul violeta.
- Nombres sin tildes ni eñes (`senalar`, `guino`, `montanas`), aunque los de personaje aceptan también la forma con tilde.

## 2. `crearCorto(def)`

```js
import { crearCorto } from './motor/src/motor.js';
import castillo from './platos/castillo.js';

crearCorto({
  duracion: 60,                 // la que manda es data-duration de index.html: ponlas iguales
  palabras: './palabras.json',  // o el array ya cargado
  platos: { castillo },
  reparto: { rey: { cuerpo: 'tunica', ropa: { color: '#7b2d8e' }, sombrero: 'corona', barba: 'larga' } },
  planos: [ { plato: 'castillo', de: 0, camara: { a: 'rey', plano: 'medio' }, actores: { rey: { en: [0, 0, 0], habla: true } } } ],
  // opcionales:
  subtitulos: { y: 0.70, tam: 0.0375, mayusculas: false },   // o false para quitarlos
  grado: { saturacion: 1.14, contraste: 1.06, vineta: 0.16, resplandor: 0.5, exposicion: 1 },   // corrige a todos los planos
  tinta: { color: '#0d0a12', cerca: 3.5, lejos: 2.3 },       // ancho de la línea en px (a 1080 de ancho) cerca y lejos
  calidad: 'alta',              // 'baja' se elige sola en un Chrome sin tarjeta (mismo encuadre y colores)
});
```

Registra su promesa en `window.__hf.buildReady.corto`, se engancha a `hf-seek` y deja `window.__corto` para depurar:
`__corto.render(3.2)`, `__corto.medir(30)` (ms por fotograma), `__corto.tiempos`, `__corto.tuberia.tinta.ver = true` (solo la
tinta). Si algo falla al montar, la pantalla sale **roja con el mensaje**; si sale **negra**, un fichero no ha cargado
(error de sintaxis o ruta de `import`).

## 3. Platós

```js
// platos/castillo.js
export default {
  luz: 'dia',                                  // ver §4
  cielo: { nubes: 11 },                        // nubes de dibujos (0 = ninguna); sol, luna y estrellas salen de la luz
  suelo: 'hierba',                             // textura por nombre | '#color' | { textura: { tipo: 'adoquin', color: '#b9aebd' }, y: 0 } | false
  fondos: [                                    // bandas pintadas alrededor del plató, de lejos a cerca
    { tipo: 'montanas', distancia: 520, alto: 150, base: -8 },
    { tipo: 'colinas', distancia: 300, alto: 56, base: -3 },
  ],
  marcas: { rey: [0, 0, 1.5], porton: [0, 0, -8] },
  piezas: [
    ['muralla', { en: [0, 0, -9], largo: 13, alto: 7, puerta: true, id: 'muralla' }],
    ['torre', { en: [-8.4, 0, -9], alto: 11 }],
    ['antorcha', { fila: { desde: [-2.3, 2.3, -8.18], hasta: [2.3, 2.3, -8.18], n: 2 } }],
    ['arbol', { dispersa: { n: 16, zona: [-48, -6, 48, 40], semilla: 5, libre: [[0, 6, 15]], separa: 6, escala: [0.9, 1.5] } }],
  ],
  multitudes: { /* ver §9 */ },
  banco: { centro: [0, 0, -4], amplitud: 16 }, // cómo lo fotografía el banco de pruebas (opcional)
};
```

- **Pieza**: `['nombre', { en, gira, escala, id, ...opciones propias }]`. `gira` en grados (un número = giro en Y; `[rx, ry, rz]`).
  Con `id` la pieza tiene nombre: la cámara puede apuntarle (`a: 'muralla'`) y `alFotograma` puede moverla.
  En vez del nombre vale una función `(o) => grupo` (una pieza tuya, §12).
- **Repeticiones** (en vez de `en`): `fila: { desde, hasta, n }`, `rejilla: { origen, nx, nz, dx, dz }`,
  `dispersa: { n, zona: [x0, z0, x1, z1], semilla, escala: [min, max], gira: true, libre: [[x, z, radio], ...], separa, y }`.
  `libre` deja claros (el camino, donde actúan los personajes). Cuatro o más copias sin luces ni animación se instancian.
- **Fondos**: `tipo` (montanas, colinas, bosque, ciudad, muralla, pueblo, dunas), `distancia`, `alto`, `base`, `color`,
  `color2`, `semilla`, `repite`, `bruma` (0..1) y, en ciudad y pueblo, `luces: true` + `encendidas: 0.4` (ventanas que brillan).
- **Sala** (interiores): `sala: { ancho: 8, fondo: 7, alto: 3.2, pared: '#3f51b8', suelo: 'tablones', techo: '#2c3170',
  zocalo: '#dcd6f0', zocaloAlto: 0.16, huecos: [{ pared: 'fondo', x: -1.7, y: 1.0, ancho: 1.4, alto: 1.3 }] }`.
  Suelo, pared del fondo (su cara interior en z = −fondo/2), izquierda y derecha (x = ±ancho/2) y techo opcional; sin pared
  de frente, para que la cámara mire desde +Z (`frente: true` la pone). `pared`, `suelo`, `techo` y `zocalo` admiten color o
  textura (`pared_fondo`, `pared_izq`, `pared_der` para una distinta). Un hueco con `y: 0` es una puerta; `arco: true` lo
  remata en medio punto; en las paredes laterales su `x` crece hacia la cámara. Por el hueco se ve el cielo y los `fondos`:
  la pieza `ventana` pone marco y cristal. `sombra: true` hace que la sala arroje sombra (sol que entra por la ventana).
  Con sala no hay suelo exterior salvo que lo pidas (`suelo: { textura: 'hierba', y: -0.05 }`).
- **`montar(plato)`**: función opcional que se llama al final: `plato.pon(['barril', { en: [1, 0, 0] }])`, `plato.piezas.id`,
  `plato.marcas`.

### El banco de pruebas de un plató

`node banco.mjs platos/<nombre>.js [--luz noche] [--at 0.5,1.5,2.5] [--sin-gpu]` fotografía el plató desde tres cámaras
(general, tres cuartos y un plano medio de un figurante) con dos figurantes para la escala, sin tocar `historia.js`, y deja
las fotos en `fotos-banco/<nombre>/`. Varios platós pueden probarse a la vez. El plató puede afinarlo con
`banco: { centro: [x, y, z], amplitud: 14, figurantes: [[x, y, z], [x, y, z]], camaras: [ ...claves de cámara... ] }`.
Para probar piezas sueltas hay `crearVitrina(['barril', ['casa', { pisos: 2 }]], { luz: 'noche' })` (una pieza por segundo).

## 4. Luz

Preajustes: `dia`, `amanecer`, `atardecer`, `noche`, `interior_calido` (lámparas, antorchas) e `interior_frio` (pantallas, neón).
Luz cálida, sombras azules o violetas. Se usan por nombre o con retoques:

```js
luz: 'atardecer'
luz: { base: 'atardecer', sol: { az: 52, el: 14 }, niebla: { lejos: 200 }, grado: { vineta: 0.3 } }
```

- `sol: { az, el, color: [r, g, b], fuerza }`: hacia dónde está el sol (o la luna, o la luz principal de un interior). `az` 0
  = detrás de la cámara (luz de frente), 90 = a la derecha, 180 = al fondo (contraluz). Es la única luz con sombras arrojadas.
- `ambiente: { cielo: [r, g, b], suelo: [r, g, b] }`: el color de las sombras (multiplicadores lineales).
- `cielo: { arriba, medio, horizonte, disco, tamDisco, halo, estrellas }`, `niebla: { color, cerca, lejos }`,
  `nubes: { luz }`, `tarjeta: { dir, amb }` (cuánta luz llega a los personajes), `puntuales` (cuánto cuentan lámparas y
  pantallas: de día 0,22; de noche 1), `fondo: { tinte, bruma }`, `grado: { exposicion, saturacion, contraste, vineta, resplandor }`.
- **Cambiar de luz con la historia**: cada plano puede llevar su `luz` (otro preajuste sobre el mismo plató), o una
  transición dentro del plano: `luz: { de: 'atardecer', a: 'noche', desde: 'p51', hasta: 'p53f' }`.
- **Charcos de luz**: las piezas con luz (`antorcha`, `lampara`, `farola`, `ordenador` con `luz: true`, `hoguera`...) llevan
  una luz puntual que tiñe el mundo y a los personajes. Un plató admite **10**; sobran las más débiles.

## 5. Reparto y actores

```js
reparto: {
  rey: { cuerpo: 'tunica', ancho: 1.1, altura: 1.75,
         ropa: { color: '#7b2d8e', color2: '#f2c230', patron: 'banda', cinturon: '#5b3a29', cuello: null, corbata: null, letra: null },
         sombrero: 'corona', pelo: null, colorPelo: '#4a3020', gafas: null, barba: 'larga', bigote: null, colorBarba: '#e6dfd2',
         cejas: 'gruesas', pestanas: false, piel: '#ffffff', piernas: '#231a2b' },
}
```

`cuerpo`: `'tubo'` (dos piernas de palo) o `'tunica'` (llega al suelo). `altura` en metros (1,7; un niño 1,2). Las listas de
sombreros, pelos, patrones, objetos, expresiones y poses están al final (§14). `gafas`: redondas, cuadradas, sol. `barba`:
corta, larga, perilla. `bigote`: fino, grande.

En cada plano, los actores que salen y lo que hacen:

```js
actores: {
  rey: { en: 'rey', mira: 'der', pose: 'jarras', expresion: 'orgulloso', objeto: null, habla: ['p17', 'p22f'],
         acciones: [
           { t: 'p8',  pose: 'senalar', expresion: 'codicia', mira: 'izq' },   // cambia en seco (con un pequeño bote)
           { t: 'p12', anda: [3, 0, 2], dur: 1.2 },                            // camina hasta ahí (o `vel` en m/s); mira hacia donde va
           { t: 'p15', salta: 0.5 }, { t: 'p16', agacha: true }, { t: 'p18', agacha: false },
           { t: 'p20', cae: true, expresion: 'mareado' }, { t: 'p24', levanta: true },
         ] },
}
```

- Estado inicial: `en`, `mira` ('der' | 'izq'), `pose`, `expresion`, `objeto` (+ `mano`: 'der' | 'izq', `colorObjeto`),
  `espaldas`, `agachado`, `escala`, `visible`, `inclinacion` (grados), `cara: [x, y]` (−1..1: hacia dónde mira dentro de la
  cabeza; **relativa a hacia dónde mira el personaje**: `x` positivo es hacia delante, hacia su `mira`, y `y` positivo es
  arriba), `miraA: 'otroActor'` (se vuelve y mira hacia él).
- `habla`: `true` (todo el plano), `['p3', 'p9f']` o varios tramos `[['p3', 'p5f'], ['p8', 'p9f']]`. La boca se mueve solo
  mientras suena una palabra.
- `acciones` (cada una con su `t`): `expresion`, `pose`, `mira`, `gira: true` (media vuelta), `objeto`, `mano`, `espaldas`,
  `visible`, `cara`, `miraA`, `escala`, `inclinacion`, `en` (lo coloca de golpe), `anda` (+ `dur` o `vel`; corre si va rápido),
  `salta: altura` (+ `dur`), `agacha: true | false`, `cae: true | 'atras'`, `levanta: true`, `tiembla: true` (+ `dur`), `bote: true`.
- Parpadean solos, respiran, andan con los pies plantados y balanceo, reciben la luz y la sombra arrojada del plató y echan
  sombra y sombra de contacto. No hay perfil ni espalda girada: para sentar a alguien ante un ordenador, pon la mesa de lado
  (`gira: -90`) y al personaje junto a ella mirando hacia la pantalla con `pose: 'teclear'`.

## 6. Cámara

`camara` es una clave o una lista. La primera es la pose inicial; cada una de las siguientes lleva `t` = cuándo EMPIEZA el
movimiento hacia ella, `dur` (0,3 s) y `mov`: `'rafaga'` (por defecto: lo más rápido al empezar y frena en 9 fotogramas),
`'suave'`, `'lineal'` o `'corte'` (salta: para cambios de eje dentro del plano).

```js
camara: [
  { a: 'muralla', alto: 19, apunta: 0.4, lado: -9, altura: 7, focal: 40 },   // encuadre sobre una pieza con id
  { t: 'p4', a: 'rey', plano: 'medio', lado: 18, focal: 45 },                 // ráfaga hasta el rey
  { t: 'p9', pos: [3.4, 0.5, 3.2], mira: [0, 5.6, -9], focal: 24, balanceo: -8, mov: 'suave', dur: 1.7 },   // a mano
]
```

- **Encuadre automático**: `a` = un actor, una pieza con `id`, una marca, un punto `[x, y, z]` o varios actores
  (`a: ['ana', 'luis']`: caben los dos). `plano`: detalle, primer, medio, americano, entero, conjunto, general, gran_general
  (o `alto`: metros visibles de arriba abajo a la distancia del sujeto). `lado`: grados alrededor del sujeto (0 = de frente,
  positivo = la cámara se va a la derecha). `altura`: grados por encima (negativo = contrapicado). `apunta`: a qué altura del
  sujeto mira (0 pies, 1 coronilla). `desplaza: [x, y]`: mueve el sujeto en el cuadro (fracción del cuadro).
- **A mano**: `pos` y `mira` (un punto, o el nombre de un sujeto).
- `focal` en mm (24 angular, 35 normal, 50-85 tele; formato vertical). `balanceo`: inclinación holandesa en grados.
  **Lo que se ve con cada focal** (el lado de 36 mm va en vertical: alto visible = distancia × 36 / focal; el ancho es el
  alto × 9/16). Para meter a alguien de 1,7 m entero con un poco de aire (unos 2,2 m de alto) con `focal: 40`, la cámara va
  a 2,2 / 0,9 = 2,4 m:

  | `focal` | ángulo vertical | alto visible por metro de distancia | ancho por metro |
  |---|---|---|---|
  | 18 | 90° | 2,00 m | 1,12 m |
  | 24 | 74° | 1,50 m | 0,84 m |
  | 28 | 66° | 1,29 m | 0,72 m |
  | 35 (por defecto) | 54° | 1,03 m | 0,58 m |
  | 40 | 48° | 0,90 m | 0,51 m |
  | 50 | 40° | 0,72 m | 0,40 m |
  | 65 | 31° | 0,55 m | 0,31 m |
  | 85 | 24° | 0,42 m | 0,24 m |

  `fov` (grados verticales) en una clave manda sobre `focal`.
- `empuje`: toda parada avanza despacio hacia lo que mira (0,045; 0 = quieta; 0,1 = palabra fuerte). **Es una fracción de
  la distancia a `mira` por segundo**, no una velocidad: la distancia se multiplica por e^(−empuje × segundos). Con la mira
  a 6 m y 0,045, la cámara avanza unos 27 cm por segundo; con la mira a 22 m y 0,04, casi un metro por segundo (y se come al
  sujeto). Con `pos` y `mira` a mano, pon la mira cerca del sujeto, no al fondo del plató.
- `sigue: true`: la clave sigue al sujeto mientras se mueve (seguir a alguien que anda, pasar de un sujeto a otro).
- **Cámara cinematográfica 3D (rotaciones, splines, grúas, zooms y profundidad):**
  - `ruta`: **trayectoria spline 3D** con `THREE.CatmullRomCurve3`: `ruta: [[x0,y0,z0], [x1,y1,z1], [x2,y2,z2]]`, `durRuta: 2.6`, `movRuta: 'suave' | 'latigo'`, con `mira: 'actor' | [x,y,z]` o `miraRuta: [[...], ...]`. Ideal para vuelos 3D que rodean o atraviesan el escenario.
  - `orbita` y `alza` y `grua`: `orbita` = grados/s alrededor del sujeto (`18`–`36`); `alza` = grados/s de elevación (`-10` a `+14`); `grua` = metros/s subiendo o bajando la cámara en Y (`+0.8` picado ascendente, `-0.6` bajada a contrapicado). Por defecto, toda clave viva tiene micro-órbita (`±2.8°/s`) y respiración orgánica (`mano: 0.34`) salvo `fija: true` o `empuje: 0`.
  - `arco`: al pasar entre dos claves con distinto `lado` (≥ 22°, o forzando `arco: true`), la cámara interpola en **coordenadas esféricas** alrededor del sujeto e inclina sutilmente el horizonte (`rollAuto`, se desactiva con `rollAuto: false`).
  - `mov`: `'rafaga'`, `'latigo'` (whip-pan / crash-zoom explosivo), `'golpe'` (zoom de impacto con micro-rebote físico), `'elastico'`, `'suave'`, `'lineal'`, `'corte'`.
  - `vertigo`: efecto **Dolly Zoom** (`0.35` o `-0.35`): varía `fov` y distancia a la vez para comprimir/estirar el fondo 3D manteniendo el tamaño del sujeto.
  - `mano`: flotación orgánica de cámara en mano (`0.34` por defecto; sube a `0.7`–`1.2` en tensión/acción; `false` para trípode absoluto).
  - **Motion blur / zoom blur automático:** durante `rafaga`, `latigo`, `golpe`, `ruta`, órbitas ≥ 22°/s o `vertigo`, el post-procesado aplica blur direccional/radial de 13 muestras y aberración cromática de lente. **Nunca pongas `blur: false` salvo motivo excepcional.**
  - **Transiciones entre planos:** `'corte'`, `'destello'`, `'fundido'`, `'barrido'`, **`'zoom'`** (crash-zoom radial), **`'giro'`** (spin-whip), **`'empujon'`** (whip-push vertical 3D).
- **Profundidad de campo (Bokeh óptico automático):** el motor enfoca automáticamente el sujeto o punto `a` en todos los planos cortos/medios (incluso cuando `a` es `[x,y,z]` con `alto <= 5.0` → bokeh de 8 a 22 px con orbes brillantes en luces/pantallas). **Nunca pongas `desenfoque: 0` en un helper genérico**; solo usa `foco: false` en planos generales que requieran nitidez total. Para **rack focus** entre dos personajes/objetos en el mismo plano, cambia `foco: 'actorA'` → `foco: 'actorB'` entre dos claves.
- **Atmósfera, SSAO y luz 3D:** cada plató incluye automáticamente SSAO (oclusión en esquinas/contactos), Fresnel rim-light + especular estilizado en geometría 3D, perspectiva aérea por profundidad (también en interiores) y motas atmosféricas 3D (`atmosfera: false` o `atmosfera: { fuerza: 1.2 }` en el plató; `ao: 0.78` y `grado: { grano: 0.016 }` opcionales).
- **Sacudidas** (en el plano): `sacudidas: ['p17', { t: 'p20', fuerza: 1.6 }]`: 8 fotogramas que cambian de signo y decaen.
- Los subtítulos van al 70 % de la altura: deja las caras por encima (los encuadres automáticos ya lo hacen).

## 7. Transiciones y planos

Cada plano: `{ plato, de, a?, luz?, camara, actores, multitudes?, efectos?, transicion?, foco?, desenfoque?, sacudidas?, grado?, alFotograma? }`.
`de` es cuándo empieza (el primero, 0); acaba donde empieza el siguiente. `transicion` es cómo ENTRA el plano:

| `transicion` | qué hace |
|---|---|
| `'corte'` | por defecto |
| `'destello'` | destello blanco de 4 fotogramas sobre el corte (el golpe tras el gancho) |
| `'fundido'` | encadenado de 7 fotogramas: al cambiar de sitio o de época |
| `'barrido'` | la imagen se va de lado con su estela (9 fotogramas); `{ tipo: 'barrido', sentido: 'izq' }` |
| `'zoom'` | crash-zoom con desenfoque radial entre planos (7 fotogramas): ideal para revelaciones o cambios de escala |
| `'giro'` | spin-whip con rotación y desenfoque (8 fotogramas); `{ tipo: 'giro', sentido: 'izq' }` |

`{ tipo, fotogramas }` cambia la duración. `multitudes: ['ejercito']` elige cuáles del plató salen (por defecto, todas).
`alFotograma(tLocal, { t, plato, piezas, camara, actores, THREE })` se llama en cada fotograma para mover piezas a mano
(`piezas.porton.userData.partes.hoja_izq.rotation.y = Math.min(1, tLocal) * 1.4`): tiene que ser función pura del tiempo.

**Cada fotograma empieza con las piezas en reposo.** Las piezas con `id` (y sus partes) vuelven solas al sitio, giro,
escala y visibilidad con que se montaron, antes de todo lo demás. Así, lo que un plano mueve no se queda movido en otro
plano del mismo plató, aunque los fotogramas se pidan salteados y repartidos entre procesos. En `alFotograma` se escribe
solo lo que ese plano cambia; no hace falta deshacerlo. El orden de cada fotograma:

1. las piezas vuelven a su reposo (`plato.restaurar()`);
2. la luz y la cámara: un encuadre `a: '<pieza>'` ve la pieza **en reposo**, como se montó (su caja, con las partes
   en su sitio), no lo que la muevan `anima` o `alFotograma`. Para seguir una pieza que se mueve, encuadra un punto o la
   marca de donde acaba; si una puerta se abre, la caja de la pieza no crece;
3. los actores;
4. las luces del fotograma y las animaciones de las piezas (`anima`, que ya pueden leer la fuerza de sus luces);
5. las multitudes, los efectos y `alFotograma`.

Una pieza creada desde un plano (`plato.pon(['monalisa', { id: 'tabla' }])` dentro de `alFotograma`, la primera vez que
hace falta) también vuelve a su reposo, el de cuando se creó. Para que en reposo esté oculta y solo la saque el plano que
la usa: `plato.reposo(p, { visible: false })` justo después de crearla. Si una pieza guarda algo más que sitio y
visibilidad (un texto, un color), puede traer `userData.reposo = (g) => { ... }`, que el motor llama en el paso 1.

**Ayudas para `alFotograma`**: cada escena trae `ayudas.js` (`import { rampa, lleva } from '../ayudas.js'` desde un acto).
`T('p12')` (palabra → segundos), `rampa(t, a, b)` y `suave(t, a, b)` (0 → 1 entre dos instantes), `entre`, `pulso`,
`anclaDe(actor, 'manoDer')` (un ancla de un actor del plano, en el mundo), `porCamino(puntos, k)`, `lleva(pieza, punto,
{ camara, acerca, gira, escala })` (la pone ahí, visible y de cara a la cámara), `esconde`, `tiende(cable, a, b)` y `deCara`.

## 8. Efectos

Tarjetas dentro del mundo, animadas desde su `t`:

```js
efectos: [
  { tipo: 'exclamacion', sobre: 'rey', t: 'p17' },                              // encima de la cabeza
  { tipo: 'sudor', sobre: 'progra', t: 'p28', hasta: 'p30' },
  { tipo: 'enfado', junto: 'rey', t: 'p19', dir: 1 },                           // al lado de la cabeza
  { tipo: 'monedas', actor: 'progra', ancla: 'manoDer', t: 'p53', n: 14 },      // en un ancla del personaje
  { tipo: 'polvo', en: [0, 0, 7.4], t: 'p21+0.2' }, { tipo: 'fuego', en: 'hoguera', t: 0, dur: 6 },
]
```

Dónde: `sobre`, `junto`, `actor` + `ancla` (cabeza, ojos, boca, pecho, manoIzq, manoDer, pies, coronilla, tope) o `en`
(punto o marca). Comunes: `t`, `dur` o `hasta`, `escala`, `color`, `n`, `semilla`, `dir`, `desplaza: [x, y, z]`.
zetas (sueño), sudor, exclamacion, interrogacion, estrellas (mareo o golpe), chispas, humo, fuego, polvo, salpicadura, notas,
velocidad (líneas), monedas, billetes, boletos (de lotería), destello, explosion, onda, corazones, enfado, bombilla, brillos.
Los que emiten luz
(chispas, fuego, destello, explosión, brillos) llevan resplandor.

## 9. Multitudes

En el plató, tarjetas instanciadas con variantes sacadas de un personaje base:

```js
multitudes: {
  ejercito: { tipo: 'formacion', en: 'tropa', filas: 6, columnas: 9, separa: [0.95, 1.1], accion: 'marcha', variantes: 6, semilla: 3,
              base: { ropa: { color: '#8f9aa8', patron: 'escamas' }, sombrero: 'casco', variantes: { sombreros: ['casco', 'yelmo'], colores: ['#8f9aa8', '#a3adba'] } },
              estado: { objeto: 'lanza', pose: 'sostener', expresion: 'serio' } },
  publico:  { tipo: 'formacion', en: [0, 0, 6], filas: 4, columnas: 12, escalon: 0.35, accion: 'vitorea' },   // gradas
  cola:     { tipo: 'fila', en: [2, 0, 0], hasta: [9, 0, 0], n: 8, mira: 'izq' },
  gente:    { tipo: 'grupo', en: [0, 0, 4], n: 30, zona: [10, 6] },
}
```

`accion`: quieto (parpadean), marcha (andan en el sitio; con `mueve: { vel: [0, 0, -1.2], desde: 'p20' }` avanzan), vitorea
(saltan con los brazos arriba). `mira`: der, izq, mezcla; `espaldas: true`; `altura`, `tallas`, `desorden`, `tresbolillo`.
Se tiñen con la luz del plató y echan sombra de contacto; no reciben la sombra arrojada.

## 10. Subtítulos

Salen solos de `palabras.json`: una palabra cada vez (dos o tres si son muy cortas), Nunito Black blanca con contorno negro
y sombra al 70 % de la altura, cambio en seco y nada en los silencios de más de 0,32 s. Opciones en `crearCorto`:
`subtitulos: { y, tam, color, borde, mayusculas, maxLetras: 9, maxPalabras: 3, hueco: 0.16, silencio: 0.32 }` o `false`.

## 11. Imagen

La tubería de cada fotograma: escena en HDR con sombras → **tinta** del mundo (siluetas, saltos de profundidad, aristas y
contacto entre piezas; unos 3 px a 1080 de ancho; nunca entre pared y suelo ni en el horizonte; los personajes llevan la
suya) → **desenfoque** de lente → **resplandor** solo de lo que emite por encima de 1,35 → tonos y **corrección**
(saturación, contraste, viñeta) → transición. Todo lo que se mide en píxeles va a escala de la altura de salida.

## 12. Escribir una pieza nueva

Con las mismas ayudas que el kit. En un fichero tuyo (por ejemplo `piezas/noria.js`):

```js
import { Pieza, tex, registrar } from '../motor/src/motor.js';

registrar('noria', { mundo: 'comun', desc: 'Noria de feria de 9 m; gira sola.', op: { radio: 4, color: '#e23b3b' } }, (o) => {
  const p = new Pieza('noria');                                   // { tinta: 'edificio' } para arquitectura; 'suelo' para terreno
  p.caja({ tam: [0.4, o.radio + 1, 0.4], en: [0, 0, 0], textura: tex.chapa({ color: '#8e9aa8' }) });   // `en` = centro de la BASE
  const rueda = p.parte('rueda', { en: [0, o.radio + 1, 0.3] });  // parte suelta con su pivote → grupo.userData.partes.rueda
  rueda.cilindro({ radio: o.radio, alto: 0.2, gira: [90, 0, 0], centro: true, color: o.color, lados: 20 });
  for (let i = 0; i < 8; i++) rueda.caja({ tam: [0.6, 0.6, 0.6], centro: true, en: [Math.cos(i * 0.785) * o.radio, Math.sin(i * 0.785) * o.radio, 0.4], color: '#ffd23f' });
  p.luz({ en: [0, o.radio + 1, 1], color: '#ffd9a0', fuerza: 1.5, alcance: 8 });
  p.anima((t, g) => { g.userData.partes.rueda.rotation.z = t * 0.6; });   // función pura de t
  return p.fin();
});
// en el plató: import '../piezas/noria.js';  y luego  ['noria', { en: [6, 0, -12] }]
```

- **Sólidos**: `caja({ tam: [x, y, z] })`, `cilindro({ radio, radio2, alto, lados, arco })` (radio2 0 = cono),
  `esfera({ radio, achata, media })`, `torno({ perfil: [[r, y], ...] })`, `extrusion({ forma: [[x, y], ...], agujeros, fondo, bisel })`,
  `tubo({ puntos: [[x, y, z], ...], radio, curva })`, `plano({ tam: [a, b], suelo, dobleCara })`, `tejado({ tam })`,
  `muro({ tam: [largo, alto, grosor], huecos: [{ x, y, ancho, alto, arco }] })`.
- **Comunes**: `en` (centro de la base; con `centro: true`, el centro; en esferas y planos siempre el centro), `gira`,
  `escala`, `color` o `textura` (+ `tinte`), `emite: '#color'` + `fuerza` (por encima de 1,35 lleva resplandor),
  `plana: true` (facetas), `funde: true` (sin línea de tinta con la parte anterior), `tinta: false`, `sombra: false`.
- **Superficies**: `cartel({ texto, tam, fondo, colorTexto })` (cara que no recibe luz: siempre se lee),
  `pantalla({ tam, tipo, texto, acento, sube })` (emite), `cristal({ tam, opacidad })`.
- **Lo demás**: `luz({ en, color, fuerza, alcance, parpadea })`, `parte(nombre, { en, gira })`, `pon(grupo, { en, gira, escala })`
  (otra pieza dentro: `p.pon(hacer('barril'), { en: [1, 0, 0] })`), `anima(fn)`, `fin()`.
- **Texturas** (`tex.*`, se repiten en metros reales): sillares, ladrillo, tablones, madera, tejas, paja, enlucido, hierba,
  tierra, adoquin, baldosa, chapa, hormigon, papel, marmol, agua, roca, tela; imágenes que no se repiten: alfombra, pantalla,
  cartel, estandarte, cuadro. Todas con `color` y `semilla`. Una nueva:
  `texturaPropia('clave-unica', metros | null, 512, (g, w, h, r) => { /* Canvas2D; r() = azar con semilla */ })`.
- **Tinta**: cada llamada es una parte con su contorno. `'objeto'` (por defecto) lleva línea también donde toca el suelo;
  `'edificio'` no la lleva contra el suelo; `'suelo'` (terreno, salas) no lleva línea ni contra otro suelo ni contra el cielo.

## 13. Trampas

- **La duración la manda `data-duration`** del `index.html` (HyperFrames la lee antes de ejecutar nada). Y hace falta
  `data-no-timeline`: sin él `check` falla (`missing_timeline_registry`).
- **El motor va dentro del proyecto**: el servidor de HyperFrames solo sirve su carpeta (`../algo.js` da 404).
- **Pantalla negra** = un módulo no cargó. Para cazar el error de sintaxis de un plató:
  `node -e "import('./platos/x.js').then(m => console.log(Object.keys(m.default)))"` (`node --check` no lo ve todo).
- **Un nombre de pieza repetido** en dos `registrar` tumba el kit entero (pantalla roja con el nombre).
- **`dia` apaga las lámparas** (`puntuales` 0,22): una antorcha de día apenas tiñe. De noche y en interiores cuentan enteras.
- **Solo 10 luces puntuales por plató**: en lo pequeño, `luz: false`.
- **Lo pegado al suelo** (alfombras, caminos, charcos) va 1-2 cm por encima; lo colgado de una pared, 1 cm por delante.
- **Un personaje junto a una lámpara o una pantalla no se quema** (tope de luz), pero sí se tiñe: es lo que se busca.
- **Las tarjetas miran siempre a la cámara**: un `lado` de cámara muy grande no enseña el perfil del personaje.
- **Sombras**: una caja fija por plano alrededor de lo que encuadra; en un plano muy abierto con detalle lejos, `radioSombra: 60`.
- **Texturas con animación** (`rio`, `mar`, `ticker`): comparten textura por opciones, así que todas las copias se mueven igual.
- **`cilindro` abierto y `esfera` media no tienen cara interior**; `escala` de una parte se aplica antes que `gira`.
- **`alFotograma` y `anima`**: nada de `Math.random()`, `Date` ni estado acumulado: HyperFrames pide los fotogramas salteados
  y repartidos entre procesos. Las piezas con `id` vuelven a su reposo antes de cada fotograma (§ 7); lo que no tenga `id`
  y se mueva a mano, no.
- **Render final con 4 procesos** (`render.sh` lo hace solo): con 8, en máquinas que caen al Chrome del sistema, una
  textura grande salió negra en 1 de cada 8 fotogramas.
- **Sin tarjeta gráfica** el motor baja solo a `calidad: 'baja'` (menos muestras; mismo encuadre y colores) y cada foto
  tarda segundos. Para forzarlo en las fotos: `--no-browser-gpu` (en `banco.mjs`, `--sin-gpu`).

## 14. Listas y catálogo

Se regeneran con `node herramientas/catalogo.mjs` (en la carpeta del motor).

<!-- CATALOGO:INICIO -->
### Listas de nombres

- **Luces** (6): dia, amanecer, atardecer, noche, interior_calido, interior_frio
- **Planos de cámara**: detalle (0.7 m), primer (1.3 m), medio (2.1 m), americano (2.9 m), entero (3.8 m), conjunto (5.6 m), general (9 m), gran_general (18 m)
- **Expresiones** (22): neutro, contento, risa, sorpresa, miedo, enfado, triste, pensativo, sospecha, dormido, guino, pillo, llorando, mareado, serio, grito, asco, dolor, aburrido, orgulloso, nervioso, codicia
- **Poses** (20): abajo, jarras, senalar, arriba, sostener, teclear, empujar, cruzados, saludar, pensar, encoger, taparse, celebrar, atras, ofrecer, llamar, frotar, rascar, alto, abrir
- **Sombreros** (18): casco, yelmo, corona, capucha, gorra, chistera, visera, turbante, gorro, sombrero, casco_obra, cinta, bonete, boina, cocinero, policia, birrete, auriculares
- **Pelos** (9): corto, largo, rizado, mono, coleta, flequillo, calvo, pincho, tupe
- **Patrones de ropa** (15): liso, franjas, rayas, rombos, cuadros, puntos, escamas, traje, peto, botones, remiendos, mitades, chaleco, delantal, banda
- **Objetos en la mano** (21): espada, lanza, escudo, antorcha, bandera, moneda, saco, billete, boleto, maletin, telefono, portatil, libro, taza, llave, martillo, pergamino, lupa, megafono, cubo, bolsa
- **Efectos** (22): zetas, sudor, exclamacion, interrogacion, estrellas, chispas, humo, fuego, polvo, salpicadura, notas, velocidad, monedas, billetes, boletos, destello, explosion, onda, corazones, enfado, bombilla, brillos
- **Texturas** `tex.*` (23): sillares, ladrillo, tablones, madera, tejas, paja, enlucido, hierba, tierra, adoquin, baldosa, chapa, hormigon, papel, marmol, agua, roca, tela, alfombra, pantalla, cartel, estandarte, cuadro
- **Fondos** (7): montanas, colinas, bosque, ciudad, muralla, pueblo, dunas

### Catálogo del kit (153 piezas)

Cada línea: **nombre** — qué es y cómo va colocada · `opciones con su valor por defecto`. Además, todas aceptan `en`, `gira`, `escala`, `id` y las repeticiones.

#### Antiguo y medieval (39)

- **antorcha** — Antorcha de pared (espalda en z = 0; la llama a +0,85 m) con llama que emite y luz cálida que parpadea. `pie: true` la planta en el suelo sobre un poste de 1,7 m. partes.llama. · `luz: true, fuerza: 2.2, alcance: 7, pie: false`
- **armero** — Armero de madera con tres lanzas, dos escudos redondos y una espada (1,8 m de ancho; lanzas a 2,3 m). Mira a +Z. · `color: "#6e4a2c", color2: "#c0392b", color3: "#2456c8"`
- **banco_madera** — Banco corrido de madera (1,6 m; asiento a 0,45). · `largo: 1.6, color: "#a9703c"`
- **barco** — Velero de madera de un palo con vela cuadrada de rayas, castillo de popa, escudos y banderín (7 m de eslora; la proa a +X; se ve de costado desde +Z). Se hunde `calado` metros bajo y = 0 para flotar en un agua puesta a esa altura. · `largo: 7, manga: 2.3, color: "#9a6535", vela: "#f6eedb", color2: "#c0392b", calado: 0.35, escudos: true`
- **barril** — Barril de duelas con aros de hierro (alto 1 m). · `alto: 1, radio: 0.38, color: "#a9703c", aros: "#4a4a60"`
- **brasero** — Brasero de hierro sobre trípode con ascuas y llama (alto 1,1 m). Luz cálida opcional. partes.llama. · `luz: true, fuerza: 2, alcance: 7`
- **candelabro** — Candelabro dorado de pie con tres velas encendidas (1,5 m). `palmatoria: true` lo cambia por una vela sola en su platillo (0,3 m, para mesas). Luz suave opcional. partes.llama. · `luz: true, fuerza: 1.1, alcance: 3.5, palmatoria: false`
- **canon** — Cañón de bronce sobre cureña de madera con dos ruedas y su pila de balas (2 m; apunta a +X). partes.rueda_izq / rueda_der. · `color: "#b98a3a", madera: "#a9703c", balas: true`
- **carro** — Carro de dos ruedas con varas (caja de 2,4 × 1,3 m; avanza hacia +X; se ve de lado desde +Z). partes.rueda_izq / rueda_der: rotation.z para que rueden (−distancia / 0,55). carga: null, "heno", "barriles", "sacos" u "oro". · `largo: 2.4, ancho: 1.3, color: "#a9703c", carga: null`
- **casa** — Casa medieval de entramado de madera con tejado a dos aguas, puerta, ventanas y chimenea (5 × 4,4 m; alero a 2,8 m por piso). La fachada mira a +Z. Cambia con `semilla`; `luces: true` enciende las ventanas. · `ancho: 5, fondo: 4.4, alto: 2.8, pisos: 1, color: "#f2e4c6", madera: "#6e4a2c", tejado: "#bf4a38", cubierta: "tejas", chimenea: true, luces: false, semilla: 1`
- **castillo** — Castillo entero: recinto de murallas (26 × 22 m) con cuatro torres, puerta con portón al frente (+Z) y torre del homenaje. Para un fondo o un plano general; el patio queda libre. · `ancho: 26, fondo: 22, alto: 7, color: "#bdb8ae", tejado: "#b5473a", homenaje: true, bandera: "#c0392b"`
- **catapulta** — Catapulta de contrapeso sobre ruedas (3,4 m de largo; dispara hacia +X). partes.brazo: rotation.z = 0,45 cargada (cuchara abajo) y −1,0 disparada; `cargada` la deja armada con su piedra. · `color: "#a9703c", cargada: true`
- **choza** — Choza redonda de adobe con tejado cónico de paja y puerta oscura al frente (+Z). Radio 1,8 · alto 3,8 m. · `radio: 1.8, alto: 1.7, color: "#dcbd8c", semilla: 1`
- **cofre** — Cofre de madera con herrajes dorados y tapa abombada (0,95 × 0,6 × 0,6 m). partes.tapa: rotation.x negativo la abre (o `abierto` en grados); `tesoro: true` lo llena de oro que brilla. · `ancho: 0.95, alto: 0.6, fondo: 0.6, color: "#9a6535", herraje: "#f2c230", abierto: 0, tesoro: false`
- **columna** — Columna clásica de mármol con basa, fuste estriado y capitel (4 m). `rota: true` la deja partida a media altura. · `alto: 4, radio: 0.34, color: "#ece6da", rota: false`
- **escala_asalto** — Escala de asalto de madera apoyada en un muro que esté en z = 0 (alto 6,2 m: llega a las almenas de «muralla»; el pie queda en +Z). Con `alto: 3` es una escalera de mano. · `alto: 6.2, ancho: 0.6, inclinacion: 16, color: "#a9703c"`
- **estandarte** — Estandarte colgado de una barra: `en` es la barra, la tela cuelga 2,4 m hacia abajo; espalda en z = 0. Con `mastil: true` va en un asta de 4 m clavada en el suelo. emblema: leon, cruz, estrella, rombo, corona, moneda, torre, sol. · `ancho: 1.1, alto: 2.4, color: "#2456c8", color2: "#f2c230", emblema: "corona", mastil: false`
- **estatua** — Estatua de piedra sobre pedestal: un personaje de cabeza redonda con la espada en alto (3,2 m). Mira a +Z. · `color: "#cfcabf", alto: 3.2, espada: true`
- **fardo** — Montón de sacos de arpillera atados (n sacos; ~0,9 m). · `n: 3, color: "#d2b38a", semilla: 1`
- **hoguera** — Hoguera de campamento: corro de piedras, leños y llamas que emiten, con luz cálida que parpadea (1,3 m de diámetro). partes.llama. · `luz: true, fuerza: 2.8, alcance: 10, tam: 1`
- **jarra** — Vasija pequeña para mesas y puestos. tipo: "jarra" (de barro con asa, 0,3 m), "anfora" (0,8 m) o "copa" (cáliz dorado, 0,22 m). · `tipo: "jarra", color: null`
- **mesa** — Mesa de madera de tablones con cuatro patas y travesaño (1,8 × 0,9 m; alto 0,78). `largo: 4` hace una mesa de banquete; `mantel: "#color"` le pone un camino de mesa. · `largo: 1.8, ancho: 0.9, alto: 0.78, color: "#a9703c", mantel: null`
- **molino** — Molino de viento de torre encalada con caperuza y cuatro aspas que giran solas (alto ~9 m). Las aspas miran a +Z; `velocidad` en vueltas por segundo (0 = paradas); partes.aspas. · `alto: 7, color: "#f3ead7", tejado: "#8a5a33", velocidad: 0.12`
- **muralla** — Lienzo de muralla de sillares con almenas (12 × 6 m, 1,6 de grueso), centrado, mira a +Z. Con puerta: true abre un arco de anchoPuerta × altoPuerta donde encaja la pieza «puerta». · `largo: 12, alto: 6, grosor: 1.6, color: "#bdb8ae", almenas: true, puerta: false, anchoPuerta: 3, altoPuerta: 4, adornos: true, escudo: "#c0392b"`
- **obelisco** — Obelisco de piedra con la punta dorada (alto 8 m). · `alto: 8, color: "#d9b98a"`
- **piramide** — Pirámide de bloques de piedra (base 30 m · alto 19 m): para fondos del mundo antiguo. `escalones` > 0 la hace escalonada. · `base: 30, alto: 19, color: "#e3c47c", escalones: 0`
- **pozo** — Pozo de piedra con brocal, torno, cuerda, cubo y tejadillo (radio 0,8 · alto 2,9 m). · `radio: 0.8, alto: 0.85, color: "#bdb8ae", tejado: "#bf4a38", conTejado: true`
- **puente** — Puente de piedra de un arco con pretiles y rampas (vano de 7 m + 3,5 m de rampa a cada lado; 3 de ancho; tablero a 2,2 m). Se cruza a lo largo de X; el arco se ve desde +Z. Los actores suben con `anda` a y = alto. · `largo: 7, ancho: 3, alto: 2.2, color: "#bdb8ae", rampas: 3.5`
- **puerta** — Portón de madera de dos hojas con herrajes (3 × 4 m; encaja en el arco de «muralla»), mira a +Z. Para abrirlo hacia dentro: partes.hoja_izq.rotation.y = a y partes.hoja_der.rotation.y = -a (radianes), o la opción `abierta` en grados. · `ancho: 3, alto: 4, grosor: 0.16, color: "#9a6535", herraje: "#4a4a60", arco: true, abierta: 0`
- **puesto** — Puesto de mercado: mostrador de madera, toldo de rayas y género a la vista (2,4 × 1,3 m; alto 2,4). Se compra por +Z. genero: "fruta", "pan", "telas" o "jarras". · `ancho: 2.4, fondo: 1.3, color: "#c0392b", color2: "#f6eedb", genero: "fruta", semilla: 1`
- **tablon** — Tablón de anuncios de madera con tejadillo y pergaminos clavados (1,5 × 2,3 m). Mira a +Z. `texto` va en el pergamino grande (en una cara que no recibe luz). · `texto: "SE BUSCA", color: "#a9703c"`
- **taburete** — Taburete de tres patas (alto 0,45). · `color: "#a9703c"`
- **tapiz** — Tapiz de pared con cenefa y emblema, colgado de una barra (1,6 × 2,4 m). `en` es la barra; espalda en z = 0. · `ancho: 1.6, alto: 2.4, color: "#7b1a2c", color2: "#f2c230", emblema: "sol"`
- **templo** — Templo clásico: gradas, columnas estriadas, frontón y tejado (9 × 12 m, ~8 de alto). El frontón mira a +Z. · `ancho: 9, fondo: 12, alto: 5, columnas: 6, color: "#ece6da", tejado: "#c8573a"`
- **tienda** — Tienda de campaña de pabellón, de rayas, con entrada al frente (+Z) y banderín (radio 1,7 · alto 3,2 m). · `radio: 1.7, alto: 3.2, color: "#f3e8cf", color2: "#c0392b"`
- **torre** — Torre redonda de piedra con almenas, tejado cónico opcional y saeteras (radio 2,2 · alto 10 m). `cuadrada: true` la hace de planta cuadrada. · `radio: 2.2, alto: 10, color: "#bdb8ae", tejado: "#b5473a", conTejado: true, ventanas: 2, cuadrada: false, bandera: null`
- **trono** — Trono dorado de respaldo alto con cojines rojos sobre una tarima de dos peldaños (2,2 m de ancho la tarima; 3 m de alto). Mira a +Z; el asiento queda a y ≈ 1,05 (con tarima). · `alto: 2.6, ancho: 1.15, color: "#b3202c", oro: "#f2c230", tarima: true`
- **vidriera** — Ventanal gótico de arco apuntado con vidriera de colores que brilla un poco (1,6 × 3,4 m). Para paredes: espalda en z = 0, mira a +Z. `luz: true` añade un charco de luz de color. · `ancho: 1.6, alto: 3.4, color: "#bdb8ae", fuerza: 1.25, luz: false, semilla: 1`
- **yunque** — Yunque de hierro sobre un tocón, con un martillo encima (0,95 m). · `color: "#62647a", martillo: true`

#### Actual y tecnológico (42)

- **aire_acondicionado** — Unidad exterior de aire acondicionado de 0,85 × 0,6 m para una fachada (espalda en z = 0, sobre dos escuadras). El ventilador mira a +Z. · `color: "#e9ebf0"`
- **antena** — Antena parabólica de 1,2 m de diámetro sobre un mástil corto (para azoteas); apunta hacia +Z y arriba. · `radio: 0.6, mastil: 1, color: "#e9ebf0"`
- **archivador** — Archivador metálico de 4 cajones (0,47 × 0,6 m y 1,32 de alto). Los cajones dan a +Z. · `color: "#9aa3b2", cajones: 4`
- **banco_calle** — Banco de calle de listones de 1,6 m; se sienta uno mirando a +Z. · `largo: 1.6, color: "#b8854f", metal: "#2f3340"`
- **buzon** — Buzón de correos cilíndrico de 1,3 m con su boca hacia +Z. · `color: "#f2c230", texto: "CORREOS"`
- **cabina** — Cabina telefónica de 1 × 1 m y 2,5 de alto, acristalada, con rótulo arriba y el teléfono dentro. La entrada mira a +Z. · `color: "#d62f2f", texto: "TELÉFONO", luz: false`
- **cajero** — Cajero automático de 0,9 × 0,6 m y 2 de alto: rótulo arriba, pantalla que emite, teclado y ranuras. El frente mira a +Z. · `color: "#2a57c9", texto: "CAJERO", pantalla: "texto", mensaje: "€", acento: "#5cf2c2", luz: false, semilla: 4`
- **cama** — Cama de 2 × 1,4 m a lo largo de X: cabecero en −X (izquierda), pies en +X. Colchón a 0,5 m. · `ancho: 1.4, largo: 2, color: "#4f7fd9", madera: "#a56c3a", almohadas: 1, sabana: "#f6f3ea"`
- **camara_seguridad** — Cámara de vigilancia de pared (la placa en z = 0, apunta hacia +Z y abajo) con piloto rojo que parpadea (`partes.piloto`). `gira` de la pieza la orienta. · `color: "#eef0f4", inclinacion: 24, lado: 0`
- **carretera** — Tramo de carretera de 60 × 7 m a lo largo de X, con raya discontinua, líneas de borde y aceras opcionales. Va pegada al suelo (sin tinta alrededor). · `largo: 60, ancho: 7, color: "#4c4f5e", aceras: true, anchoAcera: 2.2, raya: "#f6f3ea"`
- **coche** — Turismo de 4 × 1,7 m a lo largo de X, morro hacia +X. Ruedas en `partes` (rueda_di, rueda_dd, rueda_ti, rueda_td: giran con rotation.z). `faros: true` los enciende; `techo`: 'taxi' | 'sirena' (policía: `partes.sirena_a/b` alternan solas). · `color: "#e23b3b", cristal: "#a9dcff", faros: false, luz: false, techo: null`
- **contenedor** — Contenedor de basura de calle de 1,3 × 0,8 m y 1,2 de alto, con tapa curva y ruedas. · `color: "#2fa866", tapa: null`
- **dron** — Dron cuadricóptero de 60 cm flotando a `altura` (se mece solo); las hélices (`partes.helice0..3`) giran. La cámara mira a +Z. · `altura: 1.6, color: "#f0f0f4"`
- **edificio** — Bloque de oficinas o viviendas con ventanas pintadas (14 × 10 m y 6 pisos por defecto) y portal en +Z. `encendidas` = proporción de ventanas con luz (para la noche). · `ancho: 14, fondo: 10, pisos: 6, altoPiso: 3.2, color: "#d7c7b0", ventana: "#7db3e6", encendidas: 0, colorLuz: "#ffe08a", azotea: true, portal: true, semilla: 1`
- **escritorio** — Mesa de trabajo de 1,5 × 0,75 m y 0,75 de alto, con cajonera a la derecha. Los cajones y la silla dan a +Z. · `ancho: 1.5, fondo: 0.75, alto: 0.75, color: "#c79a66", patas: "#3a3d4a", cajones: true`
- **estanteria** — Estantería de 1 × 2 m y 0,32 de fondo, llena de libros de colores (cambian con `semilla`). El frente mira a +Z. · `ancho: 1, alto: 2, fondo: 0.32, baldas: 4, color: "#b8854f", libros: true, semilla: 1`
- **farola** — Farola de calle de 4,2 m con brazo hacia +X; la cabeza emite y da un charco de luz cálida. · `alto: 4.2, color: "#2f3340", luz: true, colorLuz: "#ffd9a0", fuerza: 2.6, alcance: 12, brazo: 1.1`
- **furgoneta** — Furgoneta de reparto de 5 × 1,9 m y 2,2 de alto a lo largo de X, morro hacia +X; `rotulo` pone un cartel en los dos costados. Ruedas en `partes` como el coche. · `color: "#f4f4f0", cristal: "#a9dcff", rotulo: "", colorRotulo: "#1f6fd0", faros: false`
- **impresora** — Impresora de oficina de 45 cm con bandeja, hoja saliendo y piloto verde. El frente mira a +Z. · `color: "#e9ebf0"`
- **kiosco** — Quiosco de prensa de 2,2 × 1,8 m y 2,8 de alto con toldo de rayas, mostrador y rótulo. El mostrador mira a +Z. · `color: "#2a8f6f", toldo: "#e23b3b", texto: "PRENSA"`
- **lampara_flexo** — Flexo de escritorio de 0,5 m: la pantalla apunta hacia +Z y abajo, la bombilla emite y (con `luz`) da su charco cálido. · `color: "#e23b3b", luz: true, colorLuz: "#ffe2a8", fuerza: 1.5, alcance: 3.5`
- **maquina_vending** — Máquina expendedora de 1 × 0,8 m y 1,9 de alto: escaparate iluminado con productos, botonera y rótulo. El frente mira a +Z. · `color: "#d62f2f", texto: "SNACKS", luz: false, colorLuz: "#dff4ff", semilla: 1`
- **mesa_reuniones** — Mesa de reuniones ovalada de 2,8 × 1,2 m (0,75 de alto) a lo largo de X. · `largo: 2.8, ancho: 1.2, alto: 0.75, color: "#b98a5a", pata: "#3a3d4a"`
- **monitor_pared** — Pantalla grande de pared de 2,4 × 1,35 m (sala de control, bolsa): espalda en z = 0, base en y = 0 (súbela con `en`). Emite; `luz: true` añade su charco azulado. · `ancho: 2.4, alto: 1.35, pantalla: "tabla", texto: "", acento: "#5cf2c2", fondo: "#0c1638", sube: true, color: "#1c1e27", luz: false, colorLuz: "#8fc2ff", fuerza: 1.8, semilla: 6`
- **ordenador** — Ordenador de sobremesa para poner SOBRE una mesa (y = tablero): monitor de 62 cm con pantalla que emite, teclado, ratón y torre a la derecha. La pantalla mira a +Z. · `pantalla: "codigo", texto: "", acento: "#5cf2c2", fondo: "#0f1b3d", sube: true, ancho: 0.62, color: "#2e3140", torre: true, teclado: true, luz: false, colorLuz: "#8fc2ff", fuerza: 1.5, semilla: 1`
- **papelera** — Papelera de oficina de 35 cm con bolas de papel. · `color: "#5d6578", papeles: 3, semilla: 1`
- **paso_cebra** — Paso de cebra pintado en el suelo: cruza una calzada de `ancho` m (en Z) con `rayas` franjas repartidas en `largo` m (en X). Ponlo encima de `carretera`. · `ancho: 6.2, largo: 4, rayas: 7, color: "#f6f3ea"`
- **pizarra** — Pizarra blanca de 1,8 × 1,1 m con garabatos de reunión o un `texto`. Con `pie: true` va sobre patas con ruedas; con `pie: false` es de pared (su espalda en z = 0, base en y = 0). Mira a +Z. · `ancho: 1.8, alto: 1.1, texto: "", pie: true, marco: "#c9ced8", semilla: 1`
- **planta** — Planta de interior en maceta, de ~1,1 m (cambia con `semilla`). · `alto: 1.1, maceta: "#c96f4a", color: "#45b356", hojas: 11, semilla: 1`
- **portatil** — Portátil abierto de 36 cm con pantalla que emite, mirando a +Z. `partes.tapa` gira para cerrarlo (rotation.x = π/2 cerrado). · `pantalla: "codigo", texto: "", acento: "#5cf2c2", fondo: "#0f1b3d", sube: true, color: "#c5cad4", abierto: 108, luz: false, colorLuz: "#8fc2ff", fuerza: 1.2, semilla: 2`
- **puerta_oficina** — Puerta de 0,92 × 2,05 m con marco, para un hueco de `sala.huecos` (ponla en el eje del muro). La hoja es `partes.hoja` (bisagra a la izquierda; abre con rotation.y negativa) y `abierta` la deja abierta de entrada (grados). · `ancho: 0.92, alto: 2.05, color: "#7fa6d6", marco: "#f3efe6", cristal: true, grosor: 0.25, abierta: 0`
- **rack** — Armario de servidores de 0,6 × 0,8 m y 2 m de alto: bandejas con pilotos que emiten y parpadean. El frente mira a +Z. · `alto: 2, ancho: 0.6, fondo: 0.8, unidades: 9, color: "#2b2f3c", colorLuz: "#3dffb0", color2: "#4db8ff", luz: false, fuerza: 1.3, semilla: 1`
- **rascacielos** — Torre de cristal de 16 × 16 m y 28 pisos (~100 m) con retranqueo arriba y aguja. `encendidas` = proporción de paños con luz. · `ancho: 16, fondo: 16, pisos: 28, altoPiso: 3.5, color: "#3f5f9a", cristal: "#6fb8ee", encendidas: 0, colorLuz: "#fff2b8", aguja: true, semilla: 2`
- **regleta** — Regleta de enchufes de 40 cm con interruptor rojo que emite y un cable que sale hacia −X. · `largo: 0.4, cable: 1.2, color: "#f0f0f4"`
- **router** — Router wifi de 24 cm con dos antenas y pilotos que parpadean (`partes.pilotos`). Mira a +Z. · `color: "#f0f0f4", colorLuz: "#49ffa1"`
- **semaforo** — Semáforo de 3,2 m; las luces miran a +Z. `estado`: 'rojo' | 'ambar' | 'verde'; con `ciclo` (segundos) va cambiando solo. Las tres luces son `partes` (rojo, ambar, verde: visible sí/no). · `alto: 3.2, estado: "rojo", ciclo: 0, color: "#2f3340"`
- **senal** — Señal de tráfico en su poste (2,6 m). `tipo`: 'stop' | 'prohibido' | 'ceda' | 'aviso' | 'limite' (con `texto` = número) | 'cartel' (rectangular azul con `texto`). La cara mira a +Z. · `tipo: "stop", texto: "", alto: 2.6, tam: 0.7`
- **silla_oficina** — Silla de oficina giratoria (asiento a 0,48 m, 1 m de alto). Quien se sienta mira a +Z. · `color: "#3a6fd8", base: "#2c2e3a", brazos: true`
- **sofa** — Sofá de 2 m con cojines; el asiento da a +Z. · `ancho: 2, color: "#d9534f", cojines: 2, patas: "#5b3a29"`
- **telefono** — Móvil de atrezo GRANDE (0,5 m de alto por defecto, para que se vea), de pie y algo inclinado, con pantalla que emite hacia +Z. `tumbado: true` lo deja sobre la mesa. · `alto: 0.5, color: "#22242e", pantalla: "texto", texto: "", acento: "#5cf2c2", fondo: "#10204a", tumbado: false, luz: false, semilla: 3`
- **televisor** — Televisor plano de 1,3 m con pantalla que emite (gráfica, tabla, texto...). `pie: true` lo apoya en su peana (sobre un mueble); `pie: false` es de pared (espalda en z = 0). Mira a +Z. · `ancho: 1.3, pantalla: "grafica", texto: "", acento: "#5cf2c2", fondo: "#0f1b3d", sube: true, pie: true, color: "#22242e", luz: false, colorLuz: "#9fc6ff", fuerza: 1.6, semilla: 5`
- **ventana** — Ventana para un hueco de `sala.huecos` (ponla en el centro del muro: x del hueco, y = su base, z = eje del muro): marco, cruz, cristal, alféizar y cortinas opcionales. El interior es +Z. · `ancho: 1.4, alto: 1.3, marco: "#f3efe6", grosor: 0.25, cruz: true, cristal: true, cortinas: null, alfeizar: true`

#### Dinero y finanzas (27)

- **balanza** — Balanza de dos platos (0,9 m de alto). `inclina`: grados (positivo baja el plato derecho); partes.brazo gira en Z. `oro` pone monedas en el plato derecho. · `alto: 0.9, color: "#d8961a", inclina: 0, oro: true`
- **banco** — Banco clásico (unos 13 m de ancho, 10 de alto y 10 de fondo): escalinata, columnas, frontón y rótulo. Mira a +Z; puerta en el centro. · `ancho: 12, alto: 6.2, fondo: 8, columnas: 6, color: "#ece5d3", texto: "BANCO", tejado: "#7f93ad", escalones: 4, puerta: "#6b4226"`
- **billete** — Billete de atrezo grande (1 m de ancho por defecto), de pie y un poco inclinado; `tumbado` lo deja sobre el suelo. Dos caras. · `ancho: 1, color: "#7ccf7a", valor: "100", tumbado: false`
- **caja_fuerte** — Caja fuerte de suelo (0,9×1,1×0,8 m) con dial y manivela. Mira a +Z. `abierta`: grados; partes.puerta gira en Y (negativo = abre). `oro`: lingotes y fajos dentro. · `ancho: 0.9, alto: 1.1, fondo: 0.8, color: "#5b6c88", abierta: 0, oro: true`
- **caja_registradora** — Caja registradora (0,45 m) con visor que emite y cajón (partes.cajon se desliza en Z; `abierta` lo saca con billetes). Mira a +Z. · `color: "#c8402f", texto: "$9.99", abierta: false`
- **cajas_seguridad** — Pared de cajas de seguridad (`ancho`×`alto` m, 0,35 de fondo) con sus placas doradas. Mira a +Z; trasera en z=-0,35. · `ancho: 3.6, alto: 2.7, color: "#8f9bb0"`
- **calculadora** — Calculadora de atrezo gigante (0,6×0,9 m) con visor que emite el `texto`; de pie e inclinada. Mira a +Z. · `texto: "1.000.000", color: "#39405a"`
- **camara_acorazada** — Muro de acero (5×4 m) con la puerta redonda de la cámara y su volante. Mira a +Z. `abierta`: grados; partes.puerta gira en Y (negativo = abre hacia la cámara) y partes.volante en Z. · `ancho: 5, alto: 4, grosor: 0.5, radio: 1.3, color: "#8a94a8", acero: "#a9b3c2", abierta: 0, oro: true`
- **carretilla_oro** — Carretilla de obra (1,5 m de largo) cargada de lingotes (`oro: false` la deja vacía). La rueda hacia +X. · `color: "#3f8f5a", oro: true`
- **cartel_precio** — Etiqueta de precio gigante en un palo (1,3 m de alto): estrella de oferta con el `texto` en una cara que no recibe luz. Mira a +Z. · `texto: "-50%", color: "#e83f3f", colorTexto: "#fff6a8", alto: 1.3, tam: 0.7`
- **cofre_tesoro** — Cofre del tesoro (0,95×0,8×0,6 m) de madera con herrajes. `abierto` levanta la tapa (partes.tapa gira en X) y enseña oro que brilla. Mira a +Z. · `ancho: 0.95, color: "#96592d", abierto: true, angulo: 70, oro: true, luz: false`
- **contrato** — Contrato de atrezo (0,5×0,7 m) con sello de lacre y firma, de pie e inclinado; `tumbado` lo deja sobre una mesa. Mira a +Z. · `ancho: 0.5, tumbado: false`
- **diamante** — Diamante tallado enorme (0,5 m) que brilla, sobre un cojín (`cojin: false` lo quita). Para tesoros y planos detalle. · `tam: 0.5, color: "#7fe3ff", cojin: true`
- **fajos** — Montón de fajos de billetes con su faja (cada fajo ~0,36 m con `tam`). `n` fajos en pila compacta de 2×2 por capa. · `n: 10, tam: 0.36, color: "#6dbf6a", semilla: 1`
- **grafica_barras** — Gráfica de barras 3D de atrezo (~1,8 m) con flecha: `valores` (0..1) da las alturas; `sube` elige flecha verde arriba o roja abajo. · `valores: [0.25,0.4,0.35,0.6,0.8,1], alto: 1.6, sube: true, color: "#3f7fe0"`
- **hucha** — Hucha de cerdito (0,45 m de largo) con su ranura; mira a +X (de perfil a cámara). `moneda` deja una moneda entrando. · `color: "#f58fb0", tam: 0.45, moneda: true`
- **lingotes** — Pila de lingotes de oro en pirámide (cada uno ~0,4 m con `tam`). `n` lingotes; brillan un poco. · `n: 10, tam: 0.4, color: "#f6c32c"`
- **maletin** — Maletín (0,5 m). Cerrado va de pie con el asa arriba; `abierto` va tumbado con la tapa levantada y, con `lleno`, lleno de fajos. partes.tapa gira en X. · `color: "#4a3020", abierto: false, lleno: true, angulo: 105, contenido: "fajos"`
- **moneda_gigante** — Moneda de oro enorme de canto (1,2 m de diámetro) con su símbolo en las dos caras, para planos detalle. Cara hacia +Z; `tumbada` la deja en el suelo. · `radio: 0.6, color: "#f6c32c", simbolo: "$", tumbada: false`
- **monedas** — Monedas de oro: `tipo` "pilas" (columnas de distinta altura), "monton" (montículo desordenado) o "fila". Cada moneda ~12 cm (`radio`). · `n: 24, tipo: "pilas", radio: 0.06, color: "#f6c32c", semilla: 1`
- **mostrador** — Mostrador de banco (3×1,05×0,75 m) con encimera de mármol y mampara de cristal con ventanilla. El público delante (+Z). · `largo: 3, alto: 1.05, fondo: 0.75, color: "#8a5a34", encimera: "#e8e2d6", mampara: true, texto: ""`
- **pantalla_cotizaciones** — Panel grande (3,2×1,9 m) que emite una gráfica de bolsa. `sube` verde hacia arriba o rojo hacia abajo; `pie` lo monta sobre un pie (si no, cuelga: trasera en z=0 y origen en su borde inferior). Mira a +Z. · `ancho: 3.2, alto: 1.9, sube: true, texto: "ORO", tipo: "grafica", pie: true, luz: true, fuerza: 1.2`
- **pizarra_cotizaciones** — Pizarra de tiza (2,2×1,4 m) con una gráfica dibujada, en caballete (`caballete: false` = de pared, trasera en z=0 y origen en su borde inferior). Mira a +Z. · `ancho: 2.2, alto: 1.4, sube: true, texto: "ORO", caballete: true, marco: "#9a6a3c"`
- **saco_dinero** — Saco de dinero atado (0,7 m de alto) con el símbolo delante. Mira a +Z. `abierto` deja asomar monedas. · `alto: 0.7, color: "#c7a467", simbolo: "$", colorSimbolo: "#3f7d3a", abierto: false`
- **tarjeta** — Tarjeta de crédito gigante de atrezo (1,3 m de ancho), de pie e inclinada, con chip y números. Mira a +Z. · `ancho: 1.3, color: "#3565d8"`
- **ticker** — Rótulo corrido de bolsa: tira de LED (`largo`×0,4 m) cuyo texto emite y se desplaza solo. Trasera en z=0, origen en el centro. Mira a +Z. · `largo: 6, texto: "ORO +12%  ▲  BANCO -3%  ▼  BTC +40%  ▲", color: "#ffb000", velocidad: 0.35`
- **ventanilla** — Ventanilla de caja: tramo de pared (2,2×2,8 m) con hueco en arco, reja dorada, repisa y rótulo. El público delante (+Z); el cajero detrás. · `ancho: 2.2, alto: 2.8, color: "#d9c7a6", texto: "CAJA", reja: true`

#### Naturaleza (19)

- **arbol** — Árbol de dibujos (5 m por defecto). `tipo`: "redondo" (copa de bolas), "pino" (conos) o "palmera". `semilla` cambia la copa; `frutos`: color de los frutos o null. · `alto: 5, tipo: "redondo", color: "#4faa3c", tronco: "#8a5a33", semilla: 1, frutos: null`
- **arbusto** — Arbusto redondo de bolas (1,1 m de alto, 1,6 de ancho). `flores`: color de las florecillas o null. · `alto: 1.1, color: "#4c9f3e", flores: null, semilla: 1`
- **cactus** — Cactus de desierto con dos brazos (2,2 m). `flor` pone una flor arriba. · `alto: 2.2, color: "#4f9d57", flor: true`
- **camino** — Banda de camino pegada al suelo: `largo` hacia el fondo (eje Z; gíralo 90 para cruzar el plano) por `ancho`. `textura`: "tierra", "adoquin", "hormigon", "baldosa", "tablones"... · `largo: 30, ancho: 3, textura: "tierra", color: null`
- **charco** — Charco o charca de agua (óvalo de `ancho`×`fondo` m) pegado al suelo, con su borde de barro. · `ancho: 2.2, fondo: 1.4, color: "#4a9fe0", borde: "#8a6a45"`
- **colina** — Montículo suave de hierba que se apoya en el suelo (`radio` 8 m, `alto` 2,5). Va sin tinta (como el terreno): no lleva línea ni contra el suelo ni contra el cielo. · `radio: 8, alto: 2.5, color: "#58a83a", fondo: 1`
- **enredadera** — Hiedra que trepa por una pared (`ancho`×`alto` m): trasera en z=0, nace en el suelo. `semilla` cambia el dibujo. · `ancho: 2, alto: 3, color: "#3f8f3a", semilla: 1`
- **flores** — Macizo de flores (1,2 m de ancho, 0,5 de alto) sobre una mata verde. `colores` de los pétalos, `n` flores. · `ancho: 1.2, n: 12, colores: ["#ff5d73","#ffd23f","#ffffff","#b06cff"], color: "#4c9f3e", semilla: 1`
- **hierba** — Mata de briznas altas (0,5 m) para primer término y bordes; sin tinta. `n` briznas, `ancho` de la mata. · `alto: 0.5, ancho: 0.7, n: 24, color: "#5db33c", semilla: 1`
- **juncos** — Mata de juncos de ribera (1,3 m) con sus espigas marrones, para orillas de río o charca. · `alto: 1.3, n: 7, color: "#5aa046", semilla: 1`
- **mar** — Mar: plano grande de agua (400×300 m) con oleaje que se mueve; ponlo con su borde donde acabe la tierra (p. ej. en: [0, 0, -160]). · `ancho: 400, fondo: 300, color: "#2b86d6", velocidad: 0.6`
- **montana** — Montaña facetada de fondo medio (`radio` 30 m, `alto` 38) con la cumbre nevada; con tinta en la silueta. Ponla lejos (z de −80 a −200). · `radio: 30, alto: 38, color: "#7d8fc0", nieve: "#f4f7ff", semilla: 1`
- **nenufar** — Nenúfar (hoja de 0,6 m con su muesca) para poner sobre el agua; `flor` añade la flor rosa. · `radio: 0.3, color: "#4c9f3e", flor: true`
- **rio** — Tramo de río con orillas de tierra: `largo` a lo ancho del plano (eje X; gíralo 90 para que venga hacia cámara) y `ancho` del agua. El agua corre sola. · `largo: 40, ancho: 5, color: "#2f8fd8", orilla: "#c9a068", velocidad: 0.25`
- **roca** — Roca facetada (1 m por defecto con `tam`). `semilla` cambia la forma; `musgo` le pone una mancha verde. · `tam: 1, color: "#9a98a6", semilla: 1, musgo: false`
- **seta** — Seta de cuento (0,4 m) de sombrero rojo con lunares. `tam` la escala. · `tam: 0.4, color: "#e23b3b", lunares: "#fff6dc"`
- **tocon** — Tocón de árbol (0,5 m de alto) con anillos arriba y raíces; sirve de asiento. `hacha` le clava un hacha. · `alto: 0.5, radio: 0.38, color: "#8a5a33", hacha: false`
- **trigal** — Parcela de trigo maduro (8 m de ancho, 5 de fondo y 0,8 de alto): surcos dorados a lo largo de X con espigas sueltas en el borde de delante. · `ancho: 8, fondo: 5, alto: 0.8, color: "#e2b84a", semilla: 1`
- **tronco** — Tronco caído (2,4 m de largo, 0,35 de radio) con anillos en los cortes y una rama. A lo largo de X. · `largo: 2.4, radio: 0.35, color: "#8a5a33"`

#### Común (26)

- **alfombra** — Alfombra con cenefa y rombos sobre el suelo (`ancho` 2 × `largo` 3,2 m; el largo hacia el fondo, eje Z). `redonda` la hace circular y lisa. · `ancho: 2, largo: 3.2, color: "#a52a3c", borde: "#e3b33d", motivo: "#7b1a2c", redonda: false`
- **atril** — Atril de orador (1,15 m) con el tablero inclinado y un escudo delante; el orador se pone detrás (−Z). `texto` rotula el frente. · `color: "#a56c3a", alto: 1.15, texto: ""`
- **banderines** — Guirnalda de banderines triangulares a lo largo de X (`largo` 6 m) que cuelga `caida` m en el centro. El origen es la altura de los extremos: ponla alta (y de 3 a 5). · `largo: 6, n: 11, caida: 0.6, colores: ["#e23b3b","#f6c32c","#3d7fd9","#4faa3c","#ffffff"]`
- **caja** — Caja de embalaje (0,8 m; `tam` un número o [ancho, alto, fondo]). `tipo`: "madera" (tablas con marco y aspa) o "carton" (con precinto). · `tam: 0.8, tipo: "madera", color: null`
- **cartel** — Cartel con texto (cara que no recibe luz) sobre poste. `tipo`: "poste" (uno), "dos_postes" (valla publicitaria), "flecha" (indicador que apunta a +X) o "pared" (solo el letrero: trasera en z=0, origen en su centro). Mira a +Z. · `texto: "CARTEL", tipo: "poste", ancho: 1.5, altoCartel: 0.55, alto: 2.2, fondo: "#a9372b", colorTexto: "#fff6dc", dosCaras: true`
- **cortina** — Cortina con pliegues colgada de su barra (`ancho` 2 × `alto` 2,6 m): trasera en z=0, nace en el suelo. `abierta` la recoge a los dos lados dejando el centro libre. · `ancho: 2, alto: 2.6, color: "#a52a3c", abierta: false, barra: "#c9962f"`
- **cuadro** — Cuadro enmarcado para colgar (1×0,8 m): trasera en z=0 y origen en su centro. `tipo`: "paisaje", "retrato", "abstracto" o "mapa"; `semilla` cambia el dibujo. · `ancho: 1, alto: 0.8, tipo: "paisaje", marco: "#c9962f", semilla: 1`
- **cubo** — Cubo de metal o madera con asa (0,34 m de alto). `agua`: color del contenido (agua, pintura…) o null vacío. · `alto: 0.34, color: "#9aa4b2", agua: "#4a9fe0"`
- **escalera** — Escalera maciza de peldaños que sube hacia el fondo (−Z): `peldanos` de `huella` 0,3 × `contrahuella` 0,18 m y `ancho` 1,4. El primer peldaño empieza en z=0. · `ancho: 1.4, peldanos: 6, huella: 0.3, contrahuella: 0.18, color: "#b9b4aa", textura: null, barandilla: false`
- **escalera_mano** — Escalera de mano de madera (3 m) apoyada con inclinación hacia el fondo: los pies en z=0 y la cabeza hacia −Z. · `alto: 3, ancho: 0.5, inclina: 14, color: "#b98a55"`
- **espejo** — Espejo de pared con marco dorado (0,7×1,1 m): trasera en z=0 y origen en su centro. `de_pie` lo pone sobre patas en el suelo, inclinado. · `ancho: 0.7, alto: 1.1, marco: "#c9962f", de_pie: false`
- **estante** — Balda de pared con escuadras (`ancho` 1,2 m): trasera en z=0, la tabla en y=0. `lleno` le pone libros, un jarrón y una caja. · `ancho: 1.2, fondo: 0.26, color: "#a56c3a", lleno: true, semilla: 1`
- **jarron** — Jarrón de cerámica (0,5 m) con franja; `flores` le pone un ramo. Para mesas y suelos. · `alto: 0.5, color: "#3d7fd9", franja: "#f6c32c", flores: true`
- **lampara** — Lámpara que emite y da luz cálida. `tipo`: "techo" (colgante: el origen es el punto del techo y cuelga `alto` m), "pie" (1,6 m) o "mesa" (0,45 m). `luz: false` la deja sin luz puntual; `encendida: false` la apaga. · `tipo: "techo", alto: null, color: "#2f7d5b", luz: true, fuerza: 1.6, alcance: 6, colorLuz: "#ffd9a0", encendida: true`
- **libros** — Libros: `apilados` en un montón torcido (por defecto) o de pie en fila. `n` libros de colores; cada uno ~0,22×0,3 m. · `n: 5, apilados: true, semilla: 1`
- **maceta** — Planta de interior en maceta (1,1 m): tiesto de barro y hojas grandes. `tipo`: "hojas" o "cactus". · `alto: 1.1, color: "#4faa3c", tiesto: "#c9683f", tipo: "hojas", semilla: 1`
- **mesa_simple** — Mesa de madera de cuatro patas (1,4×0,8 m, 0,75 de alto). `redonda` la hace circular con un pie central; `mantel`: color del mantel o null. · `ancho: 1.4, fondo: 0.8, alto: 0.75, color: "#a56c3a", redonda: false, mantel: null`
- **pancarta** — Pancarta de tela con texto tendida entre dos postes (`ancho` 4 m, `alto` 3). Mira a +Z; el texto va en una cara que no recibe luz. · `ancho: 4, alto: 3, texto: "¡BIENVENIDOS!", fondo: "#f3ead7", colorTexto: "#a9372b", postes: true`
- **podio** — Podio de ganadores de tres alturas (2,7 m de ancho) con los números 1, 2 y 3 al frente. Mira a +Z; el 1 en el centro (0,9 m de alto). · `color: "#e9e2cf", colorNumero: "#2b3558"`
- **puerta_interior** — Puerta de interior con marco (0,95×2,05 m), centrada en el plano z=0 para taparle el hueco a una pared. `abierta`: grados; partes.hoja gira en Y (negativo = abre hacia +Z). · `ancho: 0.95, alto: 2.05, color: "#b98a55", marco: "#efe6d2", abierta: 0, pomo: "#f6c32c"`
- **reloj_pared** — Reloj de pared redondo (0,6 m): trasera en z=0 y origen en su centro. `hora` decimal (10.17 = las 10 y 10); con `anda` las agujas avanzan con el vídeo (`velocidad` 60 = un minuto por segundo). partes.horaria y partes.minutero giran en Z. · `radio: 0.3, hora: 10.17, anda: true, velocidad: 1, color: "#fff9ea", marco: "#3f4254"`
- **saco** — Saco de arpillera lleno (grano, harina, patatas), 0,8 m de alto, atado arriba. `tumbado` lo acuesta. · `alto: 0.8, color: "#c9ab78", tumbado: false, parche: true`
- **silla** — Silla de madera con respaldo (asiento a 0,46 m, 0,95 de alto). Mira a +Z (el respaldo queda detrás). · `color: "#a56c3a", cojin: null`
- **tarima** — Tarima o escenario bajo de tablas (`ancho` 5 × `fondo` 3 m, 0,5 de alto) con faldón de tela delante y un escalón a la derecha. · `ancho: 5, fondo: 3, alto: 0.5, color: "#b98a55", faldon: "#a52a3c"`
- **valla** — Tramo de valla a lo largo de X (`largo` 4 m, `alto` 1,1). `tipo`: "madera" (postes y dos travesaños), "estacas" (blanca de jardín), "metal" (barrotes) o "obra" (rayas rojas y blancas). · `largo: 4, alto: 1.1, tipo: "madera", color: null`
- **vela** — Vela encendida en palmatoria (0,3 m): la llama emite, parpadea y da un charco de luz pequeño. `luz: false` la deja sin luz puntual. · `alto: 0.3, color: "#fff3d6", luz: true, fuerza: 0.6, alcance: 3.5`

<!-- CATALOGO:FIN -->
