import type { QualityPreset, ResolutionPreset } from './types.ts';

export interface QualityConfig {
  label: string;
  basePixelHeight: number;
  maxParticles: number;
  foliageRatio: number; // 0..1 fraction of generated foliage clusters drawn
  grassDensity: number; // 0..1
  godRaySamples: number;
  enableBloom: boolean;
  enableWaterReflection: boolean;
  waterRipplesOctaves: number;
}

export const QUALITY_CONFIGS: Record<Exclude<QualityPreset, 'auto'>, QualityConfig> = {
  ultra: {
    label: 'Ultra',
    basePixelHeight: 360,
    maxParticles: 3600,
    foliageRatio: 1.0,
    grassDensity: 1.0,
    godRaySamples: 24,
    enableBloom: true,
    enableWaterReflection: true,
    waterRipplesOctaves: 4,
  },
  high: {
    label: 'High',
    basePixelHeight: 270,
    maxParticles: 2400,
    foliageRatio: 0.88,
    grassDensity: 0.85,
    godRaySamples: 16,
    enableBloom: true,
    enableWaterReflection: true,
    waterRipplesOctaves: 3,
  },
  balanced: {
    label: 'Balanced',
    basePixelHeight: 240,
    maxParticles: 1500,
    foliageRatio: 0.72,
    grassDensity: 0.65,
    godRaySamples: 12,
    enableBloom: true,
    enableWaterReflection: true,
    waterRipplesOctaves: 2,
  },
  performance: {
    label: 'Performance',
    basePixelHeight: 180,
    maxParticles: 850,
    foliageRatio: 0.55,
    grassDensity: 0.45,
    godRaySamples: 8,
    enableBloom: false,
    enableWaterReflection: true,
    waterRipplesOctaves: 2,
  },
};

export const RESOLUTION_HEIGHTS: Record<Exclude<ResolutionPreset, 'auto'>, number> = {
  '180p': 180,
  '270p': 270,
  '360p': 360,
  '480p': 480,
};

export const EXPORT_DIMENSIONS: Record<'1080p' | '1440p' | '4k', { width: number; height: number }> = {
  '1080p': { width: 1920, height: 1080 },
  '1440p': { width: 2560, height: 1440 },
  '4k': { width: 3840, height: 2160 },
};

export const DEFAULT_CYCLE_DURATION_SEC = 120;
