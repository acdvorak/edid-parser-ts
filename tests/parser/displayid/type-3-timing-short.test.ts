import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_3_SHORT_TIMING_TAG,
  parseType3ShortTimingBlock,
} from '../../../src/parser/displayid';

describe('parseType3ShortTimingBlock', () => {
  it('parses one type iii short timing descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_3_SHORT_TIMING_TAG,
      0x00,
      3,
      0x94,
      0xef,
      0xf7,
    ]);

    const block = parseType3ShortTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.options.isPreferred).toBe(true);
    expect(descriptor.options.formulaTag.value).toBe(1);
    expect(descriptor.options.aspectRatioTag.value).toBe(4);
    expect(descriptor.horizontalActivePixels).toBe(1920);
    expect(descriptor.isInterlaced).toBe(true);
    expect(descriptor.refreshRateHz).toBe(120);
  });
});
