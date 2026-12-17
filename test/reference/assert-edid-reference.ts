import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import { expect } from 'vitest';

import { type EDID, parseEdid } from '#src/index';
import type {
  CtaDataBlockReference,
  CtaReferenceExtension,
  DisplayIdReferenceExtension,
  EdidReferenceReport,
  OtherReferenceExtension,
} from '#src/scripts/edid-reference-report';

import {
  assertCtaDataBlocks,
  readCtaStandardVics,
} from './assert-cta-reference';
import { assertDisplayIdReference } from './assert-displayid-reference';

export interface EdidFixture {
  id: string;
  archivePath: string;
  originalSha256: string;
  testedSha256: string;
  byteLength: number;
}

type HistoricalExtension =
  | (Omit<CtaReferenceExtension, 'checksum'> & { checksum?: number })
  | (Omit<DisplayIdReferenceExtension, 'checksum' | 'innerChecksum'> & {
      checksum?: number;
      innerChecksum?: number;
    })
  | (Omit<OtherReferenceExtension, 'checksum'> & { checksum?: number });

export interface ExpectedEdid {
  fixtureId: string;
  historical: {
    bytesSha256: string;
    reportSha256: string;
    values: {
      base: Omit<EdidReferenceReport['base'], 'checksum'> & {
        checksum?: number;
      };
      extensions: HistoricalExtension[];
    };
    omissions?: string[];
  };
  current: {
    bytesSha256: string;
    reportSha256: string;
    values: EdidReferenceReport;
  };
  structure: {
    baseDeclaredExtensions: number;
    effectiveExtensions: number;
    physicallyPresentExtensions: number;
  };
}

export interface EdidDeviation {
  field: string;
  reference: unknown;
  accepted: unknown;
  rule: string;
}

type Compare = (field: string, actual: unknown, reference: unknown) => void;

function compareValues(id: string): Compare {
  return (field, actual, reference) => {
    expect(actual, `${id} · ${field} (reference vs. actual)`).toStrictEqual(
      reference,
    );
  };
}

function withDeviations(
  compare: Compare,
  deviations: readonly EdidDeviation[],
): { comparePublic: Compare; assertExercised: () => void } {
  const remaining = new Set(deviations);
  return {
    comparePublic(field, actual, reference) {
      const deviation = deviations.find(
        (candidate) => candidate.field === field,
      );
      if (!deviation) {
        compare(field, actual, reference);
        return;
      }
      const description = `${field} · ${deviation.rule}`;
      compare(
        `${description} · deviation trigger`,
        reference,
        deviation.reference,
      );
      compare(
        `${description} · deviation must change the value`,
        isDeepStrictEqual(reference, deviation.accepted),
        false,
      );
      compare(`${description} · accepted result`, actual, deviation.accepted);
      remaining.delete(deviation);
    },
    assertExercised() {
      compare(
        'unused deviation rules',
        Array.from(remaining, ({ field, rule }) => ({ field, rule })),
        [],
      );
    },
  };
}

export const sha256Pattern = /^[\da-f]{64}$/;
const blockSize = 128;
const header = Buffer.from('00ffffffffffff00', 'hex');

function validChecksum(bytes: Uint8Array): boolean {
  return bytes.reduce((sum, byte) => sum + byte, 0) % 256 === 0;
}

function readStructure(bytes: Uint8Array): ExpectedEdid['structure'] {
  const baseDeclaredExtensions = bytes[126] ?? 0;
  const physicallyPresentExtensions = bytes.length / blockSize - 1;
  const cta = bytes.subarray(blockSize, 2 * blockSize);
  // The HDMI Forum override is valid as the first data block of the first
  // extension when the base advertises one extension. 0xe2 encodes a
  // two-byte extended data block and 0x78 identifies the override.
  const override = cta[6] ?? 0;
  const effectiveExtensions =
    baseDeclaredExtensions === 1 &&
    cta[0] === 0x02 &&
    (cta[1] ?? 0) >= 3 &&
    (cta[2] ?? 0) >= 7 &&
    (cta[2] ?? 0) < blockSize &&
    cta[4] === 0xe2 &&
    cta[5] === 0x78 &&
    override > 1
      ? override
      : baseDeclaredExtensions;
  return {
    baseDeclaredExtensions,
    effectiveExtensions,
    physicallyPresentExtensions,
  };
}

