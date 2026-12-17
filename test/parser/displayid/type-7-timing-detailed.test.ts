import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
  parseType7DetailedTimingBlock,
} from '#src/parser/displayid';
import type { AspectRatioKind } from '#src/parser/displayid/aggregate-displayid-data';

const timing4k = [
  0xbf, 0x27, 0x09, 0xa4, 0xff, 0x0e, 0x2f, 0x02, 0x57, 0x80, 0x2b, 0x00, 0x6f,
  0x08, 0x59, 0x00, 0x03, 0x00, 0x04, 0x00,
];

describe('parseType7DetailedTimingBlock', () => {
  it('parses one type vii detailed timing descriptor', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
      0x00,
      20,
      ...timing4k,
    ]);

    const block = parseType7DetailedTimingBlock(bytes);
    const descriptor = block.descriptors[0]!;

    expect(block.revision).toBe(0);
    expect(descriptor.pixelClockKHz).toBe(600000);
    expect(descriptor.aspectRatio.name).toBe<AspectRatioKind>('ratio_16_9');
    expect(descriptor.isInterlaced).toBe(false);
    expect(descriptor.stereo3dSupport.value).toBe(1);
    expect(descriptor.isPreferred).toBe(true);
    expect(descriptor.horizontalActivePixels).toBe(3840);
    expect(descriptor.horizontalBlankPixels).toBe(560);
    expect(descriptor.horizontalFrontPorchPixels).toBe(88);
    expect(descriptor.horizontalSyncWidthPixels).toBe(44);
    expect(descriptor.horizontalSyncPolarityPositive).toBe(true);
    expect(descriptor.verticalActiveLines).toBe(2160);
    expect(descriptor.verticalBlankLines).toBe(90);
    expect(descriptor.verticalFrontPorchLines).toBe(4);
    expect(descriptor.verticalSyncWidthLines).toBe(5);
    expect(descriptor.verticalSyncPolarityPositive).toBe(false);
  });

  it('advances past each descriptor’s additional byte', () => {
    const timing1080p = [
      0x13, 0x44, 0x02, 0x04, 0x7f, 0x07, 0x17, 0x01, 0x57, 0x80, 0x2b, 0x00,
      0x37, 0x04, 0x2c, 0x00, 0x03, 0x80, 0x04, 0x00,
    ];
    const bytes = Uint8Array.of(
      0xff,
      0xff,
      DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
      0x19, // One additional byte, DSC pass-through, revision 1.
      42,
      ...timing4k,
      0xa5,
      ...timing1080p,
      0x67,
      0xff,
    );

    const block = parseType7DetailedTimingBlock(bytes, 2);

    expect(block.revision).toBe(1);
    expect(block.descriptors).toMatchObject([
      {
        pixelClockKHz: 600000,
        horizontalActivePixels: 3840,
        verticalActiveLines: 2160,
      },
      {
        pixelClockKHz: 148500,
        horizontalActivePixels: 1920,
        verticalActiveLines: 1080,
      },
    ]);
  });

  it('accepts complete extended descriptors within the 248-byte payload limit', () => {
    const descriptor = [...timing4k, 0xa5, 0x67];
    const payload = Array.from({ length: 11 }, () => descriptor).flat();
    const bytes = Uint8Array.of(
      DISPLAYID_TYPE_7_DETAILED_TIMING_TAG,
      0x20,
      payload.length,
      ...payload,
    );

    expect(parseType7DetailedTimingBlock(bytes).descriptors).toHaveLength(11);
  });

  it.each([
    {
      description: 'an undersized descriptor',
      header: 0x10,
      size: 20,
      available: 20,
    },
    {
      description: 'a partial second descriptor',
      header: 0x10,
      size: 40,
      available: 40,
    },
    {
      description: 'a truncated payload',
      header: 0x10,
      size: 21,
      available: 20,
    },
    {
      description: 'a payload over 248 bytes',
      header: 0x50,
      size: 250,
      available: 250,
    },
  ])('rejects $description', ({ header, size, available }) => {
    const bytes = new Uint8Array(3 + available);
    bytes.set([DISPLAYID_TYPE_7_DETAILED_TIMING_TAG, header, size]);

    expect(() => parseType7DetailedTimingBlock(bytes)).toThrow(
      /payloadLength invalid/,
    );
  });
});
