import { glob, readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type { Entries, Tagged } from 'type-fest';

import { parseEdid } from '../parser/parser-core';
import type {
  DisplayIdExtensionData,
  ParsedEdid,
} from '../parser/parser-types';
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
  print(): void;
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

  print(): void {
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
        (prev, cur) => prev + cur.rawBytes.byteLength,
        0,
      );
      const bByteCount = bExtensions.reduce(
        (prev, cur) => prev + cur.rawBytes.byteLength,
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

class DisplayIdProductVisitor implements EdidVisitor {
  private readonly strings: Record<string, Set<string>> = {};
  private readonly numbers: Record<string, Set<number>> = {};

  private add(key: string, value: string | number | undefined): void {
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
    if (parsed.displayIdInfo && Object.keys(parsed.displayIdInfo).length > 1) {
      console.log(relativePath, parsed.displayIdInfo);
    }

    const dids = getDisplayIdBlocks(parsed);

    for (const did of dids) {
      this.add('displayProductTypeCode', did.displayProductTypeCode);
      this.add('primaryUseCaseCode', did.primaryUseCaseCode);

      did.dataBlocks.forEach((block) => {
        if (block.blockType === 'adaptive_sync') {
          // TODO
          // block.descriptors.map((desc) => desc.maxRefreshRateHz);
        } else if (block.blockType === 'display_interface') {
          this.add('interfaceTypeCode', block.interfaceTypeCode);
          this.add('contentProtectionCode', block.contentProtectionCode);
          this.add('spreadSpectrumCode', block.spreadSpectrumCode);
        } else if (block.blockType === 'display_interface_features') {
          this.add(
            'colorSpaceEotfCombinationBitmap',
            block.colorSpaceEotfCombinationBitmap,
          );
          this.add(
            'supportedRgbBitsPerColorCode',
            block.supportedRgbBitsPerColorCode,
          );
        } else if (block.blockType === 'display_parameters') {
          this.add(
            'audioSpeakerInformationCode',
            block.audioSpeakerInformationCode,
          );
          this.add('colorInformationCode', block.colorInformationCode);
          this.add(
            'displayDeviceTechnologyCode',
            block.displayDeviceTechnologyCode,
          );
          this.add(
            'displayDeviceThemePreferenceCode',
            block.displayDeviceThemePreferenceCode,
          );
          this.add('featureFlagsByte', block.featureFlagsByte);
          this.add('luminanceInformationCode', block.luminanceInformationCode);
          this.add(
            'nativeColorDepthBitsPerColor',
            block.nativeColorDepthBitsPerColor,
          );
          this.add('nativeColorDepthCode', block.nativeColorDepthCode);
          this.add('nativeGammaEotf', block.nativeGammaEotf);
          this.add('scanOrientationCode', block.scanOrientationCode);
        } else if (block.blockType === 'product_identification') {
          this.add('manufactureYear', block.manufactureYear);
          this.add('ouiString', block.ouiString);
          this.add('productIdCodeLe', block.productIdCodeLe);
          this.add('productNameAscii', block.productNameAscii);
        } else if (
          block.blockType === 'video_timing_type_1' ||
          block.blockType === 'video_timing_type_7'
        ) {
          block.detailedTimings.forEach((timing) => {
            this.add('detailedTimings.aspectRatioCode', timing.aspectRatioCode);
            this.add('detailedTimings.stereoModeCode', timing.stereoModeCode);
          });
        }
      });
    }
  }

  print(): void {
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
    visitor.print();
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
