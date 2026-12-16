// Local screen lock. It does not change storage or assistant permissions.
export async function patternDigest(digits, salt) {
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(digits),"PBKDF2",false,["deriveBits"]);
  const bytes = await crypto.subtle.deriveBits({name:"PBKDF2",salt:new Uint8Array(salt),iterations:180000,hash:"SHA-256"},key,256);
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

export function ledgerLock({icon, render, notify, closeDialog, experience, dialog, chooser,verifyImport}) {
  const storageKey = "rixu-book-gesture-" + (window.rixuDemo || "workspace");
  function read(){
    try { return JSON.parse(localStorage.getItem(storageKey)); } catch { return null; }
  }
  let credential=read(), unlocked=false, first="", busy=false, fails=0, unlockAt=0;
  const enabled=()=>!!credential;
  const locked=()=>enabled() && !unlocked;
  const match=()=>document.documentElement.dataset.page==="ledger";
  const prompt = () => enabled() ? "请绘制手势" : "依次连接至少 4 个点";
  const points = Array.from({length:9},(_,i)=>[15+i%3*30,15+Math.floor(i/3)*30]);
  function panel(config=false) {
    first="";
    const word = config ? enabled()?"验证并停用":"设置手势" : "打开账本";
    return `<section class="book-guard" data-setup="${config}">
      ${config?"":`${icon("lock")}<h1>账本已锁定</h1>`}
      <p aria-live="polite">${prompt()}</p>
      <div class="pattern" role="group" aria-label="九点手势，可连续滑动或依次点击">
        <svg aria-hidden="true" viewBox="0 0 90 90"><polyline points=""></polyline></svg>
        ${points.map((_,i)=>`<button type="button" data-dot="${i}" aria-label="第 ${i+1} 个点" aria-pressed="false"></button>`).join("")}
      </div>
      <div class="pattern-actions"><button type="button" class="button button-soft" data-redraw>重画</button>
        <button type="button" class="button button-primary" data-verify disabled>${word}</button></div>
      ${config?'<small>手势只保护本机账本入口，离开账本页后重新验证。助手历史与导出文件另行管理。请记住手势，停用时需要验证。</small>':""}
    </section>`;
  }
  const path = root => root.dataset.path || "";
  function paint(root,digits,trail="") {
    root.dataset.path=digits;
    root.querySelectorAll("[data-dot]").forEach(el=>el.setAttribute("aria-pressed",String(digits.includes(el.dataset.dot))));
    root.querySelector("polyline").setAttribute("points",[...digits].map(i=>points[i].join(",")).join(" ")+trail);
    root.querySelector("[data-verify]").disabled=digits.length<4;
  }
  function add(root,i){
    if(busy || path(root).includes(String(i))) return;
    experience.haptic();
    paint(root,path(root)+i);
  }
  function hint(root,message) {
    root.querySelector("p").textContent=message;
    paint(root,"");
  }
  async function submit(root) {
    const digits=path(root);
    if (digits.length<4 || busy) return;
    if (Date.now()<unlockAt) return hint(root,`请在 ${Math.ceil((unlockAt-Date.now())/1000)} 秒后重试`);
    const config=root.dataset.setup==="true";
    if(config && !credential && !first) {
      first=digits;
      root.querySelector("[data-verify]").textContent="确认手势";
      return hint(root,"再画一次相同的手势");
    }
    busy=true;
    try {
      if (credential) {
        const digest=await patternDigest(digits,credential.salt);
        if (!root.isConnected || (config && !dialog.open)) return;
        if (digest!==credential.digest) {
          if (++fails>=5) {unlockAt=Date.now()+30000;fails=0;}
          return hint(root,unlockAt>Date.now()?"请在 30 秒后重试":"手势不一致，请重试");
        }
        fails=0;
        if(!config&&dialog.open&&verifyImport?.()){
          experience.haptic("confirm");
          return;
        }
        if(config) {
          localStorage.removeItem(storageKey);
          credential=null;
          closeDialog();
          notify("已停用账本手势锁。");
        }
      } else if(config) {
        if (first!==digits) return hint(root,"与第一次不一致，请再画一次");
        const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)));
        const value={salt,digest:await patternDigest(digits,salt)};
        if(!root.isConnected || !dialog.open)return;
        localStorage.setItem(storageKey,JSON.stringify(value));
        credential=value;
        closeDialog();
        notify("已启用手势锁，下次进入账本时验证。");
      }
      first="";
      unlocked=true;
      experience.haptic("confirm");
      render();
    } catch {hint(root,"无法验证或保存手势，请检查本机存储。");}
    finally{busy=false;}
  }

  let drag;
  document.addEventListener("pointerdown",e=>{
    const pad=e.target.closest(".pattern");
    if(!pad || busy || !e.isPrimary || e.button!==0)return;
    drag={pad,id:e.pointerId,rect:pad.getBoundingClientRect(),root:pad.parentElement};
    pad.setPointerCapture(e.pointerId);
    e.preventDefault();
    move(e);
  });
  function move(e) {
    if (!drag || drag.id!==e.pointerId) return;
    const {root,rect}=drag;
    const x=(e.clientX-rect.left)*90/rect.width, y=(e.clientY-rect.top)*90/rect.height;
    const i=points.findIndex(([a,b])=>Math.hypot(a-x,b-y)<10);
    if (i>=0) add(root,i);
    if(path(root)) paint(root,path(root),` ${x},${y}`);
  }
  document.addEventListener("pointermove",move);
  function release(e) {
    if(!drag || drag.id!==e.pointerId)return;
    const root=drag.root;
    drag=null;
    paint(root,path(root));
  }
  document.addEventListener("pointerup",release);
  document.addEventListener("pointercancel",release);
  document.addEventListener("click",e=>{
    const root=e.target.closest(".book-guard");
    if (!root || busy) return;
    if (e.target.matches("[data-dot]") && e.detail===0)add(root,e.target.dataset.dot);
    if (e.target.matches("[data-redraw]")) {
      first="";
      if(!enabled())root.querySelector("[data-verify]").textContent="设置手势";
      hint(root,prompt());
    }
    if(e.target.matches("[data-verify]"))void submit(root);
  });
  window.addEventListener("hashchange",()=>{unlocked=false;first="";});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden && enabled() && match() && !dialog.open) {
      unlocked=false;
      chooser.close(true);
      render();
    }
  });
  window.addEventListener("storage",e=>{
    if(e.key!==storageKey)return;
    credential=read();
    unlocked=false;
    if(match()||dialog.dataset.cash?.startsWith("import-")){chooser.close(true);closeDialog();render();}
  });
  return {panel,locked,enabled};
}
