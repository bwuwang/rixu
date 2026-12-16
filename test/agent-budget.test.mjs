import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { IDBFactory } from "fake-indexeddb";
import { createApp } from "../server.mjs";
import { createPreviewApi } from "../src/preview.mjs";
import { createInitialState } from "../src/domain.mjs";
import { prepareAssistant, requestAgentReply } from "../src/assistant.mjs";
import { agentLimits, newAgentTurn, agentTurnStatus } from "../src/agent-tools.mjs";

const day="2026-12-13", model={id:"openai",model:"gpt-4o",label:"OpenAI"}, cid="synthetic-connection";
const usage={prompt_tokens:16,completion_tokens:5};
const call=(id,tool,text)=>({type:"function",id,function:{name:"rixu_local",arguments:JSON.stringify({tool,text})}});
const reply=(extra={})=>({connectionId:cid,text:"合成回复",model:model.model,usage,...extra});
const tick=()=>new Promise(r=>setImmediate(r));

test("整轮预算固定：最多三次模型调用，最多六条本地能力调用；回执保持为待确认",async()=>{
 const state=createInitialState(day);
 const ctx=prepareAssistant(state,{day,text:"帮我列一下日程，也准备一些事"},true);
 const turn=newAgentTurn(), sent=[];
 const candidates=Array.from({length:7},(_,i)=>call("t-"+i,"tasks.capture","合成待办 "+i));
 const value=await requestAgentReply(state,ctx,model,cid,async req=>{
   sent.push(req);
   if(sent.length<=2)return reply({toolCalls:candidates.slice((sent.length-1)*3,sent.length*3)});
   assert.equal(req.finish,true);
   return reply();
 },turn);
 assert.deepEqual(agentLimits,{timeoutMs:25_000,modelCalls:3,toolSteps:6});
 assert.equal(turn.modelCalls,3);
 assert.equal(value.steps.length,6);
 assert.equal(state.tasks.some(x=>x.title.startsWith("合成待办")),false);
 assert.equal(sent.length,3);
});

test("拒绝取消的模拟模型也不能在截止后输出操作",async()=>{
 const state=createInitialState(day);
 const ctx=prepareAssistant(state,{day,text:"准备一项任务"},true);
 const turn=newAgentTurn({timeoutMs:110});
 let late;
 const running=requestAgentReply(state,ctx,model,cid,()=>new Promise(r=>{late=r;}),turn);
 await assert.rejects(running,e=>e.status===504&&e.retryable===true);
 assert.equal(turn.controller.signal.aborted,true);
 assert.equal(agentTurnStatus(turn,false).active,false);
 late(reply({toolCalls:[call("late","tasks.capture","不应出现的操作")]}));
 await tick();
 assert.equal(turn.tools.length,0);
});

test("桌面入口超时不记入会话，原请求编号重试成功且回放不重复调用模型",async t=>{
 let release, calls=0;
 const app=createApp({turnTimeoutMs:300,offline:()=>false,providerFetch:async()=>{
   calls++;
   if(calls===2) return await new Promise(r=>{release=r;});
   return Response.json({choices:[{message:{content:"合成回复"}}],usage});
 }});
 app.listen(0,"127.0.0.1"); await once(app,"listening");
 t.after(()=>new Promise(resolve=>app.close(resolve)));
 const post=(route,input)=>fetch("http://127.0.0.1:"+app.address().port+"/api/"+route+"?day="+day,{method:"POST",headers:{"content-type":"application/json","x-rixu":"workspace"},body:JSON.stringify(input)});
 let connection=await post("model/test",{provider:model.id,model:model.model,key:"synth-test-only"});
 assert.equal(connection.status,200);
 assert.equal((await post("model/activate",await connection.json())).status,200);
 const input={text:"测试超时回放",requestId:crypto.randomUUID()};
 const timed=await post("assistant",input);
 assert.equal(timed.status,504);
 release(Response.json({choices:[{message:{content:"迟到的回答"}}],usage}));
 assert.equal((await post("assistant",input)).status,200);
 const replay=await post("assistant",input);
 assert.equal(replay.status,200);
 assert.equal(calls,3);
 assert.doesNotMatch(JSON.stringify(await replay.json()),/迟到的回答/);
});

test("Android 运行层沿用相同超时，忽略晚回信；重试仍可发送",async()=>{
 let release, calls=0;
 const db=new IDBFactory();
 const api=createPreviewApi({turnTimeoutMs:180,database:()=>db,storage:()=>({getItem:()=>null}),modelGateway:{
   info:async()=>({connectionId:cid,models:{selected:model,offline:false}}),
   reply:async()=>{
     if(++calls===1)return await new Promise(r=>{release=r;});
     return reply();
   }
 }});
 const input={text:"请打个招呼",requestId:crypto.randomUUID()};
 await assert.rejects(api("/api/assistant",input,day),e=>e.status===504);
 release(reply({text:"迟到的回答"}));
 const success=await api("/api/assistant",input,day);
 assert.match(success.result.reply,/合成回复/);
 assert.doesNotMatch(JSON.stringify(success.state.messages),/迟到的回答/);
 assert.equal(calls,2);
});
