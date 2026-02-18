import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_9_FORMULA_TIMING_TAG,
  parseType9FormulaTimingBlock,
} from '../../../src/parser/displayid';

describe('parseType9FormulaTimingBlock', () => {
  it('parses one type ix formula descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_9_FORMULA_TIMING_TAG,
      0x00,
      6,
      0x32,
      0xff,
      0x09,
      0x9f,
      0x05,
      0x8f,
    ]);

    const block = parseType9FormulaTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.algorithm.value).toBe(2);
    expect(descriptor.supportsVideoOptimizedRefreshRate).toBe(true);
    expect(descriptor.stereo3dSupport.value).toBe(1);
    expect(descriptor.horizontalActivePixels).toBe(2560);
    expect(descriptor.verticalActiveLines).toBe(1440);
    expect(descriptor.refreshRateRaw).toBe(143);
    expect(descriptor.refreshRateHz).toBe(144);
  });

  it('rejects invalid payload length', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_9_FORMULA_TIMING_TAG,
      0x00,
      5,
      0,
      0,
      0,
      0,
      0,
    ]);

    expect(() => parseType9FormulaTimingBlock(bytes)).toThrow(/payloadLength/i);
  });
});
