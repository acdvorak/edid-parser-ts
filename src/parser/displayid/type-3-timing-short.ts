import { type Enum, enumOf } from '#src/util/enums';

import type { DisplayIdBlockBase } from './common';

/** DisplayID 1.3: Video Timing Modes - Type III Timing (Short), tag 0x05. */
export const DISPLAYID_TYPE_3_SHORT_TIMING_TAG = 0x05 as const;

/** A Type III Timing Data Block payload: 1..82 descriptors. */
export interface Type3ShortTimingBlock extends DisplayIdBlockBase {
  kind: 'type_3_short_timing';

  /** Block tag. Always 0x05. */
  tag: typeof DISPLAYID_TYPE_3_SHORT_TIMING_TAG;

  revision: number;

  /** Descriptors in priority order. */
  descriptors: Type3ShortTimingDescriptor[];
}

/** A single Type III short timing descriptor (3 bytes). */
export interface Type3ShortTimingDescriptor {
  /** Options decoded from byte 0. */
  options: Type3TimingOptions;

  /** Horizontal active pixels. */
  horizontalActivePixels: number;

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

/** Type III aspect ratio tag (byte 0, bits 3-0). */
export enum Type3AspectRatioTagEnum {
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

/** Parsed options for a Type III short timing descriptor. */
export interface Type3TimingOptions {
  /** True if this timing is marked preferred. */
  isPreferred: boolean;
  /** Timing generation algorithm tag. */
  formulaTag: Enum<typeof Type3TimingFormulaTagEnum>;
  /** Declared aspect ratio tag. */
  aspectRatioTag: Enum<typeof Type3AspectRatioTagEnum>;
}

function parseType3Options(b: number): Type3TimingOptions {
  const isPreferred = (b & 0x80) !== 0;
  const formulaTag = (b >> 4) & 0x07;
  const aspectRatioTag = b & 0x0f;
  return {
    isPreferred,
    formulaTag: enumOf(Type3TimingFormulaTagEnum, formulaTag),
    aspectRatioTag: enumOf(Type3AspectRatioTagEnum, aspectRatioTag),
  };
}

/** Parse a single 3-byte Type III short timing descriptor. */
export function parseType3ShortTimingDescriptor(
  bytes: Uint8Array,
  offset = 0,
): Type3ShortTimingDescriptor {
  const b0 = bytes[offset + 0]!;
  const options = parseType3Options(b0);

  // Byte1: (pixels/8)-1, 00->FF maps to 1..256 chars.
  const hActiveCharsMinus1 = bytes[offset + 1]!;
  const horizontalActivePixels = (hActiveCharsMinus1 + 1) * 8;

  // Byte2: bit7 interlaced flag, bits6-0 refresh rate encoded as value-1.
  const b2 = bytes[offset + 2]!;
  const isInterlaced = (b2 & 0x80) !== 0;
  const refreshMinus1 = b2 & 0x7f;
  const refreshRateHz = refreshMinus1 + 1;

  return { options, horizontalActivePixels, isInterlaced, refreshRateHz };
}

/**
 * Parse a Type III Timing (Short) Data Block at `offset`.
 * Returns the parsed block and the total byte length consumed (3 + payloadLength).
 */
export function parseType3ShortTimingBlock(
  bytes: Uint8Array,
  offset = 0,
): Type3ShortTimingBlock {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TYPE_3_SHORT_TIMING_TAG) {
    throw new Error(
      `Type III block tag mismatch: expected 0x05, got 0x${tag?.toString(16)}`,
    );
  }

  const revByte = bytes[offset + 1]!;
  const revision = revByte & 0x07;

  const payloadLength = bytes[offset + 2]!;

  if (payloadLength === 0 || payloadLength % 3 !== 0) {
    throw new Error(
      `Type III payload length must be a positive multiple of 3, got ${payloadLength}`,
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
    kind: 'type_3_short_timing',
    tag: DISPLAYID_TYPE_3_SHORT_TIMING_TAG,
    revision,
    bytes,
    descriptors,
  };
}

export function isType3DetailedTimingBlock(
  tag: number,
): tag is typeof DISPLAYID_TYPE_3_SHORT_TIMING_TAG {
  return tag === DISPLAYID_TYPE_3_SHORT_TIMING_TAG;
}
