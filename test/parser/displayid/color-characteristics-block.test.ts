import { describe, expect, it } from 'vitest';

import {
  ColorCoordinateSystem,
  ColorProductionMode,
  DISPLAYID_COLOR_CHARACTERISTICS_TAG,
  parseColorCharacteristicsBlock,
} from '#src/parser/displayid';

describe('parseColorCharacteristicsBlock', () => {
  it('parses explicit primaries and white points in xy mode', () => {
    const bytes = new Uint8Array([
      DISPLAYID_COLOR_CHARACTERISTICS_TAG,
      0x19,
      0x0a,
      0xa1,
      0x00,
      0x01,
      0x20,
      0x00,
      0x03,
      0x40,
      0x55,
      0x65,
      0x66,
    ]);

    const block = parseColorCharacteristicsBlock(bytes);

    expect(block.revision).toBe(1);
    expect(block.coordinateSystem).toBe(ColorCoordinateSystem.xy1931);
    expect(block.transferCharacteristicId).toBe(3);
    expect(block.colorProduction).toBe(ColorProductionMode.temporal);
    expect(block.numPrimaries).toBe(2);
    expect(block.numWhitePoints).toBe(1);
    expect(block.primaries).toHaveLength(2);
    expect(block.whitePoints).toHaveLength(1);
    expect(block.primaries?.[0]?.x_or_u.raw12).toBe(0x100);
    expect(block.primaries?.[0]?.y_or_v.raw12).toBe(0x200);
    expect(block.whitePoints[0]?.x_or_u.raw12).toBe(0x555);
    expect(block.whitePoints[0]?.y_or_v.raw12).toBe(0x666);
  });

  it('parses standard color space when primary count is zero', () => {
    const bytes = new Uint8Array([
      DISPLAYID_COLOR_CHARACTERISTICS_TAG,
      0xf9,
      0x05,
      0x01,
      0x04,
      0x00,
      0x00,
      0x00,
    ]);

    const block = parseColorCharacteristicsBlock(bytes);

    expect(block.coordinateSystem).toBe(ColorCoordinateSystem.uv1976);
    expect(block.transferCharacteristicId).toBe(15);
    expect(block.numPrimaries).toBe(0);
    expect(block.standardColorSpaceId?.name).toBe('dci_p3');
    expect(block.primaries).toBeUndefined();
    expect(block.whitePoints).toHaveLength(1);
  });
});
