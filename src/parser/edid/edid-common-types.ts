/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import type { LiteralUnion } from 'type-fest';

/**
 * Machine-readable codes for non-fatal issues encountered while parsing EDID.
 */
export type ParsedEdidWarningCode =
  | 'length_not_multiple_of_128'
  | 'too_short'
  | 'invalid_header'
  | 'checksum_failed'
  | 'extension_count_mismatch'
  | 'unknown_edid_minor_version'
  | 'unknown_extension_tag'
  | 'unknown_data_block'
  | 'parse_error'
  | 'out_of_range_read'
  | 'other';

/**
 * A non-fatal parser warning with optional location details.
 */
export interface ParsedEdidWarning {
  /** Machine-readable warning code. */
  code: ParsedEdidWarningCode;

  /** Human-readable warning message. */
  message: string;

  /** 0-based 128-byte block index, when the warning is tied to a specific block. */
  blockIndex?: number;

  /** 0-based byte offset within the indexed EDID block, when available. */
  offset?: number;

  /** Additional context (implementation-defined). */
  detail?: unknown;
}

/**
 * Range of the color palette — i.e., the outer limits of which colors the
 * display can hit (gamut/primaries), not the HDR tone curve.
 *
 * EDID does not expose an explicit list of supported color gamuts; they are
 * inferred from chromaticity coordinates by matching to nearest canonical
 * primaries.
 *
 * - `srgb` - Same primaries/white point as Rec.709 (SDR). Commonly used for
 *   computer UI and web content.
 *
 * - `display_p3` - P3 primaries with D65 white ("P3-D65"); what consumers
 *   usually mean by "P3" on TVs/monitors.
 *
 * - `adobe_rgb` - Common on photo/creator monitors (wider than sRGB/Rec.709,
 *   especially in greens/cyans).
 *
 * - `rec_2020` - Rec.2020 (BT.2020): very wide HDR video gamut; often used as
 *   the HDR "container" gamut even when the panel doesn't fully cover it.
 *   Most consumer TVs cover a large fraction of P3, but not all of 2020.
 */

export type ColorGamut = 'srgb' | 'display_p3' | 'adobe_rgb' | 'rec_2020';

/**
 * Bit depth describes how finely you can shade within the active gamut:
 *
 * - 8-bit  = legacy SDR baseline
 * - 10-bit = practical "deep color" baseline (common for HDR)
 * - 12-bit = higher-precision input (less commonly end-to-end)
 */
export type ColorChannelBitDepth = 8 | 10 | 12 | 16;

export type HdmiVersion = LiteralUnion<1.4 | 2.0 | 2.1, number>;

/**
 * Most modern 4K UHD displays use EDID 1.3 or E-EDID 1.4, the newest
 * (and likely final) version of EDID, released in 2006.
 */
export type EdidVersion = LiteralUnion<1.0 | 1.1 | 1.2 | 1.3 | 1.4, number>;

/**
 * DisplayID is the successor to EDID. It is a more modern standard, replacing
 * EDID/E-EDID for better handling of high-bandwidth video and HDR.
 *
 * DisplayID is transported *inside* of EDID 1.3 or 1.4 as an Extension Block
 * (extension tag value of 0x70).
 */
export type DisplayIdVersion = LiteralUnion<1.1 | 1.2 | 1.3 | 2.0, number>;
