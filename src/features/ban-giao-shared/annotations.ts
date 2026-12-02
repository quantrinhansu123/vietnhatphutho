export type AnnotMode = 'guide' | 'region' | 'element';

/** Một mục ghi chú trong cùng vùng quét. */
export type RegionNote = {
  id: string;
  title: string;
  note: string;
};

export type RegionAnnotation = {
  id: string;
  kind: 'region';
  /** Tọa độ % so với khung form (0–100). */
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  /** View đang xem khi khoanh vùng (vd list / create / edit / autofill / detail / print-preview). */
  view?: string;
  /**
   * Legacy: một chuỗi ghi chú (bản cũ).
   * Bản mới ưu tiên `notes[]`; `note` được đồng bộ khi lưu để đọc cũ vẫn thấy nội dung.
   */
  note: string;
  /** Nhiều ghi chú độc lập trong cùng vùng. */
  notes: RegionNote[];
};

export type ElementAnnotation = {
  id: string;
  kind: 'element';
  target: string;
  title: string;
  note: string;
};

export type BanGiaoAnnotation = RegionAnnotation | ElementAnnotation;

export type AnnotationStore = {
  regions: RegionAnnotation[];
  elements: ElementAnnotation[];
};

export type AnnotationPersistence = {
  storageKey: string;
  emptyStore: () => AnnotationStore;
  normalizeStore: (raw: unknown) => AnnotationStore;
  loadAnnotations: () => AnnotationStore;
  saveAnnotations: (store: AnnotationStore) => void;
};

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createRegionNote(partial?: Partial<RegionNote>): RegionNote {
  return {
    id: partial?.id || newId('rn'),
    title: String(partial?.title ?? 'Ghi chú').trim() || 'Ghi chú',
    note: String(partial?.note ?? '')
  };
}

/** Đồng bộ chuỗi legacy `note` từ danh sách notes (đọc cũ / copy cả vùng). */
export function syncRegionLegacyNote(notes: RegionNote[]): string {
  return notes
    .map(item => item.note.trim())
    .filter(Boolean)
    .join('\n\n');
}

export function normalizeRegionNote(raw: unknown, index = 0): RegionNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  return createRegionNote({
    id: String(row.id || '').trim() || newId('rn'),
    title: String(row.title ?? `Ghi chú ${index + 1}`),
    note: String(row.note ?? '')
  });
}

/**
 * Chuẩn hóa vùng: bản cũ chỉ có `note` → 1 mục trong `notes`.
 * Không ghi đè notes đã có khi load lại.
 */
export function normalizeRegion(raw: unknown): RegionAnnotation | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const id = String(row.id || '').trim();
  if (!id) return null;
  const x = Number(row.x);
  const y = Number(row.y);
  const w = Number(row.w);
  const h = Number(row.h);
  if (![x, y, w, h].every(Number.isFinite)) return null;

  const title = String(row.title || 'Vùng');
  const view = typeof row.view === 'string' && row.view.trim() ? row.view.trim() : undefined;
  const legacyNote = String(row.note ?? '');
  let notes = Array.isArray(row.notes)
    ? row.notes.map((item, index) => normalizeRegionNote(item, index)).filter((item): item is RegionNote => Boolean(item))
    : [];

  if (notes.length === 0) {
    notes = [
      createRegionNote({
        title: title && title !== 'Vùng' ? title : 'Ghi chú 1',
        note: legacyNote
      })
    ];
  }

  return {
    id,
    kind: 'region',
    x,
    y,
    w,
    h,
    title,
    ...(view ? { view } : {}),
    notes,
    note: syncRegionLegacyNote(notes) || legacyNote
  };
}

export function regionNotes(rg: Pick<RegionAnnotation, 'notes' | 'note' | 'title'>): RegionNote[] {
  if (Array.isArray(rg.notes) && rg.notes.length > 0) return rg.notes;
  return [
    createRegionNote({
      title: rg.title && rg.title !== 'Vùng' ? rg.title : 'Ghi chú 1',
      note: rg.note || ''
    })
  ];
}

export function clampRect(x: number, y: number, w: number, h: number) {
  const nx = Math.max(0, Math.min(100, x));
  const ny = Math.max(0, Math.min(100, y));
  const nw = Math.max(1.5, Math.min(100 - nx, w));
  const nh = Math.max(1.5, Math.min(100 - ny, h));
  return { x: nx, y: ny, w: nw, h: nh };
}

export function withUpdatedRegionNotes(
  region: RegionAnnotation,
  notes: RegionNote[]
): RegionAnnotation {
  const nextNotes = notes.length ? notes : [createRegionNote({ title: 'Ghi chú 1', note: '' })];
  return {
    ...region,
    notes: nextNotes,
    note: syncRegionLegacyNote(nextNotes)
  };
}

/** Nội dung khối «Yêu cầu» khi copy một ghi chú hoặc cả vùng. */
export function formatRegionRequirementText(
  rg: Pick<RegionAnnotation, 'notes' | 'note' | 'title'>,
  selectedNote?: RegionNote | null
): string {
  if (selectedNote) {
    const title = selectedNote.title.trim();
    const body = selectedNote.note.trim() || '(chưa có ghi chú)';
    return title ? `${title}\n${body}` : body;
  }
  const notes = regionNotes(rg);
  if (notes.length <= 1) {
    return notes[0]?.note?.trim() || rg.note?.trim() || '(chưa có ghi chú)';
  }
  return notes
    .map((item, index) => {
      const heading = item.title.trim() || `Ghi chú ${index + 1}`;
      return `### ${heading}\n${item.note.trim() || '(chưa có ghi chú)'}`;
    })
    .join('\n\n');
}

export function normalizeStore(
  raw: unknown,
  defaultElements: ElementAnnotation[] = []
): AnnotationStore {
  const empty: AnnotationStore = {
    regions: [],
    elements: defaultElements.map(item => ({ ...item }))
  };
  if (!raw || typeof raw !== 'object') return empty;
  const parsed = raw as Partial<AnnotationStore>;
  const regions = Array.isArray(parsed.regions)
    ? parsed.regions.map(normalizeRegion).filter((item): item is RegionAnnotation => Boolean(item))
    : [];
  const elements = Array.isArray(parsed.elements)
    ? parsed.elements.map(item => ({ ...item }))
    : empty.elements;
  return { regions, elements };
}

/** Persistence theo từng menu Bàn giao (localStorage key riêng). */
export function createAnnotationPersistence(
  storageKey: string,
  defaultElements: ElementAnnotation[] = []
): AnnotationPersistence {
  const emptyStore = (): AnnotationStore => ({
    regions: [],
    elements: defaultElements.map(item => ({ ...item }))
  });

  const loadAnnotations = (): AnnotationStore => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return emptyStore();
      return normalizeStore(JSON.parse(raw), defaultElements);
    } catch {
      return emptyStore();
    }
  };

  const saveAnnotations = (store: AnnotationStore) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(normalizeStore(store, defaultElements)));
    } catch {
      /* ignore quota */
    }
  };

  return {
    storageKey,
    emptyStore,
    normalizeStore: raw => normalizeStore(raw, defaultElements),
    loadAnnotations,
    saveAnnotations
  };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
