#!/usr/bin/env node
// Banco de pruebas de un plató: lo fotografía desde tres cámaras, con dos figurantes para la escala, sin tocar historia.js.
//
//   node banco.mjs platos/<nombre>.js                 fotos en fotos-banco/<nombre>/ (0.5 s, 1.5 s y 2.5 s = cámaras 1, 2 y 3)
//   node banco.mjs platos/<nombre>.js --luz noche     el mismo plató con otra luz
//   node banco.mjs platos/<nombre>.js --at 0.5,1.5,2.5,3.5   si el plató trae más cámaras en `banco.camaras`
//   node banco.mjs platos/<nombre>.js --sin-gpu       en un Chrome sin tarjeta (SwiftShader)
//
// Se lanza desde la carpeta del proyecto (la que tiene index.html y motor/). Monta un proyecto temporal fuera de ella
// (HyperFrames solo fotografía carpetas con su index.html), así que varios platós pueden probarse a la vez.
// El plató puede declarar `banco: { centro: [x,y,z], amplitud: 11, figurantes: [[x,y,z],[x,y,z]], camaras: [...] }`.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const rel = args.find((a) => !a.startsWith('--'));
if (!rel) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 11).join('\n')); process.exit(1); }
const op = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const nombre = basename(rel).replace(/\.m?js$/, '');
if (!existsSync(join(aqui, rel))) { console.error(`no existe ${rel}`); process.exit(1); }
const version = existsSync(join(aqui, 'version-hyperframes.txt')) ? readFileSync(join(aqui, 'version-hyperframes.txt'), 'utf8').trim() : '0.8.61';

let h = 0; for (const c of aqui) h = (h * 31 + c.charCodeAt(0)) >>> 0;
const tmp = join(tmpdir(), `banco-plato-${h.toString(36)}-${nombre}`);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const FUERA = new Set(['snapshots', 'renders', 'fotos', 'fotos-banco', 'node_modules', 'index.html', 'audio', 'voz', 'musica']);
for (const f of readdirSync(aqui)) {
  if (FUERA.has(f) || f.startsWith('.')) continue;
  cpSync(join(aqui, f), join(tmp, f), { recursive: true, filter: (src) => !/\.(mp4|mov|webm|wav|mp3|m4a|aac)$/i.test(src) });
}
const luz = op('luz', null);
const tiempos = op('at', '0.5,1.5,2.5');
const dur = Math.max(3, Math.ceil(Math.max(...tiempos.split(',').map(Number)) + 0.5));
writeFileSync(join(tmp, 'index.html'), `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <title>Banco de ${nombre}</title>
    <link rel="stylesheet" href="./motor/fuentes/fuentes.css" />
    <style>html, body { margin: 0; background: #000; } #root { position: relative; width: 100%; height: 100%; overflow: hidden; background: #000; }</style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${dur}" data-fps="30" data-no-timeline></div>
    <script type="module">
      import { crearBanco } from './motor/src/motor.js';
      import plato from './${rel.split(String.fromCharCode(92)).join('/').replace(/^[.][/]/, '')}';
      crearBanco(${luz ? `{ ...plato, luz: ${JSON.stringify(luz)} }` : 'plato'}, { duracion: ${dur} });
    </script>
  </body>
</html>
`);
const salida = resolve(aqui, op('salida', join('fotos-banco', nombre + (luz ? '-' + luz : ''))));
rmSync(salida, { recursive: true, force: true });
const orden = ['--yes', `hyperframes@${version}`, 'snapshot', '.', '--at', tiempos, '--no-end', '--timeout', '90000', '-o', `"${salida}"`];
if (args.includes('--sin-gpu')) orden.push('--no-browser-gpu');
// En la fábrica las fotos las saca su herramienta (herramientas/fotos.py): en una máquina sin tarjeta las pinta en la
// máquina de guardia del vídeo o, si no la hay, hace cola para no pelearse por el procesador con los otros platós.
// Fuera de la fábrica (o con --directo), HyperFrames a secas, como siempre.
const fotosPy = process.env.FABRICA_RAIZ ? join(process.env.FABRICA_RAIZ, 'herramientas', 'fotos.py') : '';
const r = fotosPy && existsSync(fotosPy) && !args.includes('--directo')
  ? spawnSync('python', [fotosPy, tmp, '--banco', '--at', tiempos, '--salida', salida, '--video', basename(dirname(aqui)),
    ...(args.includes('--sin-gpu') ? ['--sin-tarjeta'] : [])], { stdio: 'inherit' })
  : spawnSync('npx', orden, { cwd: tmp, stdio: 'inherit', shell: true });
rmSync(tmp, { recursive: true, force: true });
if (r.status === 0) console.log(`\nFotos del plató «${nombre}» en ${salida}`);
process.exitCode = r.status ?? 1;
