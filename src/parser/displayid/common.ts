/** 3D stereo support flags. */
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
