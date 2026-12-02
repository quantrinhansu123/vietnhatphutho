import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Eye,
  GripVertical,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X
} from 'lucide-react';
import SearchableMultiSelect from '../../components/SearchableMultiSelect';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import {
  FilterCombobox,
  MultiSelectFilter,
  RowActionsMenu,
  StatusBadge
} from '../../components/shared/table';
import { orderFieldClass } from '../_shared/orderHelpers';
import { TimePickerInput } from '../ke-hoach-san-xuat/TimePickerInput';
import { VnCalendarPicker } from '../so-che-do-may';
import {
  type AnnotMode,
  type ElementAnnotation
} from './annotations';
import { type BanGiaoLenhSxStep, GuideSpot } from './guide';
import {
  DEMO_MACHINES,
  DEMO_ORDERS,
  DEMO_SCHEDULE_BY_CODE,
  DEMO_SHIFTS,
  DEMO_STATUSES,
  type DemoEntryLine,
  type DemoOrderProductLine,
  type DemoPrintPreviewMeta,
  type DemoPrintPreviewRow,
  type DemoProductionOrderRow,
  buildOrderNotesForEntryLines,
  computeDemoPrintRow,
  createEmptyDemoLine,
  createEntryLineFromProduct,
  filterDemoProductionOrders,
  formatDemoOrderProductsSummary,
  formatIsoDateToVn,
  getEligibleDemoOrders,
  mergeDemoOrderNotes,
  scaleDemoEntryLineQty
} from './views';

const fieldCls = orderFieldClass;
const numericLineFieldCls =
  'h-11 w-full rounded-lg border border-zinc-200 bg-white px-1 text-center text-sm font-bold tabular-nums text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';
const convLineFieldCls =
  'h-11 w-full rounded-lg border border-zinc-200 bg-white px-1 text-center text-sm font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';
const labelCls = 'block text-xs font-black uppercase tracking-wider text-zinc-500';
const previewLabelCls = 'mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-500';
const previewFieldCls =
  'h-10 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-900 outline-none transition focus:border-zinc-900';
const previewNumInputCls =
  'h-9 w-16 rounded-lg border border-zinc-200 bg-white px-2 text-right text-sm font-semibold tabular-nums text-zinc-900 outline-none focus:border-zinc-900';
const previewNumErrorCls =
  'h-9 w-16 rounded-lg border border-rose-500 bg-rose-50 px-2 text-right text-sm font-semibold tabular-nums text-rose-700 outline-none';

const calendarTriggerCls =
  'h-12 !border-zinc-200 !bg-white px-2.5 !text-zinc-800 hover:!border-zinc-300 focus:outline-none focus:!border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10 whitespace-nowrap';
const timeInputCls =
  'h-12 w-full rounded-lg border border-zinc-200 bg-white pl-2.5 pr-8 text-sm leading-6 font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';
const noteTextareaCls =
  'box-border h-10 w-full resize-none overflow-y-auto rounded-lg border border-zinc-200 bg-white px-3 py-0 text-sm leading-5 font-semibold text-zinc-800 outline-none focus:border-[#ef1b2d] focus:ring-2 focus:ring-red-500/10';
const productionOrderLineGridClass =
  'grid-cols-[2.75rem_8.5rem_11rem_minmax(10rem,1fr)_5rem_4rem_4rem_4rem_4.5rem_4.5rem_4.5rem_4.5rem_2.5rem]';

const SHIFT_LABEL_MAP = new Map(DEMO_SHIFTS.map(s => [s.code, s.label]));

export interface SpotContext {
  mode: AnnotMode;
  activeStep: BanGiaoLenhSxStep | null;
  stepsInView: BanGiaoLenhSxStep[];
  activeElementTarget: string | null;
  elementByTarget: Map<string, ElementAnnotation>;
  onSelectStepTarget: (target: string) => void;
  onSelectElementTarget: (target: string) => void;
}

