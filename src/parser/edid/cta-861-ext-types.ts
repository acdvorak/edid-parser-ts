/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

import type { Tagged, ValueOf } from 'type-fest';

import type * as DisplayId from '../displayid/index';

/**
 * CTA-861 Short Video Descriptor (SVD).
 *
 * Represents a single supported video mode, primarily identified by a VIC, with
 * optional human-friendly labels derived by the parser.
 */
export interface Cta861ShortVideoDescriptor {
  /** CTA-861 Video Identification Code (VIC) identifying a standard video timing. */
  vic: number;

  /** Human-friendly mode label (typically derived from the VIC table). */
  formatLabel?: string;

  /** Human-friendly refresh/field rate label (typically derived from the VIC table). */
  fieldRateLabel?: string;

  /** Intended picture aspect ratio for the mode (e.g. 16:9). */
  pictureAspectRatio?: string;

  /** Pixel aspect ratio for the mode (useful for non-square-pixel formats). */
  pixelAspectRatio?: string;

  /**
   * True if the display marks this mode as "native"/preferred within the CTA
   * Video Data Block.
   */
  isNativeResolution?: boolean;
}

/**
 * CTA-861 Short Audio Descriptor (SAD).
 *
 * Represents a single supported audio format entry, including channel count and
 * sampling/bit-depth capabilities.
 */
export interface Cta861ShortAudioDescriptor {
  /** CTA-861 audio format code (codec identifier). */
  standardCodecId?: number;

  /** Extended audio format code (for formats beyond the base CTA set). */
  extendedCodecId?: number;

  /** Maximum number of channels supported for this audio format. */
  maxChannelCount?: number;

  /** Bitmask of supported sampling rates (CTA-861 encoding). */
  sampleRatesBitmask?: number;

  /** For LPCM: bitmask of supported sample sizes (16/20/24-bit). */
  bitDepthBitmask?: number;

  /** For compressed formats: maximum bit rate in kbps (8 kbps steps). */
  bitRateKbps?: number;

  /** Additional format code byte used by some extended audio formats. */
  audioFormatCode?: number;

  /** Codec-specific profile/level field used by some audio formats. */
  codecProfileOrLevel?: number;
}

export interface Cta861HdmiForumFeatures {
  /** Indicates SCDC is present/supported (HDMI 2.0+ link management). */
  isScdcPresent?: boolean;

  /** Supports SCDC read request / status updates. */
  isScdcReadRequestCapable?: boolean;

  /** Supports HDMI cable status reporting. */
  supportsCableStatus?: boolean;

  /** Supports signaling "color content bits per component" (deep color info). */
  supportsColorContentBitsPerComponent?: boolean;

  /** Supports TMDS scrambling at or below 340 Mcsc (useful for HDMI 2.0 link management). */
  supportsScrambling340Mcsc?: boolean;

  /** HDMI 3D capability flag: Independent View. */
  supports3DIndependentView?: boolean;

  /** HDMI 3D capability flag: Dual View. */
  supports3DDualView?: boolean;

  /** HDMI 3D capability flag: OSD Disparity. */
  supports3DOSDDisparity?: boolean;

  /**
   * Supports extended `FAPA_end` signaling for HDMI's Frame Accurate Packet
   * Area (FAPA), used for frame-synchronous packet timing.
   */
  supportsFAPAEndExtended?: boolean;

  /** Supports QMS (Quick Media Switching). */
  supportsQMS?: boolean;

  /**
   * Supports the HDMI VRR "MDelta" mechanism, which can limit how quickly the
   * refresh rate is allowed to change from frame to frame to reduce artifacts.
   */
  supportsMDelta?: boolean;

  /** Supports Cinema VRR. */
  supportsCinemaVRR?: boolean;

  /** Supports negative MVRR (VRR-related feature flag). */
  supportsNegativeMVRR?: boolean;

  /** Supports Fast VActive / Quick Frame Transport (QFT) for lower latency. */
  supportsFastVActive?: boolean;

