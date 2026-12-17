/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import type {
  AnyCta861DataBlock,
  Cta861AudioBlock,
  Cta861ExtendedTagBlock,
  Cta861ShortAudioDescriptor,
  Cta861ShortVideoDescriptor,
  Cta861SpeakerBlock,
  Cta861UnknownExtendedBlockTypeValue,
  Cta861VendorBlock,
  Cta861VideoBlock,
  Cta861VideoFormatPreference,
  EotfLabel,
  StaticMetaDescLabel,
} from './cta-861-ext-types';
import type { ParsedEdidWarning } from './edid-common-types';
import type { BaseExtensionBlock } from './edid-parsed-types';
import {
  type BlockReader,
  DATA_BLOCK_TYPE,
  EDID_BLOCK_LENGTH,
  EXTENDED_DATA_BLOCK_TYPE,
  IEEE_OUI_TYPE,
  isExtendedTagBlock,
  warn,
} from './edid-parser-utils-internal';

const OVERSCAN_BEHAVIOR = [
  'No data',
  'Always overscanned',
  'Always underscanned',
  'Supports both overscan and underscan',
] as const;

const AUDIO_FORMAT_ARRAY = [1, 8, 13, 14, 15] as const;

const EOTF_LABELS = [
  'Traditional gamma - SDR luminance range',
  'Traditional gamma - HDR luminance range',
  'SMPTE ST2084 (PQ)',
  'Hybrid Log-Gamma (HLG)',
] as const satisfies EotfLabel[];

const STATIC_METADATA_DESCRIPTORS = [
  'Static Metadata Type 1',
] as const satisfies StaticMetaDescLabel[];

export interface CtaParseContext {
  videoDescriptors: Cta861ShortVideoDescriptor[];
  capabilityMaps: Map<Cta861ExtendedTagBlock, Uint8Array>;
}

function parseAudioDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
): Cta861AudioBlock {
  const audioBlock: Cta861AudioBlock = {
    tag: DATA_BLOCK_TYPE.AUDIO,
    dataLength: blockLength,
    shortAudioDescriptors: [],
  };

  const SHORT_AUDIO_DESC_LENGTH = 3;
  const numberShortAudioDescriptors = Math.floor(
    blockLength / SHORT_AUDIO_DESC_LENGTH,
  );
  let shortAudDescIndex = 0;
  let index = startAddress;

  const SHORT_AUDIO_DESC_MASK = 0x0f;
  const SHORT_AUDIO_DESC_OFF = 3;
  const MAX_CHANNELS_MASK = 0x07;
  const SAMPLE_RATE_MASK = 0x7f;
  const BIT_DEPTH_MASK = 0x07;
  const LPCM_3D_EXTENDED_CODEC_ID = 13;

  while (shortAudDescIndex < numberShortAudioDescriptors) {
    const shortAudDesc: Cta861ShortAudioDescriptor = {};
    const byte0 = reader.u8OrZero(index);
    const byte1 = reader.u8OrZero(index + 1);
    const byte2 = reader.u8OrZero(index + 2);

    shortAudDesc.standardCodecId =
      (byte0 >> SHORT_AUDIO_DESC_OFF) & SHORT_AUDIO_DESC_MASK;
    shortAudDesc.maxChannelCount = (byte0 & MAX_CHANNELS_MASK) + 1;
    shortAudDesc.sampleRatesBitmask = byte1 & SAMPLE_RATE_MASK;

    const audioFormat0 = AUDIO_FORMAT_ARRAY[0];
    const audioFormat1 = AUDIO_FORMAT_ARRAY[1];
    const audioFormat2 = AUDIO_FORMAT_ARRAY[2];
    const audioFormat3 = AUDIO_FORMAT_ARRAY[3];
    const audioFormat4 = AUDIO_FORMAT_ARRAY[4];
    const format = shortAudDesc.standardCodecId ?? 0;

    if (format <= audioFormat0) {
      shortAudDesc.bitDepthBitmask = byte2 & BIT_DEPTH_MASK;
    } else if (format <= audioFormat1) {
      const MAX_BIT_RATE_MASK = 0xff;
      shortAudDesc.bitRateKbps = (byte2 & MAX_BIT_RATE_MASK) * 8;
    } else if (format <= audioFormat2) {
      const AUDIO_FORMAT_CODE_MASK = 0xff;
      shortAudDesc.audioFormatCode = byte2 & AUDIO_FORMAT_CODE_MASK;
    } else if (format <= audioFormat3) {
      const PROFILE_MASK = 0x07;
      shortAudDesc.codecProfileOrLevel = byte2 & PROFILE_MASK;
    } else if (format <= audioFormat4) {
      const FORMAT_CODE_EXT_OFF = 3;
      const FORMAT_CODE_EXT_MASK = 0x1f;
      shortAudDesc.extendedCodecId =
        (byte2 >> FORMAT_CODE_EXT_OFF) & FORMAT_CODE_EXT_MASK;
      if (shortAudDesc.extendedCodecId === LPCM_3D_EXTENDED_CODEC_ID) {
        // L-PCM 3D stores the two high channel-count bits in SAD bytes 0 and 1.
        const highChannelBits = ((byte0 & 0x80) >> 4) | ((byte1 & 0x80) >> 3);
        shortAudDesc.maxChannelCount =
          (highChannelBits | (byte0 & MAX_CHANNELS_MASK)) + 1;
        shortAudDesc.bitDepthBitmask = byte2 & BIT_DEPTH_MASK;
      }
    }

    audioBlock.shortAudioDescriptors[shortAudDescIndex] = shortAudDesc;
    index += SHORT_AUDIO_DESC_LENGTH;
    shortAudDescIndex++;
  }

  return audioBlock;
}

function decodeShortVideoDescriptor(byte: number): Cta861ShortVideoDescriptor {
  // 1..64 and 129..192 share VICs 1..64, with bit 7 set in the
  // native range. The other valid ranges encode the VIC directly.
  const hasNativeBit = byte >= 129 && byte <= 192;
  return {
    vic: hasNativeBit ? byte & 0x7f : byte,
    isNativeResolution: hasNativeBit,
  };
}

function parseVideoDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
): Cta861VideoBlock {
  const videoBlock: Cta861VideoBlock = {
    tag: DATA_BLOCK_TYPE.VIDEO,
    dataLength: blockLength,
    shortVideoDescriptors: [],
  };

  let index = 0;

  while (index < blockLength) {
    const dataByte = reader.u8(startAddress + index);
    if (dataByte === undefined) {
      break;
    }
    videoBlock.shortVideoDescriptors[index] =
      decodeShortVideoDescriptor(dataByte);
    index++;
  }

  return videoBlock;
}

