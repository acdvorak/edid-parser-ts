import type { PartialDeep } from 'type-fest';
import { describe, expect, it } from 'vitest';

import { parseEdid } from '#src/index';
import {
  DISPLAYID_ADAPTIVE_SYNC_TAG,
  DISPLAYID_CTA_861_TAG,
  DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG,
  DISPLAYID_DISPLAY_PARAMS_TAG,
  DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
  DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
  DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
  type Type1DetailedTimingBlock,
  type Type1DetailedTimingDescriptor,
  type Type7DetailedTimingBlock,
} from '#src/parser/displayid';
import type { ParsedExtensionBlock } from '#src/parser/edid';

import {
  BOE_CQ_NE173QHM_NZ1_BYTES, // DisplayID 1.3
  BOE_NJ_NE160QDM_NYC_BYTES, // DisplayID 1.2
  LG_31MU97_BYTES, // DisplayID 1.1
  loadEdidDump,
  SAMSUNG_ODYSSEY_G75F_BYTES, // DisplayID 2.0
} from '#test/edid-test-data';

const getDisplayIdExtensions = (bytes: Uint8Array): ParsedExtensionBlock[] => {
  return parseEdid(bytes, { keepRawBytes: true }).extensions.filter(
    (extension) => {
      return extension.displayId !== undefined;
    },
  );
};

const productIdV1 = [
  0x00,
  0x00,
  0x11, // Tag, revision, and payload size
  0x42,
  0x4f,
  0x45, // BOE
  0xf9,
  0x09, // Product code
  0x78,
  0x56,
  0x34,
  0x12, // Serial
  54,
  6, // Manufacture week and year (since 2000)
  5,
  0x50,
  0x41,
  0x4e,
  0x45,
  0x4c, // PANEL
];

// Preserve the first Type I Detailed Timing from the captured DisplayID section.
const type1Timing = BOE_CQ_NE173QHM_NZ1_BYTES.slice(128 + 5, 128 + 5 + 23);

function checksum(bytes: Uint8Array): number {
  return -bytes.reduce((sum, byte) => sum + byte, 0) & 0xff;
}

function makeDisplayIdSection(
  revision: number,
  payload: ArrayLike<number>,
  headerByte3: number,
  extensionCount: number,
): Uint8Array {
  const extension = new Uint8Array(128);
  extension.set([0x70, revision, payload.length, headerByte3, extensionCount]);
  extension.set(payload, 5);
  const checksumOffset = 5 + payload.length;
  extension[checksumOffset] = checksum(extension.subarray(1, checksumOffset));
  extension[127] = checksum(extension.subarray(0, 127));
  return extension;
}

function makeDisplayIdEdid(
  revision: number,
  payload: ArrayLike<number>,
  headerByte3 = 0x02,
): Uint8Array {
  const bytes = BOE_CQ_NE173QHM_NZ1_BYTES.slice(0, 256);
  bytes.set(makeDisplayIdSection(revision, payload, headerByte3, 0), 128);
  return bytes;
}

