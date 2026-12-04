# Living Seasons — 120 FPS Procedural Pixel Art Nature Animation

Real-time, 100% procedural WebGL 2.0 nature diorama rendering an ancient tree, wooden swing, tranquil turquoise lake, distant mountains, grassy wildflower meadow, volumetric sunbeams, and GPU-accelerated particles seamlessly cycling through Spring, Summer, Autumn, and Winter.

## Highlights

- **Zero External Assets**: Every tree branch, bark fissure, leaf cluster, hanging vine, mountain ridge, ripple, volumetric god ray, particle, and soundscape is synthesized procedurally in TypeScript & GLSL ES 3.0.
- **Crisp Pixel Art Pipeline**: Renders to a configurable internal pixel buffer (`180p` / `270p` / `360p` / `480p` / `Auto`) with 4×4 Bayer dithering and upscales via `GL_NEAREST` up to 4K.
- **Continuous 4-Season Cycle**: Default 120s loop (`0–30s` Spring, `30–60s` Summer, `60–90s` Autumn, `90–120s` Winter) with cyclic smootherstep interpolation across Winter → Spring.
- **120 FPS Architecture**: Uncapped `requestAnimationFrame`, fixed-timestep 240 Hz swing pendulum physics with render interpolation, zero-GC pooled GPU instanced particles, automatic quality scaling (`Auto`, `Ultra`, `High`, `Balanced`, `Performance`), and WebGL context-loss recovery.
- **Optional Audio & Developer Showcase**: Muted-by-default Web Audio API nature soundscape and a toggleable bottom GLSL shader + telemetry drawer.
- **Exports**: Clean `1080p`/`1440p`/`4K` PNG screenshots, browser WebM capture, and offline deterministic **120 FPS frame-by-frame `.tar` + FFmpeg script** export.

## Getting Started

```bash
pnpm install
pnpm dev
```

Run checks and production build:

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Controls & Shortcuts

The interface is hidden by default; click the subtle **Controls** pill in the top-right corner or press:

- `H` — Show/hide controls
- `Space` — Play / Pause
- `F` — Toggle Fullscreen
- `D` — Toggle Developer Showcase Mode (GLSL source & live telemetry)
- `R` — Reset scene

## Offline 120 FPS Video Encoding

1. Open **Controls → Tune & Export** and click **Offline 120 FPS Frames (.tar)**.
2. Extract the downloaded `.tar` archive and run the included FFmpeg script:

```bash
tar -xf living-seasons-120fps-*.tar
bash encode_120fps.sh
```
