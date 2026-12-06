import {expect,test} from '@playwright/test';

test('đơn cắt lẻ chọn khách riêng từng sản phẩm, sao chép không ràng buộc hai ô khách',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('vietnhat_auth_user_v1',JSON.stringify({id:'test',username:'test',name:'Kiểm thử',role:'admin',fullAccess:true})));
 await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url());
  let body:unknown={};
  if(url.pathname==='/api/khach-hang')body={customers:[{id:'kh-a',ma_khach_hang:'KH-A',ten_khach_hang:'Khách A'},{id:'kh-b',ma_khach_hang:'KH-B',ten_khach_hang:'Khách B'}]};
  else if(url.pathname==='/api/don-hang')body={orders:[]};
  else if(url.pathname==='/api/san-pham')body={products:[],sourceTables:['san_pham_mb']};
  else if(url.pathname==='/api/bang-quy-doi-san-pham')body={items:[]};
  else if(url.pathname==='/api/nhan-su')body=[];
  await route.fulfill({json:body});
 });
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/don-hang');
 await page.getByRole('button',{name:'Thêm mới',exact:true}).click();
 await page.getByText('Loại đơn',{exact:true}).locator('..').getByRole('button').click();
 await page.getByRole('button',{name:'Đơn cắt lẻ miền Bắc',exact:true}).click();
 const customers=page.locator('select').filter({has:page.locator('option[value="Khách A"]')});
 await expect(customers).toHaveCount(1);
 await customers.first().selectOption('Khách A',{force:true});
 await page.getByRole('button',{name:'Nhân bản dòng bên dưới',exact:true}).first().click();
 await expect(customers).toHaveCount(2);
 await expect(customers.nth(1)).toHaveValue('Khách A');
 await customers.nth(1).selectOption('Khách B',{force:true});
 await expect(customers.first()).toHaveValue('Khách A');
 await expect(customers.nth(1)).toHaveValue('Khách B');
 await expect(page.getByText('Khách hàng *',{exact:true})).toHaveCount(2);
 expect(errors).toEqual([]);
});
