import { type Enum, enumOf } from '#src/util/enums';

import type { DisplayIdBlockBase, Stereo3dSupportEnum } from './common';

/** DisplayID 1.3: Video Timing Modes - Type V Timing (Short), tag 0x11. */
export const DISPLAYID_TYPE_5_SHORT_TIMING_TAG = 0x11 as const;

/** A Type V Timing Data Block payload: 1..53 descriptors. */
export interface Type5ShortTimingBlock extends DisplayIdBlockBase {
  kind: 'type_5_short_timing';

  /** Block tag. Always 0x11. */
  tag: typeof DISPLAYID_TYPE_5_SHORT_TIMING_TAG;

  revision: number;

  /** Descriptors in priority order. */
  descriptors: Type5ShortTimingDescriptor[];
}

/** Type V timing formula selector (byte 0, bits 1:0). */
export enum Type5TimingFormulaTagEnum {
  /** VESA CVT, reduced blanking v2. */
  cvt_reduced_blanking_v2 = 0b0,
  /** VESA CVT, custom reduced blanking. */
  cvt_custom_reduced_blanking = 0b1,
  /** Reserved by spec. */
  reserved2 = 0b10,
  /** Reserved by spec. */
  reserved3 = 0b11,
}

/** Parsed options for a Type V short timing descriptor. */
export interface Type5TimingOptions {
  /** True if this timing is marked preferred. */
  isPreferred: boolean;
  /** Stereo mode support. */
  stereoSupport: Stereo3dSupportEnum;
  /** True if refresh*(1000/1001) is supported. */
  supports1000Over1001: boolean;
  /** Timing generation algorithm tag. */
  formulaTag: Enum<typeof Type5TimingFormulaTagEnum>;
}

/** A single Type V short timing descriptor (7 bytes). */
export interface Type5ShortTimingDescriptor {
  /** Options decoded from byte 0. */
  options: Type5TimingOptions;

  /** Horizontal active image pixels. */
  horizontalActivePixels: number;

  /** Vertical active image lines. */
  verticalActiveLines: number;

  /** Refresh rate in Hz. */
  refreshRateHz: number;
}

function u16le(bytes: Uint8Array, o: number): number {
  return bytes[o]! | (bytes[o + 1]! << 8);
}

function parseType5Options(optionsByte: number): Type5TimingOptions {
  const isPreferred = (optionsByte & 0x80) !== 0;
  const stereoSupport = ((optionsByte >> 5) & 0x03) as Stereo3dSupportEnum;
  const supports1000Over1001 = (optionsByte & 0x10) !== 0;
  const formulaTag = (optionsByte & 0x03) as Type5TimingFormulaTagEnum;

  return {
    isPreferred,
    stereoSupport,
    supports1000Over1001,
    formulaTag: enumOf(Type5TimingFormulaTagEnum, formulaTag),
  };
}

/** Parse a single 7-byte Type V short timing descriptor. */
export function parseType5ShortTimingDescriptor(
  bytes: Uint8Array,
  offset = 0,
): Type5ShortTimingDescriptor {
  const options = parseType5Options(bytes[offset]!);

  const horizontalActivePixels = u16le(bytes, offset + 2) + 1;
  const verticalActiveLines = u16le(bytes, offset + 4) + 1;

  // Byte6: 00->FF maps to 1..256 Hz.
  const refreshRateHz = bytes[offset + 6]! + 1;

  return {
    options,
    horizontalActivePixels,
    verticalActiveLines,
    refreshRateHz,
  };
}

/**
 * Parse a Type V Timing (Short) Data Block at `offset`.
 * Returns the parsed block and the total byte length consumed (3 + payloadLength).
 */
export function parseType5ShortTimingBlock(
  bytes: Uint8Array,
  offset = 0,
): Type5ShortTimingBlock {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TYPE_5_SHORT_TIMING_TAG) {
    throw new Error(
      `Type V block tag mismatch: expected 0x11, got 0x${tag?.toString(16)}`,
    );
  }

  const revByte = bytes[offset + 1]!;
  const revision = revByte & 0x07;

  const payloadLength = bytes[offset + 2]!;

  if (payloadLength === 0 || payloadLength % 7 !== 0) {
    throw new Error(
      `Type V payload length must be a positive multiple of 7, got ${payloadLength}`,
    );
  }

  const descriptors: Type5ShortTimingDescriptor[] = [];
  const count = payloadLength / 7;

  let o = offset + 3;
  for (let i = 0; i < count; i++) {
    descriptors.push(parseType5ShortTimingDescriptor(bytes, o));
    o += 7;
  }

  return {
    kind: 'type_5_short_timing',
    tag: DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
    revision,
    bytes,
    descriptors,
  };
}

export function isType5ShortTimingBlock(
  tag: number,
): tag is typeof DISPLAYID_TYPE_5_SHORT_TIMING_TAG {
  return tag === DISPLAYID_TYPE_5_SHORT_TIMING_TAG;
}
