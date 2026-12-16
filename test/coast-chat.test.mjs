import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB } from 'fake-indexeddb';
import { createPreviewApi } from '../src/preview.mjs';
import { chatGateway } from './fixtures/chat-model.mjs';

const saves = new Map(), frames = [];
globalThis.localStorage = {
  getItem: k => saves.get(k) ?? null,
  setItem: (k, v) => saves.set(k, v),
  removeItem: k => saves.delete(k),
};
globalThis.window = globalThis;
window.rixuNative = { postMessage: x => frames.push(JSON.parse(x)) };
const api = createPreviewApi({database: () => indexedDB, storage: () => localStorage, demo: 'coast-conversation', modelGateway: chatGateway});
window.rixuPreview = api;
const ui = await import('../mobile/ui.mjs');
const { M } = ui;
M.syncReminders = () => {};
await import('../mobile/chat.mjs');
await import('../mobile/settings.mjs');
await import('../mobile/files.mjs');
await ui.load();
ui.home('assistant');
const shot = () => frames.findLast(x => x.type === 'screen');
const chat = () => shot().chatUi;
async function tap(action, fields = {}) {
  assert.ok(action, 'action is present');
  await window.runAction(shot().frame, action, fields);
}
async function until(fn) {
  for (let i = 0; i < 120 && !fn(); ++i) await new Promise(r => setTimeout(r, 10));
  assert.ok(fn(), frames.filter(f=>f.type==='toast').at(-1)?.text || 'frame not settled');
}
const history = () => shot().body.filter(b => b.threadId);
const messages = id => M.s.messages.filter(m => m.threadId === id);

test('重复新建、取消选择和历史搜索不落空记录，也不会回到上一条对话', async () => {
  const count = M.s.threads.length;
  for (let n = 0; n < 12; ++n) await tap(chat().create);
  assert.equal(M.s.threads.length, count);
  const draft = M.s.settings.draftId;
  assert.ok(draft);
  await ui.load();
  assert.equal(M.s.settings.threadId, '');
  assert.equal(M.s.settings.draftId, draft);
  assert.ok(chat().empty);
  M.s.threads.unshift({id: 'old-blank', title: '新对话', updatedAt: Date.now()});
  await tap(shot().openHistory);
  assert.ok(shot().dismissHistory);
  assert.ok(!history().some(item => item.threadId === 'old-blank'));
  await tap(shot().foot[0].items[1].a);
  assert.ok(shot().searching);
  await tap(shot().dismissHistory);
  assert.ok(chat().empty);
  await tap(chat().send, {message: '   '});
  await ui.load();
  assert.equal(M.s.threads.length, count);
});

test('首条真实消息落盘，后续排队消息沿用同一聊天', async () => {
  const count = M.s.threads.length;
  const id = M.s.settings.draftId;
  let release;
  const wait = new Promise(resolve => {release=resolve});
  window.rixuPreview = async (...args) => {
    if (args[0] === '/api/assistant') await wait;
    return api(...args);
  };
  await tap(chat().send, {message:'现在几点了？'});
  assert.ok(chat().isRunning);
  await tap(chat().send, {message:'昨天的计划有什么？'});
  assert.equal(M.s.threads.length, count);
  release();
  await until(() => messages(id).length === 4 && !chat().isRunning);
  window.rixuPreview = api;
  assert.equal(M.s.settings.threadId, id);
  assert.equal(M.s.threads.length, count+1);
  assert.equal(M.s.settings.draftId, undefined);
  await tap(shot().openHistory);
  assert.equal(history().filter(item=>item.threadId===id && item.current).length, 1);
  assert.ok(history().some(item=>item.match.includes('昨天的计划')));
  await tap(shot().dismissHistory);
});

