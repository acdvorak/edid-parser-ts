/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import { EDID_BLOCK_LENGTH } from '../parser-utils';

import type {
  ParsedEdidWarning,
  ParsedEdidWarningCode,
  VideoDataBlock,
} from './types';

export function addWarning(
  warnings: ParsedEdidWarning[],
  warning: ParsedEdidWarning,
): void {
  warnings.push(warning);
}

export function warn(
  warnings: ParsedEdidWarning[],
  code: ParsedEdidWarningCode,
  message: string,
  blockIndex?: number,
  offset?: number,
  detail?: unknown,
): void {
  addWarning(warnings, { code, message, blockIndex, offset, detail });
}

export function readU8(
  ctx: ReadContext,
  absoluteOffset: number,
  blockIndex?: number,
  relativeOffset?: number,
): number | undefined {
  if (absoluteOffset < 0 || absoluteOffset >= ctx.bytes.length) {
    warn(
      ctx.warnings,
      'out_of_range_read',
      'Attempted to read beyond available EDID bytes.',
      blockIndex,
      relativeOffset ?? absoluteOffset,
      {
        absoluteOffset,
        length: ctx.bytes.length,
      },
    );
    return undefined;
  }
  return ctx.bytes[absoluteOffset];
}

export function createBlockReader(
  ctx: ReadContext,
  blockIndex: number,
  blockOffset: number,
): BlockReader {
  return {
    blockIndex,
    blockOffset,
    u8: (offset: number): number | undefined =>
      readU8(ctx, blockOffset + offset, blockIndex, offset),
    u8OrZero: (offset: number): number =>
      readU8(ctx, blockOffset + offset, blockIndex, offset) ?? 0,
    slice: (offset: number, endOffset: number): Uint8Array => {
      return ctx.bytes.slice(blockOffset + offset, blockOffset + endOffset);
    },
  };
}

export function intToAscii(intCode: number): string {
  const abc = '0ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  return abc[intCode] ?? '';
}

export function validateHeader(reader: BlockReader): boolean {
  const header = [
    reader.u8(0),
    reader.u8(1),
    reader.u8(2),
    reader.u8(3),
    reader.u8(4),
    reader.u8(5),
    reader.u8(6),
    reader.u8(7),
  ];
  if (header.some((value) => value === undefined)) {
    return false;
  }
  return (
    header[0] === 0x00 &&
    header[1] === 0xff &&
    header[2] === 0xff &&
    header[3] === 0xff &&
    header[4] === 0xff &&
    header[5] === 0xff &&
    header[6] === 0xff &&
    header[7] === 0x00
  );
}

export function getChecksum(reader: BlockReader): number {
  const CHECKSUM = 127;
  return reader.u8OrZero(CHECKSUM);
}

export function calcChecksum(
  bytes: Uint8Array,
  block: number,
): number | undefined {
  const startAddress = block * EDID_BLOCK_LENGTH;
  const endAddress = startAddress + EDID_BLOCK_LENGTH - 1;
  if (bytes.length < endAddress + 1) {
    return undefined;
  }
  let checksum = 0;
  for (let index = startAddress; index < endAddress; index++) {
    checksum += bytes[index] ?? 0;
  }
  return 256 - (checksum % 256);
}

export function validChecksum(
  ctx: ReadContext,
  block: number,
  blockIndexForWarning: number,
): boolean | undefined {
  const checksumOffset = (block + 1) * EDID_BLOCK_LENGTH - 1;
  const checksum = readU8(ctx, checksumOffset, blockIndexForWarning, 127);
  if (checksum === undefined) {
    return undefined;
  }
  const calculatedChecksum = calcChecksum(ctx.bytes, block);
  if (calculatedChecksum === undefined) {
    return undefined;
  }
  return checksum === calculatedChecksum;
}

export interface ReadContext {
  bytes: Uint8Array;
  warnings: ParsedEdidWarning[];
}

export interface BlockReader {
  blockIndex: number;
  blockOffset: number;
  u8: (offset: number) => number | undefined;
  u8OrZero: (offset: number) => number;
  slice: (offset: number, endOffset: number) => Uint8Array;
}

export interface ExtensionParseContext {
  lastVideoBlock?: VideoDataBlock;
}
