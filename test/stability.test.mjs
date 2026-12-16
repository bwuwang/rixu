import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { chatGateway, runTool } from "./fixtures/chat-model.mjs";
import { createInitialState, applyAction } from "../src/domain.mjs";
import { createPreviewApi } from "../src/preview.mjs";

const day = "2026-12-31";
const tomorrow = "2027-01-01";
const clientSource = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const task = (title, requestId) => ({ type: "task.save", title, date: day, duration: 10, requestId });
const fingerprint = (input) => createHash("sha256").update(JSON.stringify(input)).digest("hex");

function isolatedOrigin(legacy = null) {
  const contents = legacy && JSON.stringify(legacy);
  const db = new IDBFactory();
  const localStorage = {
    getItem() { return contents; },
    setItem() { assert.fail("读取和迁移都不得改写旧存储"); },
  };
  return {
    open(modelGateway) { return createPreviewApi({ database: () => db, storage: () => localStorage, modelGateway }); },
  };
}

test("离线双标签页读取与并发提交均保留最新工作区，重开可复查", async () => {
  const origin = isolatedOrigin();
  const a = origin.open();
  const b = origin.open();
  await a("/api/state", undefined, day);
  await b("/api/state", undefined, day);
  const first = task("甲页新增", "task-a-save-in-december");
  await Promise.all([a("/api/action", first, day), b("/api/action", first, day)]);
  const fromB = await b("/api/state", undefined, day);
  assert.ok(fromB.state.tasks.some(({ title }) => title === first.title), "B 读取看不到 A 的提交");
  const second = task("甲页并发", "task-a-concurrent-save");
  const third = task("乙页并发", "task-b-concurrent-save");
  await Promise.all([a("/api/action", second, day), b("/api/action", third, day)]);
  const reopened = origin.open();
  const retried = await reopened("/api/action", first, day);
  for (const {title} of [first, second, third]) {
    assert.equal(retried.state.tasks.filter((item) => item.title === title).length, 1, title);
  }
});

test("离线写入失败须拒绝保存，再提交同一请求只应用一次", async (t) => {
  const origin = isolatedOrigin();
  const a = origin.open();
  await a("/api/state", undefined, day);
  const input = task("模拟失败后重试", "task-atomic-save-retry");
  const storeAdd = IDBObjectStore.prototype.add;
  let abortNext = true;
  t.mock.method(IDBObjectStore.prototype, "add", function (entry, key) {
    if (abortNext && key === `receipt:${input.requestId}`) {
      this.transaction.abort();
      return;
    }
    return storeAdd.call(this, entry, key);
  });
  await assert.rejects(a("/api/action", input, day), /保存失败|未保存/);
  const after = await a("/api/state", undefined, day);
  assert.ok(!after.state.tasks.some(({ title }) => title === input.title));
  abortNext = false;
  await a("/api/action", input, day);
  const retried = await origin.open()("/api/action", input, day);
  assert.equal(retried.state.tasks.filter(({ title }) => title === input.title).length, 1);
});

test("旧版工作区、已有普通回执和旧助手回执可以读取", async () => {
  const state = createInitialState(day);
  state.schema = 1;
  delete state.threads;
  delete state.settings.toolAccess;
  state.tasks[0].title = "旧工作区任务";
  const input = task("旧回执不得重复执行", "old-action-receipt-0001");
  const message = { text: "你好", requestId: "old-assistant-receipt" };
  const receipts = [
    { id: input.requestId, fingerprint: fingerprint(input), result: { notice: "原回执" } },
    { id: message.requestId, fingerprint: fingerprint(message), result: { reply: "旧助手回执", proposals: [] } },
  ];
  const origin = isolatedOrigin({ state, receipts });
  const a = origin.open();
  const snapshot = await a("/api/state", undefined, day);
  assert.equal(snapshot.state.schema, 2);
  assert.equal(snapshot.state.tasks[0].title, "旧工作区任务");
  assert.equal((await a("/api/action", input, day)).result.notice, "原回执");
  const oldReply = await a("/api/assistant", message, day);
  assert.match(oldReply.result.reply, /已处理/);
  assert.equal(oldReply.state.messages.length, 0);
  await a("/api/action", task("新版任务", "new-task-after-migration"), day);
  const b = origin.open();
  assert.equal((await b("/api/action", input, tomorrow)).result.notice, "原回执");
  assert.match((await b("/api/assistant", message, tomorrow)).result.reply, /已处理/);
  assert.equal((await b("/api/state", undefined, tomorrow)).state.tasks[0].title, "旧工作区任务");
});

