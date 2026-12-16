// rixu-native-visual-preview: 2026-12-13
import {choice,taskCategories} from "./ui.mjs";
import {M,uid,txt,btn,row,stack,card,pair,field,line,page,register,go,replace,home,draw,back,act,date,clock,plus,pad,head,toast,idOf,pick,on,post,front,confirm} from "./ui.mjs";
import {taskFocusMinutes,focusTotals,focusProgress,elapsedMinutes} from "../src/focus.mjs";
import {dueTasks,alarmKey} from "../src/overdue.mjs";
let lastAlarm=-1,filter="",mode=0,showing=0;
const store="rixu-due-v1";
let decisions=JSON.parse(localStorage.getItem(store)||"{}");
const remember=(task,choice)=>{decisions[alarmKey(task)]=choice;localStorage.setItem(store,JSON.stringify(decisions));};
const enabled=()=>localStorage.getItem("rixu-reminders")!=="off";
function sync(reason=""){
  if(!M.s)return;
  const info=dueTasks(M.s,decisions);
  M.due=enabled()?info.due:[];
  const schedule=enabled()?info.schedule:[], signature=schedule.join(",");
  if(lastAlarm!==signature||reason==="task.save"||reason==="enable"){
    const ask=enabled()&&(reason==="enable"||(reason==="task.save"&&!localStorage.getItem("rixu-asked-alert")));
    if(ask)localStorage.setItem("rixu-asked-alert","yes");
    post({type:"taskAlarm",schedule,request:ask});
    lastAlarm=signature;
  }
}
M.syncReminders=sync;
M.notificationAccess=()=>enabled()&&M.models.device?.notifications===false&&
  pair("允许后台通知","目前只在应用内显示提醒",()=>sync("enable"),"开启");
