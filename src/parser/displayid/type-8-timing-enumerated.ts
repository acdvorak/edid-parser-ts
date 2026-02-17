/* eslint-disable @typescript-eslint/no-non-null-assertion */

/**
 * @fileoverview DisplayID 2.0 spec, section 4.3: Video Timing Mode-related Data Blocks
 */

/**
 * DisplayID 2.0 Type VIII Timing - Enumerated Timing Code Data Block (tag 0x23).
 *
 * Parses one block containing a sequence of timing codes of uniform size (1 or 2 bytes).
 */
export interface Type8EnumeratedTimingCodeBlock {
  /** Data block tag byte. Always 0x23. */
  readonly tag: 0x23;

  /** Block revision (bits 2:0 of byte 0x01). */
  readonly revision: number;

  /** Timing code size (byte 0x01, bit 3). */
  readonly timingCodeSize: TimingCodeSize;

  /** Timing code type (byte 0x01, bits 7:6). */
  readonly timingCodeType: TimingCodeType;

  /** Payload length in bytes (byte 0x02). */
  readonly payloadLength: number;

  /** Timing codes in priority order. */
  readonly timingCodes: readonly TimingCode[];
}

/** Timing code length selector (byte 0x01, bit 3). */
export enum TimingCodeSize {
  /** 1-byte timing codes. */
  OneByte = 0,

  /** 2-byte timing codes. */
  TwoByte = 1,
}

/** Timing code namespace/type (byte 0x01, bits 7:6). */
export enum TimingCodeType {
  /** VESA DMT timing code. */
  Dmt = 0b00,
  /** CTA VIC timing code (note: not CTA SVD). */
  CtaVic = 0b01,
  /** HDMI VIC timing code. */
  HdmiVic = 0b10,
  /** Reserved timing code type. */
  Reserved = 0b11,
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
  readonly sizeBytes: 1 | 2;

  /** Raw bytes for this code, as they appear in the block. */
  readonly rawBytes: readonly number[];

  /** Numeric value for 1-byte codes. */
  readonly valueU8?: number;

  /** Numeric value for 2-byte codes, interpreted as little-endian. */
  readonly valueU16LE?: number;
}

export interface ParsedBlock<TBlock> {
  /** Parsed block object. */
  readonly block: TBlock;
  /** Total length in bytes including 3-byte header. */
  readonly byteLength: number;
}

/**
 * Parse a Type VIII Enumerated Timing Code Data Block (tag 0x23).
 *
 * @param bytes Full DisplayID byte array.
 * @param offset Offset to the start of the block tag byte.
 */
export function parseType8EnumeratedTimingCodeBlock(
  bytes: Uint8ClampedArray,
  offset = 0,
): ParsedBlock<Type8EnumeratedTimingCodeBlock> {
  const tag = bytes[offset];
  if (tag !== 0x23) {
    throw new Error(
      `Type VIII tag mismatch: expected 0x23, got 0x${tag?.toString(16)}`,
    );
  }

  const revOther = bytes[offset + 1]!;
  const revision = revOther & 0b111;

  const timingCodeSize = ((revOther >> 3) & 0b1) as TimingCodeSize;
  const timingCodeType = ((revOther >> 6) & 0b11) as TimingCodeType;

  const payloadLength = bytes[offset + 2]!;
  const byteLength = 3 + payloadLength;

  if (payloadLength < 1 || payloadLength > 248) {
    throw new Error(`Type VIII payloadLength invalid: ${payloadLength}`);
  }

  const n = timingCodeSize === TimingCodeSize.OneByte ? 1 : 2;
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
    block: {
      tag: 0x23,
      revision,
      timingCodeSize,
      timingCodeType,
      payloadLength,
      timingCodes,
    },
    byteLength,
  };
}
