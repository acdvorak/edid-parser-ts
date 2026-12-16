import type { DisplayIdBlockBase, Stereo3dSupportEnum } from './common';

/** DisplayID 1.3: Video Timing Modes - Type VI Timing (Detailed), tag 0x13. */
export const DISPLAYID_TYPE_6_DETAILED_TIMING_TAG = 0x13 as const;

/** A Type VI Timing Data Block containing mixed 14-byte and 17-byte descriptors. */
export interface Type6DetailedTimingBlock extends DisplayIdBlockBase {
  kind: 'type_6_detailed_timing';

  /** Block tag. Always 0x13. */
  tag: typeof DISPLAYID_TYPE_6_DETAILED_TIMING_TAG;

  revision: number;

  /** Descriptors in priority order. */
  descriptors: Type6DetailedTimingDescriptor[];
}

/** A single Type VI detailed timing descriptor (14 or 17 bytes). */
export interface Type6DetailedTimingDescriptor {
  /** Descriptor byte length: 14 or 17. */
  descriptorLength: 14 | 17;

  /** Pixel clock in megapixels per second. The encoded value is the clock in kHz minus one. */
  pixelClockMPps: number;

  /** Flags decoded from the descriptor flag bits. */
  flags: Type6TimingFlags;

  /** Horizontal active image pixels. */
  horizontalActivePixels: number;
  /** Horizontal blank pixels. */
  hBlankPx: number;
  /** Horizontal front porch (sync offset) in pixels. */
  hFrontPorchPx: number;
  /** Horizontal sync width in pixels. */
  hSyncWidthPx: number;

  /** Vertical active image lines. */
  verticalActiveLines: number;
  /** Vertical blank lines. */
  vBlankLines: number;
  /** Vertical front porch (sync offset) in lines. */
  vFrontPorchLines: number;
  /** Vertical sync width in lines. */
  vSyncWidthLines: number;

  /** Optional aspect and size info (only for 17-byte descriptors). */
  aspectAndSize?: Type6AspectAndSizeInfo;
}

/** Parsed flags for a Type VI detailed timing descriptor. */
export interface Type6TimingFlags {
  /** True if this timing is marked preferred. */
  isPreferred: boolean;
  /** True if aspect and vertical image size fields are included (17-byte form). */
  includesAspectAndSize: boolean;
  /** True if interlaced scan frame, false if progressive. */
  isInterlaced: boolean;
  /** Stereo mode support. */
  stereoSupport: Stereo3dSupportEnum;
  /** Horizontal sync polarity. */
  hSyncPolarity: 'negative' | 'positive';
  /** Vertical sync polarity. */
  vSyncPolarity: 'negative' | 'positive';
}

/** Optional aspect and size fields (present only in 17-byte form). */
export interface Type6AspectAndSizeInfo {
  /** Raw aspect multiplier (0..255). */
  aspectMultiplier: number;
  /** Computed aspect ratio value: multiplier * 3 / 256 (0..2.99). */
  aspectRatioValue: number;

  /** Vertical image base size in mm (1..4096). */
  verticalImageBaseSizeMm: number;
  /** Size multiplier (1..16). */
  sizeMultiplier: number;
  /** Computed vertical image size in mm (base * multiplier). */
  verticalImageSizeMm: number;
}

function parsePolarityBit(polarityBit: number): 'negative' | 'positive' {
  return polarityBit ? 'positive' : 'negative';
}

