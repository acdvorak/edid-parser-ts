import { glob, readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import _ from 'lodash';
import { sortJsonc } from 'sort-jsonc';
import type { Entries, Tagged } from 'type-fest';

import type {
  ProductIdBlock,
  Type1DetailedTimingDescriptor,
  Type2DetailedTimingDescriptor,
  Type3ShortTimingDescriptor,
  Type4ShortTimingDescriptor,
  Type5ShortTimingDescriptor,
  Type6DetailedTimingDescriptor,
  Type7DetailedTimingDescriptor,
  Type8EnumeratedTimingBlock,
  Type9FormulaTimingDescriptor,
} from '../parser/displayid';
import type { DisplayIdExtensionData, ParsedEdid } from '../parser/edid/index';
import { parseEdid } from '../parser/edid/parse-edid';
import { nukeBytes } from '../util/bytes';
import { ascending } from '../util/sort';
import { insensitive } from '../util/strings';
import { isTruthy } from '../util/truthy';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(SCRIPT_DIR, '../../');

// TODO(acdvorak): Refactor this value
const DISPLAYID_EXTENSION_TAG = 0x70;

type RelativeFilePath = Tagged<string, 'RelativeFilePath'>;

interface EdidVisitor {
  visit(parsed: ParsedEdid, relativePath: RelativeFilePath): void;
  printAggregateValues(): void;
}

function getDisplayIdBlocks(parsed: ParsedEdid): DisplayIdExtensionData[] {
  return parsed.extensions
    .filter((ext) => {
      return ext.extTagByte === DISPLAYID_EXTENSION_TAG;
    })
    .map((ext) => ext.displayId)
    .filter(isTruthy);
}

class DisplayIdLargestBytesVisitor implements EdidVisitor {
  private readonly v11_all = new Map<RelativeFilePath, ParsedEdid>();
  private readonly v12_all = new Map<RelativeFilePath, ParsedEdid>();
  private readonly v13_all = new Map<RelativeFilePath, ParsedEdid>();
  private readonly v20_all = new Map<RelativeFilePath, ParsedEdid>();

  visit(parsed: ParsedEdid, relativePath: RelativeFilePath): void {
    // Skip Samsung for now
    if (
      parsed.vendorInfo.goodName === 'Samsung' ||
      parsed.vendorInfo.goodName === 'Goldstar'
    ) {
      return;
    }

    if (parsed.featureSupport.displayIdVersion === 1.1) {
      this.v11_all.set(relativePath, parsed);
    }
    if (parsed.featureSupport.displayIdVersion === 1.2) {
      this.v12_all.set(relativePath, parsed);
    }
    if (parsed.featureSupport.displayIdVersion === 1.3) {
      this.v13_all.set(relativePath, parsed);
    }
    if (parsed.featureSupport.displayIdVersion === 2.0) {
      this.v20_all.set(relativePath, parsed);
    }
  }

  printAggregateValues(): void {
    this.printTop10Entries(this.v11_all);
    this.printTop10Entries(this.v12_all);
    this.printTop10Entries(this.v13_all);
    this.printTop10Entries(this.v20_all);
  }

  private printTop10Entries(map: Map<RelativeFilePath, ParsedEdid>): void {
    const entries = [...map.entries()] as Entries<typeof map>;

    entries.sort(([, a], [, b]) => {
      const aExtensions = a.extensions.filter(
        (ext) => ext.extTagByte === DISPLAYID_EXTENSION_TAG,
      );
      const bExtensions = b.extensions.filter(
        (ext) => ext.extTagByte === DISPLAYID_EXTENSION_TAG,
      );
      const aByteCount = aExtensions.reduce(
        (prev, cur) => prev + cur.bytes.byteLength,
        0,
      );
      const bByteCount = bExtensions.reduce(
        (prev, cur) => prev + cur.bytes.byteLength,
        0,
      );
      return bByteCount - aByteCount;
    });

    const top10 = entries.slice(0, 10);
    const top = top10[0];

    if (top) {
      const ver = top[1].featureSupport.displayIdVersion?.toFixed(1);
      console.log(`DisplayID ${ver}:`);
      for (const entry of top10) {
        const relativePath = entry[0];
        console.log(`    `, relativePath);
      }
      console.log();
    }
  }
}

type AnyKey = string;

class DebugInfoForOneFile {
  private readonly data: Record<AnyKey, unknown> = {};

  add(key: string, value: unknown): void {
    if (value == null) {
      return;
    }

    if (Array.isArray(this.data[key])) {
      if (!this.data[key].includes(value)) {
        this.data[key].push(value);
      }
    } else {
      this.data[key] = [value];
    }
  }

  print(relativePath: string): void {
    nukeBytes(this.data);

    if (Object.keys(this.data).length > 0) {
      const json = sortJsonc(JSON.stringify(this.data, null, 2), { spaces: 2 });
      console.log();
      console.log('----------------------------------------------------------');
      console.log();
      console.log(relativePath);
      console.log();
      console.log(json);
      console.log();
    }
  }
}

class DisplayIdProductVisitor implements EdidVisitor {
  private readonly strings: Record<AnyKey, Set<string>> = {};
  private readonly numbers: Record<AnyKey, Set<number>> = {};

  aggregateKnownPrimitiveValues(
    key: string,
    value: string | number | undefined,
  ): void {
    if (value == null) {
      return;
    }
    if (typeof value === 'string') {
      if (!this.strings[key]) {
        this.strings[key] = new Set<string>();
      }
      this.strings[key].add(value);
    } else {
      if (!this.numbers[key]) {
        this.numbers[key] = new Set<number>();
      }
      this.numbers[key].add(value);
    }
  }

  visit(parsed: ParsedEdid, relativePath: RelativeFilePath): void {
    const edidDebugInfo = new DebugInfoForOneFile();
    const dispDebugInfo = new DebugInfoForOneFile();

    if (parsed.displayIdInfo && Object.keys(parsed.displayIdInfo).length > 1) {
      // TODO(acdvorak)
      // console.log(relativePath, parsed.displayIdInfo);
    }

    const dids = getDisplayIdBlocks(parsed);

    const appendDid = (key: string, value: unknown): void => {
      dispDebugInfo.add(key, value);

      if (typeof value === 'string' || typeof value === 'number') {
        this.aggregateKnownPrimitiveValues(key, value);
      }
    };

    for (const did of dids) {
      for (const block of did.dataBlocks) {
        switch (block.kind) {
          case 'adaptive_sync':
            for (const desc of block.descriptors) {
              // Useful: ✅
              // appendDid(
              //   'adaptive_sync.maxRefreshRateHz',
              //   desc.maxRefreshRateHz,
              // );
              // appendDid(
              //   'adaptive_sync.minRefreshRateHz',
              //   desc.minRefreshRateHz,
              // );
            }
            break;
          case 'color_characteristics':
            // Not found in any real-world EDIDs ❌
            //
            // appendDid(
            //   'color_characteristics.standardColorSpaceId',
            //   block.standardColorSpaceId?.name,
            // );
            break;
          case 'cta_861_displayid':
            // TODO(acdvorak): Is there anything interesting in here?
            break;
          case 'display_interface':
            // appendDid('display_interface', block);
            //
            // Useful: ✅
            //
            // - physicalInterfaceType     --> DisplayPort 1.4
            // - interfaceStandardRevision --> DisplayPort 1.4
            // - interfaceStandardVersion  --> DisplayPort 1.4
            //
            // - contentProtectionScheme           --> HDCP 2.0
            // - contentProtectionStandardRevision --> HDCP 2.0
            // - contentProtectionStandardVersion  --> HDCP 2.0
            //
            // - colorDepthRgb      --> bpc6, bpc8, bpc10, bpc12, bpc14, bpc16
            // - colorDepthYcbcr422 --> bpc6, bpc8, bpc10, bpc12, bpc14, bpc16
            // - colorDepthYcbcr444 --> bpc6, bpc8, bpc10, bpc12, bpc14, bpc16
            break;
          case 'display_interface_features':
            // appendDid('display_interface_features', block);
            //
            // Useful: ✅
            //
            // - rgbColorDepth
            // - standardColorSpaceEotfCombo1
            // - ycbcr420ColorDepth
            // - ycbcr422ColorDepth
            // - ycbcr444ColorDepth
            //
            // "rgbColorDepth": {
            //   "encoding": "rgb",
            //   "rgbOr444": {
            //     "bpc10": true,
            //     "bpc12": false,
            //     "bpc14": false,
            //     "bpc16": false,
            //     "bpc6": true,
            //     "bpc8": true
            //   }
            // },
            // "standardColorSpaceEotfCombo1": {
            //   "adobe_rgb": false,
            //   "bt2020": false,
            //   "bt2020_st2084": true,
            //   "bt601": false,
            //   "bt709_bt1886": false,
            //   "dci_p3": true,
            //   "srgb": false
            // },
            // "ycbcr420ColorDepth": {
            //   "encoding": "ycbcr_420",
            //   "ycbcr422Or420": {
            //     "bpc10": false,
            //     "bpc12": false,
            //     "bpc14": false,
            //     "bpc16": false,
            //     "bpc8": false
            //   }
            // },
            // "ycbcr422ColorDepth": {
            //   "encoding": "ycbcr_422",
            //   "ycbcr422Or420": {
            //     "bpc10": true,
            //     "bpc12": false,
            //     "bpc14": false,
            //     "bpc16": false,
            //     "bpc8": true
            //   }
            // },
            // "ycbcr444ColorDepth": {
            //   "encoding": "ycbcr_444",
            //   "rgbOr444": {
            //     "bpc10": true,
            //     "bpc12": false,
            //     "bpc14": false,
            //     "bpc16": false,
            //     "bpc6": true,
            //     "bpc8": true
            //   }
            // }
            break;
          case 'display_parameters':
            // appendDid('display_parameters', block);
            //
            // Useful: ✅
            //
            // - audioSpeakersIntegrated
            //
            // - nativeHorizontalPixelCount
            // - nativeVerticalPixelCount
            //
            // - displayDeviceTechnology --> "organic_led"
            // - nativeColorDepth        --> "bpc_12"
            //
            // - nativeMaxLuminance10PercentRect
            // - nativeMaxLuminanceFullCoverage
            // - nativeMinLuminance
            //
            // - primary1
            // - primary2
            // - primary3
            // - whitePoint
            //
            break;
          case 'dynamic_video_timing_range_limits':
            // Nothing interesting in here
            break;
          case 'product_identification':
            {
              const allEntries = Object.entries(
                block,
              ) as Entries<ProductIdBlock>;

              const goodEntries = allEntries.filter(([key, value]) => {
                if (
                  key === 'bytes' ||
                  key === 'kind' ||
                  key === 'revision' ||
                  key === 'tag'
                ) {
                  return false;
                }
                return !!value;
              });

              if (goodEntries.length) {
                // appendDid(
                //   'product_identification',
                //   Object.fromEntries(goodEntries),
                // );
              }

              // Useful: ✅
              //
              // - ouiString
              // - productIdCodeLe
              // - serialNumberLe
            }
            break;

          // Only Type 1, Type 7, and Type 9 appear in the wild.
          case 'type_1_detailed_timing':
          case 'type_7_detailed_timing':
          case 'type_9_timing_formula':
            {
              for (const desc of block.descriptors) {
                const keys = [
                  'algorithm',
                  'aspectRatio',
                  'horizontalActivePixels',
                  'isInterlaced',
                  'isPreferred',
                  'refreshRateHz',
                  'stereo3dSupport',
                  'supportsVideoOptimizedRefreshRate',
                  'verticalActiveLines',
                ] satisfies Array<
                  | keyof Type1DetailedTimingDescriptor
                  | keyof Type7DetailedTimingDescriptor
                  | keyof Type9FormulaTimingDescriptor
                >;

                const props = _.pick(desc, keys);

                if (Object.values(props).length) {
                  appendDid(`${block.kind}.descriptors`, props);
                }

                // Useful: ✅
                //
                // - isPreferred
                // - isInterlaced
                //
                // - horizontalActivePixels
                // - verticalActiveLines
                //
                // - refreshRateHz
                // - supportsVideoOptimizedRefreshRate
              }
            }
            break;
        }
      }

      if (
        did.displayProductTypeLabel === 'direct_drive_monitor' ||
        did.displayProductTypeLabel === 'display_panel_or_other_transducer' ||
        did.displayProductTypeLabel === 'extension_section'
      ) {
        // Useful (but rare) ✅
        // dispDebugInfo.add(
        //   'displayProductTypeLabel',
        //   did.displayProductTypeLabel,
        // );
      }

      if (
        did.primaryUseCaseLabel === 'desktop_gaming_display' ||
        did.primaryUseCaseLabel === 'head_mounted_virtual_reality_display' ||
        did.primaryUseCaseLabel === 'presentation_display'
      ) {
        // Useful (but rare) ✅
        // dispDebugInfo.add('primaryUseCaseLabel', did.primaryUseCaseLabel);
      }
    }

    dispDebugInfo.print(relativePath);
  }

  printAggregateValues(): void {
    const strings: Array<[string, string[]]> = Object.entries(this.strings).map(
      ([key, values]) => [key, ascending(values)],
    );

    const numbers: Array<[string, number[]]> = Object.entries(this.numbers).map(
      ([key, values]) => [key, ascending(values)],
    );

    const entries: Array<[string, string[] | number[]]> = [
      ...strings,
      ...numbers,
    ].sort(([a], [b]) => insensitive(a, b));

    for (const [key, values] of entries) {
      console.log(key, values);
    }
  }
}

interface FindEdidOptions {
  cwd: string;
  globPattern: string;
  visitors: EdidVisitor[];
}

function getEdidBytes(textFileContent: string): Uint8Array<ArrayBuffer> {
  const startMarker = 'edid-decode (hex):';
  const endMarker = '----------------';

  const startMarkerIndex = textFileContent.indexOf(startMarker);
  if (startMarkerIndex === -1) {
    return new Uint8Array(0);
  }

  const sectionStart = startMarkerIndex + startMarker.length;
  const sectionEnd = textFileContent.indexOf(endMarker, sectionStart);
  const end = sectionEnd === -1 ? textFileContent.length : sectionEnd;

  const bytes = new Uint8Array((end - sectionStart) >>> 1);
  let count = 0;

  const hexValue = (charCode: number): number => {
    if (charCode >= 48 && charCode <= 57) {
      return charCode - 48;
    }
    const lower = charCode | 32;
    if (lower >= 97 && lower <= 102) {
      return lower - 87;
    }
    return -1;
  };

  const isHexCharCode = (charCode: number): boolean =>
    hexValue(charCode) !== -1;

  for (let i = sectionStart; i + 1 < end; i += 1) {
    if (i > sectionStart && isHexCharCode(textFileContent.charCodeAt(i - 1))) {
      continue;
    }

    const highNibble = hexValue(textFileContent.charCodeAt(i));
    if (highNibble === -1) {
      continue;
    }

    const lowNibble = hexValue(textFileContent.charCodeAt(i + 1));
    if (lowNibble === -1) {
      continue;
    }

    const afterIndex = i + 2;
    if (
      afterIndex < end &&
      isHexCharCode(textFileContent.charCodeAt(afterIndex))
    ) {
      continue;
    }

    bytes[count] = (highNibble << 4) | lowNibble;
    count += 1;
    i += 1;
  }

  return bytes.subarray(0, count);
}

export async function findInterestingEdids(
  options: FindEdidOptions,
): Promise<void> {
  const cwd = options.cwd;
  const globPattern = options.globPattern;
  const visitors = options.visitors;

  for await (const relativePath of glob(globPattern, { cwd })) {
    const absolutePath = resolve(cwd, relativePath);

    let fileText: string;
    try {
      const fileStat = await stat(absolutePath);
      if (!fileStat.isFile()) {
        continue;
      }

      fileText = await readFile(absolutePath, 'utf8');
    } catch {
      continue;
    }

    const edidBytes = getEdidBytes(fileText);
    if (edidBytes.byteLength === 0) {
      continue;
    }

    const parsed = parseEdid(edidBytes);

    for (const visitor of visitors) {
      visitor.visit(parsed, relativePath as RelativeFilePath);
    }
  }

  for (const visitor of visitors) {
    visitor.printAggregateValues();
  }
}

async function main(): Promise<void> {
  await findInterestingEdids({
    cwd: ROOT_DIR,
    globPattern: 'submodules/linuxhw-edid/Digital/**/*',
    visitors: [
      // new DisplayIdLargestBytesVisitor()
      new DisplayIdProductVisitor(),
    ],
  });
}

const maybeEntryPath = process.argv[1] ?? '';
const isEntrypoint =
  maybeEntryPath.length > 0 &&
  import.meta.url === pathToFileURL(resolve(maybeEntryPath)).href;

if (isEntrypoint) {
  await main();
}
