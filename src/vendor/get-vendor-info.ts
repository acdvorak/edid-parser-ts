import type { AcdVendorName } from '#src/vids/acd-types';
import { HWDATA_VENDOR_MAP } from '#src/vids/hwdata-const';
import type { HwdataVendorId, HwdataVendorName } from '#src/vids/hwdata-types';
import { LANSWEEPER_VENDOR_MAP } from '#src/vids/lansweeper-const';
import type {
  LansweeperVendorId,
  LansweeperVendorName,
} from '#src/vids/lansweeper-types';
import { LINUXHW_VENDOR_MAP } from '#src/vids/linuxhw-const';
import type {
  LinuxhwVendorId,
  LinuxhwVendorName,
} from '#src/vids/linuxhw-types';
import type { EdidVendorId, EdidVendorName } from '#src/vids/merged-vid-types';

import { NOTABLE_VENDORS } from './notable-const-internal';
import type { VendorInfo } from './vendor-types';

export function getVendorInfo(vid: EdidVendorId): VendorInfo {
  const notable = NOTABLE_VENDORS.find((vendor) => vendor.vid === vid) || null;

  const linuxhwName: LinuxhwVendorName | null =
    LINUXHW_VENDOR_MAP[vid as LinuxhwVendorId] || null;
  const lansweeperName: LansweeperVendorName | null =
    LANSWEEPER_VENDOR_MAP[vid as LansweeperVendorId] || null;
  const hwdataName: HwdataVendorName | null =
    HWDATA_VENDOR_MAP[vid as HwdataVendorId] || null;

  const goodName: EdidVendorName =
    notable?.shortName || linuxhwName || lansweeperName || hwdataName || vid;
  const shortBrandName: AcdVendorName | null = notable?.shortName || null;

  const info: VendorInfo = {
    vid,
    goodName,
  };

  if (shortBrandName) {
    info.shortBrandName = shortBrandName;
  }
  if (linuxhwName) {
    info.linuxhwName = linuxhwName;
  }
  if (lansweeperName) {
    info.lansweeperName = lansweeperName;
  }
  if (hwdataName) {
    info.hwdataName = hwdataName;
  }

  return info;
}
