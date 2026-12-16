import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import test from "node:test";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { createApp } from "../server.mjs";
import { applyAction, createInitialState, exposeState, finishNoteArchive, upgradeWorkspace } from "../src/domain.mjs";
import { validateNoteArchive } from "../src/notes.mjs";
import { createPreviewApi } from "../src/preview.mjs";

const day = "2026-12-07";
const earlier = "2026-12-04";
const study = "用卡片复习英语单词，把错题按单元整理。";
const life = "做饭前先把晚餐食谱写成购物清单。";
const product = "给日序产品加个复习入口，用按钮提示下一步。";
const model = { provider: "openai", model: "gpt-4.1-mini" };
const modelFields = { title: "整理后的短标题", topic: "学习", tags: ["复习", "英语"], suggestedTopic: null };
const noteRef = ({ id, version }) => ({ id, version });
const topicName = (state, note) => state.noteTopics.find(({ id }) => id === note.topicId)?.name;
const archive = (state, note, output) => finishNoteArchive(state, noteRef(note), output);

function addNote(state, text, date = day, noteConnectionId) {
  const { noteId } = applyAction(state, { type: "note.create", text }, { day: date, noteConnectionId });
  return state.notes.find(({ id }) => id === noteId);
}

test("旧工作区原位升级，默认使用本地归档并保留旧业务数据", () => {
  const previous = createInitialState(day);
  const { notes, noteTopics, ...legacy } = previous;
  delete legacy.settings.noteModelArchive;
  assert.equal(upgradeWorkspace(legacy), legacy);
  assert.deepEqual(legacy.notes, []);
  assert.deepEqual(legacy.noteTopics.map(({ name }) => name), ["学习", "生活", "产品", "创意"]);
  assert.equal(legacy.settings.noteModelArchive, false);
  assert.deepEqual(legacy.tasks, previous.tasks);
  assert.deepEqual(legacy.habits, previous.habits);
});

test("本地保存原文和业务日，随后整理学习、生活与产品，标签可以跨主题", () => {
  const state = createInitialState(day);
  const inputs = [[`  ${study}\n再带一份例题。  `, "学习"], [life, "生活"], [product, "产品"]];
  for (const [text, theme] of inputs) {
    const note = addNote(state, text, earlier);
    assert.equal(note.text, text);
    assert.equal(note.day, earlier);
    assert.equal(note.archiveStatus, "pending");
    assert.equal(note.title, "");
    assert.equal(archive(state, note).updated, true);
    assert.equal(note.text, text);
    assert.equal(topicName(state, note), theme);
    assert.equal(note.archiveSource, "rules");
    assert.ok(note.title && note.tags.length <= 3);
    assert.equal(archive(state, note).updated, false);
  }
  assert.equal(state.notes.filter(({ tags }) => tags.includes("复习")).length, 2);
  assert.equal(state.notes[0].text, product);
});

test("不明确时留在待归档，新主题由用户采纳，并优先复用自定义主题", () => {
  const state = createInitialState(day);
  const vague = addNote(state, "回头再试一下那个办法。");
  archive(state, vague);
  assert.equal(vague.archiveStatus, "unfiled");
  assert.equal(vague.suggestedTopic, "");
  const trip = addNote(state, "记下旅行攻略和机票。");
  archive(state, trip);
  assert.equal(trip.archiveStatus, "unfiled");
  assert.equal(trip.suggestedTopic, "旅行");
  assert.equal(state.noteTopics.length, 4);
  applyAction(state, { type: "note.topic.accept", ...noteRef(trip) });
  assert.equal(topicName(state, trip), "旅行");
  assert.equal(state.noteTopics.length, 5);
  const topic = applyAction(state, { type: "note.topic.create", name: "日常观察" });
  assert.equal(applyAction(state, { type: "note.topic.create", name: " 日常观察 " }).topicId, topic.topicId);
  const detail = addNote(state, "日常观察：下午的窗帘影子变长了。");
  archive(state, detail);
  assert.equal(detail.topicId, topic.topicId);
});

