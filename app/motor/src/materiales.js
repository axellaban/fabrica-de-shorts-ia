// Materiales de dibujos. Todo el mundo usa el mismo sombreado: luz directa en dos escalones (sombra / media / luz) y
// la luz ambiente de un hemisferio azulado, que es el color de las sombras. Las tarjetas (personajes) reciben las
// mismas luces sin ángulo: se tiñen con el plató y las oscurece la sombra arrojada, pero no se modelan.
import * as THREE from './tres.js';

/** Capas de cámara: lo que está en SIN_TINTA no entra en el pase de tinta (tarjetas, cielo, efectos, cristal). */
export const CAPA = { MUNDO: 0, SIN_TINTA: 1 };
/** Clases de tinta (van en `mesh.userData.tinta`). */
export const TINTA = { objeto: 1, suelo: 2, edificio: 3 };

/** Uniformes compartidos: el plató activo los pone antes de pintar. */
export const UNI = {
  uTarjetaDir: { value: 0.45 },
  uTarjetaAmb: { value: 1.5 },
  uSolDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
  uLetrero: { value: new THREE.Color(1, 1, 1) },
};

const FIRMA = 'const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight';
const FIRMA_I = 'const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight';
const PARS_DIBUJOS = /* glsl */ `
varying vec3 vViewPosition;
varying vec3 vEmite;
uniform float uTarjetaDir;
uniform float uTarjetaAmb;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert( ${FIRMA} ) {
  #ifdef TARJETA
    vec3 dl = mix( vec3( dot( directLight.color, vec3( 0.3333 ) ) ), directLight.color, 0.58 );
    reflectedLight.directDiffuse += dl * uTarjetaDir * material.diffuseColor;
  #else
    float ndl = dot( geometryNormal, directLight.direction );
    float k = 0.52 * smoothstep( -0.02, 0.09, ndl ) + 0.48 * smoothstep( 0.34, 0.54, ndl );
    k *= 0.78 + 0.22 * saturate( ndl );
    // Reflejo especular estilizado (da volumen 3D al girar la cámara sobre muebles, metal, cristal y suelos)
    vec3 hDir = normalize( directLight.direction + geometryViewDir );
    float ndh = max( dot( geometryNormal, hDir ), 0.0 );
    float spec = ( 0.09 * smoothstep( 0.72, 0.90, ndh ) + 0.14 * smoothstep( 0.93, 0.985, ndh ) ) * smoothstep( 0.05, 0.28, ndl );
    // Rim light (luz de recorte Fresnel) que despega cada silueta 3D del fondo
    float ndv = saturate( dot( geometryNormal, geometryViewDir ) );
    float fresnel = pow( 1.0 - ndv, 3.0 );
    float rimSol = smoothstep( -0.45, 0.60, ndl );
    vec3 rim = directLight.color * ( 0.30 * rimSol ) + vec3( 0.22, 0.28, 0.44 ) * 0.14;
    reflectedLight.directDiffuse += directLight.color * ( k * material.diffuseColor + vec3( spec ) ) + rim * fresnel * ( 0.35 + 0.65 * material.diffuseColor );
  #endif
}
void RE_IndirectDiffuse_Lambert( ${FIRMA_I} ) {
  #ifdef TARJETA
    vec3 irr = mix( vec3( dot( irradiance, vec3( 0.3333 ) ) ), irradiance, 0.48 );
    reflectedLight.indirectDiffuse += irr * uTarjetaAmb * material.diffuseColor;
  #else
    float upBias = 0.86 + 0.14 * saturate( geometryNormal.y * 0.5 + 0.5 );
    reflectedLight.indirectDiffuse += irradiance * upBias * material.diffuseColor;
  #endif
}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert
`;

function sustituye(texto, de, a) {
  if (!texto.includes(de)) throw new Error('materiales.js: el shader de three ha cambiado; falta ' + de);
  return texto.replace(de, a);
}

// La sombra de una tarjeta se consulta desplazada hacia el sol: una tarjeta plana nunca se hace sombra a sí misma.
const SOMBRA_TARJETA = THREE.ShaderChunk.shadowmap_vertex.replace(
  /shadowWorldPosition\s*=\s*worldPosition\s*\+\s*vec4\(\s*shadowWorldNormal\s*\*\s*directionalLightShadows\[\s*i\s*\]\.shadowNormalBias\s*,\s*0\s*\)\s*;/,
  'shadowWorldPosition = worldPosition + vec4( uSolDir * 0.45, 0.0 );');
if (SOMBRA_TARJETA === THREE.ShaderChunk.shadowmap_vertex) throw new Error('materiales.js: no encuentro shadowNormalBias en shadowmap_vertex');

function dibujos(m, tarjeta) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTarjetaDir = UNI.uTarjetaDir;
    sh.uniforms.uTarjetaAmb = UNI.uTarjetaAmb;
    sh.uniforms.uSolDir = UNI.uSolDir;
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = sustituye(v, '#include <common>', '#include <common>\nattribute vec3 emite;\nvarying vec3 vEmite;\nuniform vec3 uSolDir;');
    v = sustituye(v, '#include <color_vertex>', '#include <color_vertex>\nvEmite = emite;');
    if (tarjeta) v = sustituye(v, '#include <shadowmap_vertex>', SOMBRA_TARJETA);
    f = sustituye(f, '#include <lights_lambert_pars_fragment>', (tarjeta ? '#define TARJETA\n' : '') + PARS_DIBUJOS);
    f = sustituye(f, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEmite;');
    if (tarjeta) f = sustituye(f, 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
      'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; float picoT = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) ); if ( picoT > 1.0 ) outgoingLight *= ( 1.0 + 0.2 * ( 1.0 - exp( -( picoT - 1.0 ) * 2.0 ) ) ) / picoT;');   // la luz nunca quema una tarjeta
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (tarjeta ? 'dibujos-tarjeta-5' : 'dibujos-mundo-3');
  return m;
}

