import { GLSL_COMMON } from './common.glsl.ts';

export const LIGHTING_VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const LIGHTING_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform vec2 uResolution;
uniform vec2 uSunPos;
uniform float uTime;
uniform float uWindForce;
uniform float uSunIntensity;
uniform float uLightingIntensity;
uniform float uFoliageDensity;
uniform float uFogDensity;
uniform float uColorTemperature;
uniform vec3 uSunbeamColor;
uniform vec3 uFogColor;
uniform vec3 uAmbientTint;
uniform int uGodRaySamples;

${GLSL_COMMON}

void main() {
  vec2 px = floor(vUv * uResolution);
  vec2 uv = (px + 0.5) / uResolution;
  vec3 baseCol = texture(uSceneTex, uv).rgb;

  // Radial volumetric god rays marching toward upper-left sun
  vec2 delta = (uv - uSunPos);
  int samples = max(4, uGodRaySamples);
  vec2 stepVec = delta / float(samples) * 0.88;

  // Slight animated shimmer as leaves flutter in the wind
  float beamNoise = 0.85 + 0.15 * sin(atan(delta.y, delta.x) * 24.0 + uTime * 1.4 + uWindForce * 1.8);

  vec2 sampleUv = uv;
  float illuminationDecay = 1.0;
  float scatter = 0.0;

  // Bayer-jittered ray start removes banding cleanly in pixel art
  sampleUv -= stepVec * bayer4(px);

  for (int i = 0; i < 24; i++) {
    if (i >= samples) break;
    sampleUv -= stepVec;
    vec3 sCol = texture(uSceneTex, clamp(sampleUv, 0.002, 0.998)).rgb;
    float lum = dot(sCol, vec3(0.299, 0.587, 0.114));
    // Only bright sky gaps transmit sunbeams; foliage/branches occlude them!
    float skyTransmit = smoothstep(0.60, 0.90, lum);
    scatter += skyTransmit * illuminationDecay;
    illuminationDecay *= 0.91;
  }

  scatter = (scatter / float(samples)) * beamNoise;

  // Distance falloff & foliage-gap contrast
  float distFalloff = exp(-length(delta) * 1.35);
  float canopyGapBoost = mix(0.45, 1.25, uFoliageDensity);
  float rayStrength = scatter * distFalloff * uSunIntensity * uLightingIntensity * canopyGapBoost * 0.72;

  vec3 col = baseCol + uSunbeamColor * rayStrength;

  // Subtle depth-based atmospheric fog (stronger near distant horizon & winter)
  float horizonBand = exp(-pow((uv.y - 0.42) / 0.19, 2.0));
  float mistWave = 0.85 + 0.15 * sin(uv.x * 8.0 - uTime * 0.25);
  float fogAmt = clamp(uFogDensity * (0.28 * horizonBand * mistWave + 0.06), 0.0, 0.42);
  col = mix(col, uFogColor, fogAmt);

  // Subtle seasonal color temperature tint
  vec3 warmShift = vec3(1.04, 1.00, 0.94);
  vec3 coolShift = vec3(0.93, 0.98, 1.06);
  vec3 tempGain = uColorTemperature >= 0.0
    ? mix(vec3(1.0), warmShift, uColorTemperature * 0.55)
    : mix(vec3(1.0), coolShift, -uColorTemperature * 0.55);
  col *= tempGain;
  col = mix(col, col * uAmbientTint, 0.12);

  fragColor = vec4(col, 1.0);
}
`;
