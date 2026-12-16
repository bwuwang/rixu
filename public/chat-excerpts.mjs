import { excerptLimits, excerptSource, excerptText } from "../src/context.mjs";

// DOM ranges omit the boundaries between paragraphs and list items. Count the
// visible characters, then restore line breaks from the canonical message.
export function selectedSpan(source,before,selected) {
  const compact=s=>s.replace(/\s/g,"");
  const first=compact(before).length;
  const text=compact(selected);
  if (!text || compact(source).slice(first,first+text.length)!==text) return null;
  const indices=Array.from(source.matchAll(/\S/g),m=>m.index);
  return {start:indices[first],end:indices[first+text.length-1]+1};
}

// Restore a DOM Range without injecting marks into Markdown. The visible
// characters match our plain text offsets even across nested inline elements.
function sourceRange(bubble,source,ref) {
  let skip=source.slice(0,ref.start).replace(/\s/g,"").length;
  let left=source.slice(ref.start,ref.end).replace(/\s/g,"").length;
  if (!left) return null;
  const walk=document.createTreeWalker(bubble,NodeFilter.SHOW_TEXT);
  const range=document.createRange();
  let started=false;
  for (let node=walk.nextNode();node;node=walk.nextNode()) {
    for (const match of node.data.matchAll(/\S/g)) {
      if (skip) {skip--;continue;}
      if (!started) {range.setStart(node,match.index);started=true;}
      if (--left===0) {range.setEnd(node,match.index+1);return range;}
    }
  }
  return null;
}

