import test from "node:test";
import assert from "node:assert/strict";
import {chooseStartupQuote,cleanStartupQuote,refreshStartupQuote} from "../mobile/startup.mjs";
import {createPreviewApi} from "../src/preview.mjs";
import {IDBFactory} from "fake-indexeddb";
test("已连接时寄语只使用日期，不发送日程、会话或文件，离线时跳过",async()=>{
  let offline=true;
  const requests=[];
  const db=new IDBFactory();
  const api=createPreviewApi({database:()=>db,storage:()=>({getItem:()=>null}),modelGateway:{
    info:async()=>({connectionId:"mock",models:{offline,selected:{id:"test",model:"test",label:"测试"}}}),
    reply:async packet=>{
      requests.push(packet);
      return {text:"今日走一步，明日多一程。",usage:{prompt_tokens:18,completion_tokens:11}};
    }
  }});
  assert.deepEqual(await api("/api/startup/quote"),{text:""});
  assert.equal(requests.length,0);
  offline=false;
  const r=await api("/api/startup/quote",{},"2026-12-15");
  assert.equal(r.text,"今日走一步，明日多一程。");
  assert.deepEqual(Object.keys(requests[0]).sort(),["connectionId","instruction","text"]);
  assert.match(requests[0].text,/2026-12-15/);
});
test("未连接 Agent 时启动寄语不调用远程模型",async()=>{
  let calls=0;
  const request=createPreviewApi({modelGateway:{
    info:async()=>({connectionId:"",models:{offline:true}}),
    reply:async()=>{calls++;throw Error("must not send");}
  }});
  assert.deepEqual(await request("/api/startup/quote"),{text:""});
  assert.equal(calls,0);
});
test("启动寄语离线可用，生成内容只用于下次启动，每日缓存",async()=>{
  const values=new Map(), storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const current=chooseStartupQuote(storage,()=>0);
  assert.ok(current.length>5);
  let calls=0;
  const request=async()=>{calls++;return {text:"用行动，积攒明天的底气。"};};
  await refreshStartupQuote(request,storage,"2026-12-15");
  await refreshStartupQuote(request,storage,"2026-12-15");
  assert.equal(calls,1);
  assert.equal(chooseStartupQuote(storage),"用行动，积攒明天的底气。");
  assert.equal(cleanStartupQuote("短句\n不应换行"),"");
  assert.equal(cleanStartupQuote("<script>"),"");
  await refreshStartupQuote(async()=>{throw Error("offline")},storage,"2026-12-16");
  assert.equal(chooseStartupQuote(storage),"用行动，积攒明天的底气。");
});
