/* eslint-disable @typescript-eslint/no-non-null-assertion */

import type { DisplayIdDataBlockBase } from '../parser-types';

/* DisplayID 2.0 - Display Parameters Data Block (tag 0x21) */

export enum DisplayIdScanOrientation {
  LEFT_TO_RIGHT_TOP_TO_BOTTOM = 0,
  RIGHT_TO_LEFT_TOP_TO_BOTTOM = 1,
  TOP_TO_BOTTOM_RIGHT_TO_LEFT = 2,
  BOTTOM_TO_TOP_RIGHT_TO_LEFT = 3,
  RIGHT_TO_LEFT_BOTTOM_TO_TOP = 4,
  LEFT_TO_RIGHT_BOTTOM_TO_TOP = 5,
  BOTTOM_TO_TOP_LEFT_TO_RIGHT = 6,
  TOP_TO_BOTTOM_LEFT_TO_RIGHT = 7,
}

export enum DisplayIdLuminanceInfoMode {
  MINIMUM_GUARANTEED_VALUE = 0,
  GUIDANCE_FOR_SOURCE_DEVICE = 1,
  RESERVED_2 = 2,
  RESERVED_3 = 3,
}

/**
 * NOTE: Enum values match the behavior of `edid-decode`, the canonical
 * reference parser, which uses 0-indexed values.
 *
 * This differs from the official DisplayID 2.0 specification, which uses
 * 1-indexed values:
 *
 * > **Native Color Depth**
 * >
 * > Value shall be selected based on the Sink device's ability to use
 * > all available bits per component (bpc) for display output rendering.
 * >
 * > - `000b` = `Not defined`. Source device shall apply display interface-specific rules.
 * > - `001b` = `6bpc`.
 * > - `010b` = `8bpc`.
 * > - `011b` = `10bpc`.
 * > - `100b` = `12bpc`.
 * > - `101b` = `16bpc`.
 * > - `110b` and `111b` = `RESERVED`.
 */
export enum DisplayIdNativeColorDepthCode {
  BPC_6 = 0,
  BPC_8 = 1,
  BPC_10 = 2,
  BPC_12 = 3,
  BPC_14 = 4,
  BPC_16 = 5,
  RESERVED_6 = 6,
  RESERVED_7 = 7,
}

export enum DisplayIdDisplayDeviceTechnologyCode {
  NOT_SPECIFIED = 0,
  ACTIVE_MATRIX_LCD = 1,
  ORGANIC_LED = 2,
  RESERVED_3 = 3,
  RESERVED_4 = 4,
  RESERVED_5 = 5,
  RESERVED_6 = 6,
  RESERVED_7 = 7,
}

export interface DisplayIdChromaticity {
  /* raw packed bytes as stored */
  raw: { b0: number; b1: number; b2: number };

  /* unpacked 12-bit fraction integers (0..4095) */
  x12: number;
  y12: number;

  /* decoded fractions: x12/4096 and y12/4096 */
  x: number;
  y: number;
}

export interface DisplayIdLuminanceField {
  /* raw u16 as stored (little-endian) */
  rawU16: number;

  /*
    If rawU16 is 0x8000, spec indicates "-0" (negative zero) meaning "no valid data".
    Otherwise value is IEEE 754 binary16 (half float). If negative but not -0, it's reserved.
  */
  isNegativeZeroNoData: boolean;
  isReservedNegative: boolean;

  /* decoded cd/m^2 (null if no-data or reserved-negative) */
  cdM2: number | null;
}

export interface DisplayIdNativeGammaEotf {
  raw: number; // 0x00..0xFF
  /*
    If raw is 0xFF: no gamma information provided.
    Else gamma = (raw + 100) / 100, representing 1.00..3.54 (nominally).
  */
  gamma: number | null;
  isNoGammaInfo: boolean;
}

