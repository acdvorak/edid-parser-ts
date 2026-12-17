import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  extractEdidReportBytes,
  importEdidReport,
} from '#src/scripts/edid-reference-report';

const excerpts = new URL('../fixtures/edid-report-excerpts/', import.meta.url);
const acerTile = readFileSync(
  new URL('acer-xv273k-tile-1-current.txt', excerpts),
  'utf8',
);
const lenovo = readFileSync(
  new URL('lenovo-len9051-archive.txt', excerpts),
  'utf8',
);
const edo = readFileSync(new URL('edo-edo1420-current.txt', excerpts), 'utf8');
const philips = readFileSync(
  new URL('philips-4650-archive.txt', excerpts),
  'utf8',
);
const cta = readFileSync(
  new URL('synthetic-cta-current.txt', excerpts),
  'utf8',
);

const acerTileHash =
  '9165a06fb8ae2b7421f9e1a81bd3baaed525a3566c6826041e5b768f1aa749c8';
const lenovoHash =
  'f34d84aa50b7db4045578dd07fdf336f45bba20e9ed7d2fb2c50e36c073739be';
const edoHash =
  'e42a149257c6499a86f08d2b8e5a18650a127dffb9502138bccbff4be9b0aa7a';
const philipsHash =
  '2ca50284fe815f2bc5f77518586a084981d9daf4ce41fbb7e115519e390a50b1';
const ctaHash =
  'ab5d0789f7cb163ca3a2f1211db25e8fd9982f143e9c67b896ebfdc653f14f34';

function replaceLeadingHex(report: string, bytes: Buffer): string {
  const lines = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
  const prose = report.slice(report.indexOf('\n----------------\n'));
  return `edid-decode (hex):\n\n${lines.join(' ')}\n${prose}`;
}

