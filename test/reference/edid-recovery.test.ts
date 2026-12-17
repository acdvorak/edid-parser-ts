import { describe, expect, it } from 'vitest';

import { type EDID, parseEdid } from '#src/index';

import { createFullEdidArray, FAKE_1080P60 } from '#test/edid-test-data';

const adaptiveSync = [0x2b, 0, 6, 5, 1, 40, 143, 0, 2];
const ctaHdr = [0xe3, 0x06, 0x05, 0x01];

function checksum(bytes: Uint8Array): number {
  return -bytes.reduce((sum, byte) => sum + byte, 0) & 0xff;
}

function cta(payload: number[]): Uint8Array {
  const bytes = new Uint8Array(128);
  bytes.set([0x02, 0x03, 4 + payload.length, 0, ...payload]);
  bytes[127] = checksum(bytes.subarray(0, 127));
  return bytes;
}

function displayId(payload: number[]): Uint8Array {
  const bytes = new Uint8Array(128);
  bytes.set([0x70, 0x20, payload.length, 2, 0, ...payload]);
  const end = 5 + payload.length;
  bytes[end] = checksum(bytes.subarray(1, end));
  bytes[127] = checksum(bytes.subarray(0, 127));
  return bytes;
}

function edid(...extensions: Uint8Array[]): Uint8Array {
  const bytes = new Uint8Array(128 * (extensions.length + 1));
  bytes.set(createFullEdidArray(FAKE_1080P60).slice(0, 128));
  bytes[126] = extensions.length;
  bytes[127] = checksum(bytes.subarray(0, 127));
  for (const [i, extension] of extensions.entries()) {
    bytes.set(extension, (i + 1) * 128);
  }
  return bytes;
}

function warningLocations(parsed: EDID.ParsedEdid): unknown[] {
  return parsed.warnings.map(({ code, blockIndex, offset }) => [
    code,
    blockIndex,
    offset,
  ]);
}

