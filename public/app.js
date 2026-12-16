"use strict";

const app = document.querySelector("#app");
const dialog = document.querySelector("#dialog");
const toast = document.querySelector("#toast");
const experience = window.rixuExperience;
const android = document.documentElement.dataset.platform === "android";
const narrowAssistant = matchMedia("(max-width: 960px)");
/* Tabler Icons — https://github.com/tabler/tabler-icons
 *
 * MIT License
 *
 * Copyright (c) 2020-2026 Paweł Kuna
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const iconPaths = {
  coast: ["M2 16q3-3 6 0t6 0 7 0M3 20q3-2 6 0t6 0 6 0M5 12a7 7 0 0 1 14 0M12 2v1M3 5l1 1m16 0 1-1"],
  pulse: ["M2 13h4l3-9 5 16 3-12 2 5h3"],
  paper: ["M5 4h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5zM3 8h4m-4 5h4m-4 5h4m3-9h6m-6 4h4"],
  layers: ["m2 8 10-5 10 5-10 5zm0 4 10 5 10-5M2 16l10 5 10-5"],
  down: ["m6 9 6 6 6-6"],
  grid: ["M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z"],
  spark: ["m10 4 1.8 5.2L17 11l-5.2 1.8L10 18l-1.8-5.2L3 11l5.2-1.8zM19 2v5m-2.5-2.5h5M18 16v6m-3-3h6"],
  focus: ["M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0"],
  shuffle: ["M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 3-2h3m-3-3 3 3-3 3"],
  filter: ["M4 6h10m4 0h2M4 12h2m4 0h10M4 18h8m4 0h4M14 4v4M10 10v4m6 2v4"],
  return: ["M20 5v8H4m6-6-6 6 6 6"],
  today: [
    "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm12-4v4M8 3v4m-4 4h16",
    "M8 15h2v2H8z",
  ],
  tasks: ["M3.5 5.5L5 7l2.5-2.5m-4 7L5 13l2.5-2.5m-4 7L5 19l2.5-2.5M11 6h9m-9 6h9m-9 6h9"],
  notes: ["M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zm4 2h6m-6 4h6m-6 4h4"],
  assistant: [
    "M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-5l-5 3v-3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM9.5 9h.01m4.99 0h.01",
    "M9.5 13a3.5 3.5 0 0 0 5 0",
  ],
  ledger: [
    "M17 8V5a1 1 0 0 0-1-1H6a2 2 0 0 0 0 4h12a1 1 0 0 1 1 1v3m0 4v3a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V6",
    "M20 12v4h-4a2 2 0 0 1 0-4z",
  ],
  settings: [
    "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37c1 .608 2.296.07 2.572-1.065",
    "M9 12a3 3 0 1 0 6 0a3 3 0 0 0-6 0",
  ],
  goals: ["M5 14h14l-4.5-4.5L19 5H5v16"],
  habits: ["M12 21v-6C12 9 15 5 22 4c0 7-3 11-10 11ZM12 18C6 18 3 15 2 9c6 0 10 3 10 9ZM7 21h10"],
  admin: ["M5 4h4a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1m0 12h4a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1m10-4h4a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1m0-8h4a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1"],

  add: ["M12 5v14m-7-7h14"],
  chatMenu: ["M3.5 8h17m-17 8h10"],
  chatModel: ["M3 7.4 12 3l9 4.4L12 12 3 7.4Z","M3 12l9 4.5 9-4.5","M3 17l9 4.5 9-4.5"],
  chatShare: ["M12 3c3 2 5 2.5 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6c3-.5 5-1 8-3Z","m8.5 12 2.3 2.3 4.7-5"],
  chatNew: ["M12 4H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-5", "M10 14l.6-3 7.7-7.7a1.7 1.7 0 0 1 2.4 2.4L13 13.4z"],
  chatPrivate: ["M10 3.2a9 9 0 0 1 4 0m3.4 1.6a9 9 0 0 1 2.4 2.7m1.1 3.6a9 9 0 0 1-.4 3.7m-1.9 3.1a9 9 0 0 1-3 2.2m-3.5.9a9 9 0 0 1-4-.9L3 21l1.3-4.4M3.1 13a9 9 0 0 1 .4-3.7m1.8-3.2 1.6-1.5"],
  chatSend: ["M12 20V4m-7 7 7-7 7 7"],
  chatCopy: ["M11 8h7a2.5 2.5 0 0 1 2.5 2.5V18a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 8.5 18v-7.5A2.5 2.5 0 0 1 11 8z", "M5 15.5A2.5 2.5 0 0 1 3.5 13V6A2.5 2.5 0 0 1 6 3.5h7A2.5 2.5 0 0 1 15.5 5"],
  chatQuote: ["M4 14v-3a6 6 0 0 1 5-6M4 12h6v7H4z","M14 14v-3a6 6 0 0 1 5-6M14 12h6v7h-6z"],
  chatMic: ["M8 6a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0z","M4.5 11a7.5 7.5 0 0 0 15 0M12 18.5V22"],
  chatNote: ["M7 4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-2l-3 2.6L9 19H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z","M8 9h8m-8 4h5"],
  meter: ["M4 19h16","M6 15v-4","M12 15V5","M18 15V8"],
  chatSearch: ["M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5l5 5"],
  chatTrash: ["M4 6h16m-11 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 6l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13m-8 4v7m4-7v7"],
  pencil: ["M4 20h4L18.5 9.5a2.828 2.828 0 1 0-4-4L4 16zm9.5-13.5l4 4"],
  check: ["m5 12l5 5L20 7"],
  rearrange: [
    "M11.795 21H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4",
    "M14 18a4 4 0 1 0 8 0a4 4 0 1 0-8 0m1-15v4M7 3v4m-4 4h16",
    "M18 16.496V18l1 1",
  ],
  retry: ["M20 11A8.1 8.1 0 0 0 4.5 9M4 5v4h4m-4 4a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"],
  play: ["M7 4v16l13-8z"],
  pause: ["M6 6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zm8 0a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1z"],
  stop: ["M5 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"],
  send: ["M10 14L21 3m0 0l-6.5 18a.55.55 0 0 1-1 0L10 14l-7-3.5a.55.55 0 0 1 0-1z"],
  close: ["M18 6L6 18M6 6l12 12"],
  arrow: ["m9 6l6 6l-6 6"],
  diagonal: ["M5 19 18 6M7 6h11v11"],
  book: ["M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6v13m9-13v13m9-13v13"],

  clock: [
    "M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0",
    "M12 7v5l3 3",
  ],
  lock: [
    "M5 13a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z",
    "M11 16a1 1 0 1 0 2 0a1 1 0 0 0-2 0m-3-5V7a4 4 0 1 1 8 0v4",
  ],
  sun: ["M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0m-5 0h1m8-9v1m8 8h1m-9 8v1M5.6 5.6l.7.7m12.1-.7l-.7.7m0 11.4l.7.7m-12.1-.7l-.7.7"],
  moon: ["M12 3h.393a7.5 7.5 0 0 0 7.92 12.446A9 9 0 1 1 12 2.992z"],
  info: [
    "M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0m9-3h.01",
    "M11 12h1v4h1",
  ],
  income: ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0m6 0h6m-3-3v6"],
  expense: ["M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0m6 0h6"],
};
const workspaceNav = [
  ["today", "今日", "today"], ["notes", "随心记", "notes"], ["tasks", "清单", "tasks"], ["goals", "长期计划", "goals"],
  ["habits", "习惯改善", "habits"], ["assistant", "助手", "assistant"], ["ledger", "账本", "ledger"],
];
const systemNav = [["settings", "设置", "settings"], ["admin", "管理后台", "admin"]];
const pages = Object.fromEntries([...workspaceNav, ...systemNav].map(([id, label]) => [id, label]));
const privacyPages=["today","tasks","notes","goals","habits","assistant","settings","admin"];
const entryCategories = ["餐饮", "交通", "学习", "购物", "娱乐", "其他"];
const ui = {
  state: null, models: null, admin: null, tools: [], category: "", managingCategories: false, taskView: "all", habitWeek: 0,
  dialog: "", dialogData: null, busy: false, panel: "tools", toolId: "", draft: "", quickDraft: "",
  chatRevision: 0, temporary: false, tempMessages: [], shareSchedule: false, chatFailure: "",
  noteQuery: "", noteTopic: "", noteTag: "", jot: "",
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (symbol) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[symbol]
  ));
}
const h = escapeHtml;
function icon(name) {
  if (!Object.hasOwn(iconPaths, name)) return "";
  const paths = iconPaths[name].map((path) => `<path d="${path}"/>`).join("");
  return `<span class="icon icon-${name}" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">${paths}</svg></span>`;
}
const selected = (condition) => condition ? "selected" : "";
const checked = (condition) => condition ? "checked" : "";
const disabled = (condition) => condition ? "disabled" : "";
const adminSite = () => location.pathname === "/admin";
const currentPage = () => {
  const page = location.hash.slice(1);
  return adminSite() ? "admin" : Object.hasOwn(pages, page) ? page : "today";
};
function pageHref(page) {
  if (page === "admin" && !window.rixuPreview) return "/admin";
  return `${adminSite() ? "/" : ""}#${page}`;
}
const money = (cents) => new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", currencyDisplay: "narrowSymbol" }).format(cents / 100);
const md = (date) => new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric" }).format(new Date(`${date}T12:00:00`));
const percent = (count, total) => (total ? Math.round(count / total * 100) : 0);
const requestId = () => globalThis.crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");

function localDay() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((number, index) => String(number).padStart(index === 0 ? 4 : 2, "0")).join("-");
}

function plusDays(date, offset) {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

function defaultStart() {
  const now = new Date();
  const mins = Math.min(23 * 60 + 50, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5);
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

function navTo(page) {
  if (currentPage() === page && location.hash === `#${page}`) return;
  location.hash = page;
}

async function request(path, data, day = localDay()) {
  if (window.rixuPreview) return window.rixuPreview(path, data, day);
  let response;
  let result;
  try {
    response = await fetch(`${path}?day=${day}`, data === undefined ? {} : {
      method: "POST",
      headers: { "content-type": "application/json", "x-rixu": "workspace" },
      body: JSON.stringify(data),
    });
    result = await response.json();
  } catch {
    throw new TypeError("暂未收到服务结果，请重试。");
  }
  if (!response.ok) {
    const error = new Error(result?.error || "本地服务暂不可用，请重试。");
    error.status = response.status;
    error.chatUnavailable = result?.chatUnavailable;
    error.retryable = response.status >= 500 || response.status === 429;
    throw error;
  }
  return result;
}

const pending = new Map();
const turnLedger=window.rixuDemo?null:experience.turnRecovery?.({storage:()=>localStorage,key:"rixu-web-agent-requests-v1"});
let turnRecoveryTimer, turnRecoveryBusy=false;
async function recoverAgentTurns(retries=12) {
  if(turnRecoveryBusy||!turnLedger?.pending().length||ui.temporary||ui.busy||document.hidden)return;
  clearTimeout(turnRecoveryTimer);
  turnRecoveryBusy=true;
  try {
    const status=await turnLedger.check(requestId=>request("/api/assistant/turn",{requestId,recover:true}));
    if(status.committed){
      await ensureBusinessDay(true).catch(()=>{});
      if(!ui.busy)renderWithDraftFocus();
      notify("查到上次发送的完成回执，没有重新发送。");
    }
    if(status.notFound)notify("上次有请求未查到完成回执，没有自动重发。");
    if(status.running&&retries>0)turnRecoveryTimer=setTimeout(()=>{void recoverAgentTurns(retries-1);},2600);
  } finally {turnRecoveryBusy=false;}
}
async function send(path, payload, { day = localDay(), intent = payload, onStart } = {}) {
  const fingerprint = `${path}|${JSON.stringify(intent)}`;
  if (!pending.has(fingerprint)) pending.set(fingerprint, { day, data: { ...payload, requestId: requestId() } });
  const attempt = pending.get(fingerprint);
  try {
    if(path==="/api/assistant")turnLedger?.start(attempt.data.requestId,{temporary:attempt.data.temporary===true});
    onStart?.(attempt.data.requestId);
    const result = await request(path, attempt.data, attempt.day);
    if(path==="/api/assistant")turnLedger?.finish(attempt.data.requestId);
    pending.delete(fingerprint);
    return result;
  } catch (error) {
    const uncertain=error instanceof TypeError||!!error.retryable;
    if(path==="/api/assistant")turnLedger?.finish(attempt.data.requestId,{uncertain});
    if (!uncertain) pending.delete(fingerprint);
    throw error;
  }
}

function assign(result) {
  if (result.state && (!ui.state || !(result.state.version < ui.state.version))) ui.state = result.state;
  if (ui.category && !categoryFor(ui.category)) ui.category = "";
  if (!ui.state?.categories?.length) ui.managingCategories = false;
  if (result.models) {
    if (ui.models?.connectionId !== result.models.connectionId) ui.chatFailure="";
    if (ui.shareSchedule && (ui.models.connectionId!==result.models.connectionId ||
        ["id","model","base"].some(key=>ui.models.selected[key]!==result.models.selected[key]))) ui.shareSchedule=false;
    ui.models = result.models;
  }
  if (result.admin) ui.admin = result.admin;
  if (result.tools) ui.tools = result.tools;
  experience.preferences?.(ui.state?.settings);
  experience.setTheme(ui.state?.settings.theme || "time");
}

let workspaceRead;
let renderedDay;
let renderedVersion;
let renderedModels;
async function ensureBusinessDay(force = false) {
  const day = localDay();
  if (force || ui.state?.day !== day) {
    if (workspaceRead?.day !== day) {
      const query = { day, promise: request("/api/state", undefined, day) };
      workspaceRead = query;
      const clear = () => { if (workspaceRead === query) workspaceRead = undefined; };
      query.promise.then(clear, clear);
    }
    const result = await workspaceRead.promise;
    if (day !== localDay()) return ensureBusinessDay(force);
    assign(result);
  }
  updateDefaultDates(day);
  return day;
}

function updateDefaultDates(day) {
  for (const field of dialog.querySelectorAll("[data-date-offset]")) {
    const date = plusDays(day, Number(field.dataset.dateOffset));
    if (field.value !== date) field.value = date;
  }
  if (ui.dialog === "habitDay" && ui.dialogData.today && ui.dialogData.date !== day) {
    ui.dialogData.date = day;
    dialog.querySelector(".dialog-heading p").textContent = `${md(day)} · ${ui.dialogData.habit.title}`;
    dialog.querySelectorAll("[data-status]").forEach(el => el.setAttribute("aria-pressed", el.dataset.status === "missing"));
  }
}

async function refreshVisibleWorkspace() {
  if (!ui.state || ui.busy || document.hidden) return;
  try {
    await ensureBusinessDay(Boolean(window.rixuPreview));
    if (!ui.busy && (ui.state.day !== renderedDay || ui.state.version !== renderedVersion || ui.models !== renderedModels)) renderWithDraftFocus();
    void recoverAgentTurns();
  } catch (error) {
    if (!ui.busy) notify(error.message, true);
  }
}

async function applyMutationResponse(result) {
  assign(result);
  if (ui.state.day !== localDay()) {
    // A committed operation keeps its receipt even when refreshing today's view fails.
    await ensureBusinessDay().catch(() => {});
  }
}

async function action(type, payload = {}) {
  const { day, ...fields } = payload;
  const before = ui.state;
  const response = await send("/api/action", { ...payload, type }, { day, intent: { ...fields, type } });
  await applyMutationResponse(response);
  const win = ["task.toggle", "goal.mark", "proposal.decide"].includes(type) && !payload.dismiss
    ? experience.completion(before, ui.state) : null;
  if (win || type.endsWith(".save") || type === "focus.start" || type === "habit.record") experience.haptic("confirm");
  if (win) {
    const origin = ui.origin;
    requestAnimationFrame(() => {
      if (win.taskId) app.querySelector(`[data-entry="${CSS.escape(win.taskId)}"]`)?.classList.add("just-checked");
      if (ui.state.settings.confetti !== false) experience.effects.celebrate(scenes.name(), origin, win.big);
    });
  }
  if (win?.message) notify(win.message);
  else if (response.result.notice && !(type==="ledger.import"&&currentPage()==="assistant") &&
      (!win || !win.taskId || ui.state.settings.confetti === false || experience.effects.reduced())) notify(response.result.notice);
  else if (win) {
    toast.className = "toast";
    toast.textContent = response.result.notice || "已完成";
  }
  return response.result;
}

let toastTimer;
function notify(message, error = false) {
  toast.textContent = message;
  toast.className = `toast shown${error ? " toast-error" : ""}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = "toast"; }, error || message.length > 16 ? 3600 : 2100);
}

function navigation(page) {
  if (!scenes.classic()) return scenes.nav(page);
  const item = ([id, label, symbol]) => `<a href="${pageHref(id)}" class="nav-item ${id === page ? "active" : ""}" ${id === page ? 'aria-current="page"' : ""}>${icon(symbol)}<span>${label}</span></a>`;
  return `<aside class="sidebar">
    <a class="brand" href="${pageHref("today")}" aria-label="日序今日页"><span class="brand-mark" aria-hidden="true"></span><span>日序</span></a>
    <nav class="workspace-nav" aria-label="工作区">${workspaceNav.filter(([id]) => id !== "notes" || supportsNotes()).map(item).join("")}</nav>
    <nav class="system-nav" aria-label="工作区设置">${systemNav.map(item).join("")}</nav>
    <div class="sidebar-footer"><span class="avatar" aria-hidden="true">日</span><div><strong>我的工作区</strong><span>${android ? "安卓应用" : window.rixuPreview ? "独立体验" : "本地运行"}</span></div></div>
  </aside>
  <nav class="mobile-nav" aria-label="底部导航">${["today", "tasks", "assistant", "ledger", "settings"].map((id) => item(
    [...workspaceNav, ...systemNav].find(([entry]) => entry === id)
  )).join("")}</nav>`;
}

function button(label, command, symbol, className = "button button-soft", attrs = "") {
  return `<button class="${className}" type="button" data-action="${command}" ${attrs}>${symbol ? icon(symbol) : ""}<span>${label}</span></button>`;
}

function header(title, description, actions = "", overview = false) {
  const day = overview ? scenes.day() : ui.state.day;
  const weekday = new Intl.DateTimeFormat("zh-CN", { weekday: "long" }).format(new Date(`${day}T12:00:00`));
  const theme = overview ? scenes.switcher() : "";
  return `<header class="page-header${overview ? " journal-header" : ""}">
    <div>
      ${overview ? `<h1><span class="sr-only">${title}，</span><button class="date-open" type="button" data-calendar><time datetime="${day}">${md(day)}</time>${icon("down")}</button></h1>
        <p class="page-date">${weekday}</p>` : `<h1>${title}</h1>`}
      ${description ? `<p>${description}</p>` : ""}
    </div>
    ${actions || theme ? `<div class="header-actions">${theme}${actions}</div>` : ""}
  </header>`;
}

function categoryFor(id) {
  return ui.state.categories.find((item) => item.id === id);
}

function categoryPill(id) {
  const category = categoryFor(id);
  return category ? `<span class="badge tone-${h(category.tone)}"><i></i>${h(category.name)}</span>` : "";
}

function nextTask() {
  const options = ui.state.tasks.filter((item) => !item.done && !item.fixed && item.date <= ui.state.day);
  return options.find((item) => item.id === ui.state.nextId) || options[0] || null;
}

function hero(tasks) {
  const focus = ui.state.focus;
  const focusedTask = focus && ui.state.tasks.find((item) => item.id === focus.taskId);
  const task = focusedTask || nextTask() || tasks.filter((item) => item.fixed && !item.done)
    .sort((a, b) => (a.time || "24:00").localeCompare(b.time || "24:00"))[0];
  if (!task) return `<section class="hero" aria-labelledby="hero-title"><div class="hero-content">
    <h2 id="hero-title">${tasks.length ? "今天的待办已清" : "今天还没有待办"}</h2>
    <p>${tasks.length ? "有新想法时，随手记一件事。" : "先记下一件今天想做的事。"}</p>
    <div class="hero-actions">${button("新建任务", "new-task", "add", "button hero-button")}</div>
  </div></section>`;
  const attr = `data-id="${h(task.id)}"`;
  const fixed = task.fixed && !focusedTask;
  let timeLabel = "今日下一步";
  if (focusedTask) timeLabel = focus.paused ? "专注已暂停" : "正在专注";
  if (fixed) timeLabel = "今日固定安排";
  const detail = fixed ? task.time : categoryFor(task.categoryId)?.name;
  const step = task.step?.trim()===task.title.trim() ? "" : task.step || (fixed || focusedTask ? "" : "先花几分钟做一个可以马上开始的小步骤。");
  return `<section class="hero" aria-labelledby="hero-title"><div class="hero-content">
    <h2 id="hero-title">${h(task.title)}</h2>
    <div class="hero-status">${icon("clock")}<span ${focusedTask?"data-status":""}>${timeLabel}</span>${detail ? `<span class="hero-separator" aria-hidden="true"></span><span>${h(detail)}</span>` : ""}</div>
    ${step ? `<p>${h(step)}</p>` : ""}
    <div class="hero-actions${focusedTask?" hero-countdown":""}">
      ${focusedTask ? `<div class="hero-clock"><span class="timer" data-timer role="timer" aria-label="剩余专注时间">${experience.focusClock(experience.remainingMs(focus))}</span>
        <span>共 ${Math.round(focus.durationMs/60000) || experience.taskFocusMinutes(task)} 分钟</span></div>
        ${button(focus.paused ? "继续" : "暂停", focus.paused ? "focus-resume" : "focus-pause", focus.paused ? "play" : "pause", "button hero-button", "data-focus-control")}
        ${button("完成", "task-complete", "check", "button hero-ghost", attr)}
        ${button("结束", "focus-stop", "stop", "button hero-ghost", 'aria-label="结束专注，保留待办"')}
      ` : fixed ? button("查看任务", "edit-task", "arrow", "button hero-button", attr)
        : `${button(`开始 ${experience.taskFocusMinutes(task)} 分钟`, "focus-start", "play", "button hero-button", attr)}
        ${button("换一件", "next-task", "", "button hero-ghost", attr)}`}
    </div>
  </div></section>`;
}

function progressBar(value, label = "完成进度") {
  return `<div class="progress-bar" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}"><span style="--progress:${value}%"></span></div>`;
}

function todayProgress(tasks) {
  const done = tasks.filter((item) => item.done).length;
  const total = tasks.length;
  const value = percent(done, total);
  const scheduled = tasks.filter((item) => item.time && !item.done).reduce((sum, item) => sum + item.slotMinutes, 0);
  const units = scheduled >= 60 ? `${Math.floor(scheduled / 60)} 小时 ${scheduled % 60} 分` : `${scheduled} 分钟`;
  return `<section class="card summary-card">
    <div class="card-heading"><h2>今日进度</h2>${icon("tasks")}</div>
    <div class="summary-body">
      <strong class="summary-number">${done}<small> / ${total}</small></strong><span>已完成任务</span>
    </div>
    ${progressBar(value, "今日待办完成进度")}
    <div class="summary-foot"><span>待做已排时长</span><strong>${units}</strong></div>
  </section>`;
}

function smallGoal(goal) {
  if (!goal) return `<section class="card small-card"><div class="card-heading"><h2>长期计划</h2></div><p>设一个逐步能完成的目标。</p>${button("新建计划", "goal-new", "add")}</section>`;
  return `<section class="card small-card">
    <div class="card-heading"><h2>长期计划</h2><a href="#goals" aria-label="查看长期计划">${icon("arrow")}</a></div>
    <div class="small-goal-line"><span class="feature-icon tone-sand">${icon("book")}</span><div><strong>${h(goal.title)}</strong><p>${goal.progress.done} / ${goal.progress.total} 个里程碑</p></div></div>
    ${progressBar(percent(goal.progress.done, goal.progress.total))}
    ${goal.reward ? `<div class="reward-line"><span>奖励</span><span>${h(goal.reward)}</span></div>` : ""}
  </section>`;
}

function habitDays(habit, summary, interactive = false) {
  const labels = ["一", "二", "三", "四", "五", "六", "日"];
  const statuses = { clear: "未发生", occurred: "有发生", missing: "未记录", paused: "暂停", inactive: "未开始", future: "未来" };
  return `<div class="habit-days">${summary.days.map(({ date, status }, index) => {
    const mark = experience.habitSymbol(status);
    const tag = interactive && ["clear", "occurred", "missing"].includes(status) ? "button" : "span";
    const attrs = tag === "button" ? `type="button" data-action="habit-day" data-id="${h(habit.id)}" data-date="${date}"` : "";
    return `<div class="habit-day"><small>${labels[index]}</small><${tag} class="day-dot day-${status} ${date === ui.state.day ? "is-current" : ""}" aria-label="${md(date)} ${statuses[status]}" title="${md(date)} ${statuses[status]}" ${attrs}>${mark}</${tag}></div>`;
  }).join("")}</div>`;
}

function smallHabit(habit) {
  if (!habit) return `<section class="card small-card"><div class="card-heading"><h2>习惯改善</h2></div><p>从一个想调整的行为开始。</p>${button("添加目标", "habit-new", "add")}</section>`;
  const summary = habit.summary;
  return `<section class="card small-card habit-preview">
    <div class="card-heading"><h2>习惯改善</h2><a href="#habits" aria-label="查看习惯改善">${icon("arrow")}</a></div>
    <strong class="habit-title">${h(habit.title)}</strong>
    <p>本周有发生 ${summary.occurred} / ${summary.maxDays} 天</p>
    ${habitDays(habit, summary, true)}
    ${button("记录今天", "habit-day", "", "button button-soft habit-record", `data-id="${h(habit.id)}" data-today ${disabled(summary.paused)}`)}
  </section>`;
}

function filterByCategory(tasks) {
  return tasks.filter((task) => !ui.category || task.categoryId === ui.category || categoryFor(task.categoryId)?.parent === ui.category);
}

function taskRows(tasks, agenda = false) {
  if (!tasks.length) return `<div class="empty"><span class="empty-icon">${icon("tasks")}</span><p>这里还没有待办。</p>${button("新建任务", "new-task", "add")}</div>`;
  const sorted = [...tasks].sort((a, b) => a.date.localeCompare(b.date) || (a.time || "99").localeCompare(b.time || "99"));
  const rows = sorted.map((item) => {
    const time = item.time || "待安排";
    const duration = item.fixed ? "固定时段" : `${item.slotMinutes} 分钟`;
    const details = agenda ? [duration] : [
      item.time ? icon("clock") + h(time) : time,
      duration,
    ];
    return `<div class="task-row ${item.done ? "is-complete" : ""}" data-row-key="${h(item.id)}">
    ${agenda ? `<span class="agenda-time">${h(time)}</span>` : ""}
    <button class="task-check" type="button" data-action="task-toggle" data-id="${h(item.id)}" aria-label="${item.done ? "撤销完成" : "标记完成"} ${h(item.title)}" aria-pressed="${item.done}">${item.done ? icon("check") : ""}</button>
    <button type="button" class="task-title" data-action="edit-task" data-id="${h(item.id)}">
      <strong>${h(item.title)}</strong>
      <span class="task-meta">${details.filter(Boolean).join(" · ")}</span>
    </button>
    ${categoryPill(item.categoryId)}
    ${agenda ? "" : `<button class="row-link" type="button" data-action="edit-task" data-id="${h(item.id)}" aria-label="编辑 ${h(item.title)}">${icon("arrow")}</button>`}
  </div>`;
  });
  return `<div class="task-list${agenda ? " agenda" : ""}">${rows.join("")}</div>`;
}

function categoryFilters(compact = false) {
  const available = ui.state.categories.filter((category) => !category.parent);
  const options = [{ id: "", name: "全部" }, ...available];
  if (compact) return `<select id="agenda-category" class="agenda-category" aria-label="按分类筛选">${options.map(({ id, name }) =>
    `<option value="${h(id)}" ${selected(ui.category === id)}>${id ? h(name) : "全部分类"}</option>`
  ).join("")}</select>`;
  return `<div class="filters" aria-label="按分类筛选">${options.map(({ id, name }) =>
    `<button type="button" data-action="filter-category" data-id="${h(id)}" aria-pressed="${ui.category === id}" class="chip ${ui.category === id ? "chip-active" : ""}">${h(name)}</button>`
  ).join("")}</div>`;
}

function todayView() {
  if (!scenes.classic()) return scenes.content();
  const tasks = ui.state.tasks.filter((item) => item.date === scenes.day());
  const today = scenes.day() === ui.state.day;
  const visibleTasks = filterByCategory(tasks);
  return `${header("今日计划", "", button("新建任务", "new-task", "add", "button button-soft"), true)}
    <div class="today-grid">
      <div class="primary-column">
        ${today ? hero(tasks) : button("回到今天", "choose-day", "today", "button button-soft", `data-date="${ui.state.day}"`)}
        <section class="todo-card agenda-section">
          <div class="list-heading"><h2>${today ? "今日" : "当日"}清单 <span>${visibleTasks.length}${ui.category ? ` / ${tasks.length}` : ""}</span></h2>
            <div class="agenda-controls">${categoryFilters(true)}${button("重新安排", "plan-open", "rearrange", "button button-plain")}</div></div>
          <div class="list-filters">${categoryFilters()}</div>
          ${tasks.length && !visibleTasks.length ? '<p class="empty">这个分类下没有今日待办。</p>' : taskRows(visibleTasks, true)}
          <a class="agenda-all" href="#tasks">查看全部清单 ${icon("arrow")}</a>
        </section>
        ${supportsNotes() ? `<section class="quick-note" aria-label="随心记">
          <button type="button" class="quick-note-capture" data-action="note-new">
            <span class="quick-note-mark">${icon("notes")}</span><span>随心记</span>
          </button>
          <a href="#notes" class="button button-plain">查看记录 ${icon("arrow")}</a>
        </section>` : ""}
        ${quickComposer()}
      </div>
      <aside class="secondary-column" aria-label="进度和习惯">
        ${today ? todayProgress(tasks) : ""}
        ${smallGoal(ui.state.goals[0])}
        ${smallHabit(ui.state.habits[0])}
      </aside>
    </div>`;
}

function quickComposer() {
  if (chatBlock()) return "";
  return `<form class="card quick-composer" data-form="quick-chat">
    <label for="quick-chat">${icon("assistant")}<span>问助手</span></label>
    <input id="quick-chat" name="text" type="text" maxlength="1000" required value="${h(ui.quickDraft)}" placeholder="例如：我只有 30 分钟，帮我重新安排">
    <button class="compact-send" type="submit" aria-label="发送给助手">${icon("send")}</button>
  </form>`;
}

const normalizeNoteSearch = (value) => value.normalize("NFKC").trim().toLowerCase();
const noteDate = (day) => day.slice(0, 4) === ui.state.day.slice(0, 4) ? md(day) : day;
const supportsNotes = () => Array.isArray(ui.state?.notes) && Array.isArray(ui.state.noteTopics);

function noteHeadline(note) {
  return note.title || note.text.trim().split(/[\r\n。！？!?]/u, 1)[0].trim() || note.text.trim();
}

function noteTopicFor(note) {
  return (ui.state.noteTopics ?? []).find(({ id }) => id === note.topicId);
}

function noteStatus(note) {
  if (note.archiveStatus === "pending") return noteArchiveFailures.has(note.id) ? "整理待重试" : "正在整理";
  return noteTopicFor(note)?.name ?? "待归档";
}

function noteResults() {
  const notes = ui.state.notes ?? [];
  const words = normalizeNoteSearch(ui.noteQuery).split(/\s+/u).filter(Boolean);
  const results = notes.filter((note) => {
    if (ui.noteTopic === "unfiled" && note.topicId) return false;
    if (ui.noteTopic && ui.noteTopic !== "unfiled" && note.topicId !== ui.noteTopic) return false;
    if (ui.noteTag && !note.tags.some((tag) => normalizeNoteSearch(tag) === ui.noteTag)) return false;
    const searchable = normalizeNoteSearch([note.title, note.text, ...note.tags].join("\n"));
    return words.every((word) => searchable.includes(word));
  }).sort((a, b) => b.createdAt - a.createdAt);
  if (!results.length) {
    if (notes.length) return `<div class="empty"><p>没有匹配的记录</p>${button("清除筛选", "notes-clear")}</div>`;
    return `<button type="button" data-action="note-new" class="first-note">
      <span>${icon("pencil")}记下第一个想法</span><i></i><i></i><i></i></button>`;
  }
  return `<ul class="note-list">${results.map((note) => {
    const topic = noteTopicFor(note);
    const headline = noteHeadline(note);
    const body = note.text.trim();
    const excerpt = body.startsWith(headline) ? body.slice(headline.length).replace(/^[\s。！？!?，,：:]+/u, "") : body;
    return `<li><button type="button" class="note-row" data-action="note-open" data-id="${h(note.id)}">
      <span class="note-row-content"><strong>${h(headline)}</strong>
        ${excerpt ? `<span class="note-excerpt">${h(excerpt)}</span>` : ""}
        <span class="note-row-meta"><span class="badge ${topic ? `tone-${h(topic.tone)}` : "note-unfiled"}">${h(noteStatus(note))}</span>
          <time datetime="${h(note.day)}">${h(noteDate(note.day))}</time></span></span>
      ${icon("arrow")}</button></li>`;
  }).join("")}</ul>`;
}

function notesView() {
  if (!supportsNotes()) return `${header("随心记")}<section class="card empty"><p>随心记需要 v0.4.0 工作区。</p></section>`;
  const topics = ui.state.noteTopics;
  const tags = new Map(ui.state.notes.flatMap((note) => note.tags.map((tag) => [normalizeNoteSearch(tag), tag])));
  if (ui.noteTag && !tags.has(ui.noteTag)) ui.noteTag = "";
  const filters = [["", "全部主题"], ["unfiled", "待归档"], ...topics.map(({ id, name }) => [id, name])];
  return `${header("随心记", "", button("新建主题", "note-topic-new", "", "button button-soft") +
    button("记一句", "note-new", "add", "button button-primary contextual"))}
    <div class="notes-layout ${ui.state.notes.length ? "" : "no-notes"}">
      <section class="notes-filters" aria-label="查找记录" ${ui.state.notes.length ? "" : "hidden"}>
        <div class="notes-controls">
          <input type="search" id="note-query" aria-label="搜索记录" maxlength="120" value="${h(ui.noteQuery)}" placeholder="搜索正文、标题或标签">
          <select id="note-topic" aria-label="主题筛选">${filters.map(([id, name]) =>
            `<option value="${h(id)}" ${selected(ui.noteTopic === id)}>${h(name)}</option>`).join("")}</select>
          <select id="note-tag" aria-label="标签筛选"><option value="">全部标签</option>
            ${[...tags].sort((a, b) => a[1].localeCompare(b[1], "zh-CN")).map(([key, label]) =>
              `<option value="${h(key)}" ${selected(ui.noteTag === key)}>${h(label)}</option>`).join("")}</select>
        </div>
      </section>
      <section class="notes-results" id="notes-results" aria-label="记录列表">${noteResults()}</section>
    </div>`;
}

function updateNoteResults() {
  const list = document.querySelector("#notes-results");
  if (list) list.innerHTML = noteResults();
}

const noteArchiveJobs = new Set();
const noteArchiveFailures = new Set();

function scheduleNoteArchives() {
  for (const note of ui.state.notes ?? []) {
    if (noteArchiveJobs.size >= 2) break;
    if (note.archiveStatus !== "pending" || noteArchiveJobs.has(note.id) || noteArchiveFailures.has(note.id)) continue;
    noteArchiveJobs.add(note.id);
    void sortNote(note);
  }
}

async function sortNote(note) {
  try {
    const reply = await request("/api/notes/archive", { id: note.id, version: note.version });
    await applyMutationResponse(reply);
  } catch {
    noteArchiveFailures.add(note.id);
  } finally {
    noteArchiveJobs.delete(note.id);
    if (!ui.busy && currentPage() === "notes") renderWithDraftFocus();
    updateNoteDetail();
    scheduleNoteArchives();
  }
}

function taskCategories() {
  const { categories, tasks } = ui.state;
  const editing = ui.managingCategories;
  const roots = categories.filter(c => !c.parent);
  const children = parent => categories.filter(c => c.parent === parent);
  const row = item => `<div class="category-row${item.parent ? " child" : ""}">
    ${categoryPill(item.id)}<small>${tasks.filter(task => task.categoryId === item.id).length} 项</small>
    <button type="button" class="category-trash" aria-label="删除分类「${h(item.name)}」" data-action="category-delete" data-id="${h(item.id)}">${icon("chatTrash")}</button>
  </div>`;
  return `<div class="card small-card category-index">
    <div class="card-heading"><h2>分类</h2><div class="category-actions">
      ${categories.length ? button(editing ? "完成" : "管理", "category-manage", editing ? "check" : "", "button button-plain", `aria-pressed="${!!editing}"`) : ""}
      ${button("新建分类", "category-add", "add", "button button-plain")}
    </div></div>
    ${editing ? `<div class="category-rows">${roots.map(item => row(item) + children(item.id).map(row).join("")).join("")}</div>` :
      `<div class="dimension-list">${roots.map(item =>
        `<div>${categoryPill(item.id)}${children(item.id).map(child => `<small>${h(child.name)}</small>`).join("")}</div>`).join("") || "<small>还没有分类</small>"}</div>`}
  </div>`;
}

function revealCategoryManager() {
  const card = app.querySelector(".category-index");
  if (!card || !ui.managingCategories) return;
  card.scrollIntoView({ block:card.offsetHeight > innerHeight - 120 ? "start" : "nearest",
    behavior:experience.effects.reduced() ? "instant" : "smooth" });
}

function categoryDeleteDialog(item) {
  const children = ui.state.categories.filter(c => c.parent === item.id);
  const count = ui.state.tasks.filter(task => task.categoryId === item.id).length;
  const details = [count ? `该分类下的 ${count} 项任务会移到所选位置。` : "没有需要转移的任务。"];
  if (children.length) {
    details.push(`${children.length} 个子分类将升为一级，里面的任务保持不变。`);
    if (children.some(c => ui.state.categories.some(root => !root.parent && root.id !== item.id && root.name === c.name))) {
      details.push("遇到同名分类会自动加上序号。");
    }
  }
  return sheet(`删除「${h(item.name)}」？`, details.join(""), form("category-delete",
    count ? selectField("将任务移至", "targetId", categoryOptions().filter(([id]) => id !== item.id), item.parent) : "",
    "确认删除"));
}

function tasksView() {
  const items = filterByCategory(ui.state.tasks);
  const finished = items.filter(task => task.done).length;
  const tabs = [["all", "全部", items.length], ["open", "待做", items.length - finished], ["done", "已完成", finished]];
  const tasks = items.filter(item => ui.taskView === "done" ? item.done : ui.taskView === "open" ? !item.done : true);
  const days = new Map();
  for (const item of tasks) {
    if (!days.has(item.date)) days.set(item.date, []);
    days.get(item.date).push(item);
  }
  const dateLabel = day => day === ui.state.day ? "今天" : day === plusDays(ui.state.day, 1) ? "明天" :
    day === plusDays(ui.state.day, -1) ? "昨天" : "星期" + "日一二三四五六"[new Date(day + "T12:00:00").getDay()];
  const category = `<label class="category-menu">${icon("filter")}${categoryFilters(true)}${icon("down")}</label>`;
  return `${header("清单", "", category + button("新建任务", "new-task", "add", "button button-primary contextual"))}
    <div class="content-grid task-workspace">
      <section>
        <div class="segments task-segments" role="group" aria-label="任务状态">
          ${tabs.map(([id, label, n]) => `<button type="button" data-action="task-view" data-id="${id}" aria-pressed="${ui.taskView === id}">${label}<span>${n}</span></button>`).join("")}
        </div>
        ${[...days.keys()].sort().map(day => `<section class="dated-list">
          <h2><span>${dateLabel(day)}</span><time datetime="${day}">${day.slice(0,4) !== ui.state.day.slice(0,4) ? day.slice(0,4)+"年" : ""}${md(day)}</time></h2>
          <div class="card todo-card">${taskRows(days.get(day))}</div></section>`).join("") ||
          `<div class="empty">${icon("tasks")}<p>${ui.taskView === "done" ? "还没有完成的任务" : ui.taskView === "open" ? "没有待做的任务" : "还没有任务"}</p>
            ${button(ui.category ? "查看全部分类" : "新建任务", ui.category ? "filter-category" : "new-task", ui.category ? "layers" : "add", "button button-soft", 'data-id=""')}</div>`}
      </section>
      <aside class="list-sidebar">
        <nav class="task-links" aria-label="计划和习惯">
          <a href="#goals">${icon("goals")}长期计划${icon("arrow")}</a>
          <a href="#habits">${icon("habits")}习惯改善${icon("arrow")}</a>
        </nav>
        ${taskCategories()}
      </aside>
    </div>`;
}

function goalsView() {
  return `${header("长期计划", "", button("新建计划", "goal-new", "add", "button button-primary"))}
  <div class="card-grid">${ui.state.goals.map((goal) => {
    const progress = goal.progress;
    return `<section class="card feature-card">
      <div class="feature-title"><h2>${h(goal.title)}</h2>
        ${button("编辑", "goal-edit", "pencil", "button button-plain", `data-id="${h(goal.id)}"`)}</div>
      <div class="feature-detail"><span>${icon("today")}${md(goal.date)}前</span><span>${progress.done} / ${progress.total} 个里程碑</span></div>
      ${progressBar(percent(progress.done, progress.total))}
      <div class="milestone-list">${progress.milestones.map((mark) => `<div class="milestone">
        <button type="button" class="task-check ${mark.done ? "marked" : ""}" data-action="goal-mark" data-id="${h(goal.id)}" data-mark="${h(mark.id)}" aria-pressed="${mark.done}" aria-label="${mark.done ? "撤销完成" : "完成"} ${h(mark.title)}" ${disabled(mark.taskId)}>${mark.done ? icon("check") : ""}</button>
        <div><strong>${h(mark.title)}</strong>${mark.taskId ? `<small>${mark.missing ? "关联任务已不存在" : "随关联待办更新"}</small>` : ""}</div>
        ${mark.taskId && !mark.missing ? button("查看待办", "edit-task", "arrow", "button button-plain", `data-id="${h(mark.taskId)}"`) : ""}
      </div>`).join("")}</div>
      ${goal.reward ? `<div class="reward-box"><div><small>${goal.fulfilledAt ? "已兑现" : progress.achieved ? "可兑现的奖励" : "达成后奖励"}</small><strong>${h(goal.reward)}</strong></div>
        ${progress.achieved && !goal.fulfilledAt ? button("标记已兑现", "goal-reward", "check", "button button-primary", `data-id="${h(goal.id)}"`) : ""}</div>` : ""}
    </section>`;
  }).join("") || `<section class="card empty"><p>还没有长期计划。</p>${button("新建计划", "goal-new", "add")}</section>`}</div>`;
}

function habitsView() {
  return `${header("习惯改善", "", button("添加目标", "habit-new", "add", "button button-primary"))}
    ${ui.state.habits.length ? `<div class="week-picker segments" role="group" aria-label="选择周">
      ${[[-1, "上周"], [0, "本周"]].map(([n,label]) => `<button type="button" data-action="habit-week" data-id="${n}" aria-pressed="${ui.habitWeek === n}">${label}</button>`).join("")}</div>` : ""}
    <div class="card-grid">${ui.state.habits.map((habit) => {
      const summary = ui.habitWeek === -1 ? habit.lastWeek : habit.summary;
      const paused = habit.nextPause?.paused ?? habit.summary.paused;
      return `<section class="card feature-card">
        <div class="feature-title"><h2>${h(habit.title)}</h2>
          ${button("编辑", "habit-edit", "pencil", "button button-plain", `data-id="${h(habit.id)}"`)}</div>
        <div class="feature-detail"><span>${summary.maxDays === 0 ? "停止目标" : `每周最多 ${summary.maxDays} 天`}</span><span>${h(summary.status)}</span></div>
        ${habitDays(habit, summary, true)}
        <div class="habit-key"><span>${experience.habitSymbol("clear")}未发生</span><span>${experience.habitSymbol("occurred")}有发生</span></div>
        <div class="habit-stats"><div><strong>${summary.occurred}</strong><span>发生天数</span></div>
          <div><strong>${summary.recorded} / ${summary.eligible}</strong><span>已记录 / 适用日</span></div></div>
        ${habit.alternative ? `<div class="reward-box"><div><small>替代动作</small><strong>${h(habit.alternative)}</strong></div>
          ${button("加到清单", "habit-task", "add", "button button-soft", `data-id="${h(habit.id)}"`)}</div>` : ""}
        ${habit.nextPause ? `<p class="detail-line">${md(habit.nextPause.date)}起${habit.nextPause.paused ? "暂停" : "恢复"}。</p>` : ""}
        <div class="button-row">
          ${button("记录今天", "habit-day", "check", "button button-primary", `data-id="${h(habit.id)}" data-today ${disabled(habit.summary.paused)}`)}
          ${button(paused ? "继续记录" : "暂停记录", "habit-pause", "", "button button-soft", `data-id="${h(habit.id)}" data-paused="${paused}"`)}
        </div>
      </section>`;
    }).join("") || `<section class="card empty"><p>添加一个想减少或停止的行为。</p>${button("添加目标", "habit-new", "add")}</section>`}</div>`;
}

function ledgerView() {
  return cash.view();
}

function metric(label, number, className = "") {
  return `<section class="card metric"><span>${label}</span><strong class="${className}">${number}</strong></section>`;
}

const proposalRenderers = {
  plan: (data) => `<h3>可用 ${data.minutes} 分钟的安排</h3>
    <div class="proposal-rows">${data.changes.map((part) => `<div><strong>${h(part.title)}</strong>
      <span>${part.before ? `${h(part.before)} → ` : ""}${h(part.time)} · ${part.minutes} 分钟${part.part ? " · 第一小步" : ""}${part.overdue ? " · 补做" : ""}</span></div>`).join("")}</div>`,
  ledger: (data) => `<h3>${h(data.title)}</h3><p>${data.direction === "income" ? "收入" : "支出"} · ${money(data.cents)} · ${md(data.date)} · ${h(data.category)}</p>
    ${data.duplicate ? `<p class="note">可能重复 · ${h(data.duplicate)}</p>` : ""}`,
  task: (data) => `<h3>${h(data.title)}</h3><p>待办 · ${md(data.date)} ${h(data.time||"")} · ${data.duration||15} 分钟</p>${data.step?`<p>第一步　${h(data.step)}</p>`:""}`,
  "task-status": (data) => `<h3>${h(data.title)}</h3><p>${data.done ? "标记为完成" : "恢复为待做"}</p>`,
  focus: (data) => `<h3>${h(data.title)}</h3><p>专注 ${data.minutes} 分钟</p>`,
  goal: (data) => `<h3>${h(data.title)}</h3><p>${data.milestones.length} 个里程碑 · ${md(data.date)}完成</p>
    <ol class="goal-preview-steps">${data.milestones.map(mark=>`<li>${h(mark.title)}</li>`).join("")}</ol>`,
  habit: (data) => `<h3>${h(data.title)}</h3><p>${data.maxDays ? `每周最多 ${data.maxDays} 天` : "停止目标"}</p>`,
  memory: (data) => `<h3>长期记忆</h3><p>${h(data.content || "已按选择的范围保存")}</p>`,
};

function proposalContent(proposal, compact = false) {
  const { data, status, type } = proposal;
  const html = (proposalRenderers[type] || (() => ""))(data);
  if (!compact) return html;
  const label = status === "applied" ? "已应用" : status === "dismissed" ? "已关闭" : "待确认";
  return `<article class="proposal-card"${type==="ledger"?" data-private-ledger":""}><div class="proposal-caption">${icon(status === "applied" ? "check" : "assistant")}${label}</div>${html}
    ${status === "pending" ? button("查看并确认", "proposal-open", "arrow", "button button-soft", `data-id="${h(proposal.id)}"`) : ""}
    ${status === "applied" && type === "goal" ? `<a class="button button-soft" href="#goals">前往长期计划 ${icon("arrow")}</a>` : ""}
  </article>`;
}

function activeThread() {
  if (ui.state.settings.draftId) return;
  return ui.state.threads?.find((item) => item.id === ui.state.settings.threadId && item.roleId === ui.state.settings.roleId) ||
    (ui.state.threads || []).filter((item) => item.roleId === ui.state.settings.roleId).sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

const toolIcons = {
  "文件":"ledger",
  "日程与待办": "today", "账本": "ledger", "计划与奖励": "goals", "习惯改善": "habits", "复盘与记忆": "assistant",
};
const traceLabels = { read: "已读取", draft: "待确认", applied: "已应用", clarify: "需补充", permission: "需授权", temporary: "常规对话可用" };

function resultTrace(traces) {
  if (!traces?.length) return "";
  return `<div class="run-log">${traces.map(t=>{
    const detail=!!(t.rows?.length || t.page && Object.hasOwn(pages,t.page) || t.status==="permission");
    const heading=`${icon(t.status==="permission"?"lock":t.status==="read"||t.status==="applied"?"check":t.status==="draft"?"chatNew":"info")}
      <span>${h(t.label)}</span><small>${t.id==="bills.prepare"&&t.status==="clarify"?"本机工具":h(traceLabels[t.status] || "")}</small>`;
    if(!detail) return `<div class="run-step">${heading}</div>`;
    return `<details class="run-tool" ${t.rows?.length && !t.inline || t.status==="permission"?"open":""}>
      <summary class="run-step">${heading}${icon("arrow")}</summary>
      <div class="run-data">
      ${(t.rows||[]).map(row=>`<div><span>${h(row.label)}</span><small>${h(row.detail)}</small></div>`).join("")}
      ${t.status==="permission"?button("查看读取权限","assistant-tools","arrow","button button-plain",'data-panel="tools"'):""}
      ${t.date ? button("查看当天日程","chat-date","today","button button-plain",`data-date="${h(t.date)}"`)
        :t.page && Object.hasOwn(pages,t.page)?`<a href="#${h(t.page)}">前往${pages[t.page]} ${icon("arrow")}</a>`:""}
      </div></details>`;
  }).join("")}</div>`;
}

function memoryScope(item) {
  return item.scope === "shared" ? "所有角色共享" : ui.state.roles.find((role) => role.id === item.roleId)?.name || "当前角色";
}

function memorySources(message, role, thread) {
  if (!ui.state.settings.memoryEnabled || ui.temporary || thread?.useMemory === false) return "";
  const keys = message.memoryIds || (message.memoryId ? [message.memoryId] : []);
  const items = keys.map((id) => ui.state.memories.find((item) => item.id === id && (item.scope === "shared" || item.roleId === role.id))).filter(Boolean);
  if (!items.length) return "";
  return `<details class="memory-sources">
    <summary>${icon("book")}<span>记忆来源 · ${items.length} 条</span></summary>
    <div>${items.map((item) => `<section><p>${h(item.content)}</p><small>${h(memoryScope(item))}</small>
      ${button("查看或编辑", "memory-edit", "", "button button-plain", `data-id="${h(item.id)}"`)}</section>`).join("")}</div>
  </details>`;
}

function chatMessage(item, role, thread) {
  const agent = item.who === "assistant";
  const canAdd=chat.excerpts?.canAdd(item,thread);
  const source = !item.model || item.model==="本地助手" ? "历史记录" : item.model;
  return `<div class="message ${agent ? "message-agent" : "message-user"}"${item.trace?.some(t=>t.id?.startsWith("ledger."))?" data-private-ledger":""}>
    <div class="message-body">
      <span class="sr-only">${agent ? h(role.name) : "我"}</span>
      ${resultTrace(item.trace)}
      ${!agent ? chat.excerpts?.sent(item.references)||"" : ""}
      ${item.text?`<div class="bubble" ${canAdd?`data-excerpt="${h(item.id)}"`:""} ${agent?`data-reply="${h(item.text)}"`:""}>${agent?chat.format(item.text,documents?.files(item)):h(item.text)}</div>`:""}
      ${documents?.cards(item)||""}
      ${agent&&item.trace?.some(t=>t.id==="bills.prepare"&&t.status==="clarify")&&!ui.temporary?documents?.billButton()||"":""}
      ${(item.proposalIds || []).map((id) => ui.state.proposals.find((candidate) => candidate.id === id)).filter(Boolean)
        .map((proposal) => proposalContent(proposal, true)).join("")}
      ${memorySources(item, role, thread)}
      ${usagePanel?.message(item.usage,item.contextInfo)||''}
      ${agent ? `<div class="chat-response-actions">${chatButton("复制回复", "chat-copy", "chatCopy")}${item.text?`<button type="button" class="chat-button" data-doc="reply" aria-label="预览回复" title="预览回复">${icon("book")}</button>`:""}${canAdd?chatButton("添加到对话","chat-quote","chatQuote",`data-id="${h(item.id)}"`):""}<small>${h(source)}</small></div>` : ""}
    </div>
  </div>`;
}

function toolMenu() {
  const groups = new Map();
  for (const tool of ui.tools) {
    if (!groups.has(tool.group)) groups.set(tool.group, []);
    groups.get(tool.group).push(tool);
  }
  const describe = (tool) => ui.temporary && tool.effect === "confirm" ? "常规对话可用" :
    tool.scope && !ui.state.settings.toolAccess?.[tool.scope] ? "需授权" : tool.effect === "confirm" ? "确认后应用" : "只读";
  return `<div class="tool-menu">${[...groups].map(([group, tools], index) => `<details class="tool-group"
    ${index === 0 || tools.some((tool) => tool.id === ui.toolId) ? "open" : ""}>
    <summary>${icon(toolIcons[group] || "tasks")}<strong>${h(group)}</strong><span>${tools.length}</span>${icon("arrow")}</summary>
    <div>${tools.map((tool) => `<button type="button" class="tool-choice" data-action="chat-tool" data-id="${h(tool.id)}"
      ${disabled(ui.temporary && tool.effect !== "read")}><span>${h(tool.label)}</span><small>${describe(tool)}</small></button>`).join("")}</div>
  </details>`).join("")}</div>
    <div class="assistant-permissions">
      <h3>本地读取权限</h3>
      ${switchRow("账本汇总", "允许查看月度收支。", "tool-ledger", ui.state.settings.toolAccess?.ledger)}
      ${switchRow("习惯记录", "允许回顾和安排替代动作。", "tool-habits", ui.state.settings.toolAccess?.habits)}
    </div>`;
}

function memoryMenu(role, thread) {
  const entries = ui.state.memories.filter((item) => item.scope === "shared" || item.roleId === role.id);
  if (ui.temporary) return `<div class="assistant-panel-body"><p class="assistant-panel-note">临时对话只保留在当前页面，不引用长期记忆。</p></div>`;
  return `<div class="assistant-panel-body">
    ${switchRow("长期记忆", "只引用本角色或共享的记忆。", "memoryEnabled", ui.state.settings.memoryEnabled)}
    ${thread ? switchRow("本会话引用", "可单独暂停这段对话的记忆。", "thread-memory", thread.useMemory !== false, disabled(!ui.state.settings.memoryEnabled)) : ""}
    <div class="memory-menu-head"><strong>可用记忆</strong>${button("添加", "memory-add", "add", "button button-plain", disabled(!ui.state.settings.memoryEnabled))}</div>
    ${entries.length ? `<div class="assistant-memories">${entries.map((item) => `<section>
      <small>${h(memoryScope(item))} · ${h(memoryKinds[item.kind] || "偏好")}</small>
      <p>${h(item.content)}</p>
      <div>${button("编辑", "memory-edit", "", "button button-plain", `data-id="${h(item.id)}"`)}
        ${button("放入输入框", "memory-insert", "", "button button-plain", `data-id="${h(item.id)}"`)}</div>
    </section>`).join("")}</div>` : `<p class="assistant-panel-note">可以说「记住我喜欢 15 分钟的专注」，核对后再保存。</p>`}
  </div>`;
}

const memoryKinds = { preference: "偏好", routine: "做事节奏", goal: "目标" };

function assistantPanel() {
  const role = ui.state.roles.find((item) => item.id === ui.state.settings.roleId);
  return `<div class="assistant-panel-tabs">
      <button type="button" data-action="assistant-panel" data-id="tools" aria-pressed="${ui.panel === "tools"}">${icon("tasks")}工具 <small>${ui.tools.length}</small></button>
      <button type="button" data-action="assistant-panel" data-id="memory" aria-pressed="${ui.panel === "memory"}">${icon("book")}记忆</button>
    </div>
    ${ui.panel === "tools" ? documents?.entry()||"" : ""}
    ${ui.panel === "tools" ? toolMenu() : memoryMenu(role, activeThread())}`;
}

function chatButton(label, action, symbol, attributes = "") {
  return `<button type="button" class="chat-button" aria-label="${h(label)}" title="${h(label)}"
    data-action="${action}" ${attributes}>${icon(symbol)}</button>`;
}

function chatBlock() {
  if (!ui.state.flags.assistant) return "助手已暂停";
  if (ui.models.standalone) return "离线预览不支持对话";
  if (globalThis.navigator?.onLine===false || ui.models.offline || ui.chatFailure==="offline") return "当前离线，暂时无法对话";
  if (ui.models.error || ui.chatFailure==="failure") return "暂时无法连接模型";
  if (ui.models.selected.id==="local" || ui.chatFailure==="unconfigured") return "连接模型后即可对话";
  return "";
}

function manualChatActions() {
  const canConnect=ui.state.flags.assistant && !ui.models.standalone;
  const retry=canConnect && (ui.chatFailure || ui.models.offline || ui.models.error || globalThis.navigator?.onLine===false);
  return `<div class="manual-chat-actions">
    ${button("新建待办","new-task","add")}
    ${supportsNotes()?button("随心记","note-new","chatNew"):""}
    ${retry?button("重新检查","chat-recheck","retry","button button-plain"):""}
    ${canConnect?button(ui.models.selected.id==="local"?"连接模型":"模型设置","model-open","chatModel","button button-plain"):""}
  </div>`;
}

function assistantModelLabel() {
  if (chatBlock()) return chatBlock();
  const model = ui.models.selected;
  return model.id === "local" ? "连接模型" : `${model.label} · ${model.model}`;
}

function assistantStarters(blocked) {
  const choices=ui.temporary ? [
    ["today.read","看今天的安排","today"],["tasks.search","查找未完成的待办","tasks"],["goals.progress","看长期计划进度","goals"]
  ] : [
    ["today.read","看今天的安排","today"],["plan.recover","重新安排接下来的 30 分钟","rearrange"],["ledger.capture","记一笔收支","ledger"]
  ];
  return `<div class="chat-start">
    <svg class="chat-sun" viewBox="0 0 48 40" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
      <g>${Array.from({length:9},(_,i)=>`<path transform="rotate(${i*22.5-90} 24 26)" d="M24 6v4"/>`).join("")}</g>
      <path d="M13 26a11 11 0 0 1 22 0M7 32h34M18 37h12"/>
    </svg>
    <h2>${h(blocked || (ui.temporary?"临时对话":"今天想做点什么？"))}</h2>
    ${blocked?`<p>可以先手动记录，历史对话仍可查看。</p>`:`<div class="prompt-list">${choices.map(([id,title,symbol])=>`<button type="button" class="starter-tool"
      data-action="chat-tool" data-id="${id}" aria-pressed="${ui.toolId===id}">${icon(symbol)}<span>${title}</span>${icon("diagonal")}</button>`).join("")}
    </div>`}</div>`;
}

function assistantView() {
  const role = ui.state.roles.find((item) => item.id === ui.state.settings.roleId);
  const thread = activeThread();
  const messages = ui.temporary ? ui.tempMessages : (thread ? ui.state.messages.filter((item) => item.threadId === thread.id) : []);
  const receipt=!ui.temporary&&ui.billReceipt?.thread===(thread?.id||role.id)?ui.billReceipt:null;
  chat.excerpts?.sync(messages,thread);
  documents?.sync(messages,thread);
  const currentTool = ui.tools.find((item) => item.id === ui.toolId);
  const blocked=chatBlock();
  const route=ui.models.selected.model;
  const canShare=!blocked && (!currentTool || ["today.read","tasks.search","review.day"].includes(currentTool.id));
  const notice = blocked ? (ui.draft ? "草稿已保留，恢复后请手动发送。" : "") :
    canShare && ui.shareSchedule ? "本轮共享全部命中日程的标题、日期、时间和状态" :
    currentTool?.id.startsWith("ledger.") ? "Agent 调用账本工具，金额和明细留在本机" :
    ui.temporary ? "由当前模型处理，不存入历史，不引用长期记忆" :
    currentTool ? "由 Agent 调用所选工具" : "";
  return `<div class="assistant-layout">
    <section class="conversation${messages.length||receipt?"":" is-empty"}" aria-label="助手">
      <header class="conversation-head">
        ${chatButton("会话历史", "thread-history", "chatMenu", 'aria-haspopup="dialog"')}
        <h1><button type="button" class="chat-identity" data-action="chat-roles" aria-haspopup="dialog"
          aria-label="切换角色，当前为${h(role.name)}，${h(assistantModelLabel())}">
          <span>${h(ui.temporary?"临时对话":role.name)}</span>${icon("arrow")}</button></h1>
        ${balanceMonitor?.panel("chip") || chatButton("用量与费用","usage-open","meter")}
        ${chatButton("新对话", "thread-new", "chatNew")}
        ${chatButton(ui.temporary ? "退出临时对话" : "临时对话", "thread-temporary", "chatPrivate", `aria-pressed="${ui.temporary}"`)}
      </header>
      <div class="chat-stream">
        <div class="chat-log" id="chat-log" role="log" aria-label="对话内容" data-thread="${ui.temporary ? "temporary" : h(thread?.id || role.id)}" data-count="${messages.length+(receipt?1:0)}">
          ${messages.length ? messages.map((item) => chatMessage(item, role, thread)).join("") : receipt?"":assistantStarters(blocked)}
          ${receipt?`<a href="#ledger" class="doc-tile doc-bill bill-done" data-private-ledger>
            <span>${icon("check")}</span><span><strong>${h(receipt.notice)}</strong><small>${receipt.unchecked?receipt.unchecked+" 笔未选中":"所选流水"} · 查看账本</small></span>${icon("arrow")}</a>`:""}
        </div>
        ${chatButton("回到最新消息", "chat-latest", "chatSend", "hidden")}
        ${chat.excerpts?.float()||""}
      </div>
      <form class="chat-composer" data-form="chat">
        <div class="composer-input${blocked?" chat-locked":""}">
          ${blocked&&(messages.length||receipt)?`<p role="status">${h(blocked)}，可手动记录。</p>`:""}
          <div id="chat-commands" role="listbox" aria-label="本地工具" hidden></div>
          ${chat.excerpts?.tray()||""}
          ${currentTool?`<button type="button" class="composer-selection" data-action="chat-tool-clear"
            aria-label="清除工具，${h(currentTool.label)}">${chat.symbol(currentTool)}${h(currentTool.label)}${icon("close")}</button>`:""}
          <label class="sr-only" for="message">和${h(role.name)}对话</label>
          <textarea id="message" name="text" rows="1" maxlength="1000" required aria-describedby="assistant-composer-note"
            aria-controls="chat-commands" aria-autocomplete="list" aria-expanded="false"
            placeholder="${blocked?"":currentTool?"补充任务细节":ui.temporary?"发送临时消息":"说说你的想法，输入 / 选择工具"}" ${disabled(blocked)} ${blocked&&!ui.draft?"hidden":""}>${h(ui.draft)}</textarea>
          ${blocked?manualChatActions():""}
          <div class="composer-bar" ${blocked?"hidden":""}>
            ${chatButton("工具与记忆","assistant-tools","add",'aria-haspopup="dialog"')}
            ${documents?.shortcut()||""}
            <button type="button" class="chat-model" data-action="model-open"
              aria-haspopup="dialog" aria-label="${h(route)}，管理模型">
              ${icon("chatModel")}<span dir="auto">${h(route)}</span>${icon("down")}
            </button>
            ${canShare?`<button type="button" class="chat-share" data-action="chat-share" aria-pressed="${ui.shareSchedule}"
              title="允许当前模型在本轮查询全部日程，发送后自动关闭">
              ${icon(ui.shareSchedule?"chatShare":"lock")}${ui.shareSchedule?"共享全部":"共享日程"}</button>`:""}
            <button class="chat-button chat-submit" type="submit" aria-label="发送" title="发送" ${disabled(blocked || !ui.draft.trim())}>${icon("chatSend")}</button>
          </div>
        </div>
        <div class="form-error" role="alert" hidden></div>
      </form>
      <div class="composer-note" id="assistant-composer-note" role="status">${h(notice)}</div>
    </section>
  </div>`;
}

function switchRow(title, detail, control, value, attrs = "") {
  return `<label class="switch-row"><span><strong>${title}</strong><small>${detail}</small></span>
    <input type="checkbox" role="switch" data-toggle="${control}" ${checked(value)} ${attrs}><span class="switch-track" aria-hidden="true"></span></label>`;
}

function appearanceCard() {
  const options = scenes.picker();
  if (!scenes.classic()) return `<section class="card settings-card">
    <div class="card-heading"><h2>界面风格</h2></div>${options}
    <p>原版支持随时间配色。</p></section>`;
  return `<section class="card settings-card appearance-card" aria-labelledby="appearance-title">
    <div class="card-heading"><h2>界面风格</h2></div>${options}
    <div class="card-heading"><h2 id="appearance-title">外观</h2><span class="theme-status" data-theme-status></span></div>
    <label class="field theme-mode"><span>配色方式</span>
      <select data-choice="theme">
        ${[["time", "随本地时间"], ["light", "固定浅色"], ["dark", "固定深色"]].map(([mode, label]) =>
          `<option value="${mode}" ${selected(ui.state.settings.theme === mode)}>${label}</option>`).join("")}
      </select>
    </label>
    <div class="theme-preview-label"><strong>时段预览</strong>
      <button class="button button-plain" type="button" data-action="theme-reset" data-preview-reset disabled>恢复当前配色</button></div>
    <div class="theme-previews" role="group" aria-label="预览四种时段配色">${experience.periods.map((period) =>
      `<button type="button" class="period-option" data-action="theme-preview" data-period="${period.id}" data-label="${period.label}" aria-pressed="false">
        <span class="period-swatch" aria-hidden="true"></span><strong>${period.label}</strong><time>${period.time}</time></button>`).join("")}</div>
  </section>`;
}

function screenshotCard(settings) {
  if(!screenPrivacy)return "";
  const mode=settings.captureMode||"standard";
  const options=[["standard","标准"],["strict","严格"],["custom","自定义"]];
  const hint=mode==="strict"?"所有页面均禁止截图和录屏。":
    mode==="custom"?"开启下方开关，可以额外保护对应页面。":"普通页面允许截图和录屏。";
  return `<section class="card settings-card privacy-card" aria-labelledby="privacy-title">
    <div class="card-heading"><h2 id="privacy-title">隐私保护</h2>${icon("lock")}</div>
    <label class="field"><span>截图与录屏</span>
      <select data-choice="captureMode">${options.map(([value,title])=>`<option value="${value}" ${selected(mode===value)}>${title}</option>`).join("")}</select>
    </label>
    <p>${hint}</p>
    <p class="privacy-always">账本、流水明细、账单导入、密钥明文和身份验证始终禁止截图。最近任务预览始终隐藏。</p>
    ${mode==="custom"?privacyPages.map(id=>switchRow(pages[id],"禁止截图与录屏","capture-"+id,
      settings.protectedPages?.includes(id))).join(""):""}
  </section>`;
}

function settingsView() {
  const state = ui.state;
  const { selected: model, catalog, error } = ui.models;
  const canConnect = catalog.length > 0;
  return `${header("设置", "管理模型服务、显示主题与角色偏好。")}
    <div class="card-grid settings-grid">
      <section class="card settings-card general-settings">
        <div class="card-heading"><h2>交互与反馈</h2>${icon("filter")}</div>
        ${switchRow("触感反馈", "切换选项、调时和保存时轻震", "haptics", state.settings.haptics !== false)}
        ${switchRow("完成礼花", "勾选任务、达成计划时庆祝", "confetti", state.settings.confetti !== false)}
        ${switchRow("减少动态效果", "简化过渡并暂停礼花，也跟随系统设置", "reduceMotion", state.settings.reduceMotion === true)}
        ${switchRow("周一作为每周开始", "用于月历和晴海周历", "mondayFirst", state.settings.mondayFirst !== false)}
      </section>
      <section class="card settings-card">
        <div class="card-heading"><h2>AI 服务</h2><span class="quiet-label">${ui.models.offline || globalThis.navigator?.onLine===false?"离线":model.id==="local"?"未连接":chatBlock()?"暂停":"Agent"}</span></div>
        <div class="service-current"><span class="feature-icon tone-moss">${icon("assistant")}</span>
          <div><strong>${model.id==="local"?"连接模型":h(balanceMonitor?.label(model) || model.label)}</strong><p>${chatBlock()?"对话需要联网并连接模型，随时可以手动记录。":h(model.model)}</p></div></div>
        <p class="api-summary">${canConnect ? model.id === "custom" ? h(model.base) : model.id==="local" ? "选择常用服务商，或导入自定义连接。密钥在本机加密保存。" : "密钥已在本机加密保存。" :
          android ? "请检查 Android App 的联网组件。" : "独立预览不支持对话，可在 Android App 或桌面服务版中添加模型 API。"}</p>
        ${error ? `<p class="form-error" role="alert">${h(error)}</p>` : ""}
        ${balanceMonitor?.panel() || ""}
        <div class="button-row">
          ${button(!canConnect ? "预览 API 面板" : model.id === "local" && !error ? "添加 API 连接" : "管理 API 连接", "model-open", model.id === "local" && !error ? "add" : "settings", "button button-primary")}
          ${button("用量与费用","usage-open","meter")}
        </div>
      </section>
      ${screenshotCard(state.settings)}
      ${appearanceCard()}
      <section class="card settings-card">
        <div class="card-heading"><h2>助手偏好</h2></div>
        ${switchRow("角色记忆", "逐条确认后才保存偏好。", "memoryEnabled", state.settings.memoryEnabled)}
        ${supportsNotes() ? switchRow("随心记使用模型归档", !canConnect ? "此版本使用本地整理。" :
          model.id === "local" ? "连接模型后可使用。" : "仅发送允许整理的本条正文和主题名称。保存时可为单条关闭。",
          "noteModelArchive", state.settings.noteModelArchive, disabled(model.id === "local" && !state.settings.noteModelArchive)) : ""}
      </section>
      <section class="card settings-card">
        <div class="card-heading"><h2>角色记忆</h2><span class="quiet-label">${state.memories.length} 条</span></div>
        ${state.memories.length ? `<div class="memory-list">${state.memories.map((memory) => `<div>
          <div><strong>${h(memory.content)}</strong><small>${h(state.roles.find((item) => item.id === memory.roleId)?.name || "角色")}</small></div>
          ${button("编辑", "memory-edit", "", "button button-plain", `data-id="${h(memory.id)}"`)}
        </div>`).join("")}</div>` : "<p>在助手里说「记住我更喜欢晚饭后复习」，再确认保存。</p>"}
      </section>
      <section class="card settings-card">
        <div class="card-heading"><h2>工作区</h2>
          <button type="button" data-action="release-open" class="button button-plain" aria-label="查看日序 1.0.0 新功能">日序 1.0.0 ${icon("arrow")}</button>
        </div>
        <p>${android ? "记录保存在这台设备的日序工作区。" : window.rixuPreview ? "操作保存在当前浏览器的体验工作区。" : "任务、计划和记录保存至本地工作区。"}</p>
        <div class="button-row"><a class="button button-soft" href="${pageHref("admin")}">${icon("admin")}管理后台</a></div>
      </section>
    </div>`;
}

function releaseSheet() {
  const changes = [
    ["assistant","Agent 接手对话","试试问「昨天的计划有什么？」或「创建早睡长期计划」。离线时请手动记录待办和想法。"],
    ["today","按需共享日程","发送前打开「共享日程」，就能让模型分析本轮查到的全部安排。发送后自动关闭。"],
    ["ledger","从账单到入账","在助手里点文件夹，选择 Excel、CSV 或截图。手机识别明细、标出重复项，核对后再入账。"],
    ["book","在对话里打开成果","轻点文件卡片查看网页、Markdown、Word 文档和 Excel 表格。"]
  ];
  return sheet("日序 1.0.0","本次更新",`<ul class="release-list">${changes.map(([symbol,title,detail])=>`
    <li><span class="feature-icon">${icon(symbol)}</span><div><strong>${title}</strong><p>${detail}</p></div></li>`).join("")}</ul>
    ${button("打开助手","release-chat","assistant","button button-primary")}`);
}

function adminView() {
  if (!ui.admin) return `${header("管理后台", "查看本地工作区的运行情况。")}<div class="card empty">正在读取运行状态</div>`;
  const { metrics, flags, counts, events } = ui.admin;
  return `${header("管理后台", "本地工作区 · 功能开关与运行记录", button("刷新", "admin-refresh", "retry"))}
    <div class="metric-grid">${metric("待办任务", counts.tasks)}${metric("助手请求", metrics.runs)}${metric("已应用操作", metrics.applied)}</div>
    <div class="content-grid admin-grid">
      <section class="card settings-card"><div class="card-heading"><h2>功能开关</h2><span class="quiet-label">本机</span></div>
        ${switchRow("助手可用", "管理端可暂停助手入口。", "admin-assistant", flags.assistant)}
        <div class="system-detail"><span>模型失败</span><strong>${metrics.failures}</strong></div>
      </section>
      <section class="card settings-card"><div class="card-heading"><h2>运行记录</h2></div>
        ${events.length ? `<div class="activity-list">${events.map((event) => `<div><span class="activity-dot"></span><strong>${h(event.label)}</strong>
          <time>${new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(event.time))}</time></div>`).join("")}</div>` :
          "<p>使用助手或调整开关后，运行事件会显示在这里。</p>"}
      </section>
    </div>`;
}

const controls = experience.createControls?.({ ui, h, icon, plusDays, categoryOptions, effects:experience.effects, haptic:experience.haptic });
const scenes = experience.createScenes({
  ui, h, icon, button, plusDays, md, categoryFor, categoryFilters, filterByCategory, supportsNotes,
  smallGoal, smallHabit, nextTask, pageHref, quickComposer, effects: experience.effects, workspaceNav, systemNav,
});
experience.attachDial?.(app, ui, scenes, experience.effects, experience.haptic);
const { dismiss:dismissDialog, reset:cancelDismiss } = experience.attachSheet?.(dialog, ui, experience.effects, closeDialog) || {};
const chooser = experience.createChooser?.({ ui, h, icon, plusDays, scenes, render, dialog, notify });
const cash = experience.createLedger?.({ui,h,request,requestId,assign,icon,button,dialog,show,closeDialog,render,action,notify,sheet,form,inputField,selectField,checkField,chooser,experience,plusDays,chatBlock});
const screenPrivacy = android && window.rixuNative ? experience.createScreenPrivacy?.({
  ui,app,dialog,host:window,root:document.documentElement
}) : null;
const apiPanel = experience.createApiPanel?.({ui,h,icon,dialog,chooser,experience,request,assign,closeDialog,render,notify,syncPrivacy:screenPrivacy?.sync});
const balanceMonitor = experience.createBalanceMonitor?.({ui,h,icon,experience,request});
const usagePanel = experience.createUsagePanel?.({ui,h,inputField,selectField,form,sheet});
const chat = experience.createChat?.({ui,h,icon,toolIcons,request,notify,activeThread});
const documents = experience.createDocumentViewer?.({ui,app,dialog,h,icon,notify,show,sheet,android,closeDialog,excerpts:chat.excerpts,cash});
const viewByPage = {
  today: todayView, tasks: tasksView, goals: goalsView, habits: habitsView, assistant: assistantView,
  ledger: ledgerView, notes: notesView, settings: settingsView, admin: adminView,
};

function resizeChatInput(field) {
  field.style.height = "auto";
  field.style.height = `${field.scrollHeight}px`;
  field.required=!chat?.excerpts?.hasComment();
  field.form.querySelector(".chat-submit").disabled = field.disabled || (field.required && !field.value.trim());
}

let chatResize;
function trackChatScroll(log, previous) {
  const latest = log.nextElementSibling;
  let width = log.clientWidth;
  let height = log.clientHeight;
  const isNew = !previous || previous.thread !== log.dataset.thread;
  const added = !isNew && Number(log.dataset.count) > previous.count;
  if (log.dataset.count !== "0") log.scrollTop = isNew || added || previous.atEnd ? log.scrollHeight : previous.top;
  if (added) experience.message(log.lastElementChild);
  function syncScroll() {
    // A keyboard resize can fire a scroll event before ResizeObserver runs.
    if (height !== log.clientHeight || width !== log.clientWidth) return;
    latest.hidden = log.dataset.count === "0" || log.scrollHeight - log.scrollTop - log.clientHeight < 64;
  }
  syncScroll();
  log.addEventListener("scroll", syncScroll, { passive: true });
  log.addEventListener("toggle", syncScroll, true);
  chatResize = new ResizeObserver(() => {
    if (width !== log.clientWidth) {
      width = log.clientWidth;
      resizeChatInput(document.getElementById("message"));
    }
    height = log.clientHeight;
    if (document.getElementById("excerpt-editor")?.hidden===false) chat.excerpts.resize();
    else if (latest.hidden && log.dataset.count !== "0") log.scrollTop = log.scrollHeight;
    syncScroll();
  });
  chatResize.observe(log);
}

function render(entering = false) {
  const page = currentPage();
  const previous = app.dataset.page;
  const order = ["today", "tasks", "assistant", "notes", "goals", "habits", "ledger", "settings", "admin"];
  const direction = previous ? Math.sign(order.indexOf(page) - order.indexOf(previous)) : 0;
  const transition = experience.effects.transition(app, entering);
  const restore = entering ? null : experience.effects.snapshot(app);
  renderedDay = ui.state.day;
  renderedVersion = ui.state.version;
  renderedModels = ui.models;
  const oldLog = document.querySelector("#chat-log");
  const oldScroll = oldLog ? { top: oldLog.scrollTop, thread: oldLog.dataset.thread,
    count: Number(oldLog.dataset.count), atEnd: oldLog.scrollHeight - oldLog.scrollTop - oldLog.clientHeight < 64 } : null;
  document.title = `${pages[page]} · 日序`;
  chatResize?.disconnect();
  chatResize = null;
  app.dataset.page = page;
  document.documentElement.dataset.page = page;
  if (page !== "assistant" && oldLog) documents?.sync([]);
  app.innerHTML = `${navigation(page)}<main id="main" class="workspace" tabindex="-1"><div class="page">${viewByPage[page]()}</div></main>`;
  screenPrivacy?.sync();
  chooser?.enhance(app);
  experience.refreshTheme();
  if (entering && page === "today" && !scenes.classic()) experience.effects.reveal(app);
  else if (entering) experience.page(app.querySelector(".page"), direction);
  restore?.();
  transition();
  if (page === "assistant") {
    if (entering) {
      app.querySelectorAll(".starter-tool").forEach((node, i) =>
        experience.effects.animate(node, { opacity:[0,1], transform:["translateY(12px)", "none"] }, 360, 120+i*45));
      experience.effects.animate(app.querySelector(".chat-sun"), { opacity:[0,1], transform:["translateY(8px)", "none"] }, 480);
    }
    resizeChatInput(document.getElementById("message"));
    trackChatScroll(document.getElementById("chat-log"), oldScroll);
    chat.excerpts?.mount();
    if (dialog.open && ui.dialog === "assistantPanel") {
      const scrollTop = dialog.scrollTop;
      const focus = document.activeElement?.dataset;
      dialog.querySelector(".assistant-sheet-content").innerHTML = assistantPanel();
      const controls = dialog.querySelectorAll("[data-action], [data-toggle]");
      [...controls].find((node) => focus && node.dataset.action === focus.action &&
        node.dataset.id === focus.id && node.dataset.toggle === focus.toggle)?.focus({ preventScroll: true });
      dialog.scrollTop = scrollTop;
    }
  }
  balanceMonitor?.sync();
  updateTimer();
  experience.effects.sweep(app, ui.state.focus);
  scheduleNoteArchives();
}

function renderWithDraftFocus() {
  const before = document.activeElement;
  const editing = ["message", "quick-chat", "note-query", "note-topic", "note-tag", "jot"].includes(before?.id);
  const selection = editing && Number.isInteger(before.selectionStart) ?
    [before.selectionStart, before.selectionEnd, before.selectionDirection] : null;
  const noteId = before?.dataset.action === "note-open" ? before.dataset.id : "";
  render();
  if (editing) {
    const after = document.getElementById(before.id);
    after?.focus({ preventScroll: true });
    if (selection) after?.setSelectionRange(...selection);
  } else if (noteId) {
    app.querySelector(`.note-row[data-id="${CSS.escape(noteId)}"]`)?.focus({ preventScroll: true });
  }
}

function updateTimer() {
  const view = document.querySelector("[data-timer]");
  const focus = ui.state?.focus;
  if (!view || !focus) return;
  const remaining = experience.remainingMs(focus);
  experience.effects.tick(view, experience.focusClock(remaining));
  const progress=app.querySelector("[data-focus-progress]");
  if(progress && focus.durationMs) progress.style.transform=`scaleX(${Math.max(0,1-remaining/focus.durationMs)})`;
  if (!remaining) {
    const status = app.querySelector("[data-status]");
    if (status && status.textContent !== "本轮结束") status.textContent = "本轮结束";
    const dial = app.querySelector(".instrument");
    if (dial) dial.dataset.state = "finished";
    const card = app.querySelector(".focus-active");
    if(card)card.dataset.phase="finished";
  }
  const button = document.querySelector("[data-focus-control]");
  if (button && !focus.paused) button.disabled = remaining === 0;
}

setInterval(updateTimer, 1000);
window.addEventListener("rixu-motion", () => experience.effects.sweep(app, ui.state?.focus));

function inputField(title, name, value = "", { type = "text", attributes = "", placeholder = "" } = {}) {
  return `<label class="field"><span>${title}</span>
    <input type="${type}" name="${name}" value="${h(value)}" placeholder="${h(placeholder)}" ${attributes}></label>`;
}

function dateField(title, value, offset = 0) {
  const attributes = value ? "required" : `required data-date-offset="${offset}"`;
  return inputField(title, "date", value || plusDays(ui.state.day, offset), { type: "date", attributes });
}

function selectField(title, name, options, value) {
  return `<label class="field"><span>${title}</span><select name="${name}">
    ${options.map(([key, label]) => `<option value="${h(key)}" ${selected(value === key)}>${h(label)}</option>`).join("")}</select></label>`;
}

function checkField(title, name, value = false) {
  return `<label class="check-field"><input type="checkbox" name="${name}" ${checked(value)}>${title}</label>`;
}

function formFooter(label, secondary = "", cancel = "close") {
  return `<div class="form-error" role="alert" hidden></div><footer class="dialog-footer">${secondary}
    ${button("取消", cancel, "", "button button-soft")}
    <button type="submit" class="button button-primary">${label}</button></footer>`;
}

function sheet(title, description, body) {
  return `<div class="dialog-heading"><div><h2 id="dialog-title">${title}</h2>${description ? `<p>${description}</p>` : ""}</div>
    <button class="icon-button" type="button" data-action="close" aria-label="关闭">${icon("close")}</button></div>${body}`;
}

function form(name, content, submit, secondary = "", cancel = "close") {
  return `<form class="dialog-form" data-form="${name}">${content}${formFooter(submit, secondary, cancel)}</form>`;
}

const noteSaveKey = window.rixuDemo ? `rixu-demo-note-${window.rixuDemo}` : "rixu-pending-note";
let pendingNoteSave = null;

function restoreNoteSave() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(noteSaveKey));
    if (draft?.type === "note.create" && typeof draft.text === "string" &&
      /^[\w-]{16,80}$/.test(draft.requestId) && /^\d{4}-\d{2}-\d{2}$/.test(draft.day)) pendingNoteSave = draft;
  } catch { /* The current page can still retain input if session storage is unavailable. */ }
}

