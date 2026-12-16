import DOMPurify from "dompurify";
import { marked } from "marked";
import { labels, acceptedFiles, replyDocuments, fileSummary, fileReferences, documentFromReply, documentFromFile, safeAddress } from "./preview-content.mjs";
import { columnName, previewLimit } from "./office-preview.mjs";

const encoder=new TextEncoder();
function decode64(data){
  const bin=atob(data),bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  return bytes;
}
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,"0")).join("");
const glyph={docx:"W",xlsx:"X",md:"M↓",csv:"CSV",tsv:"TSV",json:"{}",txt:"T"};
const paths={
  folder:"M3 7V5a1.5 1.5 0 0 1 1.5-1.5H10L13 7h6.5A1.5 1.5 0 0 1 21 8.5v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18",
  globe:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c5 4.5 5 13.5 0 18-5-4.5-5-13.5 0-18Z",
  code:"m7 8-4 4 4 4m10-8 4 4-4 4m-4-11-3 14",
  download:"M12 3v12m-5-5 5 5 5-5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4",
  search:"M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0Zm-2 4.5 5 5",
  open:"M6 18 18 6M7 6h11v11",
  laptop:"M4 17V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v11M2 18h20",
  phone:"M7 5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5Zm4 13h2",
};
const svg=name=>`<svg aria-hidden="true" class="doc-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.75"><path d="${paths[name]}"/></svg>`;
const PAGE=80;
const allowedDocumentTags="h1 h2 h3 h4 h5 h6 a b br i u p ul li ol s del em strong blockquote pre code hr table th td tr thead tbody tfoot sub sup kbd mark".split(" ");

// Never inject a page into the workspace. This document also runs in an
// opaque-origin sandbox, without scripts, forms, external assets or a native API.
export function staticPage(source) {
  const clean=DOMPurify.sanitize(source,{
    WHOLE_DOCUMENT:true,USE_PROFILES:{html:true,svg:true,svgFilters:true},
    FORBID_TAGS:["script","base","meta","link","iframe","form","object","embed","audio","video","source","portal",
      "noscript","template","input","textarea","select","foreignObject","animate","animateMotion","animateTransform","set"],
    FORBID_ATTR:["href","xlink:href","srcdoc","action","formaction","srcset","target","ping","autofocus","contenteditable","download"],
    ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false
  });
  const policy="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'";
  const header=`<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{overflow-wrap:anywhere}img,video{max-width:100%}</style>`;
  return "<!doctype html>"+(clean.includes("<head>")?clean.replace("<head>","<head>"+header):header+clean);
}

