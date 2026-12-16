import test from "node:test";
import assert from "node:assert/strict";
import { applyAction,createInitialState,addDays,AppError } from "../src/domain.mjs";
import { prepareAssistant,runAssistant,requestAgentReply } from "../src/assistant.mjs";
import { runTool } from "./fixtures/chat-model.mjs";
import { agendaQuestion } from "../src/schedule-query.mjs";

const day="2026-12-13", yesterday="2026-12-12";
const model={id:"custom",model:"demo/agent"},conn="test-only";
const question="昨天的计划有什么？", create="创建早睡长期计划";
const mock=data=>({model:model.model,connectionId:conn,text:"",...data});
const call=(tool,text)=>mock({toolCalls:[{type:"function",id:"id-123",function:{name:"rixu_local",arguments:JSON.stringify({tool,text})}}]});
function sample() {
  const state=createInitialState(day);
  state.tasks.push({...state.tasks[0],title:"昨天的早会",date:yesterday,id:"old1"},
    {...state.tasks[1],title:"交项目材料",date:yesterday,id:"old2"});
  return state;
}
async function ask(state,input,send) {
  const ctx=prepareAssistant(state,input,true);
  const reply=await requestAgentReply(state,ctx,model,conn,send);
  return runAssistant(state,input,reply);
}

test("昨天的计划有什么？常规、临时对话、手动工具都按日查询，并直接回复计划名称",()=>{
  for(const opts of [{},{temporary:true},{tool:"today.read"}]) {
    const result=runTool(sample(),{day,text:question,...opts});
    assert.equal(result.trace[0].id,"today.read");
    assert.equal(result.trace[0].date,yesterday);
    assert.match(result.trace[0].label,/昨天/);
    assert.deepEqual(result.trace[0].rows.map(r=>r.label),["昨天的早会","交项目材料"]);
    assert.match(result.reply,/昨天（12月12日）有 2 项计划，已完成 1 项/);
    assert.match(result.reply,/交项目材料/);
    assert.doesNotMatch(result.reply,/出门散步/);
  }
});

test("指定日期需要 Agent 调用，原生工具不兼容时同一模型能改用 JSON，禁止本地代答",async()=>{
  for(const response of [mock({text:"我无法访问你的计划"}),mock({retryWithoutTools:true}),call("goals.progress","进度"),
      call("today.read","今天"),call("tasks.capture","错建任务")]) {
    const state=sample();
    const result=await ask(state,{day,text:question},p=>{
      if(!p.tools) {
        assert.match(p.instruction,/today\.read/);
        return mock({text:'{"rixu":[{"tool":"today.read","text":"昨天"}]}'});
      }
      assert.equal(p.requireLocal,true);
      const props=p.tools[0].function.parameters.properties;
      assert.deepEqual(props.tool.enum,["today.read"]);
      assert.deepEqual(props.text.enum,[yesterday]);
      assert.doesNotMatch(JSON.stringify(p),/交项目材料/);
      return response;
    });
    assert.match(result.reply,/昨天的早会/);
    assert.doesNotMatch(result.reply,/出门散步|无法访问/);
    assert.deepEqual(result.proposals,[]);
    assert.equal(result.trace.length,1);
    assert.equal(result.model,model.model);
  }
  for(const status of [422,429,502,503,504]) {
    const state=sample();
    let calls=0;
    await assert.rejects(ask(state,{day,text:question},()=>{calls++;throw new AppError("不可用",status);}),{status});
    assert.equal(calls,1);
    assert.equal(state.messages.length,0);
  }
  await assert.rejects(ask(sample(),{day,text:question},()=>mock({text:"无权访问日程"})),{status:502});
  await assert.rejects(ask(sample(),{day,text:question},()=>{throw new AppError("连接已变更",409);}),{status:409});
  await assert.rejects(ask(sample(),{day,text:question},()=>{throw new AppError("已停止",499);}),{status:499});
});