function keepNoteSave(attempt) {
  pendingNoteSave = attempt;
  try {
    if (attempt) sessionStorage.setItem(noteSaveKey, JSON.stringify(attempt));
    else sessionStorage.removeItem(noteSaveKey);
  } catch { /* The current page still holds the attempt. */ }
}

const sameArchiveModel = (a, b) => a?.provider === b?.provider && a?.model === b?.model;

function noteTextField(text = "", focus = false) {
  return `<label class="field note-writing"><span>点子</span>
    <textarea name="text" maxlength="2000" rows="4" required ${focus ? "autofocus" : ""} placeholder="想到什么，就写一句">\n${h(text)}</textarea></label>`;
}

function noteCaptureModel() {
  const model = ui.models.selected;
  return !chatBlock() && ui.state.settings.noteModelArchive ? model : null;
}

function noteCaptureDialog(model) {
  const draft = pendingNoteSave;
  const permitted = !draft || sameArchiveModel(draft.archiveModel, { provider: model?.id, model: model?.model });
  return sheet("随心记", draft ? "上次的保存结果待确认，请重试。" : "", form("note-create", noteTextField(draft?.text, true) + (model ?
    checkField(`允许 ${h(model.label)} 整理本条`, "useModel", permitted) : ""), draft ? "重试保存" : "保存记录",
    button("查看记录", "note-browse", "", "button button-plain push-start")));
}

