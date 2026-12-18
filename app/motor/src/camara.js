// Cámara cinematográfica 3D: encuadres automáticos, trayectorias spline (`ruta` con CatmullRomCurve3),
// órbitas esféricas continuas (`orbita`, `alza`, `arco`), grúa vertical (`grua`), crash-zooms y whip-pans
// (`mov: 'latigo' | 'golpe' | 'elastico'`), Dolly Zoom (`vertigo`), cámara viva orgánica (`mano`),
// roll dinámico en giros rápidos y cálculo determinista de velocidad (velPan/velZoom) para motion/zoom blur.
// Todo es función pura del tiempo (100 % determinista para HyperFrames).
import * as THREE from './tres.js';
import { curva, limita, mezcla, rad, ruido1 } from './util.js';

/** Encuadres por nombre: alto visible (m) a la distancia del sujeto y a qué altura del sujeto se apunta (0 pies, 1 coronilla). */
export const PLANOS = {
  detalle: { alto: 0.7, apunta: 0.82 },
  primer: { alto: 1.3, apunta: 0.74 },
  medio: { alto: 2.1, apunta: 0.64 },
  americano: { alto: 2.9, apunta: 0.52 },
  entero: { alto: 3.8, apunta: 0.42 },
  conjunto: { alto: 5.6, apunta: 0.3 },
  general: { alto: 9, apunta: 0.24 },
  gran_general: { alto: 18, apunta: 0.18 },
};

/** Focal en mm (formato vertical, lado largo de 36 mm) a campo de visión vertical en grados. */
export const focalAGrados = (mm) => (2 * Math.atan(18 / mm) * 180) / Math.PI;

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/**
 * Convierte una clave de cámara en una pose { pos, mira, fov, balanceo }.
 * `sujeto(nombre, t)` devuelve { pos:[x,y,z], altura } de un actor, una pieza o una marca en el instante t.
 */
