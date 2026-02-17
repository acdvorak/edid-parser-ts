/**
 * @fileoverview DisplayID 1.3 spec, section 4.12: Display Interface Data Block
 */

/** The DisplayID tag code for the Display Interface Data Block. */
export const DISPLAYID_DISPLAY_INTERFACE_DATA_TAG = 0x0f as const;

/** Fixed payload size for this block revision. */
const PAYLOAD_BYTE_LENGTH = 0x0a as const;

/** Fixed total byte length (3-byte header + 10-byte payload). */
const TOTAL_BLOCK_BYTE_LENGTH = 3 + PAYLOAD_BYTE_LENGTH;

/** Parsed Display Interface Data Block (DisplayID v1.3). */
export interface DisplayInterfaceDataBlock {
  blockType: 'display_interface';

  /** Block tag code (must be 0x0F). */
  tag: typeof DISPLAYID_DISPLAY_INTERFACE_DATA_TAG;

  /** Block revision (must be 0 for DisplayID v1.3 section 4.12). */
  revision: number;

  /** Physical interface type (upper nibble of byte 3). */
  interfaceTypeEnum: DisplayInterfaceTypeEnum;
  interfaceTypeKind: DisplayInterfaceTypeKind;

  /**
   * Number of links/channels (lower nibble of byte 3), unless interfaceType is Analog.
   * For Analog, this field is an analog interface sub-type code.
   */
  linkCountOrSubtype: number;

  /** Analog sub-type, present only when interfaceType is Analog. */
  analogSubtype?: AnalogInterfaceSubtypeEnum;

  /** Interface standard version (upper nibble of byte 4). */
  interfaceStandardVersion: number;
  /** Interface standard revision/release (lower nibble of byte 4). */
  interfaceStandardRevision: number;

  /** Supported color depths for RGB encoding (byte 5). */
  colorDepthRgb: SupportedColorDepthRgbOr444;
  /** Supported color depths for YCbCr 4:4:4 encoding (byte 6). */
  colorDepthYcbcr444: SupportedColorDepthRgbOr444;
  /** Supported color depths for YCbCr 4:2:2 encoding (byte 7). */
  colorDepthYcbcr422: SupportedColorDepth422;

  /** Supported content protection scheme (byte 8). */
  contentProtection: ContentProtectionSchemeEnum;

  /** Content protection standard version (upper nibble of byte 9). */
  contentProtectionStandardVersion: number;
  /** Content protection standard revision/release (lower nibble of byte 9). */
  contentProtectionStandardRevision: number;

  /** Spread spectrum type (bits[7:6] of byte 10). */
  spreadSpectrumType: SpreadSpectrumTypeEnum;

  /**
   * Spread spectrum percentage in percent (0.0 to 1.5), computed as (lowNibble / 10).
   * If spreadSpectrumType is None, this is expected to be 0.
   */
  spreadSpectrumPercent: number;

  /** Reserved bits from spread spectrum byte 10 (bits[5:4]). */
  spreadSpectrumReservedBits54: number;

  /** Interface type-dependent attributes derived from bytes 11 and 12. */
  interfaceAttributes: InterfaceTypeDependentAttributes;

  /** Raw bytes for this block (tag through last payload byte). */
  rawBytes: Uint8ClampedArray;
}

/** Display interface type codes (upper nibble of byte 3). */
export enum DisplayInterfaceTypeEnum {
  /** Analog interface (lower nibble is an analog sub-type, not link count). */
  analog = 0x0,
  /** LVDS (generic). */
  lvds_generic = 0x1,
  /** TMDS (generic). */
  tmds_generic = 0x2,
  /** RSDS (generic). */
  rsds_generic = 0x3,
  /** DVI-D. */
  dvi_d = 0x4,
  /** DVI-I, analog section. */
  dvi_i_analog = 0x5,
  /** DVI-I, digital section. */
  dvi_i_digital = 0x6,
  /** HDMI-A. */
  hdmi_a = 0x7,
  /** HDMI-B. */
  hdmi_b = 0x8,
  /** MDDI. */
  mddi = 0x9,
  /** DisplayPort. */
  displayport = 0xa,
  /** Proprietary Digital Interface. */
  proprietary_digital = 0xb,
  /** Reserved (0xC). */
  reserved_c = 0xc,
  /** Reserved (0xD). */
  reserved_d = 0xd,
  /** Reserved (0xD). */
  reserved_e = 0xe,
  /** Reserved (0xF). */
  reserved_f = 0xf,
}

