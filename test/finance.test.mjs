import test from "node:test";
import assert from "node:assert/strict";
import {createInitialState, upgradeWorkspace, draftLedger, applyAction} from "../src/domain.mjs";
import {activeBook, inBook, categoryList, bookBalances, bookTotals, periodFor, reportRange, advanceRule} from "../src/finance.mjs";
import {calculateAmount, keyInput, tableData, toCSV, fromCSV, workbook, sealBook, unsealBook} from "../public/ledger-data.mjs";
import {monthDates,monthMove,habitSymbol} from "../public/pickers.mjs";
import {patternDigest} from "../public/ledger-lock.mjs";

const day = "2026-01-31";
function fixture() {
  const state=createInitialState(day);
  state.ledger=[];
  const run=(op,input={},on=day)=>applyAction(state,{...input,type:"ledger."+op},{day:on});
  return {state,run,book:activeBook(state)};
}
const meal={direction:"expense",title:"午饭",category:"餐饮",date:day,amount:"19.98"};

test("旧工作区升级可重复执行，原有流水归入日常账本和现金账户",()=>{
  const state=createInitialState(day),rows=structuredClone(state.ledger);
  delete state.finance;
  upgradeWorkspace(state);upgradeWorkspace(state);
  const b=activeBook(state);
  assert.equal(b.id,"main");
  assert.deepEqual(state.ledger,rows);
  assert.ok(rows.every(e=>inBook(e,b)));
  assert.equal(bookBalances(b,rows)[0].balance,bookTotals(rows).net);
});
test("现金、债务与转账分别核算，报表排除的支出仍影响余额",()=>{
  const {state,run,book}=fixture();
  run("account",{id:"credit",kind:"debt",name:"信用卡",initial:"15.79"});
  run("save",{...meal,direction:"income",amount:"100",category:"工资"});
  run("save",{...meal,excluded:true,amount:"0.02"});
  run("save",meal);
  const {id}=run("save",{...meal,direction:"transfer",amount:"12.34",toId:"credit"});
  const totals=()=>bookTotals(state.ledger);
  const balances=()=>bookBalances(book,state.ledger).map(a=>a.balance);
  assert.deepEqual(totals(),{expense:1998,income:10000,net:8002});
  assert.deepEqual(balances(),[6766,0,0,0,-345]);
  run("void",{id});assert.deepEqual(balances(),[8000,0,0,0,-1579]);
  run("restore",{id});assert.equal(totals().net,8002);
  assert.throws(()=>run("save",{...meal,direction:"transfer",toId:"cash"}),/不同/);
});
test("同日同分类同账户同额需确认，修改自身与跨账本记录分开判断",()=>{
  const {state,run,book}=fixture();
  const {id}=run("save",meal);
  run("save",{...meal,id,title:"简餐"});
  assert.throws(()=>run("save",meal),/可能重复/);
  run("save",{...meal,acceptDuplicate:true});
  run("save",{...meal,accountId:"wx"});
  run("book",{name:"出差"});
  run("save",meal);
  assert.equal(state.ledger.filter(e=>inBook(e,book)).length,3);
  assert.throws(()=>run("void",{id}),/当前账本/);
  assert.throws(()=>run("save",{...meal,bookId:book.id}),/切换/);
  const draft=draftLedger(state,"公交花了 5 元",day,true);
  assert.equal(draft.data.bookId,activeBook(state).id);
});
test("每日、每周、双周、每月、每年规则跨越月末与闰年",()=>{
  for (const [cycle,date] of [["daily","2026-02-01"],["weekly","2026-02-07"],["biweekly","2026-02-14"],["monthly","2026-02-28"],["yearly","2027-01-31"]]) {
    assert.equal(advanceRule({cycle,first:day,next:day}),date);
  }
  assert.equal(advanceRule({cycle:"yearly",first:"2024-02-29",next:"2027-02-28"}),"2028-02-29");
  const {state,run,book}=fixture();
  assert.throws(()=>run("repeat",{...meal,cycle:"monthly",end:"2026-04-30"}),/停用/);
  assert.throws(()=>run("accrue",{},"2026-05-01"),/停用/);
  assert.deepEqual(book.repeats,[]);
  assert.deepEqual(state.ledger,[]);
});
test("自定义账期不重叠，星期起始日可设，日历支持闰月和跨年",()=>{
  assert.equal(periodFor("2026-01-02",15),"2025-12");
  assert.deepEqual(reportRange("2026-02-28","month",31),["2026-02-28","2026-03-30"]);
  assert.deepEqual(reportRange("2026-01-03","year",15),["2025-01-15","2026-01-14"]);
  assert.deepEqual(reportRange(day,"week",1,false),["2026-01-25","2026-01-31"]);
  assert.deepEqual(reportRange(day,"week"),["2026-01-26","2026-02-01"]);
  assert.equal(monthMove("2026-12",1),"2027-01");
  assert.equal(monthDates("2024-02").length,42);
  assert.ok(monthDates("2024-02").includes("2024-02-29"));
  assert.equal(monthDates("2026-02",false)[0],"2026-02-01");
  assert.notEqual(habitSymbol("clear"),habitSymbol("occurred"));
});
test("自建分类、置顶和隐藏，按月覆盖固定预算，提醒时间可清空",()=>{
  const {state,run,book}=fixture();
  run("category",{mode:"create",direction:"expense",name:"上课",symbol:"书籍"});
  run("category",{mode:"pinned",direction:"expense",name:"上课"});
  run("category",{mode:"hidden",direction:"expense",name:"上课"});
  assert.equal(categoryList(book,"expense")[0].hidden,true);
  run("budget",{month:"*",category:"上课",amount:"50.06"});
  run("budget",{month:"2026-01",category:"上课",amount:"15.05"});
  run("budget",{month:"2026-01",category:"上课",amount:"15.10"});
  assert.deepEqual(book.budgets.map(b=>b.cents),[5006,1510]);
  run("preferences",{start:31,reminder:"09:35"});
  assert.equal(state.finance.reminder,"09:35");
  run("preferences",{reminder:""});
  assert.equal(state.finance.reminder,"");
});
test("计算键盘先乘除再加减，按分舍入，拒绝不完整或超范围的金额",()=>{
  assert.equal(calculateAmount("1.10+0.2×3−1÷2"),120);
  assert.equal(calculateAmount("0.01÷2"),1);
  assert.equal(calculateAmount("10÷3×3"),1000);
  assert.equal([..."0.0111+×2"].reduce(keyInput,""),"0.01×2");
  for(const s of ["0","5÷0","2−3","1+","2.341","9999999+3","2;alert(1)"])assert.throws(()=>calculateAmount(s));
});
test("CSV 验证、引号与跨行备注回读，去重导入保持金额，Excel 文本与金额分列",async()=>{
  const {state,run,book}=fixture();
  run("save",{...meal,title:"=1+1",note:'逗号,与"引号"\n新行',tags:"#自习 出门 自习",time:"12:01"});
  run("save",{...meal,direction:"transfer",accountId:"wx",toId:"ali",amount:"5"});
  const data=tableData(state.ledger,book);
  const csv=toCSV(data);
  assert.match(csv,/"'=1\+1"/);
  const imported=fromCSV(csv,book);
  assert.equal(imported.invalid.length,0);
  run("import",imported);
  assert.equal(state.ledger.length,2);
  const copy=fixture();
  copy.run("import",imported);
  assert.deepEqual(tableData(copy.state.ledger.reverse(),copy.book),data);
  assert.throws(()=>fromCSV("日期,金额,收支\n2026-02-30,1,收入",book));
  const file=workbook(data);
  assert.equal(file.type,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  const xml=await file.text();
  assert.match(xml,/<v>19.98<\/v>/);
  assert.match(xml,/<t>=1\+1<\/t>/);
  assert.doesNotMatch(xml,/<f>/);
});
test("用户反馈偏好可分别保存，手势校验依赖本机盐值",async()=>{
  const {state}=fixture();
  applyAction(state,{type:"settings.update",haptics:false,confetti:false,mondayFirst:false,hideBalances:true,reduceMotion:true});
  applyAction(state,{type:"settings.update",confetti:true});
  const s=state.settings;
  assert.deepEqual([s.haptics,s.confetti,s.mondayFirst,s.hideBalances,s.reduceMotion],[false,true,false,true,true]);
  const salt=Array(16).fill(2),dg=await patternDigest("0147",salt);
  assert.equal(dg,await patternDigest("0147",salt));
  assert.notEqual(dg,await patternDigest("0147",Array(16).fill(3)));
});

test("加密备份校验密码和完整性，整本恢复到独立副本",async()=>{
  const {state,run,book}=fixture();
  run("category",{mode:"create",direction:"expense",name:"面点",symbol:"餐饮"});
  run("save",{...meal,category:"面点",note:"备份记录正文"});
  const transfer={...meal,direction:"transfer",accountId:"credit",toId:"cash",amount:"12"};
  run("save",transfer);
  run("template",transfer);
  run("budget",{month:"*",category:"面点",amount:"99"});
  // A legacy backup must not post additional charges on recovery.
  book.repeats.push({id:"historical",data:state.ledger[1],cycle:"monthly",first:day,next:"2026-02-28",end:""});
  const passphrase="local-example-123";
  const bytes=new Uint8Array(await (await sealBook(book,state.ledger,passphrase)).arrayBuffer());
  assert.doesNotMatch(new TextDecoder().decode(bytes),/备份记录正文|local-example/);
  await assert.rejects(unsealBook(bytes,"wrong-password"));
  const archive=await unsealBook(bytes,passphrase);
  bytes[bytes.length-1]^=1;
  await assert.rejects(unsealBook(bytes,passphrase));
  const before=structuredClone(state);
  assert.throws(()=>run("recover",{archive:{...archive,rows:[{...meal,accountId:"invalid"}]},name:"复原"}),/账户/);
  assert.deepEqual(state,before);
  run("recover",{archive,name:"复原"},"2026-02-28");
  const copy=activeBook(state);
  assert.notEqual(copy.id,book.id);
  assert.deepEqual(copy.budgets,book.budgets);
  assert.equal(copy.templates[0].data.accountId,copy.accounts[4].id);
  assert.equal(copy.repeats[0].next,"");
  assert.equal(state.ledger.filter(e=>inBook(e,copy)).length,2);
  assert.deepEqual(state.ledger.filter(e=>inBook(e,book)),before.ledger);
  assert.equal(new Set(state.ledger.map(e=>e.id)).size,state.ledger.length);
});