export function createExcerpts({ui,icon,h,notify,activeThread}) {
  let draft=[], entries=new Map(), selection, press, frame, editing, voice;
  let expanded=false;
  let attachments=[];
  const $=id=>document.getElementById(id);
  const picker=()=>$("excerpt-picker"), editor=()=>$("excerpt-editor"), field=()=>$("excerpt-comment");
  const canAdd=(item,thread)=>!ui.models.offline && !ui.temporary && !ui.toolId && ui.state.flags.assistant &&
    excerptSource(item,thread,ui.models.connectionId);
  const textFor=ref=>excerptText(entries.get(ref.id)).slice(ref.start,ref.end);
  const hasComment=()=>draft.some(ref=>ref.comment);
  const exp=window.rixuExperience;
  const focusInput=()=>field()?.focus({preventScroll:true});
  const same=(a,b)=>a.id===b.id && a.start===b.start && a.end===b.end;
  const action=(op,index="")=>`data-action="excerpt-control" data-op="${op}" data-index="${index}"`;
  function overlay(){
    if (!ui.dialog) exp.overlay(!!editing || expanded);
  }
  function hide(){
    selection=null;
    if (picker()) picker().hidden=true;
  }
  function stopVoice(){
    const old=voice;
    voice=null;
    old?.recognizer?.abort();
    editor()?.querySelector('[data-op="dictate"]')?.setAttribute("aria-pressed","false");
  }
  function clear(){
    stopVoice();
    draft=[];
    editing=press=null;
    expanded=false;
    hide();
    if (editor()) editor().hidden=true;
    if ($("excerpt-marks")) $("excerpt-marks").replaceChildren();
    globalThis.CSS?.highlights?.delete("rixu-comment");
    overlay();
  }
  function sync(messages,thread){
    attachments=[];
    entries=new Map(messages.map(item=>[item.id,item]));
    if (draft.some(ref=>!canAdd(entries.get(ref.id),thread)) ||
        editing&&!canAdd(entries.get(editing.ref.id),thread)) clear();
    hide();
  }
  function cards(refs,writable){
    return refs.map((ref,index)=>{
      if (!entries.has(ref.id)) return "";
      const title=attachments.find(doc=>same(doc.ref,ref))?.title;
      const text=title||textFor(ref);
      return `<section class="annotation-card">
        <span class="annotation-number">${index+1}.</span>
        <div class="annotation-copy">
          <span>${title?"引用文件":"所选文本"}</span><div class="annotation-original" dir="auto">${h(text)}</div>
          ${ref.comment?`<p dir="auto">${h(ref.comment)}</p>`:""}
        </div>
        ${writable?`<div class="annotation-actions">
          <button type="button" ${action("edit",index)} aria-label="编辑第 ${index+1} 条注释" title="编辑注释">${icon("pencil")}</button>
          <button type="button" ${action("remove",index)} aria-label="删除第 ${index+1} 条注释" title="删除注释">${icon("chatTrash")}</button>
        </div>`:""}
      </section>`;
    }).join("");
  }
  function count(refs){
    const files=refs.map(ref=>attachments.find(doc=>same(doc.ref,ref))?.title).filter(Boolean);
    const label=files.length===refs.length?(files.length===1?files[0]:files.length+" 份文件"):
      refs.length+(files.length?" 条引用":" 条注释");
    return `${icon(files.length?"book":"chatNote")}<span>${h(label)}</span>`;
  }
  function sent(refs){
    return refs?.length ? `<details class="sent-excerpts"><summary>${count(refs)}</summary>
      <div class="annotation-list">${cards(refs,false)}</div></details>` : "";
  }
  function trayContents(){
    if (!draft.length) return "";
    return `<div id="annotation-list" class="annotation-list" aria-label="注释详情" ${expanded?"":"hidden"}>${cards(draft,true)}</div>
      <div class="annotation-chip">
        <button type="button" ${action("toggle")} aria-controls="annotation-list" aria-expanded="${expanded}">${count(draft)}</button>
        <button type="button" ${action("clear")} title="移除全部引用" aria-label="移除全部引用">${icon("close")}</button>
      </div>`;
  }
  const tray=()=>`<div id="chat-excerpts" aria-live="polite">${trayContents()}</div>`;
  const float=()=>`<div id="excerpt-marks"></div>
    <button type="button" hidden id="excerpt-picker" data-action="chat-quote">添加到对话</button>
    <div id="excerpt-editor" role="group" aria-label="添加注释" ${editing?"":"hidden"}>
      <textarea id="excerpt-comment" rows="1" placeholder="添加可选评论..." aria-label="添加可选评论" maxlength="${excerptLimits.comment}" autocomplete="off">${h(editing?.value||"")}</textarea>
      <button type="button" ${action("dictate")} title="语音输入" aria-label="语音输入" aria-pressed="${!!voice}">${icon("chatMic")}</button>
      <button type="button" ${action("confirm")} title="确认注释" aria-label="确认注释">${icon("check")}</button>
    </div>`;
  function paintTray(){
    const strip=$("chat-excerpts"),message=$("message");
    if (!strip || !message) return;
    strip.innerHTML=trayContents();
    message.required=!hasComment();
    message.form.querySelector(".chat-submit").disabled=message.disabled || (message.required && !message.value.trim());
    overlay();
    schedule();
  }
  function rangeReference(){
    const sel=window.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) return null;
    const range=sel.getRangeAt(0),start=range.startContainer;
    const bubble=(start.nodeType===Node.ELEMENT_NODE?start:start.parentElement)?.closest(".bubble[data-excerpt]");
    if (!bubble || !bubble.contains(range.endContainer)) return null;
    const id=bubble.dataset.excerpt,item=entries.get(id);
    if (!canAdd(item,activeThread())) return null;
    const before=range.cloneRange();
    before.selectNodeContents(bubble);
    before.setEnd(range.startContainer,range.startOffset);
    const span=selectedSpan(excerptText(item),before.toString(),range.toString());
    if (span) return {ref:{id,...span},rect:range.getBoundingClientRect()};
    return null;
  }
  const bubbleFor=ref=>$("chat-log")?.querySelector(`.bubble[data-excerpt="${CSS.escape(ref.id)}"]`);
  const domRange=ref=>{
    const bubble=bubbleFor(ref);
    return bubble && sourceRange(bubble,excerptText(entries.get(ref.id)),ref);
  };
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  function position(){
    frame=0;
    const menu=picker(),layer=$("excerpt-marks");
    if (!menu || !layer) return;
    const box=layer.getBoundingClientRect();
    const marks=draft.slice(),ranges=[];
    if (editing) marks[editing.index]=editing.ref;
    const badges=[],placed=[];
    let target;
    for (const [index,ref] of marks.entries()){
      const range=domRange(ref);
      if (!range) continue;
      ranges.push(range);
      const lines=Array.from(range.getClientRects()).filter(line=>line.width>0 && line.height>0);
      const line=lines.find(r=>r.bottom>=box.top) || lines[0];
      if (!line) continue;
      if (!CSS.highlights) {
        for (const rect of range.getClientRects()) badges.push(`<i style="left:${rect.left-box.left}px;top:${rect.top-box.top}px;width:${rect.width}px;height:${rect.height}px"></i>`);
      }
      const y=Math.max(1,line.top-box.top-34);
      const endX=Math.max(...lines.filter(r=>Math.abs(r.top-line.top)<6).map(r=>r.right));
      let x=clamp(endX-box.left-15,2,box.width-34);
      for (let n=0; n<marks.length && placed.some(p=>Math.abs(p.x-x)<34 && Math.abs(p.y-y)<32); n++) {
        x=x+36<box.width-32 ? x+36 : 2;
      }
      placed.push({x,y});
      if (editing?.index===index) target={x,y,bottom:lines.at(-1).bottom-box.top};
      if (line.bottom<box.top || line.top>box.bottom) continue;
      badges.push(`<button type="button" ${action("mark",index)} aria-label="第 ${index+1} 条注释" style="left:${x}px;top:${y}px">${index+1}</button>`);
    }
    if (globalThis.Highlight && CSS.highlights) {
      if (ranges.length) CSS.highlights.set("rixu-comment",new Highlight(...ranges));
      else CSS.highlights.delete("rixu-comment");
    }
    const signature=badges.join("");
    if (layer._markup!==signature) {layer.innerHTML=signature; layer._markup=signature;}
    if (editing){
      const bar=editor(),input=field();
      input.style.height="auto";
      input.style.height=input.scrollHeight+"px";
      const above=(target?.y??0)-bar.offsetHeight-8;
      const top=above>=4?above:(target?.bottom??0)+11;
      bar.style.left=clamp((target?.x??box.width/2)+16-bar.offsetWidth/2,16,box.width-bar.offsetWidth-16)+"px";
      bar.style.top=clamp(top,4,box.height-bar.offsetHeight-4)+"px";
      return;
    }
    if (press) return;
    const choice=!ui.busy && !ui.dialog && rangeReference();
    if (!choice || choice.rect.bottom<box.top || choice.rect.top>box.bottom) return hide();
    selection=choice.ref;
    menu.hidden=false;
    const {rect}=choice;
    const top=rect.top-box.top-menu.offsetHeight-8;
    menu.style.left=clamp((rect.left+rect.right)/2-box.left-menu.offsetWidth/2,5,box.width-menu.offsetWidth-5)+"px";
    menu.style.top=clamp(top>=2?top:rect.bottom-box.top+18,3,box.height-menu.offsetHeight-3)+"px";
  }
  function schedule(){
    if (!frame && picker()) frame=requestAnimationFrame(position);
  }
  function mount(){
    if (editing) field().value=editing.value;
    schedule();
  }
  function reveal(ref){
    const source=domRange(ref),log=$("chat-log");
    if (!source || !log) return;
    const first=Array.from(source.getClientRects()).find(rect=>rect.width && rect.height);
    if (!first) return;
    const box=log.getBoundingClientRect();
    if (first.top<box.top+104 || first.bottom>box.bottom-24)
      log.scrollTop+=first.top-box.top-Math.max(110,box.height*.45);
  }
  function begin(ref,index){
    stopVoice();
    editing={ref,index,value:ref.comment||"",previous:expanded};
    expanded=false;
    hide();
    window.getSelection()?.removeAllRanges();
    paintTray();
    editor().hidden=false;
    const input=field();
    input.value=editing.value;
    reveal(ref);
    position();
    focusInput();
    input.setSelectionRange(input.value.length,input.value.length);
    exp.haptic();
  }
  function closeEditor(save){
    if (!editing) return;
    const {ref,index,previous}=editing;
    const comment=field()?.value.trim()||"";
    if (save) draft[index]={id:ref.id,start:ref.start,end:ref.end,...(comment?{comment}:{})};
    stopVoice();
    editing=null;
    expanded=save||previous;
    if (editor()) {
      field().blur();
      field().value="";
      editor().hidden=true;
    }
    paintTray();
    if (save) {
      exp.haptic("confirm");
      const card=$("annotation-list")?.children[index];
      if (card) $("annotation-list").scrollTop=card.offsetTop;
    }
  }
  function add(button){
    let ref=press?.button===button ? press.ref : rangeReference()?.ref || selection;
    press=null;
    const id=button.dataset.id || ref?.id;
    const item=entries.get(id);
    if (!canAdd(item,activeThread())) return hide();
    if (!ref || ref.id!==id) {
      if (button===picker()) return hide();
      ref={id,start:0,end:excerptText(item).length};
    }
    if (!textFor(ref).trim()) return;
    const prior=draft.findIndex(x=>same(x,ref));
    if (prior!==-1) return begin(draft[prior],prior);
    if (draft.length>=excerptLimits.count || draft.reduce((n,x)=>n+x.end-x.start,ref.end-ref.start)>excerptLimits.size) {
      notify(`最多添加 ${excerptLimits.count} 条注释，所选文本共 ${excerptLimits.size} 字。请缩短选区或移除部分注释。`);
      return;
    }
    begin(ref,draft.length);
  }
  function attachFile(ref,close){
    if (!canAdd(entries.get(ref.id),activeThread()) || editing ||
        !attachments.some(doc=>same(doc.ref,ref))) throw Error("请先完成当前注释或重新打开这份文件。");
    if (!draft.some(x=>same(x,ref))) {
      if (draft.length>=excerptLimits.count || draft.reduce((n,x)=>n+x.end-x.start,ref.end-ref.start)>excerptLimits.size)
        throw Error("引用内容超过限制，请移除部分注释或展开原文选择片段。");
      draft.push({...ref});
    }
    close();
    expanded=false;
    paintTray();
    $("message")?.focus({preventScroll:true});
    exp.haptic("confirm");
  }
  function back(){
    if (editing) {closeEditor(false);return true;}
    if (expanded) {expanded=false;paintTray();return true;}
    if (selection) {window.getSelection()?.removeAllRanges();hide();return true;}
    return false;
  }
  function operate(button){
    const {op,index}=button.dataset, i=Number(index);
    if (op==="dictate") return dictate();
    if (op==="confirm") return closeEditor(true);
    if (op==="mark" && editing?.index===i) return focusInput();
    if (op==="edit" || op==="mark"){
      if (draft[i]) begin(draft[i],i);
      return;
    }
    if (op==="toggle") expanded=!expanded;
    if (op==="clear") clear();
    if (op==="remove") {draft.splice(i,1);expanded=!!draft.length;}
    paintTray();
  }
  function payload(){
    if (editing) throw Error("请先勾选确认注释。");
    if (!draft.length) return undefined;
    if (draft.some(ref=>!canAdd(entries.get(ref.id),activeThread()))) throw Error("对话已变更，请重新选择注释。");
    expanded=false;
    paintTray();
    return draft.slice();
  }
  // Only a tap on the microphone starts dictation. The transcript stays in the
  // editor until the user confirms this particular annotation.
  window.rixuCommentResult=(id,value,unavailable=false)=>{
    if (!editing || id!==voice?.id) return;
    const input=field();
    voice=null;
    if (!input) return;
    editor().querySelector('[data-op="dictate"]').setAttribute("aria-pressed","false");
    if (value) {
      const room=excerptLimits.comment-input.value.length+input.selectionEnd-input.selectionStart;
      if (value.length>room) notify("听写内容超过可用长度，请缩短后再试。");
      else {
        input.setRangeText(value,input.selectionStart,input.selectionEnd,"end");
        editing.value=input.value;
      }
    } else if (unavailable) notify("当前设备无法听写，可用键盘输入评论。");
    focusInput();
    schedule();
  };
  function dictate(){
    if (!editing) return;
    if (voice) return stopVoice();
    const id=crypto.randomUUID();
    voice={id};
    editor().querySelector('[data-op="dictate"]').setAttribute("aria-pressed","true");
    const finish=(text="",failed=false)=>window.rixuCommentResult(id,text,failed);
    try {
      if (window.rixuNative?.postMessage) {
        window.rixuNative.postMessage(JSON.stringify({type:"dictateComment",id}));
        return;
      }
      const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Recognition) return finish("",true);
      const recognizer=new Recognition();
      voice.recognizer=recognizer;
      recognizer.lang="zh-CN";
      recognizer.onresult=e=>finish(e.results[0][0].transcript);
      recognizer.onerror=()=>finish("",true);
      recognizer.onend=()=>finish();
      recognizer.start();
    } catch {finish("",true);}
  }
  document.addEventListener("input",event=>{
    if (editing && event.target===field()) {editing.value=event.target.value;schedule();}
  });
  document.addEventListener("keydown",event=>{
    if (event.isComposing || event.keyCode===229 || ui.dialog) return;
    if (event.key==="Escape" && back()) event.preventDefault();
    if (event.target===field() && event.key==="Enter" && !event.shiftKey) {
      event.preventDefault();
      closeEditor(true);
    }
  });
  document.addEventListener("selectionchange",()=>{if(!editing) schedule();});
  document.addEventListener("scroll",event=>{
    if ((selection || editing || draft.length) && (event.target.id==="chat-log" || event.target.closest?.(".bubble"))) schedule();
  },true);
  function resize(){
    if (editing) reveal(editing.ref);
    schedule();
  }
  window.addEventListener("resize",resize);
  // A touch can collapse the selection before click. Pin it across the gesture.
  document.addEventListener("pointerdown",event=>{
    press=null;
    if (event.target.closest("#excerpt-editor")) return;
    if (editing && !event.target.closest('[data-op="mark"]')) closeEditor(false);
    if (expanded && !event.target.closest("#chat-excerpts")) {expanded=false;paintTray();}
    const button=event.target.closest('[data-action="chat-quote"]');
    if (!button) return;
    const ref=rangeReference()?.ref || selection;
    if (ref && (button===picker() || ref.id===button.dataset.id)) {
      press={button,ref};
      event.preventDefault();
    }
  },true);
  const release=()=>{
    const previous=press;
    if (previous) setTimeout(()=>{if(press===previous){press=null;schedule();}},450);
  };
  document.addEventListener("pointerup",release,true);
  document.addEventListener("pointercancel",release,true);
  window.addEventListener("hashchange",()=>{
    stopVoice();
    expanded=false;
    editing=null;
    hide();
    CSS.highlights?.delete("rixu-comment");
    overlay();
  });
  return {add,operate,payload,clear,sync,mount,resize,canAdd,sent,float,tray,back,hasComment,attachFile,
    registerFile:(ref,title)=>attachments.push({ref,title})};
}
