import { parseEdid } from './parser/edid/index';
import { getVendorInfo } from './vendor/index';

// TODO(acdvorak): Export enum values, but NOT internal parsing functions/consts.
// TODO(acdvorak): Make it easy to import types directly by path
// (e.g., `import { DisplayID } from '@acdvorak/edid-parser-ts/displayid'`
// or similar) without needing to deconstruct the root export namespace.
export type * as DisplayID from './parser/displayid/index';
export type * as EDID from './parser/edid/index';
export type * as Vendor from './vendor/index';

export { getVendorInfo, parseEdid };
