import type { PartialDeep } from 'type-fest';
import { describe, expect, it } from 'vitest';

import type { AnyDisplayIdBlock } from '../../../src/parser/displayid';
import { aggregateDisplayIdData } from '../../../src/parser/displayid/aggregate-displayid-data';
import type {
  DisplayIdExtensionData,
  ParsedEdid,
  ParsedExtensionBlock,
} from '../../../src/parser/edid';

function asDataBlock(
  value: PartialDeep<AnyDisplayIdBlock, { recurseIntoArrays: true }>,
): AnyDisplayIdBlock {
  return value as AnyDisplayIdBlock;
}

function makeDisplayIdExtension(
  displayId: DisplayIdExtensionData,
  extTagByte = 0x70,
): ParsedExtensionBlock {
  return {
    extTagByte,
    displayId,
  } as ParsedExtensionBlock;
}

function makeDisplayIdData(
  overrides: Partial<DisplayIdExtensionData>,
): DisplayIdExtensionData {
  return {
    payloadLength: 0,
    headerByte3: 0,
    extensionCount: 0,
    dataBlocks: [],
    ...overrides,
  };
}

function makeParsedEdid(extensions: ParsedExtensionBlock[]): ParsedEdid {
  return {
    extensions,
  } as ParsedEdid;
}