export interface DisplayIdDisplayParametersDataBlockRaw extends DisplayIdDataBlockBase {
  blockType: 'display_parameters';

  /* header */
  tag: number; // must be 0x21
  blockRevision: number; // bits 2:0 of offset 0x01 (0..7)
  payloadLength: number; // offset 0x02 (expected 0x1D for this block)
  imageSizeMultiplier: 0 | 1; // bit 7 of offset 0x01

  /*
    If raw is 0 -> unknown.
    Units depend on imageSizeMultiplier:
    - 0: 0.1 mm units => mm = raw / 10
    - 1: 1.0 mm units => mm = raw
  */
  horizontalImageSizeMm: number | null;
  verticalImageSizeMm: number | null;

  /* native pixel format */
  nativeHorizontalPixelCount: number | null; // null if 0
  nativeVerticalPixelCount: number | null; // null if 0

  /* feature support flags (offset 0x0B) */
  featureSupportFlagsRaw: number;
  scanOrientationValue: DisplayIdScanOrientation;
  scanOrientationKind: keyof typeof DisplayIdScanOrientation;
  luminanceInformationValue: DisplayIdLuminanceInfoMode;
  luminanceInformationKind: keyof typeof DisplayIdLuminanceInfoMode;
  colorInformationUsesCie1976UvPrime: boolean; // bit 6: 1 => CIE 1976 (u', v'), 0 => CIE 1931 (x, y)
  audioSpeakersIntegrated: boolean; // bit 7: 0 => integrated, 1 => not integrated

  /* native color chromaticity */
  primary1: DisplayIdChromaticity; // offsets 0x0C..0x0E
  primary2: DisplayIdChromaticity; // offsets 0x0F..0x11
  primary3: DisplayIdChromaticity; // offsets 0x12..0x14
  whitePoint: DisplayIdChromaticity; // offsets 0x15..0x17

  /* native luminance fields (binary16) */
  nativeMaxLuminanceFullCoverage: DisplayIdLuminanceField; // offsets 0x18..0x19
  nativeMaxLuminance10PercentRect: DisplayIdLuminanceField; // offsets 0x1A..0x1B
  nativeMinLuminance: DisplayIdLuminanceField; // offsets 0x1C..0x1D

  /* native color depth + display tech (offset 0x1E) */
  nativeColorDepthValue: DisplayIdNativeColorDepthCode;
  nativeColorDepthKind: keyof typeof DisplayIdNativeColorDepthCode;
  displayDeviceTechnologyValue: DisplayIdDisplayDeviceTechnologyCode;
  displayDeviceTechnologyKind: keyof typeof DisplayIdDisplayDeviceTechnologyCode;

  /* gamma EOTF (offset 0x1F) */
  nativeGammaEotf: DisplayIdNativeGammaEotf;
}

function u16le(bytes: Uint8ClampedArray, off: number): number {
  return (bytes[off]! | (bytes[off + 1]! << 8)) >>> 0;
}

function decodeChromaticity3(
  bytes: Uint8ClampedArray,
  off: number,
): DisplayIdChromaticity {
  const b0 = bytes[off + 0]! >>> 0;
  const b1 = bytes[off + 1]! >>> 0;
  const b2 = bytes[off + 2]! >>> 0;

  // Per spec packing:
  // - x low 8 bits in b0
  // - x high 4 bits in b1[3:0]
  // - y low 4 bits in b1[7:4]
  // - y high 8 bits in b2
  const x12 = ((b1 & 0x0f) << 8) | b0;
  const y12 = (b2 << 4) | ((b1 >>> 4) & 0x0f);

  return {
    raw: { b0, b1, b2 },
    x12,
    y12,
    x: x12 / 4096,
    y: y12 / 4096,
  };
}

