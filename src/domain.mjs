import { randomUUID } from "node:crypto";
import { maxFocusMinutes, elapsedMinutes, focusTotals, focusProgress } from "./focus.mjs";
import { meteringKey, rateFields } from "./context.mjs";
import { makeBook, activeBook, categoryList, financeService } from "./finance.mjs";
import { archiveNoteLocally, findNoteTopic, initialNoteTopics, noteKey, validateNoteArchive } from "./notes.mjs";

export class AppError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

export function clean(value, label, max = 120, optional = false) {
  const text = typeof value === "string" ? value.trim() : "";
  if ((!optional && !text) || text.length > max) {
    throw new AppError(`请填写${label}，最多 ${max} 个字符。`);
  }
  return text;
}

export function dayKey(value = new Date()) {
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const parsed = new Date(`${value}T12:00:00Z`);
      if (!Number.isNaN(+parsed) && parsed.toISOString().slice(0, 10) === value) return value;
    }
    throw new AppError("请选择有效日期。");
  }
  return [value.getFullYear(), value.getMonth() + 1, value.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0"))
    .join("-");
}

export function addDays(day, count) {
  const timer = new Date(`${dayKey(day)}T12:00:00Z`);
  timer.setUTCDate(timer.getUTCDate() + count);
  return timer.toISOString().slice(0, 10);
}

export function mondayOf(day) {
  const weekday = new Date(`${dayKey(day)}T12:00:00Z`).getUTCDay();
  return addDays(day, -(weekday === 0 ? 6 : weekday - 1));
}

