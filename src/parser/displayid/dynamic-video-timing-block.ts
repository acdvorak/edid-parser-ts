/**
 * @fileoverview DisplayID 2.0 spec, section 4.4: Dynamic Video Timing Range Limits Data Block
 */

export const DISPLAYID_DYNAMIC_VIDEO_TIMING_RANGE_LIMITS_TAG = 0x25 as const;

/**
 * Parsed representation of the DisplayID 2.0 Dynamic Video Timing Range Limits Data Block.
 */
export interface DynamicVideoTimingRangeLimitsDataBlock {
  blockType: 'dynamic_video_timing_range_limits';

  /**
   * Data block tag byte. Must be 0x25.
   */
  tag: typeof DISPLAYID_DYNAMIC_VIDEO_TIMING_RANGE_LIMITS_TAG;

  /**
   * Block revision (bits 2:0 of offset 0x01). Valid range is 0 through 7.
   */
  revision: number;

  /**
   * Reserved bits (7:3 of offset 0x01). Should be 0.
   *
   * Kept for diagnostics when parsing real-world data.
   */
  reserved_7_3: number;

  /**
   * Number of payload bytes (offset 0x02). For this block in DisplayID 2.0, this is 0x09.
   */
  payloadLength: number;

  /**
   * Minimum pixel clock in kHz (24-bit, offset 0x03-0x05).
   *
   * The spec defines the pixel clock range as 0.001 through 16,777.216 MP/s, expressed in kHz.
   */
  minimumPixelClockKHz: number;

  /**
   * Maximum pixel clock in kHz (24-bit, offset 0x06-0x08).
   *
   * The spec defines the pixel clock range as 0.001 through 16,777.216 MP/s, expressed in kHz.
   */
  maximumPixelClockKHz: number;

  /**
   * Minimum vertical refresh rate in Hz (offset 0x09). Range 0 through 255 Hz.
   */
  minimumVerticalRefreshRateHz: number;

  /**
   * Maximum vertical refresh rate in Hz (offset 0x0A). Range 0 through 255 Hz.
   */
  maximumVerticalRefreshRateHz: number;

  /**
   * Dynamic video timing range support flags (offset 0x0B).
   */
  flags: DynamicVideoTimingRangeSupportFlags;

  /**
   * Non-fatal issues detected while parsing (e.g., reserved bits not zero, unexpected payload size).
   */
  warnings: string[];
}

/**
 * Whether seamless dynamic video timing changes are supported with a fixed horizontal pixel rate
 * and dynamic vertical blanking.
 */
export enum SeamlessDynamicVideoTimingSupportEnum {
  /**
   * Seamless dynamic timing change is not supported.
   */
  not_supported = 0,

  /**
   * Seamless dynamic timing change is supported.
   */
  supported = 1,
}

export type SeamlessDynamicVideoTimingSupportKind =
  keyof typeof SeamlessDynamicVideoTimingSupportEnum;

/**
 * Support flags carried by the Dynamic Video Timing Range Limits Data Block.
 */
export interface DynamicVideoTimingRangeSupportFlags {
  /**
   * Whether seamless dynamic video timing change is supported with a fixed horizontal pixel rate
   * and dynamic vertical blanking.
   */
  seamlessDynamicVideoTimingSupportValue: SeamlessDynamicVideoTimingSupportEnum;

  /**
   * Whether seamless dynamic video timing change is supported with a fixed horizontal pixel rate
   * and dynamic vertical blanking.
   */
  seamlessDynamicVideoTimingSupportKind: SeamlessDynamicVideoTimingSupportKind;

  /**
   * Reserved bits (6:0). Should be 0.
   *
   * Kept for diagnostics when parsing real-world data.
   */
  reserved_6_0: number;
}

/**
 * Options for parsing.
 */
export interface ParseDynamicVideoTimingRangeLimitsOptions {
  /**
   * If true (default), throws on tag mismatch, unexpected block length, or unexpected payload size.
   * If false, attempts best-effort parsing and emits warnings instead.
   */
  strict?: boolean;
}

/**
 * Read a 24-bit unsigned integer in little-endian byte order.
 */
