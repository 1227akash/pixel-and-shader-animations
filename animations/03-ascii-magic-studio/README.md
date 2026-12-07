# ASCII Magic Studio

An architectural kinetic ASCII exhibition and export studio built around [`kailashsr38/ascii-magic-art`](https://github.com/kailashsr38/ascii-magic-art) containing all **734 animated ASCII art pieces** across **24 categories**.

## Features

- **All 734 Live Pieces**: Viewport-aware lazy playback keeps scrolling smooth while animating every piece cleanly.
- **3 Studio Themes**: Switch between *Obsidian*, *Phosphor*, and *Paper*.
- **11 Looks + Custom Ramps**: Preview the entire gallery or customize individual pieces in *Original*, *Halftone Dots*, *ASCII*, *Dense ASCII*, *Numbers*, *Binary*, *Letters*, *Blocks*, *Squares*, *Lines*, *Dither*, or your own custom characters.
- **Interactive Piece Studio**:
  - Play/Pause, Step `+0.25s`, Speed (`0.25×`–`3×`), Font Size, Stage Background, CRT Glow toggle.
  - Halftone controls (`Contrast`, `Dot Size`, `Dot Density`, `Steps`) & `Monochrome` / `Redraw text & lines (all)`.
  - Dynamic custom parameters for interactive pieces (`repo-star-button`, `star-history-climb`, `star-milestone`).
  - Copy `<ascii-art>` Web Component, ES Module snippet, CLI command, AI Agent Prompt, Plain Frame, or Markdown block.
  - Export **PNG / Wallpapers** across 9 presets (`Desktop 4K`, `Phone`, `YouTube`, `GitHub Social`, etc.) and record **WebM loops**.

## Run Locally

```bash
npm start
# or
node server.mjs
```

Then open `http://127.0.0.1:4173` in your browser.

## Rebuild Catalog & Verify

```bash
npm run build:catalog
npm test
```
