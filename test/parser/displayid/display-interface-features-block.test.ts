import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG,
  parseDisplayInterfaceFeaturesBlock,
} from '#src/parser/displayid';

describe('parseDisplayInterfaceFeaturesBlock', () => {
  it('parses color depths, audio rates, and additional color space/eotf combinations', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG,
      0x01,
      0x0b,
      0x3f,
      0x06,
      0x11,
      0x00,
      0x02,
      0xe0,
      0x41,
      0xaa,
      0xe2,
      0x68,
      0xf9,
    ]);

    const block = parseDisplayInterfaceFeaturesBlock(bytes);

    expect(block.revision).toBe(1);
    expect(block.payloadLength).toBe(0x0b);
    expect(block.rgbColorDepth.rgbOr444?.bpc6).toBe(true);
    expect(block.rgbColorDepth.rgbOr444?.bpc16).toBe(true);
    expect(block.ycbcr444ColorDepth.rgbOr444?.bpc10).toBe(true);
    expect(block.ycbcr422ColorDepth.ycbcr422Or420?.bpc8).toBe(true);
    expect(block.ycbcr422ColorDepth.ycbcr422Or420?.bpc16).toBe(true);
    expect(block.ycbcr420MinimumPixelRate.supportsAllModes).toBe(false);
    expect(block.ycbcr420MinimumPixelRate.minimumMegaPixelsPerSecond).toBe(
      148.5,
    );
    expect(block.audioSampleRates.hz32000).toBe(true);
    expect(block.audioSampleRates.hz44100).toBe(true);
    expect(block.audioSampleRates.hz48000).toBe(true);
    expect(block.standardColorSpaceEotfCombo1.srgb).toBe(true);
    expect(block.standardColorSpaceEotfCombo1.bt_2020_st_2084).toBe(true);
    expect(block.additionalCombinationCount).toBe(2);
    expect(block.additionalCombinations[0]?.colorSpace.name).toBe('bt_2020');
    expect(block.additionalCombinations[0]?.eotf.name).toBe('st_2084');
    expect(block.additionalCombinations[1]?.colorSpace.name).toBe('reserved');
    expect(block.additionalCombinations[1]?.eotf.name).toBe('hlg');
  });

  it.each([
    [8, 0],
    [9, 1],
  ])(
    'rejects payload length %i with combination count %i even when more bytes follow',
    (payloadLength, combinationCount) => {
      const start = 1;
      const bytes = new Uint8Array(start + 14);
      bytes.set(
        [DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG, 0, payloadLength],
        start,
      );
      bytes[start + 11] = combinationCount;

      expect(() => parseDisplayInterfaceFeaturesBlock(bytes, start)).toThrow(
        RangeError,
      );
    },
  );
});
