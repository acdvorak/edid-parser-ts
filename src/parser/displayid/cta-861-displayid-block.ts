/* eslint-disable @typescript-eslint/no-non-null-assertion */

export const DISPLAYID_CTA_861_TAG = 0x81 as const;

/**
 * CTA DisplayID Data Block (DisplayID 2.0, Section 4.10).
 *
 * Identification code 0x81 describes how to encapsulate CTA-861 data blocks
 * inside a DisplayID data block payload.
 */
export interface Cta861DisplayIdDataBlock {
  blockType: 'cta_861_displayid';

  /** DisplayID block identification code. Always 0x81. */
  tag: typeof DISPLAYID_CTA_861_TAG;

  /** Block revision in the range 0..7. */
  revision: number;

  /** Reserved bits (must be 0 per spec). */
  reserved: number;

  /**
   * Number of payload bytes following byte 0x02, in the range 0..248.
   *
   * Note: The payload starts at byte 0x03 and consists of concatenated CTA
   * data blocks, each with a 1-byte (tag+length) header plus its descriptors.
   */
  numberOfPayloadBytes: number;

  /** Parsed CTA data blocks contained in the payload. */
  ctaBlocks: Cta861DataBlock[];

  /**
   * Raw payload bytes (length equals numberOfPayloadBytes, if available).
   * This is the slice starting at byte 0x03.
   */
  payload: Uint8ClampedArray;
}

/**
 * One encapsulated CTA-861 data block.
 *
 * Layout:
 * - 1 byte header: bits 7:5 tagCode, bits 4:0 length (L)
 * - L bytes: descriptors/payload (format depends on CTA-861 tag and content)
 */
export interface Cta861DataBlock {
  /**
   * DisplayID 2.0 does not redefine the meaning of this field; it references
   * CTA-861 for interpretation.
   */
  tagCodeValue: Cta861DataBlockTagCode;

  /**
   * DisplayID 2.0 does not redefine the meaning of this field; it references
   * CTA-861 for interpretation.
   */
  tagCodeKind: Cta861DataBlockTagKind;

  /** Descriptor byte count for this CTA block (0..31). */
  length: number;

  /**
   * The CTA block descriptor bytes (exactly `length` bytes).
   * Interpretation depends on CTA-861 for the given tag.
   */
  descriptors: Uint8ClampedArray;

  /** Byte offset of this CTA block header within the DisplayID block. */
  byteOffset: number;
}

/**
 * CTA-861 data block tag code (3-bit field).
 *
 * DisplayID 2.0 does not redefine the meaning of these values; it references
 * CTA-861 for interpretation. This enum models the full 0..7 range.
 */
export enum Cta861DataBlockTagCode {
  /** Tag code value 0 (meaning defined by CTA-861). */
  tag_0 = 0,
  /** Tag code value 1 (meaning defined by CTA-861). */
  tag_1 = 1,
  /** Tag code value 2 (meaning defined by CTA-861). */
  tag_2 = 2,
  /** Tag code value 3 (meaning defined by CTA-861). */
  tag_3 = 3,
  /** Tag code value 4 (meaning defined by CTA-861). */
  tag_4 = 4,
  /** Tag code value 5 (meaning defined by CTA-861). */
  tag_5 = 5,
  /** Tag code value 6 (meaning defined by CTA-861). */
  tag_6 = 6,
  /** Tag code value 7 (meaning defined by CTA-861). */
  tag_7 = 7,
}

export type Cta861DataBlockTagKind = keyof typeof Cta861DataBlockTagCode;

/**
 * Parse a CTA DisplayID Data Block from a byte array.
 *
 * `bytes` must begin at the CTA DisplayID Data Block's first byte (offset 0x00
 * in the spec table for this block), where bytes[offset + 0] is 0x81.
 */
export function parseCta861DisplayIdDataBlock(
  bytes: Uint8ClampedArray,
  offset = 0,
): Cta861DisplayIdDataBlock {
  const requireAvailable = (need: number, what: string): void => {
    const have = bytes.length - offset;
    if (have < need) {
      throw new RangeError(
        `CTA DisplayID block truncated: need ${need} bytes for ${what}, have ${have}`,
      );
    }
  };

  requireAvailable(3, 'header (bytes 0x00..0x02)');

  const identificationCode = bytes[offset + 0]!;
  if (identificationCode !== 0x81) {
    throw new RangeError(
      `Not a CTA DisplayID Data Block: expected identificationCode=0x81, got 0x${identificationCode
        .toString(16)
        .padStart(2, '0')}`,
    );
  }

  const revAndOther = bytes[offset + 1]!;
  const revision = revAndOther & 0x07; // bits 2:0
  const reserved = (revAndOther >>> 3) & 0x1f; // bits 7:3

  const numberOfPayloadBytes = bytes[offset + 2]!;
  if (numberOfPayloadBytes > 0xf8) {
    throw new RangeError(
      `Invalid numberOfPayloadBytes: ${numberOfPayloadBytes} (expected 0..248)`,
    );
  }

  const payloadStart = offset + 3;
  const payloadEnd = payloadStart + numberOfPayloadBytes;

  // If the array is shorter than declared payload, parse what we can but keep
  // behavior strict by default. You can soften this if your overall framework
  // prefers best-effort decoding.
  if (payloadEnd > bytes.length) {
    throw new RangeError(
      `CTA DisplayID block truncated: payload declares ${numberOfPayloadBytes} bytes, but only ${
        bytes.length - payloadStart
      } available`,
    );
  }

  const payload = bytes.subarray(payloadStart, payloadEnd);
  const ctaBlocks = parseCta861DataBlocks(
    bytes,
    payloadStart,
    numberOfPayloadBytes,
  );

  return {
    blockType: 'cta_861_displayid',
    tag: DISPLAYID_CTA_861_TAG,
    revision,
    reserved,
    numberOfPayloadBytes,
    ctaBlocks,
    payload,
  };
}

/**
 * Parse concatenated CTA data blocks from the CTA DisplayID payload.
 *
 * `payloadOffset` points at the first CTA block header byte (DisplayID byte 0x03).
 * `payloadLength` is the number of payload bytes declared at DisplayID byte 0x02.
 */
export function parseCta861DataBlocks(
  bytes: Uint8ClampedArray,
  payloadOffset: number,
  payloadLength: number,
): Cta861DataBlock[] {
  const blocks: Cta861DataBlock[] = [];
  const end = payloadOffset + payloadLength;

  let p = payloadOffset;
  while (p < end) {
    const remaining = end - p;
    if (remaining < 1) {
      break;
    }

    const header = bytes[p]!;
    const tagCode = ((header >>> 5) & 0x07) as Cta861DataBlockTagCode;
    const length = header & 0x1f;

    const descStart = p + 1;
    const descEnd = descStart + length;

    if (descEnd > end) {
      throw new RangeError(
        `CTA data block overruns payload: tagCode=${tagCode}, length=${length}, remainingPayload=${remaining}`,
      );
    }

    const descriptors = bytes.subarray(descStart, descEnd);

    blocks.push({
      tagCodeValue: tagCode,
      tagCodeKind: Cta861DataBlockTagCode[tagCode] as Cta861DataBlockTagKind,
      length,
      descriptors,
      byteOffset: p,
    });

    p = descEnd;
  }

  return blocks;
}
