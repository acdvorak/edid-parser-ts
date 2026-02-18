import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_1_DETAILED_TIMING_TAG,
  parseType1DetailedTimingBlock,
} from '../../../src/parser/displayid';

describe('parseType1DetailedTimingBlock', () => {
  it('parses one type i detailed timing descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_1_DETAILED_TIMING_TAG,
      0x01,
      20,
      0x10,
      0x27,
      0x00,
      0xc4,
      0x7f,
      0x07,
      0x17,
      0x01,
      0x57,
      0x80,
      0x2b,
      0x00,
      0x37,
      0x04,
      0x2c,
      0x00,
      0x03,
      0x00,
      0x04,
      0x00,
    ]);

    const block = parseType1DetailedTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(block.revision).toBe(1);
    expect(descriptor.pixelClockMPps).toBe(1);
    expect(descriptor.flags.isPreferred).toBe(true);
    expect(descriptor.flags.stereoSupport).toBe(2);
    expect(descriptor.flags.aspectRatioTag.value).toBe(4);
    expect(descriptor.horizontalActivePixels).toBe(1920);
    expect(descriptor.hBlankPx).toBe(280);
    expect(descriptor.hFrontPorchPx).toBe(88);
    expect(descriptor.hSyncWidthPx).toBe(44);
    expect(descriptor.hSyncPolarity).toBe('positive');
    expect(descriptor.verticalActiveLines).toBe(1080);
    expect(descriptor.vBlankLines).toBe(45);
    expect(descriptor.vFrontPorchLines).toBe(4);
    expect(descriptor.vSyncWidthLines).toBe(5);
    expect(descriptor.vSyncPolarity).toBe('negative');
  });
});
