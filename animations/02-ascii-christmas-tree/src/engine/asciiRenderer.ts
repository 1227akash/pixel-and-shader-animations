import { createFontAtlas, type FontAtlas } from './fontAtlas.ts';

const VERT_SRC = /* glsl */ `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uCellTex;   // RGBA8: rgb = color, a = glyphIdx / 255
uniform sampler2D uGlowTex;   // R8: glow intensity
uniform sampler2D uFontAtlas; // R/G/B glyph alpha
uniform vec2 uGridSize;       // (cols, rows)
uniform vec2 uAtlasGrid;      // (gridCols, gridRows)

void main() {
  // Flip Y so row 0 is at the top of the screen
  vec2 gridUv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 cellCoord = gridUv * uGridSize;
  vec2 cellIdx = floor(cellCoord);
  vec2 cellLocal = fract(cellCoord);

  vec2 texCoord = (cellIdx + 0.5) / uGridSize;
  vec4 cell = texture(uCellTex, texCoord);
  float glyphIdx = floor(cell.a * 255.0 + 0.5);

  vec3 bg = vec3(0.024, 0.027, 0.047); // deep #06070c midnight sky
  vec3 col = bg;

  if (glyphIdx > 0.5) {
    float gx = mod(glyphIdx, uAtlasGrid.x);
    float gy = floor(glyphIdx / uAtlasGrid.x);
    vec2 atlasUv = (vec2(gx, gy) + cellLocal) / uAtlasGrid;
    float glyphAlpha = smoothstep(0.08, 0.58, texture(uFontAtlas, atlasUv).r);
    col = mix(bg, cell.rgb, glyphAlpha);
  }

  // Smooth circular radial bloom around glowing fairy lights & golden star (zero blocky cell edges!)
  vec3 bloom = vec3(0.0);
  vec2 invGrid = 1.0 / uGridSize;
  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
      vec2 nUv = texCoord + vec2(float(dx), float(dy)) * invGrid;
      float gAmt = texture(uGlowTex, nUv).r;
      if (gAmt > 0.02) {
        vec3 nCol = texture(uCellTex, nUv).rgb;
        vec2 delta = vec2(float(dx) + 0.5 - cellLocal.x, (float(dy) + 0.5 - cellLocal.y) * 1.45);
        float dist = length(delta);
        float falloff = exp(-dist * 1.65) * 0.22;
        bloom += nCol * gAmt * falloff;
      }
    }
  }

  fragColor = vec4(clamp(col + bloom, 0.0, 1.0), 1.0);
}
`;

export class AsciiRenderer {
  private readonly canvas: HTMLCanvasElement;
  private gl!: WebGL2RenderingContext;
  private program!: WebGLProgram;
  private vao!: WebGLVertexArrayObject;
  private vbo!: WebGLBuffer;
  private cellTex!: WebGLTexture;
  private glowTex!: WebGLTexture;
  private atlasTex!: WebGLTexture;
  private atlas!: FontAtlas;

  private texCols = 0;
  private texRows = 0;
  private contextLost = false;

  private uCellTex!: WebGLUniformLocation | null;
  private uGlowTex!: WebGLUniformLocation | null;
  private uFontAtlas!: WebGLUniformLocation | null;
  private uGridSize!: WebGLUniformLocation | null;
  private uAtlasGrid!: WebGLUniformLocation | null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.init();
  }

  private compile(type: number, src: string): WebGLShader {
    const gl = this.gl;
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) || 'Shader error');
    }
    return s;
  }

  private init(): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL 2.0 is required');
    this.gl = gl;

    const vs = this.compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = prog;

    this.uCellTex = gl.getUniformLocation(prog, 'uCellTex');
    this.uGlowTex = gl.getUniformLocation(prog, 'uGlowTex');
    this.uFontAtlas = gl.getUniformLocation(prog, 'uFontAtlas');
    this.uGridSize = gl.getUniformLocation(prog, 'uGridSize');
    this.uAtlasGrid = gl.getUniformLocation(prog, 'uAtlasGrid');

    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Font Atlas Texture
    this.atlas = createFontAtlas(18, 30);
    this.atlasTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.atlas.canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const makeGridTex = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.cellTex = makeGridTex();
    this.glowTex = makeGridTex();
  }

  resizeCanvas(width: number, height: number): void {
    const w = Math.max(64, Math.round(width));
    const h = Math.max(64, Math.round(height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  render(cols: number, rows: number, cellData: Uint8Array, glowData: Uint8Array): void {
    if (this.contextLost) return;
    const gl = this.gl;

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    if (cols !== this.texCols || rows !== this.texRows) {
      this.texCols = cols;
      this.texRows = rows;
      gl.bindTexture(gl.TEXTURE_2D, this.cellTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, cellData);
      gl.bindTexture(gl.TEXTURE_2D, this.glowTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, glowData);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, this.cellTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, cellData);
      gl.bindTexture(gl.TEXTURE_2D, this.glowTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED, gl.UNSIGNED_BYTE, glowData);
    }

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(this.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.cellTex);
    gl.uniform1i(this.uCellTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.glowTex);
    gl.uniform1i(this.uGlowTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.uFontAtlas, 2);

    gl.uniform2f(this.uGridSize, cols, rows);
    gl.uniform2f(this.uAtlasGrid, this.atlas.gridCols, this.atlas.gridRows);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  handleContextLost(): void {
    this.contextLost = true;
  }

  handleContextRestored(): void {
    this.contextLost = false;
    this.texCols = 0;
    this.texRows = 0;
    this.init();
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteTexture(this.cellTex);
    gl.deleteTexture(this.glowTex);
    gl.deleteTexture(this.atlasTex);
    gl.deleteBuffer(this.vbo);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
  }
}
