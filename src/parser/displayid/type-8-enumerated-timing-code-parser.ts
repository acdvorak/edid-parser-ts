/* eslint-disable @typescript-eslint/no-non-null-assertion */

/**
 * @fileoverview DisplayID 2.0 spec, section 4.3: Video Timing Mode-related Data Blocks
 */

import type {
  ParsedBlock,
  TimingCode,
  TimingCodeType,
  Type8EnumeratedTimingCodeBlock,
} from './type-8-enumerated-timing-code-types';
import { TimingCodeSize } from './type-8-enumerated-timing-code-types';

/**
 * Parse a Type VIII Enumerated Timing Code Data Block (tag 0x23).
 *
 * @param bytes Full DisplayID byte array.
 * @param offset Offset to the start of the block tag byte.
 */
export function parseType8EnumeratedTimingCodeBlock(
  bytes: Uint8ClampedArray,
  offset = 0,
): ParsedBlock<Type8EnumeratedTimingCodeBlock> {
  const tag = bytes[offset];
  if (tag !== 0x23) {
    throw new Error(
      `Type VIII tag mismatch: expected 0x23, got 0x${tag?.toString(16)}`,
    );
  }

  const revOther = bytes[offset + 1]!;
  const revision = revOther & 0b111;

  const timingCodeSize = ((revOther >> 3) & 0b1) as TimingCodeSize;
  const timingCodeType = ((revOther >> 6) & 0b11) as TimingCodeType;

  const payloadLength = bytes[offset + 2]!;
  const byteLength = 3 + payloadLength;

  if (payloadLength < 1 || payloadLength > 248) {
    throw new Error(`Type VIII payloadLength invalid: ${payloadLength}`);
  }

  const n = timingCodeSize === TimingCodeSize.OneByte ? 1 : 2;
  if (payloadLength % n !== 0) {
    throw new Error(
      `Type VIII payloadLength ${payloadLength} not divisible by timing code size ${n}`,
    );
  }

  const timingCodes: TimingCode[] = [];
  let p = offset + 3;

  for (let i = 0; i < payloadLength; i += n) {
    if (n === 1) {
      const v = bytes[p]!;
      timingCodes.push({
        sizeBytes: 1,
        rawBytes: [v],
        valueU8: v,
      });
      p += 1;
    } else {
      const b0 = bytes[p]!;
      const b1 = bytes[p + 1]!;
      timingCodes.push({
        sizeBytes: 2,
        rawBytes: [b0, b1],
        valueU16LE: (b0 << 0) | (b1 << 8),
      });
      p += 2;
    }
  }

  return {
    block: {
      tag: 0x23,
      revision,
      timingCodeSize,
      timingCodeType,
      payloadLength,
      timingCodes,
    },
    byteLength,
  };
}
