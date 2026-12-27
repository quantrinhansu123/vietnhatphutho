import { formatNumber } from '../utils';
import { formatShippingQuantity } from '../features/lenh-xuat-hang/quantity';
import type { ShippingOrder, ShippingOrderLine } from '../features/lenh-xuat-hang';
import './ShippingWarehouseExportPrintSheet.css';

type WarehouseCustomer = {
  ten_khach_hang: string;
  dia_chi_giao: string;
  so_dien_thoai: string;
  nhan_vien: string;
  ghi_chu: string;
  chi_tiet: ShippingOrderLine[];
};

const productsPerPage = 12;
const signatureLabels = ['GIÁM ĐỐC', 'THỦ KHO', 'ĐIỀU PHỐI', 'LÁI XE', 'BẢO VỆ'];

function productKey(line: ShippingOrderLine) {
  return String(line.ma_sp || '').replace(/\s+/g, '').toUpperCase();
}

function WarehouseExportOrder({ order, customers }: { order: ShippingOrder; customers: WarehouseCustomer[] }) {
  const totals = new Map<string, number>();
  const rows = customers.map(customer => {
    const quantities = new Map<string, number>();
    let amount = 0;
    for (const line of customer.chi_tiet) {
      const key = productKey(line);
      if (!key) continue;
      const quantity = Number(line.so_luong) || 0;
      quantities.set(key, (quantities.get(key) ?? 0) + quantity);
      totals.set(key, (totals.get(key) ?? 0) + quantity);
      amount += Number(line.tong_tien) || 0;
    }
    return { customer, quantities, amount };
  });

  const productCodes = [...totals.keys()];
  const pageCount = Math.max(1, Math.ceil(productCodes.length / productsPerPage));
  const date = order.ngay_xuat.slice(0, 10).split('-').reverse().join('/');
  const totalAmount = rows.reduce((sum, row) => sum + row.amount, 0);

  return Array.from({ length: pageCount }, (_, pageIndex) => {
    const codes = productCodes.slice(pageIndex * productsPerPage, (pageIndex + 1) * productsPerPage);
    const isLastProductGroup = pageIndex === pageCount - 1;
    return (
      <section className="warehouse-export-page" key={pageIndex}>
        <header className="warehouse-export-heading">
          <h1>LỆNH XUẤT HÀNG KIÊM PHIẾU XUẤT KHO</h1>
          <p>TỔNG ĐƠN HÀNG NGÀY {date}</p>
          <p>Số phiếu: {order.ma_lenh}{order.bsx ? ` · BSX: ${order.bsx}` : ''}</p>
          {pageCount > 1 && <p>Nhóm mặt hàng {pageIndex + 1}/{pageCount}</p>}
        </header>
        <table>
          <colgroup>
            <col style={{ width: '7mm' }} />
            <col style={{ width: '43mm' }} />
            <col style={{ width: '23mm' }} />
            <col style={{ width: '16mm' }} />
            {codes.map(code => <col key={code} />)}
            <col style={{ width: '21mm' }} />
            <col style={{ width: '23mm' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">STT</th>
              <th scope="col">Địa chỉ</th>
              <th scope="col">SĐT</th>
              <th scope="col">NVQL</th>
              {codes.map(code => (
                <th scope="col" key={code}>{code}</th>
              ))}
              <th scope="col">Ghi chú</th>
              <th scope="col">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ customer, quantities, amount }, rowIndex) => (
              <tr key={rowIndex}>
                <td>{rowIndex + 1}</td>
                <td className="warehouse-export-text">
                  <strong>{customer.ten_khach_hang}</strong>
                  <div>{customer.dia_chi_giao}</div>
                </td>
                <td>{customer.so_dien_thoai}</td>
                <td>{customer.nhan_vien}</td>
                {codes.map(code => (
                  <td key={code}>{quantities.has(code) ? formatShippingQuantity(quantities.get(code) ?? 0) : ''}</td>
                ))}
                <td className="warehouse-export-text">{customer.ghi_chu}</td>
                <td className="warehouse-export-amount">{isLastProductGroup && amount ? formatNumber(amount, 0) : ''}</td>
              </tr>
            ))}
            <tr className="warehouse-export-total">
              <th scope="row" colSpan={4}>Tổng số lượng</th>
              {codes.map(code => <td key={code}>{formatShippingQuantity(totals.get(code) ?? 0)}</td>)}
              <td />
              <td className="warehouse-export-amount">{isLastProductGroup ? formatNumber(totalAmount, 0) : ''}</td>
            </tr>
          </tbody>
        </table>
        {isLastProductGroup && (
          <section className="warehouse-export-signatures">
            {signatureLabels.map(label => (
              <div key={label}>
                <strong>{label}</strong>
                <div>(Ký, ghi rõ họ tên)</div>
              </div>
            ))}
          </section>
        )}
      </section>
    );
  });
}

export function ShippingWarehouseExportPrintSheet({ orders, getCustomers }: {
  orders: ShippingOrder[];
  getCustomers: (order: ShippingOrder) => WarehouseCustomer[];
}) {
  return (
    <div className="warehouse-export-print-batch" aria-hidden="true">
      {orders.map(order => <WarehouseExportOrder key={order.id} order={order} customers={getCustomers(order)} />)}
    </div>
  );
}