function poseDe(clave, t, sujeto, aspecto, dt = 0) {
  let fov = clave.fov ?? focalAGrados(clave.focal ?? 35);
  // Trayectoria 3D curva con THREE.CatmullRomCurve3 (`ruta: [[x,y,z], ...]`)
  if (Array.isArray(clave.ruta) && clave.ruta.length >= 2) {
    if (!clave._curva) {
      clave._curva = new THREE.CatmullRomCurve3(clave.ruta.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5);
    }
    const durR = Math.max(0.1, clave.durRuta ?? clave.dur ?? 2.8);
    const k = curva(clave.movRuta || clave.mov || 'suave', limita(Math.max(0, dt) / durR));
    const pt = clave._curva.getPoint(k);
    let mira;
    if (Array.isArray(clave.miraRuta) && clave.miraRuta.length >= 2) {
      if (!clave._curvaMira) {
        clave._curvaMira = new THREE.CatmullRomCurve3(clave.miraRuta.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5);
      }
      const mp = clave._curvaMira.getPoint(k);
      mira = [mp.x, mp.y, mp.z];
    } else if (typeof clave.mira === 'string') {
      const s = sujeto(clave.mira, t);
      mira = [s.pos[0], s.pos[1] + s.altura * (clave.apunta ?? 0.72), s.pos[2]];
    } else if (Array.isArray(clave.mira)) {
      mira = clave.mira.slice();
    } else if (typeof clave.a === 'string') {
      const s = sujeto(clave.a, t);
      mira = [s.pos[0], s.pos[1] + s.altura * (clave.apunta ?? 0.68), s.pos[2]];
    } else {
      mira = Array.isArray(clave.a) ? clave.a.slice() : [0, 1.1, 0];
    }
    if (clave.vertigo && dt > 0) fov = limita(fov * Math.exp(clave.vertigo * dt), 16, 88);
    const pos = [pt.x, Math.max(0.14, pt.y + (clave.grua || 0) * Math.max(0, dt)), pt.z];
    return { pos, mira, fov, balanceo: clave.balanceo || 0, altoVis: clave.alto ?? 3.6 };
  }
  if (clave.pos && clave.mira) {
    const mira = typeof clave.mira === 'string'
      ? (() => { const s = sujeto(clave.mira, t); return [s.pos[0], s.pos[1] + s.altura * 0.75, s.pos[2]]; })()
      : clave.mira;
    const pos = clave.pos.slice();
    // Órbita opcional también sobre pos/mira manuales
    if ((clave.orbita || clave.alza) && dt > 0) {
      const rx = pos[0] - mira[0], ry = pos[1] - mira[1], rz = pos[2] - mira[2];
      const dist = Math.hypot(rx, ry, rz) || 1;
      const az = Math.atan2(rx, rz) + rad((clave.orbita || 0) * dt);
      const el = limita(Math.asin(limita(ry / dist, -0.99, 0.99)) + rad((clave.alza || 0) * dt), rad(-75), rad(82));
      pos[0] = mira[0] + dist * Math.sin(az) * Math.cos(el);
      pos[1] = Math.max(0.14, mira[1] + dist * Math.sin(el));
      pos[2] = mira[2] + dist * Math.cos(az) * Math.cos(el);
    }
    if (clave.grua && dt > 0) pos[1] = Math.max(0.14, pos[1] + clave.grua * dt);
    const distM = Math.hypot(pos[0] - mira[0], pos[1] - mira[1], pos[2] - mira[2]);
    return { pos, mira: mira.slice(), fov, balanceo: clave.balanceo || 0, altoVis: 2 * distM * Math.tan(rad(fov) / 2) };
  }
  // encuadre automático
  const nombres = Array.isArray(clave.a) && typeof clave.a[0] === 'string' ? clave.a : [clave.a];
  const suj = nombres.map((n) => (Array.isArray(n) ? { pos: n, altura: 0 } : sujeto(n, t)));
  const pl = PLANOS[clave.plano || 'medio'];
  if (!pl) throw new Error(`plano de cámara desconocido: «${clave.plano}». Los que hay: ${Object.keys(PLANOS).join(', ')}`);
  let cx = 0, cy = 0, cz = 0, altura = 0;
  for (const s of suj) { cx += s.pos[0]; cy += s.pos[1]; cz += s.pos[2]; altura = Math.max(altura, s.altura); }
  cx /= suj.length; cy /= suj.length; cz /= suj.length;
  let alto = clave.alto ?? pl.alto * (altura ? altura / 1.7 : 1);
  if (suj.length === 1 && suj[0].ancho && clave.alto === undefined) alto = Math.max(alto, (suj[0].ancho * 1.15) / aspecto);
  if (suj.length > 1) {
    let ancho = 0; for (const s of suj) ancho = Math.max(ancho, Math.hypot(s.pos[0] - cx, s.pos[2] - cz) * 2);
    alto = Math.max(alto, (ancho + 1.1) / aspecto);
  }
  // Efecto Dolly Zoom / Vértigo: cambia FOV a lo largo del plano manteniendo al sujeto del mismo tamaño aparente
  if (clave.vertigo && dt > 0) {
    fov = limita(fov * Math.exp(clave.vertigo * dt), 16, 88);
  }
  const apunta = clave.apunta ?? pl.apunta;
  const d = (alto / 2) / Math.tan(rad(fov) / 2);
  // Micro-órbita 3D automática si el plano no la apagó con `fija: true` o `empuje: 0` (revela paralaje real en cada plano)
  const orbitaEf = clave.orbita !== undefined ? clave.orbita : (clave.fija || clave.empuje === 0 ? 0 : 2.8 * (clave._dirAuto || 1));
  const ladoDeg = (clave.lado || 0) + orbitaEf * Math.max(0, dt);
  const alzDeg = limita((clave.altura ?? 4) + (clave.alza || 0) * Math.max(0, dt), -60, 82);
  const lado = rad(ladoDeg), alz = rad(alzDeg);
  const desp = clave.desplaza || [0, 0];
  const mira = [cx, cy + (altura || 1.7) * apunta, cz];
  if (suj.length === 1 && suj[0].rotZ) {
    const h = (altura || 1.7) * apunta, rz = suj[0].rotZ;
    mira[0] = cx - Math.sin(rz) * h * Math.cos(lado); mira[2] = cz + Math.sin(rz) * h * Math.sin(lado); mira[1] = cy + Math.max(0.25, Math.cos(rz) * h);
  }
  const dir = [Math.sin(lado) * Math.cos(alz), Math.sin(alz), Math.cos(lado) * Math.cos(alz)];
  const dx = -desp[0] * alto * aspecto, dy = -desp[1] * alto;
  const derecha = [Math.cos(lado), 0, -Math.sin(lado)];
  mira[0] += derecha[0] * dx; mira[2] += derecha[2] * dx; mira[1] += dy;
  const pos = [mira[0] + dir[0] * d, mira[1] + dir[1] * d + (clave.grua || 0) * Math.max(0, dt), mira[2] + dir[2] * d];
  if (pos[1] < 0.14) pos[1] = 0.14;
  return { pos, mira, fov, balanceo: clave.balanceo || 0, altoVis: alto };
}

