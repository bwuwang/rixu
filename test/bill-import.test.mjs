import test from "node:test";
import assert from "node:assert/strict";
import { zipSync,strToU8 } from "fflate";
import { readBill, confirmedRows, prepareImport, receiptBatch, imageAmount } from "../public/bill-import.mjs";
import { workbook,toCSV } from "../public/ledger-data.mjs";
import { activeBook } from "../src/finance.mjs";
import { applyAction,createInitialState } from "../src/domain.mjs";

const day="2026-12-13";
const headers=["当前状态","交易时间","收 / 支","金额\n（元）","交易类型","交易对方","商品","支付方式","交易单号","商户单号","备注"];
const row=["支付成功","2026/12/10 8:12:30","支出","￥1,290.8","商户消费","甲方测试","商品测试","银行卡尾号8888","订单测试","商户测试","隐私备注"];
const table=[["微信支付账单明细"],["昵称测试"],["汇总：1234"],headers,row,headers,
  ["支付成功","2026-12-10 08:31","支出","1290.80","公交乘车"],
  ["交易失败","2026-12-10 08:32","支出","888","消费"],
  ["退款成功","2026-12-10 08:33","收入","25.51","退款"],
  ["交易成功","2026-12-10 08:34","/","30","零钱提现"]];
function fixture(date1904=false){
  const strings=[...new Set(table.flat().concat("44500.25"))];
  const xml=table.map((r,i)=>`<row>${r.map((cell,c)=>{
    if(i===4&&c===1)return `<c r="B5"><v>${date1904?43038.25:44500.25}</v></c>`;
    return `<c t="s" r="${String.fromCharCode(65+c)}${i+1}"><v>${strings.indexOf(cell)}</v></c>`;
  }).join("")}</row>`).join("");
  return zipSync({"xl/workbook.xml":strToU8(`<workbook><workbookPr date1904="${date1904?1:0}"/></workbook>`),
    "xl/sharedStrings.xml":strToU8(`<sst>${strings.map(s=>`<si><t>${s}</t></si>`).join("")}</sst>`),
    "xl/worksheets/sheet1.xml":strToU8("<worksheet><sheetData>"+xml+"</sheetData></worksheet>")});
}
test("合成微信 Excel，乱序、共享字符串、重复表头、两种 Excel 日期基准与状态分流",()=>{
  const state=createInitialState(day),book=activeBook(state);
  const batch=readBill(fixture(),book);
  assert.deepEqual(readBill(fixture(true),book),batch);
  assert.equal(batch.wx,true);
  assert.equal(batch.rows[0].date,"2021-10-31");
  assert.equal(batch.rows[0].time,"06:00");
  assert.equal(batch.rows[0].cents,129080);
  assert.equal(batch.rows[0].accountId,"wx");
  assert.equal(batch.rows.length,3);
  assert.equal(batch.rows[1].kind,"公共交通");
  assert.equal(batch.rows[2].selected,false);
  assert.equal(batch.invalidRows,1);
  assert.equal(batch.neutral,1);
  assert.doesNotMatch(JSON.stringify(batch),/测试|隐私|8888|商户|零钱|消费/);
  assert.throws(()=>confirmedRows(batch,book),/待分类/);
  for(const r of batch.rows.slice(0,2))r.category="交通";
  assert.throws(()=>confirmedRows(batch,{...book,id:"other"}),/切换/);
  const rows=confirmedRows(batch,book);
  const count=state.ledger.length;
  for(let i=0;i<2;i++)applyAction(state,{type:"ledger.import",bookId:book.id,rows},{day});
  assert.equal(state.ledger.length,count+2);
  assert.doesNotMatch(JSON.stringify(state.ledger),/测试|隐私|8888|商户/);
});
test("微信 CSV 与普通 Excel 文本日期，原始内容不进入候选",async()=>{
  const book=activeBook(createInitialState(day));
  const batch=readBill(strToU8(toCSV(table)),book);
  assert.equal(batch.rows[0].time,"08:12");
  assert.equal(batch.rows[0].date,"2026-12-10");
  const sample=workbook([["日期","时间","收支","分类","金额","账户","备注"],[day,"13:20","收入","工资","38.20","现金","不保留"]]);
  const original=readBill(new Uint8Array(await sample.arrayBuffer()),book);
  assert.equal(original.rows[0].cents,3820);
  assert.equal(original.rows[0].category,"工资");
  assert.doesNotMatch(JSON.stringify(original),/不保留/);
});
test("拒绝非表格、宏和损坏文件，不在报错中包含原文",()=>{
  const book=activeBook(createInitialState(day));
  for(const bytes of [strToU8("姓名不应显示"),new Uint8Array([80,75,1]),zipSync({"xl/vbaProject.bin":strToU8("bad")})])
    assert.throws(()=>readBill(bytes,book),err=>!err.message.includes("姓名"));
});

