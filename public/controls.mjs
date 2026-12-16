// Native inputs remain the source of truth for validation, dates and FormData.
export function minutesForPoint(x, y, max = 60) {
  const degrees = Math.atan2(x, -y) * 180 / Math.PI;
  return Math.min(max, Math.max(1, Math.round((degrees + 135) * max / 270)));
}

export function createControls({ ui, h, icon, plusDays, categoryOptions, effects, haptic }) {
  const line = (symbol, label, control) => `<div class="edit-row">
    <span>${icon(symbol)}${label}</span>${control}</div>`;
  const option = (value, label, active) => `<button type="button" data-pick="${value}" aria-pressed="${active}">${label}</button>`;
  const rowGroup = (label, type, fields) => `<div role="group" aria-label="${label}" data-choice-set="${type}" class="segments">${fields}</div>`;
  const dateText = date => date.slice(0,4) === ui.state.day.slice(0,4)
    ? `${+date.slice(5,7)}月${+date.slice(8)}日` : date.slice(2).replaceAll("-", "/");
  function dateRow(value, yesterday = false) {
    const date = value || ui.state.day;
    const other = plusDays(ui.state.day, yesterday ? -1 : 1);
    const custom = date !== other && date !== ui.state.day;
    return line("today", "日期", rowGroup("日期", "date", `
      ${option(0, "今天", date === ui.state.day)}
      ${option(yesterday ? -1 : 1, yesterday ? "昨天" : "明天", date === other)}
      <label class="native-date" data-selected="${custom}">
        <span>${custom ? dateText(date) : "选日期"}</span>
        <input aria-label="指定日期" type="date" name="date" value="${h(date)}" required ${value ? "" : 'data-date-offset="0"'}>
      </label>`));
  }
  function minutesRow(value, plan = false) {
    const options = plan ? [15, 30, 60, 90] : [5, 15, 25, 45];
    const max = plan ? 180 : 240;
    const custom = !options.includes(value);
    return `<div class="duration-pick">
      ${line("clock", "时长", rowGroup("时长，单位为分钟", "minutes",
        options.map(n => option(n, `${n}<small>分</small>`, n === value)).join("") +
        option("custom", "自定", custom)))}
      <label class="manual-minutes" ${custom ? "" : "hidden"}>自定时长
        <input type="number" inputmode="numeric" aria-label="自定时长，5 到 ${max} 分钟" name="${plan ? "minutes" : "duration"}" value="${h(value)}" min="5" max="${max}" required>分钟
      </label></div>`;
  }
  function menu(symbol, label, name, items, value) {
    return line(symbol, label, `<label class="inline-menu"><select name="${name}" aria-label="${label}">
      ${items.map(([id, title]) => `<option value="${h(id)}" ${id === value ? "selected" : ""}>${h(title)}</option>`).join("")}
      </select>${icon("down")}</label>`);
  }
  function picker(symbol, label, name, type, value, required = false) {
    return line(symbol, label, `<div class="inline-picker">
      ${required ? "" : `<button type="button" class="bare" data-clear-field aria-label="清除${label}" ${value ? "" : "hidden"}>${icon("close")}</button>`}
      <label class="native-date" data-placeholder="${required ? "请选择" : "不设置"}">
        <span>${h(value) || (required ? "请选择" : "不设置")}</span>${icon("arrow")}
        <input name="${name}" aria-label="${label}" type="${type}" value="${h(value)}" ${required ? "required" : ""}>
      </label></div>`);
  }
  function taskFields(task, extra) {
    return `<div class="writing-area">
      <input name="title" aria-label="任务名称" placeholder="要做什么？" value="${h(task.title || extra.title)}" maxlength="90" required>
      <input name="step" aria-label="第一步" placeholder="写下第一步（选填）" value="${h(task.step || extra.step)}" maxlength="100">
      </div><div class="edit-rows">
      ${dateRow(task.date || extra.date)}
      ${minutesRow(task.duration ?? 15)}
      ${menu("layers", "分类", "categoryId", categoryOptions(), task.categoryId || extra.categoryId || "")}
      ${picker("play", "开始时间", "time", "time", task.time)}
      <details class="extra-fields" ${task.fixed || task.deadline ? "open" : ""}>
        <summary>${icon("filter")}截止日期与固定时段${icon("down")}</summary>
        <div>${picker("goals", "截止日期", "deadline", "date", task.deadline)}
        <label class="pin-time"><span>${icon("lock")}固定时段</span>
          <input type="checkbox" name="fixed" role="switch" ${task.fixed ? "checked" : ""}></label></div>
      </details></div>`;
  }
  function ledgerFields(entry, categories) {
    const income = entry.direction === "income";
    return `${rowGroup("收支方向", "direction", option("expense", "支出", !income) + option("income", "收入", income) +
        `<input type="hidden" name="direction" value="${income ? "income" : "expense"}">`)}
      <div class="writing-area"><label class="amount-line">¥
        <input name="amount" aria-label="人民币金额" value="${entry.cents ? (entry.cents / 100).toFixed(2) : ""}" inputmode="decimal" maxlength="12" placeholder="0.00" required></label>
        <input name="title" aria-label="流水名称" placeholder="${income ? "这笔钱从哪里来？" : "这笔钱用在哪儿？"}" value="${h(entry.title)}" maxlength="80" required></div>
      <div class="edit-rows">
        ${menu("layers", "分类", "category", categories.map(c => [c,c]), entry.category || "其他")}
        ${dateRow(entry.date, true)}
      </div>
      <label class="check-field" data-duplicate ${entry.duplicate ? "" : "hidden"}><input type="checkbox" name="acceptDuplicate">已核对，仍然新增这笔流水</label>`;
  }

  function mark(group, value) {
    const options = group.querySelectorAll("[data-pick]");
    const active = [...options].find(el => el.dataset.pick === String(value));
    const calendar = group.querySelector(".native-date");
    const before = group.querySelector('[aria-pressed="true"],[data-selected="true"]');
    const from = before?.getBoundingClientRect();
    for (const item of options) item.setAttribute("aria-pressed", String(item === active));
    if (calendar) {
      calendar.dataset.selected = String(!active);
      calendar.querySelector("span").textContent = active ? "选日期" : dateText(calendar.querySelector("input").value);
    }
    effects.slideMarker(active || calendar, from);
    if (before !== (active || calendar)) haptic();
  }
  function click(target) {
    const choice = target.closest("[data-pick]");
    const clear = target.closest("[data-clear-field]");
    if (clear) {
      const field = clear.parentElement.querySelector("input");
      field.value = "";
      change(field);
      field.focus({ preventScroll:true });
      return;
    }
    if (!choice) return;
    const group = choice.closest("[data-choice-set]");
    const value = choice.dataset.pick;
    if (group.dataset.choiceSet === "date") {
      const input = group.querySelector("input");
      input.value = plusDays(ui.state.day, Number(value));
      input.dataset.dateOffset = value;
    } else if (group.dataset.choiceSet === "minutes") {
      const manual = group.closest(".duration-pick").querySelector(".manual-minutes");
      const field = manual.querySelector("input");
      manual.hidden = value !== "custom";
      if (manual.hidden) field.value = value;
      else {
        effects.animate(manual, { opacity:[0,1], transform:["translateY(-6px)", "none"] }, 210);
        field.focus();
        field.select();
      }
    } else {
      group.querySelector("input").value = value;
      group.closest("form").querySelector('[name="title"]').placeholder = value === "income" ? "这笔钱从哪里来？" : "这笔钱用在哪儿？";
    }
    mark(group, value);
  }
  function change(field) {
    if (field.name === "fixed") {
      const time = field.form.elements.time;
      time.required = field.checked;
      time.parentElement.dataset.placeholder = field.checked ? "请选择" : "不设置";
      change(time);
      return;
    }
    const label = field.closest(".native-date");
    if (!label) return;
    const group = label.closest("[data-choice-set]");
    if (group) {
      if (!field.value) {
        field.value = ui.state.day;
        field.dataset.dateOffset = "0";
      }
      const match = [...group.querySelectorAll("[data-pick]")].find(el => plusDays(ui.state.day, Number(el.dataset.pick)) === field.value);
      mark(group, match?.dataset.pick);
    } else {
      label.querySelector("span").textContent = field.value || label.dataset.placeholder;
      const clear = label.parentElement.querySelector("button");
      if (clear) clear.hidden = !field.value;
      haptic();
    }
  }
  return { taskFields, minutesRow, picker, dateRow, ledgerFields, click, change };
}

