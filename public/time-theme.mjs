export const periods = Object.freeze([
  { id: "morning", label: "清晨", start: 330, time: "05:30" },
  { id: "day", label: "日间", start: 540, time: "09:00" },
  { id: "evening", label: "黄昏", start: 990, time: "16:30" },
  { id: "night", label: "夜间", start: 1170, time: "19:30" },
]);

export function resolveTheme(mode, now = new Date(), preview = "") {
  const minute = now.getHours() * 60 + now.getMinutes();
  const current = periods.findLast((period) => period.start <= minute) ?? periods.at(-1);
  const sample = periods.find((period) => period.id === preview);
  const palette = sample?.id ?? (mode === "time" ? current.id : mode === "dark" ? "dark" : "day");
  return { current, sample, palette, dark: palette === "night" || palette === "dark" };
}
