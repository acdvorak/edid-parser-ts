import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import type {
  ColorCharacteristicsBlock,
  DeviceTechnologyEnum,
  DisplayParamsBlock,
  LuminanceInfoEnum,
  NativeColorDepthEnum,
  ProductIdBlock,
  ScanOrientationEnum,
} from '../src/parser/displayid';
import { parseEdid } from '../src/parser/parser-core';
import type {
  DisplayIdAdaptiveSyncDataBlock,
  DisplayIdCta861DataBlock,
  DisplayIdDisplayInterfaceDataBlock,
  DisplayIdDisplayInterfaceFeaturesDataBlock,
  DisplayIdDynamicVideoTimingRangeLimitsDataBlock,
  DisplayIdTimingDataBlock,
  ExtendedTagDataBlock,
  VendorDataBlock,
} from '../src/parser/parser-types';
import type { NameOf } from '../src/util/enums';

import { LG_31MU97_BYTES, SAMSUNG_ODYSSEY_G75F_BYTES } from './edid-test-data';

function loadEdidBytesFromDecodedDump(relativePath: string): Uint8ClampedArray {
  const text = readFileSync(relativePath, 'utf8');
  const hexSection = text.split('----------------')[0] ?? '';
  const matches = hexSection.match(/\b[0-9a-fA-F]{2}\b/g);
  const bytes = matches ? matches.map((hex) => Number.parseInt(hex, 16)) : [];
  return new Uint8ClampedArray(bytes);
}

function patchAmdVsdbRefreshRange(
  bytes: Uint8ClampedArray,
  minRefreshRateHz: number,
  maxRefreshRateHz: number,
): Uint8ClampedArray {
  const patched = new Uint8ClampedArray(bytes);
  let patchedPayloadCount = 0;

  for (let index = 0; index <= patched.length - 7; index++) {
    if (
      patched[index] === 0x1a &&
      patched[index + 1] === 0x00 &&
      patched[index + 2] === 0x00 &&
      patched[index + 3] === 0x03 &&
      patched[index + 4] === 0x01
    ) {
      patched[index + 5] = minRefreshRateHz;
      patched[index + 6] = maxRefreshRateHz;
      patchedPayloadCount++;
    }
  }

  if (patchedPayloadCount === 0) {
    throw new Error('Expected at least one AMD CTA VSDB payload to patch.');
  }

  return patched;
}

function isTimingType1Block(
  block: unknown,
): block is DisplayIdTimingDataBlock & { blockType: 'video_timing_type_1' } {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'video_timing_type_1'
  );
}

function isDynamicRangeBlock(
  block: unknown,
): block is DisplayIdDynamicVideoTimingRangeLimitsDataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'dynamic_video_timing_range_limits'
  );
}

function isDisplayInterfaceBlock(
  block: unknown,
): block is DisplayIdDisplayInterfaceDataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'display_interface'
  );
}

function isColorCharacteristicsBlock(
  block: unknown,
): block is ColorCharacteristicsBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'color_characteristics'
  );
}

function isDisplayInterfaceFeaturesBlock(
  block: unknown,
): block is DisplayIdDisplayInterfaceFeaturesDataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'display_interface_features'
  );
}

function isProductIdentificationBlock(block: unknown): block is ProductIdBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'product_identification'
  );
}

function isDisplayParametersBlock(block: unknown): block is DisplayParamsBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'display_parameters'
  );
}

function isCta861Block(block: unknown): block is DisplayIdCta861DataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'cta_861'
  );
}

function isExtendedTagDataBlock(block: unknown): block is ExtendedTagDataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'tag' in block &&
    typeof block.tag === 'object' &&
    block.tag !== null &&
    'value' in block.tag &&
    block.tag.value === 7
  );
}

function isVendorDataBlock(block: unknown): block is VendorDataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'tag' in block &&
    typeof block.tag === 'object' &&
    block.tag !== null &&
    'value' in block.tag &&
    block.tag.value === 3
  );
}