test('切走后首条回执不会抢走新页面，队列也不会拆成数个聊天', async () => {
  await tap(chat().create);
  const count = M.s.threads.length;
  let release;
  const wait = new Promise(resolve => {release=resolve});
  window.rixuPreview = async (...args) => {
    if (args[0] === '/api/assistant') await wait;
    return api(...args);
  };
  await tap(chat().send, {message:'旧任务 A'});
  await tap(chat().send, {message:'旧任务 B'});
  await tap(chat().create);
  const fresh = M.s.settings.draftId;
  release();
  await until(() => M.s.messages.some(m=>m.text==='旧任务 B'));
  window.rixuPreview = api;
  assert.equal(M.s.settings.draftId, fresh);
  assert.equal(M.s.settings.threadId, '');
  assert.equal(M.s.threads.length, count+1);
  const ids = M.s.messages.filter(m=>m.text.startsWith('旧任务')).map(m=>m.threadId);
  assert.equal(ids.length, 2);
  assert.equal(new Set(ids).size, 1);
  await tap(shot().openHistory);
  await tap(history().find(row=>row.threadId===ids[0]).items[0].a);
  assert.equal(M.s.settings.threadId, ids[0]);
  assert.equal(M.s.settings.draftId, undefined);
});

test('工具只填入输入框，引用资料只打开受保护的文件选择页', async () => {
  await tap(chat().create);
  const before = M.s.messages.length;
  const tool = chat().tools.find(t=>t.id==='today.read');
  await tap(tool.a,{message:'明天'});
  assert.equal(shot().foot[0].t,'明天');
  assert.ok(chat().chips.find(c=>c.t===tool.label));
  await tap(shot().foot[0].mention,{message:'明天@'});
  assert.ok(shot().secure);
  assert.equal(ui.front(), 'files');
  assert.ok(shot().library && shot().body[0].segment===0);
  assert.ok(shot().body.some(n=>n.k==='libraryEmpty'));
  assert.equal(shot().foot[0].t,'从手机导入');
  ui.back();
  assert.equal(M.s.messages.length,before);
});

test('添加到对话严格按原文选区取值，未发送不产生新记录', async () => {
  await tap(shot().openHistory);
  const row = history().find(row=>row.match.includes('旧任务 A'));
  await tap(row.items[0].a);
  const before = M.s.messages.length;
  const item = M.s.messages.find(m=>m.text==='旧任务 A');
  assert.equal(item.connectionId,M.models.connectionId);
  await tap(shot().body.find(n=>n.bubble).items.at(-1).add, {_picked:'1:3'});
  assert.ok(chat().chips.find(c=>c.t==='任务' && c.edit));
  assert.equal(M.s.messages.length,before);
  item.private=true;
  ui.draw();
  assert.ok(!shot().body.find(n=>n.bubble).items.at(-1).add);
  delete item.private;
  await ui.load();
});

test('断网或未配置时保留历史和手动入口，恢复连接不会自动发送', () => {
  const connected = M.models, count = M.s.messages.length;
  for (const [reason, status] of [['offline',{offline:true}], ['unconfigured',{connectionId:""}]]) {
    M.models = {...connected,...status};
    ui.draw();
    assert.equal(chat().blocked,reason);
    assert.ok(shot().openHistory && chat().manualTask && chat().manualNote && chat().connect);
    assert.ok(!chat().send && !chat().supplement);
    assert.deepEqual(chat().tools,[]);
    assert.deepEqual(chat().suggestions,[]);
  }
  M.models = connected;
  ui.draw();
  assert.ok(chat().send && !chat().blocked);
  assert.equal(M.s.messages.length,count);
});

test('更多移除日历并保留九枚主题图标，开关携带布尔状态', () => {
  ui.home('more');
  const icons=shot().body.flatMap(group=>group.items.map(x=>x.menuIcon));
  assert.equal(icons.length,9);
  assert.equal(new Set(icons).size,9);
  assert.ok(!icons.includes("calendar"));
  const toggle=ui.pair('测试',null,()=>{},'已关');
  assert.equal(toggle.switchOn,false);
  assert.equal(ui.pair('测试',null,()=>{},'已开').switchOn,true);
});

