#!/usr/bin/env node
// Herramienta del motor: copia el motor dentro de un proyecto de HyperFrames y lanza las órdenes con la versión fijada.
//
//   node herramientas/corto.mjs nuevo <carpeta>            crea un proyecto nuevo (index.html, historia.js, palabras.json)
//   node herramientas/corto.mjs sincronizar <carpeta>      copia src/ kit/ vendor/ fuentes/ a <carpeta>/motor/
//   node herramientas/corto.mjs foto <carpeta> [opciones]  sincroniza y hace `hyperframes snapshot` (p. ej. --at 1,4.5 --no-end)
//   node herramientas/corto.mjs check <carpeta> [opciones] sincroniza y hace `hyperframes check`
//   node herramientas/corto.mjs lint <carpeta>
//   node herramientas/corto.mjs render <carpeta> [opciones] sincroniza y hace `hyperframes render`
//
// Por qué se copia: el servidor de HyperFrames solo sirve la carpeta del proyecto (un `../src/x.js` da 404), así que
// cada proyecto lleva su copia del motor en `<proyecto>/motor/`. La copia NO se edita: se regenera con `sincronizar`.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HYPERFRAMES = '0.8.61'; // versión fijada (ver VERSIONES.md)
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PARTES = ['src', 'kit', 'vendor', 'fuentes'];

function sincronizar(dir) {
  const destino = join(dir, 'motor');
  if (resolve(destino) === RAIZ) throw new Error('el proyecto no puede ser la propia carpeta del motor');
  mkdirSync(destino, { recursive: true });
  for (const p of PARTES) {
    const d = join(destino, p);
    rmSync(d, { recursive: true, force: true });
    cpSync(join(RAIZ, p), d, { recursive: true });
  }
  writeFileSync(join(destino, 'LEEME.txt'),
    'COPIA del motor de la fábrica de shorts. No se edita aquí: se regenera con\n' +
    '  node <motor>/herramientas/corto.mjs sincronizar <este proyecto>\n');
}

function hf(orden, dir, resto) {
  const args = [`hyperframes@${HYPERFRAMES}`, orden, ...resto];
  const r = spawnSync('npx', ['--yes', ...args], { cwd: dir, stdio: 'inherit', shell: true });
  process.exitCode = r.status ?? 1;
}

function nuevo(dir) {
  if (existsSync(dir) && readdirSync(dir).length) throw new Error(`${dir} ya existe y no está vacía`);
  mkdirSync(dir, { recursive: true });
  const plantilla = join(RAIZ, 'plantilla');
  for (const f of readdirSync(plantilla)) cpSync(join(plantilla, f), join(dir, f), { recursive: true });
  sincronizar(dir);
  console.log(`Proyecto creado en ${dir}. Edita historia.js y palabras.json; luego:\n  node ${relative(process.cwd(), join(RAIZ, 'herramientas', 'corto.mjs'))} foto ${dir} --at 1,5 --no-end`);
}

const [orden, carpeta, ...resto] = process.argv.slice(2);
if (!orden || !carpeta) {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n'));
  process.exit(1);
}
const dir = resolve(carpeta);
if (orden === 'nuevo') nuevo(dir);
else {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`no existe la carpeta ${dir}`);
  sincronizar(dir);
  if (orden === 'sincronizar') console.log(`motor copiado en ${join(dir, 'motor')}`);
  else if (orden === 'foto') hf('snapshot', dir, resto);
  else if (['check', 'lint', 'render', 'preview'].includes(orden)) hf(orden, dir, resto);
  else throw new Error(`orden desconocida: ${orden}`);
}