async function saveNote(text, archiveModel, model, day) {
  const previous = pendingNoteSave;
  const attempt = previous?.text === text && (!model || sameArchiveModel(previous.archiveModel, archiveModel)) ?
    previous : { type: "note.create", text, archiveModel, day, requestId: requestId() };
  keepNoteSave(attempt);
  let reply;
  try {
    reply = await request("/api/action", attempt, attempt.day);
  } catch (error) {
    if (!(error instanceof TypeError) && !error.retryable) keepNoteSave(null);
    throw error;
  }
  keepNoteSave(null);
  await applyMutationResponse(reply);
  notify(reply.result.notice);
}

function noteArchiveDetails(note) {
  const topic = noteTopicFor(note);
  const labels = [topic ? `<span class="badge tone-${h(topic.tone)}">${h(topic.name)}</span>` :
    `<span class="badge note-unfiled">${h(noteStatus(note))}</span>`,
    ...note.tags.map((tag) => `<span class="badge note-tag">${h(tag)}</span>`)].join("");
  return `<div class="note-labels">${labels}</div>
    ${note.suggestedTopic ? `<div class="note-suggestion"><span>建议主题 · ${h(note.suggestedTopic)}</span>
      ${button("采用主题", "note-topic-accept", "add")}</div>` : ""}
    ${note.archiveFallback ? '<p class="quiet-label">这条随心记由本机整理。</p>' : ""}
    ${note.archiveStatus === "pending" && noteArchiveFailures.has(note.id) ? button("重试整理", "note-archive-retry", "retry") : ""}`;
}

