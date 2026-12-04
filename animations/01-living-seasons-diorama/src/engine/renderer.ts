import { QUALITY_CONFIGS, RESOLUTION_HEIGHTS } from '../config/presets.ts';
import { SCENE_LAYOUT } from '../config/sceneLayout.ts';
import type { QualityPreset, ResolutionPreset, SeasonParams, SwingState } from '../config/types.ts';
import {
  FOLIAGE_FLOATS_PER_INSTANCE,
  generateFoliageClusters,
  type FoliageData,
} from '../procedural/foliageGenerator.ts';
import {
  GRASS_FLOATS_PER_INSTANCE,
  generateForegroundGrass,
  type GrassMeshData,
} from '../procedural/grassGenerator.ts';
import {
  TREE_FLOATS_PER_VERTEX,
  generateAncientTree,
  type TreeMeshData,
} from '../procedural/treeGenerator.ts';
import {
  VINE_FLOATS_PER_VERTEX,
  generateHangingVines,
  type VineMeshData,
} from '../procedural/vineGenerator.ts';
import { BLOOM_BLUR_FRAG, BLOOM_BRIGHT_FRAG, COMPOSITE_FRAG, COMPOSITE_VERT } from '../shaders/composite.glsl.ts';
import { FOLIAGE_FRAG, FOLIAGE_VERT } from '../shaders/foliage.glsl.ts';
import { GRASS_FRAG, GRASS_VERT } from '../shaders/grass.glsl.ts';
import { LIGHTING_FRAG, LIGHTING_VERT } from '../shaders/lighting.glsl.ts';
import { PARTICLES_FRAG, PARTICLES_VERT } from '../shaders/particles.glsl.ts';
import { SKY_MOUNTAINS_FRAG, SKY_MOUNTAINS_VERT } from '../shaders/skyMountains.glsl.ts';
import { SWING_FRAG, SWING_VERT } from '../shaders/swing.glsl.ts';
import { TERRAIN_FRAG, TERRAIN_VERT } from '../shaders/terrain.glsl.ts';
import { TREE_BARK_FRAG, TREE_BARK_VERT } from '../shaders/treeBark.glsl.ts';
import { VINES_FRAG, VINES_VERT } from '../shaders/vines.glsl.ts';
import { WATER_FRAG, WATER_VERT } from '../shaders/water.glsl.ts';
import { FLOATS_PER_PARTICLE } from '../simulation/particles.ts';
import {
  createRenderTarget,
  disposeRenderTarget,
  resizeRenderTarget,
  type RenderTarget,
} from './framebuffer.ts';
import { ShaderManager } from './shaderManager.ts';

interface ExtDisjointTimerQueryWebGL2 {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export class PixelArtRenderer {
  private readonly canvas: HTMLCanvasElement;
  private gl!: WebGL2RenderingContext;
  private shaders!: ShaderManager;

  // Framebuffers
  private backdropFBO!: RenderTarget;
  private sceneFBO!: RenderTarget;
  private litFBO!: RenderTarget;
  private bloomBrightFBO!: RenderTarget;
  private bloomBlurAFBO!: RenderTarget;
  private bloomBlurBFBO!: RenderTarget;

  // VAOs & VBOs
  private quadVAO!: WebGLVertexArrayObject;
  private quadVBO!: WebGLBuffer;

  private treeVAO!: WebGLVertexArrayObject;
  private treeVBO!: WebGLBuffer;
  private treeIBO!: WebGLBuffer;
  private treeData!: TreeMeshData;

  private vineVAO!: WebGLVertexArrayObject;
  private vineVBO!: WebGLBuffer;
  private vineIBO!: WebGLBuffer;
  private vineData!: VineMeshData;

  private foliageBackVAO!: WebGLVertexArrayObject;
  private foliageBackVBO!: WebGLBuffer;
  private foliageFrontVAO!: WebGLVertexArrayObject;
  private foliageFrontVBO!: WebGLBuffer;
  private foliageData!: FoliageData;

  private grassVAO!: WebGLVertexArrayObject;
  private grassVBO!: WebGLBuffer;
  private grassBladeVBO!: WebGLBuffer;
  private grassData!: GrassMeshData;

  private particleVAO!: WebGLVertexArrayObject;
  private particleInstVBO!: WebGLBuffer;
  private particleCapacity = 3600;

  private internalW = 480;
  private internalH = 270;
  private outputW = 1280;
  private outputH = 720;
  private rendererName = 'WebGL 2.0';
  private timerExt: ExtDisjointTimerQueryWebGL2 | null = null;
  private activeQuery: WebGLQuery | null = null;
  private contextLost = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.initContext();
  }

