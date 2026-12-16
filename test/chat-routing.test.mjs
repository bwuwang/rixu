import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { IDBFactory } from "fake-indexeddb";
import { createApp } from "../server.mjs";
import { createPreviewApi } from "../src/preview.mjs";
import { createAndroidModelGateway } from "../src/android-models.mjs";

const day = "2026-12-13";
const provider = "custom", model = "demo/chat", base = "https://chat.example.org/v1";
const local = {id:"local",label:"未连接模型",model:""};
const disconnected = {status:503,chatUnavailable:"unconfigured"};
const offline = {status:503,chatUnavailable:"offline"};
const active = {id:provider,label:"自定义",model,base};
const answer = text => "模型回复 · " + text;
function toolDecision(tools) {
  const fields=tools[0].function.parameters.properties;
  return JSON.stringify({rixu:[{tool:fields.tool.enum[0],text:fields.text.enum[0]}]});
}

async function desktop(t, calls) {
  const app = createApp({ offline:()=>calls.offline===true, providerFetch: async (url, opts) => {
    assert.equal(url,base+"/chat/completions");
    const { messages,tools,tool_choice } = JSON.parse(opts.body);
    const text = messages.at(-1).content;
    if (!text.startsWith("Connectivity test.")) calls.push(messages.slice(1));
    if (text==="模拟请求失败") return new Response(null,{status:503});
    return Response.json({choices:[{message:{content:tool_choice?.type==="function"?toolDecision(tools):answer(text)}}]});
  }});
  app.listen(0,"127.0.0.1");
  await once(app,"listening");
  t.after(() => new Promise(resolve => app.close(resolve)));
  return async (path, body) => {
    const response = await fetch(`http://127.0.0.1:${app.address().port}${path}?day=${day}`,
      body ? {method:"POST",body:JSON.stringify(body),headers:{"content-type":"application/json","x-rixu":"workspace"}} : {});
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error),{status:response.status,chatUnavailable:data.chatUnavailable});
    return data;
  };
}

function android(t, calls) {
  const database = new IDBFactory();
  let connectionId = "";
  const channel = {
    postMessage(message) {
      const {id,action,input} = JSON.parse(message);
      if (action==="activate") connectionId=crypto.randomUUID();
      if (action==="disconnect") connectionId="";
      let result = {models:{offline:calls.offline===true,catalog:[active],selected:connectionId ? active : local},connectionId};
      if (action==="test") result={token:"demo",model};
      if (action==="reply") {
        assert.equal(input.connectionId,connectionId);
        calls.push([...input.history,{role:"user",content:input.text}]);
        result={model,connectionId,text:input.requireLocal?toolDecision(input.tools):answer(input.text)};
      }
      const reply = input.text==="模拟请求失败" ? {id,error:"模拟请求失败",status:503} : {id,result};
      queueMicrotask(()=>channel.onmessage({data:JSON.stringify(reply)}));
    }
  };
  const api = createPreviewApi({database:()=>database,storage:()=>({getItem:()=>null}),
    modelGateway:createAndroidModelGateway(channel)});
  return (path,input) => api(path,input,day);
}

