import { ShaderChunk } from 'three'
import { OFF } from './lamps'

// Changes to three's own lighting, for every material at once: bounced light from a grid, mirrored rooms as bright as the spot they
// are seen from, lamp shadows that grow softer with distance, and the curve that turns light into picture. Loaded once, before anything is drawn.

const chunks = ShaderChunk as unknown as Record<string, string>
function change(name: string, ...swaps: [from: string | RegExp, to: string][]): void {
  for (const [from, to] of swaps) {
    const now = chunks[name].replace(from, () => to)
    // Another version of three may word it differently. Better to hear of it at once than to get wrong light.
    if (now === chunks[name]) throw new Error(`Nothing to change in ${name}: ${from}`)
    chunks[name] = now
  }
}

// Light bounced off walls and floors, level and slope in three layers of one block (see lights.ts), instead of nine.
chunks.lightprobes_pars_fragment = /* glsl */`
#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ]; uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ]; uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ]; uniform float probesIntensity[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 p, vec3 n, vec3 from, vec3 to, vec3 res ) { return true; }
vec3 getLightProbeGridIrradiance( highp sampler3D sh, vec3 from, vec3 to, vec3 res, vec3 p, vec3 n ) {
  vec3 at = clamp( ( p + n * ${OFF.toFixed(2)} - from ) / ( to - from ), 0.5 / res, 1.0 - 0.5 / res );
  float deep = 3.0 * ( res.z + 2.0 ), z = at.z * res.z + 1.0;
  vec4 a = textureLod( sh, vec3( at.xy, z / deep ), 0.0 ), b = textureLod( sh, vec3( at.xy, ( z + res.z + 2.0 ) / deep ), 0.0 ), c = textureLod( sh, vec3( at.xy, ( z + 2.0 * res.z + 4.0 ) / deep ), 0.0 );
  vec3 level = a.xyz, slope = vec3( a.w, b.xy ) * n.x + vec3( b.zw, c.x ) * n.y + c.yzw * n.z;
  // Never quite dark on the far side.
  return max( level + slope, level * 0.12 );
}
#endif
`

// A lantern is not blinded by the flame inside it.
change('lights_pars_begin', ['float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );', 'float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.12 );'])

// The way the drawn triangle really faces, for steady shadows on slanted surfaces.
change('shadowmap_pars_fragment', ['#if NUM_SPOT_LIGHT_COORDS > 0', 'vec3 facet = vec3( 0.0, 1.0, 0.0 );\n#if NUM_SPOT_LIGHT_COORDS > 0'],
  [/(\/\/ Hardware PCF with LinearFilter gives us 4-tap filtering per sample\s+\/\/ Use Vogel disk \+ IGN sampling for better quality\s+)?float texelSize = shadowRadius \/ shadowMapSize\.x;[\s\S]*?shadow \*= 0\.2;/, /* glsl */`
			vec3 absDir = abs( bd3D );
			vec3 tangent = normalize( cross( bd3D, absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ) ) ), bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, wide = 1.6 / shadowMapSize.x, plane = dot( facet, lightToPosition );
			// Where a neighbouring direction meets the surface that is being lit, not a sphere through it: no stripes on slanted boards.
			#define MEET( way ) ( lightDistance * clamp( plane / min( dot( facet, way ), -0.02 ) / lightDistance, 0.88, 1.12 ) )
			if ( shadowRadius > 1.5 ) {
				// How far in front of the surface the thing in the way is, from comparisons at three depths. The further, the softer.
				float search = min( 0.16, shadowRadius * 0.012 ), f0 = 0.0, f1 = 0.0, f2 = 0.0;
				for ( int i = 0; i < 6; i ++ ) {
					vec2 o = vogelDiskSample( i, 6, phi ) * search;
					vec3 way = bd3D + tangent * o.x + bitangent * o.y, a = abs( way );
					float m = MEET( way ) * max( max( a.x, a.y ), a.z );
					int k = i % 3;
					float hidden = 1.0 - texture( shadowMap, vec4( way, depthA + depthB * lightDistance / ( m * ( k == 0 ? 0.965 : k == 1 ? 0.8 : 0.5 ) ) ) );
					if ( k == 0 ) f0 += hidden; else if ( k == 1 ) f1 += hidden; else f2 += hidden;
				}
				f1 = min( f1, f0 ); f2 = min( f2, f1 );
				float part = f0 > 0.0 ? ( f2 * 0.35 + ( f1 - f2 ) * 0.66 + ( f0 - f1 ) * 0.89 ) / f0 : 1.0;
				wide = clamp( shadowRadius * 0.011 * ( 1.0 - part ) / ( part * lightDistance ), wide, search );
			}
			// Counts are fixed, since Direct3D cannot compare depths in loops whose length it does not know.
			#define TAPS( n ) for ( int i = 0; i < n; i ++ ) { vec2 o = vogelDiskSample( i, n, phi ) * wide; vec3 way = bd3D + tangent * o.x + bitangent * o.y, a = abs( way ); lit += texture( shadowMap, vec4( way, depthA + depthB * lightDistance / ( MEET( way ) * 0.997 * max( max( a.x, a.y ), a.z ) ) ) ); }
			float lit = 0.0;
			if ( shadowRadius > 1.5 ) { TAPS( 12 ) shadow = lit / 12.0; } else { TAPS( 5 ) shadow = lit / 5.0; }`])

