import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {mkdtemp,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {IDBFactory} from "fake-indexeddb";
import {turnRecovery} from "../src/agent-recovery.mjs";
import {createPreviewApi} from "../src/preview.mjs";
import {createApp} from "../server.mjs";
import {chatGateway} from "./fixtures/chat-model.mjs";

const day="2026-12-13",uuid=()=>crypto.randomUUID();
function memoryStorage(){
  const values=new Map();
  return {getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
}

test("恢复清单只保留请求编号和时间，既不持久化临时对话也不自动补发",async()=>{
 const storage=memoryStorage(),key="test-ledger", id=uuid(),temp=uuid(),lost=uuid();
 let now=1700000000000;
 const app1=turnRecovery({storage,key,now:()=>now});
 app1.start(temp,{temporary:true,text:"不要落盘"});
 app1.start(id,{text:"不要落盘",attachment:"也不要落盘"});
 app1.start(lost);
 app1.finish(id,{uncertain:true});
 assert.deepEqual(JSON.parse(storage.getItem(key)),[{id:lost,at:now},{id,at:now}]);
 const app2=turnRecovery({storage,key,now:()=>now});
 let sent=0;
 const read=async key=>{sent++;return {recovery:key===id?"committed":"not_found"};};
 assert.deepEqual(await app2.check(read),{committed:1,notFound:0,running:1});
 assert.equal(sent,2);
 assert.deepEqual(app2.pending().map(x=>x.id),[lost]);
 now+=30_001;
 assert.deepEqual(await app2.check(read),{committed:0,notFound:1,running:0});
 assert.equal(storage.getItem(key),null);
 // A synthetic ID with only a temporary compose or access denial cannot enter storage.
 const broken=turnRecovery({key,storage:()=>{throw Error("denied");}});
 assert.doesNotThrow(()=>broken.start(uuid()));
});

test("桌面重启后按请求 ID 核对已保存回复，临时对话和普通操作不算会话回执",async t=>{
 const folder=await mkdtemp(join(tmpdir(),"rixu-test-recover-"));
 const database=join(folder,"workspace.sqlite");
 let app;
 const close=async()=>{if(app?.listening){app.closeAllConnections();await new Promise(ok=>app.close(ok));}};
 t.after(async()=>{await close();await rm(folder,{recursive:true,force:true});});
 const boot=async()=>{
   app=createApp({database,offline:()=>false,providerFetch:async()=>Response.json({choices:[{message:{content:"模拟回复"}}]})});
   app.listen(0,"127.0.0.1");await once(app,"listening");
 };
 const post=async(route,data)=>{
   const res=await fetch("http://127.0.0.1:"+app.address().port+"/api/"+route+"?day="+day,{method:"POST",headers:{"x-rixu":"workspace","content-type":"application/json"},body:JSON.stringify(data)});
   assert.equal(res.status,200);
   return res.json();
 };
 const id=uuid(),temp=uuid(),action=uuid();
 await boot();
 await post("model/activate",await post("model/test",{provider:"openai",model:"gpt-4o",key:"mock-key"}));
 await post("assistant",{requestId:id,text:"你好"});
 await post("assistant",{requestId:temp,text:"你好",temporary:true});
 await post("action",{requestId:action,type:"task.save",title:"合成操作",date:day,duration:15});
 await close();await boot();
 assert.deepEqual(await post("assistant/turn",{requestId:id,recover:true}),{recovery:"committed"});
 assert.deepEqual(await post("assistant/turn",{requestId:temp,recover:true}),{recovery:"not_found"});
 assert.deepEqual(await post("assistant/turn",{requestId:action,recover:true}),{recovery:"not_found"});
 assert.deepEqual(await post("assistant/turn",{requestId:id}),{active:false,tools:[]});
});

test("Android 模拟重开后通过 IndexedDB 回执核对，不展示或传回正文",async()=>{
 const backend=new IDBFactory(),storage=memoryStorage(),opts={database:()=>backend,storage:()=>storage,demo:"recover-fixtures"};
 const a=createPreviewApi({...opts,modelGateway:chatGateway}),id=uuid(),temp=uuid(),action=uuid();
 await a("/api/assistant",{requestId:id,text:"不应由回执 API 返回的正文"},day);
 await a("/api/assistant",{requestId:temp,text:"临时不入历史",temporary:true},day);
 await a("/api/action",{requestId:action,type:"task.save",title:"合成任务",date:day,duration:15},day);
 const b=createPreviewApi(opts);
 assert.deepEqual(await b("/api/assistant/turn",{requestId:id,recover:true},day),{recovery:"committed"});
 assert.deepEqual(await b("/api/assistant/turn",{requestId:temp,recover:true},day),{recovery:"not_found"});
 assert.deepEqual(await b("/api/assistant/turn",{requestId:action,recover:true},day),{recovery:"not_found"});
 await assert.rejects(b("/api/assistant/turn",{requestId:"bad:id",recover:true},day),e=>e.status===400);
});

test("Android 有未结束的模型请求时只返回运行状态，不带当前回复",async()=>{
 const backend=new IDBFactory(); const storage=memoryStorage();
 let release;
 const model={id:"openai",model:"synthetic"};
 const modelGateway={info:async()=>({connectionId:"synthetic-id",models:{selected:model}}),
  reply:()=>new Promise(res=>{release=res;})};
 const api=createPreviewApi({database:()=>backend,storage:()=>storage,modelGateway});
 const id=uuid();
 const running=api("/api/assistant",{requestId:id,text:"你好"},day);
 for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,5));
 assert.ok(release);
 assert.deepEqual(await api("/api/assistant/turn",{requestId:id,recover:true},day),{recovery:"running"});
 release({connectionId:"synthetic-id",model:model.model,text:"模拟结果"});
 await running;
 assert.deepEqual(await api("/api/assistant/turn",{requestId:id,recover:true},day),{recovery:"committed"});
});
