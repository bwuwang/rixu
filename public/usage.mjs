import { meteringKey, usageTotals } from "../src/context.mjs";

const number = n => n == null ? "未知" : n.toLocaleString("zh-CN");
const percent = n => n == null ? "未知" : (100*n).toFixed(1)+"%";
const money = (n,currency) => n==null ? "未估算" :
  currency+" "+(n>0&&n<1e-8?"< 0.00000001":n.toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:8}));
const purposes={chat:"对话",archive:"随记归档",probe:"连接测试",labels:"账单分类"};

export function createUsagePanel({ui,h,inputField,selectField,form,sheet}) {
  function message(row,ctx) {
    if(!row)return "";
    const fee=money(row.cost,row.price?.currency);
    return `<details class="call-meter"><summary>${row.calls>1?row.calls+' 次调用 · ':''}输入 ${number(row.input)} · 输出 ${number(row.output)} · ${h(fee)}</summary>
      <div>缓存命中 ${number(row.hit)} · 未命中 ${number(row.miss)}</div>
      ${row.price?`<div>每百万单价 · ${h(row.price.currency)}　输入 ${row.price.input} / 命中 ${row.price.hit} / 输出 ${row.price.output}</div>`:""}
      ${ctx?`<div>上下文估计 ${number(ctx.estimated)} / ${number(ctx.budget)} Token</div>
      <div>保留 ${ctx.turns} 轮 · 已压缩 ${ctx.compressed} 轮</div>`:""}
      <button type="button" class="text-button" data-action="usage-open">查看用量与费率</button>
    </details>`;
  }
  function overview(title,logs) {
    const t=usageTotals(logs);
    const cost=Object.entries(t.costs).map(([currency,n])=>h(money(n,currency))).join(" ＋ ")||"未估算";
    const hasInput=logs.some(r=>r.input!=null), hasOutput=logs.some(r=>r.output!=null);
    return `<section class="meter-block"><header><strong>${h(title)}</strong><small>${t.calls} 次调用</small></header>
      ${t.calls?`<div class="meter-grid">
        <span>输入<b>${number(hasInput?t.input:null)}</b></span>
        <span>输出<b>${number(hasOutput?t.output:null)}</b></span>
        <span>缓存命中率<b>${percent(t.ratio)}</b></span>
      </div>
      <p>费用估算　${cost}</p>
      <small>缓存明细覆盖 ${logs.filter(r=>r.hit!=null).length} 次 · 用量缺失 ${t.missing} 次 · 未估价 ${t.unknownPrice} 次</small>`:"<p>暂无模型调用</p>"}
    </section>`;
  }
  function markup(balance="") {
    const {state,models:{selected:model}}=ui;
    const logs=state.modelUsage||[];
    const key=meteringKey(model), price=state.modelRates?.[key];
    const window=state.modelWindows?.[key]??16384;
    const groups=new Map();
    for(const item of logs){
      const label=`${item.provider} / ${item.model} · ${purposes[item.purpose]||"其他"}`;
      if(!groups.has(label))groups.set(label,[]);
      groups.get(label).push(item);
    }
    const summary=overview("今日",logs.filter(x=>x.day===state.day))+overview("累计",logs)+
      (logs.length?`<details class="meter-list"><summary>按模型和用途查看</summary>
        ${Array.from(groups,([label,items])=>overview(label,items)).join("")}</details>`:"");
    const rate=(label,key)=>inputField(label,key,price?String(price[key].toFixed(8)).replace(/\.?0+$/,"")||"0":"",
      {placeholder:"未设置",attributes:'inputmode="decimal" maxlength="16" autocomplete="off"'});
    const setup=model.id==="local"?"<p class='note'>连接模型后可设置上下文窗口与费率。本地工具不计入用量。</p>":
      form("usage",`<strong class="meter-title">${h(model.label)} · ${h(model.model)}</strong>
        ${inputField("上下文窗口（Token）","window",window,{type:"number",attributes:'min="4096" max="32768" step="1" required'})}
        <p class="note">窗口包含预留的 1,500 输出和 256 安全余量。请勿超过模型支持的上限。</p>
        ${selectField("每百万 Token 单价","currency",[["CNY","人民币 CNY"],["USD","美元 USD"],["EUR","欧元 EUR"]],price?.currency||"CNY")}
        ${rate("普通输入","input")}${rate("缓存命中输入","hit")}${rate("输出","output")}
        <p class="note">按供应商公布的价格填写，三项均留空可关闭估价。新费率从下次调用生效，历史估算不变。实际扣费以供应商账单为准。</p>`,"保存设置");
    return sheet("用量与费用","仅统计供应商返回的数据。命中率按有缓存明细的输入 Token 加权。",balance+summary+setup);
  }
  return {message,markup};
}
