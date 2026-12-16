import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, applyAction, goalProgress, habitSummary, createPlan, toCents, upgradeWorkspace } from "../src/domain.mjs";
import { assistantCatalog, providerHistory, readAssistantResult, runAssistant } from "../src/assistant.mjs";
import { openStore, hashRequest } from "../src/store.mjs";
import { createGateway } from "../src/providers.mjs";

const day = "2026-12-09";

test("完成任务可撤销，联动里程碑按当前状态结算", () => {
  const state = createInitialState(day);
  const goal = state.goals[0];
  applyAction(state, { type: "task.toggle", id: "reading", done: true });
  applyAction(state, { type: "goal.mark", id: goal.id, milestoneId: "read-4", done: true });
  assert.equal(goalProgress(goal, state.tasks).achieved, true);
  applyAction(state, { type: "goal.reward", id: goal.id });
  const original = goal.fulfilledAt;
  applyAction(state, { type: "task.toggle", id: "reading", done: false });
  assert.equal(goalProgress(goal, state.tasks).achieved, false);
  applyAction(state, { type: "goal.reward", id: goal.id });
  assert.equal(goal.fulfilledAt, original);
  assert.equal(state.ledger.length, 4);
});

test("排程绕开固定时段，清单变化后旧预览不能提交", () => {
  const state = createInitialState(day);
  const plan = createPlan(state, { day, from: "17:50", minutes: 60 });
  assert.ok(plan.changes.length > 0);
  for (const row of plan.changes) {
    const [hours, minutes] = row.time.split(":").map(Number);
    const start = hours * 60 + minutes;
    assert.ok(start + row.minutes <= 18 * 60 || start >= 18 * 60 + 45);
  }
  const { proposal } = applyAction(state, { type: "plan.preview", day, from: "17:50", minutes: 60 });
  applyAction(state, { type: "task.toggle", id: "reading", done: true });
  assert.throws(() => applyAction(state, { type: "proposal.decide", id: proposal.id }), /清单已变动/);
});

test("确认账单接受更正金额，疑似重复需显式确认", () => {
  const state = createInitialState(day);
  const { proposals } = runAssistant(state, { day, mode: "ledger", text: "午饭花了 28 元" });
  const proposal = proposals[0];
  assert.equal(proposal.data.cents, 2800);
  assert.throws(() => applyAction(state, { type: "proposal.decide", id: proposal.id }), /可能重复/);
  applyAction(state, { type: "proposal.decide", id: proposal.id, fields: { amount: "28.50" } });
  assert.equal(state.ledger[0].cents, 2850);
  const total = state.ledger.length;
  applyAction(state, { type: "proposal.decide", id: proposal.id });
  assert.equal(state.ledger.length, total);
  assert.throws(() => toCents("2.005"), /两位小数/);
  const invalid = runAssistant(state, { day, mode: "ledger", text: "午饭花了 23.333 元" });
  assert.equal(invalid.proposals.length, 0);
});

test("旧版开启自动入账后升级，仍须本人核对并确认", () => {
  const state = createInitialState(day);
  const count=state.ledger.length;
  state.settings.autoLedger = true;
  state.flags.autoLedger = true;
  for (const mode of ["","ledger"]) {
    const result=runAssistant(state,{day,text:"买课本花了 37 元",mode});
    assert.equal(result.proposals[0].status,"pending");
    assert.equal(state.ledger.length,count);
  }
  assert.equal(state.settings.autoLedger,undefined);
  assert.equal(state.flags.autoLedger,undefined);
});

test("漏记不会判为未发生，暂停只从次日影响适用日", () => {
  const state = createInitialState(day);
  const habit = state.habits[0];
  assert.equal(habitSummary(habit, day).days.find((item) => item.date === day).status, "missing");
  applyAction(state, { type: "habit.pause", id: habit.id, day, paused: true });
  assert.equal(habitSummary(habit, day).paused, false);
  assert.equal(habitSummary(habit, "2026-12-10").paused, true);
  assert.throws(() => applyAction(state, { type: "habit.record", id: habit.id, date: "2026-12-10", day: "2026-12-10", status: "clear" }), /启用期间/);
});

