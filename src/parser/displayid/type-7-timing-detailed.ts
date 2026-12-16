/**
 * @fileoverview DisplayID 2.0 spec, section 4.3: Video Timing Mode-related Data Blocks
 */

import { type Enum, enumOf } from '#src/util/enums';

import { type DisplayIdBlockBase, Stereo3dSupportEnum } from './common';

export const DISPLAYID_TYPE_7_DETAILED_TIMING_TAG = 0x22 as const;

const BASE_DESCRIPTOR_LENGTH = 20;
const MAX_PAYLOAD_LENGTH = 248;

/**
 * DisplayID Type VII Timing - Detailed Timing Data Block (tag 0x22).
 *
 * Each descriptor has a 20-byte base and may include trailing extension bytes.
 */
export interface Type7DetailedTimingBlock extends DisplayIdBlockBase {
  kind: 'type_7_detailed_timing';

  /** Data block tag byte. Always 0x22. */
  tag: typeof DISPLAYID_TYPE_7_DETAILED_TIMING_TAG;

  revision: number;

  /** Detailed timing descriptors in priority order. */
  descriptors: Type7DetailedTimingDescriptor[];
}

/** Aspect ratio values for Type VII detailed timings (byte 3, bits 3:0). */
export enum Type7AspectRatioEnum {
  /** 1:1 */
  ratio_1_1 = 0x0,
  /** 5:4 */
  ratio_5_4 = 0x1,
  /** 4:3 */
  ratio_4_3 = 0x2,
  /** 15:9 */
  ratio_15_9 = 0x3,
  /** 16:9 */
  ratio_16_9 = 0x4,
  /** 16:10 */
  ratio_16_10 = 0x5,
  /** 64:27 */
  ratio_64_27 = 0x6,
  /** 256:135 */
  ratio_256_135 = 0x7,
  /**
   * Calculate from hActive and vActive.
   * (Spec: 0x8 means "calculated".)
   */
  ar_calculated_from_active_pixels = 0x8,
}

/**
 * The 20-byte base fields of one Type VII Detailed Timing Descriptor.
 *
 * Note: Border fields are not present in DisplayID 2.0 Type VII and are
 * implicitly zero.
 */
export interface Type7DetailedTimingDescriptor {
  /** Pixel clock in kHz. Bytes 0-2 encode this value minus one in little-endian order. */
  pixelClockKHz: number;

  /** Aspect ratio field. */
  aspectRatio: Enum<typeof Type7AspectRatioEnum>;

  /** True if interlaced scan frame (byte 3, bit 4). */
  isInterlaced: boolean;

  /** 3D stereo support field. */
  stereo3dSupport: Enum<typeof Stereo3dSupportEnum>;

  /** True if marked preferred (byte 3, bit 7 in block revisions 0 and 1). */
  isPreferred: boolean;

  /** YCbCr 4:2:0 support (byte 3, bit 7 in block revisions 2 and later). */
  supportsYCbCr420?: boolean;

  /** Horizontal active image pixels (bytes 4-5, little-endian). */
  horizontalActivePixels: number;

  /** Horizontal blanking pixels (bytes 6-7, little-endian). */
  horizontalBlankPixels: number;

  /** Horizontal front porch (bytes 8-9, 15-bit little-endian: byte9 bits 6:0 are high bits). */
  horizontalFrontPorchPixels: number;

  /** Horizontal sync width (bytes 10-11, little-endian). */
  horizontalSyncWidthPixels: number;

  /** Horizontal sync polarity (byte 9, bit 7). True = positive. */
  horizontalSyncPolarityPositive: boolean;

  /** Vertical active image lines (bytes 12-13, little-endian). */
  verticalActiveLines: number;

  /** Vertical blanking lines (bytes 14-15, little-endian). */
  verticalBlankLines: number;

  /** Vertical front porch (bytes 16-17, 15-bit little-endian: byte17 bits 6:0 are high bits). */
  verticalFrontPorchLines: number;

  /** Vertical sync width (bytes 18-19, little-endian). */
  verticalSyncWidthLines: number;

  /** Vertical sync polarity (byte 17, bit 7). True = positive. */
  verticalSyncPolarityPositive: boolean;
}

