/**
 * @fileoverview Unit tests for the EDID parser validating header, manufacturer
 * ID, product details, display parameters, chromaticity, timings, and extension
 * blocks.
 *
 * Ported from
 * https://github.com/dgallegos/edidreader/blob/886c1a9f7/test/unit/edid-standalone/edidSpec.js
 *
 * @license MIT
 * Copyright (c) 2012-2013 David Gallegos
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parseEdid } from '#src/parser/edid/parse-edid';

import { calculateChecksum, loadEdidFixture } from '#test/edid-test-data';

const EDID_BLOCK_LENGTH = 128;

function buildBaseEdid(
  prefix: number[],
  options?: { extensions?: number; checksum?: number },
): number[] {
  const base = prefix.concat(
    new Array<number>(Math.max(EDID_BLOCK_LENGTH - prefix.length, 0)).fill(0),
  );
  if (options?.extensions !== undefined) {
    base[126] = options.extensions;
  }
  if (options?.checksum !== undefined) {
    base[127] = options.checksum;
  } else {
    base[127] = calculateChecksum(base);
  }
  return base;
}

function buildExtensionBlock(prefix: number[]): number[] {
  const block = prefix.concat(
    new Array<number>(Math.max(EDID_BLOCK_LENGTH - prefix.length, 0)).fill(0),
  );
  block[127] = calculateChecksum(block);
  return block;
}

function setMonitorDescriptor(
  base: number[],
  slotIndex: number,
  descriptorTag: number,
  text: string,
): void {
  const DTD_START_OFFSET = 54;
  const DTD_LENGTH = 18;
  const TEXT_LENGTH = 13;
  const descriptorOffset = DTD_START_OFFSET + slotIndex * DTD_LENGTH;

  base[descriptorOffset] = 0x00;
  base[descriptorOffset + 1] = 0x00;
  base[descriptorOffset + 2] = 0x00;
  base[descriptorOffset + 3] = descriptorTag;
  base[descriptorOffset + 4] = 0x00;

  for (let index = 0; index < TEXT_LENGTH; index++) {
    base[descriptorOffset + 5 + index] = 0x20;
  }

  const charCount = Math.min(text.length, TEXT_LENGTH);
  for (let index = 0; index < charCount; index++) {
    base[descriptorOffset + 5 + index] = text.charCodeAt(index);
  }

  if (charCount < TEXT_LENGTH) {
    base[descriptorOffset + 5 + charCount] = 0x0a;
  }
}

function setRawMonitorDescriptor(
  base: number[],
  slotIndex: number,
  descriptorTag: number,
  payload: readonly number[],
): void {
  const DTD_START_OFFSET = 54;
  const DTD_LENGTH = 18;
  const TEXT_LENGTH = 13;
  const descriptorOffset = DTD_START_OFFSET + slotIndex * DTD_LENGTH;

  base[descriptorOffset] = 0x00;
  base[descriptorOffset + 1] = 0x00;
  base[descriptorOffset + 2] = 0x00;
  base[descriptorOffset + 3] = descriptorTag;
  base[descriptorOffset + 4] = 0x00;

  for (let index = 0; index < TEXT_LENGTH; index++) {
    base[descriptorOffset + 5 + index] = payload[index] ?? 0x00;
  }
}

describe('EDID Parser Core Tests', () => {
  describe('Header Validation', () => {
    it('validates correct EDID header', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.baseBlock.isHeaderValid).toBe(true);
      expect(parsed.warnings.some((w) => w.code === 'invalid_header')).toBe(
        false,
      );
    });

    it('rejects invalid EDID header', () => {
      const base = buildBaseEdid(
        [
          0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.baseBlock.isHeaderValid).toBe(false);
      expect(parsed.warnings.some((w) => w.code === 'invalid_header')).toBe(
        true,
      );
    });
  });

  describe('Manufacturer ID Parsing', () => {
    it('parses Samsung manufacturer ID correctly', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.baseBlock.vendorId).toBe('SAM');
    });

    it('parses Dell manufacturer ID correctly', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x10, 0xac, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.baseBlock.vendorId).toBe('DEL');
    });
  });

  describe('Product Code and Serial', () => {
    it('parses product code correctly', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.productInfo.productCode).toBe(0x7040);
    });

    it('parses serial number correctly', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.productInfo.serialNumberInt).toBe(1);
    });
  });

  describe('Manufacture Date', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 5, 15));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('parses manufacture week and year correctly', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00, 0x19, 0x21, 0x01, 0x04,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.productInfo.manufactureWeek).toBe(25);
      expect(parsed.productInfo.manufactureYear).toBe(2023);
    });

    it.each([
      [3, 53, 1990, 53, 1990],
      [3, 54, 2026, undefined, 2026],
      [4, 0, 2026, undefined, 2026],
      [4, 54, 2028, 54, 2028],
      [4, 55, 2028, undefined, 2028],
      [4, 1, 2029, 1, undefined],
      [4, 0xff, 2028, undefined, 2028],
    ])(
      'sanitizes EDID 1.%i week %i and year %i',
      (revision, week, year, expectedWeek, expectedYear) => {
        const base = buildBaseEdid([
          0x00,
          0xff,
          0xff,
          0xff,
          0xff,
          0xff,
          0xff,
          0x00,
          0x4c,
          0x2d,
          0x40,
          0x70,
          0x01,
          0x00,
          0x00,
          0x00,
          week,
          year - 1990,
          0x01,
          revision,
        ]);
        const { productInfo } = parseEdid(new Uint8Array(base));

        expect(productInfo.manufactureWeek).toBe(expectedWeek);
        expect(productInfo.manufactureYear).toBe(expectedYear);
      },
    );

    it('omits a manufacture year missing from a truncated base block', () => {
      const { productInfo } = parseEdid(new Uint8Array(17));
      expect(productInfo.manufactureYear).toBeUndefined();
    });

    it('drops the ASUS ROG PG27AQN week 128 and year 2041 while retaining its name', async () => {
      const { productInfo } = await loadEdidFixture('asus-27bc');

      expect(productInfo.modelName).toBe('ROG PG27AQN');
      expect(productInfo.manufactureWeek).toBeUndefined();
      expect(productInfo.manufactureYear).toBeUndefined();
    });
  });

  describe('EDID Version', () => {
    it('parses EDID version 1.4 correctly', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00, 0x19, 0x21, 0x01, 0x04,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.baseBlock.edidVersion).toBe(1);
      expect(parsed.baseBlock.edidRevision).toBe(4);
    });
  });

  describe('Basic Display Parameters', () => {
    it('parses basic display parameters correctly', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00, 0x19, 0x21, 0x01, 0x04, 0x95, 0x3c,
          0x22, 0x78, 0x0e,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      const bdp = parsed.basicDisplayParams;
      expect(bdp?.isDigital).toBe(true);
      expect(bdp?.physicalWidthInMm).toBe(600);
      expect(bdp?.physicalHeightInMm).toBe(340);
      expect(bdp?.displayGamma).toBeCloseTo(2.195, 2);
    });
  });

  describe('Chromaticity Coordinates', () => {
    it('parses chromaticity coordinates correctly', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00, 0x19, 0x21, 0x01, 0x04, 0x95, 0x3c,
          0x22, 0x78, 0x0e, 0x91, 0xa3, 0x54, 0x4c, 0x99, 0x26, 0x0f, 0x50,
          0x54,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      const chrom = parsed.baseBlock.chromaticity;

      expect(chrom?.redXCoords).toBeCloseTo(0.3301, 3);
      expect(chrom?.redYCoords).toBeCloseTo(0.2979, 3);
      expect(chrom?.greenXCoords).toBeCloseTo(0.5977, 3);
      expect(chrom?.greenYCoords).toBeCloseTo(0.1494, 3);
      expect(chrom?.blueXCoords).toBeCloseTo(0.0605, 3);
      expect(chrom?.blueYCoords).toBeCloseTo(0.3145, 3);
      expect(chrom?.whiteXCoords).toBeCloseTo(0.3281, 3);
      expect(chrom?.whiteYCoords).toBeCloseTo(0.0029, 3);
    });
  });

  describe('Checksum Validation', () => {
    it('accepts the AOC 2036 base block checksum byte 0x00', async () => {
      const parsed = await loadEdidFixture('aoc-2036');

      expect(parsed.baseBlock.checksum).toBe(0);
      expect(parsed.isChecksumValid).toBe(true);
      expect(parsed.warnings).not.toContainEqual(
        expect.objectContaining({ code: 'checksum_failed' }),
      );
    });

    it('accepts a valid extension block checksum byte 0x00', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70,
        ],
        { extensions: 1 },
      );
      // The CTA header and HDMI vendor block sum to 256.
      const extension = buildExtensionBlock([
        0x02, 0x03, 0x0a, 0x00, 0x65, 0x03, 0x0c, 0x00, 0x1f, 0x5e,
      ]);
      expect(extension[127]).toBe(0);

      const parsed = parseEdid(new Uint8Array([...base, ...extension]));
      expect(parsed.extensions[0]?.isChecksumValid).toBe(true);
      expect(parsed.warnings).not.toContainEqual(
        expect.objectContaining({ code: 'checksum_failed' }),
      );
    });

    it('detects valid checksum', () => {
      const base = new Array<number>(128).fill(0);
      base[0] = 0x00;
      base[1] = 0xff;
      base[2] = 0xff;
      base[3] = 0xff;
      base[4] = 0xff;
      base[5] = 0xff;
      base[6] = 0xff;
      base[7] = 0x00;
      base[127] = calculateChecksum(base);

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.baseBlock.isChecksumValid).toBe(true);
    });

    it('detects invalid checksum', () => {
      const base = new Array<number>(128).fill(0);
      base[0] = 0x00;
      base[1] = 0xff;
      base[2] = 0xff;
      base[3] = 0xff;
      base[4] = 0xff;
      base[5] = 0xff;
      base[6] = 0xff;
      base[7] = 0x00;
      base[127] = 5;

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.baseBlock.isChecksumValid).toBe(false);
      expect(parsed.warnings.some((w) => w.code === 'checksum_failed')).toBe(
        true,
      );
    });
  });

  describe('Detailed Timing Descriptors', () => {
    it('parses DTD correctly based on actual parser behavior', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00, 0x19, 0x21, 0x01, 0x04, 0x95, 0x3c,
          0x22, 0x78, 0x0e, 0x91, 0xa3, 0x54, 0x4c, 0x99, 0x26, 0x0f, 0x50,
          0x54, 0x21, 0x08, 0x00, 0xd1, 0xc0, 0xa9, 0xc0, 0x81, 0xc0, 0x01,
          0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x02, 0x3a,
          0x80, 0x18, 0x71, 0x38, 0x2d, 0x40, 0x58, 0x2c, 0x45, 0x00, 0x58,
          0x54, 0x21, 0x00, 0x00, 0x1e,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      const dtds = parsed.baseBlock.dtds ?? [];
      expect(dtds.length).toBeGreaterThan(0);
      const dtd = dtds[0];
      expect(dtd?.pixelClockMhz).toBeCloseTo(328.26, 1);
      expect(dtd?.horizontalActivePixels).toBe(792);
      expect(dtd?.verticalActivePixels).toBe(1325);
    });
  });

  describe('Monitor Descriptors', () => {
    it('parses monitor serial number, unspecified text, and monitor name', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00,
        ],
        { extensions: 0 },
      );

      setMonitorDescriptor(base, 0, 0xff, 'SER1234567');
      setMonitorDescriptor(base, 1, 0xfe, 'Factory Text');
      setMonitorDescriptor(base, 2, 0xfc, 'PHL 223V5');
      base[127] = calculateChecksum(base);

      const parsed = parseEdid(new Uint8Array(base));

      expect(parsed.productInfo.serialNumberStr).toBe('SER1234567');
      expect(parsed.productInfo.unspecifiedStrings).toEqual(['Factory Text']);
      expect(parsed.productInfo.modelName).toBe('PHL 223V5');
    });

    it('parses SPWG descriptor pair into baseBlock.spwg', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x30, 0x64, 0x09,
          0x21, 0x34, 0x31, 0x34, 0x35,
        ],
        { extensions: 0 },
      );

      const DTD_START_OFFSET = 54;
      const DTD_LENGTH = 18;
      const secondDtdOffset = DTD_START_OFFSET + DTD_LENGTH;
      base[secondDtdOffset + DTD_LENGTH - 1] = 26;

      setRawMonitorDescriptor(
        base,
        2,
        0xfe,
        [
          0x48, 0x4d, 0x57, 0x31, 0x4b, 0x40, 0x31, 0x32, 0x31, 0x45, 0x57,
          0x55, 0x0a,
        ],
      );
      setRawMonitorDescriptor(
        base,
        3,
        0xfe,
        [
          0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x01, 0x0a,
          0x20, 0x20,
        ],
      );
      base[127] = calculateChecksum(base);

      const parsed = parseEdid(new Uint8Array(base));

      expect(parsed.baseBlock.spwg).toEqual({
        moduleRevision: 26,
        descriptor3: {
          pcMakerPartNumber: 'HMW1K',
          lcdSupplierEedidRevision: 64,
          manufacturerPartNumber: '121EWU',
        },
        descriptor4: {
          smbusValues: [0, 0, 0, 0, 0, 0, 0, 0],
          lvdsChannels: 1,
          isPanelSelfTestPresent: true,
        },
      });
      expect(parsed.productInfo.unspecifiedStrings).toBeUndefined();
    });
  });

  describe('Extensions', () => {
    it('detects no extensions correctly', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00,
        ],
        { extensions: 0 },
      );

      const parsed = parseEdid(new Uint8Array(base));
      expect(parsed.baseBlock.numberOfExtensions).toBe(0);
    });

    it('parses CTA extension block header fields', () => {
      const base = buildBaseEdid(
        [
          0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0x40,
          0x70, 0x01, 0x00, 0x00, 0x00,
        ],
        { extensions: 1 },
      );

      const ext = buildExtensionBlock([0x02, 0x03, 0x04, 0x00]);

      const parsed = parseEdid(new Uint8Array([...base, ...ext]));
      expect(parsed.extensions.length).toBe(1);
      const extension = parsed.extensions[0];
      expect(extension?.tag).toBe(0x02);
      expect(extension?.revision).toBe(0x03);
      expect(extension?.extensionType).toBe('cta-861');
      expect(extension?.isChecksumValid).toBe(true);
    });

    it.each([
      { dtdStart: 0, descriptorCount: 0, minSrrHz: 60 },
      { dtdStart: 4, descriptorCount: 1, minSrrHz: 24 },
      { dtdStart: 109, descriptorCount: 1, minSrrHz: 24 },
      { dtdStart: 110, descriptorCount: 0, minSrrHz: 60 },
    ])(
      'counts only complete CTA timing descriptors at offset $dtdStart',
      ({ dtdStart, descriptorCount, minSrrHz }) => {
        const base = buildBaseEdid(
          [0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00],
          { extensions: 1 },
        );
        base[18] = 1;
        base[19] = 4;
        base.fill(0x01, 38, 54);
        base[38] = 0xd1;
        base[39] = 0xc0; // 1920x1080 at 60 Hz.
        base[127] = calculateChecksum(base);

        const timing = [
          0x01,
          0x1d, // 74.25 MHz.
          0x80,
          0x3e,
          0x73, // 1920 active + 830 blanking pixels.
          0x38,
          0x2d,
          0x40, // 1080 active + 45 blanking lines.
          0x7e,
          0x2c,
          0x45,
          0x80, // Sync offsets and widths.
          0,
          0,
          0,
          0,
          0,
          0x1e,
        ];
        const ext = buildExtensionBlock([
          0x02,
          0x03,
          dtdStart,
          0x00,
          ...(dtdStart > 0
            ? [...new Array<number>(dtdStart - 4).fill(0), ...timing]
            : []),
        ]);
        const parsed = parseEdid(new Uint8Array([...base, ...ext]), {
          keepRawBytes: true,
        });

        expect(parsed.extensions[0]?.dtds).toHaveLength(descriptorCount);
        expect(parsed.featureSupport.minSrrHz).toBe(minSrrHz);
        expect(parsed.featureSupport.maxSrrHz).toBe(60);
      },
    );

    it('uses DisplayID timings for the static refresh range and preserves scan modes', () => {
      const base = buildBaseEdid(
        [0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00],
        { extensions: 1 },
      );
      base[18] = 1;
      base[19] = 4;
      base.fill(0x01, 38, 54);
      base[38] = 0xd1;
      base[39] = 0xc0; // 1920x1080 at 60 Hz.
      base[127] = calculateChecksum(base);

      function type6Timing(
        pixelClockKHz: number,
        interlaced = false,
      ): number[] {
        const encodedClock = pixelClockKHz - 1;
        return [
          encodedClock & 0xff,
          (encodedClock >>> 8) & 0xff,
          encodedClock >>> 16,
          0x7f,
          0x07, // 1920 active pixels.
          0x37,
          0x04, // 1080 active lines.
          0x17,
          0x57,
          0x01, // 280 horizontal blanking pixels, 88 front porch.
          0x2b,
          0x2c,
          0x03, // Horizontal sync width, vertical blanking and porch.
          interlaced ? 0x84 : 0x04, // Interlace flag and vertical sync width.
        ];
      }

      const interlacedTiming = type6Timing(74_250, true); // 60 fields per second.
      const detailedTimings = [
        ...interlacedTiming,
        ...type6Timing(148_500), // 60 Hz progressive with the same dimensions.
        ...interlacedTiming, // Duplicate timing.
        ...type6Timing(59_400), // 24 Hz.
        ...type6Timing(356_400), // 144 Hz.
      ];
      const payload = [
        0x13,
        0x00,
        detailedTimings.length,
        ...detailedTimings,
        // Type V short timing at 1920x1080 and 60 Hz, without a scan-mode flag.
        0x11,
        0x00,
        0x07,
        0x00,
        0x00,
        0x7f,
        0x07,
        0x37,
        0x04,
        59,
      ];
      const section = [0x13, payload.length, 0x02, 0x00, ...payload];
      const sectionChecksum =
        -section.reduce((sum, byte) => sum + byte, 0) & 0xff;
      const ext = buildExtensionBlock([0x70, ...section, sectionChecksum]);
      const parsed = parseEdid(new Uint8Array([...base, ...ext]));

      expect(parsed.featureSupport).toMatchObject({
        minSrrHz: 24,
        maxSrrHz: 144,
        supportsVRR: false,
      });
      expect(
        parsed.displayIdInfo.timings?.map(({ isInterlaced, refreshRateHz }) => [
          isInterlaced,
          refreshRateHz,
        ]),
      ).toEqual([
        [true, 60],
        [false, 60],
        [false, 24],
        [false, 144],
        [undefined, 60],
      ]);
    });

    it('uses Type III frame and field rates for the static refresh range', () => {
      const base = buildBaseEdid(
        [0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00],
        { extensions: 1 },
      );
      base[18] = 1;
      base[19] = 4;
      base.fill(0x01, 38, 54);
      base[38] = 0xd1;
      base[39] = 0xc0; // 1920x1080 at 60 Hz.
      base[127] = calculateChecksum(base);

      const dataBlock = [
        0x05,
        0x00,
        0x06, // Type III, two 3-byte descriptors.
        0x14,
        0xef,
        0x17, // Reduced blanking, 1920 active pixels, 24 frames/s.
        0x04,
        0xef,
        0xf7, // Standard blanking, 1920 active pixels, 120 fields/s.
      ];
      const section = [0x13, dataBlock.length, 0x02, 0x00, ...dataBlock];
      const ext = buildExtensionBlock([
        0x70,
        ...section,
        calculateChecksum(section),
      ]);
      const parsed = parseEdid(new Uint8Array([...base, ...ext]));

      expect(parsed.featureSupport).toMatchObject({
        minSrrHz: 24,
        maxSrrHz: 120,
        supportsVRR: false,
      });
    });
  });

  describe('Warnings', () => {
    it('returns warnings for malformed input without throwing', () => {
      const parsed = parseEdid(new Uint8Array([0x00, 0xff]));
      const warningCodes = parsed.warnings.map((warning) => warning.code);
      expect(warningCodes).toContain('too_short');
      expect(warningCodes).toContain('length_not_multiple_of_128');
    });
  });
});