test("待办与角色偏好先形成草案，由用户确认", () => {
  const state = createInitialState(day);
  const task = runAssistant(state, { day, text: "添加待办：明天借一本书" }).proposals[0];
  assert.equal(state.tasks.length, 5);
  applyAction(state, { type: "proposal.decide", id: task.id });
  assert.equal(state.tasks.at(-1).title, "借一本书");
  assert.equal(state.tasks.at(-1).date, "2026-12-10");
  const memory = runAssistant(state, { day, text: "记住我晚饭后更容易专注" }).proposals[0];
  assert.throws(() => applyAction(state, { type: "proposal.decide", id: memory.id }), /开启角色记忆/);
  state.settings.memoryEnabled = true;
  applyAction(state, { type: "proposal.decide", id: memory.id });
  assert.equal(state.memories[0].roleId, "planner");
  const memoryId = state.memories[0].id;
  assert.deepEqual(runAssistant(state, { day, text: "你记住了什么？" }).memoryIds, [memoryId]);
  assert.deepEqual(runAssistant(state, { day, text: "你记住了什么？", roleId: "coach" }).memoryIds, []);
});

test("SQLite 重试复用回执，失败的整笔操作回滚", () => {
  const store = openStore(":memory:");
  try {
    const id = "my_retry_operation";
    const command = { type: "task.toggle", id: "english", done: true };
    const hash = hashRequest(command);
    const first = store.mutate(day, id, hash, (state) => applyAction(state, command));
    const again = store.mutate(day, id, hash, () => { throw Error("should not run"); });
    assert.equal(again.state.version, first.state.version);
    assert.deepEqual(again.result, first.result);
    assert.throws(() => store.mutate(day, id, "other", () => {}), /原操作不一致/);
    assert.throws(() => store.mutate(day, null, "", (state) => { state.tasks.pop(); throw Error("rollback"); }), /rollback/);
    assert.equal(store.snapshot(day).tasks.length, 5);
  } finally {
    store.close();
  }
});

test("API 目录、模型测试和解除连接使用固定的服务路线", async () => {
  const requests = [];
  const gateway = createGateway(async (url, options) => {
    requests.push({ url, options });
    return new Response(JSON.stringify(url.endsWith("/models") ?
      { data: [{ id: "gpt-4.1-mini" }, { id: "gpt-image-1" }] } :
      { choices: [{ message: { content: "OK" } }] }));
  });
  await assert.rejects(gateway.discover({ provider: "not-allowed", key: "preview-test-placeholder" }), /目录内/);
  const stage = await gateway.discover({ provider: "openai", key: "preview-test-placeholder" });
  assert.deepEqual(stage.models, ["gpt-4.1-mini"]);
  await gateway.activate({ model: stage.models[0], token: stage.token });
  assert.equal((await gateway.reply("你好", { style: "短句" })).text, "OK");
  assert.ok(requests.every(({ url, options }) => url.startsWith("https://api.openai.com/v1/") && options.redirect === "error"));
  assert.ok(!JSON.stringify(gateway.current()).includes("preview-test-placeholder"));
  gateway.disconnect();
  assert.equal(await gateway.reply("你好", { style: "短句" }), null);
});

test("18 个工具随产品场景路由，只读结果与写入草案可区分", () => {
  const state = createInitialState(day);
  assert.equal(new Set(assistantCatalog.map((tool) => tool.id)).size, 18);
  const agenda = runAssistant(state, { day, text: "今天接下来有什么安排？" });
  assert.equal(agenda.trace[0].id, "today.read");
  assert.equal(agenda.trace[0].rows.length, 5);
  assert.deepEqual(agenda.proposals, []);
  const search = runAssistant(state, { day, text: "查找「英语错题」" });
  assert.equal(search.trace[0].rows[0].label, "复习英语错题");
  const complete = runAssistant(state, { day, text: "把「复习英语错题」标记完成" }).proposals[0];
  assert.equal(state.tasks.find((task) => task.id === "english").done, false);
  applyAction(state, { type: "proposal.decide", id: complete.id });
  assert.equal(state.tasks.find((task) => task.id === "english").done, true);
  const undo = runAssistant(state, { day, text: "撤销完成「复习英语错题」" }).proposals[0];
  applyAction(state, { type: "proposal.decide", id: undo.id });
  assert.equal(state.tasks.find((task) => task.id === "english").done, false);
});

