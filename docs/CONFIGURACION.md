# Configurar tus cuentas

## IA

Elegí un proveedor que ya uses. La interfaz es común; cada CLI necesita su
instalación, autenticación y acceso propio a los modelos.

- Codex: instalar el CLI oficial de OpenAI y ejecutar `codex login`.
- Claude Code: instalarlo desde su documentación y ejecutar `claude auth login`.
- OpenCode: **ya lo instala `instalar.py` localmente**, usando el CLI v1
  `opencode-ai@1.19.6` fijado en el lockfile. Para ejecutar su CLI con los datos
  de esta fábrica: `python3 opencode.py <comando>`. La versión v2 tiene otra
  distribución: comprobar compatibilidad antes de reemplazarlo.
- Otros proveedores del catálogo: opcionales, requieren su CLI compatible.

Los otros CLIs se pueden instalar en `datos/herramientas/<proveedor>-cli/` mediante
`npm install --prefix <carpeta> <paquete>`. Para Codex, la fábrica detecta la
instalación local en `datos/herramientas/codex-cli/node_modules/.bin/codex`.
También acepta rutas explícitas `FABRICA_CODEX_BIN`, `FABRICA_CLAUDE_BIN`,
`FABRICA_OPENCODE_BIN` y `FABRICA_AGY_BIN`.

El modelo inicial se elige del catálogo gratuito activo de OpenCode al instalar.
La consulta exige soporte de herramientas y costo de entrada/salida cero informado
por el proveedor. No realiza una generación. En una reinstalación se conservan
el modelo y la cadena que ya configuraste. Se cambian en el panel o en los ajustes.
Si la consulta no fue posible, comprobá el modelo antes de producir.
Un modelo puede figurar activo y tener agotado el cupo gratuito. Si aparece
`Free usage limit reached`, el CLI está instalado pero el proveedor no está
aceptando esa generación. El supervisor prueba los demás gratuitos de la cadena.
Sólo si se agotan todos, espera la siguiente ronda o pide que elijas un servicio
al que ya tengas acceso. El instalador no contrata
OpenCode Go ni cambia a modelos pagos.
Los IDs de modelos reflejan el catálogo de esta versión, no garantizan acceso
actual ni gratuidad perpetua. Verificá el catálogo y tu cuenta antes de producir.

## Cambio automático

Los cinco ayudantes también tienen definiciones nativas en `app/.opencode/agents/`.
La comprobación del CLI verifica que OpenCode registre esos nombres como subagentes.
Se usa la sintaxis propia de `task` y el modelo se hereda del director. Las
definiciones de Claude permanecen en `.claude/agents/` para ese proveedor.
El prompt del director indica corregir una vez los errores de ruta o parámetros
del ayudante y, si persisten, completar esa parte directamente en la carpeta del
video. No se amplían permisos ni se accede a carpetas ajenas para resolverlo.

La cola conserva el rescate entre modelos gratuitos de OpenCode. Su configuración
está en `datos/panel/ajustes.json`, sección `produccion.rescate_gratis`:

- `activo`: activar o desactivar.
- `modelos`: cadena de IDs gratuitos disponibles para tu cuenta.
- `arranque_min`: detectar sesiones que arrancan sin escribir.
- `pausa_ronda_min`, `max_rondas`, `ventana_h`: espera, cantidad de rondas y
  antigüedad máxima de un trabajo que se puede rescatar.

Al fallar o quedar sin avances, elige el siguiente gratuito y prefiere uno que
no use otro video. Registra `modelos_previos`, el motivo y `ESTADO.md` y empieza
una sesión nueva. No rota automáticamente trabajos de otros proveedores.
El panel debe permanecer ejecutándose: su supervisor es quien realiza el cambio.
Llamar al CLI `opencode.py` directamente sólo ejecuta ese modelo; no usa la cola.

Los modelos nuevos descubiertos al instalar también llegan al catálogo del panel
y a la cadena, aunque no existieran cuando se publicó esta versión. Los errores
de disponibilidad emitidos por stderr se registran y cortan la sesión; ante un
rechazo explícito se puede rotar tras cinco segundos, sin esperar al atasco.
Las sesiones mudas y demás fallos mantienen el intervalo mínimo de dos minutos.
Un corte por tiempo termina el proceso del modelo actual y permite el rescate;
no consume varias sesiones seguidas reintentando ese mismo modelo.
Si la cadena gratuita ya no está disponible, actualizala; no usar modelos pagos
como sustitución silenciosa.

```bash
.venv/bin/python app/panel/pruebas/prueba_rescate.py
.venv/bin/python app/panel/pruebas/prueba_rescate_proceso.py
```

La primera prueba simula estados. La segunda ejecuta la cola, el orquestador y
procesos reales, provoca un rechazo y verifica que el siguiente conserve los
archivos y termine un MP4 con audio. Sus CLIs son simulados y no consume créditos;
no debe confundirse con una producción completa contra un proveedor real.

## Voz y sonido

El inicio usa español de Argentina y Tomás de Edge TTS. Es un servicio online,
sin API key. Las voces de ElevenLabs y Cartesia son opcionales y requieren tus
claves. Los IDs de catálogo compartidos no otorgan derechos sobre una voz ajena.
Usá voces que tengas permiso para emplear y no cambies la elegida sin consultar.

Configurá claves en el panel o en `app/claves.env`, creado con valores vacíos.
No pegues secretos en un chat ni en issues. Se leen sólo valores explícitos de
esta instalación o del entorno: no se buscan claves de otra fábrica.

El kit de sonido es pequeño y sintético, para empezar y probar. La biblioteca
completa y el historial de producciones no se distribuyen.

## Render y permisos

El lanzador selecciona render local. Vast.ai queda como integración opcional;
requiere cuenta, clave, llave SSH propia y presupuesto aprobado. La instalación
no crea máquinas ni llaves remotas.

Los comandos de los agentes conservan sus permisos normales. Si un trabajo
necesita acceso que el CLI no permite en modo no interactivo, revisá los permisos
del proyecto con el usuario. La opción avanzada `FABRICA_AUTONOMIA_AMPLIADA=1`
restaura modos que omiten aprobaciones y sandbox en CLIs que los soportan;
no se activa por defecto y no es necesaria para instalar, abrir el panel o
ejecutar la demo.

## Tus redes

La fábrica no trae cuentas sociales configuradas. Iniciá sesión personalmente
en YouTube Studio, Meta Business Suite y TikTok Studio. El asistente con Computer
Use observa la interfaz, verifica la cuenta y sigue `PUBLICACION.md`.
