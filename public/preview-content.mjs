import { marked } from "marked";
import { csvGrid } from "./ledger-data.mjs";
import { makeWord,makeExcel,readOffice,previewLimit } from "./office-preview.mjs";
import { excerptText, excerptLimits } from "../src/context.mjs";

export const labels={html:"网页",md:"Markdown",docx:"Word",xlsx:"Excel",txt:"文本",url:"浏览器",csv:"CSV",tsv:"TSV",json:"JSON"};
const aliases={html:"html",htm:"html",web:"html",browser:"html",md:"md",markdown:"md",word:"docx",docx:"docx",xlsx:"xlsx",excel:"xlsx",csv:"csv",tsv:"tsv",txt:"txt",json:"json"};
const extension=type=>Object.hasOwn(aliases,type)?aliases[type]:null;
export const acceptedFiles=".md,.markdown,.txt,.html,.htm,.docx,.xlsx,.csv,.tsv,.json";
const titleText=s=>s.replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,66);
const formatError=()=>{throw Error("无法读取表格，请使用包含列名和数据行的 CSV、TSV 或 Markdown 表格。");};

export function safeAddress(value) {
  if(typeof value!=="string"||value.length>2048||!/^\s*https:\/\//i.test(value)||/[\x00-\x20\\\u007f\u202a-\u202e\u2066-\u2069]/.test(value.trim()))return "";
  try {
    const url=new URL(value);
    return url.protocol==="https:" && url.hostname && url.hostname!=="appassets.androidplatform.net" &&
      !url.username && !url.password && url.href.length<=2048 ? url.href:"";
  } catch {return "";}
}
const textOf=t=>t.type==="br"?"\n":t.tokens?t.tokens.map(textOf).join(""):t.text??t.raw??"";
const rowsOf=t=>[t.header,...t.rows].map(row=>row.map(textOf));
const isBill=rows=>rows.slice(0,100).some(row=>{
  const names=row.map(s=>String(s).replace(/\s+/g,""));
  return names.includes("交易时间") && names.some(n=>/交易对方|商户单号|交易单号|支付方式/.test(n)) &&
    names.some(n=>/金额/.test(n));
});
function validateGrid(rows) {
  if(!rows.length || !rows.some(row=>row.some(Boolean)))formatError();
  if(rows.length>20000||rows.some(row=>row.length>256))throw Error("表格太大，请拆分后预览。");
  if(isBill(rows))throw Error("这是支付账单。请通过「账本 → 导入表格」核对流水，跳过交易对方、单号等敏感字段。");
  return rows;
}
export function tableText(source) {
  const trimmed=source.trim();
  if(/^\[/.test(trimmed)){
    let values;
    try {values=JSON.parse(trimmed);} catch {}
    if(Array.isArray(values)&&values.every(row=>Array.isArray(row)&&row.every(s=>s==null||["boolean","number","string"].includes(typeof s))))
      return validateGrid(values.map(row=>row.map(v=>String(v??""))));
  }
  const table=trimmed.includes("|")&&marked.lexer(trimmed).find(t=>t.type==="table");
  if(table)return validateGrid(rowsOf(table));
  if(trimmed.split("\n",1)[0].includes("\t"))return validateGrid(trimmed.split(/\r?\n/).map(r=>r.split("\t")));
  const rows=validateGrid(csvGrid(trimmed));
  if(rows.length<2&&rows[0].length<2)formatError();
  return rows;
}

export function wordBlocks(source){
  const blocks=[];
  for(const token of marked.lexer(source)){
    if(token.type==="space")continue;
    if(token.type==="table")blocks.push({rows:validateGrid(rowsOf(token))});
    else if(token.type==="list")token.items.forEach((item,i)=>blocks.push({text:(token.ordered?Number(token.start)+i+". ":"• ")+textOf(item)}));
    else blocks.push({depth:token.depth,text:token.type==="hr"?"—":textOf(token)});
  }
  return blocks;
}
function sourceTitle(text) {
  const heading=text.match(/^\s*(?:#{1,6}\s+(.+)|.*?<title[^>]*>([^<]+)<\/title>)/im);
  return titleText(heading?.[1]||heading?.[2]||"");
}

// Preserve the exact block for copying and selection. Only explicit file
// blocks and rendered tables are folded, never a surrounding explanation.
const isWebPage=text=>/^\s*(?:<!doctype\s+html|<(?:html|head|body|style|main|section|article|div)\b)/i.test(text);
function codeFile(token){
  if(!token.text.trim())return;
  const lang=(token.lang||"").trim();
  const tag=lang.split(/\s+/)[0];
  let kind=extension(tag.split(".").at(-1).toLowerCase());
  const spec=lang.match(/(?:^|\s)(?:title|file|filename)\s*=\s*(?:"([^"]+)"|'([^']+)'|(.+))/i);
  let given=spec?spec[1]||spec[2]||spec[3]:tag.includes(".")?lang:lang.slice(tag.length).trim();
  if(!kind && !lang && isWebPage(token.text))kind="html";
  if(!kind || ["txt","json"].includes(kind))return;
  given=given.replace(/^["'「]|["'」]$/g,"").replace(/\.(?:xlsx|docx|md|markdown|html?|csv|tsv)$/i,"");
  const title=titleText(given)||sourceTitle(token.text)||({html:"网页预览",md:"Markdown 文档",docx:"Word 文档",xlsx:"Excel 表格",tsv:"表格数据",csv:"表格数据"})[kind];
  return {kind,title,source:token.text,raw:token.raw,format:"fence"};
}

export function replyDocuments(text) {
  const result=[];
  if(!text?.trim())return result;
  try {
    if(isWebPage(text))return [{kind:"html",source:text,title:sourceTitle(text)||"网页预览",format:"page",raw:text}];
    const tokens=marked.lexer(text);
    let heading="", tableIndex=0;
    for(const t of tokens){
      if(result.length>=8)break;
      if(t.type==="heading")heading=titleText(textOf(t));
      if(t.type==="code") {
        const file=codeFile(t);
        if(file)result.push(file);
      } else if(t.type==="table") {
        const title=heading || "表格数据"+(tableIndex?" "+(tableIndex+1):"");
        tableIndex++;
        result.push({kind:"xlsx",rows:rowsOf(t),source:t.raw.trim(),title,format:"table",raw:t.raw});
      }
    }
    if(!result.length && tokens.some(t=>t.type==="heading"||t.type==="list"&&t.items.length>=3))
      result.push({kind:"md",source:text,title:sourceTitle(text)||"对话文档",format:"message"});
    const links=new Set();
    marked.walkTokens(tokens,t=>{
      if(t.type!=="link"||links.size>=5)return;
      const bare=/^https:\/\//i.test(t.raw);
      const raw=bare?t.raw.split(/[，。；！？、」』）】]/,1)[0]:t.raw;
      const url=safeAddress(bare?raw:t.href);
      if(url&&!links.has(url)){
        links.add(url);
        result.push({kind:"url",source:url,link:raw,title:bare||textOf(t)===t.href?new URL(url).host:textOf(t).slice(0,88)});
      }
    });
  } catch { return []; }
  return result;
}

// A file reference uses the same offsets as a manually selected conversation
// excerpt. An exact match is required, even for repeated file bodies.
export function fileReferences(item,docs) {
  const raw=item.text.replace(/\r\n?/g,"\n"),canonical=excerptText(item);
  let after=0;
  return docs.map(doc=>{
    if(doc.kind==="url")return;
    const block=doc.raw??(doc.format==="message"?raw:"");
    if(!block)return;
    const at=raw.indexOf(block,after);
    if(at<0)return;
    after=at+block.length;
    const asText=text=>excerptText({who:"assistant",text});
    const before=asText(raw.slice(0,at)),body=asText(block);
    const start=before.length+(before?1:0),end=start+body.length;
    if(!body.trim()||body.length>excerptLimits.size||canonical.slice(start,end)!==body)return;
    return {id:item.id,start,end};
  });
}

export function fileSummary(doc) {
  if(doc.kind==="url")return {label:new URL(doc.source).host};
  const source=doc.source||"";
  if(["xlsx","csv","tsv"].includes(doc.kind)) {
    try {
      const rows=doc.rows||tableText(source);
      return {label:`${rows.length} 行 · ${Math.max(...rows.map(r=>r.length))} 列`,rows:rows.slice(0,4).map(r=>r.slice(0,4))};
    } catch {return {label:"表格数据"};}
  }
  if(doc.kind==="html")return {label:"网页预览"};
  const lines=source.split(/\r?\n/).map(s=>s.replace(/^\s*(?:#{1,6}|>|[-*+])\s+|[*_`]/g,"").trim()).filter(Boolean);
  return {label:source.replace(/\s/g,"").length.toLocaleString("zh-CN")+" 字",lines:lines.slice(0,5)};
}

function protect(document) {
  const {title,source,html,sheets=[]}=document;
  const money=/账单|明细流水|流水明细|收支明细|交易明细|账本|交易单号|支付方式|银行卡|收\/支/;
  const sensitive=money.test(title)||money.test(source)||money.test(html)||sheets.some(s=>money.test(s.name)||
    s.rows.slice(0,120).some(r=>r.some(c=>money.test(c))));
  return {...document,sensitive};
}
export function documentFromReply(doc) {
  const {source="",title,kind}=doc;
  if(kind==="url"){
    const address=safeAddress(source);
    if(!address)throw Error("仅支持不含登录信息的 HTTPS 网页。");
    return {title,kind,source:address};
  }
  if(["xlsx","csv","tsv"].includes(kind)) {
    const bytes=makeExcel(doc.rows?validateGrid(doc.rows):tableText(source));
    return protect({...readOffice(bytes,"xlsx"),bytes,title,source});
  }
  if(kind==="docx"){
    const bytes=makeWord(wordBlocks(source));
    return protect({...readOffice(bytes,kind),bytes,title,source});
  }
  return protect({kind,title,source});
}

export function documentFromFile(name,bytes) {
  if(bytes.length>previewLimit)throw Error("请选择 8 MB 以内的文件。");
  if(!bytes.length)throw Error("所选文件为空。");
  const ext=name.split(".").at(-1).toLowerCase();
  const kind=extension(ext);
  const title=titleText(name.replace(/\.[^.]+$/,""))||"本地文档";
  if(!kind||!acceptedFiles.split(",").includes("."+ext))throw Error("请选择 .md、.html、.docx、.xlsx、.csv、.tsv、.json 或 .txt 文件。旧版 Office 文件请先另存为新格式。");
  if(kind==="docx"||kind==="xlsx"){
    const doc=readOffice(bytes,kind);
    if(doc.sheets?.some(s=>isBill(s.rows)))throw Error("检测到支付账单，请到「账本 → 导入表格」安全预览。");
    return protect({...doc,title,local:true});
  }
  let source;
  try {
    const enc=bytes[0]===255&&bytes[1]===254?"utf-16le":bytes[0]===254&&bytes[1]===255?"utf-16be":"utf-8";
    source=new TextDecoder(enc,{fatal:true}).decode(bytes);
  }catch {throw Error("无法识别文本编码，请另存为 UTF-8。");}
  if(source.includes("\x00"))throw Error("内容与文件格式不匹配。");
  if(kind==="csv"||kind==="tsv"){
    const rows=kind==="csv"?csvGrid(source):source.trimEnd().split(/\r?\n/).map(s=>s.split("\t"));
    validateGrid(rows);
    return protect({kind,title,local:true,sheets:[{name:title,rows,width:Math.max(...rows.map(r=>r.length))}]});
  }
  if(source.length>600000)throw Error("文字过长，请分段预览。");
  if(kind==="json")try{source=JSON.stringify(JSON.parse(source),null,2);}catch{throw Error("这份 JSON 的格式不完整。");}
  return protect({kind,source,title,local:true});
}
