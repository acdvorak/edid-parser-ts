/**
 * @fileoverview DisplayID 2.0 spec, section 4.3: Video Timing Mode-related Data Blocks
 */

import { type Enum, enumOf } from '../../util/enums';

import type { DisplayIdBlockBase } from './common';

export const DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG = 0x23 as const;

/**
 * DisplayID 2.0 Type VIII Timing - Enumerated Timing Code Data Block (tag 0x23).
 *
 * Parses one block containing a sequence of timing codes of uniform size (1 or 2 bytes).
 */
export interface Type8EnumeratedTimingBlock extends DisplayIdBlockBase {
  kind: 'type_8_timing_enumerated';

  /** Data block tag byte. Always 0x23. */
  tag: typeof DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG;

  revision: number;

  /** Timing code size (byte 0x01, bit 3). */
  timingCodeSize: Enum<typeof TimingCodeSizeEnum>;

  /** Timing code type (byte 0x01, bits 7:6). */
  timingCodeType: Enum<typeof TimingCodeTypeEnum>;

  /** Timing codes in priority order. */
  timingCodes: TimingCode[];
}

/** Timing code length selector (byte 0x01, bit 3). */
export enum TimingCodeSizeEnum {
  /** 1-byte timing codes. */
  one_byte = 0,

  /** 2-byte timing codes. */
  two_byte = 1,
}

/** Timing code namespace/type (byte 0x01, bits 7:6). */
export enum TimingCodeTypeEnum {
  /** VESA DMT timing code. */
  dmt = 0b00,
  /** CTA VIC timing code (note: not CTA SVD). */
  cta_vic = 0b01,
  /** HDMI VIC timing code. */
  hdmi_vic = 0b10,
  /** Reserved timing code type. */
  reserved = 0b11,
}

/**
 * One timing code entry.
 *
 * For 2-byte codes, this parser exposes:
 * - rawBytes: the two bytes in on-wire order
 * - valueU16LE: interpreted as little-endian (common for DisplayID numeric fields)
 */
export interface TimingCode {
  /** Byte length of this code (1 or 2). */
  sizeBytes: 1 | 2;

  /** Raw bytes for this code, as they appear in the block. */
  rawBytes: number[];

  /** Numeric value for 1-byte codes. */
  valueU8?: number;

  /** Numeric value for 2-byte codes, interpreted as little-endian. */
  valueU16LE?: number;
}

/**
 * Parse a Type VIII Enumerated Timing Code Data Block (tag 0x23).
 *
 * @param bytes Full DisplayID byte array.
 * @param offset Offset to the start of the block tag byte.
 */
export function parseType8EnumeratedTimingBlock(
  bytes: Uint8Array,
  offset = 0,
): Type8EnumeratedTimingBlock {
  const tag = bytes[offset];
  if (tag !== DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG) {
    throw new Error(
      `Type VIII tag mismatch: expected 0x23, got 0x${tag?.toString(16)}`,
    );
  }

  const revOther = bytes[offset + 1]!;
  const revision = revOther & 0b111;

  const timingCodeSize = ((revOther >> 3) & 0b1) as TimingCodeSizeEnum;
  const timingCodeType = ((revOther >> 6) & 0b11) as TimingCodeTypeEnum;

  const payloadLength = bytes[offset + 2]!;

  if (payloadLength < 1 || payloadLength > 248) {
    throw new Error(`Type VIII payloadLength invalid: ${payloadLength}`);
  }

  const n = timingCodeSize === TimingCodeSizeEnum.one_byte ? 1 : 2;
  if (payloadLength % n !== 0) {
    throw new Error(
      `Type VIII payloadLength ${payloadLength} not divisible by timing code size ${n}`,
    );
  }

  const timingCodes: TimingCode[] = [];
  let p = offset + 3;

  for (let i = 0; i < payloadLength; i += n) {
    if (n === 1) {
      const v = bytes[p]!;
      timingCodes.push({
        sizeBytes: 1,
        rawBytes: [v],
        valueU8: v,
      });
      p += 1;
    } else {
      const b0 = bytes[p]!;
      const b1 = bytes[p + 1]!;
      timingCodes.push({
        sizeBytes: 2,
        rawBytes: [b0, b1],
        valueU16LE: (b0 << 0) | (b1 << 8),
      });
      p += 2;
    }
  }

  return {
    kind: 'type_8_timing_enumerated',
    tag: DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG,
    revision,
    bytes,
    timingCodeSize: enumOf(TimingCodeSizeEnum, timingCodeSize),
    timingCodeType: enumOf(TimingCodeTypeEnum, timingCodeType),
    timingCodes,
  };
}

export function isType8EnumeratedTimingBlock(
  tag: number,
): tag is typeof DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG {
  return tag === DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG;
}
