/* eslint-disable @typescript-eslint/no-non-null-assertion */

/** DisplayID 1.3: Video Timing Modes - Type III Timing (Short), tag 0x05. */
export const DISPLAYID_TYPE_3_TIMING_SHORT_TAG = 0x05 as const;

/** A Type III Timing Data Block payload: 1..82 descriptors. */
export interface Type3TimingShortBlock {
  blockType: 'type_3_timing_short';
  /** Block tag. Always 0x05. */
  tag: typeof DISPLAYID_TYPE_3_TIMING_SHORT_TAG;
  /** Block revision from header byte 0x01 (low 3 bits). */
  revision: number;
  /** Payload length from header byte 0x02. */
  payloadLength: number;
  /** Descriptors in priority order. */
  descriptors: Type3ShortTimingDescriptor[];
}

/** A single Type III short timing descriptor (3 bytes). */
export interface Type3ShortTimingDescriptor {
  /** Options decoded from byte 0. */
  options: Type3TimingOptions;

  /** Horizontal active pixels. */
  hActivePx: number;

  /** True if field-interlaced timing, false if progressive. */
  isInterlaced: boolean;

  /** Frame or field refresh rate in Hz. */
  refreshRateHz: number;
}

/** Type III timing formula tag (byte 0, bits 6-4). */
export enum Type3TimingFormulaTagEnum {
  /** VESA CVT, standard blanking. */
  cvt_standard_blanking = 0b000,
  /** VESA CVT, reduced blanking. */
  cvt_reduced_blanking = 0b001,
}

export type Type3TimingFormulaTagKind = keyof typeof Type3TimingFormulaTagEnum;

/** Type III aspect ratio tag (byte 0, bits 3-0). */
export enum Type3AspectRatioTag {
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

/** Parsed options for a Type III short timing descriptor. */
export interface Type3TimingOptions {
  /** True if this timing is marked preferred. */
  isPreferred: boolean;
  /** Timing generation algorithm tag. */
  formulaTagValue: Type3TimingFormulaTagEnum | number;
  formulaTagKind?: Type3TimingFormulaTagKind;
  /** Declared aspect ratio tag. */
  aspectRatioTag: Type3AspectRatioTag | number;
}

function parseType3Options(b: number): Type3TimingOptions {
  const isPreferred = (b & 0x80) !== 0;
  const formulaTag = (b >> 4) & 0x07;
  const aspectRatioTag = b & 0x0f;
  return {
    isPreferred,
    formulaTagValue: formulaTag,
    formulaTagKind: Type3TimingFormulaTagEnum[formulaTag] as
      | Type3TimingFormulaTagKind
      | undefined,
    aspectRatioTag,
  };
}

/** Parse a single 3-byte Type III short timing descriptor. */
export function parseType3ShortTimingDescriptor(
  bytes: Uint8ClampedArray,
  offset: number,
): Type3ShortTimingDescriptor {
  const b0 = bytes[offset + 0]!;
  const options = parseType3Options(b0);

  // Byte1: (pixels/8)-1, 00->FF maps to 1..256 chars.
  const hActiveCharsMinus1 = bytes[offset + 1]!;
  const hActivePx = (hActiveCharsMinus1 + 1) * 8;

  // Byte2: bit7 interlaced flag, bits6-0 refresh rate encoded as value-1.
  const b2 = bytes[offset + 2]!;
  const isInterlaced = (b2 & 0x80) !== 0;
  const refreshMinus1 = b2 & 0x7f;
  const refreshRateHz = refreshMinus1 + 1;

  return { options, hActivePx, isInterlaced, refreshRateHz };
}

/**
 * Parse a Type III Timing (Short) Data Block at `offset`.
 * Returns the parsed block and the total byte length consumed (3 + payloadLength).
 */
export function parseType3TimingShortBlock(
  bytes: Uint8ClampedArray,
  offset: number,
): Type3TimingShortBlock {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TYPE_3_TIMING_SHORT_TAG) {
    throw new Error(
      `Type III block tag mismatch: expected 0x05, got 0x${tag?.toString(16)}`,
    );
  }

  const revByte = bytes[offset + 1]!;
  const revision = revByte & 0x07;

  const payloadLength = bytes[offset + 2]!;

  if (payloadLength % 3 !== 0) {
    throw new Error(
      `Type III payload length must be N*3, got ${payloadLength}`,
    );
  }

  const descriptors: Type3ShortTimingDescriptor[] = [];
  const count = payloadLength / 3;

  let o = offset + 3;
  for (let i = 0; i < count; i++) {
    descriptors.push(parseType3ShortTimingDescriptor(bytes, o));
    o += 3;
  }

  return {
    blockType: 'type_3_timing_short',
    tag: DISPLAYID_TYPE_3_TIMING_SHORT_TAG,
    revision,
    payloadLength,
    descriptors,
  };
}
