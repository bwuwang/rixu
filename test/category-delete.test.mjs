import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, applyAction, draftLedger } from "../src/domain.mjs";
import { activeBook, categoryList, bookTotals } from "../src/finance.mjs";

const day = "2026-12-13";
function setup() {
  const state = createInitialState(day);
  const run = (type, data = {}) => applyAction(state, { type, ...data }, {day});
  const remove = (name, target, direction = "expense") =>
    run("ledger.category", { mode:"delete", direction, name, target });
  const has = (name, direction = "expense") => categoryList(activeBook(state),direction).some(c => c.name===name);
  return {state,run,remove,has};
}

test("删除一级分类只转移直属任务，子分类升为一级且不覆盖同名项", () => {
  const { state, run } = setup();
  run("category.add", {name:"生活", parent:"study"});
  const child = state.categories.at(-1);
  run("task.save", {title:"子分类任务", date:day, categoryId:child.id, duration:15});
  const before = structuredClone(state.tasks);
  run("category.delete", {id:"study", targetId:"personal"});
  assert.equal(state.categories.some(c => c.id==="study"),false);
  assert.equal(child.parent,"");
  assert.equal(child.name,"生活（2）");
  assert.deepEqual(state.tasks, before.map(t => t.categoryId==="study" ?
    {...t,categoryId:"personal",version:t.version+1} : t));
  assert.throws(() => run("task.save", before.find(t=>t.id==="english")),/变动/);
  run("category.add", {name:"学习"});
  assert.equal(state.categories.at(-1).name,"学习");
});

test("子分类可以删除，拒绝无效接收分类，已完成任务保留", () => {
  const {state,run} = setup();
  run("category.add",{name:"步行",parent:"health"});
  const child=state.categories.at(-1);
  const walk=state.tasks.find(t=>t.id==="walk");
  walk.categoryId=child.id;
  const before=structuredClone(state);
  for (const targetId of [child.id,"nonexistent"]) {
    assert.throws(()=>run("category.delete",{id:child.id,targetId}));
    assert.deepEqual(state,before);
  }
  run("category.delete",{id:child.id,targetId:"health"});
  assert.equal(walk.categoryId,"health");
  run("category.delete",{id:"health"});
  assert.equal(walk.categoryId,"");
  assert.equal(walk.done,true);
  assert.throws(()=>run("category.delete",{id:"health"}),/找不到/);
  for(const c of [...state.categories]) run("category.delete",{id:c.id});
  assert.equal(state.categories.length,0);
  assert.equal(state.tasks.length,5);
  assert.ok(state.tasks.every(t=>t.categoryId===""));
});

test("删除账本分类同步迁移流水、模板、定时记账和预算，金额与账本边界不变", () => {
  const {state,run,remove,has} = setup();
  const book=activeBook(state);
  const input={category:"甜点",direction:"expense",date:day,amount:"12.50",title:"奶油蛋糕"};
  for(const direction of ["expense","income"]) {
    run("ledger.category",{mode:"create",name:"甜点",direction,symbol:"餐饮"});
    run("ledger.save",{...input,direction});
  }
  const voided=state.ledger.find(r=>r.category==="甜点" && r.direction==="expense");
  run("ledger.void",{id:voided.id});
  book.repeats.push({id:"legacy",data:{...input,bookId:book.id},cycle:"monthly",first:day,next:"",end:""});
  run("ledger.template",input);
  for(const [category,month,amount] of [["甜点","*","50"],["甜点","2026-12","70"],["餐饮","*","100"],["餐饮","2027-01","90"]]) {
    run("ledger.budget",{category,month,amount});
  }
  run("ledger.book",{name:"出差"});
  run("ledger.category",{mode:"create",name:"甜点",direction:"expense",symbol:"水果"});
  const other=run("ledger.save",input);
  run("ledger.book",{id:book.id});
  const before=structuredClone(state);
  for (const target of [undefined,"甜点","不存在"]) {
    assert.throws(()=>remove("甜点",target),/接收/);
    assert.deepEqual(state,before);
  }
  remove("甜点","餐饮");
  assert.equal(has("甜点"),false);
  assert.equal(has("甜点","income"),true);
  assert.equal(state.ledger.find(r=>r.id===other.id).category,"甜点");
  assert.equal(state.ledger.find(r=>r.title===input.title && r.direction==="income").category,"甜点");
  assert.equal(voided.category,"餐饮");
  assert.equal(voided.voided,true);
  assert.equal(book.repeats[0].data.category,"餐饮");
  assert.equal(book.templates[0].data.category,"餐饮");
  assert.deepEqual(bookTotals(state.ledger),bookTotals(before.ledger));
  assert.ok(book.budgets.every(b=>b.category==="餐饮"));
  assert.deepEqual(Object.fromEntries(book.budgets.map(b=>[b.month,b.cents])),{"*":15000,"2026-12":17000,"2027-01":14000});
  run("ledger.category",{mode:"create",name:"甜点",direction:"expense",symbol:"餐饮"});
  assert.ok(has("甜点"));
});

test("内置分类删除后不再出现，备份恢复保留删除结果，同名分类可以重建", () => {
  const {state,run,remove,has}=setup();
  const book=activeBook(state);
  remove("餐饮","其他");
  assert.equal(has("餐饮"),false);
  assert.equal(state.ledger.find(r=>r.id==="lunch").category,"其他");
  assert.equal(draftLedger(state,"午饭花了 33 元",day,false).data.category,"其他");
  assert.throws(()=>run("ledger.save",{direction:"expense",date:day,category:"餐饮",amount:"1"}),/删除/);
  run("ledger.recover",{name:"恢复测试",archive:{book:structuredClone(book),rows:structuredClone(state.ledger)}});
  assert.equal(has("餐饮"),false);
  run("ledger.category",{mode:"create",direction:"expense",name:"餐饮",symbol:"餐饮"});
  assert.equal(has("餐饮"),true);
  run("ledger.book",{id:book.id});
  assert.equal(has("餐饮"),false);
});

test("最后一个可用的账本分类不能删除", () => {
  const {state,remove} = setup();
  const items=categoryList(activeBook(state),"income");
  for(const item of items.filter(c=>c.name!=="其他")) remove(item.name,undefined,"income");
  const before=structuredClone(state);
  assert.throws(()=>remove("其他",undefined,"income"),/至少保留/);
  assert.deepEqual(state,before);
});
