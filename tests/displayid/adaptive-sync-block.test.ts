import { describe, expect, it } from 'vitest';

import type {
  AdaptiveSyncRangeTypeEnum,
  AdaptiveSyncVTotalModeSupportEnum,
} from '../../src/parser/displayid/adaptive-sync-block';
import {
  AdaptiveSyncBlockRevision,
  DISPLAYID_ADAPTIVE_SYNC_TAG,
  parseAdaptiveBlock,
} from '../../src/parser/displayid/adaptive-sync-block';

describe('parseAdaptiveBlock', () => {
  it('parses a revision 0 block with two descriptors', () => {
    const bytes = new Uint8ClampedArray([
      DISPLAYID_ADAPTIVE_SYNC_TAG,
      AdaptiveSyncBlockRevision.rev_0,
      5,
      2,

      0x37,
      0x04,
      40,
      120,
      0x00,
      0x08,

      0x00,
      0x01,
      48,
      0x68,
      0x01,
      0x02,
    ]);

    const parsed = parseAdaptiveBlock(bytes);

    expect(parsed.tag).toBe(DISPLAYID_ADAPTIVE_SYNC_TAG);
    expect(parsed.revision).toBe(AdaptiveSyncBlockRevision.rev_0);
    expect(parsed.payloadBytesPerDescriptor).toBe(5);
    expect(parsed.descriptorCount).toBe(2);

    expect(parsed.descriptors[0]?.rangeType.name).toBe<
      keyof typeof AdaptiveSyncRangeTypeEnum
    >('native_panel_range');
    expect(parsed.descriptors[0]?.hasSfdit).toBe(true);
    expect(parsed.descriptors[0]?.vTotalModeSupport.name).toBe<
      keyof typeof AdaptiveSyncVTotalModeSupportEnum
    >('fixed_average_and_adaptive_v_total');
    expect(parsed.descriptors[0]?.seamlessTransitionSupported).toBe(false);
    expect(parsed.descriptors[0]?.hasSfddt).toBe(true);
    expect(parsed.descriptors[0]?.maxSingleFrameDurationIncreaseMs).toBe(1);
    expect(parsed.descriptors[0]?.minRefreshRateHz).toBe(40);
    expect(parsed.descriptors[0]?.maxRefreshRateHz).toBe(120);
    expect(parsed.descriptors[0]?.maxSingleFrameDurationDecreaseMs).toBe(2);

    expect(parsed.descriptors[1]?.rangeType.name).toBe<
      keyof typeof AdaptiveSyncRangeTypeEnum
    >('non_native_panel_range');
    expect(parsed.descriptors[1]?.hasSfdit).toBe(false);
    expect(parsed.descriptors[1]?.vTotalModeSupport.name).toBe<
      keyof typeof AdaptiveSyncVTotalModeSupportEnum
    >('fixed_average_v_total_only');
    expect(parsed.descriptors[1]?.seamlessTransitionSupported).toBe(true);
    expect(parsed.descriptors[1]?.hasSfddt).toBe(false);
    expect(parsed.descriptors[1]?.maxSingleFrameDurationIncreaseMs).toBe(0.25);
    expect(parsed.descriptors[1]?.minRefreshRateHz).toBe(48);
    expect(parsed.descriptors[1]?.maxRefreshRateHz).toBe(360);
    expect(parsed.descriptors[1]?.maxSingleFrameDurationDecreaseMs).toBe(0.5);
  });

  it('throws on invalid tag', () => {
    const bytes = new Uint8ClampedArray([
      0x00, 0x00, 0x05, 0x01, 0, 0, 0, 0, 0, 0,
    ]);

    expect(() => parseAdaptiveBlock(bytes)).toThrow(/tag mismatch/i);
  });

  it('throws on truncated descriptor bytes', () => {
    const bytes = new Uint8ClampedArray([
      DISPLAYID_ADAPTIVE_SYNC_TAG,
      AdaptiveSyncBlockRevision.rev_0,
      5,
      1,
      0x00,
      0x00,
      0x28,
      0x78,
      0x00,
    ]);

    expect(() => parseAdaptiveBlock(bytes)).toThrow(/truncated/i);
  });
});
