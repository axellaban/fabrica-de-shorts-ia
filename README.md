# Fábrica de Shorts IA

**De una idea a un short animado, con un panel local y revisión humana.**

La fábrica investiga, escribe el guion, genera la voz, arma escenas con
personajes, agrega sonido y exporta un video vertical. Podés revisar el resultado
y pedirle a un asistente con Computer Use que lo programe en YouTube Shorts,
Instagram Reels y TikTok.

[![Arquitectura de la fábrica: idea, equipo de IA, cambio automático de modelos, revisión humana y publicación](docs/assets/arquitectura.png)](docs/assets/arquitectura.png)

[Ver en grande](docs/assets/arquitectura.png) · [SVG](docs/assets/arquitectura.svg) ·
[Editar en Excalidraw](docs/assets/arquitectura.excalidraw).

## Instalación con tu asistente

Copiá y pegá este prompt en **Codex, Claude Code u otro asistente con acceso a
tu computadora**. Un chat sin terminal ni acceso a tus archivos puede guiarte,
pero no instalar por sí solo.

> Mirá este repositorio: https://github.com/axellaban/fabrica-de-shorts-ia
> Instalalo en la carpeta que te indique y dejalo funcionando en mi computadora. Leé el README y AGENTS.md, detectá mi sistema operativo y hardware e instalá todo lo necesario, incluido OpenCode local. Resolvé los problemas de dependencias, rutas, versiones y compatibilidad que aparezcan. Guiame para configurar mis propias cuentas, modelo y voz, sin pedirme claves por chat. Hacé una comprobación breve del panel y las herramientas. Preguntame sólo lo que falte. No gastes dinero ni publiques videos sin mi autorización.

[Prompt en texto plano](PROMPT-INSTALAR.txt).

## Qué incluye

- Panel local para crear y seguir videos.
- Director y ayudantes para verificar datos, construir escenas, montar, sonorizar
  y revisar el resultado.
- Adaptadores para Codex, Claude Code, OpenCode y otros CLIs compatibles.
- Cambio automático entre modelos gratuitos configurados cuando una sesión
  falla o se queda sin avances; el trabajo se retoma desde archivos.
- Motor 3D sobre three.js y HyperFrames, subtítulos y mezcla con FFmpeg.
- Kit inicial de sonidos sintetizados localmente. Podés ampliar la biblioteca.
- Guía de revisión humana y publicación con Computer Use en los tres canales.

**Este sistema funciona en local y ya se usa para generar shorts.** Para usarlo en otra computadora, el asistente debe adaptar la instalación al sistema operativo y al hardware, resolver las dependencias y los problemas de compatibilidad, y guiar la configuración de las cuentas propias de cada persona.

## Camino rápido

macOS o Linux. En Windows, usar WSL2 con Ubuntu. Requiere **Python 3.12+,
Node.js 22+ y FFmpeg**. El asistente puede ayudarte a instalarlos.

```bash
git clone https://github.com/axellaban/fabrica-de-shorts-ia.git
```

Desde la carpeta descargada:

```bash
python3 instalar.py
python3 iniciar.py
```

Abrí **http://127.0.0.1:8420**, creá la contraseña y conectá tu proveedor de IA.
El instalador usa `.venv/` y `node_modules/` dentro del proyecto, crea datos
nuevos y conserva la configuración si volvés a ejecutarlo.

**OpenCode también se instala automáticamente y de forma local**, en
`node_modules/`; no hace falta una instalación global. La versión compatible
está fijada en `package-lock.json`. Sus sesiones, caché y configuración viven
en `datos/opencode/`, fuera de Git y separados de otras instalaciones.

En una instalación nueva, el instalador consulta el catálogo de OpenCode, elige
un modelo gratuito activo con herramientas y prepara el cambio automático entre
los gratuitos disponibles. Si la consulta falla, avisa que falta elegir o
comprobar el modelo; no da una generación por probada ni pasa a uno pago.

Para usar el OpenCode de este proyecto desde la terminal:

```bash
python3 opencode.py --version
python3 opencode.py models opencode --verbose
```

```bash
.venv/bin/python diagnostico.py
.venv/bin/python prueba_demo.py
```

La demo comprueba el motor y la exportación sin llamar a un modelo, generar voz
ni alquilar GPU. [Instalación detallada](docs/INSTALACION.md).

## Cuentas, modelos y costos

Cada persona usa **sus propias cuentas**. El repositorio no trae claves,
sesiones, cuentas sociales, proyectos, videos ni historial de uso.

La voz inicial usa Edge TTS, un servicio online sin clave. ElevenLabs y Cartesia
son opcionales. El render es local por defecto; Vast.ai es opcional y pago.
OpenCode local queda incluido. Otros CLIs y proveedores son opcionales y dependen
del acceso que tenga tu cuenta. Los modelos gratuitos
pueden cambiar o dejar de estar disponibles; no se garantiza acceso ilimitado.
Que un modelo aparezca en el catálogo no confirma que tenga cupo para generar.
Ante `Free usage limit reached`, hace falta esperar disponibilidad o conectar
un proveedor propio con acceso **si todos los gratuitos de la cadena rechazan**.
Un rechazo de un modelo hace que el supervisor pruebe el siguiente gratuito;
no significa que todos estén agotados. La instalación y la demo se pueden comprobar
sin consumir créditos de IA.

[Configurar modelos, voz y permisos](docs/CONFIGURACION.md).

## Cómo llega a las redes

```mermaid
flowchart LR
  I[Idea] --> D[Director de IA]
  D --> A[Datos · escenas · voz · sonido]
  A --> V[Video para revisar]
  V --> H[Vos revisás y aprobás]
  H --> C[Asistente con Computer Use]
  C --> Y[YouTube Shorts]
  C --> R[Instagram Reels]
  C --> T[TikTok]
```

La publicación es un procedimiento asistido: el panel no incluye un publicador
automático ni un navegador conectado a tus cuentas. El asistente debe contar con
Computer Use, acceso a la máquina y sesiones iniciadas por vos. Conciliá cada
red antes de subir y verificá la programación después de guardarla.

[Flujo completo de publicación y revisión humana](docs/PUBLICACION.md).

## Privacidad y archivos propios

Los datos locales quedan en `datos/`, las claves opcionales en `app/claves.env`
y los resultados fuera del historial de Git. No compartas esas carpetas.
Antes de subir cambios, ejecutá `python3 scripts/verificar_publicacion.py`.

## Licencia

[MIT](LICENSE). Las dependencias conservan [sus licencias y atribuciones](THIRD_PARTY_NOTICES.md).
