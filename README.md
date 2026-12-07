# Pixel & Shader Animations

A growing collection of real-time, 100% procedural pixel-art, WebGL 2.0, GLSL shader, and GPU-accelerated animations built entirely in code — with zero prerecorded videos or external raster assets.

Each animation lives in its own self-contained folder under [`animations/`](animations/) with a distinct creative name, full source code, shaders, tests, and local documentation.

---

## Animations Catalog

| # | Name | Style & Tech | Key Features | Source |
|---|------|--------------|--------------|--------|
| 01 | **Living Seasons Diorama** | WebGL 2.0 · GLSL ES 3.0 · TypeScript · Web Audio API | 120 FPS target, 4-season continuous cycle (Spring → Summer → Autumn → Winter), procedural ancient tree & bark, 4,200 instanced foliage clusters, 240 Hz wooden swing physics, distorted lake reflections, volumetric god rays, GPU particle pool, 4K PNG & offline 120 FPS `.tar` export | [`animations/01-living-seasons-diorama`](animations/01-living-seasons-diorama/) |
| 02 | **ASCII 3D Christmas Tree** | WebGL 2.0 · GLSL Font Atlas · TypeScript · Web Audio API | Real-time 3D Z-buffered ASCII point-cloud rotation, multi-stage choreography (snowfall → pine whorls → gold garland → 3D baubles → twinkling fairy lights → wrapped presents → starburst star → typewriter banner), circular bloom glow, live scrolling syntax-highlighted code showcase, optional holiday chimes | [`animations/02-ascii-christmas-tree`](animations/02-ascii-christmas-tree/) |
| 03 | **ASCII Magic Studio** | Vanilla ES Modules · HTML5 Canvas 2D · Halftone &amp; Glyph Atlas | All 734 animated ASCII art pieces across 24 categories from `kailashsr38/ascii-magic-art`, 3 themes (*Obsidian*, *Phosphor*, *Paper*), 11 character looks + custom ramps, CRT glow, PNG wallpaper presets, WebM loop recording, and live GitHub Pages site (`https://1227akash.github.io/pixel-and-shader-animations/`) | [`animations/03-ascii-magic-studio`](animations/03-ascii-magic-studio/) |

---

## 01 · Living Seasons Diorama — Visual Overview

A living pixel-art landscape painting featuring an ancient tree, hanging vines, wooden swing, tranquil turquoise lake, distant mountains, wildflower meadow, and volumetric sunbeams transforming seamlessly across all four seasons inside a single persistent environment.

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/previews/01-living-seasons-diorama/spring.webp" alt="Living Seasons Diorama — Spring" width="100%" /><br/>
      <strong>Spring</strong> — Fresh green canopy, cherry blossom accents, wildflowers &amp; butterflies
    </td>
    <td align="center" width="50%">
      <img src="assets/previews/01-living-seasons-diorama/summer.webp" alt="Living Seasons Diorama — Summer" width="100%" /><br/>
      <strong>Summer</strong> — Dense emerald foliage, golden sunbeams &amp; sparkling lake reflections
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="assets/previews/01-living-seasons-diorama/autumn.webp" alt="Living Seasons Diorama — Autumn" width="100%" /><br/>
      <strong>Autumn</strong> — Amber &amp; crimson leaves, fluttering leaf fall &amp; warm golden light
    </td>
    <td align="center" width="50%">
      <img src="assets/previews/01-living-seasons-diorama/winter.webp" alt="Living Seasons Diorama — Winter" width="100%" /><br/>
      <strong>Winter</strong> — Bare snow-topped branches, snow-capped swing, snowfall &amp; shoreline ice
    </td>
  </tr>
</table>

See [`animations/01-living-seasons-diorama/README.md`](animations/01-living-seasons-diorama/README.md) for shader details, keyboard shortcuts, and offline 120 FPS FFmpeg encoding instructions.

---

## 02 · ASCII 3D Christmas Tree — Visual Overview

A 3D rotating ASCII art Christmas tree choreography on a starry snowfall night sky, paired with a live auto-scrolling syntax-highlighted code panel (`christmas_tree.ts`).

<p align="center">
  <img src="assets/previews/02-ascii-christmas-tree/preview.webp" alt="ASCII 3D Christmas Tree" width="420" /><br/>
  <strong>ASCII 3D Christmas Tree</strong> — 3D Z-buffered ASCII glyphs, radial star &amp; fairy-light bloom, wrapped gifts, and typewriter banner
</p>

See [`animations/02-ascii-christmas-tree/README.md`](animations/02-ascii-christmas-tree/README.md) for choreography stages and controls.

---

## Quick Start

Pick any animation folder under `animations/` and run it locally with `pnpm`:

```bash
cd animations/01-living-seasons-diorama
pnpm install
pnpm dev
```

Run typechecking, unit tests, and production build:

```bash
pnpm typecheck
pnpm test
pnpm build
```

---

## Repository Structure & Adding New Animations

```text
pixel-and-shader-animations/
├── README.md
├── assets/
│   └── previews/
│       └── 01-living-seasons-diorama/   # Preview images for README gallery
└── animations/
    ├── 01-living-seasons-diorama/       # First procedural animation project
    └── 02-<next-unique-animation-name>/ # Future standalone animations
```

When adding a new animation:
1. Create a uniquely named directory under `animations/<NN>-<slug>/`.
2. Include its own `README.md`, runnable source code, shaders, and tests.
3. Add preview captures under `assets/previews/<NN>-<slug>/` and append an entry to the **Animations Catalog** table above.
