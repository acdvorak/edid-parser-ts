/**
 * Ported from
 * https://github.com/dgallegos/edidreader/blob/886c1a9f7/app/js/edid.js
 *
 * @license MIT
 * Copyright (c) 2012-2013 David Gallegos
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import type { Entries } from 'type-fest';

import type { EdidVendorId } from '#gen/vids/merged-vid-types';

import { aggregateDisplayIdData } from '#src/parser/displayid/aggregate-displayid-data';
import type * as DisplayId from '#src/parser/displayid/index';
import { nukeBytes } from '#src/util/bytes';
import { ascending } from '#src/util/sort';
import { isTruthy } from '#src/util/truthy';
import { getVendorInfo } from '#src/vendor/get-vendor-info';

import { parseCta861Extensions as parseCtaDataBlockCollection } from './cta-861-ext-parser-internal';
import type { Cta861VideoBlock } from './cta-861-ext-types';
import {
  DISPLAYID_PRIMARY_USE_CASE_LABELS as DISPLAYID_PRIMARY_USE_CASE_LABELS_FROM_DISPLAYID,
  DISPLAYID_PRODUCT_TYPE_LABELS as DISPLAYID_PRODUCT_TYPE_LABELS_FROM_DISPLAYID,
  parseDisplayIdDataBlocks as parseDisplayIdDataBlocksFromDisplayId,
} from './displayid-ext-parser-internal';
import type {
  DisplayIdExtensionData,
  DisplayIdInfo,
  DisplayIdPrimaryUseCaseCode,
  DisplayIdPrimaryUseCaseLabel,
  DisplayIdProductTypeCode,
  DisplayIdProductTypeLabel,
} from './displayid-ext-types';
import type {
  BasicDisplayParams,
  ChromaticityCoordinates,
  Dtd,
  NativeResolution,
  SpwgData,
  StandardDisplayMode,
} from './edid-base-types';
import type {
  ColorChannelBitDepth,
  ColorGamut,
  DisplayIdVersion,
  EdidVersion,
  HdmiVersion,
  ParsedEdidWarning,
  ParsedEdidWarningCode,
} from './edid-common-types';
import type {
  FeatureSupport,
  ParsedBaseEdidBlock,
  ParsedEdid,
  ParsedExtensionBlock,
  ProductInfo,
} from './edid-parsed-types';
import {
  computeDiagonalInches,
  computeDiagonalMm,
  EDID_BLOCK_LENGTH,
  EXTENDED_DATA_BLOCK_TYPE,
  IEEE_OUI_TYPE,
  isExtendedTagBlock,
  isVendorBlock,
  readU8WithCtx,
} from './edid-parser-utils-internal';

////////////////////////////////////////////////////////////////////////////////

// #region - Constants

const SYNC_TYPE_ENUM = {
  ANALOG_COMPOSITE: 0x00,
  BIPOLAR_ANALOG_COMPOSITE: 0x01,
  DIGITAL_COMPOSITE: 0x02,
  DIGITAL_SEPARATE: 0x03,
} as const;

const CANONICAL_GAMUTS: ReadonlyArray<{
  gamut: ColorGamut;
  redX: number;
  redY: number;
  greenX: number;
  greenY: number;
  blueX: number;
  blueY: number;
}> = [
  {
    gamut: 'srgb',
    redX: 0.64,
    redY: 0.33,
    greenX: 0.3,
    greenY: 0.6,
    blueX: 0.15,
    blueY: 0.06,
  },
  {
    gamut: 'display_p3',
    redX: 0.68,
    redY: 0.32,
    greenX: 0.265,
    greenY: 0.69,
    blueX: 0.15,
    blueY: 0.06,
  },
  {
    gamut: 'adobe_rgb',
    redX: 0.64,
    redY: 0.33,
    greenX: 0.21,
    greenY: 0.71,
    blueX: 0.15,
    blueY: 0.06,
  },
  {
    gamut: 'rec_2020',
    redX: 0.708,
    redY: 0.292,
    greenX: 0.17,
    greenY: 0.797,
    blueX: 0.131,
    blueY: 0.046,
  },
] as const;

// #endregion - Constants

////////////////////////////////////////////////////////////////////////////////

// #region - Utils

function addWarning(
  warnings: ParsedEdidWarning[],
  warning: ParsedEdidWarning,
): void {
  warnings.push(warning);
}

function warn(
  warnings: ParsedEdidWarning[],
  code: ParsedEdidWarningCode,
  message: string,
  blockIndex?: number,
  offset?: number,
  detail?: unknown,
): void {
  addWarning(warnings, { code, message, blockIndex, offset, detail });
}

function createBlockReader(
  ctx: ReadContext,
  blockIndex: number,
  blockOffset: number,
): BlockReader {
  return {
    blockIndex,
    blockOffset,
    u8: (offset: number): number | undefined => {
      return readU8WithCtx(ctx, blockOffset + offset, blockIndex, offset);
    },
    u8OrZero: (offset: number): number => {
      return readU8WithCtx(ctx, blockOffset + offset, blockIndex, offset) ?? 0;
    },
    slice: (offset: number, endOffset: number): Uint8Array => {
      return ctx.bytes.slice(blockOffset + offset, blockOffset + endOffset);
    },
  };
}

function intToAscii(intCode: number): string {
  const abc = '0ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  return abc[intCode] ?? '';
}

function validateHeader(reader: BlockReader): boolean {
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

// #endregion - Utils

////////////////////////////////////////////////////////////////////////////////

// #region - Checksums

function getChecksum(reader: BlockReader): number {
  const CHECKSUM = 127;
  return reader.u8OrZero(CHECKSUM);
}

function calcChecksum(bytes: Uint8Array, block: number): number | undefined {
  const startAddress = block * EDID_BLOCK_LENGTH;
  const endAddress = startAddress + EDID_BLOCK_LENGTH - 1;
  if (bytes.length < endAddress + 1) {
    return undefined;
  }
  let checksum = 0;
  for (let index = startAddress; index < endAddress; index++) {
    checksum += bytes[index] ?? 0;
  }
  return 256 - (checksum % 256);
}

function validChecksum(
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

// #endregion - Checksums

////////////////////////////////////////////////////////////////////////////////

// #region - Parsing

interface ReadContext {
  bytes: Uint8Array;
  warnings: ParsedEdidWarning[];
}

interface BlockReader {
  blockIndex: number;
  blockOffset: number;
  u8: (offset: number) => number | undefined;
  u8OrZero: (offset: number) => number;
  slice: (offset: number, endOffset: number) => Uint8Array;
}

interface ExtensionParseContext {
  lastVideoBlock?: Cta861VideoBlock;
}

interface ParsedMonitorDescriptors {
  monitorSerialNumber: string | null;
  modelName: string | null;
  unspecifiedStrings: string[];
  spwg: SpwgData | null;
}

function getEdidVersion(reader: BlockReader): number {
  const EDID_VERSION = 18;
  return reader.u8OrZero(EDID_VERSION);
}

function getEdidRevision(reader: BlockReader): number {
  const EDID_REVISION = 19;
  return reader.u8OrZero(EDID_REVISION);
}

/**
 * Parses the 3-letter vendor/manufacturer ID.
 *
 * EISA ID = Extended Industry Standard Architecture Identifier.
 *
 * @example
 * "LGS" // LG
 * "SAM" // Samsung
 * "SNY" // Sony
 */
function getVendorId(reader: BlockReader): EdidVendorId {
  const FIVE_BIT_LETTER_MASK = 0x1f;
  const EISA_ID_BYTE1 = 8;
  const EISA_ID_BYTE2 = 9;
  const EISA_LETTER1_OFF = 2;
  const EISA_LETTER2_OFF = 5;
  const LETTER2_TOP_BYTES = 3;
  const LETTER2_TOP_MASK = 0x03;
  const LETTER2_BOT_MASK = 0x07;

  const byte1 = reader.u8OrZero(EISA_ID_BYTE1);
  const byte2 = reader.u8OrZero(EISA_ID_BYTE2);

  const firstLetter = (byte1 >> EISA_LETTER1_OFF) & FIVE_BIT_LETTER_MASK;
  const secondLetterTop = byte1 & LETTER2_TOP_MASK;
  const secondLetterBottom = (byte2 >> EISA_LETTER2_OFF) & LETTER2_BOT_MASK;
  const secondLetter =
    (secondLetterTop << LETTER2_TOP_BYTES) | secondLetterBottom;
  const thirdLetter = byte2 & FIVE_BIT_LETTER_MASK;

  const vid: string =
    intToAscii(firstLetter) +
    intToAscii(secondLetter) +
    intToAscii(thirdLetter);

  return vid as EdidVendorId;
}

function getProductCode(reader: BlockReader): number {
  const PRODUCT_CODE1 = 10;
  const PRODUCT_CODE2 = 11;

  return (reader.u8OrZero(PRODUCT_CODE2) << 8) | reader.u8OrZero(PRODUCT_CODE1);
}

function getSerialNumberInt(reader: BlockReader): number {
  const SERIAL_NUMBER1 = 12;
  const SERIAL_NUMBER2 = 13;
  const SERIAL_NUMBER3 = 14;
  const SERIAL_NUMBER4 = 15;

  return (
    (reader.u8OrZero(SERIAL_NUMBER4) << 24) |
    (reader.u8OrZero(SERIAL_NUMBER3) << 16) |
    (reader.u8OrZero(SERIAL_NUMBER2) << 8) |
    reader.u8OrZero(SERIAL_NUMBER1)
  );
}

