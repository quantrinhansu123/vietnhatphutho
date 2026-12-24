import {
  CUT_ORDER_COMPANY_ADDRESS,
  CUT_ORDER_COMPANY_HOTLINE,
  CUT_ORDER_COMPANY_NAME,
  formatPhuThoDateLower
} from '../../components/cutOrderPrint';
import {
  NGHIEM_THU_DEPARTMENTS,
  NGHIEM_THU_NOTICE_INFO,
  sortChecklistItems,
  summarizeChecklist,
  todayIsoVN
} from './checklistData';
import type { NghiemThuChecklistItem } from './types';

export type ChecklistPrintMode = 'bien-ban' | 'thong-bao';

export interface ChecklistPrintSubGroup {
  key: string;
  label: string;
  items: NghiemThuChecklistItem[];
}

export function groupDepartmentPrintRows(rows: NghiemThuChecklistItem[]): ChecklistPrintSubGroup[] {
  const unheaded: NghiemThuChecklistItem[] = [];
  const subMap = new Map<string, ChecklistPrintSubGroup>();

  for (const item of rows) {
    const rawSub = String(item.phan_phu || '').trim();
    if (!rawSub) {
      unheaded.push(item);
      continue;
    }
    const key = rawSub.replace(/\s+/g, ' ').toLocaleLowerCase('vi');
    const existing = subMap.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      subMap.set(key, {
        key,
        label: rawSub,
        items: [item]
      });
    }
  }

  const groups: ChecklistPrintSubGroup[] = [];
  if (unheaded.length > 0) {
    groups.push({ key: '__default__', label: '', items: unheaded });
  }
  groups.push(...subMap.values());
  return groups;
}

export function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDateDdMmYyyy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '').trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '-');
}

function buildLetterheadHtml(logoUrl: string, docNumber: string): string {
  return `
  <header class="letterhead">
    <div class="lh-left">
      <img src="${escapeHtml(logoUrl)}" class="logo" alt="${escapeHtml(CUT_ORDER_COMPANY_NAME)}" />
      <div class="company-info">
        <div class="company-name">${escapeHtml(CUT_ORDER_COMPANY_NAME)}</div>
        <div class="company-sub">${escapeHtml(CUT_ORDER_COMPANY_ADDRESS)}</div>
        <div class="company-hotline">${escapeHtml(CUT_ORDER_COMPANY_HOTLINE)}</div>
      </div>
    </div>
    <div class="lh-right">
      <div class="nation-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
      <div class="nation-motto">Độc lập - Tự do - Hạnh phúc</div>
      <div class="nation-rule"></div>
    </div>
  </header>
  <div class="doc-number"><em>Số: ${escapeHtml(docNumber)}</em></div>`;
}

function buildCanCuHtml(): string {
  return NGHIEM_THU_NOTICE_INFO.canCu
    .map((line, index) => {
      const punct = index === NGHIEM_THU_NOTICE_INFO.canCu.length - 1 ? ';' : ';';
      const cleaned = line.replace(/[.;]+$/, '');
      return `<p class="indent italic">Căn cứ ${index === 1 ? 'theo ' : ''}${escapeHtml(cleaned.charAt(0) === 'C' || cleaned.charAt(0) === 'c' ? cleaned.replace(/^(Chỉ đạo|Biên bản)/, m => m === 'Chỉ đạo' ? 'chỉ đạo' : m) : cleaned)}${punct}</p>`;
    })
    .join('\n');
}

