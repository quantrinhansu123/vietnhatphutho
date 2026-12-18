import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import QRCode from 'qrcode';
import { formatNumber, formatMoney, formatPercent, parseMoneyInput, parsePercentInput, sanitizeMoneyInput } from '../../utils';
import { useTabAccess } from '../../app/useTabAccess';
import { BackButton } from '../../components/layout/NavButtons';
import {
  cloudinaryPreviewUrl,
  fileToDataUrl,
  fileToOptimizedImageDataUrl,
  uploadHrFileToGoogleDrive
} from '../_shared/recordHelpers';
import type { HrAttachment, HrBranch, HrFamilyContact, HrMember } from '../_shared/hr';
import {
  CHUC_VU_PHAN_XUONG_SAN_XUAT,
  isChucVuPhanXuong,
  isPhongBanSanXuat,
  PHONG_BAN_SAN_XUAT
} from './phongBanSanXuat';

function isGoogleDriveHrFileUrl(raw: string) {
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin === window.location.origin && url.pathname.startsWith('/api/google-drive/hr-files/')) return true;
    return url.hostname === 'drive.google.com' || url.hostname === 'docs.google.com';
  } catch {
    return false;
  }
}

function normalizeStaffImportName(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}
import {
  formatHrDateVN,
  HR_ATTACHMENT_CATEGORIES,
  normalizeHrAttachments,
  normalizeHrBranches,
  normalizeHrFamilyContacts,
  normalizeHrIsoDate,
  normalizeHrMachineCodes
} from '../_shared/hr';
import { VnCalendarPicker } from '../so-che-do-may';
import SearchableMultiSelect from '../../components/SearchableMultiSelect';
import { machineSelectLabel, normalizeMachines, type MachineRow } from '../danh-sach-may';
import { STANDARD_SHIFTS } from '../../types';
import {
  STAFF_MENU_VIEW_TREE,
  defaultStaffViewPermissions,
  clearStaffViewPermissions,
  formatStaffViewPermissionsJson,
  isStaffChildViewSelected,
  summarizeStaffViewPermissions,
  toggleStaffChildView,
  type StaffViewPermissions
} from './menuViews';
import {
  FilterCombobox,
  TableToolbar,
  TableSearchInput,
  TableShell,
  TableHead,
  TableHeadCell,
  TableBody,
  TableRow,
  TableEmptyRow,
  StatusBadge,
  RowActionsMenu
} from '../../components/shared/table';
import {
  RefreshCw,
  Download,
  Eye,
  ExternalLink,
  FileText,
  FileUp,
  ImageUp,
  Link2,
  Loader2,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  User,
  Users,
  X
} from 'lucide-react';
import { downloadStaffExcel, downloadStaffExcelTemplate, parseStaffExcel } from '../../utils/staffExcel';
import { showAppToast } from '../../lib/appToast';

type StaffModalTab = 'info' | 'contacts' | 'attachments' | 'permissions';

function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isImageAttachment(att: HrAttachment): boolean {
  if (att.mime_type && att.mime_type.toLowerCase().startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|bmp|svg)(\?.*)?$/i.test(att.url || att.ten_file || '');
}

