/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import type * as DisplayId from '#src/parser/displayid/index';
import * as displayId from '#src/parser/displayid/index';

import { parseHDRStaticMetadataDataBlock } from './cta-861-ext-parser-internal';
import type { AnyCta861DataBlock } from './cta-861-ext-types';
import type {
  DisplayIdPrimaryUseCaseMap,
  DisplayIdProductTypeMap,
} from './displayid-ext-types';
import type { DisplayIdVersion, ParsedEdidWarning } from './edid-common-types';
import {
  type BlockReader,
  EXTENDED_DATA_BLOCK_TYPE,
  warn,
} from './edid-parser-utils-internal';

export const DISPLAYID_DATA_BLOCKS_OFFSET = 5;
export const MAX_DISPLAYID_PAYLOAD_LENGTH = 121;
const DATA_BLOCK_HEADER_LENGTH = 3;

export const DISPLAYID_PRODUCT_TYPE_LABELS: DisplayIdProductTypeMap = {
  0x00: 'extension_section',
  0x02: 'display_panel_or_other_transducer',
  0x03: 'standalone_display_device',
  0x06: 'direct_drive_monitor',
};

// TODO(acdvorak): Refactor
export const DISPLAYID_PRIMARY_USE_CASE_LABELS: DisplayIdPrimaryUseCaseMap = {
  0x00: 'same_as_base_section',
  0x01: 'test_structure_test_equipment_only',
  0x02: 'generic_display',
  0x05: 'desktop_gaming_display',
  0x06: 'presentation_display',
  0x07: 'head_mounted_virtual_reality_display',
};