function buildNoticeBodyHtml(items: NghiemThuChecklistItem[]): string {
  const summary = summarizeChecklist(items);
  const deptBullets = NGHIEM_THU_DEPARTMENTS.map(dept => {
    const prog = summary.departments.find(d => d.code === dept.code);
    const done = prog?.done || 0;
    const total = prog?.total || 0;
    const percent = prog?.percent || 0;
    const statusBadge = prog?.isComplete
      ? `<span class="badge badge-done">&#9745; Đạt 100% (${done}/${total})</span>`
      : `<span class="badge badge-pending">&#9744; ${done}/${total} (${percent}%)</span>`;
    return `<li><strong>${escapeHtml(dept.name)}:</strong> ${escapeHtml(dept.target.charAt(0).toLowerCase() + dept.target.slice(1))} ${statusBadge}</li>`;
  }).join('\n');

  return `
    <h1 class="doc-title">THÔNG BÁO</h1>
    <div class="doc-subject">${escapeHtml(NGHIEM_THU_NOTICE_INFO.tieuDe)}</div>
    <div class="can-cu">
      ${buildCanCuHtml()}
    </div>
    <p class="indent">Nay Công ty thông báo cụ thể các nội dung cần hoàn thành trong tháng 11/2026 như sau:</p>

    <div class="section-heading">1. Giao chỉ tiêu hoàn thành đến ngày ${escapeHtml(formatDateDdMmYyyy(NGHIEM_THU_NOTICE_INFO.hanHoanThanh))}:</div>
    <ul class="dash-list">
      ${deptBullets}
    </ul>

    <div class="section-heading">2. Cuối tháng đánh giá kết quả thực hiện:</div>
    <ul class="dash-list">
      <li>Tất cả các bộ phận của Nhà máy hoàn thiện 100% chỉ tiêu giao được thưởng: 1.000.000đ/bộ phận và được khen thưởng cuối năm.</li>
      <li>Thưởng Bộ phận IT: 2.000.000đ/người (tính theo số người tham gia trực tiếp tại Nhà máy Phú Thọ).</li>
    </ul>
    <p class="reward-method"><strong>Hình thức chi thưởng:</strong> thanh toán vào bảng lương tháng 11/2026.</p>
    <p class="indent">Vậy Công ty thông báo tới các bộ phận liên quan được biết và thực hiện.</p>

    <div class="summary-strip">
      <span><strong>Tiến độ hiện tại:</strong> ${summary.done}/${summary.total} hạng mục (${summary.percent}%)</span>
      <span><strong>Bộ phận đạt 100%:</strong> ${summary.completedDepartments}/${summary.totalDepartments} bộ phận</span>
    </div>

    <div class="single-sign-wrap">
      <div class="single-sign-box">
        <div class="sign-date"><em>${escapeHtml(formatPhuThoDateLower(NGHIEM_THU_NOTICE_INFO.ngayBanHanh))}</em></div>
        <div class="sign-role">CHỦ TỊCH HĐQT</div>
      </div>
    </div>`;
}