function empuja(p, clave, dt) {
  if (clave.ruta || clave.fija) return p;
  const e = clave.empuje ?? 0.06;
  if (!e || dt <= 0) return p;
  const k = Math.exp(-e * dt);
  return { ...p, pos: [p.mira[0] + (p.pos[0] - p.mira[0]) * k, p.mira[1] + (p.pos[1] - p.mira[1]) * k, p.mira[2] + (p.pos[2] - p.mira[2]) * k] };
}

/** Mezcla dos poses en coordenadas esféricas alrededor de `mira` (órbita real sin atravesar al sujeto). */
function mezclaEsferica(q, p, e) {
  const mira = [mezcla(q.mira[0], p.mira[0], e), mezcla(q.mira[1], p.mira[1], e), mezcla(q.mira[2], p.mira[2], e)];
  const rq = [q.pos[0] - q.mira[0], q.pos[1] - q.mira[1], q.pos[2] - q.mira[2]];
  const rp = [p.pos[0] - p.mira[0], p.pos[1] - p.mira[1], p.pos[2] - p.mira[2]];
  const dq = Math.hypot(rq[0], rq[1], rq[2]) || 0.01;
  const dp = Math.hypot(rp[0], rp[1], rp[2]) || 0.01;
  const azQ = Math.atan2(rq[0], rq[2]);
  const azP = Math.atan2(rp[0], rp[2]);
  let dAz = azP - azQ;
  while (dAz > Math.PI) dAz -= Math.PI * 2;
  while (dAz < -Math.PI) dAz += Math.PI * 2;
  const elQ = Math.asin(limita(rq[1] / dq, -0.99, 0.99));
  const elP = Math.asin(limita(rp[1] / dp, -0.99, 0.99));
  const az = azQ + dAz * e;
  const el = mezcla(elQ, elP, e);
  const d = Math.max(0.25, mezcla(dq, dp, e));
  const pos = [mira[0] + d * Math.sin(az) * Math.cos(el), Math.max(0.12, mira[1] + d * Math.sin(el)), mira[2] + d * Math.cos(az) * Math.cos(el)];
  return { pos, mira, fov: mezcla(q.fov, p.fov, e), balanceo: mezcla(q.balanceo, p.balanceo, e), dAz };
}

/** Flotación orgánica de cámara en mano (determinista, pura función del tiempo). Activa suave (0.34) por defecto salvo `mano: false` o `fija: true`. */
function aplicaMano(p, clave, t) {
  const defMano = clave.fija || clave.empuje === 0 ? 0 : 0.34;
  const m = clave.mano === false ? 0 : (clave.mano === true ? 1 : Number(clave.mano ?? defMano));
  if (!m) return p;
  const d = Math.hypot(p.pos[0] - p.mira[0], p.pos[1] - p.mira[1], p.pos[2] - p.mira[2]);
  const amp = 0.012 * m * Math.min(2.5, Math.max(0.5, d / 4));
  const ox = (Math.sin(t * 1.73) * 0.65 + Math.sin(t * 3.17 + 1.1) * 0.35) * amp;
  const oy = (Math.cos(t * 1.41 + 0.5) * 0.65 + Math.sin(t * 2.63 + 2.4) * 0.35) * amp;
  const ob = (Math.sin(t * 1.19 + 0.8) * 0.7 + Math.cos(t * 2.31) * 0.3) * 0.65 * m;
  return { ...p, pos: [p.pos[0] + ox, Math.max(0.14, p.pos[1] + oy), p.pos[2]], balanceo: (p.balanceo || 0) + ob };
}

