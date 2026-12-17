import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { format } from 'prettier';

import type {
  BaseReference,
  EdidReferenceReport,
  ReferenceExtension,
} from './edid-reference-report';
import {
  extractEdidReportBytes,
  importEdidReport,
} from './edid-reference-report';

type Transformation =
  | {
      kind: 'retain-first-verified-unit';
      copies: number;
      unitByteLength: number;
    }
  | { kind: string; offset: number; replacementHex: string };

interface FixtureManifest {
  fixtures: Array<{
    id: string;
    originalSha256: string;
    testedSha256: string;
    transformations: Transformation[];
  }>;
}

interface Structure {
  baseDeclaredExtensions: number;
  effectiveExtensions: number;
  physicallyPresentExtensions: number;
}

type HistoricalBlock<Block> = Block extends { checksum: number }
  ? Omit<Block, 'checksum' | 'innerChecksum'> & {
      checksum?: number;
      innerChecksum?: number;
    }
  : never;

interface HistoricalEvidence {
  values: {
    base: HistoricalBlock<BaseReference>;
    extensions: Array<HistoricalBlock<ReferenceExtension>>;
  };
  omissions?: string[];
}

const fixtureDirectory = new URL('../../test/fixtures/edid/', import.meta.url);
const blockSize = 128;

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function describeStructure(bytes: Buffer): Structure {
  if (bytes.length < blockSize) {
    throw new Error('Fixture has no complete base EDID');
  }
  const baseDeclaredExtensions = bytes.readUInt8(126);
  const physicallyPresentExtensions = Math.floor(bytes.length / blockSize) - 1;
  const forumOverride = bytes[134] ?? 0;
  const ctaDataEnd = bytes[130] ?? 0;
  const hasOverride =
    baseDeclaredExtensions === 1 &&
    physicallyPresentExtensions > 0 &&
    bytes[128] === 0x02 &&
    bytes.readUInt8(129) >= 3 &&
    ctaDataEnd >= 7 &&
    ctaDataEnd <= 127 &&
    bytes[132] === 0xe2 &&
    bytes[133] === 0x78 &&
    forumOverride > 1;
  return {
    baseDeclaredExtensions,
    effectiveExtensions: hasOverride ? forumOverride : baseDeclaredExtensions,
    physicallyPresentExtensions,
  };
}

function applyTransformations(
  original: Buffer,
  transformations: Transformation[],
): Buffer {
  let bytes = Buffer.from(original);
  for (const transform of transformations) {
    if ('unitByteLength' in transform) {
      const { copies, unitByteLength } = transform;
      const length =
        blockSize * (1 + describeStructure(bytes).effectiveExtensions);
      const unit = bytes.subarray(0, unitByteLength);
      if (
        !Number.isInteger(copies) ||
        copies < 2 ||
        length !== unitByteLength ||
        bytes.length !== copies * unitByteLength ||
        !Buffer.concat(Array<Buffer>(copies).fill(unit)).equals(bytes)
      ) {
        throw new Error(
          'Archive bytes are not exact repeats of the declared effective EDID',
        );
      }
      bytes = unit;
    } else {
      const { offset, replacementHex } = transform;
      const replacement = Buffer.from(replacementHex, 'hex');
      if (
        replacement.length === 0 ||
        replacement.toString('hex') !== replacementHex ||
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset + replacement.length > bytes.length
      ) {
        throw new Error(
          `Invalid fixture edit ${transform.kind} at offset ${offset}`,
        );
      }
      bytes.set(replacement, offset);
    }
  }
  return bytes;
}