export function parseDisplayIdDataBlocks(
  reader: BlockReader,
  payloadLength: number,
  version: DisplayIdVersion | undefined,
  warnings: ParsedEdidWarning[],
): {
  dataBlocks: DisplayId.AnyDisplayIdBlock[];
  timingDescriptors: DisplayId.AnyDisplayIdTimingDescriptor[];
  ctaDataBlocks: AnyCta861DataBlock[];
} {
  const dataBlocks: DisplayId.AnyDisplayIdBlock[] = [];
  const timingDescriptors: DisplayId.AnyDisplayIdTimingDescriptor[] = [];
  const ctaDataBlocks: AnyCta861DataBlock[] = [];

  const payloadEnd =
    DISPLAYID_DATA_BLOCKS_OFFSET +
    Math.min(MAX_DISPLAYID_PAYLOAD_LENGTH, payloadLength);
  if (payloadLength > MAX_DISPLAYID_PAYLOAD_LENGTH) {
    warn(
      warnings,
      'parse_error',
      'DisplayID payload length exceeds the extension bounds.',
      reader.blockIndex,
      2,
      { payloadLength, maxPayloadLength: MAX_DISPLAYID_PAYLOAD_LENGTH },
    );
  }

  let dataBlockOffset = DISPLAYID_DATA_BLOCKS_OFFSET;
  while (dataBlockOffset < payloadEnd) {
    const payloadOffset = dataBlockOffset + DATA_BLOCK_HEADER_LENGTH;
    if (payloadOffset > payloadEnd) {
      if (
        reader.slice(dataBlockOffset, payloadEnd).some((byte) => byte !== 0)
      ) {
        warn(
          warnings,
          'parse_error',
          'Truncated DisplayID data block header.',
          reader.blockIndex,
          dataBlockOffset,
        );
      }
      break;
    }

    const tag = reader.u8OrZero(dataBlockOffset);
    const revisionByte = reader.u8OrZero(dataBlockOffset + 1);
    const revision = revisionByte & 0x07;
    const blockLength = reader.u8OrZero(dataBlockOffset + 2);

    if (
      tag === 0x00 &&
      revisionByte === 0 &&
      blockLength === 0 &&
      reader.slice(payloadOffset, payloadEnd).every((byte) => byte === 0)
    ) {
      break;
    }

    const payloadEndOffset = payloadOffset + blockLength;

    if (payloadEndOffset > payloadEnd) {
      warn(
        warnings,
        'parse_error',
        'Malformed DisplayID data block length.',
        reader.blockIndex,
        dataBlockOffset,
        {
          tag,
          revision,
          blockLength,
          payloadLength,
        },
      );
      break;
    }

    const bytes = reader.slice(dataBlockOffset, payloadEndOffset);

    let parsedDataBlock: DisplayId.AnyDisplayIdBlock | undefined;

    try {
      if (displayId.isType1DetailedTimingBlock(tag)) {
        parsedDataBlock = displayId.parseType1DetailedTimingBlock(bytes);
        timingDescriptors.push(...parsedDataBlock.descriptors);
      } else if (displayId.isType2DetailedTimingBlock(tag)) {
        parsedDataBlock = displayId.parseType2DetailedTimingBlock(bytes);
        timingDescriptors.push(...parsedDataBlock.descriptors);
      } else if (displayId.isType3DetailedTimingBlock(tag)) {
        parsedDataBlock = displayId.parseType3ShortTimingBlock(bytes);
        timingDescriptors.push(...parsedDataBlock.descriptors);
      } else if (displayId.isType4ShortTimingBlock(tag)) {
        parsedDataBlock = displayId.parseType4ShortTimingBlock(bytes);
        timingDescriptors.push(...parsedDataBlock.descriptors);
      } else if (displayId.isType5ShortTimingBlock(tag)) {
        parsedDataBlock = displayId.parseType5ShortTimingBlock(bytes);
        timingDescriptors.push(...parsedDataBlock.descriptors);
      } else if (displayId.isType6DetailedTimingBlock(tag)) {
        parsedDataBlock = displayId.parseType6DetailedTimingBlock(bytes);
        timingDescriptors.push(...parsedDataBlock.descriptors);
      } else if (displayId.isType7DetailedTimingBlock(tag)) {
        parsedDataBlock = displayId.parseType7DetailedTimingBlock(bytes);
        timingDescriptors.push(...parsedDataBlock.descriptors);
      } else if (displayId.isType8EnumeratedTimingBlock(tag)) {
        parsedDataBlock = displayId.parseType8EnumeratedTimingBlock(bytes);
      } else if (displayId.isType9FormulaTimingBlock(tag)) {
        parsedDataBlock = displayId.parseType9FormulaTimingBlock(bytes);
        timingDescriptors.push(...parsedDataBlock.descriptors);
      } else if (displayId.isAdaptiveSyncBlock(tag)) {
        parsedDataBlock = displayId.parseAdaptiveSyncBlock(bytes);
      } else if (displayId.isColorCharacteristicsBlock(tag)) {
        parsedDataBlock = displayId.parseColorCharacteristicsBlock(bytes);
      } else if (displayId.isCta861DisplayIdBlock(tag)) {
        parsedDataBlock = displayId.parseCta861DisplayIdBlock(
          bytes,
          0,
          ({ byteOffset, ...detail }) => {
            warn(
              warnings,
              'parse_error',
              'Embedded CTA data block length exceeds the DisplayID container.',
              reader.blockIndex,
              dataBlockOffset + byteOffset,
              detail,
            );
          },
        );
        for (const child of parsedDataBlock.ctaBlocks) {
          if (
            child.tag.value ===
              displayId.Cta861DisplayIdChildBlockTagCodeEnum.tag_7 &&
            child.descriptors[0] ===
              EXTENDED_DATA_BLOCK_TYPE.HDR_STATIC_METADATA.value
          ) {
            // The CTA payload starts one byte after the embedded header.
            ctaDataBlocks.push(
              parseHDRStaticMetadataDataBlock(
                reader,
                dataBlockOffset + child.byteOffset + 1,
                child.length,
              ),
            );
          } else {
            ctaDataBlocks.push(child);
          }
        }
      } else if (displayId.isDisplayInterfaceBlock(tag)) {
        parsedDataBlock = displayId.parseDisplayInterfaceBlock(bytes);
      } else if (displayId.isDisplayInterfaceFeaturesBlock(tag)) {
        parsedDataBlock = displayId.parseDisplayInterfaceFeaturesBlock(bytes);
      } else if (displayId.isDisplayParamsBlock(tag)) {
        parsedDataBlock = displayId.parseDisplayParamsBlock(bytes);
        const luminanceFields = [
          'nativeMaxLuminanceFullCoverage',
          'nativeMaxLuminance10PercentRect',
          'nativeMinLuminance',
        ] as const;
        for (const field of luminanceFields) {
          const luminance = parsedDataBlock[field];
          if (luminance.cdM2 === null && !luminance.isNegativeZeroNoData) {
            warn(
              warnings,
              'parse_error',
              'Invalid DisplayID native luminance value.',
              reader.blockIndex,
              dataBlockOffset,
              { field, rawU16: luminance.rawU16 },
            );
          }
        }
      } else if (displayId.isDynamicVideoTimingsBlock(tag)) {
        parsedDataBlock = displayId.parseDynamicVideoTimingsBlock(bytes);
        for (const message of parsedDataBlock.warnings) {
          warn(
            warnings,
            'parse_error',
            message,
            reader.blockIndex,
            dataBlockOffset,
            { tag, revision, blockLength },
          );
        }
      } else if (displayId.isProductIdBlock(tag, version)) {
        parsedDataBlock = displayId.parseProductIdBlock(bytes);
      }
    } catch (error) {
      warn(
        warnings,
        'parse_error',
        'Failed to parse DisplayID data block.',
        reader.blockIndex,
        dataBlockOffset,
        {
          tag,
          revision,
          blockLength,
          error: error instanceof Error ? error.message : String(error),
        },
      );
    }

    dataBlocks.push(
      parsedDataBlock ?? {
        kind: 'unknown_displayid_block',
        tag,
        revision,
        bytes,
      },
    );
    dataBlockOffset = payloadEndOffset;
  }

  return {
    dataBlocks,
    timingDescriptors,
    ctaDataBlocks,
  };
}
