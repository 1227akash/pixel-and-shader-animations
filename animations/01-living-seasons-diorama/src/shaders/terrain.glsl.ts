import { GLSL_COMMON } from './common.glsl.ts';

export const TERRAIN_VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const TERRAIN_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uWindForce;
uniform vec2 uSwingSeat;
uniform float uFoliageDensity;
uniform float uShadowSoftness;
uniform float uFallenLeafCover;
uniform float uFlowerBloom;
uniform float uSnowCover;
uniform float uSnowMelt;
uniform float uSunIntensity;

uniform vec3 uGrassTip;
uniform vec3 uGrassMid;
uniform vec3 uGrassShadow;
uniform vec3 uSoilColor;
uniform vec3 uSnowColor;
uniform vec3 uSnowShadow;
uniform vec3 uLeafHighlight;
uniform vec3 uLeafAlt;
uniform vec3 uAmbientTint;

${GLSL_COMMON}

void main() {
  vec2 px = floor(vUv * uResolution);
  vec2 uv = (px + 0.5) / uResolution;

  float shore = shorelineY(uv.x);
  if (uv.y > shore) discard;

  float depthFromShore = shore - uv.y;
  float shoreBankThickness = 0.015 + 0.006 * vnoise(vec2(uv.x * 24.0, 3.1));

  // Base meadow mottled grass texture
  float macro = fbm4(uv * vec2(12.0, 22.0));
  float micro = hash21(px);
  float grassTone = clamp(macro * 0.72 + micro * 0.28 - depthFromShore * 0.65, 0.0, 1.0);

  vec3 col = grassTone < 0.45
    ? ditherMix(uGrassShadow, uGrassMid, grassTone / 0.45, px, 0.55)
    : ditherMix(uGrassMid, uGrassTip, (grassTone - 0.45) / 0.55, px, 0.55);

  // Shoreline earthen bank & mossy pebbles where grass meets lake
  if (depthFromShore < shoreBankThickness) {
    float bankT = smoothstep(0.0, shoreBankThickness, depthFromShore);
    float pebble = hash21(floor(px * 0.5));
    vec3 bankCol = ditherMix(uSoilColor * 0.78, uSoilColor * 1.12, pebble, px, 0.45);
    col = mix(bankCol, col, smoothstep(0.35, 0.95, bankT));
  }

  // Scattered wildflower pixels in Spring & Summer
  if (uFlowerBloom > 0.05 && depthFromShore > shoreBankThickness * 0.8) {
    float flCell = hash21(floor(px / 2.0));
    float flCluster = vnoise(uv * vec2(26.0, 42.0));
    if (flCell > 0.965 - 0.03 * uFlowerBloom && flCluster > 0.46) {
      float pick = fract(flCell * 37.0);
      vec3 flowerCol = pick < 0.33
        ? vec3(0.98, 0.88, 0.42)   // buttercup yellow
        : pick < 0.66
          ? vec3(0.96, 0.66, 0.78) // wild pink
          : vec3(0.82, 0.78, 0.98); // lavender/white
      col = mix(col, flowerCol, smoothstep(0.05, 0.4, uFlowerBloom));
    }
  }

  // Accumulated fallen autumn leaves scattered across grass & roots
  if (uFallenLeafCover > 0.04) {
    float leafPatch = fbm4(uv * vec2(18.0, 32.0) + vec2(4.5, 9.1));
    float speck = hash21(px + vec2(7.0, 13.0));
    float leafAmt = smoothstep(0.55 - 0.35 * uFallenLeafCover, 0.78, leafPatch * 0.7 + speck * 0.45);
    if (leafAmt > 0.1) {
      vec3 fallenCol = mix(uLeafHighlight, uLeafAlt, step(0.45, speck));
      col = mix(col, fallenCol, leafAmt * uFallenLeafCover * 0.88);
    }
  }

  // Dynamic dappled canopy + trunk + animated swing shadow projected onto ground
  float shadow = computeGroundShadow(uv, uSwingSeat, uFoliageDensity, uTime, uWindForce, uShadowSoftness);
  vec3 shadowTint = mix(vec3(0.28, 0.35, 0.45), uGrassShadow * 0.85, 0.5);
  col = mix(col, col * shadowTint, shadow * (0.65 + 0.25 * uSunIntensity));

  // Winter snow accumulation & Spring snow melt patches
  if (uSnowCover > 0.02) {
    float snowNoise = fbm4(uv * vec2(15.0, 28.0) + vec2(1.9, 6.4));
    float meltFactor = mix(0.0, 0.25, uSnowMelt);
    float threshold = 1.0 - uSnowCover * 1.15 + meltFactor;
    float snowMask = smoothstep(threshold - 0.14, threshold + 0.10, snowNoise);
    if (snowMask > 0.02) {
      float snowShade = clamp(0.62 + (micro - 0.5) * 0.22 - shadow * 0.45, 0.0, 1.0);
      vec3 snowCol = ditherMix(uSnowShadow, uSnowColor, snowShade, px, 0.42);
      col = mix(col, snowCol, snowMask);
    }
  }

  col *= mix(vec3(1.0), uAmbientTint, 0.2);
  fragColor = vec4(col, 1.0);
}
`;
