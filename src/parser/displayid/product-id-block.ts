/**
 * @fileoverview DisplayID 1.x and 2.x Product Identification Data Block
 */

import {
  readU16LE,
  readU32LE,
} from '#src/parser/edid/edid-parser-utils-internal';

import type { DisplayIdBlockBase } from './common';

export const DISPLAYID_1_PRODUCT_ID_TAG = 0x00 as const;
export const DISPLAYID_PRODUCT_ID_TAG = 0x20 as const;

type ProductIdTag =
  | typeof DISPLAYID_1_PRODUCT_ID_TAG
  | typeof DISPLAYID_PRODUCT_ID_TAG;

export interface ProductIdBlock extends DisplayIdBlockBase {
  kind: 'product_identification';
  tag: ProductIdTag;
  revision: number;
  /** Three-letter Plug and Play vendor ID in DisplayID 1.x. */
  pnpId?: string;
  /** IEEE OUI in DisplayID 2.x. */
  ouiString?: string;
  productIdCodeLe?: number;
  manufactureYear?: number;
  manufactureWeek?: number;
  productNameAscii?: string;
  serialNumberLe?: number;
}

export type ManufactureInfo =
  | {
      kind: 'manufacture-date';

      /** 1..54 in DisplayID 1.x, 1..52 in DisplayID 2.x. */
      weekOfManufacture?: number;

      /** Gregorian year (2000 + raw) */
      yearOfManufacture?: number;

      modelYear?: undefined;
    }
  | {
      kind: 'model-year';

      weekOfManufacture?: undefined;
      yearOfManufacture?: undefined;

      /** Gregorian year (2000 + raw) */
      modelYear?: number;
    }
  | {
      kind: 'unspecified';

      weekOfManufacture?: undefined;
      yearOfManufacture?: undefined;
      modelYear?: undefined;
    };

export interface ParseProductIdOptions {
  /**
   * If true, enforce that the tag is 0x00 or 0x20 (throw otherwise).
   * Default: true
   */
  strictTag?: boolean;

  /**
   * If true, enforce that payloadLength is at least 12 (throw otherwise).
   * Default: true
   */
  strictMinPayloadLength?: boolean;

  /**
   * If true, enforce that reserved bits in byte1 (bits 7:3) are 0 (throw otherwise).
   * Default: false (some real-world blobs are sloppy)
   */
  strictReservedBits?: boolean;

  /**
   * If true, enforce that productNameLength fits in the block (throw otherwise).
   * Default: true
   */
  strictNameBounds?: boolean;
}

interface InternalProductIdBlock {
  /* Header (common DisplayID data block header layout) */

  tag: ProductIdTag;

  /**
   * bits 2:0 of byte 1.
   */
  revision: number;

  /**
   * byte 2, number of payload bytes (12..248).
   */
  payloadLength: number;

  /**
   * 3 + payloadLength.
   */
  totalLength: number;

  /* Fields (offsets relative to start of block) */
  /** Offsets 0x03..0x05. ASCII PNP ID in DisplayID 1.x, IEEE OUI in 2.x. */
  manufacturerIdBytes: [number, number, number];

  /**
   * Vendor-assigned product ID code (LSB first) offsets 0x06..0x07.
   *
   * 0..65535
   */
  productIdCodeLe: number;

  /**
   * Optional; if unused, spec says all 0s. Offsets 0x08..0x0B (LSB first).
   *
   * 0..4294967295
   */
  serialNumberLe?: number;

  /**
   * byte 0x0C (00, 01..34, FF; others reserved)
   */
  weekOfManufactureOrModelTagRaw: number;

  /**
   * byte 0x0D (stored as year-2000 when week != 0xFF; model year when week == 0xFF)
   */
  yearOfManufactureOrModelYearRaw: number;

  /**
   * Derived interpretation of 0x0C/0x0D.
   */
  manufacture: ManufactureInfo;

  // Offsets 0x0E.. variable

