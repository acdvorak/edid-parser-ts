/* eslint-disable @typescript-eslint/no-non-null-assertion */

/**
 * @fileoverview DisplayID 2.0 spec, section 4.3: Video Timing Mode-related Data Blocks
 */

import { readU16LE } from '../parser-utils';

import type {
  ParsedBlock,
  Stereo3dSupport,
  Type9FormulaBasedTimingBlock,
  Type9FormulaBasedTimingDescriptor,
} from './type-9-formula-based-timing-types';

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
