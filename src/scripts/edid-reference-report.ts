/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import { createHash } from 'node:crypto';

const REPORT_SEPARATOR = /^-{16}$/;

interface Size {
  width: number;
  height: number;
}

interface BlockProse {
  index: number;
  title: string;
  lines: string[];
}
interface Section {
  title: string;
  lines: string[];
}

/** Coordinates are the encoded 10-bit integers shown to four decimal places. */
export interface ReferenceChromaticity {
  red: [number, number];
  green: [number, number];
  blue: [number, number];
  white: [number, number];
}

export interface ReferenceTiming extends Size {
  interlaced: boolean;
  /** Calculated frames per second. The decoder displays fields for interlaced modes. */
  frameRateHz: number;
  pixelClockKHz: number;
}

/** The decoder found the encoded timing but could not supply calculated totals. */
export interface NominalStandardTiming extends Size {
  nominalRefreshRateHz: number;
}

type ReferenceStandardTiming = ReferenceTiming | NominalStandardTiming;

export interface BaseReference {
  vendorId: string;
  productCode: number;
  version: number;
  revision: number;
  date?: { kind: 'manufacture' | 'model'; year: number; week?: number };
  /** Null means the report identifies no fixed dimensions. */
  imageSizeMm?: Size | null;
  chromaticity?: ReferenceChromaticity;
  textDescriptors: Array<{
    type: 'name' | 'text' | 'serial';
    text: string | null;
  }>;
  detailedTimings: ReferenceTiming[];
  standardTimings?: ReferenceStandardTiming[];
  declaredExtensions?: number;
  checksum: number;
}

export interface OtherReferenceExtension {
  index: number;
  checksum: number;
  kind: 'other';
  title: string;
}

interface VideoReference {
  vic: number;
  /** Only reported for a VIC the decoder recognizes. */
  native?: boolean;
}

interface AudioReference {
  codec: string;
  maxChannels?: number;
  sampleRatesKHz?: number[];
  sampleSizesBits?: number[];
  maxBitRateKbps?: number;
}

export type CtaDataBlockReference =
  | { kind: 'video' | 'video420'; descriptors: VideoReference[] }
  | { kind: 'audio'; descriptors: AudioReference[] }
  | { kind: 'colorimetry'; standards: string[] }
  | {
      kind: 'hdr';
      eotfs?: string[];
      staticMetadataTypes?: number[];
      maxLuminanceCode?: number;
      maxFrameAverageLuminanceCode?: number;
      minLuminanceCode?: number;
    }
  | {
      kind: 'hdmiForumVendor' | 'hdmiForumSink';
      version?: number;
      scdc?: boolean;
      allm?: boolean;
      maxTmdsMHz?: number;
      vrrMinHz?: number;
      vrrMaxHz?: number;
    }
  | {
      kind: 'ycbcr420Map';
      all: boolean;
      vics: number[];
      unresolvedIndices: number[];
    }
  | { kind: 'extensionOverride'; extensionCount?: number }
  | { kind: 'other'; title: string };

export interface CtaReferenceExtension {
  kind: 'cta';
  index: number;
  checksum: number;
  revision: number;
  flags?: {
    underscan: boolean;
    basicAudio: boolean;
    ycbcr444: boolean;
    ycbcr422: boolean;
    nativeDetailedModes: number;
  };
  dataBlocks: CtaDataBlockReference[];
  detailedTimings: ReferenceTiming[];
}

interface AdaptiveSyncReference {
  index: number;
  nativePanelRange: boolean;
  minRefreshHz: number;
  maxRefreshHz: number;
  maxDurationIncreaseMs?: number;
  maxDurationDecreaseMs?: number;
}

export type DisplayIdDataBlockReference =
  | {
      kind: 'timing';
      timingType: number;
      timings: Array<ReferenceTiming & { label: string; preferred: boolean }>;
    }
  | {
      kind: 'params';
      imageSizeMm?: Size;
      nativeResolution?: Size;
      nativeColorDepth?: number | null;
    }
  | { kind: 'adaptiveSync'; descriptors: AdaptiveSyncReference[] }
  | { kind: 'embeddedCta'; dataBlocks: CtaDataBlockReference[] }
  | {
      kind: 'tiled';
      tileCount?: Size;
      tileResolution?: Size;
      tileLocation?: { column: number; row: number };
    }
  | { kind: 'other'; title: string };

export interface DisplayIdReferenceExtension {
  kind: 'displayid';
  index: number;
  checksum: number;
  version: number;
  revision: number;
  extensionCount: number;
  innerChecksum: number;
  dataBlocks: DisplayIdDataBlockReference[];
}

export interface EdidReferenceReport {
  base: BaseReference;
  extensions: ReferenceExtension[];
}

