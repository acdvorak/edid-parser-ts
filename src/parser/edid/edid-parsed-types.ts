/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import type { EdidVendorId } from '#gen/vids/merged-vid-types';

import type { AggregateDisplayIdData } from '#src/parser/displayid/aggregate-displayid-data';
import type * as DisplayId from '#src/parser/displayid/index';
import type { VendorInfo } from '#src/vendor/vendor-types';

import type { AnyCta861DataBlock } from './cta-861-ext-types';
import type { DisplayIdExtensionData } from './displayid-ext-types';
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
} from './edid-common-types';

export interface FeatureSupport {
  /**
   * Range of the color palette — i.e., the outer limits of which colors the
   * display can hit (gamut/primaries), not the HDR tone curve.
   *
   * EDID does not expose an explicit list of supported color gamuts; they are
   * inferred from chromaticity coordinates by matching to nearest canonical
   * primaries.
   */
  colorGamuts: ColorGamut[];

  /**
   * Maximum HDMI signal bit depth accepted by the display — NOT necessarily the
   * panel's native bit depth.
   *
   * E.g., a TV may accept 12-bit input but internally reduce it to 10-bit
   * (bit-depth reduction / re-quantization, often with dithering).
   *
   * Bit depth describes how finely you can shade within the active gamut:
   *
   * - 8-bit  = legacy SDR baseline
   * - 10-bit = practical "deep color" baseline (common for HDR)
   * - 12-bit = higher-precision input (less commonly end-to-end)
   */
  maxInputSignalBitDepth?: ColorChannelBitDepth;

  supportsHDR10: boolean;
  supportsHDR10Plus: boolean;
  supportsDolbyVision: boolean;

  /**
   * Lowest supported static (standard) refresh rate (non-variable).
   */
  minSrrHz: number;

  /**
   * Highest supported static (standard) refresh rate (non-variable).
   */
  maxSrrHz: number;

  /**
   * Variable Refresh Rate.
   */
  supportsVRR: boolean;

  /**
   * Lowest supported variable refresh rate.
   */
  minVrrHz?: number;

  /**
   * Highest supported variable refresh rate.
   */
  maxVrrHz?: number;

  /**
   * "Game mode" disables many image processing features to reduce latency as
   * much as possible. This is especially useful for First-Person Shooter games
   * where latency is critical.
   */
  supportsGameMode: boolean;

  /**
   * Auto Low-Latency Mode. The display tries to detect video game consoles and
   * automatically enable "game mode", which disables many image processing
   * features to reduce latency as much as possible.
   */
  supportsALLM: boolean;

  /**
   * Best-effort highest HDMI version inferred from CTA/HDMI signaling.
   *
   * Undefined means no HDMI-specific capability signaling was detected.
   *
   * @example 1.4
   * @example 2.1
   */
  hdmiVersion?: HdmiVersion;

  /**
   * Most modern 4K UHD displays use EDID 1.3 or E-EDID 1.4, the newest
   * (and likely final) version of EDID, released in 2006.
   */
  edidVersion?: EdidVersion;

  /**
   * DisplayID is the successor to EDID. It is a more modern standard, replacing
   * EDID/E-EDID for better handling of high-bandwidth video and HDR.
   *
   * DisplayID is transported *inside* of EDID 1.3 or 1.4 as an Extension Block
   * (extension tag value of 0x70).
   */
  displayIdVersion?: DisplayIdVersion;
}

/**
 * Parsed representation of the EDID base block (the first 128 bytes).
 *
 * Contains core base-block metadata, chromaticity, and timing information
 * (standard timings and DTDs).
 */
export interface ParsedBaseEdidBlock {
  /** Raw 128-byte EDID base block (bytes 0-127). */
  bytes: Uint8Array;

  /** True if the EDID header bytes match the expected signature. */
  isHeaderValid?: boolean;

  /** Human-friendly header status derived from {@link isHeaderValid}. */
  headerValidity?: 'OK' | 'ERROR';

  /** 3-letter manufacturer/vendor ID decoded from EDID (e.g. "SAM", "DEL"). */
  vendorId: EdidVendorId;

  /** EDID major version (typically 1). */
  edidVersion?: number;

  /** EDID minor revision (e.g. 3 or 4). */
  edidRevision?: number;

  /**
   * @example "1.3"
   * @example "1.4"
   */
  edidVersionString?: `${number}.${number}`;

  /** Chromaticity coordinates for RGB primaries and the white point. */
  chromaticity?: ChromaticityCoordinates;

  /** Established timings bitfield (legacy fixed timing support flags). */
  timingBitmap?: number;

  /** Standard Timings list (compact resolution/refresh entries). */
  standardDisplayModes?: StandardDisplayMode[];

  /** Detailed Timing Descriptors (full timing models). */
  dtds?: Dtd[];

  /**
   * SPWG panel metadata encoded in vendor-specific `0xfe` monitor descriptors
   * (commonly seen on laptop/internal LVDS/eDP panels).
   */
  spwg?: SpwgData;

  /** Number of extension blocks the base block claims follow this block. */
  numberOfExtensions?: number;

  /** Base block checksum byte (byte 127). */
  checksum?: number;

  /** True if the base block checksum validates. */
  isChecksumValid?: boolean;
}