  /**
   * Byte 0x0E; 0 means no string.
   */
  productNameLength: number;

  /**
   * length == productNameLength
   */
  productNameBytes?: Uint8Array;

  productNameAscii?: string;
}

function bytesToAsciiWithEscapes(input: Uint8Array): string {
  let out = '';
  for (const b of input) {
    if (b >= 0x20 && b <= 0x7e) {
      out += String.fromCharCode(b);
    }
  }
  return out.trim();
}

/**
 * Parse a DisplayID Product Identification Data Block.
 * Expects the block to include the 3-byte header:
 * - byte0: tag
 * - byte1: revision/reserved
 * - byte2: payload length
 */
function parseProductIdBlockImpl(
  bytes: Uint8Array,
  startOffset = 0,
  options: ParseProductIdOptions = {},
): InternalProductIdBlock {
  const strictTag = options.strictTag ?? true;
  const strictMinPayloadLength = options.strictMinPayloadLength ?? true;
  const strictReservedBits = options.strictReservedBits ?? false;
  const strictNameBounds = options.strictNameBounds ?? true;

  if (startOffset < 0 || startOffset > bytes.length) {
    throw new RangeError(`startOffset out of range: ${startOffset}`);
  }
  if (bytes.length - startOffset < 3) {
    throw new RangeError('Not enough bytes for DisplayID data block header');
  }

  const tag = bytes[startOffset + 0]!;
  const b1 = bytes[startOffset + 1]!;
  const payloadLength = bytes[startOffset + 2]!;
  const totalLength = 3 + payloadLength;

  const isDisplayId1 = tag === DISPLAYID_1_PRODUCT_ID_TAG;
  if (strictTag && !isDisplayId1 && tag !== DISPLAYID_PRODUCT_ID_TAG) {
    throw new Error(
      `Unexpected tag 0x${tag.toString(16)} (expected 0x00 or 0x20)`,
    );
  }

  const revision = b1 & 0x07;
  const reservedBits = b1 & 0xf8;
  if (strictReservedBits && reservedBits !== 0) {
    throw new Error(`Reserved bits not zero in byte1: 0x${b1.toString(16)}`);
  }

  if (strictMinPayloadLength && payloadLength < 0x0c) {
    // Spec: payload bytes ranges from 12 through 248
    throw new Error(`payloadLength too small: ${payloadLength} (min 12)`);
  }

  if (bytes.length - startOffset < totalLength) {
    throw new RangeError(
      `Block overruns buffer: need ${totalLength} bytes, have ${bytes.length - startOffset}`,
    );
  }

  // Fixed offsets per Table 4-1
  const offManufacturerId = startOffset + 0x03;
  const offProductId = startOffset + 0x06;
  const offSerial = startOffset + 0x08;
  const offWeek = startOffset + 0x0c;
  const offYear = startOffset + 0x0d;
  const offNameLen = startOffset + 0x0e;
  const offName = startOffset + 0x0f;

  // Product ID Code, required (LSB first)
  const productIdCodeLe = readU16LE(bytes, offProductId) || 0;

  // Serial Number, optional but always present as 4 bytes; all-zeros means "not used"
  const serialRaw = readU32LE(bytes, offSerial);
  const serialNumberLe = serialRaw === 0 ? undefined : serialRaw;

  // Week/Model Tag + Year/Model Year, required
  const weekRaw = bytes[offWeek]!;
  const yearRaw = bytes[offYear]!;

  const manufacture: ManufactureInfo = ((): ManufactureInfo => {
    const isValidYearValue = yearRaw >= 0x0f;

    if (weekRaw === 0x00) {
      // No week specified; year may still be 0 (unused) or a year offset
      if (yearRaw === 0x00) {
        return { kind: 'unspecified' };
      }
      if (!isValidYearValue) {
        return { kind: 'unspecified' };
      }
      return {
        kind: 'manufacture-date',
        yearOfManufacture: 2000 + yearRaw,
      };
    }

    if (weekRaw === 0xff) {
      // Model year specified in 0x0D
      if (!isValidYearValue) {
        // Odd, but keep it safe
        return { kind: 'model-year' };
      }
      return {
        kind: 'model-year',
        modelYear: 2000 + yearRaw,
      };
    }

    const maxWeek = isDisplayId1 ? 54 : 52;
    if (weekRaw >= 1 && weekRaw <= maxWeek) {
      if (!isValidYearValue) {
        return {
          kind: 'manufacture-date',
          weekOfManufacture: weekRaw,
        };
      }
      return {
        kind: 'manufacture-date',
        weekOfManufacture: weekRaw,
        yearOfManufacture: 2000 + yearRaw,
      };
    }

    // Keep reserved values in the raw bytes.
    return { kind: 'unspecified' };
  })();

  // Product Name String length, required; 0 means "no string"
  const productNameLength = bytes[offNameLen]!;
  let productNameBytes: Uint8Array | undefined;
  let productNameAscii: string | undefined;

  if (productNameLength !== 0) {
    const endName = offName + productNameLength;
    const blockEnd = startOffset + totalLength;

    if (strictNameBounds && endName > blockEnd) {
      throw new RangeError(
        `productNameLength (${productNameLength}) overruns block (end ${endName}, blockEnd ${blockEnd})`,
      );
    }

    // Clamp if not strict
    const safeEnd = Math.min(endName, blockEnd);
    productNameBytes = bytes.slice(offName, safeEnd);
    productNameAscii = bytesToAsciiWithEscapes(productNameBytes);
  }

  return {
    tag: isDisplayId1 ? DISPLAYID_1_PRODUCT_ID_TAG : DISPLAYID_PRODUCT_ID_TAG,
    revision,
    payloadLength,
    totalLength,

    manufacturerIdBytes: [
      bytes[offManufacturerId]!,
      bytes[offManufacturerId + 1]!,
      bytes[offManufacturerId + 2]!,
    ],

    productIdCodeLe,

    serialNumberLe,

    weekOfManufactureOrModelTagRaw: weekRaw,
    yearOfManufactureOrModelYearRaw: yearRaw,
    manufacture,

    productNameLength,
    productNameBytes,
    productNameAscii,
  };
}

