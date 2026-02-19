import type { PartialDeep } from 'type-fest';
import { describe, expect, it } from 'vitest';

import type {
  Type1DetailedTimingBlock,
  Type1DetailedTimingDescriptor,
  Type7DetailedTimingBlock,
} from '#src/parser/displayid';
import type { ParsedExtensionBlock } from '#src/parser/edid';
import { parseEdid } from '#src/parser/edid/parse-edid';

import {
  BOE_CQ_NE173QHM_NZ1_BYTES, // DisplayID 1.3
  BOE_NJ_NE160QDM_NYC_BYTES, // DisplayID 1.2
  LG_31MU97_BYTES, // DisplayID 1.1
  SAMSUNG_ODYSSEY_G75F_BYTES, // DisplayID 2.0
} from '#test/edid-test-data';

const getDisplayIdExtensions = (bytes: Uint8Array): ParsedExtensionBlock[] => {
  return parseEdid(bytes, { keepRawBytes: true }).extensions.filter(
    (extension) => {
      return extension.displayId !== undefined;
    },
  );
};

describe('DisplayID integration', () => {
  it('parses LG_31MU97_BYTES DisplayID 1.1 extension data', () => {
    // submodules/linuxhw-edid/Digital/Goldstar/GSM76E7/B73B27992095

    const displayIdExtensions = getDisplayIdExtensions(LG_31MU97_BYTES);

    expect(displayIdExtensions).toHaveLength(2);
    expect(
      displayIdExtensions.every((ext) => ext.extensionType === 'displayid'),
    ).toBe(true);

    for (const extension of displayIdExtensions) {
      const displayId = extension.displayId;

      expect(displayId).toBeDefined();
      expect(displayId?.payloadLength).toBe(43);
      expect(displayId?.headerByte3).toBe(6);
      expect(displayId?.extensionCount).toBe(0);
      expect(displayId?.displayProductTypeCode).toBe(6);
      expect(displayId?.displayProductTypeLabel).toBe('direct_drive_monitor');
      expect(displayId?.dataBlocks).toHaveLength(1);

      const timingBlock = displayId?.dataBlocks[0] as Type1DetailedTimingBlock;

      expect(timingBlock.kind).toBe('type_1_detailed_timing');
      expect(timingBlock.tag).toBe(3);
      expect(timingBlock.revision).toBe(0);
      expect(timingBlock.descriptors).toHaveLength(2);
      expect(timingBlock.descriptors[0]).toMatchObject<
        PartialDeep<Type1DetailedTimingDescriptor>
      >({
        horizontalActivePixels: 4096,
        verticalActiveLines: 2160,
        flags: {
          isPreferred: true,
          isInterlaced: false,
          aspectRatioTag: { value: 7, name: 'ratio_256_135' },
        },
      });
      expect(timingBlock.descriptors[1]).toMatchObject<
        PartialDeep<Type1DetailedTimingDescriptor>
      >({
        hFrontPorchPx: 536,
        hSyncWidthPx: 64,
        vFrontPorchLines: 48,
      });
    }
  });

  it('parses BOE_NJ_NE160QDM_NYC_BYTES DisplayID 1.2 extension data', () => {
    // submodules/linuxhw-edid/Digital/BOE/BOE0B38/8B6278A4BF78

    const displayIdExtensions = getDisplayIdExtensions(
      BOE_NJ_NE160QDM_NYC_BYTES,
    );

    expect(displayIdExtensions).toHaveLength(2);
    expect(
      displayIdExtensions.every((ext) => ext.extensionType === 'displayid'),
    ).toBe(true);

    for (const extension of displayIdExtensions) {
      const displayId = extension.displayId;

      expect(displayId).toBeDefined();
      expect(displayId?.payloadLength).toBe(121);
      expect(displayId?.headerByte3).toBe(0);
      expect(displayId?.extensionCount).toBe(0);
      expect(displayId?.displayProductTypeCode).toBe(0);
      expect(displayId?.displayProductTypeLabel).toBe('no_product_type');
      expect(displayId?.dataBlocks).toHaveLength(1);

      const timingBlock = displayId?.dataBlocks[0] as Type1DetailedTimingBlock;

      expect(timingBlock.kind).toBe('type_1_detailed_timing');
      expect(timingBlock.tag).toBe(3);
      expect(timingBlock.revision).toBe(1);
      expect(timingBlock.descriptors).toHaveLength(1);
      expect(timingBlock.descriptors[0]).toMatchObject({
        horizontalActivePixels: 2560,
        verticalActiveLines: 1600,
        hFrontPorchPx: 48,
        hSyncWidthPx: 32,
        flags: {
          isPreferred: true,
          isInterlaced: false,
          aspectRatioTag: { value: 5, name: 'ratio_16_10' },
        },
      });
    }
  });

  it('parses BOE_CQ_NE173QHM_NZ1_BYTES DisplayID 1.3 extension data', () => {
    // submodules/linuxhw-edid/Digital/BOE/BOE09F9/F85E2C8B8A17

    const displayIdExtensions = getDisplayIdExtensions(
      BOE_CQ_NE173QHM_NZ1_BYTES,
    );

    expect(displayIdExtensions).toHaveLength(2);
    expect(
      displayIdExtensions.every((ext) => ext.extensionType === 'displayid'),
    ).toBe(true);

    for (const extension of displayIdExtensions) {
      const displayId = extension.displayId;

      expect(displayId).toBeDefined();
      expect(displayId?.payloadLength).toBe(121);
      expect(displayId?.headerByte3).toBe(0);
      expect(displayId?.extensionCount).toBe(0);
      expect(displayId?.displayProductTypeCode).toBe(0);
      expect(displayId?.displayProductTypeLabel).toBe('no_product_type');
      expect(displayId?.dataBlocks).toHaveLength(1);

      const timingBlock = displayId?.dataBlocks[0] as Type1DetailedTimingBlock;

      expect(timingBlock.kind).toBe('type_1_detailed_timing');
      expect(timingBlock.tag).toBe(3);
      expect(timingBlock.revision).toBe(1);
      expect(timingBlock.descriptors).toHaveLength(1);
      expect(timingBlock.descriptors[0]).toMatchObject({
        horizontalActivePixels: 2560,
        verticalActiveLines: 1440,
        hFrontPorchPx: 48,
        hSyncWidthPx: 32,
        flags: {
          isPreferred: true,
          isInterlaced: false,
          aspectRatioTag: { value: 4, name: 'ratio_16_9' },
        },
      });
    }
  });

  it('parses SAMSUNG_ODYSSEY_G75F_BYTES DisplayID 2.0 extension data', () => {
    // submodules/linuxhw-edid/Digital/Samsung/SAM796F/EF3F6557F80C

    const displayIdExtensions = getDisplayIdExtensions(
      SAMSUNG_ODYSSEY_G75F_BYTES,
    );

    expect(displayIdExtensions).toHaveLength(4);
    expect(
      displayIdExtensions.every((ext) => ext.extensionType === 'displayid'),
    ).toBe(true);

    const desktopGamingDisplay = displayIdExtensions.find((extension) => {
      return extension.displayId?.headerByte3 === 5;
    })!.displayId!;

    expect(desktopGamingDisplay).toBeDefined();
    expect(desktopGamingDisplay.payloadLength).toBe(121);
    expect(desktopGamingDisplay.primaryUseCaseCode).toBe(5);
    expect(desktopGamingDisplay.primaryUseCaseLabel).toBe(
      'desktop_gaming_display',
    );
    expect(desktopGamingDisplay.dataBlocks).toHaveLength(2);

    const gamingBlock0 = desktopGamingDisplay
      .dataBlocks[0] as Type7DetailedTimingBlock;
    expect(gamingBlock0).toMatchObject({
      kind: 'type_7_detailed_timing',
      tag: 34,
      revision: 0,
    });
    expect(gamingBlock0.descriptors).toHaveLength(3);
    expect(gamingBlock0.descriptors[0]).toMatchObject({
      isPreferred: true,
      horizontalActivePixels: 5120,
      verticalActiveLines: 2160,
      horizontalFrontPorchPixels: 160,
      horizontalSyncWidthPixels: 32,
      verticalFrontPorchLines: 3,
      verticalSyncWidthLines: 10,
    });
    expect(desktopGamingDisplay.dataBlocks[1]).toMatchObject({
      kind: 'unknown_displayid_block',
      tag: 42,
      revision: 0,
    });

    const genericDisplay = displayIdExtensions.find((extension) => {
      return extension.displayId?.headerByte3 === 0;
    })!.displayId!;

    expect(genericDisplay).toBeDefined();
    expect(genericDisplay.payloadLength).toBe(121);
    expect(genericDisplay.primaryUseCaseCode).toBe(0);
    expect(genericDisplay.primaryUseCaseLabel).toBe('generic_display');
    expect(genericDisplay.dataBlocks).toHaveLength(1);

    const genericBlock0 = genericDisplay
      .dataBlocks[0] as Type7DetailedTimingBlock;
    expect(genericBlock0).toMatchObject({
      kind: 'type_7_detailed_timing',
      tag: 34,
      revision: 0,
    });
    expect(genericBlock0.descriptors).toHaveLength(4);
    expect(genericBlock0.descriptors[0]).toMatchObject({
      horizontalActivePixels: 1920,
      verticalActiveLines: 1080,
    });
    expect(genericBlock0.descriptors[2]).toMatchObject({
      horizontalActivePixels: 3440,
      verticalActiveLines: 1440,
    });
  });
});
