/**
 * @fileoverview DisplayID 1.3 spec, section 4.3: Color Characteristics
 */

import type { DisplayIdColorCharacteristicsDataBlock } from './color-characteristics-block-types';

function decodeDisplayIdColorPoint(
  bytes: Uint8ClampedArray,
  offset: number,
): { x: number; y: number } | undefined {
  const byte0 = bytes[offset];
  const byte1 = bytes[offset + 1];
  const byte2 = bytes[offset + 2];
  if (byte0 === undefined || byte1 === undefined || byte2 === undefined) {
    return undefined;
  }

  const xRaw = ((byte1 & 0x0f) << 8) | byte0;
  const yRaw = (byte2 << 4) | ((byte1 >> 4) & 0x0f);

  return {
    x: xRaw / 4096,
    y: yRaw / 4096,
  };
}

export function parseDisplayIdColorCharacteristicsDataBlock(
  tag: number,
  revision: number,
  payload: Uint8ClampedArray,
): DisplayIdColorCharacteristicsDataBlock {
  const flags = payload[0] ?? 0;
  return {
    tag,
    blockRevision: revision,
    payloadLength: payload.length,
    rawPayload: payload,
    blockType: 'color_characteristics',
    usesSpatialColor: (flags & 0x01) !== 0,
    usesCie1931: (flags & 0x10) !== 0,
    primary1: decodeDisplayIdColorPoint(payload, 1),
    primary2: decodeDisplayIdColorPoint(payload, 4),
    primary3: decodeDisplayIdColorPoint(payload, 7),
    whitePoint: decodeDisplayIdColorPoint(payload, 10),
  };
}
