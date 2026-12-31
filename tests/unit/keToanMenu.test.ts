import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAllowedScopedSet,
  buildAllowedTabSet,
  normalizeStaffViewPermissions
} from '../../src/features/nhan-su/menuViews';
import { restoreStoredAuthUser } from '../../src/app/authUser';
import { hubHasAllowedChild } from '../../src/app/tabAccess';

const hcns = (...tabs: string[]) => [{ menu: 'hcns', label: 'HCNS', children: tabs.map(tab => ({ tab, label: tab })) }];
const access = (raw: unknown) => {
  const permissions = normalizeStaffViewPermissions(raw);
  const tabs = buildAllowedTabSet(permissions);
  const scoped = buildAllowedScopedSet(permissions);
  return { permissions, tabs, hub: (tab: string) => hubHasAllowedChild(tab, tabs, scoped) };
};

test('quyền Chi phí điện cũ ở HCNS được dời sang Kế toán', () => {
  const { permissions, tabs, hub } = access(hcns('hr', 'chi-phi-dien'));
  assert.deepEqual(permissions.map(group => [group.menu, group.children.map(child => child.tab)]), [
    ['hcns', ['hr']],
    ['ke-toan', ['chi-phi-dien']]
  ]);
  assert.ok(tabs.has('chi-phi-dien') && hub('ke-toan') && hub('hcns'));
  assert.deepEqual(normalizeStaffViewPermissions(permissions), permissions);
});

test('chỉ có Chi phí điện thì không được mở thêm màn HCNS nào', () => {
  const { tabs, hub } = access(hcns('chi-phi-dien'));
  assert.ok(hub('ke-toan'));
  assert.ok(!hub('hcns') && !tabs.has('hr') && !tabs.has('chi-phi-nhan-cong'));
});

test('HCNS không có Chi phí điện thì không thấy Kế toán', () => {
  const { tabs, hub } = access(hcns('hr'));
  assert.ok(!hub('ke-toan') && !tabs.has('chi-phi-dien'));
});

test('HCNS lưu không kèm menu con vẫn giữ đủ quyền như trước', () => {
  const { tabs } = access([{ menu: 'hcns', label: 'HCNS' }]);
  for (const tab of ['hr', 'chi-phi-nhan-cong', 'co-cau-to-chuc', 'ke-toan', 'chi-phi-dien']) assert.ok(tabs.has(tab), tab);
});

test('phiên đăng nhập đã lưu theo menu cũ vẫn thấy Kế toán', () => {
  const user = restoreStoredAuthUser({
    id: '1',
    name: 'Kế toán',
    username: 'ketoan',
    role: 'Kế toán',
    viewPermissions: hcns('chi-phi-dien'),
    editPermissions: hcns('chi-phi-dien'),
    deletePermissions: []
  });
  assert.deepEqual(user.viewPermissions?.map(group => group.menu), ['ke-toan']);
  assert.deepEqual(user.editPermissions?.map(group => group.menu), ['ke-toan']);
  assert.deepEqual(user.deletePermissions, []);
});
