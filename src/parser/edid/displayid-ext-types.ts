/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import type { ValueOf } from 'type-fest';

import type * as DisplayId from '#src/parser/displayid/index';

/** DisplayID product types from the extension header (DisplayID 1.x). */
export interface DisplayIdProductTypeMap {
  readonly 0x00: 'no_product_type';
  readonly 0x02: 'display_panel_or_other_transducer';
  readonly 0x03: 'standalone_display_device';
  readonly 0x06: 'direct_drive_monitor';
  readonly 0x07: 'extension_section';
}

/** DisplayID product type value from the extension header (DisplayID 1.x). */
export type DisplayIdProductTypeCode = keyof DisplayIdProductTypeMap;

/** DisplayID product type label from the extension header (DisplayID 1.x). */
export type DisplayIdProductTypeLabel = ValueOf<DisplayIdProductTypeMap>;

// TODO(acdvorak): Refactor
/** DisplayID primary use-case from the extension header (DisplayID 2.0). */
export interface DisplayIdPrimaryUseCaseMap {
  readonly 0x00: 'same_as_base_section';
  readonly 0x01: 'test_structure_test_equipment_only';
  readonly 0x02: 'generic_display';
  readonly 0x05: 'desktop_gaming_display';
  readonly 0x06: 'presentation_display';
  readonly 0x07: 'head_mounted_virtual_reality_display';
}

/** DisplayID primary use-case value from the extension header (DisplayID 2.0). */
export type DisplayIdPrimaryUseCaseCode = keyof DisplayIdPrimaryUseCaseMap;

/** DisplayID primary use-case label from the extension header (DisplayID 2.0). */
export type DisplayIdPrimaryUseCaseLabel = ValueOf<DisplayIdPrimaryUseCaseMap>;

export interface DisplayIdExtensionData {
  /** Payload byte-count from the DisplayID extension header (byte 2). */
  payloadLength: number;

  /** DisplayID extension header byte 3. */
  headerByte3: number;

  /**
   * DisplayID 1.x Product Type code (same raw value as {@link headerByte3}).
   */
  displayProductTypeCode?: DisplayIdProductTypeCode;

  /** Human-readable DisplayID 1.x Product Type label, when recognized. */
  displayProductTypeLabel?: DisplayIdProductTypeLabel;

  /**
   * DisplayID 2.0 Primary Use Case code (same raw value as
   * {@link headerByte3}).
   */
  primaryUseCaseCode?: DisplayIdPrimaryUseCaseCode;

  /** Recognized DisplayID 2.x primary use case or base-section inheritance. */
  primaryUseCaseLabel?: DisplayIdPrimaryUseCaseLabel;

  /** DisplayID extension-count byte (header byte 4). */
  extensionCount: number;

  /** Parsed DisplayID Data Blocks. */
  dataBlocks: DisplayId.AnyDisplayIdBlock[];
}
