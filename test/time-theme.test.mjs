import assert from "node:assert/strict";
import test from "node:test";
import { resolveTheme } from "../public/time-theme.mjs";
import { applyAction, createInitialState, upgradeWorkspace } from "../src/domain.mjs";

const at = (hour, minute) => new Date(2026, 11, 6, hour, minute);

test("随本地时钟切换四个时段并覆盖午夜", () => {
  const cases = [
    [0, 0, "night"], [5, 29, "night"], [5, 30, "morning"],
    [8, 59, "morning"], [9, 0, "day"], [16, 29, "day"],
    [16, 30, "evening"], [19, 29, "evening"], [19, 30, "night"], [23, 59, "night"],
  ];
  for (const [hour, minute, palette] of cases) {
    const theme = resolveTheme("time", at(hour, minute));
    assert.equal(theme.palette, palette);
    assert.equal(theme.dark, palette === "night");
  }
});

test("临时预览保留真实时段，取消后恢复所选方式", () => {
  const now = at(7, 20);
  const preview = resolveTheme("dark", now, "evening");
  assert.equal(preview.current.id, "morning");
  assert.equal(preview.palette, "evening");
  assert.equal(preview.dark, false);
  assert.equal(resolveTheme("dark", now).palette, "dark");
  assert.equal(resolveTheme("light", at(22, 30), "unknown").palette, "day");
});

test("新工作区默认随时间，已有浅深色仍可读取和保存", () => {
  const state = createInitialState("2026-12-06");
  assert.equal(state.settings.theme, "time");
  for (const theme of ["dark", "light", "time"]) {
    applyAction(state, { type: "settings.update", theme });
    assert.equal(upgradeWorkspace(structuredClone(state)).settings.theme, theme);
  }
});
