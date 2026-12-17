import type { DisplayID, EDID } from '#src/index';
import type {
  DisplayIdDataBlockReference,
  DisplayIdReferenceExtension,
} from '#src/scripts/edid-reference-report';

import { assertEmbeddedColorimetry, assertHdr } from './assert-cta-reference';

type Compare = (field: string, actual: unknown, reference: unknown) => void;
type DisplayIdBlock = DisplayID.AnyDisplayIdBlock;

function wireDataBlocks(section: Uint8Array): Uint8Array[] {
  const end = Math.min(5 + (section[2] ?? 0), 126);
  const blocks: Uint8Array[] = [];
  for (let offset = 5; offset + 3 <= end;) {
    const next = offset + 3 + (section[offset + 2] ?? 0);
    const remaining = section.subarray(offset, end);
    if (next > end || remaining.every((byte) => byte === 0)) {
      break;
    }
    blocks.push(section.slice(offset, next));
    offset = next;
  }
  return blocks;
}

function embeddedCtaPrefix(bytes: Uint8Array): {
  complete: number;
  truncated: boolean;
} {
  let complete = 0;
  for (let offset = 3; offset < bytes.length; complete++) {
    const next = offset + 1 + ((bytes[offset] ?? 0) & 31);
    if (next > bytes.length) {
      return { complete, truncated: true };
    }
    offset = next;
  }
  return { complete, truncated: false };
}

function referenceTag(
  block: DisplayIdDataBlockReference,
  version: number,
): number | undefined {
  switch (block.kind) {
    case 'timing':
      return (
        { 1: 0x03, 7: 0x22, 9: 0x24, 10: 0x2a } as Record<number, number>
      )[block.timingType];
    case 'params':
      return version === 1 ? 0x01 : 0x21;
    case 'adaptiveSync':
      return 0x2b;
    case 'tiled':
      return version === 1 ? 0x12 : 0x28;
    case 'embeddedCta':
      return 0x81;
    case 'other':
      return undefined;
  }
}

function reportFrameHz(
  clockKHz: number,
  horizontalTotal: number,
  verticalTotal: number,
  interlaced: boolean,
): number {
  const scanFactor = interlaced ? 2 : 1;
  return (
    Math.round(
      (clockKHz * 1e9 * scanFactor) / (horizontalTotal * verticalTotal),
    ) /
    (1e6 * scanFactor)
  );
}

function rawType10Dimensions(
  block: DisplayIdBlock | undefined,
): number[][] | undefined {
  if (block?.kind !== 'unknown_displayid_block') {
    return undefined;
  }
  const { bytes } = block;
  const descriptorSize = 6 + (((bytes[1] ?? 0) >> 4) & 7);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dimensions: number[][] = [];
  for (
    let offset = 3;
    offset + descriptorSize <= bytes.length;
    offset += descriptorSize
  ) {
    dimensions.push([
      1 + view.getUint16(offset + 1, true),
      1 + view.getUint16(offset + 3, true),
    ]);
  }
  return dimensions;
}

function assertDisplayIdTimings(
  field: string,
  actual: DisplayIdBlock | undefined,
  expected: Extract<DisplayIdDataBlockReference, { kind: 'timing' }>,
  compare: Compare,
): void {
  const { timingType } = expected;
  if (timingType === 10) {
    compare(
      `${field} · Type 10 reference timing presence`,
      expected.timings.length > 0,
      true,
    );
    compare(
      `${field} · Type 10 raw block`,
      actual?.kind,
      'unknown_displayid_block',
    );
    compare(
      `${field} · Type 10 ordered dimensions retained in raw bytes`,
      rawType10Dimensions(actual),
      expected.timings.map(({ width, height }) => [width, height]),
    );
    return;
  }
  if (timingType === 9) {
    const formula =
      actual?.kind === 'type_9_timing_formula' ? actual : undefined;
    compare(
      `${field} · Type 9 ordered dimensions`,
      formula?.descriptors.map((d) => [
        d.horizontalActivePixels,
        d.verticalActiveLines,
      ]),
      expected.timings.map(({ width, height }) => [width, height]),
    );
    for (const [i, d] of (formula?.descriptors ?? []).entries()) {
      // Type IX stores a nominal rate. The report prints a calculated CVT rate.
      const encoded = formula?.bytes[3 + i * 6 + 5];
      compare(
        `${field} · Type 9 descriptor ${i + 1} · encoded nominal Hz`,
        d.refreshRateHz,
        (encoded ?? Number.NaN) + 1,
      );
    }
    return;
  }
  const timings =
    actual?.kind === 'type_1_detailed_timing'
      ? actual.descriptors.map((d) => ({
          width: d.horizontalActivePixels,
          height: d.verticalActiveLines,
          interlaced: d.flags.isInterlaced,
          preferred: d.flags.isPreferred,
          pixelClockKHz: Math.round(d.pixelClockMPps * 1000),
          frameRateHz: reportFrameHz(
            d.pixelClockMPps * 1000,
            d.horizontalActivePixels + d.hBlankPx,
            d.verticalActiveLines + d.vBlankLines,
            d.flags.isInterlaced,
          ),
        }))
      : actual?.kind === 'type_7_detailed_timing'
        ? actual.descriptors.map((d) => ({
            width: d.horizontalActivePixels,
            height: d.verticalActiveLines,
            interlaced: d.isInterlaced,
            preferred: d.isPreferred,
            pixelClockKHz: d.pixelClockKHz,
            frameRateHz: reportFrameHz(
              d.pixelClockKHz,
              d.horizontalActivePixels + d.horizontalBlankPixels,
              d.verticalActiveLines + d.verticalBlankLines,
              d.isInterlaced,
            ),
          }))
        : undefined;
  const reference = expected.timings.map(
    ({ width, height, frameRateHz, interlaced, preferred, pixelClockKHz }) => ({
      width,
      height,
      frameRateHz,
      interlaced,
      preferred,
      pixelClockKHz,
    }),
  );
  compare(`${field} · Type ${timingType} ordered timings`, timings, reference);
}

