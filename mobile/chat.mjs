import { turnRecovery } from "../src/agent-recovery.mjs";
import {M,load,uid,txt,btn,row,card,stack,pair,field,page,register,go,home,draw,back,act,adopt,request,date,clock,idOf,confirm,pick,on,toast,head,post,front,plus} from "./ui.mjs";
import {turnQueue} from "../src/agent-queue.mjs";
import {excerptText,excerptLimits,excerptSource} from "../src/context.mjs";

let temp="",temporary=[],tool,share=false,selected=[],revision=0,quote=null;
const thread=()=>idOf(M.s.threads,M.s.settings.threadId);
const role=()=>M.s.settings.roleId;
const key=()=>temp||thread()?.id||M.s.settings.draftId||"initial-"+role();
const inChat=()=>M.tab==="assistant"&&!M.screen;
function chatBlock(){
  if(!M.s.flags.assistant)return "paused";
  if(M.models.offline)return "offline";
  if(!M.models.connectionId||M.models.error||M.models.selected.id==="local")return "unconfigured";
  return "";
}
const blockTitle={offline:"当前离线，暂时无法对话",unconfigured:"连接模型后即可对话",paused:"助手已暂停"};
async function reconnect(){
  await load();
  if(chatBlock())toast(blockTitle[chatBlock()]);
}
function reset(){selected=[];tool=null;quote=null;share=false;revision++;}
function leaveTemp(){
  if(!temp)return;
  jobs.clear(temp);M.drafts.delete(temp);temp="";temporary=[];reset();
}
M.onLeave=tab=>{if(tab!=="assistant"){leaveTemp();reset();}};
M.chatInput=v=>{if("message" in v)M.drafts.set(key(),v.message);};
const refresh=k=>{if((inChat()&&k===key())||front()==="history")draw();};
const ledger=turnRecovery({storage:()=>localStorage,key:"rixu-android-agent-requests-v1"});
let recoveryTimer,recoveryBusy=false;
M.recoverAgent=async (retries=12)=>{
  if(temp||recoveryBusy||!ledger.pending().length)return;
  clearTimeout(recoveryTimer);
  recoveryBusy=true;
  try {
    const status=await ledger.check(requestId=>request("assistant/turn",{requestId,recover:true}));
    if(status.committed){
      await load().catch(()=>{});M.indexDocuments?.();if(inChat())draw();
      toast("查到上次发送的完成回执，没有重新发送。");
    }
    if(status.notFound)toast("上次有请求未查到完成回执，没有自动重发。");
    if(status.running&&retries>0)recoveryTimer=setTimeout(()=>{void M.recoverAgent(retries-1);},2600);
  }finally{recoveryBusy=false;}
};
const jobs=turnQueue({
  execute:async job=>{
    let timer;
    ledger.start(job.id,{temporary:job.payload.temporary});
    const poll=async()=>{
      if(job.status!=="running")return;
      try{
        const value=await request("assistant/turn",{requestId:job.id});
        const label=value.tools?.map(id=>idOf(M.tools,id)?.label).filter(Boolean).join("、");
        const partial=typeof value.partial==="string"?value.partial:"";
        if(job.status==="running"&&((label&&label!==job.label)||partial!==(job.partial||""))){
          if(label)job.label=label;
          job.partial=partial;refresh(job.key);
        }
      }catch{}
      if(job.status==="running")timer=setTimeout(poll,220);
    };
    timer=setTimeout(poll,160);
    try{
      const {day,...input}=job.payload;
      const value=await request("assistant",{...input,requestId:job.id,background:true},day);
      ledger.finish(job.id);
      adopt(value);M.syncReminders();return value.result;
    }catch(error){
      ledger.finish(job.id,{uncertain:error instanceof TypeError||error?.retryable===true||error?.status>=500});
      if(error.chatUnavailable||error.offline)await load().catch(()=>{});
      throw error;
    }finally{clearTimeout(timer);}
  },
  stop:requestId=>request("assistant/turn",{requestId,stop:true}),
  changed:refresh,
  settle(job,result,error){
    if(error){
      if(!M.drafts.get(job.key)){M.drafts.set(job.key,job.payload.text);revision++;}
      toast("已停止，消息可继续编辑");return;
    }
    if(job.key===temp){
      temporary.push({who:"user",text:job.payload.text},{who:"assistant",text:result.reply,trace:result.trace,model:result.model});
    }else{
      // If the user left the first turn before it finished, its new durable id may differ.
      // Queue order stays with the original lane, while later turns use the committed id.
      if(result.threadId && job.payload.draftId){
        for(const next of jobs.items(job.key)){
          next.payload.threadId=result.threadId;
          delete next.payload.draftId;
          delete next.payload.newThread;
        }
      }
      M.indexDocuments?.();
      if(!inChat()||job.key!==key())toast("对话已更新");
    }
  }
});
function selectThread(t){
  return act("thread.select",{id:t.id},true).then(()=>{leaveTemp();reset();home("assistant");});
}
async function newThread(){
  if(chatBlock()){home("assistant");toast(blockTitle[chatBlock()]);return;}
  const previous=key();
  if(temp||thread()||!M.s.settings.draftId||jobs.items(previous).length)await act("thread.new",{},true);
  leaveTemp();reset();M.historyLimit=36;
  if(!idOf(M.s.threads,previous)&&!jobs.items(previous).length)M.drafts.delete(previous);
  home("assistant");
}
function attach(doc){
  if(temp)throw Error("请在常规会话中引用资料");
  if(!doc)throw Error("未找到这份资料");
  if(selected.length>=5)throw Error("一次最多引用五份资料");
  if(!selected.includes(doc.id))selected.push(doc.id);
  M.drafts.set(key(),(M.drafts.get(key())||"").replace(/[@＠]$/u,""));
  revision++;home("assistant");
}
M.attach=attach;
function selectRole(){
  pick("切换角色",M.s.roles.map(r=>[r.id,r.name,r.style,r.id==="planner"?"today":r.id==="coach"?"habits":"spark"]),async id=>{
    if(id!==role()){await act("settings.update",{roleId:id});leaveTemp();reset();}
    home("assistant");
  },role(),"role");
}
function chooseTool(t) {
  if(t.id==="bills.prepare")return M.chooseFile(true);
  if(t.id.startsWith("ledger."))return M.enterBook();
  tool=t;revision++;
  if(!M.drafts.get(key())?.trim())M.drafts.set(key(),t.example||"");
  if(!inChat())home("assistant");
}
function quoteAction(m) {
  if(chatBlock()||temp||m.private||m.trace?.length||m.modelText!=null||!m.id)return "";
  const reference=excerptSource(m,thread(),M.models.connectionId);
  if(!reference)return "";
  return on(({_picked})=>{
    const whole=excerptText(m);
    const match=/^(\d+):(\d+)$/.exec(_picked||"");
    const start=match?Number(match[1]):0,end=match?Number(match[2]):whole.length;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<=start||end>whole.length)
      throw Error("请重新选择要引用的文字");
    if(end-start>excerptLimits.size)throw Error("片段过长，请缩短选区");
    if(!excerptSource(m,thread(),M.models.connectionId))throw Error("来源已变化，请重新选择");
    quote={id:m.id,start,end,comment:""};
  });
}
async function send(values,insert=false) {
  if(chatBlock())return toast(blockTitle[chatBlock()]);
  let text=(values.message??"").trim();
  if(!text&&!selected.length)return toast("请输入消息");
  if(text.length>1000)throw Error("消息请控制在 1000 字内");
  if(!M.s.flags.assistant)throw Error("助手已暂停");
  const attachments=[];
  for(const id of selected)attachments.push(await M.attachment(id));
  if(attachments.reduce((s,f)=>s+f.text.length,0)>24000)throw Error("所选资料超过 24000 字，请分开引用或先另存较短的片段。");
  if(attachments.length&&(M.models.offline||!M.models.connectionId))throw Error("引用资料需要先联网并连接模型");
  if(attachments.length&&!text)text="请总结所选资料。";
  const start=key();
  if(!temp&&!thread()&&!M.s.settings.draftId)await act("thread.new",{},true);
  const lane=key(),{id,model,base}=M.models.selected;
  const payload={text,roleId:role(),threadId:temp?"":thread()?.id||"",temporary:!!temp,day:date(),from:clock(new Date()),
    ...(!temp&&!thread()?{draftId:lane,newThread:true}:{}),
    tool:tool?.id||"",shareSchedule:share,streamReply:true,attachments,chatModel:{id,model,base,connectionId:M.models.connectionId},
    references:quote?[quote]:[]};
  M.drafts.delete(start);M.drafts.delete(lane);reset();
  M.jump=true;
  if(insert)void jobs.supplement(lane,payload)?.catch?.(e=>toast(e.message));
  else jobs.push(lane,payload);
}
const status={running:"正在处理",stopping:"正在停止",queued:"已排队",failed:"发送失败"};
function jobCard(j){
  const pending=j.status==="running",failed=j.status==="failed";
  return card(txt(j.payload.text,"",{lines:4}),
   ...j.payload.attachments.map(f=>txt("@ "+f.name,"small")),
   pending&&j.partial&&txt(j.partial,"",{selectable:true}),
   row(txt(j.error||j.label||status[j.status],"quiet"),failed&&!chatBlock()&&btn("重试",()=>jobs.retry(j),"link",{w:58}),
     j.status!=="stopping"&&btn(pending?"停止":"移除",()=>{void jobs.remove(j);},"link",{w:58})));
}
function message(m){
  const add=quoteAction(m);
  if(m.who==="user")return [{...card(...(m.files||[]).map(name=>txt("@ "+name,"quiet")),
    txt(add?excerptText(m):m.text,"",{selectable:true,add})),style:"tint",bubble:true}];
  const docs=M.messageFiles?.(m)||[];
  const clean=docs.filter(d=>["page","fence"].includes(d.reply.format)).reduce((s,d)=>s.replace(d.reply.raw,""),m.text).trim();
  return [
    ...(m.trace||[]).map(t=>txt(t.label,"brand",{size:13})),
    clean&&(add&&!docs.length?txt(excerptText(m),"",{selectable:true,add}):txt(clean.replace(/^#{1,5}\s+/gm,"").replace(/\*\*(.+?)\*\*/g,"$1"),"",{selectable:true})),
    ...docs.map(d=>card(pair(d.name,d.kind.toUpperCase(),()=>M.openDocument(d),"查看"))),
    ...(m.trace||[]).flatMap(t=>t.id==="bills.prepare"&&!temp?[btn("选择账单或截图",()=>M.chooseFile(true),"soft")]:
      t.status==="permission"?[btn("管理本机工具权限",()=>go("settings"),"soft")]:
      t.rows?.length?[btn("查看 "+t.rows.length+" 条结果",()=>go("results",{t}),"soft")]:[]),
    ...(m.proposalIds||[]).map(id=>idOf(M.s.proposals,id)).filter(Boolean).map(p=>card(pair(p.data.title||"操作预览",p.status==="pending"?"查看并确认":"已处理",()=>go("proposal",{id:p.id})))),
    row(txt(m.model||"助手","small"),add&&!docs.length&&btn("添加到对话",null,"link",{a:add,w:102,icon:"chatQuote",size:12})),
  ].filter(Boolean);
}
function conversation(){
  const messages=temp?temporary:M.s.messages.filter(m=>m.threadId===thread()?.id);
  const lane=key(),pending=jobs.items(lane),isRunning=pending[0]?.status==="running";
  const now=M.models,blocked=chatBlock(),source=blocked?blockTitle[blocked]:now.selected.model;
  const jump=!!M.jump;M.jump=false;
  const visible=messages.slice(-(M.historyLimit||36));
  const body=[messages.length>visible.length&&btn("显示更早消息",()=>{M.historyLimit=(M.historyLimit||36)+30;}),...visible.flatMap(message),...pending.map(jobCard)];
  const empty=!messages.length&&!pending.length;
  const last=empty&&!temp&&M.s.focusLog?.findLast(r=>!r.undone);
  const previous=last&&idOf(M.s.tasks,last.taskId);
  const canContinue=previous&&!previous.done&&!previous.fixed&&!M.s.focus;
  const prompts=temp?["帮我拆解一个目标","我有点累，怎么开始？","陪我复盘今天"]:
    [canContinue?"继续上次专注":"我有 20 分钟，帮我重新安排",last?"今天确认投入了多少分钟？":"这周想早点睡，怎么开始？","今天没按计划走，陪我复盘"];
  const suggestions=empty&&!blocked?prompts.map((q,i)=>
    btn(q,()=>{M.drafts.set(lane,q);revision++;},"surface",{icon:["clock","moon","today"][i]})):[];
  const quoteSource=quote&&idOf(messages,quote.id);
  const chips=[
    selected.length>1?btn("已引用 "+selected.length+" 份资料",()=>go("selectedFiles"),"soft",{icon:"layers",expand:true}):
      selected.length===1&&btn(M.files.get(selected[0])?.name||"资料已移除",()=>{selected=[];},"soft",{icon:"layers"}),
    quoteSource&&btn(excerptText(quoteSource).slice(quote.start,Math.min(quote.start+40,quote.end)),()=>{quote=null;},"soft",{icon:"chatQuote",edit:on(()=>go("quote",{m:quoteSource,ref:quote}))}),
    tool&&btn(tool.label,()=>{tool=null;},"soft",{icon:"spark"}),
  ].filter(Boolean);
  const mention=!temp?on(()=>go("files",{mention:true})):"";
  const input=field("message",isRunning?"补充要求或排队发送":temp?"发送临时消息":"说说你的计划，或卡住的地方",M.drafts.get(lane)||"","chat",{max:1000,mention});
  const chatUi={
    blocked,manualTask:on(()=>go("task",{day:date()})),manualNote:on(()=>go("note",{manual:true})),
    connect:on(blocked==="offline"?reconnect:()=>go(blocked==="paused"?"settings":"model")),
    connectLabel:blocked==="offline"?"检查网络":blocked==="paused"?"打开设置":"连接模型",
    empty,suggestions,chips,isRunning,temporary:!!temp,canSendFile:!!selected.length,source,
    title:temp?"临时对话":idOf(M.s.roles,role())?.name||"助手",
    role:on(selectRole),create:on(newThread),files:on(()=>go("files")),settings:on(()=>go("tools")),
    model:on(()=>go("model")),send:blocked?"":on(v=>send(v)),supplement:!blocked&&isRunning?on(v=>send(v,true)):"",
    notice:selected.length?"发送后，本次引用的正文会交给 "+source:temp?"由当前模型处理，离开即清除，不存入历史。":"",
    share:!isRunning&&!tool&&now.connectionId&&!now.offline?on(()=>{share=!share;}):"",sharing:share,
    tools:blocked?[]:M.tools.filter(t=>!temp||t.effect==="read").map(t=>({id:t.id,label:t.label,example:t.example,a:on(()=>chooseTool(t))}))
  };
  return page("助手",body,[input],{key:"chat-"+lane,scope:lane+"-"+revision,end:true,jump,
    chatUi,openHistory:on(()=>go("history",{drawer:true})),top:[]});
}
register({
  assistant:conversation,
  selectedFiles:()=>page("本轮资料",selected.map(id=>pair(M.files.get(id)?.name||"已移除",null,()=>{selected=selected.filter(f=>f!==id);if(!selected.length)back();},"移除")),
    [btn("继续添加",()=>go("files",{mention:true}),"primary")],{secure:true}),
  history(d){
    const recorded=new Map();
    for(const m of M.s.messages){
      if(!m.text?.trim()&&!m.files?.length&&!m.proposalIds?.length&&!m.trace?.length)continue;
      const terms=recorded.get(m.threadId)||"";
      recorded.set(m.threadId,m.private?terms:(terms+" "+(m.text||"").slice(0,160)).slice(-2400));
    }
    const groups=M.s.threads.filter(t=>recorded.has(t.id)).sort((a,b)=>b.updatedAt-a.updatedAt);
    const search=field("query","搜索标题、角色或内容",d.fields?.query,"",{search:true});
    const create=btn("新对话",newThread,"primary",{icon:"add"});
    return page("会话历史",[
      ...groups.map(t=>{
        const d=new Date(t.updatedAt),subject=idOf(M.s.roles,t.roleId)?.name||"日序";
        const section=date(d)===date()?"今天":date(d)===plus(date(),-1)?"昨天":date(d)>=plus(date(),-7)?"过去 7 天":"更早";
        const label=(date(d)===date()?"今天":date(d))+"  "+clock(d)+"  ·  "+subject+(jobs.items(t.id).length?"   ·   处理中":"");
        return {...row({...stack(txt(t.title,"",{lines:1,size:16}),txt(label,"small")),a:on(()=>selectThread(t))},
          btn("删除",()=>confirm("删除会话","同时移除关联的记忆和操作卡。",async()=>{
            jobs.clear(t.id);M.drafts.delete(t.id);await act("thread.remove",{id:t.id});M.indexDocuments();reset();draw();
          }),"quiet",{w:46})),pad:10,section,threadId:t.id,current:!temp&&t.id===thread()?.id,match:t.title+label+recorded.get(t.id)};
      }),!groups.length&&txt("还没有会话","quiet")],
      d.drawer?[row(create,btn("搜索",()=>{d.search=!d.search;},"soft"),btn("资料",()=>go("files"),"quiet"))]:[],
      {square:true,filter:"query",dismissHistory:d.drawer?on(back):"",searching:!!d.search,
       top:d.drawer?[...head("会话历史"), ...(d.search?[search]:[])]
          :[...head("会话历史",btn("新对话",newThread,"link",{w:72})),search]});
  },
  tools:()=>page("工具与会话",[
    btn(temp?"退出临时对话":"临时对话",()=>{if(temp)leaveTemp();else{temp=uid();reset();}back();},"soft"),
    btn("选择角色",selectRole),
    thread()&&!temp&&btn(thread().useMemory===false?"启用会话记忆":"关闭会话记忆",async()=>{await act("thread.memory",{id:thread().id,useMemory:thread().useMemory===false,enabled:thread().useMemory===false});back();}),
    ...M.tools.filter(t=>!temp||t.effect==="read").map(t=>pair(t.label,t.example,()=>chooseTool(t)))
  ]),
  results:({t})=>page(t.label,t.rows.map(x=>card(txt(x.label),txt(x.detail,"quiet")))),
  quote:({m,ref})=>page("引用消息",[txt(excerptText(m).slice(ref.start,ref.end),"",{selectable:true}),field("comment","添加评论",ref.comment,"multiline",{max:excerptLimits.comment})],
   [btn("引用到对话",v=>{quote={...ref,comment:v.comment??ref.comment};back();},"primary")])
});
