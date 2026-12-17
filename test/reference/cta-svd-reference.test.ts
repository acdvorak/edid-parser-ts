import { expect, it } from 'vitest';

import { parseEdid } from '#src/index';
import type { CtaDataBlockReference } from '#src/scripts/edid-reference-report';

import {
  calculateChecksum,
  createFullEdidArray,
  FAKE_1080P60,
} from '#test/edid-test-data';

import {
  assertCtaDataBlocks,
  readCtaStandardVics,
} from './assert-cta-reference';

function padBlock(bytes: number[]): number[] {
  const block = Array.from({ length: 128 }, (_, index) => bytes[index] ?? 0);
  block[127] = calculateChecksum(block);
  return block;
}

it('keeps reserved wire slots when matching later native markers and a global 4:2:0 bitmap', () => {
  const base = createFullEdidArray(FAKE_1080P60).slice(0, 128);
  base[126] = 2;
  const first = padBlock([2, 3, 8, 0, 0x43, 16, 0, 0x84]);
  const second = padBlock([2, 3, 10, 0, 0x42, 0x80, 0x84, 0xe2, 0x0f, 0x5a]);
  const bytes = Uint8Array.from([...padBlock(base), ...first, ...second]);
  const firstCta = bytes.subarray(128, 256);
  const secondCta = bytes.subarray(256);
  const allVics = [firstCta, secondCta].flatMap(readCtaStandardVics);
  const parsed = parseEdid(bytes).extensions[1]?.dataBlockCollection ?? [];
  const reference: CtaDataBlockReference[] = [
    { kind: 'video', descriptors: [{ vic: 4, native: true }] },
    {
      kind: 'ycbcr420Map',
      all: false,
      // edid-decode reports both reserved slots as VIC 0 in bitmap output.
      vics: [0, 0, 4],
      unresolvedIndices: [7],
    },
  ];
  function assertSecondCta(): void {
    assertCtaDataBlocks(
      'second CTA extension',
      parsed,
      reference,
      allVics,
      (field, projection, expected) => {
        expect(projection, field).toStrictEqual(expected);
      },
      secondCta,
    );
  }

  expect(allVics).toStrictEqual([16, 0, 4, 128, 4]);
  assertSecondCta();

  const video = parsed[0];
  const native =
    video && 'shortVideoDescriptors' in video
      ? video.shortVideoDescriptors[1]
      : undefined;
  if (!native) {
    throw new Error(
      'The guard needs the native descriptor after the reserved slot',
    );
  }
  native.isNativeResolution = false;
  expect(assertSecondCta).toThrow('SVD 2 native marker');
});