/** The archived and current decoder formats both begin with an unadorned hex dump. */
function splitReport(report: string): { bytes: Buffer; body: string[] } {
  const lines = report.replace(/^\uFEFF/, '').split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim().length > 0);
  if (lines[start]?.trim() !== 'edid-decode (hex):') {
    throw new Error('Missing leading edid-decode hex section');
  }

  const end = lines.findIndex(
    (line, index) => index > start && REPORT_SEPARATOR.test(line.trim()),
  );
  if (end < 0) {
    throw new Error(
      'Missing separator after the leading edid-decode hex section',
    );
  }

  const hexLines = lines
    .slice(start + 1, end)
    .map((line) => line.trim())
    .filter(Boolean);
  if (hexLines.length === 0) {
    throw new Error('Empty leading edid-decode hex section');
  }
  for (const line of hexLines) {
    if (!/^[\da-f]{2}(?:[ \t]+[\da-f]{2})*$/i.test(line)) {
      throw new Error(
        'Invalid byte row in the leading edid-decode hex section',
      );
    }
  }

  const bytes = Buffer.from(hexLines.join('').replace(/[ \t]/g, ''), 'hex');
  return { bytes, body: lines.slice(end + 1) };
}

/** Read only the leading hex dump, before any decoder prose or diagnostic dumps. */
export function extractEdidReportBytes(report: string): Buffer {
  return splitReport(report).bytes;
}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function assertWireValue(
  field: string,
  reported: string | number | boolean,
  encoded: string | number | boolean,
): void {
  if (reported !== encoded) {
    throw new Error(
      `edid-decode ${field} reports ${reported}, hex dump encodes ${encoded}`,
    );
  }
}

function readBlocks(body: string[]): BlockProse[] {
  const blocks: BlockProse[] = [];
  let block: BlockProse | undefined;
  for (const line of body) {
    if (/^(?:Warnings:|Failures:|EDID conformity:)/.test(line)) {
      break;
    }
    const [, number, title] = /^Block (\d+), (.+):$/.exec(line) ?? [];
    if (title !== undefined) {
      block = { index: Number(number), title, lines: [] };
      blocks.push(block);
      continue;
    }
    if (REPORT_SEPARATOR.test(line.trim())) {
      block = undefined;
    }
    block?.lines.push(line);
  }
  return blocks;
}

function findField(
  lines: string[],
  pattern: RegExp,
): RegExpExecArray | undefined {
  let found: RegExpExecArray | undefined;
  for (const line of lines) {
    const match = pattern.exec(line);
    if (match) {
      if (found) {
        throw new Error(
          `Duplicate edid-decode reference field matching ${pattern}`,
        );
      }
      found = match;
    }
  }
  return found;
}

function requireField(
  lines: string[],
  pattern: RegExp,
  name: string,
): RegExpExecArray {
  const value = findField(lines, pattern);
  if (!value) {
    throw new Error(`Missing required edid-decode reference field ${name}`);
  }
  return value;
}

function readNumber(lines: string[], pattern: RegExp): number | undefined {
  const match = findField(lines, pattern);
  return match ? Number(match[1]) : undefined;
}

/** Start a section at a heading with the supplied indentation and retain its children. */
function splitSections(
  lines: string[],
  heading: RegExp,
): { header: string[]; sections: Section[] } {
  const header: string[] = [];
  const sections: Section[] = [];
  let children = header;
  for (const line of lines) {
    const title = heading.exec(line)?.[1];
    if (title !== undefined) {
      children = [];
      sections.push({ title, lines: children });
    } else {
      children.push(line);
    }
  }
  return { header, sections };
}

