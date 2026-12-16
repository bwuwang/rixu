// rixu-native-visual-preview: 2026-12-13
import {completion,partyColors} from "../public/effects.mjs";
export const uid=()=>crypto.randomUUID();
export const pad=n=>String(n).padStart(2,"0");
export const date=(d=new Date())=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
export const plus=(day,n)=>{const d=new Date(day+"T12:00:00");d.setDate(d.getDate()+n);return date(d);};
export const clock=d=>pad(d.getHours())+":"+pad(d.getMinutes());
export const post=data=>window.rixuNative.postMessage(JSON.stringify(data));
export const toast=text=>{if(text)post({type:"toast",text:String(text).slice(0,180)});};
export const idOf=(rows,id)=>rows?.find(x=>x.id===id);
export const M={s:null,models:null,tools:[],tab:"today",screen:null,trail:[],drafts:new Map(),files:new Map(),revision:0,focus:null};
let routes={},frame=0,count=0,commands=new Map(),running=false;
export const register=map=>Object.assign(routes,map);
export function on(fn){if(!fn)return ""; const a=String(++count);commands.set(a,fn);return a;}
export const txt=(t,style="",props={})=>({k:"text",t:String(t??""),style,...props});
export const btn=(t,fn,style="link",props={})=>({k:"btn",t,style,a:on(fn),...props});
export const row=(...items)=>({k:"row",items:items.filter(Boolean)});
export const stack=(...items)=>({k:"stack",items:items.filter(Boolean)});
export const card=(...items)=>({k:"card",items:items.filter(Boolean)});
export const line=()=>({k:"rule",h:1});
export const field=(id,hint,t="",style="",props={})=>({k:"field",id,hint,t:String(t??""),style,...props});
export const pair=(title,description,fn,tag="›")=>({...row(stack(txt(title,"",{size:16}),description&&txt(description,"quiet",{lines:3})),txt(tag,"link",{w:-1,size:17})),a:on(fn),pad:9,
  ...(["已开","已关"].includes(tag)?{switchOn:tag==="已开"}:{})});
