import { readdirSync, readFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { EDID } from '#src/index';

import {
  assertEdidReference,
  type EdidDeviation,
  type EdidFixture,
  type ExpectedEdid,
  sha256Pattern,
} from './assert-edid-reference';

const corpusUrl = new URL('../fixtures/edid/', import.meta.url);
const manifest = JSON.parse(
  readFileSync(new URL('manifest.json', corpusUrl), 'utf8'),
) as { schemaVersion: number; selectionDate: string; fixtures: EdidFixture[] };

function historicalColorDepth(
  reference: number,
  accepted: number,
  block = 1,
): EdidDeviation {
  return {
    field: `block ${block} · DisplayID params 1 · historical color depth`,
    rule: 'decode the three-bit color depth according to DisplayID 2.0 Table 4-14',
    reference,
    accepted,
  };
}

function invalidYearByte(): EdidDeviation {
  return {
    field: 'block 0 · manufacture year and week',
    rule: 'omit 2245 from an encoded year of 0xff',
    reference: [2245, undefined],
    accepted: [undefined, undefined],
  };
}

function historicalZeroVrrBounds(
  block: number,
  allm?: boolean,
  minHz?: number,
): EdidDeviation {
  return {
    field: `block ${block} · HDMI Forum block 1 · historical feature evidence`,
    rule: 'the current report prints the encoded zero VRR bounds',
    reference: [allm, minHz, undefined],
    accepted: [allm ?? false, minHz ?? 0, 0],
  };
}

const deviations: Record<string, readonly EdidDeviation[]> = {
  'auo-a3b2': [historicalColorDepth(10, 8)],
  'auo-5ab1': [historicalColorDepth(10, 8)],
  'auo-8fae': [historicalColorDepth(10, 8)],
  'boe-0bc9': [historicalColorDepth(10, 8)],
  'boe-0c42': [historicalColorDepth(10, 8)],
  'boe-0c58': [historicalColorDepth(12, 10, 2)],
  'boe-0d20': [historicalColorDepth(12, 10, 2)],
  'boe-0d44': [historicalColorDepth(10, 8)],
  'boe-0d5a': [historicalColorDepth(12, 10, 2)],
  'boe-0d79': [historicalColorDepth(10, 8)],
  'edo-1420': [historicalColorDepth(12, 10)],
  'len-41af': [historicalColorDepth(10, 8)],
  'samsung-4179': [historicalColorDepth(10, 8)],
  'samsung-420a': [historicalColorDepth(12, 10)],
  'sdc-420c': [historicalColorDepth(12, 10)],
  'sdc-420d': [historicalColorDepth(12, 10)],
  'sdc-4214': [historicalColorDepth(10, 8)],
  'sdc-4218': [historicalColorDepth(12, 10)],
  'sdc-4219': [historicalColorDepth(12, 10)],
  'sdc-421b': [historicalColorDepth(12, 10)],
  'sdc-421f': [historicalColorDepth(12, 10)],
  'sdc-4301': [historicalColorDepth(12, 10, 2)],
  'sharp-15a6': [historicalColorDepth(10, 8)],
  'shp-158e': [historicalColorDepth(12, 10)],
  'shp-15b3': [historicalColorDepth(12, 10)],
  'tma-2039': [historicalColorDepth(12, 10, 2)],
  'tma-2045': [historicalColorDepth(12, 10)],
  'vxn-1421': [historicalColorDepth(12, 10)],
  'loewe-0810': [invalidYearByte()],
  'sam-72c1': [invalidYearByte()],
  'sam-777f': [invalidYearByte()],
  'viotek-0027': [invalidYearByte()],
  'amz-0000': [historicalZeroVrrBounds(1, true, 48)],
  'aoc-0ccd-lpcm-3d': [historicalZeroVrrBounds(1)],
  'aus-3207': [historicalZeroVrrBounds(1), historicalZeroVrrBounds(3)],
  'aus-32f2': [
    historicalZeroVrrBounds(1, true),
    historicalZeroVrrBounds(3, true),
  ],
  'bnq-7fe4': [historicalZeroVrrBounds(1), historicalZeroVrrBounds(3)],
  'msi-4fa8': [historicalZeroVrrBounds(1), historicalZeroVrrBounds(3)],
  'samsung-7203': [historicalZeroVrrBounds(1, true)],
  'viz-0004': [historicalZeroVrrBounds(1, true, 40)],
  'vizio-0007': [historicalZeroVrrBounds(1, true)],
  'asus-27bc': [
    {
      field: 'block 0 · manufacture year and week',
      rule: 'omit an implausible date',
      reference: [2041, 128],
      accepted: [undefined, undefined],
    },
  ],
  'lenovo-9051': [
    {
      field: 'block 0 · alphanumeric descriptors',
      rule: 'remove the stray 0< prefix while retaining all three strings',
      reference: ['0<56HGA-EA3', 'CMN', 'N156HGA-EA3'],
      accepted: ['56HGA-EA3', 'CMN', 'N156HGA-EA3'],
    },
  ],
  'lg-display-07c9': [
    historicalColorDepth(12, 10),
    {
      field: 'block 0 · text descriptor 1 · historical vs. current',
      rule: 'the historical decoder stops at the non-ASCII byte 0x80',
      reference: 'PHCWT',
      accepted: 'PHCWT.140WQ2',
    },
    {
      field: 'block 0 · alphanumeric descriptors',
      rule: 'split the two strings at byte 0x80',
      reference: ['PHCWT.140WQ2'],
      accepted: ['PHCWT', '140WQ2'],
    },
  ],
  'sharp-158f': [
    historicalColorDepth(12, 10),
    {
      field: 'block 0 · text descriptor 1 · historical vs. current',
      rule: 'the historical decoder stops at the non-ASCII byte 0x81',
      reference: 'C71M1',
      accepted: 'C71M1.LQ134Z1',
    },
    {
      field: 'block 0 · alphanumeric descriptors',
      rule: 'split the two strings at byte 0x81',
      reference: ['C71M1.LQ134Z1'],
      accepted: ['C71M1', 'LQ134Z1'],
    },
  ],
  'philips-0913': [
    {
      field: 'block 0 · manufacture year and week',
      rule: 'keep the manufacture year when the encoded week exceeds the EDID range',
      reference: [2025, 67],
      accepted: [2025, undefined],
    },
  ],
  'lgd-4601': [
    {
      field: 'block 0 · ordered text descriptor slots',
      rule: 'classify the two 0xfe descriptors as structured SPWG data',
      reference: ['text', 'text'],
      accepted: [],
    },
  ],
  'sny-4303': [
    {
      field: 'block 0 · model name',
      rule: 'collapse repeated ASCII spaces in the model name',
      reference: 'SONY TV  *07',
      accepted: 'SONY TV *07',
    },
  ],
  'sny-7a04': [
    {
      field: 'block 0 · model name',
      rule: 'collapse repeated ASCII spaces in the model name',
      reference: 'SONY TV  *00',
      accepted: 'SONY TV *00',
    },
  ],
  'boe-083b': [
    {
      field: 'block 1 · CTA capability block 1 · historical colorimetry names',
      rule: 'the current decoder labels the same reserved colorimetry bits by position',
      reference: [
        'xvYCC709',
        'opRGB',
        'BT2020cYCC',
        'BT2020YCC',
        'BT2020RGB',
        'Gamut Boundary Description Metadata Profile P0',
        'Reserved Gamut Boundary Description Metadata Profile P1',
        'Reserved Gamut Boundary Description Metadata Profile P2',
        'Reserved Gamut Boundary Description Metadata Profile P3',
        'ST2113RGB',
      ],
      accepted: [
        'xvYCC709',
        'opRGB',
        'BT2020cYCC',
        'BT2020YCC',
        'BT2020RGB',
        'Gamut Boundary Description Metadata Profile P0',
        'Reserved F41',
        'Reserved F42',
        'Reserved F43',
        'ST2113RGB',
      ],
    },
  ],
  'hkm-3200': [
    {
      field: 'block 1 · CTA capability block 5 · historical 4:2:0 map',
      rule: 'after retaining one exact EDID unit, map indices 14–16 have no second-copy SVDs to resolve to',
      reference: {
        kind: 'ycbcr420Map',
        all: false,
        vics: [95, 16, 31, 4],
        unresolvedIndices: [],
      },
      accepted: {
        kind: 'ycbcr420Map',
        all: false,
        vics: [95],
        unresolvedIndices: [14, 15, 16],
      },
    },
  ],
  'roku-0000': [historicalZeroVrrBounds(1, true, 48)],
  'vizio-0109': [historicalZeroVrrBounds(1, true, 40)],
  'wacom-1076': [historicalZeroVrrBounds(1)],
};

interface PublicSummary {
  nativeResolution?: number[] | null;
  featureSupport?: {
    supportsHDR10: boolean;
    supportsVRR: boolean;
    supportsALLM?: boolean;
    hdmiVersion?: number | null;
    minVrrHz?: number | null;
    maxVrrHz?: number | null;
  };
  displayIdTimings?: number[][] | null;
  spwg?: EDID.SpwgData;
  warnings?: Array<
    Pick<EDID.ParsedEdidWarning, 'code' | 'blockIndex' | 'offset'>
  >;
}

// Reviewed against the base preferred flag and the scoped extension evidence.
const summaries: Record<string, PublicSummary> = {
  'auo-45a8': {
    warnings: [{ code: 'parse_error', blockIndex: 2, offset: 54 }],
  },
  'auo-c19e': {
    warnings: [{ code: 'parse_error', blockIndex: 1, offset: 40 }],
  },
  'lgd-4601': {
    spwg: {
      moduleRevision: 24,
      descriptor3: {
        pcMakerPartNumber: 'WU973',
        lcdSupplierEedidRevision: 128,
        manufacturerPartNumber: '133WX2',
      },
      descriptor4: {
        smbusValues: [0x08, 0x0e, 0x14, 0x19, 0x33, 0x5d, 0x7f, 0xff],
        lvdsChannels: 1,
        isPanelSelfTestPresent: true,
      },
    },
  },
  'msi-4cd3': {
    warnings: [
      { code: 'parse_error', blockIndex: 1, offset: 49 },
      { code: 'parse_error', blockIndex: 1, offset: 67 },
    ],
  },
  'xxx-0970': {
    warnings: [{ code: 'parse_error', blockIndex: 1, offset: 40 }],
  },
  'acer-xv273k-second-tile': {
    nativeResolution: [3840, 2160, 60],
    featureSupport: {
      supportsHDR10: true,
      supportsVRR: true,
      minVrrHz: 48,
      maxVrrHz: 120,
    },
    displayIdTimings: [
      [1920, 2160, 143.839358],
      [3840, 2160, 119.910418],
    ],
    warnings: [{ code: 'parse_error', blockIndex: 2, offset: 48 }],
  },
  'apple-studio-display': {
    nativeResolution: null,
    featureSupport: {
      supportsHDR10: false,
      supportsVRR: false,
      hdmiVersion: null,
    },
    displayIdTimings: [[5120, 2880, 60]],
  },
  'samsung-g80sd': {
    nativeResolution: [3840, 2160, 60],
    featureSupport: {
      supportsHDR10: true,
      supportsVRR: true,
      supportsALLM: false,
      minVrrHz: 48,
      maxVrrHz: 240,
    },
    displayIdTimings: null,
  },
  'aoc-2402': {
    nativeResolution: [1920, 1080, 60],
    featureSupport: {
      supportsHDR10: false,
      supportsVRR: false,
      supportsALLM: false,
      hdmiVersion: null,
      minVrrHz: null,
      maxVrrHz: null,
    },
    displayIdTimings: null,
  },
  'dell-4267-hdmi': {
    nativeResolution: [3840, 2160, 60],
    featureSupport: {
      supportsHDR10: true,
      supportsVRR: false,
      supportsALLM: false,
      hdmiVersion: 2.0,
    },
  },
  'dell-426a-displayport': {
    nativeResolution: [3840, 2160, 60],
    featureSupport: {
      supportsHDR10: true,
      supportsVRR: false,
      supportsALLM: false,
      hdmiVersion: null,
    },
  },
  'boe-0d09': {
    nativeResolution: null,
    featureSupport: {
      supportsHDR10: true,
      supportsVRR: true,
      minVrrHz: 30,
      maxVrrHz: 120,
    },
    displayIdTimings: [
      [2880, 1800, 120],
      [2880, 1800, 60],
    ],
  },
  'csot-1416': {
    nativeResolution: [2880, 1800, 60],
    featureSupport: { supportsHDR10: false, supportsVRR: false },
  },
  'mi-27b4': {
    nativeResolution: [3840, 2160, 60],
    featureSupport: {
      supportsHDR10: true,
      supportsVRR: true,
      supportsALLM: true,
      hdmiVersion: 2.1,
      minVrrHz: 48,
      maxVrrHz: 160,
    },
  },
  'vizio-0109': {
    featureSupport: {
      supportsHDR10: true,
      supportsVRR: true,
      supportsALLM: true,
      hdmiVersion: 2.1,
      minVrrHz: 40,
      maxVrrHz: 60,
    },
  },
};

function assertSummary(
  id: string,
  parsed: EDID.ParsedEdid,
  summary: PublicSummary,
): void {
  if (summary.nativeResolution !== undefined) {
    const native = parsed.nativeResolution;
    expect(
      native
        ? [
            native.activeHorizontalPixels,
            native.activeVerticalLines,
            native.refreshRateHz,
          ]
        : undefined,
      `${id} · nativeResolution (base preferred timing)`,
    ).toStrictEqual(summary.nativeResolution ?? undefined);
  }
  for (const [field, value] of Object.entries(summary.featureSupport ?? {})) {
    expect(
      parsed.featureSupport[
        field as keyof NonNullable<PublicSummary['featureSupport']>
      ],
      `${id} · featureSupport.${field}`,
    ).toStrictEqual(value ?? undefined);
  }
  if (summary.spwg !== undefined) {
    expect(
      parsed.baseBlock.spwg,
      `${id} · structured SPWG descriptors`,
    ).toStrictEqual(summary.spwg);
  }
  if (summary.displayIdTimings !== undefined) {
    expect(
      parsed.displayIdInfo.timings?.map((timing) => [
        timing.horizontalActivePixels,
        timing.verticalActiveLines,
        timing.refreshRateHz === undefined
          ? undefined
          : Math.round(timing.refreshRateHz * 1e6) / 1e6,
      ]),
      `${id} · displayIdInfo.timings (in aggregation order)`,
    ).toStrictEqual(summary.displayIdTimings ?? undefined);
  }
  for (const warning of summary.warnings ?? []) {
    expect(parsed.warnings, `${id} · required recovery warning`).toContainEqual(
      expect.objectContaining(warning),
    );
  }
}

function readFixture(fixture: EdidFixture): {
  bytes: Buffer;
  expected: ExpectedEdid;
} {
  const dir = new URL(`${fixture.id}/`, corpusUrl);
  return {
    bytes: readFileSync(new URL('capture.bin', dir)),
    expected: JSON.parse(
      readFileSync(new URL('expected.json', dir), 'utf8'),
    ) as ExpectedEdid,
  };
}

function getFixture(id: string): EdidFixture {
  const found = manifest.fixtures.find((entry) => entry.id === id);
  if (!found) {
    throw new Error(`Missing reference fixture ${id}`);
  }
  return found;
}

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(manifest.selectionDate));
});

