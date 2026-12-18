---
name: short-animado
description: El procedimiento completo de la fábrica de shorts para hacer un short animado narrado (personajes 2D en un mundo 3D de dibujos, unos 60 s, con subtítulos de una palabra) a partir de una idea, un enlace o solo un nicho; investigación, guion, voz de Cartesia, plan de planos, platós y escena con el motor, sonido, render en una máquina alquilada, crítica, máster y control de calidad. Úsala siempre que haya que hacer, continuar, corregir o rehacer un vídeo de `videos/<nombre>/`.
---

# Hacer un short animado

Trabajas desde la raíz de la fábrica. `V` es la carpeta de tu vídeo, `videos/<nombre>/`. Nadie va a contestar una pregunta:
decides tú con lo que dice esta skill, y lo que decidas y por qué lo dejas escrito.

**Antes de nada, lee enteros** `V/encargo.json`, `formato/BIBLIA.md` (el formato: es la vara con la que se mide todo lo que
hagas) y, a partir de la puerta 4, `motor/API.md` (lo que el motor sabe hacer y cómo se le pide; su demo, `motor/demo/`, es
un ejemplo entero que funciona). No sigas sin haberlos leído: lo que viene da por sabido lo que dicen.

## Cómo se trabaja aquí

- **Ocho puertas, en orden.** Cada una deja algo en `V` y no se pasa a la siguiente hasta que lo suyo se cumple. Si una
  puerta no se puede pasar, se vuelve a la anterior y se cambia lo que haga falta (el guion, casi siempre).
- **`V/ESTADO.md` al día**: al pasar cada puerta, apunta en él qué está hecho, qué has decidido y por qué, lo gastado y lo que
  toca ahora. Si la sesión se corta, otra sigue desde ahí. Corto: una lista, no un diario.
- **Tú diriges; lo que se puede repartir, se reparte.** La historia, el guion, el plan de planos y la última mirada son
  tuyos y de nadie más: si los deciden varios, el vídeo pierde el hilo. Lo demás (buscar historias, levantar platós, montar
  actos, poner el sonido, criticar) lo hacen subagentes **a la vez**, lanzados en un solo mensaje. Tienes cinco de la casa
  (`verificador`, `constructor-plato`, `montador-acto`, `sonidista`, `critico`) y los de uso general. A cada uno, su encargo
  completo (no ve lo que tú has leído): qué vídeo, qué fichero, qué tiene que dejar y dónde. Lo que te devuelven lo
  compruebas tú antes de usarlo.
- **Todo en primer plano, y no se acaba el turno «a la espera».** Aquí no hay nadie que te despierte. Los subagentes se
  lanzan con `run_in_background: false`: varios en el mismo mensaje corren a la vez y vuelven todos antes de que sigas. Las
  órdenes largas (un render), en primer plano y con `timeout` de sobra (hasta 50 minutos). Cuando dejas de llamar
  herramientas la sesión se cierra y lo que quedara en marcha se pierde: tu turno acaba cuando tu última puerta está pasada.
- **Mira lo que haces.** Una foto que no has abierto no cuenta, y un vídeo se mira en su hoja de contactos entera. Casi todos
  los fallos de un short se ven en dos segundos y no se ven en el código.
- **Lo que cuesta**: cada llamada a la voz gasta crédito (como mucho cuatro por vídeo: si el guion cambia mucho, se cambia
  antes de locutar) y cada render alquila una máquina unos minutos (céntimos; como mucho dos previas, un render final y uno
  de repuesto). Las fotos no cuestan dinero: úsalas. Pero **sin tarjeta (una VPS) cuestan tiempo**: cada tanda arranca un
  navegador y pinta con el procesador, y las tandas hacen cola de una en una. Pide en **una sola tanda** todo lo que
  quieras mirar (`--at a,b,c,…`, `--planos`), no una tanda por duda; `--entero` y las ráfagas a muchos fps, solo si hace falta.
