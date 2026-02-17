import type {
  DisplayIdDataBlockBase,
  DisplayIdProductIdKnownOuiString,
} from '../parser-types';

export interface DisplayIdProductIdentificationDataBlock extends DisplayIdDataBlockBase {
  blockType: 'product_identification';
  ouiString?: DisplayIdProductIdKnownOuiString;
  productIdCodeLe?: number;
  manufactureYear?: number;
  manufactureWeek?: number;
  productNameAscii?: string;
  serialNumberLe?: number;
}

export type DisplayIdManufactureInfo =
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

export interface ParseDisplayIdProductIdOptions {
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
