import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_CTA_861_TAG,
  parseCta861DisplayIdBlock,
} from '#src/parser/displayid';

describe('parseCta861DisplayIdBlock', () => {
  it.each([0, 2])(
    'reports CTA child offsets from the parent at byte %i',
    (offset) => {
      const bytes = new Uint8Array([
        ...new Uint8Array(offset),
        DISPLAYID_CTA_861_TAG,
        0x04,
        0x06,
        0x43,
        0x11,
        0x22,
        0x33,
        0xe1,
        0x99,
      ]);

      const block = parseCta861DisplayIdBlock(bytes, offset);

      expect(block.revision).toBe(4);
      expect(block.ctaBlocks).toHaveLength(2);
      expect(block.ctaBlocks[0]?.tag.value).toBe(2);
      expect(block.ctaBlocks[0]?.length).toBe(3);
      expect(Array.from(block.ctaBlocks[0]?.descriptors ?? [])).toEqual([
        0x11, 0x22, 0x33,
      ]);
      expect(block.ctaBlocks[0]?.byteOffset).toBe(3);
      expect(block.ctaBlocks[1]?.tag.value).toBe(7);
      expect(block.ctaBlocks[1]?.length).toBe(1);
      expect(block.ctaBlocks[1]?.byteOffset).toBe(7);
    },
  );

  it.each([
    { position: 'the first child', prefix: [] },
    { position: 'a later child', prefix: [0xe1, 0x99] },
  ])('throws by default when $position overruns the payload', ({ prefix }) => {
    const bytes = new Uint8Array([
      DISPLAYID_CTA_861_TAG,
      0x00,
      prefix.length + 4,
      ...prefix,
      0x45,
      0x11,
      0x22,
      0x33,
    ]);

    expect(() => parseCta861DisplayIdBlock(bytes)).toThrow(/overruns payload/i);
  });
});
