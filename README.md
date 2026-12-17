# @acdvorak/edid-parser-ts

**Pure TypeScript EDID parser** with zero dependencies.

Exports ESM and CJS bundles for Node.js 16+, Deno 2+, and Bun 1+. The ESM bundle
targets ES2020 for use in browsers.

# 🤝 Contributing

This library is a passion project that I wrote in my spare time. It's a hobby,
not a job.

Issues and pull requests are welcome, but don't be offended if you don't receive
a timely response. It probably just means I'm busy with family, work, and life.
Or I'm dead.

# 🚀 Usage

This library exports two API functions:

- `parseEdid(bytes)` decodes base EDID, CTA-861 extensions, and supported
  DisplayID 1.x and 2.0 blocks. The result includes colorimetry and HDR
  metadata.
- `getVendorInfo(vid)` - Returns the name of the display manufacturer.
  - All well-known or notable vendors have short, UI-friendly brand names (e.g.,
    "Samsung" instead of "Samsung Electronics Co., Ltd."), sourced from several
    high-quality, manually-curated lists.
  - Less-common display vendors return whatever's in the official UEFI registry.

Example:

```ts
import { getVendorInfo, parseEdid } from '@acdvorak/edid-parser-ts';

/** Samsung S95C, model QN65S95CAF, ca. 2023. HDR10+, VRR, 144 Hz. */
const SAMSUNG_S95C_EDID_BYTES = new Uint8Array([
  0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x4c, 0x2d, 0xa5, 0x73, 0x00,
  // ...
]);

const parsedEdid = parseEdid(SAMSUNG_S95C_EDID_BYTES);

console.log(getVendorInfo('SAM'));
console.log(parsedEdid);
```

The complete capture produces output that includes these fields.

```js
{ vid: 'SAM', goodName: 'Samsung', shortBrandName: 'Samsung' /* ... */ }
```

