import type { EDID } from '#src/index';
import type { CtaDataBlockReference } from '#src/scripts/edid-reference-report';

type Compare = (field: string, actual: unknown, reference: unknown) => void;
type CtaBlock = EDID.ParsedCta861DataBlock;
type ExtendedBlock = Extract<
  CtaBlock,
  { tag: { value: 7 }; dataLength: number }
>;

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
        value?.standardCodecId === 15 && value.extendedCodecId === 12
          ? 'AC-4'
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

function assertVideo(
  field: string,
  actual: Array<EDID.Cta861ShortVideoDescriptor | undefined>,
  expected: Array<{ vic: number; native?: boolean }>,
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
): void {
  const blocks = actual.filter((block) => block !== undefined);
  const svds = blocks.flatMap((block) =>
    'shortVideoDescriptors' in block ? block.shortVideoDescriptors : [],
  );
  assertVideo(
    `${field} · video`,
    svds,
    reference.flatMap((block) =>
      block.kind === 'video' ? block.descriptors : [],
    ),
    compare,
  );
  const only420 = extendedBlocks(blocks, 0x0e).flatMap(
    (block) => block.YCbCr420OnlyShortVideoDescriptors ?? [],
  );
  assertVideo(
    `${field} · 4:2:0-only video`,
    only420,
    reference.flatMap((block) =>
      block.kind === 'video420' ? block.descriptors : [],
    ),
    compare,
  );

  const maps = extendedBlocks(blocks, 0x0f);
  const expectedMaps = reference.filter(
    (block) => block.kind === 'ycbcr420Map',
  );
  compare(`${field} · 4:2:0 map count`, maps.length, expectedMaps.length);
  for (const [i, map] of expectedMaps.entries()) {
    const actualMap = maps[i]?.YCbCr420CapableShortVideoDescriptors;
    compare(
      `${field} · 4:2:0 map ${i + 1} · ordered VICs`,
      actualMap
        ?.filter((descriptor) => descriptor !== undefined)
        .map(({ vic }) => vic),
      map.all ? allStandardVics : map.vics,
    );
    compare(
      `${field} · 4:2:0 map ${i + 1} · unmapped descriptors`,
      actualMap?.filter((descriptor) => descriptor === undefined).length,
      map.unresolvedIndices.length,
    );
  }

  assertAudio(field, blocks, reference, compare);
  assertColorimetry(field, blocks, reference, compare);
  assertHdr(field, blocks, reference, compare);
  assertHdmiForum(field, blocks, reference, compare);
}

export { assertHdr };