function assertBlockChecksums(
  bytes: Uint8Array,
  parsed: EDID.ParsedEdidWithRawBytes,
  compare: Compare,
): void {
  const blocks = [parsed.baseBlock, ...parsed.extensions];
  const failures: string[] = [];
  for (const [i, actual] of blocks.entries()) {
    const block = bytes.subarray(i * blockSize, (i + 1) * blockSize);
    const outer = validChecksum(block);
    compare(`block ${i} · retained bytes`, actual.bytes, new Uint8Array(block));
    compare(`block ${i} · checksum byte 127`, actual.checksum, block[127]);
    compare(
      `block ${i} · EDID checksum validity`,
      actual.isChecksumValid,
      outer,
    );
    if (i === 0) {
      compare('top-level checksum validity', parsed.isChecksumValid, outer);
    }
    if (!outer) {
      failures.push(`${i}:127`);
    }
    if (i > 0 && block[0] === 0x70) {
      const offset = 5 + (block[2] ?? blockSize);
      if (offset < 127 && !validChecksum(block.subarray(1, offset + 1))) {
        failures.push(`${i}:${offset}`);
      }
    }
  }
  compare(
    'checksum warning locations (block:offset)',
    parsed.warnings
      .filter((warning) => warning.code === 'checksum_failed')
      .map(({ blockIndex, offset }) => `${blockIndex}:${offset}`)
      .sort(),
    failures.sort(),
  );
}

function assertTimingList(
  field: string,
  actual: EDID.Dtd[] | undefined,
  reference: EdidReferenceReport['base']['detailedTimings'],
  compare: Compare,
): void {
  compare(`${field} · descriptor count`, actual?.length, reference.length);
  for (const [i, expected] of reference.entries()) {
    const timing = actual?.[i];
    const label = `${field} · descriptor ${i + 1}`;
    compare(
      `${label} · horizontal active pixels`,
      timing?.horizontalActivePixels,
      expected.width,
    );
    compare(
      `${label} · vertical active lines per frame`,
      timing?.verticalActivePixels === undefined
        ? undefined
        : timing.verticalActivePixels * (expected.interlaced ? 2 : 1),
      expected.height,
    );
    compare(`${label} · interlaced`, timing?.isInterlaced, expected.interlaced);
    compare(
      `${label} · pixel clock (kHz)`,
      timing?.pixelClockMhz === undefined
        ? undefined
        : Math.round(timing.pixelClockMhz * 1000),
      expected.pixelClockKHz,
    );
    let frequency: number | undefined;
    const scanFactor = expected.interlaced ? 2 : 1;
    if (
      timing?.pixelClockMhz !== undefined &&
      timing.horizontalActivePixels !== undefined &&
      timing.horizontalBlankLineCount !== undefined &&
      timing.verticalActivePixels !== undefined &&
      timing.verticalBlankLineCount !== undefined &&
      timing.verticalBorderLines !== undefined
    ) {
      const horizontalTotal =
        timing.horizontalActivePixels + timing.horizontalBlankLineCount;
      const vertical =
        timing.verticalActivePixels + timing.verticalBlankLineCount;
      // The decoder's field-rate calculation excludes two vertical borders
      // per field and includes the half-line. Progressive totals keep the borders.
      const verticalTotal = expected.interlaced
        ? 2 * (vertical - 2 * timing.verticalBorderLines) + 1
        : vertical;
      frequency = Math.round(
        (timing.pixelClockMhz * 1e12 * scanFactor) /
          (horizontalTotal * verticalTotal),
      );
    }
    compare(
      `${label} · calculated ${expected.interlaced ? 'field' : 'frame'} frequency (µHz)`,
      frequency,
      Math.round(expected.frameRateHz * 1e6 * scanFactor),
    );
  }
}

