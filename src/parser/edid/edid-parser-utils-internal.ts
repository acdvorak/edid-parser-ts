/**
 * Ported from
 * https://github.com/dgallegos/edidreader/blob/886c1a9f7/app/js/edid.js
 *
 * @license MIT
 * Copyright (c) 2012-2013 David Gallegos
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import { isTruthy } from '#src/util/truthy';

import type {
  Cta861AudioBlock,
  Cta861DataBlockTypeMap,
  Cta861ExtendedDataBlockTypeMap,
  Cta861ExtendedTagBlock,
  Cta861SpeakerBlock,
  Cta861VendorBlock,
  Cta861VideoBlock,
  IeeeOuiTypeMap,
} from './cta-861-ext-types';
import type { XyPixelRatio } from './edid-base-types';
import type {
  ParsedEdidWarning,
  ParsedEdidWarningCode,
} from './edid-common-types';
import type { ParsedCta861DataBlock, ParsedEdid } from './edid-parsed-types';

export const EDID_BLOCK_LENGTH = 128;

export const DATA_BLOCK_TYPE: Cta861DataBlockTypeMap = {
  RESERVED: {
    string: 'RESERVED',
    value: 0,
  },
  AUDIO: {
    string: 'AUDIO',
    value: 1,
  },
  VIDEO: {
    string: 'VIDEO',
    value: 2,
  },
  VENDOR_SPECIFIC: {
    string: 'VENDOR SPECIFIC',
    value: 3,
  },
  SPEAKER_ALLOCATION: {
    string: 'SPEAKER ALLOCATION',
    value: 4,
  },
  EXTENDED_TAG: {
    string: 'EXTENDED TAG',
    value: 7,
  },
};

export const EXTENDED_DATA_BLOCK_TYPE: Cta861ExtendedDataBlockTypeMap = {
  VIDEO_CAPABILITY: { string: 'VIDEO CAPABILITY', value: 0 },
  VENDOR_SPECIFIC_VIDEO: { string: 'VENDOR SPECIFIC VIDEO', value: 1 },
  VESA_VIDEO_DISPLAY_DEVICE: { string: 'VESA VIDEO DISPLAY DEVICE', value: 2 },
  VESA_VIDEO_TIMING_BLOCK: { string: 'VESA VIDEO TIMING BLOCK', value: 3 },
  RESERVED_HDMI_VIDEO: { string: 'RESERVED HDMI VIDEO', value: 4 },
  COLORIMETRY: { string: 'COLORIMETRY', value: 5 },
  HDR_STATIC_METADATA: { string: 'HDR STATIC METADATA', value: 6 },
  HDR_DYNAMIC_METADATA: { string: 'HDR DYNAMIC METADATA', value: 7 },
  NATIVE_VIDEO_RESOLUTION: { string: 'NATIVE VIDEO RESOLUTION', value: 8 },
  VIDEO_FORMAT_PREFERENCE: { string: 'VIDEO FORMAT PREFERENCE', value: 13 },
  YCBCR420_VIDEO: { string: 'YCBCR420 VIDEO DATA', value: 14 },
  YCBCR420_CAPABILITY_MAP: { string: 'YCBCR420_CAPABILITY_MAP', value: 15 },
  MISC_AUDIO_FIELDS: { string: 'MISC AUDIO FIELDS', value: 16 },
  VENDOR_SPECIFIC_AUDIO: { string: 'VENDOR SPECIFIC AUDIO', value: 17 },
  HDMI_AUDIO: { string: 'HDMI AUDIO', value: 18 },
  ROOM_CONFIGURATION: { string: 'ROOM CONFIGURATION', value: 19 },
  SPEAKER_LOCATION: { string: 'SPEAKER LOCATION', value: 20 },
  INFOFRAME_DATA: { string: 'INFOFRAME DATA', value: 32 },
  PRODUCT_INFORMATION: { string: 'PRODUCT INFORMATION', value: 33 },
  HDMI_FORUM_SCDB: { string: 'HDMI FORUM SCDB', value: 0x79 },
};

export const XY_PIXEL_RATIO_ENUM = [
  { string: '16:10' },
  { string: '4:3' },
  { string: '5:4' },
  { string: '16:9' },
] as const satisfies readonly XyPixelRatio[];

export const SYNC_TYPE_ENUM = {
  ANALOG_COMPOSITE: 0x00,
  BIPOLAR_ANALOG_COMPOSITE: 0x01,
  DIGITAL_COMPOSITE: 0x02,
  DIGITAL_SEPARATE: 0x03,
} as const satisfies Record<Uppercase<string>, number>;

export const IEEE_OUI_TYPE: IeeeOuiTypeMap = {
  HDMI14: { string: 'HDMI14', value: 0x000c03 },
  HDMI_FORUM: { string: 'HDMI FORUM', value: 0xc45dd8 },
  HDR10_PLUS: { string: 'HDR10 PLUS', value: 0x90848b },
  DOLBY_VISION: { string: 'DOLBY VISION', value: 0x00d046 },
  AMD: { string: 'AMD', value: 0x00001a },
};

export function readU8(bytes: Uint8Array, offset: number): number {
  const v = bytes[offset];
  if (v === undefined) {
    throw new RangeError(`Out of range read at ${offset}`);
  }
  return v;
}

export function readU16LE(
  bytes: Uint8Array,
  offset: number,
): number | undefined {
  const lo = bytes[offset];
  const hi = bytes[offset + 1];
  if (lo === undefined || hi === undefined) {
    return undefined;
  }
  return (hi << 8) | lo;
}

export function readU24LE(
  bytes: Uint8Array,
  offset: number,
): number | undefined {
  const b0 = bytes[offset];
  const b1 = bytes[offset + 1];
  const b2 = bytes[offset + 2];
  if (b0 === undefined || b1 === undefined || b2 === undefined) {
    return undefined;
  }
  return (b2 << 16) | (b1 << 8) | b0;
}

export function readU32LE(
  bytes: Uint8Array,
  offset: number,
): number | undefined {
  const o0 = bytes[offset];
  const o1 = bytes[offset + 1];
  const o2 = bytes[offset + 2];
  const o3 = bytes[offset + 3];

  if (o0 == null || o1 == null || o2 == null || o3 == null) {
    return undefined;
  }

  // Use unsigned math
  const b0 = o0 >>> 0;
  const b1 = (o1 << 8) >>> 0;
  const b2 = (o2 << 16) >>> 0;
  const b3 = (o3 << 24) >>> 0;

  return (b0 | b1 | b2 | b3) >>> 0;
}

export function readF16Le(
  bytes: Uint8Array,
  offset: number,
): number | undefined {
  const raw = readU16LE(bytes, offset);
  if (raw === undefined) {
    return undefined;
  }

  const sign = (raw & 0x8000) !== 0 ? -1 : 1;
  const exponent = (raw >> 10) & 0x1f;
  const fraction = raw & 0x03ff;

  if (exponent === 0) {
    if (fraction === 0) {
      return sign === 1 ? 0 : -0;
    }
    return sign * (fraction / 1024) * 2 ** -14;
  }

  if (exponent === 0x1f) {
    if (fraction === 0) {
      return sign * Number.POSITIVE_INFINITY;
    }
    return Number.NaN;
  }

  return sign * (1 + fraction / 1024) * 2 ** (exponent - 15);
}

// TODO(acdvorak): Refactor these values
const DISPLAYID_EXTENSION_TAG = 0x70;

export function getDisplayIdBlocks(
  parsed: Pick<ParsedEdid, 'extensions'> | ParsedEdid['extensions'],
): Array<NonNullable<ParsedEdid['extensions'][number]['displayId']>> {
  if (!Array.isArray(parsed)) {
    return getDisplayIdBlocks(parsed.extensions);
  }

  return parsed
    .filter((ext) => {
      return ext.tag === DISPLAYID_EXTENSION_TAG;
    })
    .map((ext) => ext.displayId)
    .filter(isTruthy);
}

export function isAudioBlock(
  block: ParsedCta861DataBlock | null | undefined,
): block is Cta861AudioBlock {
  return (
    block?.tag.value === DATA_BLOCK_TYPE.AUDIO.value && 'string' in block.tag
  );
}

export function isVideoBlock(
  block: ParsedCta861DataBlock | null | undefined,
): block is Cta861VideoBlock {
  return (
    block?.tag.value === DATA_BLOCK_TYPE.VIDEO.value && 'string' in block.tag
  );
}

export function isVendorBlock(
  block: ParsedCta861DataBlock | null | undefined,
): block is Cta861VendorBlock {
  return (
    block?.tag.value === DATA_BLOCK_TYPE.VENDOR_SPECIFIC.value &&
    'string' in block.tag
  );
}

export function isSpeakerBlock(
  block: ParsedCta861DataBlock | null | undefined,
): block is Cta861SpeakerBlock {
  return (
    block?.tag.value === DATA_BLOCK_TYPE.SPEAKER_ALLOCATION.value &&
    'string' in block.tag
  );
}

export function isExtendedTagBlock(
  block: ParsedCta861DataBlock | null | undefined,
): block is Cta861ExtendedTagBlock {
  return (
    block?.tag.value === DATA_BLOCK_TYPE.EXTENDED_TAG.value &&
    'string' in block.tag
  );
}

export function computeDiagonalMm(
  widthInMm: number,
  heightInMm: number,
): number;
export function computeDiagonalMm(
  widthInMm: number | null | undefined,
  heightInMm: number | null | undefined,
): number | undefined;
export function computeDiagonalMm(
  widthInMm: number | null | undefined,
  heightInMm: number | null | undefined,
): number | undefined {
  if (
    widthInMm == null ||
    heightInMm == null ||
    !Number.isFinite(widthInMm) ||
    !Number.isFinite(heightInMm)
  ) {
    return undefined;
  }

  const diagonalInMm = Math.hypot(widthInMm, heightInMm);

  return Math.round(diagonalInMm * 10) / 10;
}

export function computeDiagonalInches(
  widthInMm: number,
  heightInMm: number,
): number;
export function computeDiagonalInches(
  widthInMm: number | null | undefined,
  heightInMm: number | null | undefined,
): number | undefined;
export function computeDiagonalInches(
  widthInMm: number | null | undefined,
  heightInMm: number | null | undefined,
): number | undefined {
  if (
    widthInMm == null ||
    heightInMm == null ||
    !Number.isFinite(widthInMm) ||
    !Number.isFinite(heightInMm)
  ) {
    return undefined;
  }

  const MM_PER_INCH = 25.4;
  const diagonalInMm = Math.hypot(widthInMm, heightInMm);
  const diagonalInInches = diagonalInMm / MM_PER_INCH;

  return Math.round(diagonalInInches * 10) / 10;
}

export function addWarning(
  warnings: ParsedEdidWarning[],
  warning: ParsedEdidWarning,
): void {
  warnings.push(warning);
}

export function warn(
  warnings: ParsedEdidWarning[],
  code: ParsedEdidWarningCode,
  message: string,
  blockIndex?: number,
  offset?: number,
  detail?: unknown,
): void {
  addWarning(warnings, { code, message, blockIndex, offset, detail });
}

export function readU8WithCtx(
  ctx: ReadContext,
  absoluteOffset: number,
  blockIndex?: number,
  relativeOffset?: number,
): number | undefined {
  if (absoluteOffset < 0 || absoluteOffset >= ctx.bytes.length) {
    warn(
      ctx.warnings,
      'out_of_range_read',
      'Attempted to read beyond available EDID bytes.',
      blockIndex,
      relativeOffset ?? absoluteOffset,
      {
        absoluteOffset,
        length: ctx.bytes.length,
      },
    );
    return undefined;
  }
  return ctx.bytes[absoluteOffset];
}

export function createBlockReader(
  ctx: ReadContext,
  blockIndex: number,
  blockOffset: number,
): BlockReader {
  return {
    blockIndex,
    blockOffset,
    u8: (offset: number): number | undefined =>
      readU8WithCtx(ctx, blockOffset + offset, blockIndex, offset),
    u8OrZero: (offset: number): number =>
      readU8WithCtx(ctx, blockOffset + offset, blockIndex, offset) ?? 0,
    slice: (offset: number, endOffset: number): Uint8Array => {
      return ctx.bytes.slice(blockOffset + offset, blockOffset + endOffset);
    },
  };
}

export function intToAscii(intCode: number): string {
  const abc = '0ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  return abc[intCode] ?? '';
}

export function validateHeader(reader: BlockReader): boolean {
  const header = [
    reader.u8(0),
    reader.u8(1),
    reader.u8(2),
    reader.u8(3),
    reader.u8(4),
    reader.u8(5),
    reader.u8(6),
    reader.u8(7),
  ];
  if (header.some((value) => value === undefined)) {
    return false;
  }
  return (
    header[0] === 0x00 &&
    header[1] === 0xff &&
    header[2] === 0xff &&
    header[3] === 0xff &&
    header[4] === 0xff &&
    header[5] === 0xff &&
    header[6] === 0xff &&
    header[7] === 0x00
  );
}

export function getChecksum(reader: BlockReader): number {
  const CHECKSUM = 127;
  return reader.u8OrZero(CHECKSUM);
}

export function calcChecksum(
  bytes: Uint8Array,
  block: number,
): number | undefined {
  const startAddress = block * EDID_BLOCK_LENGTH;
  const endAddress = startAddress + EDID_BLOCK_LENGTH - 1;
  if (bytes.length < endAddress + 1) {
    return undefined;
  }
  let checksum = 0;
  for (let index = startAddress; index < endAddress; index++) {
    checksum += bytes[index] ?? 0;
  }
  return -checksum & 0xff;
}

export function validChecksum(
  ctx: ReadContext,
  block: number,
  blockIndexForWarning: number,
): boolean | undefined {
  const checksumOffset = (block + 1) * EDID_BLOCK_LENGTH - 1;
  const checksum = readU8WithCtx(
    ctx,
    checksumOffset,
    blockIndexForWarning,
    127,
  );
  if (checksum === undefined) {
    return undefined;
  }
  const calculatedChecksum = calcChecksum(ctx.bytes, block);
  if (calculatedChecksum === undefined) {
    return undefined;
  }
  return checksum === calculatedChecksum;
}

export function getPlausibleManufactureYear(
  year: number | undefined,
): number | undefined {
  return year !== undefined && year <= new Date().getFullYear() + 2
    ? year
    : undefined;
}

export interface ReadContext {
  bytes: Uint8Array;
  warnings: ParsedEdidWarning[];
}

export interface BlockReader {
  blockIndex: number;
  blockOffset: number;
  u8: (offset: number) => number | undefined;
  u8OrZero: (offset: number) => number;
  slice: (offset: number, endOffset: number) => Uint8Array;
}