/**
 * Prepara la cámara de un plano. `claves`: una clave o una lista; cada una con `t` (cuándo EMPIEZA a moverse hacia
 * ella; la primera es la pose inicial), `dur` (lo que tarda en llegar; 0,3 s) y
 * `mov` ('rafaga' | 'latigo' | 'golpe' | 'elastico' | 'suave' | 'lineal' | 'corte').
 */
export function prepararCamara(claves, T, t0, planoIdx = 0) {
  const lista = (Array.isArray(claves) ? claves : [claves || { a: [0, 1, 0], plano: 'general' }]).map((c, i) => ({
    ...c, t: i === 0 ? t0 : T(c.t ?? t0), _dirAuto: (planoIdx + i) % 2 === 0 ? 1 : -1,
  }));
  lista.sort((a, b) => a.t - b.t);
  return lista;
}

function evaluarBase(claves, t, sujeto, aspecto) {
  let i = 0;
  while (i + 1 < claves.length && claves[i + 1].t <= t) i++;
  const c = claves[i];
  const tRef = c.sigue ? t : c.t;
  const dtC = Math.max(0, t - c.t);
  let p = empuja(poseDe(c, tRef, sujeto, aspecto, dtC), c, dtC);
  p.i = i; p.e = 1;
  if (i > 0) {
    const dur = c.mov === 'corte' ? 0 : c.dur ?? 0.3;
    const k = dur > 0 ? limita((t - c.t) / dur) : 1;
    if (k < 1) {
      const a = claves[i - 1];
      const dtA = Math.max(0, c.t - a.t);
      const q = empuja(poseDe(a, a.sigue ? c.t : a.t, sujeto, aspecto, dtA), a, dtA);
      const e = curva(c.mov || 'rafaga', k);
      const usarArco = c.arco !== false && (c.arco === true || Math.abs((c.lado || 0) - (a.lado || 0)) >= 22);
      let mez;
      if (usarArco) {
        mez = mezclaEsferica(q, p, e);
      } else {
        mez = {
          pos: [mezcla(q.pos[0], p.pos[0], e), mezcla(q.pos[1], p.pos[1], e), mezcla(q.pos[2], p.pos[2], e)],
          mira: [mezcla(q.mira[0], p.mira[0], e), mezcla(q.mira[1], p.mira[1], e), mezcla(q.mira[2], p.mira[2], e)],
          fov: mezcla(q.fov, p.fov, e), balanceo: mezcla(q.balanceo, p.balanceo, e), dAz: 0,
        };
      }
      // Banking roll dinámico automático durante giros rápidos (se apaga con `rollAuto: false`)
      let rollDin = 0;
      if (c.rollAuto !== false && Math.abs(mez.dAz) > 0.25 && dur <= 0.65) {
        const pico = Math.sin(k * Math.PI);
        rollDin = limita(mez.dAz * 4.5, -6, 6) * pico;
      }
      p = { pos: mez.pos, mira: mez.mira, fov: mez.fov, balanceo: mez.balanceo + rollDin, altoVis: mezcla(q.altoVis ?? 4, p.altoVis ?? 4, e), i, e };
    }
  }
  return aplicaMano(p, c, t);
}

