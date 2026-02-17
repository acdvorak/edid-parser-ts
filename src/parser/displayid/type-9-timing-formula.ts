/* eslint-disable @typescript-eslint/no-non-null-assertion */

/**
 * @fileoverview DisplayID 2.0 spec, section 4.3: Video Timing Mode-related Data Blocks
 */

import { readU16LE } from '../parser-utils';

/**
 * DisplayID 2.0 Type IX Timing - Formula-based Data Block (tag 0x24).
 *
 * Parses one block containing N 6-byte formula-based timing descriptors.
 */
export interface Type9FormulaBasedTimingBlock {
  /** Data block tag byte. Always 0x24. */
  readonly tag: 0x24;

  /** Block revision (bits 2:0 of byte 0x01). */
  readonly revision: number;

  /** Payload length in bytes (byte 0x02). */
  readonly payloadLength: number;

  /** Formula-based timing descriptors in priority order. */
  readonly descriptors: readonly Type9FormulaBasedTimingDescriptor[];
}

/** Formula/algorithm selector (descriptor byte 0, bits 2:0). */
export enum TimingFormulaAlgorithm {
  /** CVT v1.2+ standard blanking. */
  Cvt12OrHigherStandardBlanking = 0b000,
  /** CVT v1.1+ reduced blanking. */
  Cvt11OrHigherReducedBlanking = 0b001,
  /** CVT v1.2+ reduced blanking. */
  Cvt12OrHigherReducedBlanking = 0b010,
}

/** 3D stereo support flags (descriptor byte 0, bits 6:5). */
export enum Stereo3dSupport {
  /** Always mono. */
  AlwaysMono = 0b00,
  /** Always stereo. */
  AlwaysStereo = 0b01,
  /** Mono or stereo depending on user action. */
  MonoOrStereoUserSelectable = 0b10,
  /** Reserved value. */
  Reserved = 0b11,
}

/** One 6-byte Type IX formula-based timing descriptor. */
export interface Type9FormulaBasedTimingDescriptor {
  /** Timing formula/algorithm. */
  readonly algorithm: TimingFormulaAlgorithm | number;

  /** True if refreshRate * (1000/1001) is supported (descriptor byte 0, bit 4). */
  readonly supportsVideoOptimizedRefreshRate: boolean;

  /** 3D stereo support field. */
  readonly stereo3dSupport: Stereo3dSupport;

  /** Horizontal active image pixels (bytes 1-2, little-endian). */
  readonly horizontalActivePixels: number;

  /** Vertical active image lines (bytes 3-4, little-endian). */
  readonly verticalActiveLines: number;

  /**
   * Refresh rate in Hz (byte 5).
   *
   * Spec allows 1..256 Hz encoded as 0x00..0xFF. This parser maps 0x00 to 256.
   */
  readonly refreshRateHz: number;

  /** Raw refresh rate byte value (0x00..0xFF). */
  readonly refreshRateRaw: number;
}

export interface ParsedBlock<TBlock> {
  /** Parsed block object. */
  readonly block: TBlock;
  /** Total length in bytes including 3-byte header. */
  readonly byteLength: number;
}

/**
 * Parse a Type IX Formula-based Data Block (tag 0x24).
 *
 * @param bytes Full DisplayID byte array.
 * @param offset Offset to the start of the block tag byte.
 */
export function parseType9FormulaBasedTimingBlock(
  bytes: Uint8ClampedArray,
  offset = 0,
): ParsedBlock<Type9FormulaBasedTimingBlock> {
  const tag = bytes[offset];
  if (tag !== 0x24) {
    throw new Error(
      `Type IX tag mismatch: expected 0x24, got 0x${tag?.toString(16)}`,
    );
  }

  const revOther = bytes[offset + 1]!;
  const revision = revOther & 0b111;

  const payloadLength = bytes[offset + 2]!;
  const byteLength = 3 + payloadLength;

  if (payloadLength < 6 || payloadLength > 246 || payloadLength % 6 !== 0) {
    throw new Error(`Type IX payloadLength invalid: ${payloadLength}`);
  }

  const descCount = payloadLength / 6;
  const descriptors: Type9FormulaBasedTimingDescriptor[] = [];

  let p = offset + 3;
  for (let i = 0; i < descCount; i++) {
    descriptors.push(parseType9FormulaBasedTimingDescriptor(bytes, p));
    p += 6;
  }

  return {
    block: {
      tag: 0x24,
      revision,
      payloadLength,
      descriptors,
    },
    byteLength,
  };
}

function parseType9FormulaBasedTimingDescriptor(
  bytes: Uint8ClampedArray,
  offset: number,
): Type9FormulaBasedTimingDescriptor {
  const opts = bytes[offset + 0]!;
  const algorithm = opts & 0b0000_0111;
  const supportsVideoOptimizedRefreshRate = (opts & 0b0001_0000) !== 0;
  const stereo3dSupport = ((opts >> 5) & 0b11) as Stereo3dSupport;

  const hActive = readU16LE(bytes, offset + 1)!;
  const vActive = readU16LE(bytes, offset + 3)!;

  const refreshRateRaw = bytes[offset + 5]!;
  const refreshRateHz = refreshRateRaw === 0 ? 256 : refreshRateRaw;

  return {
    algorithm,
    supportsVideoOptimizedRefreshRate,
    stereo3dSupport,
    horizontalActivePixels: hActive,
    verticalActiveLines: vActive,
    refreshRateHz,
    refreshRateRaw,
  };
}
