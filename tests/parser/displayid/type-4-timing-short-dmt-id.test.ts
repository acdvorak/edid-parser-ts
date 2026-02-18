import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_4_SHORT_TIMING_TAG,
  parseType4ShortTimingBlock,
} from '../../../src/parser/displayid';

describe('parseType4ShortTimingBlock', () => {
  it('parses timing code type and code list', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_4_SHORT_TIMING_TAG,
      0x83,
      3,
      95,
      96,
      97,
    ]);

    const block = parseType4ShortTimingBlock(bytes);

    expect(block.revision).toBe(3);
    expect(block.timingCodeType.name).toBe('hdmi_vic');
    expect(block.descriptors.map((d) => d.timingCode)).toEqual([95, 96, 97]);
  });
});