export function parseProductIdBlock(bytes: Uint8Array): ProductIdBlock {
  const parsed = parseProductIdBlockImpl(bytes);

  const {
    tag,
    revision,
    manufacture,
    manufacturerIdBytes,
    productIdCodeLe,
    productNameAscii,
    serialNumberLe,
  } = parsed;

  const { modelYear, weekOfManufacture, yearOfManufacture } = manufacture;

  let pnpId: string | undefined;
  let ouiString: string | undefined;
  if (tag === DISPLAYID_1_PRODUCT_ID_TAG) {
    const decodedId = String.fromCharCode(...manufacturerIdBytes);
    if (/^[A-Z]{3}$/.test(decodedId)) {
      pnpId = decodedId;
    }
  } else {
    ouiString = manufacturerIdBytes
      .map((byte) => byte.toString(16).padStart(2, '0').toUpperCase())
      .join('-');
  }

  let manufactureYear = modelYear ?? yearOfManufacture;
  if (manufactureYear && manufactureYear > new Date().getFullYear() + 2) {
    manufactureYear = undefined;
  }

  return {
    kind: 'product_identification',
    tag,
    revision,
    bytes,

    manufactureYear,
    manufactureWeek: weekOfManufacture,

    pnpId,
    ouiString,
    productIdCodeLe,
    serialNumberLe,
    productNameAscii,
  };
}

export function isProductIdBlock(
  tag: number,
  version: number | undefined,
): tag is ProductIdTag {
  return version !== undefined && version < 2
    ? tag === DISPLAYID_1_PRODUCT_ID_TAG
    : tag === DISPLAYID_PRODUCT_ID_TAG;
}
