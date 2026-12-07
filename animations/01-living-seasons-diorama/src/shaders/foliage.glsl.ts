import { GLSL_COMMON } from './common.glsl.ts';

export const FOLIAGE_VERT = /* glsl */ `#version 300 es
precision highp float;

in vec2 aCorner;      // -1..1 quad corner
in vec2 aInstPos;
in float aRadius;
in float aDepthLayer;
in float aSeed;
in float aFallOrder;
in float aHueVar;
in float aSunExposure;

uniform float uTime;
uniform float uWindForce;
uniform float uFoliageGrowth;
uniform float uFoliageDensity;
uniform float uAspect;

out vec2 vLocal;
out float vDepthLayer;
out float vSeed;
out float vHueVar;
out float vSunExposure;
out float vSurvive;
out vec2 vWorldPos;

${GLSL_COMMON}

void main() {
  // Smooth seasonal leaf survival based on deterministic fallOrder vs foliageDensity
  float survive = smoothstep(aFallOrder - 0.08, aFallOrder + 0.08, uFoliageDensity * 1.06);
  // Spring bud growth scales clusters smoothly from 0.25 -> 1.0
  float growthScale = mix(0.28, 1.0, uFoliageGrowth) * smoothstep(0.0, 0.22, survive);

  // Branch sway + high-frequency leaf flutter
  vec2 bSway = branchSway(aInstPos, 0.28 + aDepthLayer * 0.08, uTime, uWindForce);
  float flutterPhase = uTime * (3.2 + aSeed * 2.5) + aInstPos.x * 16.0 + aInstPos.y * 12.0;
  vec2 flutter = vec2(
    sin(flutterPhase) * 0.0028 * (0.4 + abs(uWindForce)),
    cos(flutterPhase * 1.2) * 0.0018 * (0.4 + abs(uWindForce))
  );

  float r = aRadius * growthScale;
  // Keep pixel-art clusters circular in screen space by dividing X offset by aspect
  vec2 offset = vec2(aCorner.x / max(0.5, uAspect), aCorner.y) * r;
  vec2 pos = aInstPos + bSway + flutter + offset;

  vLocal = aCorner;
  vDepthLayer = aDepthLayer;
  vSeed = aSeed;
  vHueVar = aHueVar;
  vSunExposure = aSunExposure;
  vSurvive = survive;
  vWorldPos = pos;

  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const FOLIAGE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vLocal;
in float vDepthLayer;
in float vSeed;
in float vHueVar;
in float vSunExposure;
in float vSurvive;
in vec2 vWorldPos;

out vec4 fragColor;

uniform vec2 uResolution;
uniform float uAutumnShift;
uniform float uSpringWeight;
uniform float uSnowCover;
uniform float uSunIntensity;
uniform vec3 uLeafHighlight;
uniform vec3 uLeafMid;
uniform vec3 uLeafShadow;
uniform vec3 uLeafAlt;
uniform vec3 uSnowColor;

${GLSL_COMMON}

void main() {
  if (vSurvive < 0.05) discard;

  vec2 px = floor(vWorldPos * uResolution);

  // Sculpt organic multi-lobed pixel-art leaf cluster silhouette (NOT a plain circle!)
  vec2 p = vLocal;
  float ang = atan(p.y, p.x);
  float lobes = 0.17 * cos(ang * 5.0 + vSeed * 19.0) + 0.09 * sin(ang * 9.0 - vSeed * 11.0);
  float pixelSpeck = hash21(px + floor(vSeed * 64.0));
  float dist = length(p) - lobes - (pixelSpeck - 0.5) * 0.14;

  if (dist > 0.72) discard;

  // Inner sub-leaf pixel texture + directional sunlight from upper-left (-0.7, +0.7)
  float sunDot = clamp((-p.x * 0.65 + p.y * 0.75) * 0.5 + 0.5, 0.0, 1.0);
  float innerPattern = vnoise(p * 4.5 + vec2(vSeed * 23.0, vHueVar * 17.0));
  float light = clamp(
    sunDot * 0.52 + vSunExposure * 0.36 + (innerPattern - 0.45) * 0.35 + (pixelSpeck - 0.5) * 0.14,
    0.0,
    1.0
  );
  light *= (0.82 + 0.18 * uSunIntensity);

  // Per-cluster seasonal palette variation (spring blossoms, autumn amber/crimson variation)
  vec3 baseHi = uLeafHighlight;
  vec3 baseMid = uLeafMid;
  vec3 baseSh = uLeafShadow;

  // Spring subtle cherry/apple blossom accents on scattered outer clusters
  float blossomMask = step(0.86, vHueVar) * uSpringWeight;
  baseHi = mix(baseHi, uLeafAlt * 1.08, blossomMask);
  baseMid = mix(baseMid, uLeafAlt * 0.90, blossomMask * 0.85);

  // Autumn heterogeneous leaf tinting (some clusters stay gold while neighbors turn crimson)
  float autoBias = clamp((vHueVar - 0.32) * 1.45, 0.0, 1.0) * uAutumnShift;
  baseHi = mix(baseHi, mix(uLeafHighlight, uLeafAlt * 1.15, autoBias * 0.55), uAutumnShift);
  baseMid = mix(baseMid, mix(uLeafMid, uLeafAlt, autoBias), uAutumnShift);

  // 3-stop Bayer-dithered pixel-art leaf shading
  vec3 col = light < 0.45
    ? ditherMix(baseSh, baseMid, light / 0.45, px, 0.55)
    : ditherMix(baseMid, baseHi, (light - 0.45) / 0.55, px, 0.55);

  // Subtle upward snow/frost dusting on surviving late-autumn / winter buds
  float topFrost = smoothstep(-0.1, 0.6, p.y) * smoothstep(0.35, 0.95, uSnowCover);
  col = mix(col, uSnowColor, topFrost * 0.75);

  fragColor = vec4(col, 1.0);
}
`;
