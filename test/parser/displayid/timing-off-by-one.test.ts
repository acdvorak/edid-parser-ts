import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
  parseType5ShortTimingBlock,
} from '#src/parser/displayid/type-5-timing-short';
import {
  DISPLAYID_TYPE_6_DETAILED_TIMING_TAG,
  parseType6DetailedTimingBlock,
} from '#src/parser/displayid/type-6-timing-detailed';
import {
  DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
  parseType7DetailedTimingBlock,
} from '#src/parser/displayid/type-7-timing-detailed';
import {
  DISPLAYID_TYPE_9_FORMULA_TIMING_TAG,
  parseType9FormulaTimingBlock,
} from '#src/parser/displayid/type-9-timing-formula';

describe('DisplayID timing 1-based field decoding', () => {
  it('decodes Type V 00 00h active dimensions as 1', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
      0x00,
      0x07,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
    ]);

    const block = parseType5ShortTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.horizontalActivePixels).toBe(1);
    expect(descriptor.verticalActiveLines).toBe(1);
    expect(descriptor.refreshRateHz).toBe(1);
  });

  it('decodes Type VI 00-encoded ranges as minimum 1', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_6_DETAILED_TIMING_TAG,
      0x00,
      0x0e,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
    ]);

    const block = parseType6DetailedTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.pixelClockMPps).toBe(0.001);
    expect(descriptor.horizontalActivePixels).toBe(1);
    expect(descriptor.verticalActiveLines).toBe(1);
    expect(descriptor.hBlankPx).toBe(1);
    expect(descriptor.hFrontPorchPx).toBe(1);
    expect(descriptor.hSyncWidthPx).toBe(1);
    expect(descriptor.vBlankLines).toBe(1);
    expect(descriptor.vFrontPorchLines).toBe(1);
    expect(descriptor.vSyncWidthLines).toBe(1);
  });

  it('decodes Type VII 00-encoded ranges as minimum 1', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
      0x00,
      0x14,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
    ]);

    const block = parseType7DetailedTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.pixelClockKHz).toBe(1);
    expect(descriptor.horizontalActivePixels).toBe(1);
    expect(descriptor.horizontalBlankPixels).toBe(1);
    expect(descriptor.horizontalFrontPorchPixels).toBe(1);
    expect(descriptor.horizontalSyncWidthPixels).toBe(1);
    expect(descriptor.verticalActiveLines).toBe(1);
    expect(descriptor.verticalBlankLines).toBe(1);
    expect(descriptor.verticalFrontPorchLines).toBe(1);
    expect(descriptor.verticalSyncWidthLines).toBe(1);
  });

  it('decodes Type IX raw 0 refresh as 1Hz and raw active fields as 1', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_9_FORMULA_TIMING_TAG,
      0x00,
      0x06,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
    ]);

    const block = parseType9FormulaTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.horizontalActivePixels).toBe(1);
    expect(descriptor.verticalActiveLines).toBe(1);
    expect(descriptor.refreshRateRaw).toBe(0);
    expect(descriptor.refreshRateHz).toBe(1);
  });
});
