import { describe, expect, it } from 'vitest';

import type { AggregateDisplayIdData } from '../../../src/parser/displayid/aggregate-displayid-data';
import { parseEdid } from '../../../src/parser/edid/parse-edid';
import { loadEdidDump, SAMSUNG_ODYSSEY_G75F_BYTES } from '../../edid-test-data';

describe('DisplayID - Data Aggregation', () => {
  describe('EDID Dumps', () => {
    it('should aggregate adaptive_sync blocks', async () => {
      const parsed = await loadEdidDump(
        'submodules/linuxhw-edid/Digital/Sharp/SHP15A6/FEF29142E696',
      );

      expect(parsed.displayIdInfoV2).toEqual<AggregateDisplayIdData>({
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
          nativeColorChannelBitDepth: 10,
          nativeGammaEotf: 2.2,
          chromaticity: {
            primary1: {
              raw: {
                b0: 225,
                b1: 250,
                b2: 81,
              },
              x: 0.679931640625,
              x12: 2785,
              y: 0.320068359375,
              y12: 1311,
            },
            primary2: {
              raw: {
                b0: 61,
                b1: 164,
                b2: 176,
              },
              x: 0.264892578125,
              x12: 1085,
              y: 0.68994140625,
              y12: 2826,
            },
            primary3: {
              raw: {
                b0: 102,
                b1: 98,
                b2: 15,
              },
              x: 0.14990234375,
              x12: 614,
              y: 0.06005859375,
              y12: 246,
            },
            whitePoint: {
              raw: {
                b0: 2,
                b1: 69,
                b2: 84,
              },
              x: 0.31298828125,
              x12: 1282,
              y: 0.3291015625,
              y12: 1348,
            },
          },
        },
        productId: {
          primaryUseCase: 'generic_display',
        },
        timings: [
          {
            aspectRatio: 'ratio_16_10',
            horizontalActivePixels: 3840,
            isInterlaced: false,
            isPreferred: true,
            stereo3dSupport: 'mono_only',
            verticalActiveLines: 2400,
          },
        ],
      });
    });

    it('should aggregate display_interface blocks with HDMI', async () => {
      const parsed = await loadEdidDump(
        'submodules/linuxhw-edid/Digital/Goldstar/GSM9E9B/822285E249A9',
      );

      expect(parsed.displayIdInfoV2).toEqual<AggregateDisplayIdData>({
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
            horizontalActivePixels: 3440,
            isInterlaced: false,
            isPreferred: true,
            stereo3dSupport: 'mono_only',
            verticalActiveLines: 1440,
          },
          {
            horizontalActivePixels: 3440,
            isInterlaced: false,
            isPreferred: false,
            stereo3dSupport: 'mono_only',
            verticalActiveLines: 1440,
          },
        ],
      });
    });

    it('should aggregate display_interface blocks with DisplayPort', async () => {
      const parsed = await loadEdidDump(
        'submodules/linuxhw-edid/Digital/ViewSonic/VSC2E3B/7A940FEC0AD7',
      );

      expect(parsed.displayIdInfoV2).toEqual<AggregateDisplayIdData>({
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
            aspectRatio: 'ratio_16_9',
            horizontalActivePixels: 2560,
            isInterlaced: false,
            isPreferred: false,
            stereo3dSupport: 'mono_only',
            verticalActiveLines: 1440,
          },
        ],
      });
    });
  });

  describe('Samsung Odyssey G75F', () => {
    it('should detect desktop gaming display', () => {
      const parsed = parseEdid(SAMSUNG_ODYSSEY_G75F_BYTES);
      expect(parsed.displayIdInfoV2).toBeDefined();
      expect(parsed.displayIdInfoV2).toMatchObject<AggregateDisplayIdData>({
        productId: {
          primaryUseCase: 'desktop_gaming_display',
        },
      });
    });
  });
});