function buildMinutesBodyHtml(items: NghiemThuChecklistItem[], reportDateIso: string): string {
  const summary = summarizeChecklist(items);
  const sorted = sortChecklistItems(items);
  const groupedHtml = (done: boolean) => NGHIEM_THU_DEPARTMENTS.map(dept => {
    const progress = summary.departments.find(d => d.code === dept.code);
    const rows = sorted.filter(item => item.ma_bo_phan === dept.code && Boolean(item.da_hoan_thanh) === done);
    if (!rows.length) return '';
    const headerRow = `<tr class="dept-row">
      <td colspan="5"><strong>${dept.order}. ${escapeHtml(dept.name)}</strong> — ${escapeHtml(dept.target)} <span class="dept-stat">(${progress?.done || 0}/${progress?.total || 0} mục · ${progress?.percent || 0}%${progress?.isComplete ? ' · ĐẠT 100%' : ''})</span></td>
    </tr>`;
    if (rows.length === 0) {
      return `${headerRow}<tr><td colspan="5" class="empty-cell">Chưa có hạng mục kiểm tra.</td></tr>`;
    }
    let itemSeq = 0;
    const subGroups = groupDepartmentPrintRows(rows);
    const itemRows = subGroups
      .map(subGroup => {
        const subHeaderHtml = subGroup.label
          ? `<tr class="sub-group-row">
          <td class="c"></td>
          <td colspan="4">${escapeHtml(subGroup.label)}</td>
        </tr>`
          : '';
        const groupItemRows = subGroup.items
          .map(item => {
            itemSeq += 1;            const dateText = item.da_hoan_thanh
              ? item.ngay_hoan_thanh
                ? formatDateDdMmYyyy(item.ngay_hoan_thanh)
                : '-'
              : item.han_hoan_thanh
                ? `Hạn ${formatDateDdMmYyyy(item.han_hoan_thanh)}`
                : '-';
            return `<tr>
          <td class="c">${dept.order}.${itemSeq}</td>
          <td>
            <div class="item-title">${escapeHtml(item.tieu_de)}</div>
            ${item.mo_ta ? `<div class="item-desc">${escapeHtml(item.mo_ta)}</div>` : ''}
          </td>          <td class="c">${escapeHtml(dateText)}</td>
          <td></td>
          <td>${escapeHtml(item.ghi_chu || '')}</td>
        </tr>`;
          })
          .join('\n');
        return subHeaderHtml ? `${subHeaderHtml}\n${groupItemRows}` : groupItemRows;
      })
      .join('\n');
    return `${headerRow}\n${itemRows}`;
  }).join('\n');

  const completedNames = summary.departments.filter(d => d.isComplete).map(d => d.name);

  return `
    <h1 class="doc-title">BIÊN BẢN NGHIỆM THU</h1>
    <div class="doc-subject">V/v đánh giá hoàn thành chỉ tiêu triển khai phần mềm QLSX (Theo Thông báo số ${escapeHtml(NGHIEM_THU_NOTICE_INFO.soVanBan)})</div>
    <div class="can-cu">
      ${buildCanCuHtml()}
    </div>

    <div class="meta-box">
      <div><strong>Ngày lập biên bản:</strong> ${escapeHtml(formatDateDdMmYyyy(reportDateIso))}</div>
      <div><strong>Tổng tiến độ:</strong> ${summary.done}/${summary.total} mục (${summary.percent}%)</div>
      <div><strong>Bộ phận đạt 100%:</strong> ${summary.completedDepartments}/${summary.totalDepartments}</div>
    </div>

    <div class="section-heading">1. Kết quả nghiệm thu chi tiết đến ngày ${escapeHtml(formatDateDdMmYyyy(reportDateIso))}:</div>
${CHECKLIST_PRINT_STATUSES.map(({ done, label }) => {
      const body = groupedHtml(done);
      return body ? `<div class="section-heading">${label}</div>
    <table class="checklist-table">
      <thead>
        <tr>
          <th style="width: 38px;">STT</th>
          <th>Nội dung kiểm tra / nghiệm thu</th>
          <th style="width: 82px;">Ngày / Hạn</th>
          <th style="width: 128px; white-space: nowrap;">Người xác nhận</th>
          <th style="width: 98px;">Ghi chú</th>
        </tr>
      </thead>
      <tbody>
        ${body}
      </tbody>
    </table>` : '';
    }).join('\n')}

    <div class="section-heading">2. Đánh giá kết quả thực hiện &amp; xét thưởng cuối tháng:</div>
    <ul class="dash-list">
      <li>Tất cả các bộ phận của Nhà máy hoàn thiện 100% chỉ tiêu giao được thưởng: <strong>1.000.000đ/bộ phận</strong> và được khen thưởng cuối năm.</li>
      <li>Thưởng Bộ phận IT: <strong>2.000.000đ/người</strong> (tính theo số người tham gia trực tiếp tại Nhà máy Phú Thọ).</li>
      <li><strong>Bộ phận đã hoàn thiện 100%:</strong> ${completedNames.length > 0 ? escapeHtml(completedNames.join(', ')) : '<em>Chưa có bộ phận đạt 100%</em>'}.</li>
    </ul>
    <p class="reward-method"><strong>Hình thức chi thưởng:</strong> thanh toán vào bảng lương tháng 11/2026.</p>

    <div class="place-date"><em>${escapeHtml(formatPhuThoDateLower(reportDateIso))}</em></div>
    <div class="signs-grid">
      <div><div class="sign-role">ĐẠI DIỆN CÁC BỘ PHẬN</div><div class="sign-note">(Ký, ghi rõ họ tên)</div></div>
      <div><div class="sign-role">KIỂM SOÁT NỘI BỘ</div><div class="sign-note">(Ký, ghi rõ họ tên)</div></div>
      <div><div class="sign-role">BỘ PHẬN IT</div><div class="sign-note">(Ký, ghi rõ họ tên)</div></div>
      <div><div class="sign-role">CHỦ TỊCH HĐQT</div><div class="sign-note">(Ký, duyệt)</div></div>
    </div>`;
}

