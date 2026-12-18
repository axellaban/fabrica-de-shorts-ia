# Fábrica de Shorts IA

Leé primero `../AGENTS.md`. Esta instalación usa solamente sus propios datos.

- Producir: `.claude/skills/short-animado/SKILL.md` y `formato/BIBLIA.md`.
- Motor: `motor/API.md`; cada escena lleva su copia del motor.
- Voces: respetar la elección explícita en `encargo.json`. Edge funciona sin
  clave de voz, con Internet. ElevenLabs y Cartesia son opcionales.
- Modelos: `herramientas/ia.py`. Comprobar disponibilidad con el CLI elegido;
  los nombres del catálogo pueden cambiar en el proveedor.
- Rescate automático: `panel/trabajos.py`, configuración
  `produccion.rescate_gratis`. Sólo rota entre los gratuitos configurados.
  No cambiar a un proveedor pago ni alquilar GPU sin autorización.
- Revisar guion, fuentes, sonido, encuadres y previa. La persona decide cuándo
  aprueba una pieza y cuándo autoriza publicarla.
- Publicación: `../docs/PUBLICACION.md`. El panel genera archivos; la carga a
  YouTube, Instagram y TikTok requiere un asistente con Computer Use.
- No leer ni mostrar claves. Las herramientas las usan sin exponerlas.
- No tocar carpetas ajenas ni borrar crudos o resultados por iniciativa propia.
- El modelo elegido en el encargo manda. Al cambiar, registrar el motivo y
  retomar desde `ESTADO.md`, sin fingir que conserva la conversación anterior.
- No afirmar que se vio o escuchó algo comprobado sólo por código.

Iniciar desde `../iniciar.py` e instalar desde `../instalar.py`.
