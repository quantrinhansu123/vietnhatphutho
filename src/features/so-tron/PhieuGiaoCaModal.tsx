import { serializeNvlDocument } from '../../utils/nvlDocument';
import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Plus, Printer, Save, Trash2, X, Check, FileText } from 'lucide-react';
import { vietNhatLogoUrl } from '../../components/layout/constants';
import {
  type PhieuGiaoCaHeader,
  type PhieuGiaoCaVatTuRow,
  type PhieuGiaoCaThanhPhamRow,
  type PhieuGiaoCaHangLoiRow,
  type PhieuGiaoCaInput,
  formatSlipNumber,
  parseSlipNumber,
  printPhieuGiaoCaSlip
} from './printPhieuGiaoCa';
import {
  SU_CO_MAU,
  type SuCoRow,
  gioSuCoRow,
  kgSuCo,
  tongSuCo,
  formatTongSuCo,
  suCoOptionLabel,
  composeSuCo,
  parseSuCo,
  tinhTongGioTuKhoang
} from './suCoGiaoCa';
import { readSoTronActor, soTronAuthHeaders, soTronScopesFor } from './soTronSession';
import type { SoTronActor } from './soTronPhanQuyen';
import { computeSoTronSummary } from './summary';
import { weightWithoutMembrane } from './membraneWeight';
import type { SoTronSavedReport } from './index';
import {
  auxiliaryNormWeightIndex,
  formatNormWeight,
  lookupAuxiliaryNormWeight
} from './dinhMucVatTu';
import { SuCoTimeInput } from './SuCoTimeInput';
import { kgXuatKho, type XuatKhoDong } from './layKho';
import { docTongTay } from './tongSuDung';
import { chuTonPheu, docTonPheu, lanTayLongIndexes } from './lanTayLong';
import { formatGiaoCaKg, tongGiaoCaKg } from './giaoCa';
import { tonCuoiSauTra, traKhoTheoDong } from '../../utils/soTronTraKho';