function parseVendorDataBlockHDMI14(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  vendorBlock: Cta861VendorBlock,
): Cta861VendorBlock {
  const vsdbAddress = startAddress - 1;

  const PHYSICAL_ADDRESS_1 = 4;
  const PHYSICAL_ADDRESS_2 = 5;
  vendorBlock.physicalAddress =
    (reader.u8OrZero(vsdbAddress + PHYSICAL_ADDRESS_1) << 8) |
    reader.u8OrZero(vsdbAddress + PHYSICAL_ADDRESS_2);

  const AI_DC_DUAL_ADDRESS = 6;
  if (blockLength >= AI_DC_DUAL_ADDRESS) {
    const SUPPORT_AI_MASK = 0x80;
    vendorBlock.supportsAI =
      reader.u8OrZero(vsdbAddress + AI_DC_DUAL_ADDRESS) & SUPPORT_AI_MASK
        ? true
        : false;

    const DEEP_COLOR_48_MASK = 0x40;
    vendorBlock.supportsDeepColor48 =
      reader.u8OrZero(vsdbAddress + AI_DC_DUAL_ADDRESS) & DEEP_COLOR_48_MASK
        ? true
        : false;
    const DEEP_COLOR_36_MASK = 0x20;
    vendorBlock.supportsDeepColor36 =
      reader.u8OrZero(vsdbAddress + AI_DC_DUAL_ADDRESS) & DEEP_COLOR_36_MASK
        ? true
        : false;
    const DEEP_COLOR_30_MASK = 0x10;
    vendorBlock.supportsDeepColor30 =
      reader.u8OrZero(vsdbAddress + AI_DC_DUAL_ADDRESS) & DEEP_COLOR_30_MASK
        ? true
        : false;
    const DEEP_COLOR_Y444_MASK = 0x08;
    vendorBlock.supportsDeepColorY444 =
      reader.u8OrZero(vsdbAddress + AI_DC_DUAL_ADDRESS) & DEEP_COLOR_Y444_MASK
        ? true
        : false;
    const DUAL_DVI_MASK = 0x01;
    vendorBlock.supportsDualLinkDvi =
      reader.u8OrZero(vsdbAddress + AI_DC_DUAL_ADDRESS) & DUAL_DVI_MASK
        ? true
        : false;
  }

  const MAX_TMDS_CLOCK_ADDRESS = 7;
  if (blockLength >= MAX_TMDS_CLOCK_ADDRESS) {
    vendorBlock.hdmi14MaxTmdsRateMhz =
      reader.u8OrZero(vsdbAddress + MAX_TMDS_CLOCK_ADDRESS) * 5;
  }

  const LATENCY_PRESENT_ADDRESS = 8;
  if (blockLength >= LATENCY_PRESENT_ADDRESS) {
    const latencyFlags = reader.u8OrZero(vsdbAddress + LATENCY_PRESENT_ADDRESS);
    const LATENCY_FIELDS_PRESENT_MASK = 0x80;
    vendorBlock.areProgressiveLatencyFieldsPresent =
      latencyFlags & LATENCY_FIELDS_PRESENT_MASK ? true : false;

    const I_LATENCY_FIELDS_PRESENT_MASK = 0x40;
    vendorBlock.areInterlacedLatencyFieldsPresent =
      vendorBlock.areProgressiveLatencyFieldsPresent &&
      latencyFlags & I_LATENCY_FIELDS_PRESENT_MASK
        ? true
        : false;

    const HDMI_VIDEO_PRESENT_MASK = 0x20;
    const CONTENT_TYPE_GAME_MASK = 0x08;
    if (
      latencyFlags & HDMI_VIDEO_PRESENT_MASK &&
      latencyFlags & CONTENT_TYPE_GAME_MASK
    ) {
      vendorBlock.supportsGameContentType = true;
    }
  }

  const AUDIO_LATENCY_ADDRESS = 10;
  if (
    vendorBlock.areProgressiveLatencyFieldsPresent &&
    blockLength >= AUDIO_LATENCY_ADDRESS
  ) {
    const VIDEO_LATENCY_ADDRESS = 9;
    vendorBlock.progressiveVideoLatencyMs =
      (reader.u8OrZero(vsdbAddress + VIDEO_LATENCY_ADDRESS) - 1) * 2;
    vendorBlock.progressiveAudioLatencyMs =
      (reader.u8OrZero(vsdbAddress + AUDIO_LATENCY_ADDRESS) - 1) * 2;
  }

  const I_VIDEO_LATENCY_ADDRESS = 11;
  const I_AUDIO_LATENCY_ADDRESS = 12;
  if (
    vendorBlock.areInterlacedLatencyFieldsPresent &&
    blockLength >= I_AUDIO_LATENCY_ADDRESS
  ) {
    vendorBlock.interlacedVideoLatencyMs =
      (reader.u8OrZero(vsdbAddress + I_VIDEO_LATENCY_ADDRESS) - 1) * 2;
    vendorBlock.interlacedAudioLatencyMs =
      (reader.u8OrZero(vsdbAddress + I_AUDIO_LATENCY_ADDRESS) - 1) * 2;
  }

  return vendorBlock;
}

function parseVendorDataBlockHDMI20(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  vendorBlock: Cta861VendorBlock,
): Cta861VendorBlock {
  const vsdbAddress = startAddress - 1;

  let FIELD_ADDRESS: number;
  let FIELD_MASK: number;

  FIELD_ADDRESS = 4;
  vendorBlock.hdmi20PayloadVersion = reader.u8OrZero(
    vsdbAddress + FIELD_ADDRESS,
  );

  FIELD_ADDRESS = 5;
  vendorBlock.hdmi20MaxTmdsRateMhz =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) * 5;

  FIELD_ADDRESS = 6;
  FIELD_MASK = 0x80;
  vendorBlock.supportsSCDC =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 6;
  FIELD_MASK = 0x40;
  vendorBlock.supportsSCDCRR =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 6;
  FIELD_MASK = 0x08;
  vendorBlock.supportsLTE340scramble =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 6;
  FIELD_MASK = 0x04;
  vendorBlock.supports3DIV =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 6;
  FIELD_MASK = 0x02;
  vendorBlock.supports3DDV =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 6;
  FIELD_MASK = 0x01;
  vendorBlock.supports3DOSD =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 7;
  FIELD_MASK = 0x04;
  vendorBlock.supportsDeepColorY420_48 =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 7;
  FIELD_MASK = 0x02;
  vendorBlock.supportsDeepColorY420_36 =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 7;
  FIELD_MASK = 0x01;
  vendorBlock.supportsDeepColorY420_30 =
    reader.u8OrZero(vsdbAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  return vendorBlock;
}

