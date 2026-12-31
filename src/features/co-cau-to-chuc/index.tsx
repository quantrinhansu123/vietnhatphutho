import React, { useEffect, useMemo, useState } from 'react';
import { Info, Loader2, Search, UserRound } from 'lucide-react';
import { BackButton } from '../../components/layout/NavButtons';
import { ORG_CHART, placeInOrgChart, type OrgNode } from './orgChart';
import { fetchJobFiles, MoTaCongViecModal } from './MoTaCongViecModal';
import type { JobFile } from './moTaCongViec';

type Member = { code: string; name: string; role: string; status: string };
type Department = { id: string; name: string; lead: string; members: Member[] };
type Branch = { id: string; name: string; shortName: string; departments: Department[] };

function fold(value: string) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

function isInactive(status: string) {
  const s = fold(status);
  return s.includes('nghi') || s.includes('off');
}

function parseBranches(data: any): Branch[] {
  const raw = Array.isArray(data?.branches) ? data.branches : [];
  return raw.map((b: any, bi: number): Branch => ({
    id: String(b.id || `b${bi}`),
    name: String(b.name || 'Chưa phân chi nhánh'),
    shortName: String(b.shortName || b.name || ''),
    departments: (Array.isArray(b.departments) ? b.departments : []).map((d: any, di: number): Department => ({
      id: String(d.id || `${bi}-${di}`),
      name: String(d.name || 'Chưa phân phòng ban'),
      lead: String(d.lead || ''),
      members: (Array.isArray(d.members) ? d.members : []).map((m: any): Member => ({
        code: String(m.code || m.id || ''),
        name: String(m.name || ''),
        role: String(m.role || m.position || 'Nhân sự'),
        status: String(m.status || 'Đang làm')
      }))
    }))
  }));
}

