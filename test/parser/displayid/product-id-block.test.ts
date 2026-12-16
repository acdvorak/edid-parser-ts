import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_PRODUCT_ID_TAG,
  parseProductIdBlock,
} from '#src/parser/displayid';

describe('parseProductIdBlock', () => {
  it('parses product id, manufacture date, serial, and name', () => {
    const bytes = new Uint8Array([
      DISPLAYID_PRODUCT_ID_TAG,
      0x01,
      0x11,
      0x00,
      0x1a,
      0x2b,
      0x34,
      0x12,
      0x78,
      0x56,
      0x34,
      0x12,
      0x20,
      0x19,
      0x05,
      0x50,
      0x41,
      0x4e,
      0x45,
      0x4c,
    ]);

    const block = parseProductIdBlock(bytes);

    expect(block.kind).toBe('product_identification');
    expect(block.tag).toBe(DISPLAYID_PRODUCT_ID_TAG);
    expect(block.revision).toBe(1);
    expect(block.ouiString).toBe('00-1A-2B');
    expect(block.productIdCodeLe).toBe(0x1234);
    expect(block.serialNumberLe).toBe(0x12345678);
    expect(block.manufactureWeek).toBe(32);
    expect(block.manufactureYear).toBe(2025);
    expect(block.productNameAscii).toBe('PANEL');
  });

  it.each([
    [20, 0x0e, 20, 2014],
    [0x00, 0x01, undefined, 2001],
    [20, 0x00, 20, undefined],
    [0x00, 0x00, undefined, undefined],
    [0xff, 0x0e, undefined, undefined],
    [0xff, 0x0f, undefined, 2015],
  ])(
    'decodes manufacture date from week byte %i and year byte %i',
    (week, year, expectedWeek, expectedYear) => {
      const bytes = Uint8Array.of(
        DISPLAYID_PRODUCT_ID_TAG,
        0x00,
        0x0c,
        0xaa,
        0xbb,
        0xcc,
        0x01,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        week,
        year,
        0x00,
      );

      const block = parseProductIdBlock(bytes);

      expect(block.manufactureWeek).toBe(expectedWeek);
      expect(block.manufactureYear).toBe(expectedYear);
    },
  );

  it('drops implausible far-future model year', () => {
    const bytes = new Uint8Array([
      DISPLAYID_PRODUCT_ID_TAG,
      0x00,
      0x0c,
      0xaa,
      0xbb,
      0xcc,
      0x01,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0xff,
      0x7f,
      0x00,
    ]);

    const block = parseProductIdBlock(bytes);

    expect(block.manufactureYear).toBeUndefined();
    expect(block.manufactureWeek).toBeUndefined();
    expect(block.serialNumberLe).toBeUndefined();
  });
});
