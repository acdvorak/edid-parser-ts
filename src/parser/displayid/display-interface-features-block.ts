/**
 * @fileoverview DisplayID 2.0 spec, section 4.5: Display Interface Features Data Block
 */

import { type Enum, enumOf } from '#src/util/enums';

import type { DisplayIdBlockBase } from './common';

export const DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG = 0x26 as const;

/**
 * Parsed Display Interface Features Data Block payload and header.
 */
export interface DisplayInterfaceFeaturesBlock extends DisplayIdBlockBase {
  kind: 'display_interface_features';

  /** Data block tag; must be 0x26 for this block. */
  tag: typeof DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG;

  /** Block revision (bits 2:0 of byte 0x01). */
  revision: DisplayInterfaceFeaturesBlockRevisionEnum;

  /** Raw byte 0x01 for debugging/reserved-bit inspection. */
  revisionByteRaw: number;

  /**
   * Number of payload bytes in block (byte 0x02).
   * Spec defines this as 0x09 + N.
   */
  payloadLength: number;

  /** Supported interface color depths for RGB encoding (byte 0x03). */
  rgbColorDepth: SupportedInterfaceColorDepthFlags;

  /** Supported interface color depths for YCbCr 4:4:4 encoding (byte 0x04). */
  ycbcr444ColorDepth: SupportedInterfaceColorDepthFlags;

  /** Supported interface color depths for YCbCr 4:2:2 encoding (byte 0x05). */
  ycbcr422ColorDepth: SupportedInterfaceColorDepthFlags;

  /** Supported interface color depths for YCbCr 4:2:0 encoding (byte 0x06). */
  ycbcr420ColorDepth: SupportedInterfaceColorDepthFlags;

  /** Minimum pixel rate at which YCbCr 4:2:0 is supported (byte 0x07). */
  ycbcr420MinimumPixelRate: YCbCr420MinimumPixelRate;

  /** Supported interface audio sample-rate capability flags (byte 0x08). */
  audioSampleRates: SupportedInterfaceAudioSampleRates;

  /** Supported standard color space and EOTF combination flags (byte 0x09). */
  standardColorSpaceEotfCombo1: SupportedStandardColorSpaceEotfCombination1;

  /**
   * Supported Interface Color Space and EOTF Standard Combination 2 (byte 0x0A).
   * Reserved in the spec; should be 0.
   */
  standardColorSpaceEotfCombo2ReservedRaw: number;

  /**
   * Number of additional supported interface color space and EOTF combinations (N).
   * Stored in bits 2:0 of byte 0x0B.
   */
  additionalCombinationCount: number;

  /**
   * Additional supported interface color space and EOTF combinations (N bytes).
   * Each byte is high-nibble color space, low-nibble EOTF.
   */
  additionalCombinations: AdditionalColorSpaceEotfCombination[];
}

/**
 * DisplayID 2.0 block revision for the Display Interface Features Data Block.
 *
 * Stored in bits 2:0 of byte 0x01.
 */
export enum DisplayInterfaceFeaturesBlockRevisionEnum {
  /** Revision 0 (default). */
  rev_0 = 0,
  /** Revision 1. */
  rev_1 = 1,
  /** Revision 2. */
  rev_2 = 2,
  /** Revision 3. */
  rev_3 = 3,
  /** Revision 4. */
  rev_4 = 4,
  /** Revision 5. */
  rev_5 = 5,
  /** Revision 6. */
  rev_6 = 6,
  /** Revision 7. */
  rev_7 = 7,
}

/**
 * Supported pixel encoding flavors present in this block.
 *
 * Each encoding has its own "supported color depth" bitfield byte.
 */
export enum DisplayInterfacePixelEncoding {
  /** RGB encoding. */
  Rgb = 'rgb',
  /** YCbCr 4:4:4 encoding. */
  YCbCr444 = 'ycbcr_444',
  /** YCbCr 4:2:2 encoding. */
  YCbCr422 = 'ycbcr_422',
  /** YCbCr 4:2:0 encoding. */
  YCbCr420 = 'ycbcr_420',
}

/**
 * Supported interface color depths for a given pixel encoding.
 *
 * "true" means the sink explicitly indicates support.
 * "false" means "no support indicated" (not necessarily unsupported).
 */