export type DisplayInterfaceTypeKind = keyof typeof DisplayInterfaceTypeEnum;

/** Analog interface sub-type codes (lower nibble of byte 3 when interface type is Analog). */
export enum AnalogInterfaceSubtypeEnum {
  /** 15HD/VGA (VESA EDDC Standard). */
  vga_15hd = 0x0,
  /** VESA NAVI-V (15HD). */
  vesa_navi_v_15hd = 0x1,
  /** VESA NAVI-D. */
  vesa_navi_d = 0x2,
  /** Reserved (0x3). */
  reserved_3 = 0x3,
  /** Reserved (0x4). */
  reserved_4 = 0x4,
  /** Reserved (0x5). */
  reserved_5 = 0x5,
  /** Reserved (0x6). */
  reserved_6 = 0x6,
  /** Reserved (0x7). */
  reserved_7 = 0x7,
  /** Reserved (0x8). */
  reserved_8 = 0x8,
  /** Reserved (0x9). */
  reserved_9 = 0x9,
  /** Reserved (0xa). */
  reserved_a = 0xa,
  /** Reserved (0xb). */
  reserved_b = 0xb,
  /** Reserved (0xc). */
  reserved_c = 0xc,
  /** Reserved (0xd). */
  reserved_d = 0xd,
  /** Reserved (0xe). */
  reserved_e = 0xe,
  /** Reserved (0xf). */
  reserved_f = 0xf,
}

export type AnalogInterfaceSubtypeKind =
  keyof typeof AnalogInterfaceSubtypeEnum;

/** Content protection scheme (bits[2:0] of byte 8). */
export enum ContentProtectionSchemeEnum {
  /** No content protection support. */
  none = 0x0,
  /** HDCP. */
  hdcp = 0x1,
  /** DTCP. */
  dtcp = 0x2,
  /** DPCP. */
  dpcp = 0x3,
  /** Reserved. */
  reserved_4 = 0x4,
  /** Reserved. */
  reserved_5 = 0x5,
  /** Reserved. */
  reserved_6 = 0x6,
  /** Reserved. */
  reserved_7 = 0x7,
}

export type ContentProtectionSchemeKind =
  keyof typeof ContentProtectionSchemeEnum;

/** Spread spectrum type (bits[7:6] of byte 10). */
export enum SpreadSpectrumTypeEnum {
  /** No spread support. */
  none = 0b00,
  /** Down spread. */
  down = 0b01,
  /** Center spread. */
  center = 0b10,
  /** Reserved. */
  reserved = 0b11,
}

export type SpreadSpectrumTypeKind = keyof typeof SpreadSpectrumTypeEnum;

/** LVDS color mapping mode (bit 4 of LVDS attribute byte 11). */
export enum LvdsColorMappingEnum {
  /** Normal mode (MSBs mapped onto extra LVDS data pairs). */
  normal = 0,
  /** 6-bit compatible mode (LSBs mapped onto extra LVDS data pairs). */
  six_bit_compatible = 1,
}

export type LvdsColorMappingKind = keyof typeof LvdsColorMappingEnum;

/** Data Enable mode (bit 2 of timing settings bytes). */
export enum DataEnableModeEnum {
  /** DE Mode (panel controlled by DE signal). */
  de_mode = 0,
  /** Fixed Mode (panel controlled by VSync/HSync; DE level is fixed). */
  fixed_mode = 1,
}

export type DataEnableModeKind = keyof typeof DataEnableModeEnum;

/** DE polarity meaning depends on DE mode (bit 1 of timing settings bytes). */
export enum DataEnablePolarityBitMeaningEnum {
  /** Active High in DE mode; High signal level in Fixed mode. */
  high = 0,
  /** Active Low in DE mode; Low signal level in Fixed mode. */
  low = 1,
}

