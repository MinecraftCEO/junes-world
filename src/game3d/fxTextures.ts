/**
 * Dungeon Starter 3D - procedural effect textures.
 *
 * Three soft textures (glow, smoke, star) are baked into typed arrays at start
 * up: no image file, no base64 payload, no licence question - and yet every
 * particle gets the soft, glowing edge a hard mesh can never show. The 64 x 64
 * RGBA buffers are white with an alpha mask, so the effect code tint them per
 * skill colour.
 *
 * Pure typed arrays (DataTexture), so the headless effect check bakes and uses
 * the very same textures in node without a DOM.
 */
import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import type { Texture } from 'three';

/** 64 x 64 is plenty for an additive glow and costs 16 KB per texture. */
const SIZE = 64;

/** Alpha of one texel, in 0..1. */
type AlphaShader = (u: number, v: number) => number;

function bake(alpha: AlphaShader): DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const value = Math.round(255 * Math.max(0, Math.min(1, alpha((x + 0.5) / SIZE, (y + 0.5) / SIZE))));
      const index = (y * SIZE + x) * 4;
      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;
      data[index + 3] = value;
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** A round light blob: bright core, soft rim (the workhorse of every glow). */
const glowAlpha: AlphaShader = (u, v) => {
  const dx = u - 0.5;
  const dy = v - 0.5;
  const distance = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
  return (1 - distance) ** 2.4;
};

/** A few overlapping blobs with a wavy rim - smoke and dust instead of a ball. */
const SMOKE_BLOBS: readonly (readonly [number, number, number])[] = [
  [0.5, 0.52, 0.34],
  [0.36, 0.42, 0.26],
  [0.64, 0.45, 0.27],
  [0.5, 0.67, 0.22],
];

const smokeAlpha: AlphaShader = (u, v) => {
  let alpha = 0;
  for (const blob of SMOKE_BLOBS) {
    const distance = Math.hypot(u - blob[0], v - blob[1]) / blob[2];
    alpha = Math.max(alpha, (1 - Math.min(1, distance)) ** 1.7);
  }
  // The wave keeps the edge from looking like a perfect circle.
  const wave = 0.76 + 0.24 * Math.sin(u * 11.3 + 1.2) * Math.sin(v * 9.7 + 0.4);
  return alpha * wave;
};

/** Core plus four spikes: the flash of a hit, the burst of an ultimate. */
const starAlpha: AlphaShader = (u, v) => {
  const dx = Math.abs(u - 0.5) * 2;
  const dy = Math.abs(v - 0.5) * 2;
  const core = (1 - Math.min(1, Math.hypot(dx, dy))) ** 2.2;
  const horizontal = Math.max(0, 1 - dy * 6) * Math.max(0, 1 - dx * 0.85);
  const vertical = Math.max(0, 1 - dx * 6) * Math.max(0, 1 - dy * 0.85);
  return core * 1.15 + horizontal * 0.5 + vertical * 0.5;
};

export interface FxTextures {
  /** Soft round light. */
  readonly glow: Texture;
  /** Cloudy puff for dust and dark smoke. */
  readonly smoke: Texture;
  /** Four pointed flash. */
  readonly star: Texture;
}

let baked: FxTextures | null = null;

/** Bakes the three textures once and hands out the same instances afterwards. */
export function fxTextures(): FxTextures {
  if (!baked) {
    baked = {
      glow: bake(glowAlpha),
      smoke: bake(smokeAlpha),
      star: bake(starAlpha),
    };
  }
  return baked;
}