describe('edid-decode report importer', () => {
  it('reads only the leading hex section and preserves both copies of a repeated payload', () => {
    const annotated = lenovo.replaceAll('\n', '\r\n') + '\r\n02 ff 77';
    const bytes = extractEdidReportBytes(annotated);
    expect(bytes.length).toBe(256);
    expect(bytes.subarray(0, 128)).toEqual(bytes.subarray(128));
    const { base, extensions } = importEdidReport(annotated, lenovoHash);
    expect(base).toMatchObject({
      vendorId: 'LEN',
      productCode: 36945,
      version: 1,
      revision: 4,
      date: { kind: 'manufacture', year: 2019, week: 12 },
      imageSizeMm: { width: 340, height: 190 },
      chromaticity: {
        red: [604, 358],
        green: [338, 568],
        blue: [157, 122],
        white: [321, 337],
      },
      checksum: 0x1f,
      standardTimings: [],
      detailedTimings: [
        {
          width: 1920,
          height: 1080,
          interlaced: false,
          frameRateHz: 60.001038,
          pixelClockKHz: 138780,
        },
      ],
      textDescriptors: [
        { type: 'text', text: '0<56HGA-EA3' },
        { type: 'text', text: 'CMN' },
        { type: 'text', text: 'N156HGA-EA3' },
      ],
    });
    expect(base.declaredExtensions).toBeUndefined();
    expect(extensions).toStrictEqual([
      {
        index: 1,
        kind: 'other',
        title: 'Unknown EDID Extension Block 0x00',
        checksum: 0x1f,
      },
    ]);
  });

  it.each([
    [
      'a marker after prose',
      `Summary of a capture\n${lenovo}`,
      /Missing leading/,
    ],
    [
      'a missing separator',
      lenovo.split('----------------')[0] ?? '',
      /Missing separator/,
    ],
    [
      'a corrupt byte row',
      lenovo.replace('00 ff ff ff', '00 ff x2 ff'),
      /Invalid byte row/,
    ],
  ])('rejects %s', (_name, input, error) => {
    expect(() => extractEdidReportBytes(input)).toThrow(error);
  });

  it('rejects a sound report for different bytes and a mixed report with a stale checksum', () => {
    expect(() => importEdidReport(edo, extractEdidReportBytes(lenovo))).toThrow(
      /SHA-256 .* does not match/,
    );
    const staleChecksum = edo.replace('  Checksum: 0x55', '  Checksum: 0x00');
    expect(() => importEdidReport(staleChecksum, edoHash)).toThrow(
      /DisplayID block 1 prints an inner checksum byte different/,
    );
  });

  it('requires the base product code in its own scope', () => {
    const missingBaseCode = edo
      .replace('    Model: 5152\n', '')
      .replace('    Product Code: 1420', '    Model: 1420');
    expect(() => importEdidReport(missingBaseCode, edoHash)).toThrow(
      /Missing required .*base numeric product code/,
    );
  });

  it('retains nominal standard timings alongside duplicate calculated timings', () => {
    const { base } = importEdidReport(philips, philipsHash);
    const calculated = {
      width: 1280,
      height: 720,
      interlaced: false,
      frameRateHz: 60,
      pixelClockKHz: 74250,
    };
    expect(base.standardTimings).toStrictEqual([
      { width: 640, height: 360, nominalRefreshRateHz: 85 },
      { width: 800, height: 450, nominalRefreshRateHz: 85 },
      { width: 1024, height: 576, nominalRefreshRateHz: 85 },
      { width: 1152, height: 648, nominalRefreshRateHz: 75 },
      calculated,
      calculated,
    ]);
  });

  it('rejects foreign prose even when the checksum bytes and block count match', () => {
    // The low product byte increases by one and the high byte decreases by
    // one, so both complete captures retain the same base checksum byte.
    const wrongProse = lenovo.replace('    Model: 36945', '    Model: 36690');
    const matchingProse = wrongProse.replaceAll('30 ae 51 90', '30 ae 52 8f');
    const matchingBytes = extractEdidReportBytes(matchingProse);
    expect(matchingBytes[127]).toBe(0x1f);
    expect(
      importEdidReport(matchingProse, matchingBytes).base.productCode,
    ).toBe(36690);
    expect(() => importEdidReport(wrongProse, lenovoHash)).toThrow(
      /base numeric product code reports 36690, hex dump encodes 36945/,
    );
  });

  it('rejects extension header prose that conflicts with the wire header', () => {
    const ctaRevisionMismatch = cta.replace('  Revision: 3', '  Revision: 2');
    expect(() => importEdidReport(ctaRevisionMismatch, ctaHash)).toThrow(
      /CTA block 1 revision reports 2, hex dump encodes 3/,
    );
    const displayIdCountMismatch = edo.replace(
      '  Extension Count: 0',
      '  Extension Count: 1',
    );
    expect(() => importEdidReport(displayIdCountMismatch, edoHash)).toThrow(
      /DisplayID block 1 extension count reports 1, hex dump encodes 0/,
    );
  });

  it('distinguishes omitted historical CTA flags from explicit current values', () => {
    // Older reports such as Lenovo LEN9156/079F801041ED skip all flag prose
    // when the DTD offset is zero, even when the flag byte is nonzero.
    const bytes = extractEdidReportBytes(cta);
    bytes.fill(0, 128);
    bytes.set([0x02, 0x03, 0x00, 0x20], 128);
    bytes[255] = 0xdb;
    const base = cta.slice(0, cta.indexOf('Block 1, CTA-861 Extension Block:'));
    const header = 'Block 1, CTA-861 Extension Block:\n  Revision: 3\n';
    const checksum = 'Checksum: 0xdb\n';
    const archived = replaceLeadingHex(base + header + checksum, bytes);
    expect(
      importEdidReport(archived, bytes, 'historical').extensions[0],
    ).toMatchObject({
      kind: 'cta',
      flags: undefined,
      dataBlocks: [],
      detailedTimings: [],
    });
    expect(() => importEdidReport(archived, bytes)).toThrow(
      /missing required .*native detailed mode count/i,
    );
    const currentFlags = '  Supports YCbCr 4:4:4\n  Native detailed modes: 0\n';
    const current = replaceLeadingHex(
      base + header + currentFlags + checksum,
      bytes,
    );
    expect(importEdidReport(current, bytes).extensions[0]).toMatchObject({
      kind: 'cta',
      flags: { basicAudio: false, ycbcr444: true, nativeDetailedModes: 0 },
    });
    const missingCount = current.replace('  Native detailed modes: 0\n', '');
    expect(() => importEdidReport(missingCount, bytes, 'historical')).toThrow(
      /missing required .*native detailed mode count/i,
    );
  });

  it('keeps embedded CTA separate from DisplayID timing and parameters', () => {
    const { base, extensions } = importEdidReport(edo, edoHash);
    expect(base.productCode).toBe(5152);
    expect(extensions).toHaveLength(1);
    const extension = extensions[0];
    expect(extension).toMatchObject({
      kind: 'displayid',
      version: 2,
      revision: 0,
      extensionCount: 0,
      checksum: 0x90,
      innerChecksum: 0x55,
    });
    if (extension?.kind !== 'displayid') {
      throw new Error('Missing DisplayID reference block');
    }
    expect(extension.dataBlocks.map(({ kind }) => kind)).toEqual([
      'other',
      'params',
      'other',
      'timing',
      'embeddedCta',
    ]);
    expect(extension.dataBlocks[1]).toMatchObject({
      kind: 'params',
      imageSizeMm: { width: 300, height: 200 },
      nativeResolution: { width: 2880, height: 1920 },
      nativeColorDepth: 10,
    });
    expect(extension.dataBlocks[3]).toMatchObject({
      kind: 'timing',
      timingType: 7,
      timings: [
        { label: 'DTD', preferred: true, frameRateHz: 120 },
        { label: 'DTD', preferred: false, frameRateHz: 144 },
      ],
    });
    expect(extension.dataBlocks[4]).toMatchObject({
      kind: 'embeddedCta',
      dataBlocks: [
        {
          kind: 'colorimetry',
          standards: [
            'xvYCC709',
            'opRGB',
            'BT2020cYCC',
            'BT2020YCC',
            'BT2020RGB',
          ],
        },
        {
          kind: 'hdr',
          maxLuminanceCode: 139,
          maxFrameAverageLuminanceCode: 128,
          minLuminanceCode: 7,
        },
      ],
    });
  });

  it('retains the zero-based location reported for the second Acer tile', () => {
    const { extensions } = importEdidReport(acerTile, acerTileHash);
    const section = extensions[0];
    if (section?.kind !== 'displayid') {
      throw new Error('Missing DisplayID reference block');
    }
    expect(
      section.dataBlocks.find(({ kind }) => kind === 'tiled'),
    ).toStrictEqual({
      kind: 'tiled',
      tileCount: { width: 2, height: 1 },
      tileResolution: { width: 1920, height: 2160 },
      tileLocation: { column: 1, row: 0 },
    });
  });

  it('rejects an unrelated DisplayID section standing in for embedded CTA evidence', () => {
    const wrongSection = edo.replace(
      '  HDR Static Metadata Data Block:',
      '  Adaptive Sync Data Block:',
    );
    expect(() => importEdidReport(wrongSection, edoHash)).toThrow(
      /embedded CTA section 2 does not match its wire tag/,
    );
  });

  it('rejects colorimetry prose for an unsupported embedded CTA tag', () => {
    const bytes = extractEdidReportBytes(edo);
    const scope = bytes.indexOf(Buffer.from([0x81, 0, 0x0b, 0xe3, 0x05]), 128);
    expect(scope).toBeGreaterThan(128);
    bytes[scope + 4] = 0x12;
    bytes[128 + 5 + bytes.readUInt8(130)] = 0x48;
    // Changing the colorimetry tag to HDMI audio and updating the inner
    // checksum leaves the outer checksum unchanged.
    const mismatched = replaceLeadingHex(
      edo.replace('  Checksum: 0x55', '  Checksum: 0x48'),
      bytes,
    );
    expect(() => importEdidReport(mismatched, bytes)).toThrow(
      /embedded CTA section 1 does not match its wire tag/,
    );
  });

  it.each([
    [
      'an erased CTA Video Data Block',
      /^ {2}Video Data Block:\n(?: {4}[^\n]*\n)+/m,
      /CTA block 1 data block count reports 5, hex dump encodes 6/,
    ],
    [
      'a deleted duplicate video descriptor',
      /^ {4}VIC +16:[^\n]*\(native\)\n(?= {4}Unknown \(VIC +255\))/m,
      /CTA block 1 section 1 video descriptor count reports 3, hex dump encodes 4/,
    ],
    [
      'an erased zero HDR luminance code',
      /^ {4}Desired content max luminance: 0[^\n]*\n/m,
      /CTA block 1 section 5 max luminance code reports missing, hex dump encodes 0/,
    ],
    [
      'an erased HDR transfer-function heading',
      /^ {4}Electro optical transfer functions:\n/m,
      /Missing required edid-decode CTA block 1 section 5 HDR transfer-function heading/,
    ],
    [
      'an erased HDR static metadata heading',
      /^ {4}Supported static metadata descriptors:\n/m,
      /Missing required edid-decode CTA block 1 section 5 HDR static metadata heading/,
    ],
  ])(
    'rejects %s when the leading hex remains intact',
    (_name, deletion, error) => {
      expect(deletion.test(cta)).toBe(true);
      expect(() =>
        importEdidReport(cta.replace(deletion, ''), ctaHash),
      ).toThrow(error);
    },
  );

  it('retains a truncated CTA block heading without importing values beyond its range', () => {
    const bytes = extractEdidReportBytes(cta);
    bytes[130] = bytes.readUInt8(130) - 1;
    const checksum = (bytes.readUInt8(255) + 1) & 0xff;
    bytes[255] = checksum;
    const prose = cta.replace(
      /^Checksum: 0x[\da-f]{2}(?= +Unused)/m,
      `Checksum: 0x${checksum.toString(16).padStart(2, '0')}`,
    );
    const extension = importEdidReport(replaceLeadingHex(prose, bytes), bytes)
      .extensions[0];
    if (extension?.kind !== 'cta') {
      throw new Error('Missing CTA reference block');
    }
    expect(extension.dataBlocks[0]).toMatchObject({ kind: 'video' });
    expect(extension.dataBlocks.at(-1)).toStrictEqual({
      kind: 'other',
      title: 'Vendor-Specific Data Block (HDMI Forum), OUI C4-5D-D8',
    });
  });

  it('preserves CTA order, duplicate descriptors, and zero or false values', () => {
    const { extensions } = importEdidReport(cta, ctaHash);
    const extension = extensions[0];
    expect(extension).toMatchObject({
      kind: 'cta',
      revision: 3,
      flags: {
        underscan: false,
        basicAudio: true,
        ycbcr444: false,
        ycbcr422: false,
        nativeDetailedModes: 0,
      },
      detailedTimings: [
        {
          width: 1920,
          height: 1080,
          interlaced: true,
          frameRateHz: 30,
          pixelClockKHz: 74250,
        },
      ],
      dataBlocks: [
        {
          kind: 'video',
          descriptors: [
            { vic: 16, native: true },
            { vic: 16, native: false },
            { vic: 16, native: true },
            { vic: 255 },
          ],
        },
        {
          kind: 'audio',
          descriptors: [
            {
              codec: 'Linear PCM',
              maxChannels: 2,
              sampleRatesKHz: [48, 44.1, 32],
              sampleSizesBits: [24, 20, 16],
              maxBitRateKbps: undefined,
            },
            {
              codec: 'Linear PCM',
              maxChannels: 8,
              sampleRatesKHz: [192, 32],
              sampleSizesBits: [24],
            },
          ],
        },
        {
          kind: 'ycbcr420Map',
          all: false,
          vics: [16, 16],
          unresolvedIndices: [16],
        },
        { kind: 'colorimetry', standards: ['BT2020RGB'] },
        {
          kind: 'hdr',
          eotfs: ['Traditional gamma - SDR luminance range', 'SMPTE ST2084'],
          staticMetadataTypes: [1],
          maxLuminanceCode: 0,
          maxFrameAverageLuminanceCode: 128,
          minLuminanceCode: 0,
        },
        {
          kind: 'hdmiForumVendor',
          version: 1,
          scdc: true,
          allm: false,
          maxTmdsMHz: 600,
          vrrMinHz: 0,
          vrrMaxHz: 0,
        },
      ],
    });
  });
});