function verifiedHistoricalEvidence(
  original: Buffer,
  historical: EdidReferenceReport,
  current: EdidReferenceReport,
  transformations: Transformation[],
): HistoricalEvidence {
  const omissions: string[] = [];
  const base: HistoricalBlock<BaseReference> = {
    ...historical.base,
    textDescriptors: [...historical.base.textDescriptors],
  };
  if (historical.base.checksum !== current.base.checksum) {
    base.checksum = undefined;
    omissions.push('Base checksum byte changed during serial redaction.');
  }
  const textOffsets = [54, 72, 90, 108].filter(
    (offset) =>
      original.subarray(offset, offset + 3).every((byte) => byte === 0) &&
      [0xfc, 0xfe, 0xff].includes(original.readUInt8(offset + 3)),
  );
  const redactedTextTypes: Record<string, 'name' | 'text'> = {
    'synthetic-nonstandard-id-descriptor': 'text',
    'synthetic-product-name-descriptor': 'name',
  };
  for (const transform of transformations) {
    const textType = redactedTextTypes[transform.kind];
    if ('offset' in transform && textType) {
      const index = textOffsets.indexOf(transform.offset - 5);
      const descriptor = base.textDescriptors[index];
      if (descriptor?.type !== textType) {
        throw new Error(
          `Redacted base ${textType} descriptor at byte ${transform.offset} is missing from the archive report`,
        );
      }
      base.textDescriptors[index] = { ...descriptor, text: null };
      omissions.push(
        `Base text descriptor ${index + 1} was redacted from the archive values.`,
      );
    }
  }
  if (historical.extensions.length > current.extensions.length) {
    omissions.push(
      'Extension reports beyond the first exact payload copy were dropped.',
    );
  }
  const extensions = historical.extensions
    .slice(0, current.extensions.length)
    .map((block, index) => {
      const tested = current.extensions[index];
      if (
        block.kind === 'cta' &&
        tested?.kind === 'cta' &&
        block.flags === undefined &&
        tested.flags !== undefined
      ) {
        omissions.push(
          `Archived CTA block ${block.index} omitted the flags for its empty collection.`,
        );
      }
      const checksum =
        block.checksum === tested?.checksum ? block.checksum : undefined;
      if (checksum === undefined) {
        omissions.push(
          `Extension block ${block.index} checksum byte changed during identifier redaction.`,
        );
      }
      if (block.kind !== 'displayid') {
        return { ...block, checksum };
      }
      const innerChecksum =
        tested?.kind === 'displayid' &&
        block.innerChecksum === tested.innerChecksum
          ? block.innerChecksum
          : undefined;
      if (innerChecksum === undefined) {
        omissions.push(
          `DisplayID block ${block.index} inner checksum byte changed during identifier redaction.`,
        );
      }
      return { ...block, checksum, innerChecksum };
    });
  return {
    values: { base, extensions },
    omissions: omissions.length ? omissions : undefined,
  };
}

const [id, archivePath, currentPath] = process.argv.slice(2);
if (!id || !archivePath || !currentPath || process.argv.length !== 5) {
  throw new Error(
    'Usage: import-edid-reference-fixture.ts <fixture-id> <archive-report> <current-report>',
  );
}
const manifest = JSON.parse(
  readFileSync(new URL('manifest.json', fixtureDirectory), 'utf8'),
) as FixtureManifest;
const fixture = manifest.fixtures.find((item) => item.id === id);
if (!fixture) {
  throw new Error(`Unknown EDID fixture ${id}`);
}
const testedBytes = readFileSync(
  new URL(`${id}/capture.bin`, fixtureDirectory),
);
if (sha256(testedBytes) !== fixture.testedSha256) {
  throw new Error(
    `Fixture ${id} does not match the tested SHA-256 in the manifest`,
  );
}
const archiveReport = readFileSync(archivePath);
const archiveText = archiveReport.toString('utf8');
const historical = importEdidReport(
  archiveText,
  fixture.originalSha256,
  'historical',
);
const originalBytes = extractEdidReportBytes(archiveText);
if (
  !applyTransformations(originalBytes, fixture.transformations).equals(
    testedBytes,
  )
) {
  throw new Error(`Fixture ${id} does not match the declared transformations`);
}
const currentReport = readFileSync(currentPath);
const current = importEdidReport(currentReport.toString('utf8'), testedBytes);
const expectation = {
  fixtureId: id,
  historical: {
    bytesSha256: fixture.originalSha256,
    reportSha256: sha256(archiveReport),
    ...verifiedHistoricalEvidence(
      originalBytes,
      historical,
      current,
      fixture.transformations,
    ),
  },
  current: {
    bytesSha256: fixture.testedSha256,
    reportSha256: sha256(currentReport),
    values: current,
  },
  structure: describeStructure(testedBytes),
};
process.stdout.write(
  await format(JSON.stringify(expectation), { parser: 'json' }),
);
