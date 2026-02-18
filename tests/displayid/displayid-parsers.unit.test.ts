import { describe, expect, it } from 'vitest';

import {
  ColorCoordinateSystem,
  ColorProductionMode,
  DISPLAYID_COLOR_CHARACTERISTICS_TAG,
  DISPLAYID_CTA_861_TAG,
  DISPLAYID_DISPLAY_INTERFACE_DATA_TAG,
  DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG,
  DISPLAYID_DISPLAY_PARAMS_TAG,
  DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
  DISPLAYID_PRODUCT_ID_TAG,
  DISPLAYID_TYPE_1_DETAILED_TIMING_TAG,
  DISPLAYID_TYPE_2_DETAILED_TIMING_TAG,
  DISPLAYID_TYPE_3_SHORT_TIMING_TAG,
  DISPLAYID_TYPE_4_SHORT_TIMING_TAG,
  DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
  DISPLAYID_TYPE_6_DETAILED_TIMING_TAG,
  DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
  DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG,
  DISPLAYID_TYPE_9_FORMULA_TIMING_TAG,
  parseColorCharacteristicsBlock,
  parseCta861DisplayIdBlock,
  parseDisplayInterfaceBlock,
  parseDisplayInterfaceFeaturesBlock,
  parseDisplayParamsBlock,
  parseDynamicVideoTimingsBlock,
  parseProductIdBlock,
  parseType1DetailedTimingBlock,
  parseType2DetailedTimingBlock,
  parseType3ShortTimingBlock,
  parseType4ShortTimingBlock,
  parseType5ShortTimingBlock,
  parseType6DetailedTimingBlock,
  parseType7DetailedTimingBlock,
  parseType8EnumeratedTimingBlock,
  parseType9FormulaTimingBlock,
  pixelClockMPsFromKHz,
} from '../../src/parser/displayid';

describe('parseProductIdBlock', () => {
  it('parses product id, manufacture date, serial, and name', () => {
    const bytes = new Uint8Array([
      DISPLAYID_PRODUCT_ID_TAG,
      0x01,
      0x11,
      0x00,
      0x1a,
      0x2b,
      0x34,
      0x12,
      0x78,
      0x56,
      0x34,
      0x12,
      0x20,
      0x19,
      0x05,
      0x50,
      0x41,
      0x4e,
      0x45,
      0x4c,
    ]);

    const block = parseProductIdBlock(bytes);

    expect(block.kind).toBe('product_identification');
    expect(block.tag).toBe(DISPLAYID_PRODUCT_ID_TAG);
    expect(block.revision).toBe(1);
    expect(block.ouiString).toBe('00-1A-2B');
    expect(block.productIdCodeLe).toBe(0x1234);
    expect(block.serialNumberLe).toBe(0x12345678);
    expect(block.manufactureWeek).toBe(32);
    expect(block.manufactureYear).toBe(2025);
    expect(block.productNameAscii).toBe('PANEL');
  });

  it('drops implausible far-future model year', () => {
    const bytes = new Uint8Array([
      DISPLAYID_PRODUCT_ID_TAG,
      0x00,
      0x0c,
      0xaa,
      0xbb,
      0xcc,
      0x01,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0xff,
      0x7f,
      0x00,
    ]);

    const block = parseProductIdBlock(bytes);

    expect(block.manufactureYear).toBeUndefined();
    expect(block.manufactureWeek).toBeUndefined();
    expect(block.serialNumberLe).toBeUndefined();
  });
});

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
    expect(block.nativeColorDepth.value).toBe(2);
    expect(block.displayDeviceTechnology.value).toBe(1);
    expect(block.nativeGammaEotf.gamma).toBe(2.2);
  });

  it('throws on wrong tag', () => {
    const bytes = new Uint8Array(0x20);
    bytes[0] = 0x00;

    expect(() => parseDisplayParamsBlock(bytes)).toThrow(/expected tag 0x21/i);
  });
});

describe('parseColorCharacteristicsBlock', () => {
  it('parses explicit primaries and white points in xy mode', () => {
    const bytes = new Uint8Array([
      DISPLAYID_COLOR_CHARACTERISTICS_TAG,
      0x19,
      0x0a,
      0xa1,
      0x00,
      0x01,
      0x20,
      0x00,
      0x03,
      0x40,
      0x55,
      0x65,
      0x66,
    ]);

    const block = parseColorCharacteristicsBlock(bytes);

    expect(block.revision).toBe(1);
    expect(block.coordinateSystem).toBe(ColorCoordinateSystem.xy1931);
    expect(block.transferCharacteristicId).toBe(3);
    expect(block.colorProduction).toBe(ColorProductionMode.temporal);
    expect(block.numPrimaries).toBe(2);
    expect(block.numWhitePoints).toBe(1);
    expect(block.primaries).toHaveLength(2);
    expect(block.whitePoints).toHaveLength(1);
    expect(block.primaries?.[0]?.x_or_u.raw12).toBe(0x100);
    expect(block.primaries?.[0]?.y_or_v.raw12).toBe(0x200);
    expect(block.whitePoints[0]?.x_or_u.raw12).toBe(0x555);
    expect(block.whitePoints[0]?.y_or_v.raw12).toBe(0x666);
  });

  it('parses standard color space when primary count is zero', () => {
    const bytes = new Uint8Array([
      DISPLAYID_COLOR_CHARACTERISTICS_TAG,
      0x40,
      0x05,
      0x01,
      0x04,
      0x00,
      0x00,
      0x00,
    ]);

    const block = parseColorCharacteristicsBlock(bytes);

    expect(block.coordinateSystem).toBe(ColorCoordinateSystem.uv1976);
    expect(block.numPrimaries).toBe(0);
    expect(block.standardColorSpaceId?.name).toBe('dci_p3');
    expect(block.primaries).toBeUndefined();
    expect(block.whitePoints).toHaveLength(1);
  });
});