function getManufactureWeek(reader: BlockReader): number | undefined {
  const MANUFACTURE_WEEK = 16;
  const MODEL_YEAR_FLAG = 0xff;
  const week = reader.u8OrZero(MANUFACTURE_WEEK);
  return week === MODEL_YEAR_FLAG ? undefined : week;
}

function getManufactureYear(reader: BlockReader): number {
  const MANUFACTURE_YEAR = 17;
  return reader.u8OrZero(MANUFACTURE_YEAR) + 1990;
}

function getBasicDisplayParams(reader: BlockReader): BasicDisplayParams {
  const bdp: BasicDisplayParams = {};

  const VIDEO_IN_PARAMS_BITMAP = 20;
  const DIGITAL_INPUT = 0x80;
  const videoInParams = reader.u8OrZero(VIDEO_IN_PARAMS_BITMAP);
  if (videoInParams & DIGITAL_INPUT) {
    const VESA_DFP_COMPATIBLE = 0x01;
    bdp.isDigital = true;
    if (videoInParams & VESA_DFP_COMPATIBLE) {
      bdp.isVesaDfpCompatible = true;
    } else {
      bdp.isVesaDfpCompatible = false;
    }
  } else {
    bdp.isDigital = false;

    const WHITE_SYNC_LVLS_OFF = 5;
    const WHITE_SYNC_LVLS_MASK = 0x03;
    bdp.whiteSyncLevels =
      (videoInParams >> WHITE_SYNC_LVLS_OFF) & WHITE_SYNC_LVLS_MASK;

    const BLANK_TO_BLACK_OFF = 4;
    const BLANK_TO_BLACK_MASK = 0x01;
    bdp.isBlankToBlack =
      (videoInParams >> BLANK_TO_BLACK_OFF) & BLANK_TO_BLACK_MASK
        ? true
        : false;

    const SEPARATE_SYNC_OFF = 3;
    const SEPARATE_SYNC_MASK = 0x01;
    bdp.isSeparateSyncSupported =
      (videoInParams >> SEPARATE_SYNC_OFF) & SEPARATE_SYNC_MASK ? true : false;

    const COMPOSITE_SYNC_OFF = 2;
    const COMPOSITE_SYNC_MASK = 0x01;
    bdp.isCompositeSyncSupported =
      (videoInParams >> COMPOSITE_SYNC_OFF) & COMPOSITE_SYNC_MASK
        ? true
        : false;

    const SYNC_ON_GREEN_OFF = 1;
    const SYNC_ON_GREEN_MASK = 0x01;
    bdp.isSyncOnGreen =
      (videoInParams >> SYNC_ON_GREEN_OFF) & SYNC_ON_GREEN_MASK ? true : false;

    const VSYNC_SERRATED_MASK = 0x01;
    bdp.isVsyncSerrated = videoInParams & VSYNC_SERRATED_MASK ? true : false;
  }

  const MAX_HOR_IMG_SIZE = 21;
  bdp.physicalWidthInMm = reader.u8OrZero(MAX_HOR_IMG_SIZE) * 10;

  const MAX_VERT_IMG_SIZE = 22;
  bdp.physicalHeightInMm = reader.u8OrZero(MAX_VERT_IMG_SIZE) * 10;

  bdp.diagonalInches = computeDiagonalInches(
    bdp.physicalWidthInMm,
    bdp.physicalHeightInMm,
  );

  const DISPLAY_GAMMA = 23;
  bdp.displayGamma = reader.u8OrZero(DISPLAY_GAMMA) * (2.54 / 255) + 1;

  const SUPPORTED_FEATURES_BITMAP = 24;
  const supportedFeatures = reader.u8OrZero(SUPPORTED_FEATURES_BITMAP);
  const DPMS_STANDBY = 0x80;
  bdp.supportsDpmsStandby = supportedFeatures & DPMS_STANDBY ? true : false;
  const DPMS_SUSPEND = 0x40;
  bdp.supportsDpmsSuspend = supportedFeatures & DPMS_SUSPEND ? true : false;
  const DPMS_ACTIVE_OFF = 0x20;
  bdp.supportsDpmsActiveOff =
    supportedFeatures & DPMS_ACTIVE_OFF ? true : false;
  const DISPLAY_TYPE_OFF = 3;
  const DISPLAY_TYPE_MASK = 0x03;
  bdp.displayTypeCode =
    (supportedFeatures >> DISPLAY_TYPE_OFF) & DISPLAY_TYPE_MASK;

  const STANDARD_SRGB = 0x04;
  bdp.isStandardSRgb = supportedFeatures & STANDARD_SRGB ? true : false;
  const PREFERRED_TIMING = 0x02;
  bdp.isPreferredTiming = supportedFeatures & PREFERRED_TIMING ? true : false;
  const GTF_SUPPORTED = 0x01;
  bdp.isGtfSupported = supportedFeatures & GTF_SUPPORTED ? true : false;

  return bdp;
}

function getChromaticityCoordinates(
  reader: BlockReader,
): ChromaticityCoordinates | undefined {
  const chromaticity: ChromaticityCoordinates = {};
  const TWO_BIT_MASK = 0x03;
  const TWO_BIT_OFF = 2;
  const FOUR_BIT_OFF = 4;
  const SIX_BIT_OFF = 6;

  const RED_GREEN_LSB = 25;
  const RED_X_MSB = 27;
  const redGreenLsb = reader.u8OrZero(RED_GREEN_LSB);
  chromaticity.redX =
    (reader.u8OrZero(RED_X_MSB) << TWO_BIT_OFF) |
    ((redGreenLsb >> SIX_BIT_OFF) & TWO_BIT_MASK);
  chromaticity.redXCoords = chromaticity.redX / 1024;

  const RED_Y_MSB = 28;
  chromaticity.redY =
    (reader.u8OrZero(RED_Y_MSB) << TWO_BIT_OFF) |
    ((redGreenLsb >> FOUR_BIT_OFF) & TWO_BIT_MASK);
  chromaticity.redYCoords = chromaticity.redY / 1024;

  const GREEN_X_MSB = 29;
  chromaticity.greenX =
    (reader.u8OrZero(GREEN_X_MSB) << TWO_BIT_OFF) |
    ((redGreenLsb >> TWO_BIT_OFF) & TWO_BIT_MASK);
  chromaticity.greenXCoords = chromaticity.greenX / 1024;

  const GREEN_Y_MSB = 30;
  chromaticity.greenY =
    (reader.u8OrZero(GREEN_Y_MSB) << TWO_BIT_OFF) |
    (redGreenLsb & TWO_BIT_MASK);
  chromaticity.greenYCoords = chromaticity.greenY / 1024;

  const BLUE_WHITE_LSB = 26;
  const BLUE_X_MSB = 31;
  const blueWhiteLsb = reader.u8OrZero(BLUE_WHITE_LSB);
  chromaticity.blueX =
    (reader.u8OrZero(BLUE_X_MSB) << TWO_BIT_OFF) |
    ((blueWhiteLsb >> SIX_BIT_OFF) & TWO_BIT_MASK);
  chromaticity.blueXCoords = chromaticity.blueX / 1024;

  const BLUE_Y_MSB = 32;
  chromaticity.blueY =
    (reader.u8OrZero(BLUE_Y_MSB) << TWO_BIT_OFF) |
    ((blueWhiteLsb >> FOUR_BIT_OFF) & TWO_BIT_MASK);
  chromaticity.blueYCoords = chromaticity.blueY / 1024;

  const WHITE_X_MSB = 33;
  chromaticity.whiteX =
    (reader.u8OrZero(WHITE_X_MSB) << TWO_BIT_OFF) |
    ((blueWhiteLsb >> TWO_BIT_OFF) & TWO_BIT_MASK);
  chromaticity.whiteXCoords = chromaticity.whiteX / 1024;

  const WHITE_Y_MSB = 34;
  chromaticity.whiteY =
    (reader.u8OrZero(WHITE_Y_MSB) << TWO_BIT_OFF) |
    (blueWhiteLsb & TWO_BIT_MASK);
  chromaticity.whiteYCoords = chromaticity.whiteY / 1024;

  if (Object.values(chromaticity).every((value) => value === 0)) {
    return undefined;
  }

  return chromaticity;
}

function getTimingBitmap(reader: BlockReader): number {
  const TIMING_BITMAP1 = 35;
  const TIMING_BITMAP2 = 36;
  const TIMING_BITMAP3 = 37;

  return (
    (reader.u8OrZero(TIMING_BITMAP1) << 16) |
    (reader.u8OrZero(TIMING_BITMAP2) << 8) |
    reader.u8OrZero(TIMING_BITMAP3)
  );
}

