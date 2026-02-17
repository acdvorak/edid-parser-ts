/* eslint-disable @typescript-eslint/no-non-null-assertion */

/** DisplayID 1.3: Video Timing Modes - Type II Timing (Detailed), tag 0x04. */
export const DISPLAYID_TAG_TYPE_2_TIMING_DETAILED = 0x04 as const;

/** Bit values for Type II stereo support (flags byte, bits 6-5). */
export enum Type2StereoSupport {
  /** Always monoscopic (no stereo). */
  MonoOnly = 0b00,
  /** Always stereo. */
  StereoOnly = 0b01,
  /** Mono or stereo depending on user action (glasses, etc.). */
  UserSelectable = 0b10,
  /** Reserved by spec. */
  Reserved = 0b11,
}

/** Parsed flags for a Type II detailed timing descriptor. */
export interface Type2TimingFlags {
  /** True if this timing is marked preferred. */
  isPreferred: boolean;
  /** Stereo mode support. */
  stereoSupport: Type2StereoSupport;
  /** True if interlaced scan frame, false if progressive. */
  isInterlaced: boolean;
  /** Horizontal sync polarity. */
  hSyncPolarity: 'negative' | 'positive';
  /** Vertical sync polarity. */
  vSyncPolarity: 'negative' | 'positive';
}

/** A single Type II detailed timing descriptor (11 bytes). */
export interface Type2DetailedTimingDescriptor {
  /** Pixel clock in megapixels per second (pixel_clock / 10000). */
  pixelClockMPps: number;

  /** Flags decoded from the descriptor flags byte. */
  flags: Type2TimingFlags;

  /** Horizontal active pixels. */
  hActivePx: number;
  /** Horizontal blank pixels. */
  hBlankPx: number;
  /** Horizontal front porch (sync offset) in pixels. */
  hFrontPorchPx: number;
  /** Horizontal sync width in pixels. */
  hSyncWidthPx: number;

  /** Vertical active lines. */
  vActiveLines: number;
  /** Vertical blank lines. */
  vBlankLines: number;
  /** Vertical front porch (sync offset) in lines. */
  vFrontPorchLines: number;
  /** Vertical sync width in lines. */
  vSyncWidthLines: number;
}

/** A Type II Timing Data Block payload: 1..22 descriptors. */
export interface Type2TimingDetailedBlock {
  /** Block tag. Always 0x04. */
  tag: typeof DISPLAYID_TAG_TYPE_2_TIMING_DETAILED;
  /** Block revision from header byte 0x01 (low 3 bits). */
  revision: number;
  /** Payload length from header byte 0x02. */
  payloadLength: number;
  /** Descriptors in priority order. */
  descriptors: Type2DetailedTimingDescriptor[];
}

function u24le(bytes: Uint8ClampedArray, o: number): number {
  return bytes[o]! | (bytes[o + 1]! << 8) | (bytes[o + 2]! << 16);
}

function parsePolarityBit(polarityBit: number): 'negative' | 'positive' {
  return polarityBit ? 'positive' : 'negative';
}

function parseType2Flags(b: number): Type2TimingFlags {
  const isPreferred = (b & 0x80) !== 0;
  const stereoSupport = ((b >> 5) & 0x03) as Type2StereoSupport;
  const isInterlaced = (b & 0x10) !== 0;
  const hSyncPolarity = parsePolarityBit((b >> 3) & 0x1);
  const vSyncPolarity = parsePolarityBit((b >> 2) & 0x1);
  return {
    isPreferred,
    stereoSupport,
    isInterlaced,
    hSyncPolarity,
    vSyncPolarity,
  };
}

/** Parse a single 11-byte Type II detailed timing descriptor. */
export function parseType2DetailedTimingDescriptor(
  bytes: Uint8ClampedArray,
  offset: number,
): Type2DetailedTimingDescriptor {
  const pixelClockRaw = u24le(bytes, offset + 0);
  const pixelClockMPps = pixelClockRaw / 10000;

  const flagsByte = bytes[offset + 3]!;
  const flags = parseType2Flags(flagsByte);

  // Horizontal active: (chars - 1) is 9-bit value (byte4 + byte5 bit7).
  const hActiveCharsMinus1 =
    bytes[offset + 4]! | (((bytes[offset + 5]! >> 7) & 0x1) << 8);
  const hActivePx = (hActiveCharsMinus1 + 1) * 8;

  // Horizontal blank: (chars - 1) is 7-bit value in byte5 bits 6-0.
  const hBlankCharsMinus1 = bytes[offset + 5]! & 0x7f;
  const hBlankPx = (hBlankCharsMinus1 + 1) * 8;

  // Byte6: high nibble = offset chars - 1, low nibble = width chars - 1.
  const b6 = bytes[offset + 6]!;
  const hFrontPorchCharsMinus1 = (b6 >> 4) & 0x0f;
  const hSyncWidthCharsMinus1 = b6 & 0x0f;
  const hFrontPorchPx = (hFrontPorchCharsMinus1 + 1) * 8;
  const hSyncWidthPx = (hSyncWidthCharsMinus1 + 1) * 8;

  // Vertical active: 12-bit (byte7 + byte8 low nibble), encoded as value-1.
  const vActiveMinus1 = bytes[offset + 7]! | ((bytes[offset + 8]! & 0x0f) << 8);
  const vActiveLines = vActiveMinus1 + 1;

  // Vertical blank: byte9 encoded as value-1.
  const vBlankLines = bytes[offset + 9]! + 1;

  // Byte10: high nibble = offset lines - 1, low nibble = width lines - 1.
  const b10 = bytes[offset + 10]!;
  const vFrontPorchLines = ((b10 >> 4) & 0x0f) + 1;
  const vSyncWidthLines = (b10 & 0x0f) + 1;

  return {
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
  };
}

/**
 * Parse a Type II Timing (Detailed) Data Block at `offset`.
 * Returns the parsed block and the total byte length consumed (3 + payloadLength).
 */
export function parseType2TimingDetailedBlock(
  bytes: Uint8ClampedArray,
  offset: number,
): { block: Type2TimingDetailedBlock; byteLength: number } {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TAG_TYPE_2_TIMING_DETAILED) {
    throw new Error(
      `Type II block tag mismatch: expected 0x04, got 0x${tag?.toString(16)}`,
    );
  }

  const revByte = bytes[offset + 1]!;
  const revision = revByte & 0x07;

  const payloadLength = bytes[offset + 2]!;
  const byteLength = 3 + payloadLength;

  if (payloadLength % 11 !== 0) {
    throw new Error(
      `Type II payload length must be N*11, got ${payloadLength}`,
    );
  }

  const descriptors: Type2DetailedTimingDescriptor[] = [];
  const count = payloadLength / 11;

  let o = offset + 3;
  for (let i = 0; i < count; i++) {
    descriptors.push(parseType2DetailedTimingDescriptor(bytes, o));
    o += 11;
  }

  return {
    block: {
      tag: DISPLAYID_TAG_TYPE_2_TIMING_DETAILED,
      revision,
      payloadLength,
      descriptors,
    },
    byteLength,
  };
}
