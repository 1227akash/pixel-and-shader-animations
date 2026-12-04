import { GLSL_COMMON } from './common.glsl.ts';

export const WATER_VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const WATER_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uBackdropTex;
uniform vec2 uResolution;
uniform float uTime;
uniform float uWindForce;
uniform float uWaterChoppiness;
uniform float uFarShoreY;
uniform vec2 uSunPos;
uniform float uSunIntensity;
uniform float uShoreIce;
uniform float uSnowCover;
uniform int uRippleOctaves;
uniform int uEnableReflection;

uniform vec3 uWaterDeep;
uniform vec3 uWaterShallow;
uniform vec3 uWaterHighlight;
uniform vec3 uFogColor;
uniform vec3 uSnowColor;

${GLSL_COMMON}

void main() {
  vec2 px = floor(vUv * uResolution);
  vec2 uv = (px + 0.5) / uResolution;

  float nearShore = shorelineY(uv.x);
  if (uv.y < nearShore || uv.y > uFarShoreY) {
    discard;
  }

  float waterSpan = max(0.02, uFarShoreY - nearShore);
  float shoreT = clamp((uv.y - nearShore) / waterSpan, 0.0, 1.0); // 0 = near bank, 1 = far shore
  float distFromNear = uv.y - nearShore;

  // Multi-frequency non-repeating wave ripples (scaled by perspective depth)
  float persp = mix(1.0, 2.8, shoreT);
  float speed = 0.9 + 0.65 * abs(uWindForce);
  float chop = 0.6 + uWaterChoppiness * 0.8 + abs(uWindForce) * 0.35;

  float w1 = sin(uv.x * 46.0 + uv.y * 120.0 * persp - uTime * 2.1 * speed);
  float w2 = cos(uv.x * 78.0 - uv.y * 165.0 * persp + uTime * 1.65 * speed);
  float waveSum = w1 * 0.58 + w2 * 0.42;

  if (uRippleOctaves >= 3) {
    float w3 = vnoise(vec2(uv.x * 38.0 + uTime * 0.6 * uWindForce, uv.y * 140.0 - uTime * 1.2)) * 2.0 - 1.0;
    waveSum = waveSum * 0.72 + w3 * 0.28;
  }
  if (uRippleOctaves >= 4) {
    float w4 = sin(uv.x * 135.0 + uv.y * 290.0 - uTime * 3.1) * 0.16;
    waveSum += w4;
  }

  // Depth-based turquoise/emerald water gradient
  float depthFactor = smoothstep(0.0, 0.45, shoreT) * (1.0 - smoothstep(0.75, 1.0, shoreT) * 0.35);
  vec3 waterBase = ditherMix(uWaterShallow, uWaterDeep, depthFactor, px, 0.35);

  // Sample real-time distorted reflection of sky, mountains, tree, and swing
  vec3 col = waterBase;
  if (uEnableReflection == 1) {
    float reflY = uFarShoreY + (uFarShoreY - uv.y) * 1.15;
    float distortX = waveSum * 0.014 * chop * (1.0 - shoreT * 0.5);
    float distortY = w2 * 0.009 * chop;
    // Quantize reflection coordinates slightly to preserve crisp pixel-art waves
    vec2 reflUv = vec2(clamp(uv.x + distortX, 0.01, 0.99), clamp(reflY + distortY, uFarShoreY + 0.005, 0.99));
    reflUv = (floor(reflUv * uResolution) + 0.5) / uResolution;
    vec3 reflCol = texture(uBackdropTex, reflUv).rgb;

    float fresnel = mix(0.26, 0.62, pow(shoreT, 0.65));
    col = mix(waterBase, reflCol * 0.86, fresnel);
  }

  // Sun-path animated pixel-art sparkle glints across wave crests
  float sunAlign = exp(-pow((uv.x - (uSunPos.x + 0.06)) / 0.18, 2.0));
  float crest = waveSum * 0.5 + 0.5;
  float glintNoise = hash21(vec2(floor(px.x / 2.0), px.y + floor(uTime * 5.0)));
  float sparkleMask = smoothstep(0.68, 0.92, crest) * sunAlign * step(0.84, glintNoise);
  float broadSheen = smoothstep(0.55, 0.85, crest) * sunAlign * 0.24;
  col = mix(col, uWaterHighlight, clamp((broadSheen + sparkleMask * 0.95) * uSunIntensity, 0.0, 1.0));

  // Gentle shoreline foam & lapping wavelets along near bank
  float rippleBand = sin(distFromNear * 340.0 - uTime * 2.8 + vnoise(vec2(uv.x * 24.0, uTime * 0.4)) * 4.0);
  float nearFoam = smoothstep(0.014, 0.001, distFromNear) * smoothstep(0.15, 0.75, rippleBand);
  col = mix(col, uWaterHighlight * 0.95, nearFoam * 0.65);

  // Far shoreline soft mist/reflection edge
  float farEdge = smoothstep(0.92, 1.0, shoreT);
  col = mix(col, mix(uWaterDeep, uFogColor, 0.45), farEdge * 0.5);

  // Winter thin shoreline ice shelf
  if (uShoreIce > 0.05) {
    float iceNoise = fbm4(uv * vec2(22.0, 48.0) + vec2(3.3, 1.7));
    float iceReach = mix(0.005, 0.048, uShoreIce) * (0.55 + 0.8 * iceNoise);
    if (distFromNear < iceReach) {
      float iceEdge = smoothstep(iceReach, iceReach - 0.007, distFromNear);
      float iceCrack = smoothstep(0.45, 0.55, abs(vnoise(uv * vec2(45.0, 90.0)) - 0.5) * 2.0);
      vec3 iceCol = ditherMix(mix(uWaterShallow, uSnowColor, 0.55), uSnowColor, 0.45 + 0.4 * iceCrack, px, 0.35);
      col = mix(col, iceCol, iceEdge * 0.78 * smoothstep(0.05, 0.35, uShoreIce));
    }
  }

  fragColor = vec4(col, 1.0);
}
`;