function documentFragment(doc) {
  const html=doc.kind==="md"?marked.parse(doc.source):doc.html;
  const fragment=DOMPurify.sanitize(html,{
    RETURN_DOM_FRAGMENT:true,ALLOWED_TAGS:allowedDocumentTags,
    ALLOWED_ATTR:["href","colspan","rowspan","start","align"],ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false
  });
  for (const anchor of fragment.querySelectorAll("a")){
    const href=safeAddress(anchor.getAttribute("href"));
    anchor.removeAttribute("href");
    if(href) {
      const button=document.createElement("button");
      button.type="button"; button.className="doc-link";
      button.dataset.doc="address";button.dataset.url=href;
      button.textContent=anchor.textContent||new URL(href).hostname;
      anchor.replaceWith(button);
    }
  }
  for(const table of fragment.querySelectorAll("table")){
    const wrap=document.createElement("div");
    wrap.className="doc-table";
    table.replaceWith(wrap); wrap.append(table);
  }
  return fragment;
}
function asFile(kind){
  return ["csv","tsv"].includes(kind)?"xlsx":kind;
}
export function createDocumentViewer({ui,app,dialog,h,icon,notify,show,sheet,android,closeDialog,excerpts,cash}) {
  const native=android && !!window.rixuNative;
  const post=payload=>window.rixuNative.postMessage(JSON.stringify({type:"preview",...payload}));
  let readId="",chunks=[],current=null,activeSheet=0,page=0,sourceMode=false,fontSize=16;
  const active=()=>dialog.open&&(["documents","viewer"].includes(ui.dialog)||(ui.dialog==="cash"&&["files","import-error"].includes(ui.dialogData?.view)));
  const billFormats=".xlsx,.xlxs,.csv,image/jpeg,image/png,image/webp";
  let billOnly=false;
  function cancelRead(){readId="";chunks=[];billOnly=false;}
  const action=(op,title,attrs="",style="")=>`<button type="button" class="doc-button ${style}" data-doc="${op}" ${attrs}>${title}</button>`;
  const glyphFor=key=>{
    const kind=asFile(key);
    return `<span aria-hidden="true" class="doc-glyph" data-kind="${kind}">${kind==="html"?svg("code"):kind==="url"?svg("globe"):glyph[kind]}</span>`;
  };
  let library=[],byMessage=new WeakMap(),selected=-1,wide=false;
  const readingPositions=new Map();
  function rememberPosition(){
    const pane=dialog.querySelector(".doc-content");
    if(!pane||selected<0||current?.kind==="url")return;
    readingPositions.set(library[selected],{activeSheet,page,sourceMode,wide,top:pane.scrollTop,left:pane.scrollLeft});
  }
  const files=item=>byMessage.get(item)||[];
  function sync(messages,thread){
    const prior=byMessage;
    byMessage=new WeakMap();
    library=[];
    for(const item of messages){
      if(!item.text||item.trace?.some(t=>t.id?.startsWith("ledger.")))continue;
      const docs=prior.get(item)||replyDocuments(item.text).filter(doc=>item.who==="assistant"?doc.format!=="message"||!item.trace?.length:doc.kind==="url");
      const refs=docs.length&&item.who==="assistant"&&excerpts?.canAdd(item,thread)?fileReferences(item,docs):[];
      for(const [i,doc] of docs.entries()){
        doc.index=library.length;
        doc.ref=refs[i];
        if(doc.ref)excerpts.registerFile(doc.ref,doc.title+"."+asFile(doc.kind));
        doc.summary??=fileSummary(doc);
        library.push(doc);
      }
      byMessage.set(item,docs);
    }
  }
  const shortcut=()=>`<button type="button" class="chat-button doc-shortcut" data-doc="open" aria-haspopup="dialog"
    title="文件与网页" aria-label="文件与网页，当前对话 ${library.length} 项">${svg("folder")}${library.length?`<span>${Math.min(library.length,99)}</span>`:""}</button>`;
  function sample(doc){
    const {rows,lines}=doc.summary;
    if(doc.kind==="url"||doc.format==="message")return "";
    if(doc.kind==="html"&&doc.source.length<=80000){
      // Never put an interactive frame inside the button's focus order.
      return `<span class="doc-sample mini-html" aria-hidden="true" inert><i></i><iframe title="网页缩略图" tabindex="-1" loading="lazy" sandbox="" referrerpolicy="no-referrer" srcdoc="${h(staticPage(doc.source))}"></iframe></span>`;
    }
    if(rows){
      const n=Math.max(...rows.map(r=>r.length));
      return `<span class="doc-sample mini-grid" aria-hidden="true" style="--cols:${n}">${rows.map((row,j)=>Array.from({length:n},(_,i)=>`<span${j===0?' class="mini-label"':""}>${h(row[i]||"")}</span>`).join("")).join("")}</span>`;
    }
    if(lines)return `<span class="doc-sample mini-paper" aria-hidden="true">${lines.map(line=>`<span>${h(line.slice(0,100))}</span>`).join("")}</span>`;
    return "";
  }
  function tile(doc,compact=false) {
    const meta=doc.kind==="url"?doc.summary.label:[labels[asFile(doc.kind)],doc.kind==="html"?"HTML":doc.summary.label].join(" · ");
    const preview=compact?"":sample(doc);
    return `<button type="button" class="doc-tile${preview?" doc-preview":""}" data-doc="result" data-index="${doc.index}" aria-label="预览 ${h(doc.title)}，${h(meta)}">
      ${glyphFor(doc.kind)}<span><strong dir="auto">${h(doc.title)}</strong><small>${h(meta)}</small></span>${preview||(doc.kind==="url"?svg("open"):icon("arrow"))}</button>`;
  }
  function cards(item){
    const docs=files(item).filter(doc=>!(item.who==="assistant"&&doc.kind==="url"&&/^\[[^\]\n]+\]\(https:\/\/[^\s)]+\)$/i.test(doc.link)));
    if(!docs.length)return "";
    const toggle=docs.some(doc=>doc.raw)?action("expand",svg("code")+"<span>展开原文</span>",'aria-expanded="false"'):"";
    return `<div class="doc-cards">${docs.map(doc=>{
      if(doc.format!=="table")return tile(doc);
      const row=(values,tag)=>`<tr>${values.map(cell=>`<${tag}>${h(cell)}</${tag}>`).join("")}</tr>`;
      return `<div class="doc-inline-table"><div class="doc-table" tabindex="0"><table>
        <thead>${row(doc.rows[0],"th")}</thead><tbody>${doc.rows.slice(1,6).map(cells=>row(cells,"td")).join("")}</tbody>
      </table></div>${tile(doc,true)}</div>`;
    }).join("")}${toggle}</div>`;
  }
  const entry=()=>`<button type="button" class="doc-tile doc-launch" data-doc="open">
    ${svg("folder")}<span><strong>文件与网页</strong><small>Markdown、Word、Excel、HTML</small></span>${icon("arrow")}</button>`;
  function billButton(){
    return `<button type="button" class="doc-tile doc-bill" data-doc="bill">
      <span>${icon("ledger")}</span><span><strong>导入账单</strong><small>Excel、CSV 或截图 · 本机识别</small></span>${icon("arrow")}</button>`;
  }
  function launchMarkup(){
    const group=library.length?`<div class="doc-library"><h3>当前对话 <small>${library.length}</small></h3>${[...library].reverse().map(doc=>tile(doc,true)).join("")}</div>`:"";
    return sheet("文件与网页","",`<div class="doc-launcher">
      ${action("pick",svg("folder")+"打开本机文件","","doc-primary")}
      ${ui.temporary?"":billButton()}
      <input type="file" id="doc-picker" accept="${acceptedFiles}" hidden>
      <p>支持 Markdown、Word (.docx)、Excel (.xlsx)、HTML、CSV、TSV、TXT 和 JSON。限 8 MB，仅在本机读取。</p>
      <div class="doc-address"><label class="sr-only" for="doc-url">网页地址</label>
        <div>${svg("globe")}<input id="doc-url" type="url" inputmode="url" maxlength="2048" autocomplete="off" spellcheck="false" placeholder="输入或粘贴网址">
        ${action("check-url","打开")}</div></div>
      <p id="doc-error" role="alert" hidden></p>${group}
    </div>`);
  }
  function webButton(address) {
    return native?action("website","外部浏览器 ↗",'data-url="'+h(address)+'"'):
      `<a class="doc-button" href="${h(address)}" target="_blank" rel="noreferrer noopener" referrerpolicy="no-referrer">新标签页 ↗</a>`;
  }
  const visit=address=>action("browse",svg("globe")+"浏览网页",'data-url="'+h(address)+'"',"doc-primary");
  function urlMarkup(address) {
    return sheet("网页预览",h(new URL(address).host),`<div class="doc-launcher">
      <p class="doc-destination" dir="ltr">${h(address)}</p>
      <p>点按后将连接到这个网站。</p><div class="doc-web-actions">${visit(address)}${webButton(address)}</div>${fileNav()}</div>`);
  }
  function toolbar(doc) {
    const tabs=doc.sheets?.length>1?`<div class="doc-tabs" aria-label="工作表">${doc.sheets.map((s,i)=>
      action("sheet",h(s.name),`data-index="${i}" aria-pressed="${i===activeSheet}"`)).join("")}</div>`:"";
    const reading=!sourceMode&&["md","docx"].includes(doc.kind);
    const canConvert=doc.kind==="md"||["csv","tsv"].includes(doc.kind);
    const label=doc.local&&canConvert?(doc.kind==="md"?"存为 Word":"存为 Excel"):"保存";
    const saveButton=doc.local&&!canConvert?action("pick","换文件"):action("export",(doc.local?"":svg("download"))+label,"","doc-primary");
    const toggle=doc.source&&["html","md","docx","xlsx"].includes(doc.kind)?
      `<div class="doc-modes">${action("render","预览",`aria-pressed="${!sourceMode}"`)}${action("source","原文",`aria-pressed="${sourceMode}"`)}</div>`:"";
    return `<div class="doc-bar">${toggle}
      ${reading?action("outline","目录")+action("font","Aa",'aria-label="调整字号"'):""}
      ${!sourceMode&&doc.kind==="html"?action("size",svg(wide?"phone":"laptop")+(wide?"手机":"桌面")):""}
      ${!sourceMode&&doc.sheets?action("find",svg("search")+"查找"):""}
      ${sourceMode||["txt","json"].includes(doc.kind)?action("copy",icon("chatCopy")+"复制"):""}
      ${saveButton}
    </div>${!sourceMode?tabs:""}`;
  }
  function fileNav(){
    return `<nav class="doc-navigation" aria-label="会话文件">
      ${action("open",svg("folder")+"文件")}
      ${library[selected]?.ref?action("quote",icon("chatQuote")+"引用文件"):""}
      ${selected>=0&&library.length>1?`<div>${action("previous-file",icon("arrow"),'aria-label="上一份"'+(selected===0?' disabled':''))}
        <span>${selected+1} / ${library.length}</span>
        ${action("next-file",icon("arrow"),'aria-label="下一份"'+(selected===library.length-1?' disabled':''))}</div>`:""}
    </nav>`;
  }
  function viewMarkup(){
    if(current.kind==="url")return urlMarkup(current.source);
    const desc=labels[current.kind]+"  ·  "+(current.local?"本机文件":"助手回复");
    return sheet(h(current.title),desc,`<section class="doc-layout" data-kind="${current.kind}">
      <div id="doc-tools"></div>
      <div class="doc-find" hidden>
        <input type="search" maxlength="120" placeholder="查找本工作表" aria-label="查找本工作表">
        <output aria-live="polite"></output>
        ${action("prev-hit",icon("arrow"),'aria-label="上一个匹配"')}${action("next-hit",icon("arrow"),'aria-label="下一个匹配"')}${action("cancel-find",icon("close"),'aria-label="结束查找"')}
      </div>
      <div class="doc-content" tabindex="0"></div>
      <div class="doc-status" role="status"></div>
      ${fileNav()}<div class="doc-link-confirm" hidden></div></section>`);
  }
  function sheetMarkup(sheet){
    const first=page*PAGE;
    if(!sheet.rows.length)return '<p class="doc-empty">这个工作表没有可见数据。</p>';
    return `<table class="doc-grid"><thead><tr><th></th>${Array.from({length:sheet.width},(_,j)=>`<th scope="col">${columnName(j)}</th>`).join("")}</tr></thead>
      <tbody>${sheet.rows.slice(first,first+PAGE).map((row,n)=>{
        const number=sheet.numbers?.[first+n]??(first+n+1);
        return `<tr><th scope="row">${number}</th>${Array.from({length:sheet.width},(_,j)=>`<td tabindex="0" class="${/^-?[\d,.]+%?$/.test(row[j])?"number":""}" data-cell="${columnName(j)}${number}">${h(row[j]??"")}</td>`).join("")}</tr>`;
      }).join("")}</tbody></table>`;
  }
  let hits=[],hit=0;
  function cancelFind(){
    hits=[];hit=0;
    const bar=dialog.querySelector(".doc-find");
    if(!bar)return;
    bar.hidden=true;
    bar.querySelector("input").value="";
    bar.querySelector("output").textContent="";
    dialog.querySelector("td.match")?.classList.remove("match");
  }
  function find(direction=0){
    const bar=dialog.querySelector(".doc-find");
    const value=bar.querySelector("input").value.trim().toLowerCase();
    if(!direction){
      hits=[];hit=0;
      if(value)current.sheets[activeSheet].rows.forEach((row,i)=>row.forEach((v,j)=>{
        if(String(v).toLowerCase().includes(value))hits.push([i,j]);
      }));
    } else if(hits.length)hit=(hit+direction+hits.length)%hits.length;
    bar.querySelector("output").textContent=hits.length?`${hit+1}/${hits.length}`:value?"无匹配":"";
    dialog.querySelector("td.match")?.classList.remove("match");
    if(!hits.length)return;
    const [i,j]=hits[hit];
    if(page!==Math.floor(i/PAGE)){page=Math.floor(i/PAGE);mount();}
    const cell=dialog.querySelector(".doc-grid").tBodies[0].rows[i%PAGE].cells[j+1];
    cell.classList.add("match");
    cell.scrollIntoView({block:"center",inline:"center"});
  }
  function mount(){
    if(!current||current.kind==="url")return;
    const doc=current, content=dialog.querySelector(".doc-content");
    const status=dialog.querySelector(".doc-status");
    dialog.querySelector("#doc-tools").innerHTML=toolbar(doc);
    dialog.querySelector('.doc-tabs [aria-pressed="true"]')?.scrollIntoView({inline:"nearest",block:"nearest"});
    content.replaceChildren(); status.replaceChildren();
    content.classList.toggle("doc-wide",wide&&!sourceMode);
    dialog.querySelector(".doc-link-confirm").hidden=true;
    if (sourceMode||["txt","json"].includes(doc.kind)){
      const pre=document.createElement("pre");pre.textContent=doc.source;content.append(pre);
      status.textContent=doc.source.length.toLocaleString()+" 字符";
    } else if(doc.sheets) {
      const s=doc.sheets[activeSheet],pages=Math.ceil(s.rows.length/PAGE);
      content.innerHTML=sheetMarkup(s);
      status.innerHTML=`<span>${s.rows.length} 行 · ${s.width} 列</span>${pages>1?`<div>${action("prev","上一页",page?"":"disabled")} ${page+1} / ${pages} ${action("next","下一页",page+1<pages?"":"disabled")}</div>`:"<span>点按单元格查看全文</span>"}`;
    } else if(doc.kind==="html"){
      const frame=document.createElement("iframe");
      frame.setAttribute("sandbox","");frame.title="网页预览";frame.referrerPolicy="no-referrer";
      frame.srcdoc=staticPage(doc.source);
      content.append(frame);
      status.textContent=(wide?"桌面宽度 1024 px":"适应窗口")+" · 静态预览，脚本与外部资源已隔离";
    } else {
      const article=document.createElement("article");
      article.className="doc-paper";
      article.style.fontSize=fontSize+"px";
      article.append(documentFragment(doc));content.append(article);
      const hasHeadings=!!article.querySelector("h1,h2,h3,h4,h5,h6");
      dialog.querySelector('[data-doc="outline"]').hidden=!hasHeadings;
      status.textContent=doc.kind==="docx"?"阅读视图 · 展示正文与表格，复杂排版可能有差异":"Markdown 阅读视图";
    }
    content.scrollTop=content.scrollLeft=0;
  }
  function open(doc,index=-1){
    const previous=selected;
    rememberPosition();
    cancelFind();
    current=doc;selected=index;sourceMode=wide=false;activeSheet=page=0;
    const saved=readingPositions.get(library[index]);
    if(saved)({activeSheet,page,sourceMode,wide}=saved);
    show("viewer",{sensitive:!!doc.sensitive});
    const pane=dialog.querySelector(".doc-content");
    if(saved&&pane)pane.scrollTo(saved.left,saved.top);
    if(previous>=0&&index>=0&&previous!==index) {
      window.rixuExperience?.haptic();
      const layout=dialog.querySelector(".doc-layout");
      if(layout)layout.dataset.direction=index>previous?"next":"prev";
    }
  }
  function clear(){
    readingPositions.clear();
    cancelRead();current=null;hits=[];selected=-1;
    dialog.replaceChildren();
  }
  function problem(err) {
    const text=err?.message||"未能预览，请检查文件格式。";
    const error=dialog.querySelector("#doc-error");
    if(error){error.hidden=false;error.textContent=text;}
    else notify(text,true);
  }
  function readBytes(id,name,bytes){
    try{
      if(!active()||!id||id!==readId)return;
      const bill=billOnly;
      cancelRead();
      if(bill||/\.(?:png|jpe?g|webp|xlsx|xlxs|csv)$/i.test(name)){
        if(ui.temporary&&/\.(?:png|jpe?g|webp)$/i.test(name))throw Error("请在常规对话中导入账单。");
        if(!ui.temporary&&cash?.receiveBill(name,bytes,bill))return;
      }
      open(documentFromFile(name,bytes));
    } catch(err) {problem(err);}
    finally {bytes.fill(0);}
  }
  async function fromFile(file,id){
    if(!file||readId!==id)return;
    if(file.size>previewLimit)return problem(Error("请选择 8 MB 以内的文件。"));
    const name=file.name||"账单.png";
    try{readBytes(id,name,new Uint8Array(await file.arrayBuffer()));}
    catch{if(id===readId)problem(Error("未能读取，请重新选择文件。"));}
  }
  function pickBill(){
    if(ui.temporary)return;
    if(!active())show("documents");
    return choose(true);
  }
  function choose(bill=false){
    readId=uid();chunks=[];billOnly=bill;
    if(native)return post({op:"read",ticket:readId,bill});
    const input=dialog.querySelector("#doc-picker")||document.createElement("input");
    input.type="file";input.accept=bill?billFormats:acceptedFiles+(ui.temporary?"":","+billFormats);
    const id=readId;
    input.onchange=async()=>{
      const file=input.files?.[0];
      input.value="";
      await fromFile(file,id);
    };
    input.click();
  }
  const canDrop=()=>app.dataset.page==="assistant"&&!ui.temporary&&!ui.busy&&ui.state?.flags.assistant&&
    (!dialog.open||ui.dialog==="documents");
  function acceptDrop(event){
    const files=(event.dataTransfer||event.clipboardData)?.files;
    if(!files?.length||app.dataset.page!=="assistant")return;
    event.preventDefault();
    delete app.dataset.dropping;
    if(!canDrop())return;
    if(files.length!==1)return notify("请一次选择一个文件，方便逐份核对。",true);
    if(!dialog.open)show("documents");
    cancelRead();readId=uid();
    void fromFile(files[0],readId);
  }
  document.addEventListener("dragover",e=>{
    if(!canDrop()||!e.dataTransfer?.types.includes("Files"))return;
    e.preventDefault();app.dataset.dropping="";
  });
  document.addEventListener("dragleave",e=>{if(!e.relatedTarget)delete app.dataset.dropping;});
  document.addEventListener("dragend",()=>{delete app.dataset.dropping;});
  document.addEventListener("drop",acceptDrop);
  document.addEventListener("paste",acceptDrop);
  if(native){
    window.rixuPreviewChunk=(id,part)=>{if(id===readId&&active())chunks.push(part);};
    window.rixuPreviewFinish=(id,name)=>{
      if(id!==readId||!active())return;
      const parts=chunks;chunks=[];
      try{readBytes(id,new TextDecoder().decode(decode64(name)),decode64(parts.join("")));}
      catch{problem(Error("未能读取，请重新选择文件。"));}
    };
    window.rixuPreviewNotice=message=>notify(message);
  }
  function save(doc=current){
    if(!doc||doc.local||!["md","html","docx","xlsx"].includes(doc.kind))return;
    const bytes=doc.bytes||encoder.encode(doc.kind==="html"?staticPage(doc.source):doc.source);
    if(bytes.length>previewLimit)throw Error("文件过大，请分段保存。");
    if(!native){
      const a=document.createElement("a");
      const mime={md:"text/markdown",html:"text/html",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
      a.href=URL.createObjectURL(new Blob([bytes],{type:mime[doc.kind]}));
      a.download=doc.title+"."+doc.kind;
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      return;
    }
    const ticket=uid();
    post({op:"start",kind:doc.kind,title:doc.title,ticket});
    for(let off=0;off<bytes.length;off+=9000)
      post({op:"chunk",data:btoa(String.fromCharCode(...bytes.subarray(off,off+9000))),ticket});
    post({op:"save",ticket});
  }
  function detail(html) {
    const area=dialog.querySelector(".doc-link-confirm");
    area.innerHTML=html+action("hide","关闭");
    area.hidden=false;
  }
  function browse(url){
    if(!url)return;
    if(native)return post({op:"browse",url});
    open({kind:"url",source:url,title:new URL(url).host},current?.kind==="url"&&current.source===url?selected:-1);
    const body=dialog.querySelector(".doc-launcher");
    body.className="doc-layout doc-browser";
    body.innerHTML=`<div class="doc-content"></div><div class="doc-status"><span>网页未显示时可用新标签页打开</span>${webButton(url)}</div>${fileNav()}`;
    const frame=document.createElement("iframe");
    frame.title=current.title;
    frame.setAttribute("sandbox","allow-scripts");
    frame.setAttribute("credentialless","");
    frame.referrerPolicy="no-referrer";
    frame.src=url;
    body.querySelector(".doc-content").append(frame);
  }
  function openResult(index) {
    const doc=library[index];
    if(!doc)throw Error("请刷新对话后重试。");
    open(documentFromReply(doc),index);
  }
  function hide(){
    if(ui.dialog!=="viewer")return false;
    const area=dialog.querySelector(".doc-link-confirm");
    if(!area||area.hidden){
      const bar=dialog.querySelector(".doc-find");
      if(!bar||bar.hidden)return false;
      cancelFind();return true;
    }
    area.hidden=true;area.replaceChildren();return true;
  }
  function handle(button) {
    const op=button.dataset.doc;
    if(ui.busy||!ui.state)return;
    if(op==="expand"){
      const expanded=button.closest(".message-body").classList.toggle("doc-expanded");
      button.setAttribute("aria-expanded",String(expanded));
      button.querySelector("span").textContent=expanded?"收起原文":"展开原文";
      if(expanded)button.closest(".message-body").querySelector(".doc-block")?.scrollIntoView({block:"nearest"});
      return;
    }
    if(op==="open"){
      rememberPosition();
      current=null;selected=-1;hits=[];readId="";chunks=[];
      return show("documents");
    }
    if(op==="pick")return choose();
    if(op==="bill")return pickBill();
    if(op==="result")return openResult(Number(button.dataset.index));
    if(op==="reply"){
      const bubble=button.closest(".message-body").querySelector(".bubble");
      const source=bubble.dataset.reply??bubble.textContent;
      return open(documentFromReply({kind:"md",title:"助手回复",source}));
    }
    if(op==="browse")return browse(safeAddress(button.dataset.url));
    if(op==="check-url"){
      const value=dialog.querySelector("#doc-url").value.trim();
      const url=safeAddress(value.includes(":")?value:"https://"+value);
      if(!url)throw Error("请填写不含账号和密码的 HTTPS 网页地址。");
      return browse(url);
    }
    if(op==="website"){
      const url=safeAddress(button.dataset.url);
      if(url&&native)post({op:"website",url});
      return;
    }
    if(!active()||!current)return;
    const paper=dialog.querySelector(".doc-paper");
    switch(op) {
      case "address":{
        const url=safeAddress(button.dataset.url);
        if(url)detail(`<strong>${h(new URL(url).host)}</strong><p dir="ltr">${h(url)}</p>${visit(url)}${webButton(url)}`);
        return;
      }
      case "hide":hide();return;
      case "outline":{
        const headings=Array.from(paper.querySelectorAll("h1,h2,h3,h4,h5,h6"));
        detail(`<nav aria-label="目录">${headings.map((node,i)=>action("jump",h(node.textContent),`data-index="${i}" data-depth="${node.tagName}"`)).join("")}</nav>`);return;
      }
      case "jump":
        hide(); paper.querySelectorAll("h1,h2,h3,h4,h5,h6")[button.dataset.index]?.scrollIntoView({block:"start"});return;
      case "font":fontSize=fontSize===20?14:fontSize+2;
        paper.style.fontSize=fontSize+"px";button.textContent=fontSize+"px";return;
      case "size":wide=!wide;break;
      case "render":case "source":sourceMode=op==="source";cancelFind();break;
      case "sheet":activeSheet=Number(button.dataset.index);page=0;cancelFind();break;
      case "prev":page--;cancelFind();break;
      case "next":page++;cancelFind();break;
      case "cancel-find":cancelFind();return;
      case "quote":return excerpts.attachFile(library[selected].ref,closeDialog);
      case "copy":{
        const source=dialog.querySelector(".doc-content > pre");
        if(!source)return;
        const fallback=()=>{
          if(!source.isConnected)return;
          getSelection()?.selectAllChildren(source);
          notify("已选中原文，长按可复制。");
        };
        if(!navigator.clipboard?.writeText)return fallback();
        navigator.clipboard.writeText(source.textContent).then(()=>{
          button.textContent="已复制";
          setTimeout(()=>{if(button.isConnected)button.innerHTML=icon("chatCopy")+"复制";},1400);
        },fallback);
        return;
      }
      case "find":{
        const bar=dialog.querySelector(".doc-find");
        bar.hidden=false;
        bar.querySelector("input").focus();return;
      }
      case "next-hit":case "prev-hit":find(op==="next-hit"?1:-1);return;
      case "previous-file":case "next-file":return openResult(selected+(op==="next-file"?1:-1));
      case "export":
        if(current.kind==="md"&&!current.local){
          detail(`<strong>保存为</strong><div class="doc-export">${action("save",glyphFor("md")+"Markdown (.md)")}${action("word",glyphFor("docx")+"Word (.docx)")}</div>`);
          return;
        }
        if(current.kind==="md")return save(documentFromReply({...current,kind:"docx"}));
        if(current.kind==="csv"||current.kind==="tsv")return save(documentFromReply({kind:"xlsx",rows:current.sheets[0].rows,title:current.title}));
        save();return;
      case "save":hide();save();return;
      case "word":hide();save(documentFromReply({kind:"docx",source:current.source,title:current.title}));return;
      default:return;
    }
    mount();
  }
  document.addEventListener("click",event=>{
    const button=event.target.closest("[data-doc]");
    if(button&&(app.contains(button)||dialog.contains(button))){
      try {handle(button);}catch(e){problem(e);}
    }
    const cell=event.target.closest("[data-cell]");
    if(ui.dialog==="viewer"&&cell)detail(`<strong>${h(cell.dataset.cell)}</strong><p>${h(cell.textContent||"空白单元格")}</p>`);
  });
  dialog.addEventListener("input",event=>{
    if(event.target.matches(".doc-find input")&&!event.isComposing)find();
  });
  dialog.addEventListener("keydown",event=>{
    if(event.isComposing)return;
    if(event.key==="Enter"&&event.target.id==="doc-url"){
      event.preventDefault();dialog.querySelector('[data-doc="check-url"]').click();
    }
    if(event.key==="Enter"&&event.target.matches(".doc-find input")){event.preventDefault();find(event.shiftKey?-1:1);}
    if(event.key==="Enter"&&event.target.dataset.cell)event.target.click();
    if(event.key==="Escape"&&hide()){event.preventDefault();event.stopPropagation();}
  });
  return {cards,entry,shortcut,sync,files,launchMarkup,viewMarkup,clear,mount,hide,billButton,pickBill,cancelRead};
}
