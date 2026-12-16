import { turnRecovery } from "../src/agent-recovery.mjs";
import { animate } from "motion/mini";
import { periods, resolveTheme } from "./time-theme.mjs";
import { createEffects, completion } from "./effects.mjs";
import { createScenes } from "./scenes.mjs";
import { taskFocusMinutes, remainingMs, focusClock } from "../src/focus.mjs";
import { createControls, attachDial, attachSheet } from "./controls.mjs";
import { createChooser, habitSymbol } from "./pickers.mjs";
import { createLedger } from "./ledger.mjs";
import { createApiPanel } from "./api-panel.mjs";
import { createBalanceMonitor } from "./api-balance.mjs";
import { createUsagePanel } from "./usage.mjs";
import { createDocumentViewer } from "./document-viewer.mjs";
import { createScreenPrivacy } from "./screen-privacy.mjs";
import { createChat } from "./chat.mjs";

const root = document.documentElement;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const motions = new Set();
const active = new WeakMap();
const motionStyles = getComputedStyle(root);
const easeOut = readEasing("--ease-out");
const easeSheet = readEasing("--ease-sheet");
let mode = "time";
let preview = "";
const effects = createEffects(() => reducedMotion.matches || root.hasAttribute("data-reduced-motion"));

function readEasing(property) {
  // Motion's mini build expects the four Bézier coordinates as an array.
  const value = motionStyles.getPropertyValue(property).trim();
  const points = /^cubic-bezier\(([^)]+)\)$/.exec(value)?.[1].split(",").map(Number);
  return points?.length === 4 ? points : "easeOut";
}

function play(element, keyframes, duration, ease = easeOut) {
  if (!element?.animate || reducedMotion.matches || root.hasAttribute("data-reduced-motion")) return;
  active.get(element)?.cancel();
  const animation = animate(element, keyframes, { duration, ease });
  active.set(element, animation);
  motions.add(animation);
  const finish = () => {
    motions.delete(animation);
    if (active.get(element) === animation) active.delete(element);
  };
  animation.then(finish, finish);
}

reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) for (const animation of motions) animation.cancel();
  updateMotion();
});

function updateMotion() {
  if (effects.reduced()) effects.clear();
  document.querySelectorAll("[data-arc]").forEach(arc => {
    for (const motion of arc.getAnimations()) motion.cancel();
  });
  window.dispatchEvent(new Event("rixu-motion"));
}

function nativeMessage(message) {
  window.rixuNative?.postMessage(JSON.stringify(message));
}

let lastTick = 0;
let allowTouch = true, localReduce = false, deviceReduce = false;
function syncMotion() {
  const reduce = localReduce || deviceReduce;
  if (root.hasAttribute("data-reduced-motion") === reduce) return;
  root.toggleAttribute("data-reduced-motion", reduce);
  if (reduce) for (const animation of motions) animation.cancel();
  updateMotion();
}
function haptic(kind = "selection") {
  if (!allowTouch) return;
  const now = performance.now();
  if (kind === "selection" && now - lastTick < 65) return;
  lastTick = now;
  nativeMessage({ type: "haptic", kind });
}

function refreshTheme() {
  const scene = root.dataset.scene;
  const themed = scene && scene !== "classic";
  const { current, sample, palette, dark } = resolveTheme(themed ? (scene === "pulse" ? "dark" : "light") : mode, new Date(), themed ? "" : preview);
  const previous = root.dataset.palette;
  if (previous !== palette || root.dataset.appliedScene !== scene) {
    root.dataset.palette = palette;
    if (scene) root.dataset.appliedScene = scene;
    root.dataset.theme = dark ? "dark" : "light";
    const css = getComputedStyle(root);
    nativeMessage({ type: "theme", dark, canvas: css.getPropertyValue("--canvas").trim() });
  }
  for (const label of document.querySelectorAll("[data-theme-status]")) {
    const value = sample ? `预览 · ${sample.label}` : mode === "time" ? `随时间 · ${current.label}` : mode === "dark" ? "固定深色" : "固定浅色";
    if (label.textContent !== value) label.textContent = value;
  }
  for (const control of document.querySelectorAll("[data-period]")) {
    const selected = control.dataset.period === sample?.id;
    const isCurrent = control.dataset.period === current.id;
    control.setAttribute("aria-pressed", String(selected));
    control.toggleAttribute("data-current", isCurrent);
    control.setAttribute("aria-label", `${control.dataset.label}${isCurrent ? "，当前时段" : ""}`);
  }
  const reset = document.querySelector("[data-preview-reset]");
  if (reset) reset.disabled = !sample;
}

function setTheme(nextMode, nextPreview = preview) {
  mode = nextMode;
  preview = nextPreview;
  refreshTheme();
}

function tick() {
  refreshTheme();
  setTimeout(tick, 60_050 - (Date.now() % 60_000));
}

function syncKeyboard() {
  const viewport = window.visualViewport;
  const active = document.activeElement;
  const editing = active?.matches("textarea, input:not([type=checkbox]):not([type=radio])");
  const reducedHeight = viewport && window.innerHeight - viewport.height > 110;
  root.toggleAttribute("data-keyboard", Boolean(root.hasAttribute("data-native-keyboard") || (editing && reducedHeight)));
}

window.visualViewport?.addEventListener("resize", syncKeyboard);
document.addEventListener("focusin", syncKeyboard);
document.addEventListener("focusout", () => requestAnimationFrame(syncKeyboard));
window.addEventListener("pageshow", refreshTheme);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshTheme(); });
tick();

window.rixuExperience = {
  turnRecovery,
  taskFocusMinutes, remainingMs, focusClock,
  effects, createScenes, completion, createControls, attachDial, attachSheet, haptic,
  periods, createChooser, habitSymbol, createLedger, createApiPanel, createUsagePanel, createBalanceMonitor, createChat, createScreenPrivacy, createDocumentViewer,
  preferences(settings = {}) {
    allowTouch = settings.haptics !== false;
    localReduce = settings.reduceMotion === true;
    syncMotion();
  },
  setTheme,
  refreshTheme,
  keyboard(visible) {
    root.toggleAttribute("data-native-keyboard", visible);
    syncKeyboard();
  },
  reduceMotion(reduce) {
    deviceReduce = reduce;
    syncMotion();
  },
  overlay(open) { nativeMessage({ type: "overlay", open }); },
  page(element, direction) {
    play(element, { opacity: [0.38, 1], transform: [direction ? `translateX(${direction * 24}px)` : "translateY(10px)", "none"] }, 0.29);
  },
  sheet(element, bottom) {
    if (bottom) {
      play(element, { transform: ["translateY(68%)", "none"], opacity:[0.65,1] }, 0.32, easeSheet);
    } else {
      play(element, { opacity: [0.78, 1], transform: ["translateY(6px) scale(.985)", "none"] }, 0.2);
    }
  },
  confirm(element) { play(element, { opacity: [0.48, 1], transform: ["scale(.78)", "none"] }, 0.14); },
  message(element) { play(element, { opacity: [0.82, 1], transform: ["translateY(4px)", "none"] }, 0.18); },
};