/** Evalúa la cámara en t. Devuelve { pos, mira, fov, balanceo, i, e, velPan: [vx, vy], velZoom }. */
export function evaluarCamara(claves, t, sujeto, aspecto) {
  const p = evaluarBase(claves, t, sujeto, aspecto);
  // Velocidad instantánea determinista para motion blur / zoom blur (solo durante transiciones o movimientos rápidos)
  const c = claves[p.i];
  let vx = 0, vy = 0, vz = 0;
  if (c && c.blur !== false && (p.e < 1 || Math.abs(c.orbita || 0) >= 22 || Math.abs(c.vertigo || 0) >= 0.2 || Array.isArray(c.ruta))) {
    const h = 1 / 60;
    const p0 = evaluarBase(claves, Math.max(claves[0].t, t - h), sujeto, aspecto);
    const p1 = evaluarBase(claves, t + h, sujeto, aspecto);
    const dt = Math.max(1e-4, (t + h) - Math.max(claves[0].t, t - h));
    const dir = [p.mira[0] - p.pos[0], p.mira[1] - p.pos[1], p.mira[2] - p.pos[2]];
    const dist = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const fwd = [dir[0] / dist, dir[1] / dist, dir[2] / dist];
    const rightLen = Math.hypot(fwd[2], -fwd[0]) || 1;
    const right = [fwd[2] / rightLen, 0, -fwd[0] / rightLen];
    const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
    const dp = [(p1.pos[0] - p0.pos[0]) / dt, (p1.pos[1] - p0.pos[1]) / dt, (p1.pos[2] - p0.pos[2]) / dt];
    const dm = [(p1.mira[0] - p0.mira[0]) / dt, (p1.mira[1] - p0.mira[1]) / dt, (p1.mira[2] - p0.mira[2]) / dt];
    const rel = [dm[0] - dp[0], dm[1] - dp[1], dm[2] - dp[2]];
    const angX = (rel[0] * right[0] + rel[1] * right[1] + rel[2] * right[2]) / dist;
    const angY = (rel[0] * up[0] + rel[1] * up[1] + rel[2] * up[2]) / dist;
    const d0 = Math.hypot(p0.pos[0] - p0.mira[0], p0.pos[1] - p0.mira[1], p0.pos[2] - p0.mira[2]) || 1;
    const d1 = Math.hypot(p1.pos[0] - p1.mira[0], p1.pos[1] - p1.mira[1], p1.pos[2] - p1.mira[2]) || 1;
    const zoomRate = Math.abs((d1 - d0) / (dist * dt)) + Math.abs((p1.fov - p0.fov) / (p.fov * dt));
    const panMag = Math.hypot(angX, angY);
    if (panMag > 0.40) {
      const kPan = limita((panMag - 0.40) * 0.019, 0, 0.055);
      vx = (angX / panMag) * kPan;
      vy = (angY / panMag) * kPan;
    }
    if (zoomRate > 0.55) {
      vz = limita((zoomRate - 0.55) * 0.017, 0, 0.055);
    }
  }
  p.velPan = [vx, vy];
  p.velZoom = vz;
  return p;
}

/** Aplica una pose a una PerspectiveCamera, con las sacudidas activas: [{ t, fuerza }]. */
export function aplicarCamara(camara, p, t, sacudidas, fps) {
  let sx = 0, sy = 0, sr = 0;
  for (const s of sacudidas || []) {
    const f = Math.floor((t - s.t) * fps + 1e-6);
    if (f < 0 || f >= 8) continue;
    const amp = (s.fuerza ?? 1) * (1 - f / 8), signo = f % 2 ? -1 : 1;
    sx += signo * amp * 0.05 * (0.6 + ruido1(f, 3)); sy += -signo * amp * 0.07 * (0.6 + ruido1(f, 9)); sr += signo * amp * 0.5;
  }
  camara.fov = p.fov; camara.updateProjectionMatrix();
  camara.position.set(p.pos[0], p.pos[1], p.pos[2]);
  camara.up.set(0, 1, 0);
  camara.lookAt(_a.set(p.mira[0], p.mira[1], p.mira[2]));
  if (sx || sy) { camara.translateX(sx * (camara.position.distanceTo(_a) / 4)); camara.translateY(sy * (camara.position.distanceTo(_a) / 4)); }
  const bal = rad((p.balanceo || 0) + sr);
  if (bal) camara.rotateZ(bal);
  camara.updateMatrixWorld(true);
  return _b.copy(_a);
}