function assertTiledTopology(
  field: string,
  actual: DisplayIdBlock | undefined,
  reference: Extract<DisplayIdDataBlockReference, { kind: 'tiled' }>,
  compare: Compare,
): void {
  compare(
    `${field} · tiled topology raw block`,
    actual?.kind,
    'unknown_displayid_block',
  );
  const raw = actual?.bytes;
  const [count, location, high] = raw?.subarray(4, 7) ?? [];
  if (
    !raw ||
    raw.length < 11 ||
    count === undefined ||
    location === undefined ||
    high === undefined
  ) {
    throw new Error(`${field} · missing tiled topology bytes`);
  }
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  compare(
    `${field} · tile count retained in raw bytes`,
    {
      width: 1 + ((count >>> 4) | ((high >>> 2) & 0x30)),
      height: 1 + ((count & 15) | (high & 0x30)),
    },
    reference.tileCount,
  );
  compare(
    `${field} · tile resolution retained in raw bytes`,
    {
      width: 1 + view.getUint16(7, true),
      height: 1 + view.getUint16(9, true),
    },
    reference.tileResolution,
  );
  compare(
    `${field} · tile location retained in raw bytes`,
    {
      column: (location >>> 4) | (((high >>> 2) & 3) << 4),
      row: (location & 15) | ((high & 3) << 4),
    },
    reference.tileLocation,
  );
}

function assertDisplayParameters(
  field: string,
  actual: DisplayIdBlock | undefined,
  expected: Extract<DisplayIdDataBlockReference, { kind: 'params' }>,
  version: number,
  compare: Compare,
): void {
  if (version === 1) {
    compare(
      `${field} · legacy reference dimensions present`,
      expected.imageSizeMm !== undefined,
      true,
    );
    compare(
      `${field} · legacy Display Parameters raw block`,
      actual?.kind,
      'unknown_displayid_block',
    );
    return;
  }
  const parameters = actual?.kind === 'display_parameters' ? actual : undefined;
  compare(
    `${field} · decoded Display Parameters`,
    parameters !== undefined,
    true,
  );
  // The finest encoded step is 0.1 mm. A zero dimension is unspecified, which
  // the parser exposes as null. An absent parsed field remains undefined.
  const tenths = (mm: number | null | undefined): number | undefined =>
    mm === null ? 0 : typeof mm === 'number' ? Math.round(mm * 10) : undefined;
  const pixelCount = (pixels: number | null | undefined): number | undefined =>
    pixels === null ? 0 : pixels;
  compare(
    `${field} · required reference image size`,
    expected.imageSizeMm !== undefined,
    true,
  );
  compare(
    `${field} · dimensions in tenths of a millimeter`,
    {
      width: tenths(parameters?.horizontalImageSizeMm),
      height: tenths(parameters?.verticalImageSizeMm),
    },
    {
      width: tenths(expected.imageSizeMm?.width),
      height: tenths(expected.imageSizeMm?.height),
    },
  );
  compare(
    `${field} · native pixel format`,
    {
      width: pixelCount(parameters?.nativeHorizontalPixelCount),
      height: pixelCount(parameters?.nativeVerticalPixelCount),
    },
    expected.nativeResolution,
  );
  if (expected.nativeColorDepth !== undefined) {
    const depths = [null, 6, 8, 10, 12, 16];
    compare(
      `${field} · native color depth in bpc`,
      depths[parameters?.nativeColorDepth.value ?? -1],
      expected.nativeColorDepth,
    );
  }
}