test("离线写入中止保留原工作区，重试返回同一条记录，刷新可继续待归档任务", async (t) => {
  const db = new IDBFactory();
  const storage = { getItem: () => null };
  const open = () => createPreviewApi({ database: () => db, storage: () => storage });
  const preview = open();
  const input = { type: "note.create", text: study, requestId: randomUUID() };
  const original = IDBObjectStore.prototype.add;
  let abortNext = true;
  t.mock.method(IDBObjectStore.prototype, "add", function (record, key) {
    if (abortNext && key === `receipt:${input.requestId}`) {
      abortNext = false;
      this.transaction.abort();
      return;
    }
    return original.call(this, record, key);
  });
  await assert.rejects(preview("/api/action", input, earlier), /工作区未写入/);
  assert.equal((await preview("/api/state", undefined, earlier)).state.notes.length, 0);
  const saved = await preview("/api/action", input, earlier);
  const reopened = open();
  const retry = await reopened("/api/action", input, day);
  assert.equal(retry.result.noteId, saved.result.noteId);
  assert.equal(retry.state.notes.length, 1);
  assert.equal(retry.state.notes[0].day, earlier);
  const organized = await reopened("/api/notes/archive", noteRef(retry.state.notes[0]), day);
  assert.equal(organized.state.notes[0].archiveStatus, "archived");
  assert.equal((await open()("/api/state", undefined, day)).state.notes[0].text, study);
});

function service(t, providerFetch, noteTimeoutMs) {
  const app = createApp({ providerFetch, noteTimeoutMs });
  t.after(() => app.emit("close"));
  const handler = app.listeners("request")[0];
  const request = async (path, input, date = day) => {
    const data = input === undefined ? [] : [Buffer.from(JSON.stringify(input))];
    const req = Object.assign(Readable.from(data), { method: input === undefined ? "GET" : "POST",
      url: `${path}?day=${date}`, headers: { host: "127.0.0.1:4173", "x-rixu": "workspace", "content-type": "application/json" } });
    let status;
    let payload;
    await handler(req, {
      setHeader() {}, writeHead(code) { status = code; }, end(text) { payload = JSON.parse(text); },
    });
    if(status!==200)throw Object.assign(new Error(payload?.error),{status});
    return payload;
  };
  const action = (type, input = {}, date) => request("/api/action", { requestId: randomUUID(), type, ...input }, date);
  const activate = async () => {
    const stage = await request("/api/model/discover", { provider: model.provider, key: "synthetic-note-test-key" });
    await request("/api/model/activate", { token: stage.token, model: model.model });
  };
  return { request, action, activate };
}

function provider(archiveCalls, respond = () => modelFields) {
  return async (url, options) => {
    if (url.endsWith("/models")) return Response.json({ data: [{ id: model.model }] });
    const messages = JSON.parse(options.body).messages;
    if (messages.length === 1) return Response.json({ choices: [{ message: { content: "OK" } }] });
    archiveCalls.push(messages);
    const value = await respond(JSON.parse(messages[1].content), options.signal);
    return Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
  };
}

test("开启且允许本条时走网关，模型只收到一条正文和主题名称", async (t) => {
  const calls = [];
  const { request, action, activate } = service(t, provider(calls));
  const before = (await request("/api/state")).state;
  await activate();
  const local = await action("note.create", { text: life, archiveModel: model });
  await request("/api/notes/archive", noteRef(local.state.notes[0]));
  assert.equal(calls.length, 0);
  await action("settings.update", { noteModelArchive: true });
  const optedOut = await action("note.create", { text: "这条仅在本地保留。" });
  await request("/api/notes/archive", noteRef(optedOut.state.notes[0]));
  assert.equal(calls.length, 0);
  await action("note.topic.create", { name: "日常观察" });
  const saved = await action("note.create", { text: study, archiveModel: model }, earlier);
  const note = saved.state.notes[0];
  assert.equal(note.text, study);
  assert.equal(note.archiveStatus, "pending");
  assert.equal(note.archiveConnectionId, undefined);
  const sorted = await request("/api/notes/archive", noteRef(note));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].length, 2);
  assert.deepEqual(JSON.parse(calls[0][1].content), {
    text: study, themes: ["学习", "生活", "产品", "创意", "日常观察"],
  });
  const result = sorted.state.notes[0];
  assert.equal(result.archiveSource, "model");
  assert.equal(result.title, modelFields.title);
  assert.equal(topicName(sorted.state, result), "学习");
  assert.equal(result.text, study);
  assert.equal(result.day, earlier);
  for (const field of ["tasks", "ledger", "goals", "memories", "messages"]) assert.deepEqual(sorted.state[field], before[field]);
});

