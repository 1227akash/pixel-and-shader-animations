export const COMPOSITE_VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const BLOOM_BRIGHT_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;

void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float mask = smoothstep(0.76, 1.05, lum);
  fragColor = vec4(c * mask, 1.0);
}
`;

export const BLOOM_BLUR_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uTexelOffset;

void main() {
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uTexelOffset * 1.3846).rgb * 0.316216;
  sum += texture(uTex, vUv - uTexelOffset * 1.3846).rgb * 0.316216;
  sum += texture(uTex, vUv + uTexelOffset * 3.2307).rgb * 0.070270;
  sum += texture(uTex, vUv - uTexelOffset * 3.2307).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSceneTex; // NEAREST-filtered pixel-art buffer
uniform sampler2D uBloomTex; // Soft glow buffer
uniform int uEnableBloom;
uniform float uLightingIntensity;

vec3 acesFilmic(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  // uSceneTex uses GL_NEAREST so every pixel art block stays razor sharp even at 4K!
  vec3 pixelCol = texture(uSceneTex, vUv).rgb;

  if (uEnableBloom == 1) {
    vec3 glow = texture(uBloomTex, vUv).rgb;
    pixelCol += glow * 0.28 * clamp(uLightingIntensity, 0.2, 1.8);
  }

  // Gentle cinematic filmic grade + subtle vignette
  vec3 graded = mix(pixelCol, acesFilmic(pixelCol * 1.08), 0.35);
  vec2 centered = vUv * 2.0 - 1.0;
  float vignette = 1.0 - dot(centered, centered) * 0.12;
  graded *= clamp(vignette, 0.72, 1.0);

  fragColor = vec4(graded, 1.0);
}
`;
