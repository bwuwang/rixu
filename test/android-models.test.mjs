import assert from "node:assert/strict";
import test from "node:test";
import { IDBFactory } from "fake-indexeddb";
import { createAndroidModelGateway } from "../src/android-models.mjs";
import { createPreviewApi } from "../src/preview.mjs";

const day = "2026-12-12";
const catalog = [{ id: "openai", label: "OpenAI", base: "https://api.openai.com/v1" }];
const local = { id: "local", label: "日序本地助手", model: "规则模式" };
const selected = { id: "openai", label: "OpenAI", model: "gpt-test" };

function androidWorkspace() {
  const database = new IDBFactory();
  const calls = [];
  let connectionId = "";
  const status = () => ({ models: { catalog, selected: connectionId ? selected : local }, connectionId });
  function open() {
    const channel = {
      postMessage(message) {
        const request = JSON.parse(message);
        const { action, input, id } = request;
        calls.push({ action, input });
        let result;
        switch (action) {
          case "info": result = status(); break;
          case "discover": result = { token: "fixture", models: [selected.model] }; break;
          case "test": result = { token: "tested", model: input.model }; break;
          case "activate": connectionId = crypto.randomUUID(); result = status(); break;
          case "disconnect": connectionId = ""; result = status(); break;
          case "reply": result = { text: input.requireLocal ? '{"rixu":[{"tool":"today.read","text":"查看日程"}]}' : "模拟的模型回复", model: selected.model, connectionId }; break;
          case "archive": result = { title: "模型整理的标题", topic: "学习", tags: ["复习"], suggestedTopic: null }; break;
          default: throw new Error("Unexpected model action");
        }
        queueMicrotask(() => channel.onmessage({ data: JSON.stringify({ id, result }) }));
      },
    };
    const api = createPreviewApi({
      database: () => database,
      storage: () => ({ getItem: () => null }),
      modelGateway: createAndroidModelGateway(channel),
    });
    return (path, input) => api(path, input, day);
  }
  return { open, calls };
}

test("Android 设置接通原生模型，恢复连接仅沿用同一连接的消息", async () => {
  const { open, calls } = androidWorkspace();
  let request = open();
  assert.deepEqual((await request("/api/state")).models.selected, local);
  const key = "synthetic-android-fixture-key";
  const discovered = await request("/api/model/discover", { provider: "openai", key });
  const checked = await request("/api/model/test", { provider: "openai", token: discovered.token, model: selected.model });
  assert.deepEqual(checked, { token:"tested", model:selected.model });
  assert.deepEqual((await request("/api/state")).models.selected, local);
  const activated = await request("/api/model/activate", checked);
  assert.deepEqual(activated.models.selected, selected);
  assert.ok(!JSON.stringify(activated).includes(key));
  assert.equal((await request("/api/admin")).models, undefined);

  const first = { text: "你好", requestId: crypto.randomUUID() };
  const duplicates = await Promise.all([request("/api/assistant", first), request("/api/assistant", first)]);
  assert.equal(duplicates[0].result.reply, "模拟的模型回复");
  assert.deepEqual(duplicates[0].result, duplicates[1].result);
  assert.equal(calls.filter(({ action }) => action === "reply").length, 1);
  request = open();
  assert.deepEqual((await request("/api/state")).models.selected, selected);
  const retried = await request("/api/assistant", first);
  assert.equal(retried.result.reply, duplicates[0].result.reply);
  assert.equal(retried.result.threadId, duplicates[0].result.threadId);
  assert.equal(retried.state.messages.length, duplicates[0].state.messages.length);
  assert.equal(calls.filter(({ action }) => action === "reply").length, 1);
  await request("/api/assistant", { text: "你好呀", requestId: crypto.randomUUID() });
  assert.deepEqual(calls.filter(({ action }) => action === "reply").at(-1).input.history,
    [{ role: "user", content: "你好" }, { role: "assistant", content: "模拟的模型回复" }]);
  await request("/api/assistant", { text: "你好", temporary: true });
  await request("/api/assistant", { text: "查看日程", tool: "today.read", requestId: crypto.randomUUID() });
  const requests=calls.filter(({action})=>action==="reply");
  assert.equal(requests.length,4);
  assert.deepEqual(requests[2].input.history,[]);
  assert.equal(requests[3].input.requireLocal,true);

  await request("/api/model/disconnect", {});
  request = open();
  const restored = await request("/api/state");
  assert.deepEqual(restored.models.selected, local);
  assert.ok(!JSON.stringify(restored).includes(key));
});

test("Android 随心记按单条许可调用模型归档", async () => {
  const { open, calls } = androidWorkspace();
  const request = open();
  await request("/api/model/activate", { token: "fixture", model: selected.model });
  const action = (type, input) => request("/api/action", { type, ...input, requestId: crypto.randomUUID() });
  await action("settings.update", { noteModelArchive: true });
  const text = "复习第三章的错题";
  for (const consent of [false, true]) {
    const { result } = await action("note.create", {
      text, archiveModel: consent ? { provider: selected.id, model: selected.model } : undefined,
    });
    const archive = await request("/api/notes/archive", { id: result.noteId, version: 1 });
    const saved = archive.state.notes.find(({ id }) => id === result.noteId);
    assert.equal(saved.archiveSource, consent ? "model" : "rules");
  }
  const archives = calls.filter(({ action }) => action === "archive");
  assert.equal(archives.length, 1);
  assert.equal(archives[0].input.text, text);
  assert.ok(Array.isArray(archives[0].input.themes));
});
