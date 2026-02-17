/** 3D stereo support flags. */
export enum Stereo3dSupportEnum {
  /** Always mono. */
  mono_only = 0b00,
  /** Always stereo. */
  stereo_only = 0b01,
  /** Mono or stereo depending on user action. */
  user_selectable = 0b10,
  /** Reserved value. */
  reserved = 0b11,
}

export type Stereo3dSupportKind = keyof typeof Stereo3dSupportEnum;
