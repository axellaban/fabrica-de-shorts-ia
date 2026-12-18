# Instalar en tu computadora

El asistente debe tener acceso a la terminal y a tus archivos. Un chat que no
puede controlar tu computadora sólo puede darte instrucciones.

## Requisitos

- Python 3.12 o posterior, con `venv` y `pip`.
- Node.js 22 o posterior y npm.
- FFmpeg y ffprobe.
- Internet para descargar dependencias y usar la voz online o modelos remotos.

En macOS con Homebrew: `brew install python node ffmpeg`.
En Ubuntu: instalar Python/venv/pip y FFmpeg con el gestor del sistema e instalar
Node 22 o posterior desde [Node.js](https://nodejs.org/en/download).
Windows: usar WSL2 con Ubuntu. No se certifica instalación nativa de Windows.

## Instalación

Cloná el repositorio en una carpeta nueva y ejecutá allí `python3 instalar.py`.
El instalador crea `.venv/`, instala `requirements.txt`, ejecuta `npm ci` cuando
hay lockfile, genera el kit inicial de sonido y comprueba dependencias.
`npm ci` instala tanto HyperFrames como **OpenCode 1.19.6 dentro del proyecto**.
El instalador ejecuta su binario local para comprobar la versión y consulta el
catálogo público de modelos. No copia sesiones globales ni inicia un login.
Si ya usás un Chrome compatible, se reutiliza; en otro caso prepara Chromium
con HyperFrames. `--sin-navegador` omite esa descarga.

Ejecutá `python3 iniciar.py` y abrí http://127.0.0.1:8420.
Si el puerto está ocupado: `python3 iniciar.py --puerto 8421`.
Creá una contraseña local. No publiques ese puerto en Internet.

## Pruebas

```bash
.venv/bin/python diagnostico.py
.venv/bin/python scripts/probar_opencode.py
.venv/bin/python prueba_demo.py
```

La demo usa la plantilla, toma una imagen y exporta cuatro segundos verticales
en `datos/demo-motor/demo.mp4`. No es un short terminado y no prueba una cuenta
de IA, la locución ni el login de redes. Mostrá el resultado y luego probá la
voz elegida y un primer encargo con las cuentas del usuario.
La comprobación de OpenCode verifica instalación, argumentos compatibles,
detección por la fábrica y separación de sus datos. No genera contenido ni
consume créditos. Para una respuesta real de prueba, usar sólo un modelo cuyo
catálogo informe costo cero y dejar claro el alcance de esa verificación.

No ejecutar generaciones pagas, instalar extensiones ni contratar servicios
por el solo hecho de que un diagnóstico diga que son opcionales.

## Si algo falla

- Node antiguo: instalar 22+; el instalador detecta también Homebrew en macOS.
- Falta FFmpeg/ffprobe: instalar ambos antes de repetir.
- Modelo inexistente: consultar el catálogo del CLI y elegir uno accesible para
  esa cuenta; no cambiar a un proveedor pago por iniciativa propia.
- Voz online caída o limitada: conservar el guion y elegir otra opción con el
  usuario. No hay garantía de disponibilidad de servicios gratuitos.
- Faltan sonidos: repetir la generación del kit sólo si la carpeta está vacía,
  o incorporar una biblioteca propia con `app/herramientas/biblioteca.py`.
- Fallo de render: revisar el log de HyperFrames y comprobar que su navegador
  puede usar WebGL. No desactivar protecciones globales del navegador.

Las dependencias se consultan en sus fuentes oficiales:
[HyperFrames](https://github.com/heygen-com/hyperframes),
[Edge TTS](https://github.com/rany2/edge-tts),
[Claude Code](https://code.claude.com/docs/en/setup) y
[OpenCode](https://opencode.ai/docs/).
