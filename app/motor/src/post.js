// La tubería de imagen de un fotograma:
//   escena (HDR, MSAA) → tinta del mundo → desenfoque de lente → resplandor → mapa de tonos + corrección → transición.
// Todo lo que se mide en píxeles va a escala de la altura de salida (referencia: 1920 de alto).
//
// La tinta (idea y forma de medir las aristas portadas de `ink.ts`, de la skill MIT de Mr omi; ver CREDITOS.md) se saca
// de un segundo pase SOLO del mundo (capa 0) que guarda normal de vista, id de pieza y clase:
//   - silueta / salto de profundidad: segunda diferencia de 1/z (vale 0 en cualquier plano); se pinta en el lado cercano;
//   - arista: la normal gira más de ~40° entre vecinos que se tocan; las cóncavas más flojas;
//   - contacto: dos piezas con id distinto que se tocan;
//   - nunca entre dos superficies de clase «suelo» (pared con suelo), ni entre «suelo» y «edificio», ni del suelo contra
//     el cielo (horizonte). Las tarjetas no están en ese pase: no reciben tinta y tapan la que queda detrás.
import * as THREE from './tres.js';
import { CAPA, matTinta } from './materiales.js';

const V_PANTALLA = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
const PROF = /* glsl */ `
#define textureLod0( t, uv ) textureLod( t, uv, 0.0 )
uniform float cNear; uniform float cFar;
float zLineal( float d ) { float n = d * 2.0 - 1.0; return ( 2.0 * cNear * cFar ) / ( cFar + cNear - n * ( cFar - cNear ) ); }`;

