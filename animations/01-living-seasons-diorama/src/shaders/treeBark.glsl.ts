import { GLSL_COMMON } from './common.glsl.ts';

export const TREE_BARK_VERT = /* glsl */ `#version 300 es
precision highp float;

in vec2 aPosition;
in vec2 aTexCoord;
in vec2 aNormal;
in float aBranchDepth;
in float aAO;

uniform float uTime;
uniform float uWindForce;

out vec2 vTexCoord;
out vec2 vNormal;
out float vBranchDepth;
out float vAO;
out vec2 vWorldPos;

${GLSL_COMMON}

void main() {
  float flex = clamp(aBranchDepth * 0.55, 0.0, 0.42);
  vec2 sway = branchSway(aPosition, flex, uTime, uWindForce);
  vec2 pos = aPosition + sway;
  vWorldPos = pos;
  vTexCoord = aTexCoord;
  vNormal = aNormal;
  vBranchDepth = aBranchDepth;
  vAO = aAO;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const TREE_BARK_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vTexCoord;
in vec2 vNormal;
in float vBranchDepth;
in float vAO;
in vec2 vWorldPos;

out vec4 fragColor;

uniform vec2 uResolution;
uniform vec2 uSunPos;
uniform vec3 uBarkLight;
uniform vec3 uBarkMid;
uniform vec3 uBarkDark;
uniform vec3 uGrassMid;
uniform vec3 uSnowColor;
uniform vec3 uSnowShadow;
uniform float uSnowCover;
uniform float uSunIntensity;

${GLSL_COMMON}

void main() {
  vec2 px = floor(vWorldPos * uResolution);

  // Cylindrical bark profile across ribbon width (u in 0..1)
  float across = vTexCoord.x * 2.0 - 1.0;
  float cylZ = sqrt(max(0.05, 1.0 - across * across));
  // vNormal already points outward per edge (top vs bottom on horizontal limbs, left vs right on trunk)
  vec2 nrm = normalize(vNormal);

  // Procedural vertical bark fissures & gnarled grain ridges
  float barkFreq = mix(24.0, 42.0, vBranchDepth);
  float warp = fbm4(vec2(vTexCoord.x * 6.0, vTexCoord.y * 14.0)) * 0.35;
  float ridges = vnoise(vec2((vTexCoord.x + warp) * barkFreq * 0.45, vTexCoord.y * 18.0));
  float fineGrain = hash21(floor(vec2(vTexCoord.x * 36.0, vTexCoord.y * 140.0)));

  // Directional sunlight from upper-left sun
  vec2 toSun = normalize(uSunPos - vWorldPos);
  float ndotl = dot(normalize(vec3(nrm, cylZ)), normalize(vec3(toSun, 0.55)));
  float light = clamp(ndotl * 0.65 + 0.42 + (ridges - 0.5) * 0.42 + (fineGrain - 0.5) * 0.16, 0.0, 1.0);
  light *= vAO * (0.85 + 0.15 * uSunIntensity);

  // 3-stop Bayer-dithered pixel-art bark shading
  vec3 barkCol = light < 0.48
    ? ditherMix(uBarkDark, uBarkMid, light / 0.48, px, 0.52)
    : ditherMix(uBarkMid, uBarkLight, (light - 0.48) / 0.52, px, 0.52);

  // Subtle moss pockets near base roots & shaded upper forks (suppressed in winter snow)
  float mossNoise = fbm4(vec2(vTexCoord.x * 8.0 + 2.1, vTexCoord.y * 16.0));
  float nearRoots = smoothstep(0.38, 0.22, vWorldPos.y);
  float mossAmt = smoothstep(0.56, 0.76, mossNoise) * (0.25 + 0.65 * nearRoots) * (1.0 - uSnowCover * 0.85);
  barkCol = mix(barkCol, uGrassMid * 0.78, mossAmt * 0.72);

  // Snow accumulation strictly on upward-facing branch surfaces (nrm.y > 0.28)
  // Vertical trunk (nrm.y ~ 0) stays rich dark winter bark with subtle frost crevices
  float upward = smoothstep(0.28, 0.78, nrm.y);
  float snowNoise = vnoise(vec2(vTexCoord.x * 14.0, vTexCoord.y * 32.0));
  float snowMask = upward * smoothstep(0.25, 0.85, uSnowCover + (snowNoise - 0.5) * 0.30);
  // Subtle frost highlight on windward trunk crevices only
  float trunkFrost = smoothstep(0.55, 0.95, uSnowCover) * smoothstep(0.68, 0.90, ridges) * 0.22;
  snowMask = max(snowMask, trunkFrost);
  if (snowMask > 0.05) {
    vec3 snowCol = ditherMix(uSnowShadow, uSnowColor, clamp(light + 0.25, 0.0, 1.0), px, 0.4);
    barkCol = mix(barkCol, snowCol, smoothstep(0.05, 0.45, snowMask));
  }

  fragColor = vec4(barkCol, 1.0);
}
`;
