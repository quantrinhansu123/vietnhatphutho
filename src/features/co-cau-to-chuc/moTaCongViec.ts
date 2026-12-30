import { ORG_CHART, type OrgNode } from './orgChart';

/** Vercel chỉ nhận tối đa 4,5 MB mỗi lần gửi nên giới hạn ở 4 MB. */
export const JOB_FILE_MAX_BYTES = 4 * 1024 * 1024;
export const JOB_FILE_ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png,.webp';

export type JobFileKind = 'pdf' | 'word' | 'image';
export type JobFile = { nodeId: string; fileId: string; name: string; kind: JobFileKind; uploadedAt: string; driveUrl: string };

const TYPES: Record<string, { mime: string; kind: JobFileKind; magic: number[] }> = {
  pdf: { mime: 'application/pdf', kind: 'pdf', magic: [0x25, 0x50, 0x44, 0x46] },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'word', magic: [0x50, 0x4b, 0x03, 0x04] },
  doc: { mime: 'application/msword', kind: 'word', magic: [0xd0, 0xcf, 0x11, 0xe0] },
  jpg: { mime: 'image/jpeg', kind: 'image', magic: [0xff, 0xd8, 0xff] },
  jpeg: { mime: 'image/jpeg', kind: 'image', magic: [0xff, 0xd8, 0xff] },
  png: { mime: 'image/png', kind: 'image', magic: [0x89, 0x50, 0x4e, 0x47] },
  webp: { mime: 'image/webp', kind: 'image', magic: [0x52, 0x49, 0x46, 0x46] }
};

/** Loại file theo đuôi tên, và nội dung phải đúng loại đó. */
export function detectJobFile(name: string, bytes: Uint8Array): { mime: string; kind: JobFileKind } | null {
  const type = TYPES[String(name).toLowerCase().split('.').pop() || ''];
  if (!type || !type.magic.every((byte, i) => bytes[i] === byte)) return null;
  return { mime: type.mime, kind: type.kind };
}

export function jobFileKindOfMime(mime: string): JobFileKind | null {
  return Object.values(TYPES).find(type => type.mime === mime)?.kind || null;
}

/** Tên file trên Drive kèm tên ô để mở thư mục vẫn biết file của vị trí nào. */
export function jobFileDriveName(nodeTitle: string, fileName: string) {
  const clean = String(fileName).split(/[\\/]/).pop()!.replace(/[\u0000-\u001f]/g, '').trim() || 'mo-ta-cong-viec';
  return `[${nodeTitle}] ${clean.length > 150 ? clean.slice(-150) : clean}`;
}

export function findOrgNode(id: string, root: OrgNode = ORG_CHART): OrgNode | null {
  if (root.id === id) return root;
  for (const child of root.children || []) {
    const found = findOrgNode(id, child);
    if (found) return found;
  }
  return null;
}
