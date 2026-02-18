import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
  parseDynamicVideoTimingsBlock,
  pixelClockMPsFromKHz,
} from '../../../src/parser/displayid';

describe('parseDynamicVideoTimingsBlock', () => {
  it('parses dynamic timing range limits and seamless support', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
      0x02,
      0x09,
      0xa0,
      0x86,
      0x01,
      0xc0,
      0x27,
      0x09,
      48,
      240,
      0x80,
    ]);

    const block = parseDynamicVideoTimingsBlock(bytes);

    expect(block.revision).toBe(2);
    expect(block.minimumPixelClockKHz).toBe(100000);
    expect(block.maximumPixelClockKHz).toBe(600000);
    expect(pixelClockMPsFromKHz(block.minimumPixelClockKHz)).toBe(100);
    expect(block.minimumVerticalRefreshRateHz).toBe(48);
    expect(block.maximumVerticalRefreshRateHz).toBe(240);
    expect(block.flags.seamlessDynamicVideoTimingSupport.name).toBe(
      'supported',
    );
    expect(block.warnings).toHaveLength(0);
  });

  it('collects warnings in non-strict mode for reserved bits', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
      0xfa,
      0x09,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x01,
    ]);

    const block = parseDynamicVideoTimingsBlock(bytes, { strict: false });

    expect(block.warnings.some((w) => /reserved bits 7:3/i.test(w))).toBe(true);
    expect(block.warnings.some((w) => /reserved flags bits 6:0/i.test(w))).toBe(
      true,
    );
  });
});
