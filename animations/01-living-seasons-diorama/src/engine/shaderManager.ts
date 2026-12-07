export interface CompiledProgram {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
  vertSource: string;
  fragSource: string;
}

export class ShaderManager {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs = new Map<string, CompiledProgram>();

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
  }

  private compileShader(type: number, source: string, label: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error(`Failed to create WebGL shader: ${label}`);
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
      gl.deleteShader(shader);
      throw new Error(`Shader compile error [${label}]:\n${log}`);
    }
    return shader;
  }

  register(name: string, vertSource: string, fragSource: string, uniformNames: string[]): CompiledProgram {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vertSource, `${name}.vert`);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fragSource, `${name}.frag`);

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      throw new Error(`Failed to create WebGL program: ${name}`);
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || 'Unknown link error';
      gl.deleteProgram(program);
      throw new Error(`Shader link error [${name}]:\n${log}`);
    }

    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const u of uniformNames) {
      uniforms[u] = gl.getUniformLocation(program, u);
    }

    const entry: CompiledProgram = { program, uniforms, vertSource, fragSource };
    this.programs.set(name, entry);
    return entry;
  }

  get(name: string): CompiledProgram {
    const p = this.programs.get(name);
    if (!p) throw new Error(`Shader program not registered: ${name}`);
    return p;
  }

  listNames(): string[] {
    return Array.from(this.programs.keys());
  }

  dispose(): void {
    const gl = this.gl;
    for (const entry of this.programs.values()) {
      gl.deleteProgram(entry.program);
    }
    this.programs.clear();
  }
}
