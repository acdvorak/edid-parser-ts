# Decoder report excerpts

Linux Hardware supplied the source captures under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). All source paths
below are pinned to archive commit `9c0c1bffc9c0f1cb2044115149a5ecb1652803f8`.

- `acer-xv273k-tile-1-current.txt` keeps the DisplayID section of the second
  Acer tile. Its source EDID replaces the base serial with `123456`, removes the
  standalone CTA extension, and updates the base extension count and checksum.
  The excerpt omits established timing rows.
  [Acer source capture](https://github.com/linuxhw/EDID/blob/9c0c1bffc9c0f1cb2044115149a5ecb1652803f8/Digital/Acer/ACR06B1/A81EDE4A6F3E)
- `lenovo-len9051-archive.txt` keeps both copies of the repeated payload in the
  historical report. The excerpt omits the hex and ASCII rendering inside the
  unknown-extension prose. The archive does not give this report's decoder
  version.
  [Lenovo source capture](https://github.com/linuxhw/EDID/blob/9c0c1bffc9c0f1cb2044115149a5ecb1652803f8/Digital/Lenovo/LEN9051/089ADA54309F)
- `edo-edo1420-current.txt` uses one verified copy of the repeated original
  payload. It zeros the base serial at offsets 12–15 and updates the base
  checksum at offset 127. The DisplayID section is intact.
  [EDO source capture](https://github.com/linuxhw/EDID/blob/9c0c1bffc9c0f1cb2044115149a5ecb1652803f8/Digital/EDO/EDO1420/2601BEF2BAB6)
- `philips-4650-archive.txt` keeps the archived hex payload and the report's
  four nominal-only standard timing rows and two identical calculated rows. The
  excerpt omits established timings and diagnostic details.
  [Philips source capture](https://github.com/linuxhw/EDID/blob/9c0c1bffc9c0f1cb2044115149a5ecb1652803f8/Digital/Philips/PHL4650/B71BE60820B8)
- `synthetic-cta-current.txt` uses the first copy of the Lenovo base block and
  changes the base extension count and checksum. Its synthetic CTA extension
  includes duplicate video and audio descriptors, reserved video slots and an
  unknown VIC, an out-of-range map bit, explicit zero HDR and VRR codes, and an
  interlaced detailed timing.
  [Lenovo source capture](https://github.com/linuxhw/EDID/blob/9c0c1bffc9c0f1cb2044115149a5ecb1652803f8/Digital/Lenovo/LEN9051/089ADA54309F)

The current reports came from macOS arm64 `edid-decode 1.33.0-5459` at
`2c78d725d660dfa4fe6437d33c4f77409f6d0382` with
`--hide-serial-numbers --skip-sha --short-timings`. The executable SHA-256 was
`2cde9ba33a77716d83f5669438b4d5405edf0e58f52a85bd9c68a1b7d77610ef`. The importer
tests bind each report to a committed expected payload SHA-256.
[Decoder source](https://github.com/acdvorak/linux-edid-decoder-macos/tree/2c78d725d660dfa4fe6437d33c4f77409f6d0382)
