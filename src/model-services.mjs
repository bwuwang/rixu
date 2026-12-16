// Only exact API bases get a built-in balance query. Chat compatibility alone
// says nothing about billing. Never try paths on an unknown server by guessing.
export const servicePresets = [
  ["OpenAI","https://api.openai.com/v1","openai"],
  ["DeepSeek","https://api.deepseek.com","deepseek"],
  ["Kimi · 月之暗面","https://api.moonshot.cn/v1"],
  ["硅基流动 · SiliconFlow","https://api.siliconflow.cn/v1"],
  ["阿里云百炼 · 通义千问","https://dashscope.aliyuncs.com/compatible-mode/v1"],
  ["火山方舟 · 豆包","https://ark.cn-beijing.volces.com/api/v3"],
  ["智谱 · GLM","https://open.bigmodel.cn/api/paas/v4"],
  ["MiniMax","https://api.minimaxi.com/v1"],
  ["腾讯混元","https://api.hunyuan.cloud.tencent.com/v1"],
  ["百度千帆","https://qianfan.baidubce.com/v2"],
  ["OpenRouter","https://openrouter.ai/api/v1"],
  ["302.AI","https://api.302.ai/v1"],
  ["Google Gemini","https://generativelanguage.googleapis.com/v1beta/openai"],
  ["Anthropic · Claude","https://api.anthropic.com/v1"],
  ["xAI · Grok","https://api.x.ai/v1"],
  ["Groq","https://api.groq.com/openai/v1"],
  ["Mistral","https://api.mistral.ai/v1"],
  ["NVIDIA NIM","https://integrate.api.nvidia.com/v1"],
  ["Fireworks AI","https://api.fireworks.ai/inference/v1"],
  ["Kimi · 国际","https://api.moonshot.ai/v1"],
  ["阿里云百炼 · 国际","https://dashscope-intl.aliyuncs.com/compatible-mode/v1"],
  ["Z.ai · GLM","https://api.z.ai/api/paas/v4"],
].map(([label,base,id="custom"])=>({label,base,id}));

export function serviceBase(selected) {
  return selected.id==="custom" ? selected.base : servicePresets.find(x=>x.id===selected.id)?.base;
}

// Normalize pasted endpoints for matching only. The transport independently
// validates public addresses, DNS results and redirects before sending a key.
export function serviceAddress(value) {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length > 512 || !/^https:\/\//i.test(text) || /[^\x21-\x7e]|[\\?#@%]/.test(text)) return "";
  try {
    const url = new URL(text);
    if (!url.hostname.includes(".") || /(^|\.)(localhost|local|internal|home|lan)$/.test(url.hostname)) return "";
    return url.origin + url.pathname.replace(/\/+$/,"").replace(/\/(?:chat\/completions|models)$/,"").replace(/\/+$/,"");
  } catch { return ""; }
}

export function readServiceImport(text) {
  if (typeof text!=="string" || text.length > 16384) throw Error("配置过长，请只粘贴单个连接。");
  let item;
  try { item=JSON.parse(text.trim()); } catch { throw Error("请粘贴完整的 JSON 连接配置。"); }
  if (!item || typeof item!=="object" || Array.isArray(item)) throw Error("请一次导入一个连接。");
  const name = String(item.provider || "").toLowerCase();
  const preset = servicePresets.find(x=>x.label.toLowerCase().split(" · ")[0]===name || new URL(x.base).host===name);
  const base = serviceAddress(item.baseURL ?? item.baseUrl ?? item.base_url ?? item.apiUrl ?? item.api_url ?? item.base ?? preset?.base);
  if (!base) throw Error("请提供完整的 HTTPS 地址 baseUrl 或预设服务商。");
  const key = item.apiKey ?? item.api_key ?? item.key ?? "";
  const model = item.model ?? item.modelId ?? "";
  if (typeof key!=="string" || key && !/^[!-~]{1,512}$/.test(key)) throw Error("密钥格式有误，可移除密钥后手填。");
  if (typeof model!=="string" || !/^[a-zA-Z0-9._:/@+-]{0,150}$/.test(model) || key && model===key) throw Error("请检查模型 ID。");
  const balance = parseBalanceConfig(item.balance ?? (item.balanceUrl || item.balanceField ?
    {url:item.balanceUrl,field:item.balanceField,currency:item.balanceCurrency ?? item.currency} : null),base);
  return {base,key,model,balance};
}

export function serviceLabel(selected) {
  const base=serviceBase(selected);
  return servicePresets.find(x=>x.base===base)?.label || selected.label || "自定义";
}

