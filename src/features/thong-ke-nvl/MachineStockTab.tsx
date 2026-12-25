import { NvlGroupCode } from '../../components/NvlGroupCode';
import React, { useMemo, useState } from 'react';
import { Loader2, Plus, Search } from 'lucide-react';
import { VnCalendarPicker } from '../so-che-do-may';
import type { ShiftOption } from '../../utils/shiftSettings';
import { formatQty } from '../../utils';
import SearchableMultiSelect from '../../components/SearchableMultiSelect';
import { reconcilePhysicalStock } from './stockModel';
import type { MachineReturnDraft } from '../xuat-nhap-tong-hop/model';

type Option = { id: string; label: string };
type SoTronHandoverLine = {
  material_id?: unknown;
  ma_nvl?: unknown;
  ma_npl?: unknown;
  ten_nvl?: unknown;
  ten_nvl_sx?: unknown;
  don_vi?: unknown;
  dvt?: unknown;
  ton_cuoi_ca?: unknown;
  tong_su_dung?: unknown;
  ton_dau_ca?: unknown;
};
type SoTronReport = {
  id: string;
  ngay: string;
  ca: string;
  ma_may: string;
  ten_may: string;
  bang_ban_giao: SoTronHandoverLine[];
};
type ExportLine = Record<string, unknown>;
type ExportHeader = {
  id: string;
  ma_phieu_chung: string;
  loai: string;
  ngay: string;
  loai_xuat: string;
  loai_nhap: string | null;
  trang_thai: string;
  nguon_loai: string;
  nguon_id: string;
  dich_loai: string;
  dich_id: string;
  chi_tiet: ExportLine[];
};
type SourceGroup = {
  key: string;
  warehouse: string;
  issuedQty: number;
  returnedQty: number;
  slipCodes: string[];
};
type MachineStockRow = {
  reportId?: string;
  machine?: string;
  materialId: string;
  code: string;
  name: string;
  productionName: string;
  unit: string;
  quantity: number;
  usedQuantity: number;
  /** Tồn đầu ca trên Sổ trộn; null khi phiếu không ghi. */
  openingQuantity: number | null;
  sourceGroups: SourceGroup[];
};
const RETURN_KIND = 'Nhập lại từ máy vào kho';
const MID_RUN_RETURN_KIND = 'Nhập lại từ máy giữa đợt';
const END_RUN_RETURN_KIND = 'Nhập lại từ máy cuối đợt';
const ALL_MACHINES = '__ALL_MACHINES__';

function text(value: unknown) {
  return String(value ?? '').trim();
}