function timeKey(value = "") {
  if (value === "" || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return value;
  throw new AppError("请选择有效时间。");
}

export function timeMinutes(value) {
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
}

export function formatTime(mins) {
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

function whole(value, min, max, label) {
  const number = Number(value);
  if (value === "" || value == null || !Number.isSafeInteger(number) || number < min || number > max) {
    throw new AppError(`${label}应在 ${min} 到 ${max} 之间。`);
  }
  return number;
}

export function toCents(value) {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  if (!match) throw new AppError("请输入最多带两位小数的人民币金额。");
  const cents = Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
  if (cents <= 0) throw new AppError("金额应大于 0。");
  return cents;
}

const category = (id, name, tone) => ({ id, name, tone, parent: "" });

function seedTask(id, title, categoryId, date, time, duration, step, options = {}) {
  return { id, title, categoryId, date, time, duration, slotMinutes: duration, step, notes: "", done: false, fixed: false, deadline: "", version: 1, ...options };
}

export function createInitialState(day) {
  day = dayKey(day);
  const week = mondayOf(day);
  const previous = addDays(day, -1);
  const habitEntries = {};
  for (let date = week, index = 0; date < day && index < 4; date = addDays(date, 1), index += 1) {
    habitEntries[date] = index === 2 ? "occurred" : "clear";
  }
  return {
    schema: 2,
    version: 1,
    sampleDate: day,
    categories: [
      category("study", "学习", "sage"),
      category("health", "健康", "moss"),
      category("life", "生活", "sand"),
      category("personal", "个人成长", "lilac"),
    ],
    tasks: [
      seedTask("walk", "出门散步", "health", day, "08:00", 20, "换上鞋，先走到楼下。", { done: true }),
      seedTask("english", "复习英语错题", "study", day, "09:30", 25, "打开错题本，勾出三道想弄懂的题。"),
      seedTask("reading", "读完第三章的两页", "personal", day, "14:00", 15, "翻到上次夹书签的地方。"),
      seedTask("meeting", "小组讨论", "study", day, "18:00", 45, "准备好要讨论的两个问题。", { fixed: true }),
      seedTask("desk", "整理书桌", "life", day, "", 10, "先把桌面上的纸张归到一起。"),
    ],
    finance: { books:[makeBook()], selected:"main", reminder:"" },
    ledger: [
      { id: "lunch", title: "午餐", date: day, cents: 2800, category: "餐饮", direction: "expense", voided: false },
      { id: "bus", title: "公交", date: day, cents: 300, category: "交通", direction: "expense", voided: false },
      { id: "book", title: "二手书", date: previous, cents: 1980, category: "学习", direction: "expense", voided: false },
      { id: "allowance", title: "零用钱", date: day, cents: 20000, category: "其他", direction: "income", voided: false },
    ],
    goals: [{
      id: "read", title: "四周读完一本书", date: addDays(day, 12), reward: "买一本想读的新书", fulfilledAt: null,
      milestones: [
        { id: "read-1", title: "读完第一章", done: true, taskId: "" },
        { id: "read-2", title: "读完第二章", done: true, taskId: "" },
        { id: "read-3", title: "推进第三章", done: false, taskId: "reading" },
        { id: "read-4", title: "整理读书笔记", done: false, taskId: "" },
      ],
    }],
    habits: [{
      id: "scroll", title: "少刷睡前短视频", maxDays: 2, nextLimits: [], start: week,
      alternative: "把手机放到桌上，读一页书。", entries: habitEntries, changes: [],
    }],
    roles: [
      { id: "planner", name: "日程搭档", style: "简洁，先给一个可执行的下一步" },
      { id: "coach", name: "温和教练", style: "语气温和，帮助用户从中断中恢复" },
    ],
    threads: [], messages: [], memories: [], proposals: [],
    notes: [], noteTopics: initialNoteTopics(),
    focus: null, focusLog: [], nextId: "english",
    settings: { roleId: "planner", threadId: "", theme: "time", memoryEnabled: false,
      captureMode:"standard", protectedPages:[],
      noteModelArchive: false, toolAccess: { ledger: false, habits: false } },
    flags: { assistant: true },
    metrics: { runs: 0, failures: 0, applied: 0, focuses: 0 },
    events: [],
  };
}

export function find(items, id, label) {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new AppError(`${label}已找不到，请刷新。`, 404);
  return item;
}

export function upgradeWorkspace(state) {
  state.focusLog ??= [];
  if (state.focus && !state.focus.sessionId) state.focus.sessionId = "legacy-" + state.focus.taskId + "-" + state.focus.endsAt;
  state.finance ??= { books:[makeBook()], selected:"main", reminder:"" };
  state.notes ??= [];
  state.noteTopics ??= initialNoteTopics();
  state.settings.noteModelArchive ??= false;
  state.settings.captureMode ??= "standard";
  state.settings.protectedPages ??= [];
  // Older workspaces may have opted into retired automatic posting modes.
  delete state.settings.autoLedger;
  delete state.flags.autoLedger;
  if (state.schema === 2) return state;
  state.threads ??= [];
  for (const role of state.roles) {
    const legacy = state.messages.filter((message) => message.roleId === role.id && !message.threadId);
    if (!legacy.length) continue;
    const id = `previous-${role.id}`;
    if (!state.threads.some((thread) => thread.id === id)) {
      state.threads.push({ id, roleId: role.id, title: legacy.find((item) => item.who === "user")?.text.slice(0, 32) || "历史对话", updatedAt: 0, useMemory: true });
    }
    for (const message of legacy) {
      message.threadId = id;
      for (const proposal of state.proposals) {
        if (message.proposalIds?.includes(proposal.id)) proposal.threadId = id;
      }
    }
  }
  state.memories = state.memories.map((item) => ({ scope: "role", kind: "preference", version: 1, updatedAt: 0, sourceThreadId: "", sourceMessageId: "", ...item }));
  state.settings.toolAccess ??= { ledger: false, habits: false };
  state.settings.threadId ??= "";
  state.schema = 2;
  return state;
}

export function threadFor(state, roleId, threadId = "") {
  if (threadId) {
    const thread = find(state.threads, threadId, "对话");
    if (thread.roleId !== roleId) throw new AppError("这段对话属于另一位角色。", 409);
    return thread;
  }
  if (state.settings.draftId && state.settings.roleId === roleId) return undefined;
  return state.threads.find((thread) => thread.id === state.settings.threadId && thread.roleId === roleId) ||
    state.threads.filter((thread) => thread.roleId === roleId).sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

export function startThread(state, roleId, {background = false, draftId} = {}) {
  // Reserve only a cursor while composing. Materialize a row in the same write as its first turn.
  const current = state.settings.roleId === roleId && state.settings.draftId;
  const active = !draftId || current === draftId;
  const thread = { id: (active && current) || randomUUID(), roleId, title: "新对话", updatedAt: Date.now(), useMemory: true };
  state.threads.unshift(thread);
  if (!background || active) {
    delete state.settings.draftId;
    state.settings.roleId = roleId;
    state.settings.threadId = thread.id;
  }
  return thread;
}

export function memoryContent(value) {
  const content = clean(value, "记忆内容", 200);
  if (/(?:\bapi\s*key\b|sk-(?:proj-)?[A-Za-z0-9_-]{12,}|验证码|银行卡号|身份证号|密码(?:是|为|[:：=])|\b\d{15,19}\b)/i.test(content)) {
    throw new AppError("这条内容像凭证或账号信息。记忆适合保存偏好、目标和做事节奏。");
  }
  return content;
}

function saveMemory(state, input, existing) {
  const content = memoryContent(input.content);
  const roleId = existing?.roleId || find(state.roles, input.roleId || state.settings.roleId, "角色").id;
  const scope = input.scope === "shared" ? "shared" : "role";
  if (state.memories.some((item) => item.id !== existing?.id && item.content === content && item.scope === scope &&
      (scope === "shared" || item.roleId === roleId))) throw new AppError("这个范围已经有相同记忆。", 409);
  const kind = ["preference", "routine", "goal"].includes(input.kind) ? input.kind : "preference";
  const fields = { content, roleId, scope, kind, updatedAt: Date.now() };
  if (existing) Object.assign(existing, fields, { version: existing.version + 1 });
  else state.memories.push({ ...fields, id: randomUUID(), version: 1,
    sourceThreadId: input.sourceThreadId || "", sourceMessageId: input.sourceMessageId || "" });
}

function taskSignature(tasks, day) {
  return JSON.stringify(tasks
    .filter((task) => task.date <= day)
    .map(({ id, version }) => [id, version])
    .sort(([a], [b]) => a.localeCompare(b)));
}

function blockFor(task) {
  const start = timeMinutes(task.time);
  return { start, end: start + task.slotMinutes, id: task.id };
}

function firstOpenSlot(from, until, duration, busy) {
  let cursor = from;
  for (const block of [...busy].sort((a, b) => a.start - b.start)) {
    if (block.end <= cursor) continue;
    if (cursor + duration <= block.start) break;
    cursor = block.end;
  }
  return cursor + duration <= until ? cursor : null;
}

export function createPlan(state, input) {
  const day = dayKey(input.day);
  const from = timeMinutes(timeKey(input.from || "09:00"));
  const budget = whole(input.minutes ?? 30, 5, 180, "可用分钟");
  const until = Math.min(24 * 60, from + budget);
  let capacity = Math.floor((until - from) * 0.7);
  const totals = focusTotals(state);
  let busy = state.tasks
    .filter((task) => task.date === day && task.time && (!task.done || task.fixed))
    .map(blockFor);
  const candidates = state.tasks
    .filter((task) => !task.done && !task.fixed && task.id !== state.focus?.taskId && task.date <= day &&
      (input.allowOverdue || !task.deadline || task.deadline >= day))
    .sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999") ||
      Number(b.id === state.nextId) - Number(a.id === state.nextId));
  const changes = [];
  for (const task of candidates) {
    if (changes.length >= 3 || capacity < 5) break;
    const {left} = focusProgress(task, totals);
    if (!left) continue;
    const oldBusy = busy;
    busy = busy.filter((block) => block.id !== task.id);
    const full = Math.min(left, capacity);
    let length = full;
    let start = firstOpenSlot(from, until, length, busy);
    if (start === null && length > 5) {
      length = 5;
      start = firstOpenSlot(from, until, length, busy);
    }
    if (start === null) {
      busy = oldBusy;
      continue;
    }
    const time = formatTime(start);
    busy.push({ start, end: start + length, id: task.id });
    capacity -= length;
    if (task.date !== day || task.time !== time || task.slotMinutes !== length) {
      changes.push({
        taskId: task.id, title: task.title, before: task.time, beforeMinutes:task.slotMinutes, beforeDate: task.date, time, minutes: length,
        part: length < left, remainingAfter: left - length, overdue: Boolean(task.deadline && task.deadline < day),
      });
    }
  }
  return { day, changes, signature: taskSignature(state.tasks, day), minutes: budget, unplaced: candidates.length - changes.length };
}

export function habitPaused(habit, day) {
  return Boolean((habit.changes || []).filter((item) => item.date <= day).at(-1)?.paused);
}

export function habitSummary(habit, today, offset = 0) {
  const first = addDays(mondayOf(today), offset * 7);
  const maxDays = (habit.nextLimits || []).filter((item) => item.date <= first).at(-1)?.maxDays ?? habit.maxDays;
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(first, index);
    const status = date < habit.start ? "inactive" : date > today ? "future" :
      habitPaused(habit, date) ? "paused" : habit.entries[date] || "missing";
    return { date, status };
  });
  const occurred = days.filter((item) => item.status === "occurred").length;
  const recorded = occurred + days.filter((item) => item.status === "clear").length;
  const eligible = recorded + days.filter((item) => item.status === "missing").length;
  let status = "本周进行中";
  if (occurred > maxDays) status = "已超过目标";
  else if (offset < 0) status = eligible === 0 ? "无适用记录" : recorded === eligible ? "已达到目标" : "记录不足";
  return { days, first, maxDays, occurred, recorded, eligible, status, paused: habitPaused(habit, today) };
}

