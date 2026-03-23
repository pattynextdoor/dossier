/**
 * Pricing card holographic mesh gradient shaders.
 *
 * Vertex shader: subtle z-displacement via simplex noise for liquid undulation.
 * Fragment shader: blends 3 color stops (accent green, deep teal, subtle purple)
 * through layered 2D simplex noise at different frequencies.
 */

// 2D simplex noise (self-contained, no import needed since fragment-only)
const simplex2D = `
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                       -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v -   i + dot(i, C.xx);
    vec2 i1;
    i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
           + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
                            dot(x12.zw,x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }
`;

export const vertexShader = `
  ${simplex2D}

  uniform float uTime;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Subtle z-displacement for liquid undulation
    float displacement = snoise(vec2(pos.x * 1.5 + uTime * 0.15, pos.y * 1.5 + uTime * 0.1)) * 0.08;
    pos.z += displacement;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const fragmentShader = `
  ${simplex2D}

  uniform float uTime;
  uniform vec2 uResolution;

  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;

    // Layer 1: large slow-moving noise
    float n1 = snoise(uv * 2.0 + uTime * 0.08) * 0.5 + 0.5;
    // Layer 2: medium noise, different direction
    float n2 = snoise(uv * 3.5 - uTime * 0.12 + 50.0) * 0.5 + 0.5;
    // Layer 3: fine detail
    float n3 = snoise(uv * 6.0 + uTime * 0.05 + 100.0) * 0.5 + 0.5;

    // Combine noise layers
    float blend = n1 * 0.5 + n2 * 0.35 + n3 * 0.15;

    // Color stops
    vec3 green = vec3(0.357, 0.722, 0.604);  // #5bb89a
    vec3 teal  = vec3(0.102, 0.227, 0.290);  // #1a3a4a
    vec3 purple = vec3(0.165, 0.102, 0.290);  // #2a1a4a

    // Blend between colors using noise
    vec3 color = mix(teal, green, smoothstep(0.3, 0.7, blend));
    color = mix(color, purple, smoothstep(0.5, 0.9, n2));

    // Vignette: fade edges to transparent
    float vignette = smoothstep(0.0, 0.3, uv.x) * smoothstep(1.0, 0.7, uv.x)
                   * smoothstep(0.0, 0.3, uv.y) * smoothstep(1.0, 0.7, uv.y);

    // Overall opacity: keep it subtle so card text remains readable
    float alpha = vignette * 0.35;

    gl_FragColor = vec4(color, alpha);
  }
`;
