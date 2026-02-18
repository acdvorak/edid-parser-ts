/**
 * @license MIT
 * Copyright (c) 2026 Andrew C. Dvorak <andy@andydvorak.net>
 */

/**
 * EDID base-block "Basic Display Parameters / Features".
 *
 * Captures how the display should be driven (digital vs analog, sync support,
 * power management, gamma) and includes a best-effort physical size summary.
 */
export interface BasicDisplayParams {
  /** True for digital inputs (HDMI/DP/DVI); false indicates an analog interface (VGA-era). */
  isDigital?: boolean;

  /** Legacy VESA DFP (Digital Flat Panel) compatibility flag. */
  isVesaDfpCompatible?: boolean;

  /** For analog inputs: encoded white/sync signal level information. */
  whiteSyncLevels?: number;

  /** For analog inputs: indicates the blanking level equals the black level. */
  isBlankToBlack?: boolean;

  /** For analog inputs: supports separate horizontal/vertical sync signals. */
  isSeparateSyncSupported?: boolean;

  /** For analog inputs: supports composite sync. */
  isCompositeSyncSupported?: boolean;

  /** For analog inputs: supports sync-on-green. */
  isSyncOnGreen?: boolean;

  /** For analog inputs: indicates serrated vsync timing. */
  isVsyncSerrated?: boolean;

  /**
   * Largest physical image size supported by all DTDs and display modes.
   *
   * ⚠️ WARNING: May not be accurate!
   *
   * Some manufacturers copy/paste EDID data across multiple models.
   */
  physicalWidthInMm?: number;

  /**
   * Largest physical image size supported by all DTDs and display modes.
   *
   * ⚠️ WARNING: May not be accurate!
   *
   * Some manufacturers copy/paste EDID data across multiple models.
   */
  physicalHeightInMm?: number;

  /**
   * Approximate diagonal screen size in inches.
   *
   * Calculated from {@link physicalWidthInMm} and {@link physicalHeightInMm}.
   */
  diagonalInches?: number;

  /** Approximate display gamma (tone curve), as reported by EDID (often unreliable). */
  displayGamma?: number;

  /** Supports DPMS "standby" power state. */
  supportsDpmsStandby?: boolean;

  /** Supports DPMS "suspend" power state. */
  supportsDpmsSuspend?: boolean;

  /** Supports DPMS "active off" power state. */
  supportsDpmsActiveOff?: boolean;

  /**
   * Raw EDID display type / color-support code.
   *
   * Meaning depends on {@link isDigital} (analog display type vs digital color
   * encoding support).
   */
  displayTypeCode?: number;

  /** Indicates the display's default color space follows the sRGB standard. */
  isStandardSRgb?: boolean;

  /** Indicates a "preferred timing mode" is specified (usually the first DTD). */
  isPreferredTiming?: boolean;

  /** Indicates support for the legacy GTF timing formula. */
  isGtfSupported?: boolean;
}

/**
 * EDID base-block Standard Timing entry.
 *
 * A compact description of a supported resolution and refresh rate.
 */
export interface StandardDisplayMode {
  /** Horizontal active pixel count (width) for this standard timing. */
  xResolutionPx?: number;

  /** Aspect-ratio code for this timing (used to derive height from width). */
  xyPixelRatio?: number;

  /** Vertical refresh rate in Hz for this timing. */
  vertFreqHz?: number;
}

/**
 * Aspect-ratio hint encoded by an EDID Standard Timing.
 */
export interface XyPixelRatio {
  string: '16:10' | '4:3' | '5:4' | '16:9';
}

/**
 * EDID base-block chromaticity data for the RGB primaries and white point.
 *
 * These x/y coordinates are used for describing the display's color space.
 */
export interface ChromaticityCoordinates {
  /** Red primary x coordinate (raw 10-bit EDID value, 0-1023). */
  redX?: number;

  /** Red primary x coordinate normalized to 0-1 (raw / 1024). */
  redXCoords?: number;

  /** Red primary y coordinate (raw 10-bit EDID value, 0-1023). */
  redY?: number;

  /** Red primary y coordinate normalized to 0-1 (raw / 1024). */
  redYCoords?: number;

  /** Green primary x coordinate (raw 10-bit EDID value, 0-1023). */
  greenX?: number;

  /** Green primary x coordinate normalized to 0-1 (raw / 1024). */
  greenXCoords?: number;

  /** Green primary y coordinate (raw 10-bit EDID value, 0-1023). */
  greenY?: number;

  /** Green primary y coordinate normalized to 0-1 (raw / 1024). */
  greenYCoords?: number;

  /** Blue primary x coordinate (raw 10-bit EDID value, 0-1023). */
  blueX?: number;

  /** Blue primary x coordinate normalized to 0-1 (raw / 1024). */
  blueXCoords?: number;

  /** Blue primary y coordinate (raw 10-bit EDID value, 0-1023). */
  blueY?: number;

  /** Blue primary y coordinate normalized to 0-1 (raw / 1024). */
  blueYCoords?: number;

  /** White point x coordinate (raw 10-bit EDID value, 0-1023). */
  whiteX?: number;

  /** White point x coordinate normalized to 0-1 (raw / 1024). */
  whiteXCoords?: number;

