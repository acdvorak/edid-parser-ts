/* eslint-disable @typescript-eslint/prefer-for-of */
/* eslint-disable @typescript-eslint/no-non-null-assertion */

/**
 * DisplayID 2.0 - Product Identification Data Block (Tag 0x20)
 *
 * Spec refs: Tables 4-1 .. 4-6, sections 4.1.1 .. 4.1.5.
 */

import type {
  DisplayIdProductIdentificationDataBlock,
  DisplayIdProductIdKnownOuiString,
} from '../parser-types';

interface DisplayIdProductIdentificationDataBlockInternal {
  /* Header (common DisplayID data block header layout) */

  /**
   * must be 0x20.
   */
  tag: number;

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
  manufacturerOui: {
    /** offset 0x03 */
    b0: number;
    /** offset 0x04 */
    b1: number;
    /** offset 0x05 */
    b2: number;
    bytes: [number, number, number];
  };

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
  manufacture: ManufactureInternal;

  // Offsets 0x0E.. variable

  /**
   * Byte 0x0E; 0 means no string.
   */
  productNameLength: number;

  /**
   * length == productNameLength
   */
  productNameBytes?: Uint8ClampedArray;

  productNameAscii?: string;
}

type ManufactureInternal =
  | {
      kind: 'manufacture-date';

      /** 1..52 */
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

interface ParseDisplayIdProductIdOptionsInternal {
  /**
   * If true, enforce that the tag is 0x20 (throw otherwise).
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

function readU16LE(bytes: Uint8ClampedArray, off: number): number {
  return (bytes[off]! | (bytes[off + 1]! << 8)) >>> 0;
}

function readU32LE(bytes: Uint8ClampedArray, off: number): number {
  // Use unsigned math
  const b0 = bytes[off]! >>> 0;
  const b1 = (bytes[off + 1]! << 8) >>> 0;
  const b2 = (bytes[off + 2]! << 16) >>> 0;
  const b3 = (bytes[off + 3]! << 24) >>> 0;
  return (b0 | b1 | b2 | b3) >>> 0;
}

function bytesToAsciiWithEscapes(input: Uint8ClampedArray): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const b = input[i]!;
    if (b >= 0x20 && b <= 0x7e) {
      out += String.fromCharCode(b);
    }
  }
  return out.trim();
}

/**
 * Parse DisplayID 2.0 Product Identification Data Block (tag 0x20).
 * Expects the block to include the 3-byte header:
 * - byte0: tag
 * - byte1: revision/reserved
 * - byte2: payload length
 */
function parseDisplayIdProductIdentificationDataBlockImpl(
  bytes: Uint8ClampedArray,
  startOffset = 0,
  options: ParseDisplayIdProductIdOptionsInternal = {},
): DisplayIdProductIdentificationDataBlockInternal {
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

  if (strictTag && tag !== 0x20) {
    throw new Error(`Unexpected tag 0x${tag.toString(16)} (expected 0x20)`);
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
  const offOui = startOffset + 0x03;
  const offProductId = startOffset + 0x06;
  const offSerial = startOffset + 0x08;
  const offWeek = startOffset + 0x0c;
  const offYear = startOffset + 0x0d;
  const offNameLen = startOffset + 0x0e;
  const offName = startOffset + 0x0f;

  // Manufacturer/Vendor ID (IEEE OUI), required
  const oui0 = bytes[offOui + 0]!;
  const oui1 = bytes[offOui + 1]!;
  const oui2 = bytes[offOui + 2]!;

  // Product ID Code, required (LSB first)
  const productIdCodeLe = readU16LE(bytes, offProductId);

  // Serial Number, optional but always present as 4 bytes; all-zeros means "not used"
  const serialRaw = readU32LE(bytes, offSerial);
  const serialNumberLe = serialRaw === 0 ? undefined : serialRaw;

  // Week/Model Tag + Year/Model Year, required
  const weekRaw = bytes[offWeek]!;
  const yearRaw = bytes[offYear]!;

  const manufacture: ManufactureInternal = ((): ManufactureInternal => {
    if (weekRaw === 0x00) {
      // No week specified; year may still be 0 (unused) or a year offset
      if (yearRaw === 0x00) {
        return { kind: 'unspecified' };
      }
      return {
        kind: 'manufacture-date',
        yearOfManufacture: 2000 + yearRaw,
      };
    }

    if (weekRaw === 0xff) {
      // Model year specified in 0x0D
      if (yearRaw === 0x00) {
        // Odd, but keep it safe
        return { kind: 'model-year' };
      }
      return {
        kind: 'model-year',
        modelYear: 2000 + yearRaw,
      };
    }

    // 0x01..0x34 are valid weeks (1..52)
    if (weekRaw >= 0x01 && weekRaw <= 0x34) {
      if (yearRaw === 0x00) {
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

    // Reserved values 0x35..0xFE: keep raw only, no interpretation
    return { kind: 'unspecified' };
  })();

  // Product Name String length, required; 0 means "no string"
  const productNameLength = bytes[offNameLen]!;
  let productNameBytes: Uint8ClampedArray | undefined;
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
    tag,
    revision,
    payloadLength,
    totalLength,

    manufacturerOui: {
      b0: oui0,
      b1: oui1,
      b2: oui2,
      bytes: [oui0, oui1, oui2],
    },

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

export function parseDisplayIdProductIdentificationDataBlock(
  tag: number,
  revision: number,
  payload: Uint8ClampedArray,
): DisplayIdProductIdentificationDataBlock {
  const bytes = new Uint8ClampedArray(payload.byteLength + 3);
  bytes[0] = tag;
  bytes[1] = revision;
  bytes[2] = payload.byteLength;
  bytes.set(payload, 3);

  const parsed = parseDisplayIdProductIdentificationDataBlockImpl(bytes);

  const {
    manufacture,
    manufacturerOui,
    productIdCodeLe,
    productNameAscii,
    serialNumberLe,
  } = parsed;

  const { modelYear, weekOfManufacture, yearOfManufacture } = manufacture;

  const ouiString = manufacturerOui.bytes
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('-') as DisplayIdProductIdKnownOuiString;

  let manufactureYear = modelYear ?? yearOfManufacture;
  if (manufactureYear && manufactureYear > new Date().getFullYear() + 2) {
    manufactureYear = undefined;
  }

  return {
    blockType: 'product_identification',

    tag,
    blockRevision: revision,
    payloadLength: payload.byteLength,
    rawPayload: payload,

    manufactureYear,
    manufactureWeek: weekOfManufacture,

    ouiString,
    productIdCodeLe,
    serialNumberLe,
    productNameAscii,
  };
}