describe('aggregateDisplayIdData', () => {
  it('aggregates values across displayid extensions and de-dupes repeated entries', () => {
    const didA = makeDisplayIdData({
      displayProductTypeLabel: 'standalone_display_device',
      primaryUseCaseLabel: 'desktop_gaming_display',
      dataBlocks: [
        asDataBlock({
          kind: 'adaptive_sync',
          descriptors: [
            { minRefreshRateHz: 48, maxRefreshRateHz: 240 },
            { minRefreshRateHz: 48, maxRefreshRateHz: 240 },
          ],
        }),
        asDataBlock({
          kind: 'display_parameters',
          displayDeviceTechnology: { name: 'organic_led' },
          audioSpeakersIntegrated: true,
          horizontalImageSizeMm: 700,
          verticalImageSizeMm: 390,
          nativeHorizontalPixelCount: 3840,
          nativeVerticalPixelCount: 2160,
          nativeColorDepth: { name: 'bpc_10' },
          nativeMinLuminance: { cdM2: 0.05 },
          nativeMaxLuminanceFullCoverage: { cdM2: 420 },
          nativeMaxLuminance10PercentRect: { cdM2: 600 },
          nativeGammaEotf: { gamma: 2.2 },
          primary1: { x: 0.68, y: 0.32 },
          primary2: { x: 0.265, y: 0.69 },
          primary3: { x: 0.15, y: 0.06 },
          whitePoint: { x: 0.3127, y: 0.329 },
        }),
        asDataBlock({
          kind: 'display_interface',
          physicalInterfaceType: { name: 'displayport' },
          interfaceStandardVersion: 1,
          interfaceStandardRevision: 4,
          contentProtectionScheme: { name: 'hdcp' },
          contentProtectionStandardVersion: 2,
          contentProtectionStandardRevision: 2,
          colorDepthRgb: {
            bpc6: true,
            bpc8: true,
            bpc10: true,
            bpc12: false,
            bpc14: true,
            bpc16: false,
          },
          colorDepthYcbcr444: {
            bpc6: false,
            bpc8: true,
            bpc10: true,
            bpc12: false,
            bpc14: false,
            bpc16: false,
          },
          colorDepthYcbcr422: {
            bpc8: true,
            bpc10: false,
            bpc12: true,
            bpc14: true,
            bpc16: false,
          },
        }),
        asDataBlock({
          kind: 'product_identification',
          ouiString: 'A1B2C3',
          manufactureYear: 2025,
          manufactureWeek: 12,
          productIdCodeLe: 12345,
          productNameAscii: 'Panel X',
          serialNumberLe: 87654321,
        }),
        asDataBlock({
          kind: 'display_interface_features',
          rgbColorDepth: {
            rgbOr444: {
              bpc6: false,
              bpc8: true,
              bpc10: true,
              bpc12: false,
              bpc14: true,
              bpc16: false,
            },
          },
          ycbcr444ColorDepth: {
            rgbOr444: {
              bpc6: false,
              bpc8: true,
              bpc10: false,
              bpc12: true,
              bpc14: false,
              bpc16: false,
            },
          },
          ycbcr422ColorDepth: {
            ycbcr422Or420: {
              bpc8: true,
              bpc10: false,
              bpc12: false,
              bpc14: true,
              bpc16: false,
            },
          },
          ycbcr420ColorDepth: {
            ycbcr422Or420: {
              bpc8: true,
              bpc10: true,
              bpc12: false,
              bpc14: true,
              bpc16: false,
            },
          },
          standardColorSpaceEotfCombo1: {
            srgb: true,
            bt_601: false,
            bt_709_bt_1886: true,
            adobe_rgb: false,
            dci_p3: false,
            bt_2020: true,
            bt_2020_st_2084: false,
          },
          additionalCombinations: [
            { colorSpace: { name: 'dci_p3' }, eotf: { name: 'dci_p3' } },
            { colorSpace: { name: 'reserved' }, eotf: { name: 'reserved' } },
          ],
        }),
        asDataBlock({
          kind: 'type_1_detailed_timing',
          descriptors: [
            {
              flags: {
                aspectRatioTag: { value: 4 },
                isPreferred: true,
                isInterlaced: false,
                stereoSupport: 0,
              },
              horizontalActivePixels: 3840,
              verticalActiveLines: 2160,
            },
          ],
        }),
        asDataBlock({
          kind: 'type_9_timing_formula',
          descriptors: [
            {
              algorithm: {
                name: 'cvt12_or_higher_standard_blanking',
              },
              horizontalActivePixels: 3840,
              verticalActiveLines: 2160,
              refreshRateHz: 120,
              supportsVideoOptimizedRefreshRate: true,
              stereo3dSupport: { name: 'user_selectable' },
            },
          ],
        }),
      ],
    });

    const didB = makeDisplayIdData({
      displayProductTypeLabel: 'no_product_type',
      primaryUseCaseLabel: 'generic_display',
      dataBlocks: [
        asDataBlock({
          kind: 'adaptive_sync',
          descriptors: [{ minRefreshRateHz: 60, maxRefreshRateHz: 165 }],
        }),
        asDataBlock({
          kind: 'display_interface',
          physicalInterfaceType: { name: 'displayport' },
          interfaceStandardVersion: 1,
          interfaceStandardRevision: 4,
          contentProtectionScheme: { name: 'hdcp' },
          contentProtectionStandardVersion: 2,
          contentProtectionStandardRevision: 2,
          colorDepthRgb: {
            bpc6: false,
            bpc8: true,
            bpc10: false,
            bpc12: false,
            bpc14: false,
            bpc16: false,
          },
          colorDepthYcbcr444: {
            bpc6: false,
            bpc8: true,
            bpc10: false,
            bpc12: false,
            bpc14: false,
            bpc16: false,
          },
          colorDepthYcbcr422: {
            bpc8: true,
            bpc10: false,
            bpc12: false,
            bpc14: false,
            bpc16: false,
          },
        }),
        asDataBlock({
          kind: 'type_9_timing_formula',
          descriptors: [
            {
              algorithm: {
                name: 'cvt12_or_higher_standard_blanking',
              },
              horizontalActivePixels: 3840,
              verticalActiveLines: 2160,
              refreshRateHz: 120,
              supportsVideoOptimizedRefreshRate: true,
              stereo3dSupport: { name: 'user_selectable' },
            },
          ],
        }),
      ],
    });

    const nonDisplayIdDid = makeDisplayIdData({
      displayProductTypeLabel: 'direct_drive_monitor',
      dataBlocks: [
        asDataBlock({
          kind: 'product_identification',
          productNameAscii: 'Ignored non-display extension',
        }),
      ],
    });

    const parsed = makeParsedEdid([
      makeDisplayIdExtension(didA, 0x70),
      makeDisplayIdExtension(didB, 0x70),
      makeDisplayIdExtension(nonDisplayIdDid, 0x02),
    ]);

    const aggregate = aggregateDisplayIdData(parsed);

    expect(aggregate).toMatchObject({
      adaptiveSync: {
        minRefreshRatesHz: [48, 60],
        maxRefreshRatesHz: [165, 240],
      },
      productId: {
        productType: 'standalone_display_device',
        primaryUseCase: 'desktop_gaming_display',
        ouiString: 'A1B2C3',
        manufactureYear: 2025,
        manufactureWeek: 12,
        productIdCodeLe: 12345,
        productNameAscii: 'Panel X',
        serialNumberLe: 87654321,
      },
      displayParameters: {
        panelTechnology: 'organic_led',
        hasIntegratedSpeakers: true,
        horizontalImageSizeMm: 700,
        verticalImageSizeMm: 390,
        nativeHorizontalPixelCount: 3840,
        nativeVerticalPixelCount: 2160,
        nativeColorChannelBitDepth: 10,
        nativeLuminance: {
          minCdM2: 0.05,
          maxFullCdM2: 420,
          max10PctCdM2: 600,
        },
        nativeGammaEotf: 2.2,
      },
      hardwareInterfaceFeatures: {
        physicalInterfaces: [{ kind: 'displayport', version: 1.4 }],
        contentProtections: [{ kind: 'hdcp', version: 2.2 }],
        colorChannelBitDepths: {
          rgb: [8, 10],
          yCbCr422: [8, 12],
          yCbCr444: [8, 10],
        },
      },
      softwareInterfaceFeatures: {
        colorSpaces: ['bt_2020', 'bt_709', 'dci_p3', 'srgb'],
        eotfs: ['bt_1886_for_bt_709', 'bt_2020', 'dci_p3', 'srgb'],
        colorSpaceEotfCombos: ['bt_2020', 'bt_709_bt_1886', 'srgb'],
        colorChannelBitDepths: {
          rgb: [8, 10],
          yCbCr420: [8, 10],
          yCbCr422: [8],
          yCbCr444: [8, 12],
        },
      },
    });

    expect(aggregate.timings).toHaveLength(2);
    expect(aggregate.timings).toContainEqual({
      aspectRatio: 4,
      isPreferred: true,
      isInterlaced: false,
      horizontalActivePixels: 3840,
      verticalActiveLines: 2160,
      stereo3dSupport: 'mono_only',
    });
    expect(aggregate.timings).toContainEqual({
      algorithm: 'cvt12_or_higher_standard_blanking',
      horizontalActivePixels: 3840,
      verticalActiveLines: 2160,
      refreshRateHz: 120,
      supportsVideoOptimizedRefreshRate: true,
      stereo3dSupport: 'user_selectable',
    });
  });

  it('ignores displayId payloads in non-display extension tags', () => {
    const did = makeDisplayIdData({
      displayProductTypeLabel: 'direct_drive_monitor',
      dataBlocks: [
        asDataBlock({
          kind: 'display_parameters',
          displayDeviceTechnology: { name: 'organic_led' },
          audioSpeakersIntegrated: true,
          horizontalImageSizeMm: 800,
          verticalImageSizeMm: 500,
          nativeHorizontalPixelCount: 5120,
          nativeVerticalPixelCount: 2880,
          nativeColorDepth: { name: 'bpc_12' },
          nativeMinLuminance: { cdM2: 0.02 },
          nativeMaxLuminanceFullCoverage: { cdM2: 350 },
          nativeMaxLuminance10PercentRect: { cdM2: 520 },
          nativeGammaEotf: { gamma: 2.4 },
          primary1: { x: 0.68, y: 0.32 },
          primary2: { x: 0.265, y: 0.69 },
          primary3: { x: 0.15, y: 0.06 },
          whitePoint: { x: 0.3127, y: 0.329 },
        }),
      ],
    });

    const parsed = makeParsedEdid([makeDisplayIdExtension(did, 0x02)]);
    const aggregate = aggregateDisplayIdData(parsed);

    expect(aggregate.productId).toBeUndefined();
    expect(aggregate.timings).toBeUndefined();
    expect(aggregate.adaptiveSync).toBeUndefined();
    expect(aggregate.displayParameters).toEqual({
      hasIntegratedSpeakers: false,
    });
  });
});