function getStandardDisplayModes(reader: BlockReader): StandardDisplayMode[] {
  const STD_DISPLAY_MODES_START = 38;
  const STD_DISPLAY_MODES_END = 53;

  const stdDispModesArray: StandardDisplayMode[] = [];
  let arrayCounter = 0;
  let index = STD_DISPLAY_MODES_START;
  while (index < STD_DISPLAY_MODES_END) {
    const byte1 = reader.u8(index);
    const byte2 = reader.u8(index + 1);
    if (byte1 === undefined || byte2 === undefined) {
      break;
    }
    if (byte1 !== 0x01 && byte2 !== 0x01) {
      const standardDisplayModes: StandardDisplayMode = {};
      standardDisplayModes.xResolutionPx = (byte1 + 31) * 8;

      const XY_PIXEL_RATIO_OFF = 6;
      const XY_PIXEL_RATIO_MASK = 0x03;
      standardDisplayModes.xyPixelRatio =
        (byte2 >> XY_PIXEL_RATIO_OFF) & XY_PIXEL_RATIO_MASK;

      const VERTICAL_FREQUENCY_MASK = 0x3f;
      standardDisplayModes.vertFreqHz = (byte2 & VERTICAL_FREQUENCY_MASK) + 60;

      stdDispModesArray[arrayCounter] = standardDisplayModes;
      arrayCounter++;
    }
    index += 2;
  }
  return stdDispModesArray;
}

function parseMonitorDescriptorText(
  reader: BlockReader,
  descriptorOffset: number,
): Uint8Array {
  const TEXT_OFFSET = 5;
  const TEXT_LENGTH = 13;
  const LINE_FEED = 0x0a;
  const NUL = 0x00;
  const SPACE = 0x20;
  const chars: number[] = [];

  for (let index = 0; index < TEXT_LENGTH; index++) {
    const byte = reader.u8OrZero(descriptorOffset + TEXT_OFFSET + index);
    if (byte === LINE_FEED || byte === NUL) {
      break;
    }
    chars.push(byte);
  }

  while (chars.length > 0 && chars[chars.length - 1] === SPACE) {
    chars.pop();
  }

  return new Uint8Array(chars);
}

