import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { IDBFactory } from "fake-indexeddb";
import { createApp } from "../server.mjs";
import { createPreviewApi } from "../src/preview.mjs";
import { createAndroidModelGateway } from "../src/android-models.mjs";
import { createInitialState, applyAction } from "../src/domain.mjs";
import { prepareAssistant, requestAgentReply, runAssistant } from "../src/assistant.mjs";
import { runTool } from "./fixtures/chat-model.mjs";
import { buildContext, parseAgentPlan, meteringKey, normalizeUsage, meterCall, estimateFee, usageTotals } from "../src/context.mjs";

const day="2026-12-13";
const model={id:"openai",model:"gpt-4o",label:"OpenAI"};
const price={currency:"CNY",input:2,hit:.5,output:8};
const usage={prompt_tokens:1000,completion_tokens:50,prompt_tokens_details:{cached_tokens:800}};
const tokens={input:1000,output:50,hit:800,miss:200};
const callId=()=>crypto.randomUUID();

test("用量兼容两种字段和 DeepSeek，零、未知和异常计数分离",()=>{
  assert.deepEqual(normalizeUsage(usage),tokens);
  assert.deepEqual(normalizeUsage({input_tokens:1000,output_tokens:50,input_tokens_details:{cached_tokens:800}}),tokens);
  assert.deepEqual(normalizeUsage({prompt_cache_hit_tokens:800,prompt_cache_miss_tokens:200,completion_tokens:50}),tokens);
  assert.equal(normalizeUsage({...usage,prompt_cache_miss_tokens:300}).hit,null);
  assert.equal(normalizeUsage({prompt_tokens:50,prompt_cache_hit_tokens:51}).hit,null);
  assert.equal(normalizeUsage({prompt_tokens:50,prompt_cache_hit_tokens:0}).miss,50);
  assert.equal(normalizeUsage({prompt_tokens:50}).hit,null);
  assert.equal(estimateFee(normalizeUsage({}),price),null);
  const withoutCache=normalizeUsage({prompt_tokens:100,completion_tokens:5});
  assert.equal(estimateFee(withoutCache,price),null);
  assert.equal(estimateFee(withoutCache,{...price,hit:2}),.00024);
});

test("费率按地址及模型区分，实际调用去重，币种分组，缺数据不虚报",()=>{
  const state=createInitialState(day);
  const set=rate=>applyAction(state,{type:"model.pricing",model,rate,window:8192});
  assert.throws(()=>set({...price,input:-1}));
  assert.throws(()=>set({...price,output:NaN}));
  set(price);
  assert.notEqual(meteringKey({...model,base:"https://one.example"}),meteringKey({...model,base:"https://two.example"}));
  const call={id:"first",day,model,usage,purpose:"chat"};
  const first=meterCall(state,call);
  assert.equal(first.cost,.0012);
  set({...price,currency:"USD",input:3});
  assert.strictEqual(meterCall(state,call),first);
  meterCall(state,{...call,id:"2",usage:{prompt_tokens:600,completion_tokens:0,prompt_cache_hit_tokens:0}});
  meterCall(state,{...call,id:"3",usage:{input_tokens:200,output_tokens:10}});
  meterCall(state,{...call,id:"4",usage:undefined});
  const total=usageTotals(state.modelUsage);
  assert.equal(total.calls,4);
  assert.equal(total.ratio,.5);
  assert.equal(total.missing,1);
  assert.equal(total.unknownPrice,2);
  assert.deepEqual(total.costs,{CNY:.0012,USD:.0018});
});

test("长对话压缩保留目标和整轮，检查点稳定，隔离线程、连接与本地结果",async()=>{
  const state=createInitialState(day);
  const connectionId=callId();
  const request=async input=>{
    const ctx=prepareAssistant(state,input,true);
    const response=await requestAgentReply(state,ctx,model,connectionId,async()=>({text:"好".repeat(90),model:model.model,connectionId,usage}));
    assert.ok(response.contextInfo.estimated<=response.contextInfo.budget);
    return runAssistant(state,input,response);
  };
  applyAction(state,{type:"model.pricing",model,rate:price,window:6000});
  await request({text:"目标是月底通过考试，不要安排周日",day});
  for(let i=0;i<23;i++)await request({text:"复习"+i+"知识点".repeat(30),day});
  const ctx=prepareAssistant(state,{text:"接着来",day},true);
  const pack=()=>buildContext(state,ctx,connectionId,{window:6000});
  const before=pack();
  assert.ok(before.info.compressed>0);
  assert.match(before.history[0].content,/不要安排周日/);
  assert.match(before.history.at(-2).content,/复习22/);
  assert.equal(before.history.length%2,0);
  assert.deepEqual(pack(),before);
  const local=runTool(state,{tool:"today.read",text:"本机保密",day});
  assert.deepEqual(pack(),before);
  assert.deepEqual(buildContext(state,ctx,"other").history,[]);
  const fresh=prepareAssistant(state,{text:"新对话",day,newThread:true},true);
  assert.deepEqual(buildContext(state,fresh,connectionId).history,[]);
  assert.ok(local.threadId);
  state.messages.splice(0,2);
  assert.doesNotMatch(JSON.stringify(pack().history),/不要安排周日/);
  applyAction(state,{type:"thread.remove",id:local.threadId});
  assert.equal(state.messages.length,0);
  assert.doesNotMatch(JSON.stringify(state),/不要安排周日/);
});