export type DataEnablePolarityBitMeaningKind =
  keyof typeof DataEnablePolarityBitMeaningEnum;

/** Shift clock data strobe edge (bit 0 of timing settings bytes). */
export enum ShiftClockDataStrobeEdgeEnum {
  /** Falling edge latches data. */
  falling = 0,
  /** Rising edge latches data. */
  rising = 1,
}

export type ShiftClockDataStrobeEdgeKind =
  keyof typeof ShiftClockDataStrobeEdgeEnum;

/** Supported per-primary color depths for RGB and YCbCr 4:4:4 encodings. */
export interface SupportedColorDepthRgbOr444 {
  /** True if 6 bits per primary is supported. */
  bpc6: boolean;
  /** True if 8 bits per primary is supported. */
  bpc8: boolean;
  /** True if 10 bits per primary is supported. */
  bpc10: boolean;
  /** True if 12 bits per primary is supported. */
  bpc12: boolean;
  /** True if 14 bits per primary is supported. */
  bpc14: boolean;
  /** True if 16 bits per primary is supported. */
  bpc16: boolean;
  /** Reserved bits from the byte (bits[7:6]). */
  reservedBits76: number;
}

/** Supported per-primary color depths for YCbCr 4:2:2 encoding. */
export interface SupportedColorDepth422 {
  /** True if 8 bits per primary is supported. */
  bpc8: boolean;
  /** True if 10 bits per primary is supported. */
  bpc10: boolean;
  /** True if 12 bits per primary is supported. */
  bpc12: boolean;
  /** True if 14 bits per primary is supported. */
  bpc14: boolean;
  /** True if 16 bits per primary is supported. */
  bpc16: boolean;
  /** Reserved bits from the byte (bits[7:5]). */
  reservedBits75: number;
}

/** Interface type-dependent attributes for LVDS (generic). */
export interface LvdsGenericAttributes {
  /** Discriminator for the parsed attribute variant. */
  kind: 'lvds_generic';
  /** Byte 11 raw value. */
  rawByte0b: number;
  /** Byte 12 raw value. */
  rawByte0c: number;

  /** LVDS data color mapping applied to extra LVDS data pairs. */
  colorMapping: LvdsColorMappingEnum;

  /** True if 2.8V is supported. */
  supports2v8: boolean;
  /** True if 12V is supported. */
  supports12v: boolean;
  /** True if 5V is supported. */
  supports5v: boolean;
  /** True if 3.3V is supported. */
  supports3v3: boolean;

  /** Data Enable mode. */
  deMode: DataEnableModeEnum;
  /** DE polarity bit (meaning depends on deMode). */
  dePolarity: DataEnablePolarityBitMeaningEnum;
  /** Data strobe clock edge. */
  shiftClockDataStrobe: ShiftClockDataStrobeEdgeEnum;

  /** Reserved bits from LVDS byte 11 (bits[7:5]). */
  reservedBits0b75: number;
  /** Reserved bits from LVDS byte 12 (bits[7:3]). */
  reservedBits0c73: number;
}

/** Interface type-dependent attributes for Proprietary Digital Interface. */
export interface ProprietaryDigitalAttributes {
  /** Discriminator for the parsed attribute variant. */
  kind: 'proprietary_digital';
  /** Byte 11 raw value. */
  rawByte0b: number;
  /** Byte 12 raw value. */
  rawByte0c: number;

  /** Data Enable mode. */
  deMode: DataEnableModeEnum;
  /** DE polarity bit (meaning depends on deMode). */
  dePolarity: DataEnablePolarityBitMeaningEnum;
  /** Data strobe clock edge. */
  shiftClockDataStrobe: ShiftClockDataStrobeEdgeEnum;

  /** Reserved bits from Proprietary byte 11 (bits[7:3]). */
  reservedBits0b73: number;
}