- **El cupo es lo caro** (medido el 19-11-2026: un vídeo se llevó un tercio del cupo semanal de la cuenta, y casi todo
  se fue en subagentes de 55 turnos con 200.000 tokens a cuestas). Cada turno vuelve a leer todo lo que llevas en el
  contexto, así que: **pocas vueltas y llenas** (varias lecturas, fotos y órdenes en un mismo mensaje, no una por turno);
  **hojas, no fotos sueltas** (`fotos.py --de a --a b --fps 4 --hoja` es una sola imagen con todo el tramo; la foto suelta
  a tamaño completo, solo para una duda concreta); **`motor/API.md` no se lee entero dos veces** (búscalo con Grep); lo que
  acabas de escribir no se relee; y un subagente solo cuando el trabajo es grande y de verdad se puede hacer a la vez: uno
  nuevo empieza de cero y vuelve a leerlo todo.
- **No escribes fuera de `V`.** `V/escena/motor/` es tu copia del motor: si tiene un fallo que te impide seguir, lo arreglas
  ahí y lo apuntas en tu informe con el fichero y el cambio, para que pase al motor de todos.
- Aquí el intérprete es `python`. Lo que necesites de usar y tirar (una página bajada, un cálculo), en `V/tmp/`, no en `/tmp`.
- **Una orden que se queda esperando no vuelve sola**: sigue parada hasta su límite (diez minutos o más) y el vídeo con
  ella. Nunca `cat > fichero` sin su `<<'EOF'` (para crear o vaciar uno, `: > fichero`). Nunca `while pgrep -f …` para
  esperar a algo que lanzaste en esa misma orden (la orden se encuentra a sí misma y no acaba nunca): lo que va por detrás
  con `&` se espera con `wait`, o se lanza en primer plano.

## Puerta 1 · La historia (deja `V/investigacion.md`)

Según lo que traiga el encargo:

- **Una idea**: búscala (búsqueda web) hasta saber qué pasó de verdad.
- **Una fuente** (`fuente_url` o `fuente_fichero`): léela entera. Si la dirección no se deja leer, busca el mismo contenido
  por otro lado. Si es un vídeo, no se descarga: se trabaja con lo que haya escrito sobre él y, si no hay nada, con su tema.
- **Solo un nicho**: propón al menos **cinco** historias distintas (lanza dos o tres subagentes a buscarlas a la vez, cada uno
  por un lado del nicho), puntúa cada una con los cuatro requisitos del § 3.1 de la biblia y quédate con la mejor. Las
  descartadas, en una línea cada una, también se apuntan.

Con la historia elegida, comprueba el hecho central, el mecanismo y cada cifra en **dos fuentes independientes** y escribe
`V/investigacion.md`: la historia en cinco líneas; los cuatro requisitos, uno por uno (el acto absurdo, quién se ríe, el
mecanismo y su comparación cotidiana, el remate); lo comprobado con sus enlaces; y lo que es leyenda o no está claro.

**No pasa si**: falta alguno de los cuatro requisitos (se busca otra historia, aunque la idea viniera dada: se cuenta desde
otro lado o se cambia, y se dice en el informe), o el hecho central tiene una sola fuente.

## Puerta 2 · El guion (deja `V/guion.txt` y `V/guion.md`)

1. Si existe `formato/referencias/` (material de estudio propio; no viene en el repositorio), mira `ganchos.md` y dos o tres
   guiones enteros de `transcripciones.md` para tener el ritmo en el oído. No se copia ninguna frase. Si no existe, la
   tabla de ganchos de la biblia (§ 3.2) basta.
2. Escribe **tres ganchos** de moldes distintos y elige el que más promete con menos palabras.
3. Escribe el guion con la tabla del § 3.3 de la biblia, en el idioma del encargo y con sus reglas (§ 3.6): escrito de
   primeras en ese idioma, no traducido.
4. `V/guion.txt`: **solo lo que dice la voz, una frase por línea**, sin acotaciones ni títulos. Las cifras, en letra («doce
   metros», «thirty-nine feet»), para que la voz no las lea a su manera.
5. `V/guion.md`: los tres ganchos y por qué ganó uno, el guion con su tramo al lado de cada frase (gancho, situación, burla,
   escalada, pregunta, mecanismo, remate) y la cuenta de palabras (`wc -w V/guion.txt`: se cuenta con la orden, no a ojo).