function getExtendedTagValue(block: ExtendedTagDataBlock): number | undefined {
  if (typeof block.extendedTag === 'number') {
    return block.extendedTag;
  }
  return block.extendedTag?.value;
}

function isAdaptiveSyncBlock(
  block: unknown,
): block is DisplayIdAdaptiveSyncDataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'adaptive_sync'
  );
}

describe('DisplayID Parsing', () => {
  it('parses DisplayID 1.1 timing data blocks', () => {
    const parsed = parseEdid(LG_31MU97_BYTES);
    const extension = parsed.extensions.find(
      (ext) => ext.extensionType === 'displayid' && ext.displayId !== undefined,
    );

    expect(extension).toBeDefined();
    if (!extension) {
      throw new Error('Expected a DisplayID extension block.');
    }
    expect(extension.displayId?.displayProductTypeCode).toBe(0x06);
    expect(extension.displayId?.displayProductTypeLabel).toBe(
      'direct_drive_monitor',
    );

    const timingBlock =
      extension.displayId?.dataBlocks.find(isTimingType1Block);
    expect(timingBlock?.blockType).toBe('video_timing_type_1');
    if (!timingBlock) {
      throw new Error('Expected a DisplayID Type 1 timing block.');
    }

    expect(timingBlock.detailedTimings.length).toBe(2);
    expect(timingBlock.detailedTimings[0]?.horizontalActivePixels).toBe(4096);
    expect(timingBlock.detailedTimings[0]?.verticalActivePixels).toBe(2160);
    expect(timingBlock.detailedTimings[0]?.horizontalSyncOffsetPixels).toBe(8);
    expect(timingBlock.detailedTimings[0]?.horizontalSyncPulsePixels).toBe(32);
    expect(timingBlock.detailedTimings[0]?.verticalSyncOffset).toBe(48);
    expect(timingBlock.detailedTimings[0]?.verticalSyncPulseLineCount).toBe(8);
    expect(timingBlock.detailedTimings[0]?.isPreferredTiming).toBe(true);
    expect(extension.dtds.length).toBe(2);
  });

  it('parses DisplayID 1.2 dynamic timing range limits', () => {
    const bytes = loadEdidBytesFromDecodedDump(
      'submodules/linuxhw-edid/Digital/Samsung/SAM7475/C879FAA9A4A1',
    );
    const parsed = parseEdid(bytes);
    const dataBlocks = parsed.extensions.flatMap(
      (ext) => ext.displayId?.dataBlocks ?? [],
    );
    const rangeBlock = dataBlocks.find(isDynamicRangeBlock);

    expect(rangeBlock?.blockType).toBe('dynamic_video_timing_range_limits');
    if (!rangeBlock) {
      throw new Error(
        'Expected a DisplayID dynamic timing range limits block.',
      );
    }

    expect(rangeBlock.minPixelClockKhz).toBe(25000);
    expect(rangeBlock.maxVerticalRefreshRateHz).toBe(240);
    expect(rangeBlock.minVerticalRefreshRateHz).toBe(48);
    expect(rangeBlock.supportsSeamlessDynamicVideoTiming).toBe(false);
  });

  it('parses DisplayID 1.3 display interface and color characteristics blocks', () => {
    const bytes = loadEdidBytesFromDecodedDump(
      'submodules/linuxhw-edid/Digital/ViewSonic/VSC2E3B/7A940FEC0AD7',
    );
    const parsed = parseEdid(bytes);
    const extension = parsed.extensions.find(
      (ext) => ext.extensionType === 'displayid' && ext.displayId !== undefined,
    );

    expect(extension?.displayId?.displayProductTypeLabel).toBe(
      'standalone_display_device',
    );

    const interfaceBlock = extension?.displayId?.dataBlocks.find(
      isDisplayInterfaceBlock,
    );
    expect(interfaceBlock?.blockType).toBe('display_interface');
    if (!interfaceBlock) {
      throw new Error('Expected a DisplayID display interface block.');
    }

    expect(interfaceBlock.interfaceTypeLabel).toBe('displayport');
    expect(interfaceBlock.numberOfLinks).toBe(4);
    expect(interfaceBlock.interfaceVersionMajor).toBe(1);
    expect(interfaceBlock.interfaceVersionMinor).toBe(4);

    const colorBlock = extension?.displayId?.dataBlocks.find(
      isColorCharacteristicsBlock,
    );
    expect(colorBlock?.blockType).toBe('color_characteristics');
    if (!colorBlock) {
      throw new Error('Expected a DisplayID color characteristics block.');
    }

    expect(colorBlock.primaries?.[0]?.x_or_u.value).toBeCloseTo(0.6858, 3);
    expect(colorBlock.primaries?.[0]?.y_or_v.value).toBeCloseTo(0.3059, 3);
    expect(colorBlock.whitePoints[0]?.x_or_u.value).toBeCloseTo(0.3127, 3);
    expect(colorBlock.whitePoints[0]?.y_or_v.value).toBeCloseTo(0.3291, 3);
  });

  it('parses DisplayID 2.0 CTA sub-extensions and adaptive-sync', () => {
    const bytes = loadEdidBytesFromDecodedDump(
      'submodules/linuxhw-edid/Digital/Samsung/SDC421F/59C2CC30F47A',
    );
    const parsed = parseEdid(bytes);

    const productBlock = parsed.extensions
      .flatMap((ext) => ext.displayId?.dataBlocks ?? [])
      .find(isProductIdentificationBlock);
    expect(productBlock?.blockType).toBe('product_identification');
    if (!productBlock) {
      throw new Error('Expected a DisplayID product identification block.');
    }

    expect(productBlock.productIdCodeLe).toBe(16927);
    expect(productBlock.manufactureYear).toBe(2024);
    expect(productBlock.ouiString).toBe('00-12-FB');

    const parametersBlock = parsed.extensions
      .flatMap((ext) => ext.displayId?.dataBlocks ?? [])
      .find(isDisplayParametersBlock);
    expect(parametersBlock?.blockType).toBe('display_parameters');
    if (!parametersBlock) {
      throw new Error('Expected a DisplayID display parameters block.');
    }

    expect(parametersBlock.nativeHorizontalPixelCount).toBe(3200);
    expect(parametersBlock.nativeVerticalPixelCount).toBe(2000);
    expect(parametersBlock.horizontalImageSizeMm).toBeCloseTo(344.4, 1);
    expect(parametersBlock.verticalImageSizeMm).toBeCloseTo(215.3, 1);

    const adaptiveSyncBlock = parsed.extensions
      .flatMap((ext) => ext.displayId?.dataBlocks ?? [])
      .find(isAdaptiveSyncBlock);
    expect(adaptiveSyncBlock?.blockType).toBe('adaptive_sync');
    if (!adaptiveSyncBlock) {
      throw new Error('Expected a DisplayID adaptive-sync block.');
    }

    expect(adaptiveSyncBlock.descriptors[0]?.minRefreshRateHz).toBe(40);
    expect(adaptiveSyncBlock.descriptors[0]?.maxRefreshRateHz).toBe(120);

    expect(parsed.featureSupport.supportsHDR10).toBe(true);
    expect(parsed.featureSupport.supportsVRR).toBe(true);
    expect(parsed.featureSupport.minVrrHz).toBe(40);
    expect(parsed.featureSupport.maxVrrHz).toBe(120);
    expect(parsed.featureSupport.maxInputSignalBitDepth).toBe(10);
    expect(parsed.featureSupport.colorGamuts).toContain('rec_2020');
  });

  it('omits implausible DisplayID product year', () => {
    const bytes = loadEdidBytesFromDecodedDump(
      'submodules/linuxhw-edid/Digital/Samsung/SDC41B6/529300E32015',
    );
    const parsed = parseEdid(bytes);

    expect(parsed.productInfo.manufactureYear).toBe(2024);

    const productBlock = parsed.extensions
      .flatMap((ext) => ext.displayId?.dataBlocks ?? [])
      .find(isProductIdentificationBlock);
    expect(productBlock?.blockType).toBe('product_identification');
    if (!productBlock) {
      throw new Error('Expected a DisplayID product identification block.');
    }

    expect(productBlock.manufactureYear).toBe(undefined);
  });

  it('parses DisplayID 2.0 product identification and dynamic timing fields', () => {
    const bytes = loadEdidBytesFromDecodedDump(
      'submodules/linuxhw-edid/Digital/LG Display/LGD0784/54A5877CA461',
    );
    const parsed = parseEdid(bytes);
    const dataBlocks = parsed.extensions.flatMap(
      (ext) => ext.displayId?.dataBlocks ?? [],
    );

    const productBlock = dataBlocks.find(isProductIdentificationBlock);
    expect(productBlock?.blockType).toBe('product_identification');
    if (!productBlock) {
      throw new Error('Expected a DisplayID product identification block.');
    }

    expect(productBlock.ouiString).toBe('3C-E6-24');
    expect(productBlock.productIdCodeLe).toBe(1924);
    expect(productBlock.manufactureYear).toBe(2023);
    expect(productBlock.productNameAscii).toBe('160WQG');

    const dynamicRangeBlock = dataBlocks.find(isDynamicRangeBlock);
    expect(dynamicRangeBlock?.blockType).toBe(
      'dynamic_video_timing_range_limits',
    );
    if (!dynamicRangeBlock) {
      throw new Error(
        'Expected a DisplayID dynamic timing range limits data block.',
      );
    }

    expect(dynamicRangeBlock.minPixelClockKhz).toBe(1175040);
    expect(dynamicRangeBlock.maxPixelClockKhz).toBe(1175040);
    expect(dynamicRangeBlock.minVerticalRefreshRateHz).toBe(60);
    expect(dynamicRangeBlock.maxVerticalRefreshRateHz).toBe(240);
    expect(dynamicRangeBlock.supportsSeamlessDynamicVideoTiming).toBe(true);
  });

  it('parses DisplayID 2.0 display parameters, adaptive-sync, and AMD CTA vendor fields', () => {
    const bytes = loadEdidBytesFromDecodedDump(
      'submodules/linuxhw-edid/Digital/BOE/BOE0D54/BAF8815FA834',
    );
    const parsed = parseEdid(bytes);
    const dataBlocks = parsed.extensions.flatMap(
      (ext) => ext.displayId?.dataBlocks ?? [],
    );

    const parametersBlock = dataBlocks.find(isDisplayParametersBlock);
    expect(parametersBlock?.blockType).toBe('display_parameters');
    if (!parametersBlock) {
      throw new Error('Expected a DisplayID display parameters block.');
    }

    expect(parametersBlock.horizontalImageSizeMm).toBeCloseTo(387.8, 1);
    expect(parametersBlock.verticalImageSizeMm).toBeCloseTo(242.4, 1);
    expect(parametersBlock.nativeHorizontalPixelCount).toBe(3840);
    expect(parametersBlock.nativeVerticalPixelCount).toBe(2400);
    expect(parametersBlock.scanOrientation.name).toBe<
      NameOf<typeof ScanOrientationEnum>
    >('left_to_right_top_to_bottom');
    expect(parametersBlock.luminanceInformation.name).toBe<
      NameOf<typeof LuminanceInfoEnum>
    >('guidance_for_source_device');
    expect(parametersBlock.colorInformationUsesCie1976UvPrime).toBe(false);
    expect(parametersBlock.audioSpeakersIntegrated).toBe(false);
    expect(parametersBlock.nativeMaxLuminanceFullCoverage.cdM2).toBeCloseTo(
      500,
      3,
    );
    expect(parametersBlock.nativeMaxLuminance10PercentRect.cdM2).toBeCloseTo(
      500,
      3,
    );
    expect(parametersBlock.nativeMinLuminance.cdM2).toBeCloseTo(0.416016, 5);
    expect(parametersBlock.nativeColorDepth.name).toBe<
      NameOf<typeof NativeColorDepthEnum>
    >('bpc_10');
    expect(parametersBlock.displayDeviceTechnology.name).toBe<
      NameOf<typeof DeviceTechnologyEnum>
    >('active_matrix_lcd');
    expect(parametersBlock.nativeGammaEotf.gamma).toBeCloseTo(2.2, 2);

    const adaptiveSyncBlock = dataBlocks.find(isAdaptiveSyncBlock);
    expect(adaptiveSyncBlock?.blockType).toBe('adaptive_sync');
    if (!adaptiveSyncBlock) {
      throw new Error('Expected a DisplayID adaptive-sync block.');
    }
    expect(adaptiveSyncBlock.descriptors[1]?.minRefreshRateHz).toBe(48);
    expect(adaptiveSyncBlock.descriptors[1]?.maxRefreshRateHz).toBe(120);

    const ctaBlock = dataBlocks.find(isCta861Block);
    expect(ctaBlock?.blockType).toBe('cta_861');
    if (!ctaBlock) {
      throw new Error('Expected a DisplayID CTA-861 block.');
    }

    const amdVendorBlock = ctaBlock.ctaDataBlocks
      .filter(isVendorDataBlock)
      .find((block) => block.ieeeOui === 0x00001a);
    expect(amdVendorBlock?.ieeeOui).toBe(0x00001a);
    if (!amdVendorBlock) {
      throw new Error('Expected an AMD CTA vendor block.');
    }

    expect(amdVendorBlock.amdVersionString).toBe('3.1');
    expect(amdVendorBlock.amdMinRefreshRateHz).toBe(48);
    expect(amdVendorBlock.amdMaxRefreshRateHz).toBe(240);
    expect(amdVendorBlock.amdFlags1x).toBe(0x00);
    expect(amdVendorBlock.amdFlags2x).toBe(0x00);
    expect(amdVendorBlock.amdMaximumLuminanceCode).toBe(106);
    expect(amdVendorBlock.amdMaximumLuminanceCdPerM2).toBeCloseTo(496.743, 3);
    expect(amdVendorBlock.amdMinimumLuminanceCode).toBe(74);
    expect(amdVendorBlock.amdMinimumLuminanceCdPerM2).toBeCloseTo(0.418, 3);

    expect(parsed.featureSupport.supportsVRR).toBe(true);
    expect(parsed.featureSupport.minVrrHz).toBe(48);
    expect(parsed.featureSupport.maxVrrHz).toBe(240);
  });

  it('accumulates AMD min/max refresh rates into top-level featureSupport VRR range', () => {
    const bytes = loadEdidBytesFromDecodedDump(
      'submodules/linuxhw-edid/Digital/BOE/BOE0D54/BAF8815FA834',
    );
    const patched = patchAmdVsdbRefreshRange(bytes, 30, 250);
    const parsed = parseEdid(patched);

    expect(parsed.featureSupport.supportsVRR).toBe(true);
    expect(parsed.featureSupport.minVrrHz).toBe(30);
    expect(parsed.featureSupport.maxVrrHz).toBe(250);
  });

  it('parses DisplayID 2.0 interface-features color/EOTF combinations and CTA HDR luminance values', () => {
    const bytes = loadEdidBytesFromDecodedDump(
      'submodules/linuxhw-edid/Digital/Samsung/SDC420C/B4CD64030370',
    );
    const parsed = parseEdid(bytes);
    const dataBlocks = parsed.extensions.flatMap(
      (ext) => ext.displayId?.dataBlocks ?? [],
    );

    const interfaceFeaturesBlock = dataBlocks.find(
      isDisplayInterfaceFeaturesBlock,
    );
    expect(interfaceFeaturesBlock?.blockType).toBe(
      'display_interface_features',
    );
    if (!interfaceFeaturesBlock) {
      throw new Error(
        'Expected a DisplayID display interface features data block.',
      );
    }

    expect(interfaceFeaturesBlock.supportedRgbBitsPerColor).toEqual([8, 10]);
    expect(interfaceFeaturesBlock.supportedColorSpaceEotfCombinations).toEqual([
      'dci_p3',
      'bt_2020_st_2084',
    ]);

    const ctaBlock = dataBlocks.find(isCta861Block);
    expect(ctaBlock?.blockType).toBe('cta_861');
    if (!ctaBlock) {
      throw new Error('Expected a DisplayID CTA-861 block.');
    }

    const colorimetryBlock = ctaBlock.ctaDataBlocks
      .filter(isExtendedTagDataBlock)
      .find((block) => getExtendedTagValue(block) === 5);
    expect(colorimetryBlock).toBeDefined();
    if (!colorimetryBlock) {
      throw new Error('Expected a CTA colorimetry block.');
    }
    expect(colorimetryBlock.supportsBT2020RGB).toBe(true);

    const hdrBlock = ctaBlock.ctaDataBlocks
      .filter(isExtendedTagDataBlock)
      .find((block) => getExtendedTagValue(block) === 6);
    expect(hdrBlock).toBeDefined();
    if (!hdrBlock) {
      throw new Error('Expected a CTA HDR static metadata block.');
    }
    expect(hdrBlock.supportedEOTFs).toContain(
      'Traditional gamma - SDR luminance range',
    );
    expect(hdrBlock.supportedEOTFs).toContain('SMPTE ST2084 (PQ)');
    expect(hdrBlock.supportedStaticMetadataDescriptors).toContain(
      'Static Metadata Type 1',
    );
    expect(hdrBlock.desiredContentMaxLuminanceCode).toBe(160);
    expect(hdrBlock.desiredContentMaxLuminanceCdPerM2).toBeCloseTo(1600, 3);
    expect(hdrBlock.desiredContentMaxFrameAverageLuminanceCode).toBe(138);
    expect(hdrBlock.desiredContentMaxFrameAverageLuminanceCdPerM2).toBeCloseTo(
      993.486,
      3,
    );
    expect(hdrBlock.desiredContentMinLuminanceCode).toBe(1);
    expect(hdrBlock.desiredContentMinLuminanceCdPerM2).toBeCloseTo(0.000246, 6);
  });

  it('decodes DisplayID 2.0 interface-features RGB bpc code 0x04 as 10 bpc', () => {
    const bytes = loadEdidBytesFromDecodedDump(
      'submodules/linuxhw-edid/Digital/Samsung/SDC41AE/D666ACF8109B',
    );
    const parsed = parseEdid(bytes);
    const dataBlocks = parsed.extensions.flatMap(
      (ext) => ext.displayId?.dataBlocks ?? [],
    );

    const interfaceFeaturesBlock = dataBlocks.find(
      isDisplayInterfaceFeaturesBlock,
    );
    expect(interfaceFeaturesBlock?.blockType).toBe(
      'display_interface_features',
    );
    if (!interfaceFeaturesBlock) {
      throw new Error(
        'Expected a DisplayID display interface features data block.',
      );
    }

    expect(interfaceFeaturesBlock.supportedRgbBitsPerColorCode).toBe(4);
    expect(interfaceFeaturesBlock.supportedRgbBitsPerColor).toEqual([10]);
  });

  it('captures DisplayID 2.0 primary use-case and unknown data blocks', () => {
    const parsed = parseEdid(SAMSUNG_ODYSSEY_G75F_BYTES);
    const extensionWithUseCase = parsed.extensions.find(
      (ext) =>
        ext.extensionType === 'displayid' &&
        ext.displayId?.primaryUseCaseCode === 0x05,
    );

    expect(extensionWithUseCase?.displayId?.primaryUseCaseLabel).toBe(
      'desktop_gaming_display',
    );

    const hasUnknown2a = extensionWithUseCase?.displayId?.dataBlocks.some(
      (block) => block.blockType === 'unknown' && block.tag === 0x2a,
    );
    expect(hasUnknown2a).toBe(true);
  });
});