test("工具组合有白名单和参数边界。写任务只生成草稿，用户确认时复核",async()=>{
  const state=createInitialState(day);
  const plan=[{tool:"tasks.capture",text:"完成课后题",offset:1,time:"08:45",duration:35,step:"翻开书"},
    {tool:"tasks.capture",text:"复习",offset:2,time:"11:20"}];
  const raw=steps=>JSON.stringify({rixu:steps});
  for(const unsafe of [{tool:"ledger.capture"},{tool:"memory.save"},{tool:"bad"},{time:"25:61"},{time:"23:55",duration:30},{offset:-1},{duration:0}])
    assert.deepEqual(parseAgentPlan(raw([plan[0],{...plan[0],...unsafe}])),[]);
  assert.equal(parseAgentPlan("普通回答"),null);
  const input={day,text:"帮我排两项"};
  const count=state.tasks.length;
  const {proposals,threadId}=runAssistant(state,input,{model:model.model,text:raw(plan),connectionId:"c"});
  assert.equal(proposals.length,2);
  assert.equal(state.tasks.length,count);
  assert.equal(proposals[1].data.date,"2026-12-15");
  const history=buildContext(state,prepareAssistant(state,{day,text:"继续",threadId},true),"c").history;
  assert.equal(history.at(-1).content,raw(plan));
  assert.doesNotMatch(JSON.stringify(history),/逐项核对/);
  const id=proposals[0].id;
  applyAction(state,{type:"proposal.decide",id,fields:{time:"09:10"}});
  applyAction(state,{type:"proposal.decide",id});
  assert.equal(state.tasks.length,count+1);
  assert.equal(state.tasks.at(-1).time,"09:10");
  assert.equal(state.tasks.at(-1).duration,35);
  assert.equal(state.tasks.at(-1).step,"翻开书");
});

test("桌面模拟网关多轮追加、稳定分区、换线程、测试计量与重发去重",async t=>{
  const calls=[];
  const app=createApp({providerFetch:async(_,options)=>{
    const body=JSON.parse(options.body);
    calls.push(body);
    return Response.json({choices:[{message:{content:"已了解你的要求"}}],usage});
  }});
  app.listen(0,"127.0.0.1");
  await once(app,"listening");
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const post=async(path,input)=>{
    const res=await fetch(`http://127.0.0.1:${app.address().port}/api/${path}?day=${day}`,{method:"POST",
      headers:{"content-type":"application/json","x-rixu":"workspace"},body:JSON.stringify(input)});
    const data=await res.json();
    assert.equal(res.status,200,data.error);
    return data;
  };
  const config=await post("model/test",{provider:model.id,model:model.model,key:"synthetic-only"});
  await post("model/activate",config);
  await post("action",{type:"model.pricing",model,rate:price,requestId:callId()});
  const first={text:"记住学习进度"+"书".repeat(690),requestId:callId()};
  const {result}=await post("assistant",first);
  const replay=await post("assistant",first);
  assert.equal(replay.state.modelUsage.length,2);
  assert.equal(replay.state.modelUsage[0].purpose,"probe");
  assert.equal(result.usage.cost,.0012);
  assert.equal(result.usage.id,replay.result.usage.id);
  for(let i=0;i<6;i++)await post("assistant",{text:"继续"+i,requestId:callId()});
  assert.equal(calls.length,8);
  assert.equal(calls.at(-1).messages[1].content,first.text);
  assert.equal(calls.at(-1).messages.length,14);
  assert.ok(calls[1].prompt_cache_key);
  assert.equal(calls.at(-1).prompt_cache_key,calls[1].prompt_cache_key);
  assert.deepEqual(calls.at(-1).messages.slice(0,2),calls[1].messages);
  const next=await post("assistant",{text:"新话题",newThread:true,requestId:callId()});
  assert.notEqual(calls.at(-1).prompt_cache_key,calls[1].prompt_cache_key);
  assert.equal(calls.at(-1).messages.length,2);
  assert.doesNotMatch(JSON.stringify(next.state.modelUsage),/学习进度|synthetic-only|已了解/);
});

test("Android 桥接模拟调用验证计费、缓存路由和断开后的异常",async()=>{
  const database=new IDBFactory();
  const calls=[];
  const channel={postMessage(msg){
    const {id,action,input}=JSON.parse(msg);
    const payload={id,result:{connectionId:"c",models:{selected:model}}};
    if(action==="test")payload.meter={usage,model,purpose:"probe"};
    if(action==="reply"){
      calls.push(input);
      payload.result={model:model.model,connectionId:input.text==="更换"?"other":"c",text:"收到",usage};
    }
    queueMicrotask(()=>channel.onmessage({data:JSON.stringify(payload)}));
  }};
  const api=createPreviewApi({modelGateway:createAndroidModelGateway(channel),database:()=>database,storage:()=>({getItem:()=>null})});
  await api("/api/model/test",{},day);
  const chat=text=>api("/api/assistant",{text,requestId:callId()},day);
  await chat("第一轮");
  const result=await chat("下一轮");
  assert.equal(result.state.modelUsage.length,3);
  assert.equal(result.result.usage.hit,800);
  assert.equal(calls[1].cacheKey,calls[0].cacheKey);
  assert.match(calls[0].instruction,/tasks.capture/);
  assert.equal(calls[1].history.length,2);
  await assert.rejects(chat("更换"),{status:409});
  assert.equal((await api("/api/state",null,day)).state.messages.length,4);
});
