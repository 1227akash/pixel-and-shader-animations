import { EXPORT_DIMENSIONS } from '../config/presets.ts';
import type { ExportProgress, ExportResolution } from '../config/types.ts';
import { buildTarArchive, type TarEntry } from '../utils/tar.ts';

export type DeterministicFrameRenderFn = (
  simTime: number,
  seasonProgress: number,
  dt: number,
  width: number,
  height: number
) => void;

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG from canvas'));
    }, 'image/png');
  });
}

export class SceneExporter {
  private cancelRequested = false;

  cancel(): void {
    this.cancelRequested = true;
  }

  async exportPngScreenshot(
    canvas: HTMLCanvasElement,
    resolution: ExportResolution,
    renderCleanFrame: (w: number, h: number) => void,
    restoreView: () => void
  ): Promise<void> {
    const { width, height } = EXPORT_DIMENSIONS[resolution];
    try {
      renderCleanFrame(width, height);
      const blob = await canvasToPngBlob(canvas);
      triggerDownload(blob, `living-seasons-${resolution}-${Date.now()}.png`);
    } finally {
      restoreView();
    }
  }

  /**
   * Real-time WebM recording via MediaRecorder.
   * Note: Browser MediaRecorder capture rate depends on hardware/browser encoding speed
   * and does not guarantee 120 FPS; for exact 120 FPS output use exportDeterministic120FpsTar().
   */
  async recordWebM(
    canvas: HTMLCanvasElement,
    durationSec: number,
    onProgress: (p: ExportProgress) => void
  ): Promise<void> {
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      throw new Error('MediaRecorder / canvas.captureStream is not supported in this browser.');
    }
    this.cancelRequested = false;
    const stream = canvas.captureStream(60);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 18_000_000,
    });

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: mimeType }));
      };
    });

    recorder.start(250);
    const startMs = performance.now();
    const totalMs = durationSec * 1000;

    while (!this.cancelRequested && performance.now() - startMs < totalMs) {
      const elapsed = Math.min(totalMs, performance.now() - startMs);
      onProgress({
        active: true,
        mode: 'webm',
        currentFrame: Math.round(elapsed / 1000),
        totalFrames: durationSec,
        message: `Recording WebM (${Math.round(elapsed / 1000)}s / ${durationSec}s)…`,
      });
      await new Promise((r) => setTimeout(r, 150));
    }

    recorder.stop();
    const blob = await donePromise;
    if (!this.cancelRequested) {
      triggerDownload(blob, `living-seasons-${Date.now()}.webm`);
    }
  }

  /**
   * Offline deterministic frame-by-frame export at exact 120 FPS (dt = 1/120s).
   * Packages sequential PNG frames + an FFmpeg encoding script into a single TAR archive.
   */
  async exportDeterministic120FpsTar(
    canvas: HTMLCanvasElement,
    resolution: ExportResolution,
    durationSec: number,
    startSimTime: number,
    startSeasonProgress: number,
    cycleDurationSec: number,
    renderDeterministic: DeterministicFrameRenderFn,
    restoreView: () => void,
    onProgress: (p: ExportProgress) => void
  ): Promise<void> {
    this.cancelRequested = false;
    const fps = 120;
    const dt = 1 / fps;
    const totalFrames = Math.max(1, Math.round(durationSec * fps));
    const { width, height } = EXPORT_DIMENSIONS[resolution];
    const entries: TarEntry[] = [];

    try {
      for (let frame = 0; frame < totalFrames; frame++) {
        if (this.cancelRequested) return;
        const t = startSimTime + frame * dt;
        const progress = (startSeasonProgress + (frame * dt) / Math.max(1, cycleDurationSec)) % 1;

        renderDeterministic(t, progress, dt, width, height);
        const blob = await canvasToPngBlob(canvas);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const name = `frames/frame_${String(frame + 1).padStart(6, '0')}.png`;
        entries.push({ name, data: bytes });

        if (frame % 4 === 0 || frame === totalFrames - 1) {
          onProgress({
            active: true,
            mode: 'frames120',
            currentFrame: frame + 1,
            totalFrames,
            message: `Rendering deterministic 120 FPS frame ${frame + 1}/${totalFrames} (${resolution})…`,
          });
          // Yield to UI event loop
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      const script = [
        '#!/usr/bin/env bash',
        'set -euo pipefail',
        '# Encodes exact 120 FPS lossless-source frames from Living Seasons',
        'ffmpeg -y -framerate 120 -i frames/frame_%06d.png -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p living_seasons_120fps.mp4',
        '',
      ].join('\n');
      entries.push({
        name: 'encode_120fps.sh',
        data: new TextEncoder().encode(script),
      });

      const tarBytes = buildTarArchive(entries);
      const tarBlob = new Blob([tarBytes], { type: 'application/x-tar' });
      triggerDownload(tarBlob, `living-seasons-120fps-${resolution}-${durationSec}s.tar`);
    } finally {
      restoreView();
    }
  }
}