6. Llama al **`verificador`** con el nombre del vídeo y aplica sus correcciones (`V/verificacion.md`).
7. Si vas a usar una voz ElevenLabs (`--voz el-...` o `elevenlabs:...`), lee
   `formato/VOZ-ELEVENLABS.md` y prepara **`V/guion-voz.txt`** después de verificar el texto:
   las mismas palabras y puntuación de `guion.txt`, más audio tags en inglés.
   Dirige los giros (gancho, burla, pregunta, mecanismo y remate) con intención audible;
   no añadas emociones por adorno ni cambies la identidad del narrador. Apunta las decisiones en `guion.md`.

**No pasa si**: tiene menos de 190 o más de 220 palabras (en español de Latinoamérica, de 185 a 212); la primera frase no
se entiende sola o no es un hecho paradójico; falta la burla en boca de un personaje, la pregunta, el mecanismo con su
comparación o el remate; la última frase no es el remate; o el verificador dice «no se sostiene».

## Puerta 3 · La voz (deja `V/voz/voz.wav` y `V/voz/palabras.json`)

**La voz del encargo es obligatoria.** Si `encargo.json` tiene `voz`, usa esa
elección con `--voz`: no elijas Tomás/Mateo/Edge para ahorrar ni para cambiar de
acento. La herramienta prioriza la voz del encargo sobre una toma anterior y
rechaza sustituciones. Si el proveedor elegido no está disponible, informa el
error y conserva lo hecho; no cambies de proveedor por iniciativa propia.

**ElevenLabs:** antes de generar, comprueba `guion-voz.txt` con
`python herramientas/voz.py V --idioma <acento> --comprobar`.
Se usa `eleven_v4` con dirección; sin ella se conserva Multilingual v2. Para piezas
nuevas con ElevenLabs, no omitas la dirección salvo decisión justificada en `guion.md`.
Si cambias palabras después de verificar, actualiza también la copia dirigida.
Lee `formato/VOZ-ELEVENLABS.md`: incluye etiquetas, ajustes y límites. Las etiquetas
se excluyen de subtítulos y conteos. Edge/Cartesia reciben solo el texto limpio.

```bash
python herramientas/voz.py V --idioma <el del encargo>        # la voz de la casa de ese acento (o --voz <nombre>: voz.py voces;
                                                             # fuera de es-ES, es-MX y en: python herramientas/idiomas.py voces <acento>)
```

Dice cuántas palabras, a qué ritmo y cuánto dura. `V/voz/palabras.json` es la marca de tiempo de cada palabra
(`[{i, texto, ini, fin}]`): **todo lo demás se sincroniza con el índice `i` de la palabra**, no con segundos escritos a mano.

- Lee `palabras.json` de arriba abajo: si una cifra o un nombre salió partido o raro, corrige el guion (escríbelo como
  suena) y vuelve a locutar.
- Escucha la toma: las etiquetas deben cambiar la interpretación sin pronunciarse.
  Conservar timbre y acento, evitar sobreactuación y no perder claridad ni el gancho
  inmediato por risas o suspiros. Volver a la narración después de una frase actuada.
- **El vídeo nunca llega a 60 s** (su tope, `duracion_max` en `V/encargo.json`, es 59,5). `voz.py` lo hace cumplir: si la
  voz se pasa por poco, la acelera lo justo sin cambiar el tono y lo dice; si se pasa más, **sale con error, no escribe
  `voz.wav` ni `palabras.json`**, y dice cuántas palabras quitar: se quitan del guion (una frase de la escalada, casi
  siempre) y se locuta otra vez. Si dura menos de 55 s, se añade una frase. No se toca la velocidad a mano.
- Si la herramienta tuvo que apretar más de x1,2 (lo dice), la voz va a sonar atropellada: quita una frase o prueba otra voz
  de la casa.
- Volver a apretar (`--pps`, `--pausa-max`) no gasta crédito y **cambia todos los segundos, pero no los índices**; cambiar
  una letra de `guion.txt` vuelve a llamar a la voz. Por eso nada se ata a segundos escritos a mano.

