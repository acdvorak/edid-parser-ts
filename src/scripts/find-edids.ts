import { glob, readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type { Entries, Tagged } from 'type-fest';

import { parseEdid } from '../parser/parser-core';
import type { ParsedEdid } from '../parser/parser-types';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(SCRIPT_DIR, '../../');

// TODO(acdvorak): Refactor this value
const DISPLAYID_EXTENSION_TAG = 0x70;

type RelativeFilePath = Tagged<string, 'RelativeFilePath'>;

interface EdidVisitor {
  visit(parsed: ParsedEdid, relativePath: RelativeFilePath): void;
  print(): void;
}

class DisplayIDVisitor implements EdidVisitor {
  private readonly v11_all = new Map<RelativeFilePath, ParsedEdid>();
  private readonly v12_all = new Map<RelativeFilePath, ParsedEdid>();
  private readonly v13_all = new Map<RelativeFilePath, ParsedEdid>();
  private readonly v20_all = new Map<RelativeFilePath, ParsedEdid>();

  visit(parsed: ParsedEdid, relativePath: RelativeFilePath): void {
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
    visitors: [new DisplayIDVisitor()],
  });
}

const maybeEntryPath = process.argv[1] ?? '';
const isEntrypoint =
  maybeEntryPath.length > 0 &&
  import.meta.url === pathToFileURL(resolve(maybeEntryPath)).href;

if (isEntrypoint) {
  await main();
}
