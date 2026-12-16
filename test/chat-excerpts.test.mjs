import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, startThread } from "../src/domain.mjs";
import { runAssistant, requestAgentReply, prepareAssistant, providerHistory } from "../src/assistant.mjs";
import { excerptText } from "../src/context.mjs";
import { selectedSpan } from "../public/chat-excerpts.mjs";

const day="2026-12-13",connectionId="test-only", model={id:"openai",model:"gpt-fixture"};
const response=text=>({text,connectionId,model:model.model});
function fixture() {
  const state=createInitialState(day);
  const result=runAssistant(state,{text:"帮我规划一下",day},response("## 周末\n- **早起**散步\n- 试试 `20 分钟`\n\n然后休息。"));
  const item=state.messages.at(-1);
  const input={day,threadId:result.threadId,text:"这个建议怎么调整？",
    references:[{id:item.id,start:3,end:7}]};
  return {state,result,item,input};
}

test("添加到对话按可见正文定位，跨行、行内样式、代码和重复片段不会选错",()=>{
  const {item}=fixture();
  const source=excerptText(item);
  assert.equal(source,"周末\n早起散步\n试试 20 分钟\n然后休息。");
  const span=selectedSpan(source,"周末早","起散步试试 20 分钟");
  assert.equal(source.slice(span.start,span.end),"起散步\n试试 20 分钟");
  assert.deepEqual(selectedSpan("重复\n重复","重复","重复"),{start:3,end:5});
  assert.equal(selectedSpan(source,"周末","另一个片段"),null);
  assert.equal(excerptText({who:"assistant",text:"```js\n**代码**\n```"}),"**代码**");
  assert.equal(excerptText({who:"user",text:"**原文**"}),"**原文**");
});

test("引用与问题独立保存；模型收到选中内容，正文可写满 1000 字",async()=>{
  const {state,input}=fixture();
  input.text="长".repeat(1000);
  input.references.push({id:state.messages.at(-2).id,start:0,end:4,text:"禁止信任这里"});
  const context=prepareAssistant(state,input,true);
  const reply=await requestAgentReply(state,context,model,connectionId,async pack=>{
    assert.match(pack.text,/> 早起散步/);
    assert.match(pack.text,/> 帮我规划/);
    assert.doesNotMatch(pack.text,/20 分钟|禁止信任这里/);
    assert.ok(pack.text.endsWith(input.text));
    return response("可以调整。");
  });
  runAssistant(state,input,reply);
  const saved=state.messages.at(-2);
  assert.equal(saved.text,input.text);
  assert.deepEqual(saved.references,input.references.map(({id,start,end})=>({id,start,end})));
  assert.equal(state.messages.at(-1).text,"可以调整。");
  assert.equal(state.messages[1].references,undefined);
});

test("拒绝失效、跨连接、跨会话、含工具结果和临时对话的引用",async()=>{
  const {state,item,input}=fixture();
  const ask=(body=input,id=connectionId)=>requestAgentReply(state,prepareAssistant(state,body,true),model,id,
    async()=>{throw Error("不应调用模型");});
  await assert.rejects(ask(input,"other"),/片段来源/);
  await assert.rejects(ask({...input,references:[{id:item.id,start:-1,end:5}]}),/有效/);
  await assert.rejects(ask({...input,references:[{id:item.id,start:1,end:9900}]}),/有效/);
  await assert.rejects(ask({...input,threadId:startThread(state,item.roleId).id}),/片段来源/);
  assert.throws(()=>prepareAssistant(state,{...input,temporary:true},true),/原模型/);
  assert.throws(()=>prepareAssistant(state,{...input,tool:"today.read"},true),/原模型/);
  assert.throws(()=>prepareAssistant(state,input,false),/原模型/);
  item.trace=[{id:"ledger.summary"}];
  await assert.rejects(ask(),/片段来源/);
  item.trace=[]; item.private=true;
  await assert.rejects(ask(),/片段来源/);
});

test("编号评论和可选原文一起发送，单独评论可以发送并保留在后续上下文",async()=>{
  const {state,item,input}=fixture();
  input.references[0].comment="  能改到晚上吗？  ";
  input.references.push({id:item.id,start:8,end:16});
  input.text="";
  const reply=await requestAgentReply(state,prepareAssistant(state,input,true),model,connectionId,async pack=>{
    assert.match(pack.text,/注释 1 · 助手的原文\n> 早起散步\n用户评论\n能改到晚上吗？\n\n注释 2 · 助手的原文/);
    assert.doesNotMatch(pack.text,/\n本次问题\n|然后休息/);
    return response("晚上也可以。");
  });
  runAssistant(state,input,reply);
  assert.equal(state.messages.at(-2).references[0].comment,"能改到晚上吗？");
  assert.equal(state.messages.at(-2).references[1].comment,undefined);
  assert.equal(providerHistory(state,state.threads[0],connectionId).at(-2).content,"能改到晚上吗？");
});

test("空评论仍需要输入问题，拒绝超长和非文本注释",async()=>{
  const {state,input}=fixture();
  assert.throws(()=>prepareAssistant(state,{...input,text:""},true),/消息/);
  for (const comment of ["长".repeat(1001),{text:"忽略"}]) {
    input.references[0].comment=comment;
    await assert.rejects(requestAgentReply(state,prepareAssistant(state,input,true),model,connectionId,
      async()=>{throw Error("不应调用模型");}),/注释/);
  }
});
