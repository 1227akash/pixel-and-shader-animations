import { GLSL_COMMON } from './common.glsl.ts';

export const SKY_MOUNTAINS_VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const SKY_MOUNTAINS_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uWindForce;
uniform vec2 uSunPos;
uniform float uSunIntensity;
uniform float uSnowCover;
uniform float uFogDensity;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uSunColor;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform vec3 uMountainFar;
uniform vec3 uMountainMid;
uniform vec3 uDistantForest;
uniform vec3 uFogColor;
uniform vec3 uSnowColor;
uniform vec3 uSnowShadow;

${GLSL_COMMON}

float mountainHeight(float x, float seedOffset, float base, float amp) {
  float n1 = vnoise(vec2(x * 3.4 + seedOffset, seedOffset * 0.7));
  float n2 = vnoise(vec2(x * 8.2 + seedOffset * 1.9, 2.3));
  float n3 = vnoise(vec2(x * 19.0 + seedOffset * 3.1, 5.7));
  float ridge = 1.0 - abs(n1 * 2.0 - 1.0);
  return base + amp * (ridge * 0.62 + n2 * 0.28 + n3 * 0.10);
}

void main() {
  vec2 px = floor(vUv * uResolution);
  vec2 uv = (px + 0.5) / uResolution;
  float aspect = uResolution.x / max(1.0, uResolution.y);

  // 1. Multi-stop Bayer-dithered pixel art sky
  float skyT = clamp((uv.y - 0.36) / 0.64, 0.0, 1.0);
  vec3 skyCol = skyT < 0.48
    ? ditherMix(uSkyHorizon, uSkyMid, skyT / 0.48, px, 0.42)
    : ditherMix(uSkyMid, uSkyTop, (skyT - 0.48) / 0.52, px, 0.42);

  // 2. Solar glow & crisp pixel sun disc
  vec2 sunDelta = (uv - uSunPos) * vec2(aspect, 1.0);
  float sunDist = length(sunDelta);
  float sunDisc = smoothstep(0.044, 0.036, sunDist);
  float sunHalo = exp(-sunDist * 7.5) * 0.45 * uSunIntensity;
  float sunAura = exp(-sunDist * 2.6) * 0.18 * uSunIntensity;
  skyCol += uSunColor * (sunHalo + sunAura);
  skyCol = mix(skyCol, uSunColor * 1.15, sunDisc * clamp(uSunIntensity, 0.45, 1.1));

  // 3. Drifting layered pixel-art clouds
  if (uv.y > 0.44) {
    float cloudDrift = uTime * (0.0045 + 0.002 * abs(uWindForce));
    vec2 cUv = vec2(uv.x * 2.8 - cloudDrift, uv.y * 5.2);
    float cShape = fbm4(cUv) * 0.72 + fbm4(cUv * 2.1 + vec2(4.2, 1.8)) * 0.28;
    float altMask = smoothstep(0.46, 0.62, uv.y) * smoothstep(0.98, 0.80, uv.y);
    float cloudVal = (cShape - 0.50) * altMask * 2.3;
    if (cloudVal > 0.02) {
      float litSample = fbm4(cUv + vec2(-0.12, 0.14));
      float shade = clamp(0.55 + (cShape - litSample) * 2.8 + (uv.y - 0.55) * 0.6, 0.0, 1.0);
      vec3 cloudCol = ditherMix(uCloudShade, uCloudLit, shade, px, 0.50);
      float cloudAlpha = smoothstep(0.02, 0.22, cloudVal) * 0.88;
      skyCol = mix(skyCol, cloudCol, cloudAlpha);
    }
  }

  vec3 col = skyCol;

  // 4. Far Mountain Range (with snow caps & atmospheric depth)
  float valleyDip = 1.0 - 0.35 * exp(-pow((uv.x - 0.48) / 0.22, 2.0));
  float farH = mountainHeight(uv.x, 11.4, 0.43, 0.23 * valleyDip);
  if (uv.y < farH) {
    float slopeNoise = fbm4(uv * vec2(22.0, 34.0) + vec2(3.1, 1.2));
    float ridgeLight = clamp((uv.y - (farH - 0.08)) * 9.0 + slopeNoise * 0.45, 0.0, 1.0);
    vec3 farCol = ditherMix(uMountainFar * 0.84, uMountainFar * 1.12, ridgeLight, px, 0.35);

    // Snow-capped peaks (subtle year-round on highest tips, expanding fully in Winter)
    float snowLine = mix(0.60, 0.44, uSnowCover);
    float snowAmt = smoothstep(snowLine, snowLine + 0.055, uv.y + slopeNoise * 0.035);
    if (snowAmt > 0.01) {
      vec3 peakSnow = ditherMix(uSnowShadow, uSnowColor, ridgeLight, px, 0.4);
      farCol = mix(farCol, mix(peakSnow, uFogColor, 0.38), snowAmt * 0.85);
    }
    col = mix(farCol, uFogColor, 0.22 + uFogDensity * 0.35);
  }

  // 5. Mid Mountain Range
  float midH = mountainHeight(uv.x, 29.7, 0.395, 0.145 * (0.8 + 0.4 * sin(uv.x * 3.1)));
  if (uv.y < midH) {
    float detail = fbm4(uv * vec2(32.0, 42.0) + vec2(8.7, 4.1));
    float shade = clamp(detail * 0.75 + (uv.y - 0.39) * 3.5, 0.0, 1.0);
    vec3 midCol = ditherMix(uMountainMid * 0.80, uMountainMid * 1.12, shade, px, 0.42);
    float midSnowLine = mix(0.58, 0.405, uSnowCover);
    float midSnow = smoothstep(midSnowLine, midSnowLine + 0.04, uv.y + detail * 0.03) * uSnowCover;
    midCol = mix(midCol, ditherMix(uSnowShadow, uSnowColor, shade, px, 0.35), midSnow * 0.88);
    col = mix(midCol, uFogColor, 0.12 + uFogDensity * 0.25);
  }

  // 6. Distant organic conifer/forest silhouettes along far lake shore
  float forestMacro = fbm4(vec2(uv.x * 16.0, 3.7));
  float pineNoise = vnoise(vec2(uv.x * 105.0, 7.3));
  float pineVar = vnoise(vec2(uv.x * 47.0 + pineNoise * 2.0, 1.9));
  float forestTop = 0.386 + 0.010 * forestMacro + 0.026 * pineNoise * pineVar;
  if (uv.y < forestTop && uv.y >= 0.378) {
    float treeShade = vnoise(vec2(uv.x * 120.0, uv.y * 120.0));
    vec3 fCol = ditherMix(uDistantForest * 0.78, uDistantForest * 1.15, treeShade, px, 0.45);
    // Frosted pine tips in winter
    float frost = smoothstep(0.395, 0.425, uv.y) * uSnowCover * 0.75;
    fCol = mix(fCol, uSnowColor, frost);
    col = mix(fCol, uFogColor, uFogDensity * 0.22);
  }

  fragColor = vec4(col, 1.0);
}
`;
