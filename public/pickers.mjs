const pad = n => String(n).padStart(2, "0");
export function monthMove(ym, delta) {
  const d = new Date(ym + "-01T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.getUTCFullYear() < 1000 || d.getUTCFullYear() > 9999 ? ym : d.toISOString().slice(0,7);
}
export function monthDates(ym, monday = true) {
  const d = new Date(ym + "-01T12:00:00Z");
  const first = (d.getUTCDay() + (monday ? 6 : 0)) % 7;
  return Array.from({ length:42 }, (_, i) => {
    const cell = new Date(d);
    cell.setUTCDate(1 + i - first);
    return cell.toISOString().slice(0,10);
  });
}
export function habitSymbol(state) {
  const symbols = {
    clear:'<path fill="currentColor" fill-opacity=".14" d="M20 3C18 14 19 20 9 20A7 7 0 0 1 5 8C9 5 14 7 20 3Z"/><path d="m7.5 12.7 3 3 5.4-6"/>',
    occurred:'<path fill="currentColor" fill-opacity=".16" d="M12 3C9 8 5 10 5 14a7 7 0 0 0 14 0c0-4-4-6-7-11Z"/><path d="M9 14q0 2 2 3"/>',
    paused:'<path d="M9 7v10m6-10v10"/>',
    inactive:'<path d="M7 12h10"/>',
    future:'<circle cx="12" cy="12" r="6" stroke-dasharray="2 4"/>',
    missing:'<circle cx="12" cy="12" r="8.4" stroke-dasharray="2.4 3.5"/><path d="M9 12h6m-3-3v6"/>'
  };
  return `<svg class="habit-glyph" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none">${symbols[state] || symbols.missing}</svg>`;
}

export function createChooser({ ui, h, icon, plusDays, scenes, render, dialog }) {
  const layer = document.getElementById("chooser");
  const { effects, haptic, overlay } = window.rixuExperience;
  const names = { "agenda-category":"任务分类", "note-topic":"主题", "note-tag":"标签" };
  const opener = new WeakMap();
  let owner, anchor, current, focused, month, selectingYear, resolve, drag, closing;
  let latestTime = "";
  const label = field => field.getAttribute("aria-label") || names[field.id] ||
    field.closest("label")?.querySelector(":scope > span:not(.icon)")?.textContent || "选择";
  const text = field => {
    if(field.tagName==="SELECT")return field.selectedOptions[0]?.textContent || "请选择";
    if(field.type==="date" && field.value && ui.state?.day && field.closest(".cash-editor")) {
      const day=field.value;
      const date=`${+day.slice(5,7)}月${+day.slice(-2)}日`;
      if(day===ui.state.day)return "今天 · "+date;
      return day.slice(0,4)===ui.state.day.slice(0,4)?date:day;
    }
    return field.value || "请选择";
  };
  function sync(field) {
    const trigger = opener.get(field);
    if (!trigger) return;
    trigger.setAttribute("aria-label", `${names[field.id] || label(field)}，${text(field)}`);
    if (!field.closest(".native-date,.filter-icon")) trigger.querySelector("span").textContent = text(field);
    trigger.disabled = field.disabled;
  }
  function enhance(scope) {
    for (const field of scope.querySelectorAll('select,input[type=date],input[type=time]')) {
      if (opener.has(field)) { sync(field); continue; }
      const native = field.closest(".native-date,.filter-icon");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "picker-button" + (native ? " picker-overlay" : "");
      btn.setAttribute("aria-haspopup","dialog");
      btn.setAttribute("aria-expanded","false");
      if (!native) btn.innerHTML = "<span></span>" + (field.closest(".inline-menu,.category-menu") ? "" : icon(field.tagName === "SELECT" ? "down" : field.type === "date" ? "today" : "clock"));
      field.hidden = true;
      field.setAttribute("tabindex","-1");
      field.after(btn);
      opener.set(field, btn);
      sync(field);
    }
  }
  function close(instant = false) {
    if (!layer.open) return false;
    if (closing) { closing.cancel(); closing = null; }
    const end = () => {
      layer.close();
      anchor?.setAttribute("aria-expanded","false");
      layer.replaceChildren();
      overlay(dialog.open);
      closing = null;
      anchor = owner = resolve = drag = null;
    };
    if (instant || effects.reduced()) end();
    else {
      closing = layer.animate({opacity:[1,0], transform:["none",layer.dataset.kind === "menu" ? "scale(.97)" : "translateY(20px)"]},
        {duration:130, easing:"ease-in"});
      closing.onfinish = end;
    }
    return true;
  }
  function choose(value) {
    const field = owner, callback = resolve;
    close(true);
    if (callback) { haptic(); callback(value); return; }
    if (!field?.isConnected) return;
    const select = field.tagName === "SELECT";
    if (select && field.value === value) return;
    field.value = value;
    sync(field);
    if (select || !field.closest(".native-date")) haptic();
    field.dispatchEvent(new Event("input", {bubbles:true}));
    field.dispatchEvent(new Event("change", {bubbles:true}));
  }
  function modal(kind, name, body, trigger) {
    layer.dataset.kind = kind;
    layer.setAttribute("aria-label", name);
    layer.removeAttribute("style");
    layer.innerHTML = body;
    anchor = trigger;
    anchor?.setAttribute("aria-expanded","true");
    const r = anchor?.getBoundingClientRect();
    layer.showModal();
    overlay(true);
    if (kind === "menu" && r) {
      const down = innerHeight-r.bottom > Math.min(layer.scrollHeight+18,330) || r.top < innerHeight-r.bottom;
      const width = layer.offsetWidth;
      const x = Math.max(12,Math.min(innerWidth-width-12,r.right-width));
      const height = Math.max(110, (down ? innerHeight-r.bottom : r.top)-22);
      layer.style.maxHeight = Math.min(460,height)+"px";
      layer.style.left = x+"px";
      layer.style.top = (down ? r.bottom+7 : r.top-layer.offsetHeight-7)+"px";
      layer.style.transformOrigin = `${Math.min(width-16,Math.max(16,r.left+r.width/2-x))}px ${down ? "0" : "100%"}`;
    }
    effects.animate(layer, {opacity:[.45,1],transform:[kind === "menu" ? "scale(.9)" : "translateY(26px) scale(.99)","none"]},245,0,"cubic-bezier(.17,.78,.26,1.08)");
  }
  const head = name => `<div class="pick-head"><strong>${h(name)}</strong><button type="button" data-dismiss aria-label="关闭">${icon("close")}</button></div>`;
  function options(field, trigger) {
    const title = names[field.id] || label(field);
    const items = [...field.options];
    const short = items.length <= 6 && innerHeight >= 475 && Math.max(...items.map(i=>i.text.length)) < 15;
    const list = items.map((option,i) => {
      const cat = ui.state.categories.find(c => c.id === option.value);
      const count = field.id === "agenda-category" && location.hash === "#tasks"
        ? ui.state.tasks.filter(t => !option.value || t.categoryId === option.value || ui.state.categories.find(c=>c.id===t.categoryId)?.parent === option.value).length : null;
      return `<button type="button" role="option" aria-selected="${option.selected}" data-index="${i}" ${option.disabled?"disabled":""}>
        ${field.id === "agenda-category" || field.name === "categoryId" ? cat ?
          `<i class="swatch tone-${h(cat.tone)}"></i>` : icon("layers") : ""}
        <span>${h(option.text)}</span>${count != null ? `<small>${count}</small>` : ""}${icon("check")}</button>`;
    }).join("");
    modal(short?"menu":"list", title, `${short?"":head(title)}
      ${items.length > 8 ? '<input type="search" class="pick-query" placeholder="搜索选项" aria-label="搜索选项" autocomplete="off">' : ""}
      <div class="pick-items" role="listbox" aria-label="${h(title)}">${list}<p class="empty" hidden>无匹配选项</p></div>`, trigger);
    const selected = layer.querySelector('[aria-selected=true]');
    selected?.focus({preventScroll:true});
    selected?.scrollIntoView({block:"nearest"});
  }
  function calendar(delta = 0) {
    const mon = ui.state.settings.mondayFirst !== false;
    const year = +month.slice(0,4);
    const tasks = new Map();
    if (!owner && anchor?.hasAttribute("data-calendar")) for (const t of ui.state.tasks) {
      const sums = tasks.get(t.date) || [0,0];
      sums[+t.done]++; tasks.set(t.date,sums);
    }
    const grid = selectingYear ? `<div class="pick-months">${Array.from({length:12}, (_,i)=>`<button data-month="${i+1}" aria-pressed="${month.endsWith("-"+pad(i+1))}">${i+1}月</button>`).join("")}</div>` :
      `<div class="pick-grid">
      ${[...(mon?"一二三四五六日":"日一二三四五六")].map(x=>`<small>${x}</small>`).join("")}
      ${monthDates(month,mon).map(date=>{
        const count = tasks.get(date);
        return `<button data-date="${date}" class="${date.startsWith(month)?"":"outside"}" aria-label="${date}${count?`，${count[0]} 项待做，${count[1]} 项已完成`:""}" aria-pressed="${date === focused}" ${date === ui.state.day ? 'aria-current="date"' : ""}>
          ${+date.slice(-2)}${count ? `<i class="${count[0]?"":"all-done"}"></i>` : ""}</button>`;
      }).join("")}</div>`;
    layer.querySelector(".calendar-body").innerHTML =
      `<div class="month-head"><button data-move="-1" aria-label="上一${selectingYear?"年":"月"}">${icon("arrow")}</button>
        <button data-year>${year} 年 ${selectingYear?"":+month.slice(5)+" 月"}${icon("down")}</button>
        <button data-move="1" aria-label="下一${selectingYear?"年":"月"}">${icon("arrow")}</button></div>${grid}`;
    if (delta) effects.animate(layer.querySelector(".pick-grid,.pick-months"),{opacity:[.3,1],transform:[`translateX(${Math.sign(delta)*23}px)`,"none"]},255);
  }
  function move(delta) {
    month = monthMove(month,delta*(selectingYear?12:1)); calendar(delta);
    layer.querySelector(`[data-move="${delta}"]`)?.focus({preventScroll:true});
    haptic();
  }
  function datePicker(trigger, date, callback) {
    resolve = callback;
    current = focused = date || ui.state.day;
    month = current.slice(0,7);
    selectingYear = false;
    const title = owner ? label(owner) : trigger.hasAttribute("data-calendar") ? "日历" : "选择账期";
    modal("calendar",title,`${head(title)}<div class="calendar-body"></div>
      <div class="calendar-foot">
        <button data-now>今天</button>
        ${owner && !owner.required ? '<button data-empty>清除</button>' : trigger.hasAttribute("data-calendar") ? '<span><i></i>待做　<i class="all-done"></i>已完成</span>' : ""}
      </div>`, trigger);
    calendar();
  }
  function timePicker(trigger, value, callback) {
    resolve = callback;
    const now = new Date();
    const parts = (value || pad(now.getHours())+":"+pad(now.getMinutes())).split(":").map(Number);
    const wheel = (limit,index) => `<div class="time-wheel" aria-label="${index ? "分钟" : "小时"}" role="listbox" tabindex="0">${Array.from({length:limit},(_,i)=>`<button type="button" tabindex="-1" data-tick="${i}" role="option" aria-selected="${i===parts[index]}">${pad(i)}</button>`).join("")}</div>`;
    modal("time", "选择时间",`${head(owner?label(owner):"选择时间")}
      <div class="time-wheels">${wheel(24,0)}<b>:</b>${wheel(60,1)}</div>
      <div class="time-shifts">${[0,15,30,60].map(n=>`<button data-shift="${n}">${n?"+"+n+" 分":"现在"}</button>`).join("")}</div>
      <div class="pick-confirm">${owner && !owner.required && value ? '<button class="button button-soft" data-empty>清除</button>' : ""}<button class="button button-primary" data-accept>确定</button></div>`,trigger);
    const wheels = [...layer.querySelectorAll(".time-wheel")];
    latestTime = parts.map(pad).join(":");
    wheels.forEach((w,i)=>{
      const height = w.firstElementChild.offsetHeight;
      function scrollTo(n,animate) {
        w.scrollTo({top:n*height,behavior:animate && !effects.reduced()?"smooth":"instant"});
      }
      scrollTo(parts[i],false);
      w.addEventListener("scroll",()=>{
        const next = Math.max(0,Math.min(w.children.length-1,Math.round(w.scrollTop / height)));
        if (next===parts[i]) return;
        w.children[parts[i]].setAttribute("aria-selected","false");
        w.children[next].setAttribute("aria-selected","true");
        parts[i] = next; latestTime = parts.map(pad).join(":");
        haptic();
      });
      w.onclick = e=>{if(e.target.hasAttribute("data-tick")) scrollTo(+e.target.dataset.tick,true);};
      w.onkeydown=e=>{
        if (["ArrowUp","ArrowDown"].includes(e.key)) {
          e.preventDefault(); scrollTo(parts[i]+(e.key==="ArrowDown"?1:-1),false);
        }
      };
    });
    layer.querySelector(".time-shifts").onclick = e => {
      if (!e.target.hasAttribute("data-shift")) return;
      const mins = +e.target.dataset.shift;
      const t = mins ? (parts[0]*60+parts[1]+mins)%1440 : now.getHours()*60+now.getMinutes();
      wheels.forEach((w,i)=>{ w.scrollTop = (i?t%60:Math.floor(t/60))*w.firstElementChild.offsetHeight; });
    };
  }
  function click(target) {
    const trigger = target.closest("[data-calendar],.picker-button");
    if (!trigger) return false;
    if (trigger.hasAttribute("data-calendar")) {
      datePicker(trigger,scenes.day(),date=>scenes.chooseDay(date,render));
    } else {
      owner = trigger.previousElementSibling;
      if (owner.tagName === "SELECT") options(owner,trigger);
      else if (owner.type === "date") datePicker(trigger,owner.value);
      else timePicker(trigger,owner.value);
    }
    return true;
  }
  layer.addEventListener("input", e=>{
    if (!e.target.matches(".pick-query")) return;
    const q=e.target.value.trim().toLowerCase();
    layer.querySelector(".pick-items").scrollTop=0;
    for (const item of layer.querySelectorAll("[data-index]")) {
      const host = owner?.name==="service" ? owner.options[item.dataset.index].value : "";
      item.hidden=!(item.textContent+" "+host).toLowerCase().includes(q);
    }
    layer.querySelector(".empty").hidden=Boolean(layer.querySelector("[data-index]:not([hidden])"));
  });
  layer.addEventListener("keydown",e=>{
    if (!["ArrowUp","ArrowDown","Home","End"].includes(e.key)) return;
    const items=[...layer.querySelectorAll("[data-index]:not([hidden],:disabled)")];
    if (!items.length || e.target.matches("input")) return;
    e.preventDefault();
    const index = items.indexOf(document.activeElement) + (e.key==="ArrowUp"?-1:1);
    items[e.key==="Home"?0:e.key==="End"?items.length-1:(items.length+index)%items.length].focus();
  });
  layer.addEventListener("click",e=>{
    if (closing) return;
    if (e.target===layer) {
      const r=layer.getBoundingClientRect();
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) close();
      return;
    }
    const b=e.target.closest("button");
    if (!b) return;
    const d=b.dataset;
    if ("dismiss" in d) close();
    else if ("index" in d) choose(owner.options[+d.index].value);
    else if ("date" in d) choose(d.date);
    else if ("now" in d) choose(ui.state.day);
    else if ("empty" in d) choose("");
    else if ("accept" in d) choose(latestTime);
    else if ("move" in d) move(+d.move);
    else if ("year" in d) {selectingYear=!selectingYear; calendar(1);}
    else if ("month" in d) {month=month.slice(0,5)+pad(d.month);selectingYear=false;calendar(1);}
  });
  layer.addEventListener("touchstart", e=>{
    const t=e.touches[0];
    drag=e.target.closest(".calendar-body,.pick-head") ? {x:t.clientX,y:t.clientY,head:!!e.target.closest(".pick-head")}:null;
  },{passive:true});
  layer.addEventListener("touchend", e=>{
    if (!drag) return;
    const dx=e.changedTouches[0].clientX-drag.x, dy=e.changedTouches[0].clientY-drag.y;
    if (drag.head && dy>60) close();
    else if (!drag.head && Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.5) move(dx>0?-1:1);
    drag=null;
  });
  layer.addEventListener("cancel",e=>{e.preventDefault();close();});
  document.addEventListener("change",e=>sync(e.target),true);
  document.addEventListener("invalid",e=>{
    const f=e.target, form=f.form;
    if (!form) return;
    e.preventDefault();
    if (form.querySelector(":invalid")!==f) return;
    const area=form.querySelector(".form-error");
    const prompt = f.validity.valueMissing ? `请${opener.has(f)?"选择":"填写"}${label(f)}` :
      f.type==="number" ? `请输入 ${f.min} 至 ${f.max} 之间的整数` : "请检查填写内容";
    if (area) { area.hidden=false; area.textContent=prompt; }
    else if (form.closest("dialog")) f.setAttribute("aria-invalid","true");
    f.closest("details")?.setAttribute("open","");
    (opener.get(f)||f).focus();
    effects.animate(opener.get(f)||f,{transform:["translateX(-4px)","translateX(3px)","none"]},230);
  },true);
  return {enhance, click, close, datePicker, timePicker, sync};
}
