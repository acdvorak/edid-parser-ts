/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import { inspect } from 'node:util';

import type { PartialDeep } from 'type-fest';
import { describe, expect, it } from 'vitest';

import type { ParsedEdid, ParsedEdidWarning } from '#src/parser/edid';
import { parseEdid } from '#src/parser/edid/parse-edid';
import { nukeBytes } from '#src/util/bytes';

import {
  APPLE_TB27_BYTES,
  ASUS_PA32UCDM_BYTES,
  BOE_CQ_NE173QHM_NZ1_BYTES,
  BOE_NJ_NE160QDM_NYC_BYTES,
  DELL_ST2320L_BYTES,
  LG_31MU97_BYTES,
  loadBinaryEdid,
  loadEdidDump,
  SAMSUNG_ODYSSEY_G75F_BYTES,
  SAMSUNG_S95C_BYTES,
} from './edid-test-data';

const FALSE = Date.now() < 0;

describe('EDID Parser - ACD Test Data', () => {
  it('parses the Samsung S95C despite its underreported extension count', () => {
    const parsed = parseEdid(SAMSUNG_S95C_BYTES, { keepRawBytes: true });

    expect(parsed.bytes.byteLength).toBe(512);

    if (FALSE) {
      nukeBytes(parsed);
      console.log(inspect(parsed, { depth: 10, colors: true }));
    }

    expect(parsed).toMatchObject<
      PartialDeep<typeof parsed, { recurseIntoArrays: true }>
    >({
      isHeaderValid: true,
      isChecksumValid: true,
      featureSupport: {
        colorGamuts: ['srgb', 'display_p3', 'rec_2020'],
        maxInputSignalBitDepth: 12,
        supportsHDR10: true,
        supportsHDR10Plus: true,
        supportsDolbyVision: false,
        supportsGameMode: true,
        supportsALLM: true,
        minSrrHz: 48,
        maxSrrHz: 144,
        supportsVRR: true,
        minVrrHz: 48,
        maxVrrHz: 144,
        edidVersion: 1.3,
        hdmiVersion: 2.1,
        displayIdVersion: 1.2,
      },
      vendorInfo: {
        vid: 'SAM',
        goodName: 'Samsung',
        shortBrandName: 'Samsung',
      },
      productInfo: {
        productCode: 29605,
        serialNumberInt: 16780800,
        modelName: 'QCQ95S',
        manufactureWeek: 1,
        manufactureYear: 2023,
      },
      basicDisplayParams: {
        physicalWidthInMm: 1420,
        physicalHeightInMm: 800,
        diagonalInches: 64.2,
      },
      nativeResolution: {
        activeHorizontalPixels: 3840,
        activeVerticalLines: 2160,
        physicalWidthInMm: 1872,
        physicalHeightInMm: 1053,
        diagonalInches: 84.6,
        isInterlaced: false,
        refreshRateHz: 60,
      },
      baseBlock: {
        vendorId: 'SAM',
        edidVersion: 1,
        edidRevision: 3,
        edidVersionString: '1.3',
        dtds: [
          {
            horizontalDisplaySizeInMm: 1872,
            verticalDisplaySizeInMm: 1053,
            diagonalDisplaySizeInMm: 2147.8,
            horizontalActivePixels: 3840,
            verticalActivePixels: 2160,
          },
          {
            horizontalDisplaySizeInMm: 1872,
            verticalDisplaySizeInMm: 1053,
            diagonalDisplaySizeInMm: 2147.8,
            horizontalActivePixels: 2560,
            verticalActivePixels: 1440,
          },
        ],
      },
      extensions: [
        {
          extensionType: 'cta-861',
          supportsUnderscan: true,
          supportsBasicAudio: true,
          supportsYCbCr444: true,
          supportsYCbCr422: true,
          isChecksumValid: true,
        },
        {
          extensionType: 'cta-861',
          supportsUnderscan: true,
          supportsBasicAudio: true,
          supportsYCbCr444: true,
          supportsYCbCr422: true,
          isChecksumValid: true,
        },
        {
          extensionType: 'displayid',
          isChecksumValid: true,
          displayId: {
            payloadLength: 121,
            headerByte3: 0,
            extensionCount: 0,
            displayProductTypeCode: 0,
            displayProductTypeLabel: 'extension_section',
          },
        },
      ],
    });

    expect(parsed.warnings).toHaveLength(1);
    expect(parsed.warnings[0]).toMatchObject<PartialDeep<ParsedEdidWarning>>({
      code: 'extension_count_mismatch',
      detail: { expected: 1, actual: 3 },
    });
  });

  it('should parse "Apple Thunderbolt 27in" EDID data', () => {
    const parsed = parseEdid(APPLE_TB27_BYTES, { keepRawBytes: true });

    expect(parsed.bytes.byteLength).toBe(256);

    expect(parsed).toMatchObject<
      PartialDeep<typeof parsed, { recurseIntoArrays: true }>
    >({
      warnings: [],
      isHeaderValid: true,
      isChecksumValid: true,
      featureSupport: {
        colorGamuts: ['srgb'],
        maxInputSignalBitDepth: undefined,
        supportsHDR10: false,
        supportsHDR10Plus: false,
        supportsDolbyVision: false,
        supportsGameMode: false,
        supportsALLM: false,
        minSrrHz: 60,
        maxSrrHz: 60,
        supportsVRR: false,
        minVrrHz: undefined,
        maxVrrHz: undefined,
        edidVersion: 1.4,
        hdmiVersion: undefined, // Not applicable; DisplayPort only
      },
      vendorInfo: {
        vid: 'APP',
        goodName: 'Apple',
        shortBrandName: 'Apple',
      },
      productInfo: {
        productCode: 37415,
        serialNumberInt: 437063866,
        modelName: 'Thunderbolt',
        manufactureWeek: 13,
        manufactureYear: 2016,
        serialNumberStr: 'C02RG3PYF2GC',
      },
      basicDisplayParams: {
        physicalWidthInMm: 600,
        physicalHeightInMm: 340,
        diagonalInches: 27.2,
      },
      nativeResolution: {
        activeHorizontalPixels: 2560,
        activeVerticalLines: 1440,
        physicalWidthInMm: 597,
        physicalHeightInMm: 336,
        diagonalInches: 27,
        isInterlaced: false,
        refreshRateHz: 60,
      },
      baseBlock: {
        vendorId: 'APP',
        edidVersion: 1,
        edidRevision: 4,
        edidVersionString: '1.4',
        dtds: [
          {
            horizontalDisplaySizeInMm: 597,
            verticalDisplaySizeInMm: 336,
            diagonalDisplaySizeInMm: 685.1,
            horizontalActivePixels: 2560,
            verticalActivePixels: 1440,
          },
          {
            horizontalDisplaySizeInMm: 597,
            verticalDisplaySizeInMm: 336,
            diagonalDisplaySizeInMm: 685.1,
            horizontalActivePixels: 1280,
            verticalActivePixels: 720,
          },
        ],
      },
      expectedExtensionCount: 1,
      extensions: [
        {
          supportsUnderscan: true,
          supportsBasicAudio: true,
          supportsYCbCr444: false,
          extensionType: 'cta-861',
        },
      ],
    });
  });

  it('should parse "Dell ST2320L" EDID data', () => {
    const parsed = parseEdid(DELL_ST2320L_BYTES, { keepRawBytes: true });

    expect(parsed.bytes.byteLength).toBe(256);

    expect(parsed).toMatchObject<
      PartialDeep<typeof parsed, { recurseIntoArrays: true }>
    >({
      warnings: [],
      isHeaderValid: true,
      isChecksumValid: true,
      featureSupport: {
        colorGamuts: ['srgb'],
        maxInputSignalBitDepth: undefined,
        supportsHDR10: false,
        supportsHDR10Plus: false,
        supportsDolbyVision: false,
        supportsGameMode: false,
        supportsALLM: false,
        minSrrHz: 60,
        maxSrrHz: 75,
        supportsVRR: false,
        minVrrHz: undefined,
        maxVrrHz: undefined,
        edidVersion: 1.3,
        hdmiVersion: 1.4,
      },
      vendorInfo: {
        vid: 'DEL',
        goodName: 'Dell',
        shortBrandName: 'Dell',
      },
      productInfo: {
        productCode: 61476,
        serialNumberInt: 1127761737,
        serialNumberStr: 'GRV8V27DC8GI',
        modelName: 'DELL ST2320L',
        manufactureWeek: 28,
        manufactureYear: 2012,
      },
      basicDisplayParams: {
        physicalWidthInMm: 510,
        physicalHeightInMm: 290,
        diagonalInches: 23.1,
      },
      nativeResolution: {
        activeHorizontalPixels: 1920,
        activeVerticalLines: 1080,
        physicalWidthInMm: 509,
        physicalHeightInMm: 286,
        diagonalInches: 23,
        isInterlaced: false,
        refreshRateHz: 60,
      },
      baseBlock: {
        isHeaderValid: true,
        headerValidity: 'OK',
        vendorId: 'DEL',
        edidVersion: 1,
        edidRevision: 3,
        edidVersionString: '1.3',
        numberOfExtensions: 1,
        checksum: 52,
        isChecksumValid: true,
        dtds: [
          {
            horizontalDisplaySizeInMm: 509,
            verticalDisplaySizeInMm: 286,
            diagonalDisplaySizeInMm: 583.8,
            horizontalActivePixels: 1920,
            verticalActivePixels: 1080,
          },
        ],
      },
      expectedExtensionCount: 1,
      extensions: [
        {
          supportsUnderscan: true,
          supportsBasicAudio: true,
          supportsYCbCr444: true,
          supportsYCbCr422: true,
          extensionType: 'cta-861',
          isChecksumValid: true,
        },
      ],
    });
  });

  it('should detect Dolby Vision support', () => {
    const parsed = parseEdid(ASUS_PA32UCDM_BYTES);

    expect(parsed).toMatchObject<
      PartialDeep<ParsedEdid, { recurseIntoArrays: true }>
    >({
      featureSupport: {
        colorGamuts: ['srgb', 'display_p3', 'rec_2020'],
        maxInputSignalBitDepth: 12,
        supportsHDR10: true,
        supportsHDR10Plus: false,
        supportsDolbyVision: true,
        supportsGameMode: false,
        supportsALLM: false,
        minSrrHz: 48,
        maxSrrHz: 120,
        supportsVRR: true,
        minVrrHz: 48,
        maxVrrHz: 120,
        edidVersion: 1.3,
        hdmiVersion: 2.1,
      },
    });
  });

  it('should parse DisplayID 1.1', () => {
    const parsed = parseEdid(LG_31MU97_BYTES);

    expect(parsed).toMatchObject<
      PartialDeep<ParsedEdid, { recurseIntoArrays: true }>
    >({
      productInfo: {
        modelName: '31MU97',
        manufactureWeek: 10,
        manufactureYear: 2017,
      },
      featureSupport: {
        displayIdVersion: 1.1,
        edidVersion: 1.4,
        hdmiVersion: undefined, // Not present
        // TODO(acdvorak): Detect "Display Product Type: DIRECT DRIVE monitor"
      },
    });
  });

  it('should parse DisplayID 1.2', () => {
    const parsed = parseEdid(BOE_NJ_NE160QDM_NYC_BYTES);

    expect(parsed).toMatchObject<
      PartialDeep<ParsedEdid, { recurseIntoArrays: true }>
    >({
      productInfo: {
        modelName: undefined,
        manufactureWeek: 20,
        manufactureYear: 2022,
        unspecifiedStrings: ['BOE NJ', 'NE160QDM-NYC'],
      },
      featureSupport: {
        displayIdVersion: 1.2,
        edidVersion: 1.4,
        hdmiVersion: 2.0,
      },
    });
  });

  it('should parse DisplayID 1.3', () => {
    const parsed = parseEdid(BOE_CQ_NE173QHM_NZ1_BYTES);

    expect(parsed).toMatchObject<
      PartialDeep<ParsedEdid, { recurseIntoArrays: true }>
    >({
      productInfo: {
        modelName: undefined,
        manufactureWeek: 4,
        manufactureYear: 2021,
        unspecifiedStrings: ['BOE CQ', 'NE173QHM-NZ1'],
      },
      featureSupport: {
        displayIdVersion: 1.3,
        edidVersion: 1.4,
        hdmiVersion: 1.4,
      },
    });
  });

  it('should parse DisplayID 2.0', () => {
    const parsed = parseEdid(SAMSUNG_ODYSSEY_G75F_BYTES);

    expect(parsed).toMatchObject<
      PartialDeep<ParsedEdid, { recurseIntoArrays: true }>
    >({
      productInfo: {
        modelName: 'Odyssey G75F',
        manufactureWeek: 31,
        manufactureYear: 2025,
      },
      featureSupport: {
        displayIdVersion: 2.0,
        edidVersion: 1.4,
        hdmiVersion: undefined, // Not present
      },
    });
  });

  it('parses an Analog Way 1080p export with a missing extension', () => {
    const parsed = parseEdid([
      0, 255, 255, 255, 255, 255, 255, 0, 5, 215, 0, 0, 0, 0, 0, 0, 255, 33, 1,
      3, 128, 50, 31, 120, 7, 238, 149, 163, 84, 76, 153, 38, 15, 80, 84, 0, 0,
      0, 209, 192, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 58, 128, 24,
      113, 56, 45, 64, 88, 44, 69, 0, 99, 200, 16, 0, 0, 30, 0, 0, 0, 253, 0,
      23, 240, 15, 255, 15, 0, 10, 32, 32, 32, 32, 32, 32, 0, 0, 0, 252, 0, 65,
      67, 68, 32, 102, 97, 107, 101, 49, 48, 56, 48, 112, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 51,
    ]);

    expect(parsed).toMatchObject<
      PartialDeep<ParsedEdid, { recurseIntoArrays: true }>
    >({
      isHeaderValid: true,
      isChecksumValid: true,
      baseBlock: { vendorId: 'ANW', edidVersionString: '1.3' },
      productInfo: { modelName: 'ACD fake1080p' },
      nativeResolution: {
        activeHorizontalPixels: 1920,
        activeVerticalLines: 1080,
        refreshRateHz: 60,
        isInterlaced: false,
      },
      extensions: [],
      warnings: [
        {
          code: 'extension_count_mismatch',
          detail: { expected: 1, actual: 0 },
        },
      ],
    });
  });

  it('parses mixed CTA and DisplayID extensions in an Analog Way export', async () => {
    const parsed = await loadBinaryEdid(
      new URL('../data/acd-crazy-edid.bin', import.meta.url),
    );

    expect(parsed).toMatchObject<
      PartialDeep<ParsedEdid, { recurseIntoArrays: true }>
    >({
      isHeaderValid: true,
      isChecksumValid: true,
      expectedExtensionCount: 5,
      baseBlock: {
        vendorId: 'ACD',
        edidVersionString: '1.4',
      },
      basicDisplayParams: {
        diagonalInches: 85,
      },
      featureSupport: {
        edidVersion: 1.4,
        displayIdVersion: 1.4,
        hdmiVersion: 2.1,
        maxInputSignalBitDepth: 16,
        colorGamuts: ['srgb', 'adobe_rgb', 'rec_2020'],
        minVrrHz: 48,
        maxVrrHz: 144,
        supportsALLM: true,
        supportsVRR: true,
        supportsGameMode: true,
        supportsHDR10: true,
        supportsHDR10Plus: false,
        supportsDolbyVision: false,
      },
      vendorInfo: {
        vid: 'ACD',
      },
      productInfo: {
        manufactureWeek: undefined,
        manufactureYear: 2026,
        modelName: 'Bacon Machine',
        productCode: 8985,
        serialNumberStr: 'xkcd4everzzzz',
        unspecifiedStrings: ['alphanumeric9'],
      },
      displayIdInfo: {
        productId: {
          productType: 'display_panel_or_other_transducer',
        },
      },
      extensions: [
        {
          blockNumber: 1,
          extensionType: 'cta-861',
          isChecksumValid: true,
          supportsBasicAudio: true,
          supportsUnderscan: false,
          supportsYCbCr422: true,
          supportsYCbCr444: true,
          dataBlockCollection: [
            {
              tag: { string: 'VIDEO', value: 2 },
            },
            {
              tag: { string: 'AUDIO', value: 1 },
            },
            {
              tag: { string: 'SPEAKER ALLOCATION', value: 4 },
            },
            {
              tag: { string: 'EXTENDED TAG', value: 7 },
              extendedTag: { string: 'COLORIMETRY', value: 5 },
              supportsAdobeRGB: true,
              supportsAdobeYCC601: true,
              supportsBT2020cYCC: true,
              supportsBT2020RGB: true,
              supportsBT2020YCC: true,
              supportssYCC601: true,
              supportsxvYCC601: true,
              supportsxvYCC709: true,
            },
            {
              tag: { string: 'EXTENDED TAG', value: 7 },
              extendedTag: { string: 'VIDEO CAPABILITY', value: 0 },
              supportsQuantizationRangeRGB: true,
              supportsQuantizationRangeYCC: true,
            },
          ],
        },
        { blockNumber: 2, extensionType: 'cta-861', isChecksumValid: true },
        { blockNumber: 3, extensionType: 'cta-861', isChecksumValid: true },
        {
          blockNumber: 4,
          extensionType: 'displayid',
          revision: 0x13,
          isChecksumValid: true,
        },
        {
          blockNumber: 5,
          extensionType: 'displayid',
          revision: 0x14,
          isChecksumValid: true,
        },
      ],
    });
  });

  it('parses HDR10 and HDMI 1.4 from the Samsung UN50MU6300FXZA dump', async () => {
    const parsed = await loadEdidDump(
      new URL(
        '../data/samsung_UN50MU6300FXZA_ver_AC07_out.txt',
        import.meta.url,
      ),
    );

    expect(parsed).toMatchObject<
      PartialDeep<ParsedEdid, { recurseIntoArrays: true }>
    >({
      isHeaderValid: true,
      isChecksumValid: true,
      warnings: [],
      baseBlock: { vendorId: 'SAM', edidVersionString: '1.3' },
      featureSupport: {
        displayIdVersion: undefined,
        edidVersion: 1.3,
        hdmiVersion: 1.4,
        supportsGameMode: false,
        supportsALLM: false,
        supportsVRR: false,
        supportsHDR10: true,
        supportsHDR10Plus: false,
        supportsDolbyVision: false,
      },
      productInfo: {
        manufactureWeek: 1,
        manufactureYear: 2017,
        modelName: 'SAMSUNG',
        productCode: 3574,
        serialNumberInt: 16780800,
        serialNumberStr: undefined,
        unspecifiedStrings: undefined,
      },
      nativeResolution: {
        activeHorizontalPixels: 3840,
        activeVerticalLines: 2160,
        refreshRateHz: 30,
      },
      extensions: [{ extensionType: 'cta-861', isChecksumValid: true }],
    });
  });
});