/*
  IEEE 754 binary16 (half float) decoder.
  Returns:
  - a JS number for finite values
  - +Infinity / -Infinity for infinities
  - NaN for NaNs
*/
function halfToNumber(u16: number): number {
  const sign = (u16 >>> 15) & 0x1;
  const exp = (u16 >>> 10) & 0x1f;
  const frac = u16 & 0x03ff;

  if (exp === 0) {
    if (frac === 0) {
      return sign ? -0 : 0;
    }
    // subnormal: value = (-1)^sign * 2^-14 * (frac / 2^10)
    const v = Math.pow(2, -14) * (frac / 1024);
    return sign ? -v : v;
  }

  if (exp === 0x1f) {
    if (frac === 0) {
      return sign ? -Infinity : Infinity;
    }
    return NaN;
  }

  // normal: value = (-1)^sign * 2^(exp-15) * (1 + frac/2^10)
  const v = Math.pow(2, exp - 15) * (1 + frac / 1024);
  return sign ? -v : v;
}

function parseLuminanceField(
  bytes: Uint8ClampedArray,
  off: number,
): DisplayIdLuminanceField {
  const rawU16 = u16le(bytes, off);
  const isNegativeZeroNoData = rawU16 === 0x8000;

  // Any other negative value is reserved (sign bit set).
  const isNegative = (rawU16 & 0x8000) !== 0;
  const isReservedNegative = isNegative && !isNegativeZeroNoData;

  let cdM2: number | null = null;
  if (!isNegativeZeroNoData && !isReservedNegative) {
    cdM2 = halfToNumber(rawU16);
  }

  return { rawU16, isNegativeZeroNoData, isReservedNegative, cdM2 };
}

function decodeGammaEotf(raw: number): DisplayIdNativeGammaEotf {
  const isNoGammaInfo = raw === 0xff;
  return {
    raw,
    isNoGammaInfo,
    gamma: isNoGammaInfo ? null : (raw + 100) / 100,
  };
}

