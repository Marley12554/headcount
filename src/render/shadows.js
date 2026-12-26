// The flashlight's shadows, as a real lens throws them. A lens is a few centimetres across, not a point, so a shadow is
// sharp where a thing touches what's behind it and softer the further back it falls: something held up close to the light
// throws only a big soft one. That softness is what says "this is on the wall over there". The same crisp edge at every
// distance (how it was) reads as a black cut-out hanging in the air.
import * as THREE from 'three';

export const SHADOW_NEAR = 0.08, SHADOW_FAR = 70; // (three.js takes the far end from the light's own reach)
const K = (SHADOW_FAR - SHADOW_NEAR) / (SHADOW_NEAR * SHADOW_FAR); // depth in the map, z: 1 / metres = 1/near - z * K
const f = (v) => { const s = String(+v.toFixed(6)); return s.includes('.') ? s : s + '.0'; };

const GET = /* glsl */`
	const vec2 shDisk[ 24 ] = vec2[](
${Array.from({ length: 24 }, (_, i) => { const n = i < 8 ? 8 : 16, k = i < 8 ? i : i - 8, r = i < 8 ? k / 7.5 : Math.sqrt((k + 0.5) / n), a = k * 2.399963; return `		vec2( ${f(Math.cos(a) * r)}, ${f(Math.sin(a) * r)} )`; }).join(',\n')} );
	// shadowRadius: how wide the lens is, as a part of the map at 1 m
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		vec3 c = shadowCoord.xyz / shadowCoord.w;
		// how the surface itself leans away across the map, so a wide soft edge doesn't shade a sloping wall with itself
		vec3 du = dFdx( c ), dv = dFdy( c );
		float det = du.x * dv.y - du.y * dv.x;
		if ( shadowCoord.w <= 0.0 || any( lessThan( c.xy, vec2( 0.0 ) ) ) || any( greaterThan( c.xy, vec2( 1.0 ) ) ) || c.z > 1.0 ) return 1.0;
		float iz = max( ${f(1 / SHADOW_NEAR)} - c.z * ${f(K)}, 0.02 ); // 1 / metres from the light
		vec2 g = abs( det ) < 1e-14 ? vec2( 0.0 ) : vec2( dv.y * du.z - du.y * dv.z, du.x * dv.z - dv.x * du.z ) / det;
		float gl = length( g ), gm = 16.0 * iz / ${f(K)}; if ( gl > gm ) g *= gm / gl;
		// a tolerance in metres (shadowBias), the same near and far: one that grew with distance left shadows hanging loose
		vec2 texel = 1.0 / shadowMapSize;
		float z = c.z - ( shadowBias + 0.0011 / iz ) * iz * iz / ${f(K)} - dot( abs( g ), texel ) * 0.75;
		float a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
		mat2 R = mat2( cos( a ), sin( a ), - sin( a ), cos( a ) );
		// what stands in the light's way round here, and how far in front (closest looks thickest round the middle, the first
		// right on it, so a thin rail isn't missed)
		float sr = clamp( shadowRadius * ( 2.8 - iz ), 2.0 * texel.x, 0.055 ), sum = 0.0, n = 0.0;
		for ( int i = 0; i < 8; i ++ ) {
			vec2 o = R * shDisk[ i ] * sr; float d = texture2D( shadowMap, c.xy + o ).r;
			if ( d < z + dot( g, o ) ) { sum += d - dot( g, o ); n += 1.0; }
		}
		if ( n < 0.5 ) return 1.0;
		float pen = clamp( shadowRadius * ( z - sum / n ) * ${f(K)}, 1.3 * texel.x, 0.055 );
		if ( n > 7.5 && pen < sr * 0.7 ) return 1.0 - shadowIntensity;
		float lit = 0.0;
		for ( int i = 8; i < 24; i ++ ) { vec2 o = R * shDisk[ i ] * pen; lit += step( z + dot( g, o ), texture2D( shadowMap, c.xy + o ).r ); }
		return mix( 1.0, lit / 16.0, shadowIntensity );
	}
`;

export function softShadows(r) {
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.BasicShadowMap; // (the plain depth, to measure how far in front things are)
  const C = THREE.ShaderChunk, src = C.shadowmap_pars_fragment;
  // the last of the three versions of getShadow in there
  const at = src.lastIndexOf('float getShadow('), end = src.indexOf('#endif', src.indexOf('return mix( 1.0, shadow, shadowIntensity );', at));
  if (at < 0 || end < at || !src.slice(at, end).includes('step( shadowCoord.z, depth )')) { console.warn('shadow shader not found'); return; }
  C.shadowmap_pars_fragment = src.slice(0, at) + GET.trim() + '\n\n\t' + src.slice(end);
}

// The middle of the beam on something close by. The light there is worked down before it falls on the surface, not after, so
// what the surface looks like (the paint, the slats, a label) stays in it; it used to come out as a plain white disc. From
// about 3 m on it's all the light there is, and round the middle it's hardly touched at any distance
export function closeUp() {
  const C = THREE.ShaderChunk, a = 'directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;';
  if (!C.lights_fragment_begin.includes(a)) { console.warn('spot light shader not found'); return; }
  C.lights_fragment_begin = C.lights_fragment_begin.replace(a, a + `
			{ float upA = min( 1.0, pow( 0.45 / max( 0.01, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) ), 1.15 ) ); // (paper and dials give back twice what concrete does)
			float upF = CU_FROM * upA, upO = CU_OVER * upA * upA, upE = max( directLight.color.r, max( directLight.color.g, directLight.color.b ) );
			float upX = max( upE - upF, 0.0 ), upK = ( min( upE, upF ) + upX / ( 1.0 + upX / upO ) ) / max( upE, 1e-4 );
			directLight.color *= mix( upK, 1.0, smoothstep( 2.2, 4.6, distance( spotLight.position, geometryPosition ) ) ); }`.replace(/CU_FROM/g, '4.5').replace('CU_OVER', '5.0'));
}

// everything the light falls on takes shadows, lamps, screens and glass too: a bright panel with no shadow across it
// looks as if it's in front of the shadow, and the shadow as if it's in the air
export function catchShadows(root) {
  root.traverse((o) => { if (o.isMesh && !o.name.startsWith('forest')) o.receiveShadow = true; });
}
