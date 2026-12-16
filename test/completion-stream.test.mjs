import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { IDBFactory } from "fake-indexeddb";
import { createApp } from "../server.mjs";
import { createPreviewApi } from "../src/preview.mjs";
import { createAndroidModelGateway } from "../src/android-models.mjs";
import { readCompletionStream } from "../src/completion-stream.mjs";

const day="2026-12-13",cid="synthetic-stream";
const model={id:"openai",model:"gpt-4o"};
const usage={prompt_tokens:17,completion_tokens:5};
const encoder=new TextEncoder();
const event=(value,eol="\r\n")=>"data: "+JSON.stringify(value)+eol+eol;
const delta=(content)=>({choices:[{index:0,delta:{content,reasoning_content:"隐藏资料永不展示"},finish_reason:null}]});
const end={choices:[{index:0,delta:{},finish_reason:"stop"}]};
const delay=(n=10)=>new Promise(r=>setTimeout(r,n));
const until=async read=>{for(let i=0;i<60;i++){const x=await read();if(x)return x;await delay();}throw new Error("missing expected stream progress");};
const done=()=>new Response(JSON.stringify({choices:[{message:{content:"OK"}}],usage}),{headers:{"content-type":"application/json"}});

test("SSE UTF-8 字节分片、CRLF、reasoning 与计量分离，截断不返回完整回复",async()=>{
 const data=encoder.encode(": keepalive\r\n\r\n"+event(delta("晴海"))+event(delta("到了"))+event(end)+event({choices:[],usage})+"data: [DONE]\r\n\r\n");
 const received=[];
 const reply=await readCompletionStream(new ReadableStream({start(c){for(const b of data)c.enqueue(Uint8Array.of(b));c.close();}}),v=>received.push(v));
 assert.deepEqual(received,["晴海","到了"]);
 assert.equal(reply.choices[0].message.content,"晴海到了");
 assert.deepEqual(reply.usage,usage);
 await assert.rejects(readCompletionStream(new ReadableStream({start(c){c.enqueue(encoder.encode(event(delta("半句"))));c.close();}})),e=>e.status===502);
 await assert.rejects(readCompletionStream(new ReadableStream({start(c){c.enqueue(encoder.encode(event({choices:[{index:0,delta:{tool_calls:[{}]}}]})));c.close();}})),e=>e.status===502);
});

test("桌面：流式前缀在回复完成前可查询，不提前持久化，工具请求仍走结构化路径",async t=>{
 let finish;
 const calls=[];
 const app=createApp({offline:()=>false,providerFetch:async(_,options)=>{
   const body=JSON.parse(options.body);calls.push(body);
   if(!body.stream)return done();
   return new Response(new ReadableStream({start(c){
     c.enqueue(encoder.encode(event(delta("第一段"))));
     finish=()=>{c.enqueue(encoder.encode(event(delta("第二段"))+event(end)+event({choices:[],usage})+"data: [DONE]\r\n\r\n"));c.close();};
   }}),{headers:{"content-type":"text/event-stream"}});
 }});
 app.listen(0,"127.0.0.1");await once(app,"listening");t.after(()=>new Promise(r=>app.close(r)));
 const url="http://127.0.0.1:"+app.address().port;
 const post=(route,input)=>fetch(url+"/api/"+route+"?day="+day,{method:"POST",headers:{"content-type":"application/json","x-rixu":"workspace"},body:JSON.stringify(input)});
 const config=await (await post("model/test",{provider:model.id,model:model.model,key:"synthetic-only"})).json();
 assert.equal((await post("model/activate",config)).status,200);
 const requestId=crypto.randomUUID();
 const running=post("assistant",{text:"请解释一下向量",requestId,streamReply:true});
 const partial=await until(async()=>{const x=await (await post("assistant/turn",{requestId})).json();return x.partial;});
 assert.equal(partial,"第一段");
 assert.equal(calls.at(-1).tools,undefined);
 const before=await (await fetch(url+"/api/state?day="+day)).json();
 assert.doesNotMatch(JSON.stringify(before.state),/第一段/);
 finish();
 const res=await running;assert.equal(res.status,200);
 assert.match((await res.json()).result.reply,/第一段第二段/);
 const toolStart=calls.length;
 await post("assistant",{text:"帮我看看今天安排",requestId:crypto.randomUUID(),streamReply:true});
 assert.ok(calls[toolStart].tools);
 assert.ok(calls.slice(toolStart).every(c=>c.stream===undefined));
});

test("Android 桥：增量只在当前轮展示；停止后迟到的增量与最终消息都被丢弃",async()=>{
 let replyId;
 const channel={postMessage(raw){
   const msg=JSON.parse(raw);
   if(msg.action==="info")queueMicrotask(()=>channel.onmessage({data:JSON.stringify({id:msg.id,result:{connectionId:cid,models:{selected:model,offline:false}}})}));
   if(msg.action==="reply"){
     assert.equal(msg.input.streamReply,true);
     assert.equal(msg.input.tools,undefined);
     replyId=msg.id;
   }
 }};
 const api=createPreviewApi({database:()=>new IDBFactory(),storage:()=>({getItem:()=>null}),modelGateway:createAndroidModelGateway(channel)});
 const requestId=crypto.randomUUID();
 const sent=api("/api/assistant",{text:"讲个笑话",requestId,streamReply:true},day);
 const rejected=assert.rejects(sent,e=>e.status===499);
 await until(()=>replyId);
 await channel.onmessage({data:JSON.stringify({id:replyId,delta:"本轮前缀"})});
 assert.equal((await api("/api/assistant/turn",{requestId},day)).partial,"本轮前缀");
 const stop=await api("/api/assistant/turn",{requestId,stop:true},day);
 assert.equal(stop.stopped,true);
 assert.equal(stop.partial,undefined);
 await rejected;
 await channel.onmessage({data:JSON.stringify({id:replyId,delta:"迟到内容"})});
 await channel.onmessage({data:JSON.stringify({id:replyId,result:{connectionId:cid,text:"迟到结果",model:model.model,usage}})});
 assert.deepEqual(await api("/api/assistant/turn",{requestId},day),{active:false,tools:[]});
 const out=await api("/api/state",{},day);
 assert.doesNotMatch(JSON.stringify(out.state),/本轮前缀|迟到结果/);
});