export function buildNghiemThuPrintHtml({
  mode,
  items,
  logoUrl,
  reportDateIso = todayIsoVN()
}: {
  mode: ChecklistPrintMode;
  items: NghiemThuChecklistItem[];
  logoUrl: string;
  reportDateIso?: string;
}): string {
  const docNumber = mode === 'thong-bao' ? NGHIEM_THU_NOTICE_INFO.soVanBan : '131126/BBNT-VN';
  const title =
    mode === 'thong-bao'
      ? `Thông báo ${NGHIEM_THU_NOTICE_INFO.soVanBan} - Giao chỉ tiêu triển khai QLSX`
      : `Biên bản nghiệm thu triển khai QLSX (${NGHIEM_THU_NOTICE_INFO.soVanBan})`;

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 portrait; margin: 13mm 14mm 14mm 18mm; }
  * { box-sizing: border-box; }
  body {
    font-family: "Times New Roman", Times, serif;
    color: #111827;
    font-size: 12pt;
    line-height: 1.42;
    margin: 0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .letterhead {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 8px;
    border-bottom: 1.5px solid #111827;
  }
  .lh-left {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 1.15;
    min-width: 0;
  }
  .logo {
    width: 112px;
    height: auto;
    max-height: 72px;
    object-fit: contain;
    flex-shrink: 0;
  }
  .company-info { min-width: 0; }
  .company-name {
    font-size: 9.5pt;
    font-weight: 700;
    text-transform: uppercase;
    line-height: 1.25;
  }
  .company-sub { font-size: 8.5pt; line-height: 1.25; margin-top: 2px; }
  .company-hotline { font-size: 8.5pt; font-weight: 700; margin-top: 1px; }
  .lh-right {
    flex: 0.95;
    text-align: center;
  }
  .nation-title {
    font-size: 9.5pt;
    font-weight: 700;
    text-transform: uppercase;
    line-height: 1.25;
  }
  .nation-motto {
    font-size: 10pt;
    font-weight: 700;
    margin-top: 2px;
  }
  .nation-rule {
    width: 110px;
    height: 1px;
    background: #111827;
    margin: 3px auto 0;
  }
  .doc-number {
    margin-top: 8px;
    font-size: 11pt;
  }
  .doc-title {
    text-align: center;
    font-size: 16pt;
    font-weight: 700;
    text-transform: uppercase;
    margin: 8px 0 3px;
    letter-spacing: 0.4px;
  }
  .doc-subject {
    text-align: center;
    font-size: 12.5pt;
    font-weight: 700;
    margin-bottom: 10px;
  }
  .can-cu p { margin: 3px 0; }
  p { margin: 5px 0; text-align: justify; }
  .indent { text-indent: 10mm; }
  .italic { font-style: italic; }
  .section-heading {
    margin: 9px 0 4px;
    font-weight: 700;
    text-indent: 6mm;
  }
  .dash-list {
    list-style: none;
    margin: 3px 0 6px;
    padding-left: 10mm;
  }
  .dash-list li {
    position: relative;
    padding-left: 14px;
    margin: 3.5px 0;
    text-align: justify;
  }
  .dash-list li::before {
    content: "-";
    position: absolute;
    left: 0;
    top: 0;
  }
  .reward-method {
    padding-left: 10mm;
    margin: 5px 0;
  }
  .badge {
    display: inline-block;
    font-size: 9.5pt;
    font-weight: 700;
    padding: 0 5px;
    border-radius: 4px;
    margin-left: 4px;
  }
  .badge-done { color: #065f46; background: #ecfdf5; border: 1px solid #a7f3d0; }
  .badge-pending { color: #92400e; background: #fffbeb; border: 1px solid #fde68a; }
  .summary-strip, .meta-box {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    border: 1px solid #d1d5db;
    background: #f9fafb;
    padding: 5px 10px;
    margin: 8px 0;
    font-size: 10.5pt;
  }
  table.checklist-table {
    width: 100%;
    border-collapse: collapse;
    margin: 6px 0 10px;
    font-size: 10pt;
  }
  table.checklist-table th, table.checklist-table td {
    border: 1px solid #6b7280;
    padding: 4px 6px;
    vertical-align: top;
    text-align: left;
  }
  table.checklist-table th {
    background: #f3f4f6;
    text-align: center;
    font-size: 9.5pt;
    text-transform: uppercase;
  }
  table.checklist-table td.c { text-align: center; white-space: nowrap; }
  tr.dept-row td { background: #e5e7eb; font-size: 10.5pt; }
  tr.sub-group-row td { background: #f8fafc; font-size: 9.5pt; font-weight: 700; color: #334155; text-transform: uppercase; letter-spacing: 0.2px; }
  .dept-stat { font-weight: 700; }
  .item-sub { font-size: 9pt; font-weight: 700; color: #475569; text-transform: uppercase; margin-bottom: 1px; }
  .item-title { font-weight: 700; }
  .item-desc { font-size: 9.5pt; color: #374151; margin-top: 1px; }
  .status-done { color: #047857; font-weight: 700; }
  .status-pending { color: #b45309; }
  .empty-cell { text-align: center; color: #6b7280; font-style: italic; }
  .single-sign-wrap {
    display: flex;
    justify-content: flex-end;
    margin-top: 18px;
    page-break-inside: avoid;
  }
  .single-sign-box {
    text-align: center;
    min-width: 220px;
  }
  .place-date {
    text-align: right;
    margin: 12px 0 6px;
  }
  .signs-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    text-align: center;
    margin-top: 6px;
    page-break-inside: avoid;
  }
  .sign-date { margin-bottom: 4px; }
  .sign-role { font-weight: 700; text-transform: uppercase; font-size: 11pt; }
  .sign-note { font-style: italic; font-size: 9.5pt; color: #4b5563; margin-bottom: 44px; }
</style>
</head>
<body>
  ${buildLetterheadHtml(logoUrl, docNumber)}
  ${mode === 'thong-bao' ? buildNoticeBodyHtml(items) : buildMinutesBodyHtml(items, reportDateIso)}
</body>
</html>`;
}

export const CHECKLIST_PRINT_STATUSES = [
  { done: false, label: "Chưa xong" },
  { done: true, label: "Đã xong" }
] as const;
