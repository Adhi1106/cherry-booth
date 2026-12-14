import { newCanvas } from './canvas.js';
import { tuning } from './grade-math.js';

const float = value => (Number.isInteger(value) ? `${value}.0` : String(value));
const vec = values => values.map(float).join(', ');

const vertexSource = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`;

// Soft skin, colour matrix, light leak, vignette, grain: the same order as grade-cpu.js.
const fragmentSource = `
precision highp float;
varying vec2 uv;
uniform sampler2D image;
uniform vec2 size;
uniform mat3 weights;
uniform vec3 offset;
uniform float strength;
uniform float grain;
uniform float vignette;
uniform float leak;
uniform float soft;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec3 color = texture2D(image, uv).rgb;

  if (soft > 0.0) {
    vec2 reach = vec2(${float(tuning.softRadius)}, ${float(tuning.softRadius)} * size.x / size.y);
    vec3 sum = color;
    for (int i = 0; i < 12; i++) {
      float angle = float(i) * 2.399963;
      float radius = sqrt((float(i) + 0.5) / 12.0);
      sum += texture2D(image, uv + vec2(cos(angle), sin(angle)) * radius * reach).rgb;
    }
    vec3 blurred = sum / 13.0;
    float edge = abs(luma(color) - luma(blurred));
    float amount = soft * ${float(tuning.softMix)} * (1.0 - smoothstep(${float(tuning.softEdgeLow)}, ${float(tuning.softEdgeHigh)}, edge));
    color = mix(color, blurred, amount) + soft * ${float(tuning.softLift)};
  }
  if (strength > 0.0) {
    color = mix(color, clamp(weights * color + offset, 0.0, 1.0), strength);
  }
  if (leak > 0.0) {
    vec2 from = (vec2(uv.x, 1.0 - uv.y) - vec2(${vec(tuning.leakAt)})) * vec2(size.x / size.y, 1.0);
    float glow = (1.0 - smoothstep(0.0, ${float(tuning.leakReach)}, length(from))) * leak * ${float(tuning.leakMix)};
    color += (1.0 - color) * vec3(${vec(tuning.leakColor)}) * glow;
  }
  if (vignette > 0.0) {
    float distance = length(uv - 0.5) * 1.41421356;
    color *= 1.0 - vignette * ${float(tuning.vignetteMix)} * smoothstep(${float(tuning.vignetteStart)}, 1.0, distance);
  }
  if (grain > 0.0) {
    vec2 cell = floor(vec2(uv.x, 1.0 - uv.y) * size / ${float(tuning.grainCell)});
    float noise = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    color += noise * grain * ${float(tuning.grainMix)};
  }
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

// Returns a grader backed by one shared WebGL canvas, or null where WebGL is unavailable.
export function createGlGrader() {
  let canvas;
  let gl;
  try {
    canvas = newCanvas(2, 2);
    const options = { alpha: false, antialias: false, depth: false, premultipliedAlpha: false, preserveDrawingBuffer: true };
    gl = canvas.getContext('webgl', options) ?? canvas.getContext('experimental-webgl', options);
  } catch {
    return null;
  }
  if (!gl) return null;

  let lost = false;
  canvas.addEventListener?.('webglcontextlost', () => { lost = true; });

  function shader(type, source) {
    const made = gl.createShader(type);
    gl.shaderSource(made, source);
    gl.compileShader(made);
    if (!gl.getShaderParameter(made, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(made));
    return made;
  }
  const program = gl.createProgram();
  try {
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragmentSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  } catch {
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const uniform = name => gl.getUniformLocation(program, name);
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);

  return {
    lost: () => lost || gl.isContextLost(),
    // Returns false when this picture cannot be graded here, so the caller can use the CPU.
    grade(source, target, look) {
      const { width, height } = source;
      if (lost || gl.isContextLost() || width > limit || height > limit) return false;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      const matrix = look.matrix ?? [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
      // Column-major: each column holds one input channel's weights.
      gl.uniformMatrix3fv(uniform('weights'), false, [
        matrix[0][0], matrix[1][0], matrix[2][0],
        matrix[0][1], matrix[1][1], matrix[2][1],
        matrix[0][2], matrix[1][2], matrix[2][2],
      ]);
      gl.uniform3f(uniform('offset'), matrix[0][3] / 255, matrix[1][3] / 255, matrix[2][3] / 255);
      gl.uniform2f(uniform('size'), width, height);
      gl.uniform1f(uniform('strength'), look.matrix ? look.strength : 0);
      gl.uniform1f(uniform('grain'), look.grain);
      gl.uniform1f(uniform('vignette'), look.vignette);
      gl.uniform1f(uniform('leak'), look.leak);
      gl.uniform1f(uniform('soft'), look.soft);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (gl.getError() !== gl.NO_ERROR) return false;
      if (target.width !== width || target.height !== height) {
        target.width = width;
        target.height = height;
      }
      target.getContext('2d').drawImage(canvas, 0, 0);
      return true;
    },
  };
}
