import {M,uid,txt,btn,row,card,pair,field,page,register,go,home,draw,back,act,adopt,request,date,plus,idOf,confirm,pick,toast,head,front} from "./ui.mjs";
const close=async(type,values)=>{await act(type,values);back();};
const tick=b=>b?"✓":"○";
function goalForm(d){
  const goal=d.g||{},v=d.fields||{};
  d.rows??=goal.milestones?.map(m=>({...m}))||[{id:uid()}];
  return page("长期计划",[field("title","计划名称",v.title??goal.title),
    txt("目标日期","quiet"),field("date","YYYY-MM-DD",v.date??goal.date??plus(date(),30)),
    txt("里程碑","heading"),
    ...d.rows.flatMap((m,i)=>[
      row(field(m.id,"第 "+(i+1)+" 步",v[m.id]??m.title),btn("移除",()=>{d.rows.splice(i,1);},"quiet",{w:52})),
      btn(idOf(M.s.tasks,m.taskId)?.title||"关联待办",()=>pick("关联待办",[["","不关联"],...M.s.tasks.map(t=>[t.id,t.title])],id=>m.taskId=id),"soft")
    ]),
    d.rows.length<12&&btn("＋ 新里程碑",()=>d.rows.push({id:uid()})),
    field("reward","给自己的奖励（选填）",v.reward??goal.reward)],
   [btn("保存计划",x=>close("goal.save",{id:goal.id,title:x.title,date:x.date,reward:x.reward,
     milestones:d.rows.map(m=>({id:m.id,title:x[m.id],taskId:m.taskId||""}))}),"primary")]);
}
const record=(h,date)=>pick(date,[["clear","没有发生"],["occurred","发生了"],["missing","清除记录"]],status=>act("habit.record",{id:h.id,date,status}));
function habitCard(h){
  const s=h.summary,paused=h.nextPause?.paused??s.paused;
  return card(pair(h.title,h.alternative||"调整目标",()=>go("habit",{h}),"编辑"),
    txt("本周发生 "+s.occurred+" 天，目标不超过 "+s.maxDays+" 天","brand"),
    ...[h.lastWeek,s].map(w=>({...row(...w.days.map(t=>btn(Number(t.date.slice(-2))+"\n"+({clear:"✓",occurred:"•",missing:"○"}[t.status]||"–"),
     !["inactive","future","paused"].includes(t.status)?()=>record(h,t.date):null,t.status==="clear"?"selected":"quiet",{wrap:true}))),gap:2})),
    txt("上周 "+h.lastWeek.status+"    ·    点击日期修改记录","small"),
    row(!s.paused&&btn("记录今天",()=>record(h,date()),"primary"),btn(paused?"明天继续":"明天暂停",()=>act("habit.pause",{id:h.id,paused:!paused}),"soft")));
}
function note(d){
  const n=d.n,v=d.fields||{},model=M.models.selected;
  const smart=!d.manual&&!M.models.offline&&M.s.flags.assistant&&M.s.settings.noteModelArchive&&!!M.models.connectionId;
  d.topic??=n?.topicId||"";
  return page(n?"编辑随心记":"随心记",[
    n&&field("title","标题",v.title??n.title),
    field("text","记下此刻的想法…",v.text??n?.text,"multiline",{max:8000}),
    n&&field("tags","用空格分隔标签",v.tags??n.tags.join(" ")),
    n&&pair("归档主题",idOf(M.s.noteTopics,d.topic)?.name||"未归档",()=>pick("选择主题",[["","未归档"],...M.s.noteTopics.map(t=>[t.id,t.name])],id=>d.topic=id,d.topic||"")),
    !n&&txt(smart?"将由 "+model.model+" 阅读本条记录并整理":"仅在本机保存和整理","quiet"),
    n&&btn("删除记录",()=>confirm("删除记录","这条随心记会从本机移除。",()=>close("note.remove",{id:n.id,version:n.version})),"danger")
  ],[btn("保存",async values=>{
    if(n)return close("note.edit",{...values,id:n.id,version:n.version,tags:values.tags.split(/[\s,，]+/).filter(Boolean),topicId:d.topic});
    const res=await act("note.create",{text:values.text,...(smart?{archiveModel:{provider:model.id,model:model.model}}:{})});
    back();
    void request("notes/archive",{id:res.noteId,version:1,requestId:uid()}).then(r=>{adopt(r);if(front()==="notes")draw();}).catch(e=>toast(e.message));
  },"primary")]);
}
function preview(d){
  const p=idOf(M.s.proposals,d.id);
  if(!p)return page("操作预览",[txt("这项操作已失效。")]);
  const a=p.data,t=p.type,editable=p.status==="pending",v=d.fields||{};
  d.chosen??=a.changes?.map(c=>c.taskId);
  const name=({goal:"长期计划",task:"待办",plan:"时间安排",habit:"习惯改善",ledger:"记账",memory:"记忆",focus:"专注","task-status":"任务状态"})[t];
  const attr=(key,hint,val=a[key])=>val!=null&&editable?field(key,hint,v[key]??val):val!=null&&txt(val);
  return page(name+"预览",[
    t==="focus"?txt(a.title,"heading"):attr("title","标题"),attr("date","日期"),attr("time","开始时间"),attr("step","第一步"),
    t==="focus"&&a.estimate&&txt("原估时 "+a.estimate+" 分钟  ·  已投入 "+a.invested+" 分钟","quiet"),
    a.duration&&txt("时长（分钟）","small"),attr("duration","时长"),
    a.minutes&&txt("本轮 "+a.minutes+" 分钟"),attr("reward","奖励"),
    ...(a.milestones||[]).map((m,i)=>attr("milestone"+i,"里程碑 "+(i+1),m.title)),
    ...(a.changes||[]).map(c=>{const task=idOf(M.s.tasks,c.taskId),sel=d.chosen.includes(c.taskId);
      const detail=(c.beforeDate&&c.beforeDate!==a.day?c.beforeDate+" ":"")+(c.before||"待安排")+" → "+c.time+"  ·  "+c.minutes+" 分钟"+
        (c.remainingAfter>0?"\n另有 "+c.remainingAfter+" 分钟待安排":"");
      return pair(task?.title||c.title,detail,editable?()=>{d.chosen=sel?d.chosen.filter(k=>k!==c.taskId):d.chosen.concat(c.taskId);}:null,editable?tick(sel):"");}),
    a.maxDays!=null&&txt("每周最多发生天数","small"),attr("maxDays","天数"),attr("alternative","替代动作"),
    t==="ledger"&&txt((a.direction==="income"?"收入":"支出")+"  ·  "+a.category),
    t==="ledger"&&attr("amount","金额",(a.cents/100).toFixed(2)),
    attr("content","记忆内容"),
    !editable&&txt(p.status==="applied"?"已应用":"已关闭","brand")
  ],editable?[row(btn("放弃",()=>close("proposal.decide",{id:p.id,dismiss:true}),"quiet"),btn(t==="focus"?"开始专注":"确认应用",async values=>{
    if(t==="focus"){
      await act("proposal.decide",{id:p.id});
      M.day=date();home("today");return;
    }
    const fields={...values};
    if(t==="goal")fields.milestones=a.milestones.map((m,i)=>({...m,title:values["milestone"+i]??m.title}));
    for(const key of ["duration","maxDays"])if(key in fields)fields[key]=Number(fields[key]);
    return close("proposal.decide",{id:p.id,fields,content:values.content,scope:"role",taskIds:d.chosen});
  },"primary",{grow:2}))]:[],{secure:t==="ledger"});
}
register({
  goals:()=>page("长期计划",[...M.s.goals.map(g=>card(
    pair(g.title,g.date+"   ·   "+g.progress.done+" / "+g.progress.total,()=>go("goal",{g}),"编辑"),
    ...g.progress.milestones.map(m=>pair(m.title,m.taskId?"跟随待办完成":null,()=>m.taskId?go("task",{t:idOf(M.s.tasks,m.taskId)}):act("goal.mark",{id:g.id,milestoneId:m.id,done:!m.done}),tick(m.done))),
    g.reward&&txt("奖励   "+g.reward,"quiet"),g.reward&&g.progress.achieved&&btn(g.fulfilledAt?"已兑现":"兑现奖励",()=>act("goal.reward",{id:g.id}),"soft")
  )),!M.s.goals.length&&txt("把一个目标拆成可以逐项完成的小步骤。","quiet")],[btn("新建长期计划",()=>go("goal"),"primary")]),
  goal:goalForm,
  habits:()=>page("习惯改善",M.s.habits.map(habitCard),[btn("添加习惯",()=>go("habit"),"primary")]),
  habit:({h})=>page("改善目标",[field("title","想改善的行为",h?.title),txt("每周最多发生几天？","quiet"),field("maxDays","0 到 7",h?.summary.maxDays??2,"number"),field("alternative","可以换成什么动作？",h?.alternative)],
   [btn("保存",v=>close("habit.save",{...v,id:h?.id,maxDays:Number(v.maxDays)}),"primary")]),
  notes:d=>page("随心记",[
    pair("整理主题",idOf(M.s.noteTopics,d.topic)?.name||"全部",()=>pick("主题",[["","全部"],...M.s.noteTopics.map(t=>[t.id,t.name])],id=>d.topic=id,d.topic||"")),
    row(field("topic","新主题"),btn("添加",v=>act("note.topic.create",{name:v.topic}),"link",{w:60})),
    ...M.s.notes.filter(n=>!d.topic||n.topicId===d.topic).map(n=>({...card(pair(n.title||n.day,n.text,()=>go("note",{n})),txt([n.day,...n.tags].join("   "),"small"),
      n.suggestedTopic&&btn("接受主题 · "+n.suggestedTopic,()=>act("note.topic.accept",{id:n.id,version:n.version}))),match:[n.title,n.text,...n.tags].join(" ")}))
  ],[btn("写一条",()=>go("note"),"primary")],{filter:"search",top:[...head("随心记"),field("search","搜索记录",d.fields?.search,"",{search:true})]}),
  note,proposal:preview
});