test("离线跨月重试返回原操作卡，修改请求内容不复用回执", async () => {
  const origin = isolatedOrigin();
  const preview = origin.open();
  const input = { requestId: "previous-day-ledger-intent", mode: "ledger", text: "晚饭花了 45 元" };
  const first = await origin.open(chatGateway)("/api/assistant", input, day);
  const retry = await preview("/api/assistant", input, tomorrow);
  assert.equal(retry.state.day, tomorrow);
  assert.equal(retry.result.proposals[0].id, first.result.proposals[0].id);
  assert.equal(retry.result.proposals[0].data.date, day);
  await assert.rejects(preview("/api/assistant", { ...input, text: "晚饭花了 46 元" }, tomorrow), /原操作不一致/);
});

const ledgerTotals = (state) => state.ledger.reduce((totals, item) => {
  if (!item.voided) totals[item.direction] += item.cents;
  return totals;
}, { income: 0, expense: 0 });

test("专用记账入口拒绝把假设与未付款语句计入账本", () => {
  for (const text of ["如果晚饭花了 45 元", "晚饭还没付 45 元", "如果是昨天，晚饭花了 45 元",
    "咖啡花了 12 元，如果晚饭花了 45 元", "准备付 45 元", "晚饭差点花了 45 元"]) {
    const state = createInitialState(day);
    state.settings.autoLedger = true;
    const before = ledgerTotals(state);
    const count = state.ledger.length;
    const result = runTool(state, { day, mode: "ledger", text });
    assert.deepEqual({ count: state.ledger.length, ...ledgerTotals(state) }, { count, ...before }, text);
    assert.equal(result.proposals.length, 0, text);
    assert.match(result.reply, /实际发生|实际支付|实际收到/, text);
  }
});

test("明确单笔、疑似重复、退款和简写金额各走对应路径", () => {
  const state = createInitialState(day);
  state.settings.autoLedger = true;
  const before = ledgerTotals(state);
  const count = state.ledger.length;
  const enter = (text) => runTool(state, { day, mode: "ledger", text }).proposals[0];
  const first = enter("晚饭花了 45 元。");
  assert.equal(first.status,"pending");
  assert.equal(state.ledger.length,count);
  applyAction(state,{type:"proposal.decide",id:first.id});
  assert.equal(enter("晚饭花了 45 元").status, "pending");
  const refund = enter("收到午饭退款 12 元");
  assert.equal(refund.status, "pending");
  assert.equal(refund.data.direction, "income");
  assert.equal(enter("奶茶 19 元").status, "pending");
  assert.equal(state.ledger.length, count + 1);
  assert.deepEqual(ledgerTotals(state), { expense: before.expense + 4500, income: before.income });
});

function fixedClock(month, date) {
  let time = +new Date(2026, month, date, 23, 59);
  const DateAt = class extends Date {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return time; }
  };
  return { DateAt, rollDay() { time += 2 * 60 * 1000; } };
}

function runClient(api, DateAt) {
  const listeners = new Map();
  const document = {
    querySelector() { return null; },
    documentElement: { dataset: {} },
    addEventListener(type, callback) { listeners.set(type, callback); },
    hidden: false,
  };
  const window = { rixuPreview: api, rixuExperience: { setTheme() {}, createScenes() {} }, addEventListener() {} };
  const client = clientSource.replace(/\bboot\(\);\s*$/, "window.client = { request, send, assign, defaultStart };");
  runInNewContext(client, { document: { ...document, querySelector(selector) {
    return ["#app", "#dialog"].includes(selector) ? { addEventListener() {}, querySelectorAll() { return []; } } : null;
  } }, window, Date: DateAt, crypto: webcrypto, TypeError, setInterval() {}, matchMedia: () => ({ addEventListener() {} }) });
  return window.client;
}

test("日期读取按固定时钟跨午夜及月底更新", async () => {
  for (const [month, date, before, after] of [[11, 30, "2026-12-30", day], [11, 31, day, tomorrow]]) {
    const clock = fixedClock(month, date);
    const client = runClient(async (path, data, requestedDay) => ({ state: { day: requestedDay, settings: {} } }), clock.DateAt);
    client.assign(await client.request("/api/state"));
    assert.equal((await client.request("/api/state")).state.day, before);
    clock.rollDay();
    assert.equal((await client.request("/api/state")).state.day, after);
  }
});

test("跨日重试固定请求日期、文本和默认开始时间", async () => {
  const clock = fixedClock(11, 31);
  const attempts = [];
  const client = runClient(async (path, data, requestedDay) => {
    attempts.push({ data, requestedDay });
    if (attempts.length === 1) throw new TypeError("模拟丢失响应");
    return { result: { notice: "使用原回执" } };
  }, clock.DateAt);
  const payload = { text: "添加待办：借一本书" };
  const send = () => client.send("/api/assistant", { ...payload, from: client.defaultStart() }, { intent: payload });
  await assert.rejects(send(), /丢失响应/);
  clock.rollDay();
  assert.equal((await send()).result.notice, "使用原回执");
  assert.deepEqual(attempts[0], attempts[1]);
  assert.equal(attempts[1].requestedDay, day);
});
