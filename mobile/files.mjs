import {M,uid,txt,btn,row,card,pair,field,page,register,go,draw,back,head,confirm,toast,post} from "./ui.mjs";
import {documentFromReply,documentFromFile,replyDocuments,labels} from "../public/preview-content.mjs";
import {hasBillHeader} from "../public/bill-import.mjs";
import {replyBlocks} from "../src/context.mjs";
let db,reading;
const open=r=>new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});
const transact=(op)=>new Promise((ok,fail)=>{
  if(!db)return fail(Error("资料空间暂不可用"));
  const tx=db.transaction("records","readwrite");
  tx.oncomplete=ok;tx.onabort=()=>fail(Error("保存失败，请检查设备存储空间"));
  op(tx.objectStore("records"));
});
export async function initFiles(){
  const r=indexedDB.open("rixu-materials",1);
  r.onupgradeneeded=()=>r.result.createObjectStore("records",{keyPath:"id"});
  db=await open(r);
  // Keep just metadata on the home screen, even with a large library.
  await new Promise((ok,fail)=>{
    const r=db.transaction("records").objectStore("records").openCursor();
    r.onerror=()=>fail(r.error);
    r.onsuccess=()=>{
      const c=r.result;if(!c)return ok();
      const {bytes,...metadata}=c.value;M.files.set(metadata.id,metadata);
      c.continue();
    };
  });
}
let linked=new Map();
M.indexDocuments=()=>{
  const previous=linked;linked=new Map();
  for(const [id,f] of M.files)if(f.message)M.files.delete(id);
  for(const m of M.s.messages){
    if(m.who!=="assistant"||!m.id||m.trace?.length)continue;
    const list=previous.get(m.id)||replyDocuments(m.text).map((reply,i)=>({
      id:m.id+"-"+i,name:reply.title+(reply.kind==="url"?"":"."+reply.kind),kind:reply.kind,message:m.id,reply,at:m.at||m.createdAt
    }));
    linked.set(m.id,list);
    for(const f of list)if(f.kind!=="url")M.files.set(f.id,f);
  }
};
M.messageFiles=m=>linked.get(m.id)||[];
async function read(f){
  if(!f)throw Error("资料已经移除，请重新选择");
  if(f.reply)return documentFromReply(f.reply);
  const raw=await open(db.transaction("records").objectStore("records").get(f.id));
  if(!raw)throw Error("找不到原文件，请重新导入。");
  return {...documentFromFile(f.name,raw.bytes),bytes:raw.bytes};
}
function plain(doc){
  if(doc.sheets)return doc.sheets.map(s=>s.name+"\n"+s.rows.map(r=>r.join("\t")).join("\n")).join("\n\n");
  if(doc.html||doc.kind==="html"){
    const parsed=new DOMParser().parseFromString(doc.html||doc.source,"text/html");
    parsed.querySelectorAll("script,style,noscript,template,iframe").forEach(el=>el.remove());
    parsed.querySelectorAll("p,h1,h2,h3,h4,h5,div,tr,br,li").forEach(el=>el.after("\n"));
    parsed.querySelectorAll("td,th").forEach(el=>el.after("\t"));
    return parsed.body.textContent.trim()||doc.source||"";
  }
  return doc.source;
}
M.attachment=async id=>{
  const f=M.files.get(id),text=plain(await read(f));
  if(!text?.trim())throw Error("文档中没有可引用的文字");
  return {name:f.name,text};
};
M.openDocument=async (f,parsed)=>{
  if(f.kind==="url")return post({type:"preview",op:"browse",url:f.reply.source});
  const doc=parsed||await read(f);
  go("document",{f,doc,text:plain(doc),index:0,sheet:0});
};
const decode=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
const encoder=new TextEncoder();
M.saveFile=(title,kind,bytes)=>{
  const ticket=uid();
  const send=(op,data)=>post({type:"preview",ticket,op,...data});
  send("start",{title,kind});
  for(let p=0;p<bytes.length;p+=9000)send("chunk",{data:btoa(String.fromCharCode(...bytes.subarray(p,p+9000)))});
  send("save");
};
async function keep(name,bytes){
  const doc=documentFromFile(name,bytes);
  const f={id:uid(),kind:doc.kind,name:name.slice(0,100),at:Date.now()};
  await transact(s=>s.add({...f,bytes}));M.files.set(f.id,f);return {f,doc:{...doc,bytes}};
}
M.chooseFile=(bill=false)=>{
  const ticket=uid();reading={ticket,bill,chunks:[]};
  post({type:"preview",op:"read",ticket,bill});
};
window.rixuPreviewChunk=(ticket,part)=>{if(ticket===reading?.ticket)reading.chunks.push(part);};
window.rixuPreviewFinish=async(ticket,title)=>{
  if(ticket!==reading?.ticket)return;
  const current=reading;reading=null;
  try{
    const name=new TextDecoder().decode(decode(title)),bytes=decode(current.chunks.join(""));
    if(current.bill||/\.(png|jpg|jpeg|webp|xlxs)$/i.test(name)||(/\.(xlsx|csv|tsv)$/i.test(name)&&hasBillHeader(bytes)))
      return M.importBill(name,bytes);
    const {f,doc}=await keep(name,bytes);
    await M.openDocument(f,doc);
  }catch(e){toast(e.message);}
};
register({
  files(d){
    const all=[...M.files.values()].reverse().sort((a,b)=>(b.at||0)-(a.at||0));
    const shown=all.filter(f=>d.mode===1?!f.message:d.mode===2?f.message:true);
    const noFiles=d.mode===2?"还没有助手生成的文件":d.mode===1?"还没有导入文件":"还没有资料";
    return page("资料空间",[
      {...row(...["全部","本机导入","助手生成"].map((t,i)=>btn(t,()=>{d.mode=i;},(d.mode||0)===i?"selected":"surface"))),segment:d.mode||0},
      !shown.length&&{k:"libraryEmpty",t:noFiles,hint:d.mode===2?"助手生成的文档会显示在这里":"支持 Word、Excel、Markdown 和纯文本"},
      ...shown.map(f=>({...pair(f.name,(f.message?"助手生成":"本机导入")+"  ·  "+(labels[f.kind]||f.kind),()=>M.openDocument(f)),
        fileKind:f.kind,fileId:f.id,match:f.name,attach:d.mention?btn("引用",()=>M.attach(f),"soft"):null})),
      {...pair("导入账单或截图","在账本中单独核对",()=>M.chooseFile(true)),menuIcon:"ledger",libraryEntry:true}
    ],[btn("从手机导入",()=>M.chooseFile(),"primary",{webIcon:"layers",height:50})],
    {secure:true,library:true,filter:"q",top:[...head(d.mention?"引用资料":"资料空间"),field("q","搜索文件名",d.fields?.q,"",{search:true})]});
  },
  document(d){
    const {doc,f}=d,rows=doc.sheets?.[d.sheet].rows;
    const count=rows?.length||d.text.length,step=rows?25:3800;
    const bytes=()=>f.bytes||doc.bytes||encoder.encode(doc.source);
    return page("资料预览",[
      {...pair(f.name,(labels[f.kind]||f.kind)+(f.message?"  ·  随会话保存，删除会话前可另存":"  ·  仅保存在此设备"),null),fileKind:f.kind},
      doc.sheets?.length>1&&row(...doc.sheets.map((s,i)=>btn(s.name,()=>{d.sheet=i;d.index=0;},i===d.sheet?"selected":"quiet"))),
      rows?{k:"table",rows:rows.slice(d.index,d.index+step)}:
        doc.kind==="md"?card(...replyBlocks(d.text.slice(d.index,d.index+step)).map(({type,value,start})=>
          txt((type==="ol"?start+".  ":type==="ul"?"•  ":"")+(type==="pre"?value:value.replace(/\*\*([^*]+)\*\*/g,"$1")),
            type==="h3"?"heading":type==="blockquote"?"quiet":"",{selectable:true,mono:type==="pre"}))):
        card(txt(d.text.slice(d.index,d.index+step),"",{selectable:true})),
      count>step&&row(d.index>0&&btn("上一页",()=>{d.index-=step;}),txt((1+d.index/step)+" / "+Math.ceil(count/step),"quiet",{center:true}),d.index+step<count&&btn("下一页",()=>{d.index+=step;})),
      f.message?btn("另存到本机资料",async()=>{await keep(doc.title+"."+doc.kind,bytes());toast("已另存，删除会话后仍可查阅");}):
      btn("删除本机资料",()=>confirm("删除文件",f.name,async()=>{await transact(s=>s.delete(f.id));M.files.delete(f.id);back();}),"danger")
    ],[row(btn("导出",()=>M.saveFile(doc.title,doc.kind,bytes()),"soft",{webIcon:"diagonal"}),btn("引用到对话",()=>M.attach(f),"primary",{grow:2,webIcon:"chatQuote"}))],{secure:true,key:f.id+"-"+d.index+"-"+d.sheet});
  }
});