M.alertOption=()=>pair("任务超时提醒","计划时段结束后，询问是否改期",()=>{
  localStorage.setItem("rixu-reminders",enabled()?"off":"on");sync(enabled()?"enable":"");
},enabled()?"已开":"已关");
const nextSlot=(delta=0)=>{
  const dt=new Date(Date.now()+delta*60000);
  dt.setMinutes(Math.ceil(dt.getMinutes()/5)*5,0,0);
  return {date:date(dt),time:clock(dt)};
};
const showDay=d=>{M.day=d;draw();};
const schedule=t=>[t.date,t.time||"全天",taskFocusMinutes(t)+" 分钟"].join("  ");
const taskBy=id=>idOf(M.s.tasks,id);
let totalsFor,totals;
function progress(t){
  if(totalsFor!==M.s){totalsFor=M.s;totals=focusTotals(M.s);}
  return focusProgress(t,totals);
}
async function toggle(t){
  if(M.s.focus?.taskId===t.id)return reviewFocus(M.s.focus);
  await act("task.toggle",{id:t.id,done:!t.done},true);
}
function start(t,minutes){
  if(minutes==null&&!progress(t).next)return go("timer",{t});
  return act("focus.start",{id:t.id,...(minutes!=null?{minutes:Number(minutes)}:{})},true).then(()=>{M.day=date();home("today");});
}
function item(t,options={}){
  const current=M.s.focus?.taskId===t.id;
  const category=idOf(M.s.categories,t.categoryId)?.name;
  const time=t.time||"待安排";
  const open=()=>go("task",{t});
  const startable=!t.done&&!t.fixed&&!M.s.focus&&t.date<=date();
  const check=btn(t.done?"✓":"",()=>toggle(t),t.done?"checkDone":"checkOpen",
    {w:48,height:48,icon:t.done?"check":"circle",active:t.done,label:(t.done?"撤销完成 ":"标记完成 ")+t.title});
  if(!Object.keys(options).length)return row(check,
    {...stack(txt(t.title,t.done?"muted":current?"brand":"",{size:16}),
      txt([time,progress(t).invested?"已投入 "+progress(t).invested+" 分钟":taskFocusMinutes(t)+" 分钟",t.fixed?"固定":category].filter(Boolean).join("  ·  "),"small")),
      a:on(open),label:"编辑 "+t.title},
    startable&&btn("▷",()=>start(t),"soft",{w:48,height:48,size:21,label:progress(t).next?"专注 "+progress(t).next+" 分钟":"追加专注"}),
    current&&txt("专注中","brand",{size:12,w:-1,running:true}));
  const {timeline,first,last,paper,strong,select}=options;
  const lead=timeline?txt(time,"quiet",{w:46,size:11,center:true}):null;
  const info=paper?null:row(txt(taskFocusMinutes(t)+" 分钟","small",{w:-1}),category&&txt(category,"badge",{w:-1,lines:1}),current&&txt("专注中","brand",{size:11,w:-1}));
  const content={...stack(txt(t.title,t.done?"complete":strong?"brand":"",{size:16,lines:2}),info),min:56,gap:2,a:on(select||open),label:(select?"选为专注任务 ":"编辑 ")+t.title};
  const tail=select?btn("›",open,"quiet",{w:42,height:48,size:21,label:"编辑 "+t.title}):
    startable?btn("▷",()=>start(t),strong?"soft":"link",{w:44,height:48,size:20,label:"开始专注 "+t.title}):
    t.fixed?txt("固定","small",{w:38,center:true}):null;
  return {...row(lead,check,content,paper&&txt(time,"quiet",{w:42,size:11,right:true}),tail),timeline:!!timeline,first:!!first,last:!!last,gap:0,min:60};
}
function focusCard(){
  const f=M.s.focus,t=taskBy(f?.taskId);
  if(!f||!t)return;
  const minutes=Math.round(f.durationMs/60000)||taskFocusMinutes(t),finished=!f.paused&&f.endsAt<=Date.now();
  return card(
    row(txt(finished?"本轮结束":f.paused?"已暂停":"正在专注","brand",{size:14}),txt("共 "+minutes+" 分钟","small",{right:true,w:-1})),
    row(txt(t.title,"heading",{lines:3}),{k:"clock",...f,w:minutes>=100?112:101,h:46}),
    t.step&&t.title.trim()!==t.step.trim()&&txt(t.step,"quiet"),
    {k:"bar",h:4,...f},
    finished&&txt("计时结束了。确认实际投入后，再决定任务是否完成。","quiet"),
    row(!finished&&btn(f.paused?"继续":"暂停",()=>act(f.paused?"focus.resume":"focus.pause",{sessionId:f.sessionId}),"primary"),
      btn(finished?"确认本轮投入":"结束本轮",()=>reviewFocus(f),finished?"primary":"soft")));
}
async function reviewFocus(f){
  if(!f.paused&&f.endsAt>Date.now())await act("focus.pause",{sessionId:f.sessionId},true);
  go("focusReview",{id:f.sessionId});
}
function focusReview({id}){
  const f=M.s.focus;
  if(!f||f.sessionId!==id)return page("本轮投入",[txt("这一轮已经处理。")]);
  const task=taskBy(f.taskId),elapsed=elapsedMinutes(f),p=progress(task);
  const discard=()=>confirm("不记录这轮投入？","停止计时。之前的记录和任务状态保持不变。",async()=>{
    await act("focus.stop",{sessionId:id},true);home("today");
  });
  return page("本轮投入",[
    card(txt(task.title,"heading"),txt("原估时 "+p.estimate+" 分钟   ·   此前已投入 "+p.invested+" 分钟","quiet"),
      txt(elapsed?"本轮已计时 "+elapsed+" 分钟":"未满 1 分钟，可以继续计时。","brand")),
    elapsed>0&&field("minutes","实际投入分钟数",elapsed,"number"),
    elapsed>0&&txt("按整分钟记录，可调低。是否做完由你决定。","quiet"),
    f.paused&&btn("继续计时",async()=>{await act("focus.resume",{sessionId:id},true);home("today");},"soft")
  ],[row(btn("不记录",discard,"quiet"),elapsed>0&&btn("确认投入",async v=>{
    const r=await act("focus.record",{sessionId:id,minutes:Number(v.minutes)},true);
    replace("focusReceipt",{id:r.recordId});
  },"primary",{grow:2}))]);
}
function undoEntry(entry){
  return confirm("撤销这次投入？","只减去本次的 "+entry.minutes+" 分钟，保留任务和后续修改。",async()=>{
    await act("focus.undo",{id:entry.id});
    if(front()==="focusReceipt")home("today");
  });
}
function focusReceipt({id}){
  const entry=idOf(M.s.focusLog,id);
  if(!entry||entry.undone)return page("专注记录",[txt("这条记录已撤销。")]);
  const task=taskBy(entry.taskId),p=progress(task);
  const rounds=M.s.focusLog.filter(r=>r.taskId===task.id&&!r.undone).length;
  return page("专注记录",[
    card(txt((rounds>1?"第 "+rounds+" 轮":"第一轮")+"  ·  投入 "+entry.minutes+" 分钟","brand"),txt(task.title,"heading"),
      txt("累计投入 "+p.invested+" 分钟   ·   原估时 "+p.estimate+" 分钟","quiet"),
      txt(task.done?"任务已完成":p.left?"按原估时还需 "+p.left+" 分钟。可以先休息，回来接着做。":"已经达到预计时长。这件事做完了吗？")),
    !task.done&&btn("我已做完这项任务",async()=>{await toggle(task);home("today");},"soft"),
    btn("撤销这次记录",()=>undoEntry(entry),"quiet")
  ],[row(btn("回到今日",()=>home("today"),"quiet"),
    !task.done&&!task.fixed&&!M.s.focus&&btn(p.next?"再做 "+p.next+" 分钟":"追加时间",()=>start(task),"primary",{grow:2}))]);
}
function focusHistory(d){
  const entries=(M.s.focusLog||[]).filter(r=>!r.undone&&(!d.taskId||r.taskId===d.taskId)).reverse();
  const limit=d.limit||24;
  return page("专注记录",[
    !entries.length&&txt("还没有确认过的投入记录。","quiet"),
    ...entries.slice(0,limit).map(r=>card(txt(taskBy(r.taskId)?.title||"原任务","heading"),
      txt(r.day+"  "+clock(new Date(r.endedAt))+"  ·  "+(r.source==="agent"?"教练提议":"自主开始"),"small"),
      row(txt(r.minutes+" 分钟","brand"),btn("撤销",()=>undoEntry(r),"quiet",{w:74})))),
    entries.length>limit&&btn("更多记录",()=>{d.limit=limit+24;})
  ]);
}
function overdue(){
  const tasks=M.due||[];
  if(!tasks.length)return;
  const t=tasks[0];
  return card(row(txt("已过计划时间","brand"),tasks.length>1&&btn("另有 "+(tasks.length-1)+" 项",()=>go("due"),"link",{w:90})),
    txt(t.title,"heading"),txt(schedule(t)+"，需要换个时间吗？","quiet"),
    row(btn("改时间",()=>go("task",{t,move:true}),"primary"),
      btn("稍后提醒",()=>{remember(t,Date.now()+15*60000);sync();},"soft"),
      btn("跳过提醒",()=>{remember(t,"skip");sync();},"quiet")));
}
let paperRevision=0;
let pulseMinutes=0, pulseTask="";
function labelDuration(n){
  return n < 60 ? n+" 分钟" : Math.floor(n/60)+" 小时"+(n%60?" "+n%60+" 分":"");
}
function agenda(){
  const s=M.s,d=M.day||date(),when=new Date(d+"T12:00:00"),day=when.getDay();
  const rows=s.tasks.filter(t=>t.date===d&&(!filter||filter===t.categoryId)).sort((a,b)=>(a.time||"99").localeCompare(b.time||"99"));
  const open=rows.filter(t=>!t.done),done=rows.length-open.length;
  const minutes=open.reduce((n,t)=>n+progress(t).next,0);
  const monday=s.settings.mondayFirst!==false,w0=plus(d,-(monday?(day+6)%7:day));
  const scene=localStorage.getItem("rixu-scene")||"coast",paper=scene==="paper",pulse=scene==="pulse",coast=scene==="coast";
  const total=rows.length, ratio=total?done/total:0;
  const state=total?("已完成 "+done+" / "+total+(minutes?"  ·  本轮预计 "+labelDuration(minutes):open.length?"  ·  还有任务待确认":"  ·  清单已完成")):
    filter?"当前分类没有待办":d===date()?"今天还没有待办":"这一天没有待办";
  const pickDate=()=>go("calendar",{day:d});
  // Compose renders coastUi directly. Avoid generating and sending a second generic agenda.
  if(coast){
    const today=date(), pendingDays=new Set(s.tasks.filter(t=>!t.done).map(t=>t.date));
    const lead=d===today&&!s.focus&&open.find(t=>!t.fixed&&progress(t).next>0);
    const coastUi={
      day:d,weekday:"星期"+"日一二三四五六"[day],headline:(when.getMonth()+1)+"月"+when.getDate()+"日",
      caption:state,ratio,title:d===today?"今日清单":"当日清单",
      themeAction:on(themes),calendarAction:on(pickDate),noteAction:on(()=>go("note")),
      previousWeekAction:on(()=>showDay(plus(d,-7))),nextWeekAction:on(()=>showDay(plus(d,7))),
      todayAction:d!==today?on(()=>showDay(date())):"",
      filterAction:on(categoryFilter),filtering:!!filter,planAction:on(()=>go("plan",{day:d})),
      allAction:on(()=>home("tasks")),addAction:on(()=>go("task",{day:d})),
      days:Array.from({length:7},(_,i)=>{
        const value=plus(w0,i);
        return {value,label:(monday?"一二三四五六日":"日一二三四五六")[i],number:Number(value.slice(-2)),
          selected:value===d,hasTask:pendingDays.has(value),action:on(()=>showDay(value))};
      }),
      tasks:rows.slice(0,60).map(t=>({
        id:t.id,title:t.title,time:t.time||"待安排",done:t.done,fixed:t.fixed,
        strong:!t.done&&t.id===open[0]?.id,duration:taskFocusMinutes(t),
        ...progress(t),
        shortAction:t===lead&&progress(t).next>10?on(()=>start(t,10)):"",
        historyAction:progress(t).invested?on(()=>go("focusHistory",{taskId:t.id})):"",
        category:idOf(s.categories,t.categoryId)?.name||"",
        checkAction:on(()=>toggle(t)),editAction:on(()=>go("task",{t})),
        startAction:!t.done&&!t.fixed&&!s.focus&&t.date<=today?on(()=>start(t)):""
      })),
      activeFocus:focusCard(),
      extras:[overdue(),M.notificationAccess(),
        planLinks()].filter(Boolean)
    };
    return {top:[],body:[],foot:[],sea:true,coastUi,key:"today:"+d};
  }
  const ready=s.tasks.filter(t=>!t.fixed&&!t.done&&t.date<=date());
  let next=pulse?idOf(ready,pulseTask):null;
  next??=idOf(ready,s.nextId)||ready[0];
  const name=({coast:"晴海",paper:"纸间",pulse:"脉冲",classic:"原版"})[scene]||"原版";
  const top=[row(txt("日序","title",{size:25}),btn(name+"  ⌄",themes,"glass",{w:84,label:"切换场景，当前"+name}),btn("✎",()=>go("note"),"glass",{w:48,size:22,label:"打开随心记"}))];
  const hero=(paper?{...card(row(stack(txt((when.getMonth()+1)+" / "+when.getDate(),"date",{size:38}),txt("星期"+"日一二三四五六"[day],"quiet")), {k:"art",asset:"cat",w:102,h:68}),btn("打开日历  ›",pickDate,"link",{height:48}),txt(state,"quiet")),style:"paperhero"}:
    {...stack(txt("星期"+"日一二三四五六"[day],"",{size:15}),txt((when.getMonth()+1)+"月"+when.getDate()+"日","date",{size:36}),row({k:"water",value:ratio,w:23,h:23},txt(state,"",{size:13}))),pad:8,gap:5,a:on(pickDate),label:"打开日历，"+state});
  const week={...card({...row(
    btn("‹",()=>showDay(plus(d,-7)),"weekArrow",{w:28,size:22,label:"上一周"}),
    ...Array.from({length:7},(_,i)=>{
      const k=plus(w0,i),has=s.tasks.some(t=>t.date===k&&!t.done);
      return btn((monday?"一二三四五六日":"日一二三四五六")[i]+"\n"+Number(k.slice(-2))+(has?"\n•":"\n "),()=>showDay(k),d===k?"weekActive":"weekDay",{wrap:true,size:12,height:61,label:k+(d===k?"，已选中":"")+(has?"，有待办":"")});
    }),btn("›",()=>showDay(plus(d,7)),"weekArrow",{w:28,size:22,label:"下一周"})
  ),gap:1}),style:paper?"paperhero":"",pad:4,gap:0};
  const changePulse=(task)=>{pulseTask=task.id;pulseMinutes=0;};
  const listRows=rows.slice(0,60).map((t,i)=>item(t,{timeline:pulse,first:i===0,last:i===rows.length-1||i===59,strong:!t.done&&(t.id===(pulse?next?.id:open[0]?.id)),paper,select:pulse&&!s.focus&&!t.fixed&&!t.done?()=>changePulse(t):null}));
  const add=async v=>{
    const title=String(v.paperQuick??"").trim();
    if(!title)return;
    await act("task.save",{title,date:d,duration:15},true);
    paperRevision++;
  };
  const list={...card(row(txt(paper?"今日手帐":pulse?"专注队列":d===date()?"今日清单":"当日清单","heading",{size:21}),btn(filter?"已筛选":"筛选",categoryFilter,"quiet",{w:50,height:48}),btn("重新安排",()=>go("plan",{day:d}),"link",{w:73,height:48})),
    ...(pulse?[{k:"bar",h:4,value:ratio}]:[]),...listRows,
    !total&&btn("添加第一件事",()=>go("task",{day:d}),"soft",{height:48}),
    paper&&row(field("paperQuick","写下下一件要做的事…","","",{plain:true,max:150,submit:on(add)}),btn("↵",add,"soft",{w:48,height:48,label:"快速添加待办"})),
    line(),row(btn("✎  随心记",()=>go("note"),"link",{height:48}),btn("全部清单  ›",()=>home("tasks"),"link",{height:48}))),style:paper?"paperhero":"",gap:5};
  const pickPulse=(n)=>{pulseTask=next.id;pulseMinutes=n;};
  const f=s.focus,focused=taskBy(f?.taskId);
  const duration=pulseTask===next?.id&&pulseMinutes?pulseMinutes:next?Math.min(60,progress(next).next||10):25;
  const pulseHero=pulse&&f&&focused?{...card(
    {k:"dial",...f,h:214,minutes:Math.max(1,Math.round(f.durationMs/60000)),label:"当前专注倒计时"},
    focusCard()),style:"pulseHero",gap:4}:
    pulse&&next?{...card(
      {k:"dial",h:220,minutes:duration,a:on(values=>pickPulse(Number(values._picked))),label:"专注时长 "+duration+" 分钟，拖动外圈或使用下方快捷按钮"},
      row(...[5,15,25,45].map(n=>btn(n+" 分",()=>pickPulse(n),n===duration?"selected":"quiet",{height:48}))),
      txt(next.title,"heading",{center:true,lines:2,size:21}),
      next.step&&txt(next.step,"quiet",{center:true,lines:2}),
      btn("▷  开始专注",()=>start(next,duration),"primary",{height:52})),style:"pulseHero",gap:9}:null;
  return page("日序",[
    pulse?pulseHero:hero,week,d!==date()&&btn("回到今天",()=>showDay(date()),"soft",{height:48}),
    !pulse&&focusCard(),overdue(),list,
    paper&&{...card(txt("随心记","heading"),btn("记下此刻的想法…",()=>go("note"),"link",{height:48})),style:"sticky"},
    M.notificationAccess(),
    planLinks()
  ],[],{top,sea:false,coastUi:null,key:"today:"+d,scope:paper?"paper:"+d+":"+paperRevision:undefined});
}
function themes(){pick("切换界面",[["coast","晴海"],["pulse","脉冲"],["paper","纸间"],["classic","原版"]],v=>{localStorage.setItem("rixu-scene",v);draw();});}
function planLinks(){
  return {...row(btn("长期计划",()=>go("goals"),"link",{icon:"goals"}),btn("习惯改善",()=>go("habits"),"link",{icon:"habits"})),shortcuts:true};
}
function categoryFilter(){pick("任务分类",taskCategories("全部分类"),id=>{filter=id;showing=0;},filter||"","category");}
function tasks(){
  const tasks=M.s.tasks.filter(t=>(!filter||filter===t.categoryId)&&(!mode||(mode===2)===t.done)).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||"99").localeCompare(b.time||"99"));
  const body=[{...row(...["全部","待做","已完成"].map((x,i)=>btn(x,()=>{mode=i;showing=0;},i===mode?"primary":"surface"))),segment:mode},overdue()];
  let prev;
  for(const t of tasks.slice(0,60+showing)){
    if(prev!==t.date)body.push(txt(t.date===date()?"今天    "+t.date:t.date,"brand"));
    prev=t.date;body.push(card(item(t)));
  }
  if(tasks.length>60+showing)body.push(btn("更多任务",()=>{showing+=60;}));
  body.push(planLinks());
  return page("清单",body,[],{top:head("清单",btn("管理分类",()=>go("categories"),"quiet",{w:80}),btn(idOf(M.s.categories,filter)?.name||"全部分类",categoryFilter,"surface",{w:112,dropdown:true}))});
}
function taskEditor(d){
  const t=d.t||{},v=d.fields||{};
  const next=d.move?nextSlot(15):{};
  d.category??=t.categoryId||"";d.fixed??=!!t.fixed;
  const chosenDate=v.date??next.date??t.date??d.day??date(),chosenTime=v.time??next.time??t.time??"";
  const chosenDue=v.deadline??t.deadline??"";
  const choose=(key,value)=>{d.fields[key]=value;d.tick=uid();};
  const picker=(key,kind,value,caption)=>btn(caption,values=>choose(key,values._picked),"picker",{pick:kind,value,wrap:true,height:54,label:caption});
  return page(d.move?"更改时间":t.id?"编辑任务":"添加任务",[
    field("title","任务名称",v.title??t.title),field("step","第一步（选填）",v.step??t.step),
    row(txt("日期","quiet"),txt("开始时间","quiet")),
    row(picker("date","date",chosenDate,"日期 · "+chosenDate),picker("time","time",chosenTime,chosenTime?"时间 · "+chosenTime:"选择时间"),chosenTime&&btn("×",()=>choose("time",""),"quiet",{w:42,height:48,label:"清除开始时间"})),
    row(...[["今天",date()],["明天",plus(date(),1)],["后天",plus(date(),2)]].map(([t,k])=>btn(t,()=>{d.fields.date=k;d.tick=uid();},"soft"))),
    txt("预计总时长（分钟）","quiet"),field("duration","5 至 240 分钟",v.duration??t.duration??15,"number"),
    row(...[15,25,45,60].map(n=>btn(n+" 分",()=>{d.fields.duration=n;d.tick=uid();},"soft"))),
    choice("分类",idOf(M.s.categories,d.category)?.name||"未分类",()=>pick("分类",taskCategories("未分类"),id=>{d.category=id;},d.category,"category")),
    pair("固定时段","重新安排时保留",()=>{d.fixed=!d.fixed;},d.fixed?"已开":"已关"),
    row(picker("deadline","date",chosenDue,chosenDue?"截止 · "+chosenDue:"设置截止日（选填）"),chosenDue&&btn("×",()=>choose("deadline",""),"quiet",{w:48,height:48,label:"移除截止日期"})),field("notes","备注",v.notes??t.notes,"multiline"),
    t.id&&progress(t).invested>0&&pair("专注记录","已投入 "+progress(t).invested+" 分钟",()=>go("focusHistory",{taskId:t.id})),
    t.id&&!t.done&&!t.fixed&&!M.s.focus&&btn("自定专注时长",()=>go("timer",{t}),"soft")
  ],[btn("保存",async values=>{
    await act("task.save",{...t,...values,date:chosenDate,time:chosenTime,deadline:chosenDue,duration:Number(values.duration),categoryId:d.category,fixed:d.fixed});
    M.day=chosenDate;back();
  },"primary")],{scope:"task"+M.screen.id+(d.tick||"")});
}
register({today:agenda,tasks,task:taskEditor,focusReview,focusReceipt,focusHistory,
  calendar:d=>{
    const month=d.day.slice(0,7),start=month+"-01",first=new Date(start+"T12:00:00");
    const pendingDays=new Set(M.s.tasks.filter(t=>!t.done).map(t=>t.date));
    const selected=M.day||date();
    const index=M.s.settings.mondayFirst===false?first.getDay():(first.getDay()+6)%7;
    const daysInMonth=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
    const weekCount=Math.ceil((index+daysInMonth)/7);
    const move=n=>{first.setMonth(first.getMonth()+n);d.day=date(first);};
    return page("日历",[row(btn("‹",()=>move(-1)),txt(month,"heading",{center:true}),btn("›",()=>move(1))),
      row(...[...(M.s.settings.mondayFirst===false?"日一二三四五六":"一二三四五六日")].map(t=>txt(t,"small",{center:true}))),
      ...Array.from({length:weekCount},(_,w)=>({...row(...Array.from({length:7},(_,i)=>{
        const k=plus(start,w*7+i-index);
        const marked=pendingDays.has(k);
        return btn(String(Number(k.slice(-2))),()=>{M.day=k;home("today");},k===selected?"primary":k.startsWith(month)?"surface":"quiet",{
          calendarDay:k,marked,label:k+(k===selected?"，已选中":"")+(marked?"，有待办":"")
        });
      })),gap:2})),btn("回到今天",()=>{M.day=date();home("today");},"soft",{icon:"today",w:108})]);
  },
  themes:()=>page("外观",[btn("切换界面",themes)]),
  due:()=>page("逾期待办",[M.due.length?txt("需要换个时间吗？","heading"):txt("已全部处理。","quiet"),...M.due.map(t=>card(pair(t.title,schedule(t),()=>go("task",{t,move:true}),"改时间"),
    row(btn("15 分钟后提醒",()=>{remember(t,Date.now()+900000);sync();},"soft"),btn("跳过提醒",()=>{remember(t,"skip");sync();},"quiet"))))]),
  timer:({t})=>page("设置专注",[txt(t.title,"heading"),
    !progress(t).next&&txt("已达到原估时，可以追加一轮，或回到清单标记完成。","quiet"),
    field("minutes","专注分钟数",progress(t).next||10,"number")],
   [btn("开始专注",v=>start(t,v.minutes),"primary")]),
  plan:({day})=>page("重新安排",[field("from","开始时间",day===date()?nextSlot(0).time:"09:00"),field("minutes","可用分钟数",45,"number")],
    [btn("预览安排",async v=>{const r=await act("plan.preview",{day,from:v.from,minutes:Number(v.minutes)});if(r.proposal)go("proposal",{id:r.proposal.id});},"primary")]),
  categories:()=>page("分类",[
    ...M.s.categories.map(c=>row(txt((c.parent?"    ":"")+c.name),btn("删除",()=>confirm("删除分类","相关待办将改为未分类。",async()=>{await act("category.delete",{id:c.id});if(filter===c.id)filter="";draw();}),"danger",{w:66}))),
    field("name","新分类名称"),btn("添加分类",v=>act("category.add",{name:v.name}),"primary")
  ])
});
