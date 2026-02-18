import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_2_DETAILED_TIMING_TAG,
  parseType2DetailedTimingBlock,
} from '../../../src/parser/displayid';

describe('parseType2DetailedTimingBlock', () => {
  it('parses one type ii detailed timing descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_2_DETAILED_TIMING_TAG,
      0x00,
      11,
      0x10,
      0x27,
      0x00,
      0xbc,
      0xa9,
      0x13,
      0x34,
      0xff,
      0x02,
      0x1b,
      0x24,
    ]);

    const block = parseType2DetailedTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.pixelClockMPps).toBe(1);
    expect(descriptor.flags.isPreferred).toBe(true);
    expect(descriptor.flags.isInterlaced).toBe(true);
    expect(descriptor.flags.hSyncPolarity).toBe('positive');
    expect(descriptor.flags.vSyncPolarity).toBe('positive');
    expect(descriptor.horizontalActivePixels).toBe(1360);
    expect(descriptor.hBlankPx).toBe(160);
    expect(descriptor.hFrontPorchPx).toBe(32);
    expect(descriptor.hSyncWidthPx).toBe(40);
    expect(descriptor.verticalActiveLines).toBe(768);
    expect(descriptor.vBlankLines).toBe(28);
    expect(descriptor.vFrontPorchLines).toBe(3);
    expect(descriptor.vSyncWidthLines).toBe(5);
  });
});