afterAll(() => {
  vi.useRealTimers();
});

describe('EDID reference corpus', () => {
  it('indexes every fixture directory and pins distinct tested bytes', () => {
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.selectionDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const directories = readdirSync(corpusUrl, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name)
      .sort();
    const ids = manifest.fixtures.map(({ id }) => id).sort();
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).toEqual(directories);
    for (const {
      id,
      archivePath,
      originalSha256,
      testedSha256,
    } of manifest.fixtures) {
      expect(id).toMatch(/^[a-z\d]+(?:-[a-z\d]+)*$/);
      expect(archivePath).toMatch(/^Digital\/[^/]+\/[^/]+\/[A-F0-9]{12}$/);
      expect(originalSha256, `${id} · original SHA-256`).toMatch(sha256Pattern);
      expect(testedSha256, `${id} · tested SHA-256`).toMatch(sha256Pattern);
    }
    expect(
      new Set(manifest.fixtures.map(({ testedSha256 }) => testedSha256)).size,
    ).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining([
        ...Object.keys(deviations),
        ...Object.keys(summaries),
      ]),
    );
  });

  it.each(manifest.fixtures)('$id', (fixture) => {
    const { bytes, expected } = readFixture(fixture);
    expect(
      expected.current.reportSha256,
      `${fixture.id} · current report SHA-256`,
    ).toMatch(sha256Pattern);
    expect(
      expected.historical.reportSha256,
      `${fixture.id} · historical report SHA-256`,
    ).toMatch(sha256Pattern);
    const parsed = assertEdidReference(
      fixture,
      bytes,
      expected,
      deviations[fixture.id],
    );
    const summary = summaries[fixture.id];
    if (summary) {
      assertSummary(fixture.id, parsed, summary);
    }
  });
});