export interface SupportedInterfaceColorDepthFlags {
  /** Pixel encoding these depth flags apply to. */
  encoding: DisplayInterfacePixelEncoding;

  /**
   * Raw descriptor byte as stored in the block.
   * Reserved bits should be 0, but callers may want to inspect raw.
   */
  rawByte: number;

  /**
   * Supported bits-per-primary for RGB / YCbCr 4:4:4:
   * 6, 8, 10, 12, 14, 16.
   */
  rgbOr444?: {
    /** 6 bits per primary color. */
    bpc6: boolean;
    /** 8 bits per primary color. */
    bpc8: boolean;
    /** 10 bits per primary color. */
    bpc10: boolean;
    /** 12 bits per primary color. */
    bpc12: boolean;
    /** 14 bits per primary color. */
    bpc14: boolean;
    /** 16 bits per primary color. */
    bpc16: boolean;
  };

  /**
   * Supported bits-per-primary for YCbCr 4:2:2 / 4:2:0:
   * 8, 10, 12, 14, 16.
   */
  ycbcr422Or420?: {
    /** 8 bits per primary color. */
    bpc8: boolean;
    /** 10 bits per primary color. */
    bpc10: boolean;
    /** 12 bits per primary color. */
    bpc12: boolean;
    /** 14 bits per primary color. */
    bpc14: boolean;
    /** 16 bits per primary color. */
    bpc16: boolean;
  };
}

/**
 * Minimum pixel rate requirement for using YCbCr 4:2:0 encoding.
 *
 * Encoded as: 74.25 MP/s * fieldValue, with 0 meaning "all modes".
 */
export interface YCbCr420MinimumPixelRate {
  /**
   * Raw byte value.
   * 0x00 means YCbCr 4:2:0 is allowed for all DisplayID-exposed modes.
   */
  rawByte: number;

  /**
   * Minimum pixel rate in mega-pixels per second (MP/s), if rawByte != 0.
   * Computed as 74.25 * rawByte.
   */
  minimumMegaPixelsPerSecond: number | null;

  /** True if sink indicates YCbCr 4:2:0 can be used for all modes. */
  supportsAllModes: boolean;
}

/**
 * Supported basic audio sample rates as single-bit flags.
 */
export interface SupportedInterfaceAudioSampleRates {
  /**
   * Raw descriptor byte as stored in the block.
   * Bits 4:0 are reserved and should be 0.
   */
  rawByte: number;

  /** 32 kHz sample rate supported. */
  hz32000: boolean;

  /** 44.1 kHz sample rate supported. */
  hz44100: boolean;

  /** 48 kHz sample rate supported. */
  hz48000: boolean;
}

/**
 * "Standard combination 1" color space and EOTF support flags (byte 0x09).
 *
 * Each boolean indicates explicit support; false means "no support indicated".
 */
export interface SupportedStandardColorSpaceEotfCombination1 {
  /**
   * Raw descriptor byte as stored in the block.
   * Bit 7 is reserved and should be 0.
   */
  rawByte: number;

  /** sRGB (IEC 61966-2-1) color space and EOTF. */
  srgb: boolean;

  /** ITU-R BT.601 color space and EOTF. */
  bt_601: boolean;

  /** ITU-R BT.709 color space + ITU-R BT.1886 EOTF. */
  bt_709_bt_1886: boolean;

  /** Adobe RGB color space and EOTF. */
  adobe_rgb: boolean;

  /** DCI-P3 (SMPTE RP 431-2) color space and EOTF. */
  dci_p3: boolean;

  /** ITU-R BT.2020 color space and EOTF. */
  bt_2020: boolean;

  /** ITU-R BT.2020 color space + SMPTE ST 2084 (PQ) EOTF. */
  bt_2020_st_2084: boolean;
}

/**
 * Supported interface color space nibble values for "additional combinations".
 */