/** Interface type-dependent attributes when bytes 11 and 12 are reserved. */
export interface ReservedInterfaceAttributes {
  /** Discriminator for the parsed attribute variant. */
  kind: 'reserved';
  /** Byte 11 raw value. */
  rawByte0b: number;
  /** Byte 12 raw value. */
  rawByte0c: number;
}

/** Union of all possible interface type-dependent attribute variants. */
export type InterfaceTypeDependentAttributes =
  | LvdsGenericAttributes
  | ProprietaryDigitalAttributes
  | ReservedInterfaceAttributes;

function parseColorDepthRgbOr444(byte: number): SupportedColorDepthRgbOr444 {
  return {
    reservedBits76: (byte >>> 6) & 0x03,
    bpc16: ((byte >>> 5) & 0x01) === 1,
    bpc14: ((byte >>> 4) & 0x01) === 1,
    bpc12: ((byte >>> 3) & 0x01) === 1,
    bpc10: ((byte >>> 2) & 0x01) === 1,
    bpc8: ((byte >>> 1) & 0x01) === 1,
    bpc6: (byte & 0x01) === 1,
  };
}

function parseColorDepth422(byte: number): SupportedColorDepth422 {
  return {
    reservedBits75: (byte >>> 5) & 0x07,
    bpc16: ((byte >>> 4) & 0x01) === 1,
    bpc14: ((byte >>> 3) & 0x01) === 1,
    bpc12: ((byte >>> 2) & 0x01) === 1,
    bpc10: ((byte >>> 1) & 0x01) === 1,
    bpc8: (byte & 0x01) === 1,
  };
}

function parseTimingSignalSettings(byte: number): {
  deMode: DataEnableModeEnum;
  dePolarity: DataEnablePolarityBitMeaningEnum;
  shiftClockDataStrobe: ShiftClockDataStrobeEdgeEnum;
} {
  const deMode = ((byte >>> 2) & 0x01) as DataEnableModeEnum;
  const dePolarity = ((byte >>> 1) & 0x01) as DataEnablePolarityBitMeaningEnum;
  const shiftClockDataStrobe = (byte & 0x01) as ShiftClockDataStrobeEdgeEnum;
  return { deMode, dePolarity, shiftClockDataStrobe };
}

function parseInterfaceAttributes(
  interfaceType: DisplayInterfaceTypeEnum,
  byte0b: number,
  byte0c: number,
): InterfaceTypeDependentAttributes {
  if (interfaceType === DisplayInterfaceTypeEnum.lvds_generic) {
    const reservedBits0b75 = (byte0b >>> 5) & 0x07;
    const colorMapping = ((byte0b >>> 4) & 0x01) as LvdsColorMappingEnum;

    const supports2v8 = ((byte0b >>> 3) & 0x01) === 1;
    const supports12v = ((byte0b >>> 2) & 0x01) === 1;
    const supports5v = ((byte0b >>> 1) & 0x01) === 1;
    const supports3v3 = (byte0b & 0x01) === 1;

    const reservedBits0c73 = (byte0c >>> 3) & 0x1f;
    const timing = parseTimingSignalSettings(byte0c);

    return {
      kind: 'lvds_generic',
      rawByte0b: byte0b,
      rawByte0c: byte0c,
      colorMapping,
      supports2v8,
      supports12v,
      supports5v,
      supports3v3,
      deMode: timing.deMode,
      dePolarity: timing.dePolarity,
      shiftClockDataStrobe: timing.shiftClockDataStrobe,
      reservedBits0b75,
      reservedBits0c73,
    };
  }

  if (interfaceType === DisplayInterfaceTypeEnum.proprietary_digital) {
    const reservedBits0b73 = (byte0b >>> 3) & 0x1f;
    const timing = parseTimingSignalSettings(byte0b);

    return {
      kind: 'proprietary_digital',
      rawByte0b: byte0b,
      rawByte0c: byte0c,
      deMode: timing.deMode,
      dePolarity: timing.dePolarity,
      shiftClockDataStrobe: timing.shiftClockDataStrobe,
      reservedBits0b73,
    };
  }

  return { kind: 'reserved', rawByte0b: byte0b, rawByte0c: byte0c };
}