function noteDetailDialog(note) {
  return sheet(h(noteHeadline(note)), noteDate(note.day), `<div class="dialog-form note-detail">
    <p class="note-body">${h(note.text)}</p>
    <div class="note-archive-details" data-note-archive>${noteArchiveDetails(note)}</div>
    <footer class="dialog-footer">
      ${button("删除", "note-delete", "", "button button-plain danger push-start", `data-id="${h(note.id)}"`)}
      ${button("编辑记录", "note-edit", "pencil", "button button-primary", `data-id="${h(note.id)}"`)}
    </footer></div>`);
}

function updateNoteDetail() {
  if (ui.dialog !== "noteDetail" || ui.busy) return;
  const note = ui.state.notes.find(({ id }) => id === ui.dialogData.id);
  if (!note) return closeDialog();
  dialog.querySelector("#dialog-title").textContent = noteHeadline(note);
  dialog.querySelector(".note-body").textContent = note.text;
  dialog.querySelector("[data-note-archive]").innerHTML = noteArchiveDetails(note);
}

function noteEditDialog(note) {
  const topics = [["", "待归档"], ...ui.state.noteTopics.map(({ id, name }) => [id, name])];
  return sheet("编辑记录", "", form("note-edit", `
    ${noteTextField(note.text)}
    ${inputField("标题（选填）", "title", note.title, { attributes: "maxlength='48'" })}
    ${selectField("主主题", "topicId", topics, note.topicId)}
    ${inputField("标签（选填）", "tags", note.tags.join("，"), { attributes: "maxlength='110'", placeholder: "用逗号分隔，最多 6 个" })}
  `, "保存修改"));
}

