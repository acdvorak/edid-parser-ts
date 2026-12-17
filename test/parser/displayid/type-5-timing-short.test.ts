import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
  parseType5ShortTimingBlock,
} from '#src/parser/displayid';

describe('parseType5ShortTimingBlock', () => {
  it.each([
    {
      optionsByte: 0xb1,
      byte1: 0x00,
      formula: { name: 'cvt_custom_reduced_blanking', value: 1 },
    },
    {
      optionsByte: 0xb0,
      byte1: 0x01,
      formula: { name: 'cvt_reduced_blanking_v2', value: 0 },
    },
  ])(
    'reads $formula.name from descriptor byte 0',
    ({ optionsByte, byte1, formula }) => {
      const bytes = new Uint8Array([
        DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
        0x00,
        7,
        optionsByte,
        byte1,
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
      expect(descriptor.options.formulaTag).toEqual(formula);
      expect(descriptor.horizontalActivePixels).toBe(2560);
      expect(descriptor.verticalActiveLines).toBe(1440);
      expect(descriptor.refreshRateHz).toBe(144);
    },
  );
});