  /** Supports ALLM (Auto Low Latency Mode). */
  supportsALLM?: boolean;

  /**
   * Supports an HDMI Frame Accurate Packet Area (FAPA) starting in blanking
   * after the first active video line.
   */
  supportsFAPAInBlanking?: boolean;

  /** Supports VESA DSC 1.2a (Display Stream Compression) over HDMI. */
  supportsVESADSC12a?: boolean;

  /** Supports compressed video when using 4:2:0 chroma subsampling. */
  supportsCompressedVideo420?: boolean;

  /** Supports `QMS-TFRmax` signaling (maximum target frame rate for QMS). */
  supportsQMSTFRmax?: boolean;

  /** Supports `QMS-TFRmin` signaling (minimum target frame rate for QMS). */
  supportsQMSTFRmin?: boolean;

  /** Supports compressed video at any bits-per-pixel. */
  supportsCompressedVideoAnyBpp?: boolean;

  /** Supports compressed video at 16 bits per component. */
  supports16bpcCompressedVideo?: boolean;

  /** Supports compressed video at 12 bits per component. */
  supports12bpcCompressedVideo?: boolean;

  /** Supports compressed video at 10 bits per component. */
  supports10bpcCompressedVideo?: boolean;
}

/**
 * One entry from the CTA-861 Video Format Preference Data Block.
 *
 * Encodes an SVR/FRR pairing used to express preferred video format ordering.
 */
export interface Cta861VideoFormatPreference {
  /** Short Video Reference (SVR) code identifying the referenced video format. */
  svrCode: number;

  /** Frame Rate Reference (FRR) code indicating the preferred frame rate variant. */
  frrCode: number;
}

/**
 * Placeholder for a CTA-861 Data Block with a reserved/undefined tag value.
 *
 * Used when an EDID CTA extension contains a tag the spec doesn't define.
 */
export interface Cta861ReservedBlock {
  tag: { string: 'RESERVED'; value: 0 };
}

/**
 * CTA-861 Audio Data Block (ADB) from an EDID CTA extension.
 *
 * Describes the display's supported audio formats and capabilities via
 * {@link Cta861ShortAudioDescriptor} entries.
 */
export interface Cta861AudioBlock {
  tag: { string: 'AUDIO'; value: 1 };

  /**
   * Length of the Audio Data Block payload in bytes (excluding the 1-byte CTA
   * data block header).
   */
  dataLength: number;

  /**
   * Audio formats and channel/sampling capabilities the display advertises it
   * can accept.
   */
  shortAudioDescriptors: Cta861ShortAudioDescriptor[];
}

/**
 * CTA-861 Video Data Block (VDB) from an EDID CTA extension.
 *
 * Lists supported video timings using {@link Cta861ShortVideoDescriptor} (VIC-based)
 * entries.
 */
export interface Cta861VideoBlock {
  tag: { string: 'VIDEO'; value: 2 };

  /**
   * Length of the Video Data Block payload in bytes (each byte is one
   * {@link Cta861ShortVideoDescriptor} / VIC entry).
   */
  dataLength: number;

  /**
   * Video modes the display advertises via CTA-861 Video Identification Codes
   * (VICs).
   */
  shortVideoDescriptors: Cta861ShortVideoDescriptor[];
}

/**
 * CTA-861 Speaker Allocation Data Block.
 *
 * A bitfield describing which speaker positions are supported for multichannel
 * audio (e.g. front/center/LFE/surround).
 */
export interface Cta861SpeakerBlock {
  tag: { string: 'SPEAKER ALLOCATION'; value: 4 };

  /** Length of the Speaker Allocation Data Block payload in bytes. */
  dataLength: number;

  /**
   * Bitfield of supported speaker positions (front/center/LFE/surround, etc),
   * used to describe multichannel audio layouts.
   */
  layoutBitmask: number;
}