interface Props {
  open: boolean;
  report: SoTronSavedReport | null;
  onClose: () => void;
  onSaved?: (updated: SoTronSavedReport) => void;
  actor?: SoTronActor | null;
  /** Có thì dòng Lấy kho còn trống tự lấy từ phiếu xuất (sổ lưu trước khi kho lập phiếu). */
  loadXuatKho?: (ngay: string, maMay: string, tenMay: string, ca: string) => Promise<XuatKhoDong[]>;
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function str(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function num(val: unknown): number {
  return parseSlipNumber(val);
}

function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

function round1(val: number): number {
  return Math.round((val + Number.EPSILON) * 10) / 10;
}

function fmt(val: number): string {
  if (!Number.isFinite(val) || val === 0) return '';
  return formatSlipNumber(val);
}

type ThanhPhamEditRow = PhieuGiaoCaThanhPhamRow & {
  origin: Record<string, unknown> | null;
};

function trongLuongTheoSoLuong(row: ThanhPhamEditRow, soLuong: string) {
  const kg = Number(String(row.origin?.kg_1_sp ?? '').replace(',', '.'));
  const per = Number.isFinite(kg) && kg > 0 ? kg : num(row.dinh_muc);
  const qty = num(soLuong);
  if (per > 0 && qty > 0) return String(round2(qty * per));
  if (!str(soLuong)) return '';
  return String(row.trong_luong ?? '');
}

export function PhieuGiaoCaModal({ open, report, onClose, onSaved, actor, loadXuatKho }: Props) {
  const sessionActor = actor !== undefined ? actor : readSoTronActor();
  const [activeTab, setActiveTab] = useState<'all' | 'p1' | 'p2'>('all');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [hoverName, setHoverName] = useState<{ text: string; left: number; top: number } | null>(null);

  // Draft state
  const [header, setHeader] = useState<PhieuGiaoCaHeader>({
    tieuDeMay: '',
    kyHieu: 'BM02',
    lanBanHanh: '02',
    ngayHieuLuc: '14/4/2022',
    gioTu: '6',
    gioDen: '18',
    ngay: '',
    soPhieu: '',
    nguoiThucHien: '',
    tenMay: ''
  });

  const [vatTuRows, setVatTuRows] = useState<PhieuGiaoCaVatTuRow[]>([]);
  const [giaoCaNote, setGiaoCaNote] = useState('');
  const [giaoCaTouched, setGiaoCaTouched] = useState(false);
  const [thanhPhamRows, setThanhPhamRows] = useState<ThanhPhamEditRow[]>([]);
  const [hangLoiRows, setHangLoiRows] = useState<PhieuGiaoCaHangLoiRow[]>([]);
  const [suCoLuuY, setSuCoLuuY] = useState('');
  const [suCoRows, setSuCoRows] = useState<SuCoRow[]>([]);
  const [chuKy, setChuKy] = useState({
    thuKhoVatTu: '',
    truongCa: '',
    thuKhoThanhPham: '',
    keHoachSanXuat: ''
  });

  // Khởi tạo dữ liệu khi mở report
  useEffect(() => {
    if (!report || !open) return;

    const tenMay = report.ten_may || report.ma_may || 'SÓNG 2';
    const isShift2 = report.ca.includes('2') || report.ca.toLowerCase().includes('đêm') || report.ca.includes('18');

    setHeader({
      tieuDeMay: tenMay.toUpperCase(),
      kyHieu: 'BM02',
      lanBanHanh: '02',
      ngayHieuLuc: '14/4/2022',
      gioTu: isShift2 ? '18' : '6',
      gioDen: isShift2 ? '6' : '18',
      ngay: report.ngay || new Date().toISOString().slice(0, 10),
      soPhieu: report.ca ? (report.ca.match(/\d+/) ? report.ca.match(/\d+/)![0] : '01') : '01',
      nguoiThucHien: report.nhan_su || '',
      tenMay: tenMay
    });

    // Bảng vật tư: ghép từ bang_nvl và bang_ban_giao
    const banGiaoMap = new Map<string, (typeof report.bang_ban_giao)[0]>();
    (report.bang_ban_giao || []).forEach(bg => {
      const key = str(bg.material_id) || str(bg.ma_nvl);
      if (key) banGiaoMap.set(key, bg);
      if (bg.ma_nvl) banGiaoMap.set(bg.ma_nvl, bg);
    });

    // Định mức vật tư được điền sau từ tổng trọng lượng NVL phụ của phiếu trộn định mức.
    // Tạm giữ giá trị đã lưu để vẫn hiện nếu chưa tải được phiếu định mức.
    const combinedVatTu: PhieuGiaoCaVatTuRow[] = (report.bang_nvl || []).map(nvl => {
      const bg = banGiaoMap.get(nvl.material_id) || banGiaoMap.get(nvl.ma_nvl);
      const dmRaw = str((nvl as { dinh_muc?: unknown }).dinh_muc);
      const dm = dmRaw ? formatSlipNumber(dmRaw) : '';

      const lanArr = Array.from({ length: 10 }, (_, i) => {
        const val = nvl.lan?.[i];
        return val !== undefined && val !== null && num(val) !== 0 ? formatSlipNumber(val) : '';
      });

      const tonDau = bg?.ton_dau_ca !== undefined && num(bg.ton_dau_ca) !== 0 ? formatSlipNumber(bg.ton_dau_ca) : '';
      const layKho = bg?.lay_trong_kho !== undefined && num(bg.lay_trong_kho) !== 0 ? formatSlipNumber(bg.lay_trong_kho) : '';
      // Tổng sử dụng sửa tay trên sổ trộn thì lấy số đã lưu, không cộng lại các lần.
      const tongSd = bg?.sd_tay
        ? round2(num(bg.tong_su_dung))
        : docTongTay((nvl as { tong_tay?: unknown }).tong_tay)
          ? round2(num(nvl.tong))
          : round2(lanArr.reduce((s, v) => s + num(v), 0));
      const tonCuoi = bg?.cuoi_tay ? num(bg.ton_cuoi_ca) : round1(num(tonDau) + num(layKho) - tongSd);

      return {
        key: uid(),
        material_id: nvl.material_id || '',
        ma_nvl: nvl.ma_nvl || '',
        ten_nvl: nvl.ten_nvl || '',
        ten_nvl_sx: nvl.ten_nvl_sx || '',
        dvt: nvl.dvt || 'Kg',
        dinh_muc: dm,
        ton_dau_ca: tonDau,
        lay_trong_kho: layKho,
        lan: lanArr,
        tong_su_dung: tongSd,
        ton_cuoi_ca: tonCuoi,
        sd_tay: bg?.sd_tay === true,
        cuoi_tay: bg?.cuoi_tay === true
      };
    });

    // Thêm các vật tư chỉ có trong bang_ban_giao mà chưa có trong bang_nvl
    (report.bang_ban_giao || []).forEach(bg => {
      const exists = combinedVatTu.some(
        v =>
          (v.material_id && bg.material_id && v.material_id === bg.material_id) ||
          (v.ma_nvl && bg.ma_nvl && v.ma_nvl === bg.ma_nvl)
      );
      if (!exists && (bg.ma_nvl || bg.ten_nvl)) {
        const tonDau = bg.ton_dau_ca ? String(bg.ton_dau_ca) : '';
        const layKho = bg.lay_trong_kho ? String(bg.lay_trong_kho) : '';
        const tongSd = bg.tong_su_dung || 0;
        const tonCuoi = bg.cuoi_tay ? num(bg.ton_cuoi_ca) : round1(num(tonDau) + num(layKho) - tongSd);
        combinedVatTu.push({
          key: uid(),
          material_id: bg.material_id || '',
          ma_nvl: bg.ma_nvl || '',
          ten_nvl: bg.ten_nvl || '',
          ten_nvl_sx: bg.ten_nvl_sx || '',
          dvt: 'Kg',
          dinh_muc: '',
          ton_dau_ca: tonDau,
          lay_trong_kho: layKho,
          lan: Array(10).fill(''),
          tong_su_dung: tongSd,
          ton_cuoi_ca: tonCuoi,
          sd_tay: bg.sd_tay === true,
          cuoi_tay: bg.cuoi_tay === true
        });
      }
    });

    setVatTuRows(combinedVatTu);

    // Thành phẩm (ten_sp bản ghi cũ có thể lưu dạng "Mã — Tên" → tách về Mã + Tên riêng)
    const tpList: ThanhPhamEditRow[] = (report.bang_san_pham || []).map(sp => {
      const saved = sp as {
        kg_1_sp?: unknown;
        lan_1?: unknown;
        lan_2?: unknown;
        lan_3?: unknown;
      };
      const rawMa = str(sp.ma_sp);
      const rawTen = str(sp.ten_sp);
      let maSp = rawMa;
      let tenSp = rawTen;
      if (rawMa && rawTen.startsWith(rawMa)) {
        const rest = rawTen.slice(rawMa.length).replace(/^[—–\-\s]+/, '').trim();
        if (rest) tenSp = rest;
      } else if (!rawMa) {
        const m = rawTen.match(/^(.*?)\s+[—–]\s+(.*)$/);
        if (m && m[1].trim() && m[2].trim()) {
          maSp = m[1].trim();
          tenSp = m[2].trim();
        }
      }
      const sl = str(sp.so_luong);
      const dm = str(sp.dinh_muc) || str(saved.kg_1_sp);
      let tl = str(sp.trong_luong);
      if (!tl && sl && dm) {
        tl = fmt(round2(num(sl) * num(dm)));
      }
      return {
        key: uid(),
        ma_sp: maSp,
        ten_sp: tenSp,
        dinh_muc: dm,
        lan_1: str(saved.lan_1),
        lan_2: str(saved.lan_2),
        lan_3: str(saved.lan_3),
        so_luong: sl,
        trong_luong: tl,
        ghi_chu: sp.ghi_chu || '',
        origin: { ...sp }
      };
    });
    setThanhPhamRows(tpList);

    // Hàng lỗi
    const hlList: PhieuGiaoCaHangLoiRow[] = (report.bang_hang_loi || []).map(hl => ({
      key: uid(),
      ten_loi: hl.ten_loi || '',
      dvt: 'Kg',
      so_luong: str(hl.so_luong)
    }));
    setHangLoiRows(hlList);

    // Ghi chú / sự cố
    const parsedSuCo = parseSuCo(report.ghi_chu || '');
    setSuCoRows(parsedSuCo.rows);
    setSuCoLuuY(parsedSuCo.note);
    setGiaoCaTouched(false);
    setSaveSuccess(false);
    setErrorMessage('');
  }, [report, open]);

  // Lấy kho còn trống → lấy từ phiếu xuất đúng ngày + máy + ca. Ca đã chốt giữ nguyên số đã lưu.
  useEffect(() => {
    if (!open || !report || !loadXuatKho || report.khoa_ca) return;
    if (!report.ngay || !(report.ma_may || report.ten_may)) return;
    let alive = true;
    loadXuatKho(report.ngay, report.ma_may || report.ten_may, report.ten_may || report.ma_may, report.ca || '')
      .then(xuat => {
        if (!alive) return;
        setVatTuRows(prev =>
          prev.map(row => {
            if (num(row.lay_trong_kho) !== 0) return row;
            const kg = kgXuatKho(xuat, row.ma_nvl, row.ten_nvl_sx || '');
            if (!kg) return row;
            return {
              ...row,
              lay_trong_kho: formatSlipNumber(kg),
              ton_cuoi_ca: row.cuoi_tay ? row.ton_cuoi_ca : round1(num(row.ton_dau_ca) + kg - row.tong_su_dung)
            };
          })
        );
      })
      .catch(() => {
        if (alive) setErrorMessage('Không tải được phiếu xuất kho, cột Lấy kho có thể còn thiếu.');
      });
    return () => {
      alive = false;
    };
  }, [open, report, loadXuatKho]);

  // Định mức vật tư = Tổng trọng lượng (kg) từng NVL trên phiếu trộn định mức của lệnh SX.
  useEffect(() => {
    if (!open || !report) return;
    const codes = (report.lenh_sx || []).map(item => str(item.ma_lenh)).filter(Boolean);
    if (codes.length === 0) return;
    let alive = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/bang-tron-vat-tu-dinh-muc?ma_lenh_sx=${encodeURIComponent(codes.join(','))}&limit=200`
        );
        const data = await res.json().catch(() => ({}));
        if (!alive || !res.ok) return;
        const records = Array.isArray(data?.records) ? data.records : [];
        // Lệnh chưa có phiếu riêng dùng phiếu của lệnh khác: tải thêm theo id đã lưu trong sổ.
        const lenhCoPhieu = new Set(
          records.flatMap((item: any) => str(item?.ma_lenh_sx).split(/[,;|/]+/).map(code => code.trim().toLowerCase()))
        );
        const phieuMuon = new Set<string>();
        for (const khoi of (report.coi_tron_mau || []) as any[]) {
          const id = str(khoi?.dinh_muc_id);
          if (!id || records.some((item: any) => str(item?.id) === id)) continue;
          const cua = str(khoi.ma_lenh_sx).split(/[,;|/]+/).map(code => code.trim().toLowerCase());
          if (cua.some(code => code && !lenhCoPhieu.has(code))) phieuMuon.add(id);
        }
        if (phieuMuon.size > 0) {
          const them = await fetch(`/api/bang-tron-vat-tu-dinh-muc?ids=${encodeURIComponent([...phieuMuon].join(','))}`);
          const duLieu = await them.json().catch(() => ({}));
          if (!alive) return;
          if (them.ok && Array.isArray(duLieu?.records)) records.push(...duLieu.records);
        }
        const index = auxiliaryNormWeightIndex(records);
        const phuKeys = new Set(
          index.lines
            .filter(item => item.source === 'phu')
            .flatMap(item => [item.materialId, item.code].map(value => str(value).toLowerCase()).filter(Boolean))
        );
        const isPhuRow = (materialId: string, ma: string) => {
          const id = str(materialId).toLowerCase();
          const code = str(ma).toLowerCase();
          return (id && phuKeys.has(id)) || (code && phuKeys.has(code));
        };
        setVatTuRows(prev =>
          prev
            .filter(row => !isPhuRow(row.material_id || '', row.ma_nvl))
            .map(row => {
              const formatted = formatNormWeight(
                lookupAuxiliaryNormWeight(index, row.material_id, row.ma_nvl)
              );
              if (!formatted) return row;
              return { ...row, dinh_muc: formatted };
            })
        );
      } catch {
        /* giữ định mức đã lưu */
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, report]);

  // Handler cập nhật bảng vật tư
  const updateVatTuRow = (index: number, patch: Partial<PhieuGiaoCaVatTuRow>) => {
    setGiaoCaTouched(false);
    setVatTuRows(prev =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const updated = { ...row, ...patch };

        // Tổng sử dụng chỉ đổi khi sửa số từng lần (updateVatTuLan), để giữ số sửa tay từ sổ trộn.
        const tongSd = updated.tong_su_dung;
        const tonCuoi = row.cuoi_tay
          ? row.ton_cuoi_ca
          : round1(num(updated.ton_dau_ca) + num(updated.lay_trong_kho) - tongSd);
        return {
          ...updated,
          tong_su_dung: tongSd,
          ton_cuoi_ca: tonCuoi
        };
      })
    );
  };

  const updateVatTuLan = (rowIndex: number, lanIndex: number, val: string) => {
    setGiaoCaTouched(false);
    setVatTuRows(prev =>
      prev.map((row, i) => {
        if (i !== rowIndex) return row;
        const nextLan = [...row.lan];
        nextLan[lanIndex] = val;
        const tongSd = round2(nextLan.reduce((sum, v) => sum + num(v), 0));
        const tonCuoi = row.cuoi_tay ? row.ton_cuoi_ca : round1(num(row.ton_dau_ca) + num(row.lay_trong_kho) - tongSd);
        return {
          ...row,
          lan: nextLan,
          sd_tay: false,
          tong_su_dung: tongSd,
          ton_cuoi_ca: tonCuoi
        };
      })
    );
  };

  const addVatTuRow = () => {
    setGiaoCaTouched(false);
    setVatTuRows(prev => [
      ...prev,
      {
        key: uid(),
        material_id: '',
        ma_nvl: '',
        ten_nvl: '',
        ten_nvl_sx: '',
        dvt: 'Kg',
        dinh_muc: '',
        ton_dau_ca: '',
        lay_trong_kho: '',
        lan: Array(10).fill(''),
        tong_su_dung: 0,
        ton_cuoi_ca: 0
      }
    ]);
  };

  const removeVatTuRow = (index: number) => {
    setGiaoCaTouched(false);
    setVatTuRows(prev => prev.filter((_, i) => i !== index));
  };

  const canEditThanhPham = useMemo(() => {
    if (!report) return false;
    return soTronScopesFor(sessionActor, 'update', {
      ca: report.ca,
      khoa_ca: Boolean(report.khoa_ca),
      vat_tu_owner_id: String(report.vat_tu_owner_id || '')
    }).includes('thanh_pham');
  }, [report, sessionActor]);

  /**
   * Phân vai trên modal giao ca:
   * - Tổ trộn / NV phân xưởng: chỉ Trang 1 (vật tư), ẩn Trang 2 (SP + lỗi + sự cố), bản in cũng lọc.
   * - Trưởng ca (không kiêm trộn): chỉ Trang 2 + sự cố, ẩn Trang 1 (NVL).
   * - Quản trị / kiêm nhiệm / chưa rõ vai: xem cả 2 (ghi theo scope lúc lưu).
   */
  const modalRoles = sessionActor?.roles ?? [];
  const modalIsAdmin = modalRoles.includes('ADMIN');
  const modalHasMixer = modalRoles.includes('TO_TRON') || modalRoles.includes('NV_PX');
  const modalHasLead = modalRoles.includes('TRUONG_CA');
  const modalHideP2 = !modalIsAdmin && modalHasMixer && !modalHasLead;
  const modalHideP1 = !modalIsAdmin && modalHasLead && !modalHasMixer;

  const updateThanhPhamRow = (index: number, patch: Partial<ThanhPhamEditRow>) => {
    setThanhPhamRows(prev =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const next = { ...row, ...patch };
        if ('so_luong' in patch) next.trong_luong = trongLuongTheoSoLuong(next, str(patch.so_luong));
        return next;
      })
    );
  };

  const showFullName = (event: React.MouseEvent<HTMLInputElement>, text: string) => {
    const value = text.trim();
    if (!value) {
      setHoverName(null);
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    setHoverName({ text: value, left: box.left, top: box.bottom + 4 });
  };

  // Handler hàng lỗi
  const updateHangLoiRow = (index: number, patch: Partial<PhieuGiaoCaHangLoiRow>) => {
    setHangLoiRows(prev => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const addHangLoiRow = () => {
    setHangLoiRows(prev => [
      ...prev,
      {
        key: uid(),
        ten_loi: '',
        dvt: 'Kg',
        so_luong: ''
      }
    ]);
  };

  const removeHangLoiRow = (index: number) => {
    setHangLoiRows(prev => prev.filter((_, i) => i !== index));
  };

  // Tính tổng sử dụng vật tư
  const tongCongSuDungVatTu = useMemo(() => {
    return round2(vatTuRows.reduce((sum, r) => sum + r.tong_su_dung, 0));
  }, [vatTuRows]);

  /** Dòng vật tư để hiện và in: tồn cuối đã trừ phần trả kho. `vatTuRows` giữ số trước khi trả để lưu. */
  const vatTuHien = useMemo(() => {
    const daTra = traKhoTheoDong(vatTuRows, report?.tra_kho);
    return vatTuRows.map((row, i) => ({ ...row, tra_kho: daTra[i], ton_cuoi_ca: tonCuoiSauTra(row.ton_cuoi_ca, daTra[i]) }));
  }, [vatTuRows, report]);
  const coTraKho = vatTuHien.some(row => row.tra_kho > 0);

  /** Giao ca = Σ (Tồn đầu ca + Lấy kho − Tổng SD − Trả lại kho). Đổi số liệu thì tính lại, trừ khi vừa sửa tay ô Giao ca. */
  const giaoCaFormula = useMemo(
    () =>
      formatGiaoCaKg(
        tongGiaoCaKg(
          vatTuHien.map(row => ({
            tonDau: row.ton_dau_ca,
            layKho: row.lay_trong_kho,
            tongSd: row.tong_su_dung,
            tonCuoi: row.ton_cuoi_ca
          }))
        )
      ),
    [vatTuHien]
  );
  useEffect(() => {
    if (!open || giaoCaTouched) return;
    setGiaoCaNote(giaoCaFormula);
  }, [open, giaoCaFormula, giaoCaTouched]);

  // Tính tổng thành phẩm
  const tongNhapKhoThanhPham = useMemo(() => {
    return round2(thanhPhamRows.reduce((sum, r) => sum + num(r.so_luong), 0));
  }, [thanhPhamRows]);

  const tongTrongLuongThanhPham = useMemo(() => {
    return round2(thanhPhamRows.reduce((sum, r) => sum + num(r.trong_luong), 0));
  }, [thanhPhamRows]);

  // Tính tổng hàng lỗi
  const tongHangLoi = useMemo(() => {
    return round2(hangLoiRows.reduce((sum, r) => sum + num(r.so_luong), 0));
  }, [hangLoiRows]);

  const lanTayLong = useMemo(() => lanTayLongIndexes(report?.coi_tron_mau), [report?.coi_tron_mau]);

  const tonPheu = chuTonPheu(docTonPheu(report?.coi_tron_mau));

  // Đối tượng in (tổ trộn/NV PX không được xem SP + lỗi + sự cố → bản in cũng lọc)
  const currentPrintInput: PhieuGiaoCaInput = useMemo(
    () => ({
      header,
      vatTu: vatTuHien,
      lanTayLong,
      giaoCaNote,
      tonPheu,
      thanhPham: thanhPhamRows,
      hangLoi: hangLoiRows,
      suCoLuuY: composeSuCo(suCoRows, suCoLuuY),
      chuKy
    }),
    [header, vatTuHien, lanTayLong, giaoCaNote, tonPheu, thanhPhamRows, hangLoiRows, suCoLuuY, suCoRows, chuKy]
  );
  const printInputForRole: PhieuGiaoCaInput = useMemo(
    () =>
      modalHideP2
        ? { ...currentPrintInput, thanhPham: [], hangLoi: [], suCoLuuY: '' }
        : currentPrintInput,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentPrintInput, modalHideP2]
  );

  // Lưu dữ liệu vào CSDL
  const handleSave = async (andPrint = false): Promise<boolean> => {
    if (!report) return false;
    setIsSaving(true);
    setErrorMessage('');
    setSaveSuccess(false);

    try {
      // Map ngược lại bang_nvl và bang_ban_giao — giữ material_id / lenh_sx gốc khi khớp.
      const origNvlByKey = new Map<string, (typeof report.bang_nvl)[0]>();
      for (const nvl of report.bang_nvl || []) {
        const k = str(nvl.material_id) || str(nvl.ma_nvl);
        if (k) origNvlByKey.set(k.toLowerCase(), nvl);
        if (nvl.ma_nvl) origNvlByKey.set(str(nvl.ma_nvl).toLowerCase(), nvl);
      }

      const khoaNvl = (r: { material_id?: string; ma_nvl?: string }) => (str(r.material_id) || str(r.ma_nvl)).toLowerCase();
      const themTay = new Set((report.bang_ban_giao || []).filter(l => l.them_tay).map(khoaNvl));
      const nextBangNvl = vatTuRows.map(r => {
        const key = (str(r.material_id) || str(r.ma_nvl)).toLowerCase();
        const orig = key ? origNvlByKey.get(key) : undefined;
        const tongTay = docTongTay((orig as { tong_tay?: unknown } | undefined)?.tong_tay);
        return {
          material_id: r.material_id || orig?.material_id || '',
          ma_nvl: r.ma_nvl,
          ten_nvl: r.ten_nvl,
          ten_nvl_sx: r.ten_nvl_sx || '',
          dvt: r.dvt,
          dinh_muc: str(r.dinh_muc),
          lan: r.lan.map(v => num(v)),
          tong: r.tong_su_dung,
          ...(tongTay && r.tong_su_dung === round2(num(orig?.tong)) ? { tong_tay: tongTay } : {}),
          ...(orig?.gan_sp?.length ? { gan_sp: orig.gan_sp } : {}),
          lenh_sx: Array.isArray(orig?.lenh_sx) ? orig!.lenh_sx : ([] as string[])
        };
      });

      const nextBangBanGiao = vatTuRows
        .filter(r => str(r.ma_nvl) || str(r.ten_nvl))
        .map(r => ({
          material_id: r.material_id || '',
          ma_nvl: r.ma_nvl,
          ten_nvl: r.ten_nvl,
          ten_nvl_sx: r.ten_nvl_sx || '',
          lay_trong_kho: num(r.lay_trong_kho),
          ton_dau_ca: num(r.ton_dau_ca),
          tong_su_dung: r.tong_su_dung,
          ton_cuoi_ca: r.ton_cuoi_ca,
          ...(themTay.has(khoaNvl(r)) ? { them_tay: true } : {}),
          ...(r.sd_tay ? { sd_tay: true } : {}),
          ...(r.cuoi_tay ? { cuoi_tay: true } : {})
        }));

      // Thành phẩm: trưởng ca / trưởng phòng sửa trên xem trước, giữ snapshot quy đổi 1 SP.
      const nextBangSanPham = thanhPhamRows
        .filter(r => str(r.ten_sp) || str(r.ma_sp) || str(r.so_luong) || str(r.trong_luong) || str(r.dinh_muc))
        .map(r => {
          const orig = r.origin ? { ...r.origin } : {};
          const productLine = {
            ...orig,
            ma_sp: r.ma_sp,
            ten_sp: r.ten_sp,
            mang: str(orig.mang),
            so_luong: str(r.so_luong),
            trong_luong: str(r.trong_luong)
          };
          return {
            ...productLine,
            ma_lenh_sx: str(orig.ma_lenh_sx),
            so_luong: str(r.so_luong),
            dinh_muc: str(r.dinh_muc),
            trong_luong: str(r.trong_luong),
            trong_luong_khong_mang: weightWithoutMembrane(productLine, `${report.ma_may} ${report.ten_may}`),
            ghi_chu: str(r.ghi_chu || orig.ghi_chu),
            lan_1: str(r.lan_1),
            lan_2: str(r.lan_2),
            lan_3: str(r.lan_3)
          };
        });

      const nextBangHangLoi = hangLoiRows
        .filter(r => str(r.ten_loi) || str(r.so_luong))
        .map(r => ({
          ten_loi: r.ten_loi,
          so_luong: str(r.so_luong)
        }));

      const tongNvl = Math.round((nextBangBanGiao.reduce((s, l) => s + (Number(l.tong_su_dung) || 0), 0) + Number.EPSILON) * 100) / 100;
      const summary = computeSoTronSummary({
        spLines: nextBangSanPham.map(sp => ({ trong_luong: sp.trong_luong, mang: sp.mang })),
        tongNvl,
        tongLoi: nextBangHangLoi.reduce((s, r) => s + num(r.so_luong), 0)
      });

      const payload = {
        chi_nhanh: report.chi_nhanh || 'Phú Thọ',
        ngay: header.ngay || report.ngay,
        ma_may: report.ma_may,
        ten_may: header.tenMay || report.ten_may,
        ca: report.ca,
        nhan_su: header.nguoiThucHien || report.nhan_su,
        nhan_su_chi_tiet: report.nhan_su_chi_tiet || [],
        lenh_sx: report.lenh_sx || [],
        coi_tron_mau: report.coi_tron_mau || [],
        bang_nvl: nextBangNvl,
        bang_san_pham: nextBangSanPham,
        bang_hang_loi: nextBangHangLoi,
        bang_ban_giao: nextBangBanGiao,
        tong_nvl: summary.tong_nvl,
        tong_nhap_nvl: Math.round((nextBangBanGiao.reduce((s, l) => s + (Number(l.lay_trong_kho) || 0), 0) + Number.EPSILON) * 100) / 100,
        tong_sp_co_mang: summary.tong_sp_co_mang,
        tong_sp_khong_mang: summary.tong_sp_khong_mang,
        tong_loi_hong: summary.tong_loi_hong,
        chi_tieu_phan_tram: summary.chi_tieu_phan_tram,
        ghi_chu: composeSuCo(suCoRows, suCoLuuY),
        giao_ca_note: giaoCaNote.trim()
      };

      const scopes = soTronScopesFor(sessionActor, 'update', {
        ca: report.ca,
        khoa_ca: Boolean(report.khoa_ca),
        vat_tu_owner_id: String(report.vat_tu_owner_id || '')
      });
      if (scopes.length === 0) {
        throw new Error(sessionActor ? 'Bạn không được sửa phiếu giao ca này.' : 'Đăng nhập lại để lưu phiếu giao ca.');
      }
      const res = await fetch(`/api/so-tron/${encodeURIComponent(report.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...soTronAuthHeaders() },
        body: serializeNvlDocument({ ...payload, scope: scopes })
      });

      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(resData.error || 'Không thể lưu phiếu giao ca.');
      }

      setSaveSuccess(true);
      if (onSaved && resData.report) {
        // Phản hồi lưu không kèm số trả kho.
        onSaved({ ...resData.report, tra_kho: report.tra_kho });
      }

      if (andPrint) {
        setTimeout(() => {
          printPhieuGiaoCaSlip(printInputForRole);
        }, 150);
      }

      return true;
    } catch (err: any) {
      setErrorMessage(err.message || 'Lỗi khi lưu dữ liệu.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  if (!open || !report) return null;

  const inputStyle =
    'box-border h-8 w-full bg-transparent border-0 px-1 py-0 text-[16px] leading-8 text-black outline-none focus:bg-indigo-50/50';
  const numInputStyle =
    'box-border h-8 w-full max-w-full overflow-hidden whitespace-nowrap bg-transparent px-0.5 py-0 text-right text-[16px] font-semibold leading-8 text-black tabular-nums outline-none';
  const centerInputStyle = `${inputStyle} text-center`;
  const readOnlyCell =
    'block h-8 w-full max-w-full truncate px-1 py-0 text-[16px] leading-8 text-black';
  const numReadStyle =
    '!whitespace-nowrap ![text-overflow:clip] px-0.5 text-right text-[16px] font-semibold leading-8 text-black tabular-nums';
  const slipTableClass =
    'w-full table-fixed border-collapse border border-slate-800 text-center text-[16px] leading-none text-black [&_tbody_tr]:h-9 [&_tbody_td]:h-9 [&_tbody_td]:box-border [&_tbody_td]:overflow-hidden [&_tbody_td]:text-ellipsis [&_tbody_td]:whitespace-nowrap [&_tbody_td]:p-0 [&_tbody_td]:align-middle [&_th]:box-border [&_th]:px-1 [&_th]:py-1 [&_th]:align-middle [&_th]:text-[16px] [&_th]:leading-tight [&_th]:text-black';
  const paperFontStyle = { fontFamily: '"Times New Roman", Times, serif' } as const;

  const dateParts = (() => {
    const m = String(header.ngay || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? { d: m[3], m: m[2], y: m[1] } : { d: '', m: '', y: '' };
  })();

  return (<>
  {createPortal(
    <div className="fixed inset-0 z-[9999] flex flex-col bg-slate-950/80 backdrop-blur-sm overflow-y-auto p-2 sm:p-4">
      {/* Top Navbar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-2.5 text-white shadow-xl backdrop-blur">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-indigo-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-100">Xem &amp; Sửa Phiếu giao ca (Nhật ký sản xuất)</h3>
            <p className="text-[11px] text-slate-400">
              Máy: <b className="text-white">{header.tenMay || report.ten_may}</b> · Ca:{' '}
              <b className="text-white">{report.ca}</b> · Ngày: <b className="text-white">{header.ngay}</b>
            </p>
          </div>
        </div>

        {/* Chuyển trang xem (ẩn trang ngoài phạm vi vai trò) */}
        <div className="flex items-center rounded-lg bg-slate-800 p-0.5 text-xs font-semibold">
          {!modalHideP1 && !modalHideP2 ? (
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`rounded-md px-3 py-1 transition ${activeTab === 'all' ? 'bg-indigo-600 text-white shadow' : 'text-slate-300 hover:text-white'}`}
            >
              Cả 2 trang
            </button>
          ) : null}
          {!modalHideP1 ? (
            <button
              type="button"
              onClick={() => setActiveTab('p1')}
              className={`rounded-md px-3 py-1 transition ${activeTab === 'p1' ? 'bg-indigo-600 text-white shadow' : 'text-slate-300 hover:text-white'}`}
            >
              Trang 1 (Vật tư)
            </button>
          ) : null}
          {!modalHideP2 ? (
            <button
              type="button"
              onClick={() => setActiveTab('p2')}
              className={`rounded-md px-3 py-1 transition ${activeTab === 'p2' ? 'bg-indigo-600 text-white shadow' : 'text-slate-300 hover:text-white'}`}
            >
              Trang 2 (Thành phẩm)
            </button>
          ) : null}
        </div>

        {/* Nút thao tác */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => printPhieuGiaoCaSlip(printInputForRole)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition"
          >
            <Printer className="h-4 w-4" /> In phiếu
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave(false)}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 transition shadow-sm"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Lưu
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave(true)}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 transition shadow-sm"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
            Lưu &amp; In
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Thông báo lỗi / thành công */}
      {errorMessage && (
        <div className="mx-auto mt-2 w-full max-w-[1180px] rounded-lg border border-rose-500 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300">
          {errorMessage}
        </div>
      )}
      {saveSuccess && (
        <div className="mx-auto mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-500 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300">
          <Check className="h-4 w-4" /> Đã lưu thành công dữ liệu phiếu giao ca.
        </div>
      )}

      {/* VÙNG HIỂN THỊ CÁC TỜ PHIẾU GIẤY (CHUẨN FORM ẢNH 1 & 2) */}
      <div className="mx-auto my-4 flex w-full max-w-[1680px] flex-col gap-6">
        
        {/* ===================== TRANG 1: ẢNH 1 (I. VẬT TƯ) ===================== */}
        {(activeTab === 'all' || activeTab === 'p1') && !modalHideP1 && (
          <div className="relative rounded-sm border border-slate-300 bg-white p-5 text-slate-900 shadow-2xl sm:p-6" style={paperFontStyle}>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
              Trang 1 / 2 — Nhật ký vật tư &amp; sử dụng (Ảnh 1)
            </div>

            {/* Header Trang 1 */}
            <div className="flex items-center justify-between gap-4 border-b border-slate-900 pb-3">
              <div className="w-[25%]">
                {vietNhatLogoUrl ? (
                  <img src={vietNhatLogoUrl} alt="Logo" className="max-h-12 max-w-[140px] object-contain" />
                ) : (
                  <span className="font-bold">VIỆT NHẬT IPT</span>
                )}
              </div>

              <div className="flex-1 text-center">
                <input
                  type="text"
                  value={header.tieuDeMay}
                  onChange={e => setHeader(h => ({ ...h, tieuDeMay: e.target.value }))}
                  className="w-full text-center text-sm sm:text-base font-black tracking-wider uppercase outline-none focus:bg-indigo-50/50"
                  placeholder="SÓNG 2"
                />
                <div className="text-xs sm:text-sm font-bold tracking-tight">NHẬT KÝ SẢN XUẤT KIÊM PHIẾU GIAO CA</div>
              </div>

              <div className="w-[25%] flex justify-end">
                <div className="border border-slate-800 p-1.5 text-[9px] leading-tight">
                  <div>
                    Ký hiệu:{' '}
                    <input
                      value={header.kyHieu}
                      onChange={e => setHeader(h => ({ ...h, kyHieu: e.target.value }))}
                      className="w-14 border-b border-slate-400 text-center font-bold outline-none"
                    />
                  </div>
                  <div>
                    Lần ban hành:{' '}
                    <input
                      value={header.lanBanHanh}
                      onChange={e => setHeader(h => ({ ...h, lanBanHanh: e.target.value }))}
                      className="w-8 border-b border-slate-400 text-center font-bold outline-none"
                    />
                  </div>
                  <div>
                    Ngày hiệu lực:{' '}
                    <input
                      value={header.ngayHieuLuc}
                      onChange={e => setHeader(h => ({ ...h, ngayHieuLuc: e.target.value }))}
                      className="w-16 border-b border-slate-400 text-center font-bold outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Meta bar */}
            <div className="mt-2.5 space-y-1 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-1">
                  <span>Ca sản xuất từ:</span>
                  <input
                    value={header.gioTu}
                    onChange={e => setHeader(h => ({ ...h, gioTu: e.target.value }))}
                    className="w-10 border-b border-dotted border-slate-600 text-center font-bold outline-none"
                  />
                  <span>H Đến</span>
                  <input
                    value={header.gioDen}
                    onChange={e => setHeader(h => ({ ...h, gioDen: e.target.value }))}
                    className="w-10 border-b border-dotted border-slate-600 text-center font-bold outline-none"
                  />
                  <span>H ngày</span>
                  <span className="font-bold underline px-1">{dateParts.d}</span>
                  <span>Tháng</span>
                  <span className="font-bold underline px-1">{dateParts.m}</span>
                  <span>Năm</span>
                  <span className="font-bold underline px-1">{dateParts.y}</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span>Số phiếu:</span>
                  <input
                    value={header.soPhieu}
                    onChange={e => setHeader(h => ({ ...h, soPhieu: e.target.value }))}
                    className="w-20 border-b border-dotted border-slate-600 text-center font-bold outline-none"
                    placeholder="01"
                  />
                  <span>/ {dateParts.y}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-1 items-baseline gap-1 mr-4">
                  <span>Người thực hiện:</span>
                  <input
                    value={header.nguoiThucHien}
                    onChange={e => setHeader(h => ({ ...h, nguoiThucHien: e.target.value }))}
                    className="flex-1 border-b border-dotted border-slate-600 font-bold outline-none px-1"
                    placeholder="Quy, E Dung, Hằng, Oanh..."
                  />
                </div>
                <div className="flex items-baseline gap-1">
                  <span>Máy:</span>
                  <input
                    value={header.tenMay}
                    onChange={e => setHeader(h => ({ ...h, tenMay: e.target.value }))}
                    className="w-28 border-b border-dotted border-slate-600 text-center font-bold outline-none"
                  />
                </div>
              </div>
            </div>

            {/* BẢNG I: VẬT TƯ */}
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1">
                <h4 className="text-xs font-bold uppercase tracking-wide">I. VẬT TƯ</h4>
                <button
                  type="button"
                  onClick={addVatTuRow}
                  className="flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                >
                  <Plus className="h-3 w-3" /> Thêm dòng vật tư
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className={slipTableClass} style={{ minWidth: 1560 }}>
                  <colgroup>
                    <col style={{ width: 220 }} />
                    <col style={{ width: 48 }} />
                    <col style={{ width: 76 }} />
                    <col style={{ width: 76 }} />
                    <col style={{ width: 76 }} />
                    {Array.from({ length: 10 }, (_, i) => (
                      <col key={i} style={{ width: 76 }} />
                    ))}
                    <col style={{ width: 76 }} />
                    {coTraKho ? <col style={{ width: 76 }} /> : null}
                    <col style={{ width: 76 }} />
                    <col style={{ width: 32 }} />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-100 text-black">
                      <th rowSpan={2} className="border border-slate-800">Tên vật tư</th>
                      <th rowSpan={2} className="border border-slate-800">ĐVT</th>
                      <th rowSpan={2} className="border border-slate-800">Định mức vật tư</th>
                      <th rowSpan={2} className="border border-slate-800">Tồn đầu ca</th>
                      <th rowSpan={2} className="border border-slate-800">Lấy kho</th>
                      <th colSpan={10} className="border border-slate-800">SỬ DỤNG</th>
                      <th rowSpan={2} className="border border-slate-800">Tổng SD</th>
                      {coTraKho ? <th rowSpan={2} className="border border-slate-800">Trả lại kho</th> : null}
                      <th rowSpan={2} className="border border-slate-800">Tồn cuối</th>
                      <th rowSpan={2} className="border border-slate-800 no-print" />
                    </tr>
                    <tr className="bg-slate-100 text-black">
                      {Array.from({ length: 10 }, (_, i) => (
                        <th key={i} className="border border-slate-800">
                          L{i + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {vatTuRows.length === 0 && (
                      <tr>
                        <td colSpan={coTraKho ? 19 : 18} className="border border-slate-800 p-4 text-center text-slate-400 italic">
                          Chưa có dữ liệu vật tư. Hãy bấm "Thêm dòng vật tư".
                        </td>
                      </tr>
                    )}
                    {vatTuHien.map((row, ri) => (
                      <tr key={row.key} className="h-9 hover:bg-slate-50/80" style={{ height: 36 }}>
                        <td className="border border-slate-800 p-0.5">
                          <input
                            value={row.ten_nvl_sx}
                            title={row.ten_nvl_sx}
                            onMouseEnter={e => showFullName(e, row.ten_nvl_sx)}
                            onMouseLeave={() => setHoverName(null)}
                            onChange={e =>
                              updateVatTuRow(ri, { ten_nvl_sx: e.target.value })
                            }
                            className={`${inputStyle} truncate font-semibold text-black`}
                            style={{ color: '#000', fontSize: 16 }}
                            placeholder="Tên sản xuất"
                          />
                        </td>
                        <td className="border border-slate-800 p-0.5">
                          <input
                            value={row.dvt}
                            onChange={e => updateVatTuRow(ri, { dvt: e.target.value })}
                            className={centerInputStyle}
                          />
                        </td>
                        <td className="border border-slate-800 p-0.5">
                          <input
                            title="Tổng trọng lượng (kg) của NVL trên phiếu trộn định mức"
                            value={formatSlipNumber(row.dinh_muc)}
                            onChange={e => updateVatTuRow(ri, { dinh_muc: e.target.value })}
                            className={numInputStyle}
                          />
                        </td>
                        <td className="border border-slate-800 p-0.5">
                          <input
                            inputMode="decimal"
                            value={formatSlipNumber(row.ton_dau_ca)}
                            onChange={e => updateVatTuRow(ri, { ton_dau_ca: e.target.value })}
                            className={numInputStyle}
                          />
                        </td>
                        <td className="border border-slate-800 p-0.5">
                          <input
                            inputMode="decimal"
                            value={formatSlipNumber(row.lay_trong_kho)}
                            onChange={e => updateVatTuRow(ri, { lay_trong_kho: e.target.value })}
                            className={numInputStyle}
                          />
                        </td>
                        {row.lan.map((cellVal, li) => (
                          <td key={li} className="border border-slate-800 p-0.5">
                            {lanTayLong.includes(li) && num(cellVal) !== 0 ? (
                              <div className="text-center text-[11px] font-bold leading-none text-black" title="Tẩy lồng">TN</div>
                            ) : null}
                            <input
                              inputMode="decimal"
                              value={formatSlipNumber(cellVal)}
                              onChange={e => updateVatTuLan(ri, li, e.target.value)}
                              className={numInputStyle}
                            />
                          </td>
                        ))}
                        <td className={`border border-slate-800 ${numReadStyle}`}>
                          {row.tong_su_dung > 0 ? fmt(row.tong_su_dung) : '\u00a0'}
                        </td>
                        {coTraKho ? <td className={`border border-slate-800 ${numReadStyle}`}>{fmt(row.tra_kho) || '\u00a0'}</td> : null}
                        <td className={`border border-slate-800 ${numReadStyle}`}>
                          {fmt(row.ton_cuoi_ca) || '\u00a0'}
                        </td>
                        <td className="border border-slate-800 p-0.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeVatTuRow(ri)}
                            className="text-slate-400 hover:text-rose-600"
                            title="Xóa dòng"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    ))}

                    {Array.from({ length: Math.max(0, 30 - vatTuRows.length) }, (_, i) => (
                      <tr key={`vt-blank-${i}`} className="h-9" style={{ height: 36 }} aria-hidden>
                        {Array.from({ length: coTraKho ? 19 : 18 }, (_, ci) => (
                          <td key={ci} className="h-9 border border-slate-800" style={{ height: 36 }}>{'\u00a0'}</td>
                        ))}
                      </tr>
                    ))}

                    {/* Dòng tổng */}
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={5} className="border border-slate-800 p-1 text-right pr-2">
                        Cộng tổng sử dụng:
                      </td>
                      <td colSpan={10} className={`border border-slate-800 pr-2 ${numReadStyle}`}>
                        {tongCongSuDungVatTu > 0 ? fmt(tongCongSuDungVatTu) : '\u00a0'}
                      </td>
                      <td className={`border border-slate-800 ${numReadStyle}`}>
                        {tongCongSuDungVatTu > 0 ? fmt(tongCongSuDungVatTu) : '\u00a0'}
                      </td>
                      {coTraKho ? <td className="border border-slate-800 p-1"></td> : null}
                      <td className="border border-slate-800 p-1"></td>
                      <td className="border border-slate-800"></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Dòng bàn giao dưới bảng */}
              <div className="mt-2.5 flex items-center justify-between text-xs font-bold">
                <div className="flex items-center gap-2">
                  <span>Giao ca:</span>
                  <input
                    value={giaoCaNote}
                    onChange={e => {
                      setGiaoCaTouched(true);
                      setGiaoCaNote(e.target.value);
                    }}
                    title="Tồn đầu ca + Lấy kho − Tổng SD − Trả lại kho, cộng mọi dòng. Đổi số liệu thì tính lại."
                    className="w-48 border-b border-dotted border-slate-700 px-1 text-xs outline-none"
                    placeholder="Tự tính theo tồn cuối"
                  />
                  {tonPheu ? <span className="ml-3 whitespace-nowrap">Tồn trên phễu giao ca: {tonPheu}</span> : null}
                </div>
                <div>
                  Tổng sử dụng: <span className="whitespace-nowrap text-[13px] font-semibold tabular-nums text-black">{fmt(tongCongSuDungVatTu)} kg</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TRANG 2: ẢNH 2 (THÀNH PHẨM, HÀNG LỖI, SỰ CỐ, CHỮ KÝ) ===================== */}
        {(activeTab === 'all' || activeTab === 'p2') && !modalHideP2 && (
          <div className="relative rounded-sm border border-slate-300 bg-white p-5 text-slate-900 shadow-2xl sm:p-6" style={paperFontStyle}>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
              Trang 2 / 2 — Thành phẩm, Hàng lỗi hỏng, Sự cố &amp; Chữ ký (Ảnh 2)
            </div>

            <div className="mt-2 grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
              
              {/* CỘT TRÁI: BẢNG II. THÀNH PHẨM — trưởng ca / trưởng phòng sửa trên xem trước */}
              <div className="lg:col-span-8">
                <div className="mb-1">
                  <h4 className="text-xs font-bold uppercase tracking-wide">II. THÀNH PHẨM</h4>
                </div>

                <div className="overflow-x-auto">
                  <table className={slipTableClass} style={{ minWidth: 820 }}>
                    <colgroup>
                      <col style={{ width: 72 }} />
                      <col style={{ width: 250 }} />
                      <col style={{ width: 90 }} />
                      <col style={{ width: 80 }} />
                      <col style={{ width: 80 }} />
                      <col style={{ width: 80 }} />
                      <col style={{ width: 100 }} />
                      <col style={{ width: 100 }} />
                    </colgroup>
                    <thead>
                      <tr className="bg-slate-100 text-black">
                        <th rowSpan={2} className="border border-slate-800">Mã TP</th>
                        <th rowSpan={2} className="border border-slate-800">Thành phẩm</th>
                        <th rowSpan={2} className="border border-slate-800">TL định mức / tấm (Kg)</th>
                        <th colSpan={3} className="border border-slate-800">TP Nhập kho</th>
                        <th rowSpan={2} className="border border-slate-800">Tổng nhập</th>
                        <th rowSpan={2} className="border border-slate-800">Tổng TL (Kg)</th>
                      </tr>
                      <tr className="bg-slate-100 text-black">
                        <th className="border border-slate-800">Lần 1</th>
                        <th className="border border-slate-800">Lần 2</th>
                        <th className="border border-slate-800">Lần 3</th>
                      </tr>
                    </thead>
                    <tbody>
                      {thanhPhamRows.length === 0 && (
                        <tr>
                          <td colSpan={8} className="border border-slate-800 p-4 text-center text-slate-400 italic">
                            Chưa có dữ liệu thành phẩm trên sổ trộn.
                          </td>
                        </tr>
                      )}
                      {thanhPhamRows.map((row, ri) => (
                        <tr key={row.key} className="h-9 hover:bg-slate-50/80" style={{ height: 36 }}>
                          <td className="border border-slate-800 p-0.5">{'\u00a0'}</td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              value={row.ten_sp}
                              readOnly
                              title={row.ten_sp}
                              onMouseEnter={e => showFullName(e, row.ten_sp)}
                              onMouseLeave={() => setHoverName(null)}
                              className={`${inputStyle} cursor-default truncate text-left font-semibold`}
                              style={{ color: '#000', fontSize: 16 }}
                            />
                          </td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              inputMode="decimal"
                              value={formatSlipNumber(row.dinh_muc)}
                              readOnly={!canEditThanhPham}
                              onChange={e => updateThanhPhamRow(ri, { dinh_muc: e.target.value })}
                              className={numInputStyle}
                            />
                          </td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              inputMode="decimal"
                              value={formatSlipNumber(row.lan_1)}
                              readOnly={!canEditThanhPham}
                              onChange={e => updateThanhPhamRow(ri, { lan_1: e.target.value })}
                              className={numInputStyle}
                            />
                          </td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              inputMode="decimal"
                              value={formatSlipNumber(row.lan_2)}
                              readOnly={!canEditThanhPham}
                              onChange={e => updateThanhPhamRow(ri, { lan_2: e.target.value })}
                              className={numInputStyle}
                            />
                          </td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              inputMode="decimal"
                              value={formatSlipNumber(row.lan_3)}
                              readOnly={!canEditThanhPham}
                              onChange={e => updateThanhPhamRow(ri, { lan_3: e.target.value })}
                              className={numInputStyle}
                            />
                          </td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              inputMode="decimal"
                              value={formatSlipNumber(row.so_luong)}
                              readOnly={!canEditThanhPham}
                              onChange={e => updateThanhPhamRow(ri, { so_luong: e.target.value })}
                              className={numInputStyle}
                            />
                          </td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              inputMode="decimal"
                              value={formatSlipNumber(row.trong_luong)}
                              readOnly={!canEditThanhPham}
                              onChange={e => updateThanhPhamRow(ri, { trong_luong: e.target.value })}
                              className={numInputStyle}
                            />
                          </td>
                        </tr>
                      ))}
                      {Array.from({ length: Math.max(0, 30 - thanhPhamRows.length) }, (_, i) => (
                        <tr key={`tp-blank-${i}`} className="h-9" style={{ height: 36 }} aria-hidden>
                          {Array.from({ length: 8 }, (_, ci) => (
                            <td key={ci} className="h-9 border border-slate-800" style={{ height: 36 }}>{'\u00a0'}</td>
                          ))}
                        </tr>
                      ))}
                      <tr className="bg-slate-100 font-bold">
                        <td colSpan={6} className="border border-slate-800 p-1 text-right pr-2">
                          Cộng:
                        </td>
                        <td className={`border border-slate-800 ${numReadStyle}`}>
                          {tongNhapKhoThanhPham > 0 ? fmt(tongNhapKhoThanhPham) : '\u00a0'}
                        </td>
                        <td className={`border border-slate-800 ${numReadStyle}`}>
                          {tongTrongLuongThanhPham > 0 ? fmt(tongTrongLuongThanhPham) : '\u00a0'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* CỘT PHẢI: BẢNG III. HÀNG LỖI/PHẾ & IV. SỰ CỐ SẢN XUẤT */}
              <div className="lg:col-span-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h4 className="text-xs font-bold uppercase tracking-wide">III. HÀNG LỖI HỎNG/PHẾ</h4>
                    {canEditThanhPham ? (
                      <button
                        type="button"
                        onClick={addHangLoiRow}
                        className="flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" /> Thêm lỗi
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-500 italic">Chỉ trưởng ca và trưởng phòng phân xưởng được sửa</span>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                  <table className={slipTableClass}>
                    <thead>
                      <tr className="bg-slate-100 text-black">
                        <th className="border border-slate-800 p-1 w-[55%]">TÊN LỖI/PHẾ</th>
                        <th className="border border-slate-800 p-1 w-[15%]">ĐVT</th>
                        <th className="border border-slate-800 p-1">SỐ LƯỢNG</th>
                        <th className="border border-slate-800 p-0.5 w-[8%]" />
                      </tr>
                    </thead>
                    <tbody>
                      {hangLoiRows.length === 0 && (
                        <tr>
                          <td colSpan={4} className="border border-slate-800 p-3 text-center text-slate-400 italic">
                            Không có hàng lỗi hỏng / phế.
                          </td>
                        </tr>
                      )}
                      {hangLoiRows.map((row, ri) => (
                        <tr key={row.key} className="h-9 hover:bg-slate-50/80" style={{ height: 36 }}>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              value={row.ten_loi}
                              readOnly={!canEditThanhPham}
                              onChange={e => updateHangLoiRow(ri, { ten_loi: e.target.value })}
                              className={inputStyle}
                              placeholder="Băm 02 (DM)..."
                            />
                          </td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              value={row.dvt}
                              readOnly={!canEditThanhPham}
                              onChange={e => updateHangLoiRow(ri, { dvt: e.target.value })}
                              className={centerInputStyle}
                            />
                          </td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              inputMode="decimal"
                              value={formatSlipNumber(row.so_luong)}
                              readOnly={!canEditThanhPham}
                              onChange={e => updateHangLoiRow(ri, { so_luong: e.target.value })}
                              className={numInputStyle}
                              placeholder="708"
                            />
                          </td>
                          <td className="border border-slate-800 p-0.5 text-center">
                            {canEditThanhPham ? (
                              <button
                                type="button"
                                onClick={() => removeHangLoiRow(ri)}
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                      {Array.from({ length: Math.max(0, 7 - hangLoiRows.length) }, (_, i) => (
                        <tr key={`hl-blank-${i}`} className="h-9" style={{ height: 36 }} aria-hidden>
                          {Array.from({ length: 4 }, (_, ci) => (
                            <td key={ci} className="h-9 border border-slate-800" style={{ height: 36 }}>{'\u00a0'}</td>
                          ))}
                        </tr>
                      ))}
                      <tr className="bg-slate-100 font-bold">
                        <td colSpan={2} className="border border-slate-800 p-1 text-right pr-2">
                          Cộng:
                        </td>
                        <td className={`border border-slate-800 ${numReadStyle}`}>
                          {tongHangLoi > 0 ? fmt(tongHangLoi) : '\u00a0'}
                        </td>
                        <td className="border border-slate-800"></td>
                      </tr>
                    </tbody>
                  </table>
                  </div>
                </div>

                {/* Bảng IV: Sự cố */}
                <div className="mt-4">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wide">IV. SỰ CỐ SẢN XUẤT / LƯU Ý KHÁC</h4>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSuCoRows(rows => [...rows, { key: uid(), kind: 'mau', ten: '', lan: '' }])}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3 w-3" /> Thêm sự cố cố định
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSuCoRows(rows => [
                            ...rows,
                            { key: uid(), kind: 'tu_do', ten: '', lan: '', ghi_chu: '', gio_tu: '', gio_den: '', tong_gio: '', giam_tru_kg: '' }
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded border border-indigo-300 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
                        title="Nhập ghi chú + từ giờ đến giờ, tự tính tổng giờ"
                      >
                        <Plus className="h-3 w-3" /> Thêm sự cố
                      </button>
                    </div>
                  </div>
                  <table className="mb-2 w-full border-collapse text-[16px] text-black">
                    <thead>
                      <tr className="bg-slate-100 text-black">
                        <th className="border border-slate-800 px-1 py-1 text-left">Sự cố / Ghi chú</th>
                        <th className="border border-slate-800 px-1 py-1 w-[72px]">Số lần</th>
                        <th className="border border-slate-800 px-1 py-1 w-[72px]">Số giờ</th>
                        <th className="border border-slate-800 px-1 py-1 w-[88px]">Giảm trừ kg</th>
                        <th className="border border-slate-800 w-[28px]" />
                      </tr>
                    </thead>
                    <tbody>
                      {suCoRows.length === 0 && (
                        <tr>
                          <td colSpan={5} className="border border-slate-800 px-2 py-2 text-center text-slate-400 italic">
                            Chưa có sự cố. Bấm Thêm sự cố cố định / Thêm sự cố.
                          </td>
                        </tr>
                      )}
                      {suCoRows.map((row, index) => {
                        const isFree = row.kind === 'tu_do';
                        if (isFree) {
                          return (
                            <tr key={row.key}>
                              <td className="border border-slate-800 p-0.5">
                                <input
                                  value={row.ghi_chu || ''}
                                  onChange={e =>
                                    setSuCoRows(rows => rows.map((item, i) => (i === index ? { ...item, ghi_chu: e.target.value } : item)))
                                  }
                                  placeholder="Ghi chú sự cố..."
                                  className="w-full bg-transparent px-1 py-1 text-[16px] font-semibold text-black outline-none"
                                />
                                <div className="flex items-center gap-1 px-1 pb-1">
                                  <SuCoTimeInput
                                    value={row.gio_tu || ''}
                                    onChange={gioTu => {
                                      setSuCoRows(rows =>
                                        rows.map((item, i) => {
                                          if (i !== index) return item;
                                          const auto = tinhTongGioTuKhoang(gioTu, item.gio_den || '');
                                          return {
                                            ...item,
                                            gio_tu: gioTu,
                                            tong_gio: auto || item.tong_gio || ''
                                          };
                                        })
                                      );
                                    }}
                                    title="Từ giờ"
                                  />
                                  <span className="text-[13px] font-bold">→</span>
                                  <SuCoTimeInput
                                    value={row.gio_den || ''}
                                    onChange={gioDen => {
                                      setSuCoRows(rows =>
                                        rows.map((item, i) => {
                                          if (i !== index) return item;
                                          const auto = tinhTongGioTuKhoang(item.gio_tu || '', gioDen);
                                          return {
                                            ...item,
                                            gio_den: gioDen,
                                            tong_gio: auto || item.tong_gio || ''
                                          };
                                        })
                                      );
                                    }}
                                    title="Đến giờ"
                                  />
                                </div>
                              </td>
                              <td className="border border-slate-800 p-0.5 text-center text-[11px] font-semibold text-slate-500">
                                Tự do
                              </td>
                              <td className="border border-slate-800 p-0.5">
                                <input
                                  inputMode="decimal"
                                  value={row.tong_gio || ''}
                                  onChange={e =>
                                    setSuCoRows(rows => rows.map((item, i) => (i === index ? { ...item, tong_gio: e.target.value } : item)))
                                  }
                                  placeholder="giờ"
                                  title="Tổng giờ (tự tính từ khoảng giờ, sửa được)"
                                  className="w-full overflow-hidden whitespace-nowrap bg-transparent px-1 py-1 text-center text-[16px] font-bold text-black outline-none"
                                />
                              </td>
                              <td className="border border-slate-800 p-0.5">
                                <input
                                  inputMode="decimal"
                                  value={row.giam_tru_kg || ''}
                                  onChange={e =>
                                    setSuCoRows(rows => rows.map((item, i) => (i === index ? { ...item, giam_tru_kg: e.target.value } : item)))
                                  }
                                  placeholder="kg"
                                  title="Giảm trừ kg (nhập tay)"
                                  className="w-full overflow-hidden whitespace-nowrap bg-transparent px-1 py-1 text-center text-[16px] font-bold text-black outline-none"
                                />
                              </td>
                              <td className="border border-slate-800 text-center">
                                <button
                                  type="button"
                                  onClick={() => setSuCoRows(rows => rows.filter((_, i) => i !== index))}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <Trash2 className="mx-auto h-3 w-3" />
                                </button>
                              </td>
                            </tr>
                          );
                        }
                        return (
                        <tr key={row.key}>
                          <td className="border border-slate-800 p-0.5">
                            <select
                              value={row.ten}
                              onChange={e => setSuCoRows(rows => rows.map((item, i) => (i === index ? { ...item, ten: e.target.value } : item)))}
                              className="w-full bg-transparent px-1 py-1 text-[16px] font-semibold text-black outline-none"
                            >
                              <option value="">Chọn sự cố</option>
                              {SU_CO_MAU.map(item => (
                                <option key={item.ten} value={item.ten}>
                                  {suCoOptionLabel(item)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="border border-slate-800 p-0.5">
                            <input
                              inputMode="decimal"
                              value={row.lan}
                              onChange={e => setSuCoRows(rows => rows.map((item, i) => (i === index ? { ...item, lan: e.target.value } : item)))}
                              className="w-full overflow-hidden whitespace-nowrap bg-transparent px-1 py-1 text-center text-[16px] font-bold text-black outline-none"
                            />
                          </td>
                          <td className="overflow-hidden whitespace-nowrap border border-slate-800 bg-slate-50 px-1 text-center text-[16px] font-bold tabular-nums text-black">
                            {gioSuCoRow(row)}
                          </td>
                          <td className="overflow-hidden whitespace-nowrap border border-slate-800 bg-slate-50 px-1 text-center text-[16px] font-bold tabular-nums text-black">
                            {kgSuCo(row.ten, row.lan)}
                          </td>
                          <td className="border border-slate-800 text-center">
                            <button
                              type="button"
                              onClick={() => setSuCoRows(rows => rows.filter((_, i) => i !== index))}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="mx-auto h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                      {suCoRows.length > 0 && (
                        <tr className="bg-slate-100 font-bold">
                          <td colSpan={5} className="border border-slate-800 px-2 py-1 text-[13px]">
                            Tổng: {formatTongSuCo(tongSuCo(suCoRows).gio)} giờ | {formatTongSuCo(tongSuCo(suCoRows).kg)} kg
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  <textarea
                    rows={4}
                    value={suCoLuuY}
                    onChange={e => setSuCoLuuY(e.target.value)}
                    className="w-full rounded border border-slate-800 bg-slate-50/50 p-2 text-xs leading-relaxed outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500"
                    placeholder="Ghi chú thêm..."
                  />
                </div>
              </div>

            </div>

            {/* 4 Khối chữ ký ở chân trang 2 */}
            <div className="mt-8 grid grid-cols-4 gap-3 border-t border-slate-300 pt-4 text-center break-inside-avoid">
              <div>
                <div className="text-xs font-bold">Thủ kho vật tư</div>
                <div className="text-[10.5px] italic text-slate-500">(Ký, họ tên)</div>
                <div className="h-12" />
                <input
                  value={chuKy.thuKhoVatTu}
                  onChange={e => setChuKy(c => ({ ...c, thuKhoVatTu: e.target.value }))}
                  className="w-full border-b border-dotted border-slate-400 text-center text-xs font-bold outline-none"
                  placeholder="Họ tên"
                />
              </div>

              <div>
                <div className="text-xs font-bold">Trưởng ca sản xuất</div>
                <div className="text-[10.5px] italic text-slate-500">(Giao ca sau - Ký, họ tên)</div>
                <div className="h-12" />
                <input
                  value={chuKy.truongCa}
                  onChange={e => setChuKy(c => ({ ...c, truongCa: e.target.value }))}
                  className="w-full border-b border-dotted border-slate-400 text-center text-xs font-bold outline-none"
                  placeholder="Họ tên"
                />
              </div>

              <div>
                <div className="text-xs font-bold">Thủ kho thành phẩm</div>
                <div className="text-[10.5px] italic text-slate-500">(Ký, họ tên)</div>
                <div className="h-12" />
                <input
                  value={chuKy.thuKhoThanhPham}
                  onChange={e => setChuKy(c => ({ ...c, thuKhoThanhPham: e.target.value }))}
                  className="w-full border-b border-dotted border-slate-400 text-center text-xs font-bold outline-none"
                  placeholder="Họ tên"
                />
              </div>

              <div>
                <div className="text-xs font-bold">Kế hoạch sản xuất</div>
                <div className="text-[10.5px] italic text-slate-500">(Ký, họ tên)</div>
                <div className="h-12" />
                <input
                  value={chuKy.keHoachSanXuat}
                  onChange={e => setChuKy(c => ({ ...c, keHoachSanXuat: e.target.value }))}
                  className="w-full border-b border-dotted border-slate-400 text-center text-xs font-bold outline-none"
                  placeholder="Họ tên"
                />
              </div>
            </div>

          </div>
        )}

      </div>
    </div>,
    document.body
  )}
  {hoverName
    ? createPortal(
        <div
          className="pointer-events-none fixed z-[10000] max-w-lg whitespace-normal break-words rounded border border-slate-400 bg-white px-2 py-1 text-left text-[15px] font-semibold leading-snug text-black shadow-lg"
          style={{ left: hoverName.left, top: hoverName.top, fontFamily: '"Times New Roman", Times, serif' }}
        >
          {hoverName.text}
        </div>,
        document.body
      )
    : null}
  </>);
}
export default PhieuGiaoCaModal;
