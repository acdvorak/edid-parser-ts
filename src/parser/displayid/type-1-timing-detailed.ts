/* eslint-disable @typescript-eslint/no-non-null-assertion */

/** DisplayID 1.3: Video Timing Modes - Type I Timing (Detailed), tag 0x03. */
export const DISPLAYID_TAG_TYPE_1_TIMING_DETAILED = 0x03 as const;

/** Bit values for Type I stereo support (flags byte, bits 6-5). */
export enum Type1StereoSupport {
  /** Always monoscopic (no stereo). */
  MonoOnly = 0b00,
  /** Always stereo. */
  StereoOnly = 0b01,
  /** Mono or stereo depending on user action (glasses, etc.). */
  UserSelectable = 0b10,
  /** Reserved by spec. */
  Reserved = 0b11,
}

/** Type I aspect ratio tag (flags byte, bits 3-0). */
export enum Type1AspectRatioTag {
  Ratio_1_1 = 0x0,
  Ratio_5_4 = 0x1,
  Ratio_4_3 = 0x2,
  Ratio_15_9 = 0x3,
  Ratio_16_9 = 0x4,
  Ratio_16_10 = 0x5,
  Ratio_64_27 = 0x6,
  Ratio_256_135 = 0x7,
  /** Not defined. */
  NotDefined = 0x8,
}

/** Parsed flags for a Type I detailed timing descriptor. */
export interface Type1TimingFlags {
  /** True if this timing is marked preferred. */
  isPreferred: boolean;
  /** Stereo mode support. */
  stereoSupport: Type1StereoSupport;
  /** True if interlaced scan frame, false if progressive. */
  isInterlaced: boolean;
  /** Declared aspect ratio tag. */
  aspectRatioTag: Type1AspectRatioTag | number;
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

/** A Type I Timing Data Block payload: 1..12 descriptors. */
export interface Type1TimingDetailedBlock {
  /** Block tag. Always 0x03. */
  tag: typeof DISPLAYID_TAG_TYPE_1_TIMING_DETAILED;
  /** Block revision from header byte 0x01 (low 3 bits). */
  revision: number;
  /** Payload length from header byte 0x02. */
  payloadLength: number;
  /** Descriptors in priority order. */
  descriptors: Type1DetailedTimingDescriptor[];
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
  const stereoSupport = ((b >> 5) & 0x03) as Type1StereoSupport;
  const isInterlaced = (b & 0x10) !== 0;
  const aspectRatioTag = b & 0x0f;
  return { isPreferred, stereoSupport, isInterlaced, aspectRatioTag };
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
): { block: Type1TimingDetailedBlock; byteLength: number } {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TAG_TYPE_1_TIMING_DETAILED) {
    throw new Error(
      `Type I block tag mismatch: expected 0x03, got 0x${tag?.toString(16)}`,
    );
  }

  const revByte = bytes[offset + 1]!;
  const revision = revByte & 0x07;

  const payloadLength = bytes[offset + 2]!;
  const byteLength = 3 + payloadLength;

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
    block: {
      tag: DISPLAYID_TAG_TYPE_1_TIMING_DETAILED,
      revision,
      payloadLength,
      descriptors,
    },
    byteLength,
  };
}