```jsonc
{
  "featureSupport": {
    "hdmiVersion": 2.1,
    "edidVersion": 1.3,

    // DisplayID is the modern successor to EDID.
    // When present, it is stored as an extension block inside an EDID.
    "displayIdVersion": 1.2,

    // Range of the color palette — i.e., the outer limits of which colors the
    // display can hit (gamut/primaries), not the HDR tone curve.
    "colorGamuts": ["srgb", "display_p3", "rec_2020"],

    // Bit depth = how finely the display can shade within the active gamut.
    "maxInputSignalBitDepth": 12,

    // HDR support
    "supportsHDR10": true,
    "supportsHDR10Plus": true,
    "supportsDolbyVision": false,

    // Manual Low-Latency Mode
    "supportsGameMode": true,

    // Auto Low-Latency Mode (auto-detect video game consoles)
    "supportsALLM": true,

    // Standard/Static Refresh Rate
    "minSrrHz": 48,
    "maxSrrHz": 144,

    // Variable Refresh Rate
    "supportsVRR": true,
    "minVrrHz": 48,
    "maxVrrHz": 144,
  },

  "vendorInfo": {
    "vid": "SAM",
    "goodName": "Samsung",
  },

  "productInfo": {
    "productCode": 29605,
    "serialNumberInt": 16780800,
    "modelName": "QCQ95S",
    "manufactureWeek": 1,
    "manufactureYear": 2023,
  },

  "basicDisplayParams": {
    "physicalWidthInMm": 1420,
    "physicalHeightInMm": 800,
    "diagonalInches": 64.2,
  },

  "nativeResolution": {
    "activeHorizontalPixels": 3840,
    "activeVerticalLines": 2160,
    "physicalWidthInMm": 1872,
    "physicalHeightInMm": 1053,
    "diagonalInches": 84.6,
    "isInterlaced": false,
    "refreshRateHz": 60,
  },

  "baseBlock": {
    "vendorId": "SAM",

    "standardDisplayModes": [
      {
        "xResolution": 1280,
        "xyPixelRatio": 3,
        "vertFreqHz": 60,
      },
      // ...
      {
        "xResolution": 1920,
        "xyPixelRatio": 3,
        "vertFreqHz": 60,
      },
    ],

    "dtds": [
      {
        "horizontalActivePixels": 3840,
        "verticalActivePixels": 2160,
        "horizontalDisplaySizeInMm": 1872,
        "verticalDisplaySizeInMm": 1053,
        "isInterlaced": false,
        "stereoModeCode": 0,
        "syncTypeCode": 3,
      },
      {
        "horizontalActivePixels": 2560,
        "verticalActivePixels": 1440,
        "horizontalDisplaySizeInMm": 1872,
        "verticalDisplaySizeInMm": 1053,
        "isInterlaced": false,
        "stereoModeCode": 0,
        "syncTypeCode": 3,
      },
    ],
  },

  "extensions": [
    {
      "tag": 2,
      "revision": 3,
      "supportsUnderscan": true,
      "supportsBasicAudio": true,
      "supportsYCbCr444": true,
      "supportsYCbCr422": true,
      "extensionType": "cta-861",
      "dataBlockCollection": [
        {
          "tag": {
            "string": "EXTENDED TAG",
            "value": 7,
          },
          "extendedTag": {
            "string": "VIDEO CAPABILITY",
            "value": 0,
          },
          "quantizationRangeYCC": false,
          "quantizationRangeRGB": true,
          "overscanPT": "No data",
          "overscanIT": "Supports both overscan and underscan",
          "overscanCE": "Supports both overscan and underscan",
        },
        {
          "tag": {
            "string": "EXTENDED TAG",
            "value": 7,
          },
          "extendedTag": {
            "string": "COLORIMETRY",
            "value": 5,
          },
          "supportsBT2020RGB": true,
          "supportsBT2020YCC": true,
          "supportsBT2020cYCC": false,
          "supportsAdobeRGB": false,
          "supportsAdobeYCC601": false,
          "supportssYCC601": false,
          "supportsxvYCC709": true,
          "supportsxvYCC601": true,
          "gamutMD3": 0,
          "gamutMD2": 0,
          "gamutMD1": 0,
          "gamutMD0": 1,
        },
        {
          "tag": {
            "string": "VENDOR SPECIFIC",
            "value": 3,
          },
          "ieeeOui": 3075,
          "physicalAddress": 8192,
          "supportsAI": true,
          "supportsDeepColor48": false,
          "supportsDeepColor36": true,
          "supportsDeepColor30": true,
          "supportsDeepColorY444": true,
          "supportsDualDvi": false,
        },
        {
          "tag": {
            "string": "VENDOR SPECIFIC",
            "value": 3,
          },
          "ieeeOui": 12869080,
          "hdmiForumFeatures": {
            "isScdcPresent": true,
            "supportsQMS": true,
            "supportsALLM": true,
            "supportsVESADSC12a": true,
            "supportsCompressedVideo420": true,
            "supportsQMSTFRmin": true,
            "supports10bpcCompressedVideo": true,
          },
          "version": 1,
          "maxTMDSCharacterRateMhz": 600,
          "supportsSCDC": true,
          "supportsSCDCRR": false,
          "maxFixedRateLink": "4 lanes @ 10 Gbps",
          "vrrMinHz": 48,
          "vrrMaxHz": 144,
        },
        {
          "tag": {
            "string": "EXTENDED TAG",
            "value": 7,
          },
          "extendedTag": {
            "string": "HDR STATIC METADATA",
            "value": 6,
          },
          "supportedEOTFs": [
            "Traditional gamma - SDR luminance range",
            "SMPTE ST2084 (PQ)",
            "Hybrid Log-Gamma (HLG)",
          ],
          "supportedStaticMetadataDescriptors": ["Static Metadata Type 1"],
        },
        {
          "tag": {
            "string": "EXTENDED TAG",
            "value": 7,
          },
          "extendedTag": {
            "string": "YCBCR420_CAPABILITY_MAP",
            "value": 15,
          },
          "YCbCr420CapableShortVideoDescriptors": [
            {
              "vic": 97,
              "isNativeResolution": false,
            },
            // ...
          ],
        },
      ],
    },
  ],
}
```

## Migrating from 1.x

`parseEdid(bytes)` returns compact decoded data by default. Pass
`{ keepRawBytes: true }` to include the source buffers as `Uint8Array` values.

```ts
import { parseEdid } from '@acdvorak/edid-parser-ts';
import type { EDID } from '@acdvorak/edid-parser-ts';

const parsed: EDID.ParsedEdidWithRawBytes = parseEdid(SAMSUNG_S95C_EDID_BYTES, {
  keepRawBytes: true,
});
```

| 1.x                                             | 2.0                                                                  |
| ----------------------------------------------- | -------------------------------------------------------------------- |
| Root type imports `ParsedEdid` and `VendorInfo` | `EDID.ParsedEdid` and `Vendor.VendorInfo`                            |
| `baseBlock.rawBytes` and extension `rawBytes`   | `baseBlock.bytes` and extension `bytes` when raw bytes are requested |
| Extension `extTagByte` and `revisionNumber`     | Extension `tag` and `revision`                                       |

