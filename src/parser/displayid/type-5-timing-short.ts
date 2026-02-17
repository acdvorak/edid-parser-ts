/* eslint-disable @typescript-eslint/no-non-null-assertion */

/** DisplayID 1.3: Video Timing Modes - Type V Timing (Short), tag 0x11. */
export const DISPLAYID_TAG_TYPE_5_TIMING_SHORT = 0x11 as const;

/** Bit values for Type V stereo support (byte 0, bits 6-5). */
export enum TypeVStereoSupport {
  /** Always monoscopic (no stereo). */
  MonoOnly = 0b00,
  /** Always stereo. */
  StereoOnly = 0b01,
  /** Mono or stereo depending on user action (glasses, etc.). */
  UserSelectable = 0b10,
  /** Reserved by spec. */
  Reserved = 0b11,
}

/** Type V timing formula tag (byte 1, bits 1-0). */
export enum TypeVTimingFormulaTag {
  /** VESA CVT, reduced blanking v2. */
  CVTReducedBlankingV2 = 0b0,
  /** VESA CVT, custom reduced blanking. */
  CVTCustomReducedBlanking = 0b1,
  /** Reserved by spec. */
  Reserved2 = 0b10,
  /** Reserved by spec. */
  Reserved3 = 0b11,
}

/** Parsed options for a Type V short timing descriptor. */
export interface TypeVTimingOptions {
  /** True if this timing is marked preferred. */
  isPreferred: boolean;
  /** Stereo mode support. */
  stereoSupport: TypeVStereoSupport;
  /** True if refresh*(1000/1001) is supported. */
  supports1000Over1001: boolean;
  /** Timing generation algorithm tag. */
  formulaTag: TypeVTimingFormulaTag | number;
}

/** A single Type V short timing descriptor (7 bytes). */
export interface TypeVShortTimingDescriptor {
  /** Options decoded from bytes 0-1. */
  options: TypeVTimingOptions;

  /** Horizontal active image pixels. */
  hActivePx: number;

  /** Vertical active image lines. */
  vActiveLines: number;

  /** Refresh rate in Hz. */
  refreshRateHz: number;
}

/** A Type V Timing Data Block payload: 1..53 descriptors. */
export interface TypeVTimingShortBlock {
  /** Block tag. Always 0x11. */
  tag: typeof DISPLAYID_TAG_TYPE_5_TIMING_SHORT;
  /** Block revision from header byte 0x01 (low 3 bits). */
  revision: number;
  /** Payload length from header byte 0x02. */
  payloadLength: number;
  /** Descriptors in priority order. */
  descriptors: TypeVShortTimingDescriptor[];
}

function u16le(bytes: Uint8ClampedArray, o: number): number {
  return bytes[o]! | (bytes[o + 1]! << 8);
}

function parseTypeVOptions(b0: number, b1: number): TypeVTimingOptions {
  const isPreferred = (b0 & 0x80) !== 0;
  const stereoSupport = ((b0 >> 5) & 0x03) as TypeVStereoSupport;
  const supports1000Over1001 = (b0 & 0x10) !== 0;

  const formulaTag = (b1 & 0x03) as TypeVTimingFormulaTag;

  return { isPreferred, stereoSupport, supports1000Over1001, formulaTag };
}

/** Parse a single 7-byte Type V short timing descriptor. */
export function parseTypeVShortTimingDescriptor(
  bytes: Uint8ClampedArray,
  offset: number,
): TypeVShortTimingDescriptor {
  const b0 = bytes[offset + 0]!;
  const b1 = bytes[offset + 1]!;

  const options = parseTypeVOptions(b0, b1);

  const hActivePx = u16le(bytes, offset + 2);
  const vActiveLines = u16le(bytes, offset + 4);

  // Byte6: 00->FF maps to 1..256 Hz.
  const refreshRateHz = bytes[offset + 6]! + 1;

  return { options, hActivePx, vActiveLines, refreshRateHz };
}

/**
 * Parse a Type V Timing (Short) Data Block at `offset`.
 * Returns the parsed block and the total byte length consumed (3 + payloadLength).
 */
export function parseTypeVTimingShortBlock(
  bytes: Uint8ClampedArray,
  offset: number,
): { block: TypeVTimingShortBlock; byteLength: number } {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TAG_TYPE_5_TIMING_SHORT) {
    throw new Error(
      `Type V block tag mismatch: expected 0x11, got 0x${tag?.toString(16)}`,
    );
  }

  const revByte = bytes[offset + 1]!;
  const revision = revByte & 0x07;

  const payloadLength = bytes[offset + 2]!;
  const byteLength = 3 + payloadLength;

  if (payloadLength % 7 !== 0) {
    throw new Error(`Type V payload length must be N*7, got ${payloadLength}`);
  }

  const descriptors: TypeVShortTimingDescriptor[] = [];
  const count = payloadLength / 7;

  let o = offset + 3;
  for (let i = 0; i < count; i++) {
    descriptors.push(parseTypeVShortTimingDescriptor(bytes, o));
    o += 7;
  }

  return {
    block: {
      tag: DISPLAYID_TAG_TYPE_5_TIMING_SHORT,
      revision,
      payloadLength,
      descriptors,
    },
    byteLength,
  };
}