export enum SupportedInterfaceColorSpaceNibbleEnum {
  /** Not defined here; source should apply interface-specific rules. */
  not_defined = 0x0,
  /** sRGB color space (IEC 61966-2-1). */
  srgb = 0x1,
  /** ITU-R BT.601 color space. */
  bt_601 = 0x2,
  /** ITU-R BT.709 color space. */
  bt_709 = 0x3,
  /** Adobe RGB color space. */
  adobe_rgb = 0x4,
  /** DCI-P3 color space (SMPTE RP 431-2). */
  dci_p3 = 0x5,
  /** ITU-R BT.2020 color space. */
  bt_2020 = 0x6,
  /** Custom color space; details defined elsewhere. */
  custom = 0x7,
  /** Reserved values (0x8-0xF). */
  reserved = 0xff,
}

/**
 * Supported interface EOTF nibble values for "additional combinations".
 */
export enum SupportedInterfaceEotfNibbleEnum {
  /** Not defined here; source should apply interface-specific rules. */
  not_defined = 0x0,
  /** sRGB EOTF (IEC 61966-2-1). */
  srgb = 0x1,
  /** BT.601 EOTF. */
  bt_601 = 0x2,
  /** BT.1886 EOTF for BT.709. */
  bt_1886_for_bt_709 = 0x3,
  /** Adobe RGB EOTF. */
  adobe_rgb = 0x4,
  /** DCI-P3 EOTF (SMPTE RP 431-2). */
  dci_p3 = 0x5,
  /** BT.2020 EOTF. */
  bt_2020 = 0x6,
  /**
   * Gamma within 1.00 through 3.54 (gamma value from Display Parameters block).
   */
  gamma_from_display_parameters = 0x7,
  /** SMPTE ST 2084 (PQ) EOTF. */
  st_2084 = 0x8,
  /** Hybrid Log-Gamma EOTF. */
  hlg = 0x9,
  /** Custom EOTF; details defined elsewhere. */
  custom = 0xa,
  /** Reserved values (0xB-0xF). */
  reserved = 0xff,
}

/**
 * One "additional supported interface color space and EOTF" combination byte.
 *
 * High nibble: color space. Low nibble: EOTF.
 */
export interface AdditionalColorSpaceEotfCombination {
  /** Raw descriptor byte as stored in the block. */
  rawByte: number;

  /** Raw color space nibble (0x0-0xF). */
  colorSpaceNibble: number;

  /** Supported interface color space (decoded from bits 7:4). */
  colorSpace: Enum<typeof SupportedInterfaceColorSpaceNibbleEnum>;

  /** Supported interface EOTF (decoded from bits 3:0). */
  eotf: Enum<typeof SupportedInterfaceEotfNibbleEnum>;

  /** Raw EOTF nibble (0x0-0xF). */
  eotfNibble: number;
}

function u8(bytes: Uint8Array, index: number): number {
  const v = bytes[index];
  if (v === undefined) {
    throw new RangeError(`Out of range at index ${index}`);
  }
  return v & 0xff;
}

function decodeColorSpaceNibble(
  n: number,
): SupportedInterfaceColorSpaceNibbleEnum {
  const e = n as SupportedInterfaceColorSpaceNibbleEnum;
  if (
    e === SupportedInterfaceColorSpaceNibbleEnum.not_defined ||
    e === SupportedInterfaceColorSpaceNibbleEnum.srgb ||
    e === SupportedInterfaceColorSpaceNibbleEnum.bt_601 ||
    e === SupportedInterfaceColorSpaceNibbleEnum.bt_709 ||
    e === SupportedInterfaceColorSpaceNibbleEnum.adobe_rgb ||
    e === SupportedInterfaceColorSpaceNibbleEnum.dci_p3 ||
    e === SupportedInterfaceColorSpaceNibbleEnum.bt_2020 ||
    e === SupportedInterfaceColorSpaceNibbleEnum.custom
  ) {
    return e;
  }
  return SupportedInterfaceColorSpaceNibbleEnum.reserved;
}

