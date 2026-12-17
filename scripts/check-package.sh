#!/usr/bin/env bash

set -euo pipefail

if [[ $# -ne 1 ]]; then
  printf 'Pass a new consumer directory under a clean temporary parent to %s\n' "$0" >&2
  exit 2
fi

project_dir="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
consumer_parent="$(CDPATH= cd -- "$(dirname -- "$1")" && pwd -P)"
consumer_dir="$consumer_parent/$(basename -- "$1")"
case "$consumer_dir/" in
  "$project_dir/"*)
    printf 'Choose a consumer directory outside %s\n' "$project_dir" >&2
    exit 2
    ;;
esac
if ! mkdir -- "$consumer_dir"; then
  printf 'Choose a new consumer directory at %s\n' "$consumer_dir" >&2
  exit 2
fi

(
  cd -- "$project_dir"
  npm pack --json --pack-destination "$consumer_dir"
) > "$consumer_dir/pack.json"

cd -- "$consumer_dir"
tarball="$(node --input-type=module - <<'JS'
import { readFileSync } from 'node:fs';

// npm reports tarballs as either an array or an object keyed by package name.
const [{ filename, files }] = Object.values(JSON.parse(readFileSync('pack.json', 'utf8')));
const packed = new Set(files.map(({ path }) => path));
const required = [
  'dist/index.cjs',
  'dist/index.mjs',
  'dist/index.d.cts',
  'dist/index.d.mts',
];
const missing = required.filter((path) => !packed.has(path));
if (missing.length > 0) {
  console.error(`The npm tarball is missing ${missing.join(', ')}. Run npm run build before this check.`);
  process.exit(1);
}
const allowed = new Set([
  ...required,
  ...required.map((path) => `${path}.map`),
  'LICENSE.txt',
  'README.md',
  'package.json',
]);
const unexpected = [...packed].filter((path) => !allowed.has(path));
if (unexpected.length > 0) {
  console.error(`The npm tarball contains unexpected files: ${unexpected.join(', ')}.`);
  process.exit(1);
}
console.log(filename);
JS
)"
printf '%s\n' '{"name":"edid-tarball-smoke","private":true}' > package.json
npm install --offline --no-audit --no-fund "./$tarball"

node --input-type=module - <<'JS'
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'node_modules/@acdvorak/edid-parser-ts/dist';
for (const file of readdirSync(dist).filter((name) => name.endsWith('.map'))) {
  const { sources } = JSON.parse(readFileSync(join(dist, file), 'utf8'));
  const developmentSources = sources.filter((source) =>
    /(?:^|\/)(?:src\/scripts|test)\//.test(source.replaceAll('\\', '/')),
  );
  assert.deepEqual(developmentSources, [], `${file} includes test or refresh tooling`);
}
JS

cp -- "$project_dir/data/acd-crazy-edid.bin" fixture.bin

cat > smoke.mjs <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { getVendorInfo, parseEdid } from '@acdvorak/edid-parser-ts';

const packageName = '@acdvorak/edid-parser-ts';
const require = createRequire(import.meta.url);
assert.match(require.resolve(packageName), /\.cjs$/, 'CommonJS must resolve to a .cjs file');
if (typeof import.meta.resolve === 'function') {
  assert.match(await import.meta.resolve(packageName), /\.mjs$/, 'ESM must resolve to a .mjs file');
}

const bytes = new Uint8Array(readFileSync(new URL('./fixture.bin', import.meta.url)));
const entryPoints = {
  CommonJS: require(packageName),
  ESM: { getVendorInfo, parseEdid },
};
for (const [format, api] of Object.entries(entryPoints)) {
  const parsed = api.parseEdid(bytes);
  assert.equal(parsed.isChecksumValid, true, `${format} should parse the fixture checksum`);
  assert.equal(parsed.baseBlock.vendorId, 'ACD', `${format} should parse the fixture vendor ID`);
  assert.equal(api.getVendorInfo('SAM').shortBrandName, 'Samsung', `${format} should resolve Samsung`);
}
JS

cat > smoke.mts <<'TS'
import { getVendorInfo, parseEdid, type EDID, type Vendor } from '@acdvorak/edid-parser-ts';

export const parsed: EDID.ParsedEdid = parseEdid(new Uint8Array(128));
export const vendor: Vendor.VendorInfo = getVendorInfo('SAM');
TS

cat > smoke.cts <<'TS'
import parser = require('@acdvorak/edid-parser-ts');

export const parsed: parser.EDID.ParsedEdid = parser.parseEdid(new Uint8Array(128));
export const vendor: parser.Vendor.VendorInfo = parser.getVendorInfo('SAM');
TS

node smoke.mjs

node --input-type=commonjs - "$project_dir/node_modules/typescript" <<'JS'
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const ts = require(process.argv[2]);

const packageName = '@acdvorak/edid-parser-ts';
const options = {
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
};
const consumers = [
  ['smoke.cts', ts.ModuleKind.CommonJS, 'index.d.cts'],
  ['smoke.mts', ts.ModuleKind.ESNext, 'index.d.mts'],
];
for (const [fixture, mode, filename] of consumers) {
  const { resolvedModule } = ts.resolveModuleName(
    packageName,
    resolve(fixture),
    options,
    ts.sys,
    undefined,
    undefined,
    mode,
  );
  const actual = resolvedModule?.resolvedFileName;
  assert.equal(
    actual && resolve(actual),
    resolve('node_modules', packageName, 'dist', filename),
    `TypeScript must resolve ${fixture} to ${filename}`,
  );
}
JS

tsc=(node "$project_dir/node_modules/typescript-native/bin/tsc" --noEmit --strict --skipLibCheck false --lib ES2023)
"${tsc[@]}" --module NodeNext smoke.mts smoke.cts
"${tsc[@]}" --module Preserve --moduleResolution Bundler smoke.mts

printf 'Package smoke checks passed in %s on Node %s\n' "$consumer_dir" "$(node --version)"
