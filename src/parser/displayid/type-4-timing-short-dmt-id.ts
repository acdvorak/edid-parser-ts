import { type Enum, enumOf } from '../../util/enums';

/** DisplayID 1.3: Video Timing Modes - Type IV Timing (Short, timing code list), tag 0x06. */
export const DISPLAYID_TYPE_4_TIMING_SHORT_TAG = 0x06 as const;

/** A Type IV Timing Data Block payload: 1..248 timing codes. */
export interface Type4TimingShortBlock {
  blockType: 'type_4_timing_short';

  /** Block tag. Always 0x06. */
  tag: typeof DISPLAYID_TYPE_4_TIMING_SHORT_TAG;

  /** Block revision from header byte 0x01 (low 3 bits). */
  revision: number;

  /** Timing code type from header byte 0x01 (bits 7-6). */
  codeType: Enum<typeof Type4TimingCodeTypeEnum>;

  /** Payload length from header byte 0x02. */
  payloadLength: number;

  /** Timing codes in priority order. */
  descriptors: Type4TimingCodeDescriptor[];
}

/** Type IV timing code type (header byte 0x01, bits 7-6). */
export enum Type4TimingCodeTypeEnum {
  /** VESA DMT timing code. */
  dmt = 0b00,
  /** CEA VIC timing code. */
  cea_vic = 0b01,
  /** HDMI VIC timing code. */
  hdmi_vic = 0b10,
  /** Reserved by spec. */
  reserved = 0b11,
}

/** A single 1-byte timing code entry. */
export interface Type4TimingCodeDescriptor {
  /** The 1-byte timing code (meaning depends on codeType). */
  timingCode: number;
}

/**
 * Parse a Type IV Timing (Short) Data Block at `offset`.
 * Returns the parsed block and the total byte length consumed (3 + payloadLength).
 */
export function parseType4TimingShortBlock(
  bytes: Uint8ClampedArray,
  offset: number,
): Type4TimingShortBlock {
  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_TYPE_4_TIMING_SHORT_TAG) {
    throw new Error(
      `Type IV block tag mismatch: expected 0x06, got 0x${tag?.toString(16)}`,
    );
  }

  const header1 = bytes[offset + 1]!;
  const codeType = (header1 >> 6) & 0x03;
  const revision = header1 & 0x07;

  const payloadLength = bytes[offset + 2]!;

  if (payloadLength < 1) {
    throw new Error('Type IV payload length must be >= 1');
  }

  const descriptors: Type4TimingCodeDescriptor[] = [];
  const o = offset + 3;
  for (let i = 0; i < payloadLength; i++) {
    descriptors.push({ timingCode: bytes[o + i]! });
  }

  return {
    blockType: 'type_4_timing_short',
    tag: DISPLAYID_TYPE_4_TIMING_SHORT_TAG,
    revision,
    codeType: enumOf(Type4TimingCodeTypeEnum, codeType),
    payloadLength,
    descriptors,
  };
}
