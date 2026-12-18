# Dirección vocal con ElevenLabs

Verificado el 6 de diciembre de 2026 contra documentación oficial y la consulta
`python herramientas/voz.py modelos-eleven` de esta instalación. El catálogo
devuelve `eleven_v4`, `eleven_v3` y `eleven_multilingual_v2`, entre otros modelos.
La consulta no genera audio ni consume caracteres de locución.

## Qué admite cada modelo

La integración anterior usaba siempre Multilingual v2 y texto limpio. Ese modelo
no interpreta las audio tags de v3/v4. Agregar corchetes sin cambiar el modelo
puede hacer que se lean como texto.

| Modelo | Uso en la fábrica | Ajustes enviados |
|---|---|---|
| `eleven_v4` | Predeterminado cuando existe dirección vocal válida | Stability 0,5 y Similarity 0,78 |
| `eleven_v3` | Alternativa explícita con `--modelo-eleven eleven_v3` | Stability 0,5 y Similarity 0,78 |
| `eleven_multilingual_v2` | Guion limpio sin dirección, conserva el comportamiento previo | Ajustes anteriores: Stability 0,48, Similarity 0,78, Style 0,15, Speaker Boost |

En v4 no se envían Style, Speed ni Speaker Boost. La documentación de v4
describe Stability y Similarity; Style y Speed no están disponibles. El ritmo
final sigue controlado por FFmpeg, con los topes de duración de la fábrica.
Stability menor permite más variación; mayor sostiene una entrega más constante.
Similarity aproxima la identidad de la voz, no selecciona una emoción.

Las etiquetas son instrucciones de interpretación en lenguaje natural, **no un
catálogo cerrado de comandos con resultado garantizado**. La voz elegida, el
contexto y la combinación de etiquetas afectan el resultado. Se escriben en
inglés dentro de corchetes, aunque lo hablado esté en español.

## Recursos vocales

Los ejemplos siguientes aparecen en las guías oficiales (las variantes de
redacción también pueden funcionar):

| Intención | Etiquetas | Aplicación |
|---|---|---|
| Entusiasmo | `[excited]`, `[happy]` | Gancho o descubrimiento con energía |
| Euforia | `[ecstatic]` | Momento excepcional; no todo el short |
| Enojo / irritación | `[angry]`, `[annoyed]`, `[appalled]` | Frase del rival o reacción indignada |
| Sorpresa / curiosidad | `[surprised]`, `[curious]`, `[thoughtful]` | Pregunta o giro narrativo |
| Ironía / picardía | `[sarcastic]`, `[mischievously]`, `[deadpan]` | Burla y remate seco |
| Tristeza / llanto | `[sad]`, `[crying]` | Solo si el relato lo necesita |
| Volumen / entrega | `[whispers]`, `[whispering]`, `[shouting]`, `[under his breath]` | Una confidencia o una frase en personaje |
| Risa | `[laughs]`, `[laughs harder]`, `[starts laughing]`, `[chuckles]`, `[giggles]` | Puede añadir una reacción audible, no solo cambiar la entonación |
| Respiración / reacciones | `[sighs]`, `[exhales]`, `[snorts]`, `[clears throat]`, `[gulps]` | Añaden sonidos y tiempo; usar con mucha moderación |
| Dirección descriptiva | `[Warm, conversational tone, faint amusement]`, `[Gradually building energy]` | Describir una cualidad audible concreta |

**Sonrisa audible:** probar `[warm, smiling voice]` como dirección descriptiva
experimental; no prometer un resultado fijo. `[happy]` y una dirección cálida son
alternativas. `[chuckles]` pide una risita y puede interrumpir el habla: no es lo
mismo. No usar `[grinning]` o `[smiles]` como si fueran una orden visual fiable;
la expresión del personaje pertenece a la escena, y la etiqueta debe describir
lo que se oye.

También existen instrucciones experimentales de canto, acento y efectos como
`[sings]`, `[strong French accent]`, `[applause]` o `[explosion]`. **No forman parte
del uso habitual de estos shorts:** una sola identidad de narrador y el acento
del encargo; música y efectos se montan por separado con su sincronización.
No cambiar acentos para conseguir emoción.