function parseVendorDataBlockHDMIForum(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  vendorBlock: Cta861VendorBlock,
): Cta861VendorBlock {
  vendorBlock.hdmiForumFeatures = {};

  if (blockLength < 8) {
    vendorBlock.error = 'HDMI Forum VSDB too short';
    return vendorBlock;
  }

  const data: number[] = [];
  for (let i = 0; i < blockLength; i++) {
    const value = reader.u8(startAddress + i);
    data[i] = value ?? Number.NaN;
  }

  const dataByte = (index: number): number => data[index] ?? 0;

  vendorBlock.hfPayloadVersion = dataByte(3);
  vendorBlock.maxTMDSCharacterRateMhz = dataByte(4) * 5;

  if (dataByte(5) & 0x80) {
    vendorBlock.hdmiForumFeatures.isScdcPresent = true;
  }
  if (dataByte(5) & 0x40) {
    vendorBlock.hdmiForumFeatures.isScdcReadRequestCapable = true;
  }
  vendorBlock.supportsSCDC =
    vendorBlock.hdmiForumFeatures.isScdcPresent === true;
  vendorBlock.supportsSCDCRR =
    vendorBlock.hdmiForumFeatures.isScdcReadRequestCapable === true;
  if (dataByte(5) & 0x20) {
    vendorBlock.hdmiForumFeatures.supportsCableStatus = true;
  }
  if (dataByte(5) & 0x10) {
    vendorBlock.hdmiForumFeatures.supportsColorContentBitsPerComponent = true;
  }
  if (dataByte(5) & 0x08) {
    vendorBlock.hdmiForumFeatures.supportsScrambling340Mcsc = true;
  }
  if (dataByte(5) & 0x04) {
    vendorBlock.hdmiForumFeatures.supports3DIndependentView = true;
  }
  if (dataByte(5) & 0x02) {
    vendorBlock.hdmiForumFeatures.supports3DDualView = true;
  }
  if (dataByte(5) & 0x01) {
    vendorBlock.hdmiForumFeatures.supports3DOSDDisparity = true;
  }

  const maxFrlRate = (dataByte(6) & 0xf0) >> 4;
  const frlRates = [
    'Not Supported',
    '3 lanes @ 3 Gbps',
    '3 lanes @ 6 Gbps',
    '4 lanes @ 6 Gbps',
    '4 lanes @ 8 Gbps',
    '4 lanes @ 10 Gbps',
    '4 lanes @ 12 Gbps',
  ];
  vendorBlock.maxFixedRateLink =
    maxFrlRate < frlRates.length ? frlRates[maxFrlRate] : 'Unknown';

  if (dataByte(7) & 0x80) {
    vendorBlock.hdmiForumFeatures.supportsFAPAEndExtended = true;
  }
  if (dataByte(7) & 0x40) {
    vendorBlock.hdmiForumFeatures.supportsQMS = true;
  }
  if (dataByte(7) & 0x20) {
    vendorBlock.hdmiForumFeatures.supportsMDelta = true;
  }
  if (dataByte(7) & 0x10) {
    vendorBlock.hdmiForumFeatures.supportsCinemaVRR = true;
  }
  if (dataByte(7) & 0x08) {
    vendorBlock.hdmiForumFeatures.supportsNegativeMVRR = true;
  }
  if (dataByte(7) & 0x04) {
    vendorBlock.hdmiForumFeatures.supportsFastVActive = true;
  }
  if (dataByte(7) & 0x02) {
    vendorBlock.hdmiForumFeatures.supportsALLM = true;
  }
  if (dataByte(7) & 0x01) {
    vendorBlock.hdmiForumFeatures.supportsFAPAInBlanking = true;
  }

  if (blockLength > 8) {
    const vrrMin = dataByte(8) & 0x3f;
    const vrrMax = ((dataByte(8) & 0xc0) << 2) | dataByte(9);

    if (vrrMin > 0) {
      vendorBlock.vrrMinHz = vrrMin;
    }
    if (vrrMax > 0) {
      vendorBlock.vrrMaxHz = vrrMax;
    }
  }

  if (blockLength > 10) {
    if (dataByte(10) & 0x80) {
      vendorBlock.hdmiForumFeatures.supportsVESADSC12a = true;
    }
    if (dataByte(10) & 0x40) {
      vendorBlock.hdmiForumFeatures.supportsCompressedVideo420 = true;
    }
    if (dataByte(10) & 0x20) {
      vendorBlock.hdmiForumFeatures.supportsQMSTFRmax = true;
    }
    if (dataByte(10) & 0x10) {
      vendorBlock.hdmiForumFeatures.supportsQMSTFRmin = true;
    }
    if (dataByte(10) & 0x08) {
      vendorBlock.hdmiForumFeatures.supportsCompressedVideoAnyBpp = true;
    }
    if (dataByte(10) & 0x04) {
      vendorBlock.hdmiForumFeatures.supports16bpcCompressedVideo = true;
    }
    if (dataByte(10) & 0x02) {
      vendorBlock.hdmiForumFeatures.supports12bpcCompressedVideo = true;
    }
    if (dataByte(10) & 0x01) {
      vendorBlock.hdmiForumFeatures.supports10bpcCompressedVideo = true;
    }
  }

  return vendorBlock;
}

function parseVendorDataBlockAMD(
  reader: BlockReader,
  startAddress: number,
  availableLength: number,
  vendorBlock: Cta861VendorBlock,
): Cta861VendorBlock {
  // The AMD payload starts after the three-byte OUI.
  const payload = reader.slice(
    startAddress + 3,
    startAddress + availableLength,
  );
  const version = payload[0];
  const flags1x = payload[4];
  if (version === undefined || flags1x === undefined) {
    vendorBlock.error = 'AMD VSDB too short';
    return vendorBlock;
  }

  const minRefreshRateHz = payload[2];
  const extendedMaxLow = payload[0x0a];
  const extendedMaxHigh = payload[0x0b];
  const maxRefreshRateHz =
    version >= 3 &&
    extendedMaxLow !== undefined &&
    extendedMaxHigh !== undefined
      ? ((extendedMaxHigh & 0x03) << 8) | extendedMaxLow
      : payload[3];
  const maximumLuminanceCode = payload[6];
  const minimumLuminanceCode = payload[7];

  vendorBlock.amdVersionMajor = version;
  vendorBlock.amdVersionString = String(version);
  vendorBlock.amdFeatureCaps = payload[1];

  vendorBlock.amdMinRefreshRateHz = minRefreshRateHz;
  vendorBlock.amdMaxRefreshRateHz = maxRefreshRateHz;
  if (minRefreshRateHz) {
    vendorBlock.vrrMinHz = minRefreshRateHz;
  }
  if (maxRefreshRateHz) {
    vendorBlock.vrrMaxHz = maxRefreshRateHz;
  }

  vendorBlock.amdFlags1x = flags1x;
  vendorBlock.amdFlags2x = payload[5];

  vendorBlock.amdMaximumLuminanceCode = maximumLuminanceCode;
  vendorBlock.amdMaximumLuminanceCdPerM2 =
    decodeCtaLuminanceCodeToCdPerM2(maximumLuminanceCode);

  vendorBlock.amdMinimumLuminanceCode = minimumLuminanceCode;
  vendorBlock.amdMinimumLuminanceCdPerM2 = decodeCtaMinLuminanceCodeToCdPerM2(
    minimumLuminanceCode,
    vendorBlock.amdMaximumLuminanceCdPerM2,
  );

  return vendorBlock;
}

function parseVendorDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  collectionEnd: number,
): Cta861VendorBlock {
  const vendorBlock: Cta861VendorBlock = {
    tag: DATA_BLOCK_TYPE.VENDOR_SPECIFIC,
    dataLength: blockLength,
  };

  const availableLength = Math.min(blockLength, collectionEnd - startAddress);
  const ouiHigh =
    availableLength >= 3 ? reader.u8(startAddress + 2) : undefined;
  if (ouiHigh === undefined) {
    vendorBlock.error = 'Vendor-specific data block too short';
    return vendorBlock;
  }
  vendorBlock.ieeeOui =
    (ouiHigh << 16) |
    (reader.u8OrZero(startAddress + 1) << 8) |
    reader.u8OrZero(startAddress);

  if (vendorBlock.ieeeOui === IEEE_OUI_TYPE.DOLBY_VISION.value) {
    vendorBlock.supportsDolbyVision = true;
    return vendorBlock;
  }

  if (vendorBlock.ieeeOui === IEEE_OUI_TYPE.HDMI14.value) {
    return parseVendorDataBlockHDMI14(
      reader,
      startAddress,
      blockLength,
      vendorBlock,
    );
  }

  if (vendorBlock.ieeeOui === IEEE_OUI_TYPE.HDMI_FORUM.value) {
    if (blockLength >= 8) {
      return parseVendorDataBlockHDMIForum(
        reader,
        startAddress,
        blockLength,
        vendorBlock,
      );
    }
    return parseVendorDataBlockHDMI20(
      reader,
      startAddress,
      blockLength,
      vendorBlock,
    );
  }

  if (vendorBlock.ieeeOui === IEEE_OUI_TYPE.AMD.value) {
    return parseVendorDataBlockAMD(
      reader,
      startAddress,
      availableLength,
      vendorBlock,
    );
  }

  return vendorBlock;
}

function parseVendorSpecificVideoDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  extendedTagBlock: Cta861ExtendedTagBlock,
): Cta861ExtendedTagBlock {
  extendedTagBlock.extendedTag = EXTENDED_DATA_BLOCK_TYPE.VENDOR_SPECIFIC_VIDEO;

  if (blockLength < 4) {
    extendedTagBlock.error = 'Vendor-Specific Video Data Block too short';
    return extendedTagBlock;
  }

  const IEEE_REG_IDENTIFIER_1 = 1;
  const IEEE_REG_IDENTIFIER_2 = 2;
  const IEEE_REG_IDENTIFIER_3 = 3;

  const oui =
    (reader.u8OrZero(startAddress + IEEE_REG_IDENTIFIER_3) << 16) |
    (reader.u8OrZero(startAddress + IEEE_REG_IDENTIFIER_2) << 8) |
    reader.u8OrZero(startAddress + IEEE_REG_IDENTIFIER_1);
  extendedTagBlock.vendorSpecificVideoOui = oui;

  if (oui === IEEE_OUI_TYPE.HDR10_PLUS.value) {
    extendedTagBlock.supportsHDR10Plus = true;
  } else if (oui === IEEE_OUI_TYPE.DOLBY_VISION.value) {
    extendedTagBlock.supportsDolbyVision = true;
  }

  return extendedTagBlock;
}

function parseVideoCapabilityDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  extendedTagBlock: Cta861ExtendedTagBlock,
): Cta861ExtendedTagBlock {
  extendedTagBlock.extendedTag = EXTENDED_DATA_BLOCK_TYPE.VIDEO_CAPABILITY;

  let FIELD_ADDRESS: number;
  let FIELD_MASK: number;
  let FIELD_SHIFT: number;
  let fieldData: number;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x80;
  extendedTagBlock.supportsQuantizationRangeYCC =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x40;
  extendedTagBlock.supportsQuantizationRangeRGB =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x30;
  FIELD_SHIFT = 4;
  fieldData =
    (reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK) >> FIELD_SHIFT;
  extendedTagBlock.overscanPT = OVERSCAN_BEHAVIOR[fieldData];

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x0c;
  FIELD_SHIFT = 2;
  fieldData =
    (reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK) >> FIELD_SHIFT;
  extendedTagBlock.overscanIT = OVERSCAN_BEHAVIOR[fieldData];

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x03;
  FIELD_SHIFT = 0;
  fieldData =
    (reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK) >> FIELD_SHIFT;
  extendedTagBlock.overscanCE = OVERSCAN_BEHAVIOR[fieldData];

  if (blockLength > 2) {
    FIELD_ADDRESS = 2;
    FIELD_MASK = 0x80;
    extendedTagBlock.supportsQMS =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

    FIELD_ADDRESS = 2;
    FIELD_MASK = 0x40;
    extendedTagBlock.supportsVRR =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

    FIELD_ADDRESS = 2;
    FIELD_MASK = 0x20;
    extendedTagBlock.supportsCinemaVRR =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

    FIELD_ADDRESS = 2;
    FIELD_MASK = 0x10;
    extendedTagBlock.supportsNegativeMRR =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

    FIELD_ADDRESS = 2;
    FIELD_MASK = 0x08;
    extendedTagBlock.supportsFVA =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

    FIELD_ADDRESS = 2;
    FIELD_MASK = 0x04;
    extendedTagBlock.supportsALLM =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;
  }

  return extendedTagBlock;
}

function parseColorimetryDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  extendedTagBlock: Cta861ExtendedTagBlock,
): Cta861ExtendedTagBlock {
  extendedTagBlock.extendedTag = EXTENDED_DATA_BLOCK_TYPE.COLORIMETRY;

  let FIELD_ADDRESS: number;
  let FIELD_MASK: number;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x80;
  extendedTagBlock.supportsBT2020RGB =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x40;
  extendedTagBlock.supportsBT2020YCC =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x20;
  extendedTagBlock.supportsBT2020cYCC =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x10;
  extendedTagBlock.supportsAdobeRGB =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x08;
  extendedTagBlock.supportsAdobeYCC601 =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x04;
  extendedTagBlock.supportssYCC601 =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x02;
  extendedTagBlock.supportsxvYCC709 =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 1;
  FIELD_MASK = 0x01;
  extendedTagBlock.supportsxvYCC601 =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

  FIELD_ADDRESS = 2;
  FIELD_MASK = 0x08;
  extendedTagBlock.gamutMD3 =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? 1 : 0;

  FIELD_ADDRESS = 2;
  FIELD_MASK = 0x04;
  extendedTagBlock.gamutMD2 =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? 1 : 0;

  FIELD_ADDRESS = 2;
  FIELD_MASK = 0x02;
  extendedTagBlock.gamutMD1 =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? 1 : 0;

  FIELD_ADDRESS = 2;
  FIELD_MASK = 0x01;
  extendedTagBlock.gamutMD0 =
    reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? 1 : 0;

  if (blockLength > 3) {
    FIELD_ADDRESS = 3;
    FIELD_MASK = 0x80;
    extendedTagBlock.supportsICtCp =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

    FIELD_ADDRESS = 3;
    FIELD_MASK = 0x40;
    extendedTagBlock.supportsST2094_40 =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

    FIELD_ADDRESS = 3;
    FIELD_MASK = 0x20;
    extendedTagBlock.supportsST2094_10 =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;

    FIELD_ADDRESS = 3;
    FIELD_MASK = 0x10;
    extendedTagBlock.supportsBT2100ICtCp =
      reader.u8OrZero(startAddress + FIELD_ADDRESS) & FIELD_MASK ? true : false;
  }

  return extendedTagBlock;
}