/**
 * CTA-861 Vendor Specific Data Block (VSDB) from an EDID CTA extension.
 *
 * Most commonly used for HDMI/HDMI Forum signaling (deep color, TMDS rates,
 * latency fields, VRR/QMS, SCDC, etc).
 */
export interface Cta861VendorBlock {
  tag: { string: 'VENDOR SPECIFIC'; value: 3 };

  /** Length of the Vendor Specific Data Block payload in bytes. */
  dataLength: number;

  /**
   * IEEE OUI that identifies which vendor-defined payload format is present
   * (most commonly HDMI Licensing and/or the HDMI Forum).
   */
  ieeeOui?: number;

  /**
   * HDMI "physical address" used for CEC routing (A.B.C.D), when present.
   *
   * This helps devices map an HDMI port to its position in a CEC topology.
   */
  physicalAddress?: number;

  /**
   * HDMI VSDB flag indicating support for the HDMI "AI" capability bit.
   *
   * Rarely used in practice, but included for completeness.
   */
  supportsAI?: boolean;

  /** Supports HDMI deep color at 16 bits per component (48-bit color). */
  supportsDeepColor48?: boolean;

  /** Supports HDMI deep color at 12 bits per component (36-bit color). */
  supportsDeepColor36?: boolean;

  /** Supports HDMI deep color at 10 bits per component (30-bit color). */
  supportsDeepColor30?: boolean;

  /** Supports deep color when using YCbCr 4:4:4 input. */
  supportsDeepColorY444?: boolean;

  /**
   * Legacy flag indicating support for dual-link DVI signaling
   * (higher-bandwidth DVI modes).
   */
  supportsDualLinkDvi?: boolean;

  /**
   * Maximum TMDS clock rate (in MHz, 5 MHz steps) advertised by the sink.
   *
   * Higher TMDS rates generally enable higher resolutions/refresh rates over
   * HDMI (when not using FRL).
   *
   * This field is effectively the same underlying value as
   * {@link hdmi20MaxTmdsRateMhz}; the two fields are simply populated
   * from different parsing paths depending on the VSDB payload.
   */
  hdmi14MaxTmdsRateMhz?: number;

  /**
   * True if the optional A/V latency (lip-sync) fields are present in this
   * vendor block.
   */
  areProgressiveLatencyFieldsPresent?: boolean;

  /** True if the interlaced-content latency fields are present. */
  areInterlacedLatencyFieldsPresent?: boolean;

  /**
   * Reported video processing latency for progressive content (milliseconds).
   *
   * Useful for A/V sync calculations (lip-sync).
   */
  progressiveVideoLatencyMs?: number;

  /**
   * Reported audio processing latency for progressive content (milliseconds).
   *
   * Useful for A/V sync calculations (lip-sync).
   */
  progressiveAudioLatencyMs?: number;

  /** Video latency for interlaced content (milliseconds), when provided. */
  interlacedVideoLatencyMs?: number;

  /** Audio latency for interlaced content (milliseconds), when provided. */
  interlacedAudioLatencyMs?: number;

  /**
   * HDMI Forum/2.0-era vendor payload version (raw byte value).
   *
   * This field is effectively the same underlying "first bytes after the OUI"
   * value as {@link hfPayloadVersion}; the two fields are simply populated
   * from different parsing paths depending on the VSDB payload.
   */
  hdmi20PayloadVersion?: number;

  /**
   * Maximum TMDS rate (in MHz, 5 MHz steps) from HDMI Forum/2.0-era vendor
   * payloads.
   *
   * This field is effectively the same underlying value as
   * {@link hdmi14MaxTmdsRateMhz}; the two fields are simply populated
   * from different parsing paths depending on the VSDB payload.
   */
  hdmi20MaxTmdsRateMhz?: number;

  /**
   * Supports HDMI SCDC (Status and Control Data Channel), used for scrambling
   * and high-bandwidth TMDS link management (HDMI 2.0+).
   */
  supportsSCDC?: boolean;

  /** Supports SCDC read request / status updates (link monitoring). */
  supportsSCDCRR?: boolean;