const F_MASCARA = /* glsl */ `
uniform sampler2D tNI; uniform sampler2D tProf; uniform sampler2D tProfTodo;
uniform vec2 texel; uniform float p00; uniform float p11;
uniform float wCerca; uniform float wLejos; uniform float dCerca; uniform float dLejos; uniform float pxEsc;
uniform float fundeCerca; uniform float fundeLejos; uniform float nieblaCerca; uniform float nieblaLejos;
uniform float uConcavo; uniform float cosLo; uniform float cosHi;
varying vec2 vUv;
${PROF}
#define RMAX 7
const vec2 PASO[4] = vec2[4]( vec2( 1.0, 0.0 ), vec2( 0.0, 1.0 ), vec2( 1.0, 1.0 ), vec2( 1.0, -1.0 ) );
const float LARGO[4] = float[4]( 1.0, 1.0, 1.41421, 1.41421 );
vec3 posDe( vec2 uv, float z ) { vec2 n = uv * 2.0 - 1.0; return vec3( n.x * z / p00, n.y * z / p11, -z ); }
vec3 normalDe( vec4 s ) { return vec3( s.xy, sqrt( max( 0.0, 1.0 - dot( s.xy, s.xy ) ) ) ); }
bool esSuelo( float c ) { return c > 1.5 && c < 2.5; }
float toque( vec4 sc, vec3 nc, vec3 Pc, float zc, vec2 uq, vec4 sq, float zq, float r ) {
  if ( sq.a < 0.5 ) return 0.0;
  vec3 Pq = posDe( uq, zq ); vec3 nq = normalDe( sq );
  float tol = zc * ( 0.004 + 0.0035 * r );
  float dc = dot( Pq - Pc, nc ); float dq = dot( Pc - Pq, nq );
  if ( min( abs( dc ), abs( dq ) ) > tol ) return 0.0;              // no se tocan: eso es un salto de profundidad
  bool sC = esSuelo( sc.a ), sQ = esSuelo( sq.a ); bool eC = sc.a > 2.5, eQ = sq.a > 2.5;
  float pliegue = 1.0 - smoothstep( cosHi, cosLo, dot( nc, nq ) );
  bool estructura = ( sC && sQ ) || ( sC && eQ ) || ( eC && sQ );
  if ( dc > 0.0 ) pliegue *= estructura ? 0.0 : uConcavo;           // cóncava: floja; pared con suelo: ninguna
  float contacto = step( 0.5, abs( sc.b - sq.b ) );
  if ( estructura ) contacto = 0.0;
  return max( pliegue, contacto );
}
void main() {
  vec4 sc = textureLod0( tNI, vUv );
  if ( sc.a < 0.5 ) { gl_FragColor = vec4( 0.0, 0.0, 1.0, 1.0 ); return; }
  float zc = zLineal( textureLod0( tProf, vUv ).x );
  float zm = zLineal( textureLod0( tProfTodo, vUv ).x );
  zm = min( zm, zLineal( textureLod0( tProfTodo, vUv + vec2( texel.x, 0.0 ) ).x ) );
  zm = min( zm, zLineal( textureLod0( tProfTodo, vUv - vec2( texel.x, 0.0 ) ).x ) );
  zm = min( zm, zLineal( textureLod0( tProfTodo, vUv + vec2( 0.0, texel.y ) ).x ) );
  zm = min( zm, zLineal( textureLod0( tProfTodo, vUv - vec2( 0.0, texel.y ) ).x ) );
  if ( zm < zc * 0.985 - 0.03 ) { gl_FragColor = vec4( 0.0, 0.0, 1.0, 1.0 ); return; }   // hay una tarjeta delante
  float t = clamp( log( zc / dCerca ) / log( dLejos / dCerca ), 0.0, 1.0 );
  float w = mix( wCerca, wLejos, t ) * pxEsc;
  float hw = 0.5 * w;
  vec3 nc = normalDe( sc ); vec3 Pc = posDe( vUv, zc ); float Wc = 1.0 / zc;
  float eS = 0.0, eC = 0.0;
  for ( int a = 0; a < 4; a++ ) {
    for ( int r = 1; r <= RMAX; r++ ) {
      vec2 o = PASO[a] * texel * float( r );
      float d = ( float( r ) - 0.5 ) * LARGO[a];
      float cw = clamp( w + 0.5 - d, 0.0, 1.0 );
      float ch = clamp( hw + 0.5 - d, 0.0, 1.0 );
      if ( cw <= 0.0 ) break;
      vec2 u1 = vUv - o, u2 = vUv + o;
      vec4 s1 = textureLod0( tNI, u1 ), s2 = textureLod0( tNI, u2 );
      float z1 = s1.a < 0.5 ? cFar : zLineal( textureLod0( tProf, u1 ).x );
      float z2 = s2.a < 0.5 ? cFar : zLineal( textureLod0( tProf, u2 ).x );
      float s = ( 1.0 / z1 + 1.0 / z2 - 2.0 * Wc ) / Wc;
      float salto = smoothstep( 0.012, 0.03, -s );
      if ( salto > 0.0 ) {
        float lejos = z1 > z2 ? s1.a : s2.a;
        if ( !( esSuelo( sc.a ) && ( lejos < 0.5 || esSuelo( lejos ) ) ) ) eS = max( eS, salto * cw );   // el suelo contra el cielo (o contra más suelo) no lleva línea
      }
      if ( ch > 0.0 ) eC = max( eC, max( toque( sc, nc, Pc, zc, u1, s1, z1, float( r ) ), toque( sc, nc, Pc, zc, u2, s2, z2, float( r ) ) ) * ch );
    }
  }
  // SSAO cinematográfico en espacio de vista (12 muestras en espiral áurea determinista)
  float ao = 1.0;
  if ( zc < 65.0 ) {
    float radPx = clamp( ( 0.48 * p11 / max( zc, 0.5 ) ) / max( 2.0 * texel.y, 1e-5 ), 3.0 * pxEsc, 26.0 * pxEsc );
    float fase = fract( sin( dot( floor( vUv / texel ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * 6.283185;
    float occ = 0.0;
    for ( int k = 0; k < 12; k++ ) {
      float fk = ( float( k ) + 0.5 ) / 12.0;
      float ang = fase + float( k ) * 2.39996323;
      float rr = ( 0.2 + 0.8 * sqrt( fk ) ) * radPx;
      vec2 uq = clamp( vUv + vec2( cos( ang ), sin( ang ) ) * rr * texel, 0.001, 0.999 );
      vec4 sq = textureLod0( tNI, uq );
      if ( sq.a < 0.5 ) continue;
      float zq = zLineal( textureLod0( tProf, uq ).x );
      vec3 Pq = posDe( uq, zq );
      vec3 dv = Pq - Pc;
      float dl = length( dv );
      if ( dl > 0.02 && dl < 1.25 ) {
        float cosA = dot( nc, dv / dl );
        float aten = 1.0 - smoothstep( 0.25, 1.25, dl );
        occ += max( 0.0, cosA - 0.14 ) * aten;
      }
    }
    float distFade = 1.0 - smoothstep( 30.0, 65.0, zc );
    ao = clamp( 1.0 - ( occ / 12.0 ) * 1.95 * distFade, 0.38, 1.0 );
  }
  float tinta = max( eS, eC ) * ( 1.0 - smoothstep( fundeCerca, fundeLejos, zc ) );
  float niebla = nieblaLejos > nieblaCerca ? clamp( ( zc - nieblaCerca ) / ( nieblaLejos - nieblaCerca ), 0.0, 1.0 ) : 0.0;
  gl_FragColor = vec4( tinta, niebla, ao, 1.0 );
}`;

