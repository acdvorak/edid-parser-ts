/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import { warn } from 'console';

import type * as DisplayId from '#src/parser/displayid/index';
import * as displayId from '#src/parser/displayid/index';

import type { AnyCta861DataBlock } from './cta-861-ext-types';
import type {
  DisplayIdPrimaryUseCaseMap,
  DisplayIdProductTypeMap,
} from './displayid-ext-types';
import type { ParsedEdidWarning } from './edid-common-types';
import type { BlockReader } from './edid-parser-utils-internal';

export const DISPLAYID_PRODUCT_TYPE_LABELS: DisplayIdProductTypeMap = {
  0x00: 'no_product_type',
  0x02: 'display_panel_or_other_transducer',
  0x03: 'standalone_display_device',
  0x06: 'direct_drive_monitor',
  0x07: 'extension_section',
};

// TODO(acdvorak): Refactor
export const DISPLAYID_PRIMARY_USE_CASE_LABELS: DisplayIdPrimaryUseCaseMap = {
  0x00: 'generic_display',
  0x01: 'test_structure_test_equipment_only',
  0x02: 'generic_display',
  0x05: 'desktop_gaming_display',
  0x06: 'presentation_display',
  0x07: 'head_mounted_virtual_reality_display',
};

export function parseDisplayIdDataBlocks(
  reader: BlockReader,
  payloadLength: number,
  warnings: ParsedEdidWarning[],
): {
  dataBlocks: DisplayId.AnyDisplayIdBlock[];
  timingDescriptors: DisplayId.AnyDisplayIdTimingDescriptor[];
  ctaDataBlocks: AnyCta861DataBlock[];
} {
  const dataBlocks: DisplayId.AnyDisplayIdBlock[] = [];
  const timingDescriptors: DisplayId.AnyDisplayIdTimingDescriptor[] = [];
  const ctaDataBlocks: AnyCta861DataBlock[] = [];

  const payloadEnd = Math.min(127, 5 + payloadLength);
  let dataBlockOffset = 5;

  while (dataBlockOffset + 2 < payloadEnd) {
    const tag = reader.u8OrZero(dataBlockOffset) as
      | DisplayId.DisplayIdBlockTag
      | 0;
    const revision = reader.u8OrZero(dataBlockOffset + 1);
    const blockLength = reader.u8OrZero(dataBlockOffset + 2);

    if (tag === 0x00 || blockLength === 0) {
      break;
    }

    const payloadOffset = dataBlockOffset + 3;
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

    let parsedDataBlock: DisplayId.AnyDisplayIdBlock;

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
      parsedDataBlock = displayId.parseCta861DisplayIdBlock(bytes);
      ctaDataBlocks.push(...parsedDataBlock.ctaBlocks);
    } else if (displayId.isDisplayInterfaceBlock(tag)) {
      parsedDataBlock = displayId.parseDisplayInterfaceBlock(bytes);
    } else if (displayId.isDisplayInterfaceFeaturesBlock(tag)) {
      parsedDataBlock = displayId.parseDisplayInterfaceFeaturesBlock(bytes);
    } else if (displayId.isDisplayParamsBlock(tag)) {
      parsedDataBlock = displayId.parseDisplayParamsBlock(bytes);
    } else if (displayId.isDynamicVideoTimingsBlock(tag)) {
      parsedDataBlock = displayId.parseDynamicVideoTimingsBlock(bytes);
    } else if (displayId.isProductIdBlock(tag)) {
      parsedDataBlock = displayId.parseProductIdBlock(bytes);
    } else {
      parsedDataBlock = {
        kind: 'unknown_displayid_block',
        tag,
        revision,
        bytes,
      } satisfies DisplayId.UnknownDisplayIdBlock;
    }

    dataBlocks.push(parsedDataBlock);
    dataBlockOffset = payloadEndOffset;
  }

  return {
    dataBlocks,
    timingDescriptors,
    ctaDataBlocks,
  };
}
