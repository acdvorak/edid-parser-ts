/**
 * @fileoverview DisplayID 2.1 spec, section X.X: Adaptive Sync Data Blocks
 *
 * @see https://vesa.org/wp-content/uploads/2023/11/VESA-October-2023-Seoul-Workshop-Presentations.pdf
 */

import { type Enum, enumOf } from '../../util/enums';

import type { DisplayIdBlockBase } from './common';

export const DISPLAYID_ADAPTIVE_SYNC_TAG = 0x2b as const;

/**
 * DisplayID 2.1 Adaptive-Sync Data Block (format value 0x2B).
 *
 * Notes:
 * - The block carries 1+ "operation mode" descriptors (N).
 * - Each descriptor payload is M bytes; for Revision 0, M is 5 bytes.
 */
export interface AdaptiveSyncBlock extends DisplayIdBlockBase {
  kind: 'adaptive_sync';

  /** Data block format identifier (must be 0x2B). */
  tag: typeof DISPLAYID_ADAPTIVE_SYNC_TAG;

  /** Block revision number (Revision 0 is known/defined here). */
  revision: AdaptiveSyncBlockRevision;

  /** Payload bytes per descriptor (M). For Revision 0, this is 5. */
  payloadBytesPerDescriptor: number;

  /** Number of operation mode descriptors (N). */
  descriptorCount: number;

  /** Parsed operation mode descriptors, in on-wire order. */
  descriptors: AdaptiveSyncDescriptor[];
}

/** Adaptive-Sync Data Block revision. */
export enum AdaptiveSyncBlockRevision {
  /** Revision 0 (the one documented in DisplayID 2.1 materials). */
  rev_0 = 0,
}

/**
 * One Adaptive-Sync "operation mode" descriptor (M bytes).
 * For Revision 0, M = 5 bytes.
 */
export interface AdaptiveSyncDescriptor {
  /**
   * Whether the range is the native panel range or a non-native (e.g., scaled)
   * range.
   *
   * Populate with: `enumOf(AdaptiveSyncRangeTypeEnum, byteValue)`
   */
  rangeType: Enum<typeof AdaptiveSyncRangeTypeEnum>;

  /** Support for successive frame duration increase tolerance (SFDIT). */
  hasSfdit: boolean;

  /**
   * Support level for Adaptive V-Total vs Fixed Average V-Total operation.
   *
   * Populate with: `enumOf(AdaptiveSyncVTotalModeSupportEnum, byteValue)`
   */
  vTotalModeSupport: Enum<typeof AdaptiveSyncVTotalModeSupportEnum>;

  /**
   * Whether changing Adaptive-Sync modes is seamless.
   *
   * On-wire bit meaning is inverted in the referenced table:
   * - 0b = seamless transition supported
   * - 1b = seamless transition not supported
   */
  seamlessTransitionSupported: boolean;

  /** Support for successive frame duration decrease tolerance (SFDDT). */
  hasSfddt: boolean;

  /**
   * Maximum single frame duration increase, in milliseconds.
   * Encoded as an 8-bit value with 0.25ms units (max 63.75ms).
   */
  maxSingleFrameDurationIncreaseMs: number;

  /** Minimum supported refresh rate, in Hz (8-bit integer). */
  minRefreshRateHz: number;

  /**
   * Maximum supported refresh rate, in Hz.
   * Encoded as a 10-bit integer split across two fields.
   */
  maxRefreshRateHz: number;

  /**
   * Maximum single frame duration decrease, in milliseconds.
   * Encoded as an 8-bit value with 0.25ms units (max 63.75ms).
   */
  maxSingleFrameDurationDecreaseMs: number;

  /** Raw packed flags byte (descriptor byte 0), for forward-compat/debugging. */
  rawFlagsByte0: number;

  /** Raw max refresh rate bits (10-bit), for forward-compat/debugging. */
  rawMaxRefreshRateBits10: number;

  /** Raw duration increase byte (descriptor byte 1). */
  rawDurationIncreaseByte1: number;

  /** Raw min refresh rate byte (descriptor byte 2). */
  rawMinRefreshRateByte2: number;

  /** Raw max refresh rate low byte (descriptor byte 3). */
  rawMaxRefreshRateLowByte3: number;

  /** Raw packed high bits for max refresh rate (descriptor byte 4 bits 1:0). */
  rawMaxRefreshRateHighBitsByte4: number;

  /** Raw duration decrease byte (descriptor byte 5). */
  rawDurationDecreaseByte5: number;
}

/** Adaptive-Sync range type. */
export enum AdaptiveSyncRangeTypeEnum {
  /** Non-native panel range. */
  non_native_panel_range = 0,
  /** Native panel range. */
  native_panel_range = 1,
}

/** Supported v-total operation modes (2-bit field). */
export enum AdaptiveSyncVTotalModeSupportEnum {
  /** Fixed Average V-Total mode supported. */
  fixed_average_v_total_only = 0b00,

  /** Fixed Average V-Total and Adaptive V-Total modes supported. */
  fixed_average_and_adaptive_v_total = 0b01,

  /** Reserved by the spec table (treat as unknown). */
  reserved_2 = 0b10,

  /** Reserved by the spec table (treat as unknown). */
  reserved_3 = 0b11,
}

const HEADER_LENGTH = 3;
const REV0_DESCRIPTOR_PAYLOAD_BYTES = 5;
const REV0_DESCRIPTOR_LENGTH = REV0_DESCRIPTOR_PAYLOAD_BYTES + 1;