function assertExtensionReferences(
  actual: EDID.ParsedExtensionBlock[],
  expected: ExpectedEdid,
  compare: Compare,
  comparePublic: Compare,
): void {
  const current = expected.current.values.extensions;
  const archive = expected.historical.values.extensions;
  compare('extension reference count · current', current.length, actual.length);
  compare(
    'extension reference count · historical',
    archive.length,
    actual.length,
  );
  const allVics = actual.flatMap((block) =>
    block.extensionType === 'cta-861' ? readCtaStandardVics(block.bytes) : [],
  );
  for (const [i, extension] of actual.entries()) {
    const ref = current[i];
    const prior = archive[i];
    const field = `block ${i + 1}`;
    if (!ref || !prior) {
      throw new Error(`${field} · missing reference extension`);
    }
    compare(
      `${field} · current report index`,
      extension.blockNumber,
      ref.index,
    );
    compare(
      `${field} · historical report index`,
      extension.blockNumber,
      prior.index,
    );
    compare(
      `${field} · current report checksum`,
      extension.checksum,
      ref.checksum,
    );
    compare(`${field} · historical report kind`, prior.kind, ref.kind);
    if (prior.checksum === undefined) {
      compare(
        `${field} · historical report checksum omission`,
        expected.historical.omissions?.includes(
          `Extension block ${i + 1} checksum byte changed during identifier redaction.`,
        ),
        true,
      );
    } else {
      compare(
        `${field} · historical report checksum`,
        extension.checksum,
        prior.checksum,
      );
    }
    if (ref.kind === 'cta' && prior.kind === 'cta') {
      compare(
        `${field} · CTA extension kind`,
        extension.extensionType,
        'cta-861',
      );
      compare(`${field} · CTA revision`, extension.revision, ref.revision);
      compare(
        `${field} · historical CTA revision`,
        prior.revision,
        ref.revision,
      );
      if (
        expected.historical.omissions?.includes(
          `Archived CTA block ${i + 1} omitted the flags for its empty collection.`,
        )
      ) {
        compare(
          `${field} · archived empty CTA collection offset`,
          extension.bytes[2],
          0,
        );
        compare(
          `${field} · omitted historical CTA flags`,
          prior.flags,
          undefined,
        );
      } else {
        compare(`${field} · historical CTA flags`, prior.flags, ref.flags);
      }
      if (ref.revision >= 2) {
        compare(
          `${field} · CTA flags`,
          {
            underscan: extension.supportsUnderscan,
            basicAudio: extension.supportsBasicAudio,
            ycbcr444: extension.supportsYCbCr444,
            ycbcr422: extension.supportsYCbCr422,
            nativeDetailedModes: extension.numDtds,
          },
          ref.flags,
        );
      }
      compare(
        `${field} · historical CTA detailed timings`,
        prior.detailedTimings,
        ref.detailedTimings,
      );
      assertTimingList(
        `${field} · CTA detailed timings`,
        extension.dtds as EDID.Dtd[],
        ref.detailedTimings,
        comparePublic,
      );
      const comparedCtaEvidence = (block: CtaDataBlockReference): boolean =>
        block.kind !== 'other' &&
        block.kind !== 'hdmiForumVendor' &&
        block.kind !== 'hdmiForumSink';
      const ctaEvidence = ref.dataBlocks.filter(comparedCtaEvidence);
      const historicalCtaEvidence =
        prior.dataBlocks.filter(comparedCtaEvidence);
      compare(
        `${field} · historical CTA capability block order`,
        historicalCtaEvidence.map(({ kind }) => kind),
        ctaEvidence.map(({ kind }) => kind),
      );
      for (const [j, data] of ctaEvidence.entries()) {
        const before = historicalCtaEvidence[j];
        const label = `${field} · CTA capability block ${j + 1}`;
        if (data.kind === 'colorimetry' && before?.kind === 'colorimetry') {
          comparePublic(
            `${label} · historical colorimetry names`,
            data.standards,
            before.standards,
          );
        } else if (
          data.kind === 'ycbcr420Map' &&
          before?.kind === 'ycbcr420Map'
        ) {
          comparePublic(`${label} · historical 4:2:0 map`, data, before);
        } else {
          compare(`${label} · historical and current evidence`, before, data);
        }
      }
      const isForum = (
        block: CtaDataBlockReference,
      ): block is Extract<
        CtaDataBlockReference,
        { kind: 'hdmiForumVendor' | 'hdmiForumSink' }
      > => block.kind === 'hdmiForumVendor' || block.kind === 'hdmiForumSink';
      const forum = ref.dataBlocks.filter(isForum);
      const historicalForum = prior.dataBlocks.filter(isForum);
      compare(
        `${field} · historical HDMI Forum block count`,
        historicalForum.length,
        forum.length,
      );
      for (const [
        j,
        { allm, vrrMinHz, vrrMaxHz, ...info },
      ] of forum.entries()) {
        const older = historicalForum[j];
        if (!older) {
          throw new Error(
            `${field} · missing historical HDMI Forum block ${j + 1}`,
          );
        }
        const {
          allm: olderAllm,
          vrrMinHz: olderMin,
          vrrMaxHz: olderMax,
          ...olderInfo
        } = older;
        compare(
          `${field} · HDMI Forum block ${j + 1} · historical link fields`,
          olderInfo,
          info,
        );
        comparePublic(
          `${field} · HDMI Forum block ${j + 1} · historical feature evidence`,
          [allm, vrrMinHz, vrrMaxHz],
          [olderAllm, olderMin, olderMax],
        );
      }
      assertCtaDataBlocks(
        field,
        extension.dataBlockCollection ?? [],
        ref.dataBlocks,
        allVics,
        comparePublic,
        extension.bytes,
      );
    } else if (ref.kind === 'displayid' && prior.kind === 'displayid') {
      compare(
        `${field} · DisplayID extension kind`,
        extension.extensionType,
        'displayid',
      );
      compare(
        `${field} · historical DisplayID header`,
        [prior.version, prior.revision, prior.extensionCount],
        [ref.version, ref.revision, ref.extensionCount],
      );
      if (prior.innerChecksum === undefined) {
        compare(
          `${field} · historical section checksum omission`,
          expected.historical.omissions?.includes(
            `DisplayID block ${i + 1} inner checksum byte changed during identifier redaction.`,
          ),
          true,
        );
      } else {
        compare(
          `${field} · historical section checksum`,
          prior.innerChecksum,
          ref.innerChecksum,
        );
      }
      const stableDisplayIdEvidence = (
        block: (typeof ref.dataBlocks)[number],
      ): boolean =>
        block.kind !== 'other' &&
        block.kind !== 'params' &&
        !(block.kind === 'timing' && block.timingType === 10);
      compare(
        `${field} · historical and current DisplayID capabilities`,
        prior.dataBlocks.filter(stableDisplayIdEvidence),
        ref.dataBlocks.filter(stableDisplayIdEvidence),
      );
      const params = ref.dataBlocks.filter((block) => block.kind === 'params');
      const historicParams = prior.dataBlocks.filter(
        (block) => block.kind === 'params',
      );
      compare(
        `${field} · historical DisplayID parameter block count`,
        historicParams.length,
        params.length,
      );
      for (const [
        j,
        { nativeColorDepth, ...otherParams },
      ] of params.entries()) {
        const { nativeColorDepth: historicalDepth, ...historicalOther } =
          historicParams[j] ?? {};
        compare(
          `${field} · DisplayID params ${j + 1} · historical dimensions`,
          historicalOther,
          otherParams,
        );
        comparePublic(
          `${field} · DisplayID params ${j + 1} · historical color depth`,
          nativeColorDepth,
          historicalDepth,
        );
      }
      assertDisplayIdReference(field, extension, ref, comparePublic);
    } else {
      compare(
        `${field} · other extension kind`,
        extension.extensionType,
        'unknown',
      );
    }
  }
}