function formatTenureFromJoinDate(iso?: string): string {
  const normalized = normalizeHrIsoDate(iso);
  if (!normalized) return '';
  const [y, m, d] = normalized.split('-').map(Number);
  const now = new Date();
  let years = now.getFullYear() - y;
  let months = now.getMonth() + 1 - m;
  if (now.getDate() < d) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return '';
  if (years === 0 && months === 0) return 'Mới vào';
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} năm`);
  if (months > 0) parts.push(`${months} tháng`);
  return parts.join(' ');
}

export function HumanResourcesPanel({ onBack }: { onBack: () => void }) {
  const { canCreate, canEdit, canDelete } = useTabAccess('hr');
  const [branches, setBranches] = useState<HrBranch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [searchText, setSearchText] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [viewPermissionsMember, setViewPermissionsMember] = useState<HrMember | null>(null);
  const [viewMember, setViewMember] = useState<{ member: HrMember; departmentName: string; initialTab?: StaffModalTab } | null>(null);
  const [editTarget, setEditTarget] = useState<
    { member: HrMember; departmentName: string; branchName: string; initialTab?: StaffModalTab } | null
  >(null);
  const [deletingCode, setDeletingCode] = useState('');
  const [restoringCode, setRestoringCode] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const [isLoadingStaff, setIsLoadingStaff] = useState(true);
  const [staffError, setStaffError] = useState('');
  const [showAddStaffForm, setShowAddStaffForm] = useState(false);
  const [isSyncingViTri, setIsSyncingViTri] = useState(false);
  const [syncViTriMessage, setSyncViTriMessage] = useState('');
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const [selectedStaffCodes, setSelectedStaffCodes] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isBulkRestoring, setIsBulkRestoring] = useState(false);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [machineCatalog, setMachineCatalog] = useState<MachineRow[]>([]);
  const machineNameByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const machine of machineCatalog) {
      const code = String(machine.code || '').trim();
      const name = String(machine.name || '').trim();
      if (code && !map.has(code.toLowerCase())) map.set(code.toLowerCase(), name || code);
      if (name && !map.has(name.toLowerCase())) map.set(name.toLowerCase(), name);
    }
    return map;
  }, [machineCatalog]);
  const machineDisplayName = (code: string) => {
    const key = String(code || '').trim().toLowerCase();
    return machineNameByCode.get(key) || String(code || '').trim();
  };
  const [addStaffDefaults, setAddStaffDefaults] = useState<{ branchId: string; department: string }>({
    branchId: '',
    department: ''
  });
  const loadStaffGroups = async (includeDeleted = showDeleted) => {
    setIsLoadingStaff(true);
    setStaffError('');

    try {
      const res = await fetch(
        `/api/nhan-su?format=groups&scope=all${includeDeleted ? '&includeDeleted=1' : ''}`
      );
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải nhân sự từ Supabase.');
      }

      const nextBranches = normalizeHrBranches(data);
      setBranches(nextBranches);
      setSelectedBranchId(prev => prev || nextBranches[0]?.id || '');
    } catch (error: any) {
      setBranches([]);
      setStaffError(error.message || 'Không thể tải nhân sự từ Supabase.');
    } finally {
      setIsLoadingStaff(false);
    }
  };

  useEffect(() => {
    void loadStaffGroups(false);
    let active = true;
    fetch('/api/danh-sach-may')
      .then(res => res.json().then(data => ({ ok: res.ok, data })).catch(() => ({ ok: false, data: {} })))
      .then(({ ok, data }) => {
        if (active && ok) setMachineCatalog(normalizeMachines(data));
      })
      .catch(() => {
        if (active) setMachineCatalog([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleShowDeleted = () => {
    const next = !showDeleted;
    setShowDeleted(next);
    setSelectedStaffCodes(new Set());
    void loadStaffGroups(next);
  };

  useEffect(() => {
    setDepartmentFilter('');
  }, [selectedBranchId]);

  const handleDeleteMember = async (member: HrMember) => {
    if (!member.code) {
      window.alert('Nhân sự này chưa có mã (ma_nhan_su) nên không thể xóa tự động.');
      return;
    }
    if (!window.confirm(`Xóa nhân sự "${member.name}" (${member.code})?\n\nDữ liệu được giữ lại (xóa mềm) và có thể khôi phục từ mục "Hiện đã xóa".`)) return;

    setDeletingCode(member.code);
    try {
      const res = await fetch(`/api/nhan-su/${encodeURIComponent(member.code)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể xóa nhân sự.');
      }
      setSelectedStaffCodes(prev => {
        const next = new Set(prev);
        next.delete(member.code);
        return next;
      });
      await loadStaffGroups();
      showAppToast(`Đã xóa nhân sự ${member.code} (có thể khôi phục).`);
    } catch (error: any) {
      window.alert(error.message || 'Không thể xóa nhân sự.');
    } finally {
      setDeletingCode('');
    }
  };

  const handleRestoreMember = async (member: HrMember) => {
    if (!member.code) {
      window.alert('Nhân sự này chưa có mã (ma_nhan_su) nên không thể khôi phục.');
      return;
    }

    setRestoringCode(member.code);
    try {
      const res = await fetch(`/api/nhan-su/${encodeURIComponent(member.code)}/restore`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể khôi phục nhân sự.');
      }
      setSelectedStaffCodes(prev => {
        const next = new Set(prev);
        next.delete(member.code);
        return next;
      });
      await loadStaffGroups();
      showAppToast(`Đã khôi phục nhân sự ${member.code}.`);
    } catch (error: any) {
      window.alert(error.message || 'Không thể khôi phục nhân sự.');
    } finally {
      setRestoringCode('');
    }
  };

  const toggleStaffCode = (code: string) => {
    const normalized = code.trim();
    if (!normalized) return;
    setSelectedStaffCodes(prev => {
      const next = new Set(prev);
      if (next.has(normalized)) next.delete(normalized);
      else next.add(normalized);
      return next;
    });
  };

  const buildStaffViTri = (department: string, role: string) =>
    `${department.trim()}_${role.trim()}`.replace(/\s+/g, '_').replace(/_+/g, '_');

  const handleDownloadStaffTemplate = () => {
    downloadStaffExcelTemplate();
  };

  const handleDownloadStaffExcel = () => {
    const rows = branches.flatMap(branch =>
      branch.departments.flatMap(department =>
        department.members.map(member => ({
          code: member.code || '',
          name: member.name || '',
          branch: branch.name || '',
          department: department.name || '',
          role: member.role || '',
          status: member.status || '',
          region: member.region || '',
          insuranceBookNumber: member.insuranceBookNumber || '',
          idCardNumber: member.idCardNumber || '',
          gender: member.gender || '',
          birthDate: member.birthDate || '',
          idCardIssueDate: member.idCardIssueDate || '',
          contractNumber: member.contractNumber || '',
          address: member.address || '',
          joinDate: member.joinDate || ''
        }))
      )
    );
    if (rows.length === 0) {
      downloadStaffExcelTemplate();
      return;
    }
    downloadStaffExcel(rows);
  };

  const handleImportStaffExcel = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsImportingExcel(true);
    setSyncViTriMessage('');
    try {
      const rows = await parseStaffExcel(file);
      if (rows.length === 0) {
        throw new Error('File Excel không có dòng dữ liệu nhân sự.');
      }

      const existingCodes = new Set(
        collectStaffCodes(branches).map(code => code.trim().toUpperCase()).filter(Boolean)
      );
      const existingStaffByCode = new Map(
        branches.flatMap(branch => branch.departments.flatMap(department => department.members))
          .filter(member => member.code)
          .map(member => [member.code.trim().toUpperCase(), member] as const)
      );
      const existingStaffByName = new Map<string, HrMember[]>();
      for (const member of branches.flatMap(branch => branch.departments.flatMap(department => department.members))) {
        const key = normalizeStaffImportName(member.name);
        if (!key) continue;
        const matches = existingStaffByName.get(key) ?? [];
        matches.push(member);
        existingStaffByName.set(key, matches);
      }
      const generatedCodes = [...existingCodes];
      let created = 0;
      let updated = 0;
      const failures: string[] = [];

      for (const row of rows) {
        const name = row.name.trim();
        const department = row.department.trim();
        if (!name) {
          failures.push(`dòng ${row.rowNumber}: thiếu họ tên`);
          continue;
        }
        if (!department) {
          failures.push(`dòng ${row.rowNumber}: thiếu phòng ban`);
          continue;
        }

        let code = row.code.trim();
        let existingStaff = code ? existingStaffByCode.get(code.toUpperCase()) : undefined;
        if (!existingStaff) {
          const sameName = existingStaffByName.get(normalizeStaffImportName(name)) ?? [];
          if (sameName.length === 1) {
            existingStaff = sameName[0];
            code = existingStaff.code?.trim() || code;
          }
        }
        if (!code) {
          code = generateNextStaffCode(generatedCodes);
          generatedCodes.push(code);
        }

        const role = row.role.trim();
        const payload: Record<string, unknown> = {
          nhan_su: name,
          ma_nhan_su: code,
          chi_nhanh: row.branch.trim() || existingStaff?.branch || undefined,
          phong_ban: department,
          cong_viec: role || existingStaff?.role || 'Nhân sự',
          vi_tri: buildStaffViTri(department, role || existingStaff?.role || 'Nhân sự'),
          ca_lam: existingStaff?.shift || 'Theo phân công',
          trang_thai: row.status.trim() || existingStaff?.status || 'Đang làm',
          ten_dang_nhap: row.username.trim() || existingStaff?.username || undefined,
          khu_vuc: row.region?.trim() || existingStaff?.region || ''
        };
        if (row.password.trim()) {
          payload.mat_khau = row.password.trim();
        }
        // Chỉ gửi máy khi Excel có dữ liệu — tránh file mẫu cũ xóa máy đã gán.
        if (row.machines.trim()) {
          payload.may_phan_cong = row.machines.trim();
        } else if (existingStaff?.machineCodes?.length) {
          payload.may_phan_cong = existingStaff.machineCodes;
        }
        if (row.presentFields.insuranceBookNumber) {
          payload.so_so_bao_hiem = row.insuranceBookNumber.trim();
        }
        if (row.presentFields.idCardNumber) {
          payload.so_cccd = row.idCardNumber.trim();
        }
        if (row.presentFields.contract) {
          payload.hop_dong = row.contract.trim();
        }
        if (row.presentFields.mtcv) {
          payload.mtcv = row.mtcv.trim();
        }
        if (row.presentFields.salaryRegime) {
          payload.che_do_luong = row.salaryRegime.trim();
        }
        if (row.presentFields.gender) payload.gioi_tinh = row.gender.trim();
        if (row.presentFields.birthDate) payload.ngay_sinh = row.birthDate.trim();
        if (row.presentFields.idCardIssueDate) payload.ngay_cap_cccd = row.idCardIssueDate.trim();
        if (row.presentFields.contractNumber) payload.so_hop_dong = row.contractNumber.trim();
        if (row.presentFields.address) payload.dia_chi = row.address.trim();
        if (row.presentFields.joinDate) {
          payload.ngay_vao_cong_ty = row.joinDate.trim();
        }

        const codeKey = code.toUpperCase();
        const isExisting = Boolean(existingStaff) || existingCodes.has(codeKey);
        const res = await fetch(
          isExisting ? `/api/nhan-su/${encodeURIComponent(code)}` : '/api/nhan-su',
          {
            method: isExisting ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          failures.push(`dòng ${row.rowNumber}: ${data.error || 'Không lưu được'}`);
          continue;
        }

        existingCodes.add(codeKey);
        if (!generatedCodes.some(item => item.toUpperCase() === codeKey)) {
          generatedCodes.push(code);
        }
        if (isExisting) updated += 1;
        else created += 1;
      }

      if (created > 0 || updated > 0) {
        await loadStaffGroups();
      }

      const summary = [
        created || updated ? `Đã nhập Excel: thêm ${created}, cập nhật ${updated}.` : 'Không nhập được dòng nào.',
        failures.length ? `${failures.length} dòng lỗi (${failures.slice(0, 3).join('; ')}).` : ''
      ]
        .filter(Boolean)
        .join(' ');
      setSyncViTriMessage(summary);
      if (created > 0 || updated > 0) {
        showAppToast(`Đã nhập Excel: thêm ${created}, cập nhật ${updated}.`);
      } else if (failures.length > 0) {
        showAppToast(failures[0], 'error');
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Không thể đọc hoặc nhập file Excel.';
      setSyncViTriMessage(message);
      showAppToast(message, 'error');
    } finally {
      setIsImportingExcel(false);
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  const handleSyncViTri = async () => {
    if (
      !window.confirm(
        'Cập nhật cột vi_tri = Phòng_ban_Chức_vụ (dấu cách → _) cho toàn bộ nhân sự?\n\nVí dụ: Phòng_Kinh_Doanh_Giám_đốc_kinh_doanh'
      )
    ) {
      return;
    }

    setIsSyncingViTri(true);
    setSyncViTriMessage('');
    try {
      const res = await fetch('/api/nhan-su/sync-vi-tri', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onlyEmpty: false, force: true })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể cập nhật vi_tri.');
      }
      setSyncViTriMessage(
        String(data.message || `Đã cập nhật ${data.updated ?? 0} nhân sự.`)
      );
      await loadStaffGroups();
    } catch (error: any) {
      setSyncViTriMessage(error.message || 'Không thể cập nhật vi_tri.');
    } finally {
      setIsSyncingViTri(false);
    }
  };

  const openAddStaffForm = (defaults?: { branchId?: string; department?: string }) => {
    setAddStaffDefaults({
      branchId: defaults?.branchId || selectedBranchId || branches[0]?.id || '',
      department: defaults?.department || ''
    });
    setShowAddStaffForm(true);
  };

  const selectedBranch = branches.find(branch => branch.id === selectedBranchId) ?? branches[0];
  const normalizedSearch = searchText.trim().toLowerCase();
  const branchDepartmentOptions = useMemo(() => {
    if (!selectedBranch) return [];
    return [...selectedBranch.departments.map(department => department.name)].sort((a, b) =>
      a.localeCompare(b, 'vi')
    );
  }, [selectedBranch]);
  const filteredDepartments = useMemo(() => {
    if (!selectedBranch) return [];

    const scopedDepartments = departmentFilter
      ? selectedBranch.departments.filter(department => department.name === departmentFilter)
      : selectedBranch.departments;

    if (!normalizedSearch) return scopedDepartments;

    return scopedDepartments
      .map(department => ({
        ...department,
        members: department.members.filter(member =>
          `${member.name} ${member.code ?? ''} ${member.role} ${member.shift} ${member.username ?? ''} ${member.idCardNumber ?? ''} ${member.insuranceBookNumber ?? ''} ${member.contract ?? ''} ${member.mtcv ?? ''} ${member.salaryRegime ?? ''}`
            .toLowerCase()
            .includes(normalizedSearch)
        )
      }))
      .filter(department =>
        department.name.toLowerCase().includes(normalizedSearch) ||
        department.lead.toLowerCase().includes(normalizedSearch) ||
        department.members.length > 0
      );
  }, [departmentFilter, normalizedSearch, selectedBranch]);

  const totalDepartments = selectedBranch?.departments.length ?? 0;
  const totalMembers = selectedBranch?.departments.reduce((sum, department) => sum + department.members.length, 0) ?? 0;
  const activeMembers = selectedBranch?.departments.reduce(
    (sum, department) => sum + department.members.filter(member => member.status === 'Đang làm').length,
    0
  ) ?? 0;
  const tableRows = useMemo(
    () =>
      filteredDepartments.flatMap(department =>
        department.members.map(member => ({
          key: `${department.id}-${member.id || member.name}`,
          departmentName: department.name,
          member
        }))
      ),
    [filteredDepartments]
  );

  const visibleStaffCodes = useMemo(
    () =>
      tableRows
        .map(({ member }) => String(member.code || '').trim())
        .filter(Boolean),
    [tableRows]
  );

  const allStaffCodes = useMemo(() => collectStaffCodes(branches).map(code => code.trim()).filter(Boolean), [branches]);

  const deletedCount = useMemo(
    () =>
      branches.reduce(
        (sum, branch) =>
          sum +
          branch.departments.reduce(
            (deptSum, department) => deptSum + department.members.filter(member => member.isDeleted).length,
            0
          ),
        0
      ),
    [branches]
  );

  const selectedDeletedCount = useMemo(() => {
    const deletedCodes = new Set(
      branches.flatMap(branch =>
        branch.departments.flatMap(department =>
          department.members.filter(member => member.isDeleted).map(member => String(member.code || '').trim())
        )
      )
    );
    return [...selectedStaffCodes].filter(code => deletedCodes.has(code)).length;
  }, [branches, selectedStaffCodes]);

  const allVisibleSelected =
    visibleStaffCodes.length > 0 && visibleStaffCodes.every(code => selectedStaffCodes.has(code));

  const selectedCount = selectedStaffCodes.size;

  const toggleSelectAllVisible = () => {
    setSelectedStaffCodes(prev => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleStaffCodes.forEach(code => next.delete(code));
      } else {
        visibleStaffCodes.forEach(code => next.add(code));
      }
      return next;
    });
  };

  const selectAllStaff = () => {
    setSelectedStaffCodes(new Set(allStaffCodes));
  };

  const clearStaffSelection = () => {
    setSelectedStaffCodes(new Set());
  };

  const handleBulkDeleteSelected = async () => {
    const codes = [...selectedStaffCodes].map(code => code.trim()).filter(Boolean);
    if (codes.length === 0) return;

    const deletingAll = allStaffCodes.length > 0 && codes.length >= allStaffCodes.length;
    const label = deletingAll
      ? `TOÀN BỘ ${codes.length} nhân sự`
      : codes.length === 1
        ? `nhân sự "${codes[0]}"`
        : `${codes.length} nhân sự đã chọn`;

    if (
      !window.confirm(
        deletingAll
          ? `Bạn sắp XÓA ${codes.length} nhân sự trong hệ thống (xóa mềm — dữ liệu được giữ lại và khôi phục được).\n\nTiếp tục?`
          : `Xóa ${label}?\n\nXóa mềm: dữ liệu được giữ lại, có thể khôi phục từ mục "Hiện đã xóa".`
      )
    ) {
      return;
    }

    if (
      deletingAll &&
      !window.confirm(`Xác nhận lần cuối: xóa ${codes.length} nhân sự (xóa mềm)?`)
    ) {
      return;
    }

    setIsBulkDeleting(true);
    setSyncViTriMessage('');
    try {
      const res = await fetch('/api/nhan-su/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codes })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể xóa nhân sự đã chọn.');
      }

      const deleted = Number(data.deleted) || codes.length;
      setSelectedStaffCodes(new Set());
      await loadStaffGroups();
      const message = `Đã xóa ${deleted} nhân sự (có thể khôi phục).`;
      setSyncViTriMessage(message);
      showAppToast(message);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Không thể xóa nhân sự đã chọn.';
      setSyncViTriMessage(message);
      showAppToast(message, 'error');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleBulkRestoreSelected = async () => {
    const codes = [...selectedStaffCodes].map(code => code.trim()).filter(Boolean);
    if (codes.length === 0) return;

    setIsBulkRestoring(true);
    setSyncViTriMessage('');
    try {
      const res = await fetch('/api/nhan-su/bulk-restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codes })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Không thể khôi phục nhân sự đã chọn.');
      }

      const restored = Number(data.restored) || codes.length;
      setSelectedStaffCodes(new Set());
      await loadStaffGroups();
      const message = `Đã khôi phục ${restored} nhân sự.`;
      setSyncViTriMessage(message);
      showAppToast(message);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Không thể khôi phục nhân sự đã chọn.';
      setSyncViTriMessage(message);
      showAppToast(message, 'error');
    } finally {
      setIsBulkRestoring(false);
    }
  };

  useEffect(() => {
    setSelectedStaffCodes(new Set());
  }, [selectedBranchId]);

  const departmentOptions = useMemo(() => {
    const names = new Set<string>();
    branches.forEach(branch => branch.departments.forEach(department => names.add(department.name)));
    if (![...names].some(name => isPhongBanSanXuat(name))) names.add(PHONG_BAN_SAN_XUAT);
    if (names.size === 0) names.add('Sản xuất');
    return [...names].sort((a, b) => a.localeCompare(b, 'vi'));
  }, [branches]);

  const hasActiveFilters = Boolean(searchText) || Boolean(departmentFilter);
  const resetFilters = () => {
    setSearchText('');
    setDepartmentFilter('');
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-none space-y-4">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="bg-white p-3 text-slate-700 border-b border-slate-200">
          <div className="flex items-start justify-end gap-3">
            <div className="hidden">
              <p className="text-xs font-black uppercase tracking-wider text-red-300">Quản lý nhân sự</p>
              <h2 className="mt-1 text-2xl font-black leading-tight">Chi nhánh & Phòng ban</h2>
              <p className="mt-2 text-sm font-medium leading-6 text-zinc-300">
                Phòng ban Sản xuất · Chi nhánh Phú Thọ.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
              <a
                href="/api/google-drive/oauth/connect"
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 text-xs font-extrabold text-sky-700 transition hover:border-sky-300 hover:bg-sky-100"
                title="Kết nối lại Google Drive bằng tài khoản itvietnhatpt@gmail.com"
              >
                <ExternalLink className="h-4 w-4" />
                Đăng nhập Google Drive
              </a>
              <button
                type="button"
                onClick={handleDownloadStaffTemplate}
                disabled={isImportingExcel || isLoadingStaff}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
                title="Tải file mẫu cột nhập nhân sự"
              >
                <Download className="h-4 w-4" />
                Tải mẫu Excel
              </button>
              <button
                type="button"
                onClick={handleDownloadStaffExcel}
                disabled={isImportingExcel || isLoadingStaff}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
                title="Xuất danh sách nhân sự hiện tại ra Excel"
              >
                <Download className="h-4 w-4" />
                Xuất Excel
              </button>
              {canCreate || canEdit ? (
                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  disabled={isImportingExcel || isLoadingStaff}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isImportingExcel ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileUp className="h-4 w-4" />
                  )}
                  {isImportingExcel ? 'Đang nhập...' : 'Tải Excel lên'}
                </button>
              ) : null}
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={event => void handleImportStaffExcel(event)}
              />
              <button
                type="button"
                onClick={() => void handleSyncViTri()}
                disabled={isSyncingViTri || isLoadingStaff || isImportingExcel}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 transition hover:border-[#ef1b2d] hover:bg-red-50 hover:text-[#ef1b2d] disabled:cursor-not-allowed disabled:opacity-60"
                title="Ghi cột vi_tri = Phòng_ban_Chức_vụ (dấu cách → _)"
              >
                {isSyncingViTri ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {isSyncingViTri ? 'Đang cập nhật...' : 'Cập nhật vị trí'}
              </button>
              {canCreate ? (
                <button
                  type="button"
                  onClick={() => openAddStaffForm()}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
                >
                  <Plus className="h-4 w-4" />
                  Thêm mới
                </button>
              ) : null}
            </div>
          </div>

          {syncViTriMessage && (
            <p
              className={`mt-3 rounded-xl border px-3 py-2 text-xs font-bold ${
                /không thể|lỗi|thiếu/i.test(syncViTriMessage)
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {syncViTriMessage}
            </p>
          )}

          <div className="mt-5 grid grid-cols-3 gap-2 text-xs">
            {[
              ['Phòng ban', totalDepartments],
              ['Nhân sự', totalMembers],
              ['Đang làm', activeMembers]
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                <span className="block font-bold text-zinc-500">{label}</span>
                <span className="mt-1 block text-xl font-black text-zinc-950">{value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border-2 border-zinc-900/10 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {branches.map(branch => (
            <button
              key={branch.id}
              type="button"
              onClick={() => setSelectedBranchId(branch.id)}
              className={`h-11 shrink-0 rounded-xl border px-4 text-sm font-black transition ${
                selectedBranchId === branch.id
                  ? 'border-[#ef1b2d] bg-[#ef1b2d] text-white shadow-sm'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-950'
              }`}
            >
              {branch.shortName}
            </button>
          ))}
          {isLoadingStaff && (
            <div className="flex h-11 shrink-0 items-center rounded-xl border border-zinc-200 bg-zinc-50 px-4 text-sm font-bold text-zinc-500">
              Đang tải Supabase...
            </div>
          )}
        </div>
      </section>

      <TableToolbar
        isLoading={isLoadingStaff}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        loadError={staffError}
      >
        <TableSearchInput
          value={searchText}
          onChange={setSearchText}
          placeholder="Tìm tên, mã NV, CCCD, sổ BH, chức vụ..."
          disabled={isLoadingStaff || branches.length === 0}
        />

        <FilterCombobox
          label="Phòng ban"
          options={branchDepartmentOptions}
          value={departmentFilter || 'all'}
          onChange={value => setDepartmentFilter(value === 'all' ? '' : value)}
          searchPlaceholder="Tìm phòng ban..."
          compact
        />
      </TableToolbar>

      {canDelete ? (
        <section className="grid gap-3 rounded-2xl border-2 border-zinc-900/10 bg-white p-4 shadow-sm lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div className="min-w-0">
            <p className="text-sm font-black text-zinc-950">Xóa mềm theo lựa chọn</p>
            <p className="mt-0.5 text-xs font-semibold text-zinc-500">
              Đã tick {selectedCount} dòng{selectedDeletedCount > 0 ? ` (${selectedDeletedCount} đã xóa)` : ''}.
              Xóa mềm giữ lại dữ liệu — bật "Hiện đã xóa" để xem và khôi phục.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <button
              type="button"
              onClick={toggleShowDeleted}
              disabled={isLoadingStaff || isBulkDeleting || isBulkRestoring}
              className={`flex h-11 items-center gap-1.5 rounded-xl border px-4 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-50 ${
                showDeleted
                  ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                  : 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'
              }`}
              title="Hiện các nhân sự đã xóa mềm để khôi phục"
            >
              <Eye className="h-4 w-4" />
              {showDeleted ? `Đang hiện đã xóa (${deletedCount})` : `Hiện đã xóa${deletedCount > 0 ? ` (${deletedCount})` : ''}`}
            </button>
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              disabled={isLoadingStaff || visibleStaffCodes.length === 0 || isBulkDeleting || isBulkRestoring}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-black text-zinc-700 transition hover:border-zinc-950 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {allVisibleSelected ? 'Bỏ chọn đang xem' : 'Chọn đang xem'}
            </button>
            <button
              type="button"
              onClick={selectAllStaff}
              disabled={isLoadingStaff || allStaffCodes.length === 0 || isBulkDeleting || isBulkRestoring}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 text-xs font-black text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Chọn hết ({allStaffCodes.length})
            </button>
            <button
              type="button"
              onClick={clearStaffSelection}
              disabled={selectedCount === 0 || isBulkDeleting || isBulkRestoring}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-black text-zinc-700 transition hover:border-zinc-950 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Bỏ chọn
            </button>
            <button
              type="button"
              onClick={() => void handleBulkRestoreSelected()}
              disabled={selectedDeletedCount === 0 || isBulkRestoring || isBulkDeleting}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-black text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              title="Khôi phục các dòng đã xóa mềm trong lựa chọn"
            >
              {isBulkRestoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
              {isBulkRestoring ? 'Đang khôi phục...' : `Khôi phục${selectedDeletedCount > 0 ? ` (${selectedDeletedCount})` : ''}`}
            </button>
            <button
              type="button"
              onClick={() => void handleBulkDeleteSelected()}
              disabled={selectedCount === 0 || isBulkDeleting || isBulkRestoring}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-black text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBulkDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {isBulkDeleting ? 'Đang xóa...' : `Xóa đã chọn${selectedCount > 0 ? ` (${selectedCount})` : ''}`}
            </button>
          </div>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-2xl border-2 border-zinc-900/10 bg-white shadow-sm">
        {!isLoadingStaff && !staffError && branches.length === 0 && (
          <div className="px-4 py-8 text-center text-sm font-bold text-zinc-500">
            Supabase chưa có dữ liệu nhân sự để hiển thị.
          </div>
        )}

        {filteredDepartments.length > 0 && (
          <>
            <TableShell minWidthClassName="min-w-[1200px]">
              <TableHead>
                {canDelete ? (
                  <TableHeadCell align="center" className="w-12">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      disabled={visibleStaffCodes.length === 0 || isBulkDeleting || isBulkRestoring}
                      className="h-4 w-4 accent-[#ef1b2d]"
                      aria-label="Chọn tất cả nhân sự đang xem"
                    />
                  </TableHeadCell>
                ) : null}
                <TableHeadCell>Họ tên</TableHeadCell>
                <TableHeadCell>Mã NV</TableHeadCell>
                <TableHeadCell>Phòng ban</TableHeadCell>
                <TableHeadCell>Chức vụ</TableHeadCell>
                <TableHeadCell>Thời gian vào cty</TableHeadCell>
                <TableHeadCell>Số CCCD</TableHeadCell>
                <TableHeadCell>Số sổ BH</TableHeadCell>
                <TableHeadCell>Chế độ lương</TableHeadCell>
                <TableHeadCell>Khu vực</TableHeadCell>
                <TableHeadCell>Trạng thái</TableHeadCell>
                <TableHeadCell align="center" className="sticky right-0 z-20 w-[76px] bg-zinc-950 shadow-[-8px_0_12px_-8px_rgba(0,0,0,0.7)]">Thao tác</TableHeadCell>
              </TableHead>
              <TableBody>
                {tableRows.map(({ key, departmentName, member }) => {
                  const code = String(member.code || '').trim();
                  const canTick = Boolean(code);
                  const isDeleted = Boolean(member.isDeleted);
                  return (
                  <React.Fragment key={key}>
                    <TableRow className={`group ${isDeleted ? 'bg-zinc-100/70 opacity-70' : ''}`}>
                      {canDelete ? (
                        <td className="px-3 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={canTick && selectedStaffCodes.has(code)}
                            onChange={() => toggleStaffCode(code)}
                            disabled={!canTick || isBulkDeleting || isBulkRestoring}
                            className="h-4 w-4 accent-[#ef1b2d] disabled:opacity-40"
                            aria-label={canTick ? `Chọn ${member.name}` : `${member.name} chưa có mã`}
                            title={canTick ? undefined : 'Chưa có mã nhân sự — không thể xóa hàng loạt'}
                          />
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-4 py-3 font-black text-zinc-950">
                        {member.name}
                        {isDeleted ? (
                          <span className="ml-2 rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                            Đã xóa
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-zinc-700">
                        {member.code ? member.code.replace(/^NV(\d+)$/i, (_match, digits: string) => `NV${digits.padStart(4, '0')}`) : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-zinc-700">{departmentName}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-700">{member.role || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-zinc-700">
                        {formatHrDateVN(member.joinDate) || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-zinc-700">
                        {member.idCardNumber || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-zinc-700">
                        {member.insuranceBookNumber || '—'}
                      </td>
                      <td className="max-w-[180px] truncate px-4 py-3 text-zinc-700" title={member.salaryRegime}>
                        {member.salaryRegime || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-zinc-700">{member.region || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge
                          label={member.status}
                          color={member.status === 'Đang làm' ? 'rose' : 'zinc'}
                        />
                      </td>
                      <td className={`sticky right-0 z-[1] whitespace-nowrap px-3 py-3 text-center shadow-[-8px_0_12px_-8px_rgba(0,0,0,0.22)] ${isDeleted ? 'bg-zinc-100' : 'bg-white group-hover:bg-red-50/40'}`}>
                        <RowActionsMenu label={`Thao tác ${member.name}`}>
                          <button
                            type="button"
                            onClick={() => setViewMember({ member, departmentName })}
                            title="Xem"
                            className="text-sky-700"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canEdit && !isDeleted ? (
                            <button
                              type="button"
                              onClick={() =>
                                setEditTarget({
                                  member,
                                  departmentName,
                                  branchName: selectedBranch?.name || ''
                                })
                              }
                              title="Sửa"
                              className="text-amber-700"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          ) : null}
                          {canDelete && isDeleted ? (
                            <button
                              type="button"
                              onClick={() => void handleRestoreMember(member)}
                              disabled={restoringCode === member.code || isBulkRestoring}
                              title="Khôi phục"
                              className="text-emerald-700"
                            >
                              {restoringCode === member.code ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <RotateCcw className="h-4 w-4" />
                              )}
                            </button>
                          ) : null}
                          {canDelete && !isDeleted ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMember(member)}
                              disabled={deletingCode === member.code || isBulkDeleting}
                              title="Xóa"
                              className="text-rose-700"
                            >
                              {deletingCode === member.code ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </button>
                          ) : null}
                        </RowActionsMenu>
                      </td>
                    </TableRow>
                  </React.Fragment>
                  );
                })}
                {tableRows.length === 0 && !isLoadingStaff && (
                  <TableEmptyRow colSpan={canDelete ? 12 : 11}>Không có nhân sự phù hợp bộ lọc.</TableEmptyRow>
                )}
              </TableBody>
            </TableShell>
          </>
        )}

        {isLoadingStaff && (
          <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm font-bold text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Đang tải nhân sự...
          </div>
        )}
      </section>

      <AddStaffModal
        open={showAddStaffForm || Boolean(editTarget)}
        editTarget={editTarget}
        branches={branches}
        departmentOptions={departmentOptions}
        defaultBranchId={addStaffDefaults.branchId}
        defaultDepartment={addStaffDefaults.department}
        onClose={() => {
          setShowAddStaffForm(false);
          setEditTarget(null);
        }}
        onCreated={loadStaffGroups}
      />

      {viewMember && (
        <StaffDetailModal
          member={viewMember.member}
          departmentName={viewMember.departmentName}
          branchName={selectedBranch?.name || ''}
          initialTab={viewMember.initialTab}
          machineDisplayName={machineDisplayName}
          onClose={() => setViewMember(null)}
          canEdit={canEdit}
          onEdit={tab => {
            setEditTarget({
              member: viewMember.member,
              departmentName: viewMember.departmentName,
              branchName: selectedBranch?.name || '',
              initialTab: tab
            });
            setViewMember(null);
          }}
        />
      )}

      {viewPermissionsMember && (
        <StaffViewPermissionsModal
          member={viewPermissionsMember}
          onClose={() => setViewPermissionsMember(null)}
        />
      )}
    </div>
  );
}

function StaffDetailModal({
  member,
  departmentName,
  branchName,
  initialTab = 'info',
  machineDisplayName,
  onClose,
  onEdit,
  canEdit = false
}: {
  member: HrMember;
  departmentName: string;
  branchName: string;
  initialTab?: StaffModalTab;
  machineDisplayName?: (code: string) => string;
  onClose: () => void;
  onEdit: (tab?: StaffModalTab) => void;
  canEdit?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<StaffModalTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, member.id]);

  const contacts = member.familyContacts ?? [];
  const attachments = member.attachments ?? [];
  const joinDateVN = formatHrDateVN(member.joinDate);
  const tenure = formatTenureFromJoinDate(member.joinDate);
  const joinDateDisplay = joinDateVN ? (tenure ? `${joinDateVN} (${tenure})` : joinDateVN) : '—';
  const machinesDisplay =
    (member.machineCodes ?? []).length > 0
      ? (member.machineCodes ?? []).map(code => (machineDisplayName ? machineDisplayName(code) : code)).join(', ')
      : '—';

  const rows: [string, string][] = [
    ['Họ tên', member.name],
    ['Mã nhân viên', member.code || '—'],
    ['Chi nhánh', branchName || '—'],
    ['Phòng ban', departmentName || '—'],
    ['Chức vụ', member.role || '—'],
    ['Thời gian vào công ty', joinDateDisplay],
    ['Số CCCD', member.idCardNumber || '—'],
    ['Số sổ Bảo hiểm', member.insuranceBookNumber || '—'],
    ['Hợp đồng', member.contract || '—'],
    ['Chế độ lương', member.salaryRegime || '—'],
    ['Khu vực', member.region || '—'],
    ['Máy phân công', machinesDisplay],
    ['Ca làm', member.shift || '—'],
    ['Tên đăng nhập', member.username || '—'],
    ['Mật khẩu', member.password || '—'],
    ['Trạng thái', member.status || '—']
  ];

  const permissionsCount = member.viewPermissions.reduce((sum, g) => sum + g.children.length, 0);

  const tabs: Array<{ id: StaffModalTab; label: string; count?: number; icon: React.ReactNode }> = [
    { id: 'info', label: 'Thông tin', icon: <User className="h-4 w-4" /> },
    { id: 'contacts', label: 'Người liên hệ', count: contacts.length, icon: <Users className="h-4 w-4" /> },
    { id: 'attachments', label: 'File đính kèm', count: attachments.length, icon: <Paperclip className="h-4 w-4" /> },
    { id: 'permissions', label: 'Quyền xem', count: permissionsCount, icon: <ShieldCheck className="h-4 w-4" /> }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] min-h-[76vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-base font-black uppercase tracking-wider text-zinc-950">Chi tiết nhân sự</h3>
            <p className="mt-0.5 text-sm font-semibold text-zinc-500">
              {member.name}
              {member.code ? ` · ${member.code}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl border border-zinc-200 px-4 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50"
          >
            Đóng
          </button>
        </div>

        {/* Thanh 4 tab mở rộng toàn chiều ngang */}
        <div className="grid grid-cols-2 gap-2 border-b border-zinc-200 bg-zinc-100/80 px-5 py-3 sm:grid-cols-4 sm:px-6">
          {tabs.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-black transition ${
                  isActive
                    ? 'bg-white text-[#ef1b2d] shadow-sm ring-1 ring-[#ef1b2d]/25'
                    : 'text-zinc-600 hover:bg-white/70 hover:text-zinc-950'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-black leading-none ${
                      isActive ? 'bg-red-100 text-[#ef1b2d]' : 'bg-zinc-200 text-zinc-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {activeTab === 'info' ? (
            <div className="space-y-3">
              <dl className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {rows.map(([label, value]) => (
                  <div key={label} className="flex items-start justify-between gap-3 rounded-xl border border-zinc-100 bg-zinc-50 px-4 py-2.5">
                    <dt className="shrink-0 text-xs font-black uppercase tracking-wider text-zinc-500">{label}</dt>
                    <dd className="text-right text-sm font-semibold text-zinc-800">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                <p className="text-xs font-black uppercase tracking-wider text-zinc-500">MTCV (Mô tả công việc)</p>
                {member.mtcv ? (
                  <p className="mt-1 whitespace-pre-line text-sm font-semibold leading-relaxed text-zinc-800">
                    {member.mtcv}
                  </p>
                ) : (
                  <p className="mt-1 text-sm font-semibold text-zinc-400">Chưa cập nhật MTCV.</p>
                )}
              </div>

              <div className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                <p className="text-xs font-black uppercase tracking-wider text-zinc-500">Chữ ký</p>
                {member.signatureUrl ? (
                  <div className="mt-2 flex items-center gap-3">
                    <div className="flex h-16 w-32 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-white p-1">
                      <img
                        src={cloudinaryPreviewUrl(member.signatureUrl, 320)}
                        alt={`Chữ ký ${member.name}`}
                        loading="lazy"
                        decoding="async"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <a
                      href={member.signatureUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                    >
                      Mở ảnh gốc
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                ) : (
                  <p className="mt-1 text-sm font-semibold text-zinc-500">Chưa có chữ ký.</p>
                )}
              </div>
            </div>
          ) : null}

          {activeTab === 'contacts' ? (
            <div className="space-y-2.5">
              {contacts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-4 py-10 text-center">
                  <Users className="mx-auto h-7 w-7 text-zinc-300" />
                  <p className="mt-2 text-sm font-bold text-zinc-600">Chưa có thông tin người liên hệ trong gia đình.</p>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => onEdit('contacts')}
                      className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 hover:border-[#ef1b2d] hover:text-[#ef1b2d]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Thêm người liên hệ
                    </button>
                  ) : null}
                </div>
              ) : (
                contacts.map((contact, idx) => (
                  <div
                    key={`${contact.ho_ten}-${contact.so_dien_thoai}-${idx}`}
                    className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-zinc-950">
                          {contact.ho_ten || 'Chưa ghi họ tên'}
                        </span>
                        {contact.moi_quan_he ? (
                          <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-extrabold text-sky-700">
                            {contact.moi_quan_he}
                          </span>
                        ) : null}
                      </div>
                      {contact.so_dien_thoai ? (
                        <a
                          href={`tel:${contact.so_dien_thoai.replace(/\s+/g, '')}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-extrabold text-emerald-700 hover:bg-emerald-100"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          {contact.so_dien_thoai}
                        </a>
                      ) : null}
                    </div>
                    {contact.dia_chi ? (
                      <p className="mt-2 text-xs font-semibold text-zinc-700">
                        <span className="font-black text-zinc-500">Địa chỉ: </span>
                        {contact.dia_chi}
                      </p>
                    ) : null}
                    {contact.ghi_chu ? (
                      <p className="mt-1 text-xs font-semibold text-zinc-600">
                        <span className="font-black text-zinc-500">Ghi chú: </span>
                        {contact.ghi_chu}
                      </p>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          ) : null}

          {activeTab === 'attachments' ? (
            <div className="space-y-2.5">
              {attachments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-4 py-10 text-center">
                  <Paperclip className="mx-auto h-7 w-7 text-zinc-300" />
                  <p className="mt-2 text-sm font-bold text-zinc-600">Chưa có file đính kèm (Hợp đồng, MTCV, CCCD, Sổ BHXH...).</p>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => onEdit('attachments')}
                      className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 hover:border-[#ef1b2d] hover:text-[#ef1b2d]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Đính kèm file
                    </button>
                  ) : null}
                </div>
              ) : (
                attachments.map(att => {
                  const isImg = isImageAttachment(att);
                  const sizeLabel = formatFileSize(att.kich_thuoc);
                  const dateLabel = formatHrDateVN(att.ngay_tai_len);
                  return (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {isImg ? (
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-white"
                          >
                            <img
                              src={cloudinaryPreviewUrl(att.url, 160)}
                              alt={att.ten_file}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          </a>
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500">
                            <FileText className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-zinc-700">
                              {att.loai_tai_lieu || 'Khác'}
                            </span>
                            <p className="truncate text-sm font-extrabold text-zinc-900" title={att.ten_file}>
                              {att.ten_file}
                            </p>
                          </div>
                          <p className="mt-0.5 text-[11px] font-semibold text-zinc-500">
                            {[sizeLabel, dateLabel ? `Tải lên ${dateLabel}` : ''].filter(Boolean).join(' · ') || 'Tài liệu đính kèm'}
                          </p>
                        </div>
                      </div>
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-extrabold text-sky-700 hover:bg-sky-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Mở file
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          ) : null}

          {activeTab === 'permissions' ? (
            <div className="space-y-3">
              {member.viewPermissions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-4 py-10 text-center">
                  <ShieldCheck className="mx-auto h-7 w-7 text-zinc-300" />
                  <p className="mt-2 text-sm font-bold text-zinc-600">Chưa cấu hình quyền xem menu.</p>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => onEdit('permissions')}
                      className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-extrabold text-zinc-700 hover:border-[#ef1b2d] hover:text-[#ef1b2d]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Cấu hình quyền xem
                    </button>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="space-y-2.5">
                    {member.viewPermissions.map(group => (
                      <div key={group.menu} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-black uppercase tracking-wider text-zinc-800">{group.label}</p>
                          <span className="font-mono text-[10px] text-zinc-400">{group.menu}</span>
                        </div>
                        {group.children.length > 0 ? (
                          <ul className="mt-2 space-y-1">
                            {group.children.map(child => (
                              <li key={`${group.menu}-${child.tab}`} className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-zinc-800">{child.label}</span>
                                <span className="font-mono text-[10px] text-zinc-400">{child.tab}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-xs font-semibold text-zinc-500">Không có menu con.</p>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Quyền xem (JSON)</p>
                    <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3 text-[11px] leading-5 text-emerald-300">
                      {formatStaffViewPermissionsJson(member.viewPermissions)}
                    </pre>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-zinc-200 px-4 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl border border-zinc-200 px-4 text-sm font-bold text-zinc-700 transition hover:bg-zinc-50"
          >
            Đóng
          </button>
          {canEdit ? (
            <button
              type="button"
              onClick={() => onEdit(activeTab)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white transition hover:bg-[#b30d1c]"
            >
              <Pencil className="h-4 w-4" />
              Sửa
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function StaffViewPermissionsModal({ member, onClose }: { member: HrMember; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Quyền xem menu</h3>
            <p className="mt-0.5 text-xs font-semibold text-zinc-500">{member.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
          >
            Đóng
          </button>
        </div>
        <div className="space-y-3 p-4">
          {member.viewPermissions.length === 0 ? (
            <p className="text-sm font-semibold text-zinc-500">Chưa cấu hình quyền xem.</p>
          ) : (
            member.viewPermissions.map(group => (
              <div key={group.menu} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                <p className="text-xs font-black uppercase tracking-wider text-zinc-700">{group.label}</p>
                <p className="mt-1 font-mono text-[10px] text-zinc-400">{group.menu}</p>
                {group.children.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {group.children.map(child => (
                      <li key={`${group.menu}-${child.tab}`} className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-zinc-800">{child.label}</span>
                        <span className="font-mono text-[10px] text-zinc-400">{child.tab}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs font-semibold text-zinc-500">Không có menu con.</p>
                )}
              </div>
            ))
          )}
          <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3 text-[11px] leading-5 text-emerald-300">
            {formatStaffViewPermissionsJson(member.viewPermissions)}
          </pre>
        </div>
      </div>
    </div>
  );
}

export function StaffViewPermissionsPicker({
  value,
  onChange
}: {
  value: StaffViewPermissions;
  onChange: (next: StaffViewPermissions) => void;
}) {
  return (
    <div className="col-span-2 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Quyền xem menu</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange(defaultStaffViewPermissions())}
            className="text-[10px] font-bold uppercase tracking-wider text-[#ef1b2d] hover:underline"
          >
            Chọn tất cả
          </button>
          <span className="text-zinc-300">|</span>
          <button
            type="button"
            onClick={() => onChange(clearStaffViewPermissions())}
            className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 hover:underline"
          >
            Bỏ chọn tất cả
          </button>
        </div>
      </div>
      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
        {STAFF_MENU_VIEW_TREE.map(group => (
          <div key={group.menu} className="rounded-lg border border-zinc-200 bg-white p-2.5">
            <p className="text-xs font-black text-zinc-800">{group.label}</p>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {group.children.map(child => {
                const checked = isStaffChildViewSelected(value, group.menu, child.tab);
                return (
                  <label key={`${group.menu}-${child.tab}`} className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={event =>
                        onChange(
                          toggleStaffChildView(value, group.menu, group.label, child, event.target.checked)
                        )
                      }
                      className="h-4 w-4 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                    />
                    <span>{child.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function generateNextStaffCode(existingCodes: Iterable<string>) {
  let max = 0;
  for (const raw of existingCodes) {
    const code = String(raw || '').trim().toUpperCase();
    const match = code.match(/^NV(\d+)$/);
    if (!match) continue;
    const num = Number(match[1]);
    if (Number.isFinite(num) && num > max) max = num;
  }
  const next = max + 1;
  if (next > 9999) throw new Error('Đã hết mã nhân viên NV + 4 chữ số.');
  const width = 4;
  return `NV${String(next).padStart(width, '0')}`;
}

export function collectStaffCodes(branches: HrBranch[]): string[] {
  return branches.flatMap(branch =>
    branch.departments.flatMap(department =>
      department.members.map(member => member.code).filter((code): code is string => Boolean(code))
    )
  );
}

export type StaffFormState = {
  name: string;
  code: string;
  branch: string;
  department: string;
  role: string;
  shift: string;
  status: string;
  username: string;
  password: string;
  signatureUrl: string;
  region: string;
  /** Mã máy được phân công. Rỗng = tất cả máy. */
  machineCodes: string[];
  gender: string;
  birthDate: string;
  insuranceBookNumber: string;
  idCardNumber: string;
  contract: string;
  mtcv: string;
  salaryRegime: string;
  joinDate: string;
  familyContacts: HrFamilyContact[];
  attachments: HrAttachment[];
  viewPermissions: StaffViewPermissions;
};

export function emptyStaffForm(defaults?: { branch?: string; department?: string }): StaffFormState {
  return {
    name: '',
    code: '',
    branch: defaults?.branch || 'Phú Thọ',
    department: defaults?.department || 'Sản xuất',
    role: 'Nhân sự',
    shift: STANDARD_SHIFTS[0] || 'Ca 1',
    status: 'Đang làm',
    username: '',
    password: '',
    signatureUrl: '',
    region: '',
    machineCodes: [],
    gender: '',
    birthDate: '',
    insuranceBookNumber: '',
    idCardNumber: '',
    contract: '',
    mtcv: '',
    salaryRegime: '',
    joinDate: '',
    familyContacts: [],
    attachments: [],
    viewPermissions: []
  };
}

const FAMILY_RELATION_SUGGESTIONS = ['Bố', 'Mẹ', 'Vợ', 'Chồng', 'Con', 'Anh', 'Chị', 'Em', 'Người thân khác'] as const;

export function AddStaffModal({
  open,
  onClose: onRequestClose,
  onCreated,
  branches,
  departmentOptions,
  defaultBranchId,
  defaultDepartment,
  editTarget
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void | Promise<void>;
  branches: HrBranch[];
  departmentOptions: string[];
  defaultBranchId: string;
  defaultDepartment: string;
  editTarget?: { member: HrMember; departmentName: string; branchName: string; initialTab?: StaffModalTab } | null;
}) {
  const [form, setForm] = useState<StaffFormState>(emptyStaffForm());
  const [activeTab, setActiveTab] = useState<StaffModalTab>('info');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingSignature, setIsUploadingSignature] = useState(false);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [deletingAttachmentUrl, setDeletingAttachmentUrl] = useState('');
  const attachmentsChanged = useRef(false);
  const onClose = () => {
    if (deletingAttachmentUrl) return;
    onRequestClose();
    if (attachmentsChanged.current) {
      attachmentsChanged.current = false;
      void onCreated();
    }
  };
  const handleDeleteAttachment = async (attachment: HrAttachment) => {
    if (isSaving || isUploadingAttachment || deletingAttachmentUrl) return;
    setDeletingAttachmentUrl(attachment.url);
    setFormError('');
    try {
      const response = await fetch(`/api/nhan-su/${encodeURIComponent(form.code.trim())}/attachments`, {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: attachment.url })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Không thể xóa file.');
      setForm(prev => ({ ...prev, attachments: prev.attachments.filter(item => item.url !== attachment.url) }));
      attachmentsChanged.current = true;
    } catch (error: any) {
      setFormError(error.message || 'Không thể xóa file.');
    } finally {
      setDeletingAttachmentUrl('');
    }
  };
  const [attachmentCategory, setAttachmentCategory] = useState<string>(HR_ATTACHMENT_CATEGORIES[0]);
  const [manualLinkName, setManualLinkName] = useState('');
  const [manualLinkUrl, setManualLinkUrl] = useState('');
  const [machineCatalog, setMachineCatalog] = useState<MachineRow[]>([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/danh-sach-may')
      .then(res => res.json().then(data => ({ ok: res.ok, data })).catch(() => ({ ok: false, data: {} })))
      .then(({ ok, data }) => {
        if (active && ok) setMachineCatalog(normalizeMachines(data));
      })
      .catch(() => {
        if (active) setMachineCatalog([]);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const isEditing = Boolean(editTarget);

  const branchOptions = useMemo(() => {
    const names = branches.map(branch => branch.name).filter(Boolean);
    return names.length > 0 ? names : ['Phú Thọ'];
  }, [branches]);

  useEffect(() => {
    if (!open) return;

    setManualLinkName('');
    setManualLinkUrl('');
    setAttachmentCategory(HR_ATTACHMENT_CATEGORIES[0]);

    if (editTarget) {
      const { member, departmentName, branchName, initialTab } = editTarget;
      setForm({
        name: member.name,
        code: member.code || '',
        branch: branchName || branchOptions[0] || 'Phú Thọ',
        department: departmentName || departmentOptions[0] || 'Sản xuất',
        role: member.role || 'Nhân sự',
        shift: member.shift || STANDARD_SHIFTS[0] || 'Ca 1',
        status: member.status || 'Đang làm',
        username: member.username || '',
        password: member.password || '',
        signatureUrl: member.signatureUrl || '',
        region: member.region || '',
        machineCodes: [...(member.machineCodes ?? [])],
        gender: member.gender || '',
        birthDate: member.birthDate || '',
        insuranceBookNumber: member.insuranceBookNumber || '',
        idCardNumber: member.idCardNumber || '',
        contract: member.contract || '',
        mtcv: member.mtcv || '',
        salaryRegime: member.salaryRegime || '',
        joinDate: member.joinDate || '',
        familyContacts: (member.familyContacts ?? []).map(contact => ({ ...contact })),
        attachments: (member.attachments ?? []).map(att => ({ ...att })),
        viewPermissions: member.viewPermissions || []
      });
      setActiveTab(initialTab || 'info');
      setFormError('');
      return;
    }

    const branchName = branches.find(branch => branch.id === defaultBranchId)?.name || branchOptions[0] || 'Phú Thọ';
    const nextCode = generateNextStaffCode(collectStaffCodes(branches));
    setForm({
      ...emptyStaffForm({ branch: branchName, department: defaultDepartment || departmentOptions[0] || 'Sản xuất' }),
      code: nextCode
    });
    setActiveTab('info');
    setFormError('');
  }, [open, editTarget, defaultBranchId, defaultDepartment, branches, branchOptions, departmentOptions]);

  if (!open) return null;

  const handleSignatureFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Chữ ký phải là file ảnh JPG, PNG hoặc WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Ảnh chữ ký không được vượt quá 5 MB.');
      return;
    }

    setIsUploadingSignature(true);
    setFormError('');
    try {
      const dataUrl = await fileToOptimizedImageDataUrl(file, { maxEdge: 1200, quality: 0.82 });
      const uploaded = await uploadHrFileToGoogleDrive(dataUrl, form.code || '', file.name);
      if (!uploaded.url) throw new Error('Google Drive không trả về URL chữ ký.');
      setForm(prev => ({ ...prev, signatureUrl: uploaded.url }));
    } catch (error: any) {
      setFormError(error.message || 'Không thể upload chữ ký lên Google Drive.');
    } finally {
      setIsUploadingSignature(false);
    }
  };

  const handleAttachmentFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const maxBytes = 25 * 1024 * 1024;
    for (const file of files) {
      if (file.size > maxBytes) {
        setFormError(`File "${file.name}" vượt quá giới hạn 25 MB.`);
        return;
      }
    }

    setIsUploadingAttachment(true);
    setFormError('');
    const todayIso = new Date().toISOString().slice(0, 10);
    const uploadedItems: HrAttachment[] = [];
    try {
      for (const file of files) {
        const isImg = file.type.startsWith('image/');
        const dataUrl = isImg
          ? await fileToOptimizedImageDataUrl(file, { maxEdge: 1600, quality: 0.84 })
          : await fileToDataUrl(file);
        const uploaded = await uploadHrFileToGoogleDrive(dataUrl, form.code || '', file.name);
        if (!uploaded.url) throw new Error(`Không nhận được URL tải lên cho "${file.name}".`);
        uploadedItems.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ten_file: file.name,
          loai_tai_lieu: attachmentCategory || 'Khác',
          url: uploaded.url,
          ...('publicId' in uploaded ? { public_id: uploaded.publicId || undefined } : {}),
          ...('fileId' in uploaded ? {
            google_drive_file_id: uploaded.fileId || undefined,
            google_drive_folder_id: uploaded.folderId || undefined,
            google_drive_url: uploaded.driveUrl || undefined
          } : {}),
          mime_type: file.type || undefined,
          kich_thuoc: uploaded.bytes || file.size,
          ngay_tai_len: todayIso
        });
      }
      setForm(prev => ({
        ...prev,
        attachments: [...prev.attachments, ...uploadedItems]
      }));
    } catch (error: any) {
      setFormError(error.message || 'Không thể tải file đính kèm lên.');
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const handleAddManualAttachment = () => {
    const url = manualLinkUrl.trim();
    if (!url) {
      setFormError('Vui lòng nhập đường dẫn (URL) file đính kèm.');
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      setFormError('Đường dẫn file đính kèm phải bắt đầu bằng http:// hoặc https://.');
      return;
    }
    if (!isGoogleDriveHrFileUrl(url)) {
      setFormError('Tệp nhân sự phải được lưu trên Google Drive. Hãy tải file lên Drive hoặc dán link Google Drive.');
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const ten_file = manualLinkName.trim() || `${attachmentCategory || 'Tài liệu'} đính kèm`;
    setForm(prev => ({
      ...prev,
      attachments: [
        ...prev.attachments,
        {
          id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ten_file,
          loai_tai_lieu: attachmentCategory || 'Khác',
          url,
          ngay_tai_len: todayIso
        }
      ]
    }));
    setManualLinkName('');
    setManualLinkUrl('');
    setFormError('');
  };

  const handleAddContact = () => {
    setForm(prev => ({
      ...prev,
      familyContacts: [
        ...prev.familyContacts,
        { ho_ten: '', moi_quan_he: '', so_dien_thoai: '', dia_chi: '', ghi_chu: '' }
      ]
    }));
  };

  const handleUpdateContact = (index: number, patch: Partial<HrFamilyContact>) => {
    setForm(prev => ({
      ...prev,
      familyContacts: prev.familyContacts.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    }));
  };

  const handleRemoveContact = (index: number) => {
    setForm(prev => ({
      ...prev,
      familyContacts: prev.familyContacts.filter((_, idx) => idx !== index)
    }));
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      setActiveTab('info');
      setFormError('Vui lòng nhập tên nhân sự.');
      return;
    }
    if (!form.department.trim()) {
      setActiveTab('info');
      setFormError('Vui lòng chọn phòng ban.');
      return;
    }
    if (isPhongBanSanXuat(form.department) && !isChucVuPhanXuong(form.role)) {
      setActiveTab('info');
      setFormError('Phân xưởng sản xuất chọn chức vụ Nhân Viên, Trưởng Phòng hoặc Trộn.');
      return;
    }
    if (isEditing && !form.code.trim()) {
      setActiveTab('info');
      setFormError('Nhân sự này chưa có mã (ma_nhan_su) nên không thể cập nhật.');
      return;
    }
    if (form.joinDate.trim() && !normalizeHrIsoDate(form.joinDate)) {
      setActiveTab('info');
      setFormError('Thời gian vào công ty không hợp lệ.');
      return;
    }
    if (form.birthDate.trim() && !normalizeHrIsoDate(form.birthDate)) {
      setActiveTab('info');
      setFormError('Ngày sinh không hợp lệ.');
      return;
    }

    setIsSaving(true);
    setFormError('');

    try {
      const payload = {
        nhan_su: form.name.trim(),
        ma_nhan_su: form.code.trim(),
        chi_nhanh: form.branch.trim(),
        phong_ban: form.department.trim(),
        cong_viec: form.role.trim(),
        vi_tri: `${form.department.trim()}_${form.role.trim()}`.replace(/\s+/g, '_').replace(/_+/g, '_'),
        ca_lam: form.shift.trim(),
        trang_thai: form.status.trim(),
        ten_dang_nhap: form.username.trim(),
        mat_khau: form.password.trim(),
        link_chu_ky: form.signatureUrl.trim(),
        khu_vuc: form.region.trim(),
        may_phan_cong: normalizeHrMachineCodes(form.machineCodes),
        gioi_tinh: form.gender.trim(),
        ngay_sinh: normalizeHrIsoDate(form.birthDate) || null,
        so_so_bao_hiem: form.insuranceBookNumber.trim(),
        so_cccd: form.idCardNumber.trim(),
        hop_dong: form.contract.trim(),
        mtcv: form.mtcv.trim(),
        che_do_luong: form.salaryRegime.trim(),
        ngay_vao_cong_ty: normalizeHrIsoDate(form.joinDate) || null,
        nguoi_lien_he: normalizeHrFamilyContacts(form.familyContacts),
        file_dinh_kem: normalizeHrAttachments(form.attachments),
        quyen_xem: form.viewPermissions
      };

      const res = isEditing
        ? await fetch(`/api/nhan-su/${encodeURIComponent(form.code.trim())}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          })
        : await fetch('/api/nhan-su', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || (isEditing ? 'Không thể cập nhật nhân sự.' : 'Không thể thêm nhân sự.'));
      }

      attachmentsChanged.current = false;
      await onCreated();
      onClose();
    } catch (error: any) {
      setFormError(error.message || (isEditing ? 'Không thể cập nhật nhân sự.' : 'Không thể thêm nhân sự.'));
    } finally {
      setIsSaving(false);
    }
  };

  const permissionsCount = form.viewPermissions.reduce((sum, g) => sum + g.children.length, 0);

  const tabs: Array<{ id: StaffModalTab; label: string; count?: number; icon: React.ReactNode }> = [
    { id: 'info', label: 'Thông tin', icon: <User className="h-4 w-4" /> },
    { id: 'contacts', label: 'Người liên hệ', count: form.familyContacts.length, icon: <Users className="h-4 w-4" /> },
    { id: 'attachments', label: 'File đính kèm', count: form.attachments.length, icon: <Paperclip className="h-4 w-4" /> },
    { id: 'permissions', label: 'Quyền xem', count: permissionsCount, icon: <ShieldCheck className="h-4 w-4" /> }
  ];

  const isBusy = isSaving || isUploadingSignature || isUploadingAttachment || Boolean(deletingAttachmentUrl);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] min-h-[76vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-base font-black uppercase tracking-wider text-zinc-950">
              {isEditing ? 'Sửa nhân sự' : 'Thêm nhân sự mới'}
            </h3>
            {form.name || form.code ? (
              <p className="mt-0.5 text-sm font-semibold text-zinc-500">
                {[form.name, form.code].filter(Boolean).join(' · ')}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="h-10 rounded-xl border border-zinc-200 px-4 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-60"
          >
            Đóng
          </button>
        </div>

        {/* Thanh 4 tab mở rộng toàn chiều ngang */}
        <div className="grid grid-cols-2 gap-2 border-b border-zinc-200 bg-zinc-100/80 px-5 py-3 sm:grid-cols-4 sm:px-6">
          {tabs.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-black transition ${
                  isActive
                    ? 'bg-white text-[#ef1b2d] shadow-sm ring-1 ring-[#ef1b2d]/25'
                    : 'text-zinc-600 hover:bg-white/70 hover:text-zinc-950'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-black leading-none ${
                      isActive ? 'bg-red-100 text-[#ef1b2d]' : 'bg-zinc-200 text-zinc-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {formError && (
          <div className="mx-5 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-rose-700 sm:mx-6">
            {formError}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {activeTab === 'info' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1.5 sm:col-span-2 lg:col-span-2">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Họ và tên *</span>
                <input
                  value={form.name}
                  onChange={event => setForm(prev => ({ ...prev, name: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  placeholder="Nhập tên nhân sự"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Mã nhân viên</span>
                <input
                  value={form.code}
                  onChange={event => setForm(prev => ({ ...prev, code: event.target.value }))}
                  readOnly={isEditing}
                  className={`h-10 w-full rounded-lg border border-zinc-200 px-3 font-mono text-sm font-semibold text-zinc-800 outline-none ${
                    isEditing ? 'bg-zinc-50' : 'bg-white focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100'
                  }`}
                  placeholder="Tự sinh (VD: NV0001)"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Chi nhánh</span>
                <select
                  value={form.branch}
                  onChange={event => setForm(prev => ({ ...prev, branch: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                >
                  {branchOptions.map(branch => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Phòng ban *</span>
                <select
                  value={form.department}
                  onChange={event => {
                    const department = event.target.value;
                    setForm(prev => ({
                      ...prev,
                      department,
                      role:
                        isPhongBanSanXuat(department) && !isChucVuPhanXuong(prev.role) ? '' : prev.role
                    }));
                  }}
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                >
                  {departmentOptions.map(department => (
                    <option key={department} value={department}>
                      {department}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Chức vụ</span>
                {isPhongBanSanXuat(form.department) ? (
                  <select
                    value={isChucVuPhanXuong(form.role) ? form.role : ''}
                    onChange={event => setForm(prev => ({ ...prev, role: event.target.value }))}
                    className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  >
                    <option value="">Chọn chức vụ</option>
                    {CHUC_VU_PHAN_XUONG_SAN_XUAT.map(role => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={form.role}
                    onChange={event => setForm(prev => ({ ...prev, role: event.target.value }))}
                    className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  />
                )}
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Giới tính</span>
                <select
                  value={form.gender}
                  onChange={event => setForm(prev => ({ ...prev, gender: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                >
                  <option value="">Chọn giới tính</option>
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                  <option value="Khác">Khác</option>
                </select>
              </label>
              <div className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Ngày sinh</span>
                <div className="flex items-center gap-1.5">
                  <div className="min-w-0 flex-1">
                    <VnCalendarPicker
                      value={form.birthDate}
                      onChange={birthDate => setForm(prev => ({ ...prev, birthDate }))}
                      portal
                    />
                  </div>
                  {form.birthDate ? (
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, birthDate: '' }))}
                      className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
                      aria-label="Xóa ngày sinh"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Hồ sơ nhân sự chi tiết */}
              <div className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Thời gian vào công ty</span>
                <div className="flex items-center gap-1.5">
                  <div className="min-w-0 flex-1">
                    <VnCalendarPicker
                      value={form.joinDate}
                      onChange={joinDate => setForm(prev => ({ ...prev, joinDate }))}
                      portal
                    />
                  </div>
                  {form.joinDate ? (
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, joinDate: '' }))}
                      className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
                      aria-label="Xóa ngày vào công ty"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Số CCCD</span>
                <input
                  value={form.idCardNumber}
                  onChange={event => setForm(prev => ({ ...prev, idCardNumber: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 font-mono text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  placeholder="Nhập số CCCD / CMND"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Số sổ Bảo hiểm</span>
                <input
                  value={form.insuranceBookNumber}
                  onChange={event => setForm(prev => ({ ...prev, insuranceBookNumber: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 font-mono text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  placeholder="Nhập số sổ BHXH"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Hợp đồng</span>
                <input
                  value={form.contract}
                  onChange={event => setForm(prev => ({ ...prev, contract: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  placeholder="VD: HĐ không xác định thời hạn"
                />
              </label>
              <label className="space-y-1.5 sm:col-span-2 lg:col-span-2">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Chế độ lương</span>
                <input
                  value={form.salaryRegime}
                  onChange={event => setForm(prev => ({ ...prev, salaryRegime: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  placeholder="VD: Lương cơ bản + phụ cấp ăn ca, chuyên cần..."
                />
              </label>
              <label className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">MTCV (Mô tả công việc)</span>
                <textarea
                  rows={3}
                  value={form.mtcv}
                  onChange={event => setForm(prev => ({ ...prev, mtcv: event.target.value }))}
                  className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  placeholder="Nhập mô tả công việc chính hoặc đính kèm file MTCV ở tab File đính kèm..."
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Trạng thái</span>
                <select
                  value={form.status}
                  onChange={event => setForm(prev => ({ ...prev, status: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                >
                  {['Đang làm', 'Nghỉ phép', 'Nghỉ việc'].map(status => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Khu vực phụ trách kinh doanh</span>
                <select
                  value={form.region}
                  onChange={event => setForm(prev => ({ ...prev, region: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                >
                  <option value="">-- Chọn khu vực --</option>
                  {['Bắc', 'Trung', 'Nam'].map(region => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Tên đăng nhập</span>
                <input
                  value={form.username}
                  onChange={event => setForm(prev => ({ ...prev, username: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  placeholder="Tài khoản đăng nhập"
                  autoComplete="username"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Password</span>
                <input
                  type="text"
                  value={form.password}
                  onChange={event => setForm(prev => ({ ...prev, password: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 font-mono text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  placeholder="Mật khẩu"
                  autoComplete="new-password"
                />
              </label>

              <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Máy phân công</span>
                <SearchableMultiSelect
                  values={form.machineCodes}
                  onChange={machineCodes =>
                    setForm(prev => ({ ...prev, machineCodes: normalizeHrMachineCodes(machineCodes) }))
                  }
                  options={machineCatalog.map(machine => machine.code).filter(Boolean)}
                  placeholder="Để trống = không giới hạn"
                  getLabel={code => {
                    const found = machineCatalog.find(
                      machine => String(machine.code || '').trim().toLowerCase() === String(code || '').trim().toLowerCase()
                    );
                    return found ? machineSelectLabel(found) : String(code);
                  }}
                  getSearchText={code => {
                    const found = machineCatalog.find(
                      machine => String(machine.code || '').trim().toLowerCase() === String(code || '').trim().toLowerCase()
                    );
                    return found ? `${found.code} ${found.name}` : String(code);
                  }}
                />
                <p className="text-[11px] font-semibold text-zinc-500">
                  Để trống = không giới hạn máy.
                </p>
              </div>

              <div className="space-y-2 sm:col-span-2 lg:col-span-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-500">Link chữ ký</span>
                  <span className="text-[10px] font-semibold text-zinc-400">Lưu tệp trên Google Drive</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <input
                    type="url"
                    value={form.signatureUrl}
                    onChange={event => {
                      const value = event.target.value;
                      if (value && /^https?:\/\//i.test(value) && !isGoogleDriveHrFileUrl(value)) {
                        setFormError('Chữ ký nhân sự phải dùng Google Drive. Hãy tải ảnh lên hoặc dán link Google Drive.');
                        return;
                      }
                      setFormError('');
                      setForm(prev => ({ ...prev, signatureUrl: value }));
                    }}
                    className="h-10 min-w-0 w-full rounded-lg border border-zinc-200 px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                    placeholder="Link Google Drive (hoặc tải ảnh lên)"
                  />
                  <label className={`inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-extrabold text-sky-700 transition hover:bg-sky-100 ${isUploadingSignature ? 'pointer-events-none opacity-60' : ''}`}>
                    {isUploadingSignature ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageUp className="h-4 w-4" />}
                    {isUploadingSignature ? 'Đang tải...' : 'Chọn ảnh'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={isUploadingSignature}
                      onChange={event => {
                        void handleSignatureFile(event.target.files?.[0]);
                        event.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
                {form.signatureUrl && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-2">
                    <div className="flex h-16 w-36 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-white p-1">
                      <img
                        src={cloudinaryPreviewUrl(form.signatureUrl, 360)}
                        alt="Xem trước chữ ký"
                        loading="lazy"
                        decoding="async"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, signatureUrl: '' }))}
                      className="h-9 rounded-lg border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50"
                    >
                      Xóa ảnh
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {activeTab === 'contacts' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-zinc-600">
                    Thông tin người liên hệ trong gia đình
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-500">
                    Có thể thêm nhiều người thân để liên hệ khi cần thiết.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddContact}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-extrabold text-sky-700 hover:bg-sky-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm người liên hệ
                </button>
              </div>

              <datalist id="hr-family-relations">
                {FAMILY_RELATION_SUGGESTIONS.map(rel => (
                  <option key={rel} value={rel} />
                ))}
              </datalist>

              {form.familyContacts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-4 py-10 text-center">
                  <Users className="mx-auto h-7 w-7 text-zinc-300" />
                  <p className="mt-2 text-sm font-bold text-zinc-500">Chưa có người liên hệ nào.</p>
                  <button
                    type="button"
                    onClick={handleAddContact}
                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ef1b2d] px-3.5 text-xs font-extrabold text-white hover:bg-[#b30d1c]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm người liên hệ đầu tiên
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {form.familyContacts.map((contact, idx) => (
                    <div key={idx} className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-zinc-500">
                          Người liên hệ #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveContact(idx)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Xóa
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <label className="space-y-1">
                          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Họ tên</span>
                          <input
                            value={contact.ho_ten}
                            onChange={event => handleUpdateContact(idx, { ho_ten: event.target.value })}
                            className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400"
                            placeholder="VD: Nguyễn Văn B"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Mối quan hệ</span>
                          <input
                            list="hr-family-relations"
                            value={contact.moi_quan_he}
                            onChange={event => handleUpdateContact(idx, { moi_quan_he: event.target.value })}
                            className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400"
                            placeholder="VD: Bố, Mẹ, Vợ, Chồng..."
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Số điện thoại</span>
                          <input
                            value={contact.so_dien_thoai}
                            onChange={event => handleUpdateContact(idx, { so_dien_thoai: event.target.value })}
                            className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400"
                            placeholder="VD: 0912345678"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Địa chỉ</span>
                          <input
                            value={contact.dia_chi || ''}
                            onChange={event => handleUpdateContact(idx, { dia_chi: event.target.value })}
                            className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400"
                            placeholder="Địa chỉ liên hệ (tùy chọn)"
                          />
                        </label>
                        <label className="space-y-1 sm:col-span-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Ghi chú</span>
                          <input
                            value={contact.ghi_chu || ''}
                            onChange={event => handleUpdateContact(idx, { ghi_chu: event.target.value })}
                            className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400"
                            placeholder="Ghi chú thêm (tùy chọn)"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {activeTab === 'attachments' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 space-y-2.5">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-[160px] flex-1 space-y-1">
                    <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Loại tài liệu</span>
                    <select
                      value={attachmentCategory}
                      onChange={event => setAttachmentCategory(event.target.value)}
                      className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-800 outline-none focus:border-emerald-400"
                    >
                      {HR_ATTACHMENT_CATEGORIES.map(cat => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label
                    className={`inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] ${
                      isUploadingAttachment ? 'pointer-events-none opacity-60' : ''
                    }`}
                  >
                    {isUploadingAttachment ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
                    {isUploadingAttachment ? 'Đang tải file...' : 'Tải file lên'}
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                      className="hidden"
                      disabled={isUploadingAttachment}
                      onChange={event => {
                        void handleAttachmentFiles(event.target.files);
                        event.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
                <p className="text-[11px] font-semibold text-zinc-500">
                  Hỗ trợ ảnh (JPG, PNG, WEBP) và tài liệu (PDF, Word, Excel), tối đa 25 MB/file.
                </p>

                <div className="border-t border-zinc-200/80 pt-2.5">
                  <p className="mb-1.5 text-[11px] font-black uppercase tracking-wider text-zinc-500">
                    Hoặc đính kèm bằng đường dẫn (URL)
                  </p>
                  <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
                    <input
                      value={manualLinkName}
                      onChange={event => setManualLinkName(event.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 outline-none focus:border-emerald-400"
                      placeholder="Tên tài liệu (VD: HĐLĐ 2026)"
                    />
                    <input
                      type="url"
                      value={manualLinkUrl}
                      onChange={event => setManualLinkUrl(event.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 outline-none focus:border-emerald-400"
                      placeholder="https://..."
                    />
                    <button
                      type="button"
                      onClick={handleAddManualAttachment}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-extrabold text-sky-700 hover:bg-sky-100"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      Thêm link
                    </button>
                  </div>
                </div>
              </div>

              {form.attachments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-4 py-8 text-center">
                  <Paperclip className="mx-auto h-7 w-7 text-zinc-300" />
                  <p className="mt-2 text-sm font-bold text-zinc-500">
                    Chưa có file đính kèm (Hợp đồng, MTCV, CCCD, Sổ BHXH...).
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {form.attachments.map((att, idx) => {
                    const isImg = isImageAttachment(att);
                    const sizeLabel = formatFileSize(att.kich_thuoc);
                    const dateLabel = formatHrDateVN(att.ngay_tai_len);
                    return (
                      <div
                        key={att.id}
                        className="flex flex-col gap-2.5 rounded-xl border border-zinc-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {isImg ? (
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50"
                            >
                              <img
                                src={cloudinaryPreviewUrl(att.url, 140)}
                                alt={att.ten_file}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover"
                              />
                            </a>
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500">
                              <FileText className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                value={att.loai_tai_lieu}
                                onChange={event =>
                                  setForm(prev => ({
                                    ...prev,
                                    attachments: prev.attachments.map((item, i) =>
                                      i === idx ? { ...item, loai_tai_lieu: event.target.value } : item
                                    )
                                  }))
                                }
                                className="h-7 rounded border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-bold text-zinc-700 outline-none"
                              >
                                {HR_ATTACHMENT_CATEGORIES.map(cat => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                              <input
                                value={att.ten_file}
                                onChange={event =>
                                  setForm(prev => ({
                                    ...prev,
                                    attachments: prev.attachments.map((item, i) =>
                                      i === idx ? { ...item, ten_file: event.target.value } : item
                                    )
                                  }))
                                }
                                className="h-7 min-w-[140px] flex-1 rounded border border-zinc-200 px-2 text-xs font-bold text-zinc-800 outline-none focus:border-emerald-400"
                              />
                            </div>
                            <p className="truncate text-[11px] font-semibold text-zinc-400">
                              {[sizeLabel, dateLabel ? `Tải lên ${dateLabel}` : '', att.url].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-[11px] font-extrabold text-sky-700 hover:bg-sky-100"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Mở
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAttachment(att)}
                            disabled={isBusy}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100"
                          >
                            {deletingAttachmentUrl === att.url ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                            Xóa
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {activeTab === 'permissions' ? (
            <div className="space-y-3">
              <StaffViewPermissionsPicker
                value={form.viewPermissions}
                onChange={viewPermissions => setForm(prev => ({ ...prev, viewPermissions }))}
              />
              <div className="space-y-1">
                <p className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Quyền xem (JSON)</p>
                <pre className="max-h-44 overflow-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3 text-[11px] leading-5 text-emerald-300">
                  {formatStaffViewPermissionsJson(form.viewPermissions)}
                </pre>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-zinc-200 px-4 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="h-10 rounded-xl border border-zinc-200 px-4 text-sm font-bold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={isBusy}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-sm font-extrabold text-white transition hover:bg-[#b30d1c] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? 'Đang lưu...' : isEditing ? 'Cập nhật' : 'Lưu nhân sự'}
          </button>
        </div>
      </div>
    </div>
  );
}