export function parseBalanceConfig(value, base) {
  if (value==null || value==="auto" || value.kind==="auto") return null;
  if (value==="off" || value===false || value.kind==="off") return {kind:"off"};
  const path=String(value.path || value.url || "").trim();
  let endpoint;
  try {
    const root = new URL(base);
    if (!/^https:\/\//i.test(path) && !/^\/(?!\/)/.test(path)) throw Error();
    endpoint=new URL(path,root.origin);
    if (root.protocol!=="https:" || root.origin!==endpoint.origin || /[\\%@?#\s]/.test(path) ||
        /(?:^|\/)\.{1,2}(?:\/|$)/.test(path) || endpoint.pathname.length>180 ||
        !/^(\/[A-Za-z0-9_.~-]+)+\/?$/.test(endpoint.pathname)) throw Error();
  } catch {throw Error("余额地址须为同源 HTTPS 地址或以 / 开头的路径，不能含参数。");}
  const field=String(value.field || "").trim().replace(/\[(\d+)\]/g,".$1");
  if (field.length>120 || !/^[\w-]+(?:\.[\w-]+){0,11}$/.test(field) ||
      field.split(".").some(x=>["__proto__","constructor","prototype"].includes(x))) throw Error("请填写金额字段，例如 data.balance。");
  const currency=String(value.currency||"").toUpperCase();
  if (!["CNY","USD","EUR","CREDITS"].includes(currency)) throw Error("请选择余额币种或额度单位。");
  return {kind:"field",path:endpoint.pathname,field,currency};
}

export function balancePlan(selected) {
  if (!selected || selected.id==="local") return null;
  const base=serviceBase(selected);
  const config=parseBalanceConfig(selected.balance,base);
  if (config) return config.kind==="off" ? null : config;
  switch(base) {
    case "https://api.deepseek.com":
    case "https://api.deepseek.com/v1":
      return {kind:"deepseek",path:"/user/balance"};
    case "https://api.moonshot.cn/v1":
    case "https://api.moonshot.ai/v1":
      return {kind:"kimi",path:"/v1/users/me/balance",currency:base.endsWith(".cn/v1")?"CNY":"USD"};
    case "https://openrouter.ai/api/v1":
      return {kind:"key",path:"/api/v1/key",currency:"USD"};
    case "https://api.302.ai/v1":
      return {kind:"302",path:"/dashboard/balance",field:"data.balance",currency:"PTC"};
    default: return null;
  }
}

export function projectBalance(plan, raw) {
  if (raw?.success === false || raw?.error) throw Error("invalid response");
  if (plan.kind==="deepseek") {
    return {available:raw.is_available,items:raw.balance_infos.slice(0,2).map(x=>({
      currency:x.currency, total:x.total_balance, paid:x.topped_up_balance, gift:x.granted_balance
    }))};
  }
  if (plan.kind==="kimi") {
    const x=raw.data;
    return {items:[{total:x.available_balance,paid:x.cash_balance,gift:x.voucher_balance}]};
  }
  if (plan.kind==="key") return {items:[{total:raw.data.limit_remaining}]};
  const total=plan.field.split(".").reduce((node,key)=>node!=null && typeof node==="object" &&
    Object.hasOwn(node,key) ? node[key] : undefined, raw);
  return {items:[{total}]};
}

// Both the native bridge and desktop service expose numeric billing fields only.
export function balanceResult(plan, data) {
  const number=value=>{
    if (typeof value!=="number" && !(typeof value==="string" && /^-?\d{1,15}(\.\d{1,16})?$/.test(value.trim())) ||
        !Number.isFinite(Number(value)) || Math.abs(Number(value))>Number.MAX_SAFE_INTEGER) throw Error("invalid amount");
    return Number(value);
  };
  if (plan.kind==="key" && data.items[0]?.total===null) return {kind:"key",unlimited:true,items:[]};
  if (!Array.isArray(data.items) || !data.items.length || data.items.length>2) throw Error("missing data");
  const items=data.items.map(item=>{
    const currency=plan.currency || item.currency;
    if (!["CNY","USD","EUR","CREDITS","PTC"].includes(currency)) throw Error("invalid currency");
    return {currency,total:number(item.total),...(item.paid!=null?{paid:number(item.paid)}:{}),
      ...(item.gift!=null?{gift:number(item.gift)}:{})};
  });
  return {kind:plan.kind==="key" ? "key" : "account",
    available:typeof data.available==="boolean" ? data.available : items.some(item=>item.total>0),items};
}
