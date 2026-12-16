// A rescheduled task may have a shorter slot than its original estimate.
// The list, start action and timer must all refer to that same slot.
export const maxFocusMinutes = 240;
export function taskFocusMinutes(task) {
  for (const value of [task?.slotMinutes, task?.duration]) {
    if (Number.isInteger(value) && value > 0 && value <= maxFocusMinutes) return value;
  }
  return 15;
}

export function remainingMs(focus, now = Date.now()) {
  return Math.max(0, focus.paused ? focus.remaining : focus.endsAt - now);
}

// The assigned slot, the estimate and confirmed work are three different quantities.
// Preserve the slot for calendar conflicts and alarms. A timer alone earns no credit.
export function elapsedMinutes(focus, now = Date.now()) {
  return Math.floor(Math.max(0, focus.durationMs - remainingMs(focus, now)) / 60_000);
}

export function focusTotals(state, day) {
  const totals = new Map();
  for (const entry of state.focusLog || []) {
    if (entry.undone || (day && entry.day !== day)) continue;
    totals.set(entry.taskId, (totals.get(entry.taskId) || 0) + entry.minutes);
  }
  return totals;
}

export function focusProgress(task, totals) {
  const invested = totals.get(task.id) || 0;
  const estimate = task.duration || taskFocusMinutes(task);
  const left = Math.max(0, estimate - invested);
  return { invested, estimate, left, next: Math.min(left, taskFocusMinutes(task)) };
}

export function focusClock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(seconds / 60)).padStart(2,"0") + ":" + String(seconds % 60).padStart(2,"0");
}
