import type { DisplayIdDataBlockBase } from '../parser-types';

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

export interface DisplayIdDisplayParametersDataBlock extends DisplayIdDataBlockBase {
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