export function goalProgress(goal, tasks) {
  const resolved = goal.milestones.map((mark) => ({
    ...mark,
    done: mark.taskId ? Boolean(tasks.find((task) => task.id === mark.taskId)?.done) : mark.done,
    missing: Boolean(mark.taskId && !tasks.some((task) => task.id === mark.taskId)),
  }));
  const total = resolved.length;
  const done = resolved.filter((mark) => mark.done).length;
  return { milestones: resolved, total, done, achieved: total > 0 && total === done };
}

function taskFields(state, input, existing) {
  const title = clean(input.title, "任务名称", 90);
  const date = dayKey(input.date);
  const time = timeKey(input.time);
  const deadline = input.deadline ? dayKey(input.deadline) : "";
  const duration = whole(input.duration, 5, 240, "任务时长");
  const categoryId = input.categoryId ? find(state.categories, input.categoryId, "分类").id : "";
  const slotMinutes = existing && !input.fixed && duration === existing.duration
    ? existing.slotMinutes || duration : duration;
  if (time && timeMinutes(time) + slotMinutes > 24 * 60) throw new AppError("这段时间跨过了午夜，请缩短时长或改到次日。");
  if (input.fixed && !time) throw new AppError("请为固定事项设置开始时间。");
  if (deadline && date > deadline && (!existing || date !== existing.date || deadline !== existing.deadline)) {
    throw new AppError("计划日期晚于截止日期。已到期任务可从重新安排中选择补做。");
  }
  if (time) {
    const start = timeMinutes(time);
    const blocked = state.tasks.find((task) => task.id !== existing?.id && task.fixed && task.date === date &&
      task.time && start < blockFor(task).end && start + slotMinutes > blockFor(task).start);
    if (blocked) throw new AppError(`这个时段与「${blocked.title}」重叠。`);
  }
  return {
    title, categoryId, date, time, deadline, duration, slotMinutes, fixed: input.fixed === true,
    step: clean(input.step, "第一步", 100, true), notes: clean(input.notes, "任务备注", 500, true),
  };
}

const accounts = financeService({ AppError, clean, find, toCents, dayKey, timeKey, whole, randomUUID });

export function ledgerAwaitingOccurrence(message) {
  const hypothetical = /如果|假如|假设|要是|倘若|是否|是不是|不是|差点|险些|以为|听说|说不准|不确定|预计|估计|大概|可能|也许|打算|准备|预算|明天|后天|下周|下个月/;
  const unpaid = /(?:还没|尚未|并未|没有|没|未)\s*(?:有\s*)?(?:付|支付|买|花|支出|消费|收到|收款|到账|退款)|待(?:支付|付款|到账|退款)|还要(?:付|花)|(?:将|会|要|需|想)(?:要)?(?:支付|付款|付|花|收到|到账)\s*\d/;
  return hypothetical.test(message) || unpaid.test(message) ? "请补充实际发生的收支，例如「晚饭已付 45 元」。" : "";
}

