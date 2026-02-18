import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
  parseType5ShortTimingBlock,
} from '../../../src/parser/displayid';

describe('parseType5ShortTimingBlock', () => {
  it('parses one type v short timing descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
      0x00,
      7,
      0xb0,
      0x01,
      0xff,
      0x09,
      0x9f,
      0x05,
      0x8f,
    ]);

    const block = parseType5ShortTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.options.isPreferred).toBe(true);
    expect(descriptor.options.stereoSupport).toBe(1);
    expect(descriptor.options.supports1000Over1001).toBe(true);
    expect(descriptor.options.formulaTag.value).toBe(1);
    expect(descriptor.horizontalActivePixels).toBe(2560);
    expect(descriptor.verticalActiveLines).toBe(1440);
    expect(descriptor.refreshRateHz).toBe(144);
  });
});
