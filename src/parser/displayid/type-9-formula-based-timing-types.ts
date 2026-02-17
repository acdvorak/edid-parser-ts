/**
 * DisplayID 2.0 Type IX Timing - Formula-based Data Block (tag 0x24).
 *
 * Parses one block containing N 6-byte formula-based timing descriptors.
 */
export interface Type9FormulaBasedTimingBlock {
  /** Data block tag byte. Always 0x24. */
  readonly tag: 0x24;

  /** Block revision (bits 2:0 of byte 0x01). */
  readonly revision: number;

  /** Payload length in bytes (byte 0x02). */
  readonly payloadLength: number;

  /** Formula-based timing descriptors in priority order. */
  readonly descriptors: readonly TypeIxFormulaBasedTimingDescriptor[];
}

/** Formula/algorithm selector (descriptor byte 0, bits 2:0). */
export enum TimingFormulaAlgorithm {
  /** CVT v1.2+ standard blanking. */
  Cvt12OrHigherStandardBlanking = 0b000,
  /** CVT v1.1+ reduced blanking. */
  Cvt11OrHigherReducedBlanking = 0b001,
  /** CVT v1.2+ reduced blanking. */
  Cvt12OrHigherReducedBlanking = 0b010,
}

/** 3D stereo support flags (descriptor byte 0, bits 6:5). */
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

/** One 6-byte Type IX formula-based timing descriptor. */
export interface TypeIxFormulaBasedTimingDescriptor {
  /** Timing formula/algorithm. */
  readonly algorithm: TimingFormulaAlgorithm | number;

  /** True if refreshRate * (1000/1001) is supported (descriptor byte 0, bit 4). */
  readonly supportsVideoOptimizedRefreshRate: boolean;

  /** 3D stereo support field. */
  readonly stereo3dSupport: Stereo3dSupport;

  /** Horizontal active image pixels (bytes 1-2, little-endian). */
  readonly horizontalActivePixels: number;

  /** Vertical active image lines (bytes 3-4, little-endian). */
  readonly verticalActiveLines: number;

  /**
   * Refresh rate in Hz (byte 5).
   *
   * Spec allows 1..256 Hz encoded as 0x00..0xFF. This parser maps 0x00 to 256.
   */
  readonly refreshRateHz: number;

  /** Raw refresh rate byte value (0x00..0xFF). */
  readonly refreshRateRaw: number;
}

export interface ParsedBlock<TBlock> {
  /** Parsed block object. */
  readonly block: TBlock;
  /** Total length in bytes including 3-byte header. */
  readonly byteLength: number;
}
