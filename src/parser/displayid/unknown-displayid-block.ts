import type { DisplayIdBlockBase } from './common';

export interface UnknownDisplayIdBlock extends DisplayIdBlockBase {
  kind: 'unknown_displayid_block';
  tag: number;
  revision: number;
}