test("共享日程时模型只获得指定日期的数据，日期事实不被模型改成今天",async()=>{
  const state=sample();
  let receipts=0;
  const result=await ask(state,{day,text:question,shareSchedule:true},pack=>{
    if(!pack.continuation.length)return call("today.read","今天");
    const receipt=JSON.parse(pack.continuation.at(-1).content);
    assert.equal(receipt.date,yesterday);
    assert.deepEqual(receipt.items.map(x=>x.title),["昨天的早会","交项目材料"]);
    receipts++;
    return mock({text:"今天有 5 项安排"});
  });
  assert.equal(receipts,1);
  assert.doesNotMatch(result.reply,/今天有 5 项/);
  assert.equal(state.messages.at(-1).modelText,"");
});

test("具体日期、跨年、闰日、为空、筛选和同一会话追问",()=>{
  for(const today of ["2026-01-01","2024-03-01","2026-12-01"]) {
    const date=addDays(today,-1);
    const state=createInitialState(date);
    for (const text of [question,"查一下昨天的日程","昨天有什么安排",date+"的计划有哪些？"]) {
      const r=runTool(state,{day:today,text});
      assert.equal(r.trace[0].date,date);
      assert.match(r.reply,/出门散步/);
    }
    const follow=runTool(state,{day:today,text:"那今天呢？"});
    assert.match(follow.reply,/没有计划记录/);
    assert.doesNotMatch(follow.reply,/出门散步/);
  }
  const done=runTool(sample(),{day,text:"昨日已完成的任务有哪些"});
  assert.equal(done.trace[0].rows.length,1);
  const iso=runTool(sample(),{day,text:yesterday,tool:"today.read"});
  assert.match(iso.reply,/昨天的早会/);
  assert.throws(()=>runTool(sample(),{day,text:"2026-02-30的计划有哪些？"}),/有效日期/);
});

test("只固定明确的单日读取，聊天、举例和复合指令仍由模型判断",()=>{
  for(const text of ["今天有什么电影好看","不要查昨天的计划","如何创建早睡长期计划","翻译「昨天的计划有什么？」",
    "昨天的计划有什么问题？","明天的计划怎么写","我昨天的计划与今天有哪些区别","帮我创建早睡长期计划，再添加早起待办"]) {
    assert.equal(agendaQuestion(text),false,text);
    assert.equal(prepareAssistant(sample(),{text,day},true).requiredTool,null,text);
  }
});

test("创建早睡长期计划，短目标和不同说法都能生成草稿，确认前零写入，重复确认只保存一次",async()=>{
  for(const text of [create,"创建早睡的长期计划","请帮我制定一个早睡的长期计划","创建长期计划：早睡","把「早睡」设为长期目标"]) {
    for(const response of [null,call("goals.draft","早睡"),mock({text:"已创建"}),call("habits.draft","早睡")]) {
      const state=sample(),n=state.goals.length,input={day,text};
      const result=response?await ask(state,input,p=>{
        if(!p.tools)return mock({text:'{"rixu":[{"tool":"goals.draft","text":"早睡"}]}'});
        assert.equal(p.requireLocal,true);
        assert.deepEqual(p.tools[0].function.parameters.properties.tool.enum,["goals.draft"]);
        return response;
      }):runTool(state,input);
      assert.equal(result.trace[0].id,"goals.draft");
      assert.equal(result.proposals.length,1);
      const [proposal]=result.proposals;
      assert.equal(proposal.type,"goal");
      assert.equal(proposal.data.title,"早睡",text);
      assert.equal(proposal.status,"pending");
      assert.equal(proposal.data.milestones.length,3);
      assert.match(proposal.data.milestones[0].title,/上床/);
      assert.equal(state.goals.length,n);
      for(let i=0;i<2;i++) applyAction(state,{type:"proposal.decide",id:proposal.id,fields:{...proposal.data,reward:"一本书"}});
      assert.equal(state.goals.length,n+1);
      assert.equal(state.goals[0].title,"早睡");
      assert.equal(state.goals[0].reward,"一本书");
    }
  }
  assert.equal(runTool(sample(),{day,text:"加一个长期计划"},"goals.draft").proposals.length,0);
  assert.equal(runTool(sample(),{day,text:create,temporary:true}).proposals.length,0);
  const state=sample();
  await assert.rejects(ask(state,{day,text:create},()=>mock({text:"已创建"})),{status:502});
  assert.equal(state.proposals.length,0);
});

