import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as scope from '../../src/utils/orderScope';
import * as productionNames from '../../src/utils/productProductionName';
import {getOrderProductLines, parseOrderProductsFromRecord, type OrderRow} from '../../src/features/_shared/orderRecordHelpers';

const server=readFileSync('server.ts','utf8');
const ast=ts.createSourceFile('server.ts',server,ts.ScriptTarget.Latest,true);
const names=new Set(['parseOrderBody','parseOrderProductsInput','parseOrderQuantity','pickRowField','normalizeOrderProductStt']);
const code=ast.statements.filter(n=>ts.isFunctionDeclaration(n)&&n.name&&names.has(n.name.text)).map(n=>n.getText(ast)).join('\n');
const context=vm.createContext({...scope,...productionNames,
 isRetailCutOrderTypeServer:scope.isRetailCutOrderType,
 isRegionQuantityOrderTypeServer:()=>false,
 isCutLikeOrderTypeServer:(type:string)=>scope.isRetailCutOrderType(type)||scope.isSouthOrderType(type),
 resolveStoredOrderProductionName:(name:string)=>name,
 buildSouthTemSuffixServer:()=>'',
 detectOrderLineWidthMismatchServer:()=>null
});
vm.runInContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
const product=(customer?:string)=>({ma_sp:'SP1',ten_sp:'SP',ten_san_xuat:'SP - 2m',don_vi:'Tấm',so_luong:1,dai_m:2,...(customer===undefined?{}:{khach_hang:customer,khach_hang_id:'kh-'+customer})});
const body=(orderType:string,products:unknown[])=>({orderCode:'DH-TEST',orderType,products});

for(const type of ['Đơn cắt lẻ miền Bắc','Đơn cắt lẻ miền Nam','Đơn cắt lẻ']){
 test(`${type}: mỗi sản phẩm giữ khách riêng, không lấy khách chung`,()=>{
  const result=context.parseOrderBody({...body(type,[product('Anh A'),product('Chị B')]),customer:'Khách chung sai'});
  assert.equal(result.error,undefined);
  assert.equal(result.record.san_pham[0].khach_hang,'Anh A');
  assert.equal(result.record.san_pham[1].khach_hang,'Chị B');
  assert.equal(result.record.san_pham[1].khach_hang_id,'kh-Chị B');
  assert.equal(result.record.khach_hang,'Anh A / Chị B');
  const again=context.parseOrderBody(body(type,result.record.san_pham));
  assert.equal(again.record.san_pham[1].khach_hang,'Chị B');
 });
 test(`${type}: thiếu khách ở một dòng thì chặn lưu kể cả đã có khách chung`,()=>{
  const result=context.parseOrderBody({...body(type,[product('Anh A'),product()]),customer:'Khách chung'});
  assert.match(result.error,/khách hàng.*dòng 2/iu);
 });
}
test('đơn thường vẫn dùng khách hàng chung',()=>{
 const result=context.parseOrderBody({...body('Đơn bán',[product()]),customer:'Khách cũ'});
 assert.equal(result.record.khach_hang,'Khách cũ');
});
test('đọc lại và sắp xếp vẫn giữ khách đúng dòng sản phẩm',()=>{
 const products=parseOrderProductsFromRecord({san_pham:[{...product('Chị B'),stt:2},{...product('Anh A'),stt:1}]});
 const lines=getOrderProductLines({orderType:'Đơn cắt lẻ miền Bắc',customer:'Tổng hợp',products} as OrderRow);
 assert.equal(lines[0].customer,'Anh A');assert.equal(lines[1].customer,'Chị B');
});
test('đơn cắt lẻ cũ: chỉ dòng thiếu khách mới dùng khách chung, không sửa dữ liệu gốc',()=>{
 const products=parseOrderProductsFromRecord({san_pham:[product(),product('Khách riêng')]});
 const lines=getOrderProductLines({orderType:'Đơn cắt lẻ miền Bắc',customer:'Khách cũ',products} as OrderRow);
 assert.equal(lines[0].customer,'Khách cũ');assert.equal(lines[1].customer,'Khách riêng');assert.equal(products[0].customer,undefined);
});