  /**
   * Supports TMDS scrambling at or below 340 MHz (i.e. scrambling is allowed on
   * "lower" bandwidth TMDS links).
   */
  supportsLTE340scramble?: boolean;

  /** HDMI 3D capability flag: Independent View. */
  supports3DIV?: boolean;

  /** HDMI 3D capability flag: Dual View. */
  supports3DDV?: boolean;

  /** HDMI 3D capability flag: OSD Disparity. */
  supports3DOSD?: boolean;

  /**
   * Supports HDMI "Game" content-type signaling (CNC3).
   *
   * This hints that the sink can apply game-oriented video processing behavior.
   */
  supportsGameContentType?: boolean;

  /** Supports YCbCr 4:2:0 deep color at 16 bits per component. */
  supportsDeepColorY420_48?: boolean;

  /** Supports YCbCr 4:2:0 deep color at 12 bits per component. */
  supportsDeepColorY420_36?: boolean;

  /** Supports YCbCr 4:2:0 deep color at 10 bits per component. */
  supportsDeepColorY420_30?: boolean;

  /**
   * Decoded HDMI Forum feature flags (QMS/VRR/ALLM/DSC, etc) when an HDMI Forum
   * payload is present.
   */
  hdmiForumFeatures?: Cta861HdmiForumFeatures;

  /**
   * HDMI Forum vendor payload version (raw byte value).
   *
   * This field is effectively the same underlying "first bytes after the OUI"
   * value as {@link hdmi20PayloadVersion}; the two fields are simply populated
   * from different parsing paths depending on the VSDB payload.
   */
  hfPayloadVersion?: number;

  /**
   * Maximum TMDS character rate (in MHz, 5 MHz steps) from HDMI Forum payloads.
   */
  maxTMDSCharacterRateMhz?: number;

  /**
   * Maximum Fixed Rate Link (FRL) capability, as a human-friendly string.
   *
   * FRL is an HDMI 2.1 link mode used for very high bandwidth.
   */
  maxFixedRateLink?: string;

  /** Minimum VRR refresh rate in Hz, when advertised by an HDMI Forum payload. */
  vrrMinHz?: number;

  /** Maximum VRR refresh rate in Hz, when advertised by an HDMI Forum payload. */
  vrrMaxHz?: number;

  /** AMD Adaptive-Sync/FreeSync vendor payload major version byte. */
  amdVersionMajor?: number;

  /** AMD Adaptive-Sync/FreeSync vendor payload minor version byte. */
  amdVersionMinor?: number;

  /** Human-readable AMD Adaptive-Sync/FreeSync version string (e.g. `3.1`). */
  amdVersionString?: string;

  /** AMD payload minimum refresh rate in Hz. */
  amdMinRefreshRateHz?: number;

  /** AMD payload maximum refresh rate in Hz. */
  amdMaxRefreshRateHz?: number;

  /** AMD payload Flags 1.x byte (raw). */
  amdFlags1x?: number;

  /** AMD payload Flags 2.x byte (raw). */
  amdFlags2x?: number;

  /** AMD payload maximum luminance code (raw). */
  amdMaximumLuminanceCode?: number;

  /** AMD payload maximum luminance converted to cd/m^2. */
  amdMaximumLuminanceCdPerM2?: number;

  /** AMD payload minimum luminance code (raw). */
  amdMinimumLuminanceCode?: number;

  /** AMD payload minimum luminance converted to cd/m^2. */
  amdMinimumLuminanceCdPerM2?: number;

  /**
   * Indicates Dolby Vision signaling was detected from a Dolby OUI
   * (`0x00d046`) vendor-specific payload.
   *
   * A display can advertise support for Dolby Vision in two different places:
   * the {@link Cta861VendorBlock} and
   * {@link Cta861ExtendedTagBlock.supportsDolbyVision}.
   */
  supportsDolbyVision?: boolean;

  /** Human-readable parse error (when the vendor payload is malformed). */
  error?: string;
}

