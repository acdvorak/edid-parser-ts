import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_6_DETAILED_TIMING_TAG,
  parseType6DetailedTimingBlock,
} from '../../../src/parser/displayid';

describe('parseType6DetailedTimingBlock', () => {
  it('parses one type vi descriptor with aspect/size fields', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_6_DETAILED_TIMING_TAG,
      0x00,
      17,
      0x40,
      0x0d,
      0xc3,
      0xff,
      0x8e,
      0x6f,
      0x08,
      0x2f,
      0x2f,
      0x20,
      0x1f,
      0x59,
      0x07,
      0x49,
      0x80,
      0x1b,
      0x22,
    ]);

    const block = parseType6DetailedTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.descriptorLength).toBe(17);
    expect(descriptor.pixelClockMPps).toBe(200);
    expect(descriptor.flags.isPreferred).toBe(true);
    expect(descriptor.flags.includesAspectAndSize).toBe(true);
    expect(descriptor.flags.stereoSupport).toBe(2);
    expect(descriptor.flags.hSyncPolarity).toBe('positive');
    expect(descriptor.flags.vSyncPolarity).toBe('negative');
    expect(descriptor.horizontalActivePixels).toBe(3840);
    expect(descriptor.hBlankPx).toBe(560);
    expect(descriptor.hFrontPorchPx).toBe(48);
    expect(descriptor.hSyncWidthPx).toBe(32);
    expect(descriptor.verticalActiveLines).toBe(2160);
    expect(descriptor.vBlankLines).toBe(90);
    expect(descriptor.vFrontPorchLines).toBe(8);
    expect(descriptor.vSyncWidthLines).toBe(10);
    expect(descriptor.aspectAndSize?.aspectMultiplier).toBe(0x80);
    expect(descriptor.aspectAndSize?.aspectRatioValue).toBe(1.5);
    expect(descriptor.aspectAndSize?.verticalImageBaseSizeMm).toBe(540);
    expect(descriptor.aspectAndSize?.sizeMultiplier).toBe(3);
    expect(descriptor.aspectAndSize?.verticalImageSizeMm).toBe(1620);
  });
});
