import type { EDID } from '#src/index';
import type { CtaDataBlockReference } from '#src/scripts/edid-reference-report';

type Compare = (field: string, actual: unknown, reference: unknown) => void;
type CtaBlock = EDID.ParsedCta861DataBlock;
type ExtendedBlock = Extract<
  CtaBlock,
  { tag: { value: 7 }; dataLength: number }
>;

interface VideoReference {
  vic: number;
  native?: boolean;
}

interface CtaWireBlock {
  offset: number;
  tag: number;
  payload: Uint8Array;
  truncated: boolean;
}

function readCtaWireBlocks(extension: Uint8Array): CtaWireBlock[] {
  if (extension[0] !== 0x02 || (extension[1] ?? 0) < 3) {
    return [];
  }
  // CTA data blocks end at the advertised DTD offset or the checksum byte.
  const end = Math.min(extension[2] ?? 0, 127, extension.length - 1);
  const blocks: CtaWireBlock[] = [];
  for (let offset = 4; offset < end;) {
    const header = extension[offset] ?? 0;
    const declaredEnd = offset + 1 + (header & 31);
    const boundedEnd = Math.min(declaredEnd, end);
    const baseTag = header >> 5;
    const hasExtendedTag = baseTag === 7 && offset + 1 < boundedEnd;
    const tag = hasExtendedTag ? 0x700 + (extension[offset + 1] ?? 0) : baseTag;
    const start = offset + (hasExtendedTag ? 2 : 1);
    blocks.push({
      offset,
      tag,
      payload: extension.subarray(start, boundedEnd),
      truncated: declaredEnd > end,
    });
    offset = declaredEnd;
  }
  return blocks;
}

function videoFromWire(svd: number): VideoReference {
  const native = svd >= 129 && svd <= 192;
  return { vic: native ? svd - 128 : svd, native };
}

export function readCtaStandardVics(extension: Uint8Array): number[] {
  return readCtaWireBlocks(extension)
    .filter(({ tag }) => tag === 2)
    .flatMap(({ payload }) =>
      Array.from(payload, (svd) => videoFromWire(svd).vic),
    );
}

function extendedBlocks(
  blocks: readonly CtaBlock[],
  tag: number,
): ExtendedBlock[] {
  return blocks.filter((block): block is ExtendedBlock => {
    if (!('extendedTag' in block)) {
      return false;
    }
    const { extendedTag } = block;
    return (
      (typeof extendedTag === 'number' ? extendedTag : extendedTag?.value) ===
      tag
    );
  });
}

const audioCodecs = [
  '',
  'Linear PCM',
  'AC-3',
  'MPEG 1 (Layers 1 & 2)',
  'MPEG 1 Layer 3 (MP3)',
  'MPEG2 (multichannel)',
  'AAC LC',
  'DTS',
  'ATRAC',
  'One Bit Audio',
  'Enhanced AC-3 (DD+)',
  'DTS-HD',
  'MAT (MLP)',
  'DST',
  'WMA Pro',
];

const extendedAudioCodecs = new Map([
  [1, 'HE AAC (Obsolete)'],
  [2, 'HE AAC v2 (Obsolete)'],
  [3, 'MPEG Surround (Obsolete)'],
  [4, 'MPEG-4 HE AAC'],
  [5, 'MPEG-4 HE AAC v2'],
  [6, 'MPEG-4 AAC LC'],
  [7, 'DRA'],
  [8, 'MPEG-4 HE AAC + MPEG Surround'],
  [10, 'MPEG-4 AAC LC + MPEG Surround'],
  [11, 'MPEG-H 3D Audio'],
  [12, 'AC-4'],
  [13, 'L-PCM 3D Audio'],
  [14, 'Auro-Cx'],
  [15, 'MPEG-D USAC'],
]);

function capabilities(
  mask: number | undefined,
  choices: number[],
): number[] | undefined {
  return mask === undefined
    ? undefined
    : choices.filter((_, i) => mask & (1 << i)).reverse();
}