function decodeEotfNibble(n: number): SupportedInterfaceEotfNibbleEnum {
  const e = n as SupportedInterfaceEotfNibbleEnum;
  if (
    e === SupportedInterfaceEotfNibbleEnum.not_defined ||
    e === SupportedInterfaceEotfNibbleEnum.srgb ||
    e === SupportedInterfaceEotfNibbleEnum.bt_601 ||
    e === SupportedInterfaceEotfNibbleEnum.bt_1886_for_bt_709 ||
    e === SupportedInterfaceEotfNibbleEnum.adobe_rgb ||
    e === SupportedInterfaceEotfNibbleEnum.dci_p3 ||
    e === SupportedInterfaceEotfNibbleEnum.bt_2020 ||
    e === SupportedInterfaceEotfNibbleEnum.gamma_from_display_parameters ||
    e === SupportedInterfaceEotfNibbleEnum.st_2084 ||
    e === SupportedInterfaceEotfNibbleEnum.hlg ||
    e === SupportedInterfaceEotfNibbleEnum.custom
  ) {
    return n;
  }
  return SupportedInterfaceEotfNibbleEnum.reserved;
}

function parseRgbOr444ColorDepthByte(
  rawByte: number,
  encoding:
    | DisplayInterfacePixelEncoding.Rgb
    | DisplayInterfacePixelEncoding.YCbCr444,
): SupportedInterfaceColorDepthFlags {
  return {
    encoding,
    rawByte,
    rgbOr444: {
      bpc6: (rawByte & (1 << 0)) !== 0,
      bpc8: (rawByte & (1 << 1)) !== 0,
      bpc10: (rawByte & (1 << 2)) !== 0,
      bpc12: (rawByte & (1 << 3)) !== 0,
      bpc14: (rawByte & (1 << 4)) !== 0,
      bpc16: (rawByte & (1 << 5)) !== 0,
    },
  };
}

function parse422Or420ColorDepthByte(
  rawByte: number,
  encoding:
    | DisplayInterfacePixelEncoding.YCbCr422
    | DisplayInterfacePixelEncoding.YCbCr420,
): SupportedInterfaceColorDepthFlags {
  return {
    encoding,
    rawByte,
    ycbcr422Or420: {
      bpc8: (rawByte & (1 << 0)) !== 0,
      bpc10: (rawByte & (1 << 1)) !== 0,
      bpc12: (rawByte & (1 << 2)) !== 0,
      bpc14: (rawByte & (1 << 3)) !== 0,
      bpc16: (rawByte & (1 << 4)) !== 0,
    },
  };
}

function parseAudioFlagsByte(
  rawByte: number,
): SupportedInterfaceAudioSampleRates {
  return {
    rawByte,
    hz48000: (rawByte & (1 << 5)) !== 0,
    hz44100: (rawByte & (1 << 6)) !== 0,
    hz32000: (rawByte & (1 << 7)) !== 0,
  };
}

function parseStandardCombo1Byte(
  rawByte: number,
): SupportedStandardColorSpaceEotfCombination1 {
  return {
    rawByte,
    srgb: (rawByte & (1 << 0)) !== 0,
    bt_601: (rawByte & (1 << 1)) !== 0,
    bt_709_bt_1886: (rawByte & (1 << 2)) !== 0,
    adobe_rgb: (rawByte & (1 << 3)) !== 0,
    dci_p3: (rawByte & (1 << 4)) !== 0,
    bt_2020: (rawByte & (1 << 5)) !== 0,
    bt_2020_st_2084: (rawByte & (1 << 6)) !== 0,
  };
}

function parseAdditionalCombinationByte(
  rawByte: number,
): AdditionalColorSpaceEotfCombination {
  const colorSpaceNibble = (rawByte >>> 4) & 0x0f;
  const colorSpaceValue = decodeColorSpaceNibble(colorSpaceNibble);

  const eotfNibble = rawByte & 0x0f;
  const eotfValue = decodeEotfNibble(eotfNibble);

  return {
    rawByte,
    colorSpaceNibble,
    colorSpace: enumOf(SupportedInterfaceColorSpaceNibbleEnum, colorSpaceValue),
    eotfNibble,
    eotf: enumOf(SupportedInterfaceEotfNibbleEnum, eotfValue),
  };
}

/**
 * Parse a Display Interface Features Data Block (tag 0x26) from a byte array.
 *
 * @param bytes Full DisplayID bytes (or a slice containing the block).
 * @param start Index where the block begins (defaults to 0).
 * @throws RangeError if the block is truncated or has an invalid payload length.
 * @throws Error if the tag is not 0x26.
 */
