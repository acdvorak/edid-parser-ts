import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_DISPLAY_PARAMS_TAG,
  parseDisplayParamsBlock,
} from '#src/parser/displayid';

describe('parseDisplayParamsBlock', () => {
  it('parses dimensions, pixel counts, chromaticity, luminance, depth, and gamma', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DISPLAY_PARAMS_TAG,
      0x82,
      0x1d,
      0x58,
      0x02,
      0x54,
      0x01,
      0x00,
      0x0f,
      0x70,
      0x08,
      0x4b,
      0x23,
      0xc1,
      0xab,
      0x00,
      0x00,
      0x00,
      0xff,
      0x1f,
      0x00,
      0x00,
      0x08,
      0x40,
      0x00,
      0x3c,
      0x00,
      0x80,
      0x01,
      0x80,
      0x12,
      120,
    ]);

    const block = parseDisplayParamsBlock(bytes);

    expect(block.tag).toBe(DISPLAYID_DISPLAY_PARAMS_TAG);
    expect(block.revision).toBe(2);
    expect(block.imageSizeMultiplier).toBe(1);
    expect(block.horizontalImageSizeMm).toBe(600);
    expect(block.verticalImageSizeMm).toBe(340);
    expect(block.nativeHorizontalPixelCount).toBe(3840);
    expect(block.nativeVerticalPixelCount).toBe(2160);
    expect(block.scanOrientation.value).toBe(3);
    expect(block.luminanceInformation.value).toBe(1);
    expect(block.colorInformationUsesCie1976UvPrime).toBe(true);
    expect(block.audioSpeakersIntegrated).toBe(true);
    expect(block.primary1.x12).toBe(0x123);
    expect(block.primary1.y12).toBe(0xabc);
    expect(block.nativeMaxLuminanceFullCoverage.cdM2).toBe(1);
    expect(block.nativeMaxLuminance10PercentRect.isNegativeZeroNoData).toBe(
      true,
    );
    expect(block.nativeMinLuminance.isReservedNegative).toBe(true);
    expect(block.nativeColorDepth).toEqual({ value: 2, name: 'bpc_8' });
    expect(block.displayDeviceTechnology.value).toBe(1);
    expect(block.nativeGammaEotf.gamma).toBe(2.2);
  });

  it('throws on wrong tag', () => {
    const bytes = new Uint8Array(0x20);
    bytes[0] = 0x00;

    expect(() => parseDisplayParamsBlock(bytes)).toThrow(/expected tag 0x21/i);
  });
});
