/**
 * @fileoverview DisplayID 2.0 spec, section 4.3: Video Timing Mode-related Data Blocks
 */

import { type Enum, enumOf } from '../../util/enums';

import { type DisplayIdBlockBase, Stereo3dSupportEnum } from './common';

export const DISPLAYID_TYPE_9_FORMULA_TIMING_TAG = 0x24 as const;

/**
 * DisplayID 2.0 Type IX Timing - Formula-based Data Block (tag 0x24).
 *
 * Parses one block containing N 6-byte formula-based timing descriptors.
 */
export interface Type9FormulaTimingBlock extends DisplayIdBlockBase {
  kind: 'type_9_timing_formula';

  /** Data block tag byte. Always 0x24. */
  tag: typeof DISPLAYID_TYPE_9_FORMULA_TIMING_TAG;

  revision: number;

  /** Formula-based timing descriptors in priority order. */
  descriptors: Type9FormulaTimingDescriptor[];
}

/** Formula/algorithm selector (descriptor byte 0, bits 2:0). */
export enum TimingFormulaAlgorithmEnum {
  /** CVT v1.2+ standard blanking. */
  cvt12_or_higher_standard_blanking = 0b000,
  /** CVT v1.1+ reduced blanking. */
  cvt11_or_higher_reduced_blanking = 0b001,
  /** CVT v1.2+ reduced blanking. */
  cvt12_or_higher_reduced_blanking = 0b010,
}

/** One 6-byte Type IX formula-based timing descriptor. */
export interface Type9FormulaTimingDescriptor {
  /** Timing formula/algorithm. */
  algorithm: Enum<typeof TimingFormulaAlgorithmEnum>;

  /** True if refreshRate * (1000/1001) is supported (descriptor byte 0, bit 4). */
  supportsVideoOptimizedRefreshRate: boolean;

  /** 3D stereo support field. */
  stereo3dSupport: Enum<typeof Stereo3dSupportEnum>;

  /** Horizontal active image pixels (bytes 1-2, little-endian). */
  horizontalActivePixels: number;

  /** Vertical active image lines (bytes 3-4, little-endian). */
  verticalActiveLines: number;

  /**
   * Refresh rate in Hz (byte 5).
   *
   * Spec allows 1..256 Hz encoded as 0x00..0xFF. This parser maps 0x00 to 256.
   */
  refreshRateHz: number;

  /** Raw refresh rate byte value (0x00..0xFF). */
  refreshRateRaw: number;
}

/** Parse a little-endian 16-bit value. */
function u16le(bytes: Uint8Array, o: number): number {
  return bytes[o]! | (bytes[o + 1]! << 8);
}

function parseType9FormulaTimingDescriptor(
  bytes: Uint8Array,
  offset = 0,
): Type9FormulaTimingDescriptor {
  const opts = bytes[offset + 0]!;
  const algorithm = opts & 0b0000_0111;
  const supportsVideoOptimizedRefreshRate = (opts & 0b0001_0000) !== 0;
  const stereo3dSupport = ((opts >> 5) & 0b11) as Stereo3dSupportEnum;

  const hActive = u16le(bytes, offset + 1);
  const vActive = u16le(bytes, offset + 3);

  const refreshRateRaw = bytes[offset + 5]!;
  const refreshRateHz = refreshRateRaw === 0 ? 256 : refreshRateRaw;

  return {
    algorithm: enumOf(TimingFormulaAlgorithmEnum, algorithm),
    supportsVideoOptimizedRefreshRate,
    stereo3dSupport: enumOf(Stereo3dSupportEnum, stereo3dSupport),
    horizontalActivePixels: hActive,
    verticalActiveLines: vActive,
    refreshRateHz,
    refreshRateRaw,
  };
}

/**
 * Parse a Type IX Formula-based Data Block (tag 0x24).
 *
 * @param bytes Full DisplayID byte array.
 * @param offset Offset to the start of the block tag byte.
 */
export function parseType9FormulaTimingBlock(
  bytes: Uint8Array,
  offset = 0,
): Type9FormulaTimingBlock {
  const tag = bytes[offset];
  if (tag !== DISPLAYID_TYPE_9_FORMULA_TIMING_TAG) {
    throw new Error(
      `Type IX tag mismatch: expected 0x24, got 0x${tag?.toString(16)}`,
    );
  }

  const revOther = bytes[offset + 1]!;
  const revision = revOther & 0b111;

  const payloadLength = bytes[offset + 2]!;

  if (payloadLength < 6 || payloadLength > 246 || payloadLength % 6 !== 0) {
    throw new Error(`Type IX payloadLength invalid: ${payloadLength}`);
  }

  const descCount = payloadLength / 6;
  const descriptors: Type9FormulaTimingDescriptor[] = [];

  let p = offset + 3;
  for (let i = 0; i < descCount; i++) {
    descriptors.push(parseType9FormulaTimingDescriptor(bytes, p));
    p += 6;
  }

  return {
    kind: 'type_9_timing_formula',
    tag: DISPLAYID_TYPE_9_FORMULA_TIMING_TAG,
    revision,
    bytes,
    descriptors,
  };
}

export function isType9FormulaTimingBlock(
  tag: number,
): tag is typeof DISPLAYID_TYPE_9_FORMULA_TIMING_TAG {
  return tag === DISPLAYID_TYPE_9_FORMULA_TIMING_TAG;
}