function assertBaseReference(
  parsed: EDID.ParsedEdid,
  bytes: Uint8Array,
  expected: ExpectedEdid,
  compare: Compare,
  comparePublic: Compare,
): void {
  const base = expected.current.values.base;
  const archive = expected.historical.values.base;
  const { baseBlock, basicDisplayParams, productInfo } = parsed;
  const identity = {
    vendorId: baseBlock.vendorId,
    productCode: productInfo.productCode,
    version: baseBlock.edidVersion,
    revision: baseBlock.edidRevision,
  };
  for (const key of [
    'vendorId',
    'productCode',
    'version',
    'revision',
  ] as const) {
    const field = `block 0 · ${key}`;
    for (const [source, reference] of [
      ['historical', archive],
      ['current', base],
    ] as const) {
      compare(
        `${field} · ${source} required reference type`,
        typeof reference[key],
        key === 'vendorId' ? 'string' : 'number',
      );
      compare(`${field} · ${source} report`, identity[key], reference[key]);
    }
  }

  compare(
    'block 0 · current report checksum',
    base.checksum,
    baseBlock.checksum,
  );
  if (archive.checksum === undefined) {
    compare(
      'block 0 · historical checksum omission',
      expected.historical.omissions?.includes(
        'Base checksum byte changed during serial redaction.',
      ),
      true,
    );
  } else {
    compare(
      'block 0 · historical report checksum',
      archive.checksum,
      baseBlock.checksum,
    );
  }
  compare(
    'block 0 · current declared extension count',
    base.declaredExtensions ?? 0,
    baseBlock.numberOfExtensions,
  );
  compare(
    'block 0 · historical declared extension count',
    archive.declaredExtensions ?? 0,
    baseBlock.numberOfExtensions,
  );
  compare('block 0 · historical and current date', archive.date, base.date);
  compare('block 0 · current date evidence', base.date !== undefined, true);
  comparePublic(
    'block 0 · manufacture year and week',
    [productInfo.manufactureYear, productInfo.manufactureWeek],
    [base.date?.year, base.date?.week],
  );

  compare(
    'block 0 · historical and current image size',
    archive.imageSizeMm,
    base.imageSizeMm,
  );
  compare(
    'block 0 · current image size evidence',
    base.imageSizeMm !== undefined,
    true,
  );
  const width = basicDisplayParams?.physicalWidthInMm;
  const height = basicDisplayParams?.physicalHeightInMm;
  const imageSize = width && height ? { width, height } : null;
  comparePublic('block 0 · image size in mm', imageSize, base.imageSizeMm);

  compare(
    'block 0 · historical and current chromaticity',
    archive.chromaticity,
    base.chromaticity,
  );
  compare(
    'block 0 · current chromaticity evidence',
    base.chromaticity !== undefined,
    true,
  );
  const color = baseBlock.chromaticity;
  const actualColor = color
    ? {
        red: [color.redX, color.redY],
        green: [color.greenX, color.greenY],
        blue: [color.blueX, color.blueY],
        white: [color.whiteX, color.whiteY],
      }
    : undefined;
  const referenceColor = base.chromaticity;
  comparePublic(
    'block 0 · 10-bit chromaticity',
    actualColor,
    referenceColor &&
      Object.values(referenceColor)
        .flat()
        .some((component) => component !== 0)
      ? referenceColor
      : undefined,
  );

  compare(
    'block 0 · historical text descriptor count',
    archive.textDescriptors.length,
    base.textDescriptors.length,
  );
  const monitorTextTags: Record<number, string> = {
    0xfc: 'name',
    0xfe: 'text',
    0xff: 'serial',
  };
  const textTypesOnWire = [54, 72, 90, 108].flatMap((offset) => {
    const tag = monitorTextTags[bytes[offset + 3] ?? 0];
    return tag && bytes.subarray(offset, offset + 3).every((byte) => byte === 0)
      ? [tag]
      : [];
  });
  comparePublic(
    'block 0 · ordered text descriptor slots',
    base.textDescriptors.map(({ type }) => type),
    textTypesOnWire,
  );
  for (const [i, descriptor] of base.textDescriptors.entries()) {
    const prefix = `block 0 · text descriptor ${i + 1}`;
    const prior = archive.textDescriptors[i];
    compare(`${prefix} · type`, prior?.type, descriptor.type);
    if (
      expected.historical.omissions?.includes(
        `Base text descriptor ${i + 1} was redacted from the archive values.`,
      )
    ) {
      compare(`${prefix} · archived redaction`, prior?.text, null);
      compare(`${prefix} · tested replacement`, descriptor.text, 'TEST-PANEL');
    } else {
      comparePublic(
        `${prefix} · historical vs. current`,
        descriptor.text,
        prior?.text,
      );
    }
  }

  // ASCII space pads the EDID monitor descriptor. Preserve internal whitespace.
  const unpad = (value: string | null | undefined): string | undefined =>
    value?.replace(/ +$/, '');
  const preferredName = base.textDescriptors
    .filter(({ type }) => type === 'name')
    .map(({ text }) => unpad(text))
    .findLast((name) => name !== undefined && name !== '');
  comparePublic('block 0 · model name', productInfo.modelName, preferredName);
  comparePublic(
    'block 0 · alphanumeric descriptors',
    productInfo.unspecifiedStrings ?? [],
    base.textDescriptors
      .filter(({ type }) => type === 'text')
      .map(({ text }) => unpad(text))
      .filter((text) => text !== undefined && text !== ''),
  );
  compare(
    'block 0 · historical and current detailed timings',
    archive.detailedTimings,
    base.detailedTimings,
  );
  compare(
    'block 0 · historical and current standard timing evidence',
    archive.standardTimings,
    base.standardTimings,
  );
  const standard = [];
  for (let offset = 38; offset < 54; offset += 2) {
    const widthCode = bytes[offset] ?? 0;
    if (widthCode > 1) {
      const timingByte = bytes[offset + 1] ?? 0;
      standard.push({
        xResolutionPx: (widthCode + 31) * 8,
        xyPixelRatio: timingByte >>> 6,
        vertFreqHz: 60 + (timingByte & 63),
      });
    }
  }
  compare(
    'block 0 · historical and current standard timing widths in wire order',
    base.standardTimings?.map((timing) => timing.width),
    standard.map(({ xResolutionPx }) => xResolutionPx),
  );
  for (const [i, timing] of (base.standardTimings ?? []).entries()) {
    if ('nominalRefreshRateHz' in timing) {
      compare(
        `block 0 · standard timing ${i + 1} · nominal frequency`,
        standard[i]?.vertFreqHz,
        timing.nominalRefreshRateHz,
      );
    }
  }
  compare(
    'block 0 · encoded standard timings (width, aspect code, nominal frequency)',
    baseBlock.standardDisplayModes,
    standard,
  );
  assertTimingList(
    'block 0 · detailed timings',
    baseBlock.dtds,
    base.detailedTimings,
    comparePublic,
  );
}

