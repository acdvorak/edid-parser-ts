import { assert, describe, expect, expectTypeOf, it } from 'vitest';

import { type EDID, parseEdid } from '#src/index';

import { calculateChecksum, LG_31MU97_BYTES } from '#test/edid-test-data';

function buildEdidWithDisplayId(): Uint8Array {
  const edid = new Uint8Array(256);
  const base = edid.subarray(0, 128);
  base.set(LG_31MU97_BYTES.subarray(0, 128));
  base[126] = 1;
  base[127] = calculateChecksum([...base]);

  const payload = [
    0x81,
    0x00,
    0x02,
    0x41,
    0x10, // Encapsulated CTA video block.
    0x2e,
    0x82,
    0x01,
    0xab, // Unknown DisplayID block.
  ];
  const extension = edid.subarray(128);
  extension.set([0x70, 0x20, payload.length, 0x02, 0x00, ...payload]);
  const payloadEnd = 5 + payload.length;
  extension[payloadEnd] = calculateChecksum([
    ...extension.subarray(1, payloadEnd),
  ]);
  extension[127] = calculateChecksum([...extension]);

  return edid;
}

describe('parseEdid raw byte options', () => {
  const input = buildEdidWithDisplayId();

  it('omits raw byte properties from compact results at every level', () => {
    const compact = parseEdid(input);
    const explicitlyCompact = parseEdid(input, { keepRawBytes: false });
    expectTypeOf(compact).toEqualTypeOf<EDID.ParsedEdid>();
    expectTypeOf(explicitlyCompact).toEqualTypeOf<EDID.ParsedEdid>();
    expectTypeOf(compact.baseBlock.vendorId).toEqualTypeOf<
      EDID.ParsedEdidWithRawBytes['baseBlock']['vendorId']
    >();
    expect(explicitlyCompact).toStrictEqual(compact);

    const extension = compact.extensions[0];
    const ctaBlock = extension?.displayId?.dataBlocks[0];
    assert(extension && ctaBlock?.kind === 'cta_861_displayid');
    const child = ctaBlock.ctaBlocks[0];
    assert(child);

    expectTypeOf(compact).not.toHaveProperty('bytes');
    expectTypeOf(compact.baseBlock).not.toHaveProperty('bytes');
    expectTypeOf(extension).not.toHaveProperty('bytes');
    expectTypeOf(ctaBlock).not.toHaveProperty('bytes');
    expectTypeOf(child).not.toHaveProperty('descriptors');

    expect(compact).not.toHaveProperty('bytes');
    expect(compact.baseBlock).not.toHaveProperty('bytes');
    expect(extension).not.toHaveProperty('bytes');
    expect(ctaBlock).not.toHaveProperty('bytes');
    expect(child).not.toHaveProperty('descriptors');
    expect(child).toMatchObject({ tag: { value: 2 }, length: 1 });
    expect(extension.dataBlockCollection?.[0]).toBe(child);
    expect(extension.displayId?.dataBlocks[1]).toEqual({
      kind: 'unknown_displayid_block',
      tag: 0x2e,
      revision: 2,
    });
  });

  it('returns required raw bytes when explicitly requested', () => {
    const raw = parseEdid(input, { keepRawBytes: true });
    expectTypeOf(raw).toEqualTypeOf<EDID.ParsedEdidWithRawBytes>();

    const extension = raw.extensions[0];
    const ctaBlock = extension?.displayId?.dataBlocks[0];
    assert(extension && ctaBlock?.kind === 'cta_861_displayid');
    const child = ctaBlock.ctaBlocks[0];
    assert(child);

    expectTypeOf(raw.bytes).toEqualTypeOf<Uint8Array>();
    expectTypeOf(raw.baseBlock.bytes).toEqualTypeOf<Uint8Array>();
    expectTypeOf(extension.bytes).toEqualTypeOf<Uint8Array>();
    expectTypeOf(ctaBlock.bytes).toEqualTypeOf<Uint8Array>();
    expectTypeOf(child.descriptors).toEqualTypeOf<Uint8Array>();

    expect(raw.bytes).toEqual(input);
    expect(raw.baseBlock.bytes).toEqual(input.subarray(0, 128));
    expect(extension.bytes).toEqual(input.subarray(128));
    expect(ctaBlock.bytes).toEqual(Uint8Array.of(0x81, 0, 2, 0x41, 0x10));
    expect(child.descriptors).toEqual(Uint8Array.of(0x10));
    expect(extension.displayId?.dataBlocks[1]?.bytes).toEqual(
      Uint8Array.of(0x2e, 0x82, 0x01, 0xab),
    );
    expect(raw.baseBlock.dtds).toStrictEqual(parseEdid(input).baseBlock.dtds);
  });

  it.each([true, false])(
    'narrows a runtime raw-byte option of %s',
    (keepRawBytes) => {
      const result = parseEdid(input, { keepRawBytes });
      expectTypeOf(result).toEqualTypeOf<
        EDID.ParsedEdid | EDID.ParsedEdidWithRawBytes
      >();
      expect('bytes' in result).toBe(keepRawBytes);

      if ('bytes' in result) {
        expectTypeOf(result.bytes).toEqualTypeOf<Uint8Array>();
        expect(result.bytes).toEqual(input);
      }
    },
  );
});
