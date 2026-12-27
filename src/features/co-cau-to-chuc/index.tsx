import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Building2, ChevronDown, ChevronRight, GripVertical, Loader2, Search, UserRound, UsersRound } from 'lucide-react';
import { BackButton } from '../../components/layout/NavButtons';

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

/** Hàng con của một nút: nối bằng đường kẻ dọc/ngang kiểu sơ đồ cây. */
function TreeChildren({ children }: { children: React.ReactNode }) {
  const items = React.Children.toArray(children);
  return (
    <div className="flex w-full flex-col items-center">
      <div className="h-6 w-px bg-slate-300" />
      <div className="flex w-full items-start">
        {items.map((child, i) => (
          <div key={i} className="relative flex flex-1 flex-col items-center px-2 pt-6">
            <div className="absolute left-1/2 top-0 h-6 w-px bg-slate-300" />
            {items.length > 1 ? (
              <div
                className={`absolute top-0 h-px bg-slate-300 ${
                  i === 0 ? 'left-1/2 right-0' : i === items.length - 1 ? 'left-0 right-1/2' : 'left-0 right-0'
                }`}
              />
            ) : null}
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Một nút: thẻ + (tuỳ chọn) các nút con bên dưới. Wrapper đã được TreeChildren vẽ đường nối phía trên. */
function TreeBranch({ card, children }: { card: React.ReactNode; children?: React.ReactNode }) {
  const hasChildren = React.Children.count(children) > 0;
  return (
    <div className="flex w-full flex-col items-center">
      {card}
      {hasChildren ? <TreeChildren>{children}</TreeChildren> : null}
    </div>
  );
}

export function CoCauToChucPanel({ onBack }: { onBack: () => void }) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activeBranch, setActiveBranch] = useState('all');
  const [showInactive, setShowInactive] = useState(false);
  const [openDepts, setOpenDepts] = useState<Set<string>>(() => new Set());
  const [draggedRole, setDraggedRole] = useState<{ departmentId: string; role: string } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [roleOrder, setRoleOrder] = useState<Record<string, string[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem('org-chart-role-order') || '{}') || {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem('org-chart-role-order', JSON.stringify(roleOrder));
  }, [roleOrder]);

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

  const view = useMemo(() => {
    const q = fold(search.trim());
    return branches
      .filter(b => activeBranch === 'all' || b.id === activeBranch)
      .map(b => ({
        ...b,
        departments: b.departments
          .map(d => {
            const members = d.members.filter(m => showInactive || !isInactive(m.status));
            const deptMatch = !q || fold(d.name).includes(q);
            const shown = deptMatch ? members : members.filter(m => fold(`${m.name} ${m.role} ${m.code}`).includes(q));
            return { ...d, members: shown };
          })
          .filter(d => d.members.length > 0)
      }))
      .filter(b => b.departments.length > 0);
  }, [branches, search, activeBranch, showInactive]);

  const totals = useMemo(() => {
    const depts = view.reduce((n, b) => n + b.departments.length, 0);
    const people = view.reduce((n, b) => n + b.departments.reduce((x, d) => x + d.members.length, 0), 0);
    const positions = new Set<string>();
    view.forEach(b => b.departments.forEach(d => d.members.forEach(m => positions.add(fold(m.role)))));
    return { branches: view.length, depts, people, positions: positions.size };
  }, [view]);

  const toggleDept = (id: string) =>
    setOpenDepts(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="w-full min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card">
        <div className="flex items-center gap-3">
          <BackButton onClick={onBack} />
          <div>
            <h1 className="font-display text-base font-semibold tracking-tight text-slate-900">Cơ cấu tổ chức</h1>
            <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500">Chi nhánh, bộ phận và vị trí công việc</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Tìm bộ phận, nhân sự, vị trí…"
              className="h-9 w-64 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-sm outline-none focus:border-slate-900"
            />
          </div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} />
            Hiện cả người đã nghỉ
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Chi nhánh', value: totals.branches },
          { label: 'Bộ phận', value: totals.depts },
          { label: 'Vị trí công việc', value: totals.positions },
          { label: 'Nhân sự', value: totals.people }
        ].map(card => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{card.label}</div>
            <div className="mt-1 text-2xl font-black text-slate-900">{card.value}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[{ id: 'all', name: 'Tất cả chi nhánh' }, ...branches.map(b => ({ id: b.id, name: b.shortName || b.name }))].map(b => (
          <button
            key={b.id}
            type="button"
            onClick={() => setActiveBranch(b.id)}
            className={`h-8 rounded-lg px-3 text-xs font-bold transition ${
              activeBranch === b.id ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
          >
            {b.name}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-sm font-semibold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Đang tải cơ cấu tổ chức…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-sm font-semibold text-red-700">{error}</div>
      ) : view.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center text-sm font-semibold text-slate-500">
          Không có dữ liệu khớp bộ lọc.
        </div>
      ) : (
        <div className="min-h-[60dvh] overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-6">
          <div className="mx-auto flex w-max min-w-full items-start justify-center gap-8">
              {view.map(branch => {
                const directors = branch.departments.find(dept => fold(dept.name.trim()) === 'ban giam doc');
                const chairs = directors?.members.filter(member => fold(member.role.trim()) === 'chu tich hdqt') ?? [];
                const directorBranch = directors && (
                  <TreeBranch card={renderDepartment({
                    ...directors,
                    members: directors.members.filter(member => !chairs.includes(member))
                  }, true)}>
                    {branch.departments.filter(dept => dept !== directors).map(dept => renderDepartment(dept))}
                  </TreeBranch>
                );
                const departmentCards = branch.departments.filter(dept => dept !== directors)
                  .map(dept => renderDepartment(dept));
                return (
                <TreeBranch
                  key={branch.id}
                  card={
                    <div className="flex min-w-[14rem] flex-col items-center rounded-xl bg-slate-900 px-6 py-3 text-center text-white shadow-md">
                      <Building2 className="h-5 w-5 text-red-400" />
                      <div className="mt-1 text-xl font-black">{branch.name}</div>
                      <div className="text-sm font-semibold text-slate-300">
                        {branch.departments.length} bộ phận ·{' '}
                        {branch.departments.reduce((n, d) => n + d.members.length, 0)} người
                      </div>
                    </div>
                  }
                >
                  {chairs.length > 0 ? (
                    <TreeBranch card={
                      <div className="rounded-xl border border-sky-200 bg-sky-50 px-5 py-3 text-center shadow-sm">
                        <div className="text-lg font-extrabold text-slate-900">Chủ tịch HĐQT</div>
                        {chairs.map(member => (
                          <div key={member.code} className="text-sm font-semibold text-slate-700">{member.name}</div>
                        ))}
                      </div>
                    }>
                      {directorBranch}
                    </TreeBranch>
                  ) : directorBranch || departmentCards}
                </TreeBranch>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );

  function renderDepartment(dept: Department, horizontal = false) {
    const roleMap = new Map<string, Member[]>();
    dept.members.forEach(m => roleMap.set(m.role, [...(roleMap.get(m.role) || []), m]));
    const savedRoles = roleOrder[dept.id] || [];
    const visibleRoles = [...new Set([...savedRoles, ...roleMap.keys()])].filter(role => roleMap.has(role));
    const moveRole = (index: number, destination: number) => {
      const next = [...visibleRoles];
      const [role] = next.splice(index, 1);
      next.splice(destination, 0, role);
      const fullOrder = [...new Set([...savedRoles, ...visibleRoles])];
      let nextIndex = 0;
      setRoleOrder(previous => ({
        ...previous,
        [dept.id]: fullOrder.map(role => roleMap.has(role) ? next[nextIndex++] : role)
      }));
    };
    return (
      <TreeBranch
        key={dept.id}
        card={
          <div className={`rounded-xl border border-sky-200 bg-white text-left shadow-sm ${horizontal ? 'w-max' : 'w-full min-w-56'}`}>
            <div className="rounded-t-xl bg-sky-50 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <UsersRound className="h-4 w-4 shrink-0 text-sky-600" />
                <span className={`font-extrabold leading-tight text-slate-900 ${horizontal ? 'text-xl' : 'text-lg'}`}>{dept.name}</span>
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-600">
                {dept.members.length} người{dept.lead ? ` · TBP: ${dept.lead}` : ''}
              </div>
            </div>
            <ul className={horizontal ? 'flex items-start gap-3 p-3' : 'divide-y divide-slate-100'}>
              {visibleRoles.map((role, index) => {
                const people = roleMap.get(role) || [];
                const key = `${dept.id}::${role}`;
                const open = openDepts.has(key) || Boolean(search.trim());
                return (
                  <li key={key}
                    className={horizontal ? 'min-w-52 overflow-hidden rounded-lg border border-sky-200' : dropTarget === key ? 'bg-sky-50 shadow-[inset_0_2px_0_#0284c7]' : undefined}
                    onDragOver={event => {
                      if (horizontal || draggedRole?.departmentId !== dept.id || draggedRole.role === role) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      setDropTarget(key);
                    }}
                    onDrop={event => {
                      if (horizontal || draggedRole?.departmentId !== dept.id) return;
                      event.preventDefault();
                      const from = visibleRoles.indexOf(draggedRole.role);
                      if (from >= 0 && from !== index) moveRole(from, index);
                      setDraggedRole(null);
                      setDropTarget(null);
                    }}
                  >
                    <div className="flex items-center">
                    {!horizontal && visibleRoles.length > 1 && (
                      <span draggable title="Kéo để đổi thứ tự" className="cursor-grab touch-none pl-2 text-slate-400 active:cursor-grabbing"
                        onDragStart={event => {
                          event.dataTransfer.effectAllowed = 'move';
                          event.dataTransfer.setData('text/plain', role);
                          setDraggedRole({ departmentId: dept.id, role });
                        }}
                        onDragEnd={() => {
                          setDraggedRole(null);
                          setDropTarget(null);
                        }}>
                        <GripVertical className="size-4" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleDept(key)}
                      className="flex min-h-12 min-w-0 flex-1 items-center gap-1.5 px-3 py-2 text-left hover:bg-slate-50"
                    >
                      {open ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className={`flex-1 font-bold text-slate-700 ${horizontal ? 'whitespace-nowrap text-lg' : 'min-w-0 break-words text-base'}`}>{role}</span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-1.5 text-sm font-black text-slate-600">
                        {people.length}
                      </span>
                    </button>
                    {!horizontal && visibleRoles.length > 1 && (
                      <div className="flex shrink-0 gap-0.5 pr-2">
                        <button type="button" title="Đưa lên" aria-label={`Đưa ${role} lên`}
                          disabled={index === 0} onClick={() => moveRole(index, index - 1)}
                          className="rounded p-1 text-slate-600 hover:bg-sky-100 disabled:opacity-25">
                          <ArrowUp className="size-4" />
                        </button>
                        <button type="button" title="Đưa xuống" aria-label={`Đưa ${role} xuống`}
                          disabled={index === visibleRoles.length - 1} onClick={() => moveRole(index, index + 1)}
                          className="rounded p-1 text-slate-600 hover:bg-sky-100 disabled:opacity-25">
                          <ArrowDown className="size-4" />
                        </button>
                      </div>
                    )}
                    </div>
                    {open ? (
                      <ul className="bg-slate-50/70 pb-1.5 pl-8 pr-3">
                        {people.map(m => (
                          <li key={`${m.code}-${m.name}`} className="flex items-center gap-1.5 py-1 text-sm text-slate-700">
                            <UserRound className="h-3 w-3 shrink-0 text-slate-400" />
                            <span className="font-semibold">{m.name}</span>
                            {isInactive(m.status) ? <span className="text-xs text-slate-500">(nghỉ)</span> : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        }
      />
    );
  }
}