/**
 * Branded numeric value for an unrecognized CTA-861 Extended Tag.
 *
 * Keeps "unknown" tag values type-distinct from known {@link ExtendedDataBlockType}s.
 */
export type Cta861UnknownExtendedBlockTypeValue = Tagged<
  number,
  'UnknownExtendedDataBlockTypeValue'
>;

/**
 * Lookup map of CTA-861 Data Block tag values to friendly names.
 *
 * Used for building discriminated unions and for readable parser output.
 */
export interface Cta861DataBlockTypeMap {
  readonly RESERVED: {
    readonly string: 'RESERVED';
    readonly value: 0;
  };
  readonly AUDIO: {
    readonly string: 'AUDIO';
    readonly value: 1;
  };
  readonly VIDEO: {
    readonly string: 'VIDEO';
    readonly value: 2;
  };
  readonly VENDOR_SPECIFIC: {
    readonly string: 'VENDOR SPECIFIC';
    readonly value: 3;
  };
  readonly SPEAKER_ALLOCATION: {
    readonly string: 'SPEAKER ALLOCATION';
    readonly value: 4;
  };
  readonly EXTENDED_TAG: {
    readonly string: 'EXTENDED TAG';
    readonly value: 7;
  };
}

/**
 * Lookup map of CTA-861 "Extended Tag" values to friendly names.
 *
 * Extended tags are used inside the CTA-861 Extended Tag Data Block (tag 7) to
 * indicate what kind of payload follows (HDR, colorimetry, VRR, etc).
 */
export interface Cta861ExtendedDataBlockTypeMap {
  readonly VIDEO_CAPABILITY: {
    readonly string: 'VIDEO CAPABILITY';
    readonly value: 0;
  };
  readonly VENDOR_SPECIFIC_VIDEO: {
    readonly string: 'VENDOR SPECIFIC VIDEO';
    readonly value: 1;
  };
  readonly VESA_VIDEO_DISPLAY_DEVICE: {
    readonly string: 'VESA VIDEO DISPLAY DEVICE';
    readonly value: 2;
  };
  readonly VESA_VIDEO_TIMING_BLOCK: {
    readonly string: 'VESA VIDEO TIMING BLOCK';
    readonly value: 3;
  };
  readonly RESERVED_HDMI_VIDEO: {
    readonly string: 'RESERVED HDMI VIDEO';
    readonly value: 4;
  };
  readonly COLORIMETRY: {
    readonly string: 'COLORIMETRY';
    readonly value: 5;
  };
  readonly HDR_STATIC_METADATA: {
    readonly string: 'HDR STATIC METADATA';
    readonly value: 6;
  };
  readonly HDR_DYNAMIC_METADATA: {
    readonly string: 'HDR DYNAMIC METADATA';
    readonly value: 7;
  };
  readonly NATIVE_VIDEO_RESOLUTION: {
    readonly string: 'NATIVE VIDEO RESOLUTION';
    readonly value: 8;
  };
  readonly VIDEO_FORMAT_PREFERENCE: {
    readonly string: 'VIDEO FORMAT PREFERENCE';
    readonly value: 13;
  };
  readonly YCBCR420_VIDEO: {
    readonly string: 'YCBCR420 VIDEO DATA';
    readonly value: 14;
  };
  readonly YCBCR420_CAPABILITY_MAP: {
    readonly string: 'YCBCR420_CAPABILITY_MAP';
    readonly value: 15;
  };
  readonly MISC_AUDIO_FIELDS: {
    readonly string: 'MISC AUDIO FIELDS';
    readonly value: 16;
  };
  readonly VENDOR_SPECIFIC_AUDIO: {
    readonly string: 'VENDOR SPECIFIC AUDIO';
    readonly value: 17;
  };
  readonly HDMI_AUDIO: {
    readonly string: 'HDMI AUDIO';
    readonly value: 18;
  };
  readonly ROOM_CONFIGURATION: {
    readonly string: 'ROOM CONFIGURATION';
    readonly value: 19;
  };
  readonly SPEAKER_LOCATION: {
    readonly string: 'SPEAKER LOCATION';
    readonly value: 20;
  };
  readonly INFOFRAME_DATA: {
    readonly string: 'INFOFRAME DATA';
    readonly value: 32;
  };
  readonly PRODUCT_INFORMATION: {
    readonly string: 'PRODUCT INFORMATION';
    readonly value: 33;
  };
  readonly HDMI_FORUM_SCDB: {
    readonly string: 'HDMI FORUM SCDB';
    readonly value: 0x79;
  };
}

