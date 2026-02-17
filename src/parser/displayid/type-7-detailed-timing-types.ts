/**
 * DisplayID 2.0 Type VII Timing - Detailed Timing Data Block (tag 0x22).
 *
 * Parses one block containing N 20-byte detailed timing descriptors.
 */
export interface Type7DetailedTimingBlock {
  /** Data block tag byte. Always 0x22. */
  readonly tag: 0x22;

  /** Block revision (bits 2:0 of byte 0x01). */
  readonly revision: number;

  /** Payload length in bytes (byte 0x02). */
  readonly payloadLength: number;

  /** Detailed timing descriptors in priority order. */
  readonly descriptors: readonly Type7DetailedTimingDescriptor[];
}

/** Aspect ratio values for Type VII detailed timings (byte 3, bits 3:0). */
export enum AspectRatio {
  /** 1:1 */
  OneToOne = 0x0,
  /** 5:4 */
  FiveToFour = 0x1,
  /** 4:3 */
  FourToThree = 0x2,
  /** 15:9 */
  FifteenToNine = 0x3,
  /** 16:9 */
  SixteenToNine = 0x4,
  /** 16:10 */
  SixteenToTen = 0x5,
  /** 64:27 */
  SixtyFourToTwentySeven = 0x6,
  /** 256:135 */
  TwoFiftySixToOneThirtyFive = 0x7,
  /**
   * Calculate from hActive and vActive.
   * (Spec: 0x8 means "calculated".)
   */
  CalculatedFromActivePixels = 0x8,
}

/** 3D stereo support flags (byte 3, bits 6:5). */
export enum Stereo3dSupport {
  /** Always mono. */
  AlwaysMono = 0b00,
  /** Always stereo. */
  AlwaysStereo = 0b01,
  /** Mono or stereo depending on user action. */
  MonoOrStereoUserSelectable = 0b10,
  /** Reserved value. */
  Reserved = 0b11,
}

/**
 * One 20-byte Type VII Detailed Timing Descriptor.
 *
 * Note: Border fields are not present in DisplayID 2.0 Type VII and are
 * implicitly zero.
 */
export interface Type7DetailedTimingDescriptor {
  /** Pixel clock in kHz (24-bit little-endian, bytes 0-2). */
  readonly pixelClockKHz: number;

  /** Aspect ratio field. */
  readonly aspectRatio: AspectRatio | number;

  /** True if interlaced scan frame (byte 3, bit 4). */
  readonly isInterlaced: boolean;

  /** 3D stereo support field. */
  readonly stereo3dSupport: Stereo3dSupport;

  /** True if this descriptor is marked preferred (byte 3, bit 7). */
  readonly isPreferred: boolean;

  /** Horizontal active image pixels (bytes 4-5, little-endian). */
  readonly horizontalActivePixels: number;

  /** Horizontal blanking pixels (bytes 6-7, little-endian). */
  readonly horizontalBlankPixels: number;

  /** Horizontal front porch (bytes 8-9, 15-bit little-endian: byte9 bits 6:0 are high bits). */
  readonly horizontalFrontPorchPixels: number;

  /** Horizontal sync width (bytes 10-11, little-endian). */
  readonly horizontalSyncWidthPixels: number;

  /** Horizontal sync polarity (byte 9, bit 7). True = positive. */
  readonly horizontalSyncPolarityPositive: boolean;

  /** Vertical active image lines (bytes 12-13, little-endian). */
  readonly verticalActiveLines: number;

  /** Vertical blanking lines (bytes 14-15, little-endian). */
  readonly verticalBlankLines: number;

  /** Vertical front porch (bytes 16-17, 15-bit little-endian: byte17 bits 6:0 are high bits). */
  readonly verticalFrontPorchLines: number;

  /** Vertical sync width (bytes 18-19, little-endian). */
  readonly verticalSyncWidthLines: number;

  /** Vertical sync polarity (byte 17, bit 7). True = positive. */
  readonly verticalSyncPolarityPositive: boolean;
}

export interface ParsedBlock<TBlock> {
  /** Parsed block object. */
  readonly block: TBlock;
  /** Total length in bytes including 3-byte header. */
  readonly byteLength: number;
}
