import type { DisplayID, EDID } from '#src/index';
import type {
  DisplayIdDataBlockReference,
  DisplayIdReferenceExtension,
} from '#src/scripts/edid-reference-report';

import { assertEmbeddedColorimetry, assertHdr } from './assert-cta-reference';

type Compare = (field: string, actual: unknown, reference: unknown) => void;
type DisplayIdBlock = DisplayID.AnyDisplayIdBlock;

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
  if (expected.imageSizeMm) {
    compare(
      `${field} · dimensions in mm`,
      {
        width: parameters?.horizontalImageSizeMm,
        height: parameters?.verticalImageSizeMm,
      },
      expected.imageSizeMm,
    );
  }
  if (expected.nativeResolution) {
    compare(
      `${field} · native pixel format`,
      {
        width: parameters?.nativeHorizontalPixelCount,
        height: parameters?.nativeVerticalPixelCount,
      },
      expected.nativeResolution,
    );
  }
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
        const children =
          actual?.kind === 'cta_861_displayid' ? actual.ctaBlocks : [];
        const childEnd = childStart + children.length;
        const cta =
          extension.dataBlockCollection
            ?.slice(childStart, childEnd)
            .filter((child) => child !== undefined) ?? [];
        compare(
          `${label} · embedded CTA block count`,
          children.length,
          ref.dataBlocks.length,
        );
        for (const [j, child] of ref.dataBlocks.entries()) {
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
        compare(
          `${label} · reference tile count present`,
          ref.tileCount !== undefined,
          true,
        );
        compare(
          `${label} · reference tile resolution present`,
          ref.tileResolution !== undefined,
          true,
        );
        compare(
          `${label} · tiled topology raw block`,
          actual?.kind,
          'unknown_displayid_block',
        );
        break;
      case 'other':
        break;
    }
  }
}