function parseLedger(message, day, forced) {
  if (/内部转账|转给自己/.test(message)) return { notice: "内部转账可略过，这里记录实际收入和支出。" };
  if (/(?:美元|港币|欧元|USD|EUR|HKD|\$)/i.test(message)) return { notice: "试用账本使用人民币。请在手动表单中核对币种和金额。" };
  const marker = /(?:花了|花费|支出|付了|已付|已支付|消费|收入|到账|收到|退款|记一笔|记账|赚了)/;
  if (!forced && !marker.test(message)) return null;
  const segments = message.split(/[，,。；;、\n]+/).map((part) => part.trim()).filter(Boolean);
  const line = segments.find((segment) => marker.test(segment) && /\d/.test(segment)) ||
    (forced ? segments.find((segment) => /\d/.test(segment)) : "");
  const last = line && /(\d{1,7}(?:\.\d{1,2})?)\s*(?:块钱|元|块)?(?:钱)?\s*$/.exec(line.trim());
  if (!last) return { notice: "请补上明确的金额，例如「午饭花了 28 元」。" };
  const amounts = line.match(/\d+(?:\.\d+)?/g) || [];
  if (amounts.length !== 1 || amounts[0] !== last[1] || /[-−]\s*\d/.test(line)) {
    return { notice: "我读到了多个数字。请为这笔收支给一个明确的总金额。" };
  }
  const inferredIncome = /收入|收到了|到账|赚了|退款|收款|收到/.test(line);
  const description = line.slice(0, line.lastIndexOf(last[1]))
    .replace(/记(一笔|下|账)|今天|昨天|已经?(?:支付|付款|付|花)|花了|支出|花费|(?:支付|付款|付)了|收入|收到了?|赚了|到账了?/g, "").trim();
  const title = description || (inferredIncome ? "补记收入" : "补记支出");
  const category = /饭|餐|奶茶|咖啡|早餐|午饭|晚饭/.test(title) ? "餐饮" :
    /公交|打车|地铁|交通/.test(title) ? "交通" : /书|课/.test(title) ? "学习" : "其他";
  const date = message.includes("昨天") ? addDays(day, -1) : day;
  return {
    fields: accounts.fields({ title, amount: last[1], date, category, direction: inferredIncome ? "income" : "expense" }),
    single: segments.length === 1,
    occurred: /花了|付了|已(?:经)?(?:支付|付款|付|花|收到|到账)|实际(?:支付|付|花费|收到)|收到了?|到账(?:了)?|赚了/.test(line),
  };
}

export function audit(state, label, kind = "action") {
  state.events.unshift({ type: kind, label, time: Date.now() });
  state.events = state.events.slice(0, 24);
}

export function addProposal(state, type, data, owner = {}) {
  const proposal = { id: randomUUID(), type, status: "pending", created: Date.now(), data, ...owner };
  state.proposals.unshift(proposal);
  state.proposals = state.proposals.slice(0, 50);
  return proposal;
}

export function draftLedger(state, message, day, dedicated) {
  const pending = dedicated && ledgerAwaitingOccurrence(message);
  if (pending) return { notice: pending };
  const parsed = parseLedger(message, day, dedicated);
  if (!parsed?.fields) return { notice: parsed?.notice || "请描述一笔明确的收支。" };
  const book = activeBook(state);
  parsed.fields.bookId = book.id;
  if (book.categories.some(c => c.deleted && c.direction === parsed.fields.direction && c.name === parsed.fields.category)) {
    const available = categoryList(book, parsed.fields.direction).filter(c => !c.hidden);
    if (!available.some(c => c.name === "其他")) return { notice: "原分类已删除，请在账本中选择分类后记账。" };
    parsed.fields.category = "其他";
  }
  const match = accounts.duplicate(state, parsed.fields);
  return {
    data: { ...parsed.fields, duplicate: match?.title || "" },
    notice: match ? "发现一笔类似流水，请先核对。" : "请核对金额、分类和日期，再确认入账。",
  };
}

function decideProposal(state, input) {
  const proposal = find(state.proposals, input.id, "预览");
  if (proposal.status === "applied") return { notice: "这项操作已经生效。" };
  if (proposal.status !== "pending") throw new AppError("这张预览已关闭。", 409);
  if (input.dismiss) {
    proposal.status = "dismissed";
    return { notice: "已关闭预览。" };
  }
  if (proposal.threadId && !state.flags.assistant) throw new AppError("助手已暂停。你仍可在对应页面手动操作。", 503);
  if (proposal.requires && state.settings.toolAccess[proposal.requires] !== true) {
    throw new AppError("这个工具的授权已撤回。请重新授权并生成预览。", 403);
  }
  if (Date.now() - proposal.created > 30 * 60_000) throw new AppError("预览已过期，请重新生成。", 409);
  const data = proposal.data;
  if (proposal.type === "plan") {
    if (data.signature !== taskSignature(state.tasks, data.day)) {
      throw new AppError("清单已变动，请重新生成安排。", 409);
    }
    const selected=input.taskIds ?? data.changes.map(c=>c.taskId);
    if (!Array.isArray(selected) || !selected.length || new Set(selected).size!==selected.length ||
        selected.some(id=>!data.changes.some(c=>c.taskId===id))) throw new AppError("请勾选本次要应用的任务。");
    const chosen=data.changes.filter(c=>selected.includes(c.taskId));
    if (chosen.some(c => c.taskId === state.focus?.taskId)) throw new AppError("有任务正在专注，请重新安排。", 409);
    // Deselecting one move can leave its old slot occupied. Check before mutating any task.
    const busy=state.tasks.filter(t=>t.date===data.day && t.time && (!t.done||t.fixed) && !selected.includes(t.id)).map(blockFor);
    for (const change of chosen) {
      const start=timeMinutes(change.time), end=start+change.minutes;
      if(busy.some(b=>b.start<end && b.end>start))throw new AppError("部分调整会与保留的安排重叠，请重新选择。",409);
      busy.push({start,end});
    }
    for (const change of chosen) {
      const task = find(state.tasks, change.taskId, "任务");
      Object.assign(task, { date: data.day, time: change.time, slotMinutes: change.minutes, version: task.version + 1 });
    }
    proposal.data={...data,changes:chosen};
    state.nextId = chosen[0].taskId;
  }
  if (proposal.type === "ledger") {
    const editedAmount = input.fields && Object.hasOwn(input.fields, "amount");
    const fields = { ...data, ...input.fields, cents: editedAmount ? undefined : data.cents };
    const book = activeBook(state);
    if ((data.bookId || "main") !== book.id) throw new AppError("请切回生成预览时的账本，再确认这笔账。",409);
    accounts.save(state, accounts.fields(fields,book), input.acceptDuplicate === true);
  }
  if (proposal.type === "task") {
    const fields = taskFields(state, { ...data, ...input.fields, duration: input.fields?.duration ?? data.duration ?? 15 }, null);
    state.tasks.push({ ...fields, id: randomUUID(), done: false, version: 1 });
    proposal.data={...data,title:fields.title,date:fields.date,time:fields.time,duration:fields.duration,step:fields.step};
  }
  if (proposal.type === "task-status" || proposal.type === "focus") {
    const task = find(state.tasks, data.taskId, "任务");
    if (task.version !== data.version) throw new AppError("任务已变动，请重新生成操作卡。", 409);
    const command = proposal.type === "focus"
      ? { type: "focus.start", id: task.id, minutes: data.minutes }
      : { type: "task.toggle", id: task.id, done: data.done };
    if (proposal.type === "focus" && state.focus) throw new AppError("先处理当前专注，再确认新的一轮。", 409);
    if (proposal.type === "task-status" && data.done && state.focus?.taskId === task.id)
      throw new AppError("请先在今日页确认本轮投入或结束计时。",409);
    applyAction(state, command, { focusProposalId: proposal.id });
  }
  if (proposal.type === "goal") {
    const goal=saveGoal(state,{...data,...input.fields},null);
    proposal.data={title:goal.title,date:goal.date,reward:goal.reward,
      milestones:goal.milestones.map(({title,taskId})=>({title,taskId}))};
  }
  if (proposal.type === "habit") saveHabit(state, { ...data, ...input.fields, day: data.day }, null);
  if (proposal.type === "memory") {
    if (!state.settings.memoryEnabled) throw new AppError("请先在设置中开启角色记忆。");
    saveMemory(state, { ...data, content: input.content ?? data.content, scope: input.scope, kind: input.kind, sourceThreadId: proposal.threadId }, null);
    delete data.content;
  }
  proposal.status = "applied";
  state.metrics.applied += 1;
  audit(state, "用户确认了助手预览");
  const notices = {
    ledger: "已入账。", memory: "记忆已保存。", plan: "已应用今日安排。", task: "已添加到待办清单。",
    "task-status": data.done ? "任务已完成。" : "已撤销完成。", focus: "专注已开始，可以回今日查看。",
    goal: "长期计划已创建。", habit: "习惯目标已创建。",
  };
  return { notice: notices[proposal.type] };
}

