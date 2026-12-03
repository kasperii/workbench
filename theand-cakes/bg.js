// Dreamy liquid-glass backdrop: slow colour blobs in the cake's own palette,
// treated as a glossy glass surface (refraction, specular sheen, bright rims)
// with a soft halo behind the cake. Rendered at reduced resolution: it is all
// soft gradients anyway; grain hides banding.
const canvas = document.getElementById('bg');
const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false });

const vs = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
const fs = `
precision highp float;
uniform vec2 res;
uniform float t;
uniform float asp;

const int N = 6;
vec3 C[N];
float ribbon(vec2 p) {
  // a clear folded glass sheet sweeping across: height only, no colour
  float y = 0.28 * sin(1.7 * p.x + t * 0.18) + 0.10 * sin(3.1 * p.x - t * 0.23) - 0.05;
  float d = (p.y - y) / (0.16 + 0.05 * sin(p.x * 2.0 + t * 0.3));
  return 0.9 * exp(-d * d);
}
float field(vec2 p, out vec3 col) {
  // centres drift on slow lissajous paths; the domain wobbles like liquid
  p += 0.06 * vec2(sin(p.y * 2.6 + t * 0.7), cos(p.x * 2.2 - t * 0.6));
  vec2 c[N]; float r[N];
  c[0] = vec2(-0.75 + 0.18 * sin(t * 0.21), 0.42 + 0.12 * cos(t * 0.17)); r[0] = 0.55;
  c[1] = vec2( 0.80 + 0.15 * cos(t * 0.19), 0.30 + 0.20 * sin(t * 0.23)); r[1] = 0.50;
  c[2] = vec2( 0.55 + 0.20 * sin(t * 0.13), -0.62 + 0.10 * cos(t * 0.29)); r[2] = 0.48;
  c[3] = vec2(-0.62 + 0.14 * cos(t * 0.27), -0.55 + 0.16 * sin(t * 0.15)); r[3] = 0.52;
  c[4] = vec2( 0.05 + 0.30 * sin(t * 0.11), 0.85 + 0.08 * cos(t * 0.21)); r[4] = 0.42;
  c[5] = vec2(-0.05 + 0.35 * cos(t * 0.09), -0.95 + 0.10 * sin(t * 0.19)); r[5] = 0.40;
  float h = 0.0; col = vec3(0.0); float wsum = 0.0;
  for (int i = 0; i < N; i++) {
    vec2 d = (p - c[i]) * vec2(asp, 1.0);
    float w = exp(-dot(d, d) / (r[i] * r[i]));
    h += w; col += C[i] * w; wsum += w;
  }
  col /= max(wsum, 1e-3);
  return h;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  C[0] = vec3(0.98, 0.52, 0.60);   // blush
  C[1] = vec3(1.00, 0.70, 0.52);   // peach
  C[2] = vec3(0.80, 0.08, 0.22);   // cherry
  C[3] = vec3(0.58, 0.76, 0.92);   // plate blue
  C[4] = vec3(0.78, 0.66, 0.98);   // lilac
  C[5] = vec3(1.00, 0.90, 0.72);   // cream

  vec2 uv = gl_FragCoord.xy / res;
  vec2 p = (gl_FragCoord.xy - 0.5 * res) / (0.5 * res);   // -1..1 on both axes

  vec3 col; float h = field(p, col);
  float g = ribbon(p);
  // glass surface normal from the field
  vec2 e = vec2(0.004, 0.0); vec3 tmp;
  float hx = field(p + e.xy, tmp) - field(p - e.xy, tmp) + ribbon(p + e.xy) - ribbon(p - e.xy);
  float hy = field(p + e.yx, tmp) - field(p - e.yx, tmp) + ribbon(p + e.yx) - ribbon(p - e.yx);
  vec3 n = normalize(vec3(-hx * 22.0, -hy * 22.0, 1.0));

  // refraction: the colour seen through the glass is shifted by its slope
  vec3 refr; field(p + n.xy * 0.16, refr);
  vec3 base = mix(vec3(1.0, 0.965, 0.945), vec3(0.985, 0.90, 0.90), uv.y * 0.6);
  float body = smoothstep(0.1, 0.9, h);
  vec3 c = mix(base, refr, body);
  c = mix(c, c * c * 1.15, 0.35 * body);              // deepen into rich, saturated glass
  float glass = max(body, g);

  // sheen: a broad soft highlight and a tight glint, from the upper left
  vec3 L = normalize(vec3(-0.5, 0.6, 0.9));
  vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
  float nh = max(dot(n, Hh), 0.0);
  c += 0.22 * pow(nh, 10.0) * glass + 0.35 * pow(nh, 60.0) * glass;
  c += 0.06 * g;                                       // the ribbon catches a little light
  // bright rims where the glass curves away, like liquid glass edges
  float slope = length(vec2(hx, hy)) * 60.0;
  c += 0.16 * smoothstep(0.3, 1.2, slope);

  // soft halo behind the cake
  vec2 q = (p - vec2(0.0, -0.05)) * vec2(asp, 1.0);
  c = mix(c, vec3(1.0, 0.975, 0.96), 0.4 * exp(-dot(q, q) * 6.0));

  // gentle vignette and grain
  c *= 1.0 - 0.06 * dot(p, p);
  c += (hash(gl_FragCoord.xy + fract(t)) - 0.5) / 128.0;
  gl_FragColor = vec4(c, 1.0);
}`;

function shader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

if (gl) {
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(prog, 'res'), uT = gl.getUniformLocation(prog, 't');
  const uAsp = gl.getUniformLocation(prog, 'asp');

  const SCALE = 0.25;  // it is blurred heavily in CSS: a quarter is plenty
  const resize = () => {
    canvas.width = Math.max(1, Math.round(innerWidth * SCALE));
    canvas.height = Math.max(1, Math.round(innerHeight * SCALE));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uAsp, canvas.width / canvas.height);
  };
  addEventListener('resize', resize);
  resize();

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t0 = performance.now();
  const frame = () => {
    gl.uniform1f(uT, still ? 20 : 20 + (performance.now() - t0) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still) requestAnimationFrame(frame);
  };
  frame();
}