function parseYCbCr420VideoDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  extendedTagBlock: Cta861ExtendedTagBlock,
): Cta861ExtendedTagBlock {
  extendedTagBlock.extendedTag = EXTENDED_DATA_BLOCK_TYPE.YCBCR420_VIDEO;

  extendedTagBlock.YCbCr420OnlyShortVideoDescriptors = [];

  for (let svdIndex = 0; svdIndex < blockLength - 1; svdIndex++) {
    const dataByte = reader.u8(startAddress + 1 + svdIndex);
    if (dataByte === undefined) {
      break;
    }
    extendedTagBlock.YCbCr420OnlyShortVideoDescriptors[svdIndex] =
      decodeShortVideoDescriptor(dataByte);
  }

  return extendedTagBlock;
}

export function resolveYCbCr420CapabilityMaps({
  videoDescriptors,
  capabilityMaps,
}: CtaParseContext): void {
  for (const [block, bitmap] of capabilityMaps) {
    if (bitmap.length === 0) {
      // No bitmap means that every SVD supports 4:2:0 sampling.
      block.YCbCr420CapableShortVideoDescriptors = videoDescriptors.slice();
      continue;
    }
    const selected = [];
    for (const [byteIndex, byte] of bitmap.entries()) {
      for (let bit = 0; bit < 8; bit++) {
        if (byte & (1 << bit)) {
          selected.push(videoDescriptors[byteIndex * 8 + bit]);
        }
      }
    }
    block.YCbCr420CapableShortVideoDescriptors = selected;
  }
}

function parseSpeakerDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
): Cta861SpeakerBlock {
  const speakerBlock: Cta861SpeakerBlock = {
    tag: DATA_BLOCK_TYPE.SPEAKER_ALLOCATION,
    dataLength: blockLength,
    layoutBitmask: 0,
  };

  speakerBlock.layoutBitmask =
    (reader.u8OrZero(startAddress + 2) << 16) |
    (reader.u8OrZero(startAddress + 1) << 8) |
    reader.u8OrZero(startAddress);

  return speakerBlock;
}

export function parseHDRStaticMetadataDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  extendedTagBlock: Cta861ExtendedTagBlock = {
    tag: DATA_BLOCK_TYPE.EXTENDED_TAG,
    dataLength: blockLength,
  },
): Cta861ExtendedTagBlock {
  extendedTagBlock.extendedTag = EXTENDED_DATA_BLOCK_TYPE.HDR_STATIC_METADATA;

  if (blockLength < 2) {
    extendedTagBlock.error = 'Empty Data Block';
    return extendedTagBlock;
  }

  const EOTF_ADDRESS = 1;
  const STATIC_METADATA_ADDRESS = 2;

  extendedTagBlock.supportedEOTFs = [];
  const eotfByte = reader.u8OrZero(startAddress + EOTF_ADDRESS);

  for (let i = 0; i < EOTF_LABELS.length; i++) {
    if (eotfByte & (1 << i)) {
      const eotfType = EOTF_LABELS[i];
      if (eotfType) {
        extendedTagBlock.supportedEOTFs.push(eotfType);
      }
    }
  }

  extendedTagBlock.supportedStaticMetadataDescriptors = [];
  if (blockLength > 2) {
    const staticMetadataByte = reader.u8OrZero(
      startAddress + STATIC_METADATA_ADDRESS,
    );
    for (let i = 0; i < STATIC_METADATA_DESCRIPTORS.length; i++) {
      if (staticMetadataByte & (1 << i)) {
        const descriptor = STATIC_METADATA_DESCRIPTORS[i];
        if (descriptor) {
          extendedTagBlock.supportedStaticMetadataDescriptors.push(descriptor);
        }
      }
    }
  }

  // Preserve the raw code when zero marks an unspecified luminance.
  if (blockLength >= 4) {
    const maxLum = reader.u8(startAddress + 3);
    if (maxLum !== undefined) {
      extendedTagBlock.desiredContentMaxLuminanceCode = maxLum;
      extendedTagBlock.desiredContentMaxLuminanceCdPerM2 =
        decodeCtaLuminanceCodeToCdPerM2(maxLum || undefined);
    }
  }

  if (blockLength >= 5) {
    const maxFrameAvgLum = reader.u8(startAddress + 4);
    if (maxFrameAvgLum !== undefined) {
      extendedTagBlock.desiredContentMaxFrameAverageLuminanceCode =
        maxFrameAvgLum;
      extendedTagBlock.desiredContentMaxFrameAverageLuminanceCdPerM2 =
        decodeCtaLuminanceCodeToCdPerM2(maxFrameAvgLum || undefined);
    }
  }

  if (blockLength >= 6) {
    const minLum = reader.u8(startAddress + 5);
    if (minLum !== undefined) {
      extendedTagBlock.desiredContentMinLuminanceCode = minLum;
      extendedTagBlock.desiredContentMinLuminanceCdPerM2 =
        decodeCtaMinLuminanceCodeToCdPerM2(
          minLum || undefined,
          extendedTagBlock.desiredContentMaxLuminanceCdPerM2,
        );
    }
  }

  const hasPqEotf =
    extendedTagBlock.supportedEOTFs.includes('SMPTE ST2084 (PQ)');
  const hasStaticType1 =
    extendedTagBlock.supportedStaticMetadataDescriptors.includes(
      'Static Metadata Type 1',
    );
  if (hasPqEotf && hasStaticType1) {
    extendedTagBlock.supportsHDR10 = true;
  }

  return extendedTagBlock;
}

function parseHDRDynamicMetadataDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  extendedTagBlock: Cta861ExtendedTagBlock,
): Cta861ExtendedTagBlock {
  extendedTagBlock.extendedTag = EXTENDED_DATA_BLOCK_TYPE.HDR_DYNAMIC_METADATA;

  if (blockLength < 3) {
    extendedTagBlock.error = 'Data Block too short';
    return extendedTagBlock;
  }

  extendedTagBlock.supportedDynamicMetadataTypes = [];

  const metadataType = reader.u8OrZero(startAddress + 1);
  extendedTagBlock.dynamicHdrMetadataTypeId = metadataType;

  if (metadataType === 1) {
    // ST 2094-10 standardizes a Dolby-authored dynamic HDR metadata method,
    // while Dolby Vision is a separate, larger Dolby format that must be
    // explicitly signaled.
    //
    // So a display can support ST 2094-10 without supporting Dolby Vision; you
    // can't infer Dolby Vision from ST 2094-10 alone.
    //
    // Sources:
    //
    // - W3C Media Capabilities API discussion:
    //   https://github.com/w3c/media-capabilities/issues/136
    // - ETSI TS 103 572 (Application #1 / ST-2094-10 carriage):
    //   https://www.etsi.org/deliver/etsi_ts/103500_103599/103572/01.03.01_60/ts_103572v010301p.pdf
    // - ATSC A/341 (optional ST 2094-10 metadata message semantics):
    //   https://www.atsc.org/wp-content/uploads/2025/08/A341-2025-07-Video-HEVC.pdf
    // - ETSI work item scope for TS 103 572 (ST-2094-10 signaling context):
    //   https://portal.etsi.org/webapp/workProgram/Report_WorkItem.asp?wki_id=53605
    // - Non-normative but explicit industry phrasing ("Dolby Vision (2094-10)"):
    //   https://www.atsc.org/news/a-word-from-our-sponsor-dolby/
    // - "EDID Override - Injecting a Dolby VSVDB Block" thread on CoreELEC forum:
    //   https://discourse.coreelec.org/t/edid-override-injecting-a-dolby-vsvdb-block/51510?page=22
    extendedTagBlock.supportedDynamicMetadataTypes.push('SMPTE ST 2094-10');
  } else if (metadataType === 2) {
    extendedTagBlock.supportedDynamicMetadataTypes.push('SMPTE ST 2094-20');
  } else if (metadataType === 3) {
    extendedTagBlock.supportedDynamicMetadataTypes.push('SMPTE ST 2094-30');
  } else if (metadataType === 4) {
    // ST 2094-40 standardizes a Samsung-authored dynamic HDR metadata method,
    // while HDR10+ is a broader industry HDR format that must be explicitly
    // signaled.
    //
    // So a display can support ST 2094-40 without supporting HDR10+; you
    // can't infer HDR10+ from ST 2094-40 alone.
    extendedTagBlock.supportedDynamicMetadataTypes.push('SMPTE ST 2094-40');
  }

  extendedTagBlock.dynamicHdrMetadataVersionNumber = reader.u8OrZero(
    startAddress + 2,
  );

  return extendedTagBlock;
}

function parseVideoFormatPreferenceDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  extendedTagBlock: Cta861ExtendedTagBlock,
): Cta861ExtendedTagBlock {
  extendedTagBlock.extendedTag =
    EXTENDED_DATA_BLOCK_TYPE.VIDEO_FORMAT_PREFERENCE;

  if (blockLength < 1) {
    extendedTagBlock.error = 'Empty Data Block';
    return extendedTagBlock;
  }

  extendedTagBlock.videoFormatPreferences = [];

  for (let i = 1; i < blockLength; i++) {
    const preference: Cta861VideoFormatPreference = { svrCode: 0, frrCode: 0 };
    const dataByte = reader.u8OrZero(startAddress + i);

    preference.svrCode = dataByte & 0x3f;
    preference.frrCode = (dataByte & 0xc0) >> 6;

    extendedTagBlock.videoFormatPreferences.push(preference);
  }

  return extendedTagBlock;
}

function parseRoomConfigurationDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  extendedTagBlock: Cta861ExtendedTagBlock,
): Cta861ExtendedTagBlock {
  extendedTagBlock.extendedTag = EXTENDED_DATA_BLOCK_TYPE.ROOM_CONFIGURATION;

  if (blockLength < 1) {
    extendedTagBlock.error = 'Empty Data Block';
    return extendedTagBlock;
  }

  const configByte = reader.u8OrZero(startAddress + 1);

  extendedTagBlock.speakerCount = (configByte & 0x1f) + 1;
  extendedTagBlock.roomTypeCode = (configByte & 0x60) >> 5;

  const roomTypes = [
    'Not indicated',
    'Front Height',
    'Rear Height',
    'Reserved',
  ];
  extendedTagBlock.roomTypeString = roomTypes[extendedTagBlock.roomTypeCode];

  return extendedTagBlock;
}

function parseHDMIForumSCDB(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  extendedTagBlock: Cta861ExtendedTagBlock,
): Cta861ExtendedTagBlock {
  extendedTagBlock.extendedTag = EXTENDED_DATA_BLOCK_TYPE.HDMI_FORUM_SCDB;

  // A standard SCDB starts with the extended tag and two reserved bytes.
  // Recover a compact payload with version 1 directly after the extended tag.
  const withoutReservedBytes = reader.u8(startAddress + 1) === 1;
  const payloadStart = withoutReservedBytes ? 1 : 3;
  const payloadLength = blockLength - payloadStart;
  if (payloadLength < 2) {
    extendedTagBlock.error = 'HDMI Forum SCDB too short';
    return extendedTagBlock;
  }

  const dataByte = (index: number): number =>
    index < payloadLength
      ? reader.u8OrZero(startAddress + payloadStart + index)
      : 0;

  extendedTagBlock.hfSCDBVersion = dataByte(0);
  extendedTagBlock.maxTMDSCharacterRateMhz = dataByte(1) * 5;

  extendedTagBlock.hdmiForumFeatures = {};

  if (payloadLength > 2) {
    if (dataByte(2) & 0x80) {
      extendedTagBlock.hdmiForumFeatures.isScdcPresent = true;
    }
    if (dataByte(2) & 0x40) {
      extendedTagBlock.hdmiForumFeatures.isScdcReadRequestCapable = true;
    }
    if (dataByte(2) & 0x20) {
      extendedTagBlock.hdmiForumFeatures.supportsCableStatus = true;
    }
    if (dataByte(2) & 0x10) {
      extendedTagBlock.hdmiForumFeatures.supportsColorContentBitsPerComponent = true;
    }
    if (dataByte(2) & 0x08) {
      extendedTagBlock.hdmiForumFeatures.supportsScrambling340Mcsc = true;
    }
    if (dataByte(2) & 0x04) {
      extendedTagBlock.hdmiForumFeatures.supports3DIndependentView = true;
    }
    if (dataByte(2) & 0x02) {
      extendedTagBlock.hdmiForumFeatures.supports3DDualView = true;
    }
    if (dataByte(2) & 0x01) {
      extendedTagBlock.hdmiForumFeatures.supports3DOSDDisparity = true;
    }
  }

  if (payloadLength > 3) {
    const maxFrlRate = (dataByte(3) & 0xf0) >> 4;
    const frlRates = [
      'Not Supported',
      '3 lanes @ 3 Gbps',
      '3 lanes @ 6 Gbps',
      '4 lanes @ 6 Gbps',
      '4 lanes @ 8 Gbps',
      '4 lanes @ 10 Gbps',
      '4 lanes @ 12 Gbps',
    ];
    extendedTagBlock.maxFixedRateLink =
      maxFrlRate < frlRates.length ? frlRates[maxFrlRate] : 'Unknown';

    if (dataByte(4) & 0x80) {
      extendedTagBlock.hdmiForumFeatures.supportsFAPAEndExtended = true;
    }
    if (dataByte(4) & 0x40) {
      extendedTagBlock.hdmiForumFeatures.supportsQMS = true;
    }
    if (dataByte(4) & 0x20) {
      extendedTagBlock.hdmiForumFeatures.supportsMDelta = true;
    }
    if (dataByte(4) & 0x10) {
      extendedTagBlock.hdmiForumFeatures.supportsCinemaVRR = true;
    }
    if (dataByte(4) & 0x08) {
      extendedTagBlock.hdmiForumFeatures.supportsNegativeMVRR = true;
    }
    if (dataByte(4) & 0x04) {
      extendedTagBlock.hdmiForumFeatures.supportsFastVActive = true;
    }
    if (dataByte(4) & 0x02) {
      extendedTagBlock.hdmiForumFeatures.supportsALLM = true;
    }
    if (dataByte(4) & 0x01) {
      extendedTagBlock.hdmiForumFeatures.supportsFAPAInBlanking = true;
    }
  }

  if (payloadLength > 5) {
    const vrrMin = dataByte(5) & 0x3f;
    if (vrrMin > 0) {
      extendedTagBlock.vrrMinHz = vrrMin;
    }
  }
  if (payloadLength > 6) {
    const vrrMax = ((dataByte(5) & 0xc0) << 2) | dataByte(6);
    if (vrrMax > 0) {
      extendedTagBlock.vrrMaxHz = vrrMax;
    }
  }

  if (payloadLength > 7) {
    if (dataByte(7) & 0x80) {
      extendedTagBlock.hdmiForumFeatures.supportsVESADSC12a = true;
    }
    if (dataByte(7) & 0x40) {
      extendedTagBlock.hdmiForumFeatures.supportsCompressedVideo420 = true;
    }
    if (dataByte(7) & 0x20) {
      extendedTagBlock.hdmiForumFeatures.supportsQMSTFRmax = true;
    }
    if (dataByte(7) & 0x10) {
      extendedTagBlock.hdmiForumFeatures.supportsQMSTFRmin = true;
    }
    if (dataByte(7) & 0x08) {
      extendedTagBlock.hdmiForumFeatures.supportsCompressedVideoAnyBpp = true;
    }
    if (dataByte(7) & 0x04) {
      extendedTagBlock.hdmiForumFeatures.supports16bpcCompressedVideo = true;
    }
    if (dataByte(7) & 0x02) {
      extendedTagBlock.hdmiForumFeatures.supports12bpcCompressedVideo = true;
    }
    if (dataByte(7) & 0x01) {
      extendedTagBlock.hdmiForumFeatures.supports10bpcCompressedVideo = true;
    }
  }

  return extendedTagBlock;
}

