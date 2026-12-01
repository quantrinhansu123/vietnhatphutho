import { describe, expect, it } from 'vitest';
import { buildMaterialsByMachineAndOrder } from '../../src/features/ke-hoach-san-xuat/soTronMaterials';

const row = (over: Record<string, unknown>) => ({
  ma_may: 'MAY1', ten_may: 'Máy 1', ca: '12C1',
  lenh_sx: [{ id: '1', ma_lenh: 'LSX1' }, { id: '2', ma_lenh: 'LSX2' }],
  bang_nvl: [
    { material_id: 'a', ma_nvl: 'N1', ten_nvl_sx: 'Nhựa A', dvt: 'kg', tong: 10, lenh_sx: ['LSX1'] },
    { material_id: 'b', ma_nvl: 'N2', ten_nvl_sx: 'Nhựa B', dvt: 'kg', tong: 5, lenh_sx: ['LSX1', 'LSX2'] }
  ],
  ...over
});

describe('buildMaterialsByMachineAndOrder', () => {
  it('nhóm theo máy → lệnh và chỉ lấy NVL gắn đúng lệnh', () => {
    const [group] = buildMaterialsByMachineAndOrder([row({})], ['LSX1', 'LSX2']);
    expect(group.machineLabel).toBe('MAY1 · Máy 1');
    expect(group.orders.map(o => o.maLenh)).toEqual(['LSX1', 'LSX2']);
    expect(group.orders[0].materials.map(m => m.maNvl)).toEqual(['N1', 'N2']);
    expect(group.orders[1].materials.map(m => m.maNvl)).toEqual(['N2']);
  });

  it('cộng dồn nhiều ca và lọc lệnh/ca', () => {
    const rows = [row({}), row({ ca: '12C2' })];
    const [group] = buildMaterialsByMachineAndOrder(rows, ['LSX1']);
    expect(group.orders).toHaveLength(1);
    expect(group.orders[0].materials[0].tong).toBe(20);
    expect(group.orders[0].materials[0].shifts).toEqual(['12C1', '12C2']);
    expect(buildMaterialsByMachineAndOrder(rows, ['LSX1'], ca => ca === '12C2')[0].orders[0].materials[0].tong).toBe(10);
  });

  it('NVL chưa ghi lệnh chỉ gán khi sổ có đúng 1 lệnh; lệnh ngoài kế hoạch bị bỏ', () => {
    const untagged = [{ material_id: 'c', ma_nvl: 'N3', ten_nvl: 'X', tong: 3, lenh_sx: [] }];
    const single = row({ lenh_sx: [{ ma_lenh: 'LSX1' }], bang_nvl: untagged });
    expect(buildMaterialsByMachineAndOrder([single], ['LSX1'])[0].orders[0].materials).toHaveLength(1);
    const multi = row({ bang_nvl: untagged });
    expect(buildMaterialsByMachineAndOrder([multi], ['LSX1'])[0].orders[0].materials).toHaveLength(0);
    expect(buildMaterialsByMachineAndOrder([row({})], ['KHAC'])).toEqual([]);
  });
});
