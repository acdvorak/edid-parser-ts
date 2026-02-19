import { liposuction } from '../../util/liposuction';
import { isTruthy } from '../../util/truthy';
import type {
  ColorChannelBitDepth,
  DisplayIdExtensionData,
  DisplayIdPrimaryUseCaseLabel,
  DisplayIdProductTypeLabel,
  ParsedEdid,
} from '../edid';

import { Stereo3dSupportEnum } from './common';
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
  panelTechnology?: PanelTechKind;
  hasIntegratedSpeakers: boolean;

  horizontalImageSizeMm?: number;
  verticalImageSizeMm?: number;

  nativeHorizontalPixelCount?: number;
  nativeVerticalPixelCount?: number;

  nativeColorChannelBitDepth?: ColorChannelBitDepth;

  nativeLuminance: {
    minCdM2?: number;
    /** Full coverage */
    maxFullCdM2?: number;
    /** 10% rectangle */
    max10PctCdM2?: number;
  };

  /** 1.00..3.54 (nominally) */
  nativeGammaEotf?: number;

  chromaticity: {
    primary1?: Chromaticity;
    primary2?: Chromaticity;
    primary3?: Chromaticity;
    whitePoint?: Chromaticity;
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

// TODO(acdvorak): Refactor this value
const DISPLAYID_EXTENSION_TAG = 0x70;

function getDisplayIdBlocks(parsed: ParsedEdid): DisplayIdExtensionData[] {
  return parsed.extensions
    .filter((ext) => {
      return ext.extTagByte === DISPLAYID_EXTENSION_TAG;
    })
    .map((ext) => ext.displayId)
    .filter(isTruthy);
}

function knownOrUndefined<T extends string>(
  value: T | undefined,
): Known<T> | undefined {
  if (
    value === undefined ||
    value === 'not_defined' ||
    value === 'not_specified' ||
    value === 'unknown' ||
    value.startsWith('reserved')
  ) {
    return undefined;
  }

  return value as Known<T>;
}

function toColorChannelBitDepth(
  value: string | undefined,
): ColorChannelBitDepth | undefined {
  switch (value) {
    case 'bpc_8':
      return 8;
    case 'bpc_10':
      return 10;
    case 'bpc_12':
      return 12;
    case 'bpc_16':
      return 16;
    default:
      return undefined;
  }
}

function addRgbOr444ColorDepths(
  target: Set<ColorChannelBitDepth>,
  source:
    | {
        bpc8: boolean;
        bpc10: boolean;
        bpc12: boolean;
        bpc16: boolean;
      }
    | undefined,
): void {
  if (source === undefined) {
    return;
  }

  if (source.bpc8) {
    target.add(8);
  }
  if (source.bpc10) {
    target.add(10);
  }
  if (source.bpc12) {
    target.add(12);
  }
  if (source.bpc16) {
    target.add(16);
  }
}

function add422Or420ColorDepths(
  target: Set<ColorChannelBitDepth>,
  source:
    | {
        bpc8: boolean;
        bpc10: boolean;
        bpc12: boolean;
        bpc16: boolean;
      }
    | undefined,
): void {
  if (source === undefined) {
    return;
  }

  if (source.bpc8) {
    target.add(8);
  }
  if (source.bpc10) {
    target.add(10);
  }
  if (source.bpc12) {
    target.add(12);
  }
  if (source.bpc16) {
    target.add(16);
  }
}

function toStereo3dSupportKind(
  value: Stereo3dSupportEnum,
): Stereo3dSupportKind | undefined {
  return knownOrUndefined(
    Stereo3dSupportEnum[value] as keyof typeof Stereo3dSupportEnum | undefined,
  );
}

function toVersion(major: number, minor: number): number | undefined {
  if (
    !Number.isFinite(major) ||
    !Number.isFinite(minor) ||
    major < 0 ||
    minor < 0
  ) {
    return undefined;
  }

  return major + minor / 10;
}

function timingKey(timing: AggregateTiming): string {
  return [
    timing.horizontalActivePixels,
    timing.verticalActiveLines,
    timing.refreshRateHz ?? '',
    timing.aspectRatio ?? '',
    timing.algorithm ?? '',
    timing.isPreferred === true ? 1 : 0,
    timing.isInterlaced === false ? 0 : '',
    timing.supportsVideoOptimizedRefreshRate === true ? 1 : 0,
    timing.stereo3dSupport ?? '',
  ].join('|');
}

export function aggregateDisplayIdData(
  parsed: ParsedEdid,
): AggregateDisplayIdData {
  const aggregate: AggregateDisplayIdData = {
    adaptiveSync: {
      minRefreshRatesHz: [],
      maxRefreshRatesHz: [],
    },

    displayParameters: {
      panelTechnology: undefined,
      hasIntegratedSpeakers: false,

      horizontalImageSizeMm: undefined,
      verticalImageSizeMm: undefined,

      nativeHorizontalPixelCount: undefined,
      nativeVerticalPixelCount: undefined,

      nativeColorChannelBitDepth: undefined,

      nativeLuminance: {
        minCdM2: undefined,
        /** Full coverage */
        maxFullCdM2: undefined,
        /** 10% rectangle */
        max10PctCdM2: undefined,
      },

      /** 1.00..3.54 (nominally) */
      nativeGammaEotf: undefined,

      chromaticity: {
        primary1: undefined,
        primary2: undefined,
        primary3: undefined,
        whitePoint: undefined,
      },
    },

    hardwareInterfaceFeatures: {
      colorChannelBitDepths: {
        rgb: [],
        yCbCr420: [],
        yCbCr422: [],
        yCbCr444: [],
      },
      contentProtections: [],
      physicalInterfaces: [],
    },

    productId: {
      ouiString: undefined,
      manufactureYear: undefined,
      manufactureWeek: undefined,
      productIdCodeLe: undefined,
      productNameAscii: undefined,
      serialNumberLe: undefined,
      productType: undefined,
      primaryUseCase: undefined,
    },

    softwareInterfaceFeatures: {
      colorSpaces: undefined,
      eotfs: undefined,
      colorSpaceEotfCombos: undefined,
      colorChannelBitDepths: {
        rgb: undefined,
        yCbCr420: undefined,
        yCbCr422: undefined,
        yCbCr444: undefined,
      },
    },

    timings: [],
  };

  const minRefreshRatesHz = new Set<number>();
  const maxRefreshRatesHz = new Set<number>();

  const hwRgbDepths = new Set<ColorChannelBitDepth>();
  const hwYCbCr422Depths = new Set<ColorChannelBitDepth>();
  const hwYCbCr444Depths = new Set<ColorChannelBitDepth>();
  const hwPhysicalInterfaceKeys = new Set<string>();
  const hwContentProtectionKeys = new Set<string>();

  const swRgbDepths = new Set<ColorChannelBitDepth>();
  const swYCbCr420Depths = new Set<ColorChannelBitDepth>();
  const swYCbCr422Depths = new Set<ColorChannelBitDepth>();
  const swYCbCr444Depths = new Set<ColorChannelBitDepth>();
  const swColorSpaces = new Set<ColorSpaceKind>();
  const swEotfs = new Set<EotfKind>();
  const swColorSpaceEotfCombos = new Set<ColorSpaceEotfComboKind>();

  const timingKeys = new Set<string>();
  const addTiming = (timing: AggregateTiming): void => {
    const key = timingKey(timing);
    if (timingKeys.has(key)) {
      return;
    }

    timingKeys.add(key);
    aggregate.timings?.push(timing);
  };

  const dids: DisplayIdExtensionData[] = getDisplayIdBlocks(parsed);

  for (const did of dids) {
    if (
      did.displayProductTypeLabel !== undefined &&
      did.displayProductTypeLabel !== 'no_product_type'
    ) {
      aggregate.productId!.productType ??= did.displayProductTypeLabel;
    }
    if (did.primaryUseCaseLabel !== undefined) {
      aggregate.productId!.primaryUseCase ??= did.primaryUseCaseLabel;
    }

    for (const dataBlock of did.dataBlocks) {
      switch (dataBlock.kind) {
        case 'adaptive_sync':
          for (const descriptor of dataBlock.descriptors) {
            if (descriptor.minRefreshRateHz > 0) {
              minRefreshRatesHz.add(descriptor.minRefreshRateHz);
            }
            if (descriptor.maxRefreshRateHz > 0) {
              maxRefreshRatesHz.add(descriptor.maxRefreshRateHz);
            }
          }
          break;

        case 'display_parameters': {
          const panelTech = knownOrUndefined(dataBlock.displayDeviceTechnology.name);
          if (panelTech !== undefined) {
            aggregate.displayParameters!.panelTechnology ??= panelTech;
          }

          aggregate.displayParameters!.hasIntegratedSpeakers ||=
            dataBlock.audioSpeakersIntegrated;

          if (
            aggregate.displayParameters!.horizontalImageSizeMm === undefined &&
            dataBlock.horizontalImageSizeMm !== null
          ) {
            aggregate.displayParameters!.horizontalImageSizeMm =
              dataBlock.horizontalImageSizeMm;
          }
          if (
            aggregate.displayParameters!.verticalImageSizeMm === undefined &&
            dataBlock.verticalImageSizeMm !== null
          ) {
            aggregate.displayParameters!.verticalImageSizeMm =
              dataBlock.verticalImageSizeMm;
          }
          if (
            aggregate.displayParameters!.nativeHorizontalPixelCount === undefined &&
            dataBlock.nativeHorizontalPixelCount !== null
          ) {
            aggregate.displayParameters!.nativeHorizontalPixelCount =
              dataBlock.nativeHorizontalPixelCount;
          }
          if (
            aggregate.displayParameters!.nativeVerticalPixelCount === undefined &&
            dataBlock.nativeVerticalPixelCount !== null
          ) {
            aggregate.displayParameters!.nativeVerticalPixelCount =
              dataBlock.nativeVerticalPixelCount;
          }

          const nativeColorDepth = toColorChannelBitDepth(
            dataBlock.nativeColorDepth.name,
          );
          if (nativeColorDepth !== undefined) {
            aggregate.displayParameters!.nativeColorChannelBitDepth ??=
              nativeColorDepth;
          }

          if (
            aggregate.displayParameters!.nativeLuminance.minCdM2 === undefined &&
            dataBlock.nativeMinLuminance.cdM2 !== null
          ) {
            aggregate.displayParameters!.nativeLuminance.minCdM2 =
              dataBlock.nativeMinLuminance.cdM2;
          }
          if (
            aggregate.displayParameters!.nativeLuminance.maxFullCdM2 ===
              undefined &&
            dataBlock.nativeMaxLuminanceFullCoverage.cdM2 !== null
          ) {
            aggregate.displayParameters!.nativeLuminance.maxFullCdM2 =
              dataBlock.nativeMaxLuminanceFullCoverage.cdM2;
          }
          if (
            aggregate.displayParameters!.nativeLuminance.max10PctCdM2 ===
              undefined &&
            dataBlock.nativeMaxLuminance10PercentRect.cdM2 !== null
          ) {
            aggregate.displayParameters!.nativeLuminance.max10PctCdM2 =
              dataBlock.nativeMaxLuminance10PercentRect.cdM2;
          }
          if (
            aggregate.displayParameters!.nativeGammaEotf === undefined &&
            dataBlock.nativeGammaEotf.gamma !== null
          ) {
            aggregate.displayParameters!.nativeGammaEotf =
              dataBlock.nativeGammaEotf.gamma;
          }

          aggregate.displayParameters!.chromaticity.primary1 ??= dataBlock.primary1;
          aggregate.displayParameters!.chromaticity.primary2 ??= dataBlock.primary2;
          aggregate.displayParameters!.chromaticity.primary3 ??= dataBlock.primary3;
          aggregate.displayParameters!.chromaticity.whitePoint ??=
            dataBlock.whitePoint;
          break;
        }

        case 'display_interface': {
          const physicalKind = knownOrUndefined(dataBlock.physicalInterfaceType.name);
          const physicalVersion = toVersion(
            dataBlock.interfaceStandardVersion,
            dataBlock.interfaceStandardRevision,
          );
          if (physicalKind !== undefined || physicalVersion !== undefined) {
            const key = `${physicalKind ?? ''}|${physicalVersion ?? ''}`;
            if (!hwPhysicalInterfaceKeys.has(key)) {
              hwPhysicalInterfaceKeys.add(key);
              aggregate.hardwareInterfaceFeatures!.physicalInterfaces?.push({
                kind: physicalKind,
                version: physicalVersion,
              });
            }
          }

          const contentProtectionKind = knownOrUndefined(
            dataBlock.contentProtectionScheme.name,
          );
          const contentProtectionVersion = toVersion(
            dataBlock.contentProtectionStandardVersion,
            dataBlock.contentProtectionStandardRevision,
          );
          if (
            contentProtectionKind !== undefined ||
            contentProtectionVersion !== undefined
          ) {
            const key = `${contentProtectionKind ?? ''}|${contentProtectionVersion ?? ''}`;
            if (!hwContentProtectionKeys.has(key)) {
              hwContentProtectionKeys.add(key);
              aggregate.hardwareInterfaceFeatures!.contentProtections?.push({
                kind: contentProtectionKind,
                version: contentProtectionVersion,
              });
            }
          }

          addRgbOr444ColorDepths(hwRgbDepths, dataBlock.colorDepthRgb);
          addRgbOr444ColorDepths(hwYCbCr444Depths, dataBlock.colorDepthYcbcr444);
          add422Or420ColorDepths(hwYCbCr422Depths, dataBlock.colorDepthYcbcr422);
          break;
        }

        case 'product_identification':
          aggregate.productId!.ouiString ??= dataBlock.ouiString;
          aggregate.productId!.manufactureYear ??= dataBlock.manufactureYear;
          aggregate.productId!.manufactureWeek ??= dataBlock.manufactureWeek;
          aggregate.productId!.productIdCodeLe ??= dataBlock.productIdCodeLe;
          aggregate.productId!.productNameAscii ??= dataBlock.productNameAscii;
          aggregate.productId!.serialNumberLe ??= dataBlock.serialNumberLe;
          break;

        case 'display_interface_features':
          addRgbOr444ColorDepths(swRgbDepths, dataBlock.rgbColorDepth.rgbOr444);
          addRgbOr444ColorDepths(
            swYCbCr444Depths,
            dataBlock.ycbcr444ColorDepth.rgbOr444,
          );
          add422Or420ColorDepths(
            swYCbCr422Depths,
            dataBlock.ycbcr422ColorDepth.ycbcr422Or420,
          );
          add422Or420ColorDepths(
            swYCbCr420Depths,
            dataBlock.ycbcr420ColorDepth.ycbcr422Or420,
          );

          if (dataBlock.standardColorSpaceEotfCombo1.srgb) {
            swColorSpaceEotfCombos.add('srgb');
            swColorSpaces.add('srgb');
            swEotfs.add('srgb');
          }
          if (dataBlock.standardColorSpaceEotfCombo1.bt_601) {
            swColorSpaceEotfCombos.add('bt_601');
            swColorSpaces.add('bt_601');
            swEotfs.add('bt_601');
          }
          if (dataBlock.standardColorSpaceEotfCombo1.bt_709_bt_1886) {
            swColorSpaceEotfCombos.add('bt_709_bt_1886');
            swColorSpaces.add('bt_709');
            swEotfs.add('bt_1886_for_bt_709');
          }
          if (dataBlock.standardColorSpaceEotfCombo1.adobe_rgb) {
            swColorSpaceEotfCombos.add('adobe_rgb');
            swColorSpaces.add('adobe_rgb');
            swEotfs.add('adobe_rgb');
          }
          if (dataBlock.standardColorSpaceEotfCombo1.dci_p3) {
            swColorSpaceEotfCombos.add('dci_p3');
            swColorSpaces.add('dci_p3');
            swEotfs.add('dci_p3');
          }
          if (dataBlock.standardColorSpaceEotfCombo1.bt_2020) {
            swColorSpaceEotfCombos.add('bt_2020');
            swColorSpaces.add('bt_2020');
            swEotfs.add('bt_2020');
          }
          if (dataBlock.standardColorSpaceEotfCombo1.bt_2020_st_2084) {
            swColorSpaceEotfCombos.add('bt_2020_st_2084');
            swColorSpaces.add('bt_2020');
            swEotfs.add('st_2084');
          }

          for (const combo of dataBlock.additionalCombinations) {
            const colorSpace = knownOrUndefined(combo.colorSpace.name);
            if (colorSpace !== undefined) {
              swColorSpaces.add(colorSpace);
            }

            const eotf = knownOrUndefined(combo.eotf.name);
            if (eotf !== undefined) {
              swEotfs.add(eotf);
            }
          }
          break;

        case 'type_1_detailed_timing':
          for (const descriptor of dataBlock.descriptors) {
            addTiming({
              aspectRatio: descriptor.flags.aspectRatioTag.value,
              isPreferred: descriptor.flags.isPreferred,
              isInterlaced: descriptor.flags.isInterlaced ? undefined : false,
              horizontalActivePixels: descriptor.horizontalActivePixels,
              verticalActiveLines: descriptor.verticalActiveLines,
              stereo3dSupport: toStereo3dSupportKind(
                descriptor.flags.stereoSupport,
              ),
            });
          }
          break;

        case 'type_2_detailed_timing':
          for (const descriptor of dataBlock.descriptors) {
            addTiming({
              isPreferred: descriptor.flags.isPreferred,
              isInterlaced: descriptor.flags.isInterlaced ? undefined : false,
              horizontalActivePixels: descriptor.horizontalActivePixels,
              verticalActiveLines: descriptor.verticalActiveLines,
              stereo3dSupport: knownOrUndefined(descriptor.flags.stereoSupport.name),
            });
          }
          break;

        case 'type_5_short_timing':
          for (const descriptor of dataBlock.descriptors) {
            addTiming({
              isPreferred: descriptor.options.isPreferred,
              horizontalActivePixels: descriptor.horizontalActivePixels,
              verticalActiveLines: descriptor.verticalActiveLines,
              refreshRateHz: descriptor.refreshRateHz,
              stereo3dSupport: toStereo3dSupportKind(descriptor.options.stereoSupport),
            });
          }
          break;

        case 'type_6_detailed_timing':
          for (const descriptor of dataBlock.descriptors) {
            addTiming({
              isPreferred: descriptor.flags.isPreferred,
              isInterlaced: descriptor.flags.isInterlaced ? undefined : false,
              horizontalActivePixels: descriptor.horizontalActivePixels,
              verticalActiveLines: descriptor.verticalActiveLines,
              stereo3dSupport: toStereo3dSupportKind(descriptor.flags.stereoSupport),
            });
          }
          break;

        case 'type_7_detailed_timing':
          for (const descriptor of dataBlock.descriptors) {
            addTiming({
              aspectRatio: descriptor.aspectRatio,
              isPreferred: descriptor.isPreferred,
              isInterlaced: descriptor.isInterlaced ? undefined : false,
              horizontalActivePixels: descriptor.horizontalActivePixels,
              verticalActiveLines: descriptor.verticalActiveLines,
              stereo3dSupport: knownOrUndefined(descriptor.stereo3dSupport.name),
            });
          }
          break;

        case 'type_9_timing_formula':
          for (const descriptor of dataBlock.descriptors) {
            addTiming({
              algorithm: knownOrUndefined(descriptor.algorithm.name),
              horizontalActivePixels: descriptor.horizontalActivePixels,
              verticalActiveLines: descriptor.verticalActiveLines,
              refreshRateHz: descriptor.refreshRateHz,
              supportsVideoOptimizedRefreshRate:
                descriptor.supportsVideoOptimizedRefreshRate,
              stereo3dSupport: knownOrUndefined(descriptor.stereo3dSupport.name),
            });
          }
          break;

        default:
          break;
      }
    }
  }

  aggregate.adaptiveSync!.minRefreshRatesHz = [...minRefreshRatesHz].sort(
    (a, b) => a - b,
  );
  aggregate.adaptiveSync!.maxRefreshRatesHz = [...maxRefreshRatesHz].sort(
    (a, b) => a - b,
  );

  aggregate.hardwareInterfaceFeatures!.colorChannelBitDepths!.rgb = [
    ...hwRgbDepths,
  ].sort((a, b) => a - b);
  aggregate.hardwareInterfaceFeatures!.colorChannelBitDepths!.yCbCr422 = [
    ...hwYCbCr422Depths,
  ].sort((a, b) => a - b);
  aggregate.hardwareInterfaceFeatures!.colorChannelBitDepths!.yCbCr444 = [
    ...hwYCbCr444Depths,
  ].sort((a, b) => a - b);

  aggregate.softwareInterfaceFeatures!.colorSpaces =
    swColorSpaces.size > 0 ? [...swColorSpaces].sort() : undefined;
  aggregate.softwareInterfaceFeatures!.eotfs =
    swEotfs.size > 0 ? [...swEotfs].sort() : undefined;
  aggregate.softwareInterfaceFeatures!.colorSpaceEotfCombos =
    swColorSpaceEotfCombos.size > 0
      ? [...swColorSpaceEotfCombos].sort()
      : undefined;
  aggregate.softwareInterfaceFeatures!.colorChannelBitDepths!.rgb =
    swRgbDepths.size > 0 ? [...swRgbDepths].sort((a, b) => a - b) : undefined;
  aggregate.softwareInterfaceFeatures!.colorChannelBitDepths!.yCbCr420 =
    swYCbCr420Depths.size > 0
      ? [...swYCbCr420Depths].sort((a, b) => a - b)
      : undefined;
  aggregate.softwareInterfaceFeatures!.colorChannelBitDepths!.yCbCr422 =
    swYCbCr422Depths.size > 0
      ? [...swYCbCr422Depths].sort((a, b) => a - b)
      : undefined;
  aggregate.softwareInterfaceFeatures!.colorChannelBitDepths!.yCbCr444 =
    swYCbCr444Depths.size > 0
      ? [...swYCbCr444Depths].sort((a, b) => a - b)
      : undefined;

  return liposuction(aggregate, { removeEmptyArrays: true });
}