/** Parse a single Type VI detailed timing descriptor starting at `offset`. */
export function parseType6DetailedTimingDescriptor(
  bytes: Uint8Array,
  offset = 0,
): Type6DetailedTimingDescriptor {
  // The 22-bit pixel clock occupies bytes 0-1 and byte 2 bits 5:0.
  const clkLow = bytes[offset + 0]!;
  const clkMid = bytes[offset + 1]!;
  const b2 = bytes[offset + 2]!;
  const clkHigh6 = b2 & 0x3f;
  const pixelClockRaw = clkLow | (clkMid << 8) | (clkHigh6 << 16);
  const pixelClockMPps = (pixelClockRaw + 1) / 1000;

  const isPreferred = (b2 & 0x80) !== 0;
  const includesAspectAndSize = (b2 & 0x40) !== 0;

  // Horizontal active: 14 bits across bytes 3 and 4 low 6 bits.
  const hActiveLow = bytes[offset + 3]!;
  const b4 = bytes[offset + 4]!;
  const hActiveHigh6 = b4 & 0x3f;
  const horizontalActivePixels = (hActiveLow | (hActiveHigh6 << 8)) + 1;
  const hSyncPolarity = parsePolarityBit((b4 >>> 7) & 0x1);

  // Vertical active: 14 bits across bytes 5 and 6 low 6 bits.
  const vActiveLow = bytes[offset + 5]!;
  const b6 = bytes[offset + 6]!;
  const vActiveHigh6 = b6 & 0x3f;
  const verticalActiveLines = (vActiveLow | (vActiveHigh6 << 8)) + 1;
  const vSyncPolarity = parsePolarityBit((b6 >>> 7) & 0x1);

  // Byte 9 holds the upper bits of blanking in its low nibble and porch in its high nibble.
  const hBlankLow = bytes[offset + 7]!;
  const hOffsetLow = bytes[offset + 8]!;
  const b9 = bytes[offset + 9]!;
  const hBlankHigh4 = b9 & 0x0f;
  const hOffsetHigh4 = b9 >>> 4;
  const hBlankPx = (hBlankLow | (hBlankHigh4 << 8)) + 1;
  const hFrontPorchPx = (hOffsetLow | (hOffsetHigh4 << 8)) + 1;

  // 00->FF maps to 1..256 for these fields.
  const hSyncWidthPx = bytes[offset + 10]! + 1;
  const vBlankLines = bytes[offset + 11]! + 1;
  const vFrontPorchLines = bytes[offset + 12]! + 1;

  const b13 = bytes[offset + 13]!;
  const vSyncWidthLines = (b13 & 0x0f) + 1;
  const isInterlaced = (b13 & 0x80) !== 0;
  const stereoSupport = ((b13 >> 5) & 0x03) as Stereo3dSupportEnum;

  const flags: Type6TimingFlags = {
    isPreferred,
    includesAspectAndSize,
    isInterlaced,
    stereoSupport,
    hSyncPolarity,
    vSyncPolarity,
  };

  const descriptorLength: 14 | 17 = includesAspectAndSize ? 17 : 14;

  let aspectAndSize: Type6AspectAndSizeInfo | undefined;
  if (includesAspectAndSize) {
    const aspectMultiplier = bytes[offset + 14]!;
    const aspectRatioValue = (aspectMultiplier * 3) / 256;

    // The base size minus one spans byte 15 and the low nibble of byte 16.
    const baseLow = bytes[offset + 15]!;
    const b16 = bytes[offset + 16]!;
    const baseHigh4 = b16 & 0x0f;
    const baseMinus1 = baseLow | (baseHigh4 << 8);
    const verticalImageBaseSizeMm = baseMinus1 + 1;

    // The size multiplier minus one is in the high nibble of byte 16.
    const sizeMultiplier = (b16 >>> 4) + 1;
    const verticalImageSizeMm = verticalImageBaseSizeMm * sizeMultiplier;

    aspectAndSize = {
      aspectMultiplier,
      aspectRatioValue,
      verticalImageBaseSizeMm,
      sizeMultiplier,
      verticalImageSizeMm,
    };
  }

  return {
    descriptorLength,
    pixelClockMPps,
    flags,
    horizontalActivePixels,
    hBlankPx,
    hFrontPorchPx,
    hSyncWidthPx,
    verticalActiveLines,
    vBlankLines,
    vFrontPorchLines,
    vSyncWidthLines,
    aspectAndSize,
  };
}

/**
 * Parse a Type VI Timing (Detailed) Data Block at `offset`.
 * Returns the parsed block and the total byte length consumed (3 + payloadLength).
 */
export function parseType6DetailedTimingBlock(
  bytes: Uint8Array,
  offset = 0,
): Type6DetailedTimingBlock {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TYPE_6_DETAILED_TIMING_TAG) {
    throw new Error(
      `Type VI block tag mismatch: expected 0x13, got 0x${tag?.toString(16)}`,
    );
  }

  const revByte = bytes[offset + 1]!;
  const revision = revByte & 0x07;

  const payloadLength = bytes[offset + 2]!;
  if (payloadLength === 0) {
    throw new Error(
      'Type VI timing block must contain at least one descriptor',
    );
  }

  const descriptors: Type6DetailedTimingDescriptor[] = [];
  let o = offset + 3;
  const end = o + payloadLength;

  while (o < end) {
    if (o + 14 > end) {
      throw new Error('Type VI payload ends mid-descriptor');
    }

    // Peek byte2 to decide descriptor length (14 vs 17).
    const b2 = bytes[o + 2]!;
    const includesAspectAndSize = (b2 & 0x40) !== 0;
    const len = includesAspectAndSize ? 17 : 14;

    if (o + len > end) {
      throw new Error('Type VI payload ends mid-descriptor');
    }

    const d = parseType6DetailedTimingDescriptor(bytes, o);
    descriptors.push(d);
    o += len;
  }

  if (o !== end) {
    throw new Error(
      'Type VI payload parsing did not end exactly at payload boundary',
    );
  }

  return {
    kind: 'type_6_detailed_timing',
    tag: DISPLAYID_TYPE_6_DETAILED_TIMING_TAG,
    revision,
    bytes,
    descriptors,
  };
}

export function isType6DetailedTimingBlock(
  tag: number,
): tag is typeof DISPLAYID_TYPE_6_DETAILED_TIMING_TAG {
  return tag === DISPLAYID_TYPE_6_DETAILED_TIMING_TAG;
}
