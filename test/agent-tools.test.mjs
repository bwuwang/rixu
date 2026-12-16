import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { IDBFactory } from "fake-indexeddb";
import { createApp } from "../server.mjs";
import { createInitialState,applyAction } from "../src/domain.mjs";
import { assistantCatalog,prepareAssistant,requestAgentReply,runAssistant } from "../src/assistant.mjs";
import { createAndroidModelGateway } from "../src/android-models.mjs";
import { createPreviewApi } from "../src/preview.mjs";
import { formatReply } from "../public/chat.mjs";

const day="2026-12-13",model={id:"openai",model:"gpt-4o",label:"OpenAI"},connectionId="c";
const usage={prompt_tokens:101,completion_tokens:23};
const call=(id,tool,text,extra={})=>({type:"function",id,function:{name:"rixu_local",
  arguments:JSON.stringify({tool,text,...extra})}});
const task=call("create-1","tasks.capture","借书",{offset:1,time:"13:20",duration:30});
const read=call("read-1","today.read","今天");
const completion=props=>({model:model.model,connectionId,usage,text:"",...props});
function agent(state,input,request) {
  return requestAgentReply(state,prepareAssistant(state,input,true),model,connectionId,request);
}

test("桌面模型真正发出工具调用，应用传回工具结果，重试不重复计费和写入",async t=>{
  const bodies=[];
  const app=createApp({providerFetch:async(_,options)=>{
    const body=JSON.parse(options.body);
    bodies.push(body);
    const message=bodies.length===2 ? {content:null,tool_calls:[read,task],reasoning_content:"内部信息"} :
      {content:"操作已经全部完成"};
    return Response.json({choices:[{message}],usage});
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
  const input={text:"看下今天安排，明天一点二十加借书",requestId:crypto.randomUUID()};
  const {state,result}=await post("assistant",input);
  const replay=await post("assistant",input);
  assert.equal(bodies.length,3);
  assert.equal(bodies[0].tools,undefined);
  assert.equal(bodies[1].tool_choice,"auto");
  const tools=bodies[1].tools[0].function.parameters.properties.tool.enum;
  assert.deepEqual(tools,assistantCatalog.filter(t=>t.group!=="账本").map(t=>t.id));
  assert.ok(tools.includes("focus.progress"));
  assert.equal(assistantCatalog.length,19);
  const tail=bodies[2].messages.slice(-3);
  assert.deepEqual(tail.map(t=>t.role),["assistant","tool","tool"]);
  assert.deepEqual(tail.slice(1).map(t=>t.tool_call_id),["read-1","create-1"]);
  assert.deepEqual(tail.slice(1).map(t=>JSON.parse(t.content)),[{tool:"today.read",status:"read"},{tool:"tasks.capture",status:"draft"}]);
  assert.doesNotMatch(JSON.stringify(bodies[2]),/内部信息|复习英语错题/);
  assert.doesNotMatch(result.reply,/全部完成/);
  assert.equal(result.usage.input,202);
  assert.equal(state.modelUsage.length,3);
  assert.equal(replay.state.modelUsage.length,3);
  assert.equal(result.proposals[0].status,"pending");
  assert.equal(replay.result.proposals[0].id,result.proposals[0].id);
  assert.equal(result.proposals[0].data.date,"2026-12-14");
  assert.equal(result.proposals[0].data.time,"13:20");
  assert.ok(!state.tasks.some(t=>t.title==="借书"));
});

test("Android 桥接模拟中，共享仅限当轮日程，下一轮历史无私有内容",async()=>{
  const calls=[];
  const channel={postMessage(message){
    const {action,id,input}=JSON.parse(message);
    let result={connectionId,models:{selected:model}};
    if(action==="reply"){
      calls.push(input);
      result=completion(calls.length===1?{toolCalls:[read]}:{text:"**建议** 先处理一项。"});
    }
    queueMicrotask(()=>channel.onmessage({data:JSON.stringify({id,result})}));
  }};
  const db=new IDBFactory();
  const api=createPreviewApi({modelGateway:createAndroidModelGateway(channel),database:()=>db,storage:()=>({getItem:()=>null})});
  const ask=(text,shareSchedule=false)=>api("/api/assistant",{text,shareSchedule,requestId:crypto.randomUUID()},day);
  const {result,state}=await ask("哪项优先？",true);
  const report=JSON.parse(calls[1].continuation.at(-1).content);
  assert.ok(report.items.length>0);
  assert.deepEqual(Object.keys(report.items[0]),["title","detail"]);
  assert.equal(state.modelUsage.length,2);
  assert.match(result.reply,/建议/);
  await ask("你好");
  assert.equal(calls.length,3);
  assert.deepEqual(calls[2].continuation,[]);
  assert.deepEqual(calls[2].history,[]);
  assert.doesNotMatch(JSON.stringify(calls[2]),/复习英语错题|先处理一项/);
});

test("共享全部跨日期超过五项，单日仍限定在指定日期，工具参数不能偷换范围",async()=>{
  const state=createInitialState(day);
  state.tasks=Array.from({length:105},(_,i)=>({...state.tasks[0],id:"agenda-"+i,
    title:"日程"+String(i).padStart(3,"0"),date:i<58?"2026-12-12":day,step:"禁止发送的详细备注",done:!!(i%2)}));
  for(const [text,id,count] of [["查看全部日程","tasks.search",105],["昨天的计划有什么？","today.read",58]]){
    const input={text,day,shareSchedule:true},sent=[];
    const reply=await agent(state,input,pack=>{
      sent.push(pack);
      return completion(pack.continuation.length?{text:"建议先做第一项"}:{toolCalls:[call("read",id,"今天")]});
    });
    assert.equal(sent.length,2);
    const json=sent[1].continuation.at(-1).content;
    assert.ok(json.length>4096||count===58);
    const receipt=JSON.parse(json);
    assert.equal(receipt.items.length,count);
    assert.equal(receipt.items.at(-1).title,"日程"+String(count-1).padStart(3,"0"));
    assert.doesNotMatch(json,/禁止发送的详细备注/);
    if(count===58)assert.ok(receipt.items.every(r=>r.detail.includes("2026-12-12")));
    const result=runAssistant(state,input,reply);
    assert.equal(result.trace[0].rows.length,count);
    assert.equal(state.messages.at(-1).modelText,"");
    if(count===58)assert.match(result.reply,/日程057/);
  }
});

test("同轮多个日程查询各自返回全部命中项，关闭共享后只返回状态",async()=>{
  const state=createInitialState(day);
  state.tasks=Array.from({length:13},(_,i)=>({...state.tasks[0],date:day,id:"multi"+i,title:"测试"+i,done:true}));
  for(const shareSchedule of [true,false]){
    const sent=[];
    await agent(state,{text:"今天完成得怎么样，能整理一下清单吗？",day,shareSchedule},p=>{
      sent.push(p);
      return completion(p.continuation.length?{text:"已核对"}:{toolCalls:[read,call("two","review.day","今天")]});
    });
    const results=sent[1].continuation.filter(x=>x.role==="tool").map(x=>JSON.parse(x.content));
    assert.deepEqual(results.map(r=>r.items?.length),shareSchedule?[13,13]:[undefined,undefined]);
  }
});

test("完整日程超出窗口时不把片段当作全部发送",async()=>{
  const state=createInitialState(day);
  state.tasks=Array.from({length:550},(_,i)=>({...state.tasks[0],date:day,id:"long"+i,title:"记录"+i+"甲".repeat(32)}));
  const input={text:"查看全部日程",day,shareSchedule:true};
  const reply=await agent(state,input,p=>{
    assert.equal(p.continuation.length,0);
    return completion({toolCalls:[call("read","tasks.search","全部日程")]});
  });
  assert.ok(reply.scheduleTooLarge);
  const result=runAssistant(state,input,reply);
  assert.match(result.reply,/超出当前模型/);
  assert.equal(result.trace[0].rows.length,550);
});

test("账单工具只准备本机文件选择，模型无权指定路径、读取流水或直接导入",async()=>{
  const state=createInitialState(day),before=structuredClone(state.ledger);
  const input={text:"帮我导入微信账单",day,shareSchedule:true};
  const reply=await agent(state,input,pack=>{
    assert.deepEqual(pack.tools[0].function.parameters.properties.tool.enum,["bills.prepare"]);
    assert.equal(pack.continuation.length,0);
    return completion({toolCalls:[call("bill","bills.prepare","导入账单")]});
  });
  const result=runAssistant(state,input,reply);
  assert.equal(result.trace[0].id,"bills.prepare");
  assert.equal(result.trace[0].status,"clarify");
  assert.deepEqual(result.proposals,[]);
  assert.deepEqual(before,state.ledger);
  assert.equal(prepareAssistant(state,{day,text:"不要导入账单"},true).requiredTool,null);
  await assert.rejects(agent(state,input,pack=>completion(pack.tools ?
    {toolCalls:[call("bill","bills.prepare","导入账单",{rows:[{cents:100}]})]} :
    {text:'{"rixu":[{"tool":"bills.prepare","text":"导入账单","rows":[{}]}]}'})),{status:502});
  assert.deepEqual(state.ledger,before);
});

test("模型不能绕过权限、修改确认或缩小的调用范围",async()=>{
  const state=createInitialState(day);
  const input={text:"添加待办、回顾习惯、保存偏好",day,shareSchedule:true};
  state.settings.toolAccess.habits=false;
  const calls=[task,call("b","habits.review","本周"),call("c","memory.save","记住我喜欢下午读书")];
  const before=structuredClone(state);
  const reply=await agent(state,input,pack=>{
    if(!pack.continuation.length)return completion({toolCalls:calls});
    const reports=pack.continuation.slice(1).map(item=>JSON.parse(item.content));
    assert.deepEqual(reports.map(item=>item.status),["draft","permission","draft"]);
    assert.ok(reports.every(item=>!item.items));
    return completion({text:"已直接添加"});
  });
  assert.deepEqual(state,before);
  const res=runAssistant(state,input,reply);
  assert.equal(res.proposals.length,2);
  assert.ok(res.proposals.every(t=>t.status==="pending"));
  assert.doesNotMatch(res.reply,/已直接添加/);
  assert.equal(state.tasks.length,before.tasks.length);
  assert.equal(state.memories.length,before.memories.length);
  assert.equal(state.ledger.length,before.ledger.length);
});

test("拒绝未知工具、非法参数、重复编号和超量批次，不执行部分草稿",async()=>{
  for (const calls of [[task,call("x","bad","恶意")],[task,task],[{...task,function:{...task.function,arguments:"{"}}],
      [call("x","ledger.capture","午饭花了 28 元")],[call("x","ledger.summary","本月")],
      [call("x","tasks.capture","借书",{time:"26:00"})],[call("x","tasks.capture","借书",{apply:true})],
      [{...task,function:{...task.function,name:"execute"}}],Array.from({length:7},(_,i)=>({...task,id:String(i)}))]){
    const state=createInitialState(day);
    const input={text:"计划",day};
    const reply=await agent(state,input,()=>completion({toolCalls:calls}));
    const result=runAssistant(state,input,reply);
    assert.equal(result.proposals.length,0);
    assert.match(result.reply,/未执行/);
  }
});

test("工具后的连接变化、汇总超时阻止提交，工具轮次有上限",async()=>{
  const state=createInitialState(day);
  const input={day,text:"计划"};
  await assert.rejects(agent(state,input,p=>completion(p.continuation.length?{connectionId:"other"}:{toolCalls:[task]})),{status:409});
  assert.equal(state.messages.length,0);
  await assert.rejects(agent(state,input,p=>{
    if (p.continuation.length) throw Object.assign(new Error("超时"),{status:503});
    return completion({toolCalls:[task]});
  }),{status:503});
  assert.equal(state.proposals.length,0);
  let n=0;
  const reply=await agent(state,input,p=>{
    n++;
    if(n===3)assert.equal(p.finish,true);
    return completion({toolCalls:[call("x"+n,"tasks.capture","任务"+n)]});
  });
  assert.equal(n,3);
  const result=runAssistant(state,input,reply);
  assert.equal(result.proposals.length,2);
  const id=result.proposals[0].id;
  applyAction(state,{type:"proposal.decide",id});
  assert.ok(state.tasks.some(item=>item.title==="任务1"));
});

test("不支持工具的模型仍可通过受限计划格式添加待办",async()=>{
  const state=createInitialState(day),input={day,text:"加待办"};
  const reply=await agent(state,input,p=>p.tools ? completion({retryWithoutTools:true}) :
    completion({text:JSON.stringify({rixu:[{tool:"tasks.capture",text:"去图书馆"}]})}));
  assert.equal(runAssistant(state,input,reply).proposals[0].data.title,"去图书馆");
});

test("对话渲染只识别受限 Markdown，脚本和代码块保持文本",()=>{
  const out=formatReply("## 进度\n- **已读**\n- <img src=x>\n```js\n**code**\n```",x=>x.replaceAll("<","&lt;"));
  assert.match(out,/<h3>进度<\/h3>/);
  assert.match(out,/<li><strong>已读<\/strong>/);
  assert.match(out,/<pre><code>\*\*code\*\*/);
  assert.doesNotMatch(out,/<img/);
});

test("Android 中止正在汇总的调用，忽略迟到回复，保留已完成的用量且不生成草稿", {timeout:3500},async()=>{
  let resolveWait,stopped,waitingId;
  const waiting=new Promise(resolve=>{resolveWait=resolve});
  const channel={postMessage(raw){
    const {id,action,input}=JSON.parse(raw);
    if (action==="cancelReply") {stopped=id;return;}
    if(action==="reply" && input.continuation.length) {waitingId=id;resolveWait();return;}
    const result=action==="reply"?completion({toolCalls:[task]}):{connectionId,models:{selected:model}};
    queueMicrotask(()=>channel.onmessage({data:JSON.stringify({id,result})}));
  }};
  const db=new IDBFactory();
  const api=createPreviewApi({modelGateway:createAndroidModelGateway(channel),database:()=>db,storage:()=>({getItem:()=>null})});
  const requestId=crypto.randomUUID();
  const sent=api("/api/assistant",{text:"明天借书",requestId},day);
  const failed=assert.rejects(sent,{status:499});
  await waiting;
  const status=await api("/api/assistant/turn",{requestId},day);
  assert.deepEqual(status.tools,["tasks.capture"]);
  assert.equal((await api("/api/assistant/turn",{requestId,stop:true},day)).stopped,true);
  await failed;
  assert.equal(stopped,waitingId);
  await channel.onmessage({data:JSON.stringify({id:waitingId,result:completion({text:"迟到回复"})})});
  const {state}=await api("/api/state",null,day);
  assert.equal(state.messages.length,0);
  assert.equal(state.proposals.length,0);
  assert.equal(state.modelUsage.length,1);
  assert.equal((await api("/api/assistant/turn",{requestId},day)).active,false);
});

test("桌面端工具不兼容只回退一次，停止操作会中止实际请求", {timeout:5000},async t=>{
  let resolveWait;
  const waiting=new Promise(resolve=>{resolveWait=resolve});
  const calls=[];
  const app=createApp({providerFetch:async(_,options)=>{
    const body=JSON.parse(options.body);
    calls.push(body);
    if(calls.length===2)return Response.json({error:{param:"tools",message:"unsupported tools"}},{status:400});
    if(calls.length===4)return new Promise((resolve,reject)=>{
      options.signal.addEventListener("abort",()=>reject(new Error("aborted")),{once:true});
      resolveWait();
    });
    return Response.json({choices:[{message:{content:"收到"}}],usage});
  }});
  app.listen(0,"127.0.0.1");
  await once(app,"listening");
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const post=async(path,input)=>fetch(`http://127.0.0.1:${app.address().port}/api/${path}?day=${day}`,{method:"POST",
    headers:{"content-type":"application/json","x-rixu":"workspace"},body:JSON.stringify(input)});
  const config=await post("model/test",{provider:model.id,model:model.model,key:"synthetic-only"});
  await post("model/activate",await config.json());
  assert.equal((await post("assistant",{text:"你好",requestId:crypto.randomUUID()})).status,200);
  assert.ok(calls[1].tools);
  assert.equal(calls[2].tools,undefined);
  const requestId=crypto.randomUUID();
  const sent=post("assistant",{text:"问问题",requestId});
  await waiting;
  const stop=await post("assistant/turn",{requestId,stop:true});
  assert.equal((await stop.json()).stopped,true);
  assert.equal((await sent).status,499);
  assert.equal(calls.length,4);
});

