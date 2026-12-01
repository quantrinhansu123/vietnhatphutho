import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAnnotationPersistence,
  createRegionNote,
  normalizeRegion,
  withUpdatedRegionNotes
} from '../../src/features/ban-giao-shared/annotations';

test('each ban-giao menu keeps its own storage key and multi-note regions', () => {
  const memory = new Map<string, string>();
  const original = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
      removeItem: (key: string) => {
        memory.delete(key);
      }
    }
  });

  try {
    const lenh = createAnnotationPersistence('ban-giao-lenh-sx-annotations-v1');
    const khcv = createAnnotationPersistence('ban-giao-ke-hoach-cv-annotations-v1');

    const region = normalizeRegion({
      id: 'rg-1',
      kind: 'region',
      x: 1,
      y: 2,
      w: 10,
      h: 10,
      title: 'Vùng 1',
      note: 'Ghi chú cũ lệnh SX'
    })!;
    const next = withUpdatedRegionNotes(region, [
      ...region.notes,
      createRegionNote({ title: 'Ghi chú 2', note: 'Thêm mới không ghi đè' })
    ]);
    assert.equal(next.notes.length, 2);
    assert.equal(next.notes[0].note, 'Ghi chú cũ lệnh SX');

    lenh.saveAnnotations({ regions: [next], elements: [] });
    khcv.saveAnnotations({
      regions: [
        normalizeRegion({
          id: 'rg-kh',
          kind: 'region',
          x: 3,
          y: 4,
          w: 5,
          h: 6,
          title: 'Vùng CV',
          note: 'Ghi chú CV'
        })!
      ],
      elements: []
    });

    assert.notEqual(
      memory.get('ban-giao-lenh-sx-annotations-v1'),
      memory.get('ban-giao-ke-hoach-cv-annotations-v1')
    );
    assert.equal(lenh.loadAnnotations().regions[0].notes.length, 2);
    assert.equal(khcv.loadAnnotations().regions[0].notes[0].note, 'Ghi chú CV');
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: original
    });
  }
});
