import { taskFocusMinutes, remainingMs, focusClock } from "../src/focus.mjs";

const designs = {
  coast: ["晴海", "海风与一周日程"],
  pulse: ["脉冲", "专注计时与队列"],
  paper: ["纸间", "手写清单与便笺"],
  classic: ["原版", "随时段变化的工作区"],
};
const storageKey = "rixu-scene";
const week = "一二三四五六日";
const dayIndex = day => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
const dayName = day => "星期" + week[dayIndex(day)];
const pad = n => String(n).padStart(2, "0");
const inOrder = (a, b) => a.date.localeCompare(b.date) || (a.time || "99").localeCompare(b.time || "99");

export function selectedScene(value) {
  return Object.hasOwn(designs, value) ? value : "coast";
}

export function createScenes({ ui, h, icon, button, plusDays, md, categoryFor, categoryFilters, filterByCategory,
  supportsNotes, smallGoal, smallHabit, nextTask, pageHref, quickComposer, effects, workspaceNav, systemNav }) {
  const root = document.documentElement;
  let saved;
  try { saved = localStorage.getItem(storageKey); } catch { /* Session only */ }
  let name = selectedScene(window.rixuDemo || new URLSearchParams(location.search).get("scene") || saved);
  root.dataset.scene = name;
  let selectedDay = "", dialChoice;
  const day = () => selectedDay || ui.state.day;
  const classic = () => name === "classic";
  const idAttr = obj => `data-id="${h(obj.id)}"`;
  const isNow = () => day() === ui.state.day;
  const activeTask = () => ui.state.tasks.find(item => item.id === ui.state.focus?.taskId);
  const today = () => ui.state.tasks.filter(item => item.date === day()).sort(inOrder);
  const remaining = tasks => tasks.reduce((sum, item) => sum + (item.done ? 0 : item.slotMinutes), 0);
  const duration = n => n < 60 ? `${n} 分钟` : `${Math.floor(n / 60)} 小时${n % 60 ? " " + n % 60 + " 分" : ""}`;
  const iconBtn = (label, command, symbol, attrs = "", cls = "") =>
    `<button class="bare ${cls}" type="button" title="${label}" aria-label="${label}" data-action="${command}" ${attrs}>${icon(symbol)}</button>`;
  const arrows = (delta, label) => iconBtn(`${delta > 0 ? "下" : "上"}${label}`, "shift-day", "arrow", `data-delta="${delta}"`, delta > 0 ? "forward" : "backward");
  const backToday = () => isNow() ? "" : button("回今天", "choose-day", "", "button back-today", `data-date="${ui.state.day}"`);
  function change(id) {
    dialChoice = null;
    name = selectedScene(id);
    root.dataset.scene = name;
    selectedDay = ui.category = "";
    if (window.rixuDemo) return;
    try { localStorage.setItem(storageKey, name); } catch { /* Session only */ }
    if (new URLSearchParams(location.search).has("scene")) {
      const url = new URL(location.href);
      url.searchParams.delete("scene");
      try { history.replaceState(null, "", url); } catch { /* file: URLs may block changes. */ }
    }
  }
  function chooseDay(date, rerender) {
    const before = day();
    selectedDay = date && date !== ui.state.day ? date : "";
    if (day() === before) return;
    const offset = document.querySelector(".week-halo")?.getBoundingClientRect().left;
    const focus = document.activeElement?.dataset;
    rerender();
    effects.turn(day() > before ? 1 : -1, offset, name === "paper");
    if (focus?.action === "shift-day") {
      document.querySelector(`[data-delta="${focus.delta}"]`)?.focus({ preventScroll: true });
    } else if (focus?.action === "choose-day") {
      document.querySelector(".week-strip [aria-pressed=true]")?.focus({ preventScroll: true });
    }
  }

  function switcher() {
    return `<button class="scene-switch glass" type="button" data-action="scene-menu" aria-label="切换界面，当前为${designs[name][0]}" aria-haspopup="dialog">
      ${icon("layers")}${designs[name][0]}${icon("down")}</button>`;
  }
  function picker() {
    return `<div class="scene-picker">${Object.entries(designs).map(([key, [title, text]]) =>
      `<button type="button" data-design="${key}" data-action="scene-change" data-id="${key}" aria-pressed="${key === name}">
        <span class="mini-scene" aria-hidden="true">${key === "pulse" ? "<b>25:00</b>" : key === "paper" ? '<i class="cat-art"></i>' : ""}</span>
        <strong>${title}${key === name ? icon("check") : ""}</strong><small>${text}</small></button>`).join("")}</div>`;
  }
  const navItems = () => workspaceNav.filter(([id]) => id !== "notes" || supportsNotes());
  function link(page, [id, label, symbol]) {
    return `<a href="${pageHref(id)}" ${page === id ? 'aria-current="page"' : ""}>${icon(symbol)}<span>${label}</span></a>`;
  }
  function more(page) {
    return `<nav class="more-nav">${[...navItems(), ...systemNav].map(item => link(page, item)).join("")}</nav>
      <div class="more-footer">${switcher()}</div>`;
  }
  function nav(page) {
    const items = navItems();
    const shortcuts = ["today", "tasks", "", "assistant", "more"];
    const [addLabel, addAction] = ({
      notes:["记一句", "note-new"], goals:["新建计划", "goal-new"],
      habits:["添加目标", "habit-new"], ledger:["添加流水", "ledger-new"],
    })[page] || ["新建任务", "new-task"];
    return `<header class="scene-bar">
      <a class="scene-logo" href="${pageHref("today")}" aria-label="日序今日页">${icon(name)}日序</a>
      <nav class="scene-links glass" aria-label="工作区">${items.map(item => link(page, item)).join("")}</nav>
      <div class="scene-options">${switcher()}<a href="${pageHref("settings")}" aria-label="设置" class="glass bare settings-link">${icon("settings")}</a>
        ${supportsNotes() ? iconBtn("随心记", "note-new", "chatNew", "", "glass capture-link") : ""}</div>
    </header>
    <nav class="mobile-nav dock glass" aria-label="底部导航">${shortcuts.map(id => {
      if (!id) return iconBtn(addLabel, addAction, "add", "", "dock-add");
      if (id === "more") return `<button type="button" data-action="more" ${shortcuts.includes(page) ? "" : 'aria-current="page"'}>${icon("grid")}<span>更多</span></button>`;
      return link(page, items.find(item => item[0] === id));
    }).join("")}</nav>`;
  }

  function counter(tasks) {
    const done = tasks.filter(item => item.done).length;
    const pc = tasks.length ? Math.round(100 * done / tasks.length) : 0;
    return `<span class="counter" data-count="${pc}%" aria-label="已完成 ${done} 项，共 ${tasks.length} 项"><b>${done}</b><i>/</i>${tasks.length}</span>`;
  }
  function check(task) {
    return `<button class="entry-check" type="button" data-action="task-toggle" ${idAttr(task)}
      aria-label="${task.done ? "撤销完成" : "标记完成"} ${h(task.title)}" aria-pressed="${task.done}">
      <span>${task.done ? icon("check") : ""}</span></button>`;
  }
  function entry(task, current) {
    const category = categoryFor(task.categoryId);
    const selected = task.id === current?.id;
    const attr = idAttr(task);
    const isPulse = name === "pulse", paper = name === "paper";
    const selectable = isPulse && !ui.state.focus && !task.done && !task.fixed;
    const detail = task.fixed ? "固定时段" : `${taskFocusMinutes(task)} 分钟`;
    const clock = isPulse && task.date !== day() ? md(task.date) : task.time || "待安排";
    const badge = category ? `<span class="entry-tag tone-${h(category.tone)}">${h(category.name)}</span>` : "";
    const play = !isPulse && !task.done && !task.fixed && !ui.state.focus && task.date <= ui.state.day;
    return `<div class="entry-row ${task.done ? "entry-done" : ""} ${selected ? "entry-now" : ""}" data-entry="${h(task.id)}">
      ${!paper && !isPulse ? `<span class="entry-time">${clock}</span>` : ""}
      ${check(task)}
      <button type="button" class="entry-title" data-action="${selectable ? "pick-task" : "edit-task"}" ${attr}>
        <strong>${h(task.title)}</strong>
        ${paper ? "" : `<span class="entry-info">${isPulse ? clock + "<i></i>" : ""}${detail}${category ? "<i></i>" + badge : ""}</span>`}
      </button>
      ${paper ? `<span class="paper-time">${task.fixed ? icon("lock") : ""}${task.time || "随时"}</span>` : ""}
      ${isPulse ? (selected ? '<span class="levels" aria-label="当前专注任务"><i></i><i></i><i></i><i></i></span>' : "") +
        iconBtn(`编辑 ${h(task.title)}`, "edit-task", "pencil", attr, "entry-edit") :
        play ? iconBtn(`专注 ${taskFocusMinutes(task)} 分钟 · ${h(task.title)}`, "focus-start", "play", attr, "entry-play") :
          selected && ui.state.focus ? icon("pulse") : task.fixed && !paper ? icon("lock") : ""}
    </div>`;
  }
  function rows(tasks, current) {
    const list = filterByCategory(tasks);
    if (!list.length) return `<div class="empty scene-empty">
      ${tasks.length ? `<p>这个分类下没有待办</p>${button("显示全部", "filter-category", "", "button button-soft", 'data-id=""')}`
        : `${icon("today")}<p>${isNow() ? "今天" : md(day())}还没有安排</p>${button("新建任务", "new-task", "add", "button button-soft")}`}
    </div>`;
    return list.map(item => entry(item, current)).join("");
  }
  function running(task) {
    const paused = ui.state.focus.paused;
    return `<div class="timer-actions">
      ${button(paused ? "继续" : "暂停", paused ? "focus-resume" : "focus-pause", paused ? "play" : "pause", "button button-primary", "data-focus-control")}
      ${button("完成", "task-complete", "check", "button button-soft", idAttr(task))}
      ${button("结束", "focus-stop", "stop", "button button-plain", 'aria-label="结束专注，保留待办"')}
    </div>`;
  }
  function focusCard(task) {
    if (!task) return `<section class="mini-focus glass"><h2>${tasksEmptyLabel()}</h2>
      ${button("新建任务", "new-task", "add", "button button-primary")}</section>`;
    const focus=ui.state.focus;
    const step=task.step?.trim() && task.step.trim()!==task.title.trim() ? `<p>${h(task.step)}</p>` : "";
    if (focus) {
      const total=focus.durationMs || taskFocusMinutes(task)*60000;
      const left=remainingMs(focus);
      return `<section class="mini-focus glass focus-active" data-next="${h(task.id)}" data-phase="${focus.paused?"paused":"running"}">
        <div class="focus-label">${icon("focus")}<span data-status>${focus.paused?"已暂停":"正在专注"}</span>
          <span class="focus-total">共 ${Math.round(total/60000)} 分钟</span></div>
        <div class="focus-main"><h2>${h(task.title)}</h2>
          <strong class="focus-clock" role="timer" aria-label="剩余专注时间" data-timer>${focusClock(left)}</strong></div>
        ${task.date !== ui.state.day ? `<p>计划于 ${md(task.date)}</p>` : ""}
        ${step}
        <div class="focus-track" aria-hidden="true"><span data-focus-progress style="transform:scaleX(${Math.max(0,1-left/total)})"></span></div>
        ${running(task)}
      </section>`;
    }
    return `<section class="mini-focus glass" data-next="${h(task.id)}">
      <div class="focus-label">${icon("focus")}<span>下一步</span>
        ${button("换一件", "next-task", "shuffle", "button button-plain", idAttr(task))}</div>
      <h2>${h(task.title)}</h2>
      ${task.date !== ui.state.day ? `<p>计划于 ${md(task.date)}</p>` : ""}
      ${step}
      ${button(`开始 ${taskFocusMinutes(task)} 分钟`, "focus-start", "play", "button button-primary", idAttr(task))}
    </section>`;
  }

  function tools() {
    return `<div class="list-tools"><label title="按分类筛选" class="bare filter-icon ${ui.category ? "filtered" : ""}">${icon("filter")}${categoryFilters(true)}</label>
      ${isNow() ? button("重新安排", "plan-open", "rearrange", "button button-plain") : name === "paper" ? "" : backToday()}
      ${button("新建任务", "new-task", "add", "button button-primary desktop-add")}</div>`;
  }
  function dateStrip() {
    const sunday = ui.state.settings.mondayFirst === false;
    const start = plusDays(day(), -(dayIndex(day()) + Number(sunday)) % 7);
    const marked = new Set(ui.state.tasks.filter(task => !task.done).map(task => task.date));
    return `<div class="coast-week glass">${arrows(-7, "一周")}<div class="week-strip" aria-label="本周日期">
      ${[...(sunday ? "日一二三四五六" : week)].map((weekday, index) => {
        const date = plusDays(start, index);
        const selected = date === day();
        return `<button type="button" data-action="choose-day" data-date="${date}" aria-pressed="${selected}" aria-label="${md(date)} 星期${weekday}"
          ${date === ui.state.day ? 'aria-current="date"' : ""}>
          ${selected ? '<i class="week-halo"></i>' : ""}<span>${weekday}</span><b>${+date.slice(-2)}</b>
          <i class="day-mark ${marked.has(date) ? "has-plans" : ""}"></i></button>`;
      }).join("")}
    </div>${arrows(7, "一周")}</div>`;
  }
  function sidebar(task) {
    return `<aside class="scene-aside">${isNow() || ui.state.focus ? focusCard(task) : ""}
      ${smallGoal(ui.state.goals[0])}${smallHabit(ui.state.habits[0])}</aside>`;
  }
  function coast(tasks, task) {
    const waterline = tasks.length ? 38 - 36 * tasks.filter(item => item.done).length / tasks.length : 38;
    const tide = `<svg class="tide" viewBox="0 0 40 40" aria-hidden="true">
      <defs><clipPath id="tide-glass"><circle cx="20" cy="20" r="17"/></clipPath></defs>
      <circle cx="20" cy="20" r="18.5" fill="#fff9" stroke="#11569d" stroke-width="2"/>
      <g clip-path="url(#tide-glass)"><g class="tide-fill" style="transform:translateY(${waterline}px)">
        <path data-ambient d="M-40 0q10-5 20 0t20 0t20 0t20 0t20 0t20 0v40H-40Z" fill="#31bbf5"/>
        <path data-ambient d="M-40 2q10 6 20 0t20 0t20 0t20 0t20 0t20 0v40H-40Z" fill="#086ccc"/>
      </g></g>
      ${waterline === 2 ? '<path d="m11 20 6 6 12-13" class="tide-check" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' : ""}
    </svg>`;
    return `<div class="sky" aria-hidden="true">${[1, 2, 3].map(i =>
      `<svg class="gull bird-${i}" data-ambient viewBox="0 0 40 18"><path d="M0 4Q12 1 20 11Q28 1 40 3Q29 5 20 16Q12 6 0 4Z"/></svg>`).join("")}</div>
      <header class="sky-title">
        <h1><button class="date-open" data-calendar type="button" aria-label="打开日历，${md(day())}"><time datetime="${day()}">${md(day())}</time>${icon("down")}</button><span>${dayName(day())}</span></h1>
        <div>${tasks.length ? `${tide}已完成 ${counter(tasks)} ${remaining(tasks) ? "· 还需 " + duration(remaining(tasks)) : "· 全部完成"}` : icon("sun") + "这一天还空着"}</div>
      </header>
      <div class="coast-board">
        <section class="sea-main">${dateStrip()}
          <div class="coast-list">
            <div class="scene-title"><h2>${isNow() ? "今日清单" : "当日清单"}</h2>${tools()}</div>
            <div data-swipe>${rows(tasks, task)}</div>
            <div class="list-bottom">${supportsNotes() ? button("随心记", "note-new", "chatNew", "button button-plain") : ""}
              <a href="#tasks">全部清单${icon("arrow")}</a></div>
          </div>
          ${quickComposer()}
        </section>
        ${sidebar(task)}
      </div>`;
  }

  function dial(task) {
    const focus = ui.state.focus;
    const label = focus ? (focus.paused ? "已暂停" : "专注中") : "准备专注";
    const scheduled=task ? taskFocusMinutes(task) : 25;
    const max=Math.max(60,Math.ceil(scheduled/60)*60);
    if(focus || dialChoice?.id!==task?.id || dialChoice?.version!==task?.version)dialChoice=null;
    const initial=focus ? Math.round((focus.durationMs || scheduled*60000)/60000) : dialChoice?.minutes ?? scheduled;
    const presets=[5,15,25,45];
    if(!presets.includes(scheduled)) {
      presets[3]=scheduled;
      presets.sort((a,b)=>a-b);
    }
    // A 270-degree sweep, scaled to 100 units so the arc can track real elapsed time.
    const ticks = Array.from({ length: 91 }, (_, i) =>
      `<path d="M180 13v${i % 5 ? 8 : 16}" transform="rotate(${-135 + i * 3} 180 180)"/>`).join("");
    return `<section class="instrument" data-state="${focus ? focus.paused ? "paused" : "running" : "idle"}">
      <div class="dial" ${focus ? "" : `role="slider" aria-label="专注时长" aria-valuemin="1" aria-valuemax="${max}" aria-valuenow="${initial}" aria-valuetext="${initial} 分钟" tabindex="0"`}>
        <svg viewBox="0 0 360 360" aria-hidden="true" class="dial-face">
          <defs>
            <linearGradient id="lume"><stop stop-color="#8fcb47"/><stop offset=".48" stop-color="#ddff62"/><stop offset="1" stop-color="#c3ff38"/></linearGradient>
          </defs>
          <g class="ticks">${ticks}</g>
          <path class="ring-track" d="M82.42 277.58a138 138 0 1 1 195.16 0" pathLength="100"/>
          <path class="ring-light" d="M82.42 277.58a138 138 0 1 1 195.16 0" data-arc pathLength="100"
            style="stroke-dashoffset:${focus ? 0 : 100 - initial * 100 / max}"/>
          <circle cx="180" cy="180" r="123" class="dial-hairline"/>
          ${focus ? "" : `<circle class="dial-knob" cx="180" cy="42" r="9" style="transform:rotate(${initial * 270 / max - 135}deg)"/>
            <path class="dial-hit" d="M82.42 277.58a138 138 0 1 1 195.16 0"/>`}
        </svg>
        <div class="dial-value">
          <span class="dial-label"><i></i><span data-status>${label}</span></span>
          <strong class="digits" data-timer ${initial>=100?"data-long":""} ${focus?'role="timer" aria-label="剩余专注时间"':""}>${focusClock(focus ? remainingMs(focus) : initial*60000)}</strong>
          <span class="dial-units">${focus ? `共 ${initial} 分钟` : "拖动圆环调时"}</span>
        </div>
        <div class="dial-mark" aria-hidden="true">${icon("pulse")}</div>
      </div>
      <div class="presets" aria-label="专注分钟数">${presets.map(n =>
        `<button type="button" aria-label="${n} 分钟" aria-pressed="${initial === n}" data-action="choose-minutes" data-minutes="${n}" ${focus ? "disabled" : ""}>${pad(n)}<small> min</small></button>`).join("")}</div>
      <div class="target" data-next="${h(task?.id)}">
        <h1>${task ? h(task.title) : tasksEmptyLabel()}</h1>
        ${task?.step && task.step.trim()!==task.title.trim() ? `<p>${h(task.step)}</p>` : ""}
      </div>
      ${focus ? running(task) : task ? `<div class="launch">
        ${iconBtn("换一件", "next-task", "shuffle", idAttr(task))}
        ${button("开始专注", "focus-start", "play", "button button-primary", `${idAttr(task)} data-minutes="${initial}"`)}
        ${iconBtn("标记完成", "task-complete", "check", idAttr(task))}</div>` :
        button("新建任务", "new-task", "add", "button button-primary")}
    </section>`;
  }
  function tasksEmptyLabel() {
    return today().some(item => !item.done) ? "只剩固定安排" : today().length ? "今日任务已完成" : "选一件想做的事";
  }
  function pulse(tasks, task) {
    const queue = [...tasks];
    if (task && !queue.some(t => t.id === task.id)) queue.push(task);
    queue.sort((a, b) => Number(a.done) - Number(b.done) || inOrder(a, b));
    return `<div class="pulse-board">
      ${dial(task)}
      <section class="queue">
        <div class="queue-date"><button class="date-open" type="button" data-calendar aria-label="打开日历"><time>${day().replaceAll("-", " / ")}　${dayName(day())}</time>${icon("down")}</button>${icon("pulse")}</div>
        <div class="scene-title"><h2>专注队列</h2>${counter(queue)}</div>
        <div class="queue-bar" aria-hidden="true">${queue.map(item => `<i class="${item.done ? "filled" : ""}"></i>`).join("")}</div>
        <div class="queue-tools"><span>待做 ${queue.filter(t => !t.done).length} 项 · ${duration(remaining(queue))}</span>${tools()}</div>
        <div class="queue-list">${rows(queue, task)}</div>
        <div class="list-bottom">${supportsNotes() ? button("随心记", "note-new", "chatNew", "button button-plain") : ""}
          <a href="#tasks">全部清单${icon("arrow")}</a>
        </div>
      </section></div>`;
  }

  function paper(tasks, task) {
    const [year, month, date] = day().split("-");
    const notes = supportsNotes() ? ui.state.notes.filter(n => n.day === ui.state.day).slice(0, 2) : [];
    return `<div class="notebook">
      <section class="paper-page" data-swipe>
        <header class="paper-head">
          <div>
            <div class="paper-date">
              <h1><button class="date-open" type="button" data-calendar aria-label="打开日历"><time datetime="${day()}">${month}<i>/</i>${date}</time>${icon("down")}</button></h1>
              <div><span>${year}</span><b>${dayName(day())}
                <svg aria-hidden="true" viewBox="0 0 92 40"><path d="M82 8Q72 0 42 4T5 24Q7 39 52 34T87 14Q82 5 57 7"/></svg></b></div>
            </div>
            <div class="turn-day">${arrows(-1, "一天")}${isNow() ? "<span>今天</span>" : backToday()}${arrows(1, "一天")}</div>
          </div>
          <div class="sleepy"><i class="cat-art" aria-hidden="true"></i><i data-ambient>z</i><i data-ambient>z</i>
            ${tasks.length && tasks.every(t => t.done) ? '<strong class="paper-seal">完 成</strong>' : ""}</div>
        </header>
        <div class="scene-title"><h2>${isNow() ? "今日手帐" : "每日手帐"}</h2>${counter(tasks)}${tools()}</div>
        <div class="paper-lines">${rows(tasks, task)}</div>
        <form data-form="jot" class="jot">
          ${icon("add")}<input id="jot" name="title" aria-label="快速添加待办" value="${h(ui.jot)}" placeholder="写下一件要做的事…" required maxlength="90">
          <button class="bare" type="submit" aria-label="添加到清单">${icon("return")}</button>
        </form>
      </section>
      <div class="paper-side">
        ${supportsNotes() ? `<section class="paper-pad"><div class="tape"></div>
          <div class="scene-title"><h2>随心记</h2><a href="#notes">全部记录 ${icon("arrow")}</a></div>
          ${notes.map(n => `<button class="slip" type="button" data-action="note-open" ${idAttr(n)}>${h(n.title || n.text)}</button>`).join("")}
          <button class="write-slip" type="button" data-action="note-new">${icon("pencil")}记下此刻的想法…</button>
        </section>` : ""}
        ${sidebar(task)}
      </div>
    </div>`;
  }
  function content() {
    const task = activeTask() || (isNow() ? nextTask() : null);
    return ({ coast, pulse, paper })[name](today(), task);
  }
  return {
    name: () => name, classic, day, change, chooseDay, nav, more, switcher, picker, content,
    resetDay(date) { selectedDay = date && date!==ui.state.day ? date : ""; },
    setMinutes(minutes) {
      const task=isNow() ? nextTask() : null;
      dialChoice={id:task?.id, version:task?.version, minutes};
    },
  };
}