function parseExtendedTagDataBlock(
  reader: BlockReader,
  startAddress: number,
  blockLength: number,
  collectionEnd: number,
): Cta861ExtendedTagBlock {
  const extendedTagBlock: Cta861ExtendedTagBlock = {
    tag: DATA_BLOCK_TYPE.EXTENDED_TAG,
    dataLength: blockLength,
  };

  const EXTENDED_TAG_ADDRESS = 0;
  const extendedBlockTagCode = reader.u8OrZero(
    startAddress + EXTENDED_TAG_ADDRESS,
  );

  if (
    extendedBlockTagCode === EXTENDED_DATA_BLOCK_TYPE.VIDEO_CAPABILITY.value
  ) {
    return parseVideoCapabilityDataBlock(
      reader,
      startAddress,
      blockLength,
      extendedTagBlock,
    );
  } else if (
    extendedBlockTagCode ===
    EXTENDED_DATA_BLOCK_TYPE.VENDOR_SPECIFIC_VIDEO.value
  ) {
    return parseVendorSpecificVideoDataBlock(
      reader,
      startAddress,
      blockLength,
      extendedTagBlock,
    );
  } else if (
    extendedBlockTagCode === EXTENDED_DATA_BLOCK_TYPE.COLORIMETRY.value
  ) {
    return parseColorimetryDataBlock(
      reader,
      startAddress,
      blockLength,
      extendedTagBlock,
    );
  } else if (
    extendedBlockTagCode === EXTENDED_DATA_BLOCK_TYPE.YCBCR420_VIDEO.value
  ) {
    return parseYCbCr420VideoDataBlock(
      reader,
      startAddress,
      blockLength,
      extendedTagBlock,
    );
  } else if (
    extendedBlockTagCode === EXTENDED_DATA_BLOCK_TYPE.HDR_STATIC_METADATA.value
  ) {
    return parseHDRStaticMetadataDataBlock(
      reader,
      startAddress,
      Math.min(blockLength, collectionEnd - startAddress),
      extendedTagBlock,
    );
  } else if (
    extendedBlockTagCode === EXTENDED_DATA_BLOCK_TYPE.HDR_DYNAMIC_METADATA.value
  ) {
    return parseHDRDynamicMetadataDataBlock(
      reader,
      startAddress,
      blockLength,
      extendedTagBlock,
    );
  } else if (
    extendedBlockTagCode ===
    EXTENDED_DATA_BLOCK_TYPE.VIDEO_FORMAT_PREFERENCE.value
  ) {
    return parseVideoFormatPreferenceDataBlock(
      reader,
      startAddress,
      blockLength,
      extendedTagBlock,
    );
  } else if (
    extendedBlockTagCode === EXTENDED_DATA_BLOCK_TYPE.ROOM_CONFIGURATION.value
  ) {
    return parseRoomConfigurationDataBlock(
      reader,
      startAddress,
      blockLength,
      extendedTagBlock,
    );
  } else if (
    extendedBlockTagCode === EXTENDED_DATA_BLOCK_TYPE.HDMI_FORUM_SCDB.value
  ) {
    return parseHDMIForumSCDB(
      reader,
      startAddress,
      blockLength,
      extendedTagBlock,
    );
  } else {
    extendedTagBlock.extendedTag =
      extendedBlockTagCode as Cta861UnknownExtendedBlockTypeValue;
  }

  return extendedTagBlock;
}

function decodeCtaLuminanceCodeToCdPerM2(
  code: number | undefined,
): number | undefined {
  if (code === undefined) {
    return undefined;
  }
  return 50 * 2 ** (code / 32);
}

function decodeCtaMinLuminanceCodeToCdPerM2(
  minCode: number | undefined,
  maxLuminanceCdPerM2: number | undefined,
): number | undefined {
  if (minCode === undefined || maxLuminanceCdPerM2 === undefined) {
    return undefined;
  }
  return (maxLuminanceCdPerM2 / 100) * (minCode / 255) ** 2;
}

function restrictToPayload(
  reader: BlockReader,
  start: number,
  end: number,
): BlockReader {
  const u8 = (offset: number): number | undefined =>
    offset >= start && offset < end ? reader.u8(offset) : undefined;
  return {
    ...reader,
    u8,
    u8OrZero: (offset) => u8(offset) ?? 0,
    slice: (from, to) => reader.slice(Math.max(from, start), Math.min(to, end)),
  };
}

