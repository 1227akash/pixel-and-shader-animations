import { TIMELINE } from '../config/types.ts';

const DISPLAY_SOURCE: { line: number; text: string }[] = [
  { line: 105, text: 'function growTimeForY(y: number, t0: number, t1: number) {' },
  { line: 106, text: '  return t0 + ((y - Y0) / (Y1 - Y0)) * (t1 - t0);' },
  { line: 107, text: '}' },
  { line: 108, text: '' },
  { line: 109, text: 'export function buildChristmasScene(seed = 20251225) {' },
  { line: 110, text: '  const rng = new SeededRNG(seed);' },
  { line: 111, text: '  const tips = [];' },
  { line: 112, text: '' },
  { line: 113, text: '  // needles: whorls of drooping pine branches + snow tips' },
  { line: 114, text: '  for (let li = 0; li < 26; li++) {' },
  { line: 115, text: '    const y = Y0 + 0.02 + (li / 25) * (Y1 - Y0 - 0.07);' },
  { line: 116, text: '    const u = (y - Y0) / (Y1 - Y0);' },
  { line: 117, text: '    const R = envelope(u) + 0.04;' },
  { line: 118, text: '    const nb = Math.floor(6 + 13 * (1 - u));' },
  { line: 119, text: '    for (let b = 0; b < nb; b++) {' },
  { line: 120, text: '      const a = TAU * (b + 0.5 * rng.next()) / nb + li * 0.77;' },
  { line: 121, text: '      const L = R * rng.range(0.84, 1.06);' },
  { line: 122, text: '      for (let k = 0; k < Math.floor(24 + 145 * L); k++) {' },
  { line: 123, text: '        const s = Math.pow(rng.next(), 0.65);' },
  { line: 124, text: '        const by = y + 0.05 * s - 0.20 * s * s;' },
  { line: 125, text: '        const isSnow = s > 0.5 && rng.next() < (s - 0.5) * 0.65;' },
  { line: 126, text: '        pushPoint(bx, by, bz, isSnow ? SNOW : PINE, growTimeForY(by));' },
  { line: 127, text: '      }' },
  { line: 128, text: '      tips.push({ x: Math.cos(a) * L, y: y - 0.15, z: Math.sin(a) * L });' },
  { line: 129, text: '    }' },
  { line: 130, text: '  }' },
  { line: 131, text: '' },
  { line: 132, text: '  // dark inner core + textured trunk' },
  { line: 133, text: '  for (let i = 0; i < 3200; i++) {' },
  { line: 134, text: '    const r = 0.62 * envelope(u) * Math.sqrt(rng.next());' },
  { line: 135, text: '    pushPoint(cos(phi) * r, y, sin(phi) * r, CORE_GREEN, growTimeForY(y));' },
  { line: 136, text: '  }' },
  { line: 137, text: '' },
  { line: 138, text: '  // tinsel garland: gold spiral drooping with swags' },
  { line: 139, text: '  const turns = 3.4;' },
  { line: 140, text: '  for (let i = 0; i < 1900; i++) {' },
  { line: 141, text: '    const u = i / 1899;' },
  { line: 142, text: '    const ang = TAU * turns * u;' },
  { line: 143, text: '    const swag = -0.068 * Math.abs(Math.sin(ang * 2.5));' },
  { line: 144, text: '    const r = (envelope(u) + 0.075) * 0.96;' },
  { line: 145, text: '    pushPoint(cos(ang) * r, ygBase + swag, sin(ang) * r, GOLD, tGarland);' },
  { line: 146, text: '  }' },
  { line: 147, text: '' },
  { line: 148, text: '  // baubles: mostly crimson red, some gold & silver spheres' },
  { line: 149, text: '  for (const sp of fibonacciSphere(14)) {' },
  { line: 150, text: '    pushPoint(cx + sp.x * rad, y + sp.y * rad, cz + sp.z * rad, BAUBLE);' },
  { line: 151, text: '  }' },
  { line: 152, text: '' },
  { line: 153, text: '  // fairy lights twinkling on outer branch tips' },
  { line: 154, text: '  for (const tip of tips) {' },
  { line: 155, text: '    const pulse = 0.55 + 0.45 * Math.sin(t * 4.8 + phase);' },
  { line: 156, text: '    pushPoint(tip.x * 1.02, tip.y, tip.z * 1.02, WARM_BULB, tLights);' },
  { line: 157, text: '  }' },
  { line: 158, text: '' },
  { line: 159, text: '  // presents: 3D wrapped boxes with crossed ribbons & bows' },
  { line: 160, text: '  for (const g of giftSpecs) {' },
  { line: 161, text: '    const isRibbon = Math.abs(lx) < g.w * 0.14 || Math.abs(lz) < g.d * 0.14;' },
  { line: 162, text: '    pushPoint(wx, wy, wz, isRibbon ? g.rib : g.box, tPresents);' },
  { line: 163, text: '  }' },
  { line: 164, text: '' },
  { line: 165, text: '  // golden star + radiant burst rays & typewriter banner' },
  { line: 166, text: '  if (t >= TIMELINE.starStart) drawStarBurst(t - TIMELINE.starStart);' },
  { line: 167, text: '  if (t >= TIMELINE.messageStart) typeBanner("M E R R Y   C H R I S T M A S");' },
  { line: 168, text: '}' },
];

