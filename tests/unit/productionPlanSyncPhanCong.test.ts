import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPhanCongSyncOperations,
  extractDesiredPhanCongEntries,
  GENERAL_SCHEDULE_NOTE_MARKER,
  normalizeTimeHHMM,
  resolveMachineForSync,
  resolveStaffCodeForSync,
  SCHEDULE_NOTE_MARKER,
  type ExistingPhanCongRow,
  type SyncMachineCatalogItem,
  type SyncPlanLineInput,
  type SyncStaffCatalogItem
} from '../../src/features/ke-hoach-san-xuat/syncPhanCong';
import type { ShiftSetting } from '../../src/utils/shiftSettings';

const MACHINES: SyncMachineCatalogItem[] = [
  { ma_may: 'MAY01', ten_may: 'Máy Đặc 1' },
  { ma_may: 'SONG01', ten_may: 'Sóng 1' }
];

const STAFF: SyncStaffCatalogItem[] = [
  { ma_nhan_su: 'NS001', nhan_su: 'Nguyễn Văn An' },
  { ma_nhan_su: 'NS002', nhan_su: 'Trần Thị Bình' },
  { ma_nhan_su: 'NS003', nhan_su: 'Lê Văn Cường' }
];

const SHIFT_SETTINGS: ShiftSetting[] = [
  {
    id: 'ca-12c1',
    code: '12C1',
    name: '12C1',
    loaiCaiDat: 'Thời gian',
    timeFrame: '06:00 - 18:00',
    startTime: '06:00',
    endTime: '18:00'
  },
  {
    id: 'ca-12c2',
    code: '12C2',
    name: '12C2',
    loaiCaiDat: 'Thời gian',
    timeFrame: '18:00 - 06:00',
    startTime: '18:00',
    endTime: '06:00'
  }
];

test('resolveMachineForSync and resolveStaffCodeForSync handle aliases, diacritics, extra machines, and external staff', () => {
  assert.deepEqual(resolveMachineForSync('MAY01', MACHINES), { ma_may: 'MAY01', may: 'Máy Đặc 1' });
  assert.deepEqual(resolveMachineForSync('Máy Đặc 1', MACHINES), { ma_may: 'MAY01', may: 'Máy Đặc 1' });
  assert.deepEqual(resolveMachineForSync('MAY01 · Máy Đặc 1', MACHINES), { ma_may: 'MAY01', may: 'Máy Đặc 1' });
  assert.deepEqual(resolveMachineForSync('Máy Đặc 1 (MAY01)', MACHINES), { ma_may: 'MAY01', may: 'Máy Đặc 1' });
  assert.deepEqual(resolveMachineForSync('may dac 1', MACHINES), { ma_may: 'MAY01', may: 'Máy Đặc 1' });
  assert.deepEqual(resolveMachineForSync('CONG_VIEC_KHAC', MACHINES), { ma_may: 'CONG_VIEC_KHAC', may: 'Công việc khác' });
  assert.deepEqual(resolveMachineForSync('Công việc khác', MACHINES), { ma_may: 'CONG_VIEC_KHAC', may: 'Công việc khác' });
  assert.deepEqual(resolveMachineForSync('Khu vực B', MACHINES), { ma_may: 'Khu vực B', may: 'Khu vực B' });
  assert.equal(resolveMachineForSync('-', MACHINES), null);
  assert.equal(resolveMachineForSync('', MACHINES), null);

  assert.equal(resolveStaffCodeForSync('ns001', STAFF), 'NS001');
  assert.equal(resolveStaffCodeForSync('nguyễn văn an', STAFF), 'NS001');
  assert.equal(resolveStaffCodeForSync('tran thi binh', STAFF), 'NS002');
  assert.equal(resolveStaffCodeForSync('__THUE_NGOAI__Anh Minh', STAFF), '__THUE_NGOAI__Anh Minh');
  assert.equal(resolveStaffCodeForSync('Chưa phân công', STAFF), '');
  assert.equal(resolveStaffCodeForSync('-', STAFF), '');
  assert.equal(normalizeTimeHHMM('6:05:00'), '06:05');
  assert.equal(normalizeTimeHHMM(''), '');
});