function saveGoal(state, input, existing) {
  if (!Array.isArray(input.milestones) || !input.milestones.length || input.milestones.length > 12) {
    throw new AppError("计划需要 1 到 12 个里程碑。");
  }
  const usedTasks = new Set();
  const milestones = input.milestones.map((draft) => {
    const prior = existing?.milestones.find((item) => item.id === draft.id);
    const taskId = draft.taskId ? find(state.tasks, draft.taskId, "关联任务").id : "";
    if (taskId && usedTasks.has(taskId)) throw new AppError("同一任务只能关联此计划的一个里程碑。");
    if (taskId) usedTasks.add(taskId);
    const title = clean(draft.title, "里程碑", 80);
    return { id: prior?.id || randomUUID(), title, taskId, done: prior?.title === title && !prior.taskId ? prior.done : false };
  });
  const goal = {
    id: existing?.id || randomUUID(), title: clean(input.title, "计划名称", 90), date: dayKey(input.date),
    reward: clean(input.reward, "奖励", 100, true), milestones, fulfilledAt: existing?.fulfilledAt || null,
  };
  if (existing) Object.assign(existing, goal);
  else state.goals.unshift(goal);
  return goal;
}

function saveHabit(state, input, existing) {
  const title = clean(input.title, "要改善的行为", 90);
  const maxDays = whole(input.maxDays, 0, 7, "每周发生天数");
  const alternative = clean(input.alternative, "替代动作", 120, true);
  const day = dayKey(input.day);
  if (existing) {
    const nextWeek = addDays(mondayOf(day), 7);
    const limits = existing.nextLimits.filter((item) => item.date < nextWeek);
    const current = habitSummary({ ...existing, nextLimits: limits }, day).maxDays;
    if (maxDays !== current) limits.push({ date: nextWeek, maxDays });
    Object.assign(existing, { title, alternative, nextLimits: limits });
  } else {
    state.habits.unshift({ id: randomUUID(), title, maxDays, alternative, start: day, entries: {}, changes: [], nextLimits: [] });
  }
}

function noteText(value) {
  clean(value, "点子", 2000);
  if (value.length > 2000) throw new AppError("点子最多 2000 个字符。");
  return value;
}

function noteLabels(input) {
  if (!Array.isArray(input) || input.length > 6) throw new AppError("最多可填 6 个标签。");
  const tags = input.map((tag) => clean(tag, "标签", 16));
  return [...new Map(tags.map((tag) => [noteKey(tag), tag])).values()];
}

function addNoteTopic(state, input) {
  const name = clean(input, "主题名称", 18).replace(/\s+/gu, " ");
  const existing = findNoteTopic(state.noteTopics, name);
  if (existing) return existing;
  if (state.noteTopics.length >= 48) throw new AppError("最多可添加 48 个主题。");
  const tones = ["sage", "sand", "moss", "lilac"];
  const topic = { id: randomUUID(), name, tone: tones[state.noteTopics.length % tones.length] };
  state.noteTopics.push(topic);
  return topic;
}

function editableNote(state, input) {
  const note = find(state.notes, input.id, "随心记");
  if (input.version !== note.version) throw new AppError("这条记录刚刚被修改，请重新打开后再保存。", 409);
  return note;
}

export function pendingNote(state, { id, version }) {
  return state.notes.find((note) => note.id === id && note.version === version && note.archiveStatus === "pending");
}

export function finishNoteArchive(state, input, modelResult = null) {
  const note = pendingNote(state, input);
  if (!note) return { updated: false };
  const allowed = state.settings.noteModelArchive && state.flags.assistant &&
    note.archiveConnectionId && note.archiveConnectionId === modelResult?.connectionId;
  const modelFields = allowed ? validateNoteArchive(modelResult.value, state.noteTopics) : null;
  if(note.archiveConnectionId && state.settings.noteModelArchive && state.flags.assistant &&
      !modelFields && !modelResult?.offline) {
    throw new AppError("模型未能整理随心记，已保留原文。请重试或手动归档。",502);
  }
  const fields = modelFields ?? archiveNoteLocally(note.text, state.noteTopics);
  Object.assign(note, fields, {
    archiveStatus: fields.topicId ? "archived" : "unfiled",
    archiveSource: modelFields ? "model" : "rules",
    archiveFallback: Boolean(modelResult?.offline && !modelFields && note.archiveConnectionId),
    archiveConnectionId: "",
  });
  return { updated: true };
}

