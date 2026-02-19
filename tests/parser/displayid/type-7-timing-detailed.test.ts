import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
  parseType7DetailedTimingBlock,
} from '../../../src/parser/displayid';
import type { AspectRatioKind } from '../../../src/parser/displayid/aggregate-displayid-data';

describe('parseType7DetailedTimingBlock', () => {
  it('parses one type vii detailed timing descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
      0x00,
      20,
      0xc0,
      0x27,
      0x09,
      0xa4,
      0xff,
      0x0e,
      0x2f,
      0x02,
      0x57,
      0x80,
      0x2b,
      0x00,
      0x6f,
      0x08,
      0x59,
      0x00,
      0x03,
      0x00,
      0x04,
      0x00,
    ]);

    const block = parseType7DetailedTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(block.revision).toBe(0);
    expect(descriptor.pixelClockKHz).toBe(600000);
    expect(descriptor.aspectRatio.name).toBe<AspectRatioKind>('ratio_16_9');
    expect(descriptor.isInterlaced).toBe(false);
    expect(descriptor.stereo3dSupport.value).toBe(1);
    expect(descriptor.isPreferred).toBe(true);
    expect(descriptor.horizontalActivePixels).toBe(3840);
    expect(descriptor.horizontalBlankPixels).toBe(560);
    expect(descriptor.horizontalFrontPorchPixels).toBe(88);
    expect(descriptor.horizontalSyncWidthPixels).toBe(44);
    expect(descriptor.horizontalSyncPolarityPositive).toBe(true);
    expect(descriptor.verticalActiveLines).toBe(2160);
    expect(descriptor.verticalBlankLines).toBe(90);
    expect(descriptor.verticalFrontPorchLines).toBe(4);
    expect(descriptor.verticalSyncWidthLines).toBe(5);
    expect(descriptor.verticalSyncPolarityPositive).toBe(false);
  });
});