test('creating a new production plan inserts lenh_sx (multi-shift) and ke_hoach_cv rows with HH:mm or null times', () => {
  const currentLines: SyncPlanLineInput[] = [
    {
      nguon: 'lenh_sx',
      lenh_sx_id: 101,
      ma_lenh_sx: 'LSX-01',
      may: 'Máy Đặc 1',
      ca: '12C1, 12C2',
      nhan_su: 'NS001, Trần Thị Bình'
    },
    {
      nguon: 'ke_hoach_cv',
      may: 'Sóng 1 (SONG01)',
      ca: '12C1',
      chi_tiet_cong_viec: [
        {
          id: 't1',
          staff: 'Lê Văn Cường',
          description: 'Vệ sinh trục',
          startTime: '08:00',
          endTime: '10:30',
          note: 'Kiểm tra dầu'
        },
        {
          id: 't2',
          staff: 'NS001',
          description: 'Thay dao cắt',
          startTime: '',
          endTime: '',
          note: ''
        }
      ]
    }
  ];

  const ops = buildPhanCongSyncOperations({
    planDate: '2026-12-03',
    currentLines,
    existingRows: [],
    machines: MACHINES,
    staffCatalog: STAFF,
    shiftSettings: SHIFT_SETTINGS
  });

  assert.equal(ops.toUpdate.length, 0);
  assert.equal(ops.toDeleteIds.length, 0);
  assert.equal(ops.toInsert.length, 6);

  const may1Shift1 = ops.toInsert.find(r => r.ma_may === 'MAY01' && r.ca_lam_viec === '12C1' && r.ma_nhan_su === 'NS001');
  assert.deepEqual(may1Shift1, {
    id_lenh_sx: 101,
    ma_lenh_sx: 'LSX-01',
    ngay_lam_viec: '2026-12-03',
    ca_lam_viec: '12C1',
    vai_tro: null,
    ma_nhan_su: 'NS001',
    ma_may: 'MAY01',
    may: 'Máy Đặc 1',
    thoi_gian_bat_dau: '06:00',
    thoi_gian_ket_thuc: '18:00',
    ghi_chu: null,
    removable: true
  });

  const taskExplicit = ops.toInsert.find(r => r.ma_may === 'SONG01' && r.ma_nhan_su === 'NS003');
  assert.equal(taskExplicit?.id_lenh_sx, null);
  assert.equal(taskExplicit?.thoi_gian_bat_dau, '08:00');
  assert.equal(taskExplicit?.thoi_gian_ket_thuc, '10:30');
  assert.equal(taskExplicit?.ghi_chu, 'Vệ sinh trục — Kiểm tra dầu');

  const taskFallback = ops.toInsert.find(r => r.ma_may === 'SONG01' && r.ma_nhan_su === 'NS001');
  assert.equal(taskFallback?.thoi_gian_bat_dau, '06:00');
  assert.equal(taskFallback?.thoi_gian_ket_thuc, '18:00');
  assert.equal(taskFallback?.ghi_chu, 'Thay dao cắt');

  // Verify empty time without shift setting becomes null, never ''
  const noShiftSettingsOps = buildPhanCongSyncOperations({
    planDate: '2026-12-03',
    currentLines: [{ nguon: 'lenh_sx', lenh_sx_id: 101, ma_lenh_sx: 'LSX-01', may: 'MAY01', ca: 'Ca tự do', nhan_su: 'NS001' }],
    existingRows: [],
    machines: MACHINES,
    staffCatalog: STAFF,
    shiftSettings: []
  });
  assert.equal(noShiftSettingsOps.toInsert[0]?.thoi_gian_bat_dau, null);
  assert.equal(noShiftSettingsOps.toInsert[0]?.thoi_gian_ket_thuc, null);
});