function categoryOptions() {
  return [["", "未分类"], ...ui.state.categories.map((category) => [category.id,
    category.parent ? `${categoryFor(category.parent)?.name || ""} / ${category.name}` : category.name])];
}

function taskDialog(task = {}, extra = {}) {
  const title = task.id ? "编辑待办" : "新建任务";
  return sheet(title, "", form("task", controls.taskFields(task, extra), task.id ? "保存修改" : "添加任务"));
}

function ledgerFields(entry = {}) {
  const names=cash?.choices?.() || entryCategories;
  return controls.ledgerFields(entry,entry.category && !names.includes(entry.category)?[entry.category,...names]:names);
}

function milestoneEditor(mark = {}) {
  const options = [["", "手动确认"], ...ui.state.tasks.map((task) => [task.id, task.title])];
  return `<div class="milestone-editor" data-mark="${h(mark.id || "")}">
    <label class="field"><span>里程碑</span>
      <textarea name="mark" rows="2" maxlength="80" placeholder="例如：读完第一章">${h(mark.title)}</textarea></label>
    ${selectField("完成依据", "linkedTask", options, mark.taskId)}
    <button class="icon-button remove-mark" type="button" data-action="remove-mark" aria-label="移除这行">${icon("close")}</button>
  </div>`;
}

