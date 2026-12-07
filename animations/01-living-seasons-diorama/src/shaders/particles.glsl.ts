export const PARTICLES_VERT = /* glsl */ `#version 300 es
precision highp float;

in vec2 aCorner; // -1..1
in vec2 aInstPos;
in float aSize;
in float aType;
in float aAlpha;
in float aHueShift;
in float aPhase;
in float aSpin;

uniform vec2 uResolution;

out vec2 vLocal;
out float vType;
out float vAlpha;
out float vHueShift;
out float vPhase;

void main() {
  // Snap center to pixel grid for crisp pixel-art motion
  vec2 pxSize = aSize / uResolution;
  vec2 pos = aInstPos + aCorner * pxSize;

  vLocal = aCorner;
  vType = aType;
  vAlpha = aAlpha;
  vHueShift = aHueShift;
  vPhase = aPhase;

  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const PARTICLES_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vLocal;
in float vType;
in float vAlpha;
in float vHueShift;
in float vPhase;

out vec4 fragColor;

uniform vec3 uLeafHighlight;
uniform vec3 uLeafMid;
uniform vec3 uLeafAlt;
uniform vec3 uSnowColor;
uniform vec3 uSunbeamColor;

void main() {
  if (vAlpha <= 0.01) discard;

  int pType = int(vType + 0.5);
  vec3 col = vec3(1.0);
  float alpha = vAlpha;

  if (pType == 0) {
    // Delicate sunlit pollen / golden dust mote (never looks like snow)
    float d = length(vLocal);
    if (d > 0.78) discard;
    col = mix(vec3(1.0, 0.94, 0.62), vec3(0.92, 0.98, 0.68), vHueShift);
    alpha *= smoothstep(0.78, 0.15, d) * 0.46;
  } else if (pType == 1) {
    // Rotating/fluttering pixel-art autumn leaf (or stray spring petal)
    float c = cos(vPhase);
    float s = sin(vPhase);
    vec2 rp = vec2(vLocal.x * c - vLocal.y * s, vLocal.x * s + vLocal.y * c);
    // Tumbling foreshortening
    rp.y *= 1.0 / max(0.35, abs(cos(vPhase * 0.7)));
    float shape = abs(rp.x) * 1.15 + abs(rp.y) * 0.75;
    if (shape > 0.85) discard;
    col = vHueShift > 0.90
      ? vec3(0.98, 0.76, 0.84) // spring blossom petal
      : mix(uLeafHighlight, mix(uLeafMid, uLeafAlt, vHueShift), 0.65);
    // Subtle dark leaf rib shading
    col *= (rp.x > 0.0 ? 1.05 : 0.85);
    alpha *= 0.95;
  } else if (pType == 2) {
    // Crisp pixel-art snowflake
    float d = max(abs(vLocal.x), abs(vLocal.y));
    float crossD = min(abs(vLocal.x), abs(vLocal.y));
    if (d > 0.85 || (length(vLocal) > 0.65 && crossD > 0.32)) discard;
    col = mix(uSnowColor, vec3(0.86, 0.94, 1.0), vHueShift * 0.4);
    alpha *= 0.92;
  } else if (pType == 3) {
    // Animated 2-wing flapping pixel-art butterfly
    float flap = 0.35 + 0.65 * abs(sin(vPhase));
    vec2 bp = vec2(vLocal.x / max(0.3, flap), vLocal.y);
    float wing = length(vec2(abs(bp.x) - 0.42, bp.y * 0.9));
    float body = (abs(vLocal.x) < 0.16 && abs(vLocal.y) < 0.55) ? 1.0 : 0.0;
    if (wing > 0.56 && body < 0.5) discard;
    vec3 wingCol = vHueShift < 0.35
      ? vec3(0.98, 0.78, 0.30) // sulphur yellow
      : vHueShift < 0.70
        ? vec3(0.95, 0.55, 0.25) // monarch orange
        : vec3(0.62, 0.85, 0.98); // sky blue
    col = body > 0.5 ? vec3(0.18, 0.14, 0.12) : wingCol;
    alpha *= 0.95;
  } else if (pType == 4) {
    // 4-point water sparkle glint
    float crossShape = min(abs(vLocal.x), abs(vLocal.y));
    float radial = length(vLocal);
    if (radial > 0.9 || (radial > 0.35 && crossShape > 0.28)) discard;
    col = vec3(1.0, 0.98, 0.90);
    alpha *= 0.9;
  } else {
    // Firefly bioluminescent glow
    float d = length(vLocal);
    if (d > 0.95) discard;
    col = mix(vec3(0.85, 0.98, 0.42), vec3(1.0, 0.88, 0.38), vHueShift);
    alpha *= smoothstep(0.95, 0.05, d);
  }

  fragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;