export function assertDisplayIdReference(
  field: string,
  extension: EDID.ParsedExtensionBlock,
  reference: DisplayIdReferenceExtension,
  compare: Compare,
): void {
  const { bytes, displayId } = extension;
  const { dataBlocks, revision, version } = reference;
  compare(
    `${field} · DisplayID revision byte`,
    extension.revision,
    (version << 4) | revision,
  );
  compare(
    `${field} · DisplayID payload length`,
    displayId?.payloadLength,
    bytes[2],
  );
  compare(
    `${field} · DisplayID type or continuation marker`,
    displayId?.headerByte3,
    bytes[3],
  );
  compare(
    `${field} · DisplayID additional section count`,
    displayId?.extensionCount,
    reference.extensionCount,
  );
  compare(
    `${field} · DisplayID section checksum byte`,
    reference.innerChecksum,
    bytes[5 + (bytes[2] ?? bytes.length)],
  );
  const onWire = wireDataBlocks(bytes);
  compare(
    `${field} · complete DisplayID data block count`,
    displayId?.dataBlocks.length,
    onWire.length,
  );
  for (const [i, block] of onWire.entries()) {
    compare(
      `${field} · DisplayID data block ${i + 1} · retained bytes`,
      displayId?.dataBlocks[i]?.bytes,
      block,
    );
  }

  const comparedTags = new Set([
    0x01, 0x03, 0x12, 0x21, 0x22, 0x24, 0x28, 0x2a, 0x2b, 0x81,
  ]);
  const blocks = (displayId?.dataBlocks ?? [])
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => comparedTags.has(block.tag));
  const references = dataBlocks.flatMap((ref) => {
    const tag = referenceTag(ref, version);
    return tag === undefined ? [] : [{ ref, tag }];
  });
  compare(
    `${field} · scoped DisplayID data block tags (in order)`,
    blocks.map(({ block }) => block.tag),
    references.map(({ tag }) => tag),
  );

  let childStart = 0;
  for (const [i, { ref }] of references.entries()) {
    const value = blocks[i];
    const actual = value?.block;
    const label = `${field} · DisplayID data block ${(value?.index ?? i) + 1}`;
    switch (ref.kind) {
      case 'timing':
        assertDisplayIdTimings(label, actual, ref, compare);
        break;
      case 'params':
        assertDisplayParameters(label, actual, ref, version, compare);
        break;
      case 'adaptiveSync': {
        const descriptors =
          actual?.kind === 'adaptive_sync' ? actual.descriptors : undefined;
        compare(
          `${label} · Adaptive-Sync ranges in order`,
          descriptors?.map((d, descriptorIndex) => ({
            index: descriptorIndex + 1,
            nativePanelRange: d.rangeType.name === 'native_panel_range',
            minRefreshHz: d.minRefreshRateHz,
            maxRefreshHz: d.maxRefreshRateHz,
            maxDurationIncreaseMs: d.maxSingleFrameDurationIncreaseMs,
            maxDurationDecreaseMs: d.maxSingleFrameDurationDecreaseMs,
          })),
          ref.descriptors,
        );
        break;
      }
      case 'embeddedCta': {
        const raw = value ? onWire[value.index] : undefined;
        if (!raw) {
          throw new Error(`${label} · missing embedded CTA bytes`);
        }
        const { complete, truncated } = embeddedCtaPrefix(raw);
        compare(
          `${label} · embedded CTA block count reported`,
          ref.dataBlocks.length,
          complete + (truncated ? 1 : 0),
        );
        if (truncated) {
          compare(
            `${label} · truncated child reference kind`,
            ref.dataBlocks.at(-1)?.kind,
            'other',
          );
        }
        const children =
          actual?.kind === 'cta_861_displayid' ? actual.ctaBlocks : [];
        const childEnd = childStart + children.length;
        const cta =
          extension.dataBlockCollection
            ?.slice(childStart, childEnd)
            .filter((child) => child !== undefined) ?? [];
        compare(
          `${label} · complete embedded CTA block count`,
          children.length,
          complete,
        );
        for (const [j, child] of ref.dataBlocks.slice(0, complete).entries()) {
          const scope = `${label} · embedded CTA block ${j + 1}`;
          const block = children[j];
          if (child.kind === 'hdr') {
            compare(`${scope} · HDR extended tag`, block?.descriptors[0], 6);
            assertHdr(scope, cta.slice(j, j + 1), [child], compare);
          } else if (child.kind === 'colorimetry') {
            compare(
              `${scope} · colorimetry extended tag`,
              block?.descriptors[0],
              5,
            );
            assertEmbeddedColorimetry(
              scope,
              block?.descriptors,
              child.standards,
              compare,
            );
          }
        }
        childStart = childEnd;
        break;
      }
      case 'tiled':
        assertTiledTopology(label, actual, ref, compare);
        break;
      case 'other':
        break;
    }
  }
}