function parseDisplayIdDisplayParametersDataBlockImpl(
  blockBytes: Uint8ClampedArray,
): DisplayIdDisplayParametersDataBlockRaw {
  if (blockBytes.length < 0x20) {
    throw new Error(
      `DisplayID 0x21 block too short: need at least 0x20 bytes, got ${blockBytes.length}`,
    );
  }

  const tag = blockBytes[0x00]! >>> 0;
  if (tag !== 0x21) {
    throw new Error(
      `Not a Display Parameters Data Block: expected tag 0x21, got 0x${tag.toString(16)}`,
    );
  }

  const revAndOther = blockBytes[0x01]! >>> 0;
  const blockRevision = revAndOther & 0x07;
  const imageSizeMultiplier = ((revAndOther >>> 7) & 0x01) as 0 | 1;

  const payloadByteCount = blockBytes[0x02]! >>> 0;

  // Total block length should be 3 + payloadByteCount; for this block payload is 0x1D -> total 0x20.
  const expectedTotalLen = 3 + payloadByteCount;
  if (blockBytes.length < expectedTotalLen) {
    throw new Error(
      `DisplayID 0x21 block truncated: header says ${payloadByteCount} payload bytes (total ${expectedTotalLen}), got ${blockBytes.length}`,
    );
  }

  const horizontalImageSizeRaw = u16le(blockBytes, 0x03);
  const verticalImageSizeRaw = u16le(blockBytes, 0x05);

  const sizeUnitMm = imageSizeMultiplier === 0 ? 0.1 : 1.0;
  const horizontalImageSizeMm =
    horizontalImageSizeRaw === 0 ? null : horizontalImageSizeRaw * sizeUnitMm;
  const verticalImageSizeMm =
    verticalImageSizeRaw === 0 ? null : verticalImageSizeRaw * sizeUnitMm;

  const horizontalPixelCountRaw = u16le(blockBytes, 0x07);
  const verticalPixelCountRaw = u16le(blockBytes, 0x09);

  const nativeHorizontalPixelCount =
    horizontalPixelCountRaw === 0 ? null : horizontalPixelCountRaw;
  const nativeVerticalPixelCount =
    verticalPixelCountRaw === 0 ? null : verticalPixelCountRaw;

  const featureSupportFlagsRaw = blockBytes[0x0b]! >>> 0;
  const scanOrientation = (featureSupportFlagsRaw &
    0x07) as DisplayIdScanOrientation;
  const luminanceInformation = ((featureSupportFlagsRaw >>> 3) &
    0x03) as DisplayIdLuminanceInfoMode;
  const colorInformationUsesCie1976UvPrime =
    ((featureSupportFlagsRaw >>> 6) & 0x01) === 1;
  const audioSpeakersIntegrated = ((featureSupportFlagsRaw >>> 7) & 0x01) === 0;

  const primary1 = decodeChromaticity3(blockBytes, 0x0c);
  const primary2 = decodeChromaticity3(blockBytes, 0x0f);
  const primary3 = decodeChromaticity3(blockBytes, 0x12);
  const whitePoint = decodeChromaticity3(blockBytes, 0x15);

  const nativeMaxLuminanceFullCoverage = parseLuminanceField(blockBytes, 0x18);
  const nativeMaxLuminance10PercentRect = parseLuminanceField(blockBytes, 0x1a);
  const nativeMinLuminance = parseLuminanceField(blockBytes, 0x1c);

  const depthAndTech = blockBytes[0x1e]! >>> 0;
  const nativeColorDepth = (depthAndTech &
    0x0f) as DisplayIdNativeColorDepthCode;
  const displayDeviceTechnology = ((depthAndTech >>> 4) &
    0x0f) as DisplayIdDisplayDeviceTechnologyCode;

  const nativeGammaEotf = decodeGammaEotf(blockBytes[0x1f]! >>> 0);

  return {
    blockType: 'display_parameters',

    tag,
    blockRevision,
    imageSizeMultiplier,
    payloadLength: payloadByteCount,
    rawPayload: blockBytes.slice(3),

    horizontalImageSizeMm,
    verticalImageSizeMm,

    nativeHorizontalPixelCount,
    nativeVerticalPixelCount,

    featureSupportFlagsRaw,
    scanOrientationValue: scanOrientation,
    scanOrientationKind: DisplayIdScanOrientation[
      scanOrientation
    ] as keyof typeof DisplayIdScanOrientation,
    luminanceInformationValue: luminanceInformation,
    luminanceInformationKind: DisplayIdLuminanceInfoMode[
      luminanceInformation
    ] as keyof typeof DisplayIdLuminanceInfoMode,
    colorInformationUsesCie1976UvPrime,
    audioSpeakersIntegrated,

    primary1,
    primary2,
    primary3,
    whitePoint,

    nativeMaxLuminanceFullCoverage,
    nativeMaxLuminance10PercentRect,
    nativeMinLuminance,

    nativeColorDepthValue: nativeColorDepth,
    nativeColorDepthKind: DisplayIdNativeColorDepthCode[
      nativeColorDepth
    ] as keyof typeof DisplayIdNativeColorDepthCode,
    displayDeviceTechnologyValue: displayDeviceTechnology,
    displayDeviceTechnologyKind: DisplayIdDisplayDeviceTechnologyCode[
      displayDeviceTechnology
    ] as keyof typeof DisplayIdDisplayDeviceTechnologyCode,

    nativeGammaEotf,
  };
}

export function parseDisplayIdDisplayParametersDataBlock(
  tag: number,
  revision: number,
  payload: Uint8ClampedArray,
): DisplayIdDisplayParametersDataBlockRaw {
  const bytes = new Uint8ClampedArray(payload.byteLength + 3);
  bytes[0] = tag;
  bytes[1] = revision;
  bytes[2] = payload.byteLength;
  bytes.set(payload, 3);
  return parseDisplayIdDisplayParametersDataBlockImpl(bytes);
}