function readUint24LE(bytes: Uint8ClampedArray, offset: number): number {
  const b0 = bytes[offset] ?? 0;
  const b1 = bytes[offset + 1] ?? 0;
  const b2 = bytes[offset + 2] ?? 0;
  return (b0 | (b1 << 8) | (b2 << 16)) >>> 0;
}

/**
 * Convert a pixel clock from kHz to MP/s (MHz).
 */
export function pixelClockMPsFromKHz(pixelClockKHz: number): number {
  return pixelClockKHz / 1000;
}

/**
 * Parse a DisplayID 2.0 Dynamic Video Timing Range Limits Data Block from a byte array.
 *
 * The input is the full data block starting at offset 0x00 (tag) and including the 3-byte header.
 */
export function parseDynamicVideoTimingRangeLimitsDataBlock(
  bytes: Uint8ClampedArray,
  options: ParseDynamicVideoTimingRangeLimitsOptions = {},
): DynamicVideoTimingRangeLimitsDataBlock {
  const strict = options.strict !== false;
  const warnings: string[] = [];

  // For this block in DisplayID 2.0: 3-byte header + 9 payload bytes = 12 total bytes.
  const expectedTotalLength = 12;
  if (bytes.length !== expectedTotalLength) {
    const msg = `DynamicVideoTimingRangeLimits: expected ${expectedTotalLength} bytes, got ${bytes.length}.`;
    if (strict) {
      throw new Error(msg);
    }
    warnings.push(msg);
  }

  const tag = bytes[0];
  if (tag !== DISPLAYID_DYNAMIC_VIDEO_TIMING_RANGE_LIMITS_TAG) {
    const msg = `DynamicVideoTimingRangeLimits: tag mismatch, expected 0x25, got 0x${tag?.toString(16)}.`;
    if (strict) {
      throw new Error(msg);
    }
    warnings.push(msg);
  }

  const revAndOther = bytes[1]!;
  const revision = revAndOther & 0x07;
  const reserved_7_3 = (revAndOther >> 3) & 0x1f;
  if (reserved_7_3 !== 0) {
    warnings.push(
      `DynamicVideoTimingRangeLimits: reserved bits 7:3 are non-zero (0x${reserved_7_3.toString(16)}).`,
    );
  }

  const payloadLength = bytes[2]!;
  const expectedPayloadLength = 0x09;
  if (payloadLength !== expectedPayloadLength) {
    const msg = `DynamicVideoTimingRangeLimits: expected payloadLength 0x09, got 0x${payloadLength.toString(16)}.`;
    if (strict) {
      throw new Error(msg);
    }
    warnings.push(msg);
  }

  const minimumPixelClockKHz = readUint24LE(bytes, 0x03);
  const maximumPixelClockKHz = readUint24LE(bytes, 0x06);

  const minimumVerticalRefreshRateHz = bytes[0x09]!;
  const maximumVerticalRefreshRateHz = bytes[0x0a]!;

  const flagsByte = bytes[0x0b]!;
  const reservedFlags_6_0 = flagsByte & 0x7f;
  if (reservedFlags_6_0 !== 0) {
    warnings.push(
      `DynamicVideoTimingRangeLimits: reserved flags bits 6:0 are non-zero (0x${reservedFlags_6_0.toString(16)}).`,
    );
  }

  const seamlessDynamicVideoTimingSupport =
    (flagsByte & 0x80) !== 0
      ? SeamlessDynamicVideoTimingSupportEnum.supported
      : SeamlessDynamicVideoTimingSupportEnum.not_supported;

  return {
    blockType: 'dynamic_video_timing_range_limits',
    tag: DISPLAYID_DYNAMIC_VIDEO_TIMING_RANGE_LIMITS_TAG,
    revision,
    reserved_7_3,
    payloadLength,
    minimumPixelClockKHz,
    maximumPixelClockKHz,
    minimumVerticalRefreshRateHz,
    maximumVerticalRefreshRateHz,
    flags: {
      seamlessDynamicVideoTimingSupportValue: seamlessDynamicVideoTimingSupport,
      seamlessDynamicVideoTimingSupportKind:
        SeamlessDynamicVideoTimingSupportEnum[
          seamlessDynamicVideoTimingSupport
        ] as SeamlessDynamicVideoTimingSupportKind,
      reserved_6_0: reservedFlags_6_0,
    },
    warnings,
  };
}