test("图片识别分离交易与标识，日期时间相邻时也能解析，未勾选不能入账",()=>{
  const book=activeBook(createInitialState(day));
  const batch=receiptBatch({confidence:80,text:"微 信 文付\n商户隐私甲\n餐饮 美食\n文 出 关 28.50\n交易单号 1000000012\n交易 时 间 2026-12-13 12:30"},book);
  assert.deepEqual(batch.rows.map(r=>[r.date,r.time,r.accountId,r.cents,r.category,r.direction,r.selected]),
    [[day,"12:30","wx",2850,"餐饮","expense",false]]);
  assert.doesNotMatch(JSON.stringify(batch),/隐私甲|1000000012/);
  assert.throws(()=>confirmedRows(batch,book),/选择/);
  batch.rows[0].selected=true;
  batch.rows[0].cents=imageAmount("22.06");
  assert.equal(confirmedRows(batch,book)[0].cents,2206);
  for(const invalid of ["1.001","-25","1e4","1+2","10000000","¥20"])assert.equal(imageAmount(invalid),0);
});

test("多笔截图不把余额和合计当流水，方向不明、缺日期和失败交易均不能直接入账",()=>{
  const book=activeBook(createInitialState(day));
  const batch=receiptBatch({confidence:59,text:"2026年12月13日\n09:20 地铁 -3.00\n12:30 午餐 -28.50\n16:30 工资 +501.20\n合计 532.70\n余额 888.88"},book);
  assert.deepEqual(batch.rows.map(r=>[r.date,r.time,r.cents,r.category]),[
    [day,"09:20",300,"交通"],[day,"12:30",2850,"餐饮"],[day,"16:30",50120,"工资"]]);
  assert.ok(batch.uncertain);
  assert.ok(batch.rows.every(r=>!r.selected));
  const unknown=receiptBatch({text:"金额 ¥41.50",confidence:88},book);
  unknown.rows[0].selected=true;
  assert.throws(()=>confirmedRows(unknown,book),/补全/);
  assert.throws(()=>receiptBatch({text:"交易失败\n2026-12-13\n-50.00"},book),/未完成/);
  assert.throws(()=>receiptBatch({text:"只是一张图片"},book),/清晰/);
});

test("支付宝账单与本地历史、文件内重复均在写入前标记，其他账本和已撤销的记录不影响本次",()=>{
  const state=createInitialState(day),book=activeBook(state);
  const data=strToU8("交易时间,交易分类,交易对方,收/支,金额,交易状态\n"+
    "2026-12-13 12:30,餐饮美食,隐私,支出,36.80,交易成功\n".repeat(2)+
    "2026-12-13 15:00,交通出行,商户,支出,3.00,交易成功");
  const old={bookId:book.id,date:day,time:"12:30",direction:"expense",accountId:"ali",cents:3680};
  const first=prepareImport(readBill(data,book),book,[{...old,bookId:"elsewhere"},{...old,voided:true}]);
  assert.equal(first.ali,true);
  assert.deepEqual(first.rows.map(r=>[r.accountId,r.duplicate,r.category,r.selected]),
    [["ali",false,"餐饮",true],["ali",true,"餐饮",false],["ali",false,"交通",true]]);
  assert.doesNotMatch(JSON.stringify(first),/隐私|商户/);
  const next=prepareImport(readBill(data,book),book,[old]);
  assert.deepEqual(next.rows.map(r=>r.selected),[false,false,true]);
  assert.throws(()=>confirmedRows(next,{...book,id:"other"}),/切换/);
});
