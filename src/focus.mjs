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

export function focusClock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(seconds / 60)).padStart(2,"0") + ":" + String(seconds % 60).padStart(2,"0");
}
