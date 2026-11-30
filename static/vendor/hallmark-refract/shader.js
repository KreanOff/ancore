// Hallmark Refract, copyright (c) 2026 Hallmark contributors.
// Water caustics by Dave Hoskins, based on work by joltz0r.
// Non-commercial adaptation: https://creativecommons.org/licenses/by-nc-sa/3.0/
// See README.md for credits, source, license terms and changes.

export const vertexSource = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

export const fragmentSource = `
precision highp float;
uniform vec2 uRes; uniform float uDpr; uniform float uTime;
uniform vec3 uShade; uniform vec3 uDeep; uniform vec3 uLight; uniform vec3 uGrout;
uniform float uStrength; uniform float uTile; uniform float uCell; uniform float uSplit; uniform float uMode;
uniform float uBars[15]; uniform float uGap; uniform float uRad; uniform float uTop;
uniform vec3 uRip[4]; uniform float uClock;

float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), u.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), u.x), u.y);
}
// distance to the nearest seam between moving cells: the bright lines of a caustic sit on the seams
float seam(vec2 p, float t){
  vec2 n = floor(p), f = fract(p); float f1 = 8.0, f2 = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)); vec2 o = h2(n + g);
    o = 0.5 + 0.42 * sin(t + 6.2831 * o);
    float d = length(g + o - f);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
  }
  return f2 - f1;
}
vec2 warp(vec2 p, float t){
  return vec2(vnoise(p * 0.32 + vec2(t * 0.05, 0.0)), vnoise(p * 0.32 + vec2(5.2, t * 0.043))) - 0.5;
}
// sun through a moving surface: the light folds into a fine web, brightest where the folds cross
float web(vec2 p, float t){
  vec2 q = p * 1.7 - 250.0; vec2 i = q; float c = 1.0; float inten = 0.0048;
  for (int n = 0; n < 5; n++) {
    float tt = t * (1.0 - 3.5 / float(n + 1));
    i = q + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(q.x / (sin(i.x + tt) / inten), q.y / (cos(i.y + tt) / inten)));
  }
  c /= 5.0; c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 9.0);
}
float caustic(vec2 p, float t){
  p += warp(p, t) * 0.6;
  float lit = 0.55 + 0.6 * smoothstep(0.1, 0.9, vnoise(p * 0.8 + vec2(t * 0.05, -t * 0.04)));
  return min(web(p, t * 0.42 + 23.0) * 1.5, 1.7) * lit;
}
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

void main(){
  vec2 px = gl_FragCoord.xy / uDpr;
  vec2 size = uRes / uDpr;
  float t = uTime;
  // ripples from the pointer: a ring that runs out and fades, bending the light it crosses
  vec2 bend = vec2(0.0); float glint = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 r = uRip[i];
    float age = uClock - r.z;
    if (r.z > 0.0 && age < 3.5) {
      vec2 dv = px - r.xy; float d = length(dv) + 0.001;
      float front = d - age * 210.0;
      float ring = sin(front * 0.07) * exp(-front * front / 12000.0) * exp(-age * 0.9) * exp(-d / 700.0);
      bend += dv / d * ring; glint += ring;
    }
  }
  vec2 p = (px + bend * 30.0) / uCell;
  vec2 sun = vec2(0.62, 0.38) * uSplit;
  vec3 c = vec3(caustic(p + sun, t), caustic(p, t), caustic(p - sun, t));
  // the floor: tiles seen through the moving surface
  vec2 q = px + warp(p * 1.6, t) * 9.0;
  vec2 g = abs(fract(q / uTile) - 0.5);
  float grout = smoothstep(0.465, 0.492, max(g.x, g.y));
  float depth = vnoise(px / 420.0 + vec2(t * 0.006, 0.0));
  vec3 base = mix(uDeep, uShade, 0.55 + 0.45 * depth);
  base = mix(base, uGrout, grout * 0.28);
  // sunlit toward the top right, the light taken from the dark between seams
  float sunlit = 0.82 + 0.28 * (px.x / size.x) * 0.5 + 0.28 * (px.y / size.y) * 0.5;
  vec3 col = base * (0.94 + 0.06 * c.g + glint * 0.07) + uLight * c * uStrength * sunlit;
  float a = 1.0;
  if (uMode > 0.5) {
    float n = 15.0;
    float bw = (size.x - (n - 1.0) * uGap) / n;
    float idx = floor(px.x / (bw + uGap));
    float h = 0.0;
    for (int i = 0; i < 15; i++) { if (float(i) == idx) h = uBars[i]; }
    h = max(h * (size.y - uTop), 6.0);
    vec2 centre = vec2(idx * (bw + uGap) + bw * 0.5, (h - uRad) * 0.5);
    float d = sdBox(px - centre, vec2(bw * 0.5, (h + uRad) * 0.5), uRad);
    a = 1.0 - smoothstep(-0.6, 0.6, d);
    if (idx < 0.0 || idx > n - 1.0) a = 0.0;
    // the water's surface: a bright line at the top of each column
    float surf = smoothstep(2.4, 0.0, abs(px.y - (h - 1.4)));
    col = mix(col, uLight, surf * 0.85);
  }
  gl_FragColor = vec4(min(col, vec3(1.0)) * a, a);
}`;

// sRGB equivalents of the Hallmark pool shade and depth theme tokens.
export const ground = {
    shade: [0.6743830640173881, 0.85630198754023, 0.8947443261575126],
    deep: [0.46782663077606484, 0.712320351822973, 0.7902046588929781],
    light: [1, 1, 1],
    grout: [0.9, 0.97, 0.99],
    strength: 0.72,
    tile: 30,
    cell: 118,
    split: 0.045,
    phase: 14,
    speed: 0.42,
};