function parseAdaptiveSyncDescriptor(
  descriptor: Uint8Array,
): AdaptiveSyncDescriptor {
  const flagsByte0 = descriptor[0]!;
  const durationIncreaseByte1 = descriptor[1]!;
  const minRefreshRateByte2 = descriptor[2]!;
  const maxRefreshRateLowByte3 = descriptor[3]!;
  const maxRefreshRateHighByte4 = descriptor[4]!;
  const durationDecreaseByte5 = descriptor[5]!;

  const rawMaxRefreshRateHighBitsByte4 = maxRefreshRateHighByte4 & 0b11;
  const rawMaxRefreshRateBits10 =
    maxRefreshRateLowByte3 | (rawMaxRefreshRateHighBitsByte4 << 8);
  const maxRefreshRateHz = rawMaxRefreshRateBits10 + 1;

  return {
    rangeType: enumOf(AdaptiveSyncRangeTypeEnum, flagsByte0 & 0b1),
    hasSfdit: (flagsByte0 & 0b10) !== 0,
    vTotalModeSupport: enumOf(
      AdaptiveSyncVTotalModeSupportEnum,
      (flagsByte0 >> 2) & 0b11,
    ),
    seamlessTransitionSupported: (flagsByte0 & 0b1_0000) === 0,
    hasSfddt: (flagsByte0 & 0b10_0000) !== 0,
    maxSingleFrameDurationIncreaseMs: durationIncreaseByte1 * 0.25,
    minRefreshRateHz: minRefreshRateByte2,
    maxRefreshRateHz,
    maxSingleFrameDurationDecreaseMs: durationDecreaseByte5 * 0.25,
    rawFlagsByte0: flagsByte0,
    rawMaxRefreshRateBits10,
    rawDurationIncreaseByte1: durationIncreaseByte1,
    rawMinRefreshRateByte2: minRefreshRateByte2,
    rawMaxRefreshRateLowByte3: maxRefreshRateLowByte3,
    rawMaxRefreshRateHighBitsByte4,
    rawDurationDecreaseByte5: durationDecreaseByte5,
  };
}

export function parseAdaptiveSyncBlock(bytes: Uint8Array): AdaptiveSyncBlock {
  if (bytes.length < HEADER_LENGTH) {
    throw new RangeError(
      `Adaptive-Sync block truncated: need at least ${HEADER_LENGTH} bytes, got ${bytes.length}`,
    );
  }

  const tag = bytes[0]!;
  if (tag !== DISPLAYID_ADAPTIVE_SYNC_TAG) {
    throw new Error(
      `Adaptive-Sync tag mismatch: expected 0x${DISPLAYID_ADAPTIVE_SYNC_TAG.toString(16)}, got 0x${tag.toString(16)}`,
    );
  }

  const revAndOther = bytes[1]!;
  const revisionValue = (revAndOther & 0b111) as AdaptiveSyncBlockRevision;
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (revisionValue !== AdaptiveSyncBlockRevision.rev_0) {
    throw new Error(
      // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
      `Unsupported Adaptive-Sync revision: ${revisionValue} (only rev 0 is supported)`,
    );
  }

  const payloadBytesPerDescriptorCode = (revAndOther >> 4) & 0b111;
  const payloadBytesPerDescriptor = 5 + payloadBytesPerDescriptorCode;
  const payloadLengthBytes = bytes[2]!;

  if (payloadBytesPerDescriptor !== REV0_DESCRIPTOR_PAYLOAD_BYTES) {
    throw new Error(
      `Adaptive-Sync rev 0 requires payloadBytesPerDescriptor=${REV0_DESCRIPTOR_PAYLOAD_BYTES}, got ${payloadBytesPerDescriptor}`,
    );
  }

  const descriptorLength = payloadBytesPerDescriptor + 1;

  if (payloadLengthBytes < descriptorLength) {
    throw new Error(
      `Adaptive-Sync payload must include at least one descriptor (${descriptorLength} bytes), got ${payloadLengthBytes}`,
    );
  }

  if (payloadLengthBytes % descriptorLength !== 0) {
    throw new Error(
      `Adaptive-Sync payload length ${payloadLengthBytes} is not divisible by descriptor length ${descriptorLength}`,
    );
  }

  const descriptorCount = payloadLengthBytes / descriptorLength;

  const expectedLength = HEADER_LENGTH + payloadLengthBytes;

  if (bytes.length < expectedLength) {
    throw new RangeError(
      `Adaptive-Sync block truncated: expected ${expectedLength} bytes for ${descriptorCount} descriptor(s), got ${bytes.length}`,
    );
  }

  if (bytes.length > expectedLength) {
    throw new Error(
      `Adaptive-Sync block has trailing bytes: expected ${expectedLength}, got ${bytes.length}`,
    );
  }

  const descriptors: AdaptiveSyncDescriptor[] = [];

  for (let i = 0; i < descriptorCount; i += 1) {
    const offset = HEADER_LENGTH + i * descriptorLength;
    const descriptor = bytes.slice(offset, offset + descriptorLength);

    if (descriptor.length !== REV0_DESCRIPTOR_LENGTH) {
      throw new RangeError(
        `Adaptive-Sync descriptor ${i} truncated: expected ${REV0_DESCRIPTOR_LENGTH} bytes, got ${descriptor.length}`,
      );
    }

    descriptors.push(parseAdaptiveSyncDescriptor(descriptor));
  }

  return {
    kind: 'adaptive_sync',
    tag: DISPLAYID_ADAPTIVE_SYNC_TAG,
    revision: AdaptiveSyncBlockRevision.rev_0,
    bytes,
    payloadBytesPerDescriptor,
    descriptorCount,
    descriptors,
  };
}

export function isAdaptiveSyncBlock(
  tag: number,
): tag is typeof DISPLAYID_ADAPTIVE_SYNC_TAG {
  return tag === DISPLAYID_ADAPTIVE_SYNC_TAG;
}