describe('EDID recovery through the public API', () => {
  it('keeps detailed base timings after monitor descriptors', () => {
    const bytes = edid();
    const laterTiming = bytes.slice(54, 72);
    laterTiming.set([0x39, 0x30]); // 123.45 MHz.
    bytes.copyWithin(72, 90, 108); // Put range limits between the timings.
    bytes.set(laterTiming, 108);
    bytes[127] = checksum(bytes.subarray(0, 127));

    const parsed = parseEdid(bytes);
    expect(
      parsed.baseBlock.dtds?.map(({ pixelClockMhz }) => pixelClockMhz),
    ).toStrictEqual([148.5, 123.45]);
    expect(parsed.nativeResolution).toMatchObject({
      activeHorizontalPixels: 1920,
      activeVerticalLines: 1080,
      refreshRateHz: 60,
    });
  });

  it('only takes the preferred base timing from the first descriptor slot', () => {
    const bytes = edid();
    bytes.copyWithin(54, 90, 108); // The first slot now contains range limits.
    bytes[127] = checksum(bytes.subarray(0, 127));

    const parsed = parseEdid(bytes);
    expect(parsed.basicDisplayParams?.isPreferredTiming).toBe(true);
    expect(parsed.baseBlock.dtds).toHaveLength(1);
    expect(parsed.nativeResolution).toBeUndefined();
  });

  it('keeps in-bounds CTA video and the next extension when a payload crosses the DTD boundary', () => {
    const parsed = parseEdid(edid(cta([0x41, 16, 0x5f, 4]), cta(ctaHdr)));
    expect(warningLocations(parsed)).toStrictEqual([['parse_error', 1, 6]]);
    expect(parsed.extensions[0]?.dataBlockCollection).toMatchObject([
      {
        shortVideoDescriptors: [
          { vic: 16, isNativeResolution: false },
          { vic: 4, isNativeResolution: false },
        ],
      },
    ]);
    expect(parsed.featureSupport.supportsHDR10).toBe(true);
  });

  it('skips low-clock CTA slots with invalid geometry and keeps the valid timings', () => {
    const extensionBytes = cta([0x45, 16, 4]);
    const timing = edid().subarray(54, 72);
    extensionBytes.set(timing, 7);
    extensionBytes.set([1, 0, 0, 0x18, 0x01], 7); // 10 kHz and zero horizontal active pixels.
    extensionBytes.set(timing, 25);
    extensionBytes.set([0x75, 2, 0x80, 32, 0x70], 25); // 6.29 MHz and 132 sync pixels in 32 blanking pixels.
    extensionBytes.set(timing, 43); // Original 148.5 MHz mode.
    extensionBytes.set(timing, 61);
    extensionBytes.set([0xe8, 0x03], 61); // Exactly 10 MHz.
    extensionBytes[127] = checksum(extensionBytes.subarray(0, 127));

    const parsed = parseEdid(edid(extensionBytes));
    const extension = parsed.extensions[0];
    expect(extension?.dtdStart).toBe(7);
    expect(extension?.dataBlockCollection).toMatchObject([
      { shortVideoDescriptors: [{ vic: 16 }, { vic: 4 }] },
    ]);
    expect(extension?.dtds).toMatchObject([
      { pixelClockMhz: 148.5 },
      { pixelClockMhz: 10 },
    ]);
    expect(warningLocations(parsed)).toStrictEqual([
      ['parse_error', 1, 4],
      ['parse_error', 1, 7],
      ['parse_error', 1, 25],
    ]);
  });

  it('keeps a valid 320 × 240 CTA detailed timing at 6.29 MHz', () => {
    const extensionBytes = cta([]);
    // The totals are 400 × 262. Both sync pulses fit within their blanking.
    extensionBytes.set(
      [0x75, 2, 64, 80, 16, 240, 22, 0, 16, 32, 0x33, 0, 0, 0, 0, 0, 0, 0x1e],
      4,
    );
    extensionBytes[127] = checksum(extensionBytes.subarray(0, 127));

    const parsed = parseEdid(edid(extensionBytes));
    expect(parsed.warnings).toStrictEqual([]);
    expect(parsed.extensions[0]?.dtds).toMatchObject([
      {
        pixelClockMhz: 6.29,
        horizontalActivePixels: 320,
        verticalActivePixels: 240,
      },
    ]);
  });

  it('keeps subsequent CTA blocks after an absent extended tag, an unknown tag and a partial SAD', () => {
    const parsed = parseEdid(
      edid(
        cta([
          0xe0, // Extended tag absent.
          0xc1,
          0xaa, // Unknown tag with an in-bounds byte.
          0x24,
          0x09,
          0x07,
          0x07,
          0x09, // One complete LPCM SAD and a partial SAD.
          0x41,
          4,
        ]),
      ),
    );
    expect(warningLocations(parsed)).toStrictEqual([
      ['parse_error', 1, 4],
      ['unknown_data_block', 1, 5],
      ['parse_error', 1, 11],
    ]);
    const blocks = parsed.extensions[0]?.dataBlockCollection;
    expect(blocks?.[2]).toMatchObject({
      shortAudioDescriptors: [
        { standardCodecId: 1, maxChannelCount: 2, bitDepthBitmask: 7 },
      ],
    });
    expect(blocks?.[3]).toMatchObject({
      shortVideoDescriptors: [{ vic: 4, isNativeResolution: false }],
    });
  });

  it('decodes L-PCM 3D Audio channel bits and sample sizes', () => {
    const parsed = parseEdid(
      edid(
        cta([
          0x2c,
          0x7f,
          0x17,
          0x6d, // Eight channels, as in AOC0CCD/E52476ED7FEA.
          0xf9,
          0x04,
          0x69, // 10 channels using SAD byte 0.
          0x7a,
          0x84,
          0x6c, // 19 channels using SAD byte 1.
          0x78,
          0x04,
          0x60, // AC-4 does not carry PCM sample sizes.
        ]),
      ),
    );
    expect(parsed.extensions[0]?.dataBlockCollection).toStrictEqual([
      {
        tag: { string: 'AUDIO', value: 1 },
        dataLength: 12,
        shortAudioDescriptors: [
          {
            standardCodecId: 15,
            extendedCodecId: 13,
            maxChannelCount: 8,
            sampleRatesBitmask: 0x17,
            bitDepthBitmask: 5,
          },
          {
            standardCodecId: 15,
            extendedCodecId: 13,
            maxChannelCount: 10,
            sampleRatesBitmask: 0x04,
            bitDepthBitmask: 1,
          },
          {
            standardCodecId: 15,
            extendedCodecId: 13,
            maxChannelCount: 19,
            sampleRatesBitmask: 0x04,
            bitDepthBitmask: 4,
          },
          {
            standardCodecId: 15,
            extendedCodecId: 12,
            maxChannelCount: 1,
            sampleRatesBitmask: 0x04,
          },
        ],
      },
    ]);
  });

  it('keeps native VIC 64 and duplicate SVDs in an all-SVD 4:2:0 capability map', () => {
    const parsed = parseEdid(edid(cta([0x44, 64, 192, 193, 192, 0xe1, 0x0f])));
    const descriptors = [
      { vic: 64, isNativeResolution: false },
      { vic: 64, isNativeResolution: true },
      { vic: 193, isNativeResolution: false },
      { vic: 64, isNativeResolution: true },
    ];
    expect(parsed.warnings).toStrictEqual([]);
    expect(parsed.extensions[0]?.dataBlockCollection).toMatchObject([
      { shortVideoDescriptors: descriptors },
      { YCbCr420CapableShortVideoDescriptors: descriptors },
    ]);
  });

  it('resolves 4:2:0 maps before and between video blocks against the full SVD list', () => {
    const parsed = parseEdid(
      edid(
        cta([
          0xe2,
          0x0f,
          0x02, // The second SVD is announced later in the collection.
          0x41,
          16,
          0xe1,
          0x0f, // All SVDs.
          0x41,
          4,
        ]),
      ),
    );
    expect(parsed.warnings).toStrictEqual([]);
    const blocks = parsed.extensions[0]?.dataBlockCollection;
    expect(blocks?.[0]).toMatchObject({
      YCbCr420CapableShortVideoDescriptors: [{ vic: 4 }],
    });
    expect(blocks?.[2]).toMatchObject({
      YCbCr420CapableShortVideoDescriptors: [{ vic: 16 }, { vic: 4 }],
    });
  });

  it('resolves 4:2:0 maps across CTA extensions in EDID wire order', () => {
    const parsed = parseEdid(
      edid(cta([0x41, 16, 0xe2, 0x0f, 0x02]), cta([0x41, 4, 0xe2, 0x0f, 0x01])),
    );
    expect(parsed.warnings).toStrictEqual([]);
    expect(parsed.extensions[0]?.dataBlockCollection?.[1]).toMatchObject({
      YCbCr420CapableShortVideoDescriptors: [{ vic: 4 }],
    });
    expect(parsed.extensions[1]?.dataBlockCollection?.[1]).toMatchObject({
      YCbCr420CapableShortVideoDescriptors: [{ vic: 16 }],
    });
  });

  it('keeps a nominal 61 Hz standard timing and skips invalid first bytes', () => {
    const bytes = edid();
    bytes.set([0x81, 0x01, 0, 0, 1, 0xc1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 38);
    bytes[127] = checksum(bytes.subarray(0, 127));
    const parsed = parseEdid(bytes);
    expect(parsed.baseBlock.standardDisplayModes).toStrictEqual([
      { xResolutionPx: 1280, xyPixelRatio: 0, vertFreqHz: 61 },
    ]);
  });

  it('uses the HDMI Forum override count only in its designated position', () => {
    const first = cta([0xe2, 0x78, 2]);
    const late = cta([0x41, 16, 0xe2, 0x78, 2]);
    const complete = edid(first, cta(ctaHdr));
    const misplaced = edid(late, cta(ctaHdr));
    for (const bytes of [complete, misplaced]) {
      bytes[126] = 1;
      bytes[127] = checksum(bytes.subarray(0, 127));
    }

    const parsed = parseEdid(complete);
    expect(parsed.expectedExtensionCount).toBe(1);
    expect(parsed.extensions).toHaveLength(2);
    expect(parsed.warnings).toStrictEqual([]);
    expect(parseEdid(complete.subarray(0, 256)).warnings).toMatchObject([
      { code: 'extension_count_mismatch', detail: { expected: 2, actual: 1 } },
    ]);
    expect(parseEdid(misplaced).warnings).toMatchObject([
      { code: 'extension_count_mismatch', detail: { expected: 1, actual: 2 } },
    ]);

    const revisionTwo = complete.slice();
    revisionTwo[129] = 2;
    revisionTwo[255] = checksum(revisionTwo.subarray(128, 255));
    expect(parseEdid(revisionTwo).warnings).toMatchObject([
      { code: 'extension_count_mismatch', detail: { expected: 1, actual: 2 } },
    ]);
  });

  it('keeps DisplayID Adaptive-Sync after an unknown tag and a malformed embedded CTA block', () => {
    const parsed = parseEdid(
      edid(
        cta(ctaHdr),
        displayId([
          0x7e,
          0,
          2,
          0xde,
          0xad,
          0x81,
          0,
          2,
          0xe6,
          0x06, // Claims a six-byte CTA payload with only one byte available.
          ...adaptiveSync,
          0x03,
          0x00, // Truncated DisplayID data block header.
        ]),
      ),
    );
    expect(warningLocations(parsed)).toStrictEqual([
      ['parse_error', 2, 10],
      ['parse_error', 2, 24],
    ]);
    expect(parsed.extensions[1]?.displayId?.dataBlocks).toMatchObject([
      { kind: 'unknown_displayid_block', tag: 0x7e },
      { kind: 'unknown_displayid_block', tag: 0x81 },
      {
        kind: 'adaptive_sync',
        descriptors: [{ minRefreshRateHz: 40, maxRefreshRateHz: 144 }],
      },
    ]);
    expect(parsed.featureSupport).toMatchObject({
      supportsHDR10: true,
      supportsVRR: true,
      minVrrHz: 40,
      maxVrrHz: 144,
    });
  });

  it('keeps the bounded CTA children and the next DisplayID block after a child overrun', () => {
    const colorimetry = [0xe3, 5, 0x80, 0];
    const malformedVendor = [0x68, 0x1a, 0, 0, 1];
    const payload = [...colorimetry, ...ctaHdr, ...malformedVendor];
    const parent = [0x81, 0, payload.length, ...payload];
    const entry = displayId([...parent, ...adaptiveSync]);
    const parsed = parseEdid(edid(entry), { keepRawBytes: true });
    const extension = parsed.extensions[0];

    expect(warningLocations(parsed)).toStrictEqual([['parse_error', 1, 16]]);
    expect(extension?.displayId?.dataBlocks).toMatchObject([
      {
        kind: 'cta_861_displayid',
        bytes: Uint8Array.from(parent),
        ctaBlocks: [
          { byteOffset: 3, descriptors: Uint8Array.from(colorimetry.slice(1)) },
          { byteOffset: 7, descriptors: Uint8Array.from(ctaHdr.slice(1)) },
        ],
      },
      { kind: 'adaptive_sync' },
    ]);
    expect(parsed.featureSupport).toMatchObject({
      supportsHDR10: true,
      minVrrHz: 40,
      maxVrrHz: 144,
    });
  });

  it('retains the combined DisplayID and HDMI Forum VRR bounds without losing ALLM', () => {
    const hdmiForum = [0xea, 0x79, 0, 0, 1, 120, 0x80, 0x40, 0x02, 48, 160]; // HDMI Forum SCDB: 48–160 Hz with ALLM.
    const parsed = parseEdid(edid(cta(hdmiForum), displayId(adaptiveSync)));
    expect(parsed.warnings).toStrictEqual([]);
    expect(parsed.displayIdInfo.adaptiveSync).toStrictEqual({
      minRefreshRatesHz: [40],
      maxRefreshRatesHz: [144],
    });
    expect(parsed.featureSupport).toMatchObject({
      supportsVRR: true,
      minVrrHz: 40,
      maxVrrHz: 160,
      supportsALLM: true,
    });
  });

  it('recovers HDMI Forum capabilities in a compact block with its OSD disparity bit set', () => {
    const parsed = parseEdid(
      edid(cta([0xe8, 0x79, 1, 120, 0x01, 0x40, 0x02, 48, 160])),
    );
    expect(parsed.extensions[0]?.dataBlockCollection).toMatchObject([
      {
        hfSCDBVersion: 1,
        maxTMDSCharacterRateMhz: 600,
        hdmiForumFeatures: { supports3DOSDDisparity: true, supportsALLM: true },
        vrrMinHz: 48,
        vrrMaxHz: 160,
      },
    ]);
  });

  it('keeps a valid vendor payload from being mistaken for HDMI Forum capabilities', () => {
    const parsed = parseEdid(
      edid(
        cta([
          0x6e, 0x11, 0x22, 0x33, 0xea, 0x79, 0, 0, 1, 120, 0x80, 0x40, 2, 48,
          160,
        ]),
      ),
    );
    expect(parsed.warnings).toStrictEqual([]);
    expect(parsed.extensions[0]?.dataBlockCollection).toMatchObject([
      { ieeeOui: 0x332211 },
    ]);
    expect(parsed.featureSupport).toMatchObject({
      hdmiVersion: undefined,
      supportsALLM: false,
      supportsVRR: false,
    });
  });

  it('retains base identity and following CTA HDR across seeded extension mutations', () => {
    let state = 0x84a19f72;
    const original = edid(cta([0x41, 16, 0x42, 4, 5]), cta(ctaHdr));
    const baseline = parseEdid(original);
    for (let i = 0; i < 16; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const bytes = original.slice();
      const block = bytes.subarray(128, 256);
      block[6] = 0x40 | (3 + (state % 29)); // Force the second video block to overrun.
      const firstVic = ((state >>> 24) % 63) + 1;
      const secondVic = (((state >>> 16) & 0xff) % 63) + 1;
      block[7] = firstVic;
      block[8] = secondVic;
      block[127] = checksum(block.subarray(0, 127));

      const parsed = parseEdid(bytes);
      expect(warningLocations(parsed), `mutation ${i}`).toStrictEqual([
        ['parse_error', 1, 6],
      ]);
      expect(parsed.baseBlock.vendorId, `mutation ${i}`).toBe(
        baseline.baseBlock.vendorId,
      );
      expect(parsed.productInfo.productCode, `mutation ${i}`).toBe(
        baseline.productInfo.productCode,
      );
      expect(
        parsed.extensions[0]?.dataBlockCollection,
        `mutation ${i}`,
      ).toMatchObject([
        {
          shortVideoDescriptors: [
            { vic: 16, isNativeResolution: false },
            { vic: firstVic, isNativeResolution: false },
            { vic: secondVic, isNativeResolution: false },
          ],
        },
      ]);
      expect(parsed.featureSupport.supportsHDR10, `mutation ${i}`).toBe(true);
    }
  });
});