  /** White point y coordinate (raw 10-bit EDID value, 0-1023). */
  whiteY?: number;

  /** White point y coordinate normalized to 0-1 (raw / 1024). */
  whiteYCoords?: number;
}

/**
 * EDID Detailed Timing Descriptor (DTD).
 *
 * A full timing model for one video mode: active pixels, blanking, sync pulses,
 * physical size, and flags like interlaced/stereo.
 */
export interface Dtd {
  /** Pixel clock in MHz for this timing. */
  pixelClockMhz?: number;

  /** Horizontal active pixel count (visible width). */
  horizontalActivePixels?: number;

  /** Horizontal blanking pixel count (front porch + sync + back porch). */
  horizontalBlankLineCount?: number;

  /** Vertical active line count (visible height). */
  verticalActivePixels?: number;

  /** Vertical blanking line count (front porch + sync + back porch). */
  verticalBlankLineCount?: number;

  /** Horizontal sync offset (front porch) in pixels. */
  horizontalSyncOffsetPixels?: number;

  /** Horizontal sync pulse width in pixels. */
  horizontalSyncPulsePixels?: number;

  /** Vertical sync offset (front porch) in lines. */
  verticalSyncOffset?: number;

  /** Vertical sync pulse width in lines. */
  verticalSyncPulseLineCount?: number;

  /** Reported physical image width in millimeters for this timing. */
  horizontalDisplaySizeInMm?: number;

  /** Reported physical image height in millimeters for this timing. */
  verticalDisplaySizeInMm?: number;

  /** Diagonal physical size derived from {@link horizontalDisplaySizeInMm} and {@link verticalDisplaySizeInMm}. */
  diagonalDisplaySizeInMm?: number;

  /** Horizontal border pixels (rarely used). */
  horizontalBorderPixels?: number;

  /** Vertical border lines (rarely used). */
  verticalBorderLines?: number;

  /** True if the timing is interlaced (vs progressive). */
  isInterlaced?: boolean;

  /** Stereo signaling mode (raw EDID code). */
  stereoModeCode?: number;

  /** Sync signaling type (raw EDID code; affects how other sync flags are interpreted). */
  syncTypeCode?: number;

  /** Vertical sync polarity (only meaningful for some digital separate-sync modes). */
  vSyncPolarity?: boolean;

  /** Serrated vsync flag (meaning depends on {@link syncTypeCode}). */
  vSyncSerrated?: boolean;

  /** For some analog sync types: indicates sync is present on all RGB lines. */
  syncAllRGBLines?: boolean;

  /** Horizontal sync polarity (meaning depends on {@link syncTypeCode}). */
  hSyncPolarity?: boolean;

  /** Two-way stereo flag (raw EDID bit). */
  twoWayStereo?: boolean;
}

/**
 * Best-guess "preferred" native timing for the display.
 *
 * Typically derived from the EDID's preferred DTD and paired with the display's
 * reported physical size.
 */
export interface NativeResolution {
  /**
   * Width in pixels.
   *
   * @example 3840
   */
  activeHorizontalPixels: number;

  /**
   * Height in pixels.
   *
   * @example 2160
   */
  activeVerticalLines: number;

  /**
   * ⚠️ WARNING: May not be accurate!
   *
   * Some manufacturers copy/paste EDID data across multiple models.
   * For example, the 65in version of the S95C reports an 85in diagonal here.
   *
   * @example 1872
   */
  physicalWidthInMm: number;

  /**
   * ⚠️ WARNING: May not be accurate!
   *
   * Some manufacturers copy/paste EDID data across multiple models.
   * For example, the 65in version of the S95C reports an 85in diagonal here.
   *
   * @example 1053
   */
  physicalHeightInMm: number;

  /**
   * Approximate diagonal screen size in inches.
   *
   * Calculated from {@link physicalWidthInMm} and {@link physicalHeightInMm}.
   */
  diagonalInches?: number;

  /** True if the preferred timing is interlaced rather than progressive. */
  isInterlaced: boolean;

  /** Approximate refresh rate in Hz for the preferred timing. @example 60 */
  refreshRateHz: number;
}

/**
 * SPWG (Standard Panels Working Group) metadata encoded in monitor
 * descriptors 3 and 4.
 */
export interface SpwgData {
  /** SPWG module revision value (from byte 17 of DTD #2). */
  moduleRevision: number;

  descriptor3: SpwgDescriptor3;
  descriptor4: SpwgDescriptor4;
}

/** SPWG descriptor #3 (part numbers + supplier EEDID revision). */
export interface SpwgDescriptor3 {
  /** PC maker part number (5-byte SPWG field). */
  pcMakerPartNumber: string;

  /** LCD supplier EEDID revision byte. */
  lcdSupplierEedidRevision: number;

  /** LCD manufacturer part number (7-byte SPWG field). */
  manufacturerPartNumber: string;
}

/** SPWG descriptor #4 (SMBus + channel/test flags). */
export interface SpwgDescriptor4 {
  /** Raw SMBus bytes (8 values). */
  smbusValues: number[];

  /** LVDS channel count value encoded by SPWG descriptor #4. */
  lvdsChannels: number;

  /** True when the SPWG panel self-test flag is present. */
  isPanelSelfTestPresent: boolean;
}
