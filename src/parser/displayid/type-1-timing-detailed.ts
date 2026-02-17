/* eslint-disable @typescript-eslint/no-non-null-assertion */

import type { Stereo3dSupportEnum } from './common';

/** DisplayID 1.3: Video Timing Modes - Type I Timing (Detailed), tag 0x03. */
export const DISPLAYID_TYPE_1_TIMING_DETAILED_TAG = 0x03 as const;

/** A Type I Timing Data Block payload: 1..12 descriptors. */
export interface Type1TimingDetailedBlock {
  blockType: 'type_1_timing_detailed';

  /** Block tag. Always 0x03. */
  tag: typeof DISPLAYID_TYPE_1_TIMING_DETAILED_TAG;
  /** Block revision from header byte 0x01 (low 3 bits). */
  revision: number;
  /** Payload length from header byte 0x02. */
  payloadLength: number;
  /** Descriptors in priority order. */
  descriptors: Type1DetailedTimingDescriptor[];
}

/** A single Type I detailed timing descriptor (20 bytes). */
export interface Type1DetailedTimingDescriptor {
  /** Pixel clock in megapixels per second (pixel_clock / 10000). */
  pixelClockMPps: number;

  /** Flags decoded from the descriptor flags byte. */
  flags: Type1TimingFlags;

  /** Horizontal active image pixels. */
  hActivePx: number;
  /** Horizontal blank pixels. */
  hBlankPx: number;

  /** Horizontal front porch (sync offset) in pixels. */
  hFrontPorchPx: number;
  /** Horizontal sync width in pixels. */
  hSyncWidthPx: number;
  /** Horizontal sync polarity. */
  hSyncPolarity: 'negative' | 'positive';

  /** Vertical active image lines. */
  vActiveLines: number;
  /** Vertical blank lines. */
  vBlankLines: number;

  /** Vertical front porch (sync offset) in lines. */
  vFrontPorchLines: number;
  /** Vertical sync width in lines. */
  vSyncWidthLines: number;
  /** Vertical sync polarity. */
  vSyncPolarity: 'negative' | 'positive';
}

/** Type I aspect ratio tag (flags byte, bits 3-0). */
export enum Type1AspectRatioTagEnum {
  ratio_1_1 = 0x0,
  ratio_5_4 = 0x1,
  ratio_4_3 = 0x2,
  ratio_15_9 = 0x3,
  ratio_16_9 = 0x4,
  ratio_16_10 = 0x5,
  ratio_64_27 = 0x6,
  ratio_256_135 = 0x7,
  /** Not defined. */
  not_defined = 0x8,
}

export type Type1AspectRatioTagKind = keyof typeof Type1AspectRatioTagEnum;

/** Parsed flags for a Type I detailed timing descriptor. */
export interface Type1TimingFlags {
  /** True if this timing is marked preferred. */
  isPreferred: boolean;
  /** Stereo mode support. */
  stereoSupport: Stereo3dSupportEnum;
  /** True if interlaced scan frame, false if progressive. */
  isInterlaced: boolean;
  /** Declared aspect ratio tag. */
  aspectRatioTagValue: Type1AspectRatioTagEnum | number;
  aspectRatioTagKind?: Type1AspectRatioTagKind;
}

/** Parse a little-endian 16-bit value. */
function u16le(bytes: Uint8ClampedArray, o: number): number {
  return bytes[o]! | (bytes[o + 1]! << 8);
}

/** Parse a little-endian 24-bit value. */
function u24le(bytes: Uint8ClampedArray, o: number): number {
  return bytes[o]! | (bytes[o + 1]! << 8) | (bytes[o + 2]! << 16);
}

function parseType1Flags(b: number): Type1TimingFlags {
  const isPreferred = (b & 0x80) !== 0;
  const stereoSupport = ((b >> 5) & 0x03) as Stereo3dSupportEnum;
  const isInterlaced = (b & 0x10) !== 0;
  const aspectRatioTag = b & 0x0f;
  return {
    isPreferred,
    stereoSupport,
    isInterlaced,
    aspectRatioTagValue: aspectRatioTag,
    aspectRatioTagKind: Type1AspectRatioTagEnum[aspectRatioTag] as
      | Type1AspectRatioTagKind
      | undefined,
  };
}

function parsePolarityBit(polarityBit: number): 'negative' | 'positive' {
  return polarityBit ? 'positive' : 'negative';
}

/** Parse a single 20-byte Type I detailed timing descriptor. */
export function parseType1DetailedTimingDescriptor(
  bytes: Uint8ClampedArray,
  offset: number,
): Type1DetailedTimingDescriptor {
  const pixelClockRaw = u24le(bytes, offset + 0);
  const pixelClockMPps = pixelClockRaw / 10000;

  const flagsByte = bytes[offset + 3]!;
  const flags = parseType1Flags(flagsByte);

  const hActivePx = u16le(bytes, offset + 4);
  const hBlankPx = u16le(bytes, offset + 6);

  const hOffsetWord = u16le(bytes, offset + 8);
  const hSyncPolarity = parsePolarityBit((hOffsetWord >>> 15) & 0x1);
  const hFrontPorchPx = hOffsetWord & 0x7fff;

  const hSyncWidthPx = u16le(bytes, offset + 10) & 0x7fff;

  const vActiveLines = u16le(bytes, offset + 12);
  const vBlankLines = u16le(bytes, offset + 14);

  const vOffsetWord = u16le(bytes, offset + 16);
  const vSyncPolarity = parsePolarityBit((vOffsetWord >>> 15) & 0x1);
  const vFrontPorchLines = vOffsetWord & 0x7fff;

  const vSyncWidthLines = u16le(bytes, offset + 18) & 0x7fff;

  return {
    pixelClockMPps,
    flags,
    hActivePx,
    hBlankPx,
    hFrontPorchPx,
    hSyncWidthPx,
    hSyncPolarity,
    vActiveLines,
    vBlankLines,
    vFrontPorchLines,
    vSyncWidthLines,
    vSyncPolarity,
  };
}

/**
 * Parse a Type I Timing (Detailed) Data Block at `offset`.
 * Returns the parsed block and the total byte length consumed (3 + payloadLength).
 */
export function parseType1TimingDetailedBlock(
  bytes: Uint8ClampedArray,
  offset: number,
): Type1TimingDetailedBlock {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TYPE_1_TIMING_DETAILED_TAG) {
    throw new Error(
      `Type I block tag mismatch: expected 0x03, got 0x${tag?.toString(16)}`,
    );
  }

  const revByte = bytes[offset + 1]!;
  const revision = revByte & 0x07;

  const payloadLength = bytes[offset + 2]!;

  if (payloadLength % 20 !== 0) {
    throw new Error(`Type I payload length must be N*20, got ${payloadLength}`);
  }

  const descriptors: Type1DetailedTimingDescriptor[] = [];
  const count = payloadLength / 20;

  let o = offset + 3;
  for (let i = 0; i < count; i++) {
    descriptors.push(parseType1DetailedTimingDescriptor(bytes, o));
    o += 20;
  }

  return {
    blockType: 'type_1_timing_detailed',
    tag: DISPLAYID_TYPE_1_TIMING_DETAILED_TAG,
    revision,
    payloadLength,
    descriptors,
  };
}