/**
 * Union of the known CTA-861 extended-tag descriptors in
 * {@link Cta861ExtendedDataBlockTypeMap}.
 */
export type ExtendedDataBlockType = ValueOf<Cta861ExtendedDataBlockTypeMap>;

/**
 * Human-friendly label for an Electro-Optical Transfer Function (EOTF).
 *
 * An EOTF is a non-linear formula used in displays (TVs, monitors) to convert
 * digital video signals into specific, linear light output (nits/brightness).
 *
 * It acts as the final step in the imaging chain, mapping encoded data to
 * actual brightness, particularly critical for HDR content
 * (e.g., SMPTE ST 2084/PQ).
 */
export type EotfLabel =
  | 'Traditional gamma - SDR luminance range'
  | 'Traditional gamma - HDR luminance range'
  | 'SMPTE ST2084 (PQ)'
  | 'Hybrid Log-Gamma (HLG)';

/** Human-friendly label for a static metadata descriptor. */
export type StaticMetaDescLabel = 'Static Metadata Type 1';

/**
 * CTA-861 Extended Tag Data Block (tag 7) from an EDID CTA extension.
 *
 * This type is a superset of fields used by several extended-tag payloads;
 * which fields are meaningful depends on {@link extendedTag}.
 */
export interface Cta861ExtendedTagBlock {
  tag: { string: 'EXTENDED TAG'; value: 7 };

  /**
   * Length of the Extended Tag Data Block payload in bytes (including the
   * 1-byte {@link extendedTag} code).
   */
  dataLength: number;

  /**
   * Identifies what kind of extended payload this is (HDR, colorimetry, VRR,
   * etc).
   */
  extendedTag?: ExtendedDataBlockType | Cta861UnknownExtendedBlockTypeValue;

  /** Human-readable parse error (when the payload is malformed). */
  error?: string;

  /** Supports selectable YCbCr quantization range (limited vs full). */
  supportsQuantizationRangeYCC?: boolean;

  /** Supports selectable RGB quantization range (limited vs full). */
  supportsQuantizationRangeRGB?: boolean;

  /**
   * Overscan/underscan behavior hint for the display's "preferred timing"
   * (typically PC-style formats).
   */
  overscanPT?: string;

  /** Overscan/underscan behavior hint for IT (video) formats. */
  overscanIT?: string;

  /** Overscan/underscan behavior hint for CE (consumer-electronics) formats. */
  overscanCE?: string;

  /** Supports QMS (Quick Media Switching) to reduce HDMI mode-change blanking. */
  supportsQMS?: boolean;

  /** Supports VRR (Variable Refresh Rate). */
  supportsVRR?: boolean;

  /** Supports "Cinema VRR" (VRR for film-rate content) when advertised. */
  supportsCinemaVRR?: boolean;

  /** Supports negative MRR (a VRR-related capability) when advertised. */
  supportsNegativeMRR?: boolean;

  /**
   * Supports FVA (Fast VActive / Quick Frame Transport), which can reduce
   * latency by shortening the transport time of the active video region.
   */
  supportsFVA?: boolean;

  /** Supports ALLM (Auto Low Latency Mode). */
  supportsALLM?: boolean;

  /** Advertises BT.2020 colorimetry support for RGB input. */
  supportsBT2020RGB?: boolean;

  /** Advertises BT.2020 colorimetry support for YCbCr input. */
  supportsBT2020YCC?: boolean;