Import `EDID`, `DisplayID`, and `Vendor` with `import type`.

`displayIdInfo` summarizes product identification, timings, display parameters,
and interface features across the DisplayID extensions. The individual blocks
are available under each extension's `displayId.dataBlocks`.

# ⁉️ What is EDID?

EDID is a **small array of bytes**, hard-coded into a monitor or TV's firmware
at manufacture time, that advertises which features a physical display
**_claims_** to support.

**Important**: EDID _cannot_ tell us anything about the current, active display
mode, and it _cannot_ tell us whether a given display mode is actually usable
with the current setup. It can only tell us which display modes the monitor/TV
is _probably_ capable of displaying IFF the GPU and cable can also deliver them.

## 📖 Metadata

From EDID you can _usually_ derive:

- **Manufacturer ID** (Apple, Samsung, LG, etc.)
- **Product ID**
- **Serial number**
- **Physical dimensions** (width and height in centimeters)
- List of supported **resolutions**, **refresh rates**, pixel formats, and
  colorimetry

With extension blocks, you may also see things like:

- **Audio support** (codecs, channel counts, sample rates)
- **Color spaces** (RGB / Y'CbCr variants)
- **Deep color** and bits-per-channel _claims_
- **HDR support** (HDR10, HDR10+, Dolby Vision, HLG)
- **VRR support** (often via HDMI Forum VRR / Adaptive-Sync indicators rather
  than a single universal flag)

## 🤬 Gotchas

1. **Static metadata**: EDID bytes are effectively baked into the display's
   firmware at manufacturing/assembly time: **they do not change** when the user
   switches the current resolution/refresh/HDR mode, and they **do not tell you
   the active mode** (only OS/GPU APIs can do that).
2. **Unreliable values**: EDID data quality varies _wildly_. Blocks can be
   incomplete, wrong, copy-pasted across models, updated in later revisions, or
   even spoofed/overridden by docks, KVMs, adapters, and drivers. Do not assume
   that EDID data is 100% accurate or trustworthy.
3. **Non-unique**: EDIDs are not guaranteed to be globally unique. In
   particular, serial numbers are often missing or duplicated.

If you need robust display identification and "what's active right now?"
answers, treat EDID as an identity _hint_ + capability _claims_, and combine it
with other signals (OS display IDs, connector/path info, sink OUI/vendor blocks,
and runtime mode queries).

# 🆔 Vendor IDs

Plug-n-Play Vendor IDs (aka PNP IDs or VIDs) are 3-letter codes that uniquely
identify the company that manufactured the display.

Vendor IDs consist of 3 uppercase Latin letters (A-Z). Manufacturers can and
often do have multiple VIDs.

For example, the most common VIDs in consumer monitors/TVs are:

| VID   | Manufacturer             |  Models |
| :---- | :----------------------- | ------: |
| `ACI` | Asus                     |  `5546` |
| `ACR` | Acer                     |  `9266` |
| `AOC` | AOC International        |  `7081` |
| `APP` | Apple                    |  `1245` |
| `AUO` | AU Optronics             |  `2103` |
| `AUS` | Asus                     |  `4093` |
| `BNQ` | BenQ                     |  `6499` |
| `BBY` | Best Buy                 |   `283` |
| `DEL` | Dell                     | `18260` |
| `GBT` | Gigabyte                 |  `1052` |
| `GSM` | LG                       | `14288` |
| `HEC` | Hisense                  |   `437` |
| `HPN` | Hewlett Packard          |  `3901` |
| `HWP` | Hewlett Packard          |  `4938` |
| `LCD` | Toshiba                  |   `165` |
| `LEN` | Lenovo                   |  `3755` |
| `LGD` | LG                       |  `1294` |
| `LPL` | LG Philips               |   `190` |
| `MEI` | Panasonic                |   `408` |
| `MSI` | Micro-Star International |  `1963` |
| `NEC` | NEC Corporation          |   `877` |
| `PHL` | Philips                  |  `5920` |
| `SAM` | Samsung                  | `18273` |
| `SDC` | Samsung                  |   `331` |
| `SHP` | Sharp                    |  `1260` |
| `SNY` | Sony                     |  `1011` |
| `TCL` | TCL Corporation          |   `585` |
| `TOL` | TCL Corporation          |     `3` |
| `TSB` | Toshiba                  |   `332` |
| `VIZ` | Vizio                    |   `634` |
| `VSC` | ViewSonic                |  `2733` |
| `WOR` | Dell                     |   `132` |

## VID database

There is no single canonical, correct, complete list of all known VIDs, so I
merged the following sources together and cleaned them up as best I could:

1. My own custom list of manually-curated VIDs and short brand names for major
   and notable manufacturers.
2. [@linuxhw/EDID](https://github.com/linuxhw/EDID) - Repository of decoded
   EDIDs from real-world digital and analog monitors, collected by Linux users
   at [linux-hardware.org](https://linux-hardware.org).
3. [Lansweeper Knowledge Base article](https://community.lansweeper.com/t5/managing-assets/list-of-3-letter-monitor-manufacturer-codes/ta-p/64429)
4. [`pnp.ids` from @vcrhonek/hwdata](https://github.com/vcrhonek/hwdata/blob/428ad3882/pnp.ids) -
   Derived from the "official" UEFI registry, with custom patches for
   correctness/completeness.
5. "Official" UEFI registry (incomplete and low quality):
   - [CSV](https://uefi.org/UEFI-PNP-Export)
   - [HTML](https://uefi.org/PNP_ID_List)
   - [PDF](https://uefi.org/sites/default/files/resources/PNPID_List.pdf)

The `getVendorInfo(vid)` function searches each dataset for the corresponding ID
and returns the "highest-quality" name it can find.

## VID deprecation

According to the
[Unified Extensible Firmware Interface Forum](https://uefi.org/PNP_ACPI_Registry):

> **Sunset of Vendor IDs in PnP Form**
>
> Starting at the end of 2024, the UEFI Forum no longer issues new 3-letter Plug
> and Play (PnP) Vendor Identifiers (a "VID"). For ACPI implementation purposes,
> a 4-letter ACPI ID can be used for all situations where the ID is needed, for
> example in creating device identifiers.

As of early 2026, no manufacturers are using ACPI IDs yet; VIDs are still the
standard identifier used in all displays.

# ⚠️ Caveats

## 🔩 1. Usefulness > exactness

This library focuses on returning _useful_ information, not forensic-quality
precision.

It aims to make it easy for you to answer 3 simple questions:

1. What's the name/model of a display?
2. Who made it?
3. What consumer-level features does it (claim to) support?
   - Resolutions, refresh rates, VRR, HDR, etc.

If an EDID contains values that are _obviously stupid_ - e.g., "Manufacture
Year: 2319" (300 years in the future) or "Product Name: >>>???" (straight-up
garbage) - this library tries to sanitize or omit them, _so you don't have to_.

This approach is fundamentally different than that of `edid-decode`, which
dutifully returns _exactly_ what's in an EDID, even if it's total nonsense.

If you need reference-quality precision, or you need a tool that supports every
conceivable EDID extension, I _highly_ recommend using `edid-decode` instead.
It's a really impressive project.

`edid-decode` is both a C++ library and a CLI. It's mainly written for Linux,
but with a bit of work it can be compiled on macOS and cross-compiled for
Windows. It also comes with a WASM version that supports both browsers and
Node.js:

- [Web UI demo (WASM)](https://hverkuil.home.xs4all.nl/edid-decode/edid-decode.html)
- [Git repo (LinuxTV.org)](https://git.linuxtv.org/v4l-utils.git)
  - [GitHub mirror](https://github.com/gjasny/v4l-utils)

The downside of `edid-decode` is that it does not provide strong type
definitions or JSON output, and the WASM version is not easy to use in a strict
TypeScript project - especially if you need to support multiple JS runtimes and
both ESM+CJS.

## 💩 2. EDID data quality

EDID data quality varies wildly.

It can be incomplete, wrong, reused across multiple display models, and
spoofed/overridden by docks, KVMs, adapters, and drivers.

Do not assume that EDID data is 100% accurate or trustworthy. It's a hint, not a
guarantee.

# 🛠️ Development

Install the development dependencies.

```bash
npm ci
```

Run the tests with Node and the repository's checked-in fixtures. The suite runs
offline after `npm ci` and needs no submodules or extra CLI tools.

```bash
npm test -- --run
```

Build the library:

```bash
npm run build
```

Initialize the source datasets to update the EDID vendor ID databases. The Linux
Hardware dataset also supports capture research and fixture refreshes.

```bash
git submodule update --init submodules/linuxhw-edid submodules/hwdata-edid
npm run update
```

# 📚 Documentation, specifications, and resources

## VESA public standards

PDFs: https://archive.org/details/VESAPublicStandards

## `libdisplay-info` library

`libdisplay-info` is an EDID and DisplayID parsing library written in C.

- [freedesktop.org source code](https://gitlab.freedesktop.org/emersion/libdisplay-info)
  - [API documentation](https://emersion.pages.freedesktop.org/libdisplay-info/)
  - [`edid-decode` subproject branch](https://gitlab.freedesktop.org/emersion/libdisplay-info/-/tree/edid-decode-subproject)
  - [`wasm` branch](https://gitlab.freedesktop.org/emersion/libdisplay-info/-/tree/wasm)
- [LineageOS fork](https://github.com/LineageOS/android_external_libdisplay-info-upstream)
- [Chromium mirror](https://chromium.googlesource.com/external/gitlab.freedesktop.org/emersion/libdisplay-info/)
- [GitHub mirror](https://github.com/gjasny/v4l-utils)

## `edid-decode` CLI

`edid-decode` is an EDID and DisplayID parsing library and CLI written in C++.

- [`edid-decode` source code](https://git.linuxtv.org/v4l-utils.git/tree/utils/edid-decode)
  - [WASM version](https://git.linuxtv.org/v4l-utils.git/tree/utils/edid-decode/emscripten)
- [My fork - compiles on macOS and Win32](https://github.com/acdvorak/linux-edid-decoder-macos/tree/win32)

## Windows Hardware Design

[Display Component Guidelines](https://learn.microsoft.com/en-us/windows-hardware/design/component-guidelines/display)

> ### Dynamic refresh rate switching for media content
>
> On supported hardware, Windows 10 automatically and seamlessly switches the
> refresh rate to better match the frame rate of any full-screen videos that are
> playing. For example, when playing a 24fps video (film), Windows 10 switches
> to 24 Hz or 48 Hz. When playing a 30fps video (NTSC TV), Windows 10 switches
> to 30 Hz.
>
> ### Adaptive sync for gaming
>
> On supported hardware, Windows 10 (version 1903 and later) supports
> automatically synchronizing the refresh rate to the presentation rate of games
> running fullscreen.
>
> ### High dynamic range (HDR) and wide color gamut (WCG)
>
> On supported hardware, Windows 10 supports high dynamic range (HDR) displays
> which may optionally have a color gamut wider than sRGB. This is referred to
> as Windows Advanced Color. When Advanced Color is active on a display, Windows
> 10 will automatically manage the colors for all applications in order to
> ensure color accuracy and consistency.
>
> ### Display descriptors
>
> The Windows display stack relies on accurate information reported in a
> display's hardware descriptor. Windows supports VESA Extended Display
> Identifier (EDID) descriptors, as well as limited support for DisplayID
> descriptors.
>
> For all descriptors, Windows depends on the following pieces of information
> (read directly from the descriptor):
>
> | Descriptor feature                                      | Requirement                       | Notes                                                                                    |
> | :------------------------------------------------------ | :-------------------------------- | :--------------------------------------------------------------------------------------- |
> | Physical size                                           | Required                          | Used for DPI scaling calculations. Projectors may set the physical size to zero.         |
> | Native resolution                                       | Required                          | Used for DPI scaling calculations and selecting the default mode                         |
> | Unique serial number per device                         | Required                          | Used to track user preferences for individual displays                                   |
> | Unique model name                                       | Required                          | Used to identify models for providing friendly names, monitor drivers, and OEM overrides |
> | Colorimetry data (e.g. white point and color primaries) | Required for HDR and WCG displays | Tolerance is expected to have ∆E < 5                                                     |
> | Luminance and HDR static tone mapping data              | Required for HDR and WCG displays |                                                                                          |
>
> Windows specifically supports the following display descriptor formats for the
> above features:
>
> | Descriptor format                          | Windows 10 support     | Windows 11 support     | Requirement                                                                                     |
> | :----------------------------------------- | :--------------------- | :--------------------- | :---------------------------------------------------------------------------------------------- |
> | EDID 1.4 base block                        | Supported              | Supported              | Required for displays with an EDID                                                              |
> | CEA-861 extension blocks                   | Supported              | Supported              |                                                                                                 |
> | CTA-861.3-A HDR static metadata extension  | Supported              | Supported              | Required for HDR displays with an EDID on Windows 10, see below for HDR descriptor requirements |
> | DisplayID 1.3 (as an EDID extension block) | Not supported, ignored | Not supported, ignored | Graphics drivers may support extended timing information                                        |
> | DisplayID 2.0 (in standalone block)        | Supported              | Supported              | See below for DisplayID 2.0 requirements                                                        |
> | DisplayID 2.0 (as an EDID extension block) | Not supported, ignored | Supported              | See below for DisplayID 2.0 requirements                                                        |
>
> ### HDR display descriptor requirements
>
> Windows 10 does not support DisplayID 2.0 as an EDID extension block, so HDR
> displays should use an EDID with a CTA-861.3-A HDR static metadata extension,
> or a standalone DisplayID 2.0 block without an EDID.
>
> Windows 11 adds support for DisplayID 2.0 as an EDID extension block, but
> requires that HDR properties be specified using a DisplayID 2.0 Display
> Parameters block for colorimetry and a DisplayID 2.0 Display Features block
> for EOTF support. Windows 11 does not support HDR parameters to be specified
> in a CTA-861.3-A embedded in a DisplayID sub-block.
>
> ### DisplayID 2.0 requirements
>
> Windows does not support DisplayID 1.x blocks, and always ignores them.
>
> Windows 10 has limited support for standalone DisplayID 2.0 descriptors. These
> descriptors are only utilized if the monitor has no EDID.
>
> Windows 11 adds support for qualifying DisplayID 2.0 descriptors embedded in
> EDID extension blocks. Windows 11 also now prefers qualifying DisplayID 2.0
> descriptors over EDID for all properties other than the PnP identification. In
> other words, in the presence of a qualifying DisplayID 2.0 descriptor, legacy
> EDID blocks are assumed to be deprecated legacy blocks maintained only for
> older systems. Therefore, it's important that a DisplayID 2.0 descriptor fully
> encompass all properties to identify and describe a monitor.
>
> The DisplayID 2.1 specification adds clarifications around requirements for
> DisplayID descriptors, both embedded in an EDID extension and standalone.
> Windows 11 requires that DisplayID 2.0 descriptors follow these requirements
> precisely in order for the descriptor to be considered a "qualifying"
> DisplayID 2.0 descriptor. If Windows finds that the DisplayID block does not
> meet these requirements, the block is entirely ignored and the system falls
> back to only using the EDID. In particular:
>
> - The DisplayID container must have version 2.0 or later.
> - The first sub-block must be a valid Product Identification sub-block.
> - There must be at least one Type VII timing sub-block as the first mode block
>   declaring the native mode.
> - There must be a valid Display Parameters sub-block.
>
> Windows 11 prefers descriptors in the following order:
>
> - Standalone DisplayID 2.0 descriptor (if qualifying)
> - DisplayID 2.0 descriptor embedded in EDID extension blocks (if qualifying)
> - EDID
>
> ### Connectivity standards
>
> #### DisplayPort and Embedded DisplayPort (eDP)
>
> On supported hardware, Windows 10 and Windows 11 support displays connected
> via the DisplayPort standard, including daisy-chaining and multi-stream
> topology (MST) configurations with multiple monitors attached to a hub device.
>
> #### Miracast
>
> On supported hardware, Windows 10 and Windows 11 support wireless projection
> over Miracast.

## Windows Runtime API

- [`Windows.Devices.Display` Namespace](https://learn.microsoft.com/en-us/uwp/api/windows.devices.display?view=winrt-26100)
  - EDID and DisplayID information
  - Windows 10, version 1803+ (introduced in 10.0.17134.0)
  - [`DisplayMonitor` Class](https://learn.microsoft.com/en-us/uwp/api/windows.devices.display.displaymonitor?view=winrt-26100)
  - [`DisplayMonitorConnectionKind` Enum](https://learn.microsoft.com/en-us/uwp/api/windows.devices.display.displaymonitorconnectionkind?view=winrt-26100)
  - [`DisplayMonitorDescriptorKind` Enum](https://learn.microsoft.com/en-us/uwp/api/windows.devices.display.displaymonitordescriptorkind?view=winrt-26100)
  - [`DisplayMonitorPhysicalConnectorKind` Enum](https://learn.microsoft.com/en-us/uwp/api/windows.devices.display.displaymonitorphysicalconnectorkind?view=winrt-26100)
  - [`DisplayMonitorUsageKind` Enum](https://learn.microsoft.com/en-us/uwp/api/windows.devices.display.displaymonitorusagekind?view=winrt-26100)

# 🥇 Credit

This package is a TypeScript fork of https://github.com/dgallegos/edidreader.
They did all the hard work of figuring out how to actually parse the giant ball
of crazy that is EDID; all I did was slap some typedefs on top of it.