describe('DisplayID integration', () => {
  it.each([0x13, 0x01])(
    'decodes a Product Identification block and its following Type I timing in 1.x revision %i',
    (revision) => {
      const parsed = parseEdid(
        makeDisplayIdEdid(revision, [...productIdV1, ...type1Timing, 0, 0, 0]),
      );
      const extension = parsed.extensions[0];

      expect(parsed.warnings).toEqual([]);
      expect(extension?.isChecksumValid).toBe(true);
      expect(extension?.displayId?.dataBlocks).toMatchObject([
        {
          kind: 'product_identification',
          tag: 0x00,
          pnpId: 'BOE',
          productIdCodeLe: 0x09f9,
          serialNumberLe: 0x12345678,
          manufactureWeek: 54,
          manufactureYear: 2006,
          productNameAscii: 'PANEL',
        },
        {
          kind: 'type_1_detailed_timing',
          descriptors: [
            { horizontalActivePixels: 2560, verticalActiveLines: 1440 },
          ],
        },
      ]);
      expect(extension?.numDtds).toBe(1);
      expect(parsed.displayIdInfo.productId).toMatchObject({
        pnpId: 'BOE',
        manufactureWeek: 54,
        manufactureYear: 2006,
      });
    },
  );

  it('aggregates the field rate of an interlaced DisplayID timing', () => {
    const parsed = parseEdid(
      makeDisplayIdEdid(0x13, [
        0x03,
        0x00,
        20, // Type I timing.
        0x00,
        0x1d,
        0x00, // 74.25 MHz in 10 kHz units minus one.
        0x14, // Interlaced, 16:9.
        0x7f,
        0x07,
        0x17,
        0x01, // 1920 active + 280 blanking pixels.
        0x57,
        0x80,
        0x2b,
        0x00, // Horizontal sync offset and width.
        0x37,
        0x04,
        0x2c,
        0x00, // 1080 active + 45 blanking lines per frame.
        0x03,
        0x80,
        0x09,
        0x00, // Vertical sync offset and width.
      ]),
    );

    expect(parsed.displayIdInfo.timings).toMatchObject([
      {
        isInterlaced: true,
        horizontalActivePixels: 1920,
        verticalActiveLines: 1080,
        refreshRateHz: 60,
      },
    ]);
  });

  it('preserves fractional-refresh support when deduplicating Type V timings', () => {
    const timing = [0x00, 0x7f, 0x07, 0x37, 0x04, 59]; // 1920 × 1080 at 60 Hz.
    const parsed = parseEdid(
      makeDisplayIdEdid(0x13, [
        DISPLAYID_TYPE_5_SHORT_TIMING_TAG,
        0x00,
        21,
        0x00,
        ...timing,
        0x10, // Also supports 60 × 1000/1001 Hz.
        ...timing,
        0x10,
        ...timing,
      ]),
    );

    expect(parsed.warnings).toEqual([]);
    expect(parsed.displayIdInfo.timings).toMatchObject([
      { refreshRateHz: 60, supportsVideoOptimizedRefreshRate: false },
      { refreshRateHz: 60, supportsVideoOptimizedRefreshRate: true },
    ]);
  });

  it.each([1, 7])(
    'reports both Adaptive-Sync ranges with %i extra bytes per descriptor',
    (extraByteCount) => {
      const extraBytes = new Uint8Array(extraByteCount).fill(0xa5);
      const first = [0x05, 1, 48, 143, 0, 2, ...extraBytes];
      const second = [0x04, 3, 40, 43, 1, 4, ...extraBytes];
      const parsed = parseEdid(
        makeDisplayIdEdid(0x21, [
          DISPLAYID_ADAPTIVE_SYNC_TAG,
          extraByteCount << 4,
          first.length + second.length,
          ...first,
          ...second,
        ]),
      );

      expect(parsed.warnings).toEqual([]);
      expect(parsed.extensions[0]?.displayId?.dataBlocks).toMatchObject([
        {
          kind: 'adaptive_sync',
          descriptorCount: 2,
          payloadBytesPerDescriptor: 5 + extraByteCount,
          descriptors: [
            { minRefreshRateHz: 48, maxRefreshRateHz: 144 },
            { minRefreshRateHz: 40, maxRefreshRateHz: 300 },
          ],
        },
      ]);
      expect(parsed.featureSupport).toMatchObject({
        supportsVRR: true,
        minVrrHz: 40,
        maxVrrHz: 300,
      });
    },
  );

  it('recovers the Adaptive-Sync range from a captured 12-byte BOE descriptor', async () => {
    const parsed = await loadEdidDump(
      'submodules/linuxhw-edid/Digital/BOE/BOE0D09/5EC0EBD66EA2',
    );

    expect(parsed.displayIdInfo.adaptiveSync).toEqual({
      minRefreshRatesHz: [30],
      maxRefreshRatesHz: [120],
    });
  });

  it('reports HDR10 and luminance from a captured EDID with embedded CTA metadata', async () => {
    const parsed = await loadEdidDump(
      'submodules/linuxhw-edid/Digital/EDO/EDO1420/2601BEF2BAB6',
    );

    expect(parsed.featureSupport.supportsHDR10).toBe(true);
    expect(
      parsed.extensions.flatMap(
        (extension) => extension.dataBlockCollection ?? [],
      ),
    ).toContainEqual(
      expect.objectContaining({
        extendedTag: { string: 'HDR STATIC METADATA', value: 6 },
        desiredContentMaxLuminanceCode: 0x8b,
        desiredContentMaxFrameAverageLuminanceCdPerM2: 800,
        desiredContentMinLuminanceCode: 7,
      }),
    );
  });

  it('preserves raw embedded CTA bytes and leaves zero HDR luminance unspecified', () => {
    const hdr = [0x06, 0x04, 0x01, 0, 0x40, 0xff];
    const parsed = parseEdid(
      makeDisplayIdEdid(0x20, [DISPLAYID_CTA_861_TAG, 0, 7, 0xe6, ...hdr]),
      { keepRawBytes: true },
    );
    const extension = parsed.extensions[0];

    expect(parsed.warnings).toEqual([]);
    expect(extension?.displayId?.dataBlocks[0]).toMatchObject({
      kind: 'cta_861_displayid',
      ctaBlocks: [{ descriptors: Uint8Array.from(hdr) }],
    });
    expect(extension?.dataBlockCollection).toMatchObject([
      {
        supportsHDR10: true,
        desiredContentMaxLuminanceCode: 0,
        desiredContentMaxLuminanceCdPerM2: undefined,
        desiredContentMaxFrameAverageLuminanceCdPerM2: 200,
        desiredContentMinLuminanceCode: 0xff,
        desiredContentMinLuminanceCdPerM2: undefined,
      },
    ]);
  });

  it.each([
    { revision: 0, min: 48, max: 144, flags: 0x80, supportsVRR: true },
    { revision: 1, min: 48, max: 300, flags: 0x81, supportsVRR: true },
    { revision: 0, min: 48, max: 144, flags: 0x00, supportsVRR: false },
    { revision: 0, min: 60, max: 60, flags: 0x80, supportsVRR: false },
    { revision: 0, min: 60, max: 48, flags: 0x80, supportsVRR: false },
  ])(
    'reports VRR as $supportsVRR for a dynamic timing range of $min–$max Hz with flags $flags',
    ({ revision, min, max, flags, supportsVRR }) => {
      const parsed = parseEdid(
        makeDisplayIdEdid(0x20, [
          DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
          revision,
          9,
          0x0f,
          0x27,
          0x00, // 10,000 kHz minimum pixel clock (minus one).
          0x7f,
          0x4f,
          0x12, // 1,200,000 kHz maximum pixel clock (minus one).
          min,
          max & 0xff,
          flags,
        ]),
      );

      expect(parsed.warnings).toEqual([]);
      expect(parsed.featureSupport).toMatchObject({
        supportsVRR,
        minVrrHz: supportsVRR ? min : undefined,
        maxVrrHz: supportsVRR ? max : undefined,
      });
    },
  );

  it('includes dynamic timing decoder warnings with their block location', () => {
    const parsed = parseEdid(
      makeDisplayIdEdid(0x20, [
        DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG,
        0x08, // Revision 0 with a reserved header bit set.
        9,
        0x0f,
        0x27,
        0x00,
        0x7f,
        0x4f,
        0x12,
        48,
        144,
        0x84, // Seamless operation with a reserved flags bit set.
      ]),
    );

    const messages: unknown[] = [
      expect.stringContaining('reserved bits 7:3'),
      expect.stringContaining('reserved flags bits 6:0'),
    ];
    expect(parsed.extensions[0]?.displayId?.dataBlocks[0]).toMatchObject({
      kind: 'dynamic_video_timing_range_limits',
      warnings: messages,
    });
    expect(parsed.warnings).toMatchObject(
      messages.map((message) => ({
        code: 'parse_error',
        message,
        blockIndex: 1,
        offset: 5,
        detail: { tag: DISPLAYID_DYNAMIC_VIDEO_TIMINGS_TAG, revision: 0 },
      })),
    );
    expect(parsed.featureSupport).toMatchObject({
      supportsVRR: true,
      minVrrHz: 48,
      maxVrrHz: 144,
    });
  });

  it('decodes the zero product type of a DisplayID 1.x continuation', () => {
    const base = BOE_CQ_NE173QHM_NZ1_BYTES.slice(0, 128);
    base[126] = 2;
    base[127] = checksum(base.subarray(0, 127));
    const parsed = parseEdid(
      new Uint8Array([
        ...base,
        ...makeDisplayIdSection(0x13, productIdV1, 0x03, 1),
        ...makeDisplayIdSection(0x13, type1Timing, 0x00, 0),
      ]),
    );

    expect(parsed.warnings).toEqual([]);
    expect(parsed.extensions[1]?.displayId).toMatchObject({
      headerByte3: 0,
      extensionCount: 0,
      displayProductTypeCode: 0,
      displayProductTypeLabel: 'extension_section',
      dataBlocks: [{ kind: 'type_1_detailed_timing' }],
    });
    expect(parsed.displayIdInfo.productId?.productType).toBe(
      'standalone_display_device',
    );
    expect(parsed.displayIdInfo.timings).toHaveLength(1);
  });

  it('leaves DisplayID 1.x reserved product type 7 unclassified', () => {
    const parsed = parseEdid(makeDisplayIdEdid(0x13, type1Timing, 0x07));

    expect(parsed.extensions[0]?.displayId).toMatchObject({
      headerByte3: 7,
      displayProductTypeCode: 7,
      displayProductTypeLabel: undefined,
    });
    expect(parsed.displayIdInfo.productId?.productType).toBeUndefined();
    expect(parsed.displayIdInfo.timings).toHaveLength(1);
  });

  it.each([0x13, 0x20])(
    'leaves a zero section type with a nonzero extension count unclassified in DisplayID version byte %i',
    (revision) => {
      const bytes = BOE_CQ_NE173QHM_NZ1_BYTES.slice(0, 256);
      bytes.set(makeDisplayIdSection(revision, [], 0, 1), 128);
      const section = parseEdid(bytes).extensions[0]?.displayId;

      expect(section).toMatchObject({ headerByte3: 0, extensionCount: 1 });
      expect(section?.displayProductTypeLabel).toBeUndefined();
      expect(section?.primaryUseCaseLabel).toBeUndefined();
    },
  );

  const type7Timing = [
    0x4f,
    0x10,
    0x09, // 594 MHz in kHz minus one.
    0x84, // Progressive, 16:9, options bit 7 set.
    0x7f,
    0x07,
    0x17,
    0x01, // 1920 active + 280 blanking pixels.
    0x57,
    0x80,
    0x2b,
    0x00, // Horizontal sync offset and width.
    0x37,
    0x04,
    0x2c,
    0x00, // 1080 active + 45 blanking lines.
    0x03,
    0x80,
    0x04,
    0x00, // Vertical sync offset and width.
  ];

  it.each([
    [0x21, 0, true, undefined],
    [0x20, 1, true, undefined],
    [0x20, 2, false, true],
    [0x21, 7, false, true],
  ])(
    'interprets Type VII options bit 7 in section %i, block revision %i',
    (sectionVersion, blockRevision, isPreferred, supportsYCbCr420) => {
      const parsed = parseEdid(
        makeDisplayIdEdid(sectionVersion, [
          DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
          blockRevision,
          type7Timing.length,
          ...type7Timing,
        ]),
      );
      const block = parsed.extensions[0]?.displayId
        ?.dataBlocks[0] as Type7DetailedTimingBlock;
      const descriptor = block.descriptors[0]!;

      expect(parsed.warnings).toEqual([]);
      expect(block.revision).toBe(blockRevision);
      expect(descriptor.isPreferred).toBe(isPreferred);
      expect(descriptor.supportsYCbCr420).toBe(supportsYCbCr420);
      expect(Object.hasOwn(descriptor, 'supportsYCbCr420')).toBe(
        supportsYCbCr420 !== undefined,
      );
      expect(parsed.displayIdInfo.timings).toHaveLength(1);
      expect(parsed.displayIdInfo.timings?.[0]?.isPreferred).toBe(isPreferred);
      expect(parsed.displayIdInfo.timings?.[0]?.supportsYCbCr420).toBe(
        supportsYCbCr420,
      );
    },
  );

  it('deduplicates Type VII timings with matching preference and YCbCr 4:2:0 support', () => {
    const timingWithoutBit7 = [...type7Timing];
    timingWithoutBit7[3] = 0x04;
    const parsed = parseEdid(
      makeDisplayIdEdid(0x21, [
        DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
        0x01,
        2 * type7Timing.length,
        ...timingWithoutBit7,
        ...type7Timing,
        DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
        0x02,
        3 * type7Timing.length,
        ...timingWithoutBit7,
        ...type7Timing,
        ...type7Timing,
      ]),
    );

    expect(parsed.warnings).toEqual([]);
    expect(
      parsed.displayIdInfo.timings?.map(({ isPreferred, supportsYCbCr420 }) => [
        isPreferred,
        supportsYCbCr420,
      ]),
    ).toEqual([
      [false, undefined],
      [true, undefined],
      [false, false],
      [false, true],
    ]);
  });

  it('includes an extended Type VII descriptor in timings and the refresh range', () => {
    const parsed = parseEdid(
      makeDisplayIdEdid(0x20, [
        DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
        0x12, // One additional byte, block revision 2.
        type7Timing.length + 1,
        ...type7Timing,
        0xa5, // Additional descriptor byte.
      ]),
    );

    expect(parsed.featureSupport.maxSrrHz).toBe(240);
    expect(parsed.displayIdInfo.timings).toMatchObject([
      {
        isPreferred: false,
        supportsYCbCr420: true,
        horizontalActivePixels: 1920,
        verticalActiveLines: 1080,
        refreshRateHz: 240,
      },
    ]);
    expect(parsed.warnings).toEqual([]);
  });

  it.each([
    { header: 0x81, coordinateSystem: 'uv', transferCharacteristicId: 0 },
    { header: 0x41, coordinateSystem: 'xy', transferCharacteristicId: 8 },
  ])(
    'decodes DisplayID 1.3 color characteristics as $coordinateSystem with transfer ID $transferCharacteristicId',
    ({ header, coordinateSystem, transferCharacteristicId }) => {
      const parsed = parseEdid(
        makeDisplayIdEdid(0x13, [
          0x02, // Color Characteristics.
          header,
          7, // Payload size.
          0x11, // One primary and one white point.
          0x34,
          0x52,
          0x67, // Primary.
          0x23,
          0x64,
          0x78, // White point.
        ]),
      );

      expect(parsed.extensions[0]?.displayId?.dataBlocks).toMatchObject([
        {
          kind: 'color_characteristics',
          revision: 1,
          coordinateSystem,
          transferCharacteristicId,
          primaries: [{ system: coordinateSystem }],
          whitePoints: [{ system: coordinateSystem }],
        },
      ]);
    },
  );

  it.each([
    { sectionVersion: 0x20, colorFlags: 0x40, coordinateSystem: 'uv' },
    { sectionVersion: 0x21, colorFlags: 0x80, coordinateSystem: 'xy' },
  ])(
    'keeps $coordinateSystem coordinates and their label from the first Display Parameters block',
    ({ sectionVersion, colorFlags, coordinateSystem }) => {
      const first = new Uint8Array(0x20);
      first.set([DISPLAYID_DISPLAY_PARAMS_TAG, 0, 0x1d]);
      first[0x0b] = colorFlags;
      first.set([0x34, 0x52, 0x67], 0x0c); // Primary 1.
      first.set([0x45, 0x63, 0x78], 0x0f); // Primary 2.
      first.set([0x56, 0x74, 0x89], 0x12); // Primary 3.
      first.set([0x67, 0x85, 0x9a], 0x15); // White point.
      const second = first.slice();
      second[0x0b] = colorFlags ^ 0xc0; // Toggle the color and audio flags.
      second.fill(0x33, 0x0c, 0x18);

      const parsed = parseEdid(
        makeDisplayIdEdid(sectionVersion, [...first, ...second]),
      );

      expect(
        parsed.displayIdInfo.displayParameters?.chromaticity,
      ).toMatchObject({
        coordinateSystem,
        primary1: {
          raw: { b0: 0x34, b1: 0x52, b2: 0x67 },
          x12: 0x234,
          y12: 0x675,
          x: 0x234 / 4096,
          y: 0x675 / 4096,
        },
        primary2: { x12: 0x345, y12: 0x786 },
        primary3: { x12: 0x456, y12: 0x897 },
        whitePoint: { x12: 0x567, y12: 0x9a8 },
      });
    },
  );

  it('decodes the IEEE OUI on a DisplayID 2.0 Product Identification block', () => {
    const parsed = parseEdid(
      makeDisplayIdEdid(0x20, [
        0x20,
        0x00,
        0x0c,
        0x00,
        0x1a,
        0x2b, // IEEE OUI
        0x34,
        0x12,
        0x00,
        0x00,
        0x00,
        0x00,
        32,
        25,
        0x00,
      ]),
    );

    expect(parsed.warnings).toEqual([]);
    expect(parsed.extensions[0]?.displayId?.dataBlocks).toMatchObject([
      { kind: 'product_identification', tag: 0x20, ouiString: '00-1A-2B' },
    ]);
    expect(parsed.displayIdInfo.productId).toMatchObject({
      ouiString: '00-1A-2B',
    });
  });

  it('reports an empty Product Identification block before a valid timing', () => {
    const parsed = parseEdid(
      makeDisplayIdEdid(0x13, [0, 0, 0, ...type1Timing]),
    );

    expect(parsed.warnings).toMatchObject([
      { code: 'parse_error', blockIndex: 1, offset: 5 },
    ]);
    expect(parsed.extensions[0]?.displayId?.dataBlocks).toMatchObject([
      { kind: 'unknown_displayid_block', tag: 0x00 },
      { kind: 'type_1_detailed_timing' },
    ]);
  });

  it.each([0x03, 0x04, 0x05, 0x11, 0x13])(
    'reports an empty timing block with tag %i and keeps the following timing',
    (tag) => {
      const parsed = parseEdid(
        makeDisplayIdEdid(0x13, [tag, 0, 0, ...type1Timing]),
      );

      expect(parsed.warnings).toMatchObject([
        { code: 'parse_error', blockIndex: 1, offset: 5, detail: { tag } },
      ]);
      expect(parsed.extensions[0]?.displayId?.dataBlocks).toMatchObject([
        { kind: 'unknown_displayid_block', tag },
        { kind: 'type_1_detailed_timing' },
      ]);
      expect(parsed.extensions[0]?.numDtds).toBe(1);
    },
  );

  it('reports uncounted Display Interface Features payload bytes and keeps the following timing', () => {
    const features = new Uint8Array(3 + 10);
    features.set([DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG, 0, 10]);
    features[12] = 0x68; // The count at byte 11 declares zero combinations.
    const parsed = parseEdid(
      makeDisplayIdEdid(0x20, [
        ...features,
        DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
        0,
        type7Timing.length,
        ...type7Timing,
      ]),
    );

    expect(parsed.warnings).toMatchObject([
      {
        code: 'parse_error',
        blockIndex: 1,
        offset: 5,
        detail: {
          tag: DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG,
          blockLength: 10,
        },
      },
    ]);
    expect(parsed.extensions[0]?.displayId?.dataBlocks).toMatchObject([
      {
        kind: 'unknown_displayid_block',
        tag: DISPLAYID_DISPLAY_INTERFACE_FEATURES_TAG,
      },
      { kind: 'type_7_detailed_timing' },
    ]);
    expect(parsed.extensions[0]?.numDtds).toBe(1);
  });

  it('reports an oversized Display Parameters block and keeps the following timing', () => {
    const oversizedParams = new Uint8Array(3 + 30);
    oversizedParams.set([DISPLAYID_DISPLAY_PARAMS_TAG, 0, 30]);
    const parsed = parseEdid(
      makeDisplayIdEdid(0x20, [
        ...oversizedParams,
        DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
        0,
        type7Timing.length,
        ...type7Timing,
      ]),
    );

    expect(parsed.warnings).toMatchObject([
      {
        code: 'parse_error',
        blockIndex: 1,
        offset: 5,
        detail: { tag: DISPLAYID_DISPLAY_PARAMS_TAG, blockLength: 30 },
      },
    ]);
    expect(parsed.extensions[0]?.displayId?.dataBlocks).toMatchObject([
      { kind: 'unknown_displayid_block', tag: DISPLAYID_DISPLAY_PARAMS_TAG },
      { kind: 'type_7_detailed_timing' },
    ]);
    expect(parsed.extensions[0]?.numDtds).toBe(1);
  });

  it('warns about nonfinite native luminance and keeps the valid display parameters', () => {
    const displayParams = new Uint8Array(0x20);
    displayParams.set([DISPLAYID_DISPLAY_PARAMS_TAG, 0, 0x1d]);
    displayParams.set([0x00, 0x7c, 0x00, 0x7e, 0x00, 0x3c], 0x18);
    const parsed = parseEdid(makeDisplayIdEdid(0x20, displayParams));

    expect(parsed.warnings).toMatchObject([
      {
        code: 'parse_error',
        blockIndex: 1,
        offset: 5,
        detail: { field: 'nativeMaxLuminanceFullCoverage', rawU16: 0x7c00 },
      },
      {
        code: 'parse_error',
        blockIndex: 1,
        offset: 5,
        detail: { field: 'nativeMaxLuminance10PercentRect', rawU16: 0x7e00 },
      },
    ]);
    expect(parsed.extensions[0]?.displayId?.dataBlocks[0]).toMatchObject({
      kind: 'display_parameters',
      nativeMaxLuminanceFullCoverage: { rawU16: 0x7c00, cdM2: null },
      nativeMaxLuminance10PercentRect: { rawU16: 0x7e00, cdM2: null },
    });
    expect(parsed.displayIdInfo.displayParameters?.nativeLuminance).toEqual({
      minCdM2: 1,
    });
  });

  it('accepts the negative-zero sentinel for absent native luminance', () => {
    const displayParams = new Uint8Array(0x20);
    displayParams.set([DISPLAYID_DISPLAY_PARAMS_TAG, 0, 0x1d]);
    displayParams.set([0x00, 0x80, 0x00, 0x80, 0x00, 0x80], 0x18);
    const parsed = parseEdid(makeDisplayIdEdid(0x20, displayParams));

    expect(parsed.warnings).toEqual([]);
    expect(
      parsed.displayIdInfo.displayParameters?.nativeLuminance,
    ).toBeUndefined();
  });

  it('keeps both timings when an in-bounds Display Interface block cannot be decoded', () => {
    const parsed = parseEdid(
      makeDisplayIdEdid(0x13, [
        ...type1Timing,
        0x0f,
        0x82,
        0x00,
        ...type1Timing,
      ]),
    );

    expect(parsed.warnings).toMatchObject([
      {
        code: 'parse_error',
        blockIndex: 1,
        offset: 28,
        detail: { tag: 0x0f, revision: 2, blockLength: 0 },
      },
    ]);
    const extension = parsed.extensions[0];
    expect(extension?.extensionType).toBe('displayid');
    expect(extension?.displayId?.dataBlocks).toMatchObject([
      { kind: 'type_1_detailed_timing' },
      { kind: 'unknown_displayid_block', tag: 0x0f, revision: 2 },
      { kind: 'type_1_detailed_timing' },
    ]);
    expect(extension?.numDtds).toBe(2);
  });

  it('reports a block that overruns the declared payload and keeps earlier timings', () => {
    const parsed = parseEdid(
      makeDisplayIdEdid(0x13, [...type1Timing, 0x04, 0x00, 0x01]),
    );

    expect(parsed.warnings).toMatchObject([
      {
        code: 'parse_error',
        blockIndex: 1,
        offset: 28,
        detail: { tag: 0x04, blockLength: 1 },
      },
    ]);
    expect(parsed.extensions[0]?.displayId?.dataBlocks).toMatchObject([
      { kind: 'type_1_detailed_timing' },
    ]);
  });

  it('warns about an invalid DisplayID section checksum with a valid EDID extension checksum', () => {
    const bytes = makeDisplayIdEdid(0x13, type1Timing);
    const checksumOffset = 5 + type1Timing.length;
    bytes[128 + checksumOffset] = bytes[128 + checksumOffset]! ^ 1;
    bytes[255] = checksum(bytes.subarray(128, 255));

    const parsed = parseEdid(bytes);

    expect(parsed.extensions[0]).toMatchObject({
      isChecksumValid: true,
      numDtds: 1,
    });
    expect(parsed.warnings).toMatchObject([
      { code: 'checksum_failed', blockIndex: 1, offset: checksumOffset },
    ]);
  });

  it('keeps the DisplayID checksum outside the payload when the section length is oversized', () => {
    const payload = new Uint8Array(121);
    payload.set([0x7d, 0x00, 115]);
    payload.set([0x7f, 0x00, 0x01], 118);
    const bytes = makeDisplayIdEdid(0x13, payload);
    bytes[128 + 2] = 122;
    bytes[255] = checksum(bytes.subarray(128, 255));

    const parsed = parseEdid(bytes);

    expect(parsed.warnings).toMatchObject([
      { code: 'parse_error', blockIndex: 1, offset: 2 },
      { code: 'parse_error', blockIndex: 1, offset: 123 },
    ]);
    expect(parsed.extensions[0]?.displayId?.dataBlocks).toMatchObject([
      { kind: 'unknown_displayid_block', tag: 0x7d },
    ]);
  });

  it('parses LG_31MU97_BYTES DisplayID 1.1 extension data', () => {
    // submodules/linuxhw-edid/Digital/Goldstar/GSM76E7/B73B27992095

    const displayIdExtensions = getDisplayIdExtensions(LG_31MU97_BYTES);

    expect(displayIdExtensions).toHaveLength(2);
    expect(
      displayIdExtensions.every((ext) => ext.extensionType === 'displayid'),
    ).toBe(true);

    for (const extension of displayIdExtensions) {
      const displayId = extension.displayId;

      expect(displayId).toBeDefined();
      expect(displayId?.payloadLength).toBe(43);
      expect(displayId?.headerByte3).toBe(6);
      expect(displayId?.extensionCount).toBe(0);
      expect(displayId?.displayProductTypeCode).toBe(6);
      expect(displayId?.displayProductTypeLabel).toBe('direct_drive_monitor');
      expect(displayId?.dataBlocks).toHaveLength(1);

      const timingBlock = displayId?.dataBlocks[0] as Type1DetailedTimingBlock;

      expect(timingBlock.kind).toBe('type_1_detailed_timing');
      expect(timingBlock.tag).toBe(3);
      expect(timingBlock.revision).toBe(0);
      expect(timingBlock.descriptors).toHaveLength(2);
      expect(timingBlock.descriptors[0]).toMatchObject<
        PartialDeep<Type1DetailedTimingDescriptor>
      >({
        horizontalActivePixels: 4096,
        verticalActiveLines: 2160,
        flags: {
          isPreferred: true,
          isInterlaced: false,
          aspectRatioTag: { value: 7, name: 'ratio_256_135' },
        },
      });
      expect(timingBlock.descriptors[1]).toMatchObject<
        PartialDeep<Type1DetailedTimingDescriptor>
      >({
        hFrontPorchPx: 536,
        hSyncWidthPx: 64,
        vFrontPorchLines: 48,
      });
    }
  });

  it('parses BOE_NJ_NE160QDM_NYC_BYTES DisplayID 1.2 extension data', () => {
    // submodules/linuxhw-edid/Digital/BOE/BOE0B38/8B6278A4BF78

    const displayIdExtensions = getDisplayIdExtensions(
      BOE_NJ_NE160QDM_NYC_BYTES,
    );

    expect(displayIdExtensions).toHaveLength(2);
    expect(
      displayIdExtensions.every((ext) => ext.extensionType === 'displayid'),
    ).toBe(true);

    for (const extension of displayIdExtensions) {
      const displayId = extension.displayId;

      expect(displayId).toBeDefined();
      expect(displayId?.payloadLength).toBe(121);
      expect(displayId?.headerByte3).toBe(0);
      expect(displayId?.extensionCount).toBe(0);
      expect(displayId?.displayProductTypeCode).toBe(0);
      expect(displayId?.displayProductTypeLabel).toBe('extension_section');
      expect(displayId?.dataBlocks).toHaveLength(1);

      const timingBlock = displayId?.dataBlocks[0] as Type1DetailedTimingBlock;

      expect(timingBlock.kind).toBe('type_1_detailed_timing');
      expect(timingBlock.tag).toBe(3);
      expect(timingBlock.revision).toBe(1);
      expect(timingBlock.descriptors).toHaveLength(1);
      expect(timingBlock.descriptors[0]).toMatchObject({
        horizontalActivePixels: 2560,
        verticalActiveLines: 1600,
        hFrontPorchPx: 48,
        hSyncWidthPx: 32,
        flags: {
          isPreferred: true,
          isInterlaced: false,
          aspectRatioTag: { value: 5, name: 'ratio_16_10' },
        },
      });
    }
  });

  it('parses BOE_CQ_NE173QHM_NZ1_BYTES DisplayID 1.3 extension data', () => {
    // submodules/linuxhw-edid/Digital/BOE/BOE09F9/F85E2C8B8A17

    const displayIdExtensions = getDisplayIdExtensions(
      BOE_CQ_NE173QHM_NZ1_BYTES,
    );

    expect(displayIdExtensions).toHaveLength(2);
    expect(
      displayIdExtensions.every((ext) => ext.extensionType === 'displayid'),
    ).toBe(true);

    for (const extension of displayIdExtensions) {
      const displayId = extension.displayId;

      expect(displayId).toBeDefined();
      expect(displayId?.payloadLength).toBe(121);
      expect(displayId?.headerByte3).toBe(0);
      expect(displayId?.extensionCount).toBe(0);
      expect(displayId?.displayProductTypeCode).toBe(0);
      expect(displayId?.displayProductTypeLabel).toBe('extension_section');
      expect(displayId?.dataBlocks).toHaveLength(1);

      const timingBlock = displayId?.dataBlocks[0] as Type1DetailedTimingBlock;

      expect(timingBlock.kind).toBe('type_1_detailed_timing');
      expect(timingBlock.tag).toBe(3);
      expect(timingBlock.revision).toBe(1);
      expect(timingBlock.descriptors).toHaveLength(1);
      expect(timingBlock.descriptors[0]).toMatchObject({
        horizontalActivePixels: 2560,
        verticalActiveLines: 1440,
        hFrontPorchPx: 48,
        hSyncWidthPx: 32,
        flags: {
          isPreferred: true,
          isInterlaced: false,
          aspectRatioTag: { value: 4, name: 'ratio_16_9' },
        },
      });
    }
  });

  it.each([
    { code: 0, name: 'not_defined', bpc: undefined },
    { code: 1, name: 'bpc_6', bpc: 6 },
    { code: 2, name: 'bpc_8', bpc: 8 },
    { code: 3, name: 'bpc_10', bpc: 10 },
    { code: 4, name: 'bpc_12', bpc: 12 },
    { code: 5, name: 'bpc_16', bpc: 16 },
    { code: 6, name: 'reserved_6', bpc: undefined },
    { code: 7, name: 'reserved_7', bpc: undefined },
  ])(
    'decodes DisplayID native depth code $code as $name',
    ({ code, name, bpc }) => {
      const block = new Uint8Array(0x20);
      block.set([DISPLAYID_DISPLAY_PARAMS_TAG, 0, 0x1d]);
      block[0x1e] = 0x10 | code;

      const parsed = parseEdid(makeDisplayIdEdid(0x20, block));
      expect(parsed.extensions[0]?.displayId?.dataBlocks[0]).toMatchObject({
        kind: 'display_parameters',
        nativeColorDepth: { value: code, name },
        displayDeviceTechnology: { value: 1, name: 'active_matrix_lcd' },
      });
      expect(
        parsed.displayIdInfo.displayParameters?.nativeColorChannelBitDepth,
      ).toBe(bpc);
    },
  );

  it.each([
    { code: 0, label: 'same_as_base_section', primaryUseCase: undefined },
    { code: 2, label: 'generic_display', primaryUseCase: 'generic_display' },
  ])(
    'decodes DisplayID primary use case code $code as $label',
    ({ code, label, primaryUseCase }) => {
      const parsed = parseEdid(makeDisplayIdEdid(0x20, [], code));

      expect(parsed.extensions[0]?.displayId).toMatchObject({
        primaryUseCaseCode: code,
        primaryUseCaseLabel: label,
      });
      expect(parsed.displayIdInfo.productId?.primaryUseCase).toBe(
        primaryUseCase,
      );
    },
  );

  it('parses SAMSUNG_ODYSSEY_G75F_BYTES DisplayID 2.0 extension data', () => {
    // submodules/linuxhw-edid/Digital/Samsung/SAM796F/EF3F6557F80C

    const displayIdExtensions = getDisplayIdExtensions(
      SAMSUNG_ODYSSEY_G75F_BYTES,
    );

    expect(displayIdExtensions).toHaveLength(4);
    expect(
      displayIdExtensions.every((ext) => ext.extensionType === 'displayid'),
    ).toBe(true);

    const desktopGamingDisplay = displayIdExtensions.find((extension) => {
      return extension.displayId?.headerByte3 === 5;
    })!.displayId!;

    expect(desktopGamingDisplay).toBeDefined();
    expect(desktopGamingDisplay.payloadLength).toBe(121);
    expect(desktopGamingDisplay.primaryUseCaseCode).toBe(5);
    expect(desktopGamingDisplay.primaryUseCaseLabel).toBe(
      'desktop_gaming_display',
    );
    expect(desktopGamingDisplay.dataBlocks).toHaveLength(2);

    const gamingBlock0 = desktopGamingDisplay
      .dataBlocks[0] as Type7DetailedTimingBlock;
    expect(gamingBlock0).toMatchObject({
      kind: 'type_7_detailed_timing',
      tag: 34,
      revision: 0,
    });
    expect(gamingBlock0.descriptors).toHaveLength(3);
    expect(gamingBlock0.descriptors[0]).toMatchObject({
      isPreferred: true,
      horizontalActivePixels: 5120,
      verticalActiveLines: 2160,
      horizontalFrontPorchPixels: 160,
      horizontalSyncWidthPixels: 32,
      verticalFrontPorchLines: 3,
      verticalSyncWidthLines: 10,
    });
    expect(desktopGamingDisplay.dataBlocks[1]).toMatchObject({
      kind: 'unknown_displayid_block',
      tag: 42,
      revision: 0,
    });

    const continuation = displayIdExtensions.find((extension) => {
      return extension.displayId?.headerByte3 === 0;
    })!.displayId!;

    expect(continuation).toBeDefined();
    expect(continuation.payloadLength).toBe(121);
    expect(continuation.primaryUseCaseCode).toBe(0);
    expect(continuation.primaryUseCaseLabel).toBe('same_as_base_section');
    expect(continuation.dataBlocks).toHaveLength(1);

    const continuationBlock = continuation
      .dataBlocks[0] as Type7DetailedTimingBlock;
    expect(continuationBlock).toMatchObject({
      kind: 'type_7_detailed_timing',
      tag: 34,
      revision: 0,
    });
    expect(continuationBlock.descriptors).toHaveLength(4);
    expect(continuationBlock.descriptors[0]).toMatchObject({
      horizontalActivePixels: 1920,
      verticalActiveLines: 1080,
    });
    expect(continuationBlock.descriptors[2]).toMatchObject({
      horizontalActivePixels: 3440,
      verticalActiveLines: 1440,
    });
  });
});