change('lights_fragment_begin',
  ['IncidentLight directLight;', /* glsl */`IncidentLight directLight;
#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	facet = normalize( cross( dFdx( geometryPosition ), dFdy( geometryPosition ) ) );
	facet = normalize( ( vec4( facet, 0.0 ) * viewMatrix ).xyz );
#endif`],
  // What faces away from a lamp needs no shadow.
  ['directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow(', 'directLight.color *= ( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getPointShadow('])

// With the grid there, rooms are only mirrored, and as bright as the light at this spot: dark under a shelf, warm by a lamp.
change('lights_fragment_maps',
  ['irradiance += getIBLIrradiance( geometryNormal );', /* glsl */`#if NUM_LIGHT_PROBE_GRIDS == 0
			irradiance += getIBLIrradiance( geometryNormal );
			#endif`],
  ['radiance += iblRadiance;', /* glsl */`#if NUM_LIGHT_PROBE_GRIDS > 0
		{ vec3 q = getIBLIrradiance( geometryNormal ); iblRadiance *= clamp( dot( irradiance, vec3( 0.3, 0.55, 0.15 ) ) / ( dot( q, vec3( 0.3, 0.55, 0.15 ) ) / max( envMapIntensity, 0.001 ) + 0.004 ), 0.0, 2.5 ); }
	#endif
	radiance += iblRadiance;`])

// When a pass follows, solid things leave the share of their light that came straight from lamps, so that corners only darken the rest.
change('opaque_fragment', ['gl_FragColor = vec4( outgoingLight, diffuseColor.a );', /* glsl */`
#ifndef TONE_MAPPING
// Beyond this all is white anyway, and edges against it could not be smoothed.
outgoingLight *= min( 1.0, 4.0 / max( max( outgoingLight.r, outgoingLight.g ), max( outgoingLight.b, 1e-4 ) ) );
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );
#if defined( OPAQUE ) && defined( STANDARD ) && !defined( TONE_MAPPING )
{ vec3 w = vec3( 0.3, 0.55, 0.15 ); float around = dot( reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, w ); gl_FragColor.a = 0.98 * clamp( 1.0 - around / max( dot( outgoingLight, w ), 1e-5 ), 0.0, 1.0 ); }
#endif`])

// AgX rolls bright light off softly and keeps lamps from turning orange. After it a little contrast, colour back in, cool shadows and warm lights.
change('tonemapping_pars_fragment', ['vec3 CustomToneMapping( vec3 color ) { return color; }', /* glsl */`
vec3 CustomToneMapping( vec3 color ) {
  vec3 c = pow( AgXToneMapping( max( color * vec3( 0.95, 1.0, 1.1 ), vec3( 0.0 ) ) ), vec3( 1.0 / 2.2 ) );
  c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.55 );
  float l = dot( c, vec3( 0.3, 0.59, 0.11 ) );
  c = mix( vec3( l ), c, 1.16 );
  c *= mix( vec3( 0.95, 0.99, 1.07 ), vec3( 1.01, 1.0, 0.985 ), smoothstep( 0.05, 0.5, l ) );
  return pow( clamp( c, 0.0, 1.0 ), vec3( 2.2 ) );
}`])

export {}