describe('parseDisplayInterfaceBlock', () => {
  it('parses LVDS interface attributes and depth bitfields', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DISPLAY_INTERFACE_DATA_TAG,
      0x00,
      0x0a,
      0x12,
      0x31,
      0x07,
      0x08,
      0x11,
      0x01,
      0x23,
      0x99,
      0xba,
      0xd7,
    ]);

    const block = parseDisplayInterfaceBlock(bytes);

    expect(block.revision).toBe(0);
    expect(block.physicalInterfaceType.name).toBe('lvds_generic');
    expect(block.linkCountOrSubtype).toBe(2);
    expect(block.interfaceStandardVersion).toBe(3);
    expect(block.interfaceStandardRevision).toBe(1);
    expect(block.colorDepthRgb.bpc6).toBe(true);
    expect(block.colorDepthRgb.bpc10).toBe(true);
    expect(block.colorDepthYcbcr444.bpc12).toBe(true);
    expect(block.colorDepthYcbcr422.bpc8).toBe(true);
    expect(block.colorDepthYcbcr422.bpc16).toBe(true);
    expect(block.contentProtectionScheme.name).toBe('hdcp');
    expect(block.spreadSpectrumType).toBe(2);
    expect(block.spreadSpectrumPercent).toBe(0.9);
    expect(block.interfaceAttributes.kind).toBe('lvds_generic');
    if (block.interfaceAttributes.kind === 'lvds_generic') {
      expect(block.interfaceAttributes.colorMapping).toBe(1);
      expect(block.interfaceAttributes.supports2v8).toBe(true);
      expect(block.interfaceAttributes.supports5v).toBe(true);
      expect(block.interfaceAttributes.deMode).toBe(1);
      expect(block.interfaceAttributes.dePolarity).toBe(1);
      expect(block.interfaceAttributes.shiftClockDataStrobe).toBe(1);
    }
  });

  it('exposes analog subtype when physical interface is analog', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DISPLAY_INTERFACE_DATA_TAG,
      0x00,
      0x0a,
      0x01,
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

    const block = parseDisplayInterfaceBlock(bytes);

    expect(block.physicalInterfaceType.name).toBe('analog');
    expect(block.analogSubtype).toBe(1);
  });
});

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
    expect(block.standardColorSpaceEotfCombo1.bt2020St2084).toBe(true);
    expect(block.additionalCombinationCount).toBe(2);
    expect(block.additionalCombinations[0]?.colorSpace.name).toBe('bt_2020');
    expect(block.additionalCombinations[0]?.eotf.name).toBe('st_2084');
    expect(block.additionalCombinations[1]?.colorSpace.name).toBe('reserved');
    expect(block.additionalCombinations[1]?.eotf.name).toBe('hlg');
  });
});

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

describe('parseCta861DisplayIdBlock', () => {
  it('parses encapsulated CTA child blocks and offsets', () => {
    const bytes = new Uint8Array([
      DISPLAYID_CTA_861_TAG,
      0x04,
      0x06,
      0x43,
      0x11,
      0x22,
      0x33,
      0xe1,
      0x99,
    ]);

    const block = parseCta861DisplayIdBlock(bytes);

    expect(block.revision).toBe(4);
    expect(block.ctaBlocks).toHaveLength(2);
    expect(block.ctaBlocks[0]?.tag.value).toBe(2);
    expect(block.ctaBlocks[0]?.length).toBe(3);
    expect(Array.from(block.ctaBlocks[0]?.descriptors ?? [])).toEqual([
      0x11, 0x22, 0x33,
    ]);
    expect(block.ctaBlocks[0]?.byteOffset).toBe(3);
    expect(block.ctaBlocks[1]?.tag.value).toBe(7);
    expect(block.ctaBlocks[1]?.length).toBe(1);
    expect(block.ctaBlocks[1]?.byteOffset).toBe(7);
  });

  it('throws if a CTA child block overruns payload', () => {
    const bytes = new Uint8Array([
      DISPLAYID_CTA_861_TAG,
      0x00,
      0x04,
      0x45,
      0x11,
      0x22,
      0x33,
    ]);

    expect(() => parseCta861DisplayIdBlock(bytes)).toThrow(/overruns payload/i);
  });
});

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
    expect(descriptor.hActivePx).toBe(1920);
    expect(descriptor.hBlankPx).toBe(280);
    expect(descriptor.hFrontPorchPx).toBe(88);
    expect(descriptor.hSyncWidthPx).toBe(44);
    expect(descriptor.hSyncPolarity).toBe('positive');
    expect(descriptor.vActiveLines).toBe(1080);
    expect(descriptor.vBlankLines).toBe(45);
    expect(descriptor.vFrontPorchLines).toBe(4);
    expect(descriptor.vSyncWidthLines).toBe(5);
    expect(descriptor.vSyncPolarity).toBe('negative');
  });
});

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
    expect(descriptor.hActivePx).toBe(1360);
    expect(descriptor.hBlankPx).toBe(160);
    expect(descriptor.hFrontPorchPx).toBe(32);
    expect(descriptor.hSyncWidthPx).toBe(40);
    expect(descriptor.vActiveLines).toBe(768);
    expect(descriptor.vBlankLines).toBe(28);
    expect(descriptor.vFrontPorchLines).toBe(3);
    expect(descriptor.vSyncWidthLines).toBe(5);
  });
});

