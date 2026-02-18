import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG,
  parseType8EnumeratedTimingBlock,
} from '../../../src/parser/displayid';

describe('parseType8EnumeratedTimingBlock', () => {
  it('parses one-byte timing code list', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG,
      0x42,
      2,
      16,
      97,
    ]);

    const block = parseType8EnumeratedTimingBlock(bytes);

    expect(block.revision).toBe(2);
    expect(block.timingCodeSize.name).toBe('one_byte');
    expect(block.timingCodeType.name).toBe('cta_vic');
    expect(block.timingCodes.map((c) => c.valueU8)).toEqual([16, 97]);
  });

  it('parses two-byte timing code list in little-endian', () => {
    const bytes = new Uint8Array([
      DISPLAYID_TYPE_8_ENUMERATED_TIMING_TAG,
      0x08,
      4,
      0x34,
      0x12,
      0x78,
      0x56,
    ]);

    const block = parseType8EnumeratedTimingBlock(bytes);

    expect(block.timingCodeSize.name).toBe('two_byte');
    expect(block.timingCodes[0]?.valueU16LE).toBe(0x1234);
    expect(block.timingCodes[1]?.valueU16LE).toBe(0x5678);
  });
});
