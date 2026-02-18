import { type ParsedEdid, parseEdid } from './parser/edid/index';
import {
  type EdidVendorId,
  type EdidVendorName,
  getVendorInfo,
  type VendorInfo,
} from './vendor/index';

export * as DisplayID from './parser/displayid/index';
export * as EDID from './parser/edid/index';
export type * as Vendor from './vendor/index';

export type { EdidVendorId, EdidVendorName, ParsedEdid, VendorInfo };
export { getVendorInfo, parseEdid };