test("联网模型超时与不合规输出保留原文和待重试状态", async (t) => {
  const calls = [];
  let didTimeout = false;
  const { request, action, activate } = service(t, provider(calls, ({ text }, signal) => {
    if (text !== study) return { ...modelFields, updateLedger: true };
    return new Promise((resolve, reject) => {
      const watchdog = setTimeout(() => reject(new Error("Archive timeout was not signaled")), 150);
      signal.addEventListener("abort", () => {
        clearTimeout(watchdog);
        didTimeout = true;
        reject(signal.reason);
      }, { once: true });
    });
  }), 20);
  await activate();
  await action("settings.update", { noteModelArchive: true });
  const first = await action("note.create", { text: study, archiveModel: model });
  await assert.rejects(request("/api/notes/archive", noteRef(first.state.notes[0])),{status:502,message:/保留原文/});
  const timeout = (await request("/api/state")).state.notes[0];
  assert.equal(didTimeout, true);
  assert.equal(timeout.archiveSource, "");
  assert.equal(timeout.archiveFallback, false);
  assert.equal(timeout.archiveStatus, "pending");
  const raw = "想再考虑一下这个。";
  const second = await action("note.create", { text: raw, archiveModel: model });
  await assert.rejects(request("/api/notes/archive", noteRef(second.state.notes[0])),{status:502,message:/保留原文/});
  const invalid = (await request("/api/state")).state.notes[0];
  assert.equal(invalid.archiveFallback, false);
  assert.equal(invalid.archiveStatus, "pending");
  assert.equal(invalid.text, raw);
  assert.equal(validateNoteArchive({ ...modelFields, topic: "不在主题清单中" }, second.state.noteTopics), null);
  assert.equal(validateNoteArchive({ ...modelFields, tags: ["复习", "英语", "笔记", "刷题"] }, second.state.noteTopics), null);
});

test("同一待归档记录去重，迟到模型不能覆盖手动主题或恢复删除记录", async (t) => {
  const calls = [];
  const started = [];
  const releases = [];
  const { request, action, activate } = service(t, provider(calls, () => {
    const paused = Promise.withResolvers();
    releases.push(paused.resolve);
    started.shift()?.();
    return paused.promise;
  }));
  const onStart = () => new Promise((resolve) => started.push(resolve));
  await activate();
  await action("settings.update", { noteModelArchive: true });
  const first = await action("note.create", { text: study, archiveModel: model });
  const note = first.state.notes[0];
  const arrived = onStart();
  const pending = request("/api/notes/archive", noteRef(note));
  await arrived;
  const duplicate = request("/api/notes/archive", noteRef(note));
  const topicId = first.state.noteTopics.find(({ name }) => name === "产品").id;
  await action("note.edit", { ...noteRef(note), text: note.text, topicId, title: "手改标题", tags: ["用户选择"] });
  releases[0](modelFields);
  const done = await Promise.all([pending, duplicate]);
  assert.equal(calls.length, 1);
  for (const reply of done) {
    assert.equal(reply.state.notes[0].topicId, topicId);
    assert.equal(reply.state.notes[0].title, "手改标题");
    assert.deepEqual(reply.state.notes[0].tags, ["用户选择"]);
    assert.equal(reply.state.notes[0].archiveSource, "manual");
  }
  const second = await action("note.create", { text: life, archiveModel: model });
  const remove = noteRef(second.state.notes[0]);
  const startedSecond = onStart();
  const inFlight = request("/api/notes/archive", remove);
  await startedSecond;
  await action("note.remove", remove);
  releases[1](modelFields);
  assert.ok(!(await inFlight).state.notes.some(({ id }) => id === remove.id));
});

test("撤回模型整理授权后，正在返回的回复不能再应用", () => {
  const state = createInitialState(day);
  applyAction(state, { type: "settings.update", noteModelArchive: true });
  const note = addNote(state, life, day, "authorized-connection");
  applyAction(state, { type: "settings.update", noteModelArchive: false });
  applyAction(state, { type: "settings.update", noteModelArchive: true });
  const result = archive(state, note, { connectionId: "authorized-connection", value: modelFields });
  assert.equal(result.updated, true);
  assert.equal(note.archiveSource, "rules");
  assert.equal(topicName(state, note), "生活");
  assert.equal(exposeState(state, day).notes[0].archiveConnectionId, undefined);
});