export function parseDisplayInterfaceFeaturesBlock(
  bytes: Uint8Array,
  start = 0,
): DisplayInterfaceFeaturesBlock {
  const tag = u8(bytes, start + 0);
  if (tag !== DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG) {
    throw new Error(
      `Not a Display Interface Features Data Block: tag=0x${tag.toString(16)}`,
    );
  }

  const revisionByteRaw = u8(bytes, start + 1);
  const revision = (revisionByteRaw &
    0x07) as DisplayInterfaceFeaturesBlockRevisionEnum;

  const payloadLength = u8(bytes, start + 2);
  const fixedPayloadLength = 9;
  if (payloadLength < fixedPayloadLength) {
    throw new RangeError(
      `Display Interface Features requires at least ${fixedPayloadLength} payload bytes, got ${payloadLength}.`,
    );
  }

  // Ensure we can read the full declared payload.
  u8(bytes, start + 3 + payloadLength - 1);

  const additionalCombinationCount = u8(bytes, start + 11) & 0x07;
  const expectedPayloadLength = fixedPayloadLength + additionalCombinationCount;
  if (payloadLength !== expectedPayloadLength) {
    throw new RangeError(
      `Display Interface Features requires ${expectedPayloadLength} payload bytes for ${additionalCombinationCount} additional combinations, got ${payloadLength}.`,
    );
  }

  const rgbDepthRaw = u8(bytes, start + 3);
  const y444DepthRaw = u8(bytes, start + 4);
  const y422DepthRaw = u8(bytes, start + 5);
  const y420DepthRaw = u8(bytes, start + 6);

  const y420MinPixelRateRaw = u8(bytes, start + 7);
  const y420SupportsAllModes = y420MinPixelRateRaw === 0x00;
  const y420MinimumMegaPixelsPerSecond = y420SupportsAllModes
    ? null
    : 74.25 * y420MinPixelRateRaw;

  const audioFlagsRaw = u8(bytes, start + 8);
  const combo1Raw = u8(bytes, start + 9);
  const combo2ReservedRaw = u8(bytes, start + 10);

  const additionalCombinations: AdditionalColorSpaceEotfCombination[] = [];
  for (let i = 0; i < additionalCombinationCount; i++) {
    const b = u8(bytes, start + 12 + i);
    additionalCombinations.push(parseAdditionalCombinationByte(b));
  }

  const block: DisplayInterfaceFeaturesBlock = {
    kind: 'display_interface_features',
    tag: DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG,
    revision,
    revisionByteRaw,
    bytes,

    payloadLength,

    rgbColorDepth: parseRgbOr444ColorDepthByte(
      rgbDepthRaw,
      DisplayInterfacePixelEncoding.Rgb,
    ),
    ycbcr444ColorDepth: parseRgbOr444ColorDepthByte(
      y444DepthRaw,
      DisplayInterfacePixelEncoding.YCbCr444,
    ),
    ycbcr422ColorDepth: parse422Or420ColorDepthByte(
      y422DepthRaw,
      DisplayInterfacePixelEncoding.YCbCr422,
    ),
    ycbcr420ColorDepth: parse422Or420ColorDepthByte(
      y420DepthRaw,
      DisplayInterfacePixelEncoding.YCbCr420,
    ),

    ycbcr420MinimumPixelRate: {
      rawByte: y420MinPixelRateRaw,
      supportsAllModes: y420SupportsAllModes,
      minimumMegaPixelsPerSecond: y420MinimumMegaPixelsPerSecond,
    },

    audioSampleRates: parseAudioFlagsByte(audioFlagsRaw),
    standardColorSpaceEotfCombo1: parseStandardCombo1Byte(combo1Raw),
    standardColorSpaceEotfCombo2ReservedRaw: combo2ReservedRaw,

    additionalCombinationCount,
    additionalCombinations,
  };

  return block;
}

/**
 * Quick tag check for this block type.
 *
 * @param tagByte DisplayID data block tag.
 */
export function isDisplayInterfaceFeaturesBlock(
  tagByte: number,
): tagByte is typeof DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG {
  return (tagByte & 0xff) === DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG;
}