  /** Advertises BT.2020 constant-luminance (cYCC) colorimetry support. */
  supportsBT2020cYCC?: boolean;

  /** Advertises Adobe RGB colorimetry support. */
  supportsAdobeRGB?: boolean;

  /** Advertises Adobe YCC 601 colorimetry support. */
  supportsAdobeYCC601?: boolean;

  /** Advertises sYCC601 colorimetry support. */
  supportssYCC601?: boolean;

  /** Advertises xvYCC709 colorimetry support. */
  supportsxvYCC709?: boolean;

  /** Advertises xvYCC601 colorimetry support. */
  supportsxvYCC601?: boolean;

  /** Gamut Metadata (MD3) support flag (legacy/rarely used). */
  gamutMD3?: number;

  /** Gamut Metadata (MD2) support flag (legacy/rarely used). */
  gamutMD2?: number;

  /** Gamut Metadata (MD1) support flag (legacy/rarely used). */
  gamutMD1?: number;

  /** Gamut Metadata (MD0) support flag (legacy/rarely used). */
  gamutMD0?: number;

  /** Supports ICtCp color encoding (used by BT.2100 HDR workflows). */
  supportsICtCp?: boolean;

  /** Supports dynamic HDR metadata signaling for SMPTE ST 2094-40. */
  supportsST2094_40?: boolean;

  /** Supports dynamic HDR metadata signaling for SMPTE ST 2094-10. */
  supportsST2094_10?: boolean;

  /** Advertises BT.2100 ICtCp (HDR) colorimetry support. */
  supportsBT2100ICtCp?: boolean;

  /**
   * IEEE OUI for a CTA Vendor-Specific Video Data Block payload
   * (extended tag `0x01`), when present.
   */
  vendorSpecificVideoOui?: number;

  /**
   * Indicates support for HDR10, inferred from CTA HDR Static Metadata:
   * PQ EOTF + Static Metadata Type 1 descriptor.
   */
  supportsHDR10?: boolean;

  /**
   * Indicates support for HDR10+, identified via Vendor-Specific Video Data
   * Block OUI `0x90848b` (HDR10+ Technologies).
   */
  supportsHDR10Plus?: boolean;

  /**
   * Indicates Dolby Vision signaling was detected from a Dolby OUI
   * (`0x00d046`) vendor-specific video payload.
   *
   * A display can advertise support for Dolby Vision in two different places:
   * the {@link Cta861ExtendedTagBlock} and
   * {@link Cta861VendorBlock.supportsDolbyVision}.
   */
  supportsDolbyVision?: boolean;

  /**
   * Video modes that are only supported when using YCbCr 4:2:0 chroma
   * subsampling (a bandwidth-saving mode used for high-res/high-refresh
   * timings).
   */
  YCbCr420OnlyShortVideoDescriptors?: Cta861ShortVideoDescriptor[];

  /**
   * Video modes that can optionally be sent as YCbCr 4:2:0.
   *
   * This is typically aligned to the most recent Video Data Block and may
   * include `undefined` entries where a corresponding VIC is not 4:2:0-capable.
   */
  YCbCr420CapableShortVideoDescriptors?: Array<
    Cta861ShortVideoDescriptor | undefined
  >;

  /** HDR transfer functions (EOTFs) the display claims it can handle (PQ, HLG, etc). */
  supportedEOTFs?: EotfLabel[];

  /** HDR static metadata types the display understands (e.g. HDR10/CTA Type 1). */
  supportedStaticMetadataDescriptors?: StaticMetaDescLabel[];

  /**
   * Static HDR metadata hint: desired maximum content luminance (raw CTA-861
   * code, not nits).
   */
  desiredContentMaxLuminanceCode?: number;

  /** Desired maximum content luminance converted to cd/m^2. */
  desiredContentMaxLuminanceCdPerM2?: number;

  /**
   * Static HDR metadata hint: desired maximum frame-average luminance (raw
   * CTA-861 code, not nits).
   */
  desiredContentMaxFrameAverageLuminanceCode?: number;

