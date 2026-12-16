import type { PartialDeep } from 'type-fest';
import { describe, expect, it } from 'vitest';

import { ColorCoordinateSystem } from '#src/parser/displayid';
import type {
  AggregateChromaticity,
  AggregateDisplayIdData,
} from '#src/parser/displayid/aggregate-displayid-data';

import {
  type EdidDumpRelativeFilePath,
  loadEdidDump,
} from '#test/edid-test-data';

type DumpOne = [
  EdidDumpRelativeFilePath,
  PartialDeep<AggregateDisplayIdData, { recurseIntoArrays: true }>,
];

type DumpEach = DumpOne[];

function closeTo(expected: number): number {
  return expect.closeTo(expected, 4) as number;
}

function anyChromaticity(): AggregateChromaticity {
  return expect.objectContaining<AggregateChromaticity>(
    {},
  ) as AggregateChromaticity;
}

describe('DisplayID - Data Aggregation', () => {
  it('should aggregate adaptive_sync blocks', async () => {
    const parsed = await loadEdidDump(
      'submodules/linuxhw-edid/Digital/Sharp/SHP15A6/FEF29142E696',
    );

    expect(parsed.displayIdInfo).toEqual<AggregateDisplayIdData>({
      adaptiveSync: {
        // TODO(acdvorak): Combine min+max into range pairs
        minRefreshRatesHz: [48, 60],
        maxRefreshRatesHz: [60, 120, 200],
      },
      displayParameters: {
        panelTechnology: 'active_matrix_lcd',
        horizontalImageSizeMm: 387.8,
        verticalImageSizeMm: 242.4,
        nativeHorizontalPixelCount: 3840,
        nativeVerticalPixelCount: 2400,
        nativeColorChannelBitDepth: 8,
        nativeGammaEotf: 2.2,
        chromaticity: {
          coordinateSystem: ColorCoordinateSystem.xy1931,
          primary1: {
            raw: {
              b0: 225,
              b1: 250,
              b2: 81,
            },
            x: closeTo(0.6799),
            y: closeTo(0.3201),
            x12: 2785,
            y12: 1311,
          },
          primary2: {
            raw: {
              b0: 61,
              b1: 164,
              b2: 176,
            },
            x: closeTo(0.2649),
            y: closeTo(0.6899),
            x12: 1085,
            y12: 2826,
          },
          primary3: {
            raw: {
              b0: 102,
              b1: 98,
              b2: 15,
            },
            x: closeTo(0.1499),
            y: closeTo(0.0601),
            x12: 614,
            y12: 246,
          },
          whitePoint: {
            raw: {
              b0: 2,
              b1: 69,
              b2: 84,
            },
            x: closeTo(0.313),
            y: closeTo(0.3291),
            x12: 1282,
            y12: 1348,
          },
        },
      },
      productId: {
        primaryUseCase: 'generic_display',
      },
      timings: [
        {
          isPreferred: true,
          isInterlaced: false,
          aspectRatio: 'ratio_16_10',
          horizontalActivePixels: 3840,
          verticalActiveLines: 2400,
          refreshRateHz: 200,
          stereo3dSupport: 'mono_only',
        },
        {
          isPreferred: true,
          isInterlaced: false,
          aspectRatio: 'ratio_16_10',
          horizontalActivePixels: 3840,
          verticalActiveLines: 2400,
          refreshRateHz: 120,
          stereo3dSupport: 'mono_only',
        },
      ],
    });
  });

  it('should aggregate display_interface blocks with HDMI', async () => {
    const parsed = await loadEdidDump(
      'submodules/linuxhw-edid/Digital/Goldstar/GSM9E9B/822285E249A9',
    );

    expect(parsed.displayIdInfo).toEqual<AggregateDisplayIdData>({
      hardwareInterfaceFeatures: {
        physicalInterfaces: [{ kind: 'hdmi_a', version: 2.1 }],
        contentProtections: [{ kind: 'hdcp', version: 2.3 }],
        colorChannelBitDepths: {
          rgb: [8, 10, 12],
          yCbCr422: [8, 10, 12],
          yCbCr444: [8, 10, 12],
        },
      },
      productId: {
        productType: 'standalone_display_device',
      },
      timings: [
        {
          isPreferred: true,
          isInterlaced: false,
          horizontalActivePixels: 3440,
          verticalActiveLines: 1440,
          refreshRateHz: closeTo(240.0848),
          stereo3dSupport: 'mono_only',
        },
        {
          isPreferred: false,
          isInterlaced: false,
          horizontalActivePixels: 3440,
          verticalActiveLines: 1440,
          refreshRateHz: closeTo(144.0502),
          stereo3dSupport: 'mono_only',
        },
        {
          isPreferred: false,
          isInterlaced: false,
          horizontalActivePixels: 3440,
          verticalActiveLines: 1440,
          refreshRateHz: closeTo(120.0419),
          stereo3dSupport: 'mono_only',
        },
        {
          isPreferred: false,
          isInterlaced: false,
          horizontalActivePixels: 3440,
          verticalActiveLines: 1440,
          refreshRateHz: closeTo(60.0214),
          stereo3dSupport: 'mono_only',
        },
      ],
    });
  });

  it('should aggregate display_interface blocks with DisplayPort', async () => {
    const parsed = await loadEdidDump(
      'submodules/linuxhw-edid/Digital/ViewSonic/VSC2E3B/7A940FEC0AD7',
    );

    expect(parsed.displayIdInfo).toEqual<AggregateDisplayIdData>({
      hardwareInterfaceFeatures: {
        physicalInterfaces: [{ kind: 'displayport', version: 1.4 }],
        contentProtections: [{ kind: 'hdcp', version: 2.0 }],
        colorChannelBitDepths: {
          rgb: [8, 10, 12],
          yCbCr422: [8, 10, 12],
          yCbCr444: [8, 10, 12],
        },
      },
      productId: {
        productType: 'standalone_display_device',
      },
      timings: [
        {
          isPreferred: false,
          isInterlaced: false,
          aspectRatio: 'ratio_16_9',
          horizontalActivePixels: 2560,
          verticalActiveLines: 1440,
          refreshRateHz: closeTo(199.9921),
          stereo3dSupport: 'mono_only',
        },
        {
          isPreferred: false,
          isInterlaced: false,
          aspectRatio: 'ratio_16_9',
          horizontalActivePixels: 2560,
          verticalActiveLines: 1440,
          refreshRateHz: closeTo(239.9698),
          stereo3dSupport: 'mono_only',
        },
      ],
    });
  });

  it('should aggregate display_interface_features blocks', async () => {
    const parsed = await loadEdidDump(
      'submodules/linuxhw-edid/Digital/VXN/VXN1421/9806D4987E3C',
    );

    expect(parsed.displayIdInfo).toEqual<AggregateDisplayIdData>({
      displayParameters: {
        panelTechnology: 'organic_led',
        horizontalImageSizeMm: 300,
        verticalImageSizeMm: 200,
        nativeHorizontalPixelCount: 3120,
        nativeVerticalPixelCount: 2080,
        nativeColorChannelBitDepth: 10,
        nativeGammaEotf: 2.2,
        nativeLuminance: {
          max10PctCdM2: 1015,
          maxFullCdM2: 800,
          minCdM2: closeTo(0.008),
        },
        chromaticity: {
          coordinateSystem: ColorCoordinateSystem.xy1931,
          primary1: {
            raw: {
              b0: 228,
              b1: 202,
              b2: 81,
            },
            x: closeTo(0.6807),
            y: closeTo(0.3193),
            x12: 2788,
            y12: 1308,
          },
          primary2: {
            raw: {
              b0: 216,
              b1: 3,
              b2: 183,
            },
            x: closeTo(0.2402),
            y: closeTo(0.7148),
            x12: 984,
            y12: 2928,
          },
          primary3: {
            raw: {
              b0: 40,
              b1: 194,
              b2: 12,
            },
            x: closeTo(0.1348),
            y: closeTo(0.0498),
            x12: 552,
            y12: 204,
          },
          whitePoint: {
            raw: {
              b0: 0,
              b1: 69,
              b2: 84,
            },
            x: closeTo(0.3125),
            y: closeTo(0.3291),
            x12: 1280,
            y12: 1348,
          },
        },
      },
      productId: {
        primaryUseCase: 'generic_display',
        ouiString: '84-8A-59',
        manufactureWeek: 18,
        productIdCodeLe: 5153,
        serialNumberLe: 428734684,
      },
      softwareInterfaceFeatures: {
        colorChannelBitDepths: {
          rgb: [8, 10],
          yCbCr422: [8, 10],
          yCbCr444: [8, 10],
        },
        eotfs: ['dci_p3', 'st_2084'],
        colorSpaces: ['bt_2020', 'dci_p3'],
        colorSpaceEotfCombos: ['bt_2020_st_2084', 'dci_p3'],
      },
      timings: [
        {
          isPreferred: true,
          isInterlaced: false,
          aspectRatio: 'ar_calculated_from_active_pixels',
          horizontalActivePixels: 3120,
          verticalActiveLines: 2080,
          refreshRateHz: 120,
          stereo3dSupport: 'mono_only',
        },
      ],
    });
  });

  it('should aggregate display_parameters blocks', async () => {
    const parsed = await loadEdidDump(
      'submodules/linuxhw-edid/Digital/LG Display/LGD07C9/3B200BDE82F1',
    );

    expect(parsed.displayIdInfo).toEqual<AggregateDisplayIdData>({
      displayParameters: {
        panelTechnology: 'active_matrix_lcd',
        horizontalImageSizeMm: 301.6,
        verticalImageSizeMm: 188.5,
        nativeHorizontalPixelCount: 2560,
        nativeVerticalPixelCount: 1600,
        nativeColorChannelBitDepth: 10,
        nativeGammaEotf: 2.2,
        chromaticity: anyChromaticity(),
      },
      productId: {
        primaryUseCase: 'generic_display',
        ouiString: '3C-E6-24',
        manufactureYear: 2024,
        productIdCodeLe: 1993,
        productNameAscii: '140WQ2',
      },
      timings: [
        {
          isPreferred: true,
          isInterlaced: false,
          aspectRatio: 'ratio_16_10',
          horizontalActivePixels: 2560,
          verticalActiveLines: 1600,
          refreshRateHz: closeTo(120.002),
          stereo3dSupport: 'mono_only',
        },
      ],
    });
  });

  it('should aggregate display_parameters blocks', async () => {
    const parsed = await loadEdidDump(
      'submodules/linuxhw-edid/Digital/LG Display/LGD07C9/3B200BDE82F1',
    );

    expect(parsed.displayIdInfo).toEqual<AggregateDisplayIdData>({
      displayParameters: {
        panelTechnology: 'active_matrix_lcd',
        horizontalImageSizeMm: 301.6,
        verticalImageSizeMm: 188.5,
        nativeHorizontalPixelCount: 2560,
        nativeVerticalPixelCount: 1600,
        nativeColorChannelBitDepth: 10,
        nativeGammaEotf: 2.2,
        chromaticity: {
          coordinateSystem: ColorCoordinateSystem.xy1931,
          primary1: {
            raw: {
              b0: 102,
              b1: 138,
              b2: 84,
            },
            x: closeTo(0.6499),
            y: closeTo(0.3301),
            x12: 2662,
            y12: 1352,
          },
          primary2: {
            raw: {
              b0: 205,
              b1: 164,
              b2: 153,
            },
            x: closeTo(0.3),
            y: closeTo(0.6001),
            x12: 1229,
            y12: 2458,
          },
          primary3: {
            raw: {
              b0: 82,
              b1: 18,
              b2: 14,
            },
            x: closeTo(0.145),
            y: closeTo(0.0549),
            x12: 594,
            y12: 225,
          },
          whitePoint: {
            raw: {
              b0: 2,
              b1: 69,
              b2: 84,
            },
            x: closeTo(0.313),
            y: closeTo(0.3291),
            x12: 1282,
            y12: 1348,
          },
        },
      },
      productId: {
        primaryUseCase: 'generic_display',
        ouiString: '3C-E6-24',
        manufactureYear: 2024,
        productIdCodeLe: 1993,
        productNameAscii: '140WQ2',
      },
      timings: [
        {
          isPreferred: true,
          isInterlaced: false,
          aspectRatio: 'ratio_16_10',
          horizontalActivePixels: 2560,
          verticalActiveLines: 1600,
          refreshRateHz: closeTo(120.002),
          stereo3dSupport: 'mono_only',
        },
      ],
    });
  });

  it('should aggregate product_identification blocks', async () => {
    const parsed = await loadEdidDump(
      'submodules/linuxhw-edid/Digital/Sharp/SHP158F/684D1BE35A9B',
    );

    expect(parsed.displayIdInfo).toEqual<AggregateDisplayIdData>({
      displayParameters: {
        panelTechnology: 'active_matrix_lcd',
        horizontalImageSizeMm: 288,
        verticalImageSizeMm: 180,
        nativeHorizontalPixelCount: 2560,
        nativeVerticalPixelCount: 1600,
        nativeColorChannelBitDepth: 10,
        nativeGammaEotf: 2.2,
        nativeLuminance: {
          max10PctCdM2: 500,
          maxFullCdM2: 500,
          minCdM2: 0.25,
        },
        chromaticity: anyChromaticity(),
      },
      productId: {
        primaryUseCase: 'generic_display',
        ouiString: '8C-52-19',
        manufactureWeek: 46,
        manufactureYear: 2023,
        productIdCodeLe: 5519,
        productNameAscii: 'LQ134Z1',
      },
      softwareInterfaceFeatures: {
        colorChannelBitDepths: {
          rgb: [8, 10],
        },
        eotfs: ['srgb', 'st_2084'],
        colorSpaces: ['bt_2020', 'srgb'],
        colorSpaceEotfCombos: ['bt_2020_st_2084', 'srgb'],
      },
      timings: [
        {
          isPreferred: false,
          isInterlaced: false,
          aspectRatio: 'ratio_16_10',
          horizontalActivePixels: 2560,
          verticalActiveLines: 1600,
          refreshRateHz: closeTo(120.0001),
          stereo3dSupport: 'mono_only',
        },
      ],
    });
  });

  const partials = [
    [
      'submodules/linuxhw-edid/Digital/Samsung/SAM796F/EF3F6557F80C',
      {
        productId: {
          primaryUseCase: 'desktop_gaming_display',
        },
      },
    ],
    [
      'submodules/linuxhw-edid/Digital/Pixio/WAM2800/863F88C08BB9',
      {
        productId: {
          productType: 'display_panel_or_other_transducer',
        },
      },
    ],
  ] satisfies DumpEach;

  it.each(partials)(
    'should aggregate DisplayID extension data blocks',
    async (relativeFilePath, expectedObject) => {
      const parsed = await loadEdidDump(relativeFilePath);

      expect(parsed.displayIdInfo).toMatchObject<AggregateDisplayIdData>(
        expectedObject,
      );
    },
  );
});