export function applyAction(state, input, { day, noteConnectionId = "", focusProposalId = "" } = {}) {
  if (input.type?.startsWith("ledger.")) {
    return accounts.apply(state, input, dayKey(day ?? input.day));
  }
  switch (input.type) {
    case "note.create": {
      const text = noteText(input.text);
      const note = { id: randomUUID(), text, title: "", topicId: "", tags: [], suggestedTopic: "",
        day: dayKey(day ?? input.day), createdAt: Date.now(), version: 1, archiveStatus: "pending",
        archiveSource: "", archiveFallback: false,
        archiveConnectionId: state.settings.noteModelArchive && state.flags.assistant ? noteConnectionId : "" };
      state.notes.unshift(note);
      return { noteId: note.id, notice: "记录已保存。" };
    }
    case "note.edit": {
      const note = editableNote(state, input);
      const text = noteText(input.text);
      const title = clean(input.title, "标题", 48, true);
      const topicId = input.topicId ? find(state.noteTopics, input.topicId, "主题").id : "";
      const tags = noteLabels(input.tags);
      Object.assign(note, { text, title, topicId, tags, version: note.version + 1, suggestedTopic: "",
        archiveSource: "manual", archiveStatus: topicId ? "archived" : "unfiled",
        archiveConnectionId: "", archiveFallback: false });
      return { notice: "记录已更新。" };
    }
    case "note.remove": {
      const note = editableNote(state, input);
      state.notes = state.notes.filter((item) => item !== note);
      return { notice: "记录已删除。" };
    }
    case "note.topic.create": {
      const topic = addNoteTopic(state, input.name);
      return { topicId: topic.id, notice: "主题已保存。" };
    }
    case "note.topic.accept": {
      const note = editableNote(state, input);
      if (!note.suggestedTopic) throw new AppError("这条记录当前没有建议主题。");
      const topic = addNoteTopic(state, note.suggestedTopic);
      Object.assign(note, { topicId: topic.id, suggestedTopic: "", version: note.version + 1,
        archiveStatus: "archived", archiveSource: "manual", archiveFallback: false, archiveConnectionId: "" });
      return { notice: "已采用建议主题。" };
    }
    case "task.save": {
      const found = input.id ? find(state.tasks, input.id, "任务") : null;
      if (found && input.version !== found.version) throw new AppError("任务已变动，请重新打开。", 409);
      const fields = taskFields(state, input, found);
      if (found && found.id === state.focus?.taskId && fields.fixed) throw new AppError("请先结束专注，再改为固定事项。", 409);
      if (found) Object.assign(found, fields, { version: found.version + 1 });
      else state.tasks.push({ ...fields, id: randomUUID(), done: false, version: 1 });
      return { notice: "任务已保存。" };
    }
    case "task.toggle": {
      const task = find(state.tasks, input.id, "任务");
      task.done = input.done === true;
      task.version += 1;
      if (task.done && state.focus?.taskId === task.id) state.focus = null;
      return { notice: task.done ? "已完成一项。" : "已撤销完成。" };
    }
    case "task.next": {
      const task = find(state.tasks, input.id, "任务");
      if (task.done || task.fixed) throw new AppError("请选择一项可开始的待办。");
      state.nextId = task.id;
      return {};
    }
    case "focus.start": {
      const task = find(state.tasks, input.id, "任务");
      if (task.done) throw new AppError("这项任务已完成。");
      if (task.fixed) throw new AppError("固定事项不能开始专注。");
      const now = Date.now();
      if (state.focus) {
        if (!state.focus.paused && state.focus.endsAt <= now) throw new AppError("上一轮还没确认，请先记录或放弃。",409);
        if (state.focus.taskId === task.id) return {};
        throw new AppError("先结束当前专注，再开始另一项。", 409);
      }
      const {next} = focusProgress(task, focusTotals(state));
      if (!next && input.minutes == null) throw new AppError("预计时间已用完。请确认完成，或手动选择追加时长。");
      const minutes = whole(input.minutes ?? next, 1, maxFocusMinutes, "专注分钟");
      const durationMs = minutes * 60_000;
      state.focus = { sessionId: randomUUID(), taskId: task.id, durationMs, endsAt: now + durationMs,
        paused: false, remaining: 0, proposalId: focusProposalId };
      state.metrics.focuses += 1;
      return {};
    }
    case "focus.record": {
      const f = state.focus;
      if (!f || !input.sessionId || f.sessionId !== input.sessionId) throw new AppError("本轮已处理或计时已变化。",409);
      const task = find(state.tasks, f.taskId, "任务");
      const now = Date.now();
      const elapsed = elapsedMinutes(f,now);
      if (!elapsed) throw new AppError("专注满 1 分钟后可以记录。");
      const minutes = whole(input.minutes, 1, elapsed, "确认投入分钟");
      // Attribute a completed round to its finish time, even when confirmed the next day.
      const endedAt = f.paused ? (f.pausedAt || now) : Math.min(now, f.endsAt);
      const entry = {id:f.sessionId, taskId:task.id, minutes, endedAt, day:dayKey(new Date(endedAt)),
        source:f.proposalId?"agent":"manual", proposalId:f.proposalId||""};
      const log = state.focusLog ??= [];
      if (log.some(item=>item.id===entry.id)) throw new AppError("本轮已经记录。",409);
      log.push(entry);
      state.focus = null;
      task.version++;
      audit(state, "确认专注 "+minutes+" 分钟", "focus");
      return {recordId:entry.id,notice:"已记录 "+minutes+" 分钟，任务仍为待做。"};
    }
    case "focus.undo": {
      const entry = find(state.focusLog || [], input.id, "专注记录");
      if (entry.undone) return {notice:"这次记录已撤销。"};
      const task = find(state.tasks, entry.taskId, "任务");
      entry.undone = true;
      task.version++;
      audit(state, "撤销专注记录 "+entry.minutes+" 分钟", "focus");
      return {notice:"已撤销本次投入，任务状态不变。"};
    }
    case "focus.pause":
    case "focus.resume": {
      const focus = state.focus;
      if (!focus) return {};
      if (input.sessionId && input.sessionId !== focus.sessionId) throw new AppError("当前专注已切换。",409);
      const now = Date.now();
      if (input.type === "focus.pause" && !focus.paused && focus.endsAt > now) {
        focus.remaining = focus.endsAt - now;
        focus.pausedAt = now;
        focus.paused = true;
      } else if (input.type === "focus.resume" && focus.paused) {
        focus.endsAt = now + focus.remaining;
        delete focus.pausedAt;
        focus.paused = false;
      }
      return {};
    }
    case "focus.stop":
      if (input.sessionId && state.focus?.sessionId !== input.sessionId) throw new AppError("当前专注已切换。",409);
      state.focus = null;
      return { notice: "专注已结束。" };
    case "category.add": {
      const name = clean(input.name, "分类名称", 18);
      const parent = input.parent ? find(state.categories, input.parent, "上级分类") : null;
      if (parent?.parent) throw new AppError("分类支持两层，请选择一级维度。");
      if (state.categories.some((item) => item.name === name && item.parent === (parent?.id || ""))) {
        throw new AppError("这一层已有同名分类。");
      }
      const tone = parent?.tone || ["sage", "moss", "sand", "lilac"][state.categories.length % 4];
      state.categories.push({ id: randomUUID(), name, parent: parent?.id || "", tone });
      return { notice: "分类已添加。" };
    }
    case "category.delete": {
      const item = find(state.categories, input.id, "分类");
      const targetId = input.targetId ? find(state.categories, input.targetId, "目标分类").id : "";
      if (item.id === targetId) throw new AppError("请选择其他分类或未分类。");
      const remaining = state.categories.filter(c => c.id !== item.id);
      const rootNames = new Set(remaining.filter(c => !c.parent).map(c => c.name));
      for (const child of remaining.filter(c => c.parent === item.id)) {
        // Promote children without merging unrelated categories that happen to share a name.
        const original = child.name;
        for (let n = 2; rootNames.has(child.name); n++) {
          const suffix = `（${n}）`;
          child.name = original.slice(0, 18 - suffix.length).replace(/[\uD800-\uDBFF]$/, "") + suffix;
        }
        rootNames.add(child.name);
        child.parent = "";
      }
      state.categories = remaining;
      for (const task of state.tasks) {
        if (task.categoryId !== item.id) continue;
        task.categoryId = targetId;
        task.version++;
      }
      return { notice: "分类已删除。" };
    }
    case "proposal.decide":
      return decideProposal(state, input);
    case "plan.preview": {
      const data = createPlan(state, input);
      return {
        proposal: data.changes.length ? addProposal(state, "plan", data) : null,
        notice: data.changes.length ? "" : "这个时段暂时没有可调整的事项。",
      };
    }
    case "goal.save":
      saveGoal(state, input, input.id ? find(state.goals, input.id, "计划") : null);
      return { notice: "长期计划已保存。" };
    case "goal.mark": {
      const goal = find(state.goals, input.id, "计划");
      const mark = find(goal.milestones, input.milestoneId, "里程碑");
      if (mark.taskId) throw new AppError("这个里程碑随关联待办更新。");
      mark.done = input.done === true;
      return { notice: mark.done ? "已完成里程碑。" : "已撤销里程碑完成。" };
    }
    case "goal.reward": {
      const goal = find(state.goals, input.id, "计划");
      if (goal.fulfilledAt) return { notice: "奖励已记录为兑现。" };
      if (!goal.reward || !goalProgress(goal, state.tasks).achieved) throw new AppError("请先完成计划的全部里程碑。", 409);
      goal.fulfilledAt = new Date().toISOString();
      audit(state, "用户记录了计划奖励");
      return { notice: "奖励已标记为兑现。" };
    }
    case "habit.save":
      saveHabit(state, input, input.id ? find(state.habits, input.id, "习惯") : null);
      return { notice: "习惯目标已保存。" };
    case "habit.record": {
      const habit = find(state.habits, input.id, "习惯");
      const date = dayKey(input.date);
      const today = dayKey(input.day);
      if (date < habit.start || date > today || habitPaused(habit, date)) throw new AppError("请选择目标启用期间的一天。");
      if (input.status === "missing") delete habit.entries[date];
      else if (["clear", "occurred"].includes(input.status)) habit.entries[date] = input.status;
      else throw new AppError("请选择记录状态。");
      return { notice: input.status === "missing" ? "恢复为未记录。" : "已记录。可以按自己的节奏继续。" };
    }
    case "habit.pause": {
      const habit = find(state.habits, input.id, "习惯");
      const tomorrow = addDays(input.day, 1);
      habit.changes = habit.changes.filter((item) => item.date < tomorrow);
      habit.changes.push({ date: tomorrow, paused: input.paused === true });
      return { notice: input.paused ? "从明天起暂停记录。" : "从明天起继续记录。" };
    }
    case "settings.update":
      if (input.captureMode !== undefined) {
        if (!["standard","strict","custom"].includes(input.captureMode)) throw new AppError("请选择截图保护模式。");
        state.settings.captureMode=input.captureMode;
      }
      if (input.capturePage !== undefined) {
        if (!["today","tasks","notes","goals","habits","assistant","settings","admin"].includes(input.capturePage)
            || typeof input.blockCapture!=="boolean") throw new AppError("此页面的截图保护不能更改。");
        const pages=new Set(state.settings.protectedPages||[]);
        if(input.blockCapture) pages.add(input.capturePage);
        else pages.delete(input.capturePage);
        state.settings.protectedPages=[...pages];
      }
      if(input.startupAt!==undefined){
        if(typeof input.startupAt!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.startupAt))throw new AppError("请选择有效的更新时间。");
        state.settings.startupAt=input.startupAt;
      }
      if(input.startupMs!==undefined){
        if(![2400,3600,5400].includes(input.startupMs))throw new AppError("请选择有效的开场时长。");
        state.settings.startupMs=input.startupMs;
      }
      for (const option of ["haptics", "confetti", "reduceMotion", "mondayFirst", "hideBalances", "startupEnabled","startupWords","startupAgent"]) {
        if (typeof input[option] === "boolean") state.settings[option] = input[option];
      }
      if (typeof input.memoryEnabled === "boolean") state.settings.memoryEnabled = input.memoryEnabled;
      if (typeof input.noteModelArchive === "boolean") {
        state.settings.noteModelArchive = input.noteModelArchive;
        if (!input.noteModelArchive) for (const note of state.notes) note.archiveConnectionId = "";
      }
      if (["time", "light", "dark"].includes(input.theme)) state.settings.theme = input.theme;
      if (input.roleId) {
        delete state.settings.draftId;
        state.settings.roleId = find(state.roles, input.roleId, "角色").id;
        state.settings.threadId = threadFor(state, state.settings.roleId)?.id || "";
      }
      if (["ledger", "habits"].includes(input.toolScope) && typeof input.allowed === "boolean") {
        state.settings.toolAccess[input.toolScope] = input.allowed;
        if (!input.allowed) {
          for (const proposal of state.proposals) {
            if (proposal.requires === input.toolScope && proposal.status === "pending") proposal.status = "dismissed";
          }
        }
      }
      return {};
    case "role.add": {
      const role = { id: randomUUID(), name: clean(input.name, "角色名称", 24), style: clean(input.style, "回复偏好", 160) };
      state.roles.push(role);
      delete state.settings.draftId;
      state.settings.roleId = role.id;
      state.settings.threadId = "";
      return { notice: "角色已创建。" };
    }
    case "model.pricing": {
      const model=input.model;
      if(!model || !["custom","openai","deepseek"].includes(model.id) || typeof model.model!=="string" ||
         !/^[a-zA-Z0-9._:/@+-]{1,150}$/.test(model.model) || (model.base!=null && (typeof model.base!=="string" || model.base.length>512)))
        throw new AppError("请先连接模型。");
      const key=meteringKey(model);
      const price=input.reset?null:rateFields(input.rate||{});
      const window=Number(input.window??16384);
      if(!Number.isInteger(window)||window<4096||window>32768)throw new AppError("上下文窗口请设在 4096 至 32768 之间。");
      if(!price && !input.reset)throw new AppError("请填写三项有效费率，或全部留空。");
      (state.modelWindows??={})[key]=window;
      (state.modelRates??={})[key]=price;
      return {notice:"已保存，下一次调用生效。"};
    }
    case "thread.new": {
      const role = find(state.roles, input.roleId || state.settings.roleId, "角色");
      state.settings.roleId = role.id;
      state.settings.threadId = "";
      state.settings.draftId = randomUUID();
      return { draftId: state.settings.draftId };
    }
    case "thread.select": {
      const thread = find(state.threads, input.id, "对话");
      delete state.settings.draftId;
      state.settings.threadId = thread.id;
      state.settings.roleId = thread.roleId;
      return {};
    }
    case "thread.memory": {
      const thread = find(state.threads, input.id, "对话");
      thread.useMemory = input.enabled === true;
      return {};
    }
    case "thread.remove":
      find(state.threads, input.id, "对话");
      state.threads = state.threads.filter((thread) => thread.id !== input.id);
      state.messages = state.messages.filter((message) => message.threadId !== input.id);
      state.proposals = state.proposals.filter((proposal) => proposal.threadId !== input.id);
      state.memories = state.memories.filter((item) => item.sourceThreadId !== input.id);
      if (state.settings.threadId === input.id) state.settings.threadId = threadFor(state, state.settings.roleId)?.id || "";
      return { notice: "此对话及从中保存的记忆已移除。" };
    case "memory.save": {
      const item = input.id ? find(state.memories, input.id, "记忆") : null;
      if (!item && !state.settings.memoryEnabled) throw new AppError("请先开启角色记忆。");
      if (item && item.version !== input.version) throw new AppError("这条记忆刚刚变动，请重新打开。", 409);
      saveMemory(state, { content: input.content, kind: input.kind, scope: input.scope, roleId: input.roleId }, item);
      return { notice: item ? "记忆已更新。" : "记忆已添加。" };
    }
    case "memory.remove":
      state.memories = state.memories.filter((item) => item.id !== input.id);
      return { notice: "已删除这条偏好。" };
    case "admin.flags":
      if (typeof input.assistant === "boolean") state.flags.assistant = input.assistant;
      audit(state, "管理端更新功能开关", "admin");
      return { notice: "功能开关已更新。" };
    default:
      throw new AppError("当前操作不受支持。", 400);
  }
}

export function exposeState(state, day) {
  const { events, ...publicState } = state;
  return {
    ...publicState, day,
    notes: state.notes.map(({ archiveConnectionId, ...note }) => note),
    goals: state.goals.map((goal) => ({ ...goal, progress: goalProgress(goal, state.tasks) })),
    habits: state.habits.map((habit) => ({
      ...habit, summary: habitSummary(habit, day), lastWeek: habitSummary(habit, day, -1),
      nextPause: habit.changes.find((item) => item.date > day) ?? null,
    })),
  };
}

export function exposeAdmin(state) {
  return {
    flags: state.flags, metrics: state.metrics, events: state.events,
    counts: { tasks: state.tasks.length, completed: state.tasks.filter((task) => task.done).length, goals: state.goals.length, habits: state.habits.length },
  };
}
