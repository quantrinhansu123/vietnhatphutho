import { expect, test, type Page } from '@playwright/test';

const APP = process.env.SLIP_COLUMNS_APP || 'http://127.0.0.1:5173';
const SHOTS = process.env.SLIP_COLUMNS_SHOTS;

/** Mọi /api đều giả, không chạm dữ liệu thật. */
async function prepare(page: Page, path: string) {
  await page.addInitScript(() => localStorage.setItem('vietnhat_auth_user_v1', JSON.stringify({
    id: 'test', username: 'test', name: 'Kiểm thử', role: 'admin', fullAccess: true
  })));
  await page.route('**/api/**', async route => {
    const { pathname } = new URL(route.request().url());
    let body: unknown = {};
    if (pathname === '/api/quan-ly-kho') {
      const items = [
        { id: '1', ten_kho: 'Kho thành phẩm', ma_kho: 'kho_thanh_pham', trang_thai: 'Hoạt động' },
        { id: '2', ten_kho: 'Kho NVL chính', ma_kho: 'kho_nvl', trang_thai: 'Hoạt động' }
      ];
      body = { records: items };
    } else if (['/api/nhan-su', '/api/khach-hang'].includes(pathname)) body = [];
    await route.fulfill({ json: body });
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${APP}${path}`);
  return errors;
}

const openPanel = async (page: Page) => {
  await page.getByRole('button', { name: 'Tùy chỉnh giao diện' }).click();
  return page.getByRole('dialog', { name: 'Tùy chỉnh giao diện' });
};
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const header = (page: Page, col: string) => page.locator(`span[data-col="${col}"]`);

for (const type of ['Nhập kho', 'Xuất kho']) {
  test(`phiếu thành phẩm ${type}: ẩn, đổi tên, độ rộng, cố định, thứ tự, giữ sau khi tải lại`, async ({ page }) => {
    const errors = await prepare(page, '/phieu-xuat-nhap-kho');
    const chooseSlip = async () => {
      await page.getByRole('button', { name: type, exact: true }).first().click();
      await page.getByText('-- Chọn tên kho --').click();
      await page.getByText('Kho thành phẩm', { exact: true }).last().click();
      await expect(header(page, 'm_dai')).toBeVisible();
    };
    await chooseSlip();
    await expect(header(page, 'm2')).toBeVisible();
    await shot(page, `${type}-goc`);

    const panel = await openPanel(page);
    await expect(panel.getByLabel('Hiện cột m²')).toBeChecked();
    await expect(panel.getByLabel(/^Hiện cột SL thực/)).toBeDisabled();
    await panel.getByLabel('Hiện cột m²').uncheck();
    await panel.getByLabel('Tên hiển thị của cột Tên sản xuất').fill('Tên hàng');
    await panel.getByLabel('Độ rộng cột Tên sản xuất').fill('500');
    await panel.getByLabel('Cố định cột Tên sản xuất').check();
    for (let i = 0; i < 20; i += 1) {
      const up = panel.getByRole('button', { name: 'Đưa cột Thành tiền lên' });
      if (await up.isDisabled()) break;
      await up.click();
    }
    await shot(page, `${type}-bang`);
    await panel.getByRole('button', { name: 'Lưu', exact: true }).click();

    const check = async () => {
      await expect(header(page, 'm2')).toHaveCount(0);
      await expect(page.locator('input[data-col="m2"]')).toHaveCount(0);
      await expect(header(page, 'ten')).toHaveText('Tên hàng');
      const boxes = await Promise.all(['stt', 'ten', 'thanh_tien', 'ma'].map(col => header(page, col).boundingBox()));
      expect(boxes.map(box => box!.x)).toEqual([...boxes.map(box => box!.x)].sort((a, b) => a - b));
      expect(Math.round(boxes[1]!.width)).toBe(500);
      // Ô dòng hàng thẳng với tiêu đề.
      const cell = await page.locator('div[data-col="ten"]').first().boundingBox();
      expect(Math.abs(cell!.x - boxes[1]!.x)).toBeLessThan(1.5);
    };
    await check();

    const scroller = page.locator('div.md\\:overflow-x-auto').filter({ has: header(page, 'ten') });
    const before = (await header(page, 'ten').boundingBox())!.x;
    await scroller.evaluate(node => { node.scrollLeft = 300; });
    const scrolled = await scroller.evaluate(node => node.scrollLeft);
    expect(scrolled).toBeGreaterThan(50);
    expect(Math.abs((await header(page, 'ten').boundingBox())!.x - before)).toBeLessThan(10);
    await shot(page, `${type}-sau`);

    // Gõ vẫn giữ focus trong ô (ô không bị dựng lại mỗi lần vẽ).
    const name = page.locator('div[data-col="ten"] textarea').first();
    await name.click();
    await page.keyboard.type('Tấm nhựa');
    await expect(name).toHaveValue('Tấm nhựa');

    await page.reload();
    await chooseSlip();
    await check();
    await (await openPanel(page)).getByRole('button', { name: 'Lấy lại mặc định' }).click();
    await expect(header(page, 'm2')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('phiếu nhập xuất tổng hợp: tùy chỉnh lưới nhập và lưới xuất', async ({ page }) => {
  const errors = await prepare(page, '/phieu-nhap-xuat-tong-hop');
  for (const mode of ['nhap', 'xuat'] as const) {
    await page.getByRole('button', { name: mode === 'nhap' ? 'Phiếu nhập' : 'Phiếu xuất', exact: true }).click();
    await expect(header(page, 'kg')).toBeVisible();
    await shot(page, `tong-hop-${mode}-goc`);
    const panel = await openPanel(page);
    await panel.getByLabel(mode === 'nhap' ? 'Hiện cột Kg' : 'Hiện cột Quy đổi KG').uncheck();
    await panel.getByLabel('Cố định cột Tên sản xuất').check();
    await panel.getByLabel('Độ rộng cột Tên sản xuất').fill('400');
    await panel.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(header(page, 'kg')).toHaveCount(0);
    expect(Math.round((await header(page, 'ten_sx').boundingBox())!.width)).toBe(400);
    await shot(page, `tong-hop-${mode}-sau`);
  }
  expect(errors).toEqual([]);
});