function assertAudio(
  field: string,
  actual: CtaBlock[],
  references: CtaDataBlockReference[],
  compare: Compare,
): void {
  const audio = actual.flatMap((block) =>
    'shortAudioDescriptors' in block ? [block.shortAudioDescriptors] : [],
  );
  const expected = references.flatMap((block) =>
    block.kind === 'audio' ? [block.descriptors] : [],
  );
  compare(`${field} · audio data block count`, audio.length, expected.length);
  for (const [i, descriptors] of expected.entries()) {
    const label = `${field} · audio data block ${i + 1}`;
    compare(
      `${label} · descriptor count`,
      audio[i]?.length,
      descriptors.length,
    );
    for (const [j, descriptor] of descriptors.entries()) {
      const value = audio[i]?.[j];
      const slot = `${label} · descriptor ${j + 1}`;
      const codec =
        value?.standardCodecId === 15
          ? extendedAudioCodecs.get(value.extendedCodecId ?? -1)
          : audioCodecs[value?.standardCodecId ?? 0];
      compare(`${slot} · codec`, codec, descriptor.codec);
      if (descriptor.maxChannels !== undefined) {
        compare(
          `${slot} · channels`,
          value?.maxChannelCount,
          descriptor.maxChannels,
        );
      }
      compare(
        `${slot} · sampling rates in kHz`,
        capabilities(
          value?.sampleRatesBitmask,
          [32, 44.1, 48, 88.2, 96, 176.4, 192],
        ),
        descriptor.sampleRatesKHz,
      );
      compare(
        `${slot} · LPCM sample sizes in bits`,
        capabilities(value?.bitDepthBitmask, [16, 20, 24]),
        descriptor.sampleSizesBits,
      );
      compare(
        `${slot} · bit rate in kb/s`,
        value?.bitRateKbps,
        descriptor.maxBitRateKbps,
      );
    }
  }
}

function videoReferenceSlots(
  field: string,
  wire: CtaWireBlock[],
  reported: VideoReference[][],
  compare: Compare,
): VideoReference[] {
  compare(
    `${field} · reference data block count`,
    reported.length,
    wire.filter(({ truncated }) => !truncated).length,
  );
  return wire.flatMap(({ payload, truncated, offset }, i) => {
    if (truncated) {
      // The importer omits the malformed block's decoded rows. Use only the
      // complete one-byte descriptors before the collection boundary.
      return Array.from(payload, videoFromWire);
    }
    const descriptors = reported[i] ?? [];
    const present = payload.filter((svd) => (svd & 0x7f) !== 0);
    compare(
      `${field} · reference SVD count at byte ${offset}`,
      descriptors.length,
      present.length,
    );
    let nextReported = 0;
    return Array.from(payload, (svd) => {
      // Decoder prose omits reserved 0/128 rows. They still occupy slots.
      if ((svd & 0x7f) === 0) {
        return videoFromWire(svd);
      }
      const descriptor = descriptors[nextReported++];
      if (!descriptor) {
        throw new Error(`${field} · missing reference SVD at byte ${offset}`);
      }
      return descriptor;
    });
  });
}

function assertVideo(
  field: string,
  actual: Array<EDID.Cta861ShortVideoDescriptor | undefined>,
  expected: VideoReference[],
  compare: Compare,
): void {
  compare(
    `${field} · ordered VICs`,
    actual.map((descriptor) => descriptor?.vic),
    expected.map(({ vic }) => vic),
  );
  for (const [i, descriptor] of expected.entries()) {
    if (descriptor.native !== undefined) {
      compare(
        `${field} · SVD ${i + 1} native marker`,
        actual[i]?.isNativeResolution,
        descriptor.native,
      );
    }
  }
}

function assertHdr(
  field: string,
  actual: CtaBlock[],
  references: CtaDataBlockReference[],
  compare: Compare,
): void {
  const hdr = extendedBlocks(actual, 6);
  const expected = references.filter((block) => block.kind === 'hdr');
  compare(`${field} · static HDR block count`, hdr.length, expected.length);
  for (const [i, metadata] of expected.entries()) {
    const label = `${field} · static HDR block ${i + 1}`;
    const value = hdr[i];
    compare(
      `${label} · transfer functions`,
      value?.supportedEOTFs?.map((eotf) => eotf.replace(/ \((PQ|HLG)\)$/, '')),
      metadata.eotfs,
    );
    compare(
      `${label} · static metadata types`,
      value?.supportedStaticMetadataDescriptors?.map(() => 1),
      metadata.staticMetadataTypes,
    );
    compare(
      `${label} · maximum luminance code`,
      value?.desiredContentMaxLuminanceCode,
      metadata.maxLuminanceCode,
    );
    compare(
      `${label} · frame-average luminance code`,
      value?.desiredContentMaxFrameAverageLuminanceCode,
      metadata.maxFrameAverageLuminanceCode,
    );
    compare(
      `${label} · minimum luminance code`,
      value?.desiredContentMinLuminanceCode,
      metadata.minLuminanceCode,
    );
  }
}