**No pasa si**: la duración no está entre 55 y 67 s, o el ritmo queda por debajo de 3,5 palabras por segundo.

## Puerta 4 · El plan de planos (deja `V/planos.md`)

Con `motor/API.md` leído (sobre todo sus listas del § 14 y el catálogo del kit: lo que ya existe sale gratis). Una tabla,
**una fila por plano**, que cubre todas las palabras del guion sin huecos:

| Plano | Palabras (de `i` a `i`) | Segundos | Lo que dice | Plató y luz | Lo que se ve (literal) | Personajes y su cara | Cámara y transición | Efecto en pantalla | Sonido |

Reglas (biblia § 5):

- **De 15 a 25 planos**, de 1,5 a 4,5 s cada uno; ninguno de más de 5 s. El gancho, de 2 a 4 s, y su primer fotograma ya
  enseña el acto absurdo (no un plano general vacío).
- **De 5 a 8 platós**; se vuelve a un plató cuando la historia vuelve a ese sitio. Al menos **dos cambios de luz** con sentido.
- **Dirección de fotografía y cámara 3D cinematográfica (nivel 10/10):**
  - **Prohibido** poner `desenfoque: 0` o `blur: false` en un helper de cámara: deja que el motor aplique bokeh óptico automático y motion blur cinematográfico en todos los planos cortos/medios (solo `foco: false` en planos generales abiertos).
  - **Variedad obligatoria de ángulos en cada vídeo:** incluye al menos 2 **contrapicados** (`altura: -8` a `-14`), 2 **picados / grúas** (`altura: 24` a `48` o `grua: ±0.7`), ángulos laterales profundos (`lado: ±30` a `±65`, nunca todo el vídeo entre `-15` y `+15`), y al menos 1 **trayectoria spline 3D** (`ruta: [[x0,y0,z0],[x1,y1,z1],[x2,y2,z2]]`) + 1 **Dolly Zoom** (`vertigo: 0.32` o `-0.32`) en el giro/revelación.
  - **Paralaje en 3 capas:** en cada plató coloca objetos tanto en primer plano cercano (borde de escritorio, columna, lámpara, cartel, rama) como en plano medio y fondo, para que las órbitas (`orbita: 18`–`34`), arcos (`arco: true`, `mov: 'latigo' | 'golpe'`) y rack-focus (`foco: 'actorA'` → `'actorB'`) se sientan verdaderamente 3D.
  - **Transiciones de alto impacto:** combina cortes limpios al ritmo de la voz con 3–5 transiciones cinéticas (`transicion: 'zoom'`, `'giro'`, `'empujon'`, `'barrido'`) en los giros narrativos clave.
- Cada plano enseña **lo que dice su frase**, con el objeto del chiste en el centro. Si una frase no se puede dibujar, se
  cambia la frase.
- En cada plano se mueve algo, y la cara de quien sale dice lo que siente. Quién habla cuando hay una frase de personaje.
- Cómo se pasa de un plano al siguiente (corte, seguir un objeto, barrido, fundido, destello) y dónde va cada efecto de
  sonido (en qué palabra).
- Deja libre la franja de los subtítulos (del 62 al 78 % de la altura): ninguna cara ni objeto clave ahí.
- Lo que pidas al motor, con sus nombres (expresiones, poses, piezas del kit, efectos, encuadres). Lo que no tenga, se
  marca como pieza nueva: cuantas menos, mejor, y solo las que la historia necesita para entenderse.

Al final de `planos.md`:

- **Los platós**: cada uno con qué sitio es, su luz, sus piezas (del kit, por su nombre, y las nuevas), **sus marcas con
  nombre** (dónde actúa cada personaje, dónde está cada objeto de la historia), los `id` de lo que la historia mueve, qué
  planos lo usan y desde dónde se mira en cada uno.
- **El reparto**: cada personaje con su nombre de una palabra, su color, su sombrero y lo que lo distingue; el
  protagonista, un color que no lleve nadie más ni domine ningún plató.
