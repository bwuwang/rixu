import { unzipSync } from "fflate";
import { SaxesParser } from "saxes";
import { csvGrid } from "./ledger-data.mjs";
import { categoryList } from "../src/finance.mjs";

const decoder=new TextDecoder("utf-8",{fatal:true});
const invalid=()=>{throw Error("账单格式无效或超出安全上限，请使用原始 .xlsx 或 UTF-8 CSV。");};
const limit=5200;
const cleanHeader=s=>String(s??"").normalize("NFKC").replace(/\s+/gu,"");
const pad=n=>String(n).padStart(2,"0");
const localName=name=>name.split(":").at(-1);

function parseXml(bytes,onOpen,onText=()=>{},onClose=()=>{}) {
  const parser=new SaxesParser();
  let depth=0;
  parser.on("doctype",invalid);
  parser.on("error",invalid);
  parser.on("opentag",tag=>{if(++depth>48)invalid();onOpen(localName(tag.name),tag.attributes);});
  parser.on("text",onText);
  parser.on("cdata",onText);
  parser.on("closetag",tag=>{--depth;onClose(localName(tag.name));});
  parser.write(decoder.decode(bytes)).close();
}
function excel(bytes) {
  let size=0, entries=0;
  const names=new Set();
  const files=unzipSync(bytes,{filter:part=>{
    if(++entries>180 || /vbaProject|embeddings\/|externalLinks\//i.test(part.name))invalid();
    if(!/^xl\/(?:workbook|sharedStrings|worksheets\/sheet[0-9]{1,3})\.xml$/.test(part.name))return false;
    if(names.has(part.name)||!part.originalSize||(size+=part.originalSize)>16*1024*1024)invalid();
    names.add(part.name);
    return true;
  }});
  let date1904=false;
  parseXml(files["xl/workbook.xml"]||invalid(),(name,a)=>{
    if(name==="workbookPr")date1904=/^(1|true)$/i.test(a.date1904);
  });
  const strings=[];
  if(files["xl/sharedStrings.xml"]) {
    let value="",inText=false;
    parseXml(files["xl/sharedStrings.xml"],name=>{
      if(name==="si")value="";
      if(name==="t")inText=true;
    },t=>{if(inText){value+=t;if(value.length>4096)invalid();}},name=>{
      if(name==="t")inText=false;
      if(name==="si"){if(strings.length>=90000)invalid();strings.push(value);}
    });
  }
  let candidate;
  for(const name of names){
    if(!name.startsWith("xl/worksheets/"))continue;
    const rows=[];
    let row=null, col=0, type="", capture=false, value="",formula=false;
    parseXml(files[name],(tag,a)=>{
      if(tag==="row"){row=[];col=0;formula=false;}
      if(tag==="c" && row){
        const ref=/^([A-Z]{1,3})\d+$/.exec(a.r||"");
        if(a.r&&!ref)invalid();
        if(ref)col=[...ref[1]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
        if(col<0||col>=64)invalid();
        type=a.t||"n";value="";
      }
      if(tag==="f")formula=true;
      capture=tag==="v"||tag==="t";
    },t=>{if(capture&&row){value+=t;if(value.length>4096)invalid();}},tag=>{
      if(tag==="v"||tag==="t")capture=false;
      if(tag==="c"&&row) {
        const text=type==="s" ? (/^\d+$/.test(value)?strings[Number(value)]:"") : value;
        row[col++]=(text||"").trim();
      }
      if(tag==="row"&&row) {
        if(rows.length>=limit)invalid();
        if(row.some(Boolean))rows.push(formula?[]:row);
        row=null;
      }
    });
    if(rows.some(header)){
      if(candidate)invalid();
      candidate=rows;
    }
  }
  return {grid:candidate||[],date1904};
}

function header(row) {
  const names=Array.from(row,cleanHeader);
  const field=pattern=>names.findIndex(s=>pattern.test(s));
  const stamp=field(/^(交易时间|日期|交易日期)$/), amount=field(/^金额(?:\(元\)|元)?$/);
  const flow=field(/^(收\/?支|类型|收支方向)$/);
  if(stamp<0||amount<0||flow<0)return null;
  const kind=field(/^(交易类型|交易分类)$/), status=field(/^(当前状态|交易状态|状态)$/);
  const ali=names.includes("交易分类")&&(names.includes("交易对方")||names.includes("收/付款方式"));
  const wx=!ali&&names.includes("交易时间") && (kind>=0||names.includes("交易对方")||names.includes("支付方式"));
  if(wx && (kind<0 || status<0))return null;
  return {stamp,amount,flow,kind,status,wx,ali,time:field(/^时间$/),category:field(/^分类$/),
    account:field(/^账户$/),target:field(/^转入账户$/)};
}
function parseDate(stamp,clock,date1904) {
  let date="",time="";
  if(/^\d{4,6}(?:\.\d+)?$/.test(stamp)) {
    const serial=Number(stamp);
    const value=new Date(Date.UTC(date1904?1904:1899,date1904?0:11,date1904?1:30)+Math.round(serial*86400)*1000);
    date=value.toISOString().slice(0,10);
    if(serial%1)time=value.toISOString().slice(11,16);
  } else {
    const dt=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(.+))?$/.exec(stamp);
    if(!dt)return null;
    date=dt[1]+"-"+pad(dt[2])+"-"+pad(dt[3]);clock=clock||dt[4];
  }
  if(!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return null;
  if(clock){
    if(/^0\.\d+$/.test(clock))clock=new Date(Math.round(Number(clock)*86400)*1000).toISOString().slice(11,16);
    const t=/^([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/.exec(clock);
    if(!t)return null;
    time=pad(t[1])+":"+t[2];
  }
  return {date,time};
}

function billGrid(bytes) {
  let grid,date1904=false;
  if(!bytes?.length||bytes.length>3000000)invalid();
  try {
    if(bytes[0]===80 && bytes[1]===75) ({grid,date1904}=excel(bytes));
    else {
      let text;
      try {text=decoder.decode(bytes);}
      catch {text=new TextDecoder("gb18030",{fatal:true}).decode(bytes);}
      grid=csvGrid(text);
    }
  } catch { invalid(); }
  const start=grid.findIndex(header);
  if(start<0)throw Error("未找到交易明细表头。请选择微信原始 Excel 或带日期、收支和金额的表格。");
  return {grid,start,date1904};
}

// Classify a general attachment by its header. Leave all transaction
// interpretation to the import tool after the Agent has called it.
export function hasBillHeader(bytes) {
  try {billGrid(bytes);return true;} catch {return false;}
}

// No free text, merchant, payment method, identifiers, raw status or notes survive.
export function readBill(bytes,book) {
  const {grid,start,date1904}=billGrid(bytes);
  let fields=header(grid[start]);
  const {wx,ali}=fields;
  const categories=Object.fromEntries(["expense","income"].map(d=>[d,categoryList(book,d).filter(c=>!c.hidden).map(c=>c.name)]));
  const rows=[];
  let invalidRows=0,neutral=0;
  for(const row of grid.slice(start+1)){
    const next=header(row);
    if(next){if(next.wx!==wx||next.ali!==ali)invalid();fields=next;continue;}
    const get=key=>row[fields[key]]||"";
    const timestamp=parseDate(get("stamp"),get("time"),date1904);
    const amount=get("amount").replace(/^[¥￥]\s*/,"").trim();
    const status=get("status");
    if(!timestamp||!/^(?:\d{1,7}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/.test(amount)||
        /失败|关闭|待支付|待收款|已取消|处理中|进行中|已撤销/.test(status)) {invalidRows++;continue;}
    const [whole,fraction=""]=amount.replaceAll(",","").split(".");
    const cents=Number(whole)*100+Number(fraction.padEnd(2,"0"));
    if(cents<1||cents>999999999){invalidRows++;continue;}
    const direction=get("flow")==="支出"?"expense":get("flow")==="收入"?"income":!wx&&get("flow")==="转账"?"transfer":"";
    if(!direction){neutral++;continue;}
    const lookup=key=>book.accounts.find(a=>a.name===get(key))?.id;
    const accountId=wx||ali?(book.accounts.find(a=>a.id===(wx?"wx":"ali"))?.id||book.accounts[0].id):lookup("account")||book.accounts[0].id;
    const toId=direction==="transfer"?lookup("target"):"";
    if(direction==="transfer"&&(!toId||toId===accountId)){invalidRows++;continue;}
    const category=direction==="transfer"?"转账":!wx&&categories[direction].includes(get("category"))?get("category"):
      ali?inferCategory(get("kind"),direction,book):"";
    const kind=/退款|退还/.test(get("kind")+status)?"退款":/红包/.test(get("kind"))?"红包":/转账/.test(get("kind"))?"转账":
      /公交|地铁|公共交通|乘车/.test(get("kind"))?"公共交通":/餐饮|餐食/.test(get("kind"))?"餐食":
      ["工资","报销","奖金","快递","医疗","书籍"].find(name=>get("kind")===name)||"";
    const review=kind==="退款"||kind==="转账"||((wx||ali)&&!/^(支付成功|收款成功|已收款|已转账|已存入零钱|已到账|交易成功|已支付)$/.test(status))||
      (!wx&&!!get("account")&&!lookup("account"));
    rows.push({...timestamp,direction,cents,category,accountId,toId,kind,review,selected:!review});
  }
  if(!rows.length)throw Error("没有可导入的收支。请核对日期、金额、方向和交易状态。");
  if(rows.length>5000)throw Error("每次最多导入 5000 笔，请缩小账单日期范围。");
  return {bookId:book.id,rows,invalidRows,neutral,wx,ali,page:0};
}
const hints={
  expense:[["交通",/公交|交通|出行|地铁|乘车|打车|出租车|高铁|火车/],["餐饮",/餐饮|午餐|早餐|晚餐|餐食|外卖|咖啡|饭店|美食/],
    ["日用",/日用|日杂/],["购物",/购物|百货|网购/],["通讯",/话费|通讯/],["医疗",/医院|药房|医疗/],["学习",/学习|课程/],["书籍",/书籍|书店/],["快递",/快递/]],
  income:[["工资",/工资|薪资/],["奖金",/奖金/],["红包",/红包/],["报销",/报销/],["退款",/退款|退还/]]
};
function inferCategory(text,direction,book) {
  const name=hints[direction]?.find(([,re])=>re.test(text))?.[0];
  return name&&categoryList(book,direction).some(c=>!c.hidden&&c.name===name)?name:"";
}

export function imageAmount(value){
  const m=/^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if(!m)return 0;
  return Number(m[1])*100+Number((m[2]||"").padEnd(2,"0"));
}
function imageDate(line){
  const m=line.match(/(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})(?!\d)/);
  return m?parseDate(m.slice(1).join("-"),"",false)?.date:"";
}
const imageTime=s=>s.match(/(?:^|[^\d])([01]?\d|2[0-3]):([0-5]\d)/)?.slice(1).map(pad).join(":")||"";

// OCR is evidence for a draft only. Never retain raw payees, identifiers,
// file names or arbitrary OCR text in the ledger or the conversation.
export function receiptBatch({text,confidence},book) {
  const lines=text.normalize("NFKC").split(/\r?\n/).map(s=>s
    .replace(/(\d)\s+(?=\d{1,2}\s*:)/g,"$1T").replace(/\s/g,"")
    .replace(/文(出|付)/g,"支$1").replace(/[−－–—]/g,"-").replace(/[,，](?=\d{3}\.)/g,"")).filter(Boolean);
  const all=lines.join("\n");
  const accountId=book.accounts.find(a=>a.id===(/微信/.test(all)?"wx":/支付宝/.test(all)?"ali":""))?.id||book.accounts[0].id;
  const items=[];
  let date="",time="",invalidRows=0;
  for(const line of lines){
    if(imageDate(line)){date=imageDate(line);time="";}
    time=imageTime(line)||time;
    if(/余额|手续费率|总计|合计|累计|优惠|折扣|原价|交易单号|订单号|流水号|本月支出|本月收入/.test(line))continue;
    const found=[...line.matchAll(/(?<![\d.])([+\-]?)[¥￥]?(\d{1,7}\.\d{2})(?![\d.])/g)];
    if(!found.length)continue;
    if(found.length!==1||/失败|已取消|已关闭|待支付|待收款|撤销|处理中/.test(line)){invalidRows++;continue;}
    const [,sign,number]=found[0];
    if(!imageAmount(number))continue;
    items.push({line,sign,cents:imageAmount(number),date,time});
    time="";
  }
  if(!items.length||items.length>80)throw Error("没有识别到清晰的单笔金额。请使用含两位小数的交易截图，或改用原始表格。");
  if(items.length===1&&/交易失败|已取消|已关闭|待支付|待收款|已撤销|处理中/.test(all))throw Error("截图中的交易未完成，请核实后再导入。");
  const rows=items.map(item=>{
    const hint=items.length===1?all:item.line;
    const expense=item.sign==="-"||/支出|付款成功|支付成功|消费|已支付/.test(hint);
    const income=item.sign==="+"||/收入|收款成功|已到账|已收款/.test(hint);
    const direction=expense===income?"":expense?"expense":"income";
    const category=inferCategory(hint,direction,book);
    return {date:item.date||(items.length===1?imageDate(all):""),time:item.time||(items.length===1?imageTime(all):""),
      cents:item.cents,direction,category,accountId,toId:"",review:true,kind:"",selected:false};
  });
  return {bookId:book.id,rows,invalidRows,neutral:0,image:true,uncertain:confidence<75,page:0};
}

export function prepareImport(batch,book,ledger) {
  if(batch.bookId!==book.id)throw Error("账本已变更，请重新选择文件。");
  const seen=new Map();
  const key=r=>[r.date,r.direction,r.cents,r.accountId||"cash",r.toId||""].join("|");
  function note(row){
    const id=key(row);
    if(!seen.has(id))seen.set(id,new Set());
    seen.get(id).add(row.time||"");
  }
  for(const row of ledger)if(!row.voided&&(row.bookId||"main")===book.id)note(row);
  for(const row of batch.rows){
    if(!row.category)row.category=inferCategory(row.kind,row.direction,book);
    const times=seen.get(key(row));
    row.duplicate=!!times&&(!row.time||times.has("")||times.has(row.time));
    if(row.duplicate)row.selected=false;
    note(row);
  }
  return batch;
}

export function confirmedRows(batch,book) {
  if(!batch||batch.bookId!==book.id)throw Error("账本已切换，请重新选择文件。");
  const selected=batch.rows.filter(row=>row.selected);
  if(!selected.length)throw Error("请先选择要导入的流水。");
  if(selected.some(row=>!row.direction||!row.cents||!row.date))throw Error("请补全已选流水的日期、金额和收支方向。");
  if(selected.some(row=>!row.category))throw Error("所选流水仍有待分类项。请先标注或取消勾选。");
  return selected.map(({date,time,direction,cents,category,accountId,toId})=>({date,time,direction,cents,category,accountId,toId}));
}