function highlightLine(raw: string): string {
  const esc = raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const commentIdx = esc.indexOf('//');
  const codePart = commentIdx >= 0 ? esc.slice(0, commentIdx) : esc;
  const commentPart = commentIdx >= 0 ? `<span class="tok-cm">${esc.slice(commentIdx)}</span>` : '';

  const highlighted = codePart
    .replace(/(".*?")/g, '<span class="tok-str">$1</span>')
    .replace(/\b(export|function|const|let|for|of|if|return|new)\b/g, '<span class="tok-kw">$1</span>')
    .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');

  return highlighted + commentPart;
}

export class CodeShowcasePanel {
  readonly panel: HTMLElement;
  private readonly fpsLabel: HTMLElement;
  private readonly codeScroll: HTMLElement;
  private readonly lineEls: HTMLElement[] = [];
  private userScrolled = false;

  constructor(parent: HTMLElement) {
    this.panel = document.createElement('section');
    this.panel.className = 'code-panel';

    const header = document.createElement('div');
    header.className = 'code-header';
    header.innerHTML = `
      <span class="file-name">christmas_tree.ts</span>
      <span class="run-status"><span class="run-dot"></span><span class="fps-text">running · 120 fps</span></span>
    `;
    this.fpsLabel = header.querySelector('.fps-text')!;

    this.codeScroll = document.createElement('div');
    this.codeScroll.className = 'code-scroll';
    this.codeScroll.addEventListener('wheel', () => {
      this.userScrolled = true;
    }, { passive: true });
    this.codeScroll.addEventListener('touchstart', () => {
      this.userScrolled = true;
    }, { passive: true });

    for (const item of DISPLAY_SOURCE) {
      const row = document.createElement('div');
      row.className = 'code-line';
      row.innerHTML = `<span class="ln">${item.line}</span><span class="src">${highlightLine(item.text)}</span>`;
      this.lineEls.push(row);
      this.codeScroll.appendChild(row);
    }

    const footer = document.createElement('div');
    footer.className = 'code-footer';
    footer.textContent = 'Space pause · R restart · C hide code · M sound · P screenshot · F fullscreen';

    this.panel.append(header, this.codeScroll, footer);
    parent.appendChild(this.panel);
  }

  resetScroll(): void {
    this.userScrolled = false;
    this.codeScroll.scrollTop = 0;
  }

  setVisible(visible: boolean): void {
    this.panel.classList.toggle('hidden', !visible);
  }

  update(t: number, fps: number, paused: boolean): void {
    this.fpsLabel.textContent = paused
      ? `paused · ${fps.toFixed(0)} fps`
      : `running · ${fps.toFixed(0)} fps`;

    // Determine active code block matching choreography phase
    let activeIdx = 4;
    if (t >= TIMELINE.messageStart) activeIdx = 62;
    else if (t >= TIMELINE.starStart) activeIdx = 60;
    else if (t >= TIMELINE.presentsStart) activeIdx = 55;
    else if (t >= TIMELINE.lightsStart) activeIdx = 49;
    else if (t >= TIMELINE.baublesStart) activeIdx = 44;
    else if (t >= TIMELINE.garlandStart) activeIdx = 36;
    else if (t >= TIMELINE.buildStart + 2.2) activeIdx = 28;
    else if (t >= TIMELINE.buildStart) activeIdx = 12;

    for (let i = 0; i < this.lineEls.length; i++) {
      this.lineEls[i].classList.toggle('active', Math.abs(i - activeIdx) <= 1);
    }

    if (!this.userScrolled) {
      const maxScroll = Math.max(0, this.codeScroll.scrollHeight - this.codeScroll.clientHeight);
      const progress = Math.min(1, t / 16.5);
      const targetScroll = maxScroll * progress;
      this.codeScroll.scrollTop += (targetScroll - this.codeScroll.scrollTop) * 0.08;
    }
  }
}
