/** Supabase trả tối đa 1.000 dòng một lần đọc, kể cả khi truy vấn xin `.limit(50000)`. */
const PAGE_SIZE = 1000;

/**
 * Bọc `fetch` của Supabase: với các bảng trong `tables`, một lần đọc xin quá 1.000 dòng
 * (hoặc không giới hạn) được đọc nhiều trang rồi ghép lại, nên không bị cắt mất dòng.
 */
export function pagedReadFetch(inner: typeof fetch, tables: string[]): typeof fetch {
  const paged = new Set(tables);
  return async (input, init) => {
    const method = String(init?.method || 'GET').toUpperCase();
    if (method !== 'GET' || input instanceof Request) return inner(input, init);
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    const wanted = Number(url.searchParams.get('limit') ?? Infinity);
    if (
      !paged.has(url.pathname.split('/').pop() || '') ||
      !(wanted > PAGE_SIZE) ||
      headers.has('range') ||
      headers.get('accept')?.includes('pgrst.object')
    ) {
      return inner(input, init);
    }

    // Thêm id vào thứ tự sắp xếp để hai trang liền nhau không lặp hoặc sót dòng.
    const order = url.searchParams.get('order');
    if (!order) url.searchParams.set('order', 'id.asc');
    else if (!/(^|,)id(\.|,|$)/.test(order)) url.searchParams.set('order', `${order},id.asc`);

    const start = Number(url.searchParams.get('offset') || 0);
    const rows: unknown[] = [];
    let first: Response | null = null;
    while (rows.length < wanted) {
      const size = Math.min(PAGE_SIZE, wanted - rows.length);
      url.searchParams.set('limit', String(size));
      url.searchParams.set('offset', String(start + rows.length));
      const response = await inner(url.toString(), init);
      if (!response.ok) return response;
      first ??= response;
      const page = (await response.json()) as unknown[];
      rows.push(...page);
      if (page.length < size) break;
    }

    const outHeaders = new Headers(first?.headers);
    outHeaders.delete('content-length');
    outHeaders.delete('content-encoding');
    const total = outHeaders.get('content-range')?.split('/')[1];
    if (total) outHeaders.set('content-range', `${rows.length ? `${start}-${start + rows.length - 1}` : '*'}/${total}`);
    return new Response(JSON.stringify(rows), { status: 200, headers: outHeaders });
  };
}
