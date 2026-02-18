import type {
  ColorChannelBitDepth,
  DisplayIdPrimaryUseCaseLabel,
  DisplayIdProductTypeLabel,
} from '../edid';

import type { Stereo3dSupportEnum } from './common';
import type {
  ContentProtectionSchemeEnum,
  PhysicalInterfaceTypeEnum,
} from './display-interface-block';
import type {
  SupportedInterfaceColorSpaceNibbleEnum,
  SupportedInterfaceEotfNibbleEnum,
  SupportedStandardColorSpaceEotfCombination1,
} from './display-interface-features-block';
import type {
  Chromaticity,
  DeviceTechnologyEnum,
} from './display-params-block';
import type { TimingFormulaAlgorithmEnum } from './type-9-timing-formula';

export type Known<T extends string> = Exclude<
  T,
  `reserved${string}` | 'not_defined' | 'not_specified' | 'unknown'
> &
  Lowercase<string>;

export type PhysicalInterfaceTypeKind = Known<
  keyof typeof PhysicalInterfaceTypeEnum
>;

export type ContentProtectionSchemeKind = Known<
  keyof typeof ContentProtectionSchemeEnum
>;

// TODO(acdvorak): Clarify distinction between color space, EOTF, COMBINATIONS, etc.
export type ColorSpaceKind = Known<
  keyof typeof SupportedInterfaceColorSpaceNibbleEnum
>;

export type EotfKind = Known<keyof typeof SupportedInterfaceEotfNibbleEnum>;

export type ColorSpaceEotfComboKind = Known<
  keyof SupportedStandardColorSpaceEotfCombination1
>;

export type PanelTechKind = Known<keyof typeof DeviceTechnologyEnum>;

export type TimingFormulaAlgorithmKind = Known<
  keyof typeof TimingFormulaAlgorithmEnum
>;

export type Stereo3dSupportKind = Known<keyof typeof Stereo3dSupportEnum>;

export interface PhysicalInterface {
  kind?: PhysicalInterfaceTypeKind;
  /** @example 1.4 (DisplayPort) */
  version?: number;
}

export interface ContentProtection {
  kind?: ContentProtectionSchemeKind;
  /** @example 2.0 (HDCP) */
  version?: number;
}

export interface AggregateAdaptiveSync {
  minRefreshRatesHz?: number[];
  maxRefreshRatesHz?: number[];
}

export interface AggregateHardwareInterfaceFeatures {
  physicalInterfaces?: PhysicalInterface[];
  contentProtections?: ContentProtection[];
  colorChannelBitDepths?: {
    rgb?: ColorChannelBitDepth[];
    yCbCr420?: ColorChannelBitDepth[];
    yCbCr422?: ColorChannelBitDepth[];
    yCbCr444?: ColorChannelBitDepth[];
  };
}

export interface AggregateSoftwareInterfaceFeatures {
  // TODO(acdvorak): Clarify correct nomenclature and values
  colorSpaces?: ColorSpaceKind[];
  eotfs?: EotfKind[];
  colorSpaceEotfCombos?: ColorSpaceEotfComboKind[];
  colorChannelBitDepths?: {
    rgb?: ColorChannelBitDepth[];
    yCbCr420?: ColorChannelBitDepth[];
    yCbCr422?: ColorChannelBitDepth[];
    yCbCr444?: ColorChannelBitDepth[];
  };
}

export interface AggregateDisplayParameters {
  panelTechnology: PanelTechKind;
  hasIntegratedSpeakers: boolean;

  horizontalImageSizeMm?: number;
  verticalImageSizeMm?: number;

  nativeHorizontalPixelCount?: number;
  nativeVerticalPixelCount?: number;

  nativeColorChannelBitDepth: ColorChannelBitDepth;

  nativeLuminance: {
    minCdM2: number;
    /** Full coverage */
    maxFullCdM2: number;
    /** 10% rectangle */
    max10PctCdM2: number;
  };

  /** 1.00..3.54 (nominally) */
  nativeGammaEotf: number;

  chromaticity: {
    primary1: Chromaticity;
    primary2: Chromaticity;
    primary3: Chromaticity;
    whitePoint: Chromaticity;
  };
}

export interface AggregateProductId {
  ouiString?: string;
  manufactureYear?: number;
  manufactureWeek?: number;
  productIdCodeLe?: number;
  productNameAscii?: string;
  serialNumberLe?: number;
  productType?: DisplayIdProductTypeLabel;
  primaryUseCase?: DisplayIdPrimaryUseCaseLabel;
}

export interface AggregateTiming {
  // TODO(acdvorak): Use enum type for known values.
  aspectRatio?: number;
  /** "Type 9 Timing Formula" only. */
  algorithm?: TimingFormulaAlgorithmKind;
  isPreferred?: boolean;
  isInterlaced?: false;
  horizontalActivePixels: number;
  verticalActiveLines: number;
  refreshRateHz?: number;
  supportsVideoOptimizedRefreshRate?: boolean;
  stereo3dSupport?: Stereo3dSupportKind;
}

export interface AggregateDisplayIdData {
  adaptiveSync?: AggregateAdaptiveSync;

  hardwareInterfaceFeatures?: AggregateHardwareInterfaceFeatures;
  softwareInterfaceFeatures?: AggregateSoftwareInterfaceFeatures;

  /**
   * Displays should only have 1 of these blocks, but EDIDs frequently contain
   * multiple identical (duplicate) blocks.
   */
  displayParameters?: AggregateDisplayParameters;

  /**
   * Displays should only have 1 of these blocks, but EDIDs frequently contain
   * multiple identical (duplicate) blocks.
   */
  productId?: AggregateProductId;

  timings?: AggregateTiming[];
}