/**
 * Parse a Display Interface Data Block (Tag 0x0F) from a byte array at a given offset.
 *
 * Throws if the header tag, revision, or payload size do not match the fixed-format v1.3 definition.
 */
export function parseDisplayInterfaceDataBlock(
  bytes: Uint8ClampedArray,
  offset = 0,
): DisplayInterfaceDataBlock {
  if (offset < 0 || offset > bytes.length) {
    throw new RangeError(`offset out of range: ${offset}`);
  }
  if (bytes.length - offset < TOTAL_BLOCK_BYTE_LENGTH) {
    throw new RangeError(
      `insufficient bytes: need ${TOTAL_BLOCK_BYTE_LENGTH}, have ${bytes.length - offset}`,
    );
  }

  const tag = bytes[offset + 0];
  if (tag !== DISPLAYID_DISPLAY_INTERFACE_DATA_TAG) {
    throw new Error(`unexpected tag: 0x${tag?.toString(16)} (expected 0x0f)`);
  }

  const b1 = bytes[offset + 1]!;
  const revision = b1 & 0x07;
  if (revision !== 0) {
    throw new Error(
      `unsupported Display Interface block revision: ${revision} (expected 0)`,
    );
  }

  const payloadLength = bytes[offset + 2]!;
  if (payloadLength !== PAYLOAD_BYTE_LENGTH) {
    throw new Error(`unexpected payload size: ${payloadLength} (expected 10)`);
  }

  const b3 = bytes[offset + 3]!;
  const interfaceTypeNibble = (b3 >>> 4) & 0x0f;
  const lowNibble = b3 & 0x0f;

  const interfaceType = interfaceTypeNibble as DisplayInterfaceTypeEnum;

  const b4 = bytes[offset + 4]!;
  const interfaceStandardVersion = (b4 >>> 4) & 0x0f;
  const interfaceStandardRevision = b4 & 0x0f;

  const b5 = bytes[offset + 5]!;
  const b6 = bytes[offset + 6]!;
  const b7 = bytes[offset + 7]!;

  const b8 = bytes[offset + 8]!;
  const contentProtection = (b8 & 0x07) as ContentProtectionSchemeEnum;

  const b9 = bytes[offset + 9]!;
  const contentProtectionStandardVersion = (b9 >>> 4) & 0x0f;
  const contentProtectionStandardRevision = b9 & 0x0f;

  const b0a = bytes[offset + 10]!;
  const spreadSpectrumType = ((b0a >>> 6) & 0x03) as SpreadSpectrumTypeEnum;
  const spreadSpectrumReservedBits54 = (b0a >>> 4) & 0x03;
  const spreadNibble = b0a & 0x0f;
  const spreadSpectrumPercent = spreadNibble / 10;

  const b0b = bytes[offset + 11]!;
  const b0c = bytes[offset + 12]!;

  const interfaceAttributes = parseInterfaceAttributes(interfaceType, b0b, b0c);

  const rawBytes = bytes.slice(offset, offset + TOTAL_BLOCK_BYTE_LENGTH);

  const out: DisplayInterfaceDataBlock = {
    blockType: 'display_interface',
    tag,
    revision,

    interfaceTypeEnum: interfaceType,
    interfaceTypeKind: DisplayInterfaceTypeEnum[
      interfaceType
    ] as DisplayInterfaceTypeKind,

    linkCountOrSubtype: lowNibble,
    ...(interfaceType === DisplayInterfaceTypeEnum.analog
      ? { analogSubtype: lowNibble as AnalogInterfaceSubtypeEnum }
      : null),

    interfaceStandardVersion,
    interfaceStandardRevision,

    colorDepthRgb: parseColorDepthRgbOr444(b5),
    colorDepthYcbcr444: parseColorDepthRgbOr444(b6),
    colorDepthYcbcr422: parseColorDepth422(b7),

    contentProtection,
    contentProtectionStandardVersion,
    contentProtectionStandardRevision,

    spreadSpectrumType,
    spreadSpectrumPercent,
    spreadSpectrumReservedBits54,

    interfaceAttributes,
    rawBytes,
  };

  return out;
}