/**
 * Common fields for a parsed EDID extension block header and payload summary.
 *
 * For CTA-861 extensions this includes the feature flags, data blocks, and DTDs.
 */
export interface BaseExtensionBlock {
  /** 1-based EDID block number (1 = first extension block after the base block). */
  blockNumber: number;

  /** Raw extension tag byte (e.g. 0x02 for CTA-861). */
  tag: number;

  /** Extension revision number (meaning depends on {@link tag}). */
  revision: number;

  /** Byte offset within the 128-byte block where DTDs begin. */
  dtdStart: number;

  /** Number of DTDs indicated by the extension header (may be 0). */
  numDtds: number;

  /** CTA flag: supports underscan (no edge cropping) for video formats. */
  supportsUnderscan: boolean;

  /** CTA flag: supports basic audio (at minimum 2-channel LPCM). */
  supportsBasicAudio: boolean;

  /** CTA flag: supports YCbCr 4:4:4 input. */
  supportsYCbCr444: boolean;

  /** CTA flag: supports YCbCr 4:2:2 input. */
  supportsYCbCr422: boolean;

  /** Parsed CTA Data Block Collection entries (audio/video/HDR/vendor, etc). */
  dataBlockCollection?: Array<AnyCta861DataBlock | undefined>;

  /** Detailed Timing Descriptors contained in this extension block. */
  dtds: Array<Dtd | DisplayId.AnyDisplayIdTimingDescriptor>;

  /** Extension block checksum byte (byte 127 of the block). */
  checksum: number;
}

/**
 * Parsed EDID extension block including its raw bytes and checksum status.
 *
 * {@link extensionType} is a best-effort classification
 * (CTA-861 vs DisplayID vs unknown).
 */
export interface ParsedExtensionBlock extends BaseExtensionBlock {
  /** Raw 128-byte extension block bytes. */
  bytes: Uint8Array;

  /** True if this extension block's checksum validates. */
  isChecksumValid?: boolean;

  /** Best-effort classification of the extension payload type. */
  extensionType?: 'cta-861' | 'displayid' | 'unknown';

  /** Parsed DisplayID extension-header and data-block fields, when present. */
  displayId?: DisplayIdExtensionData;
}

/**
 * Result of parsing an EDID blob with `keepRawBytes: true`.
 *
 * Includes the parsed base block, any extension blocks, and non-fatal warnings.
 */
export interface ParsedEdidWithRawBytes {
  /** Raw EDID bytes that were parsed. */
  bytes: Uint8Array;

  /** Non-fatal warnings encountered while parsing. */
  warnings: ParsedEdidWarning[];

  /** True if the base block header validates. */
  isHeaderValid?: boolean;

  /** True if the base block checksum validates. */
  isChecksumValid?: boolean;

  /** Extension-block count advertised by the EDID base block. */
  expectedExtensionCount?: number;

  /** Parsed EDID base block (vendor identity, timings, and base features). */
  baseBlock: ParsedBaseEdidBlock;

  /** Parsed EDID extension blocks (CTA-861 blocks contain most modern features). */
  extensions: ParsedExtensionBlock[];

  featureSupport: FeatureSupport;

  /** Vendor database lookup result for {@link ParsedBaseEdidBlock.vendorId}. */
  vendorInfo: VendorInfo;

  /** Product/manufacture details parsed from the EDID base block. */
  productInfo: ProductInfo;

  /** Basic display feature flags and physical size summary from the base block. */
  basicDisplayParams?: BasicDisplayParams;

  /**
   * The "preferred" resolution.
   *
   * NOTE: Not necessarily the highest resolution!
   */
  nativeResolution?: NativeResolution;

  /** Capabilities aggregated across the parsed DisplayID extensions. */
  displayIdInfo: AggregateDisplayIdData;
}

// The compact parser result omits the Uint8Array properties removed by nukeBytes.
// Preserve primitive brands, discriminated unions, and array/tuple shapes.
type WithoutRawBytes<T> = T extends string | number | boolean | bigint | symbol
  ? T
  : T extends readonly unknown[]
    ? { [Key in keyof T]: WithoutRawBytes<T[Key]> }
    : T extends object
      ? {
          [Key in keyof T as NonNullable<T[Key]> extends Uint8Array
            ? never
            : Key]: WithoutRawBytes<T[Key]>;
        }
      : T;

/** Result of parsing an EDID blob with raw byte arrays omitted. */
export type ParsedEdid = WithoutRawBytes<ParsedEdidWithRawBytes>;

/** CTA data block in a compact parser result. */
export type ParsedCta861DataBlock = WithoutRawBytes<AnyCta861DataBlock>;

export interface ProductInfo {
  /** Manufacturer-defined product code (model identifier). */
  productCode?: number;

  /** Monitor/display name string (when provided in a monitor descriptor). */
  modelName?: string;

  /** 32-bit serial number field from the base block (often 0 or reused). */
  serialNumberInt?: number;

  /** Serial number string from a monitor descriptor (if present). */
  serialNumberStr?: string;

  /**
   * All manufacturer-defined free-form `0xfe` monitor descriptor strings found
   * in the base block.
   */
  unspecifiedStrings?: string[];

  /** Manufacturing week (1–54 for EDID 1.4, 1–53 earlier), when provided. */
  manufactureWeek?: number;

  /** Manufacturing year or model year from the base block, when plausible. */
  manufactureYear?: number;
}
