# Notas de construcción del motor (19-11-2026)

## Qué hay

- `src/` — el motor: `motor.js` (crearCorto, crearBanco, crearVitrina), `plato.js`, `cielo.js`, `luces.js`,
  `materiales.js`, `ayudas.js` (Pieza), `pintura.js` (23 texturas), `post.js` (tinta, lente, resplandor, tonos,
  transiciones), `camara.js`, `reparto.js`, `personaje.js`, `multitud.js`, `efectos.js` (21), `subtitulos.js`.
- `kit/` — 153 piezas: medieval 39, actual 42, dinero 27, naturaleza 19, común 26.
- `plantilla/` — el proyecto en blanco (funciona con `snapshot .`, `check .` y `render .` directos) y `banco.mjs`.
- `demo/` — 20 s, tres platós; fotos en `demo/fotos/`, sin tarjeta en `demo/fotos-sin-gpu/`, vídeo en `demo/renders/demo.mp4`.
- `pruebas/` — bancos de trabajo (personajes, vitrinas del kit con sus hojas de contactos, `todo` = prueba de humo de
  todos los efectos, acciones y multitudes, `medir`). No hacen falta para usar el motor.
- `herramientas/corto.mjs` (copiar el motor a un proyecto y lanzar HyperFrames con la versión fijada) y
  `herramientas/catalogo.mjs` (regenera el catálogo de `API.md`).

## Decisiones

- **El motor va copiado dentro de cada proyecto** (`<proyecto>/motor/`): el servidor de HyperFrames no sirve `../`.
- **Sin línea de tiempo de GSAP**: `data-no-timeline` + `hf-seek`. Los subtítulos son un lienzo 2D encima del de three (no
  texto del DOM), así `check` no audita contraste ni desbordes sobre ellos.
- **Tinta por ids**: además de siluetas y aristas (lo de la skill de Mr omi), cada parte de cada pieza lleva un id y cada
  malla una clase (objeto, suelo, edificio). Da la línea de contacto entre piezas (un cuadro en la pared, un monitor en la
  mesa) y permite cumplir «ni pared con suelo ni horizonte» sin depender de la distancia.
- **Un solo material de mundo**: Lambert de three con el reparto de luz cambiado (dos escalones + ambiente de hemisferio).
  Color y emisión van por vértice, así una pieza entera es una malla por textura.
- **Tarjetas**: reciben las luces sin ángulo, con el ambiente y el sol medio desaturados (la cabeza sigue blanca), tope
  suave en 1,2 (nunca llevan resplandor) y la sombra consultada 45 cm hacia el sol (no se sombrean a sí mismas). La sombra
  la arroja una copia invisible girada hacia el sol.
- **Mapa de tonos**: hombro de «PBR Neutral» desde 0,88 y sin pie: lo que se pinta por debajo sale tal cual.
- **Todo función de t**: el tiempo se redondea a microsegundos al entrar (HyperFrames no pasa siempre los mismos decimales
  para el mismo instante); los lienzos de los personajes se redibujan solo si cambia su estado.

## Vueltas de mirar, comparar y corregir

Referencia mirada: hojas `20261019-VS1Z_Q-Klt8`, `20261023-VKsamN3Fk4U`, `20261111-i4hYq1oSXTg` y fotogramas a tamaño
completo de esos tres vídeos (0,5 / 7,5 / 10,5 / 20,5 s; 27,5 / 32,5 / 40,5 / 44,5 s; 0,5 / 30,5 s).

**Vuelta 0 — primera foto de punta a punta** (general y plano medio del rey; esas fotos ya no están: las sustituyen las finales).
Visto: cabeza gris lavanda en vez de blanca; resplandor encima de las cabezas; hierba fosforita; las antorchas teñían la
muralla de naranja a pleno día; el plano medio cortaba la corona. Cambiado: mapa de tonos sin pie y con hombro en 0,88;
umbral de resplandor 1,0 → 1,35; ambiente y sol desaturados para las tarjetas; `puntuales` por preajuste (0,22 de día);
encuadres rehechos (medio 2,1 m, primer 1,3 m); hierba más apagada y con brizna más grande.

**Vuelta 1 — la demo entera (14 fotos) contra las hojas de la referencia.**
Visto: la programadora quemada por la luz del monitor; el plano del ejército entero desenfocado (el foco seguía en el rey
tras cambiar de clave); el banquero caído fuera de cuadro; fachada del banco toda violeta (sol de costado); el general del
castillo cortaba al rey; monedas encima de la cara; barrido con escalones. Cambiado: tope de luz en las tarjetas; foco y
desenfoque por clave de cámara, interpolados en el movimiento; la cámara apunta a la cabeza de un actor caído; sol del
banco a `az 52`; general con focal 40; 24 tomas en el barrido.

