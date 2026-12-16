import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, applyAction, exposeState } from "../src/domain.mjs";
import { selectedScene } from "../public/scenes.mjs";
import { completion } from "../public/effects.mjs";
import { IDBFactory } from "fake-indexeddb";
import { createPreviewApi } from "../src/preview.mjs";

const day = "2026-12-12";
const stateAt = state => structuredClone(exposeState(state, day));

test("并排体验的三份数据各自保存，不读取或改动原工作区", async () => {
  const origin = new IDBFactory();
  const user = createInitialState(day);
  user.tasks[0].title = "工作区中的个人待办";
  const open = demo => createPreviewApi({
    database: () => origin, demo, storage: () => ({ getItem: () => JSON.stringify({ state: user }) }),
  });
  const read = async name => (await open(name)("/api/state", undefined, day)).state;
  for (const demo of ["coast", "pulse", "paper"]) {
    assert.equal((await read(demo)).tasks[0].title, "出门散步");
    await open(demo)("/api/action", {
      type: "task.save", title: demo, date: day, duration: 5, requestId: "test-preview-scenes-2026",
    }, day);
    const saved = await read(demo);
    assert.equal(saved.tasks.length, 6);
    assert.equal(saved.tasks.at(-1).title, demo);
  }
  const original = await read("");
  assert.deepEqual(original.tasks, user.tasks);
});

test("界面选择仅接受四个内置值", () => {
  for (const name of ["classic", "coast", "pulse", "paper"]) assert.equal(selectedScene(name), name);
  for (const invalid of ["constructor", "__proto__", "", null, undefined]) assert.equal(selectedScene(invalid), "coast");
});

test("任务完成只有首次触发，清空当天待办再放礼花", () => {
  const s = createInitialState(day);
  const initial = stateAt(s);
  const toggle = (id, done = true) => applyAction(s, { type: "task.toggle", id, done });
  toggle("english");
  const after = stateAt(s);
  assert.deepEqual(completion(initial, after), { taskId: "english" });
  assert.equal(completion(after, after), null);
  toggle("english", false);
  assert.equal(completion(after, stateAt(s)), null);
  for (const task of s.tasks.slice(0, -1)) toggle(task.id);
  const old = stateAt(s);
  toggle("desk");
  assert.equal(completion(old, stateAt(s)).big, true);
});

test("关联待办和手动里程碑都能达成计划，优先于当天清单", () => {
  for (const linkedLast of [false, true]) {
    const s = createInitialState(day);
    const link = () => applyAction(s, { type: "task.toggle", id: "reading", done: true });
    const mark = () => applyAction(s, { type: "goal.mark", id: "read", milestoneId: "read-4", done: true });
    for (const t of s.tasks) if (t.id !== "reading") t.done = true;
    if (linkedLast) mark(); else link();
    const before = stateAt(s);
    if (linkedLast) link(); else mark();
    const win = completion(before, stateAt(s));
    assert.equal(win.big, true);
    assert.match(win.message, /四周读完一本书/);
    assert.equal(completion(stateAt(s), before), null);
  }
});

test("专注切换界面或暂停时保留原始时长", () => {
  const s = createInitialState(day);
  for (const minutes of [1, 5, 15, 19, 25, 45, 60]) {
    applyAction(s, { type: "focus.start", id: "reading", minutes });
    const total = minutes * 60000;
    assert.equal(stateAt(s).focus.durationMs, total);
    applyAction(s, { type: "focus.pause" });
    assert.equal(stateAt(s).focus.durationMs, total);
    assert.ok(s.focus.remaining <= total && s.focus.remaining > 0);
    applyAction(s, { type: "focus.resume" });
    assert.equal(stateAt(s).focus.durationMs, total);
    applyAction(s, { type: "focus.stop" });
  }
});