describe('parseType3ShortTimingBlock', () => {
  it('parses one type iii short timing descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_3_SHORT_TIMING_TAG,
      0x00,
      3,
      0x94,
      0xef,
      0xf7,
    ]);

    const block = parseType3ShortTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.options.isPreferred).toBe(true);
    expect(descriptor.options.formulaTag.value).toBe(1);
    expect(descriptor.options.aspectRatioTag.value).toBe(4);
    expect(descriptor.hActivePx).toBe(1920);
    expect(descriptor.isInterlaced).toBe(true);
    expect(descriptor.refreshRateHz).toBe(120);
  });
});

describe('parseType4ShortTimingBlock', () => {
  it('parses timing code type and code list', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_4_SHORT_TIMING_TAG,
      0x83,
      3,
      95,
      96,
      97,
    ]);

    const block = parseType4ShortTimingBlock(bytes);

    expect(block.revision).toBe(3);
    expect(block.timingCodeType.name).toBe('hdmi_vic');
    expect(block.descriptors.map((d) => d.timingCode)).toEqual([95, 96, 97]);
  });
});

describe('parseType5ShortTimingBlock', () => {
  it('parses one type v short timing descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
      0x00,
      7,
      0xb0,
      0x01,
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
    expect(descriptor.options.formulaTag.value).toBe(1);
    expect(descriptor.hActivePx).toBe(2560);
    expect(descriptor.vActiveLines).toBe(1440);
    expect(descriptor.refreshRateHz).toBe(144);
  });
});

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
    expect(descriptor.hActivePx).toBe(3840);
    expect(descriptor.hBlankPx).toBe(560);
    expect(descriptor.hFrontPorchPx).toBe(48);
    expect(descriptor.hSyncWidthPx).toBe(32);
    expect(descriptor.vActiveLines).toBe(2160);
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
    expect(descriptor.aspectRatio).toBe(4);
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

describe('parseType8EnumeratedTimingBlock', () => {
  it('parses one-byte timing code list', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG,
      0x42,
      2,
      16,
      97,
    ]);

    const block = parseType8EnumeratedTimingBlock(bytes);

    expect(block.revision).toBe(2);
    expect(block.timingCodeSize.name).toBe('one_byte');
    expect(block.timingCodeType.name).toBe('cta_vic');
    expect(block.timingCodes.map((c) => c.valueU8)).toEqual([16, 97]);
  });

  it('parses two-byte timing code list in little-endian', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG,
      0x08,
      4,
      0x34,
      0x12,
      0x78,
      0x56,
    ]);

    const block = parseType8EnumeratedTimingBlock(bytes);

    expect(block.timingCodeSize.name).toBe('two_byte');
    expect(block.timingCodes[0]?.valueU16LE).toBe(0x1234);
    expect(block.timingCodes[1]?.valueU16LE).toBe(0x5678);
  });
});

describe('parseType9FormulaTimingBlock', () => {
  it('parses one type ix formula descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_9_FORMULA_TIMING_TAG,
      0x00,
      6,
      0x32,
      0xff,
      0x09,
      0x9f,
      0x05,
      0x8f,
    ]);

    const block = parseType9FormulaTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(descriptor.algorithm.value).toBe(2);
    expect(descriptor.supportsVideoOptimizedRefreshRate).toBe(true);
    expect(descriptor.stereo3dSupport.value).toBe(1);
    expect(descriptor.horizontalActivePixels).toBe(2560);
    expect(descriptor.verticalActiveLines).toBe(1440);
    expect(descriptor.refreshRateRaw).toBe(143);
    expect(descriptor.refreshRateHz).toBe(144);
  });

  it('rejects invalid payload length', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_9_FORMULA_TIMING_TAG,
      0x00,
      5,
      0,
      0,
      0,
      0,
      0,
    ]);

    expect(() => parseType9FormulaTimingBlock(bytes)).toThrow(/payloadLength/i);
  });
});