  private initContext(): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      throw new Error('WebGL 2.0 is required but not supported in this browser.');
    }
    this.gl = gl;

    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      this.rendererName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
    } else {
      this.rendererName = String(gl.getParameter(gl.RENDERER));
    }
    this.timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2') as ExtDisjointTimerQueryWebGL2 | null;

    this.shaders = new ShaderManager(gl);
    this.registerShaders();
    this.buildProceduralAssets();
    this.initTargets();
  }

  private registerShaders(): void {
    const s = this.shaders;

    s.register('skyMountains', SKY_MOUNTAINS_VERT, SKY_MOUNTAINS_FRAG, [
      'uResolution', 'uTime', 'uWindForce', 'uSunPos', 'uSunIntensity', 'uSnowCover', 'uFogDensity',
      'uSkyTop', 'uSkyMid', 'uSkyHorizon', 'uSunColor', 'uCloudLit', 'uCloudShade',
      'uMountainFar', 'uMountainMid', 'uDistantForest', 'uFogColor', 'uSnowColor', 'uSnowShadow',
    ]);

    s.register('treeBark', TREE_BARK_VERT, TREE_BARK_FRAG, [
      'uTime', 'uWindForce', 'uResolution', 'uSunPos', 'uBarkLight', 'uBarkMid', 'uBarkDark',
      'uGrassMid', 'uSnowColor', 'uSnowShadow', 'uSnowCover', 'uSunIntensity',
    ]);

    s.register('vines', VINES_VERT, VINES_FRAG, [
      'uTime', 'uWindForce', 'uResolution', 'uFoliageDensity', 'uSnowCover',
      'uLeafMid', 'uLeafShadow', 'uLeafHighlight', 'uBarkMid', 'uSnowColor',
    ]);

    s.register('foliage', FOLIAGE_VERT, FOLIAGE_FRAG, [
      'uTime', 'uWindForce', 'uFoliageGrowth', 'uFoliageDensity', 'uAspect',
      'uResolution', 'uAutumnShift', 'uSpringWeight', 'uSnowCover', 'uSunIntensity',
      'uLeafHighlight', 'uLeafMid', 'uLeafShadow', 'uLeafAlt', 'uSnowColor',
    ]);

    s.register('swing', SWING_VERT, SWING_FRAG, [
      'uResolution', 'uAnchor', 'uSeat', 'uAngle', 'uRopeBow', 'uRopeSpacing', 'uSeatHalfWidth',
      'uSnowCover', 'uSunIntensity', 'uBarkLight', 'uBarkMid', 'uBarkDark', 'uSnowColor', 'uSnowShadow',
    ]);

    s.register('terrain', TERRAIN_VERT, TERRAIN_FRAG, [
      'uResolution', 'uTime', 'uWindForce', 'uSwingSeat', 'uFoliageDensity', 'uShadowSoftness',
      'uFallenLeafCover', 'uFlowerBloom', 'uSnowCover', 'uSnowMelt', 'uSunIntensity',
      'uGrassTip', 'uGrassMid', 'uGrassShadow', 'uSoilColor', 'uSnowColor', 'uSnowShadow',
      'uLeafHighlight', 'uLeafAlt', 'uAmbientTint',
    ]);

    s.register('grass', GRASS_VERT, GRASS_FRAG, [
      'uTime', 'uWindForce', 'uSnowCover', 'uResolution', 'uSwingSeat', 'uFoliageDensity',
      'uShadowSoftness', 'uFlowerBloom', 'uSunIntensity',
      'uGrassTip', 'uGrassMid', 'uGrassShadow', 'uBarkMid', 'uSnowColor',
    ]);

    s.register('water', WATER_VERT, WATER_FRAG, [
      'uBackdropTex', 'uResolution', 'uTime', 'uWindForce', 'uWaterChoppiness', 'uFarShoreY',
      'uSunPos', 'uSunIntensity', 'uShoreIce', 'uSnowCover', 'uRippleOctaves', 'uEnableReflection',
      'uWaterDeep', 'uWaterShallow', 'uWaterHighlight', 'uFogColor', 'uSnowColor',
    ]);

    s.register('lighting', LIGHTING_VERT, LIGHTING_FRAG, [
      'uSceneTex', 'uResolution', 'uSunPos', 'uTime', 'uWindForce', 'uSunIntensity',
      'uLightingIntensity', 'uFoliageDensity', 'uFogDensity', 'uColorTemperature',
      'uSunbeamColor', 'uFogColor', 'uAmbientTint', 'uGodRaySamples',
    ]);

    s.register('particles', PARTICLES_VERT, PARTICLES_FRAG, [
      'uResolution', 'uLeafHighlight', 'uLeafMid', 'uLeafAlt', 'uSnowColor', 'uSunbeamColor',
    ]);

    s.register('bloomBright', COMPOSITE_VERT, BLOOM_BRIGHT_FRAG, ['uTex']);
    s.register('bloomBlur', COMPOSITE_VERT, BLOOM_BLUR_FRAG, ['uTex', 'uTexelOffset']);
    s.register('composite', COMPOSITE_VERT, COMPOSITE_FRAG, [
      'uSceneTex', 'uBloomTex', 'uEnableBloom', 'uLightingIntensity',
    ]);
  }

  private buildProceduralAssets(): void {
    const gl = this.gl;

    // Fullscreen quad (-1..1)
    this.quadVAO = gl.createVertexArray()!;
    this.quadVBO = gl.createBuffer()!;
    gl.bindVertexArray(this.quadVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // 1. Ancient tree mesh
    this.treeData = generateAncientTree();
    this.treeVAO = gl.createVertexArray()!;
    this.treeVBO = gl.createBuffer()!;
    this.treeIBO = gl.createBuffer()!;
    gl.bindVertexArray(this.treeVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.treeVBO);
    gl.bufferData(gl.ARRAY_BUFFER, this.treeData.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.treeIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.treeData.indices, gl.STATIC_DRAW);

    const treeProg = this.shaders.get('treeBark').program;
    const strideT = TREE_FLOATS_PER_VERTEX * 4;
    const bindAttr = (prog: WebGLProgram, name: string, size: number, stride: number, offset: number, divisor = 0) => {
      const loc = gl.getAttribLocation(prog, name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
        if (divisor > 0) gl.vertexAttribDivisor(loc, divisor);
      }
    };
    bindAttr(treeProg, 'aPosition', 2, strideT, 0);
    bindAttr(treeProg, 'aTexCoord', 2, strideT, 8);
    bindAttr(treeProg, 'aNormal', 2, strideT, 16);
    bindAttr(treeProg, 'aBranchDepth', 1, strideT, 24);
    bindAttr(treeProg, 'aAO', 1, strideT, 28);

    // 2. Hanging vines mesh
    this.vineData = generateHangingVines(this.treeData.vineAnchors);
    this.vineVAO = gl.createVertexArray()!;
    this.vineVBO = gl.createBuffer()!;
    this.vineIBO = gl.createBuffer()!;
    gl.bindVertexArray(this.vineVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vineVBO);
    gl.bufferData(gl.ARRAY_BUFFER, this.vineData.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.vineIBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.vineData.indices, gl.STATIC_DRAW);
    const vineProg = this.shaders.get('vines').program;
    const strideV = VINE_FLOATS_PER_VERTEX * 4;
    bindAttr(vineProg, 'aPosition', 2, strideV, 0);
    bindAttr(vineProg, 'aU', 1, strideV, 8);
    bindAttr(vineProg, 'aT', 1, strideV, 12);
    bindAttr(vineProg, 'aSeed', 1, strideV, 16);
    bindAttr(vineProg, 'aWidth', 1, strideV, 20);

    // 3. Instanced Foliage (back & front layers)
    this.foliageData = generateFoliageClusters(this.treeData.canopyNodes, 4200);
    const folProg = this.shaders.get('foliage').program;
    const setupFoliageVAO = (bufData: Float32Array): { vao: WebGLVertexArrayObject; vbo: WebGLBuffer } => {
      const vao = gl.createVertexArray()!;
      const vbo = gl.createBuffer()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
      bindAttr(folProg, 'aCorner', 2, 0, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, bufData, gl.STATIC_DRAW);
      const strideF = FOLIAGE_FLOATS_PER_INSTANCE * 4;
      bindAttr(folProg, 'aInstPos', 2, strideF, 0, 1);
      bindAttr(folProg, 'aRadius', 1, strideF, 8, 1);
      bindAttr(folProg, 'aDepthLayer', 1, strideF, 12, 1);
      bindAttr(folProg, 'aSeed', 1, strideF, 16, 1);
      bindAttr(folProg, 'aFallOrder', 1, strideF, 20, 1);
      bindAttr(folProg, 'aHueVar', 1, strideF, 24, 1);
      bindAttr(folProg, 'aSunExposure', 1, strideF, 28, 1);
      return { vao, vbo };
    };
    const backF = setupFoliageVAO(this.foliageData.backBuffer);
    this.foliageBackVAO = backF.vao;
    this.foliageBackVBO = backF.vbo;
    const frontF = setupFoliageVAO(this.foliageData.frontBuffer);
    this.foliageFrontVAO = frontF.vao;
    this.foliageFrontVBO = frontF.vbo;

    // 4. Instanced Foreground Grass & Wildflowers
    this.grassData = generateForegroundGrass(2800);
    this.grassVAO = gl.createVertexArray()!;
    this.grassBladeVBO = gl.createBuffer()!;
    this.grassVBO = gl.createBuffer()!;
    const grassProg = this.shaders.get('grass').program;
    gl.bindVertexArray(this.grassVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grassBladeVBO);
    // Blade quad: x in [-1, 1], y in [0, 1]
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, 0, 1, 0, -1, 1, -1, 1, 1, 0, 1, 1]),
      gl.STATIC_DRAW
    );
    bindAttr(grassProg, 'aCorner', 2, 0, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.grassVBO);
    gl.bufferData(gl.ARRAY_BUFFER, this.grassData.instances, gl.STATIC_DRAW);
    const strideG = GRASS_FLOATS_PER_INSTANCE * 4;
    bindAttr(grassProg, 'aInstPos', 2, strideG, 0, 1);
    bindAttr(grassProg, 'aHeight', 1, strideG, 8, 1);
    bindAttr(grassProg, 'aWidth', 1, strideG, 12, 1);
    bindAttr(grassProg, 'aSeed', 1, strideG, 16, 1);
    bindAttr(grassProg, 'aFlowerHue', 1, strideG, 20, 1);
    bindAttr(grassProg, 'aKind', 1, strideG, 24, 1);

    // 5. Dynamic GPU Particle VAO
    this.particleVAO = gl.createVertexArray()!;
    this.particleInstVBO = gl.createBuffer()!;
    const partProg = this.shaders.get('particles').program;
    gl.bindVertexArray(this.particleVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    bindAttr(partProg, 'aCorner', 2, 0, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleInstVBO);
    gl.bufferData(gl.ARRAY_BUFFER, this.particleCapacity * FLOATS_PER_PARTICLE * 4, gl.DYNAMIC_DRAW);
    const strideP = FLOATS_PER_PARTICLE * 4;
    bindAttr(partProg, 'aInstPos', 2, strideP, 0, 1);
    bindAttr(partProg, 'aSize', 1, strideP, 8, 1);
    bindAttr(partProg, 'aType', 1, strideP, 12, 1);
    bindAttr(partProg, 'aAlpha', 1, strideP, 16, 1);
    bindAttr(partProg, 'aHueShift', 1, strideP, 20, 1);
    bindAttr(partProg, 'aPhase', 1, strideP, 24, 1);
    bindAttr(partProg, 'aSpin', 1, strideP, 28, 1);

    gl.bindVertexArray(null);
  }

  private initTargets(): void {
    const gl = this.gl;
    this.backdropFBO = createRenderTarget(gl, this.internalW, this.internalH, false);
    this.sceneFBO = createRenderTarget(gl, this.internalW, this.internalH, false);
    this.litFBO = createRenderTarget(gl, this.internalW, this.internalH, false);

    const bw = Math.max(64, Math.floor(this.internalW / 2));
    const bh = Math.max(36, Math.floor(this.internalH / 2));
    this.bloomBrightFBO = createRenderTarget(gl, bw, bh, true);
    this.bloomBlurAFBO = createRenderTarget(gl, bw, bh, true);
    this.bloomBlurBFBO = createRenderTarget(gl, bw, bh, true);
  }

  updateResolution(
    cssWidth: number,
    cssHeight: number,
    dpr: number,
    qualityTier: Exclude<QualityPreset, 'auto'>,
    resPreset: ResolutionPreset
  ): { internalWidth: number; internalHeight: number; outputWidth: number; outputHeight: number } {
    const outW = Math.max(64, Math.round(cssWidth * dpr));
    const outH = Math.max(64, Math.round(cssHeight * dpr));

    if (this.canvas.width !== outW || this.canvas.height !== outH) {
      this.canvas.width = outW;
      this.canvas.height = outH;
    }
    this.outputW = outW;
    this.outputH = outH;

    const targetH =
      resPreset === 'auto'
        ? QUALITY_CONFIGS[qualityTier].basePixelHeight
        : RESOLUTION_HEIGHTS[resPreset];

    const aspect = outW / Math.max(1, outH);
    // Keep crisp square pixels while preventing horizontal collapse on portrait screens
    let inH = Math.max(120, targetH);
    let inW = Math.round(inH * aspect);
    const minWidth = Math.round(targetH * 1.15);
    if (inW < minWidth) {
      inW = minWidth;
      inH = Math.max(120, Math.round(inW / Math.max(0.35, aspect)));
    }

    if (inW !== this.internalW || inH !== this.internalH) {
      this.internalW = inW;
      this.internalH = inH;
      const gl = this.gl;
      resizeRenderTarget(gl, this.backdropFBO, inW, inH);
      resizeRenderTarget(gl, this.sceneFBO, inW, inH);
      resizeRenderTarget(gl, this.litFBO, inW, inH);
      const bw = Math.max(64, Math.floor(inW / 2));
      const bh = Math.max(36, Math.floor(inH / 2));
      resizeRenderTarget(gl, this.bloomBrightFBO, bw, bh);
      resizeRenderTarget(gl, this.bloomBlurAFBO, bw, bh);
      resizeRenderTarget(gl, this.bloomBlurBFBO, bw, bh);
    }

    return {
      internalWidth: this.internalW,
      internalHeight: this.internalH,
      outputWidth: this.outputW,
      outputHeight: this.outputH,
    };
  }

  pollGpuTimeMs(): number | null {
    const gl = this.gl;
    if (!this.timerExt || !this.activeQuery) return null;
    const available = gl.getQueryParameter(this.activeQuery, gl.QUERY_RESULT_AVAILABLE);
    const disjoint = gl.getParameter(this.timerExt.GPU_DISJOINT_EXT);
    if (!available) return null;

    let resultMs: number | null = null;
    if (!disjoint) {
      const ns = gl.getQueryParameter(this.activeQuery, gl.QUERY_RESULT) as number;
      resultMs = ns / 1_000_000;
    }
    gl.deleteQuery(this.activeQuery);
    this.activeQuery = null;
    return resultMs;
  }

  renderFrame(
    simTime: number,
    windForce: number,
    season: SeasonParams,
    swing: SwingState,
    particleData: Float32Array,
    activeParticles: number,
    qualityTier: Exclude<QualityPreset, 'auto'>,
    lightingIntensity: number
  ): void {
    if (this.contextLost) return;
    const gl = this.gl;
    const qCfg = QUALITY_CONFIGS[qualityTier];
    const pal = season.palette;
    const aspect = this.internalW / Math.max(1, this.internalH);

    let startedQuery = false;
    if (this.timerExt && !this.activeQuery) {
      this.activeQuery = gl.createQuery();
      if (this.activeQuery) {
        gl.beginQuery(this.timerExt.TIME_ELAPSED_EXT, this.activeQuery);
        startedQuery = true;
      }
    }

    gl.disable(gl.BLEND);
    gl.viewport(0, 0, this.internalW, this.internalH);

    // =========================================================================
    // PASS 1-6 -> backdropFBO (used directly by Water for real-time reflection!)
    // =========================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.backdropFBO.fbo);

    // 1. Sky, clouds, distant mountains, forest silhouettes
    {
      const p = this.shaders.get('skyMountains');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform1f(u.uTime, simTime);
      gl.uniform1f(u.uWindForce, windForce);
      gl.uniform2f(u.uSunPos, SCENE_LAYOUT.sun.x, SCENE_LAYOUT.sun.y);
      gl.uniform1f(u.uSunIntensity, season.sunIntensity * lightingIntensity);
      gl.uniform1f(u.uSnowCover, season.snowCover);
      gl.uniform1f(u.uFogDensity, season.fogDensity);
      gl.uniform3fv(u.uSkyTop, pal.skyTop);
      gl.uniform3fv(u.uSkyMid, pal.skyMid);
      gl.uniform3fv(u.uSkyHorizon, pal.skyHorizon);
      gl.uniform3fv(u.uSunColor, pal.sunColor);
      gl.uniform3fv(u.uCloudLit, pal.cloudLit);
      gl.uniform3fv(u.uCloudShade, pal.cloudShade);
      gl.uniform3fv(u.uMountainFar, pal.mountainFar);
      gl.uniform3fv(u.uMountainMid, pal.mountainMid);
      gl.uniform3fv(u.uDistantForest, pal.distantForest);
      gl.uniform3fv(u.uFogColor, pal.fogColor);
      gl.uniform3fv(u.uSnowColor, pal.snowColor);
      gl.uniform3fv(u.uSnowShadow, pal.snowShadow);
      gl.bindVertexArray(this.quadVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 2. Back-canopy foliage behind branches
    const drawFoliage = (vao: WebGLVertexArrayObject, count: number) => {
      const p = this.shaders.get('foliage');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.uniform1f(u.uTime, simTime);
      gl.uniform1f(u.uWindForce, windForce);
      gl.uniform1f(u.uFoliageGrowth, season.foliageGrowth);
      gl.uniform1f(u.uFoliageDensity, season.foliageDensity);
      gl.uniform1f(u.uAspect, aspect);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform1f(u.uAutumnShift, season.autumnShift);
      gl.uniform1f(u.uSpringWeight, season.springWeight);
      gl.uniform1f(u.uSnowCover, season.snowCover);
      gl.uniform1f(u.uSunIntensity, season.sunIntensity * lightingIntensity);
      gl.uniform3fv(u.uLeafHighlight, pal.leafHighlight);
      gl.uniform3fv(u.uLeafMid, pal.leafMid);
      gl.uniform3fv(u.uLeafShadow, pal.leafShadow);
      gl.uniform3fv(u.uLeafAlt, pal.leafAlt);
      gl.uniform3fv(u.uSnowColor, pal.snowColor);
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.floor(count * qCfg.foliageRatio));
    };

    drawFoliage(this.foliageBackVAO, this.foliageData.backCount);

    // 3. Hanging vines
    const drawVines = () => {
      const p = this.shaders.get('vines');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.uniform1f(u.uTime, simTime);
      gl.uniform1f(u.uWindForce, windForce);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform1f(u.uFoliageDensity, season.foliageDensity);
      gl.uniform1f(u.uSnowCover, season.snowCover);
      gl.uniform3fv(u.uLeafMid, pal.leafMid);
      gl.uniform3fv(u.uLeafShadow, pal.leafShadow);
      gl.uniform3fv(u.uLeafHighlight, pal.leafHighlight);
      gl.uniform3fv(u.uBarkMid, pal.barkMid);
      gl.uniform3fv(u.uSnowColor, pal.snowColor);
      gl.bindVertexArray(this.vineVAO);
      gl.drawElements(gl.TRIANGLES, this.vineData.indexCount, gl.UNSIGNED_SHORT, 0);
    };
    drawVines();

    // 4. Ancient Tree trunk, roots, & curved branches
    const drawTreeBark = () => {
      const p = this.shaders.get('treeBark');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.uniform1f(u.uTime, simTime);
      gl.uniform1f(u.uWindForce, windForce);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform2f(u.uSunPos, SCENE_LAYOUT.sun.x, SCENE_LAYOUT.sun.y);
      gl.uniform3fv(u.uBarkLight, pal.barkLight);
      gl.uniform3fv(u.uBarkMid, pal.barkMid);
      gl.uniform3fv(u.uBarkDark, pal.barkDark);
      gl.uniform3fv(u.uGrassMid, pal.grassMid);
      gl.uniform3fv(u.uSnowColor, pal.snowColor);
      gl.uniform3fv(u.uSnowShadow, pal.snowShadow);
      gl.uniform1f(u.uSnowCover, season.snowCover);
      gl.uniform1f(u.uSunIntensity, season.sunIntensity * lightingIntensity);
      gl.bindVertexArray(this.treeVAO);
      gl.drawElements(gl.TRIANGLES, this.treeData.indexCount, gl.UNSIGNED_SHORT, 0);
    };
    drawTreeBark();

    // 5. Wooden swing hanging from branch
    const drawSwing = () => {
      const p = this.shaders.get('swing');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform2f(u.uAnchor, swing.anchorX, swing.anchorY);
      gl.uniform2f(u.uSeat, swing.seatX, swing.seatY);
      gl.uniform1f(u.uAngle, swing.angle);
      gl.uniform1f(u.uRopeBow, swing.ropeBow);
      gl.uniform1f(u.uRopeSpacing, SCENE_LAYOUT.swing.ropeSpacing);
      gl.uniform1f(u.uSeatHalfWidth, SCENE_LAYOUT.swing.seatHalfWidth);
      gl.uniform1f(u.uSnowCover, season.snowCover);
      gl.uniform1f(u.uSunIntensity, season.sunIntensity * lightingIntensity);
      gl.uniform3fv(u.uBarkLight, pal.barkLight);
      gl.uniform3fv(u.uBarkMid, pal.barkMid);
      gl.uniform3fv(u.uBarkDark, pal.barkDark);
      gl.uniform3fv(u.uSnowColor, pal.snowColor);
      gl.uniform3fv(u.uSnowShadow, pal.snowShadow);
      gl.bindVertexArray(this.quadVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    drawSwing();

    // 6. Front-canopy foliage weaving in front of upper branches
    drawFoliage(this.foliageFrontVAO, this.foliageData.frontCount);

    // =========================================================================
    // Blit backdropFBO -> sceneFBO, then draw Water, Terrain, Foreground Tree/Swing & Grass
    // =========================================================================
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.backdropFBO.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sceneFBO.fbo);
    gl.blitFramebuffer(
      0, 0, this.internalW, this.internalH,
      0, 0, this.internalW, this.internalH,
      gl.COLOR_BUFFER_BIT,
      gl.NEAREST
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO.fbo);

    // 7A. Water lake with real-time distorted reflections of backdropFBO
    {
      const p = this.shaders.get('water');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.backdropFBO.texture);
      gl.uniform1i(u.uBackdropTex, 0);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform1f(u.uTime, simTime);
      gl.uniform1f(u.uWindForce, windForce);
      gl.uniform1f(u.uWaterChoppiness, season.waterChoppiness);
      gl.uniform1f(u.uFarShoreY, SCENE_LAYOUT.lake.farShoreY);
      gl.uniform2f(u.uSunPos, SCENE_LAYOUT.sun.x, SCENE_LAYOUT.sun.y);
      gl.uniform1f(u.uSunIntensity, season.sunIntensity * lightingIntensity);
      gl.uniform1f(u.uShoreIce, season.shoreIce);
      gl.uniform1f(u.uSnowCover, season.snowCover);
      gl.uniform1i(u.uRippleOctaves, qCfg.waterRipplesOctaves);
      gl.uniform1i(u.uEnableReflection, qCfg.enableWaterReflection ? 1 : 0);
      gl.uniform3fv(u.uWaterDeep, pal.waterDeep);
      gl.uniform3fv(u.uWaterShallow, pal.waterShallow);
      gl.uniform3fv(u.uWaterHighlight, pal.waterHighlight);
      gl.uniform3fv(u.uFogColor, pal.fogColor);
      gl.uniform3fv(u.uSnowColor, pal.snowColor);
      gl.bindVertexArray(this.quadVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 7B. Foreground grassy bank, flowers, fallen leaves, snow, tree & swing shadows
    {
      const p = this.shaders.get('terrain');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform1f(u.uTime, simTime);
      gl.uniform1f(u.uWindForce, windForce);
      gl.uniform2f(u.uSwingSeat, swing.seatX, swing.seatY);
      gl.uniform1f(u.uFoliageDensity, season.foliageDensity);
      gl.uniform1f(u.uShadowSoftness, season.shadowSoftness);
      gl.uniform1f(u.uFallenLeafCover, season.fallenLeafCover);
      gl.uniform1f(u.uFlowerBloom, season.flowerBloom);
      gl.uniform1f(u.uSnowCover, season.snowCover);
      gl.uniform1f(u.uSnowMelt, season.snowMelt);
      gl.uniform1f(u.uSunIntensity, season.sunIntensity * lightingIntensity);
      gl.uniform3fv(u.uGrassTip, pal.grassTip);
      gl.uniform3fv(u.uGrassMid, pal.grassMid);
      gl.uniform3fv(u.uGrassShadow, pal.grassShadow);
      gl.uniform3fv(u.uSoilColor, pal.soilColor);
      gl.uniform3fv(u.uSnowColor, pal.snowColor);
      gl.uniform3fv(u.uSnowShadow, pal.snowShadow);
      gl.uniform3fv(u.uLeafHighlight, pal.leafHighlight);
      gl.uniform3fv(u.uLeafAlt, pal.leafAlt);
      gl.uniform3fv(u.uAmbientTint, pal.ambientTint);
      gl.bindVertexArray(this.quadVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 7C. Composite trunk/roots, vines, hanging swing, and front canopy cleanly in front of water & bank
    drawTreeBark();
    drawVines();
    drawSwing();
    drawFoliage(this.foliageFrontVAO, this.foliageData.frontCount);

    // 7C. Instanced pixel-art grass blades, wildflowers, shoreline reeds
    {
      const p = this.shaders.get('grass');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.uniform1f(u.uTime, simTime);
      gl.uniform1f(u.uWindForce, windForce);
      gl.uniform1f(u.uSnowCover, season.snowCover);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform2f(u.uSwingSeat, swing.seatX, swing.seatY);
      gl.uniform1f(u.uFoliageDensity, season.foliageDensity);
      gl.uniform1f(u.uShadowSoftness, season.shadowSoftness);
      gl.uniform1f(u.uFlowerBloom, season.flowerBloom);
      gl.uniform1f(u.uSunIntensity, season.sunIntensity * lightingIntensity);
      gl.uniform3fv(u.uGrassTip, pal.grassTip);
      gl.uniform3fv(u.uGrassMid, pal.grassMid);
      gl.uniform3fv(u.uGrassShadow, pal.grassShadow);
      gl.uniform3fv(u.uBarkMid, pal.barkMid);
      gl.uniform3fv(u.uSnowColor, pal.snowColor);
      gl.bindVertexArray(this.grassVAO);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.floor(this.grassData.count * qCfg.grassDensity));
    }

    // =========================================================================
    // PASS 8: Volumetric God Rays & Atmospheric Scattering -> litFBO
    // =========================================================================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.litFBO.fbo);
    {
      const p = this.shaders.get('lighting');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.texture);
      gl.uniform1i(u.uSceneTex, 0);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform2f(u.uSunPos, SCENE_LAYOUT.sun.x, SCENE_LAYOUT.sun.y);
      gl.uniform1f(u.uTime, simTime);
      gl.uniform1f(u.uWindForce, windForce);
      gl.uniform1f(u.uSunIntensity, season.sunIntensity);
      gl.uniform1f(u.uLightingIntensity, lightingIntensity);
      gl.uniform1f(u.uFoliageDensity, season.foliageDensity);
      gl.uniform1f(u.uFogDensity, season.fogDensity);
      gl.uniform1f(u.uColorTemperature, season.colorTemperature);
      gl.uniform3fv(u.uSunbeamColor, pal.sunbeamColor);
      gl.uniform3fv(u.uFogColor, pal.fogColor);
      gl.uniform3fv(u.uAmbientTint, pal.ambientTint);
      gl.uniform1i(u.uGodRaySamples, qCfg.godRaySamples);
      gl.bindVertexArray(this.quadVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // =========================================================================
    // PASS 9: GPU-Instanced Particles directly into litFBO
    // =========================================================================
    if (activeParticles > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const p = this.shaders.get('particles');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.uniform2f(u.uResolution, this.internalW, this.internalH);
      gl.uniform3fv(u.uLeafHighlight, pal.leafHighlight);
      gl.uniform3fv(u.uLeafMid, pal.leafMid);
      gl.uniform3fv(u.uLeafAlt, pal.leafAlt);
      gl.uniform3fv(u.uSnowColor, pal.snowColor);
      gl.uniform3fv(u.uSunbeamColor, pal.sunbeamColor);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleInstVBO);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, particleData.subarray(0, activeParticles * FLOATS_PER_PARTICLE));
      gl.bindVertexArray(this.particleVAO);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, activeParticles);
      gl.disable(gl.BLEND);
    }

    // =========================================================================
    // PASS 10: Optional Subtle Bloom + Nearest-Neighbor Crisp Composite to Canvas
    // =========================================================================
    if (qCfg.enableBloom) {
      const bw = this.bloomBrightFBO.width;
      const bh = this.bloomBrightFBO.height;
      gl.viewport(0, 0, bw, bh);

      // Bright extract
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomBrightFBO.fbo);
      const pb = this.shaders.get('bloomBright');
      gl.useProgram(pb.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.litFBO.texture);
      gl.uniform1i(pb.uniforms.uTex, 0);
      gl.bindVertexArray(this.quadVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // Horizontal blur
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomBlurAFBO.fbo);
      const pl = this.shaders.get('bloomBlur');
      gl.useProgram(pl.program);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomBrightFBO.texture);
      gl.uniform1i(pl.uniforms.uTex, 0);
      gl.uniform2f(pl.uniforms.uTexelOffset, 1 / bw, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // Vertical blur
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomBlurBFBO.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomBlurAFBO.texture);
      gl.uniform2f(pl.uniforms.uTexelOffset, 0, 1 / bh);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Final crisp pixel-art composite at output resolution (up to 4K!)
    gl.viewport(0, 0, this.outputW, this.outputH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    {
      const p = this.shaders.get('composite');
      const u = p.uniforms;
      gl.useProgram(p.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.litFBO.texture);
      gl.uniform1i(u.uSceneTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomBlurBFBO.texture);
      gl.uniform1i(u.uBloomTex, 1);
      gl.uniform1i(u.uEnableBloom, qCfg.enableBloom ? 1 : 0);
      gl.uniform1f(u.uLightingIntensity, lightingIntensity);
      gl.bindVertexArray(this.quadVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    gl.bindVertexArray(null);

    if (startedQuery && this.timerExt) {
      gl.endQuery(this.timerExt.TIME_ELAPSED_EXT);
    }
  }

  getShaderSources(): Record<string, { vert: string; frag: string }> {
    const out: Record<string, { vert: string; frag: string }> = {};
    for (const name of this.shaders.listNames()) {
      const entry = this.shaders.get(name);
      out[name] = { vert: entry.vertSource, frag: entry.fragSource };
    }
    return out;
  }

  getRendererName(): string {
    return this.rendererName;
  }

  handleContextLost(): void {
    this.contextLost = true;
    this.activeQuery = null;
  }

  handleContextRestored(): void {
    this.contextLost = false;
    this.initContext();
  }

  dispose(): void {
    const gl = this.gl;
    disposeRenderTarget(gl, this.backdropFBO);
    disposeRenderTarget(gl, this.sceneFBO);
    disposeRenderTarget(gl, this.litFBO);
    disposeRenderTarget(gl, this.bloomBrightFBO);
    disposeRenderTarget(gl, this.bloomBlurAFBO);
    disposeRenderTarget(gl, this.bloomBlurBFBO);

    gl.deleteBuffer(this.quadVBO);
    gl.deleteBuffer(this.treeVBO);
    gl.deleteBuffer(this.treeIBO);
    gl.deleteBuffer(this.vineVBO);
    gl.deleteBuffer(this.vineIBO);
    gl.deleteBuffer(this.foliageBackVBO);
    gl.deleteBuffer(this.foliageFrontVBO);
    gl.deleteBuffer(this.grassVBO);
    gl.deleteBuffer(this.grassBladeVBO);
    gl.deleteBuffer(this.particleInstVBO);

    gl.deleteVertexArray(this.quadVAO);
    gl.deleteVertexArray(this.treeVAO);
    gl.deleteVertexArray(this.vineVAO);
    gl.deleteVertexArray(this.foliageBackVAO);
    gl.deleteVertexArray(this.foliageFrontVAO);
    gl.deleteVertexArray(this.grassVAO);
    gl.deleteVertexArray(this.particleVAO);

    this.shaders.dispose();
  }
}
