# Revisión humana y publicación en tres canales

El panel produce archivos. La distribución que se explica acá es un procedimiento
para un asistente con Computer Use, no una API ni un bot incluido en el panel.

## Revisión humana — HITL

La persona elige tema, modelo y voz, revisa hechos y guion y mira la previa con
y sin sonido en tamaño celular. Se comprueban gancho, subtítulos, encuadres,
sincronía y créditos. Aprobado el máster, autoriza las piezas, canales y ventana
de publicación. El login y los desafíos de cada plataforma se hacen con el dueño.

El panel puede pausar el trabajo para revisar el guion. La aprobación de una
previa y el permiso de publicar se documentan en el proyecto; no se afirma que
exista un botón único que automatice todas estas decisiones.

## Antes de subir

1. Identificar cada MP4 por carpeta, fecha de generación, duración y SHA-256.
2. Confrontar registros anteriores con las listas de las tres redes.
3. Confirmar la cuenta propia del usuario, la zona horaria y espacios disponibles.
4. Preparar títulos y captions concretos, conservando créditos y licencias.
5. Distinguir un short nativo de un clip de un largo. No inventar un largo
   relacionado ni una URL de destino.

## Cargar mediante Computer Use

Usar el navegador del usuario y el selector de archivos. Trabajar con la interfaz
observada: los nombres y controles pueden cambiar.

| Red | Qué completar y verificar |
|---|---|
| YouTube Shorts | Título, descripción, audiencia, declaración de IA cuando corresponda, fecha/hora y video relacionado si existe. |
| Instagram Reels | Crear Reel en Meta Business Suite; elegir sólo Instagram, quitar Facebook si no está autorizado; caption y horario. |
| TikTok | Subir el máster a Studio; caption, audiencia, etiqueta de IA cuando corresponda y programación. |

Después de guardar: leer la confirmación y volver a la agenda. Verificar cuenta,
pieza, fecha, hora, procesamiento y avisos en cada plataforma. Guardar ID o enlace
sólo si aparecen. Ante un timeout, observar la lista antes de repetir la carga.
No resolver desafíos humanos ni cambiar permisos de una cuenta por iniciativa propia.

## Registro privado

Copiar `publicacion/plantilla.json` a `publicacion/registros/<tanda>.json`, que
Git ignora. Registrar cada combinación pieza × plataforma por separado:
archivo relativo, hash, texto usado, cuenta, fecha ISO con zona, estado e
identificador o evidencia. No subir capturas con datos de cuenta al repositorio.

`preparado → cargado → programado → publicado` son estados distintos.
No dar una tanda por terminada porque una sola red haya aceptado la carga.