- **Los actos**: los planos, repartidos en **cuatro o cinco bloques seguidos** de tamaño parecido (el gancho y la situación;
  la burla; la escalada; el mecanismo; el remate), cada uno con su nombre (`acto1`…) y sus números de plano.

**No pasa si**: hay menos de 15 planos, alguna palabra sin plano, un tramo de más de 5 s sin cambio de imagen o un solo ánimo
de luz en todo el vídeo.

## Puerta 5 · La escena (deja `V/escena/` montada, con sus fotos)

La escena es un proyecto del motor (`motor/API.md`, arriba, dice qué es cada fichero). Se monta en cuatro tiempos, y en el
segundo y el tercero trabajan varios subagentes a la vez.

**5.1 · Lo tuyo, antes de repartir** (unos minutos):

- Si el plan se escribió sin `motor/API.md` delante, repásalo ahora con ella: cambia cada cosa que pide por el nombre que
  tiene en el motor (piezas del kit, expresiones, poses, efectos, encuadres), y completa al final lo que le falte (las marcas
  de cada plató, el reparto con sus nombres, los actos).
- En `V/escena/index.html`, `data-duration` = el `fin` de la última palabra más 0,1 s (la duración la manda ese atributo).
- `V/escena/reparto.js`: `export default { protagonista: {…}, … };` con el reparto del plan.
- `V/escena/historia.js`: importa el reparto, los platós (`./platos/<nombre>.js`) y los actos (`./actos/acto1.js`…), y llama
  a `crearCorto({ duracion, palabras: './palabras.json', platos, reparto, planos: [...acto1, ...acto2, …] })`.
- Para que la escena cargue desde ya, deja cada plató y cada acto como un fichero mínimo que funciona (un plató con su luz
  y su suelo; un acto con un solo plano que empieza en su primera palabra) y borra el ejemplo de la plantilla.
  `python herramientas/fotos.py V --at 1` tiene que dar una foto, no una pantalla negra.

**5.2 · Los platós y el sonido, a la vez** (un solo mensaje con todos los subagentes):

- Un **`constructor-plato`** por plató: el vídeo, el nombre del plató, y su ficha entera copiada del plan (el sitio, la
  luz, las piezas, **las marcas con sus nombres**, los `id`, los planos que lo usan y sus cámaras, y qué personajes actúan
  en él). Deja `V/escena/platos/<nombre>.js` y sus piezas en `V/escena/piezas/`.
- El **`sonidista`**, con el nombre del vídeo: hace entera la puerta 6 mientras tanto.

**Lo que comparten varios platós lo escribes tú antes de lanzarlos** (una pieza que sale en tres sitios, como la Mona
Lisa de opus-atracos o el bichito de opus-inventos): `V/escena/piezas/<pieza>.js`, con su foto, y cada constructor la
recibe hecha y la usa sin registrarla otra vez. Y a cada constructor, que **ponga el nombre de su plató delante de las
piezas que registre** (`cuartel-techo`, `sorteo-bombo`): dos constructores a la vez que registran el mismo nombre tumban el
kit entero (pantalla roja).

Cuando vuelvan, **mira tú las fotos de cada plató** (`V/escena/fotos-banco/<plató>/`): un plató que no se reconoce de un
vistazo o que se ve vacío vuelve a su constructor con lo que falla, dicho en concreto. Apunta en `planos.md` las marcas y
los `id` que de verdad han quedado (si alguno cambió de nombre).

**5.3 · Los actos, a la vez** (un solo mensaje): un **`montador-acto`** por acto, con el vídeo, el nombre del acto y sus
números de plano. Cada uno deja `V/escena/actos/<acto>.js` y las fotos de sus planos.

**5.4 · Juntar y mirar** (tú):

```bash
python herramientas/fotos.py V --tiempos                  # cuántos planos hay y cuánto dura cada uno
python herramientas/fotos.py V --planos --nombre todos    # una foto a mitad de cada plano, y su hoja
python herramientas/fotos.py V --de 0 --a 3.5 --fps 8 --nombre gancho     # el gancho, casi fotograma a fotograma
python herramientas/fotos.py V --comprobar                # la puerta del motor: tiene que pasar
```

