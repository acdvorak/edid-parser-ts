/* eslint-disable @typescript-eslint/no-non-null-assertion */

/**
 * @fileoverview DisplayID 2.0 spec, section 4.3: Video Timing Mode-related Data Blocks
 */

import { readU16LE } from '../parser-utils';

import type {
  ParsedBlock,
  Stereo3dSupport,
  Type7DetailedTimingBlock,
  Type7DetailedTimingDescriptor,
} from './type-7-detailed-timing-types';

function parseType7DetailedTimingDescriptor(
  bytes: Uint8ClampedArray,
  offset: number,
): Type7DetailedTimingDescriptor {
  const pixelClockKHz =
    (bytes[offset + 0]! << 0) |
    (bytes[offset + 1]! << 8) |
    (bytes[offset + 2]! << 16);

  const opts = bytes[offset + 3]!;
  const aspectRatio = opts & 0x0f;
  const isInterlaced = (opts & 0b0001_0000) !== 0;
  const stereo3dSupport = ((opts >> 5) & 0b11) as Stereo3dSupport;
  const isPreferred = (opts & 0b1000_0000) !== 0;

  const hActive = readU16LE(bytes, offset + 4)!;
  const hBlank = readU16LE(bytes, offset + 6)!;

  const hFrontPorchLow = bytes[offset + 8]!;
  const hFrontPorchHigh7 = bytes[offset + 9]! & 0x7f;
  const horizontalFrontPorchPixels = (hFrontPorchHigh7 << 8) | hFrontPorchLow;

  const horizontalSyncPolarityPositive = (bytes[offset + 9]! & 0x80) !== 0;

  const hSyncWidth = readU16LE(bytes, offset + 10)!;

  const vActive = readU16LE(bytes, offset + 12)!;
  const vBlank = readU16LE(bytes, offset + 14)!;

  const vFrontPorchLow = bytes[offset + 16]!;
  const vFrontPorchHigh7 = bytes[offset + 17]! & 0x7f;
  const verticalFrontPorchLines = (vFrontPorchHigh7 << 8) | vFrontPorchLow;

  const verticalSyncPolarityPositive = (bytes[offset + 17]! & 0x80) !== 0;

  const vSyncWidth = readU16LE(bytes, offset + 18)!;

  return {
    pixelClockKHz,
    aspectRatio,
    isInterlaced,
    stereo3dSupport,
    isPreferred,
    horizontalActivePixels: hActive,
    horizontalBlankPixels: hBlank,
    horizontalFrontPorchPixels,
    horizontalSyncWidthPixels: hSyncWidth,
    horizontalSyncPolarityPositive,
    verticalActiveLines: vActive,
    verticalBlankLines: vBlank,
    verticalFrontPorchLines,
    verticalSyncWidthLines: vSyncWidth,
    verticalSyncPolarityPositive,
  };
}

/**
 * Parse a Type VII Detailed Timing Data Block (tag 0x22).
 *
 * @param bytes Full DisplayID byte array.
 * @param offset Offset to the start of the block tag byte.
 */
export function parseType7DetailedTimingBlock(
  bytes: Uint8ClampedArray,
  offset = 0,
): ParsedBlock<Type7DetailedTimingBlock> {
  const tag = bytes[offset]!;
  if (tag !== 0x22) {
    throw new Error(
      `Type VII tag mismatch: expected 0x22, got 0x${tag.toString(16)}`,
    );
  }

  const revOther = bytes[offset + 1]!;
  const revision = revOther & 0b111;

  const payloadLength = bytes[offset + 2]!;
  const byteLength = 3 + payloadLength;

  if (payloadLength < 20 || payloadLength > 240 || payloadLength % 20 !== 0) {
    throw new Error(`Type VII payloadLength invalid: ${payloadLength}`);
  }

  const descCount = payloadLength / 20;
  const descriptors: Type7DetailedTimingDescriptor[] = [];

  let p = offset + 3;
  for (let i = 0; i < descCount; i++) {
    descriptors.push(parseType7DetailedTimingDescriptor(bytes, p));
    p += 20;
  }

  return {
    block: {
      tag: 0x22,
      revision,
      payloadLength,
      descriptors,
    },
    byteLength,
  };
}
