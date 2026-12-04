import { GLSL_COMMON } from './common.glsl.ts';

export const GRASS_VERT = /* glsl */ `#version 300 es
precision highp float;

in vec2 aCorner; // x: -1..1, y: 0..1
in vec2 aInstPos;
in float aHeight;
in float aWidth;
in float aSeed;
in float aFlowerHue;
in float aKind; // 0 = grass, 1 = flower, 2 = reed

uniform float uTime;
uniform float uWindForce;
uniform float uSnowCover;

out vec2 vLocal;
out float vSeed;
out float vFlowerHue;
out float vKind;
out vec2 vWorldPos;

${GLSL_COMMON}

void main() {
  // Traveling wind wave across foreground meadow
  float wave = sin(uTime * 2.2 - aInstPos.x * 14.0 + aInstPos.y * 8.0 + aSeed * 5.0);
  float bend = (uWindForce * 0.011 + wave * 0.0055 * (0.35 + abs(uWindForce))) * pow(aCorner.y, 1.4);
  // Snow gently weighs down & buries meadow grass while reeds remain taller
  float bury = smoothstep(0.25, 0.95, uSnowCover) * (1.0 - step(1.5, aKind) * 0.65);
  float h = aHeight * mix(1.0, 0.32, bury);
  float taper = 1.0 - aCorner.y * 0.85;

  vec2 pos = aInstPos + vec2(aCorner.x * aWidth * taper + bend, aCorner.y * h);
  vLocal = aCorner;
  vSeed = aSeed;
  vFlowerHue = aFlowerHue;
  vKind = aKind;
  vWorldPos = pos;

  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const GRASS_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vLocal;
in float vSeed;
in float vFlowerHue;
in float vKind;
in vec2 vWorldPos;

out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uWindForce;
uniform vec2 uSwingSeat;
uniform float uFoliageDensity;
uniform float uShadowSoftness;
uniform float uFlowerBloom;
uniform float uSnowCover;
uniform float uSunIntensity;
uniform vec3 uGrassTip;
uniform vec3 uGrassMid;
uniform vec3 uGrassShadow;
uniform vec3 uBarkMid;
uniform vec3 uSnowColor;

${GLSL_COMMON}

void main() {
  vec2 px = floor(vWorldPos * uResolution);
  vec3 col = mix(uGrassShadow, uGrassTip, clamp(vLocal.y * 0.9 + vSeed * 0.25, 0.0, 1.0));

  // Shoreline reeds (warm cattail/reed tint in autumn/winter)
  if (vKind > 1.5) {
    col = mix(uGrassMid, mix(uBarkMid, vec3(0.76, 0.64, 0.42), 0.55), smoothstep(0.55, 0.95, vLocal.y));
  } else if (vKind > 0.5 && vLocal.y > 0.72 && uFlowerBloom > 0.08) {
    // Wildflower petals at tip
    vec3 fCol = vFlowerHue < 0.33
      ? vec3(0.98, 0.88, 0.42)
      : vFlowerHue < 0.66
        ? vec3(0.98, 0.65, 0.78)
        : vec3(0.88, 0.86, 1.0);
    col = mix(col, fCol, smoothstep(0.08, 0.45, uFlowerBloom));
  }

  // Receive dynamic dappled tree & swing shadows
  float shadow = computeGroundShadow(vWorldPos, uSwingSeat, uFoliageDensity, uTime, uWindForce, uShadowSoftness);
  col *= mix(1.0, 0.55, shadow * (0.65 + 0.25 * uSunIntensity));

  // Seamless winter snow blending across grass blades (reeds keep subtle dry tips)
  float snowBlend = smoothstep(0.15, 0.85, uSnowCover) * mix(0.92, 0.45, step(1.5, vKind));
  float bladeSnow = clamp(snowBlend * (0.45 + 0.55 * vLocal.y), 0.0, 1.0);
  vec3 snowTone = mix(uSnowColor * 0.82, uSnowColor, vLocal.y);
  col = mix(col, snowTone * mix(1.0, 0.72, shadow), bladeSnow);

  fragColor = vec4(col, 1.0);
}
`;