Mira la hoja de todos los planos y cada plano dudoso a tamaño completo, con la lista de abajo. Y lo que solo se ve con
todo junto: que el paso de un acto al siguiente no salte (un personaje que cambia de sitio o de ropa, una luz que no
toca), que el protagonista sea el mismo de principio a fin, que la luz cuente la historia. Lo pequeño lo corriges tú en el
fichero del acto; un acto entero que no funciona vuelve a su montador con lo que falla.

**Lo que se mira en una foto**:
- ¿Se entiende en un segundo qué pasa y dónde? ¿Está el objeto del chiste a la vista y se reconoce?
- Los personajes: de pie en el suelo (ni flotando ni hundidos), enteros, de tamaño parecido a lo que tienen al lado, mirando
  a lo que pasa, con la cara que toca; el protagonista se distingue.
- Nada importante en la franja de los subtítulos, ni pegado a un borde, ni tapado por algo en primer término.
- Color y luz: saturado, con contraste, la luz del momento de la historia. Nada gris, nada quemado, nada a oscuras.
- La tinta negra dibuja el mundo; ningún plano de color liso sin nada.
- El subtítulo se lee, dice la palabra que toca y no tapa una cara.

**No pasa si**: `--comprobar` falla, hay menos de 15 planos o alguno de más de 5 s, o queda algún plano que no pasa esa lista.

## Puerta 6 · El sonido (deja `V/sonido.json` y `V/audio/mezcla.wav`)

Lo hace el `sonidista` mientras se levantan los platós (5.2). Cuando vuelva, comprueba que hay música, entre 18 y 25
efectos, cada uno en una palabra en la que pasa algo que se ve, y que `python herramientas/mezcla.py V --solo-audio` no
avisa de nada. Si al montar los actos cambió dónde pasa algo, corrige su `palabra` en `V/sonido.json` y vuelve a mezclar.

**No pasa si**: no hay música, hay menos de 10 efectos, o la mezcla avisa de algo.

## Puerta 7 · La previa y la crítica (deja `V/renders/previa.mp4` y `V/critica-*.json`)

```bash
python herramientas/manos.py render V --previa       # en una máquina alquilada: de 4 a 12 minutos. En primer plano, timeout 2400000
python herramientas/mezcla.py V --render V/renders/previa.mp4       # deja V/renders/<nombre>.mp4 con su sonido
python herramientas/hoja.py V/renders/<nombre>.mp4 --fps 2 -o V/renders/hojas
```

1. Mira **todas** las hojas de la previa (cada fila, 4 s) con la lista de la puerta 5, y ahora además el ritmo: ¿cambia la
   imagen casi cada segundo?, ¿algún tramo se queda quieto?, ¿la luz acompaña a la historia?
2. **Tres críticos a la vez** (un solo mensaje), cada uno con el nombre del vídeo, el fichero (`renders/<nombre>.mp4`), su
   enfoque y la vuelta (`vuelta 1`): `guion` (gancho, guion y ritmo), `imagen` (personajes, platós, luz, cámara y
   subtítulos) y `tecnico` (fallos, sincronía y sonido). Cada uno deja `V/critica-<enfoque>.json` con su `vuelta`.
3. Junta sus cambios en una sola lista, de lo que más espectadores salva a lo que menos, sin repetidos, y **aplícalos tú**,
   acto por acto: son retoques (un encuadre, un tiempo, una expresión, un efecto de sonido) sobre ficheros que ya existen,
   y un subagente por acto cuesta diez veces más que hacerlos tú. Los de sonido van a `V/sonido.json` y se vuelve a pasar
   `mezcla.py --solo-audio`. Cada acto tocado se comprueba con **una hoja** de su tramo, no foto a foto. Un `montador-acto`
   solo si un acto hay que rehacerlo entero. Si un cambio es un error (pide lo que el motor no hace o va contra la biblia),
   no lo hagas y di por qué en el informe; no discutas lo demás. Las cámaras que propone un crítico son orientativas (no
   las ha fotografiado): el encuadre lo decides tú con la hoja delante.