for (const [name,setup] of [["桌面服务",desktop],["Android",android]]) {
  test(name+"：只允许在线对话，断网不生成回复或操作卡，恢复联网后可手动发送",async t=>{
    const calls=[];
    const api=await setup(t,calls);
    const chat=(text,extra={})=>api("/api/assistant",{text,requestId:crypto.randomUUID(),...extra});
    await assert.rejects(chat("你好"),disconnected);
    const ticket=await api("/api/model/test",{provider,base,key:"fixture",model});
    const connected=await api("/api/model/activate",ticket);
    assert.deepEqual(connected.models.selected,active);
    const examples=["你好","请给我一些学习建议","我想规划一周的读书时间","怎样安排复习更高效",
      "二分查找的原理是什么","今天有什么电影好看","我想做个长期计划，你能给一些建议吗"];
    for (const text of examples) {
      const {result}=await chat(text,{chatModel:active});
      assert.equal(result.reply,answer(text));
      assert.equal(result.model,model);
      assert.deepEqual(result.trace,[]);
      assert.deepEqual(result.proposals,[]);
    }
    assert.equal(calls.length,examples.length);
    assert.equal(calls[1][0].content,"你好");
    const explicit=await chat("查看今天的安排",{tool:"today.read"});
    assert.equal(explicit.result.trace[0].id,"today.read");
    const ledger=await chat("午饭花了 43 元",{mode:"ledger"});
    assert.equal(ledger.result.proposals[0].type,"ledger");
    assert.equal((await chat("临时消息",{temporary:true})).result.model,model);
    assert.deepEqual(calls.at(-1),[{role:"user",content:"临时消息"}]);
    assert.equal(calls.length,examples.length+3);
    const bill=await chat("账单附件_PRIVATE",{temporary:true,tool:"bills.prepare"});
    assert.equal(bill.result.trace[0].id,"bills.prepare");
    assert.deepEqual(calls.at(-1),[{role:"user",content:"导入账单"}]);
    assert.doesNotMatch(JSON.stringify(calls),/PRIVATE|午饭花了|43 元/);
    assert.equal((await chat("今天 60 分钟",{mode:"plan",from:"08:00"})).result.trace[0].id,"plan.recover");
    assert.equal((await chat("查看今天的安排",{tool:"today.read",temporary:true})).result.model,model);
    assert.equal(calls.length,examples.length+6);
    const previous=await api("/api/state");
    assert.doesNotMatch(JSON.stringify(previous.state.messages),/临时消息|PRIVATE/);
    await assert.rejects(chat("模拟请求失败",{chatModel:active}),{status:503});
    assert.deepEqual((await api("/api/state")).state.messages,previous.state.messages);
    assert.doesNotMatch(JSON.stringify(calls.at(-1)),/临时消息|PRIVATE|午饭花了/);
    const online=calls.length;
    calls.offline=true;
    await assert.rejects(chat("昨天的计划有什么？",{chatModel:active}),offline);
    await assert.rejects(chat("创建早睡长期计划"),offline);
    await assert.rejects(chat("你好",{temporary:true}),offline);
    await assert.rejects(chat("今天的安排",{tool:"today.read"}),offline);
    const after=(await api("/api/state")).state;
    assert.deepEqual(after.messages,previous.state.messages);
    assert.deepEqual(after.proposals,previous.state.proposals);
    assert.deepEqual(after.threads,previous.state.threads);
    const manual=await api("/api/action",{type:"task.save",title:"手动记录",date:day,duration:15,requestId:crypto.randomUUID()});
    assert.ok(manual.state.tasks.some(t=>t.title==="手动记录"));
    assert.equal(calls.length,online);
    calls.offline=false;
    assert.equal((await chat("恢复联网",{offline:true})).result.model,model);
    assert.doesNotMatch(JSON.stringify(calls.at(-1)),/昨天的计划|早睡/);
    await assert.rejects(chat("发给错误地址",{chatModel:{...active,base:base+"/other"}}),{status:409});
    await api("/api/model/disconnect",{});
    await assert.rejects(chat("原连接已移除",{chatModel:active}),disconnected);
    assert.equal(calls.length,online+1);
    await assert.rejects(chat("怎样安排复习更高效",{chatModel:local}),disconnected);
    await assert.rejects(chat("导入账单",{temporary:true,tool:"bills.prepare"}),disconnected);
    calls.offline=true;
    await assert.rejects(chat("怎样安排复习更高效",{chatModel:local}),offline);
  });
}

test("Android 原生通道异常时不返回规则回复，也不写入虚假聊天记录",async()=>{
  const database = new IDBFactory();
  let fail = true;
  const modelGateway={info:async()=>{if(fail)throw Error("unavailable");return {models:{selected:active},connectionId:""};}};
  const api=createPreviewApi({database:()=>database,storage:()=>({getItem:()=>null}),modelGateway});
  const ask=()=>api("/api/assistant",{text:"建议",chatModel:active,requestId:crypto.randomUUID()},day);
  await assert.rejects(ask(),/读取模型连接/);
  fail=false;
  await assert.rejects(ask(),disconnected);
  assert.deepEqual((await api("/api/state",undefined,day)).state.messages,[]);
});

test("Android 请求途中失联须经系统复核，错误状态、伪造离线参数和限流不能触发本地执行",async()=>{
  const db=new IDBFactory();
  let code=599,offline=false,loseNetwork=false,calls=0;
  const channel={postMessage(raw) {
    const {id,action}=JSON.parse(raw);
    const status={connectionId:"connected",models:{selected:active,offline}};
    let response={id,result:status};
    if(action==="reply") {
      calls++;
      offline=loseNetwork;
      response=code?{id,error:"调用失败",status:code}:{id,result:{model,connectionId:"connected",text:"Agent 在线"}};
    }
    queueMicrotask(()=>channel.onmessage({data:JSON.stringify(response)}));
  }};
  const api=createPreviewApi({database:()=>db,storage:()=>({getItem:()=>null}),modelGateway:createAndroidModelGateway(channel)});
  const ask=(text="创建早睡长期计划")=>api("/api/assistant",{text,offline:true,requestId:crypto.randomUUID()},day);
  await assert.rejects(ask(),{status:503});
  loseNetwork=true;
  code=429;
  await assert.rejects(ask(),{status:429});
  const {state}=await api("/api/state",undefined,day);
  assert.deepEqual(state.messages,[]);
  assert.deepEqual(state.proposals,[]);
  offline=false;
  code=599;
  await assert.rejects(ask(),{status:503,chatUnavailable:"offline"});
  const lost=await api("/api/state",undefined,day);
  assert.deepEqual(lost.state.messages,[]);
  assert.deepEqual(lost.state.proposals,[]);
  assert.equal(calls,3);
  offline=loseNetwork=false;
  code=0;
  assert.equal((await ask("恢复测试")).result.reply,"Agent 在线");
  assert.equal(calls,4);
});