test("月度账本和习惯查询各自取得授权，撤销后不能应用旧草案", () => {
  const state = createInitialState(day);
  const blocked = runAssistant(state, { day, text: "汇总这个月的收支" });
  assert.equal(blocked.trace[0].status, "permission");
  assert.equal(blocked.trace[0].rows, undefined);
  applyAction(state, { type: "settings.update", toolScope: "ledger", allowed: true });
  const ledger = runAssistant(state, { day, text: "汇总这个月的收支" });
  assert.equal(ledger.trace[0].rows.find((item) => item.label === "支出").detail, "¥50.80");
  assert.equal(runAssistant(state, { day, text: "回顾本周的习惯记录" }).trace[0].status, "permission");
  applyAction(state, { type: "settings.update", toolScope: "habits", allowed: true });
  const habit = runAssistant(state, { day, text: "给「少刷睡前短视频」安排替代动作" }).proposals[0];
  assert.equal(habit.requires, "habits");
  applyAction(state, { type: "settings.update", toolScope: "habits", allowed: false });
  assert.throws(() => applyAction(state, { type: "proposal.decide", id: habit.id }), /关闭|撤回/);
  assert.deepEqual(state.habits[0].entries, createInitialState(day).habits[0].entries);
});

test("混合输入能同时得到排程和多笔收支卡，逐笔确认", () => {
  const state = createInitialState(day);
  state.settings.autoLedger = true;
  const plan = runAssistant(state, { day, from: "17:50", text: "帮我重新安排 60 分钟，咖啡花了 12 元，买书花了 35 元" });
  assert.deepEqual(plan.proposals.map((proposal) => proposal.type).sort(), ["ledger", "ledger", "plan"]);
  assert.ok(plan.proposals.every((proposal) => proposal.status === "pending"));
  applyAction(state, { type: "proposal.decide", id: plan.proposals.find((p) => p.data.cents === 3500).id });
  assert.equal(state.ledger.length, 5);
  assert.equal(state.ledger[0].cents, 3500);
});

test("长期目标和习惯能编辑后确认，计时可引用相关记忆", () => {
  const state = createInitialState(day);
  const goal = runAssistant(state, { day, text: "拆解长期计划：四周读完一本漫画" }).proposals[0];
  assert.equal(goal.data.milestones.length, 3);
  applyAction(state, { type: "proposal.decide", id: goal.id, fields: { ...goal.data, reward: "去看一次展览" } });
  assert.equal(state.goals[0].reward, "去看一次展览");
  const habit = runAssistant(state, { day, text: "新建习惯：学习时看短视频，每周最多 3 天" }).proposals[0];
  assert.equal(habit.data.maxDays, 3);
  applyAction(state, { type: "proposal.decide", id: habit.id });
  assert.equal(state.habits[0].title, "学习时看短视频");

  state.settings.memoryEnabled = true;
  const memory = runAssistant(state, { day, text: "记住我喜欢 15 分钟的专注" }).proposals[0];
  applyAction(state, { type: "proposal.decide", id: memory.id, scope: "role" });
  const scheduled = runAssistant(state, { day, text: "帮我开始专注" });
  assert.equal(scheduled.proposals[0].data.minutes,25);
  assert.deepEqual(scheduled.memoryIds,[]);
  const focus = runAssistant(state, { day, text: "按我的偏好帮我开始专注" });
  assert.deepEqual(focus.memoryIds, [state.memories[0].id]);
  assert.equal(focus.proposals[0].data.minutes, 15);
  assert.equal(state.focus, null);
  applyAction(state, { type: "proposal.decide", id: focus.proposals[0].id });
  assert.equal(state.focus.taskId, "english");
  assert.deepEqual(runAssistant(state, { day, text: "谢谢" }).memoryIds, []);
});

test("一句口语可以创建算法练习计划，确认后只保存一次", () => {
  const state = createInitialState(day);
  const result = runAssistant(state, { day, text: "加一个每日一道算法题的长期计划" });
  assert.deepEqual(result.trace.map(({ id, status }) => [id, status]), [["goals.draft", "draft"]]);
  assert.equal(state.goals.length, 1);
  const [proposal] = result.proposals;
  assert.equal(proposal.data.title, "每日一道算法题");
  assert.match(proposal.data.milestones[0].title, /第一题/);
  const fields = { ...proposal.data, date: "2027-01-03", reward: "看一部想看的电影" };
  applyAction(state, { type: "proposal.decide", id: proposal.id, fields });
  applyAction(state, { type: "proposal.decide", id: proposal.id, fields });
  assert.equal(state.goals.length, 2);
  assert.equal(state.goals[0].title, "每日一道算法题");
  assert.equal(state.goals[0].date, fields.date);
  assert.equal(state.goals[0].reward, fields.reward);
  assert.equal(state.tasks.length, 5);
});