function goalFields(goal = {}) {
  const initial = goal.milestones || [{}];
  return `
    ${inputField("计划名称", "title", goal.title, { attributes: "required maxlength='90'", placeholder: "例如：四周读完一本书" })}
    ${dateField("预计完成日期", goal.date, 28)}
    ${inputField("达成后奖励（选填）", "reward", goal.reward, { attributes: "maxlength='100'", placeholder: "例如：买一本想读的书" })}
    <div class="milestone-editors">${initial.map(milestoneEditor).join("")}</div>
    ${button("添加里程碑", "add-mark", "add", "button button-soft add-milestone")}
  `;
}

function goalDialog(goal = {}) {
  return sheet(goal.id ? "编辑长期计划" : "新建长期计划", "完成所有里程碑后，可以兑现自己选的奖励。", form("goal", goalFields(goal), "保存计划"));
}

function habitFields(habit = {}) {
  return `
    ${inputField("想改善的行为", "title", habit.title, { attributes: "required maxlength='90'", placeholder: "例如：少刷睡前短视频" })}
    ${selectField("每周上限", "maxDays", Array.from({ length: 8 }, (_, n) => [n, n ? `最多 ${n} 天` : "0 天 · 完全停止"]),
      habit.nextLimits?.find((item) => item.date > ui.state.day)?.maxDays ?? habit.summary?.maxDays ?? habit.maxDays ?? 2)}
    ${inputField("替代动作（选填）", "alternative", habit.alternative, { attributes: "maxlength='120'", placeholder: "例如：把手机放远，读一页书" })}
  `;
}

function habitDialog(habit = {}) {
  return sheet(habit.id ? "编辑习惯目标" : "添加习惯目标", "描述一个能观察到的日常行为。", form("habit", habitFields(habit), "保存目标"));
}

function memoryFields(item = {}) {
  const fromRole = ui.state.roles.find((role) => role.id === (item.roleId || ui.state.settings.roleId));
  return `${inputField("记忆内容", "content", item.content, { attributes: "required maxlength='200'" })}
    ${selectField("范围", "scope", [["role", `仅 ${fromRole?.name || "当前角色"}`], ["shared", "所有角色共享"]], item.scope || "role")}
    ${selectField("类型", "kind", Object.entries(memoryKinds), item.kind || "preference")}`;
}

function roleDialog() {
  return sheet("对话角色", h(assistantModelLabel()), `<div class="dialog-form chat-roles">
    ${ui.state.roles.map((role) => `<button type="button" data-action="chat-role" data-id="${h(role.id)}"
      aria-pressed="${role.id === ui.state.settings.roleId}"><span>${h(role.name)}<small>${h(role.style)}</small></span>
      ${role.id === ui.state.settings.roleId ? icon("check") : ""}</button>`).join("")}
    ${button("新建角色", "role-new", "add", "button button-plain")}
    <a href="#settings">${icon("settings")}模型设置</a>
  </div>`);
}

