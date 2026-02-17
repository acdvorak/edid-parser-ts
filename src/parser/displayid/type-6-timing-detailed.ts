/* eslint-disable @typescript-eslint/no-non-null-assertion */

/** DisplayID 1.3: Video Timing Modes - Type VI Timing (Detailed), tag 0x13. */
export const DISPLAYID_TAG_TYPE_6_TIMING_DETAILED = 0x13 as const;

/** Bit values for Type VI stereo support (byte 13, bits 6-5). */
export enum Type5StereoSupport {
  /** Always monoscopic (no stereo). */
  MonoOnly = 0b00,
  /** Always stereo. */
  StereoOnly = 0b01,
  /** Mono or stereo depending on user action (glasses, etc.). */
  UserSelectable = 0b10,
  /** Reserved by spec. */
  Reserved = 0b11,
}

/** Parsed flags for a Type VI detailed timing descriptor. */
export interface Type5TimingFlags {
  /** True if this timing is marked preferred. */
  isPreferred: boolean;
  /** True if aspect and vertical image size fields are included (17-byte form). */
  includesAspectAndSize: boolean;
  /** True if interlaced scan frame, false if progressive. */
  isInterlaced: boolean;
  /** Stereo mode support. */
  stereoSupport: Type5StereoSupport;
  /** Horizontal sync polarity. */
  hSyncPolarity: 'negative' | 'positive';
  /** Vertical sync polarity. */
  vSyncPolarity: 'negative' | 'positive';
}

/** Optional aspect and size fields (present only in 17-byte form). */
export interface Type5AspectAndSizeInfo {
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

/** A single Type VI detailed timing descriptor (14 or 17 bytes). */
export interface Type5DetailedTimingDescriptor {
  /** Descriptor byte length: 14 or 17. */
  descriptorLength: 14 | 17;

  /** Pixel clock in megapixels per second (pixel_clock / 1000). */
  pixelClockMPps: number;

  /** Flags decoded from the descriptor flag bits. */
  flags: Type5TimingFlags;

  /** Horizontal active image pixels. */
  hActivePx: number;
  /** Horizontal blank pixels. */
  hBlankPx: number;
  /** Horizontal front porch (sync offset) in pixels. */
  hFrontPorchPx: number;
  /** Horizontal sync width in pixels. */
  hSyncWidthPx: number;

  /** Vertical active image lines. */
  vActiveLines: number;
  /** Vertical blank lines. */
  vBlankLines: number;
  /** Vertical front porch (sync offset) in lines. */
  vFrontPorchLines: number;
  /** Vertical sync width in lines. */
  vSyncWidthLines: number;