const F_TINTA = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tMasc; uniform sampler2D tProfTodo; uniform vec2 texel;
uniform vec3 uTinta; uniform vec3 uNiebla; uniform vec3 uSombraAO; uniform float uAoFuerza;
uniform vec3 uAtmColor; uniform float uAtmCerca; uniform float uAtmLejos; uniform float uAtmFuerza;
uniform float uVer;
varying vec2 vUv;
${PROF}
float m( float x, float y ) { return texture2D( tMasc, vUv + vec2( x, y ) * texel ).r; }
float aoTap( float x, float y ) { return texture2D( tMasc, vUv + vec2( x, y ) * texel ).b; }
void main() {
  float a = ( 4.0 * m( 0.0, 0.0 ) + 2.0 * ( m( 1.0, 0.0 ) + m( -1.0, 0.0 ) + m( 0.0, 1.0 ) + m( 0.0, -1.0 ) ) + m( 1.0, 1.0 ) + m( -1.0, 1.0 ) + m( 1.0, -1.0 ) + m( -1.0, -1.0 ) ) / 16.0;
  vec4 c = texture2D( tColor, vUv );
  if ( uVer > 0.5 ) { gl_FragColor = vec4( vec3( 1.0 - a ), 1.0 ); return; }
  // Oclusión ambiental suave con tinte de sombra (nunca barro negro)
  float ao = ( 2.0 * aoTap( 0.0, 0.0 ) + aoTap( 1.5, 0.0 ) + aoTap( -1.5, 0.0 ) + aoTap( 0.0, 1.5 ) + aoTap( 0.0, -1.5 ) ) / 6.0;
  ao = mix( 1.0, ao, uAoFuerza );
  vec3 base = c.rgb * mix( uSombraAO, vec3( 1.0 ), ao );
  // Perspectiva aérea / neblina de profundidad cinematográfica (también en interiores)
  if ( uAtmFuerza > 0.001 ) {
    float z = zLineal( textureLod0( tProfTodo, vUv ).x );
    if ( z < cFar * 0.85 ) {
      float h = smoothstep( uAtmCerca, uAtmLejos, z ) * uAtmFuerza;
      base = mix( base, uAtmColor, h );
    }
  }
  float fk = texture2D( tMasc, vUv ).g;
  vec3 tinta = mix( uTinta, uNiebla, fk * 0.55 );
  vec3 g = pow( max( base, 0.0 ), vec3( 1.0 / 2.2 ) );            // se mezcla en espacio de pantalla, como Canvas2D
  gl_FragColor = vec4( pow( mix( g, pow( tinta, vec3( 1.0 / 2.2 ) ), a * ( 1.0 - fk * 0.5 ) ), vec3( 2.2 ) ), 1.0 );
}`;

const F_COC = /* glsl */ `
uniform sampler2D tProf; uniform vec2 texel; uniform float uFoco; uniform float uCinf; uniform float uMax;
varying vec2 vUv;
${PROF}
void main() {
  float mx = 0.0;
  for ( int i = -2; i <= 2; i++ ) for ( int j = -2; j <= 2; j++ ) {
    float z = zLineal( textureLod0( tProf, vUv + vec2( float( i ), float( j ) ) * texel * uMax * 0.5 ).x );
    float c = clamp( uCinf * ( uFoco / z - 1.0 ), 0.0, uMax );      // solo lo que está delante del foco
    mx = max( mx, c );
  }
  gl_FragColor = vec4( mx / max( uMax, 1.0 ), 0.0, 0.0, 1.0 );
}`;

const F_LENTE = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tProf; uniform sampler2D tCerca; uniform vec2 texel;
uniform float uFoco; uniform float uCinf; uniform float uMax;
varying vec2 vUv;
${PROF}
#define N TOMAS
float coc( float z ) { return clamp( uCinf * ( 1.0 - uFoco / z ), -uMax, uMax ); }
void main() {
  float z0 = zLineal( textureLod0( tProf, vUv ).x );
  float c0 = coc( z0 );
  float R = max( abs( c0 ), textureLod0( tCerca, vUv ).r * uMax );
  vec3 centro = textureLod0( tColor, vUv ).rgb;
  if ( R < 0.6 ) { gl_FragColor = vec4( centro, 1.0 ); return; }
  vec3 suma = centro; float peso = 1.0;
  for ( int i = 0; i < N; i++ ) {
    float fi = float( i ) + 0.5;
    float rr = sqrt( fi / float( N ) ) * R;
    float th = fi * 2.39996323;
    vec2 uq = vUv + vec2( cos( th ), sin( th ) ) * rr * texel;
    float zq = zLineal( textureLod0( tProf, uq ).x );
    float alcance = abs( coc( zq ) );
    if ( zq > z0 ) alcance = min( alcance, abs( c0 ) + 0.75 );      // lo de detrás no invade lo que está a foco
    float wq = smoothstep( rr - 1.0, rr + 0.5, alcance );
    vec3 colQ = textureLod0( tColor, uq ).rgb;
    float lumQ = max( colQ.r, max( colQ.g, colQ.b ) );
    float bokehBoost = 1.0 + smoothstep( 0.85, 2.2, lumQ ) * 1.45;
    float wFinal = wq * bokehBoost;
    suma += colQ * wFinal; peso += wFinal;
  }
  gl_FragColor = vec4( suma / peso, 1.0 );
}`;