4. **Otra previa y otra crítica solo si algún veredicto era `rehacer`**, y entonces solo el crítico que lo dio, con
   `vuelta 2`. Antes de lanzarlo, aparta lo de la primera vuelta: `mkdir -p V/renders/previa1 && mv V/critica-*.json
   V/renders/previa.mp4 V/renders/previa1/` (y su hoja), y apúntalo en `ESTADO.md`. Así nadie toma una crítica vieja por
   nueva si la sesión se corta a medias. Con todo en
   `mejorar`, lo corregido lo compruebas tú en las hojas y se va al render final: una segunda vuelta de tres críticos
   costó tanto como montar medio vídeo y devolvió otra lista de retoques. **Dos vueltas como mucho, en cualquier caso.**

**No pasa si**: el render falla (lee el final de `V/renders/manos-previa/manos.log`: si es de la escena, se corrige; si es
de la máquina, se pide otra vez, una vez), o la última crítica de algún enfoque sigue en `rehacer`.

## Puerta 8 · El máster (deja `V/renders/<nombre>.mp4`, `V/renders/descripcion.txt` y `V/INFORME.md`)

```bash
python herramientas/manos.py render V                # el render final (primer plano, timeout 2400000)
python herramientas/mezcla.py V                      # la mezcla y el máster, y los créditos en renders/descripcion.txt
python herramientas/hoja.py qa V/renders/<nombre>.mp4     # el control de calidad: tiene que pasar
python herramientas/hoja.py V/renders/<nombre>.mp4 --fps 2 -o V/renders/hojas
python herramientas/manos.py limpiar                 # ninguna máquina se queda viva
```

Mira las hojas del máster una última vez. Completa `V/renders/descripcion.txt`: arriba, tres títulos posibles (menos de 60
caracteres, sin cebo falso) y una descripción de dos líneas en el idioma del vídeo; debajo, los créditos que puso la mezcla.

**`V/INFORME.md`**, lo único que leerá quien lo encargó, además del vídeo:
- La historia y el gancho elegidos, y por qué. Las fuentes.
- Las medidas: palabras, duración, planos, platós, cambios de luz, efectos de sonido.
- Lo gastado: llamadas a la voz y caracteres; `python herramientas/manos.py gasto --dias 1` (lo de este vídeo); y el tiempo
  que llevó cada puerta.
- Las críticas: sus veredictos, lo que cambiaste y lo que no (y por qué).
- **Lo que falló y cómo lo resolviste**, con el detalle que le ahorre el tropiezo al siguiente: qué pediste al motor que no
  sabía hacer, qué tuviste que arreglar en tu copia (fichero y cambio), qué herramienta dio un error o tardó de más, qué
  subagente volvió con algo que no valía, qué parte de esta skill, de la biblia o de `motor/API.md` no estaba clara o
  estaba equivocada.
- Lo que, mirándolo ahora, sigue sin estar al nivel de la referencia.

## Si algo falla

- **Una herramienta da un error**: léelo entero, casi siempre dice qué hacer. Si es de la red o de la máquina alquilada,
  una vez más enseguida; si falla igual, se apunta y se sigue por otro lado. Nunca una espera larga a que se arregle solo.
- **La pantalla sale negra**: un fichero de la escena no carga; `fotos.py` dice cuál. **Roja**: el motor dice qué le falta.
- **El motor no sabe hacer algo**: primero, otra forma de enseñar lo mismo con lo que hay; si no, una pieza nueva escrita
  con las ayudas del kit (`motor/API.md` § 12); en último caso, se cambia el plano.
- **No llegas al final** (el cupo, el tiempo): deja `ESTADO.md` exacto y `INFORME.md` con lo hecho y lo que falta.
- **Retomas una sesión que se cortó desde fuera**: lo primero, `python herramientas/manos.py limpiar`. Una máquina que
  alquiló la sesión cortada puede seguir viva y cobrando (pasó en opus-deportes), y `limpiar` deja en paz las que otro
  vídeo esté usando. Luego, `ESTADO.md` contra los ficheros: puede ir por detrás (mira la `vuelta` de cada
  `critica-*.json` y las fechas de los renders).