**Vuelta 2 — hojas lado a lado** (demo | referencia) en seis parejas: general de castillo, plano medio, interior,
atardecer, multitud, primer plano final.
Visto: lo nuestro está en la misma familia (tinta, cabezas, color) pero con menos densidad de detalle; hierba aún más
chillona que la de la referencia; nubes con la parte de arriba plana (fallo del pintor); guardia y banquero se salían de
cuadro; aviso de HLSL por muestrear textura con derivadas dentro de un bucle; un fotograma (9,4 s) no era idéntico al
pedirlo en otro orden. Cambiado: color de hierba; pintor de nubes rehecho; puesta en escena de la demo; `textureLod` en
los bucles de tinta y lente; redondeo del tiempo y épsilon en las cuantizaciones.

**Vuelta 3 — fotos finales, vídeo y prueba de humo.**
Visto: actor tumbado medio enterrado en el suelo; una parada de 0,5 s completamente quieta en la demo (la detectó
`freezedetect`). Cambiado: el tumbado descansa sobre el suelo; la clave sin `empuje: 0`. La hoja del vídeo renderizado
(2 fotos por segundo) sale coherente de principio a fin, sin negros ni congelados.

Los tres subagentes del kit y el del dibujante de personajes hicieron además sus propias vueltas (tres o cuatro cada uno,
de día y de noche); sus hojas están en `pruebas/vitrina-*/` y `pruebas/personajes/`.

## Medidas (demo de 20 s, 3 platós, kit completo cargado; Windows 11, RTX 3060 Ti)

| | con tarjeta (calidad alta) | sin tarjeta (SwiftShader, calidad baja) |
|---|---|---|
| Montaje (`__corto.tiempos.montaje`, con la tarjeta terminada) | 1,18 s | no medido de forma fiable |
| Pintar un fotograma (`__corto.medir`) | 20,7 ms de media, 101 ms el peor (60 repartidos) | 2,0 s de media, 5,9 s el peor (4) |
| `hyperframes snapshot` | 15 fotos en 10 s | 3 fotos en 13 s |
| `hyperframes render` 600 fotogramas, 2 procesos | 43 s (captura 39 s) | no probado |
| `hyperframes check` | pasa (0.8.61 y 0.9.70) | — |

Determinismo: tres instantes pedidos en dos órdenes distintos salen idénticos píxel a píxel.

## Lo que no está bien o no dio tiempo

- **No se ha probado en Linux** (ni con tarjeta ni con SwiftShader); solo en Windows. No hay nada propio de Windows, pero
  no está comprobado. El render sin tarjeta tampoco está medido (a 2 s por fotograma, un minuto serían una hora).
- **Densidad**: a igualdad de plano, la referencia lleva más cosas y más detalle pintado. Un plató necesita 30-40 piezas
  para no verse vacío; los fondos pintados (montañas sobre todo) son toscos y con la silueta escalonada.
- **Personajes**: no hay perfil ni tres cuartos de cuerpo; la túnica inclinada parece una torre torcida; en `teclear` y
  `ofrecer` el brazo lejano cruza el torso; agachado quedan piernas de rana; `asco` se lee como sacar la lengua; `pensativo`
  se parece a `neutro`; el pelo `rizado` tapa la frente y `calvo` de frente parece orejas.
- **Multitudes**: no reciben la sombra arrojada, todas hacen lo mismo y no cambian de acción dentro de un plano.
- **Desenfoque**: lo que queda delante del foco se desenfoca por dentro pero conserva el borde casi nítido; con más de
  ~20 px las líneas finas salen punteadas.
- **Tinta**: revisada en fotos y en la hoja del vídeo, no fotograma a fotograma en movimiento (puede temblar en tubos muy
  finos y lejanos).
- **Kit**: flojas según sus autores: coche y furgoneta (volúmenes simples), silla_oficina, barco (casco plano), aspas del
  molino, palmera, montana, monedas en «monton», ticker de lejos, martillo del yunque; la vidriera no llega a brillar de
  noche; la naturaleza no se revisó de noche; el rascacielos solo se vio de lejos.
- **Luz**: el paso de un preajuste a otro dentro de un plano es una mezcla lineal (el sol salta de sitio si los dos
  preajustes lo tienen en lados distintos); las luces puntuales no arrojan sombra; como mucho 10 por plató.
- **Sin probar en una historia real**: `alFotograma`, `salta`, `agacha`, `tiembla`, `escala`, las multitudes `grupo`, `fila`
  y `vitorea` y 10 de los 21 efectos solo se han visto en la prueba de humo (`pruebas/todo/`), no en un corto.
- **El vídeo de la demo no lleva audio** (queda fuera del motor) y sus `palabras.json` son inventadas.
