import test from "node:test";
import assert from "node:assert/strict";
import { applyAction, createInitialState, createPlan, goalProgress } from "../src/domain.mjs";
import { runAssistant } from "../src/assistant.mjs";
import { runTool } from "./fixtures/chat-model.mjs";
import { focusClock, remainingMs, taskFocusMinutes, focusTotals, focusProgress } from "../src/focus.mjs";
import { minutesForPoint } from "../public/controls.mjs";

const day="2026-12-13";

test("短专注与任务完成独立，教练和重排共用剩余量，撤销会使旧提案失效",()=>{
  const {state,task}=fixture(25);
  state.tasks=[task];
  const linked={milestones:[{taskId:task.id}]};
  const act=(type,values={})=>applyAction(state,{type,...values});
  act("focus.start",{id:task.id,minutes:10});
  const sessionId=state.focus.sessionId;
  state.focus.endsAt=new Date(day+"T23:59:00").getTime();
  const now=Date.now;
  Date.now=()=>new Date("2026-12-14T09:00:00").getTime();
  try{
    assert.equal(focusTotals(state).size,0);
    assert.throws(()=>act("focus.start",{id:task.id}),/上一轮/);
    assert.throws(()=>act("focus.record",{sessionId,minutes:11}),/确认投入/);
    act("focus.record",{sessionId,minutes:10});
    assert.throws(()=>act("focus.record",{sessionId,minutes:10}),/已处理/);
    assert.equal(focusTotals(state,day).get(task.id),10);
    assert.equal(focusTotals(state,"2026-12-14").size,0);
    assert.equal(goalProgress(linked,state.tasks).done,0);
    assert.equal(task.duration,25);
    assert.equal(task.done,false);
    assert.equal(createPlan(state,{day,from:"10:00",minutes:45}).changes[0].minutes,15);
    const info=runTool(state,{day,text:"今天确认投入了多少分钟？"},"focus.progress");
    assert.match(info.reply,/10 分钟/);
    const {proposals:[pending]}=runTool(state,{day,text:"继续上次专注"},"focus.begin");
    assert.equal(pending.data.minutes,15);
    act("focus.undo",{id:sessionId});
    act("focus.undo",{id:sessionId});
    assert.equal(focusProgress(task,focusTotals(state)).left,25);
    assert.throws(()=>act("proposal.decide",{id:pending.id}),/变动/);
  }finally{Date.now=now;}
});

test("暂停不累计，记录后可继续，过期计时操作不能影响新一轮",()=>{
  const {state,task}=fixture(25);
  const act=(type,values={})=>applyAction(state,{type,...values});
  const {proposals:[p]}=runTool(state,{day,text:"开始专注 10 分钟"},"focus.begin");
  act("proposal.decide",{id:p.id});
  const sessionId=state.focus.sessionId;
  state.focus.endsAt=Date.now()+4.5*60000;
  act("focus.pause",{sessionId});
  state.focus.endsAt=0;
  assert.throws(()=>act("focus.record",{sessionId,minutes:6}));
  act("focus.record",{sessionId,minutes:5});
  assert.equal(state.focusLog[0].proposalId,p.id);
  act("focus.start",{id:task.id});
  assert.equal(state.focus.durationMs,20*60000);
  assert.throws(()=>act("focus.stop",{sessionId}));
  assert.throws(()=>act("focus.record",{sessionId,minutes:1}));
  assert.ok(state.focus);
  assert.equal(state.focusLog.length,1);
});
function fixture(minutes=45) {
  const state=createInitialState(day);
  const task=state.tasks.find(t=>t.id==="english");
  Object.assign(task,{title:"学习",step:"学习",duration:minutes,slotMinutes:minutes});
  return {task,state};
}

test("任务播放默认等于清单时长，支持三位数、非预设时长和重新安排的短时段",()=>{
  for(const planned of [5,15,25,37,45,60,75,100,120,239,240]) {
    const {state,task}=fixture(planned);
    applyAction(state,{type:"focus.start",id:task.id});
    const focus=state.focus;
    assert.equal(focus.durationMs,planned*60000);
    assert.equal(focusClock(focus.durationMs),String(planned).padStart(2,"0")+":00");
    assert.equal(focusClock(remainingMs(focus,focus.endsAt-10)), "00:01");
    assert.equal(focusClock(remainingMs(focus,focus.endsAt+10)), "00:00");
  }
  const {state,task}=fixture(90);
  task.slotMinutes=45;
  applyAction(state,{type:"focus.start",id:task.id});
  assert.equal(state.focus.durationMs,2700000);
  assert.equal(taskFocusMinutes({duration:90}),90);
});

test("手选分钟只用于本轮，暂停后即使原结束时间过去也不会被重新启动",()=>{
  const {state,task}=fixture();
  const start=(minutes)=>applyAction(state,{type:"focus.start",id:task.id,minutes});
  start(5);
  assert.equal(state.focus.durationMs,300000);
  applyAction(state,{type:"focus.pause"});
  state.focus.endsAt=Date.now()-100;
  const paused=structuredClone(state.focus);
  start();
  assert.deepEqual(state.focus,paused);
  assert.throws(()=>applyAction(state,{type:"focus.start",id:"reading"}),/先结束/);
  applyAction(state,{type:"focus.resume"});
  assert.equal(state.focus.durationMs,300000);
  applyAction(state,{type:"focus.stop"});
  for(const invalid of [0,241,-5,2.5])assert.throws(()=>start(invalid));
  start();
  assert.equal(state.focus.durationMs,2700000);
  applyAction(state,{type:"task.toggle",id:task.id,done:true});
  assert.equal(state.focus,null);
});

test("Agent 不能擅自把 45 分钟改为 5 分钟。支持明确指定分钟及小时",()=>{
  for (const [text,expected] of [["帮我开始专注",45],["专注 45min",45],["专注 5 分钟",5],
    ["专注 120 分钟",120],["专注 1 小时 30 分钟",90],["专注4小时",240]]) {
    const {state}=fixture();
    const result=runAssistant(state,{day,text},{model:"test",text:'{"rixu":[{"tool":"focus.begin","text":"专注5分钟"}]}'});
    assert.equal(result.proposals[0].data.minutes,expected);
    assert.equal(state.focus,null);
    applyAction(state,{type:"proposal.decide",id:result.proposals[0].id});
    assert.equal(state.focus.durationMs,expected*60000);
  }
  for(const text of ["专注 0 分钟","专注 241 分钟","专注 300min"]) {
    const result=runTool(fixture().state,{day,text},"focus.begin");
    assert.equal(result.proposals.length,0);
    assert.match(result.reply,/240/);
  }
});

test("脉冲长任务表盘能选到量程内的每一分钟",()=>{
  for(const max of [60,120,180,240])for(let n=1;n<=max;n++) {
    const angle=(n*270/max-135)*Math.PI/180;
    assert.equal(minutesForPoint(Math.sin(angle),-Math.cos(angle),max),n);
  }
});
