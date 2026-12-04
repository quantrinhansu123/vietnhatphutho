/** Helper thuần đồng bộ danh sách đơn cắt lẻ đã chọn qua checkbox với các dòng SP trên form. */

export interface OrderWithLines {
  id: string;
  products: unknown[];
}

export interface LineWithSourceOrder {
  sourceOrderId?: string;
}

export interface OrderSelectionSyncResult<TLine> {
  nextIds: string[];
  nextLines: TLine[];
  error: string;
}

/** Tick/bỏ tick một đơn cắt lẻ: thêm hoặc xóa các dòng SP gắn với `targetOrderId`, giữ nguyên dòng khác. */
export function toggleSelectedCutOrder<
  TLine extends LineWithSourceOrder,
  TOrder extends OrderWithLines
>(params: {
  currentIds: string[];
  currentLines: TLine[];
  targetOrderId: string;
  ordersById: Map<string, TOrder>;
  isBlank: (line: TLine) => boolean;
  buildLinesForOrder: (order: TOrder) => TLine[];
  createBlankLine: () => TLine;
}): OrderSelectionSyncResult<TLine> {
  const {
    currentIds,
    currentLines,
    targetOrderId,
    ordersById,
    isBlank,
    buildLinesForOrder,
    createBlankLine
  } = params;

  if (currentIds.includes(targetOrderId)) {
    const nextIds = currentIds.filter(id => id !== targetOrderId);
    const remaining = currentLines.filter(line => line.sourceOrderId !== targetOrderId);
    return {
      nextIds,
      nextLines: remaining.length > 0 ? remaining : [createBlankLine()],
      error: ''
    };
  }

  const order = ordersById.get(targetOrderId);
  if (!order) {
    return { nextIds: currentIds, nextLines: currentLines, error: '' };
  }
  if (!order.products.length) {
    return {
      nextIds: currentIds,
      nextLines: currentLines,
      error: 'Đơn cắt lẻ này chưa có sản phẩm.'
    };
  }

  const addedLines = buildLinesForOrder(order).map(line => ({
    ...line,
    sourceOrderId: order.id
  }));
  const kept = currentLines.filter(line => !isBlank(line));
  return {
    nextIds: [...currentIds, targetOrderId],
    nextLines: [...kept, ...addedLines],
    error: ''
  };
}

/** Chọn hàng loạt nhiều đơn (bỏ qua đơn đã chọn sẵn hoặc đơn chưa có SP), nối tiếp sau các dòng hiện có. */
export function selectMultipleCutOrders<
  TLine extends LineWithSourceOrder,
  TOrder extends OrderWithLines
>(params: {
  currentIds: string[];
  currentLines: TLine[];
  targetOrderIds: string[];
  ordersById: Map<string, TOrder>;
  isBlank: (line: TLine) => boolean;
  buildLinesForOrder: (order: TOrder) => TLine[];
}): OrderSelectionSyncResult<TLine> {
  const {
    currentIds,
    currentLines,
    targetOrderIds,
    ordersById,
    isBlank,
    buildLinesForOrder
  } = params;

  const currentSet = new Set(currentIds);
  const appendedIds: string[] = [];
  const appendedLines: TLine[] = [];

  for (const id of targetOrderIds) {
    if (currentSet.has(id)) continue;
    const order = ordersById.get(id);
    if (!order || !order.products.length) continue;
    currentSet.add(id);
    appendedIds.push(id);
    for (const line of buildLinesForOrder(order)) {
      appendedLines.push({ ...line, sourceOrderId: order.id });
    }
  }

  if (appendedIds.length === 0) {
    return { nextIds: currentIds, nextLines: currentLines, error: '' };
  }

  const kept = currentLines.filter(line => !isBlank(line));
  return {
    nextIds: [...currentIds, ...appendedIds],
    nextLines: [...kept, ...appendedLines],
    error: ''
  };
}

/** Bỏ chọn toàn bộ đơn đã tick: chỉ gỡ các dòng thuộc những đơn đó, giữ lại dòng nhập tay. */
export function clearSelectedCutOrders<TLine extends LineWithSourceOrder>(params: {
  currentIds: string[];
  currentLines: TLine[];
  createBlankLine: () => TLine;
}): OrderSelectionSyncResult<TLine> {
  const { currentIds, currentLines, createBlankLine } = params;
  const selectedSet = new Set(currentIds);
  const remaining = currentLines.filter(
    line => !line.sourceOrderId || !selectedSet.has(line.sourceOrderId)
  );
  return {
    nextIds: [],
    nextLines: remaining.length > 0 ? remaining : [createBlankLine()],
    error: ''
  };
}

/** Đồng bộ lại danh sách ID đơn đã tick khi người dùng xóa từng dòng SP khỏi form. */
export function reconcileSelectedCutOrderIds<TLine extends LineWithSourceOrder>(
  currentIds: string[],
  remainingLines: TLine[]
): string[] {
  const activeIds = new Set<string>();
  for (const line of remainingLines) {
    if (line.sourceOrderId) activeIds.add(line.sourceOrderId);
  }
  return currentIds.filter(id => activeIds.has(id));
}