test('re-saving preserves existing vai_tro, custom shift times, and avoids duplicate or no-op updates', () => {
  const existingRows: ExistingPhanCongRow[] = [
    {
      id: 10,
      id_lenh_sx: 101,
      ma_lenh_sx: 'LSX-01',
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: 'Ca 12C1',
      vai_tro: 'Trưởng ca',
      ma_nhan_su: 'NS001',
      ma_may: 'MAY01',
      may: 'Máy Đặc 1',
      thoi_gian_bat_dau: '06:30:00',
      thoi_gian_ket_thuc: '17:45:00',
      ghi_chu: null,
      removable: false
    },
    {
      id: 11,
      id_lenh_sx: 101,
      ma_lenh_sx: 'LSX-01',
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: '12C2',
      vai_tro: 'Trộn',
      ma_nhan_su: 'NS002',
      ma_may: 'MAY01',
      may: 'Máy Đặc 1',
      thoi_gian_bat_dau: '18:00:00',
      thoi_gian_ket_thuc: '06:00:00',
      ghi_chu: null,
      removable: false
    }
  ];

  const ops = buildPhanCongSyncOperations({
    planDate: '2026-12-03',
    currentLines: [
      { nguon: 'lenh_sx', lenh_sx_id: 101, ma_lenh_sx: 'LSX-01', may: 'MAY01', ca: '12C1', nhan_su: 'NS001' },
      { nguon: 'lenh_sx', lenh_sx_id: 101, ma_lenh_sx: 'LSX-01', may: 'MAY01', ca: '12C2', nhan_su: 'NS002' }
    ],
    previousPlanDate: '2026-12-03',
    previousLines: [
      { nguon: 'lenh_sx', lenh_sx_id: 101, ma_lenh_sx: 'LSX-01', may: 'MAY01', ca: '12C1', nhan_su: 'NS001' },
      { nguon: 'lenh_sx', lenh_sx_id: 101, ma_lenh_sx: 'LSX-01', may: 'MAY01', ca: '12C2', nhan_su: 'NS002' }
    ],
    existingRows,
    machines: MACHINES,
    staffCatalog: STAFF,
    shiftSettings: SHIFT_SETTINGS
  });

  assert.equal(ops.toInsert.length, 0);
  assert.equal(ops.toUpdate.length, 0);
  assert.equal(ops.toDeleteIds.length, 0);

  // When order reference or note changes, update happens without touching vai_tro or custom times
  const opsUpdate = buildPhanCongSyncOperations({
    planDate: '2026-12-03',
    currentLines: [
      { nguon: 'lenh_sx', lenh_sx_id: 202, ma_lenh_sx: 'LSX-02', may: 'MAY01', ca: '12C1', nhan_su: 'NS001' }
    ],
    existingRows: [existingRows[0]],
    machines: MACHINES,
    staffCatalog: STAFF,
    shiftSettings: SHIFT_SETTINGS
  });

  assert.equal(opsUpdate.toInsert.length, 0);
  assert.equal(opsUpdate.toUpdate.length, 1);
  assert.deepEqual(opsUpdate.toUpdate[0], {
    id: '10',
    patch: { id_lenh_sx: 202, ma_lenh_sx: 'LSX-02' }
  });
  assert.equal('vai_tro' in opsUpdate.toUpdate[0].patch, false);
});

test('removing staff from plan deletes only previously synced plan rows, keeping manual, external, note, and other machine rows', () => {
  const existingRows: ExistingPhanCongRow[] = [
    // Previously synced from plan, now removed from plan -> DELETE
    {
      id: 1,
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: '12C1',
      ma_may: 'MAY01',
      ma_nhan_su: 'NS002',
      vai_tro: 'Trộn'
    },
    // Still in plan -> KEEP
    {
      id: 2,
      id_lenh_sx: 101,
      ma_lenh_sx: 'LSX-01',
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: '12C1',
      ma_may: 'MAY01',
      may: 'Máy Đặc 1',
      ma_nhan_su: 'NS001',
      vai_tro: 'Trưởng ca',
      thoi_gian_bat_dau: '06:00',
      thoi_gian_ket_thuc: '18:00'
    },
    // Added manually on schedule tab 3 (not in previousLines) -> KEEP
    {
      id: 3,
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: '12C1',
      ma_may: 'MAY01',
      ma_nhan_su: 'NS003',
      vai_tro: 'Ra Tấm'
    },
    // External hire -> KEEP even if listed before
    {
      id: 4,
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: '12C1',
      ma_may: 'MAY01',
      ma_nhan_su: '__THUE_NGOAI__Bác Tư'
    },
    // Different machine -> KEEP
    {
      id: 5,
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: '12C1',
      ma_may: 'SONG01',
      ma_nhan_su: 'NS002'
    },
    // Cell note and general note rows -> KEEP
    {
      id: 6,
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: '12C1',
      ma_may: 'MAY01',
      ma_nhan_su: SCHEDULE_NOTE_MARKER,
      ghi_chu: 'Lưu ý máy'
    },
    {
      id: 7,
      ngay_lam_viec: '2026-12-03',
      ma_lenh_sx: GENERAL_SCHEDULE_NOTE_MARKER,
      ma_nhan_su: SCHEDULE_NOTE_MARKER,
      ghi_chu: 'Ghi chú chung'
    }
  ];

  const ops = buildPhanCongSyncOperations({
    planDate: '2026-12-03',
    currentLines: [
      { nguon: 'lenh_sx', lenh_sx_id: 101, ma_lenh_sx: 'LSX-01', may: 'MAY01', ca: '12C1', nhan_su: 'NS001' }
    ],
    previousPlanDate: '2026-12-03',
    previousLines: [
      {
        nguon: 'lenh_sx',
        lenh_sx_id: 101,
        ma_lenh_sx: 'LSX-01',
        may: 'MAY01',
        ca: '12C1',
        nhan_su: 'NS001, NS002, __THUE_NGOAI__Bác Tư'
      }
    ],
    existingRows,
    machines: MACHINES,
    staffCatalog: STAFF,
    shiftSettings: SHIFT_SETTINGS
  });

  assert.deepEqual(ops.toDeleteIds, ['1']);
  assert.equal(ops.toInsert.length, 0);
  assert.equal(ops.toUpdate.length, 0);
});