// Only the annulus captures touch. The centre of the dial stays scrollable.
export function attachDial(app, ui, scenes, effects, haptic) {
  let grab;
  function adjust(dial, value) {
    const max = Number(dial.getAttribute("aria-valuemax"));
    const n = Math.min(max, Math.max(1, value));
    if (+dial.getAttribute("aria-valuenow") === n) return;
    scenes.setMinutes(n);
    dial.setAttribute("aria-valuenow", n);
    dial.setAttribute("aria-valuetext", `${n} 分钟`);
    effects.tick(dial.querySelector(".digits"), String(n).padStart(2, "0") + ":00");
    const arc = dial.querySelector("[data-arc]");
    const thumb = dial.querySelector(".dial-knob");
    for (const item of [arc, thumb]) item.getAnimations().forEach(a => a.cancel());
    arc.style.strokeDashoffset = 100 - n * 100 / max;
    thumb.style.transform = `rotate(${n * 270 / max - 135}deg)`;
    for (const preset of app.querySelectorAll(".presets button")) preset.setAttribute("aria-pressed", +preset.dataset.minutes === n);
    const start = app.querySelector(".launch [data-action=focus-start]");
    if (start) start.dataset.minutes = n;
    if (n % 5 === 0 || !grab) haptic();
  }
  function drag(event) {
    if (!grab || event.pointerId !== grab.id || !grab.dial.isConnected) return;
    const x = event.clientX - grab.x;
    const y = event.clientY - grab.y;
    const max=Number(grab.dial.getAttribute("aria-valuemax"));
    const n = minutesForPoint(x, y, max);
    // Stay on the same endpoint while crossing the open sector at six o'clock.
    if (Math.hypot(x, y) < grab.size * .18 || (y > Math.abs(x) && Math.abs(n - grab.last) > max/2)) return;
    grab.last = n;
    adjust(grab.dial, n);
  }
  app.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button || ui.busy || !event.target.matches(".dial-hit")) return;
    const dial = event.target.closest(".dial");
    const r = dial.getBoundingClientRect();
    dial.setPointerCapture(event.pointerId);
    dial.classList.add("dragging");
    grab = { dial, id:event.pointerId, x:r.left+r.width/2, y:r.top+r.height/2, size:r.width };
    drag(event);
  });
  app.addEventListener("pointermove", drag);
  app.addEventListener("lostpointercapture", event => {
    if (!grab || event.pointerId !== grab.id) return;
    grab.dial.classList.remove("dragging");
    grab = null;
  });
  app.addEventListener("keydown", event => {
    if (!event.target.matches('.dial[role="slider"]') || ui.busy) return;
    const max=Number(event.target.getAttribute("aria-valuemax"));
    const step = { ArrowUp:1, ArrowRight:1, ArrowLeft:-1, ArrowDown:-1, PageUp:5, PageDown:-5, Home:-max, End:max }[event.key];
    if (!step) return;
    event.preventDefault();
    adjust(event.target, +event.target.getAttribute("aria-valuenow") + step);
  });
}