describe('EDID reference harness guards', () => {
  it('rejects bytes from a different capture before comparing parser output', () => {
    const fixture = getFixture('aoc-2402');
    const { expected } = readFixture(fixture);
    const { bytes } = readFixture(getFixture('acer-7772'));
    expect(() => assertEdidReference(fixture, bytes, expected)).toThrow(
      /aoc-2402 · fixture bytes · SHA-256/,
    );
  });

  it('rejects expectations bound to a different capture', () => {
    const fixture = getFixture('aoc-2402');
    const { bytes } = readFixture(fixture);
    const { expected } = readFixture(getFixture('acer-7772'));
    expect(() => assertEdidReference(fixture, bytes, expected)).toThrow(
      /aoc-2402 · expectation fixture ID/,
    );
  });

  it('rejects a missing required historical field', () => {
    const fixture = getFixture('aoc-2402');
    const { bytes, expected } = readFixture(fixture);
    Reflect.deleteProperty(expected.historical.values.base, 'vendorId');
    expect(() => assertEdidReference(fixture, bytes, expected)).toThrow(
      /aoc-2402 · block 0 · vendorId · historical required reference type/,
    );
  });

  it('rejects a dropped duplicate timing descriptor', () => {
    const fixture = getFixture('aoc-2402');
    const { bytes, expected } = readFixture(fixture);
    for (const { values } of [expected.current, expected.historical]) {
      const [dtd] = values.base.detailedTimings;
      if (!dtd) {
        throw new Error('The guard needs a fixture with a detailed timing');
      }
      values.base.detailedTimings.push(dtd);
    }
    expect(() => assertEdidReference(fixture, bytes, expected)).toThrow(
      /aoc-2402 · block 0 · detailed timings · descriptor count/,
    );
  });

  it('rejects a missing tile coordinate in both sources', () => {
    const fixture = getFixture('acer-xv273k-second-tile');
    const { bytes, expected } = readFixture(fixture);
    for (const { values } of [expected.current, expected.historical]) {
      const tile = values.extensions
        .flatMap((block) =>
          block.kind === 'displayid' ? block.dataBlocks : [],
        )
        .find((block) => block.kind === 'tiled');
      if (!tile?.tileLocation) {
        throw new Error(
          'The guard needs a fixture with a reported tile location',
        );
      }
      Reflect.deleteProperty(tile, 'tileLocation');
    }
    expect(() => assertEdidReference(fixture, bytes, expected)).toThrow(
      /acer-xv273k-second-tile · .*tile location retained in raw bytes/,
    );
  });

  it.each([
    ['imageSizeMm', 'required reference image size'],
    ['nativeResolution', 'native pixel format'],
  ])('rejects a missing DisplayID 2.0 %s in both sources', (key, assertion) => {
    const fixture = getFixture('auo-5ab1');
    const { bytes, expected } = readFixture(fixture);
    for (const { values } of [expected.current, expected.historical]) {
      const params = values.extensions
        .flatMap((block) =>
          block.kind === 'displayid' ? block.dataBlocks : [],
        )
        .find((block) => block.kind === 'params');
      if (!params || !(key in params)) {
        throw new Error(`The guard needs a fixture with reported ${key}`);
      }
      Reflect.deleteProperty(params, key);
    }
    expect(() =>
      assertEdidReference(fixture, bytes, expected, deviations[fixture.id]),
    ).toThrow(`auo-5ab1 · block 1 · DisplayID data block 2 · ${assertion}`);
  });

  it('rejects a descriptor deviation whose reference changed', () => {
    const fixture = getFixture('lenovo-9051');
    const { bytes, expected } = readFixture(fixture);
    for (const { values } of [expected.current, expected.historical]) {
      const first = values.base.textDescriptors.find(
        ({ type }) => type === 'text',
      );
      if (!first) {
        throw new Error('The guard needs the Lenovo alphanumeric descriptor');
      }
      first.text = '56HGA-EA3';
    }
    expect(() =>
      assertEdidReference(fixture, bytes, expected, deviations[fixture.id]),
    ).toThrow(
      /lenovo-9051 · block 0 · alphanumeric descriptors.*deviation trigger/,
    );
  });
});
