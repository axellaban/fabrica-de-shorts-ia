# Versiones

| Qué | Versión | De dónde | Dónde está |
|---|---|---|---|
| three.js | **0.181.2** (r181) | paquete `three` de npm (`build/three.module.min.js` + `build/three.core.min.js`) | `vendor/` |
| HyperFrames | **0.8.61** (fijada) | `npx hyperframes@0.8.61` | `plantilla/version-hyperframes.txt`, `herramientas/corto.mjs` |
| Tipografía | **Nunito Black (900)**, subconjuntos latin y latin-ext (y, desde el 20-11-2026, cirílico y vietnamita); **Noto Sans Black** para griego, árabe, hebreo, las escrituras de la India y georgiano, todo como familia `Nunito` | `@fontsource/nunito` 5.3.0 y `@fontsource/noto-sans*` de npm (SIL OFL 1.1; versiones en `fuentes/fuentes.css`) | `fuentes/` + `fuentes/fuentes.css` |

- **HyperFrames**: `npx hyperframes` sin versión resuelve aquí la **0.9.70** (19-11-2026). Se fija la **0.8.61**, la misma
  que usa la fábrica de Reels para renderizar en Linux. La demo pasa `check` con las dos (0.8.61 y 0.9.70); el render y las
  fotos están probados con la 0.8.61. Requisitos de la 0.8.61 que el motor cumple: `data-no-timeline` en la raíz (no hay
  línea de tiempo de GSAP), `data-duration` en la raíz (el adaptador de three no infiere la duración), promesa de montaje
  en `window.__hf.buildReady.corto`, pintado en `hf-seek`.
- **three**: los tres ficheros de `vendor/` no se tocan. `src/tres.js` es el único sitio que los importa. `materiales.js`
  sustituye trozos de los shaders de three por nombre (`lights_lambert_pars_fragment`, `shadowmap_vertex`...) y lanza un
  error claro si una versión nueva los cambia: al subir de versión, mirar ahí.
- **Tipografía**: cubre tildes, eñes, ü y los signos de apertura (¿ ¡). Se usa en subtítulos, carteles, pantallas y letras
  de la ropa. Si no carga, el motor avisa por consola y cae a la sans del sistema.
- Probado en: Windows 11, Node 24.18.1, ffmpeg 8.1.2, Chrome de HyperFrames con RTX 3060 Ti (ANGLE/D3D11) y con
  SwiftShader (`--no-browser-gpu`). Nada del motor depende de Windows ni de rutas absolutas.