export function attachSheet(dialog, ui, effects, close) {
  let drag, leaving;
  function reset() {
    drag = null;
    if (leaving) {
      leaving.onfinish = null;
      leaving.cancel();
      leaving = null;
    }
    dialog.removeAttribute("data-closing");
    dialog.style.removeProperty("translate");
  }
  function dismiss() {
    if (leaving || !dialog.open) return;
    if (effects.reduced()) return close();
    const bottom = matchMedia("(max-width:599px)").matches && ui.dialog !== "history";
    dialog.dataset.closing = "";
    leaving = dialog.animate({
      opacity:[1, bottom ? .5 : 0],
      transform:["none", bottom ? "translateY(103%)" : "translateY(8px) scale(.97)"]
    }, { duration:bottom ? 190 : 135, easing:"cubic-bezier(.38,0,.8,.53)", fill:"forwards" });
    const animation = leaving;
    return animation.finished.then(() => {
      if (leaving === animation) close();
    }, () => {});
  }
  dialog.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button || ui.busy || leaving || !matchMedia("(max-width:599px)").matches ||
      ui.dialog === "history" || !e.target.closest(".dialog-heading") || e.target.closest("button")) return;
    drag = { y:e.clientY, id:e.pointerId, start:e.timeStamp, dy:0 };
    dialog.setPointerCapture(e.pointerId);
  });
  dialog.addEventListener("pointermove", e => {
    if (!drag || drag.id !== e.pointerId) return;
    drag.dy = Math.max(0, e.clientY - drag.y);
    if (!effects.reduced()) dialog.style.translate = `0 ${drag.dy}px`;
  });
  function release(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const { dy, start } = drag;
    drag = null;
    if (e.type === "pointerup" && !ui.busy && (dy > 110 || (dy > 48 && dy / (e.timeStamp-start) > .65))) return dismiss();
    dialog.style.removeProperty("translate");
    if (dy) effects.animate(dialog, { translate:[`0 ${dy}px`,"0 0"] }, 300, 0, "cubic-bezier(.2,.85,.2,1.18)");
  }
  dialog.addEventListener("pointerup", release);
  dialog.addEventListener("pointercancel", release);
  return { dismiss, reset };
}
