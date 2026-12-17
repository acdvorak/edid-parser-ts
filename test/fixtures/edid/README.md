# EDID reference corpus

`npm test -- --run` uses the committed corpus with Node and the project's
installed dev dependencies. The suite covers 300 real captures. `capture.bin`
holds literal EDID bytes and `expected.json` holds scoped values imported from
two reports. The public parser is tested against these values and against
structure and checksum facts read directly from the bytes.

## Sources and attribution

The captures and historical reference values come from Linux Hardware
contributors under CC BY 4.0. The manifest gives the exact archive path and
commit for each fixture, the original and tested byte SHA-256 values, and the
edits made to create derivatives. The archive masks serial numbers in prose and
its hex dump can still contain them. The corpus preserves known dummy values and
empty slots. Serial fields, opaque text or product-name fields, and container
IDs were replaced where recorded. The checksum edits preserve the original
modular sum, including invalid checksums.
[Pinned Linux Hardware archive](https://github.com/linuxhw/EDID/tree/9c0c1bffc9c0f1cb2044115149a5ecb1652803f8),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The decoder build of the historical reports is unknown. The current reports came
from the macOS arm64 `edid-decode` 1.33.0-5459 executable at commit
`2c78d725d660dfa4fe6437d33c4f77409f6d0382`. The manifest gives its SHA-256 and
flags, and each expectation records the SHA-256 of the two input reports. Both
reports use versions of the same decoder. The source of each reference claim
stays visible in `expected.json`, which identifies its fixture and records the
original and tested byte SHA-256 values. Historical values refer to the bytes in
the archive's leading dump and carry forward where the edits preserve them.
`historical.omissions` records when report values were dropped or masked.
[Pinned current decoder source](https://github.com/acdvorak/linux-edid-decoder-macos/tree/2c78d725d660dfa4fe6437d33c4f77409f6d0382).

## Selection

The sampling date is 2026-12-16. The pinned `Digital/` inventory contained
143,283 usable leading hex dumps, including 73,083 exact repeats of an EDID
unit. The unit length was checked against the effective extension count,
including a correctly placed HDMI Forum extension override. The corpus keeps
four exact repeated captures for recovery tests and uses the first verified unit
where a single copy covers the desired behavior. `baseDeclaredExtensions`,
`effectiveExtensions`, and `physicallyPresentExtensions` describe the tested
bytes separately.

| Date evidence            | Pilot | Added | Total |
| ------------------------ | ----: | ----: | ----: |
| 2022–2026                |    28 |   146 |   174 |
| 2012–2021                |    13 |    74 |    87 |
| 2011 and earlier         |     6 |    23 |    29 |
| Implausible encoded date |     2 |     7 |     9 |
| Date bytes unset         |     1 |     0 |     1 |

The 290 dated captures follow a 60/30/10 split and use the encoded manufacture
date or model year recorded in the manifest. The pinned archive commit dates to
2026-01-08. Its eight 2026-dated captures all encode weeks after the archive
snapshot. The corpus keeps one such Roku capture as an implausible-date sample.

The expansion locked 35 anchors and 215 ranked candidates from wire layouts and
reference reports before comparing TypeScript results. The ranking favored new
layouts, uncommon block combinations, and age among comparable choices. Exact
tested hashes are unique. Captures from the same model are sampled once unless a
variant adds a connection, timing, layout, or recovery path. The manifest
records the reason for each capture. Three opaque product-name strings were
replaced with synthetic text after checking which names resemble retail model
numbers.

A read-only sweep of the Apple Studio Display, Acer XV273K, and Samsung Odyssey
G80SD families decoded 41 distinct units and found 11 byte signatures after
normalizing identifiers, dates, checksum bytes, and HDMI physical addresses. The
expanded suite includes five of those units. Acer XV273K adds a tile at location
`(1, 0)` and a malformed 8-byte DisplayID 2.0 interface block inside a 1.2
section. The parser retains both Type 1 timing entries and reports `parse_error`
at block 2 offset 48.
[Acer second-tile capture](https://github.com/linuxhw/EDID/blob/9c0c1bffc9c0f1cb2044115149a5ecb1652803f8/Digital/Acer/ACR06B1/A81EDE4A6F3E).

The Odyssey G80SD fixture is the first 384-byte unit of two exact copies. Its
serial fields contain known dummy values. The current report lists a 3840 × 2160
Type 10 mode at 239.990737 Hz alongside 1440p and 1080p modes near 240 Hz. The
suite checks their retained bytes and order, the public 48–240 Hz VRR range, and
the absence of calculated Type 10 entries in `displayIdInfo.timings`.
[Samsung Type 10 capture](https://github.com/linuxhw/EDID/blob/9c0c1bffc9c0f1cb2044115149a5ecb1652803f8/Digital/Samsung/SAME035/BA65699A0A35).

The archive inventory found no DisplayID Type 8 timings or nonzero DisplayID
continuation counts. Focused synthetic tests exercise those formats.

## Public assertions

| Scope                              | Covered facts                                                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All 300 captures                   | Base identity, encoded chromaticity, dates, dimensions, descriptor text, ordered standard and detailed timings, three extension counts, and outer checksums |
| 298 CTA extensions                 | Header flags, DTDs, ordered short video and audio descriptors, 4:2:0 maps and 4:2:0-only modes, colorimetry, HDR metadata, HDMI Forum flags and VRR bounds  |
| 132 DisplayID sections             | Section version, continuation markers, checksums, Type 1, 7 and 9 timings, raw Type 10 timings, DisplayID 2.0 parameters, and Adaptive-Sync descriptors     |
| 58 CTA containers within DisplayID | Scoped HDR metadata, colorimetry tags and encoded colorimetry bits                                                                                          |
| 10 tiled captures                  | Tile grid, resolution, and zero-based coordinates, including three non-origin tile blocks                                                                   |
| Selected public summaries          | Preferred resolution across competing timings, HDMI and DisplayPort differences, HDR and VRR presence and absence, and DisplayID timing order               |

The recovery cases include four exact repeated captures, two missing extents, 33
extra extents, four bad inner DisplayID checksums, and seven bad outer
checksums. The suite also exercises valid outer checksum bytes of zero and 29
HDMI Forum extension-count overrides. Synthetic cases cover malformed payload
lengths and headers, unknown tags, CTA maps before and across video blocks,
competing VRR claims, and mutations generated with a fixed seed. Warning
locations use a zero-based block number and byte offset within that block.

Twenty captures carry multiple DisplayID sections. Four captures contain HDMI
Forum Sink Capability blocks, and four contain all-SVD 4:2:0 maps. Reserved VIC
bytes retain their wire positions in video lists so map indices address the same
slots. L-PCM 3D audio coverage checks sample depth and the extended
channel-count bits.

The parser exposes raw data for tiled topology, legacy DisplayID 1.x display
parameters, and DisplayID Type 10 timings. For example, the two Apple XDR tiles
in `apple-ae22` are 3008 × 3384 each, and `samsung-796f` reports Type 10 5120 ×
2160 at 59.984692 Hz and 3440 × 1440 at 119.990893 Hz. The test checks the
corresponding raw blocks and the supported fields around them. `wacom-1076`
advertises ST2113RGB in CTA block 1. Its asserted public colorimetry fields
cover BT.2020 YCC, BT.2020 RGB, and metadata profile P0.

The checked-in EDID binaries total 103,040 bytes. The binaries, expectations,
and manifest occupy about 3.51 MiB combined. On macOS arm64 with Node 26, the
pilot completed in about 0.7 seconds and the expanded Vitest suite completed in
about 0.7–0.9 seconds.

## Decoder differences

- DisplayID 2.0 Table 4-14 defines the native color depth code in the low three
  bits at offset `0x1e` of the Display Parameters Data Block. `auo-a3b2`,
  `samsung-4179`, and `sharp-15a6` encode `010` for 8 bpc. The archive reports
  10 bpc. `edo-1420`, `lg-display-07c9`, `sharp-158f`, and `vxn-1421` encode
  `011` for 10 bpc. The archive reports 12 bpc. The current decoder agrees with
  the table for both codes.
- `lg-display-07c9` has byte `0x80` between `PHCWT` and `140WQ2` in base
  descriptor slot 3. `sharp-158f` has `0x81` between `C71M1` and `LQ134Z1` in
  the same slot. The archive stops at the non-ASCII byte, the current report
  prints a dot for it, and the parser retains both ASCII parts.
- The archive calls DisplayID tag `0x2a` unknown in `samsung-796f`. The current
  report recognizes Type 10 timings. The current decoder also prints a VRR
  maximum of zero in `roku-0000`, `vizio-0109`, and `wacom-1076`, where the
  archived reports omit that field.
- In `hkm-3200`, the archived 4:2:0 map resolves indices 14–16 into the second
  copy of a repeated payload. The single tested unit resolves VIC 95 and leaves
  those three indices out of range. The suite compares both results.
- The archived report labels three reserved bits in `boe-083b` as metadata
  profiles P1–P3. The current decoder prints their bit names F41–F43. Both
  reports agree on the supported colorimetry bits.
- `msi-4cd3` and `xxx-0970` have misplaced CTA timing slots with low pixel
  clocks and invalid geometry. The parser warns at those slots and keeps any
  later valid timings. A synthetic 6.29 MHz timing exercises valid low-frequency
  input.

## Refreshing reference values

Use the archive report at the manifest's `archivePath` and a saved current
report on the exact tested `capture.bin`. A maintainer collecting fresh evidence
can run the pinned executable with the recorded flags. Its conformance check can
exit nonzero for a valid recovery fixture, and stdout still contains the
complete report including the leading hex section.

```sh
"$DECODER" --check --hide-serial-numbers --skip-sha - \
  < test/fixtures/edid/boe-0d09/capture.bin > /tmp/boe-0d09-current.txt

node --import tsx src/scripts/import-edid-reference-fixture.ts boe-0d09 \
  "$ARCHIVE/Digital/BOE/BOE0D09/5EC0EBD66EA2" /tmp/boe-0d09-current.txt \
  > /tmp/boe-0d09-expected.json
```

Review the temporary expectation before updating the committed file. The
importer verifies both leading dumps against their SHA-256 values, replays the
manifest edits, and verifies the tested bytes before importing values. Each
expectation binds to the fixture ID and both source-byte hashes. Edits list the
replacement bytes and absolute offsets, applied in order after any repeat is
trimmed. The importer preserves field and block order, explicit zero and false
values, and null for masked text or undefined physical dimensions. Physical
sizes use millimeters, base chromaticity uses encoded 10-bit values, and a
decoder's calculated interlaced field frequency is converted to frame frequency.
Keep calculated and nominal timing rates distinct during review.
