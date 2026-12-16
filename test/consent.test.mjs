import test from "node:test";
import assert from "node:assert/strict";
import { labelInputs,validatedLabelText,verifiedLabels } from "../src/bill-labels.mjs";
import { createInitialState,applyAction,addProposal,createPlan } from "../src/domain.mjs";
import { labelBillOnce } from "../src/assistant.mjs";
import { createPreviewApi } from "../src/preview.mjs";
import { IDBFactory } from "fake-indexeddb";

const day="2026-12-13";
const model={id:"deepseek",model:"deepseek-chat"};
const models={connectionId:"same",selected:model};
const entries=[{category:"",kind:"公共交通",cents:123456,selected:true,direction:"expense",accountId:"cash",note:"不得外发"},
  {category:"餐饮",kind:"餐食",selected:true,direction:"expense"},{category:"",kind:"",selected:true,direction:"expense"},
  {category:"",kind:"退款",selected:false,direction:"income"}];
const itemsFor=()=>labelInputs(entries,0,(_direction,category)=>category!=="餐饮").items;

test("分类仅按本次同意、当前连接、当前账本和封闭候选集执行，越界建议忽略",async()=>{
  const items=itemsFor();
  assert.equal(items.length,1);
  const id=items[0][0];
  assert.notEqual(id,itemsFor()[0][0]);
  assert.equal(validatedLabelText([[id,"expense","自由文本",["交通"]]]),null);
  assert.equal(validatedLabelText([[id,"expense","公共交通",["自定义姓名"]]]),null);
  assert.equal(validatedLabelText([...items,...items]),null);
  assert.deepEqual(verifiedLabels(items,JSON.stringify([[id,"工资"],["extra","交通"]])),[]);
  assert.deepEqual(verifiedLabels(items,JSON.stringify([[id,"交通"],[id,"交通"]])),[]);
  assert.deepEqual(verifiedLabels(items,"bad"),[]);
  const state=createInitialState(day);
  const initial=structuredClone(state);
  const input={bookId:state.finance.selected,connectionId:"same",items,consent:"label-once"};
  let count=0;
  const invoke=async args=>{
    count++;
    assert.deepEqual(args.history,[]);
    assert.equal(args.tools,undefined);
    assert.doesNotMatch(JSON.stringify(args),/不得外发|123456|现金|cash|餐食|餐饮/);
    return {text:JSON.stringify([[id,"交通"]]),connectionId:"same"};
  };
  for(const patch of [{consent:""},{connectionId:"different"},{bookId:"different"},{items:[[id,"income","工资",["现金"]]]}])
    await assert.rejects(labelBillOnce(state,{...input,...patch},models,invoke));
  const result=await labelBillOnce(state,input,models,invoke);
  assert.equal(count,1);
  assert.deepEqual(result.labels,[[id,"交通"]]);
  assert.equal(result.meter.purpose,"labels");
  assert.deepEqual(state,initial);
});

test("Android 账单标注与聊天隔离，只保存计数，不能改动流水",async()=>{
  const db=new IDBFactory();
  const items=itemsFor(),id=items[0][0];
  const modelGateway={info:async()=>({models,connectionId:"same"}),reply:async()=>({
    text:JSON.stringify([[id,"交通"]]),connectionId:"same",usage:{input_tokens:101,output_tokens:8}
  })};
  const api=createPreviewApi({modelGateway,database:()=>db,storage:()=>({getItem:()=>null})});
  const current=async()=>(await api("/api/state",null,day)).state;
  const initial=await current();
  const result=await api("/api/ledger/labels",{items,bookId:initial.finance.selected,connectionId:"same",consent:"label-once"},day);
  assert.deepEqual(result.labels,[[id,"交通"]]);
  const after=await current();
  assert.equal(after.modelUsage.length,1);
  assert.equal(after.modelUsage[0].input,101);
  assert.equal(after.modelUsage[0].purpose,"labels");
  assert.equal(JSON.stringify(after).includes(id),false);
  assert.deepEqual(after.messages,initial.messages);
  assert.deepEqual(after.ledger,initial.ledger);
});

test("改期支持只选部分任务，拒绝伪造任务和与保留时段重叠的选择",()=>{
  const state=createInitialState(day);
  state.tasks=[0,1].map(i=>({...state.tasks[0],id:"task"+i,day,date:day,time:"",done:false,fixed:false,
    title:"第"+i+"项",deadline:"",duration:15,slotMinutes:15}));
  const plan=createPlan(state,{day,from:"08:00",minutes:80});
  assert.equal(plan.changes.length,2);
  const proposal=addProposal(state,"plan",plan);
  const apply=taskIds=>applyAction(state,{type:"proposal.decide",id:proposal.id,taskIds});
  assert.throws(()=>apply(["bad"]));
  assert.throws(()=>apply([]));
  const [first,second]=plan.changes;
  state.tasks.find(t=>t.id===second.taskId).time=first.time;
  assert.throws(()=>apply([first.taskId]),/重叠/);
  assert.equal(proposal.status,"pending");
  state.tasks.forEach(t=>t.time="");
  apply([second.taskId]);
  assert.equal(state.tasks.filter(t=>t.time).length,1);
  assert.deepEqual(proposal.data.changes.map(c=>c.taskId),[second.taskId]);
});