function historyDialog() {
  const recorded = new Set(ui.state.messages.map(message => message.threadId));
  const threads = (ui.state.threads || []).filter(thread => recorded.has(thread.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  const chosen = ui.temporary ? "" : activeThread()?.id;
  return sheet("会话历史", "", `<div class="dialog-form history-list">
    ${threads.length ? `<label class="history-search">${icon("chatSearch")}<input type="search" id="history-search"
      placeholder="搜索对话标题或角色" aria-label="搜索对话标题或角色" autocomplete="off"></label>` : ""}
    ${button("新对话", "thread-new", "chatNew", "button button-plain")}
    ${threads.length ? threads.map((item) => `<section ${chosen === item.id ? 'aria-current="true"' : ""}>
      <button class="task-title" type="button" data-action="thread-select" data-id="${h(item.id)}">
        <strong>${h(item.title)}</strong><span class="task-meta">${h(ui.state.roles.find((role) => role.id === item.roleId)?.name)}</span>
      </button>${chatButton("删除对话", "thread-delete", "chatTrash", `data-id="${h(item.id)}"`)}
    </section>`).join("") : `<p class="note">开始一段常规对话后，历史会显示在这里。</p>`}
    <p class="note" id="history-empty" hidden>没有找到匹配的对话。</p>
  </div>`);
}

function proposalDialog(proposal) {
  if (proposal.status !== "pending") {
    return sheet("操作结果", proposal.status === "applied" ? "这项操作已应用。" : "这张操作卡已关闭。", `<div class="dialog-form">${proposalContent(proposal)}</div>`);
  }
  let title = "确认安排";
  let content = proposalContent(proposal);
  let submit = "应用安排";
  if (proposal.type === "plan") {
    const p=proposal.data;
    content=`<p class="note">只会调整勾选的任务。请核对调整前后的日期和时段。</p>
      ${p.changes.map(c=>`<label class="plan-diff">
        <input name="taskIds" type="checkbox" value="${h(c.taskId)}" checked>
        <span><strong>${h(c.title)}</strong>
          <del>${md(c.beforeDate||p.day)} ${h(c.before||"未定时间")} ${c.beforeMinutes?c.beforeMinutes+" 分钟":""}</del>
          <ins>${md(p.day)} ${h(c.time)} · ${c.minutes} 分钟${c.part?" · 第一步":""}</ins>
        </span></label>`).join("")}`;
    submit="应用所选调整";
  }
  if (proposal.type === "ledger") {
    title = "核对这笔账";
    content = `${proposal.data.duplicate ? `<p class="note">可能重复 · ${h(proposal.data.duplicate)}</p>` : ""}${ledgerFields(proposal.data)}`;
    submit = "确认入账";
  }
  if (proposal.type === "memory") {
    title = "确认角色记忆";
    content = `${memoryFields(proposal.data)}
      ${!ui.state.settings.memoryEnabled ? '<p class="note">请先在助手的记忆面板开启长期记忆。</p>' : ""}`;
    submit = "保存偏好";
  }
  if (proposal.type === "task") {
    title = "确认新增待办";
    content = `${inputField("任务名称", "title", proposal.data.title, { attributes: "required maxlength='90'" })}
      ${controls.dateRow(proposal.data.date)}
      <div class="meter-pair">
        ${inputField("开始时间","time",proposal.data.time||"",{type:"time"})}
        ${inputField("时长（分钟）","duration",proposal.data.duration||15,{type:"number",attributes:'required min="5" max="240"'})}
      </div>
      ${inputField("第一步","step",proposal.data.step||"",{attributes:'maxlength="100"'})}
      ${selectField("分类", "categoryId", categoryOptions(), "")}`;
    submit = "添加任务";
  }
  if (proposal.type === "task-status") {
    title = "确认任务状态";
    submit = proposal.data.done ? "标记完成" : "撤销完成";
  } else if (proposal.type === "focus") {
    title = "确认开始专注";
    submit = "开始计时";
  } else if (proposal.type === "goal") {
    title = "审核长期计划";
    content = goalFields(proposal.data);
    submit = "创建计划";
  } else if (proposal.type === "habit") {
    title = "审核习惯目标";
    content = habitFields(proposal.data);
    submit = "创建目标";
  }
  return sheet(title, "", form("proposal", content, submit, button("放弃预览", "proposal-dismiss", "", "button button-plain push-start")));
}

function show(name, data = {}) {
  cancelDismiss();
  if(name==="cash"&&["viewer","documents"].includes(ui.dialog))documents?.clear();
  const alreadyOpen = dialog.open;
  ui.dialog = name;
  ui.dialogData = data;
  const anchors = {
    designs: () => sheet("切换界面", "任务和专注进度会保留。", scenes.picker()),
    more: () => sheet("更多", "", scenes.more(currentPage())),
    task: () => taskDialog(data.task, data),
    noteCapture: () => noteCaptureDialog(data.model),
    noteDetail: () => noteDetailDialog(data.note),
    noteEdit: () => noteEditDialog(data.note),
    noteDelete: () => sheet("删除记录", "删除后，这条点子将从随心记移除。", form("note-delete", "", "确认删除")),
    noteTopic: () => sheet("新建主题", "", form("note-topic", inputField("主题名称", "name", "",
      { attributes: "required maxlength='18'", placeholder: "例如：旅行" }), "保存主题")),
    category: () => sheet("新建分类", "", form("category", `
      ${inputField("分类名称", "name", "", { attributes: "required maxlength='18'", placeholder: "例如：阅读" })}
      ${selectField("所属层级", "parent", [["", "一级分类"], ...ui.state.categories.filter((item) => !item.parent).map((item) => [item.id, item.name])], "")}
    `, "添加分类")),
    categoryDelete: () => categoryDeleteDialog(data.item),
    plan: () => sheet("重新安排", "", form("plan", `
      <div class="edit-rows">${controls.minutesRow(30, true)}
        ${controls.picker("play", "开始时间", "from", "time", defaultStart(), true)}</div>
      ${checkField("包括已到期的任务", "allowOverdue")}
    `, "预览安排")),
    proposal: () => proposalDialog(data.proposal),
    cash: () => cash.dialogView(data),
    ledgerAi: () => sheet("一句话记账", "比如「午饭花了 28 元」或「收到了 100 元」。",
      form("ledger-ai", inputField("描述这笔收支", "text", "", { attributes: "required maxlength='200'", placeholder: "午饭花了 28 元" }), "解析账目")),
    goal: () => goalDialog(data.goal),
    habit: () => habitDialog(data.habit),
    habitDay: () => {
      const days = [...data.habit.summary.days, ...data.habit.lastWeek.days];
      const current = days.find(item => item.date === data.date)?.status;
      return sheet("记录习惯", `${md(data.date)} · ${h(data.habit.title)}`, `<div class="dialog-form record-options">
        ${[["clear", "未发生"], ["occurred", "有发生"], ["missing", "未记录"]].map(([status, label]) =>
          `<button type="button" data-action="habit-status" data-status="${status}" aria-pressed="${current === status}">
            <span class="day-dot day-${status}">${experience.habitSymbol(status)}</span>
            ${label}${icon("check")}</button>`).join("")}
        ${data.habit.alternative ? `<p class="note">替代动作　${h(data.habit.alternative)}</p>` : ""}
      </div>`);
    },
    role: () => sheet("新建角色", "设置名称和偏好的表达方式。", form("role", `
      ${inputField("角色名称", "name", "", { attributes: "required maxlength='24'", placeholder: "例如：学习伙伴" })}
      ${inputField("回复偏好", "style", "", { attributes: "required maxlength='160'", placeholder: "例如：用短句拆解任务，先给一步" })}
    `, "创建角色")),
    memory: () => sheet("删除这条偏好", "此角色今后将停止引用该条记忆。", form("memory", "", "确认删除")),
    memoryEdit: () => sheet(data.item ? "编辑记忆" : "添加记忆", "记忆只在本机用于相关会话。",
      form("memory-save", `${memoryFields(data.item)}
        ${data.item?.sourceThreadId ? button("查看来源会话", "thread-select", "arrow", "button button-plain", `data-id="${h(data.item.sourceThreadId)}"`) : ""}`,
        "保存记忆", data.item ? button("删除", "memory-delete", "", "button button-plain danger push-start", `data-id="${h(data.item.id)}"`) : "")),
    history: () => historyDialog(),
    chatRoles: () => roleDialog(),
    assistantPanel: () => sheet("工具与记忆", "", `<div class="assistant-sheet-content">${assistantPanel()}</div>`),
    threadDelete: () => sheet("删除这段对话", "本段消息、操作卡以及由它保存的记忆会一同移除。", form("thread-delete", "", "确认删除")),
    documents: () => documents.launchMarkup(),
    release: () => releaseSheet(),
    viewer: () => documents.viewMarkup(),
    model: () => apiPanel.markup(),
    usage: () => usagePanel?.markup(balanceMonitor?.panel("detail")) || sheet("用量与费用","请刷新页面加载新版本。",""),
  };
  dialog.dataset.sheet = name;
  dialog.innerHTML = anchors[name]();
  chooser?.enhance(dialog);
  if (name === "model") apiPanel.mount();
  if (name === "viewer") documents.mount();
  dialog.scrollTop = 0;
  if (name === "cash") {
    dialog.dataset.cash = data.view;
  } else delete dialog.dataset.cash;
  if (!alreadyOpen) {
    dialog.showModal();
    experience.overlay(true);
    if (name !== "history") experience.sheet(dialog, matchMedia("(max-width: 599px)").matches);
  }
  screenPrivacy?.sync();
  if (name === "usage") balanceMonitor?.sync();
  const active = dialog.querySelector(".bucket-grid [aria-pressed=true]");
  if (active) active.parentElement.scrollTop = Math.max(0,active.offsetTop-5);
  const initial = dialog.querySelector("[autofocus]");
  if (initial) initial.focus({ preventScroll: true });
  else if (!["model","viewer","documents"].includes(name) && dialog.dataset.cash !== "editor" && matchMedia("(pointer: fine)").matches) dialog.querySelector("input:not([type=checkbox],[type=hidden],[hidden])")?.focus();
}

function closeDialog() {
  cancelDismiss();
  if (ui.dialog === "cash") {
    documents?.cancelRead();
    cash.clearFiles();
    if (ui.dialogData?.view?.startsWith("import-"))dialog.replaceChildren();
  }
  const assistantSheet = ui.dialog === "assistantPanel";
  const apiKey = dialog.querySelector("input[name=key]");
  if (apiKey) apiKey.value = "";
  if (ui.dialog === "noteCapture" && pendingNoteSave) keepNoteSave(null);
  if (dialog.open) {
    dialog.close();
    experience.overlay(false);
  }
  if (ui.dialog === "model" || ui.dialog === "usage") dialog.replaceChildren();
  if (ui.dialog === "viewer" || ui.dialog === "documents") documents?.clear();
  ui.dialog = "";
  ui.dialogData = null;
  screenPrivacy?.sync();
  if (assistantSheet) app.querySelector(".chat-composer [data-action=assistant-tools]")?.focus({ preventScroll: true });
}

async function loadAdmin() {
  assign(await request("/api/admin"));
  if (currentPage() === "admin") render();
}

function resetAssistantInput() {
  ui.billReceipt=null;
  chat.excerpts?.clear();
  ui.draft = "";
  ui.toolId = "";
  ui.shareSchedule = false;
  ui.chatRevision += 1;
}

function closeTemporaryChat() {
  ui.temporary = false;
  ui.tempMessages = [];
  resetAssistantInput();
}

async function dispatch(buttonNode) {
  const { action: command, id } = buttonNode.dataset;
  if (command.startsWith("cash-")) return cash.handle(buttonNode);
  if (["choose-day", "shift-day", "scene-change", "choose-minutes", "task-view", "habit-week", "chat-tool"].includes(command)) experience.haptic();
  const state = ui.state;
  const date = state.day;
  const props = ui.dialogData;
  const find = (items) => items.find((entry) => entry.id === id);
  switch (command) {
    case "scene-menu": return show("designs");
    case "more": return show("more");
    case "scene-change": {
      closeDialog();
      const update = () => {
        scenes.change(id);
        experience.setTheme(state.settings.theme, "");
        render(true);
        window.scrollTo(0, 0);
        app.querySelector(".scene-switch")?.focus({ preventScroll: true });
      };
      return experience.effects.switchScene(update);
    }
    case "choose-day":
    case "shift-day":
      return scenes.chooseDay(command === "choose-day" ? buttonNode.dataset.date :
        plusDays(scenes.day(), Number(buttonNode.dataset.delta)), render);
    case "choose-minutes": {
      scenes.setMinutes(Number(buttonNode.dataset.minutes));
      render();
      app.querySelector(".presets [aria-pressed=true]")?.focus({ preventScroll: true });
      return experience.effects.animate(app.querySelector(".digits"), { opacity: [.3, 1], transform: ["translateY(-5px)", "none"] }, 260);
    }
    case "pick-task":
      await action("task.next", { id });
      render();
      app.querySelector(".instrument")?.scrollIntoView({ block: "nearest", behavior: experience.effects.reduced() ? "instant" : "smooth" });
      return;
    case "note-new": return show("noteCapture", { model: noteCaptureModel() });
    case "note-browse":
      closeDialog();
      return navTo("notes");
    case "note-open": return show("noteDetail", { note: find(state.notes), id });
    case "note-edit": return show("noteEdit", { note: find(state.notes), id });
    case "note-delete": return show("noteDelete", { note: find(state.notes), id });
    case "note-topic-new": return show("noteTopic");
    case "note-topic-accept": {
      const note = state.notes.find((item) => item.id === props.id);
      await action("note.topic.accept", { id: note.id, version: note.version });
      renderWithDraftFocus();
      return show("noteDetail", { note: ui.state.notes.find(({ id }) => id === props.id), id: props.id });
    }
    case "note-archive-retry":
      noteArchiveFailures.delete(props.id);
      return scheduleNoteArchives();
    case "notes-clear":
      ui.noteQuery = ui.noteTopic = ui.noteTag = "";
      render();
      return app.querySelector("#note-query")?.focus({ preventScroll: true });
    case "new-task": return show("task", {
      date: currentPage() === "today" && scenes.day() !== date ? scenes.day() : "",
      categoryId: ui.category,
    });
    case "edit-task": return show("task", { task: find(state.tasks) });
    case "close": return dismissDialog();
    case "plan-open": return show("plan");
    case "category-add": return show("category");
    case "category-manage":
      ui.managingCategories = !ui.managingCategories;
      toast.className = "toast";
      render();
      revealCategoryManager();
      experience.effects.animate(app.querySelector(".category-rows,.category-index .dimension-list"),
        { opacity:[.4,1], transform:["translateY(-4px)","none"] }, 190);
      return;
    case "category-delete": {
      const item = find(state.categories);
      if (!item) return render();
      return show("categoryDelete", {item});
    }
    case "goal-new": return show("goal");
    case "goal-edit": return show("goal", { goal: find(state.goals) });
    case "habit-new": return show("habit");
    case "habit-edit": return show("habit", { habit: find(state.habits) });
    case "habit-day": {
      const habit = find(state.habits);
      const today = buttonNode.hasAttribute("data-today");
      if (today && habit.summary.paused) return notify("今天已暂停记录。");
      return show("habitDay", { habit, today, date: today ? date : buttonNode.dataset.date });
    }
    case "ledger-ai":
      if (chatBlock()) return notify(chatBlock()+"，请点击「记一笔」手动填写。");
      return show("ledgerAi");
    case "ledger-new": return cash.start();
    case "ledger-edit": return cash.edit(find(state.ledger));
    case "role-new": return show("role");
    case "chat-roles": return show("chatRoles");
    case "chat-role":
      if (id === state.settings.roleId) return closeDialog();
      await action("settings.update", { roleId: id });
      closeTemporaryChat();
      closeDialog();
      break;
    case "chat-date":
      ui.agendaDate=buttonNode.dataset.date;
      return navTo("today");
    case "chat-latest": {
      const log = document.getElementById("chat-log");
      const reduced = document.documentElement.hasAttribute("data-reduced-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;
      log.scrollTo({ top: log.scrollHeight, behavior: reduced ? "instant" : "smooth" });
      return;
    }
    case "chat-quote": return chat.excerpts.add(buttonNode);
    case "excerpt-control": return chat.excerpts.operate(buttonNode);
    case "chat-copy": {
      const reply = buttonNode.closest(".message-body").querySelector(".bubble");
      try {
        await navigator.clipboard.writeText(reply.dataset.reply ?? reply.textContent);
        buttonNode.innerHTML = icon("check");
        setTimeout(() => { buttonNode.innerHTML = icon("chatCopy"); }, 1500);
      } catch {
        const selection = getSelection();
        selection.selectAllChildren(reply);
        notify("已选中回复，请长按复制。");
      }
      return;
    }
    case "memory-delete": return show("memory", { id });
    case "memory-add": return show("memoryEdit");
    case "memory-edit": return show("memoryEdit", { item: find(state.memories) });
    case "thread-history": return show("history");
    case "thread-delete": return show("threadDelete", { id });
    case "usage-open": return show("usage");
    case "release-open": return show("release");
    case "release-chat":
      closeDialog();
      return navTo("assistant");
    case "balance-refresh": return balanceMonitor?.refresh();
    case "chat-recheck":
      await ensureBusinessDay(true);
      ui.chatFailure="";
      renderWithDraftFocus();
      return notify(chatBlock() || "可重新尝试发送，未自动重发。");
    case "model-open":
      if (["settings","assistant"].includes(currentPage())) {
        ui.shareSchedule=false;
        if (currentPage()==="assistant") render();
        show("model");
      }
      return;
    case "proposal-open": return show("proposal", { proposal: find(state.proposals) });
    case "theme-preview":
      return experience.setTheme(state.settings.theme, buttonNode.dataset.period);
    case "theme-reset":
      experience.setTheme(state.settings.theme, "");
      app.querySelector(".theme-mode select")?.focus({ preventScroll: true });
      return;
    case "filter-category":
      ui.category = id;
      return render();
    case "task-view":
      ui.taskView = id;
      render();
      return app.querySelector('[data-action="task-view"][aria-pressed=true]')?.focus({ preventScroll:true });
    case "habit-week":
      ui.habitWeek = Number(id);
      render();
      return app.querySelector('[data-action="habit-week"][aria-pressed=true]')?.focus({ preventScroll:true });
    case "assistant-panel":
      ui.panel = id === "memory" ? "memory" : "tools";
      return render();
    case "assistant-tools":
      if (buttonNode.dataset.panel === "tools") ui.panel = "tools";
      return show("assistantPanel");
    case "chat-share": {
      const input=document.querySelector("#message");
      const range=[input.selectionStart,input.selectionEnd];
      ui.shareSchedule=!ui.shareSchedule;
      experience.haptic();
      render();
      if (document.documentElement.hasAttribute("data-keyboard")) {
        const next=document.querySelector("#message");
        next.focus({preventScroll:true});
        next.setSelectionRange(...range);
      }
      return;
    }
    case "chat-tool": {
      if (chatBlock()) return notify(chatBlock()+"，请先手动记录。");
      const tool = find(ui.tools);
      if(tool.id==="bills.prepare"){
        if(chat.slash(ui.draft))ui.draft="";
        ui.shareSchedule=false;
        if(ui.dialog==="assistantPanel")closeDialog();
        render();
        return documents.pickBill();
      }
      const previous = ui.tools.find((item) => item.id === ui.toolId);
      if (!ui.draft.trim() || ui.draft === previous?.example || chat.slash(ui.draft)) ui.draft = tool.example;
      ui.shareSchedule=false;
      ui.toolId = tool.id;
      if (ui.dialog === "assistantPanel") closeDialog();
      render();
      document.querySelector("#message")?.focus();
      return;
    }
    case "chat-tool-clear":
      ui.toolId = "";
      render();
      document.querySelector("#message")?.focus();
      return;
    case "memory-insert": {
      const item = find(state.memories);
      ui.draft = `${ui.draft ? `${ui.draft} ` : ""}参考偏好「${item.content}」。`.slice(0, 1000);
      ui.toolId = "";
      if (ui.dialog === "assistantPanel") closeDialog();
      render();
      document.querySelector("#message")?.focus();
      return;
    }
    case "thread-temporary": {
      const makeTemporary = !ui.temporary;
      closeTemporaryChat();
      ui.temporary = makeTemporary;
      break;
    }
    case "thread-new":
      await action("thread.new");
      closeTemporaryChat();
      if (ui.dialog === "history") closeDialog();
      break;
    case "thread-select":
      await action("thread.select", { id });
      closeTemporaryChat();
      closeDialog();
      if (currentPage() !== "assistant") navTo("assistant");
      break;
    case "task-toggle":
    case "task-complete": {
      await action("task.toggle", { id, done: command === "task-complete" || !find(state.tasks).done });
      render();
      const toggle = app.querySelector(`[data-action="task-toggle"][data-id="${CSS.escape(id)}"]`);
      if (toggle?.getAttribute("aria-pressed") === "true") experience.confirm(toggle.querySelector(".icon"));
      if (command === "task-toggle") toggle?.focus({ preventScroll: true });
      return;
    }
    case "focus-start":
      await action("focus.start", { id, ...(buttonNode.dataset.minutes ? {minutes:Number(buttonNode.dataset.minutes)} : {}) });
      render();
      app.querySelector(".focus-active, .instrument, .hero-countdown")?.scrollIntoView({ block: "nearest", behavior: experience.effects.reduced() ? "instant" : "smooth" });
      experience.effects.animate(app.querySelector(".focus-active, .timer-actions, .hero-countdown"), { opacity: [0, 1], transform: ["translateY(8px) scale(.985)", "none"] }, 360);
      return;
    case "focus-stop":
    case "focus-pause":
    case "focus-resume":
      await action(command.replace("-", "."));
      break;
    case "next-task": {
      const options = state.tasks.filter((task) => !task.fixed && !task.done && task.date <= date);
      if (options.length < 2) return notify("目前只有这一件可以开始的待办。");
      const index = options.findIndex((task) => task.id === id);
      await action("task.next", { id: options[(index + 1) % options.length].id });
      break;
    }
    case "goal-mark": {
      const mark = find(state.goals).milestones.find((item) => item.id === buttonNode.dataset.mark);
      await action("goal.mark", { id, milestoneId: mark.id, done: !mark.done });
      break;
    }
    case "goal-reward":
      await action("goal.reward", { id });
      break;
    case "habit-pause":
      await action("habit.pause", { id, day: date, paused: buttonNode.dataset.paused !== "true" });
      break;
    case "habit-status":
      await action("habit.record", { id: props.habit.id, date: props.date, day: date, status: buttonNode.dataset.status });
      await dismissDialog();
      break;
    case "habit-task":
      return show("task", { title: find(state.habits).alternative, categoryId: categoryFor("health")?.id || "" });
    case "proposal-dismiss":
      await action("proposal.decide", { id: props.proposal.id, dismiss: true });
      closeDialog();
      break;
    case "add-mark": {
      const field = dialog.querySelector(".milestone-editors");
      if (field.children.length >= 12) return notify("最多添加 12 个里程碑。", true);
      field.insertAdjacentHTML("beforeend", milestoneEditor());
      chooser?.enhance(field.lastElementChild);
      field.lastElementChild.querySelector("[name=mark]").focus();
      return;
    }
    case "remove-mark": {
      const row = buttonNode.closest(".milestone-editor");
      if (row.parentElement.children.length === 1) return notify("保留至少一个里程碑。", true);
      row.remove();
      return;
    }
    case "admin-refresh":
      await loadAdmin();
      return notify("运行状态已刷新。");
    default:
      return;
  }
  render();
}

function readMilestones(formNode) {
  const milestones = Array.from(formNode.querySelectorAll(".milestone-editor")).map((row) => ({
    id: row.dataset.mark, title: row.querySelector("[name=mark]").value.trim(), taskId: row.querySelector("[name=linkedTask]").value,
  }));
  if (milestones.some((item) => !item.title)) throw new Error("请填写每个里程碑的名称，或移除空白行。");
  return milestones;
}

async function submitForm(formNode, date, submitter) {
  const formName = formNode.dataset.form;
  const values = Object.fromEntries(new FormData(formNode));
  if (formName.startsWith("cash-")) return cash.submit(formName.slice(5),values,submitter?.hasAttribute("data-again"));
  const props = ui.dialogData;
  switch (formName) {
    case "usage": {
      const reset=["input","hit","output"].every(key=>!values[key].trim());
      await action("model.pricing",{model:ui.models.selected,window:Number(values.window),rate:values,reset});
      break;
    }
    case "jot":
      await action("task.save", { title: values.title, date: scenes.day(), categoryId: ui.category, duration: 15 });
      ui.jot = "";
      render();
      document.getElementById("jot")?.focus({ preventScroll: true });
      experience.effects.animate(app.querySelector(".paper-lines .entry-row:last-child"),
        { opacity: [0, 1], transform: ["translateY(-10px)", "none"] }, 340);
      return;
    case "note-create": {
      const archiveModel = values.useModel && props.model ? { provider: props.model.id, model: props.model.model } : undefined;
      await saveNote(values.text, archiveModel, props.model, date);
      ui.noteQuery = ui.noteTopic = ui.noteTag = "";
      navTo("notes");
      break;
    }
    case "note-edit":
      await action("note.edit", { id: props.id, version: props.note.version, text: values.text,
        title: values.title, topicId: values.topicId, tags: values.tags.split(/[，,、\n]+/u).map((tag) => tag.trim()).filter(Boolean) });
      break;
    case "note-delete":
      await action("note.remove", { id: props.id, version: props.note.version });
      noteArchiveFailures.delete(props.id);
      break;
    case "note-topic":
      await action("note.topic.create", { name: values.name });
      break;
    case "task":
      await action("task.save", { ...values, id: props.task?.id, version: props.task?.version, fixed: Boolean(values.fixed) });
      break;
    case "category":
      await action("category.add", values);
      break;
    case "category-delete":
      await action("category.delete", {id:props.item.id, targetId:values.targetId || ""});
      experience.haptic("confirm");
      break;
    case "goal": {
      const { title, date: goalDate, reward } = values;
      await action("goal.save", { id: props.goal?.id, title, date: goalDate, reward, milestones: readMilestones(formNode) });
      break;
    }
    case "habit":
      await action("habit.save", { ...values, id: props.habit?.id, day: date });
      break;
    case "role":
      await action("role.add", values);
      closeTemporaryChat();
      break;
    case "memory":
      await action("memory.remove", { id: props.id });
      break;
    case "memory-save":
      await action("memory.save", { ...values, id: props.item?.id, version: props.item?.version });
      break;
    case "thread-delete":
      await action("thread.remove", { id: props.id });
      break;
    case "plan": {
      const result = await action("plan.preview", { ...values, day: date, allowOverdue: Boolean(values.allowOverdue) });
      if (!result.proposal) return;
      return show("proposal", { proposal: result.proposal });
    }
    case "proposal": {
      const type = props.proposal.type;
      await action("proposal.decide", { id: props.proposal.id,
        taskIds: type==="plan"?new FormData(formNode).getAll("taskIds"):undefined,
        fields: type === "goal" ? { ...values, milestones: readMilestones(formNode) } :
          ["ledger", "task", "habit"].includes(type) ? values : undefined,
        content: values.content, scope: values.scope, kind: values.kind, acceptDuplicate: Boolean(values.acceptDuplicate) });
      break;
    }
    case "chat":
    case "quick-chat":
    case "ledger-ai": {
      const isChat = formName === "chat";
      if (chatBlock()) {
        if (formName!=="ledger-ai") renderWithDraftFocus();
        return notify(chatBlock()+"，请先手动记录。");
      }
      const isTemporary = isChat && ui.temporary;
      const payload = { text: values.text, from: formName === "ledger-ai" ? undefined : defaultStart(), mode: formName === "ledger-ai" ? "ledger" : "",
        roleId: ui.state.settings.roleId, threadId: isTemporary ? "" : activeThread()?.id,
        temporary: isTemporary, tool: isChat ? ui.toolId : "" };
      const {id, model, base} = ui.models.selected;
      payload.chatModel = {id, model, base};
      if(isChat)payload.streamReply=true;
      if (isChat && ui.shareSchedule) payload.shareSchedule=true;
      if (isChat && !payload.tool && !isTemporary) payload.references=chat.excerpts?.payload();
      if (isChat && chat.slash(payload.text)) {
        ui.busy=false;
        chat.commands();
        return;
      }
      let finishPending;
      const onStart=id=>{ if(isChat) finishPending=chat.pending(payload,id); };
      const temporaryId=isTemporary && requestId();
      if (isTemporary) onStart(temporaryId);
      let result;
      try {
        const intent = { formName, text: payload.text, references:payload.references, roleId: payload.roleId, tool: payload.tool, chatModel:payload.chatModel, shareSchedule:payload.shareSchedule, revision: isChat ? ui.chatRevision : 0 };
        result = isTemporary ? await request("/api/assistant", { ...payload, requestId: temporaryId }, date) :
          await send("/api/assistant", payload, { day: date, intent, onStart });
      } catch (error) {
        if (error.status===499 && isChat) {
          ui.shareSchedule=false;
          finishPending?.();
          finishPending=null;
          renderWithDraftFocus();
          const status=document.getElementById("assistant-composer-note");
          if (status) {
            status.textContent=error.message;
            setTimeout(()=>{ if(status.isConnected && status.textContent===error.message) status.textContent=""; },2400);
          }
          return;
        }
        if (error.status === 409 && payload.chatModel) {
          ui.shareSchedule=false;
          await ensureBusinessDay(true);
          renderWithDraftFocus();
        }
        if (error.chatUnavailable || error instanceof TypeError || [401,502,503,504].includes(error.status)) {
          ui.chatFailure=error.chatUnavailable || "failure";
          ui.shareSchedule=false;
          finishPending?.();
          finishPending=null;
          renderWithDraftFocus();
          if (formName!=="ledger-ai") return notify(error.message || chatBlock(),true);
        }
        throw error;
      } finally {
        finishPending?.();
      }
      await applyMutationResponse(result);
      balanceMonitor?.afterReply();
      if (isTemporary) {
        if (ui.temporary && currentPage() === "assistant") {
          ui.tempMessages.push({ who: "user", text: values.text }, {
            who: "assistant", text: result.result.reply, trace: result.result.trace, model: result.result.model,
          });
          ui.tempMessages = ui.tempMessages.slice(-32);
        }
      }
      if (isChat) resetAssistantInput();
      if (formName === "quick-chat") ui.quickDraft = "";
      if (formName === "ledger-ai") {
        if (!result.result.proposals.length) return reportFormError(formNode, new Error(result.result.reply));
        const proposal = result.result.proposals[0];
        if (result.result.proposals.length > 1) {
          navTo("assistant");
          break;
        }
        render();
        if (proposal && proposal.status !== "applied") return show("proposal", { proposal });
        notify(result.result.reply);
      } else {
        navTo("assistant");
      }
      break;
    }
    default:
      return;
  }
  if (dialog.open && formNode.isConnected && ["task", "ledger", "goal", "habit", "category", "category-delete", "proposal"].includes(formName)) {
    await dismissDialog();
  } else closeDialog();
  render();
  if (formName === "category-delete") revealCategoryManager();
}

function reportFormError(formNode, error) {
  const area = formNode.querySelector(".form-error");
  if (area) {
    area.hidden = false;
    area.textContent = error.message;
    const duplicate = formNode.querySelector("[data-duplicate]");
    if (duplicate && error.message.includes("重复")) duplicate.hidden = false;
    experience.effects.animate(area, { transform:["translateX(-5px)", "translateX(4px)", "none"] }, 230);
    area.scrollIntoView({ block: "nearest" });
    if (formNode.dataset.form === "note-create" && (error.retryable || error instanceof TypeError)) {
      formNode.querySelector('button[type="submit"]').textContent = "重试保存";
    }
  } else {
    notify(error.message, true);
  }
}

let swipe;
let preventTap = false;
app.addEventListener("pointerdown", event => {
  const area = event.target.closest("[data-swipe], .coast-week");
  if (!area || ui.busy || !event.isPrimary || event.button || event.target.closest("input,select")) return;
  const panel = app.querySelector("[data-swipe]");
  swipe = { area, panel, id: event.pointerId, x: event.clientX, y: event.clientY, captured: false };
});
app.addEventListener("pointermove", event => {
  if (!swipe || swipe.id !== event.pointerId) return;
  const dx = event.clientX - swipe.x;
  if (!swipe.captured) {
    if (Math.abs(event.clientY - swipe.y) > 12) { swipe = null; return; }
    if (Math.abs(dx) < 12) return;
    swipe.area.setPointerCapture(event.pointerId);
    swipe.captured = true;
  }
  if (!experience.effects.reduced()) swipe.panel.style.transform = `translateX(${Math.tanh(dx / 150) * 55}px)`;
});
function releaseSwipe(event) {
  if (!swipe || swipe.id !== event.pointerId) return;
  const { captured, x, panel } = swipe;
  swipe = null;
  if (!captured) return;
  preventTap = true;
  setTimeout(() => { preventTap = false; }, 0);
  const dx = event.clientX - x;
  const offset = panel.style.transform;
  panel.style.transform = "";
  if (event.type === "pointerup" && Math.abs(dx) > 48 && !ui.busy && panel.isConnected) {
    scenes.chooseDay(plusDays(scenes.day(), dx > 0 ? -1 : 1), render);
  } else if (offset) experience.effects.animate(panel, { transform: [offset, "none"] }, 275);
}
app.addEventListener("pointerup", releaseSwipe);
app.addEventListener("pointercancel", releaseSwipe);
app.addEventListener("pointerleave", event => { if (swipe && !swipe.captured) releaseSwipe(event); });
app.addEventListener("pointermove", event => {
  const glass = event.target.closest(".glass");
  if (!glass || event.pointerType !== "mouse" || experience.effects.reduced()) return;
  const rect = glass.getBoundingClientRect();
  glass.style.setProperty("--shine", `${event.clientX - rect.x}px ${event.clientY - rect.y}px`);
});
document.addEventListener("click", async (event) => {
  if (event.target.closest("#chooser")) return;
  if (dialog.hasAttribute("data-closing")) { event.preventDefault(); return; }
  if (preventTap) { event.preventDefault(); return; }
  if (event.target.closest('[href="#today"]') && currentPage() === "today" && !dialog.open && ui.state) {
    scenes.chooseDay(ui.state.day, render);
    window.scrollTo(0, 0);
  }
  const skip = event.target.closest(".skip-link");
  if (skip) {
    event.preventDefault();
    document.querySelector("#main")?.focus();
    return;
  }
  if (!ui.busy && chooser?.click(event.target)) { event.preventDefault(); return; }
  if (!ui.busy && dialog.open) controls.click(event.target);
  const buttonNode = event.target.closest("[data-action]");
  if (!buttonNode || !ui.state || ui.busy || buttonNode.disabled) return;
  const rect = buttonNode.getBoundingClientRect();
  ui.origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  ui.busy = true;
  try {
    if (buttonNode.dataset.action !== "close") await ensureBusinessDay();
    if (ui.state.day !== renderedDay) renderWithDraftFocus();
    await dispatch(buttonNode);
  } catch (error) {
    notify(error.message, true);
  } finally {
    ui.busy = false;
    if (ui.state?.day !== localDay()) void refreshVisibleWorkspace();
  }
});

document.addEventListener("submit", async (event) => {
  const formNode = event.target.closest("form[data-form]");
  if (!formNode) return;
  event.preventDefault();
  if (ui.busy) return;
  toast.className = "toast";
  ui.busy = true;
  const submit = formNode.querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    const date = await ensureBusinessDay();
    for (const field of formNode.querySelectorAll("[data-date-offset]")) field.removeAttribute("data-date-offset");
    await submitForm(formNode, date, event.submitter);
  } catch (error) {
    reportFormError(formNode, error);
  } finally {
    ui.busy = false;
    if (submit) submit.disabled = false;
    if (formNode.dataset.form==="chat" && formNode.isConnected) resizeChatInput(formNode.querySelector("#message"));
    if (ui.state?.day && ui.state.day !== renderedDay) renderWithDraftFocus();
    if (ui.state?.day !== localDay()) void refreshVisibleWorkspace();
  }
});

document.addEventListener("keydown", (event) => {
  if(chat?.key(event)) return;
  if (event.target.id !== "message" || event.key !== "Enter" || event.isComposing || event.keyCode === 229 ||
      event.shiftKey || event.altKey || (matchMedia("(pointer: coarse)").matches && !event.ctrlKey && !event.metaKey)) return;
  event.preventDefault();
  if ((event.target.value.trim() || chat?.excerpts?.hasComment()) && !event.repeat) event.target.form.requestSubmit();
});

document.addEventListener("input", (event) => {
  if (event.target.id === "message") {
    ui.draft = event.target.value;
    if(!event.isComposing) chat.commands();
    event.target.form.querySelector(".form-error").hidden=true;
    resizeChatInput(event.target);
  }
  if (event.target.id === "history-search") {
    const query = event.target.value.trim().toLowerCase();
    const rows = dialog.querySelectorAll(".history-list section");
    for (const row of rows) row.hidden = !row.querySelector(".task-title").textContent.toLowerCase().includes(query);
    dialog.querySelector("#history-empty").hidden = [...rows].some((row) => !row.hidden);
  }
  if (event.target.id === "quick-chat") ui.quickDraft = event.target.value;
  if (event.target.id === "jot") ui.jot = event.target.value;
  if (event.target.id === "note-query") {
    ui.noteQuery = event.target.value;
    updateNoteResults();
  }
  if (event.target.hasAttribute("data-date-offset")) event.target.removeAttribute("data-date-offset");
});

document.addEventListener("change", async (event) => {
  const field = event.target;
  if (dialog.open) controls.change(field);
  if (field.id === "agenda-category") {
    ui.category = field.value;
    render();
    document.getElementById(field.id)?.nextElementSibling?.focus({ preventScroll: true });
    return;
  }
  if (field.id === "note-topic") {
    ui.noteTopic = field.value;
    return updateNoteResults();
  }
  if (field.id === "note-tag") {
    ui.noteTag = field.value;
    return updateNoteResults();
  }
  if (field.hasAttribute("data-date-offset")) field.removeAttribute("data-date-offset");
  if (!ui.state || ui.busy || (!field.dataset.toggle && !field.dataset.choice)) return;
  ui.busy = true;
  try {
    await ensureBusinessDay();
    const setting = field.dataset.toggle;
    if (setting?.startsWith("admin-")) await action("admin.flags", { [setting.slice(6)]: field.checked });
    else if (field.dataset.choice==="captureMode") await action("settings.update",{captureMode:field.value});
    else if (setting?.startsWith("capture-")) await action("settings.update",{capturePage:setting.slice(8),blockCapture:field.checked});
    else if (setting?.startsWith("tool-")) await action("settings.update", { toolScope: setting.slice(5), allowed: field.checked });
    else if (setting === "thread-memory") await action("thread.memory", { id: activeThread()?.id, enabled: field.checked });
    else if (setting) await action("settings.update", { [setting]: field.checked });
    else if (field.dataset.choice === "theme") {
      await action("settings.update", { theme: field.value });
      experience.setTheme(ui.state.settings.theme, "");
    }
  } catch (error) {
    notify(error.message, true);
  } finally {
    render();
    if (field.dataset.choice === "theme") app.querySelector(".theme-mode select")?.focus({ preventScroll: true });
    ui.busy = false;
  }
});

dialog.addEventListener("click", (event) => {
  if (event.target.closest("a") && ui.dialog === "more") closeDialog();
  if (event.target === dialog && ["designs", "more"].includes(ui.dialog) && !ui.busy) {
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dismissDialog();
  }
  if (ui.dialog === "history" && event.target === dialog && event.clientX > dialog.getBoundingClientRect().right && !ui.busy) closeDialog();
});
dialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  if (!ui.busy) dismissDialog();
});
narrowAssistant.addEventListener("change", (event) => {
  if (!event.matches && ui.dialog === "assistantPanel") closeDialog();
});
window.rixuHandleBack = () => {
  if (documents?.hide()) return true;
  if (chooser?.close()) return true;
  if (!dialog.open && chat?.excerpts?.back()) return true;
  if (!dialog.open && document.getElementById("chat-commands")?.hidden===false) {
    chat.close();
    return true;
  }
  if (!dialog.open) return false;
  if (!ui.busy) dismissDialog();
  return true;
};

