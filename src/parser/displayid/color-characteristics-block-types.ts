import type { DisplayIdDataBlockBase } from '../parser-types';

/**
 * Which chromaticity coordinate system is used by the block.
 * - xy: CIE 1931 (x,y)
 * - uv: CIE 1976 (u',v')
 */
export enum ColorCoordinateSystem {
  xy1931 = 'xy',
  uv1976 = 'uv',
}

/**
 * Indicates whether color is produced spatially (subpixels) or temporally
 * (field-sequential, etc.).
 */
export enum ColorProductionMode {
  spatial = 'spatial',
  temporal = 'temporal',
}

/**
 * Standard color space identifier used when Np (number of primaries) is 0.
 * Values match Table 4-15.
 */
export enum StandardColorSpaceId {
  sRGB = 0,
  rec601 = 1,
  rec709 = 2,
  adobeRgb1998 = 3,
  dciP3 = 4,
  ntsc1953 = 5,
  ebuTech3213 = 6,
  adobeWideGamutRgb = 7,
  dicomPart14Gsdf = 8,
}

/**
 * A single chromaticity coordinate stored as a 12-bit binary fraction.
 * The decoded value is raw / 4096.
 */
export interface ColorCoordinate12 {
  /** Raw 12-bit binary fraction (0..4095). */
  raw12: number;
  /** Decoded value in the range [0, ~0.9998]. */
  value: number;
}

/**
 * One (x,y) or (u',v') pair.
 */
export interface ColorPoint {
  /** Coordinate system used for this point (same for the whole block). */
  system: ColorCoordinateSystem;
  /** x (if xy) or u' (if uv). */
  a: ColorCoordinate12;
  /** y (if xy) or v' (if uv). */
  b: ColorCoordinate12;
}

/**
 * Parsed Color Characteristics (tag 0x02) data block.
 */
export interface ColorCharacteristicsBlock extends DisplayIdDataBlockBase {
  blockType: 'color_characteristics';

  /** DisplayID data block tag (always 0x02). */
  tag: 0x02;

  /** Block revision from the header (lower 3 bits of byte 1). */
  blockRevision: number;

  /** Coordinate system used for all points in this block. */
  coordinateSystemValue: ColorCoordinateSystem;

  /**
   * Transfer characteristic block association id (bits 5-3 of byte 1).
   * - 0 means no association
   * - 1..15 means a corresponding Transfer Characteristic block is required
   */
  transferCharacteristicId: number;

  /** Whether the display uses spatial or temporal color (bit 7 of byte 3). */
  colorProductionValue: ColorProductionMode;

  /**
   * Number of primaries (Np, bits 6-4 of byte 3).
   * If 0, the block uses standardColorSpaceId instead of explicit primaries.
   */
  numPrimaries: number;

  /** Number of white points (Nw, bits 3-0 of byte 3). */
  numWhitePoints: number;

  /**
   * Standard color space id (byte 4) when numPrimaries is 0.
   * If present, explicit primaries are not provided.
   */
  standardColorSpaceIdValue?: StandardColorSpaceId | number;
  standardColorSpaceIdKind?: keyof typeof StandardColorSpaceId;

  /**
   * Primary chromaticities in signal-channel order.
   * Present only when numPrimaries > 0.
   */
  primaries?: ColorPoint[];

  /**
   * White points, where the first entry is the default white point.
   */
  whitePoints: ColorPoint[];
}