function numberOf(value: unknown) {
  const raw = String(value ?? '').trim().replace(/,/g, '.');
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function fold(value: unknown) {
  return text(value).toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

function formatDateVN(value: string) {
  const [year, month, day] = text(value).slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : text(value);
}

export function MachineStockTab({
  machines,
  shifts,
  onCreateReturn
}: {
  machines: Option[];
  shifts: ShiftOption[];
  onCreateReturn: (draft: MachineReturnDraft) => void;
}) {
  const [date, setDate] = useState('');
  const [shift, setShift] = useState('');
  const [machineIds, setMachineIds] = useState<string[]>([]);
  const [reports, setReports] = useState<SoTronReport[]>([]);
  const [selectedReportId, setSelectedReportId] = useState('');
  const [stockRows, setStockRows] = useState<MachineStockRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadedExports, setLoadedExports] = useState<ExportHeader[]>([]);
  const [loadedReturns, setLoadedReturns] = useState<ExportHeader[]>([]);
  const [catalog, setCatalog] = useState<Array<Record<string, unknown>>>([]);
  const exportHeaders = loadedExports;
  const returnHeaders = loadedReturns;

  const allMachinesMode = machineIds.includes(ALL_MACHINES);
  const selectedMachineIds = allMachinesMode ? machines.map(item => item.id) : machineIds;
  const selectedMachine = selectedMachineIds.length === 1 ? machines.find(item => item.id === selectedMachineIds[0]) : undefined;
  const multiMachineMode = selectedMachineIds.length !== 1;
  const selectedReport = reports.find(report => report.id === selectedReportId) || reports[0] || null;
  const sourceHistory = useMemo(() => {
    const result = new Map<string, Map<string, SourceGroup>>();
    if (!selectedReport || !selectedMachine) return result;

    const ensureGroup = (code: string, warehouse: string) => {
      const lineMap = result.get(code) || new Map<string, SourceGroup>();
      const key = warehouse;
      const group = lineMap.get(key) || {
        key,
        warehouse,
        issuedQty: 0,
        returnedQty: 0,
        slipCodes: []
      };
      lineMap.set(key, group);
      result.set(code, lineMap);
      return group;
    };

    // Group original machine supply by material + source warehouse.
    for (const header of exportHeaders) {
      if (header.loai !== 'xuat' || header.loai_xuat === RETURN_KIND || header.trang_thai === 'huy') continue;
      if (text(header.ngay).slice(0, 10) > selectedReport.ngay) continue;
      for (const line of Array.isArray(header.chi_tiet) ? header.chi_tiet : []) {
        const destinationKind = fold(line.dich_dong_loai ?? header.dich_loai);
        const destinationId = text(line.dich_dong_id ?? header.dich_id);
        const legacyMachine = text(line.may);
        const goesToMachine =
          (destinationKind === 'may' && fold(destinationId) === fold(selectedMachine.id)) ||
          fold(legacyMachine) === fold(selectedMachine.id);
        if (!goesToMachine) continue;
        const code = text(line.ma_hang);
        if (!code) continue;
        const sourceKind = fold(line.src_loai ?? line.nguon_dong_loai ?? header.nguon_loai);
        if (sourceKind && sourceKind !== 'kho') continue;
        const warehouse = text(line.src_id ?? line.nguon_dong_id ?? header.nguon_id ?? line.src_ten);
        if (!warehouse) continue;
        const group = ensureGroup(code, warehouse);
        group.issuedQty += numberOf(line.so_luong);
        const slipCode = text(header.ma_phieu_chung);
        if (slipCode && !group.slipCodes.includes(slipCode)) group.slipCodes.push(slipCode);
      }
    }

    // Returns made from this exact Sổ trộn report reduce the same material/warehouse bucket.
    for (const header of returnHeaders) {
      if (header.trang_thai === 'huy') continue;
      for (const line of Array.isArray(header.chi_tiet) ? header.chi_tiet : []) {
        if (text(line.so_tron_id) !== selectedReport.id) continue;
        const code = text(line.ma_hang);
        if (!code) continue;
        const sourceWarehouse = text(line.ton_may_nhom_kho);
        const group = ensureGroup(code, sourceWarehouse);
        group.returnedQty += numberOf(line.so_luong);
      }
    }

    return result;
  }, [exportHeaders, returnHeaders, selectedMachine, selectedReport]);

  React.useEffect(() => {
    let alive = true;
    void fetch('/api/kho-nvl')
      .then(response => response.json().catch(() => ({})))
      .then(data => {
        if (!alive) return;
        const rows = Array.isArray(data.materials) ? data.materials : Array.isArray(data.records) ? data.records : [];
        setCatalog(rows as Array<Record<string, unknown>>);
      })
      .catch(() => {
        if (alive) setCatalog([]);
      });
    return () => { alive = false; };
  }, []);

  async function loadStock() {
    if (!date || !shift || selectedMachineIds.length === 0) {
      setError('Chọn ngày, ca và ít nhất một máy để kiểm tra tồn cuối ca.');
      return;
    }
    setLoading(true);
    setLoaded(false);
    setError('');
    setNotice('');
    setStockRows([]);
    setReports([]);
    try {
      const reportParams = new URLSearchParams({ ngay: date, ca: shift, limit: '1000' });
      const reportResponse = await fetch(`/api/so-tron?${reportParams.toString()}`);
      const reportData = await reportResponse.json().catch(() => ({}));
      if (!reportResponse.ok) throw new Error(reportData.error || 'Không tải được Sổ trộn.');
      let matched = (Array.isArray(reportData.reports) ? reportData.reports : []) as SoTronReport[];
      matched = matched.filter(report =>
        text(report.ngay).slice(0, 10) === date &&
        fold(report.ca) === fold(shift) &&
        selectedMachineIds.some(id => {
          const option = machines.find(item => item.id === id);
          const machineName = option?.label.split('—').slice(1).join('—').trim() || '';
          return [report.ma_may, report.ten_may].some(value => fold(value) === fold(id) || (machineName && fold(value) === fold(machineName)));
        })
      );
      if (matched.length === 0) {
        setLoaded(true);
        setNotice('Không có phiếu Sổ trộn khớp ngày, ca và máy đã chọn.');
        return;
      }

      const exportParams = new URLSearchParams({ loai: 'xuat', to: date, limit: '2000' });
      const returnParams = new URLSearchParams({ loai: 'xuat', loai_xuat: RETURN_KIND, limit: '2000' });
      const midReturnParams = new URLSearchParams({ loai: 'nhap', loai_nhap: MID_RUN_RETURN_KIND, limit: '2000' });
      const endReturnParams = new URLSearchParams({ loai: 'nhap', loai_nhap: END_RUN_RETURN_KIND, limit: '2000' });
      const [exportResponse, returnResponse, midReturnResponse, endReturnResponse] = await Promise.all([
        fetch(`/api/xuat-nhap-tong-hop?${exportParams.toString()}`),
        fetch(`/api/xuat-nhap-tong-hop?${returnParams.toString()}`),
        fetch(`/api/xuat-nhap-tong-hop?${midReturnParams.toString()}`),
        fetch(`/api/xuat-nhap-tong-hop?${endReturnParams.toString()}`)
      ]);
      const [exportData, returnData, midReturnData, endReturnData] = await Promise.all([
        exportResponse.json().catch(() => ({})),
        returnResponse.json().catch(() => ({})),
        midReturnResponse.json().catch(() => ({})),
        endReturnResponse.json().catch(() => ({}))
      ]);
      if (!exportResponse.ok) throw new Error(exportData.error || 'Không tải được lịch sử xuất NVL cho máy.');
      if (!returnResponse.ok) throw new Error(returnData.error || 'Không tải được lịch sử nhập lại máy.');
      if (!midReturnResponse.ok) throw new Error(midReturnData.error || 'Không tải được phiếu nhập lại giữa đợt.');
      if (!endReturnResponse.ok) throw new Error(endReturnData.error || 'Không tải được phiếu nhập lại cuối đợt.');
      setLoadedExports((Array.isArray(exportData.records) ? exportData.records : []) as ExportHeader[]);
      setLoadedReturns([
        ...(Array.isArray(returnData.records) ? returnData.records : []),
        ...(Array.isArray(midReturnData.records) ? midReturnData.records : []),
        ...(Array.isArray(endReturnData.records) ? endReturnData.records : [])
      ] as ExportHeader[]);
      setReports(matched);
      setSelectedReportId(matched[0].id);

      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được tồn cuối máy.');
      setLoaded(true);
    } finally {
      setLoading(false);
    }
  }

  // Rebuild lines when the operator selects a different matching Sổ trộn report.
  React.useEffect(() => {
    if (!selectedReport || reports.length === 0) return;
    const rawLines = Array.isArray(selectedReport.bang_ban_giao) ? selectedReport.bang_ban_giao : [];
    setStockRows(rawLines.map(line => {
      const code = text(line.ma_nvl || line.ma_npl);
      const material = catalog.find(item => text(item.ma_npl) === code || text(item.id) === text(line.material_id));
      return {
        materialId: text(line.material_id),
        code,
        name: text(line.ten_nvl) || text(material?.ten_npl),
        productionName: text(line.ten_nvl_sx) || text(material?.ten_nvl_sx),
        unit: text(line.don_vi || line.dvt) || text(material?.don_vi),
        quantity: numberOf(line.ton_cuoi_ca),
        usedQuantity: numberOf(line.tong_su_dung),
        openingQuantity: text(line.ton_dau_ca) ? numberOf(line.ton_dau_ca) : null,
        sourceGroups: [...(sourceHistory.get(code)?.values() || [])]
      };
    }).filter(line => Boolean(line.code)));
  }, [selectedReportId, reports, selectedReport, catalog, sourceHistory]);

  const allMachineRows = useMemo(() => reports.flatMap(report => {
    const selectedMachineOption = machines.find(item =>
      fold(item.id) === fold(report.ma_may) ||
      fold(item.label.split('—').slice(1).join('—').trim()) === fold(report.ten_may)
    );
    const machine = selectedMachineOption?.label || report.ten_may || report.ma_may;
    const sourceGroupsByCode = new Map<string, Map<string, SourceGroup>>();
    const ensureGroup = (code: string, warehouse: string) => {
      const byKey = sourceGroupsByCode.get(code) || new Map<string, SourceGroup>();
      const key = warehouse;
      const group = byKey.get(key) || {
        key,
        warehouse,
        issuedQty: 0,
        returnedQty: 0,
        slipCodes: []
      };
      byKey.set(key, group);
      sourceGroupsByCode.set(code, byKey);
      return group;
    };
    for (const header of exportHeaders) {
      if (header.loai !== 'xuat' || header.loai_xuat === RETURN_KIND || header.trang_thai === 'huy') continue;
      if (text(header.ngay).slice(0, 10) > report.ngay) continue;
      for (const line of Array.isArray(header.chi_tiet) ? header.chi_tiet : []) {
        const destinationKind = fold(line.dich_dong_loai ?? header.dich_loai);
        const destinationId = text(line.dich_dong_id ?? header.dich_id);
        if (destinationKind !== 'may' || fold(destinationId) !== fold(report.ma_may)) continue;
        const code = text(line.ma_hang);
        const sourceKind = fold(line.src_loai ?? line.nguon_dong_loai ?? header.nguon_loai);
        const warehouse = text(line.src_id ?? line.nguon_dong_id ?? header.nguon_id ?? line.src_ten);
        if (!code || (sourceKind && sourceKind !== 'kho') || !warehouse) continue;
        const group = ensureGroup(code, warehouse);
        group.issuedQty += numberOf(line.so_luong);
        const slipCode = text(header.ma_phieu_chung);
        if (slipCode && !group.slipCodes.includes(slipCode)) group.slipCodes.push(slipCode);
      }
    }
    for (const header of returnHeaders) {
      if (header.trang_thai === 'huy') continue;
      for (const line of Array.isArray(header.chi_tiet) ? header.chi_tiet : []) {
        if (text(line.so_tron_id) !== report.id) continue;
        const code = text(line.ma_hang);
        if (!code) continue;
        const sourceWarehouse = text(line.ton_may_nhom_kho);
        ensureGroup(code, sourceWarehouse).returnedQty += numberOf(line.so_luong);
      }
    }
    return (Array.isArray(report.bang_ban_giao) ? report.bang_ban_giao : []).map(line => {
      const code = text(line.ma_nvl || line.ma_npl);
      const material = catalog.find(item => text(item.ma_npl) === code || text(item.id) === text(line.material_id));
      return {
        reportId: report.id,
        machine,
        materialId: text(line.material_id),
        code,
        name: text(line.ten_nvl) || text(material?.ten_npl),
        productionName: text(line.ten_nvl_sx) || text(material?.ten_nvl_sx),
        unit: text(line.don_vi || line.dvt) || text(material?.don_vi),
        quantity: numberOf(line.ton_cuoi_ca),
        usedQuantity: numberOf(line.tong_su_dung),
        openingQuantity: text(line.ton_dau_ca) ? numberOf(line.ton_dau_ca) : null,
        sourceGroups: [...(sourceGroupsByCode.get(code)?.values() || [])]
      };
    }).filter(line => Boolean(line.code));
  }), [reports, machines, catalog, exportHeaders, returnHeaders]);
  const displayedRows = multiMachineMode ? allMachineRows : stockRows;
  const returnableLines = useMemo(() => {
    if (!selectedReport || multiMachineMode) return [] as MachineReturnDraft['lines'];
    const rowsByCode = new Map(stockRows.map(row => [row.code, row]));
    return [...rowsByCode.values()].flatMap(row => {
      const alreadyReturned = row.sourceGroups.reduce((sum, group) => sum + group.returnedQty, 0);
      const available = Math.max(0, row.quantity - alreadyReturned);
      if (available <= 1e-9) return [];
      const warehouses = [...new Set(row.sourceGroups.filter(group => group.issuedQty > 0 && group.warehouse).map(group => group.warehouse))];
      return [{
        materialId: row.materialId,
        code: row.code,
        name: row.name,
        productionName: row.productionName,
        unit: row.unit,
        available,
        suggestedWarehouse: warehouses.length === 1 ? warehouses[0] : ''
      }];
    });
  }, [selectedReport, multiMachineMode, stockRows]);
  const displayedTotalQuantity = displayedRows.reduce((sum, row) => sum + row.quantity - row.sourceGroups.reduce((returned, group) => returned + group.returnedQty, 0), 0);
  const rowReconKey = (row: MachineStockRow, index: number) =>
    `${row.reportId || ''}|${row.machine || ''}|${row.code}|${index}`;
  const reconcileByRow = useMemo(() => {
    const map = new Map<string, ReturnType<typeof reconcilePhysicalStock>[number]>();
    displayedRows.forEach((row, index) => {
      const [recon] = reconcilePhysicalStock([{
        code: row.code,
        name: row.productionName || row.name,
        physical: row.quantity,
        issued: row.sourceGroups.reduce((sum, group) => sum + group.issuedQty, 0),
        returned: row.sourceGroups.reduce((sum, group) => sum + group.returnedQty, 0)
      }]);
      if (recon) map.set(rowReconKey(row, index), recon);
    });
    return map;
  }, [displayedRows]);
  return (
    <div className="space-y-3">
      <section className="rounded-lg border border-zinc-200 bg-white p-3">
        <div className="grid items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]">
          <label className="block min-w-0 space-y-1">
            <span className="text-xs font-medium text-zinc-700">Ngày</span>
            <VnCalendarPicker value={date} onChange={setDate} triggerClassName="min-h-10" />
          </label>
          <label className="block min-w-0 space-y-1">
            <span className="text-xs font-medium text-zinc-700">Ca</span>
            <select value={shift} onChange={event => setShift(event.target.value)} className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs font-semibold text-zinc-700">
              <option value="">Chọn ca</option>
              {shifts.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="block min-w-0 space-y-1">
            <span className="text-xs font-medium text-zinc-700">Máy</span>
            <SearchableMultiSelect<Option>
              values={allMachinesMode ? [{ id: ALL_MACHINES, label: 'Tất cả máy' }] : machines.filter(item => machineIds.includes(item.id))}
              options={[{ id: ALL_MACHINES, label: 'Tất cả máy' }, ...machines]}
              onChange={values => {
                if (values.some(item => item.id === ALL_MACHINES)) {
                  const selectedActualMachines = values.filter(item => item.id !== ALL_MACHINES).map(item => item.id);
                  setMachineIds(allMachinesMode && selectedActualMachines.length ? selectedActualMachines : [ALL_MACHINES]);
                }
                else setMachineIds(values.map(item => item.id).filter(id => id !== ALL_MACHINES));
              }}
              getValue={item => item.id}
              getLabel={item => item.label}
              placeholder="Chọn máy"
              allowCustomValues={false}
              inputClassName="min-h-10 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700"
            />
          </label>
          <button type="button" onClick={() => void loadStock()} disabled={loading} className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white disabled:opacity-60">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            Kiểm tra tồn
          </button>
        </div>
      </section>

      {error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">{error}</p> : null}
      {notice ? <p className="px-3 py-2 text-sm text-zinc-600">{notice}</p> : null}

      {loaded && reports.length > 1 && !multiMachineMode ? (
        <label className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700">
          Phiếu Sổ trộn
          <select value={selectedReportId} onChange={event => setSelectedReportId(event.target.value)} className="min-w-0 max-w-full rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-xs">
            {reports.map((report, index) => <option key={report.id} value={report.id}>{`Phiếu ${index + 1} · ${report.id}`}</option>)}
          </select>
        </label>
      ) : null}

      {loaded && (multiMachineMode ? reports.length > 0 : Boolean(selectedReport)) ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-600">
            <span className="text-zinc-600">{formatDateVN(date)} · {shift}</span>
            <span className="text-zinc-600">{allMachinesMode ? `Tất cả máy · ${reports.length} phiếu Sổ trộn` : multiMachineMode ? `${selectedMachineIds.length} máy · ${reports.length} phiếu Sổ trộn` : selectedMachine?.label || selectedReport?.ten_may || selectedReport?.ma_may}</span>
            <span className="font-semibold tabular-nums text-zinc-900">Tổng tồn máy sau sử dụng và nhập lại: {formatQty(displayedTotalQuantity)}</span>
            {!multiMachineMode && selectedReport ? (
              <button
                type="button"
                onClick={() => onCreateReturn({
                  reportId: selectedReport.id,
                  date: text(selectedReport.ngay).slice(0, 10),
                  shift: text(selectedReport.ca),
                  machineId: selectedMachine?.id || text(selectedReport.ma_may),
                  lines: returnableLines
                })}
                disabled={!returnableLines.length}
                className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3 text-xs font-extrabold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                title={returnableLines.length ? 'Tạo phiếu nhập lại từ tồn Sổ trộn này' : 'Không có NVL còn tồn để nhập lại'}
              >
                <Plus className="h-3.5 w-3.5" />Nhập lại kho
              </button>
            ) : null}
          </div>
          {!multiMachineMode && selectedReport && !returnableLines.length ? (
            <p className="text-[11px] font-semibold text-amber-700">Không có NVL còn tồn để nhập lại theo Sổ trộn này.</p>
          ) : null}
          <p className="text-[11px] text-zinc-500">
            Tồn đầu ca, đã sử dụng và tồn máy sau sử dụng lấy từ Sổ trộn của ngày, ca đã chọn. Tồn máy sau khi nhập lại = tồn máy sau sử dụng trừ đã nhập lại. Xuất cho máy là số cộng dồn đến hết ngày đã chọn.
          </p>
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
            <table className="min-w-[1120px] w-full text-xs">
              <thead><tr className="border-b border-zinc-200 bg-zinc-50 text-left text-zinc-700">
                {multiMachineMode ? <th className="px-3 py-2">Máy</th> : null}<th className="px-3 py-2">Mã NVL</th><th className="px-3 py-2">Tên NVL</th><th className="px-3 py-2">ĐVT</th>
                <th className="px-3 py-2 text-right">Tồn đầu ca</th>
                <th className="px-3 py-2 text-right" title="Cộng dồn các phiếu xuất cho máy đến hết ngày đã chọn">Xuất cho máy</th>
                <th className="px-3 py-2 text-right">Đã sử dụng trong ca</th>
                <th className="px-3 py-2 text-right">Tồn máy sau sử dụng</th>
                <th className="px-3 py-2 text-right">Đã nhập lại</th>
                <th className="px-3 py-2 text-right">Tồn máy sau khi nhập lại</th>
                <th className="px-3 py-2">Kho đã cấp</th>
              </tr></thead>
              <tbody>
                {displayedRows.map((row, index) => {
                  const recon = reconcileByRow.get(rowReconKey(row, index));
                  const hasDocs = (recon?.issued || 0) + (recon?.returned || 0) > 0;
                  const remaining = row.quantity - (recon?.returned ?? 0);
                  return (
                    <tr key={`${row.reportId || selectedReport?.id || 'machine'}-${row.code}-${index}`} className="border-b border-zinc-100 align-top hover:bg-zinc-50">
                      {multiMachineMode ? <td className="px-3 py-2 font-semibold">{row.machine || '—'}</td> : null}
                      <td className="px-3 py-2 font-mono font-bold text-zinc-900"><NvlGroupCode id={row.materialId} code={row.code} name={row.productionName || row.name} /></td>
                      <td className="px-3 py-2"><div className="font-semibold">{row.name || '—'}</div>{row.productionName && row.productionName !== row.name ? <div className="mt-0.5 text-[11px] text-zinc-500">{row.productionName}</div> : null}</td>
                      <td className="px-3 py-2">{row.unit || '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{row.openingQuantity === null ? '—' : formatQty(row.openingQuantity)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{hasDocs ? formatQty(recon?.issued ?? 0) : '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatQty(row.usedQuantity)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatQty(row.quantity)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{hasDocs ? formatQty(recon?.returned ?? 0) : '—'}</td>
                      <td className={`px-3 py-2 text-right font-black tabular-nums ${remaining < 0 ? 'text-rose-700' : 'text-emerald-800'}`}>{formatQty(remaining)}</td>
                      <td className="px-3 py-2">
                        {row.sourceGroups.length ? <div className="space-y-1">{row.sourceGroups.map(group => (
                          <div key={group.key} className="tabular-nums">
                            <span className="font-bold">{group.warehouse || 'Nhập lại theo Sổ trộn'}</span><span className="text-zinc-500">{group.warehouse ? ` · cấp ${formatQty(group.issuedQty)}` : ''} · đã nhập {formatQty(group.returnedQty)}</span>
                          </div>
                        ))}</div> : <span className="text-zinc-600">Chưa xác định kho cấp</span>}
                      </td>
                    </tr>
                  );
                })}
                {!displayedRows.length ? <tr><td colSpan={multiMachineMode ? 11 : 10} className="px-3 py-8 text-center font-semibold text-zinc-500">Phiếu Sổ trộn chưa có dòng bàn giao NVL.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </>
      ) : null}


    </div>
  );
}

