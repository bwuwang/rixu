// The labeling endpoint only accepts finite, non-identifying codes. Its request
// object cannot represent an amount, payee, user-defined account or free text.
const billHints=["公共交通","餐食","退款","红包","转账","工资","报销","奖金","快递","医疗","书籍"];
const billCodes={expense:["交通","餐饮","礼金","亲友","快递","医疗","书籍","学习"],income:["工资","奖金","报销","退款","红包","礼金"]};
export const labelPrompt="仅给交易类别建议。输入是数组，每行包含随机编号、收支方向、性质和候选类别。仅输出 JSON 数组，每项为 [编号,类别]。证据不足时类别用空字符串，不得添加任何字段。";
export function labelInputs(rows,page,available) {
  const links=new Map();
  for(const row of rows.slice(page*10,page*10+10)) {
    if (!row.selected || row.category || !billHints.includes(row.kind) || !billCodes[row.direction])continue;
    const choices=billCodes[row.direction].filter(code=>available(row.direction,code));
    if(!choices.length)continue;
    const id=Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,"0")).join("");
    links.set(id,{row,values:[id,row.direction,row.kind,choices]});
  }
  return {links,items:Array.from(links.values(),x=>x.values)};
}
export function validatedLabelText(items) {
  if(!Array.isArray(items)||!items.length||items.length>10)return null;
  const ids=new Set();
  const projected=[];
  for(const item of items){
    if(!Array.isArray(item)||item.length!==4)return null;
    const [id,direction,hint,choices]=item;
    if(typeof id!=="string"||!/^[a-f0-9]{16}$/.test(id)||ids.has(id)||
       !["expense","income"].includes(direction)||!billHints.includes(hint)||
       !Array.isArray(choices)||!choices.length||choices.length>8||new Set(choices).size!==choices.length||
       choices.some(c=>!billCodes[direction].includes(c)))return null;
    ids.add(id);
    projected.push([id,direction,hint,choices]);
  }
  const text=JSON.stringify(projected);
  return text.length>1000?null:text;
}
export function verifiedLabels(items,text) {
  let labels;
  try { labels=JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/gi,"")); } catch { return []; }
  if(!Array.isArray(labels)||labels.length>10)return [];
  const result=[];
  for(const [id,, ,choices] of items) {
    const matches=labels.filter(x=>Array.isArray(x)&&x[0]===id);
    if(matches.length===1 && matches[0].length===2 && choices.includes(matches[0][1]))result.push(matches[0]);
  }
  return result;
}