test("本地问候直接回应，不调用工具或引用计划与偏好", () => {
  const state = createInitialState(day);
  state.settings.memoryEnabled = true;
  const memory = runAssistant(state, { day, text: "记住我喜欢别人说你好" }).proposals[0];
  applyAction(state, { type: "proposal.decide", id: memory.id, scope: "role" });
  const checks = [
    ["你好", /^你好！/], ["您好！", /^你好！/], ["你好呀 👋", /^你好！/], ["Hello!", /^你好！/],
    ["谢谢你。", /^不客气/], ["晚安", /^晚安/], ["你能做什么？", /我是日序的助手/],
  ];
  for (const [text, expected] of checks) {
    const result = runAssistant(state, { day, text });
    assert.match(result.reply, expected);
    assert.deepEqual(result.trace, []);
    assert.deepEqual(result.proposals, []);
    assert.deepEqual(result.memoryIds, []);
    assert.doesNotMatch(result.reply, /复习英语错题/);
  }
  const ordinaryQuestion = runAssistant(state, { day, text: "解释一下二分查找" });
  assert.doesNotMatch(ordinaryQuestion.reply, /复习英语错题/);
  assert.match(runAssistant(state, { day, text: "我现在该先做什么？" }).reply, /复习英语错题/);
});

test("问候后的业务请求照常处理，原文继续保存在对话中", () => {
  const state = createInitialState(day);
  const text = "你好！添加待办：明天借一本书";
  const result = runAssistant(state, { day, text });
  assert.equal(result.trace[0].id, "tasks.capture");
  assert.equal(result.proposals[0].data.title, "借一本书");
  assert.equal(result.proposals[0].data.date, "2026-12-10");
  assert.equal(state.messages.at(-2).text, text);
  assert.equal(state.tasks.length, 5);
  const agenda = runAssistant(state, { day, text: "早上好，今天有什么安排？" });
  assert.equal(agenda.trace[0].id, "today.read");
  assert.deepEqual(agenda.proposals, []);
  const explicit = runAssistant(state, { day, text: "你好", tool: "tasks.capture" });
  assert.equal(explicit.proposals[0].data.title, "你好");
});

test("普通与临时问候均使用模型回复，离线临时问候可由本机处理", () => {
  const state = createInitialState(day);
  const upstream = { text: "你好，今天过得怎么样？", model: "test-model", connectionId: "test-connection" };
  const result = runAssistant(state, { day, text: "你好" }, upstream);
  assert.equal(result.reply, upstream.text);
  assert.equal(result.model, upstream.model);
  assert.deepEqual(result.trace, []);
  const messageCount = state.messages.length;
  const transient=runAssistant(state,{day,text:"你好！",temporary:true},upstream);
  assert.equal(transient.reply,upstream.text);
  assert.equal(transient.model,upstream.model);
  const temporary = runAssistant(state, { day, text: "你好！", temporary: true });
  assert.match(temporary.reply, /^你好！/);
  assert.equal(temporary.model, "本地助手");
  assert.equal(state.messages.length, messageCount);
});

test("新建计划与查看已有计划分开，混合输入保留独立操作卡", () => {
  const state = createInitialState(day);
  const phrases = [
    ["请帮我新增一个长期目标：「每天一道算法题，周末复盘」", "每天一道算法题，周末复盘"],
    ["能不能帮我加一个每日一道算法题的长期计划吗？", "每日一道算法题"],
    ["把「两周复习数组」拆成一个长期计划", "两周复习数组"],
    ["创建长期计划：读完「算法图解」", "读完「算法图解」"],
    ["咖啡花了 12 元，给我加个每周读两章的长期计划", "每周读两章"],
  ];
  for (const [text, title] of phrases) {
    const result = runAssistant(state, { day, text });
    assert.equal(result.proposals.find((proposal) => proposal.type === "goal").data.title, title);
    if (text.includes("咖啡")) assert.ok(result.proposals.some((proposal) => proposal.type === "ledger"));
  }
  for (const text of ["查看我刚添加的长期计划进度", "加上了哪些长期计划？", "先别新建长期计划，查一下当前计划进度"]) {
    const result = runAssistant(state, { day, text });
    assert.equal(result.trace[0].id, "goals.progress");
    assert.deepEqual(result.proposals, []);
  }
  const incomplete = runAssistant(state, { day, text: "加一个长期计划" });
  assert.equal(incomplete.trace[0].status, "clarify");
  assert.deepEqual(incomplete.proposals, []);
  const explicit = runAssistant(state, { day, tool: "goals.draft", text: "每日一道算法题" });
  assert.equal(explicit.proposals[0].data.title, "每日一道算法题");
});