function baseSection(lines: string[], title: string): string[] | undefined {
  const start = lines.indexOf(`  ${title}:`);
  if (start < 0) {
    return undefined;
  }
  const end = lines.findIndex(
    (line, index) =>
      index > start && line.trim().length > 0 && !line.startsWith('    '),
  );
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

function readReportChecksum(block: BlockProse, bytes: Buffer): number {
  const match = requireField(
    block.lines,
    /^Checksum: 0x([\da-f]{2})\b/i,
    `block ${block.index} checksum`,
  );
  const checksum = Number(`0x${match[1]}`);
  if (bytes[(block.index + 1) * 128 - 1] !== checksum) {
    throw new Error(
      `Report for block ${block.index} prints a checksum byte different from the hex dump`,
    );
  }
  return checksum;
}

function readDate(lines: string[]): BaseReference['date'] {
  const date = findField(
    lines,
    /^ {4}(Made in|Model year): (?:week (\d+) of )?(\d+)$/i,
  );
  if (!date) {
    return undefined;
  }
  const year = Number(date[3]);
  if (date[1]?.toLowerCase() === 'model year') {
    return { kind: 'model', year };
  }
  return {
    kind: 'manufacture',
    year,
    week: date[2] === undefined ? undefined : Number(date[2]),
  };
}

function readBaseImageSize(lines: string[]): BaseReference['imageSizeMm'] {
  const match = findField(
    lines,
    /^ {4}Maximum image size: (\d+) cm x (\d+) cm(?: \(.*\))?$/,
  );
  if (match) {
    return { width: Number(match[1]) * 10, height: Number(match[2]) * 10 };
  }
  if (
    lines.some((line) =>
      /^ {4}(?:Image size is variable|Aspect ratio: )/.test(line),
    )
  ) {
    return null;
  }
  return undefined;
}

function readChromaticity(lines: string[]): ReferenceChromaticity | undefined {
  const colors = baseSection(lines, 'Color Characteristics');
  if (!colors) {
    return undefined;
  }
  const coordinate = (name: string): [number, number] => {
    const match = requireField(
      colors,
      new RegExp(`^    ${name}\\s*:\\s+(\\d+\\.\\d{4}),\\s+(\\d+\\.\\d{4})$`),
      `base ${name} chromaticity`,
    );
    // Each four-decimal interval can contain at most one multiple of 1/1024.
    // Rounding recovers the encoded integer even when the decoder truncates.
    return [
      Math.round(Number(match[1]) * 1024),
      Math.round(Number(match[2]) * 1024),
    ];
  };
  return {
    red: coordinate('Red'),
    green: coordinate('Green'),
    blue: coordinate('Blue'),
    white: coordinate('White'),
  };
}

const TIMING_LINE =
  /^ {4}(\S[^:]*):\s+(\d+)x(\d+)(i?)\s+([\d.]+) Hz\s+\d+:\d+\s+[\d.]+ kHz\s+([\d.]+) MHz\b/;

function readTiming(line: string): ReferenceTiming | undefined {
  const match = TIMING_LINE.exec(line);
  if (!match) {
    return undefined;
  }
  const interlaced = match[4] === 'i';
  return {
    width: Number(match[2]),
    height: Number(match[3]),
    interlaced,
    frameRateHz: Number(match[5]) / (interlaced ? 2 : 1),
    pixelClockKHz: Math.round(Number(match[6]) * 1000),
  };
}

function readTimings(lines: string[]): ReferenceTiming[] {
  return lines.map(readTiming).filter((timing) => timing !== undefined);
}

function readStandardTimings(lines: string[]): ReferenceStandardTiming[] {
  return lines.flatMap<ReferenceStandardTiming>((line) => {
    const calculated = readTiming(line);
    if (calculated) {
      return [calculated];
    }
    const nominal =
      /^ {4}Unknown\s*:\s+(\d+)x(\d+)\s+([\d.]+) Hz\s+\d+:\d+\s*$/.exec(line);
    return nominal
      ? [
          {
            width: Number(nominal[1]),
            height: Number(nominal[2]),
            nominalRefreshRateHz: Number(nominal[3]),
          },
        ]
      : [];
  });
}

const TEXT_LABELS = {
  'Display Product Name': 'name',
  'Alphanumeric Data String': 'text',
  'Display Product Serial Number': 'serial',
} as const;

function readBaseText(lines: string[]): BaseReference['textDescriptors'] {
  const descriptors: BaseReference['textDescriptors'] = [];
  for (const line of lines) {
    const match =
      /^ {4}(Display Product Name|Alphanumeric Data String|Display Product Serial Number): (?:'(.*)'|(\.\.\.))$/.exec(
        line,
      );
    if (match) {
      descriptors.push({
        type: TEXT_LABELS[match[1] as keyof typeof TEXT_LABELS],
        text: match[2] ?? null,
      });
    }
  }
  return descriptors;
}

function readBase(block: BlockProse, checksum: number): BaseReference {
  const { lines } = block;
  const product = baseSection(lines, 'Vendor & Product Identification') ?? [];
  const params =
    baseSection(lines, 'Basic Display Parameters & Features') ?? [];
  const descriptors = baseSection(lines, 'Detailed Timing Descriptors');
  if (!descriptors) {
    throw new Error(
      'Missing required edid-decode reference section Detailed Timing Descriptors',
    );
  }
  const standardTimings = baseSection(lines, 'Standard Timings');
  const version = requireField(
    lines,
    /^ {2}EDID Structure Version & Revision: (\d+)\.(\d+)$/,
    'base version and revision',
  );
  const vendorId = findField(product, /^ {4}Manufacturer: (\S+)$/)?.[1];
  if (vendorId === undefined) {
    throw new Error(
      'Missing required edid-decode reference field base manufacturer',
    );
  }
  return {
    vendorId,
    productCode: Number(
      requireField(
        product,
        /^ {4}Model: (\d+)$/,
        'base numeric product code',
      )[1],
    ),
    version: Number(version[1]),
    revision: Number(version[2]),
    date: readDate(product),
    imageSizeMm: readBaseImageSize(params),
    chromaticity: readChromaticity(lines),
    textDescriptors: readBaseText(descriptors),
    detailedTimings: readTimings(descriptors),
    standardTimings: standardTimings
      ? readStandardTimings(standardTimings)
      : lines.includes('  Standard Timings: none')
        ? []
        : undefined,
    declaredExtensions: readNumber(lines, /^ {2}Extension blocks: (\d+)$/),
    checksum,
  };
}

function verifyBaseHeader(base: BaseReference, bytes: Buffer): void {
  const pnpWord = bytes.readUInt16BE(8);
  const letters = [10, 5, 0].map((shift) => 64 + ((pnpWord >> shift) & 0x1f));
  assertWireValue(
    'base manufacturer',
    base.vendorId,
    String.fromCharCode(...letters),
  );
  assertWireValue(
    'base numeric product code',
    base.productCode,
    bytes.readUInt16LE(10),
  );
  assertWireValue('base version', base.version, bytes.readUInt8(18));
  assertWireValue('base revision', base.revision, bytes.readUInt8(19));
  assertWireValue(
    'base extension count',
    base.declaredExtensions ?? 0,
    bytes.readUInt8(126),
  );
}

const DATA_BLOCK_HEADING = /^ {2}(\S.*):$/;

function readVideo(lines: string[]): VideoReference[] {
  const descriptors: VideoReference[] = [];
  for (const line of lines) {
    const vic = /^ {4}VIC\s+(\d+):/.exec(line);
    const unknown = /^ {4}Unknown \(VIC\s+(\d+)\)/.exec(line);
    if (vic) {
      descriptors.push({
        vic: Number(vic[1]),
        native: /\(native(?:,|\))/.test(line),
      });
    } else if (unknown) {
      descriptors.push({ vic: Number(unknown[1]) });
    }
  }
  return descriptors;
}

function decimalList(lines: string[], pattern: RegExp): number[] | undefined {
  const text = findField(lines, pattern)?.[1]?.trim();
  return text === undefined
    ? undefined
    : text
      ? text.split(/\s+/).map(Number)
      : [];
}

function readAudio(lines: string[]): AudioReference[] {
  const { sections } = splitSections(lines, /^ {4}(\S.*):$/);
  return sections.map(({ title, lines: fields }) => ({
    codec: title,
    maxChannels: readNumber(fields, /^ {6}Max channels: (\d+)$/),
    sampleRatesKHz: decimalList(
      fields,
      /^ {6}Supported sample rates \(kHz\):([\d. ]*)$/,
    ),
    sampleSizesBits: decimalList(
      fields,
      /^ {6}Supported sample sizes \(bits\):([\d ]*)$/,
    ),
    maxBitRateKbps: readNumber(fields, /^ {6}Maximum bit rate: (\d+) kb\/s$/),
  }));
}

function readHdr(lines: string[]): CtaDataBlockReference {
  const { sections } = splitSections(lines, /^ {4}(\S.*):$/);
  const eotfs = sections.find(
    ({ title }) => title === 'Electro optical transfer functions',
  );
  const types = sections.find(
    ({ title }) => title === 'Supported static metadata descriptors',
  );
  return {
    kind: 'hdr',
    eotfs: eotfs?.lines.flatMap((line) => /^ {6}(\S.*)$/.exec(line)?.[1] ?? []),
    staticMetadataTypes: types?.lines.flatMap((line) => {
      const match = /^ {6}Static metadata type (\d+)$/.exec(line);
      return match ? [Number(match[1])] : [];
    }),
    maxLuminanceCode: readNumber(
      lines,
      /^ {4}Desired content max luminance: (\d+)\b/,
    ),
    maxFrameAverageLuminanceCode: readNumber(
      lines,
      /^ {4}Desired content max frame-average luminance: (\d+)\b/,
    ),
    minLuminanceCode: readNumber(
      lines,
      /^ {4}Desired content min luminance: (\d+)\b/,
    ),
  };
}

function readHdmiForum(
  kind: 'hdmiForumVendor' | 'hdmiForumSink',
  lines: string[],
): CtaDataBlockReference {
  const version = readNumber(lines, /^ {4}Version: (\d+)$/);
  const vrrMinHz = readNumber(lines, /^ {4}VRRmin: (\d+) Hz$/);
  const vrrMaxHz = readNumber(lines, /^ {4}VRRmax: (\d+) Hz$/);
  const allm = lines.includes('    Supports Auto Low-Latency Mode');
  // A short HDMI Forum payload may omit the feature byte. A reported VRR
  // value proves the earlier ALLM bit was present even if its value was zero.
  const featureByteReported =
    allm || vrrMinHz !== undefined || vrrMaxHz !== undefined;
  return {
    kind,
    version,
    scdc:
      version === undefined ? undefined : lines.includes('    SCDC Present'),
    allm: featureByteReported ? allm : undefined,
    maxTmdsMHz: readNumber(
      lines,
      /^ {4}Maximum TMDS Character Rate: (\d+) MHz$/,
    ),
    vrrMinHz,
    vrrMaxHz,
  };
}

function readCtaDataBlock({ title, lines }: Section): CtaDataBlockReference {
  switch (title) {
    case 'Video Data Block':
      return { kind: 'video', descriptors: readVideo(lines) };
    case 'YCbCr 4:2:0 Video Data Block':
      return { kind: 'video420', descriptors: readVideo(lines) };
    case 'Audio Data Block':
      return { kind: 'audio', descriptors: readAudio(lines) };
    case 'Colorimetry Data Block':
      return {
        kind: 'colorimetry',
        standards: lines.flatMap(
          (line) => /^ {4}(\S.*)$/.exec(line)?.[1] ?? [],
        ),
      };
    case 'HDR Static Metadata Data Block':
      return readHdr(lines);
    case 'YCbCr 4:2:0 Capability Map Data Block':
      return {
        kind: 'ycbcr420Map',
        all: lines.includes('    All VDB SVDs'),
        vics: readVideo(lines).map(({ vic }) => vic),
        unresolvedIndices: lines.flatMap((line) => {
          const match = /^ {4}SVD Index (\d+) is out of range\b/.exec(line);
          return match ? [Number(match[1])] : [];
        }),
      };
    case 'HDMI Forum EDID Extension Override Data Block':
      return {
        kind: 'extensionOverride',
        extensionCount: readNumber(
          lines,
          /^ {4}EDID Extension Block Count: (\d+)$/,
        ),
      };
    case 'HDMI Forum Sink Capability Data Block':
      return readHdmiForum('hdmiForumSink', lines);
    default:
      if (
        /^Vendor-Specific Data Block \(HDMI Forum\), OUI C4-5D-D8$/i.test(title)
      ) {
        return readHdmiForum('hdmiForumVendor', lines);
      }
      return { kind: 'other', title };
  }
}

interface CtaWireSection {
  offset: number;
  kind: CtaDataBlockReference['kind'];
  /** Unavailable if the section's declared payload overruns the collection. */
  payload?: Buffer;
}

const CTA_REFERENCE_KIND_BY_TAG: Partial<
  Record<number, CtaDataBlockReference['kind']>
> = {
  0x01: 'audio',
  0x02: 'video',
  0x705: 'colorimetry',
  0x706: 'hdr',
  0x70e: 'video420',
  0x70f: 'ycbcr420Map',
  0x778: 'extensionOverride',
  0x779: 'hdmiForumSink',
};

function ctaWireSections(
  bytes: Buffer,
  start: number,
  end: number,
): CtaWireSection[] {
  const wire: CtaWireSection[] = [];
  for (let offset = start; offset < end;) {
    const header = bytes.readUInt8(offset);
    const length = header & 0x1f;
    const baseTag = header >> 5;
    const next = offset + 1 + length;
    const hasExtendedTag = baseTag === 7 && length > 0 && offset + 1 < end;
    const tag = hasExtendedTag ? 0x700 + bytes.readUInt8(offset + 1) : baseTag;
    const payloadStart = offset + (hasExtendedTag ? 2 : 1);
    const oui =
      tag === 3 && length >= 3 && payloadStart + 3 <= end
        ? bytes.toString('hex', payloadStart, payloadStart + 3)
        : undefined;
    const kind =
      oui === 'd85dc4' || oui === 'c45dd8'
        ? 'hdmiForumVendor'
        : (CTA_REFERENCE_KIND_BY_TAG[tag] ?? 'other');
    const payload =
      next <= end ? bytes.subarray(payloadStart, next) : undefined;
    wire.push({ offset, kind, payload });
    offset = next;
  }
  return wire;
}

function verifyVideoDescriptors(
  scope: string,
  descriptors: VideoReference[],
  payload: Buffer,
): void {
  // CTA reserves 0 and 128. The decoder prints neither one as a VIC.
  const nonreserved = [...payload.entries()].filter(
    ([, svd]) => (svd & 0x7f) !== 0,
  );
  assertWireValue(
    `${scope} video descriptor count`,
    descriptors.length,
    nonreserved.length,
  );
  for (const [reportedIndex, [slot, svd]] of nonreserved.entries()) {
    const descriptor = descriptors[reportedIndex];
    const slotScope = `${scope} video descriptor at slot ${slot + 1}`;
    if (!descriptor) {
      throw new Error(`Missing required edid-decode ${slotScope}`);
    }
    const hasNativeBit = svd <= 64 || (svd >= 129 && svd <= 192);
    assertWireValue(
      `${slotScope} VIC`,
      descriptor.vic,
      hasNativeBit ? svd & 0x7f : svd,
    );
    // For unknown VICs the decoder labels the code but omits the native flag.
    if (descriptor.native !== undefined) {
      assertWireValue(
        `${slotScope} native marker`,
        descriptor.native,
        hasNativeBit && svd >= 129,
      );
    }
  }
}

function readBoundCtaSections(
  sections: Section[],
  wire: CtaWireSection[],
  scope: string,
): CtaDataBlockReference[] {
  assertWireValue(`${scope} data block count`, sections.length, wire.length);
  return wire.map(({ offset, kind, payload }, index) => {
    const section = sections[index];
    const sectionScope = `${scope} section ${index + 1}`;
    if (!section) {
      throw new Error(`Missing required edid-decode ${sectionScope}`);
    }
    const reference = readCtaDataBlock(section);
    if (section.title === EMBEDDED_CTA_HEADING || reference.kind !== kind) {
      throw new Error(
        `${sectionScope} does not match its wire tag at offset ${offset}`,
      );
    }
    if (!payload) {
      // The decoder may still print values using bytes outside the collection.
      // Retain the heading as evidence of a malformed section, without values.
      return { kind: 'other', title: section.title };
    }
    if (reference.kind === 'video' || reference.kind === 'video420') {
      verifyVideoDescriptors(sectionScope, reference.descriptors, payload);
    } else if (reference.kind === 'hdr') {
      if (payload.length >= 2 && reference.eotfs === undefined) {
        throw new Error(
          `Missing required edid-decode ${sectionScope} HDR transfer-function heading`,
        );
      }
      if (payload.length >= 2 && reference.staticMetadataTypes === undefined) {
        throw new Error(
          `Missing required edid-decode ${sectionScope} HDR static metadata heading`,
        );
      }
      assertWireValue(
        `${sectionScope} max luminance code`,
        reference.maxLuminanceCode ?? 'missing',
        payload[2] ?? 'missing',
      );
      assertWireValue(
        `${sectionScope} max frame-average luminance code`,
        reference.maxFrameAverageLuminanceCode ?? 'missing',
        payload[3] ?? 'missing',
      );
      assertWireValue(
        `${sectionScope} min luminance code`,
        reference.minLuminanceCode ?? 'missing',
        payload[4] ?? 'missing',
      );
    }
    return reference;
  });
}

function readCtaExtension(
  block: BlockProse,
  checksum: number,
  bytes: Buffer,
  source: 'historical' | 'current',
): CtaReferenceExtension {
  const { header, sections } = splitSections(block.lines, DATA_BLOCK_HEADING);
  const revision = Number(
    requireField(
      header,
      /^ {2}Revision: (\d+)$/,
      `CTA block ${block.index} revision`,
    )[1],
  );
  const scope = `CTA block ${block.index}`;
  assertWireValue(`${scope} revision`, revision, bytes.readUInt8(1));
  const dtdStart = bytes.readUInt8(2);
  const support = {
    underscan: header.includes('  Underscans IT Video Formats by default'),
    basicAudio: header.includes('  Basic audio support'),
    ycbcr444: header.includes('  Supports YCbCr 4:4:4'),
    ycbcr422: header.includes('  Supports YCbCr 4:2:2'),
  };
  const nativeDetailedModes =
    revision >= 2
      ? readNumber(header, /^ {2}Native detailed modes: (\d+)$/)
      : undefined;
  // The archive sometimes omits all flags when the DTD offset is zero. In
  // that case the flags lack historical report evidence, even if bits are set.
  const legacyEmptyHeader =
    source === 'historical' &&
    dtdStart === 0 &&
    Object.values(support).every((supported) => !supported);
  if (
    revision >= 2 &&
    nativeDetailedModes === undefined &&
    !legacyEmptyHeader
  ) {
    throw new Error(
      `Missing required edid-decode reference field ${scope} native detailed mode count`,
    );
  }
  const flags =
    nativeDetailedModes === undefined
      ? undefined
      : {
          ...support,
          nativeDetailedModes,
        };
  if (flags) {
    const formatFlags = bytes.readUInt8(3);
    assertWireValue(
      `${scope} underscan`,
      flags.underscan,
      (formatFlags & 0x80) !== 0,
    );
    assertWireValue(
      `${scope} basic audio`,
      flags.basicAudio,
      (formatFlags & 0x40) !== 0,
    );
    assertWireValue(
      `${scope} YCbCr 4:4:4`,
      flags.ycbcr444,
      (formatFlags & 0x20) !== 0,
    );
    assertWireValue(
      `${scope} YCbCr 4:2:2`,
      flags.ycbcr422,
      (formatFlags & 0x10) !== 0,
    );
    assertWireValue(
      `${scope} native detailed mode count`,
      flags.nativeDetailedModes,
      formatFlags & 0x0f,
    );
  }
  const detailedTimingIndex = sections.findIndex(
    ({ title }) => title === 'Detailed Timing Descriptors',
  );
  const dataSections =
    detailedTimingIndex < 0 ? sections : sections.slice(0, detailedTimingIndex);
  const descriptors = sections[detailedTimingIndex]?.lines ?? [];
  const wire =
    revision >= 3 && dtdStart >= 4 && dtdStart <= 127
      ? ctaWireSections(bytes, 4, dtdStart)
      : [];
  return {
    kind: 'cta',
    index: block.index,
    checksum,
    revision,
    flags,
    dataBlocks: readBoundCtaSections(dataSections, wire, scope),
    detailedTimings: readTimings(descriptors),
  };
}

const EMBEDDED_CTA_HEADING = 'CTA-861 DisplayID Data Block';

/** The decoder prints embedded CTA siblings at the same indentation as the
 * enclosing DisplayID data blocks. Use the on-wire headers to bound the scope
 * of each printed CTA group and read the feature values from its prose.
 */
function embeddedCtaSections(bytes: Buffer): CtaWireSection[][] {
  const groups: CtaWireSection[][] = [];
  const length = Math.min(bytes.readUInt8(2), 121);
  const end = 5 + length;
  for (let offset = 5; offset + 3 <= end;) {
    const tag = bytes.readUInt8(offset);
    const payloadLength = bytes.readUInt8(offset + 2);
    const start = offset + 3;
    const next = start + payloadLength;
    if (next > end) {
      break;
    }
    if (tag === 0x81) {
      groups.push(ctaWireSections(bytes, start, next));
    }
    offset = next;
  }
  return groups;
}

function readSize(lines: string[], pattern: RegExp): Size | undefined {
  const size = findField(lines, pattern);
  return size ? { width: Number(size[1]), height: Number(size[2]) } : undefined;
}

function readAdaptiveSync(lines: string[]): AdaptiveSyncReference[] {
  const { sections } = splitSections(lines, /^ {4}Descriptor #(\d+):$/);
  return sections.map(({ title, lines: fields }) => ({
    index: Number(title),
    nativePanelRange: !requireField(
      fields,
      /^ {6}(Non-)?Native Panel Range$/,
      `adaptive-sync descriptor ${title} range type`,
    )[1],
    minRefreshHz: Number(
      requireField(
        fields,
        /^ {6}Min Refresh Rate: (\d+) Hz$/,
        `adaptive-sync descriptor ${title} minimum`,
      )[1],
    ),
    maxRefreshHz: Number(
      requireField(
        fields,
        /^ {6}Max Refresh Rate: (\d+) Hz$/,
        `adaptive-sync descriptor ${title} maximum`,
      )[1],
    ),
    maxDurationIncreaseMs: readNumber(
      fields,
      /^ {6}Max Duration Increase: ([\d.]+) ms$/,
    ),
    maxDurationDecreaseMs: readNumber(
      fields,
      /^ {6}Max Duration Decrease: ([\d.]+) ms$/,
    ),
  }));
}

function readDisplayIdDataBlock({
  title,
  lines,
}: Section): DisplayIdDataBlockReference {
  const timingType = /^Video Timing Modes Type (\d+)\s+-/.exec(title);
  if (timingType) {
    return {
      kind: 'timing',
      timingType: Number(timingType[1]),
      timings: lines.flatMap((line) => {
        const timing = readTiming(line);
        const label = TIMING_LINE.exec(line)?.[1];
        if (!timing || !label) {
          return [];
        }
        return [
          {
            ...timing,
            label: label.trimEnd(),
            preferred: /\bpreferred\b/.test(line),
          },
        ];
      }),
    };
  }
  if (title.startsWith('Display Parameters Data Block')) {
    return {
      kind: 'params',
      imageSizeMm: readSize(
        lines,
        /^ {4}Image size: ([\d.]+) mm x ([\d.]+) mm$/,
      ),
      nativeResolution: readSize(
        lines,
        /^ {4}Display native pixel format: (\d+)x(\d+)$/,
      ),
      nativeColorDepth: lines.includes('    Native Color Depth: Not defined')
        ? null
        : readNumber(lines, /^ {4}Native Color Depth: (\d+) bpc$/),
    };
  }
  if (title === 'Adaptive Sync Data Block') {
    return { kind: 'adaptiveSync', descriptors: readAdaptiveSync(lines) };
  }
  if (title.startsWith('Tiled Display Topology Data Block')) {
    // Some decoder versions repeat this line when the bezel bit is set.
    const resolution = lines.find((line) =>
      line.startsWith('    Tile resolution:'),
    );
    const location = findField(lines, /^ {4}Tile location: (\d+), (\d+)$/);
    return {
      kind: 'tiled',
      tileCount: readSize(
        lines,
        /^ {4}Num horizontal tiles: (\d+) Num vertical tiles: (\d+)$/,
      ),
      tileResolution: resolution
        ? readSize([resolution], /^ {4}Tile resolution: (\d+)x(\d+)$/)
        : undefined,
      tileLocation: location
        ? { column: Number(location[1]), row: Number(location[2]) }
        : undefined,
    };
  }
  return { kind: 'other', title };
}

function readDisplayIdExtension(
  block: BlockProse,
  checksum: number,
  bytes: Buffer,
): DisplayIdReferenceExtension {
  const { header, sections } = splitSections(block.lines, DATA_BLOCK_HEADING);
  const versionField = requireField(
    header,
    /^ {2}Version: (\d+)\.(\d+)$/,
    `DisplayID block ${block.index} version`,
  );
  const version = Number(versionField[1]);
  const revision = Number(versionField[2]);
  const extensionCount = Number(
    requireField(
      header,
      /^ {2}Extension Count: (\d+)$/,
      `DisplayID block ${block.index} extension count`,
    )[1],
  );
  const checksumField = requireField(
    block.lines,
    /^ {2}Checksum: 0x([\da-f]{2})\b/i,
    `DisplayID block ${block.index} inner checksum`,
  );
  const innerChecksum = Number(`0x${checksumField[1]}`);
  const wireVersion = bytes.readUInt8(1);
  const scope = `DisplayID block ${block.index}`;
  assertWireValue(`${scope} version`, version, wireVersion >> 4);
  assertWireValue(`${scope} revision`, revision, wireVersion & 0x0f);
  assertWireValue(
    `${scope} extension count`,
    extensionCount,
    bytes.readUInt8(4),
  );
  if (bytes[5 + bytes.readUInt8(2)] !== innerChecksum) {
    throw new Error(
      `DisplayID block ${block.index} prints an inner checksum byte different from the hex dump`,
    );
  }

  const ctaGroups = embeddedCtaSections(bytes);
  const dataBlocks: DisplayIdDataBlockReference[] = [];
  let firstUnconsumedSection = 0;
  for (const [index, section] of sections.entries()) {
    if (index < firstUnconsumedSection) {
      continue;
    }
    if (section.title !== EMBEDDED_CTA_HEADING) {
      dataBlocks.push(readDisplayIdDataBlock(section));
      continue;
    }
    const wire = ctaGroups.shift();
    if (!wire || index + wire.length >= sections.length) {
      throw new Error(
        `Unexpected embedded CTA report section in DisplayID block ${block.index}`,
      );
    }
    firstUnconsumedSection = index + 1 + wire.length;
    const embedded = readBoundCtaSections(
      sections.slice(index + 1, firstUnconsumedSection),
      wire,
      `DisplayID block ${block.index} embedded CTA`,
    );
    dataBlocks.push({ kind: 'embeddedCta', dataBlocks: embedded });
  }
  if (ctaGroups.length > 0) {
    throw new Error(
      `Missing embedded CTA report section in DisplayID block ${block.index}`,
    );
  }

  return {
    kind: 'displayid',
    index: block.index,
    checksum,
    version,
    revision,
    extensionCount,
    innerChecksum,
    dataBlocks,
  };
}

export type ReferenceExtension =
  CtaReferenceExtension | DisplayIdReferenceExtension | OtherReferenceExtension;

/** Normalize scoped facts only after matching the saved report to independently known bytes. */
export function importEdidReport(
  report: string,
  expectedBytes: Uint8Array | string,
  source: 'historical' | 'current' = 'current',
): EdidReferenceReport {
  const { bytes, body } = splitReport(report);
  const expectedHash =
    typeof expectedBytes === 'string'
      ? expectedBytes.toLowerCase()
      : sha256(expectedBytes);
  const actualHash = sha256(bytes);
  if (actualHash !== expectedHash) {
    throw new Error(
      `edid-decode hex SHA-256 ${actualHash} does not match expected ${expectedHash}`,
    );
  }

  const blocks = readBlocks(body);
  const [base, ...extensions] = blocks;
  if (base?.index !== 0 || base.title !== 'Base EDID') {
    throw new Error(
      'Missing required edid-decode reference block 0, Base EDID',
    );
  }
  const physicalBlocks = Math.floor(bytes.length / 128);
  if (blocks.length !== physicalBlocks) {
    throw new Error(
      `edid-decode reports ${blocks.length} blocks for ${physicalBlocks} complete blocks in the hex dump`,
    );
  }
  for (const [index, block] of blocks.entries()) {
    if (block.index !== index) {
      throw new Error(
        `Expected edid-decode block ${index}, received block ${block.index}`,
      );
    }
  }

  const baseReference = readBase(base, readReportChecksum(base, bytes));
  verifyBaseHeader(baseReference, bytes);
  return {
    base: baseReference,
    extensions: extensions.map((block) => {
      const checksum = readReportChecksum(block, bytes);
      const page = bytes.subarray(block.index * 128, (block.index + 1) * 128);
      if (block.title === 'CTA-861 Extension Block') {
        if (page[0] !== 0x02) {
          throw new Error(
            `CTA block ${block.index} does not match the hex dump's extension tag`,
          );
        }
        return readCtaExtension(block, checksum, page, source);
      }
      if (block.title === 'DisplayID Extension Block') {
        if (page[0] !== 0x70) {
          throw new Error(
            `DisplayID block ${block.index} does not match the hex dump's extension tag`,
          );
        }
        return readDisplayIdExtension(block, checksum, page);
      }
      if (page[0] === 0x02 || page[0] === 0x70) {
        throw new Error(
          `Missing decoded reference extension for block ${block.index}`,
        );
      }
      return {
        index: block.index,
        kind: 'other',
        checksum,
        title: block.title,
      };
    }),
  };
}
