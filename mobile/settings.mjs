import {M,uid,txt,btn,row,card,pair,field,page,register,go,home,draw,back,act,adopt,request,load,idOf,confirm,pick,toast,head,front} from "./ui.mjs";
import {meteringKey,usageTotals} from "../src/context.mjs";
import {balancePlan,parseBalanceConfig,serviceBase,servicePresets} from "../src/model-services.mjs";
const settings=v=>act("settings.update",v,true);
const toggle=(id,title,hint,def=false)=>{const enabled=M.s.settings[id]??def;return pair(title,hint,()=>settings({[id]:!enabled}),enabled?"已开":"已关");};
const open=(title,target,hint="")=>pair(title,hint,()=>go(target));
function options(){
  const s=M.s.settings;
  const access=(id,name)=>pair(name,"允许助手在本机调用工具",()=>settings({toolScope:id,allowed:!s.toolAccess[id]}),s.toolAccess[id]?"已开":"已关");
  return page("设置",[
    card(txt("日常","brand"),M.alertOption(),M.notificationAccess(),toggle("haptics","触感反馈",null,true),toggle("confetti","完成礼花",null,true),
      toggle("reduceMotion","减少动态效果"),toggle("mondayFirst","周一作为第一天",null,true),
      pair("明暗",({light:"明亮",dark:"深色",time:"随时间"})[s.theme],()=>pick("明暗",[["time","随时间"],["light","明亮"],["dark","深色"]],theme=>settings({theme}),s.theme))),
    card(txt("助手与隐私","brand"),open("模型连接","model",modelLabel()),open("角色与记忆","roles"),
      access("ledger","账本工具"),access("habits","习惯工具"),toggle("noteModelArchive","随心记智能归档","允许当前模型阅读新建的随心记"),
      toggle("hideBalances","隐藏账本金额"),open("截屏保护","privacy"),
      pair("启用助手",null,()=>act("admin.flags",{assistant:!M.s.flags.assistant}),M.s.flags.assistant?"已开":"已关")),
    open("本机活动","admin"),txt("日序   1.2.3","quiet")
  ]);
}
function modelLabel(){
  return M.models.offline?"当前离线":M.models.selected.model||"未连接模型";
}
function connection(d){
  const {selected,catalog=[],connectionId,offline}=M.models;
  const provider=idOf(catalog,d.provider||selected.id)||catalog[0];
  if(!provider)return page("模型连接",[txt("设备的模型服务暂不可用。"),btn("刷新",load)]);
  const same=provider.id===selected.id;
  const draft=d.fields||{};
  const perform=(values,discover)=>{
    if(d.pending)return;
    const current=M.screen;
    const params={...values,provider:provider.id,useSaved:same&&!values.key};
    d.pending=true;
    void (async()=>{
      try{
        const ticket=await request(discover?"model/discover":"model/test",params);
        if(current!==M.screen)return;
        if(discover){
          if(!ticket.models?.length)return toast("未找到模型，可手动输入模型 ID");
          return pick("可用模型",ticket.models.map(m=>[m,m]),id=>{d.fields.model=id;d.tick=uid();},d.fields?.model||selected.model);
        }
        const result=await request("model/activate",{...ticket,...(same&&(!selected.base||selected.base===params.base)?{balance:selected.balance}:{})});
        adopt(result);await load();toast("模型已连接");if(current===M.screen)back();
      }catch(e){toast(e.message);}
      finally{d.pending=false;if(current===M.screen)draw();}
    })();
  };
  return page("模型连接",[
    txt(offline?"当前离线，联网后可使用对话":connectionId?selected.label+"   ·   "+selected.model:"连接模型后即可与教练对话","brand"),
    pair("服务商",provider.label,()=>pick("选择服务商",catalog.map(p=>[p.id,p.label]),id=>{if(id!==provider.id){d.provider=id;d.fields={};d.tick=uid();}},provider.id)),
    provider.id==="custom"&&field("base","HTTPS 接口地址",draft.base??(same?selected.base:"")),
    provider.id==="custom"&&btn("从常用地址选择",()=>pick("服务地址",servicePresets.filter(p=>p.id==="custom").map(p=>[p.base,p.label]),base=>{d.fields={base};d.tick=uid();})),
    field("key",same?"留空沿用此地址的密钥":"API Key",draft.key,"password"),
    field("model","模型 ID",draft.model??(same?selected.model:"")),
    btn("列出可用模型",v=>perform(v,true),"soft"),
    txt("验证会发送一条测试消息。密钥由 Android 加密保管。","quiet"),
    open("用量与上下文","usage"),
    connectionId&&open("余额设置","balance"),
    connectionId&&balancePlan(selected)&&btn("查询余额",()=>{
      void request("model/balance",{connectionId}).then(x=>toast(x.unlimited?"未设限额":x.items.map(i=>i.total+" "+i.currency).join("  "))).catch(e=>toast(e.message));
    }),
    connectionId&&btn("断开当前连接",()=>confirm("断开连接","移除本机保存的模型凭据。",async()=>{adopt(await request("model/disconnect",{}));await load();back();}),"danger")
  ],[btn(d.pending?"正在连接…":"验证并连接",v=>perform(v,false),"primary")],{secure:true,scope:"connect"+M.screen.id+(d.tick||"")});
}
function roles(){
  const s=M.s.settings;
  return page("角色与记忆",[
    card(...M.s.roles.map((r,i)=>({...btn(r.name,()=>settings({roleId:r.id})),roleOption:true,
      detail:r.style,active:r.id===s.roleId,glyph:r.id==="planner"?"today":r.id==="coach"?"habits":"spark",number:i}))),
    btn("＋ 创建角色",()=>go("role"),"soft"),
    toggle("memoryEnabled","启用记忆","开启后，允许将已保存的偏好用于模型对话"),
    ...M.s.memories.map(m=>pair(m.content,m.scope==="shared"?"所有角色":idOf(M.s.roles,m.roleId)?.name,()=>go("memory",{m}))),
    s.memoryEnabled&&btn("添加记忆",()=>go("memory"),"soft")],[],{secure:true});
}
const menu=(menuIcon,item)=>({...item,menuIcon});
register({
  more:()=>page("更多",[
    card(menu("files",open("资料空间","files",M.files.size+" 份资料")),menu("notes",open("随心记","notes")),
      menu("ledger",pair("账本","收支、资产与预算",()=>M.enterBook()))),
    card(menu("goals",open("长期计划","goals")),menu("habits",open("习惯改善","habits"))),
    card(menu("history",pair("会话历史",null,()=>go("history",{drawer:true}))),menu("model",open("模型连接","model",modelLabel())),
      menu("roles",open("角色与记忆","roles")),menu("settings",open("设置","settings")))
  ]),
  settings:options,model:connection,roles,
  usage(d){
    const model=M.models.selected,key=meteringKey(model),rate=M.s.modelRates?.[key]||{},totals=usageTotals(M.s.modelUsage||[]);
    d.currency??=rate.currency||"CNY";
    return page("用量与上下文",[
      txt("全部模型累计 "+totals.calls+" 次调用","heading"),txt("输入 "+totals.input+"   ·   输出 "+totals.output+"   ·   缓存 "+totals.cached,"quiet"),
      ...Object.entries(totals.costs).map(([currency,cost])=>txt("估算费用 "+cost.toFixed(4)+" "+currency)),
      totals.unknownPrice>0&&txt(totals.unknownPrice+" 次缺少计价数据","small"),
      model.id!=="local"&&card(txt(model.model,"brand"),txt("上下文窗口，4096 至 32768","quiet"),
        field("window","窗口",d.fields?.window??M.s.modelWindows?.[key]??16384,"number"),
        pair("每百万 Token 价格",d.currency,()=>pick("币种",["CNY","USD","EUR"].map(x=>[x,x]),x=>d.currency=x,d.currency)),
        ...[["input","输入价格"],["hit","缓存命中价格"],["output","输出价格"]].map(([k,t])=>field(k,t,d.fields?.[k]??rate[k],"number")),
        btn("保存",async v=>{await act("model.pricing",{model,rate:{...v,currency:d.currency},reset:!v.input&&!v.output&&!v.hit,window:Number(v.window)});back();},"primary"))
    ],[],{secure:true});
  },
  balance(d){
    const {selected,connectionId}=M.models,config=selected.balance||{};
    const save=async balance=>{adopt(await request("model/balance-config",{connectionId,balance}));back();};
    return page("余额设置",[btn("使用服务商默认设置",()=>save(null),"soft"),
      btn("关闭查询",()=>save({kind:"off"})),txt("自定义同源接口","heading"),
      field("path","路径，如 /v1/balance",config.path),field("field","金额字段，如 data.balance",config.field),
      field("currency","单位",config.currency||"CNY")],
      [btn("保存自定义设置",v=>save(parseBalanceConfig(v,serviceBase(selected))),"primary")],{secure:true});
  },
  role:()=>page("创建角色",[field("name","名称"),field("style","角色的说话方式和行为偏好","","multiline")],
    [btn("创建并使用",async v=>{await act("role.add",v);back();},"primary")]),
  memory:d=>page("记忆",[field("content","偏好或习惯",d.m?.content,"multiline"),
    pair("使用范围",null,()=>{d.shared=!(d.shared??d.m?.scope==="shared");},(d.shared??d.m?.scope==="shared")?"所有角色":"当前角色"),
    d.m&&btn("删除记忆",async()=>{await act("memory.remove",{id:d.m.id});back();},"danger")
  ],[btn("保存",async v=>{await act("memory.save",{...d.m,content:v.content,scope:(d.shared??d.m?.scope==="shared")?"shared":"role"});back();},"primary")],{secure:true}),
  privacy(){
    const s=M.s.settings;
    return page("截屏保护",[txt("账本、资料和密钥页面始终保护。","quiet"),
      ...[["standard","仅敏感页面"],["strict","所有页面"],["custom","自选页面"]].map(([id,t])=>btn(t,()=>settings({captureMode:id}),id===s.captureMode?"selected":"surface")),
      ...Object.entries({today:"今日",tasks:"清单",assistant:"助手",notes:"随心记",goals:"长期计划",habits:"习惯改善",settings:"设置",admin:"本机活动"}).map(([id,t])=>{
        const checked=s.protectedPages.includes(id);return s.captureMode==="custom"&&pair(t,null,()=>settings({capturePage:id,blockCapture:!checked}),checked?"✓":"○");
      })],[],{secure:true});
  },
  admin(d){
    if(!d.started){d.started=true;void request("admin").then(x=>{d.admin=x.admin;if(front()==="admin")draw();}).catch(e=>toast(e.message));}
    return page("本机活动",[txt("专注 "+M.s.metrics.focuses+" 次    ·    助手 "+M.s.metrics.runs+" 次","brand"),
      pair("专注记录","查看已确认的投入，或撤销单次记录",()=>go("focusHistory")),
      ...(d.admin?.events||[]).slice(0,80).map(e=>txt(e.label))],[],{secure:true});
  }
});
