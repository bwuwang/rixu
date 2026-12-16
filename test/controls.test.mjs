import test from "node:test";
import assert from "node:assert/strict";
import { createControls, minutesForPoint } from "../public/controls.mjs";

const controls = createControls({
  ui: { state: { day:"2026-12-31" } }, icon: () => "",
  h: value => String(value ?? "").replaceAll('"', "&quot;").replaceAll("<", "&lt;"),
  plusDays: (date, offset) => new Date(Date.parse(date) + offset * 86400000).toISOString().slice(0,10),
  categoryOptions: () => [["", "未分类"], ["book", "阅读"]],
});

test("专注表盘的 270 度圆弧在任意尺寸下都能选到每一分钟", () => {
  for (let n = 1; n <= 60; n++) {
    const angle = (n * 4.5 - 135) * Math.PI / 180;
    for (const r of [92, 144, 210]) assert.equal(minutesForPoint(Math.sin(angle)*r, -Math.cos(angle)*r), n);
  }
  assert.equal(minutesForPoint(0,-1), 30);
  assert.equal(minutesForPoint(-.2, 1), 1);
  assert.equal(minutesForPoint(.2, 1), 60);
});

test("任务和重排保留不同的时长上限，非预设的值能继续编辑", () => {
  const custom = controls.minutesRow(37);
  assert.match(custom, /data-pick="custom" aria-pressed="true"/);
  assert.match(custom, /name="duration" value="37" min="5" max="240"/);
  assert.doesNotMatch(custom, /class="manual-minutes" hidden/);
  const plan = controls.minutesRow(30, true);
  assert.match(plan, /data-pick="30" aria-pressed="true"/);
  assert.match(plan, /name="minutes" value="30" min="5" max="180"/);
  assert.match(plan, /class="manual-minutes" hidden/);
});

test("只有默认日期随跨日更新，指定日期、固定时段和分类原样回填", () => {
  assert.match(controls.dateRow(), /data-date-offset="0"/);
  assert.match(controls.dateRow("2027-01-01"), /data-pick="1" aria-pressed="true"/);
  assert.match(controls.dateRow("2026-12-30", true), /data-pick="-1" aria-pressed="true"/);
  const task = controls.taskFields({ date:"2027-02-13", time:"08:25", fixed:true, categoryId:"book", title:'书 "<一本>' }, {});
  assert.match(task, /27\/02\/13/);
  assert.doesNotMatch(task, /data-date-offset|<一本>/);
  assert.match(task, /value="book" selected/);
  assert.match(task, /value="08:25"/);
  assert.match(task, /<details class="extra-fields" open/);
  assert.match(task, /name="fixed" role="switch" checked/);
});

test("记账保留人民币分值，重复确认只在需要时显示", () => {
  const normal = controls.ledgerFields({ cents:1299, direction:"income" }, ["其他"]);
  assert.match(normal, /value="12.99"/);
  assert.match(normal, /name="direction" value="income"/);
  assert.match(normal, /data-duplicate hidden/);
  assert.doesNotMatch(controls.ledgerFields({ duplicate:"同一笔" }, ["其他"]), /data-duplicate hidden/);
});