export function parseCta861Extensions(
  reader: BlockReader,
  extBlock: BaseExtensionBlock,
  context: CtaParseContext,
  warnings: ParsedEdidWarning[],
): AnyCta861DataBlock[] {
  const startAddress = 4;
  const endAddress = Math.min(extBlock.dtdStart, EDID_BLOCK_LENGTH - 1);
  if (endAddress < startAddress) {
    warn(
      warnings,
      'parse_error',
      'CTA data block collection length is negative.',
      reader.blockIndex,
      startAddress,
      { dtdStart: extBlock.dtdStart },
    );
    return [];
  }
  const dataBlockCollection: AnyCta861DataBlock[] = [];

  const TAG_CODE_MASK = 0x07;
  const TAG_CODE_OFFSET = 5;
  const DATA_BLOCK_LENGTH_MASK = 0x1f;
  let index = startAddress;
  let numberDataBlocks = 0;
  let sawMalformedLength = false;
  let primaryVideoBlock: Cta861VideoBlock | undefined;
  while (index < endAddress) {
    const headerByte = reader.u8(index);
    if (headerByte === undefined) {
      break;
    }
    const blockTagCode = (headerByte >> TAG_CODE_OFFSET) & TAG_CODE_MASK;
    const declaredLength = headerByte & DATA_BLOCK_LENGTH_MASK;
    const payloadStart = index + 1;
    const blockLength = Math.min(declaredLength, endAddress - payloadStart);
    if (blockLength !== declaredLength) {
      sawMalformedLength = true;
      warn(
        warnings,
        'parse_error',
        'CTA data block length exceeds the collection bounds.',
        reader.blockIndex,
        index,
        { tagCode: blockTagCode, length: declaredLength },
      );
    }
    const payload = restrictToPayload(
      reader,
      payloadStart,
      payloadStart + blockLength,
    );

    let dataBlock: AnyCta861DataBlock | undefined;

    if (blockTagCode === DATA_BLOCK_TYPE.AUDIO.value) {
      if (blockLength % 3 !== 0) {
        sawMalformedLength = true;
        warn(
          warnings,
          'parse_error',
          'Truncated CTA short audio descriptor.',
          reader.blockIndex,
          payloadStart + blockLength - (blockLength % 3),
        );
      }
      dataBlock = parseAudioDataBlock(payload, payloadStart, blockLength);
    } else if (blockTagCode === DATA_BLOCK_TYPE.VIDEO.value) {
      const parsedVideoBlock = parseVideoDataBlock(
        payload,
        payloadStart,
        blockLength,
      );
      context.videoDescriptors.push(...parsedVideoBlock.shortVideoDescriptors);
      if (!primaryVideoBlock) {
        primaryVideoBlock = parsedVideoBlock;
        dataBlock = parsedVideoBlock;
      } else {
        // CTA-861 allows multiple video data blocks; merge for a unified SVD list.
        primaryVideoBlock.shortVideoDescriptors.push(
          ...parsedVideoBlock.shortVideoDescriptors,
        );
        primaryVideoBlock.dataLength += parsedVideoBlock.dataLength;
        dataBlock = undefined;
      }
    } else if (blockTagCode === DATA_BLOCK_TYPE.VENDOR_SPECIFIC.value) {
      dataBlock = parseVendorDataBlock(
        payload,
        payloadStart,
        blockLength,
        endAddress,
      );
    } else if (blockTagCode === DATA_BLOCK_TYPE.SPEAKER_ALLOCATION.value) {
      dataBlock = parseSpeakerDataBlock(payload, payloadStart, blockLength);
    } else if (blockTagCode === DATA_BLOCK_TYPE.EXTENDED_TAG.value) {
      if (declaredLength === 0) {
        sawMalformedLength = true;
        warn(
          warnings,
          'parse_error',
          'Missing CTA extended data block tag.',
          reader.blockIndex,
          index,
        );
      } else if (blockLength > 0) {
        if (
          payload.u8(payloadStart) ===
          EXTENDED_DATA_BLOCK_TYPE.YCBCR420_CAPABILITY_MAP.value
        ) {
          const map: Cta861ExtendedTagBlock = {
            tag: DATA_BLOCK_TYPE.EXTENDED_TAG,
            dataLength: blockLength,
            extendedTag: EXTENDED_DATA_BLOCK_TYPE.YCBCR420_CAPABILITY_MAP,
          };
          context.capabilityMaps.set(
            map,
            payload.slice(payloadStart + 1, payloadStart + blockLength),
          );
          dataBlock = map;
        } else {
          dataBlock = parseExtendedTagDataBlock(
            payload,
            payloadStart,
            blockLength,
            endAddress,
          );
        }
      }
    } else {
      warn(
        warnings,
        'unknown_data_block',
        'Encountered an unknown CTA data block tag.',
        reader.blockIndex,
        index,
        { tagCode: blockTagCode, length: blockLength },
      );
    }

    if (dataBlock) {
      dataBlockCollection[numberDataBlocks] = dataBlock;
    }

    index += blockLength + 1;
    numberDataBlocks++;
  }

  if (
    sawMalformedLength &&
    !dataBlockCollection.some((block) => {
      if (!isExtendedTagBlock(block)) {
        return false;
      }
      const extendedTagValue =
        typeof block.extendedTag === 'number'
          ? block.extendedTag
          : block.extendedTag?.value;
      return (
        extendedTagValue === EXTENDED_DATA_BLOCK_TYPE.HDMI_FORUM_SCDB.value
      );
    })
  ) {
    // CTA extended data block: ext tag 0x79 (HDMI Forum SCDB).
    // Recover the block if malformed lengths caused misalignment.
    for (let scanIndex = startAddress; scanIndex < endAddress; scanIndex++) {
      const headerByte = reader.u8(scanIndex);
      if (headerByte === undefined) {
        break;
      }
      const blockTagCode = (headerByte >> TAG_CODE_OFFSET) & TAG_CODE_MASK;
      if (blockTagCode !== DATA_BLOCK_TYPE.EXTENDED_TAG.value) {
        continue;
      }
      const blockLength = headerByte & DATA_BLOCK_LENGTH_MASK;
      if (blockLength === 0) {
        continue;
      }
      const dataStart = scanIndex + 1;
      const dataEnd = dataStart + blockLength;
      if (dataEnd > endAddress) {
        continue;
      }
      const extendedTagValue = reader.u8OrZero(dataStart);
      if (extendedTagValue !== EXTENDED_DATA_BLOCK_TYPE.HDMI_FORUM_SCDB.value) {
        continue;
      }
      const scdbBlock = parseExtendedTagDataBlock(
        restrictToPayload(reader, dataStart, dataEnd),
        dataStart,
        blockLength,
        endAddress,
      );
      dataBlockCollection.push(scdbBlock);
      break;
    }
  }

  return dataBlockCollection;
}
