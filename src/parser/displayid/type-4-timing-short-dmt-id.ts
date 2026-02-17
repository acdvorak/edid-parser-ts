/* eslint-disable @typescript-eslint/no-non-null-assertion */

/** DisplayID 1.3: Video Timing Modes - Type IV Timing (Short, timing code list), tag 0x06. */
export const DISPLAYID_TAG_TYPE_4_TIMING_SHORT = 0x06 as const;

/** Type IV timing code type (header byte 0x01, bits 7-6). */
export enum Type4TimingCodeType {
  /** VESA DMT timing code. */
  Dmt = 0b00,
  /** CEA VIC timing code. */
  CeaVic = 0b01,
  /** HDMI VIC timing code. */
  HdmiVic = 0b10,
  /** Reserved by spec. */
  Reserved = 0b11,
}

/** A single 1-byte timing code entry. */
export interface Type4TimingCodeDescriptor {
  /** The 1-byte timing code (meaning depends on codeType). */
  timingCode: number;
}

/** A Type IV Timing Data Block payload: 1..248 timing codes. */
export interface Type4TimingShortBlock {
  /** Block tag. Always 0x06. */
  tag: typeof DISPLAYID_TAG_TYPE_4_TIMING_SHORT;
  /** Block revision from header byte 0x01 (low 3 bits). */
  revision: number;
  /** Timing code type from header byte 0x01 (bits 7-6). */
  codeType: Type4TimingCodeType;
  /** Payload length from header byte 0x02. */
  payloadLength: number;
  /** Timing codes in priority order. */
  descriptors: Type4TimingCodeDescriptor[];
}

/**
 * Parse a Type IV Timing (Short) Data Block at `offset`.
 * Returns the parsed block and the total byte length consumed (3 + payloadLength).
 */
export function parseType4TimingShortBlock(
  bytes: Uint8ClampedArray,
  offset: number,
): { block: Type4TimingShortBlock; byteLength: number } {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TAG_TYPE_4_TIMING_SHORT) {
    throw new Error(
      `Type IV block tag mismatch: expected 0x06, got 0x${tag?.toString(16)}`,
    );
  }

  const header1 = bytes[offset + 1]!;
  const codeType = ((header1 >> 6) & 0x03) as Type4TimingCodeType;
  const revision = header1 & 0x07;

  const payloadLength = bytes[offset + 2]!;
  const byteLength = 3 + payloadLength;

  if (payloadLength < 1) {
    throw new Error('Type IV payload length must be >= 1');
  }

  const descriptors: Type4TimingCodeDescriptor[] = [];
  const o = offset + 3;
  for (let i = 0; i < payloadLength; i++) {
    descriptors.push({ timingCode: bytes[o + i]! });
  }

  return {
    block: {
      tag: DISPLAYID_TAG_TYPE_4_TIMING_SHORT,
      revision,
      codeType,
      payloadLength,
      descriptors,
    },
    byteLength,
  };
}
