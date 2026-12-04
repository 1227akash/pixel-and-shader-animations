# 02 · ASCII 3D Christmas Tree

Real-time 3D rotating ASCII Christmas tree choreography rendered in WebGL 2.0 with a live syntax-highlighted scrolling code panel.

## Choreography Stages

1. `0.0s – 1.2s`: 3D swirling winter snowfall & snow-dusted ground plane.
2. `1.2s – 4.8s`: Bottom-to-top pine branch whorl & frosted needle growth + textured trunk + dark inner core.
3. `4.6s – 6.8s`: Spiraling gold tinsel garland with drooping swags.
4. `6.5s – 8.4s`: 3D spherical baubles (crimson, gold, silver).
5. `8.2s – 10.0s`: Pulsing branch-tip fairy lights with WebGL bloom glow.
6. `9.8s – 11.8s`: 3D wrapped gift boxes with crossed ribbons and bows.
7. `11.8s+`: Golden five-pointed star with radiating burst rays.
8. `13.8s+`: Festive pulsing typewriter banner (`M E R R Y   C H R I S T M A S`).

## Controls

- `Space` — Pause / Resume
- `R` — Restart choreography from `0.00s`
- `C` / `H` — Show / Hide live scrolling code panel
- `M` — Toggle optional procedural Web Audio holiday chimes (muted by default)
- `P` — Save crisp PNG screenshot
- `F` — Toggle Fullscreen

## Run & Test

```bash
pnpm install
pnpm dev
pnpm typecheck && pnpm test && pnpm build
```
