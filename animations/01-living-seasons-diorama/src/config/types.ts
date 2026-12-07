export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

export type QualityPreset = 'auto' | 'ultra' | 'high' | 'balanced' | 'performance';

export type ResolutionPreset = 'auto' | '180p' | '270p' | '360p' | '480p';

export type ExportResolution = '1080p' | '1440p' | '4k';

export type RGB = [number, number, number];

export interface SeasonPalette {
  skyTop: RGB;
  skyMid: RGB;
  skyHorizon: RGB;
  sunColor: RGB;
  cloudLit: RGB;
  cloudShade: RGB;
  mountainFar: RGB;
  mountainMid: RGB;
  distantForest: RGB;
  fogColor: RGB;
  waterDeep: RGB;
  waterShallow: RGB;
  waterHighlight: RGB;
  barkLight: RGB;
  barkMid: RGB;
  barkDark: RGB;
  leafHighlight: RGB;
  leafMid: RGB;
  leafShadow: RGB;
  leafAlt: RGB;
  grassTip: RGB;
  grassMid: RGB;
  grassShadow: RGB;
  soilColor: RGB;
  snowColor: RGB;
  snowShadow: RGB;
  sunbeamColor: RGB;
  ambientTint: RGB;
}

export interface SeasonParams {
  seasonIndex: number; // 0..4 continuous
  seasonName: SeasonName;
  progress: number; // 0..1 within full cycle
  /** 0..1 per-season weights (sum = 1) */
  springWeight: number;
  summerWeight: number;
  autumnWeight: number;
  winterWeight: number;
  /** Biological & environmental drivers (all 0..1) */
  foliageGrowth: number;
  foliageDensity: number;
  autumnShift: number;
  flowerBloom: number;
  fallenLeafCover: number;
  snowCover: number;
  snowMelt: number;
  shoreIce: number;
  sunIntensity: number;
  fogDensity: number;
  shadowSoftness: number;
  waterChoppiness: number;
  colorTemperature: number; // -1 cool winter .. +1 warm golden
  palette: SeasonPalette;
}

export interface AppSettings {
  paused: boolean;
  autoCycle: boolean;
  cycleDurationSec: number;
  animationSpeed: number;
  windIntensity: number; // 0..2 multiplier (1 = natural)
  particleDensity: number; // 0..2 multiplier
  lightingIntensity: number; // 0..2 multiplier
  quality: QualityPreset;
  resolution: ResolutionPreset;
  soundEnabled: boolean;
  firefliesEnabled: boolean;
  showcaseMode: boolean;
  showControls: boolean;
}

export interface SwingState {
  angle: number; // radians
  angularVelocity: number;
  ropeBow: number;
  seatX: number;
  seatY: number;
  anchorX: number;
  anchorY: number;
}

export interface PerformanceStats {
  fps: number;
  frameTimeMs: number;
  gpuTimeMs: number | null;
  activeParticles: number;
  internalWidth: number;
  internalHeight: number;
  outputWidth: number;
  outputHeight: number;
  activeQuality: Exclude<QualityPreset, 'auto'>;
  rendererName: string;
}

export interface ExportProgress {
  active: boolean;
  mode: 'png' | 'webm' | 'frames120';
  currentFrame: number;
  totalFrames: number;
  message: string;
}
