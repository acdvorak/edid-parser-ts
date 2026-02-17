/**
 * @fileoverview DisplayID 1.3 spec, section 4.3: Color Characteristics Data Block
 */

import type { DisplayIdDataBlockBase } from '../parser-types';
import { readU8 } from '../parser-utils';

export const DISPLAYID_COLOR_CHARACTERISTICS_TAG = 0x02 as const;

/**
 * Parsed Color Characteristics (tag 0x02) data block.
 */
export interface ColorCharacteristicsBlock extends DisplayIdDataBlockBase {
  blockType: 'color_characteristics';

  tag: typeof DISPLAYID_COLOR_CHARACTERISTICS_TAG;

  /** Block revision from the header (lower 3 bits of byte 1). */
  revision: number;

  /** Coordinate system used for all points in this block. */
  coordinateSystem: ColorCoordinateSystem;

  /**
   * Transfer characteristic block association id (bits 5-3 of byte 1).
   * - 0 means no association
   * - 1..15 means a corresponding Transfer Characteristic block is required
   */
  transferCharacteristicId: number;

  /** Whether the display uses spatial or temporal color (bit 7 of byte 3). */
  colorProduction: ColorProductionMode;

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
  standardColorSpaceIdValue?: StandardColorSpaceIdEnum | number;
  standardColorSpaceIdKind?: StandardColorSpaceIdKind;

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
export enum StandardColorSpaceIdEnum {
  srgb = 0,
  rec_601 = 1,
  rec_709 = 2,
  adobe_rgb_1998 = 3,
  dci_p3 = 4,
  ntsc_1953 = 5,
  ebu_tech_3213 = 6,
  adobe_wide_gamut_rgb = 7,
  dicom_part_14_gsdf = 8,
}

export type StandardColorSpaceIdKind = keyof typeof StandardColorSpaceIdEnum;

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
  x_or_u: ColorCoordinate12;
  /** y (if xy) or v' (if uv). */
  y_or_v: ColorCoordinate12;
}

function decode12BitFraction(raw12: number): ColorCoordinate12 {
  const v = raw12 / 4096; // 2^-12 resolution
  return { raw12, value: v };
}

/**
 * Decode one packed 3-byte (a,b) set:
 * - byte0: a bits 7..0
 * - byte1: a bits 11..8 in low nibble; b bits 3..0 in high nibble
 * - byte2: b bits 11..4
 */
function parseColorPoint(
  bytes: Uint8ClampedArray,
  offset: number,
  system: ColorCoordinateSystem,
): { point: ColorPoint; nextOffset: number } {
  const b0 = readU8(bytes, offset + 0);
  const b1 = readU8(bytes, offset + 1);
  const b2 = readU8(bytes, offset + 2);

  const aRaw12 = ((b1 & 0x0f) << 8) | b0;
  const bRaw12 = (b2 << 4) | ((b1 & 0xf0) >>> 4);

  return {
    point: {
      system,
      x_or_u: decode12BitFraction(aRaw12),
      y_or_v: decode12BitFraction(bRaw12),
    },
    nextOffset: offset + 3,
  };
}

/**
 * Parse a DisplayID 1.3 Color Characteristics (tag 0x02) block from bytes.
 *
 * The input must begin at the block tag byte (offset 0 of the block).
 */
function parseColorCharacteristicsBlockImpl(
  bytes: Uint8ClampedArray,
  blockOffset = 0,
): ColorCharacteristicsBlock {
  const tag = readU8(bytes, blockOffset + 0);
  if (tag !== DISPLAYID_COLOR_CHARACTERISTICS_TAG) {
    throw new Error(
      `Not a Color Characteristics block: tag=0x${tag.toString(16)}`,
    );
  }

  const b1 = readU8(bytes, blockOffset + 1);
  const payloadLength = readU8(bytes, blockOffset + 2);

  const revision = b1 & 0x07;
  const coordinateSystem =
    (b1 & 0x40) !== 0
      ? ColorCoordinateSystem.uv1976
      : ColorCoordinateSystem.xy1931;
  const transferCharacteristicId = (b1 >>> 3) & 0x07;

  const info = readU8(bytes, blockOffset + 3);
  const colorProduction =
    (info & 0x80) !== 0
      ? ColorProductionMode.temporal
      : ColorProductionMode.spatial;
  const numPrimaries = (info >>> 4) & 0x07;
  const numWhitePoints = info & 0x0f;

  const blockTotalLen = 3 + payloadLength;
  const blockEnd = blockOffset + blockTotalLen;
  if (blockEnd > bytes.length) {
    throw new RangeError(
      `Block overruns buffer: need ${blockEnd} bytes, have ${bytes.length}`,
    );
  }

  let cursor = blockOffset + 4;

  let standardColorSpaceId: StandardColorSpaceIdEnum | number | undefined;
  if (numPrimaries === 0) {
    const id = readU8(bytes, cursor);
    standardColorSpaceId = id <= 8 ? (id as StandardColorSpaceIdEnum) : id;
    cursor += 1;
  }

  const totalPoints = numPrimaries + numWhitePoints;
  const neededBytes = totalPoints * 3;
  if (cursor + neededBytes !== blockEnd) {
    // Spec defines payload length based on counts; enforce strictness to catch malformed data.
    throw new Error(
      `Unexpected payload sizing: cursor=${cursor}, points=${totalPoints}, ` +
        `expectedEnd=${cursor + neededBytes}, actualEnd=${blockEnd}`,
    );
  }

  const whitePoints: ColorPoint[] = [];
  let primaries: ColorPoint[] | undefined;

  if (numPrimaries > 0) {
    primaries = [];
    for (let i = 0; i < numPrimaries; i++) {
      const { point, nextOffset } = parseColorPoint(
        bytes,
        cursor,
        coordinateSystem,
      );
      primaries.push(point);
      cursor = nextOffset;
    }
  }

  for (let i = 0; i < numWhitePoints; i++) {
    const { point, nextOffset } = parseColorPoint(
      bytes,
      cursor,
      coordinateSystem,
    );
    whitePoints.push(point);
    cursor = nextOffset;
  }

  return {
    blockType: 'color_characteristics',
    tag: DISPLAYID_COLOR_CHARACTERISTICS_TAG,
    revision,
    payloadLength,
    rawPayload: bytes.slice(blockOffset + 3),
    coordinateSystem,
    transferCharacteristicId,
    colorProduction,
    numPrimaries,
    numWhitePoints,
    standardColorSpaceIdValue: standardColorSpaceId,
    standardColorSpaceIdKind: standardColorSpaceId
      ? (StandardColorSpaceIdEnum[standardColorSpaceId] as
          | StandardColorSpaceIdKind
          | undefined)
      : undefined,
    primaries,
    whitePoints,
  };
}

export function parseColorCharacteristicsBlock(
  tag: typeof DISPLAYID_COLOR_CHARACTERISTICS_TAG,
  revision: number,
  payload: Uint8ClampedArray,
): ColorCharacteristicsBlock {
  const bytes = new Uint8ClampedArray(payload.byteLength + 3);
  bytes[0] = tag;
  bytes[1] = revision;
  bytes[2] = payload.byteLength;
  bytes.set(payload, 3);

  const parsed = parseColorCharacteristicsBlockImpl(bytes);

  return parsed;
}
