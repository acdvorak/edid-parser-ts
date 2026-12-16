import type { AdaptiveSyncBlock } from './adaptive-sync-block';
import type { ColorCharacteristicsBlock } from './color-characteristics-block';
import type { Cta861DisplayIdBlock } from './cta-861-displayid-block';
import type { DisplayInterfaceBlock } from './display-interface-block';
import type { DisplayInterfaceFeaturesBlock } from './display-interface-features-block';
import type { DisplayParamsBlock } from './display-params-block';
import type { DynamicVideoTimingBlock } from './dynamic-video-timing-block';
import type { ProductIdBlock } from './product-id-block';
import type {
  Type1DetailedTimingBlock,
  Type1DetailedTimingDescriptor,
} from './type-1-timing-detailed';
import type {
  Type2DetailedTimingBlock,
  Type2DetailedTimingDescriptor,
} from './type-2-timing-detailed';
import type {
  Type3ShortTimingBlock,
  Type3ShortTimingDescriptor,
} from './type-3-timing-short';
import type {
  Type4ShortTimingBlock,
  Type4ShortTimingDescriptor,
} from './type-4-timing-short-dmt-id';
import type {
  Type5ShortTimingBlock,
  Type5ShortTimingDescriptor,
} from './type-5-timing-short';
import type {
  Type6DetailedTimingBlock,
  Type6DetailedTimingDescriptor,
} from './type-6-timing-detailed';
import type {
  Type7DetailedTimingBlock,
  Type7DetailedTimingDescriptor,
} from './type-7-timing-detailed';
import type { Type8EnumeratedTimingBlock } from './type-8-timing-enumerated';
import type {
  Type9FormulaTimingBlock,
  Type9FormulaTimingDescriptor,
} from './type-9-timing-formula';
import type { UnknownDisplayIdBlock } from './unknown-displayid-block';

export * from './adaptive-sync-block';
export type { AggregateDisplayIdData } from './aggregate-displayid-data';
export * from './color-characteristics-block';
export * from './common';
export * from './cta-861-displayid-block';
export * from './display-interface-block';
export * from './display-interface-features-block';
export * from './display-params-block';
export * from './dynamic-video-timing-block';
export * from './product-id-block';
export * from './type-1-timing-detailed';
export * from './type-2-timing-detailed';
export * from './type-3-timing-short';
export * from './type-4-timing-short-dmt-id';
export * from './type-5-timing-short';
export * from './type-6-timing-detailed';
export * from './type-7-timing-detailed';
export * from './type-8-timing-enumerated';
export * from './type-9-timing-formula';
export type * from './unknown-displayid-block';

export type ValidDisplayIdBlock =
  | AdaptiveSyncBlock
  | ColorCharacteristicsBlock
  | Cta861DisplayIdBlock
  | DisplayInterfaceBlock
  | DisplayInterfaceFeaturesBlock
  | DisplayParamsBlock
  | DynamicVideoTimingBlock
  | ProductIdBlock
  | Type1DetailedTimingBlock
  | Type2DetailedTimingBlock
  | Type3ShortTimingBlock
  | Type4ShortTimingBlock
  | Type5ShortTimingBlock
  | Type6DetailedTimingBlock
  | Type7DetailedTimingBlock
  | Type8EnumeratedTimingBlock
  | Type9FormulaTimingBlock;

export type AnyDisplayIdBlock = ValidDisplayIdBlock | UnknownDisplayIdBlock;

export type DisplayIdBlockKind = ValidDisplayIdBlock['kind'];

export type DisplayIdBlockTag = ValidDisplayIdBlock['tag'];

export type AnyDisplayIdTimingDescriptor =
  | Type1DetailedTimingDescriptor
  | Type2DetailedTimingDescriptor
  | Type3ShortTimingDescriptor
  | Type4ShortTimingDescriptor
  | Type5ShortTimingDescriptor
  | Type6DetailedTimingDescriptor
  | Type7DetailedTimingDescriptor
  | Type9FormulaTimingDescriptor;