const colorimetry = [
  ['xvYCC601', 'supportsxvYCC601'],
  ['xvYCC709', 'supportsxvYCC709'],
  ['sYCC601', 'supportssYCC601'],
  ['opYCC601', 'supportsAdobeYCC601'],
  ['opRGB', 'supportsAdobeRGB'],
  ['BT2020cYCC', 'supportsBT2020cYCC'],
  ['BT2020YCC', 'supportsBT2020YCC'],
  ['BT2020RGB', 'supportsBT2020RGB'],
  ['Gamut Boundary Description Metadata Profile P0', 'gamutMD0'],
] as const;

function assertColorimetry(
  field: string,
  actual: CtaBlock[],
  references: CtaDataBlockReference[],
  compare: Compare,
): void {
  const blocks = extendedBlocks(actual, 5);
  const expected = references.filter((block) => block.kind === 'colorimetry');
  compare(`${field} · colorimetry block count`, blocks.length, expected.length);
  for (const [i, { standards }] of expected.entries()) {
    const allowed = new Set<string>(colorimetry.map(([standard]) => standard));
    compare(
      `${field} · colorimetry block ${i + 1} · supported fields`,
      colorimetry
        .filter(([, property]) => blocks[i]?.[property])
        .map(([name]) => name),
      standards.filter((name) => allowed.has(name)),
    );
  }
}

export function assertEmbeddedColorimetry(
  field: string,
  raw: Uint8Array | undefined,
  standards: string[],
  compare: Compare,
): void {
  const flags = raw ? (raw[1] ?? 0) | ((raw[2] ?? 0) << 8) : undefined;
  const names = colorimetry.map(([standard]) => standard);
  compare(
    `${field} · preserved colorimetry bits`,
    flags === undefined ? undefined : names.filter((_, i) => flags & (1 << i)),
    standards.filter((name) => names.some((supported) => supported === name)),
  );
}

function assertHdmiForum(
  field: string,
  actual: CtaBlock[],
  references: CtaDataBlockReference[],
  compare: Compare,
): void {
  const vendors = actual.filter(
    (block) => 'ieeeOui' in block && block.ieeeOui === 0xc45dd8,
  );
  const sinks = extendedBlocks(actual, 0x79);
  for (const [kind, blocks] of [
    ['hdmiForumVendor', vendors],
    ['hdmiForumSink', sinks],
  ] as const) {
    const expected = references.filter((block) => block.kind === kind);
    compare(`${field} · ${kind} block count`, blocks.length, expected.length);
    for (const [i, ref] of expected.entries()) {
      if (ref.kind !== 'hdmiForumVendor' && ref.kind !== 'hdmiForumSink') {
        throw new Error('Expected HDMI Forum data block');
      }
      const block = blocks[i];
      const label = `${field} · ${kind} ${i + 1}`;
      const vendor = block && 'ieeeOui' in block ? block : undefined;
      const sink = block && 'extendedTag' in block ? block : undefined;
      compare(
        `${label} · version`,
        vendor?.hfPayloadVersion ??
          vendor?.hdmi20PayloadVersion ??
          sink?.hfSCDBVersion,
        ref.version,
      );
      if (ref.scdc !== undefined) {
        compare(
          `${label} · SCDC`,
          vendor?.supportsSCDC ??
            sink?.hdmiForumFeatures?.isScdcPresent ??
            false,
          ref.scdc,
        );
      }
      if (ref.allm !== undefined) {
        compare(
          `${label} · ALLM`,
          vendor?.hdmiForumFeatures?.supportsALLM ??
            sink?.hdmiForumFeatures?.supportsALLM ??
            false,
          ref.allm,
        );
      }
      const tmds =
        vendor?.maxTMDSCharacterRateMhz ??
        vendor?.hdmi20MaxTmdsRateMhz ??
        sink?.maxTMDSCharacterRateMhz;
      compare(
        `${label} · maximum TMDS character rate in MHz`,
        tmds || undefined,
        ref.maxTmdsMHz,
      );
      // The published API omits VRR bounds with the zero sentinel.
      compare(
        `${label} · minimum VRR in Hz`,
        vendor?.vrrMinHz ?? sink?.vrrMinHz,
        ref.vrrMinHz || undefined,
      );
      compare(
        `${label} · maximum VRR in Hz`,
        vendor?.vrrMaxHz ?? sink?.vrrMaxHz,
        ref.vrrMaxHz || undefined,
      );
    }
  }
}

