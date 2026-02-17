/**
 * @fileoverview DisplayID 1.3 spec, section 4.3: Color Characteristics Data Block
 */

import { readU8 } from '../parser-utils';

import type {
  ColorCharacteristicsBlock,
  ColorCoordinate12,
  ColorPoint,
} from './color-characteristics-block-types';
import {
  ColorCoordinateSystem,
  ColorProductionMode,
  StandardColorSpaceId,
} from './color-characteristics-block-types';

function decode12BitFraction(raw12: number): ColorCoordinate12 {
  const v = raw12 / 4096; // 2^-12 resolution
  return { raw12, value: v };
}

/**
 * Decode one packed 3-byte (a,b) set:
 * - byte0: a bits 7..0
 * - byte1: a bits 11..8 in low nibble; b bits 3..0 in high nibble
 * - byte2: b bits 11..4
 */
export function parseColorPoint(
  bytes: Uint8ClampedArray,
  offset: number,
  system: ColorCoordinateSystem,
): { point: ColorPoint; nextOffset: number } {
  const b0 = readU8(bytes, offset + 0);
  const b1 = readU8(bytes, offset + 1);
  const b2 = readU8(bytes, offset + 2);

  const aRaw12 = ((b1 & 0x0f) << 8) | b0;
  const bRaw12 = (b2 << 4) | ((b1 & 0xf0) >>> 4);

  return {
    point: {
      system,
      a: decode12BitFraction(aRaw12),
      b: decode12BitFraction(bRaw12),
    },
    nextOffset: offset + 3,
  };
}

/**
 * Parse a DisplayID 1.3 Color Characteristics (tag 0x02) block from bytes.
 *
 * The input must begin at the block tag byte (offset 0 of the block).
 */
function parseDisplayIdColorCharacteristicsBlockImpl(
  bytes: Uint8ClampedArray,
  blockOffset = 0,
): ColorCharacteristicsBlock {
  const tag = readU8(bytes, blockOffset + 0);
  if (tag !== 0x02) {
    throw new Error(
      `Not a Color Characteristics block: tag=0x${tag.toString(16)}`,
    );
  }

  const b1 = readU8(bytes, blockOffset + 1);
  const payloadLength = readU8(bytes, blockOffset + 2);

  const revision = b1 & 0x07;
  const coordinateSystem =
    (b1 & 0x40) !== 0
      ? ColorCoordinateSystem.uv1976
      : ColorCoordinateSystem.xy1931;
  const transferCharacteristicId = (b1 >>> 3) & 0x07;

  const info = readU8(bytes, blockOffset + 3);
  const colorProduction =
    (info & 0x80) !== 0
      ? ColorProductionMode.temporal
      : ColorProductionMode.spatial;
  const numPrimaries = (info >>> 4) & 0x07;
  const numWhitePoints = info & 0x0f;

  const blockTotalLen = 3 + payloadLength;
  const blockEnd = blockOffset + blockTotalLen;
  if (blockEnd > bytes.length) {
    throw new RangeError(
      `Block overruns buffer: need ${blockEnd} bytes, have ${bytes.length}`,
    );
  }

  let cursor = blockOffset + 4;

  let standardColorSpaceId: StandardColorSpaceId | number | undefined;
  if (numPrimaries === 0) {
    const id = readU8(bytes, cursor);
    standardColorSpaceId = id <= 8 ? (id as StandardColorSpaceId) : id;
    cursor += 1;
  }

  const totalPoints = numPrimaries + numWhitePoints;
  const neededBytes = totalPoints * 3;
  if (cursor + neededBytes !== blockEnd) {
    // Spec defines payload length based on counts; enforce strictness to catch malformed data.
    throw new Error(
      `Unexpected payload sizing: cursor=${cursor}, points=${totalPoints}, ` +
        `expectedEnd=${cursor + neededBytes}, actualEnd=${blockEnd}`,
    );
  }

  const whitePoints: ColorPoint[] = [];
  let primaries: ColorPoint[] | undefined;

  if (numPrimaries > 0) {
    primaries = [];
    for (let i = 0; i < numPrimaries; i++) {
      const { point, nextOffset } = parseColorPoint(
        bytes,
        cursor,
        coordinateSystem,
      );
      primaries.push(point);
      cursor = nextOffset;
    }
  }

  for (let i = 0; i < numWhitePoints; i++) {
    const { point, nextOffset } = parseColorPoint(
      bytes,
      cursor,
      coordinateSystem,
    );
    whitePoints.push(point);
    cursor = nextOffset;
  }

  return {
    blockType: 'color_characteristics',
    tag: 0x02,
    blockRevision: revision,
    payloadLength,
    rawPayload: bytes.slice(blockOffset + 3),
    coordinateSystemValue: coordinateSystem,
    transferCharacteristicId,
    colorProductionValue: colorProduction,
    numPrimaries,
    numWhitePoints,
    standardColorSpaceIdValue: standardColorSpaceId,
    standardColorSpaceIdKind: standardColorSpaceId
      ? (StandardColorSpaceId[
          standardColorSpaceId
        ] as keyof typeof StandardColorSpaceId)
      : undefined,
    primaries,
    whitePoints,
  };
}

export function parseDisplayIdColorCharacteristicsBlock(
  tag: number,
  revision: number,
  payload: Uint8ClampedArray,
): ColorCharacteristicsBlock {
  const bytes = new Uint8ClampedArray(payload.byteLength + 3);
  bytes[0] = tag;
  bytes[1] = revision;
  bytes[2] = payload.byteLength;
  bytes.set(payload, 3);

  const parsed = parseDisplayIdColorCharacteristicsBlockImpl(bytes);

  return parsed;
}
