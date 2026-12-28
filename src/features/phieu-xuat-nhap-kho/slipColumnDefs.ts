import type { SlipColumnDef } from '../_shared/slipColumns/model';

/** Cột của lưới dòng hàng theo loại phiếu — cùng thứ tự với lưới gốc trong `index.tsx`. */
export function warehouseSlipColumnDefs(slip: {
  isTpInbound: boolean;
  isTpExport: boolean;
  isMaterial: boolean;
  isExport: boolean;
  isTreo: boolean;
  codeLabel: string;
  nameLabel: string;
}): SlipColumnDef[] {
  const isTp = slip.isTpInbound || slip.isTpExport;
  const isNvlExport = slip.isMaterial && slip.isExport && !slip.isTreo;
  const isNvlInbound = slip.isMaterial && !slip.isExport;
  const columns: Array<SlipColumnDef | null> = [
    { key: 'ma', label: slip.codeLabel, width: isTp ? 150 : 130, required: true },
    isNvlInbound ? null : { key: 'ten', label: isTp ? 'Tên sản xuất' : slip.nameLabel, width: isTp ? 320 : 180 },
    slip.isMaterial ? { key: 'ten_sx', label: 'Tên sản xuất', width: 200 } : null,
    // Phiếu nhập TP bắt buộc NVKD (miền Bắc) hoặc khách hàng (miền Trung) nên không cho ẩn.
    slip.isTpInbound ? { key: 'nvkd', label: 'Nhân viên kinh doanh', width: 150, required: true } : null,
    slip.isTpInbound ? { key: 'khach_hang', label: 'Khách hàng', width: 150, required: true } : null,
    { key: 'dvt', label: 'ĐVT', width: 70 },
    isNvlExport ? { key: 'nhom_vthh', label: 'Nhóm VTHH', width: 85 } : null,
    isNvlExport ? { key: 'lo', label: 'Lô / Giá', width: 190, required: true } : null,
    isNvlExport ? { key: 'ngay_ton', label: 'Ngày tồn', width: 105 } : null,
    isNvlExport ? { key: 'ca_truoc', label: 'Ca trước', width: 80 } : null,
    isNvlExport ? { key: 'ton_dau_ca', label: 'Tồn đầu ca', width: 85 } : null,
    slip.isTpInbound
      ? { key: 'sl_ct', label: 'SL theo lệnh (định mức)', width: 100 }
      : slip.isExport
        ? { key: 'sl_ct', label: 'SL CT', width: 85 }
        : null,
    {
      key: 'sl',
      label: slip.isTpInbound ? 'SL thực tế' : slip.isExport ? 'SL thực' : 'Số lượng',
      width: 100,
      required: true
    },
    { key: 'kg', label: slip.isTpInbound ? 'TL thực tế (kg)' : isTp ? 'kg' : 'Quy đổi kg', width: 95 },
    isTp ? { key: 'm2', label: 'm²', width: 90 } : null,
    isTp ? { key: 'm_dai', label: 'm dài', width: 90 } : null,
    { key: 'gia', label: 'Giá', width: 95 },
    { key: 'thanh_tien', label: 'Thành tiền', width: 110 }
  ];
  return columns.filter((column): column is SlipColumnDef => column !== null);
}