export function assertCtaDataBlocks(
  field: string,
  actual: Array<CtaBlock | undefined>,
  reference: CtaDataBlockReference[],
  allStandardVics: number[],
  compare: Compare,
  rawExtension: Uint8Array,
): void {
  const blocks = actual.filter((block) => block !== undefined);
  const wire = readCtaWireBlocks(rawExtension);
  const svds = blocks.flatMap((block) =>
    'shortVideoDescriptors' in block ? block.shortVideoDescriptors : [],
  );
  assertVideo(
    `${field} · video`,
    svds,
    videoReferenceSlots(
      `${field} · video`,
      wire.filter(({ tag }) => tag === 2),
      reference.flatMap((block) =>
        block.kind === 'video' ? [block.descriptors] : [],
      ),
      compare,
    ),
    compare,
  );
  const only420 = extendedBlocks(blocks, 0x0e).flatMap(
    (block) => block.YCbCr420OnlyShortVideoDescriptors ?? [],
  );
  assertVideo(
    `${field} · 4:2:0-only video`,
    only420,
    videoReferenceSlots(
      `${field} · 4:2:0-only video`,
      wire.filter(({ tag }) => tag === 0x70e),
      reference.flatMap((block) =>
        block.kind === 'video420' ? [block.descriptors] : [],
      ),
      compare,
    ),
    compare,
  );

  const maps = extendedBlocks(blocks, 0x0f);
  const expectedMaps = reference.filter(
    (block) => block.kind === 'ycbcr420Map',
  );
  const wireMaps = wire.filter(({ tag }) => tag === 0x70f);
  compare(`${field} · 4:2:0 map count`, maps.length, expectedMaps.length);
  compare(
    `${field} · wire 4:2:0 map count`,
    wireMaps.length,
    expectedMaps.length,
  );
  for (const [i, map] of expectedMaps.entries()) {
    const actualMap = maps[i]?.YCbCr420CapableShortVideoDescriptors;
    const label = `${field} · 4:2:0 map ${i + 1}`;
    const bitmap = wireMaps[i]?.payload;
    if (!bitmap) {
      throw new Error(`${label} · missing wire bitmap`);
    }
    const all = bitmap.length === 0;
    compare(`${label} · all VDB SVDs`, all, map.all);
    const selectedIndices: number[] = [];
    for (const [byteIndex, byte] of bitmap.entries()) {
      for (let bit = 0; bit < 8; bit++) {
        if (byte & (1 << bit)) {
          selectedIndices.push(byteIndex * 8 + bit);
        }
      }
    }
    const selectedVics = selectedIndices.map((index) => allStandardVics[index]);
    compare(
      `${label} · ordered VIC slots`,
      actualMap?.map((descriptor) => descriptor?.vic),
      all ? allStandardVics : selectedVics,
    );
    compare(
      `${label} · decoder VICs`,
      selectedVics.flatMap((vic) =>
        vic === undefined ? [] : [vic === 128 ? 0 : vic],
      ),
      map.vics,
    );
    compare(
      `${label} · decoder unresolved indices`,
      selectedIndices
        .filter((index) => index >= allStandardVics.length)
        .map((index) => index + 1),
      map.unresolvedIndices,
    );
  }

  assertAudio(field, blocks, reference, compare);
  assertColorimetry(field, blocks, reference, compare);
  assertHdr(field, blocks, reference, compare);
  assertHdmiForum(field, blocks, reference, compare);
}

export { assertHdr };