const F_BAJA = /* glsl */ `
uniform sampler2D tColor; uniform vec2 texel; uniform float uUmbral;
varying vec2 vUv;
void main() {
  vec3 c = vec3( 0.0 );
  c += texture2D( tColor, vUv + texel * vec2( -1.0, -1.0 ) ).rgb; c += texture2D( tColor, vUv + texel * vec2( 1.0, -1.0 ) ).rgb;
  c += texture2D( tColor, vUv + texel * vec2( -1.0, 1.0 ) ).rgb; c += texture2D( tColor, vUv + texel * vec2( 1.0, 1.0 ) ).rgb;
  c *= 0.25;
  if ( uUmbral > 0.0 ) { float l = max( c.r, max( c.g, c.b ) ); c *= max( l - uUmbral, 0.0 ) / max( l, 1e-4 ); c = min( c, vec3( 6.0 ) ); }
  gl_FragColor = vec4( c, 1.0 );
}`;
const F_SUBE = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tSuma; uniform vec2 texel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D( tColor, vUv ).rgb * 4.0;
  c += ( texture2D( tColor, vUv + texel * vec2( 1.0, 0.0 ) ).rgb + texture2D( tColor, vUv + texel * vec2( -1.0, 0.0 ) ).rgb + texture2D( tColor, vUv + texel * vec2( 0.0, 1.0 ) ).rgb + texture2D( tColor, vUv + texel * vec2( 0.0, -1.0 ) ).rgb ) * 2.0;
  c += texture2D( tColor, vUv + texel * vec2( 1.0, 1.0 ) ).rgb + texture2D( tColor, vUv + texel * vec2( -1.0, 1.0 ) ).rgb + texture2D( tColor, vUv + texel * vec2( 1.0, -1.0 ) ).rgb + texture2D( tColor, vUv + texel * vec2( -1.0, -1.0 ) ).rgb;
  gl_FragColor = vec4( c / 16.0 + texture2D( tSuma, vUv ).rgb, 1.0 );
}`;

const F_FINAL = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tBrillo;
uniform float uResplandor; uniform float uExposicion; uniform float uSat; uniform float uContraste; uniform float uVineta; uniform float uAspecto;
uniform vec2 uVelPan; uniform float uVelZoom; uniform float uTiempo; uniform float uGrano;
varying vec2 vUv;
vec3 neutro( vec3 color ) {
  const float ini = 0.84; const float desat = 0.16;   // hombro fílmico suave con ligera desaturación en altas luces
  float pico = max( color.r, max( color.g, color.b ) );
  if ( pico < ini ) return color;
  float d = 1.0 - ini; float np = 1.0 - d * d / ( pico + d - ini );
  color *= np / pico;
  float g = 1.0 - 1.0 / ( desat * ( pico - np ) + 1.0 );
  return mix( color, vec3( np ), g );
}
vec3 muestreaMov( vec2 uv ) {
  float mag = length( uVelPan ) + abs( uVelZoom );
  vec3 acc;
  if ( mag < 0.0008 ) {
    acc = texture2D( tColor, uv ).rgb;
  } else {
    vec2 radDir = ( uv - 0.5 ) * uVelZoom;
    vec2 paso = uVelPan + radDir;
    acc = vec3( 0.0 );
    float wSum = 0.0;
    for ( int i = -6; i <= 6; i++ ) {
      float f = float( i ) / 6.0;
      float w = exp( -f * f * 2.2 );
      vec2 u = clamp( uv + paso * f, 0.001, 0.999 );
      acc += texture2D( tColor, u ).rgb * w;
      wSum += w;
    }
    acc /= wSum;
  }
  // Aberración cromática óptica sutil en bordes (siempre micro-lente + empuje dinámico en látigos/crash-zooms)
  vec2 desdeCentro = uv - 0.5;
  float r2 = dot( desdeCentro, desdeCentro );
  float fuerzaCA = 0.0012 * r2 + min( mag * 0.24, 0.0095 );
  if ( fuerzaCA > 0.00025 ) {
    vec2 ca = desdeCentro * fuerzaCA;
    float r = texture2D( tColor, clamp( uv + ca, 0.001, 0.999 ) ).r;
    float b = texture2D( tColor, clamp( uv - ca, 0.001, 0.999 ) ).b;
    float kCA = clamp( 0.22 + mag * 16.0, 0.0, 0.52 );
    return mix( acc, vec3( r, acc.g, b ), kCA );
  }
  return acc;
}
float hashGrano( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z ) - 0.5;
}
void main() {
  vec3 c = muestreaMov( vUv ) + texture2D( tBrillo, vUv ).rgb * uResplandor;
  c = neutro( max( c * uExposicion, 0.0 ) );
  c = mix( c * 12.92, 1.055 * pow( max( c, vec3( 0.0031308 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = mix( vec3( l ), c, uSat );
  // Curva S fílmica sutil: negros con cuerpo + altas luces limpias
  vec3 sCurva = c * c * ( 3.0 - 2.0 * c );
  c = mix( c, sCurva, clamp( ( uContraste - 1.0 ) * 0.65, 0.0, 0.28 ) );
  c = ( c - 0.5 ) * uContraste + 0.5;
  vec2 q = ( vUv - 0.5 ) * vec2( 1.0, uAspecto );
  c *= 1.0 - uVineta * smoothstep( 0.36, 1.08, length( q ) * 1.28 );
  if ( uGrano > 0.0001 ) {
    float g = hashGrano( gl_FragCoord.xy + vec2( floor( uTiempo * 30.0 ) * 17.3, floor( uTiempo * 30.0 ) * 9.1 ) );
    c += g * uGrano * ( 0.45 + 0.55 * ( 1.0 - abs( l * 2.0 - 1.0 ) ) );
  }
  gl_FragColor = vec4( clamp( c, 0.0, 1.0 ), 1.0 );
}`;

