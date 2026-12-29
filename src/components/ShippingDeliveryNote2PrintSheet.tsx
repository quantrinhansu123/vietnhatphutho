import { formatShippingQuantity } from '../features/lenh-xuat-hang/quantity';
import type { ShippingOrder, ShippingOrderLine } from '../features/lenh-xuat-hang';
import './ShippingWarehouseExportPrintSheet.css';

type DeliveryCustomer = {
  ten_khach_hang: string;
  dia_chi_giao: string;
  nhan_vien: string;
  chi_tiet: ShippingOrderLine[];
};

const productsPerPage = 12;
const signatureLabels = ['GIÁM ĐỐC', 'THỦ KHO', 'ĐIỀU PHỐI', 'LÁI XE', 'BẢO VỆ'];

/** Cột Địa chỉ của mẫu 2: tên khách hàng + địa chỉ giao trên cùng một ô. */
export function customerAddressLabel(customer: Pick<DeliveryCustomer, 'ten_khach_hang' | 'dia_chi_giao'>) {
  return [customer.ten_khach_hang, customer.dia_chi_giao]
    .map(value => String(value || '').trim())
    .filter(Boolean)
    .join(' - ');
}

/** Ma trận khách × mặt hàng; dòng chưa có mã SP vẫn được tính theo tên. */
export function buildDeliveryNote2(customers: DeliveryCustomer[]) {
  const products = new Map<string, { name: string; total: number }>();
  const rows = customers.map(customer => {
    const quantities = new Map<string, number>();
    for (const line of customer.chi_tiet) {
      const code = String(line.ma_sp || '').trim();
      const name = String(line.ten_sp || '').trim();
      const key = (code || name).replace(/\s+/g, '').toUpperCase();
      if (!key) continue;
      const quantity = Number(line.so_luong) || 0;
      const product = products.get(key) ?? { name: name || code, total: 0 };
      product.total += quantity;
      products.set(key, product);
      quantities.set(key, (quantities.get(key) ?? 0) + quantity);
    }
    return { address: customerAddressLabel(customer), staff: String(customer.nhan_vien || '').trim(), quantities };
  });
  return { rows, products: [...products].map(([key, product]) => ({ key, ...product })) };
}

function DeliveryNote2({ order, customers }: { order: ShippingOrder; customers: DeliveryCustomer[] }) {
  const { rows, products } = buildDeliveryNote2(customers);
  const pageCount = Math.max(1, Math.ceil(products.length / productsPerPage));
  // Chia đều cột giữa các trang để trang cuối không chỉ có 1 cột rộng.
  const perPage = Math.ceil(products.length / pageCount);
  const date = order.ngay_xuat.slice(0, 10).split('-').reverse().join('/');

  return Array.from({ length: pageCount }, (_, pageIndex) => {
    const columns = products.slice(pageIndex * perPage, (pageIndex + 1) * perPage);
    return (
      <section className="warehouse-export-page delivery-note-2-page" key={pageIndex}>
        <header className="warehouse-export-heading">
          <h1>LỆNH XUẤT HÀNG KIÊM PHIẾU XUẤT KHO</h1>
          <p>TỔNG ĐƠN HÀNG NGÀY {date} &emsp;&emsp; Số phiếu: {order.ma_lenh}</p>
          {pageCount > 1 && <p>Nhóm mặt hàng {pageIndex + 1}/{pageCount}</p>}
        </header>
        <table>
          <colgroup>
            <col style={{ width: '8mm' }} />
            <col style={{ width: '48mm' }} />
            <col style={{ width: '17mm' }} />
            {columns.map(product => <col key={product.key} />)}
          </colgroup>
          <thead>
            <tr>
              <th scope="col">STT</th>
              <th scope="col">Địa chỉ</th>
              <th scope="col">NVQL</th>
              {columns.map(product => <th scope="col" key={product.key}>{product.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td>{rowIndex + 1}</td>
                <td><strong>{row.address}</strong></td>
                <td>{row.staff}</td>
                {columns.map(({ key }) => (
                  <td className="delivery-note-2-quantity" key={key}>
                    {row.quantities.has(key) ? formatShippingQuantity(row.quantities.get(key) ?? 0) : ''}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="warehouse-export-total">
              <td />
              <td>Tổng số lượng</td>
              <td>-</td>
              {columns.map(({ key, total }) => (
                <td className="delivery-note-2-quantity" key={key}>{formatShippingQuantity(total)}</td>
              ))}
            </tr>
          </tbody>
        </table>
        {pageIndex === pageCount - 1 && (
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

/** Phiếu giao hàng kiêm phiếu xuất kho (mẫu 2): A4 ngang, mỗi lệnh một phiếu, không in giá. */
export function ShippingDeliveryNote2PrintSheet({ orders, getCustomers }: {
  orders: ShippingOrder[];
  getCustomers: (order: ShippingOrder) => DeliveryCustomer[];
}) {
  return (
    <div className="warehouse-export-print-batch" aria-hidden="true">
      {orders.map(order => <DeliveryNote2 key={order.id} order={order} customers={getCustomers(order)} />)}
    </div>
  );
}