  /** Optional aspect and size info (only for 17-byte descriptors). */
  aspectAndSize?: Type5AspectAndSizeInfo;
}

/** A Type VI Timing Data Block containing mixed 14-byte and 17-byte descriptors. */
export interface Type5TimingDetailedBlock {
  /** Block tag. Always 0x13. */
  tag: typeof DISPLAYID_TAG_TYPE_6_TIMING_DETAILED;
  /** Block revision from header byte 0x01 (low 3 bits). */
  revision: number;
  /** Payload length from header byte 0x02. */
  payloadLength: number;
  /** Descriptors in priority order. */
  descriptors: Type5DetailedTimingDescriptor[];
}

function parsePolarityBit(polarityBit: number): 'negative' | 'positive' {
  return polarityBit ? 'positive' : 'negative';
}

/** Parse a single Type VI detailed timing descriptor starting at `offset`. */
export function parseType5DetailedTimingDescriptor(
  bytes: Uint8ClampedArray,
  offset: number,
): Type5DetailedTimingDescriptor {
  // Pixel clock: 22 bits, bytes 0-1 + byte2 bits 5-0, divided by 1000.
  const clkLow = bytes[offset + 0]!;
  const clkMid = bytes[offset + 1]!;
  const b2 = bytes[offset + 2]!;
  const clkHigh6 = b2 & 0x3f;
  const pixelClockRaw = clkLow | (clkMid << 8) | (clkHigh6 << 16);
  const pixelClockMPps = pixelClockRaw / 1000;

  const isPreferred = (b2 & 0x80) !== 0;
  const includesAspectAndSize = (b2 & 0x40) !== 0;

  // Horizontal active: 14 bits across bytes 3 and 4 low 6 bits.
  const hActiveLow = bytes[offset + 3]!;
  const b4 = bytes[offset + 4]!;
  const hActiveHigh6 = b4 & 0x3f;
  const hActivePx = hActiveLow | (hActiveHigh6 << 8);
  const hSyncPolarity = parsePolarityBit((b4 >>> 7) & 0x1);

  // Vertical active: 14 bits across bytes 5 and 6 low 6 bits.
  const vActiveLow = bytes[offset + 5]!;
  const b6 = bytes[offset + 6]!;
  const vActiveHigh6 = b6 & 0x3f;
  const vActiveLines = vActiveLow | (vActiveHigh6 << 8);
  const vSyncPolarity = parsePolarityBit((b6 >>> 7) & 0x1);

  // Horizontal blank: 12 bits (byte7 low + byte9 high nibble).
  const hBlankLow = bytes[offset + 7]!;
  const hOffsetLow = bytes[offset + 8]!;
  const b9 = bytes[offset + 9]!;
  const hBlankHigh4 = (b9 >> 4) & 0x0f;
  const hOffsetHigh4 = b9 & 0x0f;
  const hBlankPx = hBlankLow | (hBlankHigh4 << 8);
  const hFrontPorchPx = hOffsetLow | (hOffsetHigh4 << 8);

  // 00->FF maps to 1..256 for these fields.
  const hSyncWidthPx = bytes[offset + 10]! + 1;
  const vBlankLines = bytes[offset + 11]! + 1;
  const vFrontPorchLines = bytes[offset + 12]! + 1;

  const b13 = bytes[offset + 13]!;
  const vSyncWidthLines = (b13 & 0x0f) + 1;
  const isInterlaced = (b13 & 0x80) !== 0;
  const stereoSupport = ((b13 >> 5) & 0x03) as Type5StereoSupport;

  const flags: Type5TimingFlags = {
    isPreferred,
    includesAspectAndSize,
    isInterlaced,
    stereoSupport,
    hSyncPolarity,
    vSyncPolarity,
  };

  const descriptorLength: 14 | 17 = includesAspectAndSize ? 17 : 14;

  let aspectAndSize: Type5AspectAndSizeInfo | undefined;
  if (includesAspectAndSize) {
    const aspectMultiplier = bytes[offset + 14]!;
    const aspectRatioValue = (aspectMultiplier * 3) / 256;

    // Vertical image base size: 12 bits across byte15 + byte16 high nibble, encoded as value-1.
    const baseLow = bytes[offset + 15]!;
    const b16 = bytes[offset + 16]!;
    const baseHigh4 = (b16 >> 4) & 0x0f;
    const baseMinus1 = baseLow | (baseHigh4 << 8);
    const verticalImageBaseSizeMm = baseMinus1 + 1;

    // Size multiplier: low nibble, encoded as value-1.
    const sizeMultiplier = (b16 & 0x0f) + 1;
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
    hActivePx,
    hBlankPx,
    hFrontPorchPx,
    hSyncWidthPx,
    vActiveLines,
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
export function parseType5TimingDetailedBlock(
  bytes: Uint8ClampedArray,
  offset: number,
): { block: Type5TimingDetailedBlock; byteLength: number } {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TAG_TYPE_6_TIMING_DETAILED) {
    throw new Error(
      `Type VI block tag mismatch: expected 0x13, got 0x${tag?.toString(16)}`,
    );
  }

  const revByte = bytes[offset + 1]!;
  const revision = revByte & 0x07;

  const payloadLength = bytes[offset + 2]!;
  const byteLength = 3 + payloadLength;

  const descriptors: Type5DetailedTimingDescriptor[] = [];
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

    const d = parseType5DetailedTimingDescriptor(bytes, o);
    descriptors.push(d);
    o += len;
  }

  if (o !== end) {
    throw new Error(
      'Type VI payload parsing did not end exactly at payload boundary',
    );
  }

  return {
    block: {
      tag: DISPLAYID_TAG_TYPE_6_TIMING_DETAILED,
      revision,
      payloadLength,
      descriptors,
    },
    byteLength,
  };
}
