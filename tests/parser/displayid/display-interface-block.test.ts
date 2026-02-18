import { describe, expect, it } from 'vitest';

import {
  DISPLAYID_DISPLAY_INTERFACE_DATA_TAG,
  parseDisplayInterfaceBlock,
} from '../../../src/parser/displayid';

describe('parseDisplayInterfaceBlock', () => {
  it('parses LVDS interface attributes and depth bitfields', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DISPLAY_INTERFACE_DATA_TAG,
      0x00,
      0x0a,
      0x12,
      0x31,
      0x07,
      0x08,
      0x11,
      0x01,
      0x23,
      0x99,
      0xba,
      0xd7,
    ]);

    const block = parseDisplayInterfaceBlock(bytes);

    expect(block.revision).toBe(0);
    expect(block.physicalInterfaceType.name).toBe('lvds_generic');
    expect(block.linkCountOrSubtype).toBe(2);
    expect(block.interfaceStandardVersion).toBe(3);
    expect(block.interfaceStandardRevision).toBe(1);
    expect(block.colorDepthRgb.bpc6).toBe(true);
    expect(block.colorDepthRgb.bpc10).toBe(true);
    expect(block.colorDepthYcbcr444.bpc12).toBe(true);
    expect(block.colorDepthYcbcr422.bpc8).toBe(true);
    expect(block.colorDepthYcbcr422.bpc16).toBe(true);
    expect(block.contentProtectionScheme.name).toBe('hdcp');
    expect(block.spreadSpectrumType).toBe(2);
    expect(block.spreadSpectrumPercent).toBe(0.9);
    expect(block.interfaceAttributes.kind).toBe('lvds_generic');
    if (block.interfaceAttributes.kind === 'lvds_generic') {
      expect(block.interfaceAttributes.colorMapping).toBe(1);
      expect(block.interfaceAttributes.supports2v8).toBe(true);
      expect(block.interfaceAttributes.supports5v).toBe(true);
      expect(block.interfaceAttributes.deMode).toBe(1);
      expect(block.interfaceAttributes.dePolarity).toBe(1);
      expect(block.interfaceAttributes.shiftClockDataStrobe).toBe(1);
    }
  });

  it('exposes analog subtype when physical interface is analog', () => {
    const bytes = new Uint8Array([
      DISPLAYID_DISPLAY_INTERFACE_DATA_TAG,
      0x00,
      0x0a,
      0x01,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
    ]);

    const block = parseDisplayInterfaceBlock(bytes);

    expect(block.physicalInterfaceType.name).toBe('analog');
    expect(block.analogSubtype).toBe(1);
  });
});
