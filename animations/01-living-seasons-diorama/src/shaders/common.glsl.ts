export const GLSL_COMMON = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm4(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float bayer4(vec2 fragCoord) {
  int x = int(mod(floor(fragCoord.x), 4.0));
  int y = int(mod(floor(fragCoord.y), 4.0));
  int idx = y * 4 + x;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}

vec3 ditherMix(vec3 a, vec3 b, float t, vec2 fragCoord, float strength) {
  float threshold = bayer4(fragCoord) - 0.5;
  float d = clamp(t + threshold * strength, 0.0, 1.0);
  return mix(a, b, step(0.5, d) * 0.55 + d * 0.45);
}

float shorelineY(float x) {
  float cx = clamp(x, 0.0, 1.0);
  float baseSlope = 0.195 + 0.088 * pow(cx, 1.35);
  float gentleUndulation = 0.011 * sin(cx * 9.5 + 0.4) + 0.006 * cos(cx * 19.0 - 0.8);
  float rootMound = 0.068 * exp(-pow((cx - 0.84) / 0.18, 2.0));
  return baseSlope + gentleUndulation + rootMound;
}

vec2 branchSway(vec2 pos, float flex, float time, float windForce) {
  float heightFactor = max(0.0, pos.y - 0.24);
  float lateralReach = max(0.0, 0.85 - pos.x);
  float swayAmp = flex * heightFactor * (0.35 + lateralReach * 0.9);
  float phase = time * 1.35 + pos.x * 4.2 + pos.y * 2.1;
  float dx = (windForce * 0.012 + sin(phase) * 0.0045 * (0.5 + abs(windForce))) * swayAmp;
  float dy = cos(phase * 1.3) * 0.002 * swayAmp;
  return vec2(dx, dy);
}

float computeGroundShadow(vec2 uv, vec2 swingSeat, float foliageDensity, float time, float windForce, float softness) {
  // Canopy casts dappled shadow diagonally down-right from upper-left sun
  vec2 canopyCenter = vec2(0.70, 0.14);
  vec2 d = (uv - canopyCenter) / vec2(0.36, 0.16);
  float canopyEllipse = smoothstep(1.15 + softness * 0.25, 0.25, length(d));

  // Dappled light gaps shifting gently with wind
  vec2 rippleUv = uv * vec2(18.0, 26.0) - vec2(time * 0.25 + windForce * 0.4, time * 0.12);
  float dapple = fbm4(rippleUv);
  float gapMask = smoothstep(0.34, 0.68, dapple + (1.0 - foliageDensity) * 0.35);

  // Trunk base shadow
  vec2 td = (uv - vec2(0.88, 0.18)) / vec2(0.11, 0.07);
  float trunkShadow = smoothstep(1.05, 0.2, length(td));

  // Swing cast shadow projected onto the ground below-right of seat
  vec2 swingGround = vec2(swingSeat.x + 0.055, max(0.05, swingSeat.y - 0.21));
  vec2 sd = (uv - swingGround) / vec2(0.042, 0.014);
  float swingShadow = smoothstep(1.1, 0.25, length(sd)) * 0.65;

  float canopyOcc = canopyEllipse * mix(0.28, 0.85, foliageDensity) * (1.0 - gapMask * 0.68);
  return clamp(max(max(canopyOcc, trunkShadow * 0.78), swingShadow), 0.0, 0.82);
}
`;