window.addEventListener("hashchange", () => {
  if (!ui.state) return;
  chooser?.close();
  closeDialog();
  if (currentPage() !== "assistant" && ui.temporary) closeTemporaryChat();
  if (currentPage() !== "assistant") {ui.shareSchedule=false;ui.billReceipt=null;}
  ui.category = "";
  if (currentPage() === "today") scenes.resetDay(ui.agendaDate);
  ui.agendaDate="";
  render(true);
  window.scrollTo({ top: 0, behavior: "instant" });
  void refreshVisibleWorkspace();
  if (currentPage() === "admin") loadAdmin().catch((error) => notify(error.message, true));
});

document.addEventListener("visibilitychange", refreshVisibleWorkspace);
window.addEventListener("pageshow", refreshVisibleWorkspace);
window.addEventListener("focus", refreshVisibleWorkspace);
window.addEventListener("rixu-resume", refreshVisibleWorkspace);
for(const event of ["online","offline"]) window.addEventListener(event,async()=>{
  if(!ui.state) return;
  if(event==="online") ui.chatFailure="";
  else ui.shareSchedule=false;
  if(ui.busy || document.hidden) return;
  await ensureBusinessDay(true).catch(()=>{});
  if(!ui.busy && ["assistant","today","ledger","settings"].includes(currentPage())) renderWithDraftFocus();
});

async function boot() {
  try {
    await ensureBusinessDay();
    render(true);
    void recoverAgentTurns();
    if (supportsNotes() && ["today", "notes"].includes(currentPage())) {
      restoreNoteSave();
      if (pendingNoteSave) show("noteCapture", { model: noteCaptureModel() });
    }
    if (currentPage() === "admin") await loadAdmin();
  } catch (error) {
    app.innerHTML = `<main class="boot"><div class="brand-mark"></div><h1>暂时无法载入工作区</h1><p>${h(error.message)}</p></main>`;
  }
}

boot();
