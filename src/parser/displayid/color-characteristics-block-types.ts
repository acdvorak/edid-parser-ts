import type { DisplayIdDataBlockBase } from '../parser-types';

export interface DisplayIdXyPoint {
  x: number;
  y: number;
}

export interface DisplayIdColorCharacteristicsDataBlock extends DisplayIdDataBlockBase {
  blockType: 'color_characteristics';
  usesSpatialColor?: boolean;
  usesCie1931?: boolean;
  primary1?: DisplayIdXyPoint;
  primary2?: DisplayIdXyPoint;
  primary3?: DisplayIdXyPoint;
  whitePoint?: DisplayIdXyPoint;
}