test("临时对话识别长期计划创建请求并保持只读", () => {
  const state = createInitialState(day);
  const result = runAssistant(state, { day, text: "加一个每日一道算法题的长期计划", temporary: true });
  assert.deepEqual(result.trace.map(({ id, status }) => [id, status]), [["goals.draft", "temporary"]]);
  assert.deepEqual(result.proposals, []);
  assert.equal(state.goals.length, 1);
  assert.deepEqual(state.messages, []);
});

test("会话隔离、临时不落历史以及来源删除都能复核", () => {
  const state = createInitialState(day);
  state.settings.memoryEnabled = true;
  const memory = runAssistant(state, { day, text: "记住复习英语时喜欢短步骤" });
  const source = memory.threadId;
  applyAction(state, { type: "proposal.decide", id: memory.proposals[0].id, scope: "shared", kind: "routine" });
  const entry = state.memories[0];
  assert.equal(entry.sourceThreadId, source);
  assert.ok(entry.sourceMessageId);
  const coach = runAssistant(state, { day, roleId: "coach", text: "你记住了哪些偏好？" });
  assert.deepEqual(coach.memoryIds, [entry.id]);
  assert.notEqual(coach.threadId, source);
  applyAction(state, { type: "thread.memory", id: coach.threadId, enabled: false });
  assert.deepEqual(runAssistant(state, { day, roleId: "coach", text: "你记住了哪些偏好？" }).memoryIds, []);
  const before = JSON.stringify(state);
  const transient = runAssistant(state, { day, temporary: true, text: "把「复习英语错题」标记完成" });
  assert.equal(transient.trace[0].status, "temporary");
  assert.equal(transient.proposals.length, 0);
  assert.deepEqual(runAssistant(state, { day, temporary: true, text: "你记住了什么？" }).memoryIds, []);
  assert.equal(JSON.stringify(state), before);
  assert.throws(() => runAssistant(state, { day, roleId: "planner", threadId: coach.threadId, text: "你好" }), /另一位/);
  applyAction(state, { type: "thread.remove", id: source });
  assert.equal(state.memories.length, 0);
  assert.equal(state.messages.some((item) => item.threadId === source), false);
  assert.equal(readAssistantResult(state, { messageId: memory.messageId }).proposals.length, 0);
});

test("记忆编辑遵循版本，连接历史仅包含发往同一连接的消息", () => {
  const state = createInitialState(day);
  state.settings.memoryEnabled = true;
  applyAction(state, { type: "memory.save", content: "学习时先写提纲", kind: "preference" });
  const item = state.memories[0];
  applyAction(state, { type: "memory.save", id: item.id, version: item.version, kind: "goal", content: "先写两段提纲", scope: "shared" });
  assert.equal(item.scope, "shared");
  assert.throws(() => applyAction(state, { type: "memory.save", id: item.id, version: 1, content: "旧编辑" }), /刚刚变动/);
  assert.throws(() => runAssistant(state, { day, text: "记住：验证码 123456" }), /凭证或账号/);
  const run = runAssistant(state, { day, text: "你好" }, { text: "你好，请说。", model: "sample-only", connectionId: "alpha" });
  runAssistant(state, { day, text: "查今日安排", tool: "today.read" });
  const thread = state.threads.find((value) => value.id === run.threadId);
  assert.deepEqual(providerHistory(state, thread, "alpha").map((entry) => entry.content), ["你好", "你好，请说。"]);
  assert.deepEqual(providerHistory(state, thread, "other"), []);
});

test("用已有工作区升级时按角色保留对话，保持默认授权关闭", () => {
  const old = createInitialState(day);
  delete old.schema;
  delete old.threads;
  delete old.settings.toolAccess;
  old.messages = [{ id: "old-user", roleId: "planner", who: "user", text: "旧会话" }];
  old.memories = [{ id: "old-memory", roleId: "planner", content: "晚饭后阅读" }];
  const upgraded = upgradeWorkspace(old);
  assert.equal(upgraded.messages[0].threadId, upgraded.threads[0].id);
  assert.equal(upgraded.memories[0].scope, "role");
  assert.equal(upgraded.settings.toolAccess.ledger, false);
  assert.equal(upgradeWorkspace(upgraded).threads.length, 1);
});