const CACHE = new Map();
/**
 * Material del mundo (caché por opciones).
 *   mapa        textura pintada (o null: solo color de vértice)
 *   emiteMapa   la textura EMITE (pantallas): no recibe luz, brilla `fuerza` veces
 *   alfa        recorte por alfa de la textura (0 = sin recorte)
 *   cristal     translúcido (va sin tinta)
 */
export function matMundo({ mapa = null, emiteMapa = false, fuerza = 1.5, alfa = 0, cristal = 0 } = {}) {
  const k = [mapa ? mapa.uuid : '-', emiteMapa ? fuerza : 0, alfa, cristal].join('|');
  if (CACHE.has(k)) return CACHE.get(k);
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.FrontSide });
  if (emiteMapa) {
    m.emissiveMap = mapa; m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = fuerza; m.color = new THREE.Color(0, 0, 0);
    m.map = mapa; // para el recorte y para que existan las uv
  } else if (mapa) m.map = mapa;
  if (alfa) { m.alphaTest = alfa; m.alphaToCoverage = true; }
  if (cristal) { m.transparent = true; m.opacity = cristal; m.depthWrite = false; }
  dibujos(m, false);
  CACHE.set(k, m);
  return m;
}

/** Material de una tarjeta de personaje (una por actor: su textura cambia). */
export function matTarjeta(mapa) {
  const m = new THREE.MeshLambertMaterial({ map: mapa, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
  return dibujos(m, true);
}

/** Lo que arroja la sombra de una tarjeta: invisible en la imagen, visible para el mapa de sombras. */
export function matSombraTarjeta(mapa) {
  return new THREE.MeshBasicMaterial({ map: mapa, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false, depthWrite: false });
}

/** Cara que no recibe luz (carteles, letreros). La tiñe un poco el plató para que de noche no parezca una pantalla. */
export function matLetrero(mapa, { alfa = 0 } = {}) {
  const k = 'letrero|' + mapa.uuid + '|' + alfa;
  if (CACHE.has(k)) return CACHE.get(k);
  const m = new THREE.MeshBasicMaterial({ map: mapa, side: THREE.FrontSide });
  if (alfa) { m.alphaTest = alfa; m.alphaToCoverage = true; }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLetrero = UNI.uLetrero;
    sh.fragmentShader = sustituye(sh.fragmentShader, '#include <common>', '#include <common>\nuniform vec3 uLetrero;');
    sh.fragmentShader = sustituye(sh.fragmentShader, '#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= uLetrero;');
  };
  m.customProgramCacheKey = () => 'letrero-1';
  CACHE.set(k, m);
  return m;
}

let _texContacto = null;
/** Sombra de contacto: multiplica lo que hay debajo (se pinta sobre el suelo, bajo los pies). */
export function matContacto() {
  if (!_texContacto) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgb(96,92,150)'); gr.addColorStop(0.45, 'rgb(150,146,196)'); gr.addColorStop(1, 'rgb(255,255,255)');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    _texContacto = new THREE.CanvasTexture(c); _texContacto.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshBasicMaterial({
    map: _texContacto, transparent: true, depthWrite: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Pase de tinta: normal de vista (rg), id de pieza (b) y clase (a)
// ---------------------------------------------------------------------------------------------------------------------
export function matTinta() {
  const m = new THREE.ShaderMaterial({
    side: THREE.FrontSide,
    uniforms: { tCorte: { value: null }, uCorte: { value: 0 }, uvCorte: { value: new THREE.Matrix3() }, uBase: { value: 0 }, uClase: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float tid;
      uniform float uBase;
      uniform mat3 uvCorte;
      varying vec3 vN;
      varying vec2 vCorte;
      varying float vId;
      void main() {
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        vN = transformedNormal;
        vCorte = ( uvCorte * vec3( uv, 1.0 ) ).xy;
        #include <begin_vertex>
        #include <project_vertex>
        float id = tid + uBase;
        #ifdef USE_INSTANCING
          id += float( gl_InstanceID ) * 3.0;
        #endif
        vId = mod( id, 2039.0 ) + 1.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tCorte;
      uniform float uCorte;
      uniform float uClase;
      varying vec3 vN;
      varying vec2 vCorte;
      varying float vId;
      void main() {
        if ( uCorte > 0.0 && texture2D( tCorte, vCorte ).a < uCorte ) discard;
        vec3 n = normalize( vN );
        gl_FragColor = vec4( n.xy, floor( vId + 0.5 ), uClase );
      }`,
  });
  m.onBeforeRender = (_r, _s, _c, _g, objeto, grupo) => {
    const mat = objeto.material;
    const src = Array.isArray(mat) ? mat[grupo ? grupo.materialIndex : 0] : mat;
    const u = m.uniforms;
    const mapa = src && src.alphaTest > 0 ? src.map : null;
    u.tCorte.value = mapa; u.uCorte.value = mapa ? src.alphaTest : 0;
    if (mapa) { mapa.updateMatrix(); u.uvCorte.value.copy(mapa.matrix); }
    u.uBase.value = objeto.userData.tintaBase || 0;
    u.uClase.value = objeto.userData.tinta || 1;
    m.uniformsNeedUpdate = true;
  };
  return m;
}