/** Các ô con xếp ngang, nối bằng đường kẻ kiểu sơ đồ cây. */
function TreeChildren({ children }: { children: React.ReactNode }) {
  const items = React.Children.toArray(children);
  return (
    <div className="flex w-full flex-col items-center">
      <div className="h-5 w-px bg-brand-300" />
      <div className="flex w-full items-start justify-center">
        {items.map((child, i) => (
          <div key={i} className="relative flex flex-col items-center px-1 pt-5">
            {items.length > 1 && (
              <div className={`absolute top-0 h-px bg-brand-300 ${i === 0 ? 'left-1/2 right-0' : i === items.length - 1 ? 'left-0 right-1/2' : 'left-0 right-0'}`} />
            )}
            <div className="absolute top-0 left-1/2 h-5 w-px -translate-x-1/2 bg-brand-300" />
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}

type Person = Member & { department: string };

export function CoCauToChucPanel({ onBack }: { onBack: () => void }) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [openNodes, setOpenNodes] = useState<Set<string>>(() => new Set());
  const [jobFiles, setJobFiles] = useState<Record<string, JobFile>>({});
  const [jobLoading, setJobLoading] = useState(true);
  const [jobError, setJobError] = useState('');
  const [jobNode, setJobNode] = useState<OrgNode | null>(null);

  const [jobAttempt, setJobAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setJobLoading(true);
    setJobError('');
    fetchJobFiles()
      .then(files => alive && setJobFiles(files))
      .catch(err => alive && setJobError(err.message))
      .finally(() => alive && setJobLoading(false));
    return () => {
      alive = false;
    };
  }, [jobAttempt]);

  useEffect(() => {
    let alive = true;
    fetch('/api/nhan-su?format=groups&scope=all')
      .then(res => res.json().catch(() => ({})))
      .then(data => {
        if (alive) setBranches(parseBranches(data));
      })
      .catch(() => alive && setError('Không tải được dữ liệu nhân sự.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const people = useMemo<Person[]>(
    () => branches.flatMap(b => b.departments.flatMap(d => d.members.map(m => ({ ...m, department: d.name }))))
      .filter(m => showInactive || !isInactive(m.status))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    [branches, showInactive]
  );
  const { placed, unplaced } = useMemo(() => placeInOrgChart(people), [people]);

  const query = fold(search.trim());
  const matches = (m: Person) => !query || fold(`${m.name} ${m.role} ${m.code} ${m.department}`).includes(query);

  const toggle = (id: string) =>
    setOpenNodes(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderPeople = (members: Person[], withRole = false) => (
    <ul className="px-3 py-1.5 text-left">
      {members.map(m => (
        <li key={`${m.code}-${m.name}`} className="flex items-center gap-1.5 py-0.5 text-sm text-slate-700">
          <UserRound className="h-3 w-3 shrink-0 text-slate-400" />
          <span className="font-semibold">{m.name}</span>
          {withRole ? <span className="text-xs text-slate-500">{m.department} · {m.role}</span> : null}
          {isInactive(m.status) ? <span className="text-xs text-slate-500">(nghỉ)</span> : null}
        </li>
      ))}
    </ul>
  );

  /** `depth` 0–1: ban giám đốc; 2: phòng / bộ phận; sâu hơn: vị trí. */
  const renderCard = (node: OrgNode, depth: number) => {
    const all = placed.get(node.id) || [];
    const members = all.filter(matches);
    const dark = depth <= 2;
    const open = openNodes.has(node.id) || (Boolean(query) && members.length > 0);
    const hasFile = Boolean(jobFiles[node.id]);
    return (
      <div className="relative">
      <button
        type="button"
        onClick={() => setJobNode(node)}
        aria-label={`Mô tả công việc: ${node.title}${hasFile ? ' (đã có file)' : ''}`}
        title={hasFile ? 'Xem mô tả công việc' : 'Tải lên mô tả công việc'}
        className={`absolute -right-2 -top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full border shadow-sm ${hasFile ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700' : 'border-slate-300 bg-white text-slate-500 hover:border-slate-500 hover:text-slate-800'}`}
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      <div className={`w-36 overflow-hidden rounded-lg border shadow-sm ${depth < 2 ? 'border-brand-600' : dark ? 'border-brand-500' : 'border-brand-200'} ${depth < 2 ? '!w-72' : ''}`}>
        <button
          type="button"
          onClick={() => toggle(node.id)}
          disabled={all.length === 0}
          aria-expanded={open}
          className={`flex min-h-11 w-full items-center justify-center gap-1.5 px-2 py-2 text-center text-sm font-extrabold leading-tight ${dark ? `${depth < 2 ? 'bg-brand-600' : 'bg-brand-500'} uppercase text-white` : 'bg-brand-50 text-slate-900 hover:bg-brand-100 disabled:hover:bg-brand-50'}`}
        >
          <span>{node.title}</span>
          {node.role && depth >= 2 ? (
            <span className={`shrink-0 rounded-full px-1.5 text-xs font-black ${dark ? 'bg-white/20' : 'bg-white text-brand-700'}`}>{all.length}</span>
          ) : null}
        </button>
        {open && members.length > 0 ? <div className="bg-white">{renderPeople(members)}</div> : null}
      </div>
      </div>
    );
  };

  const renderNode = (node: OrgNode, depth: number): React.ReactNode => {
    const children = node.children || [];
    // Ô con xếp dọc: đường kẻ chạy bên trái, giống nhánh "Lái xe tải" trên sơ đồ.
    const vertical = node.layout === 'list' && children.length > 0;
    return (
      <div key={node.id} className="flex flex-col items-center">
        {renderCard(node, depth)}
        {node.layout === 'pair' ? (
          <>
            <TreeChildren>{children.slice(0, 2).map(child => renderNode(child, depth + 1))}</TreeChildren>
            {children.slice(2).map(child => (
              <div key={child.id} className="flex flex-col items-center">
                <div className="h-4 w-px bg-brand-300" />
                {renderNode(child, depth + 1)}
              </div>
            ))}
          </>
        ) : children.length === 0 ? null : vertical ? (
          <div className="flex flex-col items-center">
            {children.map(child => (
              <div key={child.id} className="flex flex-col items-center">
                <div className="h-4 w-px bg-brand-300" />
                {renderNode(child, depth + 1)}
              </div>
            ))}
          </div>
        ) : node.layout === 'row' ? (
          <TreeChildren>{children.map(child => renderNode(child, depth + 1))}</TreeChildren>
        ) : (
          children.map(child => (
            <div key={child.id} className="flex flex-col items-center">
              <div className="h-5 w-px bg-brand-300" />
              {renderNode(child, depth + 1)}
            </div>
          ))
        )}
      </div>
    );
  };

  const others = unplaced.filter(matches);

  return (
    <div className="w-full min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card">
        <div className="flex items-center gap-3">
          <BackButton onClick={onBack} />
          <div>
            <h1 className="font-display text-base font-semibold tracking-tight text-slate-900">Cơ cấu tổ chức</h1>
            <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500">{people.length} người · bấm vào ô để xem danh sách, bấm chữ i để xem mô tả công việc</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Tìm nhân sự, vị trí…"
              className="h-9 w-64 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-sm outline-none focus:border-slate-900"
            />
          </div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} />
            Hiện cả người đã nghỉ
          </label>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-sm font-semibold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Đang tải cơ cấu tổ chức…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-sm font-semibold text-red-700">{error}</div>
      ) : (
        <div className="min-h-[60dvh] overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-6">
          <div className="mx-auto flex w-max min-w-full justify-center">{renderNode(ORG_CHART, 0)}</div>
          {others.length > 0 ? (
            <div className="mt-8 w-max rounded-lg border border-dashed border-slate-300">
              <div className="px-3 pt-2 text-xs font-black uppercase tracking-wider text-slate-500">
                Chưa có ô trên sơ đồ ({others.length})
              </div>
              {renderPeople(others, true)}
            </div>
          ) : null}
        </div>
      )}
      {jobNode ? (
        <MoTaCongViecModal
          key={jobNode.id}
          nodeId={jobNode.id}
          title={jobNode.title}
          file={jobFiles[jobNode.id]}
          loading={jobLoading}
          loadError={jobError}
          onReload={() => setJobAttempt(n => n + 1)}
          onChange={file => setJobFiles(prev => {
            const next = { ...prev };
            if (file) next[jobNode.id] = file;
            else delete next[jobNode.id];
            return next;
          })}
          onClose={() => setJobNode(null)}
        />
      ) : null}
    </div>
  );
}
