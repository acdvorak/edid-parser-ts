import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseEdid } from '../src/parser/parser-core';
import type {
  DisplayIdAdaptiveSyncDataBlock,
  DisplayIdColorCharacteristicsDataBlock,
  DisplayIdDisplayInterfaceDataBlock,
  DisplayIdDisplayParametersDataBlock,
  DisplayIdDynamicVideoTimingRangeLimitsDataBlock,
  DisplayIdProductIdentificationDataBlock,
  DisplayIdTimingDataBlock,
} from '../src/parser/parser-types';

import {
  LG_31MU97_BYTES,
  SAMSUNG_ODYSSEY_G75F_BYTES,
} from './edid-test-data';

function loadEdidBytesFromDecodedDump(relativePath: string): Uint8ClampedArray {
  const text = readFileSync(relativePath, 'utf8');
  const hexSection = text.split('----------------')[0] ?? '';
  const matches = hexSection.match(/\b[0-9a-fA-F]{2}\b/g);
  const bytes = matches ? matches.map((hex) => Number.parseInt(hex, 16)) : [];
  return new Uint8ClampedArray(bytes);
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
): block is DisplayIdColorCharacteristicsDataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'color_characteristics'
  );
}

function isProductIdentificationBlock(
  block: unknown,
): block is DisplayIdProductIdentificationDataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'product_identification'
  );
}

function isDisplayParametersBlock(
  block: unknown,
): block is DisplayIdDisplayParametersDataBlock {
  return (
    typeof block === 'object' &&
    block !== null &&
    'blockType' in block &&
    block.blockType === 'display_parameters'
  );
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

    const timingBlock = extension.displayId?.dataBlocks.find(isTimingType1Block);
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
    const dataBlocks = parsed.extensions.flatMap((ext) => ext.displayId?.dataBlocks ?? []);
    const rangeBlock = dataBlocks.find(isDynamicRangeBlock);

    expect(rangeBlock?.blockType).toBe('dynamic_video_timing_range_limits');
    if (!rangeBlock) {
      throw new Error('Expected a DisplayID dynamic timing range limits block.');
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

    expect(colorBlock.primary1?.x).toBeCloseTo(0.6858, 3);
    expect(colorBlock.primary1?.y).toBeCloseTo(0.3059, 3);
    expect(colorBlock.whitePoint?.x).toBeCloseTo(0.3127, 3);
    expect(colorBlock.whitePoint?.y).toBeCloseTo(0.3291, 3);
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

    expect(productBlock.productCode).toBe(16927);
    expect(productBlock.manufactureYear).toBe(2024);
    expect(productBlock.ouiString).toBe('00-12-FB');

    const parametersBlock = parsed.extensions
      .flatMap((ext) => ext.displayId?.dataBlocks ?? [])
      .find(isDisplayParametersBlock);
    expect(parametersBlock?.blockType).toBe('display_parameters');
    if (!parametersBlock) {
      throw new Error('Expected a DisplayID display parameters block.');
    }

    expect(parametersBlock.nativeHorizontalPixels).toBe(3200);
    expect(parametersBlock.nativeVerticalPixels).toBe(2000);
    expect(parametersBlock.imageWidthMm).toBeCloseTo(344.4, 1);
    expect(parametersBlock.imageHeightMm).toBeCloseTo(215.3, 1);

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
