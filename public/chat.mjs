import { replyBlocks } from "../src/context.mjs";
import { createExcerpts } from "./chat-excerpts.mjs";

// Small, non-HTML subset for model replies. Code and user data stay inert.
export function formatReply(text,h,files=[]) {
  const blocks=replyBlocks(text);
  // Keep the same text nodes for excerpts, annotations and copy. The reader
  // only folds whole source blocks that can be rendered as a separate file.
  const folded=new Set();
  let offset=0;
  for(const doc of files){
    if(!doc.raw)continue;
    const part=replyBlocks(doc.raw);
    if(!part.length)continue;
    for(let i=offset;i<=blocks.length-part.length;i++){
      if(!part.every(({type,value},k)=>blocks[i+k].type===type&&blocks[i+k].value===value))continue;
      for(let k=0;k<part.length;k++)folded.add(blocks[i+k]);
      offset=i+part.length;break;
    }
  }
  const links=new Map(files.filter(doc=>doc.link).map(doc=>[h(doc.link),doc.index]));
  const inline=value=>h(value).replace(/`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\(https:\/\/[^\s)]+\)/gi,(raw,code,bold,label)=>{
    if(code)return `<code>${code}</code>`;
    if(bold)return `<strong>${bold}</strong>`;
    if(!links.has(raw))return raw;
    // Preserve the canonical text offsets used for annotations.
    return `<span hidden>[</span><button class="doc-link" type="button" data-doc="result" data-index="${links.get(raw)}">${label}</button><span hidden>${raw.slice(label.length+1)}</span>`;
  });
  let out="",list="";
  const endList=()=>{ if (list) out+=`</${list}>`; list=""; };
  for (const block of blocks) {
    const {type,value,start}=block;
    const fold=folded.has(block)?' class="doc-block"':"";
    const group=type==="ul" || type==="ol" ? type : "";
    if (group!==list) {
      endList();
      list=group;
      if(list) out+=`<${list}${start?` start="${Number(start)}"`:""}>`;
    }
    const tag=list?"li":type;
    out+=type==="pre" ? `<pre${fold}><code>${h(value)}</code></pre>` : `<${tag}${fold}>${inline(value)}</${tag}>`;
  }
  endList();
  return out;
}

export function createChat({ui,icon,h,toolIcons,request,notify,activeThread}) {
  const excerpts=createExcerpts({ui,icon,h,notify,activeThread});
  const signs={
    "tasks.search":"chatSearch","tasks.capture":"chatNew","tasks.status":"tasks","plan.recover":"rearrange",
    "focus.begin":"focus","review.day":"book","goals.draft":"pencil","ledger.summary":"meter",
    "habits.next":"shuffle","habits.draft":"pencil","memory.save":"notes","memory.inspect":"book"
  };
  const symbol=tool=>icon(signs[tool.id]||toolIcons[tool.group]);
  const field=()=>document.getElementById("message");
  const menu=()=>document.getElementById("chat-commands");
  const options=()=>Array.from(menu()?.querySelectorAll('[role="option"]')||[]);
  let cursor=0;
  const slashPattern=/^\/([^\s/]*)$/u;
  function close() {
    if (!menu()) return;
    menu().hidden=true;
    field()?.removeAttribute("aria-activedescendant");
    field()?.setAttribute("aria-expanded","false");
  }
  function select(index) {
    const rows=options();
    if (!rows.length) return;
    cursor=(index+rows.length)%rows.length;
    rows.forEach((r,n)=>r.setAttribute("aria-selected",String(n===cursor)));
    field().setAttribute("aria-activedescendant",rows[cursor].id);
    rows[cursor].scrollIntoView({block:"nearest"});
  }
  function commands() {
    const needle=field()?.value.match(slashPattern)?.[1];
    if(needle==null || !menu() || ui.busy) return close();
    const query=needle.toLowerCase();
    const tools=ui.tools.filter(t=>!ui.temporary || t.effect==="read");
    const direct=tools.filter(t=>(t.id+t.label).toLowerCase().includes(query));
    const items=direct.length ? direct : tools.filter(t=>(t.group+t.example).includes(query));
    menu().innerHTML=items.map((t,n)=>`<button type="button" id="command-${n}" role="option" tabindex="-1"
      data-action="chat-tool" data-id="${h(t.id)}">${symbol(t)}<span>${h(t.label)}</span>
      <small>${t.scope&&!ui.state.settings.toolAccess?.[t.scope]?"需授权":t.effect==="read"?"只读":"确认后应用"}</small></button>`).join("")
      || '<div class="command-empty">没找到匹配的工具</div>';
    menu().hidden=false;
    field().setAttribute("aria-expanded","true");
    field().removeAttribute("aria-activedescendant");
    menu().scrollTop=0;
    select(0);
  }
  function key(event) {
    if(event.target!==field() || event.isComposing || event.keyCode===229 || menu()?.hidden!==false) return false;
    if (event.key==="Escape") close();
    else if (event.key==="ArrowDown" || event.key==="ArrowUp") select(cursor+(event.key==="ArrowDown"?1:-1));
    else if ((event.key==="Enter" || event.key==="Tab") && options().length && !event.shiftKey) options()[cursor].click();
    else return false;
    event.preventDefault();
    return true;
  }
  document.addEventListener("pointerdown",event=>{
    if(!menu() || menu().hidden) return;
    if(menu().contains(event.target)) {
      if(event.pointerType==="mouse") event.preventDefault();
    } else if(event.target!==field()) close();
  });
  document.addEventListener("compositionend",e=>{ if(e.target===field()) commands(); });
  function pending(payload,requestId) {
    const input=field();
    if (!input) return ()=>{};
    close();
    const log=document.getElementById("chat-log");
    const form=input.form;
    form.querySelector(".form-error").hidden=true;
    const start=performance.now();
    const intro=log.querySelector(".chat-start");
    if(intro) intro.hidden=true;
    const section=log.closest(".conversation");
    section.classList.remove("is-empty");
    const temp=document.createElement("div");
    const remote=!ui.models.offline && payload.chatModel?.id!=="local";
    const label=ui.models.offline ? "离线 · 正在本机处理" : remote ? "Agent 正在处理" : "正在检查模型连接";
    temp.className="chat-pending";
    temp.innerHTML=`<div class="message message-user">${excerpts.sent(payload.references)}${payload.text?`<div class="bubble">${h(payload.text)}</div>`:""}</div>
      <div class="working"><i></i><span>${label}</span><time></time></div>`;
    const partial=document.createElement("div");
    partial.className="message message-assistant";
    partial.style.whiteSpace="pre-wrap";
    partial.hidden=true;
    temp.append(partial);
    log.append(temp);
    const clock=temp.querySelector("time");
    const timer=setInterval(()=>{ clock.textContent=Math.floor((performance.now()-start)/1000)+" 秒"; },1000);
    const stage=temp.querySelector(".working span");
    const submit=form.querySelector(".chat-submit");
    const stop=document.createElement("button");
    let done=false,pollTimer,stopping=false;
    const query=cancel=>request("/api/assistant/turn",{requestId,stop:cancel});
    async function poll() {
      if(done || stopping) return;
      try {
        const progress=await query(false);
        if(done || stopping)return;
        const pin=log.scrollHeight-log.scrollTop-log.clientHeight<80;
        const text=typeof progress.partial==="string"?progress.partial:"";
        if(partial.textContent!==text){partial.textContent=text;partial.hidden=!text;if(pin)log.scrollTop=log.scrollHeight;}
        const labels=progress.tools.map(id=>ui.tools.find(t=>t.id===id)?.label).filter(Boolean);
        if(labels.length) stage.textContent=`正在整理 · ${[...new Set(labels)].join("、")}`;
      } catch { /* Connection errors are reported by the original send. */ }
      if(!done) pollTimer=setTimeout(poll,220);
    }
    async function cancel() {
      if(done || stopping) return;
      stopping=true;
      stop.disabled=true;
      partial.textContent="";partial.hidden=true;
      stage.textContent="正在停止";
      try {
        const status=await query(true);
        if(!status.active && !done) {
          await new Promise(resolve=>setTimeout(resolve,220));
          if(!done && !(await query(true)).stopped) throw new Error();
        }
      } catch {
        if (done) return;
        stage.textContent="还未停止，请再试一次";
        stop.disabled=false;
        stopping=false;
      }
    }
    const escape=event=>{
      if (event.key==="Escape" && !event.isComposing) {event.preventDefault();void cancel();}
    };
    if(remote) {
      submit.hidden=true;
      stop.type="button";
      stop.className="chat-button chat-stop";
      stop.setAttribute("aria-label","停止生成");
      stop.title="停止生成";
      stop.innerHTML="<span></span>";
      submit.after(stop);
      stop.addEventListener("click",cancel);
      document.addEventListener("keydown",escape);
      pollTimer=setTimeout(poll,160);
    }
    input.value="";
    input.readOnly=true;
    input.form.setAttribute("aria-busy","true");
    log.scrollTop=log.scrollHeight;
    return ()=>{
      done=true;
      clearInterval(timer);
      clearTimeout(pollTimer);
      stop.remove();
      submit.hidden=false;
      document.removeEventListener("keydown",escape);
      temp.remove();
      if (intro) { intro.hidden=false; section.classList.add("is-empty"); }
      input.readOnly=false;
      input.value=ui.draft;
      input.form?.removeAttribute("aria-busy");
    };
  }
  return {commands,key,close,pending,symbol,excerpts,slash:text=>slashPattern.test(text),format:(text,files)=>formatReply(text,h,files)};
}

