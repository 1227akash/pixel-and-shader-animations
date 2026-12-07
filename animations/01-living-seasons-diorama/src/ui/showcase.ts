import type { PerformanceStats, SeasonParams } from '../config/types.ts';

export class DeveloperShowcase {
  readonly element: HTMLElement;
  private readonly statsEl: HTMLElement;
  private readonly tabsEl: HTMLElement;
  private readonly codeEl: HTMLElement;
  private shaders: Record<string, { vert: string; frag: string }> = {};
  private selectedShader = 'water';
  private isOpen = false;

  constructor(parent: HTMLElement) {
    this.element = document.createElement('section');
    this.element.className = 'showcase-panel';
    this.element.setAttribute('aria-label', 'Developer Showcase Mode');

    this.statsEl = document.createElement('div');
    this.statsEl.className = 'showcase-stats';

    const codeWrap = document.createElement('div');
    codeWrap.className = 'showcase-code-wrap';

    this.tabsEl = document.createElement('div');
    this.tabsEl.className = 'shader-tabs';

    this.codeEl = document.createElement('pre');
    this.codeEl.className = 'shader-pre';

    codeWrap.append(this.tabsEl, this.codeEl);
    this.element.append(this.statsEl, codeWrap);
    parent.appendChild(this.element);
  }

  setShaderSources(sources: Record<string, { vert: string; frag: string }>): void {
    this.shaders = sources;
    const names = Object.keys(sources);
    if (!names.includes(this.selectedShader) && names.length > 0) {
      this.selectedShader = names[0];
    }
    this.renderTabs();
    this.renderCode();
  }

  setOpen(open: boolean): void {
    this.isOpen = open;
    this.element.classList.toggle('open', open);
  }

  private renderTabs(): void {
    this.tabsEl.innerHTML = '';
    for (const name of Object.keys(this.shaders)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shader-tab ${name === this.selectedShader ? 'active' : ''}`;
      btn.textContent = `${name}.frag`;
      btn.addEventListener('click', () => {
        this.selectedShader = name;
        this.renderTabs();
        this.renderCode();
      });
      this.tabsEl.appendChild(btn);
    }
  }

  private renderCode(): void {
    const entry = this.shaders[this.selectedShader];
    this.codeEl.textContent = entry ? entry.frag.trim() : '// Loading shader…';
  }

  update(stats: PerformanceStats, season: SeasonParams, windForce: number): void {
    if (!this.isOpen) return;
    const gpuStr = stats.gpuTimeMs !== null ? `${stats.gpuTimeMs.toFixed(2)} ms` : 'N/A (driver)';
    const pct = (season.progress * 100).toFixed(1);
    this.statsEl.innerHTML = `
      <div class="stat-row"><span>Season</span><span>${season.seasonName.toUpperCase()} (${pct}%)</span></div>
      <div class="stat-row"><span>FPS (measured)</span><span>${stats.fps.toFixed(1)} fps</span></div>
      <div class="stat-row"><span>Frame Time</span><span>${stats.frameTimeMs.toFixed(2)} ms</span></div>
      <div class="stat-row"><span>GPU Time</span><span>${gpuStr}</span></div>
      <div class="stat-row"><span>Active Particles</span><span>${stats.activeParticles}</span></div>
      <div class="stat-row"><span>Pixel Buffer</span><span>${stats.internalWidth}x${stats.internalHeight}</span></div>
      <div class="stat-row"><span>Output Canvas</span><span>${stats.outputWidth}x${stats.outputHeight}</span></div>
      <div class="stat-row"><span>Quality Tier</span><span>${stats.activeQuality}</span></div>
      <div class="stat-row"><span>Wind Force</span><span>${windForce.toFixed(2)}</span></div>
      <div class="stat-row"><span>GPU Renderer</span><span>${stats.rendererName.slice(0, 26)}</span></div>
    `;
  }
}
