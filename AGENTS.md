# Instrucciones para instalar y usar esta fábrica

## Instalación asistida

1. Leer `README.md`, `docs/INSTALACION.md` y `docs/CONFIGURACION.md`.
2. Preguntar sólo lo que falte: carpeta, sistema operativo, proveedor de IA y
   voz. No pedir secretos por chat.
3. Instalar en una carpeta nueva, sin mezclar otra fábrica ni sobrescribirla.
4. Preparar Python, Node y FFmpeg; ejecutar `instalar.py`. Ejecutar
   `.venv/bin/python diagnostico.py` y resolver los faltantes concretos.
   Adaptar la instalación al sistema operativo y al hardware de esa computadora.
   Resolver dependencias, rutas, versiones y compatibilidad hasta que el panel y
   las herramientas funcionen localmente; no limitarse a enumerar errores.
   OpenCode se instala localmente con las dependencias. Verificarlo mediante
   `.venv/bin/python scripts/probar_opencode.py`; no exigir una instalación global.
5. Abrir el panel en localhost. Guiar el login y la configuración privada de
   claves. Cada usuario aporta sus cuentas.
6. Ejecutar `prueba_demo.py` y mostrar el resultado. Diferenciar demo técnica,
   voz comprobada y producción completa con IA.
7. No afirmar que todo funciona si falta probar una dependencia, cuenta o voz.

## Producción

Leer `app/CLAUDE.md`, el formato, la skill y el motor antes de producir.
El usuario elige tema, idioma, voz y modelo. Conservar `ESTADO.md` para reanudar.
Verificar hechos y distinguir dramatizaciones de casos reales. Los ayudantes
y sus funciones están en `app/.claude/agents/`.

Los archivos propios del usuario van en `datos/`, fuera de Git. No mostrar
claves, exportar sesiones ni buscar secretos en otras carpetas. No configurar
una voz personal, foto, proyecto o referencia privada por defecto.

## Revisión humana y publicación

El guion puede pausarse para revisión. Antes de publicar, mostrar el máster y
confirmar autorización de piezas, canales y horarios. El pedido explícito de
publicar una tanda conserva su autorización durante la operación; no pedir
confirmación por cada clic. Accesos y desafíos que requieren intervención humana
se resuelven con el dueño de la cuenta.

La publicación necesita un asistente con Computer Use y sesiones propias del
usuario. Seguir `docs/PUBLICACION.md`: conciliar para no duplicar, comprobar
cuenta y zona horaria y registrar cada pieza × plataforma.
Preparado, cargado, programado y publicado son estados distintos.

## Permisos y costos

Render local por defecto. No alquilar GPU, contratar servicios ni lanzar
generaciones pagas sin acordar alcance y costo. Los CLIs conservan sus permisos
por defecto. Para autonomía ampliada, explicar el acceso y configurar sólo lo
aceptado por el usuario. No cambiar de un servicio gratis a uno pago por un error.

## Antes de compartir cambios

Ejecutar `scripts/verificar_publicacion.py`. No agregar `datos/`, videos,
claves, sesiones, logs ni configuración local al repositorio.