function sanitizeMonitorDescriptorText(bytes: Uint8Array): string[] {
  const ASCII_PRINTABLE_LOW = 0x20;
  const ASCII_PRINTABLE_HIGH = 0x7e;
  const SPACE = 0x20;
  const LOWERCASE_X = 0x78;
  const MULTIPLICATION_SIGN = 0xd7;

  const parts: string[] = [];
  const chars: number[] = [];

  const pushPart = (): void => {
    while (chars.length > 0 && chars[chars.length - 1] === SPACE) {
      chars.pop();
    }
    if (chars.length === 0) {
      return;
    }

    let text = '';
    for (const charCode of chars) {
      text += String.fromCharCode(charCode);
    }
    parts.push(text);
    chars.length = 0;
  };

  for (const byte of bytes) {
    if (byte === MULTIPLICATION_SIGN) {
      chars.push(LOWERCASE_X);
      continue;
    }

    if (byte < ASCII_PRINTABLE_LOW || byte > ASCII_PRINTABLE_HIGH) {
      pushPart();
      continue;
    }

    if (
      byte === SPACE &&
      (chars.length === 0 || chars[chars.length - 1] === SPACE)
    ) {
      continue;
    }

    chars.push(byte);
  }

  pushPart();

  return parts
    .map((part) => {
      return (
        part
          // Remove Less Than sign and everything before it.
          //
          // "0<56HGA-EA3" -> "56HGA-EA3"
          //
          // From "submodules/linuxhw-edid/Digital/Lenovo/LEN9051/089ADA54309F"
          .replace(/^.*</, '')
          // Remove caret and everything after it.
          //
          // "AUO^" -> "AUO"
          //
          // From "submodules/linuxhw-edid/Digital/AU Optronics/AUO4100/2EDA34E7BB6A"
          .replace(/\^.*$/, '')
          // Remove trailing asterisk.
          //
          // "KDC*" -> "KDC"
          // "M101NWT2 R3 *" -> "M101NWT2 R3 "
          //
          // From "submodules/linuxhw-edid/Digital/Others/KDC0000/09A0832808EF"
          // From "submodules/linuxhw-edid/Digital/InfoVision/IVO03F4/EC8C7DE91CE7"
          .replace(/\*+$/, '')
          // Replace asterisk with 'x' in screen resolution string.
          //
          // "1920*1080" -> "1920x1080"
          //
          // From "submodules/linuxhw-edid/Digital/Others/CS_5211/4B3F529491E8"
          .replace(/\b(\d+)\*(\d+)\b/g, '$1x$2')
          // Trim
          .trim()
      );
    })
    .filter((part: string): boolean => {
      const isAtLeast3Chars = part.length >= 3;
      const startsWithAlphaNum = /^[a-zA-Z0-9]/.test(part);

      // All of these must be true.
      const meetsAllPositiveCriteria = [
        isAtLeast3Chars,
        startsWithAlphaNum,
      ].every(Boolean);

      // I have not seen any valid strings that contain pipes, backslashes, or
      // backticks.
      const containsWeirdChars = /[|\\`]/.test(part);

      // All of these must be false.
      const meetsAllNegativeCriteria = ![containsWeirdChars].some(Boolean);

      return meetsAllPositiveCriteria && meetsAllNegativeCriteria;
    })
    .filter(isTruthy);
}

function parseMonitorDescriptorPayload(
  reader: BlockReader,
  descriptorOffset: number,
): Uint8Array {
  const TEXT_OFFSET = 5;
  const TEXT_LENGTH = 13;
  const payload = new Uint8Array(TEXT_LENGTH);

  for (let index = 0; index < TEXT_LENGTH; index++) {
    payload[index] = reader.u8OrZero(descriptorOffset + TEXT_OFFSET + index);
  }

  return payload;
}

function decodeSpwgPartNumber(
  bytes: Uint8Array,
  startInclusive: number,
  endExclusive: number,
): string {
  const LINE_FEED = 0x0a;
  const NUL = 0x00;
  const SPACE = 0x20;

  let end = endExclusive;
  while (end > startInclusive) {
    const byte = bytes[end - 1] ?? NUL;
    if (byte === SPACE || byte === NUL || byte === LINE_FEED) {
      end -= 1;
      continue;
    }
    break;
  }

  let text = '';
  for (let index = startInclusive; index < end; index++) {
    const byte = bytes[index] ?? NUL;
    if (byte === LINE_FEED || byte === NUL) {
      break;
    }
    if (byte >= 0x20 && byte <= 0x7e) {
      text += String.fromCharCode(byte);
    }
  }

  return text;
}

function isSpwgDescriptor4Payload(payload: Uint8Array): boolean {
  const LINE_FEED = 0x0a;
  const LVDS_CHANNELS_OFFSET = 8;
  const PANEL_SELF_TEST_OFFSET = 9;
  const TERMINATOR_OFFSET = 10;

  const lvdsChannels = payload[LVDS_CHANNELS_OFFSET] ?? 0;
  if (lvdsChannels !== 1 && lvdsChannels !== 2) {
    return false;
  }

  const panelSelfTestFlags = payload[PANEL_SELF_TEST_OFFSET] ?? 0;
  if ((panelSelfTestFlags & 0xfe) !== 0) {
    return false;
  }

  if ((payload[TERMINATOR_OFFSET] ?? 0) !== LINE_FEED) {
    return false;
  }

  let hasNonPrintableSmbusByte = false;
  for (let index = 0; index < 8; index++) {
    const byte = payload[index] ?? 0;
    if (byte < 0x20 || byte > 0x7e) {
      hasNonPrintableSmbusByte = true;
      break;
    }
  }

  return hasNonPrintableSmbusByte;
}

function tryParseSpwgDescriptorPair(
  reader: BlockReader,
  descriptorOffset: number,
  endOffset: number,
): SpwgData | undefined {
  const UNSPECIFIED_TEXT = 0xfe;
  const nextDescriptorOffset = descriptorOffset + DTD_LENGTH;
  if (nextDescriptorOffset >= endOffset) {
    return undefined;
  }

  const nextByte0 = reader.u8(nextDescriptorOffset);
  const nextByte1 = reader.u8(nextDescriptorOffset + 1);
  const nextByte2 = reader.u8(nextDescriptorOffset + 2);
  const nextDescriptorTag = reader.u8(nextDescriptorOffset + 3);
  const nextByte4 = reader.u8(nextDescriptorOffset + 4);
  if (
    nextByte0 !== 0x00 ||
    nextByte1 !== 0x00 ||
    nextByte2 !== 0x00 ||
    nextDescriptorTag !== UNSPECIFIED_TEXT ||
    nextByte4 !== 0x00
  ) {
    return undefined;
  }

  const descriptor3Payload = parseMonitorDescriptorPayload(
    reader,
    descriptorOffset,
  );
  const descriptor4Payload = parseMonitorDescriptorPayload(
    reader,
    nextDescriptorOffset,
  );
  if (!isSpwgDescriptor4Payload(descriptor4Payload)) {
    return undefined;
  }

  const pcMakerPartNumber = decodeSpwgPartNumber(descriptor3Payload, 0, 5);
  const manufacturerPartNumber = decodeSpwgPartNumber(
    descriptor3Payload,
    6,
    13,
  );
  if (pcMakerPartNumber.length === 0 || manufacturerPartNumber.length === 0) {
    return undefined;
  }

  const moduleRevision = reader.u8(descriptorOffset - 1);
  if (moduleRevision === undefined) {
    return undefined;
  }

  const smbusValues: number[] = [];
  for (let index = 0; index < 8; index++) {
    smbusValues.push(descriptor4Payload[index] ?? 0);
  }

  return {
    moduleRevision,
    descriptor3: {
      pcMakerPartNumber,
      lcdSupplierEedidRevision: descriptor3Payload[5] ?? 0,
      manufacturerPartNumber,
    },
    descriptor4: {
      smbusValues,
      lvdsChannels: descriptor4Payload[8] ?? 0,
      isPanelSelfTestPresent: ((descriptor4Payload[9] ?? 0) & 0x01) === 0x01,
    },
  };
}

function getMonitorDescriptors(
  reader: BlockReader,
  startOffset: number,
  endOffset: number,
): ParsedMonitorDescriptors {
  const monitorDescriptors: ParsedMonitorDescriptors = {
    monitorSerialNumber: null,
    modelName: null,
    unspecifiedStrings: [],
    spwg: null,
  };

  const SERIAL_NUMBER = 0xff;
  const UNSPECIFIED_TEXT = 0xfe;
  const MONITOR_NAME = 0xfc;

  for (let descriptorOffset = startOffset; descriptorOffset < endOffset; ) {
    const byte0 = reader.u8(descriptorOffset);
    const byte1 = reader.u8(descriptorOffset + 1);
    const byte2 = reader.u8(descriptorOffset + 2);
    const descriptorTag = reader.u8(descriptorOffset + 3);
    const byte4 = reader.u8(descriptorOffset + 4);
    if (
      byte0 === undefined ||
      byte1 === undefined ||
      byte2 === undefined ||
      descriptorTag === undefined ||
      byte4 === undefined
    ) {
      break;
    }

    const isMonitorDescriptor =
      byte0 === 0x00 && byte1 === 0x00 && byte2 === 0x00 && byte4 === 0x00;
    if (
      isMonitorDescriptor &&
      (descriptorTag === SERIAL_NUMBER ||
        descriptorTag === UNSPECIFIED_TEXT ||
        descriptorTag === MONITOR_NAME)
    ) {
      if (
        descriptorTag === UNSPECIFIED_TEXT &&
        monitorDescriptors.spwg === null
      ) {
        const spwg = tryParseSpwgDescriptorPair(
          reader,
          descriptorOffset,
          endOffset,
        );
        if (spwg) {
          monitorDescriptors.spwg = spwg;
          descriptorOffset += DTD_LENGTH * 2;
          continue;
        }
      }

      const bytes = parseMonitorDescriptorText(reader, descriptorOffset);
      const textParts = sanitizeMonitorDescriptorText(bytes);
      if (textParts.length > 0) {
        if (descriptorTag === SERIAL_NUMBER) {
          monitorDescriptors.monitorSerialNumber = textParts.join(' ');
        } else if (descriptorTag === UNSPECIFIED_TEXT) {
          monitorDescriptors.unspecifiedStrings.push(...textParts);
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        } else if (descriptorTag === MONITOR_NAME) {
          monitorDescriptors.modelName = textParts.join(' ');
        }
      }
    }

    descriptorOffset += DTD_LENGTH;
  }

  return monitorDescriptors;
}

function parseDtd(reader: BlockReader, dtdOffset: number): Dtd | undefined {
  const pixelClockLo = reader.u8(dtdOffset);
  const pixelClockHi = reader.u8(dtdOffset + 1);
  if (pixelClockLo === undefined || pixelClockHi === undefined) {
    return undefined;
  }

  const dtd: Dtd = {};
  dtd.pixelClockMhz = ((pixelClockHi << 8) | pixelClockLo) / 100;

  const HOR_ACTIVE_OFF = 4;
  const HOR_ACTIVE_PIX_MASK = 0x0f;
  dtd.horizontalActivePixels =
    (((reader.u8OrZero(dtdOffset + 4) >> HOR_ACTIVE_OFF) &
      HOR_ACTIVE_PIX_MASK) <<
      8) |
    reader.u8OrZero(dtdOffset + 2);

  const HOR_BLANK_MASK = 0x0f;
  dtd.horizontalBlankLineCount =
    ((reader.u8OrZero(dtdOffset + 4) & HOR_BLANK_MASK) << 8) |
    reader.u8OrZero(dtdOffset + 3);

  const VERT_ACTIVE_OFF = 4;
  const VERT_ACTIVE_MASK = 0x0f;
  dtd.verticalActivePixels =
    (((reader.u8OrZero(dtdOffset + 7) >> VERT_ACTIVE_OFF) & VERT_ACTIVE_MASK) <<
      8) |
    reader.u8OrZero(dtdOffset + 5);

  const VERT_BLANK_MASK = 0x0f;
  dtd.verticalBlankLineCount =
    ((reader.u8OrZero(dtdOffset + 7) & VERT_BLANK_MASK) << 8) |
    reader.u8OrZero(dtdOffset + 6);

  const HOR_SYNC_OFF_OFF = 6;
  const HOR_SYNC_OFF_MASK = 0x03;
  dtd.horizontalSyncOffsetPixels =
    (((reader.u8OrZero(dtdOffset + 11) >> HOR_SYNC_OFF_OFF) &
      HOR_SYNC_OFF_MASK) <<
      8) |
    reader.u8OrZero(dtdOffset + 8);

  const HOR_SYNC_PULSE_OFF = 4;
  const HOR_SYNC_PULSE_MASK = 0x03;
  dtd.horizontalSyncPulsePixels =
    (((reader.u8OrZero(dtdOffset + 11) >> HOR_SYNC_PULSE_OFF) &
      HOR_SYNC_PULSE_MASK) <<
      8) |
    reader.u8OrZero(dtdOffset + 9);

  const VERT_SYNC_OFF_TOP_OFF = 2;
  const VERT_SYNC_OFF_TOP_MASK = 0x03;
  const VERT_SYNC_OFF_BOT_OFF = 4;
  const VERT_SYNC_OFF_BOT_MASK = 0x0f;
  dtd.verticalSyncOffset =
    (((reader.u8OrZero(dtdOffset + 11) >> VERT_SYNC_OFF_TOP_OFF) &
      VERT_SYNC_OFF_TOP_MASK) <<
      4) |
    ((reader.u8OrZero(dtdOffset + 10) >> VERT_SYNC_OFF_BOT_OFF) &
      VERT_SYNC_OFF_BOT_MASK);

  const VERT_SYNC_PULSE_TOP_MASK = 0x03;
  const VERT_SYNC_PULSE_BOT_MASK = 0x0f;
  dtd.verticalSyncPulseLineCount =
    ((reader.u8OrZero(dtdOffset + 11) & VERT_SYNC_PULSE_TOP_MASK) << 4) |
    (reader.u8OrZero(dtdOffset + 10) & VERT_SYNC_PULSE_BOT_MASK);

  const HOR_DISPLAY_TOP_OFF = 4;
  const HOR_DISPLAY_TOP_MASK = 0x0f;
  dtd.horizontalDisplaySizeInMm =
    (((reader.u8OrZero(dtdOffset + 14) >> HOR_DISPLAY_TOP_OFF) &
      HOR_DISPLAY_TOP_MASK) <<
      8) |
    reader.u8OrZero(dtdOffset + 12);

  const VERT_DISPLAY_TOP_MASK = 0x0f;
  dtd.verticalDisplaySizeInMm =
    ((reader.u8OrZero(dtdOffset + 14) & VERT_DISPLAY_TOP_MASK) << 8) |
    reader.u8OrZero(dtdOffset + 13);

  dtd.diagonalDisplaySizeInMm = computeDiagonalMm(
    dtd.horizontalDisplaySizeInMm,
    dtd.verticalDisplaySizeInMm,
  );

  dtd.horizontalBorderPixels = reader.u8OrZero(dtdOffset + 15);
  dtd.verticalBorderLines = reader.u8OrZero(dtdOffset + 16);

  const INTERLACED_MASK = 0x80;
  dtd.isInterlaced =
    reader.u8OrZero(dtdOffset + 17) & INTERLACED_MASK ? true : false;

  const STEREO_MODE_OFFSET = 5;
  const STEREO_MODE_MASK = 0x03;
  dtd.stereoModeCode =
    (reader.u8OrZero(dtdOffset + 17) >> STEREO_MODE_OFFSET) & STEREO_MODE_MASK;

  const SYNC_TYPE_OFFSET = 3;
  const SYNC_TYPE_MASK = 0x03;
  dtd.syncTypeCode =
    (reader.u8OrZero(dtdOffset + 17) >> SYNC_TYPE_OFFSET) & SYNC_TYPE_MASK;

  if (dtd.syncTypeCode === SYNC_TYPE_ENUM.DIGITAL_SEPARATE) {
    const VSYNC_POLARITY_MASK = 0x04;
    dtd.vSyncPolarity =
      reader.u8OrZero(dtdOffset + 17) & VSYNC_POLARITY_MASK ? true : false;
  } else {
    const VSYNC_SERRATED_MASK = 0x04;
    dtd.vSyncSerrated =
      reader.u8OrZero(dtdOffset + 17) & VSYNC_SERRATED_MASK ? true : false;
  }

  if (
    dtd.syncTypeCode === SYNC_TYPE_ENUM.ANALOG_COMPOSITE ||
    dtd.syncTypeCode === SYNC_TYPE_ENUM.BIPOLAR_ANALOG_COMPOSITE
  ) {
    const SYNC_ALL_RGB_MASK = 0x02;
    dtd.syncAllRGBLines =
      reader.u8OrZero(dtdOffset + 17) & SYNC_ALL_RGB_MASK ? true : false;
  } else {
    const HSYNC_POLARY_MASK = 0x02;
    dtd.hSyncPolarity =
      reader.u8OrZero(dtdOffset + 17) & HSYNC_POLARY_MASK ? true : false;
  }

  const TWO_WAY_STEREO_MASK = 0x01;
  dtd.twoWayStereo =
    reader.u8OrZero(dtdOffset + 17) & TWO_WAY_STEREO_MASK ? true : false;

  return dtd;
}

const DTD_LENGTH = 18;

function getDtds(
  reader: BlockReader,
  startOffset: number,
  endOffset: number,
): Dtd[] {
  const dtdArray: Dtd[] = [];
  let dtdIndex = startOffset;

  while (dtdIndex < endOffset) {
    const lo = reader.u8(dtdIndex);
    const hi = reader.u8(dtdIndex + 1);
    if (lo === undefined || hi === undefined) {
      break;
    }
    if (lo === 0 && hi === 0) {
      break;
    }
    const dtd = parseDtd(reader, dtdIndex);
    if (dtd) {
      dtdArray.push(dtd);
    }
    dtdIndex += DTD_LENGTH;
  }
  return dtdArray;
}

function getNumberExtensions(reader: BlockReader): number {
  const NUMBER_OF_EXTENSIONS = 126;
  return reader.u8OrZero(NUMBER_OF_EXTENSIONS);
}

function getNativeResolution(
  dtds: Dtd[] | undefined,
  basicDisplayParams: BasicDisplayParams | undefined,
): NativeResolution | undefined {
  const preferredDtd =
    basicDisplayParams?.isPreferredTiming === true ? dtds?.[0] : undefined;

  if (!preferredDtd) {
    return undefined;
  }

  if (
    !preferredDtd.horizontalActivePixels ||
    !preferredDtd.verticalActivePixels ||
    !preferredDtd.horizontalDisplaySizeInMm ||
    !preferredDtd.verticalDisplaySizeInMm ||
    !preferredDtd.pixelClockMhz
  ) {
    return undefined;
  }

  const horizontalTotal =
    preferredDtd.horizontalActivePixels +
    (preferredDtd.horizontalBlankLineCount ?? 0);
  const verticalTotal =
    preferredDtd.verticalActivePixels +
    (preferredDtd.verticalBlankLineCount ?? 0);

  if (horizontalTotal === 0 || verticalTotal === 0) {
    return undefined;
  }

  return {
    activeHorizontalPixels: preferredDtd.horizontalActivePixels,
    activeVerticalLines: preferredDtd.verticalActivePixels,
    physicalWidthInMm: preferredDtd.horizontalDisplaySizeInMm,
    physicalHeightInMm: preferredDtd.verticalDisplaySizeInMm,
    diagonalInches: computeDiagonalInches(
      preferredDtd.horizontalDisplaySizeInMm,
      preferredDtd.verticalDisplaySizeInMm,
    ),
    isInterlaced: preferredDtd.isInterlaced ? true : false,
    refreshRateHz: Math.round(
      (preferredDtd.pixelClockMhz * 1_000_000) /
        (horizontalTotal * verticalTotal),
    ),
  };
}

interface ParsedBaseBlockResult {
  baseBlock: ParsedBaseEdidBlock;
  vendorInfo: ReturnType<typeof getVendorInfo>;
  productInfo: ProductInfo;
  basicDisplayParams?: BasicDisplayParams;
  nativeResolution?: NativeResolution;
}

function parseBaseBlock(
  reader: BlockReader,
  ctx: ReadContext,
): ParsedBaseBlockResult {
  const vid = getVendorId(reader);
  const monitorDescriptors = getMonitorDescriptors(reader, 54, 126);
  const vendorInfo = getVendorInfo(vid);
  const productInfo: ProductInfo = {
    productCode: getProductCode(reader),
    modelName: monitorDescriptors.modelName || undefined,
    serialNumberInt: getSerialNumberInt(reader),
    serialNumberStr: monitorDescriptors.monitorSerialNumber || undefined,
    unspecifiedStrings:
      monitorDescriptors.unspecifiedStrings.length > 0
        ? monitorDescriptors.unspecifiedStrings
        : undefined,
    manufactureWeek: getManufactureWeek(reader),
    manufactureYear: getManufactureYear(reader),
  };
  const basicDisplayParams = getBasicDisplayParams(reader);

  const baseBlock: ParsedBaseEdidBlock = {
    vendorId: vid,
    bytes: ctx.bytes.slice(0, EDID_BLOCK_LENGTH),
  };

  if (monitorDescriptors.spwg) {
    baseBlock.spwg = monitorDescriptors.spwg;
  }

  baseBlock.isHeaderValid = validateHeader(reader);
  baseBlock.headerValidity = baseBlock.isHeaderValid ? 'OK' : 'ERROR';

  baseBlock.edidVersion = getEdidVersion(reader);
  baseBlock.edidRevision = getEdidRevision(reader);
  baseBlock.edidVersionString = `${baseBlock.edidVersion}.${baseBlock.edidRevision}`;

  if (
    baseBlock.edidVersion === 1 &&
    ![0, 1, 2, 3, 4].includes(baseBlock.edidRevision)
  ) {
    warn(
      ctx.warnings,
      'unknown_edid_minor_version',
      `Unknown EDID minor version ${baseBlock.edidRevision}, assuming 1.4 conformance.`,
      reader.blockIndex,
      19,
      {
        majorVersion: baseBlock.edidVersion,
        minorRevision: baseBlock.edidRevision,
        assumedConformance: 1.4,
      },
    );
  }

  baseBlock.chromaticity = getChromaticityCoordinates(reader);
  baseBlock.timingBitmap = getTimingBitmap(reader);
  baseBlock.standardDisplayModes = getStandardDisplayModes(reader);

  baseBlock.dtds = getDtds(reader, 54, 126);
  const nativeResolution = getNativeResolution(
    baseBlock.dtds,
    basicDisplayParams,
  );

  baseBlock.numberOfExtensions = getNumberExtensions(reader);
  baseBlock.checksum = getChecksum(reader);
  baseBlock.isChecksumValid = validChecksum(ctx, 0, 0);

  return {
    baseBlock,
    vendorInfo,
    productInfo,
    basicDisplayParams,
    nativeResolution,
  };
}

function parseCta861Extension(
  reader: BlockReader,
  ctx: ReadContext,
  extIndex: number,
  context: ExtensionParseContext,
): ParsedExtensionBlock {
  const extTag = reader.u8OrZero(0);
  const revision = reader.u8OrZero(1);
  const dtdStart = reader.u8OrZero(2);
  const numDtds = reader.u8OrZero(3) & 0x0f;
  const underscan = reader.u8OrZero(3) & 0x80 ? true : false;
  const basicAudio = reader.u8OrZero(3) & 0x40 ? true : false;
  const ycbcr444 = reader.u8OrZero(3) & 0x20 ? true : false;
  const ycbcr422 = reader.u8OrZero(3) & 0x10 ? true : false;

  const extBlock: ParsedExtensionBlock = {
    blockNumber: extIndex + 1,
    tag: extTag,
    revision,
    dtdStart,
    numDtds,
    supportsUnderscan: underscan,
    supportsBasicAudio: basicAudio,
    supportsYCbCr444: ycbcr444,
    supportsYCbCr422: ycbcr422,
    dtds: [],
    checksum: 0,
    bytes: ctx.bytes.slice(
      reader.blockOffset,
      reader.blockOffset + EDID_BLOCK_LENGTH,
    ),
    extensionType: 'cta-861',
  };

  if (dtdStart !== 4) {
    extBlock.dataBlockCollection = parseCtaDataBlockCollection(
      reader,
      extBlock,
      context,
      ctx.warnings,
    );
  }

  extBlock.dtds = getDtds(reader, dtdStart, 126);

  const extChecksum = reader.u8(127);
  extBlock.checksum = extChecksum ?? 0;
  extBlock.isChecksumValid = validChecksum(ctx, extIndex + 1, extIndex + 1);

  return extBlock;
}

function parseDisplayIdExtension(
  reader: BlockReader,
  ctx: ReadContext,
  extIndex: number,
): ParsedExtensionBlock {
  const extTag = reader.u8OrZero(0);
  const revision = reader.u8OrZero(1);
  const payloadLength = reader.u8OrZero(2);
  const dtdStart = Math.min(127, 5 + payloadLength);

  const extBlock: ParsedExtensionBlock = {
    blockNumber: extIndex + 1,
    tag: extTag,
    revision,
    dtdStart,
    numDtds: 0,
    supportsUnderscan: false,
    supportsBasicAudio: false,
    supportsYCbCr444: false,
    supportsYCbCr422: false,
    dtds: [],
    checksum: 0,
    bytes: ctx.bytes.slice(
      reader.blockOffset,
      reader.blockOffset + EDID_BLOCK_LENGTH,
    ),
    extensionType: 'displayid',
  };

  const version = parseDisplayIdVersionFromRevision(revision);
  const headerByte3 = reader.u8OrZero(3);
  const extensionCount = reader.u8OrZero(4);
  const did: DisplayIdExtensionData = {
    payloadLength,
    headerByte3,
    extensionCount,
    dataBlocks: [],
  };

  if (version !== undefined && version >= 2) {
    const code = headerByte3 as DisplayIdPrimaryUseCaseCode;
    did.primaryUseCaseCode = code;
    did.primaryUseCaseLabel =
      DISPLAYID_PRIMARY_USE_CASE_LABELS_FROM_DISPLAYID[code];
  } else {
    const code = headerByte3 as DisplayIdProductTypeCode;
    did.displayProductTypeCode = code;
    did.displayProductTypeLabel =
      DISPLAYID_PRODUCT_TYPE_LABELS_FROM_DISPLAYID[code];
  }

  const parsedData = parseDisplayIdDataBlocksFromDisplayId(
    reader,
    payloadLength,
    ctx.warnings,
  );
  did.dataBlocks = parsedData.dataBlocks;
  extBlock.displayId = did;
  extBlock.dtds = parsedData.timingDescriptors;
  extBlock.numDtds = parsedData.timingDescriptors.length;
  if (parsedData.ctaDataBlocks.length > 0) {
    extBlock.dataBlockCollection = parsedData.ctaDataBlocks;
  }

  const extChecksum = reader.u8(127);
  extBlock.checksum = extChecksum ?? 0;
  extBlock.isChecksumValid = validChecksum(ctx, extIndex + 1, extIndex + 1);

  return extBlock;
}

function parseUnknownExtension(
  reader: BlockReader,
  ctx: ReadContext,
  extIndex: number,
): ParsedExtensionBlock {
  const extTag = reader.u8OrZero(0);
  const revision = reader.u8OrZero(1);
  const dtdStart = reader.u8OrZero(2);
  const numDtds = reader.u8OrZero(3) & 0x0f;
  const underscan = reader.u8OrZero(3) & 0x80 ? true : false;
  const basicAudio = reader.u8OrZero(3) & 0x40 ? true : false;
  const ycbcr444 = reader.u8OrZero(3) & 0x20 ? true : false;
  const ycbcr422 = reader.u8OrZero(3) & 0x10 ? true : false;

  const extBlock: ParsedExtensionBlock = {
    blockNumber: extIndex + 1,
    tag: extTag,
    revision,
    dtdStart,
    numDtds,
    supportsUnderscan: underscan,
    supportsBasicAudio: basicAudio,
    supportsYCbCr444: ycbcr444,
    supportsYCbCr422: ycbcr422,
    dtds: [],
    checksum: 0,
    bytes: ctx.bytes.slice(
      reader.blockOffset,
      reader.blockOffset + EDID_BLOCK_LENGTH,
    ),
    extensionType: 'unknown',
  };

  const extChecksum = reader.u8(127);
  extBlock.checksum = extChecksum ?? 0;
  extBlock.isChecksumValid = validChecksum(ctx, extIndex + 1, extIndex + 1);

  warn(
    ctx.warnings,
    'unknown_extension_tag',
    'Encountered an unsupported extension tag.',
    reader.blockIndex,
    0,
    { tag: extTag },
  );

  return extBlock;
}

// TODO(acdvorak): Refactor these values
const CTA_EXTENSION_TAG = 0x02;
const DISPLAYID_EXTENSION_TAG = 0x70;

function parseExtensions(
  ctx: ReadContext,
  count: number,
  context: ExtensionParseContext,
): ParsedExtensionBlock[] {
  const extensions: ParsedExtensionBlock[] = [];

  for (let extIndex = 0; extIndex < count; extIndex++) {
    const blockOffset = EDID_BLOCK_LENGTH * (extIndex + 1);
    const reader = createBlockReader(ctx, extIndex + 1, blockOffset);
    const extTag = reader.u8(0);
    if (extTag === undefined) {
      break;
    }

    try {
      if (extTag === CTA_EXTENSION_TAG) {
        extensions.push(parseCta861Extension(reader, ctx, extIndex, context));
      } else if (extTag === DISPLAYID_EXTENSION_TAG) {
        extensions.push(parseDisplayIdExtension(reader, ctx, extIndex));
      } else {
        extensions.push(parseUnknownExtension(reader, ctx, extIndex));
      }
    } catch (error) {
      warn(
        ctx.warnings,
        'parse_error',
        'Failed to parse extension block.',
        reader.blockIndex,
        0,
        error instanceof Error
          ? { name: error.name, message: error.message }
          : { error },
      );
      const fallback = parseUnknownExtension(reader, ctx, extIndex);
      extensions.push(fallback);
    }
  }

  return extensions;
}

function inferColorGamutFromChromaticity(
  chromaticity: ChromaticityCoordinates | undefined,
): ColorGamut | undefined {
  const redX = chromaticity?.redXCoords;
  const redY = chromaticity?.redYCoords;
  const greenX = chromaticity?.greenXCoords;
  const greenY = chromaticity?.greenYCoords;
  const blueX = chromaticity?.blueXCoords;
  const blueY = chromaticity?.blueYCoords;

  if (
    redX === undefined ||
    redY === undefined ||
    greenX === undefined ||
    greenY === undefined ||
    blueX === undefined ||
    blueY === undefined
  ) {
    return undefined;
  }

  let closestGamut: ColorGamut | undefined;
  let closestDistance = Number.POSITIVE_INFINITY;

  for (const gamut of CANONICAL_GAMUTS) {
    const distance =
      (redX - gamut.redX) ** 2 +
      (redY - gamut.redY) ** 2 +
      (greenX - gamut.greenX) ** 2 +
      (greenY - gamut.greenY) ** 2 +
      (blueX - gamut.blueX) ** 2 +
      (blueY - gamut.blueY) ** 2;

    if (distance < closestDistance) {
      closestDistance = distance;
      closestGamut = gamut.gamut;
    }
  }

  return closestGamut;
}

function getDtdRefreshRateHz(dtd: Dtd): number | undefined {
  const pixelClockMhz = dtd.pixelClockMhz;
  const horizontalActivePixels = dtd.horizontalActivePixels;
  const verticalActivePixels = dtd.verticalActivePixels;

  if (
    pixelClockMhz === undefined ||
    horizontalActivePixels === undefined ||
    verticalActivePixels === undefined ||
    horizontalActivePixels <= 0 ||
    verticalActivePixels <= 0
  ) {
    return undefined;
  }

  const horizontalTotal =
    horizontalActivePixels + (dtd.horizontalBlankLineCount ?? 0);
  const verticalTotal =
    verticalActivePixels + (dtd.verticalBlankLineCount ?? 0);

  if (horizontalTotal <= 0 || verticalTotal <= 0) {
    return undefined;
  }

  const refreshRateHz =
    (pixelClockMhz * 1_000_000) / (horizontalTotal * verticalTotal);

  return Number.isFinite(refreshRateHz) && refreshRateHz > 0
    ? refreshRateHz
    : undefined;
}

function maxBitDepth(
  current: ColorChannelBitDepth | undefined,
  next: ColorChannelBitDepth,
): ColorChannelBitDepth | undefined {
  return next > (current || 0) ? next : current;
}

function maxHdmiVersion(
  current: HdmiVersion | undefined,
  next: HdmiVersion,
): HdmiVersion {
  return current === undefined || next > current ? next : current;
}

function parseDisplayIdVersionFromRevision(
  revision: number,
): DisplayIdVersion | undefined {
  if (!Number.isFinite(revision) || revision <= 0 || revision > 0xff) {
    return undefined;
  }

  if (revision === 0x01) {
    return 1.3;
  }
  if (revision === 0x02) {
    return 2;
  }
  if (revision === 0x03) {
    return 2.1;
  }

  const major = (revision >> 4) & 0x0f;
  const minor = revision & 0x0f;
  if (major === 0 || minor > 9) {
    return undefined;
  }

  return (major + minor / 10) as DisplayIdVersion;
}

function maxDisplayIdVersion(
  current: DisplayIdVersion | undefined,
  next: DisplayIdVersion,
): DisplayIdVersion {
  return current === undefined || next > current ? next : current;
}

function buildDisplayIdInfo(extensions: ParsedExtensionBlock[]): DisplayIdInfo {
  let displayProductTypeLabel: DisplayIdProductTypeLabel | undefined =
    undefined;
  let primaryUseCaseLabel: DisplayIdPrimaryUseCaseLabel | undefined = undefined;
  const minRefreshRateHz = new Set<number>();
  const maxRefreshRateHz = new Set<number>();
  let productIdCodeLe: number | undefined = undefined;
  let serialNumberLe: number | undefined = undefined;
  let manufactureYear: number | undefined = undefined;
  let productId: string | undefined = undefined;
  const imageWidthMm: number | undefined = undefined;
  const imageHeightMm: number | undefined = undefined;
  const nativeHorizontalPixels: number | undefined = undefined;
  const nativeVerticalPixels: number | undefined = undefined;
  const nativeColorChromaticity: ChromaticityCoordinates | undefined =
    undefined;
  const nativeColorDepthBitsPerColor: ColorChannelBitDepth | undefined =
    undefined;
  const deviceTechnologyLabel:
    | keyof typeof DisplayId.DeviceTechnologyEnum
    | undefined = undefined;
  let interfaceTypeLabel:
    | keyof typeof DisplayId.PhysicalInterfaceTypeEnum
    | undefined = undefined;
  const supportedRgbBitsPerColor = new Set<ColorChannelBitDepth>();
  const supportedYCbCr444BitsPerColor = new Set<ColorChannelBitDepth>();
  const supportedYCbCr422BitsPerColor = new Set<ColorChannelBitDepth>();
  let contentProtectionScheme:
    | keyof typeof DisplayId.ContentProtectionSchemeEnum
    | undefined = undefined;

  for (const ext of extensions) {
    const did = ext.displayId;
    if (!did) {
      continue;
    }

    if (did.displayProductTypeLabel !== 'no_product_type') {
      displayProductTypeLabel ||= did.displayProductTypeLabel;
    }
    primaryUseCaseLabel ||= did.primaryUseCaseLabel;

    for (const dataBlock of did.dataBlocks) {
      if (dataBlock.kind === 'adaptive_sync') {
        for (const descriptor of dataBlock.descriptors) {
          if (descriptor.minRefreshRateHz) {
            minRefreshRateHz.add(descriptor.minRefreshRateHz);
          }
          if (descriptor.maxRefreshRateHz) {
            maxRefreshRateHz.add(descriptor.maxRefreshRateHz);
          }
        }
        continue;
      }

      if (dataBlock.kind === 'product_identification') {
        productIdCodeLe ||= dataBlock.productIdCodeLe;
        manufactureYear ||= dataBlock.manufactureYear;
        productId ||= dataBlock.productNameAscii;
        serialNumberLe ||= dataBlock.serialNumberLe;
        continue;
      }

      if (dataBlock.kind === 'display_parameters') {
        // TODO(acdvorak): Implement
        continue;
      }

      if (dataBlock.kind === 'display_interface') {
        interfaceTypeLabel ||= dataBlock.physicalInterfaceType.name;
        contentProtectionScheme ||= dataBlock.contentProtectionScheme.name;
        continue;
      }

      if (dataBlock.kind === 'display_interface_features') {
        // TODO(acdvorak): Log
      }
    }
  }

  const info: DisplayIdInfo = {
    productTypeLabel: displayProductTypeLabel,
    primaryUseCaseLabel,
    minRefreshRatesHz: ascending(minRefreshRateHz),
    maxRefreshRatesHz: ascending(maxRefreshRateHz),
    productIdCodeLe,
    manufactureYear,
    productIdAscii: productId,
    imageWidthMm,
    imageHeightMm,
    nativeHorizontalPixels,
    nativeVerticalPixels,
    nativeColorChromaticity,
    nativeColorDepthBitsPerColor,
    deviceTechnologyLabel,
    physicalInterfaceTypeLabel: interfaceTypeLabel,
    supportedRgbBitsPerColor: ascending(supportedRgbBitsPerColor),
    supportedYCbCr444BitsPerColor: ascending(supportedYCbCr444BitsPerColor),
    supportedYCbCr422BitsPerColor: ascending(supportedYCbCr422BitsPerColor),
    contentProtectionSchemeLabel: contentProtectionScheme,
  };

  const entries = Object.entries(info) as Entries<DisplayIdInfo>;
  for (const [key, value] of entries) {
    if (value == null) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete info[key];
    }
    if (Array.isArray(value)) {
      if (value.length === 0) {
        // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
        delete info[key];
      } else {
        // info[key] = value.sort();
      }
    }
  }

  return info;
}

function buildFeatureSupport(
  baseBlock: ParsedBaseEdidBlock,
  extensions: ParsedExtensionBlock[],
  basicDisplayParams: BasicDisplayParams | undefined,
  nativeResolution: NativeResolution | undefined,
  displayIdInfo: DisplayIdInfo | undefined,
): FeatureSupport {
  const colorGamuts = new Set<ColorGamut>();

  if (basicDisplayParams?.isStandardSRgb) {
    colorGamuts.add('srgb');
  }

  const inferredGamutFromBaseBlock: ColorGamut | undefined =
    inferColorGamutFromChromaticity(baseBlock.chromaticity);
  if (inferredGamutFromBaseBlock) {
    colorGamuts.add(inferredGamutFromBaseBlock);
    colorGamuts.add('srgb');
  }

  const inferredGamutFromDisplayId: ColorGamut | undefined =
    inferColorGamutFromChromaticity(displayIdInfo?.nativeColorChromaticity);
  if (inferredGamutFromDisplayId) {
    colorGamuts.add(inferredGamutFromDisplayId);
    colorGamuts.add('srgb');
  }

  let maxInputSignalBitDepth: ColorChannelBitDepth | undefined = undefined;
  let supportsHDR10 = false;
  let supportsHDR10Plus = false;
  let supportsDolbyVision = false;
  let supportsVRR = false;
  let supportsGameMode = false;
  let supportsALLM = false;
  let minVrrHz: number | undefined;
  let maxVrrHz: number | undefined;
  let hdmiVersion: HdmiVersion | undefined;
  let displayIdVersion: DisplayIdVersion | undefined;
  let minSrrHz = Number.POSITIVE_INFINITY;
  let maxSrrHz = 0;

  const addSrrRate = (rateHz: number | undefined): void => {
    if (rateHz === undefined || !Number.isFinite(rateHz) || rateHz <= 0) {
      return;
    }

    const rounded = Math.round(rateHz);
    if (rounded <= 0) {
      return;
    }

    if (rounded < minSrrHz) {
      minSrrHz = rounded;
    }
    if (rounded > maxSrrHz) {
      maxSrrHz = rounded;
    }
  };

  const addVrrMin = (rateHz: number | undefined): void => {
    if (rateHz === undefined || !Number.isFinite(rateHz) || rateHz <= 0) {
      return;
    }
    const rounded = Math.round(rateHz);
    if (rounded <= 0) {
      return;
    }
    minVrrHz = minVrrHz === undefined ? rounded : Math.min(minVrrHz, rounded);
  };

  const addVrrMax = (rateHz: number | undefined): void => {
    if (rateHz === undefined || !Number.isFinite(rateHz) || rateHz <= 0) {
      return;
    }
    const rounded = Math.round(rateHz);
    if (rounded <= 0) {
      return;
    }
    maxVrrHz = maxVrrHz === undefined ? rounded : Math.max(maxVrrHz, rounded);
  };

  const addHdmiVersion = (version: HdmiVersion): void => {
    hdmiVersion = maxHdmiVersion(hdmiVersion, version);
  };

  const addDisplayIdVersion = (version: DisplayIdVersion): void => {
    displayIdVersion = maxDisplayIdVersion(displayIdVersion, version);
  };

  addSrrRate(nativeResolution?.refreshRateHz);

  for (const mode of baseBlock.standardDisplayModes ?? []) {
    addSrrRate(mode.vertFreqHz);
  }

  for (const dtd of baseBlock.dtds ?? []) {
    addSrrRate(getDtdRefreshRateHz(dtd));
  }

  for (const ext of extensions) {
    if (ext.tag === DISPLAYID_EXTENSION_TAG) {
      const version = parseDisplayIdVersionFromRevision(ext.revision);
      if (version !== undefined) {
        addDisplayIdVersion(version);
      }
    }

    if (ext.displayId?.dataBlocks) {
      for (const dataBlock of ext.displayId.dataBlocks) {
        if (dataBlock.kind === 'adaptive_sync') {
          for (const descriptor of dataBlock.descriptors) {
            addVrrMin(descriptor.minRefreshRateHz);
            addVrrMax(descriptor.maxRefreshRateHz);
            if (
              descriptor.minRefreshRateHz > 0 ||
              descriptor.maxRefreshRateHz > 0
            ) {
              supportsVRR = true;
            }
          }
          continue;
        }

        if (dataBlock.kind === 'dynamic_video_timing_range_limits') {
          addSrrRate(dataBlock.minimumVerticalRefreshRateHz);
          addSrrRate(dataBlock.maximumVerticalRefreshRateHz);
          continue;
        }

        // TODO(acdvorak): Aggregate values from all other `dataBlock.kind` types
        // and populate the function-scoped variables above
        // (maxInputSignalBitDepth, supportsHDR10, minVrrHz, etc.)
      }
    }

    for (const _dtd of ext.dtds) {
      // TODO(acdvorak)
      // addSrrRate(getDtdRefreshRateHz(_dtd));
    }

    const dataBlocks = ext.dataBlockCollection;
    if (!dataBlocks) {
      continue;
    }

    for (const dataBlock of dataBlocks) {
      if (!dataBlock) {
        continue;
      }

      if (isVendorBlock(dataBlock)) {
        if (dataBlock.ieeeOui === IEEE_OUI_TYPE.HDMI14.value) {
          addHdmiVersion(1.4);
        } else if (dataBlock.ieeeOui === IEEE_OUI_TYPE.HDMI_FORUM.value) {
          const isHdmi21Signaled =
            dataBlock.hfPayloadVersion !== undefined ||
            dataBlock.hdmiForumFeatures !== undefined ||
            (dataBlock.maxFixedRateLink !== undefined &&
              dataBlock.maxFixedRateLink !== 'Not Supported');
          addHdmiVersion(isHdmi21Signaled ? 2.1 : 2.0);
        }

        // TODO(acdvorak): Inspect other `dataBlock.ieeeOui` types and extract
        // info from them too.

        if (dataBlock.supportsDolbyVision) {
          supportsDolbyVision = true;
        }

        if (dataBlock.supportsGameContentType) {
          supportsGameMode = true;
        }

        if (
          dataBlock.supportsDeepColor30 ||
          dataBlock.supportsDeepColorY420_30
        ) {
          maxInputSignalBitDepth = maxBitDepth(maxInputSignalBitDepth, 10);
        }

        if (
          dataBlock.supportsDeepColor36 ||
          dataBlock.supportsDeepColorY420_36
        ) {
          maxInputSignalBitDepth = maxBitDepth(maxInputSignalBitDepth, 12);
        }

        if (
          dataBlock.supportsDeepColor48 ||
          dataBlock.supportsDeepColorY420_48
        ) {
          maxInputSignalBitDepth = maxBitDepth(maxInputSignalBitDepth, 16);
        }

        if (dataBlock.hdmiForumFeatures?.supports10bpcCompressedVideo) {
          maxInputSignalBitDepth = maxBitDepth(maxInputSignalBitDepth, 10);
        }

        if (dataBlock.hdmiForumFeatures?.supports12bpcCompressedVideo) {
          maxInputSignalBitDepth = maxBitDepth(maxInputSignalBitDepth, 12);
        }

        if (dataBlock.hdmiForumFeatures?.supports16bpcCompressedVideo) {
          maxInputSignalBitDepth = maxBitDepth(maxInputSignalBitDepth, 16);
        }

        if (
          dataBlock.hdmiForumFeatures?.supportsCinemaVRR ||
          dataBlock.hdmiForumFeatures?.supportsNegativeMVRR
        ) {
          supportsVRR = true;
        }

        if (dataBlock.hdmiForumFeatures?.supportsALLM) {
          supportsALLM = true;
        }

        if (
          dataBlock.vrrMinHz !== undefined ||
          dataBlock.vrrMaxHz !== undefined ||
          dataBlock.amdMinRefreshRateHz !== undefined ||
          dataBlock.amdMaxRefreshRateHz !== undefined
        ) {
          supportsVRR = true;
        }

        const vendorVrrMinHz = dataBlock.vrrMinHz;
        const vendorVrrMaxHz = dataBlock.vrrMaxHz;
        const amdMinRefreshRateHz = dataBlock.amdMinRefreshRateHz;
        const amdMaxRefreshRateHz = dataBlock.amdMaxRefreshRateHz;

        addVrrMin(vendorVrrMinHz);
        addVrrMax(vendorVrrMaxHz);

        if (amdMinRefreshRateHz !== vendorVrrMinHz) {
          addVrrMin(amdMinRefreshRateHz);
        }

        if (amdMaxRefreshRateHz !== vendorVrrMaxHz) {
          addVrrMax(amdMaxRefreshRateHz);
        }

        continue;
      }

      if (!isExtendedTagBlock(dataBlock)) {
        continue;
      }

      if (dataBlock.extendedTag === EXTENDED_DATA_BLOCK_TYPE.HDMI_FORUM_SCDB) {
        const isHdmi21Signaled =
          dataBlock.hdmiForumFeatures !== undefined ||
          (dataBlock.maxFixedRateLink !== undefined &&
            dataBlock.maxFixedRateLink !== 'Not Supported');
        addHdmiVersion(isHdmi21Signaled ? 2.1 : 2);
      } else if (
        dataBlock.supportsQMS ||
        dataBlock.supportsCinemaVRR ||
        dataBlock.supportsNegativeMRR ||
        dataBlock.supportsFVA ||
        dataBlock.supportsALLM
      ) {
        addHdmiVersion(2.1);
      }

      if (dataBlock.supportsHDR10) {
        supportsHDR10 = true;
      }

      if (dataBlock.supportsHDR10Plus) {
        supportsHDR10Plus = true;
      }

      if (dataBlock.supportsDolbyVision) {
        supportsDolbyVision = true;
      }

      if (dataBlock.supportsAdobeRGB) {
        colorGamuts.add('adobe_rgb');
      }

      if (
        dataBlock.supportsBT2020RGB ||
        dataBlock.supportsBT2020YCC ||
        dataBlock.supportsBT2020cYCC
      ) {
        colorGamuts.add('rec_2020');
      }

      if (
        dataBlock.supportsVRR ||
        dataBlock.supportsCinemaVRR ||
        dataBlock.supportsNegativeMRR
      ) {
        supportsVRR = true;
      }

      if (dataBlock.supportsALLM || dataBlock.hdmiForumFeatures?.supportsALLM) {
        supportsALLM = true;
      }

      if (
        dataBlock.vrrMinHz !== undefined ||
        dataBlock.vrrMaxHz !== undefined
      ) {
        supportsVRR = true;
      }

      addVrrMin(dataBlock.vrrMinHz);
      addVrrMax(dataBlock.vrrMaxHz);
    }
  }

  if (minVrrHz !== undefined && minSrrHz > minVrrHz) {
    minSrrHz = minVrrHz;
  }
  if (maxVrrHz !== undefined && maxSrrHz < maxVrrHz) {
    maxSrrHz = maxVrrHz;
  }

  if (!Number.isFinite(minSrrHz)) {
    minSrrHz = minVrrHz ?? maxVrrHz ?? 0;
  }
  if (maxSrrHz === 0) {
    maxSrrHz = maxVrrHz ?? minSrrHz;
  }
  if (maxSrrHz < minSrrHz) {
    maxSrrHz = minSrrHz;
  }
  if (!supportsVRR && (minVrrHz !== undefined || maxVrrHz !== undefined)) {
    supportsVRR = true;
  }

  const orderedColorGamuts: ColorGamut[] = [];
  if (colorGamuts.has('srgb')) {
    orderedColorGamuts.push('srgb');
  }
  if (colorGamuts.has('display_p3')) {
    orderedColorGamuts.push('display_p3');
  }
  if (colorGamuts.has('adobe_rgb')) {
    orderedColorGamuts.push('adobe_rgb');
  }
  if (colorGamuts.has('rec_2020')) {
    orderedColorGamuts.push('rec_2020');
  }

  const edidMajor: number | undefined = baseBlock.edidVersion;
  const edidMinor: number | undefined = baseBlock.edidRevision;
  const edidVersion: EdidVersion | undefined =
    edidMajor !== undefined && edidMinor !== undefined
      ? (Number.parseFloat(`${edidMajor}.${edidMinor}`) as EdidVersion)
      : undefined;

  return {
    colorGamuts: orderedColorGamuts,
    maxInputSignalBitDepth,
    hdmiVersion,
    supportsHDR10,
    supportsHDR10Plus,
    supportsDolbyVision,
    minSrrHz,
    maxSrrHz,
    supportsVRR,
    minVrrHz,
    maxVrrHz,
    supportsGameMode,
    supportsALLM,
    edidVersion,
    displayIdVersion,
  };
}

// #endregion - Parsing

////////////////////////////////////////////////////////////////////////////////

// #region - Public API

export interface ParseEdidOptions {
  /**
   * If `true`, the raw source bytes (`Uint8Array`) for each block and sub-field
   * will be returned along with the parsed data.
   *
   * By default, raw bytes are omitted, as they are rarely useful to consumers.
   */
  keepRawBytes?: boolean;
}

export function parseEdid(
  data: number[] | Uint8Array | ArrayBuffer,
  options?: ParseEdidOptions,
): ParsedEdid {
  const bytes = new Uint8Array(data);
  const warnings: ParsedEdidWarning[] = [];
  const ctx: ReadContext = { bytes, warnings };

  if (bytes.length < EDID_BLOCK_LENGTH) {
    warn(
      warnings,
      'too_short',
      'EDID data is shorter than a single 128-byte block.',
      undefined,
      undefined,
      { length: bytes.length },
    );
  }
  if (bytes.length % EDID_BLOCK_LENGTH !== 0) {
    warn(
      warnings,
      'length_not_multiple_of_128',
      'EDID length is not a multiple of 128 bytes.',
      undefined,
      undefined,
      { length: bytes.length },
    );
  }

  const baseReader = createBlockReader(ctx, 0, 0);
  const {
    baseBlock,
    vendorInfo,
    productInfo,
    basicDisplayParams,
    nativeResolution,
  } = parseBaseBlock(baseReader, ctx);

  if (!baseBlock.isHeaderValid) {
    warn(warnings, 'invalid_header', 'EDID header is invalid.', 0, 0);
  }

  if (baseBlock.isChecksumValid === false) {
    warn(warnings, 'checksum_failed', 'Base block checksum failed.', 0, 127);
  }

  const expectedExtensionCount = baseBlock.numberOfExtensions ?? 0;
  const actualExtensionCount = Math.max(
    0,
    Math.floor(bytes.length / EDID_BLOCK_LENGTH) - 1,
  );

  if (expectedExtensionCount !== actualExtensionCount) {
    warn(
      warnings,
      'extension_count_mismatch',
      'Extension count does not match available blocks.',
      undefined,
      undefined,
      { expected: expectedExtensionCount, actual: actualExtensionCount },
    );
  }

  const extensionContext: ExtensionParseContext = {};
  const extensions = parseExtensions(
    ctx,
    actualExtensionCount,
    extensionContext,
  );

  for (const ext of extensions) {
    if (ext.isChecksumValid === false) {
      warn(
        warnings,
        'checksum_failed',
        'Extension block checksum failed.',
        ext.blockNumber,
        127,
      );
    }
  }

  const isHeaderValid = baseBlock.isHeaderValid;
  const isChecksumValid = baseBlock.isChecksumValid;
  const displayIdInfo = buildDisplayIdInfo(extensions);
  const featureSupport = buildFeatureSupport(
    baseBlock,
    extensions,
    basicDisplayParams,
    nativeResolution,
    displayIdInfo,
  );

  const parsed: ParsedEdid = {
    bytes,
    warnings,
    isHeaderValid,
    isChecksumValid,
    expectedExtensionCount,
    baseBlock,
    extensions,
    featureSupport,
    vendorInfo,
    productInfo,
    basicDisplayParams,
    nativeResolution,
    displayIdInfoV1: displayIdInfo,
    displayIdInfoV2: aggregateDisplayIdData(extensions),
  };

  if (!options?.keepRawBytes) {
    nukeBytes(parsed);
  }

  return parsed;
}

// #endregion - Public API

////////////////////////////////////////////////////////////////////////////////
