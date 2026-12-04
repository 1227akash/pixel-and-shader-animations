import { GLSL_COMMON } from './common.glsl.ts';

export const SWING_VERT = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const SWING_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform vec2 uAnchor;
uniform vec2 uSeat;
uniform float uAngle;
uniform float uRopeBow;
uniform float uRopeSpacing;
uniform float uSeatHalfWidth;
uniform float uSnowCover;
uniform float uSunIntensity;
uniform vec3 uBarkLight;
uniform vec3 uBarkMid;
uniform vec3 uBarkDark;
uniform vec3 uSnowColor;
uniform vec3 uSnowShadow;

${GLSL_COMMON}

float sdSegment(vec2 p, vec2 a, vec2 b, out float tOut) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  tOut = clamp(dot(pa, ba) / max(1e-6, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * tOut);
}

void main() {
  vec2 px = floor(vUv * uResolution);
  vec2 uv = (px + 0.5) / uResolution;
  float aspect = uResolution.x / max(1.0, uResolution.y);

  // Pixel size in UV-Y units for crisp 1px ropes & wood details
  float py = 1.0 / uResolution.y;
  float pxW = 1.0 / uResolution.x;

  // Rope top & bottom attachments
  float halfSpan = uRopeSpacing * 0.5;
  vec2 leftTop = uAnchor + vec2(-halfSpan, 0.0);
  vec2 rightTop = uAnchor + vec2(halfSpan, 0.0);

  // Seat tilt slightly follows pendulum angle
  float tilt = uAngle * 0.35;
  vec2 seatTangent = vec2(cos(tilt), sin(tilt));
  vec2 seatNormal = vec2(-sin(tilt), cos(tilt));

  vec2 leftSeat = uSeat - seatTangent * (uSeatHalfWidth * 0.78);
  vec2 rightSeat = uSeat + seatTangent * (uSeatHalfWidth * 0.78);

  // Quick bounding box early-out for blazing speed
  float minX = min(min(leftTop.x, leftSeat.x), rightSeat.x) - 0.04;
  float maxX = max(max(rightTop.x, rightSeat.x), leftSeat.x) + 0.04;
  float minY = min(leftSeat.y, rightSeat.y) - 0.03;
  float maxY = uAnchor.y + 0.025;
  if (uv.x < minX || uv.x > maxX || uv.y < minY || uv.y > maxY) {
    discard;
  }

  vec2 pScaled = vec2(uv.x * aspect, uv.y);

  // Evaluate both ropes with subtle wind catenary bow
  float tL, tR;
  vec2 pBowL = uv - vec2(uRopeBow * sin(clamp((uAnchor.y - uv.y) / max(0.01, uAnchor.y - uSeat.y), 0.0, 1.0) * 3.14159), 0.0);
  float dRopeL = sdSegment(vec2(pBowL.x * aspect, pBowL.y), vec2(leftTop.x * aspect, leftTop.y), vec2(leftSeat.x * aspect, leftSeat.y), tL);
  float dRopeR = sdSegment(vec2(pBowL.x * aspect, pBowL.y), vec2(rightTop.x * aspect, rightTop.y), vec2(rightSeat.x * aspect, rightSeat.y), tR);

  float ropeRadius = py * 1.15;
  bool hitRope = (dRopeL < ropeRadius) || (dRopeR < ropeRadius);

  // Wooden plank seat box in tilted local space
  vec2 relSeat = uv - uSeat;
  float along = dot(vec2(relSeat.x, relSeat.y), seatTangent);
  float perp = dot(vec2(relSeat.x * aspect, relSeat.y), vec2(-seatTangent.y, seatTangent.x * aspect));
  // Better aspect-consistent local coords:
  vec2 relPx = vec2(relSeat.x * aspect, relSeat.y);
  vec2 tangAsp = normalize(vec2(seatTangent.x * aspect, seatTangent.y));
  vec2 normAsp = vec2(-tangAsp.y, tangAsp.x);
  float uLocal = dot(relPx, tangAsp);
  float vLocal = dot(relPx, normAsp);

  float seatHalfW = uSeatHalfWidth * aspect;
  float seatHalfH = py * 2.8;
  bool hitSeat = abs(uLocal) <= seatHalfW && abs(vLocal) <= seatHalfH;

  // Snow cap resting on top of the wooden swing seat in Winter
  float snowHeight = py * 2.4 * smoothstep(0.18, 0.92, uSnowCover);
  float snowBump = 0.5 + 0.5 * sin(uLocal * 120.0 + 1.4);
  bool hitSnow = uSnowCover > 0.18 &&
    abs(uLocal) <= seatHalfW * 0.92 &&
    vLocal > seatHalfH &&
    vLocal <= seatHalfH + snowHeight * (0.65 + 0.35 * snowBump);

  if (!hitRope && !hitSeat && !hitSnow) {
    discard;
  }

  vec3 col = vec3(0.0);
  if (hitSnow) {
    float topShade = clamp((vLocal - seatHalfH) / max(1e-5, snowHeight), 0.0, 1.0);
    col = ditherMix(uSnowShadow, uSnowColor, topShade * 0.7 + 0.3, px, 0.35);
  } else if (hitSeat) {
    // Detailed pixel wood grain & beveled edge shading
    float grain = vnoise(vec2(uLocal * 90.0, vLocal * 260.0));
    float topBevel = smoothstep(-seatHalfH, seatHalfH, vLocal);
    float endAO = smoothstep(seatHalfW, seatHalfW * 0.75, abs(uLocal));
    float shade = clamp(topBevel * 0.55 + grain * 0.32 + endAO * 0.18, 0.0, 1.0) * (0.88 + 0.12 * uSunIntensity);
    col = shade < 0.48
      ? ditherMix(uBarkDark, uBarkMid, shade / 0.48, px, 0.4)
      : ditherMix(uBarkMid, uBarkLight * 1.15, (shade - 0.48) / 0.52, px, 0.4);
  } else {
    // Braided hemp rope pixel texture + knot bindings near top & seat
    float tRope = dRopeL < dRopeR ? tL : tR;
    float braid = step(0.5, fract(tRope * 28.0));
    float knot = (tRope < 0.06 || tRope > 0.93) ? 1.0 : 0.0;
    vec3 ropeLight = mix(uBarkLight, vec3(0.82, 0.72, 0.54), 0.55);
    vec3 ropeDark = mix(uBarkMid, vec3(0.46, 0.36, 0.24), 0.5);
    col = mix(ropeDark, ropeLight, braid * 0.7 + 0.25);
    col = mix(col, uBarkDark, knot * 0.45);
    // Subtle winter frost on ropes
    col = mix(col, uSnowColor, uSnowCover * 0.28 * step(0.5, hash21(px)));
  }

  fragColor = vec4(col, 1.0);
}
`;
