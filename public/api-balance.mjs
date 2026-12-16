import {balancePlan, serviceLabel} from "../src/model-services.mjs";

const interval = 5 * 60_000;
const units = {CNY:"¥", USD:"$", EUR:"€", CREDITS:"", PTC:""};
const amount = (item, field="total") => {
  const n = item[field];
  const small = n!==0 && Math.abs(n)<0.000001;
  const text = small ? (n>0?"<0.000001":">-0.000001") :
    n.toLocaleString("zh-CN",{minimumFractionDigits:item.currency==="CREDITS"?0:2,maximumFractionDigits:6});
  return units[item.currency]+text+(item.currency==="CREDITS"?" 点":item.currency==="PTC"?" PTC":"");
};

export function createBalanceMonitor({ui,h,icon,experience,request}) {
  let cache, timer, replyTimer;
  function active() {
    const id=ui.models?.connectionId;
    const mapping=JSON.stringify(ui.models?.selected?.balance || null);
    if (!cache || id!==cache.id || mapping!==cache.mapping) {
      clearTimeout(timer);
      clearTimeout(replyTimer);
      const plan = id && balancePlan(ui.models.selected);
      cache={id,mapping,plan,attempt:0,success:0,error:"",reading:null,busy:false};
    }
    return cache;
  }
  const visible = () => !document.hidden && !ui.temporary && !!document.querySelector(
    '.conversation-head [data-balance-view],.settings-card [data-balance-view],dialog[open] [data-balance-view]');
  const title = plan => plan?.kind==="key" ? "密钥剩余额度" : plan?.currency==="CREDITS" ? "剩余点数" : "账户余额";
  const stamp = time => new Date(time).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false});

  function content(view) {
    const {plan,reading,busy,error,success}=active();
    const key = plan?.kind==="key";
    const value = reading?.unlimited ? "未设上限" : reading?.items.map(x=>amount(x)).join(" · ");
    const warning = !!error || reading?.available===false;
    const label = title(plan);
    if (view==="chip") {
      const short = reading?.unlimited ? "无上限" : value || (busy?"查询中":"重试");
      return `<button class="credit-chip" type="button" data-action="usage-open" data-warning="${warning}"
        aria-label="用量与费用，${label}${error?"更新失败":h(short)}">${icon("meter")}
        <span>${error&&reading?"上次 ":key?"额度 ":""}${h(short)}</span></button>`;
    }
    const detailed=view==="detail";
    const tag = detailed ? serviceLabel(ui.models.selected)+" · " : "";
    const status = busy ? "正在更新…" : error ? (success?"上次成功 "+stamp(success)+" · ":"")+error :
      success ? stamp(success)+" 更新"+(reading.available===false?" · 当前不可用":"") : "等待查询";
    return `<div class="credit-card" data-warning="${warning}" aria-busy="${busy}">
      <div class="credit-head"><span>${h(tag)}${label}</span>
        <button type="button" class="credit-refresh" data-action="balance-refresh" aria-label="刷新余额" ${busy?"disabled":""}>${icon("retry")}</button>
      </div>
      <div class="credit-amount" aria-live="polite">${h(value || "—")}</div>
      ${detailed && reading ? reading.items.map(item=>{
        const parts=[];
        if (item.paid!=null) parts.push("充值 "+amount(item,"paid"));
        if (item.gift!=null) parts.push("赠送 "+amount(item,"gift"));
        return parts.length ? `<div class="credit-parts">${h(parts.join("　"))}</div>` : "";
      }).join("") : ""}
      <div class="credit-status">${h(status)}</div>
      ${detailed ? `<div class="credit-foot">${key?"仅显示此密钥的限额，账户余额请到服务商查看。":"由服务商返回，结算可能有延迟。"}前台每 5 分钟更新。</div>` : ""}
    </div>`;
  }

  function panel(view="card") {
    if (!ui.models?.connectionId || ui.temporary) return "";
    if (!active().plan) return view==="chip" ? "" :
      `<p class="credit-inactive">${icon("meter")}${ui.models.selected.balance?.kind==="off" ? "余额监测已关闭" : "暂无余额接口，可在「管理 API 连接」中配置。"}</p>`;
    return `<div data-balance-view="${view}">${content(view)}</div>`;
  }

  function paint(animate=false) {
    for (const node of document.querySelectorAll("[data-balance-view]")) {
      const focused = node.contains(document.activeElement);
      node.innerHTML=content(node.dataset.balanceView);
      if (focused) node.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
      const target=node.querySelector(".credit-amount,.credit-chip span");
      if (animate && target) experience.effects.animate(target,{opacity:[.4,1],transform:["translateY(3px)","none"]},240);
    }
  }
  async function load() {
    const snapshot=active();
    if (!snapshot.plan || snapshot.busy || !visible()) return;
    clearTimeout(timer);
    clearTimeout(replyTimer);
    snapshot.busy=true;
    snapshot.attempt=Date.now();
    paint();
    try {
      const result=await request("/api/model/balance",{connectionId:snapshot.id});
      if (active()!==snapshot) return;
      snapshot.reading=result;
      snapshot.success=Date.now();
      snapshot.error="";
    } catch(e) {
      if (active()!==snapshot) return;
      snapshot.error=e.status ? e.message : "更新失败，请稍后重试。";
    } finally {
      snapshot.busy=false;
      if (active()===snapshot) {
        paint(!snapshot.error);
        sync();
      }
    }
  }
  function sync() {
    const state=active();
    clearTimeout(timer);
    if (!state.plan || !visible() || state.busy) return;
    const remaining=state.attempt+interval-Date.now();
    if (remaining<=0 || remaining>interval) void load();
    else timer=setTimeout(sync,remaining);
  }
  function afterReply() {
    const state=active();
    if (!state.plan || ui.temporary) return;
    clearTimeout(replyTimer);
    replyTimer=setTimeout(()=>{
      if (active()!==state) return;
      if (visible()) void load();
      else state.attempt=0;
    },2500);
  }
  document.addEventListener("visibilitychange",sync);
  window.addEventListener("rixu-resume",sync);
  return {panel,sync,afterReply,refresh:()=>{void load();},label:serviceLabel};
}