/** Parse a little-endian 16-bit value. */
function u16le(bytes: Uint8Array, o: number): number {
  return bytes[o]! | (bytes[o + 1]! << 8);
}

function parseType7DetailedTimingDescriptor(
  bytes: Uint8Array,
  offset: number,
  blockRevision: number,
): Type7DetailedTimingDescriptor {
  const pixelClockRaw =
    bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16);
  const pixelClockKHz = pixelClockRaw + 1;

  const opts = bytes[offset + 3]!;
  const aspectRatio = opts & 0x0f;
  const isInterlaced = (opts & 0b0001_0000) !== 0;
  const stereo3dSupport = ((opts >> 5) & 0b11) as Stereo3dSupportEnum;
  const bit7Set = (opts & 0b1000_0000) !== 0;
  const hasYCbCr420Flag = blockRevision >= 2;

  const hActive = u16le(bytes, offset + 4) + 1;
  const hBlank = u16le(bytes, offset + 6) + 1;

  const hFrontPorchLow = bytes[offset + 8]!;
  const hFrontPorchHigh7 = bytes[offset + 9]! & 0x7f;
  const horizontalFrontPorchPixels =
    ((hFrontPorchHigh7 << 8) | hFrontPorchLow) + 1;

  const horizontalSyncPolarityPositive = (bytes[offset + 9]! & 0x80) !== 0;

  const hSyncWidth = u16le(bytes, offset + 10) + 1;

  const vActive = u16le(bytes, offset + 12) + 1;
  const vBlank = u16le(bytes, offset + 14) + 1;

  const vFrontPorchLow = bytes[offset + 16]!;
  const vFrontPorchHigh7 = bytes[offset + 17]! & 0x7f;
  const verticalFrontPorchLines =
    ((vFrontPorchHigh7 << 8) | vFrontPorchLow) + 1;

  const verticalSyncPolarityPositive = (bytes[offset + 17]! & 0x80) !== 0;

  const vSyncWidth = u16le(bytes, offset + 18) + 1;

  return {
    pixelClockKHz,
    aspectRatio: enumOf(Type7AspectRatioEnum, aspectRatio),
    isInterlaced,
    stereo3dSupport: enumOf(Stereo3dSupportEnum, stereo3dSupport),
    isPreferred: !hasYCbCr420Flag && bit7Set,
    ...(hasYCbCr420Flag ? { supportsYCbCr420: bit7Set } : null),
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
  bytes: Uint8Array,
  offset = 0,
): Type7DetailedTimingBlock {
  const tag = bytes[offset]!;
  if (tag !== DISPLAYID_TYPE_7_DETAILED_TIMING_TAG) {
    throw new Error(
      `Type VII tag mismatch: expected 0x22, got 0x${tag.toString(16)}`,
    );
  }

  const revOther = bytes[offset + 1]!;
  const revision = revOther & 0b111;
  // Header bits 6:4 count the extension bytes after each base descriptor.
  const descriptorLength = BASE_DESCRIPTOR_LENGTH + ((revOther & 0x70) >>> 4);

  const payloadLength = bytes[offset + 2]!;
  const payloadStart = offset + 3;
  const payloadEnd = payloadStart + payloadLength;

  if (
    payloadLength < descriptorLength ||
    payloadLength > MAX_PAYLOAD_LENGTH ||
    payloadLength % descriptorLength !== 0 ||
    payloadEnd > bytes.length
  ) {
    throw new Error(`Type VII payloadLength invalid: ${payloadLength}`);
  }

  const descriptors: Type7DetailedTimingDescriptor[] = [];
  for (
    let descriptorOffset = payloadStart;
    descriptorOffset < payloadEnd;
    descriptorOffset += descriptorLength
  ) {
    descriptors.push(
      parseType7DetailedTimingDescriptor(bytes, descriptorOffset, revision),
    );
  }

  return {
    kind: 'type_7_detailed_timing',
    tag: DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
    revision,
    bytes,
    descriptors,
  };
}

export function isType7DetailedTimingBlock(
  tag: number,
): tag is typeof DISPLAYID_TYPE_7_DETAILED_TIMING_TAG {
  return tag === DISPLAYID_TYPE_7_DETAILED_TIMING_TAG;
}