function CompactGuideNoteBanner({ step }: { step: BanGiaoLenhSxStep }) {
  if (!step.body && !step.tip && (!step.rules || step.rules.length === 0)) return null;
  return (
    <div className="rounded-xl border border-[#ef1b2d]/40 bg-white p-3 shadow-xs">
      <p className="mb-1 text-[11px] font-black uppercase tracking-wide text-[#ef1b2d]">{step.title}</p>
      {step.body ? (
        <p className="text-[12px] font-semibold leading-snug text-zinc-800">
          <span className="font-black text-zinc-950">Diễn giải: </span>
          {step.body}
        </p>
      ) : null}
      {step.tip ? (
        <p className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] font-semibold leading-snug text-amber-950">
          <span className="font-black">Chú ý: </span>
          {step.tip}
        </p>
      ) : null}
      {step.rules && step.rules.length > 0 ? (
        <div className="mt-1.5 rounded-lg border border-violet-300 bg-violet-50 px-2 py-1.5">
          <p className="text-[11px] font-black uppercase tracking-wide text-violet-900">Lưu ý quan trọng</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] font-semibold leading-snug text-violet-950">
            {step.rules.map(rule => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function Spot({
  target,
  ctx,
  inlineNote = true,
  className = '',
  children
}: {
  target: string;
  ctx: SpotContext;
  inlineNote?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const stepIndex = ctx.stepsInView.findIndex(item => item.target === target);
  const guideStep = stepIndex >= 0 ? ctx.stepsInView[stepIndex] : undefined;
  const isGuideActive = ctx.mode === 'guide' && ctx.activeStep?.target === target;
  const isElementActive = ctx.mode === 'element' && ctx.activeElementTarget === target;
  const elNote = ctx.elementByTarget.get(target);
  const hasSavedNote = Boolean(elNote?.note?.trim());

  return (
    <div
      data-guide-target={target}
      data-element-target={target}
      onClick={
        ctx.mode === 'guide' && guideStep
          ? () => ctx.onSelectStepTarget(target)
          : undefined
      }
      onClickCapture={
        ctx.mode === 'element'
          ? e => {
              e.preventDefault();
              e.stopPropagation();
              ctx.onSelectElementTarget(target);
            }
          : undefined
      }
      className={`min-w-0 rounded-xl transition ${
        ctx.mode === 'element'
          ? `cursor-pointer ${
              isElementActive
                ? 'ring-2 ring-violet-600 ring-offset-2'
                : 'hover:ring-2 hover:ring-violet-300 hover:ring-offset-1'
            }`
          : ctx.mode === 'guide' && guideStep && !isGuideActive
            ? 'hover:ring-1 hover:ring-[#ef1b2d]/40'
            : ''
      } ${className}`}
    >
      <GuideSpot
        active={isGuideActive || isElementActive}
        stepNo={ctx.mode === 'guide' && isGuideActive && stepIndex >= 0 ? stepIndex + 1 : undefined}
        title={guideStep?.title}
        body={isGuideActive ? guideStep?.body : undefined}
        tip={isGuideActive ? guideStep?.tip : undefined}
        rules={isGuideActive ? guideStep?.rules : undefined}
        showNote={isGuideActive && inlineNote}
      >
        <div className="relative">
          {children}
          {ctx.mode === 'element' && hasSavedNote ? (
            <span
              aria-hidden
              title="Phần tử đã có ghi chú"
              className="pointer-events-none absolute -right-1.5 -top-1.5 z-30 flex h-5 min-w-5 items-center justify-center rounded-full bg-violet-600 px-1 text-[9px] font-black text-white shadow"
            >
              G
            </span>
          ) : null}
        </div>
      </GuideSpot>
    </div>
  );
}

/** Form dùng chung cho Thêm mới (`create`) và Chỉnh sửa (`edit`), đồng bộ 1:1 với modal thật. */
export interface OrderFormState {
  id?: string;
  code: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  shifts: string[];
  machine: string;
  status: string;
  note: string;
  lines: DemoEntryLine[];
}

export function ProductionOrderFormCanvas({
  variant,
  ctx,
  form,
  onChangeForm,
  feedbackMessage,
  onOpenAutofill,
  onCancel,
  onSubmit
}: {
  variant: 'create' | 'edit';
  ctx: SpotContext;
  form: OrderFormState;
  onChangeForm: React.Dispatch<React.SetStateAction<OrderFormState>>;
  feedbackMessage: string;
  onOpenAutofill?: () => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const prefix = variant;
  const orderNotesText = useMemo(() => buildOrderNotesForEntryLines(form.lines, DEMO_ORDERS), [form.lines]);
  const [formError, setFormError] = useState('');
  const eligibleOrders = useMemo(() => getEligibleDemoOrders(DEMO_ORDERS), []);
  const orderCodeOptions = useMemo(() => eligibleOrders.map(o => o.orderCode), [eligibleOrders]);
  const shiftCodeOptions = useMemo(() => DEMO_SHIFTS.map(s => s.code), []);
  const hasForbiddenCodeChars = /[,;|/]/.test(form.code);

  const applyShifts = (nextShifts: string[]) => {
    onChangeForm(prev => {
      const matched = DEMO_SHIFTS.filter(s => nextShifts.includes(s.code));
      const startTime = matched[0]?.start ?? prev.startTime;
      const last = matched[matched.length - 1];
      const endTime = last?.end ?? prev.endTime;
      return {
        ...prev,
        shifts: nextShifts,
        startTime,
        endTime,
        machine: variant === 'create' && nextShifts.length === 0 ? '' : prev.machine
      };
    });
  };

  const updateLine = (key: string, patch: Partial<DemoEntryLine>) => {
    onChangeForm(prev => ({
      ...prev,
      lines: prev.lines.map(line => (line.key === key ? { ...line, ...patch } : line))
    }));
  };

  const handleOrderSelect = (lineKey: string, nextOrderCode: string) => {
    const foundOrder = DEMO_ORDERS.find(o => o.orderCode === nextOrderCode);
    const firstProduct = foundOrder?.products[0];
    onChangeForm(prev => ({
      ...prev,
      lines: prev.lines.map(line => {
        if (line.key !== lineKey) return line;
        if (!firstProduct) {
          return { ...createEmptyDemoLine(line.key), orderRef: nextOrderCode };
        }
        return {
          ...createEntryLineFromProduct(firstProduct, 'pick'),
          key: line.key
        };
      })
    }));
  };

  const handleProductSelect = (lineKey: string, orderCode: string, productId: string) => {
    const foundOrder = DEMO_ORDERS.find(o => o.orderCode === orderCode);
    const product = foundOrder?.products.find(p => p.productId === productId);
    if (!product) return;
    onChangeForm(prev => ({
      ...prev,
      lines: prev.lines.map(line =>
        line.key === lineKey
          ? { ...createEntryLineFromProduct(product, 'swap'), key: line.key }
          : line
      )
    }));
  };

  const moveLine = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= form.lines.length) return;
    onChangeForm(prev => {
      const next = [...prev.lines];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...prev, lines: next };
    });
  };

  const handleValidateAndSubmit = () => {
    if (!form.startDate) {
      setFormError('Vui lòng chọn Ngày bắt đầu.');
      return;
    }
    const validLines = form.lines.filter(l => l.orderRef.trim() && l.productCode.trim() && Number(l.quantity) > 0);
    if (validLines.length === 0) {
      setFormError('Vui lòng thêm ít nhất một dòng đơn hàng và mã hàng.');
      return;
    }
    if (form.shifts.length === 0) {
      setFormError(variant === 'create' ? 'Vui lòng chọn ít nhất một ca.' : 'Vui lòng chọn ca.');
      return;
    }
    if (variant === 'create' && !form.machine) {
      setFormError('Vui lòng chọn máy.');
      return;
    }
    setFormError('');
    onSubmit();
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
      {/* Header modal mô phỏng đúng AddProductionOrderModal / EditProductionOrderModal */}
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
        <div>
          <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">
            {variant === 'create' ? 'Thêm lệnh sản xuất mới' : 'Sửa lệnh sản xuất'}
          </h3>
          {variant === 'edit' && form.code ? (
            <p className="mt-0.5 text-xs font-semibold text-zinc-500">{form.code}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
        >
          Đóng
        </button>
      </div>

      {feedbackMessage ? (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
          <Check className="h-4 w-4 shrink-0" />
          {feedbackMessage}
        </div>
      ) : null}

      {formError ? (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold leading-5 text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {formError}
        </div>
      ) : null}

      <div className="space-y-3 p-4">
        {/* 1. Ghi chú chung từ đơn hàng */}
        <Spot target={`${prefix}-order-notes`} ctx={ctx}>
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-black uppercase tracking-wider text-amber-800">
                Ghi chú chung từ đơn hàng (tự động)
              </p>
              {orderNotesText ? (
                <button
                  type="button"
                  onClick={() =>
                    onChangeForm(prev => ({
                      ...prev,
                      note: mergeDemoOrderNotes(prev.note, orderNotesText)
                    }))
                  }
                  className="h-7 rounded-lg border border-amber-300 bg-white px-2.5 text-[11px] font-extrabold text-amber-800 transition hover:bg-amber-100"
                >
                  Chép vào ghi chú chung
                </button>
              ) : null}
            </div>
            {orderNotesText ? (
              <pre className="mt-1.5 whitespace-pre-wrap break-words text-xs font-semibold leading-5 text-amber-900">
                {orderNotesText}
              </pre>
            ) : (
              <p className="mt-1 text-xs font-semibold text-amber-700">
                Đơn hàng trong lệnh chưa có ghi chú chung.
              </p>
            )}
          </div>
        </Spot>

        {/* 2. Mã lệnh + Ngày bắt đầu * */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Spot target={`${prefix}-ma-lenh`} ctx={ctx}>
            <label className="block space-y-1.5">
              <span className={labelCls}>Mã lệnh</span>
              <input
                value={form.code}
                onChange={e => onChangeForm(prev => ({ ...prev, code: e.target.value }))}
                placeholder={variant === 'create' ? 'Để trống = tự sinh' : undefined}
                className={fieldCls}
              />
              {hasForbiddenCodeChars ? (
                <p className="text-[11px] font-bold text-rose-600">
                  Tránh ký tự , ; | / (hệ thống tự đổi thành dấu gạch ngang -).
                </p>
              ) : null}
            </label>
          </Spot>

          <Spot target={`${prefix}-ngay-bd`} ctx={ctx}>
            <div className="space-y-1.5">
              <span className={labelCls}>Ngày bắt đầu *</span>
              <VnCalendarPicker
                value={form.startDate}
                portal
                triggerClassName={calendarTriggerCls}
                onChange={date =>
                  onChangeForm(prev => ({
                    ...prev,
                    startDate: date,
                    endDate: date || prev.endDate
                  }))
                }
              />
            </div>
          </Spot>
        </div>

        {/* 3. Bảng Đơn hàng & mã hàng (RepeatableLinesBlock style) */}
        <Spot target={`${prefix}-lines`} ctx={ctx}>
          <div className="overflow-x-auto">
            <div className="min-w-[1120px] space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="whitespace-nowrap text-xs font-black uppercase tracking-wider text-zinc-700">
                  Đơn hàng &amp; mã hàng *
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {variant === 'create' && onOpenAutofill ? (
                    <Spot target="create-autofill-btn" ctx={ctx} inlineNote={false}>
                      <button
                        type="button"
                        onClick={onOpenAutofill}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#ef1b2d]/25 bg-red-50 px-3 text-[11px] font-extrabold text-[#ef1b2d] transition hover:bg-red-100"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Tự điền từ đơn hàng
                      </button>
                    </Spot>
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      onChangeForm(prev => ({
                        ...prev,
                        lines: [...prev.lines, createEmptyDemoLine(String(Date.now()))]
                      }))
                    }
                    className="flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-extrabold text-zinc-700 transition hover:bg-zinc-100"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span>Thêm dòng</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1 border-b border-zinc-200/80 px-[12px] pb-1.5">
                <div className={`grid items-end gap-2 ${productionOrderLineGridClass}`}>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500">STT</span>
                  <span className="block text-[11px] font-black uppercase tracking-wider text-zinc-500">Mã đơn *</span>
                  <span className="block text-[11px] font-black uppercase tracking-wider text-zinc-500">Mã hàng *</span>
                  <span className="block text-[11px] font-black uppercase tracking-wider text-zinc-500">Tên sản xuất</span>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500">ĐVT</span>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500">Bắc</span>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500">Trung</span>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500">Nam</span>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500">SL *</span>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500">KG</span>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500">M2</span>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500">M dài</span>
                  <span className="block text-center text-[11px] font-black uppercase tracking-wider text-zinc-500" />
                </div>
              </div>

              <div className="space-y-3 pt-1">
                {form.lines.map((line, index) => {
                  const orderObj = DEMO_ORDERS.find(o => o.orderCode === line.orderRef);
                  const productOptions = orderObj?.products ?? [];
                  return (
                    <div
                      key={line.key}
                      className="rounded-xl border-2 border-zinc-200/90 bg-white p-2.5 shadow-xs transition-colors hover:border-zinc-300"
                    >
                      <div className={`grid items-center gap-2 ${productionOrderLineGridClass}`}>
                        <div className="flex h-11 w-full shrink-0 items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 font-black text-zinc-600 select-none">
                          <div className="flex h-full flex-1 items-center justify-center gap-0.5">
                            <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                            <span className="text-xs font-black tabular-nums">{index + 1}</span>
                          </div>
                          {form.lines.length > 1 ? (
                            <div className="flex flex-col justify-center gap-0.5 px-0.5">
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => moveLine(index, index - 1)}
                                title="Chuyển lên"
                                className="flex h-4 w-3.5 items-center justify-center rounded text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 disabled:pointer-events-none disabled:opacity-20"
                              >
                                <ChevronUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={index === form.lines.length - 1}
                                onClick={() => moveLine(index, index + 1)}
                                title="Chuyển xuống"
                                className="flex h-4 w-3.5 items-center justify-center rounded text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 disabled:pointer-events-none disabled:opacity-20"
                              >
                                <ChevronDown className="h-3 w-3" />
                              </button>
                            </div>
                          ) : null}
                        </div>

                        <div className="w-full min-w-0">
                          <SearchableSelect
                            value={line.orderRef}
                            onChange={nextOrder => handleOrderSelect(line.key, nextOrder)}
                            options={orderCodeOptions}
                            placeholder="Gõ để tìm mã đơn"
                            inputClassName={fieldCls}
                            getLabel={item => String(item)}
                            getValue={item => String(item)}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <SearchableSelect
                            value={line.productId}
                            disabled={!line.orderRef}
                            onChange={pid => handleProductSelect(line.key, line.orderRef, pid)}
                            options={productOptions}
                            placeholder={line.orderRef ? 'Gõ để tìm mã hàng' : 'Chọn đơn trước'}
                            inputClassName={fieldCls}
                            getLabel={item => (item as DemoOrderProductLine).productCode}
                            getOptionLabel={item => {
                              const p = item as DemoOrderProductLine;
                              return `${p.productCode} - ${p.productionName} · còn ${p.remainingQty} · SL Tồn 0`;
                            }}
                            getSearchText={item => {
                              const p = item as DemoOrderProductLine;
                              return `${p.productCode} ${p.productionName}`;
                            }}
                            getValue={item => (item as DemoOrderProductLine).productId}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <input
                            readOnly
                            value={line.productionName || line.productName}
                            placeholder="Tự điền theo mã hàng"
                            className={`${fieldCls} bg-white text-[#18181b]`}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <input
                            value={line.unit}
                            onChange={e => updateLine(line.key, { unit: e.target.value })}
                            placeholder="ĐVT"
                            className={`${fieldCls} bg-white px-1.5 text-center font-bold text-zinc-900`}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={line.slBac}
                            onChange={e => updateLine(line.key, { slBac: e.target.value })}
                            placeholder="Bắc"
                            className={numericLineFieldCls}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={line.slTrung}
                            onChange={e => updateLine(line.key, { slTrung: e.target.value })}
                            placeholder="Trung"
                            className={numericLineFieldCls}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={line.slNam}
                            onChange={e => updateLine(line.key, { slNam: e.target.value })}
                            placeholder="Nam"
                            className={numericLineFieldCls}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={line.quantity}
                            onChange={e =>
                              onChangeForm(prev => ({
                                ...prev,
                                lines: prev.lines.map(item =>
                                  item.key === line.key ? scaleDemoEntryLineQty(item, e.target.value) : item
                                )
                              }))
                            }
                            placeholder="0"
                            className={numericLineFieldCls}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <input
                            value={line.tongKg}
                            onChange={e => {
                              const val = e.target.value;
                              if (val.trim() === '') {
                                onChangeForm(prev => ({
                                  ...prev,
                                  lines: prev.lines.map(item =>
                                    item.key === line.key
                                      ? scaleDemoEntryLineQty({ ...item, manualKg: false }, item.quantity)
                                      : item
                                  )
                                }));
                              } else {
                                updateLine(line.key, { manualKg: true, tongKg: val });
                              }
                            }}
                            placeholder="KG"
                            className={convLineFieldCls}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <input
                            value={line.m2}
                            onChange={e => {
                              const val = e.target.value;
                              if (val.trim() === '') {
                                onChangeForm(prev => ({
                                  ...prev,
                                  lines: prev.lines.map(item =>
                                    item.key === line.key
                                      ? scaleDemoEntryLineQty({ ...item, manualM2: false }, item.quantity)
                                      : item
                                  )
                                }));
                              } else {
                                updateLine(line.key, { manualM2: true, m2: val });
                              }
                            }}
                            placeholder="M2"
                            className={convLineFieldCls}
                          />
                        </div>

                        <div className="w-full min-w-0">
                          <input
                            value={line.mDai}
                            onChange={e => {
                              const val = e.target.value;
                              if (val.trim() === '') {
                                onChangeForm(prev => ({
                                  ...prev,
                                  lines: prev.lines.map(item =>
                                    item.key === line.key
                                      ? scaleDemoEntryLineQty({ ...item, manualMDai: false }, item.quantity)
                                      : item
                                  )
                                }));
                              } else {
                                updateLine(line.key, { manualMDai: true, mDai: val });
                              }
                            }}
                            placeholder="M dài"
                            className={convLineFieldCls}
                          />
                        </div>

                        <div className="flex h-11 w-full items-center justify-center">
                          <button
                            type="button"
                            disabled={form.lines.length <= 1}
                            onClick={() =>
                              onChangeForm(prev => ({
                                ...prev,
                                lines: prev.lines.filter(item => item.key !== line.key)
                              }))
                            }
                            title="Xóa dòng"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:pointer-events-none disabled:opacity-35"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          {ctx.mode === 'guide' && ctx.activeStep?.target === 'create-autofill-btn' ? (
            <div className="mt-2">
              <CompactGuideNoteBanner step={ctx.activeStep} />
            </div>
          ) : null}
        </Spot>

        {/* 4. Ca * (SearchableMultiSelect toàn hàng trên lưới 3 cột) */}
        <Spot target={`${prefix}-ca`} ctx={ctx}>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={labelCls}>
                Ca *{' '}
                <span className="text-zinc-400">
                  ({variant === 'create' ? 'chọn nhiều ca cho cùng ngày' : 'chọn nhiều ca'})
                </span>
              </span>
              {variant === 'create' && form.shifts.length > 1 ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  Sẽ tạo 1 lệnh SX áp dụng cho {form.shifts.length} ca đã chọn.
                </span>
              ) : null}
            </div>
            <SearchableMultiSelect
              values={form.shifts}
              onChange={applyShifts}
              options={shiftCodeOptions}
              getValue={code => String(code)}
              getLabel={code => SHIFT_LABEL_MAP.get(String(code)) || String(code)}
              getSearchText={code => SHIFT_LABEL_MAP.get(String(code)) || String(code)}
              allowCustomValues={false}
              hideSelectedFromList
              placeholder="Gõ để tìm ca..."
              inputClassName={fieldCls}
            />
          </div>
        </Spot>

        {/* 5. Grid 3 cột cân đối (khớp 1:1 AddProductionOrderModal & EditProductionOrderModal) */}
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-3">
          {/* Hàng 1 · Cột 1: Máy * */}
          <Spot target={`${prefix}-may`} ctx={ctx} inlineNote={false} className="md:col-span-1">
            <div className="space-y-1.5">
              <span className={labelCls}>Máy {variant === 'create' ? '*' : ''}</span>
              <SearchableSelect
                value={form.machine}
                onChange={machine => onChangeForm(prev => ({ ...prev, machine }))}
                options={DEMO_MACHINES}
                disabled={variant === 'create' && form.shifts.length === 0}
                placeholder={
                  variant === 'create' && form.shifts.length === 0 ? 'Chọn ca trước' : 'Gõ để tìm máy'
                }
                inputClassName={fieldCls}
                getLabel={item => String(item)}
                getValue={item => String(item)}
              />
            </div>
          </Spot>

          {/* Hàng 1 · Cột 2-3: Giờ bắt đầu / Ngày giờ bắt đầu + Ngày giờ kết thúc */}
          <Spot target={`${prefix}-time-status`} ctx={ctx} inlineNote={false} className="md:col-span-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <span className={labelCls}>
                  {variant === 'create' ? 'Giờ bắt đầu' : 'Ngày giờ bắt đầu'}
                </span>
                {variant === 'edit' ? (
                  <div className="grid grid-cols-[minmax(0,1fr)_98px] gap-1.5">
                    <VnCalendarPicker
                      value={form.startDate}
                      portal
                      triggerClassName={calendarTriggerCls}
                      onChange={startDate => onChangeForm(prev => ({ ...prev, startDate }))}
                    />
                    <TimePickerInput
                      value={form.startTime}
                      onChange={startTime => onChangeForm(prev => ({ ...prev, startTime }))}
                      ariaLabel="Giờ bắt đầu"
                      className={timeInputCls}
                    />
                  </div>
                ) : (
                  <TimePickerInput
                    value={form.startTime}
                    onChange={startTime => onChangeForm(prev => ({ ...prev, startTime }))}
                    ariaLabel="Giờ bắt đầu"
                    className={timeInputCls}
                  />
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                <span className={labelCls}>Ngày giờ kết thúc</span>
                <div className="grid grid-cols-[minmax(0,1fr)_98px] gap-1.5">
                  <VnCalendarPicker
                    value={form.endDate}
                    portal
                    alignRight
                    triggerClassName={calendarTriggerCls}
                    onChange={endDate => onChangeForm(prev => ({ ...prev, endDate }))}
                  />
                  <TimePickerInput
                    value={form.endTime}
                    onChange={endTime => onChangeForm(prev => ({ ...prev, endTime }))}
                    ariaLabel="Giờ kết thúc"
                    className={timeInputCls}
                  />
                </div>
              </div>
            </div>
          </Spot>

          {/* Hàng 2 · Cột 1: Trạng thái */}
          <Spot target={`${prefix}-trang-thai`} ctx={ctx} inlineNote={false} className="md:col-span-1">
            <div className="space-y-1.5">
              <span className={labelCls}>Trạng thái</span>
              <SearchableSelect
                value={form.status}
                onChange={status => onChangeForm(prev => ({ ...prev, status }))}
                options={DEMO_STATUSES}
                placeholder="Gõ để tìm trạng thái"
                inputClassName={fieldCls}
                getLabel={item => String(item)}
                getValue={item => String(item)}
                allowEmpty={false}
              />
            </div>
          </Spot>

          {/* Hàng 2 · Cột 2-3: Ghi chú */}
          <Spot target={`${prefix}-ghi-chu`} ctx={ctx} inlineNote={false} className="md:col-span-2">
            <label className="block space-y-1.5">
              <span className={labelCls}>Ghi chú</span>
              <textarea
                rows={2}
                value={form.note}
                onChange={e => onChangeForm(prev => ({ ...prev, note: e.target.value }))}
                placeholder="Nhập ghi chú cho lệnh sản xuất..."
                className={noteTextareaCls}
              />
            </label>
          </Spot>

          {ctx.mode === 'guide' &&
          ctx.activeStep &&
          [`${prefix}-may`, `${prefix}-time-status`, `${prefix}-trang-thai`, `${prefix}-ghi-chu`].includes(
            ctx.activeStep.target
          ) ? (
            <div className="md:col-span-3">
              <CompactGuideNoteBanner step={ctx.activeStep} />
            </div>
          ) : null}
        </div>
      </div>

      {/* Footer Submit */}
      <Spot target={`${prefix}-submit`} ctx={ctx}>
        <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleValidateAndSubmit}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
          >
            {variant === 'create' ? <Plus className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {variant === 'create' ? 'Tạo lệnh SX' : 'Cập nhật'}
          </button>
        </div>
      </Spot>
    </div>
  );
}

/** 1. Danh sách lệnh SX + overlay xác nhận xóa, đồng bộ 1:1 với src/features/lenh-sx/index.tsx. */
export function LenhSxListView({
  ctx,
  orders,
  actionFeedback,
  hasModifiedDemoOrders,
  onResetDemoOrders,
  onOpenCreate,
  onOpenDetail,
  onOpenEdit,
  onOpenPrintPreview,
  onDeleteOrder
}: {
  ctx: SpotContext;
  orders: DemoProductionOrderRow[];
  actionFeedback: string;
  hasModifiedDemoOrders: boolean;
  onResetDemoOrders: () => void;
  onOpenCreate: () => void;
  onOpenDetail: (row: DemoProductionOrderRow) => void;
  onOpenEdit: (row: DemoProductionOrderRow) => void;
  onOpenPrintPreview: (row: DemoProductionOrderRow) => void;
  onDeleteOrder: (id: string) => void;
}) {
  const [searchText, setSearchText] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedMachines, setSelectedMachines] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [employeeView, setEmployeeView] = useState(false);
  const [pendingDeleteRow, setPendingDeleteRow] = useState<DemoProductionOrderRow | null>(null);

  const filtered = useMemo(
    () =>
      filterDemoProductionOrders(orders, {
        searchText,
        selectedStatus,
        selectedMachines,
        dateFrom,
        dateTo,
        sortOrder,
        onlyAssignedToEmployee: employeeView ? 'Nguyễn Văn Toàn' : undefined
      }),
    [orders, searchText, selectedStatus, selectedMachines, dateFrom, dateTo, sortOrder, employeeView]
  );

  const activeCount = filtered.filter(row => /đang|chờ/i.test(row.status)).length;
  const totalQty = filtered.reduce(
    (sum, row) => sum + row.lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0),
    0
  );

  const dateGroups = useMemo(() => {
    const map = new Map<string, DemoProductionOrderRow[]>();
    for (const row of filtered) {
      const dateLabel = formatIsoDateToVn(row.createdAt);
      const list = map.get(dateLabel) ?? [];
      list.push(row);
      map.set(dateLabel, list);
    }
    return [...map.entries()].map(([dateLabel, groupRows]) => ({
      dateLabel,
      rows: groupRows,
      totalQty: groupRows.reduce(
        (sum, r) => sum + r.lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0),
        0
      )
    }));
  }, [filtered]);

  const hasActiveFilters =
    Boolean(searchText.trim()) ||
    selectedStatus !== 'all' ||
    selectedMachines.length > 0 ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    sortOrder !== 'newest';

  const resetFilters = () => {
    setSearchText('');
    setSelectedStatus('all');
    setSelectedMachines([]);
    setDateFrom('');
    setDateTo('');
    setSortOrder('newest');
    setEmployeeView(false);
  };

  return (
    <div className="space-y-4">
      {/* Header + Nút Thêm mới + 3 KPI */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="border-b border-slate-200 bg-white p-3 text-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEmployeeView(v => !v)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
                  employeeView
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                }`}
                title="Mô phỏng lọc quyền chức vụ Nhân Viên"
              >
                {employeeView ? 'Đang mô phỏng: Nhân Viên' : 'Quyền: Toàn bộ'}
              </button>
              {hasModifiedDemoOrders ? (
                <button
                  type="button"
                  onClick={onResetDemoOrders}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Khôi phục mẫu
                </button>
              ) : null}
            </div>
            <Spot target="list-add-btn" ctx={ctx}>
              <button
                type="button"
                onClick={onOpenCreate}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#ef1b2d] px-3 text-xs font-extrabold text-white transition hover:bg-[#b30d1c]"
              >
                <Plus className="h-4 w-4" />
                Thêm mới
              </button>
            </Spot>
          </div>

          {actionFeedback ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
              <Check className="h-4 w-4 shrink-0" />
              {actionFeedback}
            </div>
          ) : null}

          <Spot target="list-kpi" ctx={ctx} className="mt-4">
            {employeeView ? (
              <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
                Tài khoản chức vụ Nhân Viên: chỉ hiện lệnh SX có phân công cho{' '}
                <span className="font-black">Nguyễn Văn Toàn</span>.
              </p>
            ) : null}
            <div className="grid grid-cols-3 gap-2 text-xs">
              {[
                ['Lệnh SX', filtered.length],
                ['Đang / chờ SX', activeCount],
                ['Tổng SL', totalQty]
              ].map(([lbl, val]) => (
                <div key={String(lbl)} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                  <span className="block font-bold text-zinc-500">{lbl}</span>
                  <span className="mt-1 block text-xl font-black text-zinc-950 tabular-nums">{val}</span>
                </div>
              ))}
            </div>
          </Spot>
        </div>
      </section>

      {/* Thanh bộ lọc toolbar giống /lenh-san-xuat */}
      <Spot target="list-toolbar" ctx={ctx}>
        <section className="rounded-2xl border-2 border-zinc-900/10 bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-11 min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 transition focus-within:border-[#ef1b2d] focus-within:ring-2 focus-within:ring-[#ef1b2d]/10">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                value={searchText}
                onChange={e => setSearchText(e.target.value)}
                placeholder="Tìm mã lệnh, hàng, khách, đơn hàng..."
                className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
            </label>

            <FilterCombobox
              label="Trạng thái"
              options={DEMO_STATUSES}
              value={selectedStatus}
              onChange={setSelectedStatus}
              searchPlaceholder="Tìm trạng thái..."
              compact
            />

            <MultiSelectFilter
              label="Máy"
              allLabel="Tất cả máy"
              searchPlaceholder="Tìm máy..."
              emptyLabel="Không tìm thấy máy"
              options={DEMO_MACHINES}
              values={selectedMachines}
              onChange={setSelectedMachines}
            />

            <div className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-700">
              <span className="shrink-0 text-xs font-bold uppercase text-zinc-400">Từ ngày</span>
              <VnCalendarPicker
                value={dateFrom}
                onChange={setDateFrom}
                portal
                triggerClassName="h-8 !border-0 !bg-transparent !px-1 !py-0 !text-sm !font-semibold !text-zinc-900 hover:!border-transparent"
              />
              {dateFrom ? (
                <button
                  type="button"
                  onClick={() => setDateFrom('')}
                  className="text-zinc-400 hover:text-zinc-700"
                  title="Xóa Từ ngày"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            <div className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 text-sm font-semibold text-zinc-700">
              <span className="shrink-0 text-xs font-bold uppercase text-zinc-400">Đến ngày</span>
              <VnCalendarPicker
                value={dateTo}
                onChange={setDateTo}
                portal
                alignRight
                triggerClassName="h-8 !border-0 !bg-transparent !px-1 !py-0 !text-sm !font-semibold !text-zinc-900 hover:!border-transparent"
              />
              {dateTo ? (
                <button
                  type="button"
                  onClick={() => setDateTo('')}
                  className="text-zinc-400 hover:text-zinc-700"
                  title="Xóa Đến ngày"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            <FilterCombobox
              label="Sắp xếp"
              options={['newest', 'oldest']}
              value={sortOrder}
              onChange={value => setSortOrder(value as 'newest' | 'oldest')}
              searchPlaceholder="Tìm kiểu sắp xếp..."
              includeAll={false}
              compact
              searchable={false}
              alignDropdown="right"
              dropdownWidth="w-full"
              formatOption={value => (value === 'newest' ? 'Mới nhất' : 'Cũ nhất')}
            />

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="flex h-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs font-black text-zinc-600 transition hover:border-[#ef1b2d] hover:text-[#ef1b2d]"
              >
                Xóa lọc
              </button>
            ) : null}
          </div>
        </section>
      </Spot>

      {/* Bảng nhóm theo ngày + header đen 10 cột + RowActionsMenu (...) */}
      <Spot target="list-date-group" ctx={ctx}>
        {dateGroups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-200 bg-white p-8 text-center text-xs font-bold text-zinc-400">
            Không có lệnh SX nào phù hợp bộ lọc hiện tại.
          </div>
        ) : (
          <div className="space-y-3">
            {dateGroups.map(group => (
              <div key={group.dateLabel} className="overflow-hidden rounded-2xl border-2 border-zinc-900/10 bg-white shadow-sm">
                <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-100/90 px-3 py-2 sm:px-4">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">Ngày</span>
                    <span className="font-mono text-sm font-black text-zinc-900">{group.dateLabel}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-zinc-500 ring-1 ring-zinc-200">
                      {group.rows.length} lệnh
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-black uppercase tracking-wider text-emerald-600">Tổng SL ngày</p>
                    <p className="font-mono text-sm font-black text-emerald-800">{group.totalQty}</p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1120px] table-fixed border-collapse text-left text-sm">
                    <colgroup>
                      <col className="w-[9%]" /><col className="w-[6%]" /><col className="w-[34%]" />
                      <col className="w-[9%]" /><col className="w-[10%]" /><col className="w-[8%]" />
                      <col className="w-[8%]" /><col className="w-[8%]" /><col className="w-[8%]" />
                      <col className="w-[6%]" />
                    </colgroup>
                    <thead>
                      <tr className="bg-zinc-950 text-[11px] font-black uppercase tracking-wider text-white">
                        <th className="px-3 py-3">Mã lệnh</th>
                        <th className="px-2 py-3">Ca</th>
                        <th className="px-3 py-3">
                          <div className="grid grid-cols-[minmax(68px,0.75fr)_minmax(100px,1.3fr)_42px_48px_60px] gap-1.5">
                            <span>Mã hàng</span>
                            <span>Tên sản xuất</span>
                            <span className="text-right">KH</span>
                            <span className="text-right">Đã SX</span>
                            <span className="text-right">TT</span>
                          </div>
                        </th>
                        <th className="px-3 py-3">Trạng thái</th>
                        <th className="px-3 py-3">Khách hàng</th>
                        <th className="px-3 py-3">Đơn hàng</th>
                        <th className="px-2 py-3">Bắt đầu</th>
                        <th className="px-2 py-3">Kết thúc</th>
                        <th className="px-2 py-3">Máy</th>
                        <th className="px-2 py-3 text-center">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {group.rows.map((row, rIdx) => (
                        <tr key={row.id} className="align-top transition-colors hover:bg-zinc-50/70">
                          <td className="px-3 py-3 font-black text-zinc-950">{row.code}</td>
                          <td className="px-2 py-3 text-xs font-semibold text-zinc-700">{row.shift}</td>
                          <td className="px-3 py-3">
                            {rIdx === 0 ? (
                              <Spot target="list-progress-subtable" ctx={ctx}>
                                <ProgressSubTable row={row} />
                              </Spot>
                            ) : (
                              <ProgressSubTable row={row} />
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <StatusBadge label={row.status} color="amber" />
                          </td>
                          <td className="px-3 py-3 text-xs font-semibold text-zinc-700">{row.customer}</td>
                          <td className="px-3 py-3 text-xs font-semibold text-zinc-600">{row.orderRef}</td>
                          <td className="px-2 py-3 text-xs font-semibold text-zinc-600 whitespace-nowrap">
                            {formatIsoDateToVn(row.startDate)}
                          </td>
                          <td className="px-2 py-3 text-xs font-semibold text-zinc-600 whitespace-nowrap">
                            {formatIsoDateToVn(row.endDate)}
                          </td>
                          <td className="px-2 py-3 text-xs font-semibold text-zinc-600">{row.machine}</td>
                          <td className="px-2 py-3 text-center">
                            {rIdx === 0 ? (
                              <Spot target="list-actions" ctx={ctx}>
                                <ListRowActionsMenu
                                  row={row}
                                  onDetail={onOpenDetail}
                                  onPrint={onOpenPrintPreview}
                                  onEdit={onOpenEdit}
                                  onDelete={setPendingDeleteRow}
                                />
                              </Spot>
                            ) : (
                              <ListRowActionsMenu
                                row={row}
                                onDetail={onOpenDetail}
                                onPrint={onOpenPrintPreview}
                                onEdit={onOpenEdit}
                                onDelete={setPendingDeleteRow}
                              />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </Spot>

      {/* Khối minh họa luồng Xóa (bước 7) */}
      <Spot target="list-delete" ctx={ctx}>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs">
          <div>
            <span className="font-black text-rose-900">Quy tắc Xóa lệnh SX (`canDelete`): </span>
            <span className="font-semibold text-rose-800">
              Luôn hỏi xác nhận trước khi gọi <code className="font-mono">DELETE /api/lenh-sx/:id</code>; hoàn trả SL về đơn hàng gốc.
            </span>
          </div>
          {orders[0] ? (
            <button
              type="button"
              onClick={() => setPendingDeleteRow(orders[0])}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" /> Mở hộp thoại xác nhận xóa mẫu
            </button>
          ) : null}
        </div>
      </Spot>

      {/* Overlay xác nhận xóa mô phỏng */}
      {pendingDeleteRow ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <h4 className="text-sm font-black uppercase tracking-wider">Xác nhận xóa lệnh sản xuất</h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeleteRow(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-xs font-semibold leading-relaxed text-zinc-700">
              Bạn có chắc muốn xóa lệnh sản xuất{' '}
              <span className="font-black text-zinc-950">{pendingDeleteRow.code}</span>?
            </p>
            <div className="mt-3 space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-semibold text-amber-950">
              <p>• Kiểm tra quyền <span className="font-black">canDelete</span> của tab <code className="font-mono">production-orders</code>.</p>
              <p>• Hoàn trả số lượng đã lập lệnh về trường <span className="font-black">SL lệnh SX</span> của đơn {pendingDeleteRow.orderRef || 'liên quan'}.</p>
              <p>• Mô phỏng trên bản tập chỉ xóa khỏi danh sách tạm (không gọi API).</p>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteRow(null)}
                className="h-9 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = pendingDeleteRow.id;
                  setPendingDeleteRow(null);
                  onDeleteOrder(id);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xác nhận xóa (mô phỏng)
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ProgressSubTable({ row }: { row: DemoProductionOrderRow }) {
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
      <table className="w-full border-collapse text-left text-xs">
        <tbody className="divide-y divide-zinc-100">
          {row.progress.map((p, idx) => (
            <tr key={`${row.id}-${p.productCode}-${idx}`}>
              <td className="w-[22%] px-2 py-1.5 font-black text-zinc-950">{p.productCode}</td>
              <td className="px-2 py-1.5 font-semibold text-zinc-700">{p.productionName}</td>
              <td className="w-[12%] whitespace-nowrap px-1.5 py-1.5 text-right font-mono font-bold text-zinc-900">
                {p.plannedQty}
              </td>
              <td className="w-[12%] whitespace-nowrap px-1.5 py-1.5 text-right font-mono font-bold text-emerald-800">
                {p.actualQty}
              </td>
              <td className="w-[16%] whitespace-nowrap px-1.5 py-1.5 text-right">
                <span
                  className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ring-1 ${
                    p.status === 'done'
                      ? 'bg-emerald-100 text-emerald-800 ring-emerald-200'
                      : p.status === 'in_progress'
                        ? 'bg-amber-100 text-amber-900 ring-amber-200'
                        : 'bg-zinc-100 text-zinc-700 ring-zinc-200'
                  }`}
                >
                  {p.status === 'done' ? 'Đã SX' : p.status === 'in_progress' ? 'Đang SX' : 'Chưa SX'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ListRowActionsMenu({
  row,
  onDetail,
  onPrint,
  onEdit,
  onDelete
}: {
  row: DemoProductionOrderRow;
  onDetail: (row: DemoProductionOrderRow) => void;
  onPrint: (row: DemoProductionOrderRow) => void;
  onEdit: (row: DemoProductionOrderRow) => void;
  onDelete: (row: DemoProductionOrderRow) => void;
}) {
  return (
    <RowActionsMenu label={`Thao tác ${row.code || 'lệnh sản xuất'}`}>
      <button
        type="button"
        onClick={() => onDetail(row)}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
      >
        <Eye className="h-4 w-4 text-zinc-500" />
        <span>Xem chi tiết</span>
      </button>
      <button
        type="button"
        onClick={() => onPrint(row)}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-emerald-700 hover:bg-emerald-50"
      >
        <Printer className="h-4 w-4 text-emerald-600" />
        <span>In lệnh SX</span>
      </button>
      <button
        type="button"
        onClick={() => onEdit(row)}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-sky-700 hover:bg-sky-50"
      >
        <Pencil className="h-4 w-4 text-sky-600" />
        <span>Sửa lệnh SX</span>
      </button>
      <button
        type="button"
        onClick={() => onDelete(row)}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50"
      >
        <Trash2 className="h-4 w-4 text-rose-600" />
        <span>Xóa lệnh SX</span>
      </button>
    </RowActionsMenu>
  );
}

/** 3. Modal lồng Tự điền từ đơn hàng, khớp 1:1 modal thật trong ke-hoach-san-xuat/index.tsx. */
export function LenhSxAutofillView({
  ctx,
  hasExistingLines,
  onBackToCreate,
  onApplyProducts
}: {
  ctx: SpotContext;
  hasExistingLines: boolean;
  onBackToCreate: () => void;
  onApplyProducts: (selectedProducts: DemoOrderProductLine[], appendMode: boolean) => void;
}) {
  const [searchText, setSearchText] = useState('');
  const [selectedOrderCodes, setSelectedOrderCodes] = useState<string[]>(['DH001']);
  const [productOrderFilter, setProductOrderFilter] = useState('all');
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductKeys, setSelectedProductKeys] = useState<string[]>([
    'dh001-line1',
    'dh001-line2'
  ]);
  const [appendMode, setAppendMode] = useState(false);

  const eligibleOrders = useMemo(() => {
    const base = getEligibleDemoOrders(DEMO_ORDERS);
    const q = searchText.trim().toLowerCase();
    if (!q) return base;
    return base.filter(order => {
      const productsText = order.products
        .map(p => `${p.productCode} ${p.productionName}`)
        .join(' ');
      return `${order.orderCode} ${order.customer} ${order.orderType} ${productsText}`
        .toLowerCase()
        .includes(q);
    });
  }, [searchText]);

  const orderFilterOptions = useMemo(
    () => [
      { value: 'all', label: 'Tất cả đơn đã chọn' },
      ...selectedOrderCodes.map(code => ({ value: code, label: code }))
    ],
    [selectedOrderCodes]
  );

  const candidateProducts = useMemo(() => {
    const list: DemoOrderProductLine[] = [];
    for (const order of getEligibleDemoOrders(DEMO_ORDERS)) {
      if (!selectedOrderCodes.includes(order.orderCode)) continue;
      if (productOrderFilter !== 'all' && order.orderCode !== productOrderFilter) continue;
      for (const p of order.products) {
        const pq = productSearch.trim().toLowerCase();
        if (pq && !`${p.productCode} ${p.productionName} ${p.orderRef}`.toLowerCase().includes(pq)) {
          continue;
        }
        list.push(p);
      }
    }
    return list;
  }, [selectedOrderCodes, productOrderFilter, productSearch]);

  const allSelected =
    candidateProducts.length > 0 &&
    candidateProducts.every(item => selectedProductKeys.includes(item.key));

  const toggleOrder = (orderCode: string) => {
    const orderObj = DEMO_ORDERS.find(o => o.orderCode === orderCode);
    setSelectedOrderCodes(prev => {
      if (prev.includes(orderCode)) {
        const keysToDrop = new Set(orderObj?.products.map(p => p.key) ?? []);
        setSelectedProductKeys(keys => keys.filter(k => !keysToDrop.has(k)));
        return prev.filter(c => c !== orderCode);
      }
      const keysToAdd = orderObj?.products.map(p => p.key) ?? [];
      setSelectedProductKeys(keys => [...new Set([...keys, ...keysToAdd])]);
      return [...prev, orderCode];
    });
  };

  const toggleProductKey = (key: string) => {
    setSelectedProductKeys(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const toggleAllFiltered = () => {
    if (allSelected) {
      const drop = new Set(candidateProducts.map(p => p.key));
      setSelectedProductKeys(prev => prev.filter(k => !drop.has(k)));
    } else {
      setSelectedProductKeys(prev => [...new Set([...prev, ...candidateProducts.map(p => p.key)])]);
    }
  };

  const handleApply = () => {
    const allProducts = getEligibleDemoOrders(DEMO_ORDERS).flatMap(o => o.products);
    const chosen = allProducts.filter(p => selectedProductKeys.includes(p.key));
    onApplyProducts(chosen, appendMode);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
        <div>
          <h4 className="text-sm font-black uppercase tracking-wider text-zinc-950">Tự điền từ đơn hàng</h4>
          <p className="mt-0.5 text-xs font-semibold text-zinc-500">
            Tick đơn chưa sản xuất / còn số lượng chưa lập lệnh, sau đó tick sản phẩm cần lập lệnh SX.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToCreate}
          className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
        >
          Đóng
        </button>
      </div>

      <div className="border-b border-zinc-100 p-4">
        <Spot target="autofill-search" ctx={ctx}>
          <label className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 focus-within:border-[#ef1b2d] focus-within:ring-2 focus-within:ring-[#ef1b2d]/10">
            <Search className="h-4 w-4 text-zinc-400" />
            <input
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              placeholder="Tìm mã đơn, khách hàng, mã hàng..."
              className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
            />
          </label>
        </Spot>
      </div>

      <div className="p-4">
        <Spot target="autofill-orders" ctx={ctx}>
          <div className="space-y-2">
            {eligibleOrders.map(order => {
              const checked = selectedOrderCodes.includes(order.orderCode);
              return (
                <label
                  key={order.id}
                  className={`block cursor-pointer rounded-xl border p-3 transition ${
                    checked ? 'border-[#ef1b2d]/35 bg-red-50' : 'border-zinc-200 bg-white hover:bg-zinc-50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOrder(order.orderCode)}
                      className="mt-1 h-4 w-4 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-zinc-950">{order.orderCode}</span>
                        <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-black text-zinc-600">
                          {order.products.length} sản phẩm
                        </span>
                        <span className="text-xs font-semibold text-zinc-500">{order.customer}</span>
                      </div>
                      <p className="mt-1 text-xs font-semibold leading-5 text-zinc-600">
                        {formatDemoOrderProductsSummary(order.products)}
                      </p>
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </Spot>
      </div>

      {selectedOrderCodes.length > 0 ? (
        <div className="space-y-3 border-t border-zinc-100 bg-zinc-50/80 p-4 pb-6">
          <p className="text-xs font-black uppercase tracking-wider text-zinc-500">Chọn sản phẩm trong đơn</p>

          <Spot target="autofill-product-filters" ctx={ctx}>
            <div className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <span className={labelCls}>Lọc theo đơn hàng</span>
                  <SearchableSelect
                    value={productOrderFilter}
                    onChange={setProductOrderFilter}
                    options={orderFilterOptions}
                    placeholder="Gõ để tìm đơn hàng"
                    getValue={item => String((item as { value: string }).value)}
                    getLabel={item => String((item as { label: string }).label)}
                    allowEmpty={false}
                    inputClassName={`${fieldCls} bg-white`}
                  />
                </div>
                <label className="min-w-0 space-y-1.5">
                  <span className={labelCls}>Tìm sản phẩm</span>
                  <div className="flex h-12 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 focus-within:border-[#ef1b2d] focus-within:ring-2 focus-within:ring-[#ef1b2d]/10">
                    <Search className="h-4 w-4 shrink-0 text-zinc-400" />
                    <input
                      value={productSearch}
                      onChange={e => setProductSearch(e.target.value)}
                      placeholder="Gõ mã SP, tên hàng, mã đơn..."
                      className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>
                </label>
              </div>
              <label className="flex h-11 w-fit cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAllFiltered}
                  className="h-4 w-4 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                />
                <span className="text-xs font-extrabold text-zinc-700">Chọn tất cả (đang lọc)</span>
              </label>
            </div>
          </Spot>

          <Spot target="autofill-products" ctx={ctx}>
            <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
              {candidateProducts.map(product => {
                const checked = selectedProductKeys.includes(product.key);
                return (
                  <label
                    key={product.key}
                    className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 transition ${
                      checked ? 'bg-red-50/70' : 'hover:bg-zinc-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProductKey(product.key)}
                      className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-zinc-950">{product.productCode}</span>
                        <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-black text-zinc-600">
                          {product.orderRef}
                        </span>
                        <span className="text-[11px] font-bold text-emerald-700">
                          Còn {product.remainingQty} {product.unit} · SL Tồn 0
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-zinc-600">{product.productionName}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </Spot>
        </div>
      ) : null}

      <Spot target="autofill-apply" ctx={ctx}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.04)]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold text-zinc-500">
              Đã chọn {selectedOrderCodes.length} đơn · {selectedProductKeys.length} sản phẩm
            </span>
            {hasExistingLines ? (
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-bold text-zinc-700 hover:bg-zinc-50">
                <input
                  type="checkbox"
                  checked={appendMode}
                  onChange={e => setAppendMode(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-300 text-[#ef1b2d] focus:ring-[#ef1b2d]/20"
                />
                <span>Nối thêm vào dòng hiện có (không xóa dòng cũ)</span>
              </label>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedOrderCodes([]);
                setSelectedProductKeys([]);
              }}
              className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
            >
              Bỏ chọn
            </button>
            <button
              type="button"
              disabled={selectedProductKeys.length === 0}
              onClick={handleApply}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ef1b2d] px-4 text-xs font-extrabold text-white transition hover:bg-[#b30d1c] disabled:opacity-40"
            >
              <ClipboardCheck className="h-4 w-4" />
              Tự điền
            </button>
          </div>
        </div>
      </Spot>
    </div>
  );
}

/** 5. Modal Xem chi tiết lệnh SX, khớp 1:1 ProductionOrderViewModal. */
export function LenhSxDetailView({
  ctx,
  row,
  onClose
}: {
  ctx: SpotContext;
  row: DemoProductionOrderRow;
  onClose: () => void;
}) {
  const scheduleGroups = DEMO_SCHEDULE_BY_CODE[row.code] ?? [];
  const orderNotes = useMemo(() => buildOrderNotesForEntryLines(row.lines, DEMO_ORDERS), [row.lines]);

  const scheduleDays = useMemo(() => {
    const map = new Map<string, typeof scheduleGroups>();
    for (const group of scheduleGroups) {
      const list = map.get(group.day) ?? [];
      list.push(group);
      map.set(group.day, list);
    }
    return [...map.entries()];
  }, [scheduleGroups]);

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 py-3">
        <div>
          <h3 className="text-sm font-black uppercase tracking-wider text-zinc-950">Chi tiết lệnh SX</h3>
          <p className="mt-0.5 text-xs font-semibold text-zinc-500">{row.code || row.name}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-9 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-600 transition hover:bg-zinc-50"
        >
          Đóng
        </button>
      </div>

      <div className="space-y-4">
        <Spot target="detail-info" ctx={ctx}>
          <div className="grid grid-cols-1 gap-3 p-4 text-sm sm:grid-cols-2">
            {[
              ['Mã lệnh', row.code],
              ['Tên lệnh', row.name],
              ['Trạng thái', row.status],
              ['Khách hàng', row.customer],
              ['Đơn hàng', row.orderRef],
              ['Ca', row.shift],
              ['Bắt đầu', formatIsoDateToVn(row.startDate)],
              ['Kết thúc', formatIsoDateToVn(row.endDate)],
              ['Máy', row.machine],
              ['Ghi chú', row.note || '-']
            ].map(([lbl, val]) => (
              <div key={lbl} className="rounded-xl border border-zinc-100 bg-zinc-50 px-3 py-2.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">{lbl}</p>
                <p className="mt-1 whitespace-pre-wrap font-bold text-zinc-900">{val || '-'}</p>
              </div>
            ))}
          </div>
        </Spot>

        <div className="px-4 pb-4">
          <Spot target="detail-schedule" ctx={ctx}>
            <div>
              <div className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-semibold text-zinc-600">
                Dữ liệu nhân sự được lấy từ lịch làm việc theo ngày, ca và máy.
              </div>
              <p className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-zinc-400">
                Lịch làm việc nhân sự
              </p>
              {scheduleDays.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-4 text-center text-xs font-semibold text-zinc-500">
                  Chưa có dữ liệu lịch làm việc cho lệnh này.
                </div>
              ) : (
                <div className="space-y-3">
                  {scheduleDays.map(([day, groups]) => (
                    <div key={day} className="rounded-2xl border border-zinc-200 bg-white">
                      <div className="border-b border-zinc-100 bg-zinc-50 px-3 py-2.5">
                        <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">Ngày</p>
                        <p className="mt-0.5 text-sm font-bold text-zinc-900">{formatIsoDateToVn(day)}</p>
                      </div>
                      <div className="space-y-2 p-3">
                        {groups.map(group => (
                          <div
                            key={`${group.day}-${group.shift}`}
                            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5"
                          >
                            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                              {group.members.length} nhân sự
                            </p>
                            <div className="mt-2 text-sm font-bold text-zinc-900">
                              <span>Ngày: {formatIsoDateToVn(day)}</span>
                              <span className="mx-2 text-zinc-300">-</span>
                              <span>Ca: {group.shift}</span>
                              <span className="mx-2 text-zinc-300">-</span>
                              <span>Máy: {group.machine}</span>
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {group.members.map(m => (
                                <span
                                  key={m.id}
                                  className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700"
                                >
                                  <span className="font-black text-zinc-900">{m.role}</span>
                                  <span className="mx-1 text-zinc-400">·</span>
                                  {m.name}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Spot>
        </div>

        <div className="space-y-3 px-4 pb-4">
          {orderNotes ? (
            <Spot target="detail-order-notes" ctx={ctx}>
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                  Ghi chú chung từ đơn hàng
                </p>
                <pre className="mt-1 whitespace-pre-wrap break-words text-xs font-bold leading-5 text-amber-900">
                  {orderNotes}
                </pre>
              </div>
            </Spot>
          ) : null}

          <Spot target="detail-products" ctx={ctx}>
            <div>
              <p className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-zinc-400">
                Sản phẩm ({row.lines.length})
              </p>
              <div className="overflow-hidden rounded-xl border border-zinc-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-950 text-[10px] uppercase tracking-wider text-white">
                    <tr>
                      <th className="w-12 px-3 py-2 text-center font-black">STT</th>
                      <th className="px-3 py-2 font-black">Mã hàng</th>
                      <th className="px-3 py-2 font-black">Tên sản xuất</th>
                      <th className="px-3 py-2 text-right font-black">Số lượng</th>
                      <th className="px-3 py-2 font-black">ĐVT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 bg-white">
                    {row.lines.map((line, idx) => (
                      <tr key={line.key}>
                        <td className="px-3 py-2 text-center font-bold text-zinc-500">{idx + 1}</td>
                        <td className="px-3 py-2 font-black text-zinc-950">{line.productCode}</td>
                        <td className="px-3 py-2 font-semibold text-zinc-700">{line.productionName}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                          {line.quantity}
                        </td>
                        <td className="px-3 py-2 text-zinc-600">{line.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Spot>
        </div>
      </div>
    </div>
  );
}

/** 6. Modal Xem trước & In lệnh SX, khớp 1:1 ProductionOrderPrintPreviewModal (header đen + 14 cột). */
export function LenhSxPrintPreviewView({
  ctx,
  row,
  meta,
  onChangeMeta,
  rows,
  onChangeRows,
  onClose
}: {
  ctx: SpotContext;
  row: DemoProductionOrderRow;
  meta: DemoPrintPreviewMeta;
  onChangeMeta: React.Dispatch<React.SetStateAction<DemoPrintPreviewMeta>>;
  rows: DemoPrintPreviewRow[];
  onChangeRows: React.Dispatch<React.SetStateAction<DemoPrintPreviewRow[]>>;
  onClose: () => void;
}) {
  const [statusMessage, setStatusMessage] = useState('');
  const computed = useMemo(() => rows.map(computeDemoPrintRow), [rows]);
  const overLimitCount = computed.filter(r => r.overLimit).length;
  const totalTongTl = computed.reduce((s, r) => s + r.tongTl, 0);
  const orderNotes = useMemo(() => buildOrderNotesForEntryLines(row.lines, DEMO_ORDERS), [row.lines]);

  const updateRowField = (key: string, patch: Partial<DemoPrintPreviewRow>) => {
    onChangeRows(prev => prev.map(item => (item.key === key ? { ...item, ...patch } : item)));
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
      {/* Header đen đúng ProductionOrderPrintPreviewModal */}
      <div className="flex items-center justify-between gap-3 bg-zinc-950 px-5 py-3.5 text-white">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
            Xem trước khi in
          </div>
          <div className="truncate text-base font-black">
            Lệnh sản xuất {row.code || '—'}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {statusMessage ? (
        <div className="mx-5 mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
          <Check className="h-4 w-4 shrink-0" />
          {statusMessage}
        </div>
      ) : null}

      {/* Meta form */}
      <div className="border-b border-zinc-200 bg-zinc-50 px-5 py-4">
        <Spot target="print-meta" ctx={ctx}>
          <div>
            <div className="mb-3 text-[11px] font-black uppercase tracking-wide text-zinc-500">
              Thông tin biểu mẫu
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
              <div>
                <label className={previewLabelCls}>Mã số</label>
                <input
                  type="text"
                  value={meta.ma_so}
                  onChange={e => onChangeMeta(prev => ({ ...prev, ma_so: e.target.value }))}
                  className={previewFieldCls}
                />
              </div>
              <div>
                <label className={previewLabelCls}>Lần ban hành</label>
                <input
                  type="text"
                  value={meta.lan_ban_hanh}
                  onChange={e => onChangeMeta(prev => ({ ...prev, lan_ban_hanh: e.target.value }))}
                  className={previewFieldCls}
                />
              </div>
              <div className="col-span-2 md:col-span-1">
                <span className={previewLabelCls}>Ngày liên lạc</span>
                <VnCalendarPicker
                  value={meta.ngay_lien_lac}
                  portal
                  triggerClassName="h-10 !border-zinc-200 !bg-white px-2.5 !text-zinc-900"
                  onChange={ngay_lien_lac => onChangeMeta(prev => ({ ...prev, ngay_lien_lac }))}
                />
              </div>
              <div className="col-span-2 md:col-span-4">
                <label className={previewLabelCls}>
                  Đặc tả
                  <span className="ml-1 font-normal normal-case text-zinc-400">
                    (Ví dụ Số 1: 22 / 7 / 2026 / ĐẶC1)
                  </span>
                </label>
                <textarea
                  rows={2}
                  value={meta.dac_ta}
                  onChange={e => onChangeMeta(prev => ({ ...prev, dac_ta: e.target.value }))}
                  className={`${previewFieldCls} h-auto min-h-[3.75rem] resize-y py-2 leading-snug`}
                />
              </div>
            </div>
          </div>
        </Spot>
      </div>

      {/* Main body */}
      <div className="space-y-3 bg-zinc-100 p-4 sm:p-5">
        <Spot target="print-notes" ctx={ctx}>
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">
              Ghi chú chung từ đơn hàng
            </p>
            <pre className="mt-1 whitespace-pre-wrap break-words text-xs font-bold leading-5 text-amber-900">
              {orderNotes || row.note || '(Chưa có ghi chú)'}
            </pre>
          </div>
        </Spot>

        {/* Bảng đủ 14 cột thật */}
        <Spot target="print-table" ctx={ctx}>
          <div>
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1160px] border-collapse text-xs">
                  <thead className="bg-zinc-950 text-[10px] uppercase tracking-wide text-white">
                    <tr>
                      <th className="w-10 px-2.5 py-2.5 text-center font-bold">STT</th>
                      <th className="w-16 whitespace-nowrap px-2.5 py-2.5 text-left font-bold">Mã ĐH</th>
                      <th className="min-w-48 whitespace-nowrap px-2.5 py-2.5 text-left font-bold">Tên sản xuất</th>
                      <th className="min-w-36 whitespace-nowrap px-2.5 py-2.5 text-left font-bold">Ghi chú</th>
                      <th className="w-14 whitespace-nowrap px-2.5 py-2.5 text-center font-bold">ĐVT</th>
                      <th className="w-16 whitespace-nowrap px-2.5 py-2.5 text-center font-bold">Tồn kho</th>
                      <th className="w-16 whitespace-nowrap px-2.5 py-2.5 text-center font-bold">Tổng SX</th>
                      <th className="w-16 whitespace-nowrap bg-zinc-900 px-2.5 py-2.5 text-center font-bold">SLSX Bắc</th>
                      <th className="w-16 whitespace-nowrap bg-zinc-900 px-2.5 py-2.5 text-center font-bold">SLSX Trung</th>
                      <th className="w-16 whitespace-nowrap bg-zinc-900 px-2.5 py-2.5 text-center font-bold">SLSX Nam</th>
                      <th className="w-16 whitespace-nowrap px-2.5 py-2.5 text-center font-bold">TL/cuộn</th>
                      <th className="w-14 whitespace-nowrap px-2.5 py-2.5 text-center font-bold">TL/Tấm</th>
                      <th className="w-16 whitespace-nowrap px-2.5 py-2.5 text-center font-bold">Tổng TL</th>
                      <th className="w-16 whitespace-nowrap px-2.5 py-2.5 text-center font-bold">Thực tế SX</th>
                    </tr>
                  </thead>
                  <tbody>
                    {computed.map(item => {
                      const unitLower = item.don_vi.toLowerCase();
                      const isCuon = unitLower.includes('cuộn');
                      const isTam = unitLower.includes('tấm');
                      return (
                        <tr
                          key={item.key}
                          className={`transition-colors ${item.overLimit ? 'bg-rose-50' : 'hover:bg-zinc-50'}`}
                        >
                          <td className="border-b border-zinc-200 px-2.5 py-1.5 text-center font-bold text-zinc-500">
                            {item.stt}
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5 whitespace-nowrap font-bold text-zinc-700">
                            {item.ma_don_hang}
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5 font-semibold text-zinc-900">
                            {item.productionName}
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5">
                            <textarea
                              rows={2}
                              value={item.ghi_chu}
                              onChange={e => updateRowField(item.key, { ghi_chu: e.target.value })}
                              className="h-auto min-h-[2.5rem] w-full resize-none rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium leading-snug text-zinc-900 outline-none focus:border-zinc-900"
                            />
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5 text-center text-zinc-700">
                            {item.don_vi}
                          </td>
                          <td className="border-b border-zinc-200 bg-zinc-50/60 px-2.5 py-1.5" />
                          <td className="border-b border-zinc-200 px-2.5 py-1.5 text-right font-bold tabular-nums text-zinc-900">
                            {item.so_luong}
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5">
                            <input
                              type="number"
                              min={0}
                              value={item.slsx_bac}
                              onChange={e => updateRowField(item.key, { slsx_bac: e.target.value })}
                              className={item.overLimit ? previewNumErrorCls : previewNumInputCls}
                            />
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5">
                            <input
                              type="number"
                              min={0}
                              value={item.slsx_trung}
                              onChange={e => updateRowField(item.key, { slsx_trung: e.target.value })}
                              className={item.overLimit ? previewNumErrorCls : previewNumInputCls}
                            />
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5">
                            <input
                              type="number"
                              min={0}
                              value={item.slsx_nam}
                              onChange={e => updateRowField(item.key, { slsx_nam: e.target.value })}
                              className={item.overLimit ? previewNumErrorCls : previewNumInputCls}
                            />
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5 text-right tabular-nums text-zinc-700">
                            {isCuon && item.kg_cuon !== null ? item.kg_cuon : '—'}
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5 text-right tabular-nums text-zinc-700">
                            {isTam && item.tl_tam !== null ? item.tl_tam : '—'}
                          </td>
                          <td className="border-b border-zinc-200 px-2.5 py-1.5 text-right font-bold tabular-nums text-zinc-900">
                            {item.tongTl}
                          </td>
                          <td className="border-b border-zinc-200 bg-zinc-50/60 px-2.5 py-1.5" />
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-zinc-100">
                      <td
                        colSpan={12}
                        className="border-t-2 border-zinc-900 px-2.5 py-2 text-right text-xs font-black uppercase tracking-wide text-zinc-900"
                      >
                        Tổng trọng lượng
                      </td>
                      <td className="border-t-2 border-zinc-900 px-2.5 py-2 text-right text-sm font-black tabular-nums text-zinc-950">
                        {Number(totalTongTl.toFixed(4))}
                      </td>
                      <td className="border-t-2 border-zinc-900 px-2.5 py-2" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {overLimitCount > 0 ? (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {overLimitCount} dòng có tổng SL.SX (Bắc + Trung + Nam) vượt quá Tổng SX.
              </p>
            ) : (
              <p className="mt-2.5 text-xs text-zinc-500">
                Tổng SL.SX (Bắc + Trung + Nam) của mỗi dòng không được vượt quá Tổng SX.
              </p>
            )}
          </div>
        </Spot>
      </div>

      {/* Footer Save & Print */}
      <Spot target="print-actions" ctx={ctx}>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-zinc-200 bg-white px-5 py-3">
          <div className="hidden text-xs font-semibold text-zinc-500 sm:block">
            {computed.length} dòng sản phẩm
          </div>
          <div className="flex flex-1 justify-end gap-2 sm:flex-none">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center rounded-xl border border-zinc-300 bg-white px-4 text-sm font-bold text-zinc-700 transition hover:bg-zinc-50"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={overLimitCount > 0}
              onClick={() => setStatusMessage('Đã lưu chỉnh sửa bản xem trước (mô phỏng — không ghi DB).')}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-sm font-extrabold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              Lưu
            </button>
            <button
              type="button"
              disabled={overLimitCount > 0}
              onClick={() =>
                setStatusMessage('Đã lưu & kích hoạt mẫu in giấy A4 ProductionOrderPrintSheet (mô phỏng).')
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-extrabold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              Lưu &amp; In
            </button>
          </div>
        </div>
      </Spot>
    </div>
  );
}