export const head=(title,...buttons)=>[row(...(M.screen?[btn("‹",back,"link",{w:36,size:31,label:"返回"})]:[]),txt(title,"heading",{lines:1}),...buttons)];
export const page=(title,body,foot=[],extra={})=>({top:head(title),body:body.filter(Boolean),foot,...extra});
export const front=()=>M.screen?.name||M.tab;
export const data=()=>M.screen?.data||{};
export function go(name,data={}){if(M.screen)M.trail.push(M.screen);M.screen={name,data,id:uid()};draw();}
export function replace(name,data={}){M.screen={name,data,id:uid()};draw();}
export function home(tab=M.tab){M.onLeave?.(tab);for(const view of [...M.trail,M.screen])view?.data.dispose?.();M.trail=[];M.screen=null;M.tab=tab;draw();}
export function back(){
  if(M.screen){M.screen.data.dispose?.();M.screen=M.trail.pop()||null;draw();}
  else if(M.tab!=="today")home("today");
  else return false;
  return true;
}
export const confirm=(title,note,yes)=>go("confirm",{title,note,yes});
register({confirm:d=>page(d.title,[txt(d.note)], [row(btn("取消",back,"soft"),btn("确认",async()=>{back();await d.yes();},"primary"))])});
export function pick(title,options,selected,current,kind="option"){
  go("pick",{title,options,selected,current,kind,secure:M.lastSecure});
}
export const choice=(label,value,fn,icon="layers")=>({...pair(label,value,fn),choiceField:icon});
export function taskCategories(first){
  return [["",first,"","layers"],...M.s.categories.map(c=>[c.id,c.name,idOf(M.s.categories,c.parent)?.name||"",
    ({study:"book",health:"habits",life:"sun",personal:"goals"})[c.id]||"layers"])];
}
register({pick:d=>page(d.title,d.options.map(([v,t,detail="",glyph=""],i)=>btn(t,async()=>{
  back();await d.selected(v);draw();
},"surface",{wrap:true,active:v===d.current,detail,glyph,number:i})),[],{
  top:[],choiceSheet:{title:d.title,kind:d.kind,close:on(back)},secure:d.secure
})});
export function adopt(result){
  if(result.state && (!M.s||result.state.version>=M.s.version))M.s=result.state;
  if(result.models)M.models=result.models;
  if(result.tools)M.tools=result.tools;
}
export const request=(path,input,day=date())=>window.rixuPreview("/api/"+path,input,day);
export async function load(){adopt(await request("state"));}
export async function act(type,values={},silent=false){
  const before=M.s;
  const res=await request("action",{day:date(),...values,type,requestId:uid()});
  adopt(res);
  if(type==="settings.update"||type==="admin.flags")M.updateOpening?.();
  const win=!values.dismiss&&["task.toggle","goal.mark","proposal.decide"].includes(type)?completion(before,M.s):null;
  const party=win&&M.s.settings.confetti!==false&&!M.s.settings.reduceMotion;
  if(party)post({type:"celebrate",big:!!win.big,...partyColors(localStorage.getItem("rixu-scene"))});
  if(win?.message)toast(win.message);
  else if(!silent&&(!win?.taskId||!party))toast(res.result?.notice);
  M.syncReminders?.(type);return res.result;
}
export function draw(){
  if(!M.s)return;
  const screen=front(),ui=M.s.settings;
  commands=new Map();count=0;
  const desc=routes[screen](data());
  const key=desc.key||M.screen?.id||screen;
  const scene=localStorage.getItem("rixu-scene")||"coast";
  const hour=new Date().getHours();
  const dark=scene==="pulse"||ui.theme==="dark"||(ui.theme==="time"&&(hour>=20||hour<5));
  const secure=!!desc.secure||!!M.bookOpen||ui.captureMode==="strict"||ui.captureMode==="custom"&&[M.tab,screen,...M.trail.map(v=>v.name)].some(v=>ui.protectedPages?.includes(v))||
    screen.startsWith("ledger")||M.tab==="ledger";
  M.lastSecure=secure;
  const nav=()=>({...row(...[["today","今日"],["tasks","清单"],["add","＋"],["assistant","助手"],["more","更多"]].map(([v,t])=>
    btn(t,()=>v==="add"?go("task",{day:M.day||date()}):home(v),v===M.tab?"selected":v==="add"?"primary":"muted",
      {icon:v,size:v==="add"?26:12,height:50,active:v===M.tab,...(v==="add"?{w:50,h:50}:{}),label:v==="add"?"添加待办":t}))),gap:4,dock:true});
  const foot=[...(desc.foot||[])].filter(Boolean);
  if(!M.screen&&!desc.noNav)foot.push(nav());
  post({...desc,body:desc.body.filter(Boolean),foot,key,frame:++frame,type:"screen",dark,scene,theme:ui.theme,secure,
    startupQuote:ui.startupWords===false?"":M.startupQuote,startupEnabled:!M.skipOpening&&ui.startupEnabled!==false,
    startupMs:ui.startupMs??3600,startupReplay:M.startupReplay||0,
    canBack:!!M.screen||M.tab!=="today",reduce:!!ui.reduceMotion,haptic:ui.haptics!==false});
}
window.runAction=async(rev,a,fields)=>{
  if(rev!==frame||running||!commands.has(a))return;
  const current=M.screen;
  if(current)current.data.fields={...current.data.fields,...fields};
  if(M.tab==="assistant"&&!M.screen)M.chatInput?.(fields);
  try{
    running=true;
    const op=commands.get(a)(fields);
    if(op?.then)await op;
    if(frame===rev)draw();
  }catch(e){toast(e.message||"操作未完成，请重试");}
  finally{running=false;}
};
window.rixuHandleBack=back;
window.nativeNavigate=home;
window.rixuPreviewNotice=toast;
window.rixuLedgerNotice=toast;