## Archivos y flujo obligatorio para nuevas voces ElevenLabs

1. Terminar y verificar `V/guion.txt`: solo palabras habladas, una frase por línea,
   cifras escritas en letras. Este archivo manda para contar palabras y planificar.
2. Crear `V/guion-voz.txt` copiando **exactamente las mismas palabras y puntuación**
   y agregando etiquetas. Orientación editorial: unas 5–8 indicaciones por short,
   según sus giros; no una por palabra ni emociones arbitrarias.
3. Marcar energía en el gancho, ironía/enojo en la burla si corresponde, curiosidad
   en la pregunta, claridad en el mecanismo y una intención precisa en el remate.
   Volver a una entrega narrativa clara después de hablar en personaje.
   Describir la intención de cada cambio en `guion.md`.
4. Comprobar sin gastar: `python herramientas/voz.py V --idioma es-AR --comprobar`.
5. Generar con la voz elegida:
   `python herramientas/voz.py V --idioma es-AR --voz el-fernando`.
   Con dirección válida se selecciona v4 automáticamente.
6. Escuchar la toma: comprobar que no pronuncia instrucciones, mantiene identidad
   y acento, y no sobreactúa. Revisar `voz/palabras.json`: solo palabras habladas,
   sin etiquetas, con tiempos de la respuesta. El control de 59,5 s sigue vigente.

Ejemplo ilustrativo (no es un guion completo ni un hecho verificado):

`guion.txt`:

```text
El jefe tiró el prototipo a la basura.
¿De verdad pensás vender esto?
Pero al día siguiente pidió que lo recuperaran.
```

`guion-voz.txt`:

```text
[excited] El jefe tiró el prototipo a la basura.
[angry] ¿De verdad pensás vender esto?
[sarcastic] Pero al día siguiente pidió que lo recuperaran.
```

Quitar las etiquetas debe recuperar el mismo texto, salvo espacios y saltos de
línea. No se agregan frases como «dijo enojado» para dirigir la voz: se leerían.
No se agregan etiquetas dentro de una palabra ni al final, después del remate.
Evitar una risa antes de la primera palabra, risas largas y pausas dramáticas:
compiten con el gancho inmediato y la duración. No usar SSML (`<break>`) en v3/v4.

La herramienta bloquea una dirección desactualizada antes de gastar caracteres.
Cambiar etiquetas, modelo, idioma o texto invalida la caché de voz; cambiar solo
`--pps` / `--pausa-max` reutiliza la toma. `voz.json` registra modelo, texto limpio,
texto enviado, etiquetas, ajustes y caracteres enviados, incluidas las etiquetas.
Los nombres históricos `voz-cartesia.wav` / `palabras-cartesia.json` se conservan
como caché compartida por compatibilidad; `voz.json` identifica el proveedor real.

Si se edita el guion desde el panel, la dirección anterior se archiva en
`guion-voz.antes-*.txt`: hay que preparar otra para el texto nuevo antes de la
producción final. El panel puede regrabar el texto limpio mientras tanto.
Para omitir dirección deliberadamente: `--sin-direccion`. Para comparar v3:
`--modelo-eleven eleven_v3`. Multilingual v2 rechaza etiquetas. Edge y Cartesia
reciben únicamente el guion limpio; el archivo de dirección no se les envía.

La integración se verifica localmente con audio simulado; la presencia de v4 en
el catálogo se verifica mediante una consulta real. La calidad artística de una
voz específica requiere escuchar una generación real: esta actualización no
regenera los másteres existentes ni realiza pruebas pagas de locución.

## Fuentes oficiales

- [Guía de prompting, etiquetas, puntuación y Enhance](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices).
- [Eleven v4: ajustes, clones y acentos](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4).
- [Cómo producir emociones](https://elevenlabs.io/docs/help-center/product/core-capabilities/text-to-speech/how-to-produce-emotions).
- [Audio tags en v3 y v4](https://elevenlabs.io/docs/help-center/product/core-capabilities/text-to-speech/how-do-audio-tags-work-with-eleven-v3-and-v4).
- [API de voz con tiempos por carácter](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps).