test('changing planDate deletes previously synced rows on old date, inserts on new date, and keeps manual rows on old date', () => {
  const previousLines: SyncPlanLineInput[] = [
    { nguon: 'lenh_sx', lenh_sx_id: 101, ma_lenh_sx: 'LSX-01', may: 'MAY01', ca: '12C1', nhan_su: 'NS001' }
  ];
  const existingRows: ExistingPhanCongRow[] = [
    {
      id: 21,
      id_lenh_sx: 101,
      ma_lenh_sx: 'LSX-01',
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: '12C1',
      ma_may: 'MAY01',
      ma_nhan_su: 'NS001'
    },
    {
      id: 22,
      ngay_lam_viec: '2026-12-03',
      ca_lam_viec: '12C1',
      ma_may: 'MAY01',
      ma_nhan_su: 'NS003',
      vai_tro: 'Trộn'
    }
  ];

  const ops = buildPhanCongSyncOperations({
    planDate: '2026-12-04',
    currentLines: previousLines,
    previousPlanDate: '2026-12-03',
    previousLines,
    existingRows,
    machines: MACHINES,
    staffCatalog: STAFF,
    shiftSettings: SHIFT_SETTINGS
  });

  assert.deepEqual(ops.toDeleteIds, ['21']);
  assert.equal(ops.toInsert.length, 1);
  assert.equal(ops.toInsert[0]?.ngay_lam_viec, '2026-12-04');
  assert.equal(ops.toInsert[0]?.ma_nhan_su, 'NS001');
  assert.equal(ops.toUpdate.length, 0);
});

test('same worker appearing in both lenh_sx and ke_hoach_cv on the same date, machine, and shift merges into a single row', () => {
  const entries = extractDesiredPhanCongEntries({
    planDate: '2026-12-03',
    lines: [
      {
        nguon: 'lenh_sx',
        lenh_sx_id: 101,
        ma_lenh_sx: 'LSX-01',
        may: 'MAY01',
        ca: '12C1',
        nhan_su: 'NS001'
      },
      {
        nguon: 'ke_hoach_cv',
        may: 'Máy Đặc 1',
        ca: 'Ca 12C1',
        chi_tiet_cong_viec: [
          {
            id: 'c1',
            staff: 'Nguyễn Văn An',
            description: 'Kiểm tra đầu ca',
            startTime: '06:15',
            endTime: '07:00',
            note: ''
          }
        ]
      }
    ],
    machines: MACHINES,
    staffCatalog: STAFF,
    shiftSettings: SHIFT_SETTINGS
  });

  assert.equal(entries.length, 1);
  assert.equal(entries[0]?.id_lenh_sx, 101);
  assert.equal(entries[0]?.ma_lenh_sx, 'LSX-01');
  assert.equal(entries[0]?.ghi_chu, 'Kiểm tra đầu ca');
  assert.equal(entries[0]?.explicitStart, '06:15');
  assert.equal(entries[0]?.explicitEnd, '07:00');
});
