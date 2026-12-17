import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
  parseDynamicVideoTimingsBlock,
  pixelClockMPsFromKHz,
} from '#src/parser/displayid';

describe('parseDynamicVideoTimingsBlock', () => {
  it('parses dynamic timing range limits and seamless support', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
      0x01,
      0x09,
      0x9f,
      0x86,
      0x01,
      0xbf,
      0x27,
      0x09,
      48,
      0x68,
      0x81,
    ]);

    const block = parseDynamicVideoTimingsBlock(bytes);

    expect(block.revision).toBe(1);
    expect(block.minimumPixelClockKHz).toBe(100000);
    expect(block.maximumPixelClockKHz).toBe(600000);
    expect(pixelClockMPsFromKHz(block.minimumPixelClockKHz)).toBe(100);
    expect(block.minimumVerticalRefreshRateHz).toBe(48);
    expect(block.maximumVerticalRefreshRateHz).toBe(360);
    expect(block.flags.seamlessDynamicVideoTimingSupport.name).toBe(
      'supported',
    );
    expect(block.warnings).toHaveLength(0);
  });

  it('keeps the low flag bits reserved in revision 0', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
      0x00,
      0x09,
      0x00,
      0x00,
      0x00,
      0xff,
      0xff,
      0xff,
      48,
      255,
      0x03,
    ]);

    const block = parseDynamicVideoTimingsBlock(bytes);

    expect(block.minimumPixelClockKHz).toBe(1);
    expect(block.maximumPixelClockKHz).toBe(16_777_216);
    expect(block.maximumVerticalRefreshRateHz).toBe(255);
    expect(block.flags.reserved_6_0).toBe(0x03);
    expect(block.warnings).toEqual([
      expect.stringContaining('reserved flags bits 6:0'),
    ]);
  });

  it('warns only about reserved bits above the extended refresh field', () => {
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
      0xff,
      0x07,
    ]);

    const block = parseDynamicVideoTimingsBlock(bytes, { strict: false });

    expect(block.maximumVerticalRefreshRateHz).toBe(1023);
    expect(block.flags.reserved_6_0).toBe(0x04);
    expect(block.warnings).toEqual([
      expect.stringContaining('reserved bits 7:3'),
      expect.stringContaining('reserved flags bits 6:2'),
    ]);
  });
});
