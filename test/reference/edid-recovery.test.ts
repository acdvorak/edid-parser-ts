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