  /** Desired maximum frame-average luminance converted to cd/m^2. */
  desiredContentMaxFrameAverageLuminanceCdPerM2?: number;

  /**
   * Static HDR metadata hint: desired minimum content luminance (raw CTA-861
   * code, not nits).
   */
  desiredContentMinLuminanceCode?: number;

  /** Desired minimum content luminance converted to cd/m^2. */
  desiredContentMinLuminanceCdPerM2?: number;

  /** Dynamic HDR metadata standards the display advertises support for. */
  supportedDynamicMetadataTypes?: Array<
    | 'SMPTE ST 2094-10'
    | 'SMPTE ST 2094-20'
    | 'SMPTE ST 2094-30'
    | 'SMPTE ST 2094-40'
  >;

  /** Raw metadata type ID for a Dynamic HDR Metadata block payload. */
  dynamicHdrMetadataTypeId?: number;

  /** Raw metadata version number for a Dynamic HDR Metadata block payload. */
  dynamicHdrMetadataVersionNumber?: number;

  /**
   * Raw CTA-861 video format preference ordering, used to express which formats
   * should be chosen first when multiple are available.
   */
  videoFormatPreferences?: Cta861VideoFormatPreference[];

  /** Number of speakers indicated by the Room Configuration block (when present). */
  speakerCount?: number;

  /** Room type code from CTA-861 Room Configuration (used for immersive audio layouts). */
  roomTypeCode?: number;

  /** Human-friendly room type label derived from {@link roomTypeCode}. */
  roomTypeString?: string;

  /** Decoded HDMI Forum feature flags when the HDMI Forum SCDB payload is present. */
  hdmiForumFeatures?: Cta861HdmiForumFeatures;

  /** HDMI Forum SCDB version (raw byte value). */
  hfSCDBVersion?: number;

  /** Maximum TMDS character rate (in MHz, 5 MHz steps) from HDMI Forum SCDB. */
  maxTMDSCharacterRateMhz?: number;

  /** Maximum Fixed Rate Link (FRL) capability, as a human-friendly string. */
  maxFixedRateLink?: string;

  /** Minimum VRR refresh rate in Hz, when advertised via HDMI Forum SCDB. */
  vrrMinHz?: number;

  /** Maximum VRR refresh rate in Hz, when advertised via HDMI Forum SCDB. */
  vrrMaxHz?: number;
}

/**
 * Union of all CTA-861 Data Block shapes currently modeled by this parser.
 */
export type AnyCta861DataBlock =
  | Cta861ReservedBlock
  | Cta861AudioBlock
  | Cta861VideoBlock
  | Cta861VendorBlock
  | Cta861SpeakerBlock
  | Cta861ExtendedTagBlock
  | DisplayId.Cta861DisplayIdChildBlock;

/**
 * Known IEEE OUI values used in CTA-861 Vendor Specific Data Blocks.
 *
 * The OUI helps identify which vendor-defined payload format is present
 * (commonly HDMI Licensing and/or the HDMI Forum).
 */
export interface IeeeOuiTypeMap {
  readonly HDMI14: {
    readonly string: 'HDMI14';
    readonly value: 0x000c03;
  };
  // TODO(acdvorak): Why are there two duplicate values?
  readonly HDMI20: {
    readonly string: 'HDMI20';
    readonly value: 0xc45dd8;
  };
  // TODO(acdvorak): Why are there two duplicate values?
  readonly HDMI_FORUM: {
    readonly string: 'HDMI FORUM';
    readonly value: 0xc45dd8;
  };
  readonly HDR10_PLUS: {
    readonly string: 'HDR10 PLUS';
    readonly value: 0x90848b;
  };
  readonly DOLBY_VISION: {
    readonly string: 'DOLBY VISION';
    readonly value: 0x00d046;
  };
  readonly AMD: {
    readonly string: 'AMD';
    readonly value: 0x00001a;
  };
}
