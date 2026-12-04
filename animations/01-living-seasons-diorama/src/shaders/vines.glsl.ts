import { GLSL_COMMON } from './common.glsl.ts';

export const VINES_VERT = /* glsl */ `#version 300 es
precision highp float;

in vec2 aPosition;
in float aU;
in float aT;
in float aSeed;
in float aWidth;

uniform float uTime;
uniform float uWindForce;

out float vU;
out float vT;
out float vSeed;
out vec2 vWorldPos;

${GLSL_COMMON}

void main() {
  // Follow parent branch sway at attachment + independent traveling vine wave
  vec2 anchorSway = branchSway(aPosition, 0.24, uTime, uWindForce);
  float wave = sin(uTime * (2.1 + aSeed * 1.4) - aT * 4.8 + aSeed * 9.0);
  float windPush = uWindForce * 0.024 * pow(aT, 1.35);
  float swayX = windPush + wave * 0.011 * aT * (0.45 + 0.65 * abs(uWindForce));
  float swayY = abs(swayX) * 0.12 * aT;

  vec2 pos = aPosition + anchorSway + vec2(swayX, swayY);
  vU = aU;
  vT = aT;
  vSeed = aSeed;
  vWorldPos = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const VINES_FRAG = /* glsl */ `#version 300 es
precision highp float;

in float vU;
in float vT;
in float vSeed;
in vec2 vWorldPos;

out vec4 fragColor;

uniform vec2 uResolution;
uniform float uFoliageDensity;
uniform float uSnowCover;
uniform vec3 uLeafMid;
uniform vec3 uLeafShadow;
uniform vec3 uLeafHighlight;
uniform vec3 uBarkMid;
uniform vec3 uSnowColor;

${GLSL_COMMON}

void main() {
  vec2 px = floor(vWorldPos * uResolution);
  // Thin out hanging leaves in deep winter, leaving subtle bare woody tendril
  float leafPresence = smoothstep(0.08, 0.55, uFoliageDensity);
  float leafNode = sin(vT * 36.0 + vSeed * 14.0);
  float across = abs(vU - 0.5) * 2.0;

  if (across > 0.68 && (leafNode < 0.15 || leafPresence < 0.2)) {
    discard;
  }

  vec3 vineStem = mix(uBarkMid, uLeafShadow, leafPresence * 0.7);
  vec3 leafCol = ditherMix(uLeafShadow, uLeafHighlight, clamp(0.45 + leafNode * 0.35, 0.0, 1.0), px, 0.45);
  vec3 col = mix(vineStem, leafCol, step(0.1, leafNode) * leafPresence);
  col = mix(col, uSnowColor, uSnowCover * 0.35 * (1.0 - vT * 0.4));

  fragColor = vec4(col, 1.0);
}
`;
