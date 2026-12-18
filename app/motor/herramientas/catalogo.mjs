#!/usr/bin/env node
// Regenera en API.md el catálogo del kit y las listas de nombres (entre <!-- CATALOGO:INICIO --> y <!-- CATALOGO:FIN -->).
//   node herramientas/catalogo.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { KIT, FICHAS } = await import('../kit/index.js');
const P = await import('../src/personaje.js');
const { EFECTOS } = await import('../src/efectos.js');
const { TEXTURAS } = await import('../src/pintura.js');
const { FONDOS } = await import('../src/cielo.js');
const { NOMBRES_LUZ } = await import('../src/luces.js');
const { PLANOS } = await import('../src/camara.js');

const MUNDOS = [['medieval', 'Antiguo y medieval'], ['actual', 'Actual y tecnológico'], ['dinero', 'Dinero y finanzas'], ['naturaleza', 'Naturaleza'], ['comun', 'Común']];
const corto = (v) => { const s = JSON.stringify(v); return s.length > 60 ? s.slice(0, 57) + '…' : s; };
let md = '';
md += `### Listas de nombres\n\n`;
md += `- **Luces** (${NOMBRES_LUZ.length}): ${NOMBRES_LUZ.join(', ')}\n`;
md += `- **Planos de cámara**: ${Object.entries(PLANOS).map(([k, v]) => `${k} (${v.alto} m)`).join(', ')}\n`;
md += `- **Expresiones** (${P.EXPRESIONES.length}): ${P.EXPRESIONES.join(', ')}\n`;
md += `- **Poses** (${P.POSES.length}): ${P.POSES.join(', ')}\n`;
md += `- **Sombreros** (${P.SOMBREROS.length}): ${P.SOMBREROS.join(', ')}\n`;
md += `- **Pelos** (${P.PELOS.length}): ${P.PELOS.join(', ')}\n`;
md += `- **Patrones de ropa** (${P.PATRONES.length}): ${P.PATRONES.join(', ')}\n`;
md += `- **Objetos en la mano** (${P.OBJETOS.length}): ${P.OBJETOS.join(', ')}\n`;
md += `- **Efectos** (${EFECTOS.length}): ${EFECTOS.join(', ')}\n`;
md += `- **Texturas** \`tex.*\` (${TEXTURAS.length}): ${TEXTURAS.join(', ')}\n`;
md += `- **Fondos** (${FONDOS.length}): ${FONDOS.join(', ')}\n\n`;
md += `### Catálogo del kit (${Object.keys(KIT).length} piezas)\n\n`;
md += 'Cada línea: **nombre** — qué es y cómo va colocada · `opciones con su valor por defecto`. Además, todas aceptan `en`, `gira`, `escala`, `id` y las repeticiones.\n\n';
for (const [m, titulo] of MUNDOS) {
  const nombres = Object.keys(KIT).filter((k) => FICHAS[k].mundo === m).sort();
  md += `#### ${titulo} (${nombres.length})\n\n`;
  for (const n of nombres) {
    const f = FICHAS[n];
    const ops = Object.entries(f.op).map(([k, v]) => `${k}: ${corto(v)}`).join(', ');
    md += `- **${n}** — ${f.desc}${ops ? ` · \`${ops}\`` : ''}\n`;
  }
  md += '\n';
}
const otros = Object.keys(KIT).filter((k) => !MUNDOS.some(([m]) => m === FICHAS[k].mundo));
if (otros.length) md += `#### Otras (${otros.length})\n\n` + otros.map((n) => `- **${n}** — ${FICHAS[n].desc}`).join('\n') + '\n\n';

const ruta = join(RAIZ, 'API.md');
let api = readFileSync(ruta, 'utf8');
const a = '<!-- CATALOGO:INICIO -->', b = '<!-- CATALOGO:FIN -->';
if (!api.includes(a) || !api.includes(b)) throw new Error('API.md no tiene las marcas del catálogo');
api = api.slice(0, api.indexOf(a) + a.length) + '\n' + md + api.slice(api.indexOf(b));
writeFileSync(ruta, api);
console.log(`catálogo regenerado: ${Object.keys(KIT).length} piezas`);
