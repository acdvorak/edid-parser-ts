/**
 * @fileoverview DisplayID 2.0 spec, section 4.10: CTA DisplayID Data Block
 */

import { type Enum, enumOf } from '#src/util/enums';

import type { DisplayIdBlockBase } from './common';

export const DISPLAYID_CTA_861_TAG = 0x81 as const;
const HEADER_LENGTH = 3;

/**
 * CTA DisplayID Data Block (DisplayID 2.0, Section 4.10).
 *
 * Identification code 0x81 describes how to encapsulate CTA-861 data blocks
 * inside a DisplayID data block payload.
 */
export interface Cta861DisplayIdBlock extends DisplayIdBlockBase {
  kind: 'cta_861_displayid';

  /** DisplayID block identification code. Always 0x81. */
  tag: typeof DISPLAYID_CTA_861_TAG;

  /** Block revision in the range 0..7. */
  revision: number;

  /** Reserved bits (must be 0 per spec). */
  reserved: 0;

  /** Parsed CTA data blocks contained in the payload. */
  ctaBlocks: Cta861DisplayIdChildBlock[];
}

/**
 * One encapsulated CTA-861 data block.
 *
 * Layout:
 * - 1 byte header: bits 7:5 tagCode, bits 4:0 length (L)
 * - L bytes: descriptors/payload (format depends on CTA-861 tag and content)
 */
export interface Cta861DisplayIdChildBlock {
  /**
   * DisplayID 2.0 does not redefine the meaning of this field; it references
   * CTA-861 for interpretation.
   */
  tag: Enum<typeof Cta861DisplayIdChildBlockTagCodeEnum>;

  /** Descriptor byte count for this CTA block (0..31). */
  length: number;

  /**
   * The CTA block descriptor bytes (exactly `length` bytes).
   *
   * Interpretation depends on CTA-861 for the given tag.
   */
  descriptors: Uint8Array;

  /** Byte offset of this CTA block header within the DisplayID block. */
  byteOffset: number;
}

type CtaChildOverrunHandler = (child: {
  byteOffset: number;
  tagCode: number;
  length: number;
  availableLength: number;
}) => void;

/**
 * CTA-861 data block tag code (3-bit field).
 *
 * DisplayID 2.0 does not redefine the meaning of these values; it references
 * CTA-861 for interpretation. This enum models the full 0..7 range.
 */
export enum Cta861DisplayIdChildBlockTagCodeEnum {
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

/**
 * Parse one CTA DisplayID Data Block from a byte array.
 *
 * The CTA DisplayID Data Block starts at `offset`, where the tag is 0x81.
 * If supplied, `onChildOverrun` allows returning the complete preceding
 * children and reports the first child whose length exceeds the payload.
 */
export function parseCta861DisplayIdBlock(
  bytes: Uint8Array,
  offset = 0,
  onChildOverrun?: CtaChildOverrunHandler,
): Cta861DisplayIdBlock {
  const requireAvailable = (need: number, what: string): void => {
    const have = bytes.length - offset;
    if (have < need) {
      throw new RangeError(
        `CTA DisplayID block truncated: need ${need} bytes for ${what}, have ${have}`,
      );
    }
  };

  requireAvailable(HEADER_LENGTH, 'header (bytes 0x00..0x02)');

  const identificationCode = bytes[offset + 0]!;
  if (identificationCode !== DISPLAYID_CTA_861_TAG) {
    throw new RangeError(
      `Not a CTA DisplayID Data Block: expected identificationCode=0x81, got 0x${identificationCode
        .toString(16)
        .padStart(2, '0')}`,
    );
  }

  const revAndOther = bytes[offset + 1]!;
  const revision = revAndOther & 0x07; // bits 2:0

  /** Must be `0` per spec. */
  const reserved = ((revAndOther >>> 3) & 0x1f) as 0; // bits 7:3

  const numberOfPayloadBytes = bytes[offset + 2]!;
  if (numberOfPayloadBytes > 0xf8) {
    throw new RangeError(
      `Invalid numberOfPayloadBytes: ${numberOfPayloadBytes} (expected 0..248)`,
    );
  }

  const payloadStart = offset + HEADER_LENGTH;
  const payloadEnd = payloadStart + numberOfPayloadBytes;

  if (payloadEnd > bytes.length) {
    throw new RangeError(
      `CTA DisplayID block truncated: payload declares ${numberOfPayloadBytes} bytes, but only ${
        bytes.length - payloadStart
      } available`,
    );
  }

  const ctaBlocks = parseCta861DisplayIdBlocks(
    bytes,
    payloadStart,
    numberOfPayloadBytes,
    onChildOverrun,
  );

  return {
    kind: 'cta_861_displayid',
    tag: DISPLAYID_CTA_861_TAG,
    revision,
    bytes,
    reserved,
    ctaBlocks,
  };
}

/**
 * Parse multiple concatenated CTA data blocks from the CTA DisplayID payload.
 *
 * `payloadOffset` points at the first CTA block header byte (DisplayID byte 0x03).
 * `payloadLength` is the number of payload bytes declared at DisplayID byte 0x02.
 */
export function parseCta861DisplayIdBlocks(
  bytes: Uint8Array,
  payloadOffset: number,
  payloadLength: number,
  onChildOverrun?: CtaChildOverrunHandler,
): Cta861DisplayIdChildBlock[] {
  const blocks: Cta861DisplayIdChildBlock[] = [];
  const end = payloadOffset + payloadLength;

  let p = payloadOffset;
  while (p < end) {
    const remaining = end - p;
    if (remaining < 1) {
      break;
    }

    const header = bytes[p]!;
    const tagCode = (header >>> 5) & 0x07;
    const length = header & 0x1f;
    const byteOffset = HEADER_LENGTH + (p - payloadOffset);

    const descStart = p + 1;
    const descEnd = descStart + length;

    if (descEnd > end) {
      if (onChildOverrun && blocks.length > 0) {
        onChildOverrun({
          byteOffset,
          tagCode,
          length,
          availableLength: end - descStart,
        });
        break;
      }
      throw new RangeError(
        `CTA data block overruns payload: tagCode=${tagCode}, length=${length}, remainingPayload=${remaining}`,
      );
    }

    const descriptors = bytes.subarray(descStart, descEnd);

    blocks.push({
      tag: enumOf(Cta861DisplayIdChildBlockTagCodeEnum, tagCode),
      length,
      descriptors,
      byteOffset,
    });

    p = descEnd;
  }

  return blocks;
}

export function isCta861DisplayIdBlock(
  tag: number,
): tag is typeof DISPLAYID_CTA_861_TAG {
  return tag === DISPLAYID_CTA_861_TAG;
}
