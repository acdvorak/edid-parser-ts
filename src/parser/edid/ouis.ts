/**
 * TODO(acdvorak): Migrate TO this enum, AWAY from `IeeeOuiTypeMap`.
 *
 * @see https://github.com/gjasny/v4l-utils/blob/bd0aabb96/utils/edid-decode/oui.h
 */
// prettier-ignore
export enum KnownOuiEnum {
  //
  // http://standards-oui.ieee.org/oui/oui.txt
  //

  /** HDMI 1.4 */
  HDMI      = 0x000c03,

  /** HDMI 2.0 and newer */
  HDMIForum = 0xc45dd8,

  /** HDR10+ dynamic HDR metadata */
  HDR10Plus = 0x90848b,

  /** Dolby Vision dynamic HDR metadata */
  Dolby     = 0x00d046,

  /** AMD VRR and luminance */
  AMD       = 0x00001a,

  /** NVIDIA VRR? */
  NVIDIA    = 0x00044b,

  /** ??? */
  ASUS      = 0x000c6e,

  /** ??? */
  Apple1    = 0x0010fa,

  /** ??? */
  MSTAR     = 0x0014b9,

  /** ??? */
  InFocus   = 0x00e047,

  /** ??? */
  Microsoft = 0xca125c,

  /** ??? */
  THX       = 0x0012FA,

  //
  // http://standards-oui.ieee.org/cid/cid.txt
  //

  UHDA      = 0x1abbfb,
  VESA      = 0x3a0292,

  //
  // https://uefi.org/pnp_id_list
  //

  Apple2    = 0x41505000,
}
