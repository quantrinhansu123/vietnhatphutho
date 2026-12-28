import assert from 'node:assert/strict';
import test from 'node:test';
import { laMaHat } from './maHat';

test('chỉ nhận mã tổng MN03, MN04, MN06', () => {
  for (const groupCode of ['MN03', 'MN04', 'MN06', ' mn 06 ']) assert.equal(laMaHat({ groupCode }), true, groupCode);
  for (const groupCode of ['MN01', 'MN02', 'MN05', 'NNS', 'SX03-D', 'HM01', 'MN030', '', undefined]) {
    assert.equal(laMaHat({ groupCode }), false, String(groupCode));
  }
});