export function assertEdidReference(
  fixture: EdidFixture,
  bytes: Uint8Array,
  expected: ExpectedEdid,
  deviations: readonly EdidDeviation[] = [],
): EDID.ParsedEdid {
  const compare = compareValues(fixture.id);
  compare(
    'fixture bytes · SHA-256',
    createHash('sha256').update(bytes).digest('hex'),
    fixture.testedSha256,
  );
  compare('expectation fixture ID', expected.fixtureId, fixture.id);
  compare(
    'historical report byte binding',
    expected.historical.bytesSha256,
    fixture.originalSha256,
  );
  compare(
    'current report byte binding',
    expected.current.bytesSha256,
    fixture.testedSha256,
  );
  compare('fixture bytes · length', bytes.length, fixture.byteLength);
  compare(
    'fixture bytes · complete EDID blocks',
    bytes.length >= blockSize && bytes.length % blockSize === 0,
    true,
  );
  const structure = readStructure(bytes);
  compare('fixture bytes · extension counts', structure, expected.structure);

  const { comparePublic, assertExercised } = withDeviations(
    compare,
    deviations,
  );
  const parsed = parseEdid(bytes, { keepRawBytes: true });
  compare(
    'block 0 · header validity',
    parsed.isHeaderValid,
    Buffer.from(bytes.subarray(0, 8)).equals(header),
  );
  compare(
    'block 0 · public advertised extension count',
    parsed.expectedExtensionCount,
    structure.baseDeclaredExtensions,
  );
  compare(
    'block 0 · block advertised extension count',
    parsed.baseBlock.numberOfExtensions,
    structure.baseDeclaredExtensions,
  );
  compare(
    'public physical extension count',
    parsed.extensions.length,
    structure.physicallyPresentExtensions,
  );
  compare(
    'extension count mismatch warning',
    parsed.warnings
      .filter(({ code }) => code === 'extension_count_mismatch')
      .map(({ detail }) => detail),
    structure.effectiveExtensions === structure.physicallyPresentExtensions
      ? []
      : [
          {
            expected: structure.effectiveExtensions,
            actual: structure.physicallyPresentExtensions,
          },
        ],
  );
  for (const [i, extension] of parsed.extensions.entries()) {
    const block = i + 1;
    const tag = bytes[block * blockSize];
    compare(`block ${block} · number`, extension.blockNumber, block);
    compare(`block ${block} · tag`, extension.tag, tag);
    compare(
      `block ${block} · extension kind`,
      extension.extensionType,
      tag === 0x02 ? 'cta-861' : tag === 0x70 ? 'displayid' : 'unknown',
    );
  }
  assertBlockChecksums(bytes, parsed, compare);
  assertBaseReference(parsed, bytes, expected, compare, comparePublic);
  assertExtensionReferences(
    parsed.extensions,
    expected,
    compare,
    comparePublic,
  );
  assertExercised();
  return parsed;
}
