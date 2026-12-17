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
): EdidDeviation {
  return {
    field: 'block 1 · DisplayID params 1 · historical color depth',
    rule: 'decode the three-bit color depth according to DisplayID 2.0 Table 4-14',
    reference,
    accepted,
  };
}

const deviations: Record<string, readonly EdidDeviation[]> = {
  'auo-a3b2': [historicalColorDepth(10, 8)],
  'edo-1420': [historicalColorDepth(12, 10)],
  'samsung-4179': [historicalColorDepth(10, 8)],
  'sharp-15a6': [historicalColorDepth(10, 8)],
  'vxn-1421': [historicalColorDepth(12, 10)],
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
  'lg-76e7': [
    {
      field: 'block 1 · video · ordered VICs',
      rule: 'preserve the reserved wire slot as VIC 0 in the public list',
      reference: [16, 4, 3, 1],
      accepted: [16, 4, 3, 1, 0],
    },
  ],
  'roku-0000': [
    {
      field: 'block 1 · HDMI Forum block 1 · historical feature evidence',
      rule: 'the current report prints the encoded zero maximum',
      reference: [true, 48, undefined],
      accepted: [true, 48, 0],
    },
  ],
  'vizio-0109': [
    {
      field: 'block 1 · HDMI Forum block 1 · historical feature evidence',
      rule: 'the current report prints the encoded zero maximum',
      reference: [true, 40, undefined],
      accepted: [true, 40, 0],
    },
  ],
  'wacom-1076': [
    {
      field: 'block 1 · HDMI Forum block 1 · historical feature evidence',
      rule: 'the current report prints both encoded zero bounds',
      reference: [undefined, undefined, undefined],
      accepted: [false, 0, 0],
    },
  ],
};

interface PublicSummary {
  nativeResolution?: number[] | null;
  featureSupport: {
    supportsHDR10: boolean;
    supportsVRR: boolean;
    supportsALLM?: boolean;
    hdmiVersion?: number | null;
    minVrrHz?: number | null;
    maxVrrHz?: number | null;
  };
  displayIdTimings?: number[][] | null;
}

// Reviewed against the base preferred flag and the scoped extension evidence.
const summaries: Record<string, PublicSummary> = {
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
  for (const [field, value] of Object.entries(summary.featureSupport)) {
    expect(
      parsed.featureSupport[field as keyof PublicSummary['featureSupport']],
      `${id} · featureSupport.${field}`,
    ).toStrictEqual(value ?? undefined);
  }
  if (summary.displayIdTimings !== undefined) {
    expect(
      parsed.displayIdInfo.timings?.map((timing) => [
        timing.horizontalActivePixels,
        timing.verticalActiveLines,
        timing.refreshRateHz,
      ]),
      `${id} · displayIdInfo.timings (in aggregation order)`,
    ).toStrictEqual(summary.displayIdTimings ?? undefined);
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