const F_SALIDA = /* glsl */ `
uniform sampler2D tA; uniform sampler2D tB; uniform float uMezcla; uniform int uTipo; uniform float uDestello; uniform float uSentido;
varying vec2 vUv;
vec3 barre( sampler2D t, vec2 uv, float largo ) {
  vec3 c = vec3( 0.0 );
  for ( int i = 0; i < 24; i++ ) c += texture2D( t, vec2( fract( uv.x + ( float( i ) / 23.0 - 0.5 ) * largo ), uv.y ) ).rgb;
  return c / 24.0;
}
vec3 zoomBlur( sampler2D t, vec2 uv, float esc, float blur ) {
  vec2 d = ( uv - 0.5 ) / max( esc, 0.25 );
  vec3 c = vec3( 0.0 );
  for ( int i = 0; i < 12; i++ ) {
    float f = ( float( i ) / 11.0 - 0.5 ) * blur;
    vec2 u = clamp( 0.5 + d * ( 1.0 - f ), 0.001, 0.999 );
    c += texture2D( t, u ).rgb;
  }
  return c / 12.0;
}
vec2 rotaUv( vec2 uv, float ang ) {
  vec2 d = uv - 0.5;
  float cs = cos( ang ), sn = sin( ang );
  return 0.5 + vec2( d.x * cs - d.y * sn, d.x * sn + d.y * cs );
}
void main() {
  vec3 c;
  if ( uTipo == 1 ) c = mix( texture2D( tA, vUv ).rgb, texture2D( tB, vUv ).rgb, uMezcla );
  else if ( uTipo == 2 ) {
    float k = uMezcla * uMezcla * ( 3.0 - 2.0 * uMezcla );
    float ux = uSentido > 0.0 ? vUv.x : 1.0 - vUv.x;             // el encuadre entero se desliza
    float largo = sin( uMezcla * 3.14159 ) * 0.22;
    float sx = ux + k;
    bool enA = sx < 1.0;
    if ( !enA ) sx -= 1.0;
    if ( uSentido < 0.0 ) sx = 1.0 - sx;
    c = enA ? barre( tA, vec2( sx, vUv.y ), largo ) : barre( tB, vec2( sx, vUv.y ), largo );
  }
  else if ( uTipo == 3 ) {
    // Transición 'zoom' (crash-zoom con blur radial)
    float blur = sin( uMezcla * 3.14159 ) * 0.26;
    if ( uMezcla < 0.5 ) {
      float k = uMezcla * 2.0;
      c = zoomBlur( tA, vUv, 1.0 + k * k * 0.65, blur );
    } else {
      float k = ( uMezcla - 0.5 ) * 2.0;
      float s = 0.62 + ( 1.0 - pow( 1.0 - k, 3.0 ) ) * 0.38;
      c = zoomBlur( tB, vUv, s, blur );
    }
  }
  else if ( uTipo == 4 ) {
    // Transición 'giro' (spin-whip con zoom + rotación + split cromático)
    float blur = sin( uMezcla * 3.14159 ) * 0.24;
    if ( uMezcla < 0.5 ) {
      float k = uMezcla * 2.0;
      float ang = uSentido * k * k * 0.62;
      c = zoomBlur( tA, rotaUv( vUv, ang ), 1.0 + k * 0.24, blur );
    } else {
      float k = ( uMezcla - 0.5 ) * 2.0;
      float ang = -uSentido * pow( 1.0 - k, 2.5 ) * 0.62;
      c = zoomBlur( tB, rotaUv( vUv, ang ), 1.24 - k * 0.24, blur );
    }
  }
  else if ( uTipo == 5 ) {
    // Transición 'empujon' (whip-push vertical 3D rápido con blur direccional)
    float k = uMezcla * uMezcla * ( 3.0 - 2.0 * uMezcla );
    float uy = uSentido > 0.0 ? vUv.y : 1.0 - vUv.y;
    float largo = sin( uMezcla * 3.14159 ) * 0.26;
    float sy = uy + k;
    bool enA = sy < 1.0;
    if ( !enA ) sy -= 1.0;
    if ( uSentido < 0.0 ) sy = 1.0 - sy;
    c = vec3( 0.0 );
    for ( int i = 0; i < 16; i++ ) {
      float yy = fract( sy + ( float( i ) / 15.0 - 0.5 ) * largo );
      c += ( enA ? texture2D( tA, vec2( vUv.x, yy ) ) : texture2D( tB, vec2( vUv.x, yy ) ) ).rgb;
    }
    c /= 16.0;
  }
  else c = texture2D( tA, vUv ).rgb;
  gl_FragColor = vec4( mix( c, vec3( 1.0 ), uDestello ), 1.0 );
}`;

