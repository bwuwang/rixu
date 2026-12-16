import test from "node:test";
import assert from "node:assert/strict";
import {turnQueue} from "../src/agent-queue.mjs";
import {dueAt,dueTasks,alarmKey} from "../src/overdue.mjs";
import {createInitialState,applyAction} from "../src/domain.mjs";
import {prepareAssistant,runAssistant,requestAgentReply} from "../src/assistant.mjs";
import {parseAgentPlan} from "../src/context.mjs";
import { runTool } from "./fixtures/chat-model.mjs";

const day="2026-12-13";
const model={id:"openai",model:"gpt-4.1",connectionId:"test"};
const tick=()=>new Promise(ok=>setImmediate(ok));
function threads(){
  const events=[],done=[],pending=[];
  const jobs=turnQueue({
    execute:j=>new Promise((ok,fail)=>{events.push([j.key,j.payload.text]);pending.push({ok,fail,id:j.id});}),
    stop:async id=>({stopped:pending.some(p=>p.id===id)}),
    changed:()=>{},settle:(j,r)=>done.push(r)
  });
  return {jobs,events,done,pending};
}
test("插入补充收到取消回执后重启，不二次发送，其他会话继续",async()=>{
  const {jobs,events,done,pending}=threads();
  jobs.push("a",{text:"原问题"});jobs.push("a",{text:"排队"});jobs.push("b",{text:"并行"});
  await jobs.supplement("a",{text:"更正"});
  pending[0].fail({status:499});pending[1].ok("b");
  await tick();pending[2].ok("a");await tick();pending[3].ok("tail");await tick();
  assert.deepEqual(events,[["a","原问题"],["b","并行"],["a","原问题\n补充要求\n更正"],["a","排队"]]);
  assert.deepEqual(done,["b","a","tail"]);assert.deepEqual(jobs.items("a"),[]);
});
test("插入遇到已经提交的请求只补发新内容，失败重试沿用原请求号",async()=>{
  const {jobs,events,pending}=threads();
  jobs.push("a",{text:"原文"});await jobs.supplement("a",{text:"补充"});
  pending[0].ok("已提交");await tick();
  pending[1].fail({message:"超时"});await tick();
  const [failed]=jobs.items("a");assert.equal(failed.status,"failed");jobs.retry(failed);
  assert.equal(pending[2].id,pending[1].id);pending[2].ok("成功");await tick();
  assert.deepEqual(events.map(x=>x[1]),["原文","补充","补充"]);
});
test("超时提醒按排定分钟数计算，尊重暂停、稍后、改期和全天任务",()=>{
  const t={id:"a",date:day,time:"17:00",duration:60,slotMinutes:45};
  const state={tasks:[t]},end=new Date(day+"T17:45:00").getTime();
  assert.equal(dueAt(t),end);assert.equal(dueTasks(state,{},end-1).next,end);
  assert.deepEqual(dueTasks(state,{},end).due,[t]);
  state.focus={taskId:"a",paused:true};
  assert.equal(dueTasks(state,{},end).due.length,0);
  state.focus={taskId:"a",paused:false,endsAt:end+10000};
  assert.equal(dueTasks(state,{},end).next,end+10000);
  state.focus=null;
  const skipped={[alarmKey(t)]:"skip"};
  assert.equal(dueTasks(state,skipped,end).due.length,0);
  assert.equal(dueTasks(state,{[alarmKey(t)]:end+30000},end).next,end+30000);
  t.time="18:00";assert.equal(dueTasks(state,skipped,end).next,end+3600000);
  t.time="";assert.equal(dueAt(t),new Date("2026-12-14T00:00:00").getTime());
  t.done=true;assert.equal(dueAt(t),null);
});
test("离线禁止设备查询对话，在线先调用模型，答复取自设备",async()=>{
  const state=createInitialState(day);
  for(const text of ["几点了","现在几点了？","今天星期几","当前时间","我手机现在的电量是多少","当前网络状态如何"]){
    const input={day,text,device:{battery:76,network:"Wi-Fi",charging:true}};
    const context=prepareAssistant(state,input,true);
    assert.equal(context.requiredTool?.tool,"device.status",text);
    let calls=0;
    const info=await requestAgentReply(state,context,model,"test",async p=>{
      calls++;assert.equal(p.requireLocal,true);assert.doesNotMatch(JSON.stringify(p),/76%/);
      return {text:JSON.stringify({rixu:[context.requiredTool]}),model:model.model,connectionId:"test"};
    });
    assert.equal(calls,1);
    assert.throws(()=>runAssistant(state,input),{status:503});
    const res=runAssistant(state,input,info);
    assert.equal(res.trace[0].id,"device.status");
    assert.match(res.reply,/电量/.test(text)?/76%.*充电/:/网络/.test(text)?/Wi-Fi/:/\d\d:\d\d:\d\d/);
  }
  assert.equal(parseAgentPlan('{"rixu":[{"tool":"device.status","text":"几点了"}]}')?.length,1);
  assert.notEqual(prepareAssistant(state,{text:"昨天的计划几点开始",day},true).requiredTool?.tool,"device.status");
});
test("资料只在引用当轮出现，后续上下文不携带文件和私密回答",async()=>{
  const s=createInitialState(day),input={day,text:"概括这份资料",chatModel:model,attachments:[{name:"文档.md",text:"专属正文T63"}]};
  const response=await requestAgentReply(s,prepareAssistant(s,input,true),model,"test",async p=>{
    assert.match(p.text,/专属正文T63/);
    return {text:"私密摘要T63",model:model.model,connectionId:"test"};
  });
  runAssistant(s,input,response);
  assert.equal(JSON.stringify(s).includes("专属正文T63"),false);
  await requestAgentReply(s,prepareAssistant(s,{day,text:"打个招呼"},true),model,"test",async p=>{
    assert.doesNotMatch(JSON.stringify(p),/专属正文T63|私密摘要T63/);
    return {text:"你好",model:model.model,connectionId:"test"};
  });
  assert.throws(()=>prepareAssistant(s,input,false),/联网/);
});
test("早睡计划修改标题后确认仍保留三个里程碑",()=>{
  const s=createInitialState(day);
  const result=runTool(s,{text:"创建早睡长期计划",day});
  const [p]=result.proposals;
  applyAction(s,{type:"proposal.decide",id:p.id,fields:{title:"早睡计划"}});
  assert.equal(s.goals[0].milestones.length,3);
});