export class Tuberia {
  constructor(renderer, ancho, alto, { calidad = 'alta' } = {}) {
    this.r = renderer; this.w = ancho; this.h = alto; this.calidad = calidad;
    this.px = alto / 1920;
    const baja = calidad === 'baja';
    const HF = THREE.HalfFloatType;
    const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, ...o });
    const prof = () => { const d = new THREE.DepthTexture(ancho, alto); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
    this.rtColor = rt(ancho, alto, { samples: baja ? 2 : 4, depthBuffer: true, depthTexture: prof() });
    this.rtNI = rt(ancho, alto, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, depthTexture: prof() });
    this.rtMasc = rt(ancho, alto, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.rtA = rt(ancho, alto); this.rtB = rt(ancho, alto);
    this.rtCerca = rt(Math.ceil(ancho / 4), Math.ceil(alto / 4), { type: THREE.UnsignedByteType });
    this.rtFinal = [0, 1].map(() => rt(ancho, alto, { type: THREE.UnsignedByteType }));
    this.brillos = []; let bw = ancho, bh = alto;
    for (let i = 0; i < 6; i++) { bw = Math.max(2, Math.ceil(bw / 2)); bh = Math.max(2, Math.ceil(bh / 2)); this.brillos.push({ baja: rt(bw, bh), sube: rt(bw, bh), w: bw, h: bh }); }
    this.negro = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.negro.needsUpdate = true;

    const mat = (f, u, defs) => new THREE.ShaderMaterial({ vertexShader: V_PANTALLA, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, defines: defs || {} });
    const texel = new THREE.Vector2(1 / ancho, 1 / alto);
    this.mTinta = matTinta();
    this.mMasc = mat(F_MASCARA, {
      tNI: { value: this.rtNI.texture }, tProf: { value: this.rtNI.depthTexture }, tProfTodo: { value: this.rtColor.depthTexture }, texel: { value: texel },
      cNear: { value: 0.1 }, cFar: { value: 1000 }, p00: { value: 1 }, p11: { value: 1 },
      wCerca: { value: 3.5 }, wLejos: { value: 2.3 }, dCerca: { value: 4 }, dLejos: { value: 90 }, pxEsc: { value: this.px },
      fundeCerca: { value: 160 }, fundeLejos: { value: 420 }, nieblaCerca: { value: 0 }, nieblaLejos: { value: 0 },
      uConcavo: { value: 0.55 }, cosLo: { value: Math.cos(Math.PI * 30 / 180) }, cosHi: { value: Math.cos(Math.PI * 46 / 180) },
    });
    this.mPinta = mat(F_TINTA, {
      tColor: { value: null }, tMasc: { value: this.rtMasc.texture }, tProfTodo: { value: this.rtColor.depthTexture }, texel: { value: texel },
      cNear: { value: 0.1 }, cFar: { value: 1000 },
      uTinta: { value: new THREE.Color('#0d0a12') }, uNiebla: { value: new THREE.Color() },
      uSombraAO: { value: new THREE.Color('#1c2044') }, uAoFuerza: { value: 0.78 },
      uAtmColor: { value: new THREE.Color('#b7d4f6') }, uAtmCerca: { value: 7 }, uAtmLejos: { value: 48 }, uAtmFuerza: { value: 0.2 },
      uVer: { value: 0 },
    });
    this.mCoc = mat(F_COC, { tProf: { value: this.rtColor.depthTexture }, texel: { value: texel }, cNear: { value: 0.1 }, cFar: { value: 1000 }, uFoco: { value: 5 }, uCinf: { value: 0 }, uMax: { value: 1 } });
    this.mLente = mat(F_LENTE, { tColor: { value: null }, tProf: { value: this.rtColor.depthTexture }, tCerca: { value: this.rtCerca.texture }, texel: { value: texel }, cNear: { value: 0.1 }, cFar: { value: 1000 }, uFoco: { value: 5 }, uCinf: { value: 0 }, uMax: { value: 1 } }, { TOMAS: baja ? 40 : 72 });
    this.mBaja = mat(F_BAJA, { tColor: { value: null }, texel: { value: new THREE.Vector2() }, uUmbral: { value: 0 } });
    this.mSube = mat(F_SUBE, { tColor: { value: null }, tSuma: { value: null }, texel: { value: new THREE.Vector2() } });
    this.mFinal = mat(F_FINAL, { tColor: { value: null }, tBrillo: { value: null }, uResplandor: { value: 0.5 }, uExposicion: { value: 1 }, uSat: { value: 1.1 }, uContraste: { value: 1.08 }, uVineta: { value: 0.24 }, uAspecto: { value: alto / ancho }, uVelPan: { value: new THREE.Vector2() }, uVelZoom: { value: 0 }, uTiempo: { value: 0 }, uGrano: { value: 0.016 } });
    this.mSalida = mat(F_SALIDA, { tA: { value: this.rtFinal[0].texture }, tB: { value: this.rtFinal[1].texture }, uMezcla: { value: 0 }, uTipo: { value: 0 }, uDestello: { value: 0 }, uSentido: { value: 1 } });

    this.escenaP = new THREE.Scene(); this.camP = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.cuadro = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mFinal); this.cuadro.frustumCulled = false; this.escenaP.add(this.cuadro);
    /** Ajustes de tinta que se pueden tocar: ancho cerca/lejos en px a 1080 de ancho, color. */
    this.tinta = { color: '#0d0a12', cerca: 3.5, lejos: 2.3, ver: false, activa: true };
  }

  _pase(material, destino) {
    this.cuadro.material = material;
    this.r.setRenderTarget(destino);
    this.r.render(this.escenaP, this.camP);
  }

  /**
   * Pinta un plano completo en el búfer final `i` (0 o 1).
   * op: { escena, camara, foco (m), desenfoque (px a 1920 de alto; 0 = sin), grado: {exposicion, saturacion, contraste, vineta, resplandor} }
   */
  pintar(i, op) {
    const r = this.r, { escena, camara } = op;
    // 1) la escena
    camara.layers.enable(CAPA.MUNDO); camara.layers.enable(CAPA.SIN_TINTA);
    r.shadowMap.autoUpdate = true; r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.rtColor); r.setClearColor(0x000000, 1); r.clear();
    r.render(escena, camara);
    let actual = this.rtColor;
    // 2) tinta
    if (this.tinta.activa) {
      camara.layers.set(CAPA.MUNDO);
      const fondo = escena.background, niebla = escena.fog; escena.background = null; escena.overrideMaterial = this.mTinta;
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(this.rtNI); r.setClearColor(0x000000, 0); r.clear();
      r.render(escena, camara);
      escena.overrideMaterial = null; escena.background = fondo; r.shadowMap.autoUpdate = true;
      camara.layers.enable(CAPA.SIN_TINTA);
      const u = this.mMasc.uniforms, e = camara.projectionMatrix.elements;
      u.cNear.value = camara.near; u.cFar.value = camara.far; u.p00.value = e[0]; u.p11.value = e[5];
      // «unos 3 px a 1080 de ancho»: las medidas son a 1080 de ancho = 1920 de alto
      u.wCerca.value = this.tinta.cerca; u.wLejos.value = this.tinta.lejos;
      if (niebla) { u.nieblaCerca.value = Math.max(niebla.near, 40); u.nieblaLejos.value = niebla.far; this.mPinta.uniforms.uNiebla.value.copy(niebla.color); } else { u.nieblaCerca.value = 0; u.nieblaLejos.value = 0; }
      this._pase(this.mMasc, this.rtMasc);
      const up = this.mPinta.uniforms;
      up.tColor.value = actual.texture; up.uTinta.value.set(this.tinta.color); up.uVer.value = this.tinta.ver ? 1 : 0;
      up.cNear.value = camara.near; up.cFar.value = camara.far;
      const atm = op.atm || {};
      up.uAtmColor.value.set(atm.color || (niebla ? niebla.color : '#b7d4f6'));
      up.uAtmCerca.value = atm.cerca ?? 7;
      up.uAtmLejos.value = atm.lejos ?? 48;
      up.uAtmFuerza.value = atm.fuerza ?? 0.2;
      up.uAoFuerza.value = op.ao ?? 0.78;
      if (niebla) up.uSombraAO.value.copy(niebla.color).multiplyScalar(0.32).add(new THREE.Color('#141630'));
      this._pase(this.mPinta, this.rtA); actual = this.rtA;
    }
    // 3) lente
    const cinf = (op.desenfoque || 0) * this.px;
    if (cinf > 0.5) {
      const max = Math.min(cinf * 1.25, 40 * this.px);
      for (const m of [this.mCoc, this.mLente]) { const u = m.uniforms; u.cNear.value = camara.near; u.cFar.value = camara.far; u.uFoco.value = Math.max(0.2, op.foco || 5); u.uCinf.value = cinf; u.uMax.value = max; }
      this._pase(this.mCoc, this.rtCerca);
      this.mLente.uniforms.tColor.value = actual.texture;
      const destino = actual === this.rtA ? this.rtB : this.rtA;
      this._pase(this.mLente, destino); actual = destino;
    }
    // 4) resplandor
    const g = op.grado || {};
    let brillo = this.negro;
    if ((g.resplandor ?? 0.5) > 0) {
      let origen = actual.texture, ow = this.w, oh = this.h;
      this.brillos.forEach((b, k) => {
        this.mBaja.uniforms.tColor.value = origen; this.mBaja.uniforms.texel.value.set(0.5 / ow, 0.5 / oh); this.mBaja.uniforms.uUmbral.value = k === 0 ? 1.08 : 0;
        this._pase(this.mBaja, b.baja); origen = b.baja.texture; ow = b.w; oh = b.h;
      });
      let suma = this.negro;
      for (let k = this.brillos.length - 1; k >= 0; k--) {
        const b = this.brillos[k];
        this.mSube.uniforms.tColor.value = b.baja.texture; this.mSube.uniforms.tSuma.value = suma; this.mSube.uniforms.texel.value.set(1 / b.w, 1 / b.h);
        this._pase(this.mSube, b.sube); suma = b.sube.texture;
      }
      brillo = suma;
    }
    // 5) tonos y corrección
    const u = this.mFinal.uniforms;
    u.tColor.value = actual.texture; u.tBrillo.value = brillo;
    u.uResplandor.value = (g.resplandor ?? 0.5) / this.brillos.length * 2.2; u.uExposicion.value = g.exposicion ?? 1; u.uSat.value = g.saturacion ?? 1.1; u.uContraste.value = g.contraste ?? 1.05; u.uVineta.value = g.vineta ?? 0.2;
    const vp = op.velPan || [0, 0];
    u.uVelPan.value.set(vp[0] || 0, vp[1] || 0);
    u.uVelZoom.value = op.velZoom || 0;
    u.uTiempo.value = op.tiempo || 0;
    u.uGrano.value = g.grano ?? 0.016;
    this._pase(this.mFinal, this.rtFinal[i]);
  }

  /** Lleva a pantalla el búfer 0, o la transición entre el 0 y el 1. tipo: 0 corte, 1 fundido, 2 barrido. */
  presentar({ tipo = 0, mezcla = 0, destello = 0, sentido = 1 } = {}) {
    const u = this.mSalida.uniforms;
    u.uTipo.value = tipo; u.uMezcla.value = mezcla; u.uDestello.value = destello; u.uSentido.value = sentido;
    this._pase(this.mSalida, null);
  }
}
