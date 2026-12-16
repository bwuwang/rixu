import {taskFocusMinutes} from "./focus.mjs";
export function dueAt(task) {
  if(task.done || !task.date)return null;
  const end=new Date(task.date+"T"+(task.time||"00:00")+":00");
  if(task.time)end.setMinutes(end.getMinutes()+taskFocusMinutes(task));
  else end.setDate(end.getDate()+1);
  return Number.isFinite(end.getTime())?end.getTime():null;
}
export const alarmKey=t=>[t.id,t.date,t.time,taskFocusMinutes(t)].join(":");
export function dueTasks(state,decisions,now=Date.now()) {
  const due=[];
  const pending=new Set();
  for(const t of state.tasks) {
    const at=dueAt(t);
    if(at===null || decisions[alarmKey(t)]==="skip")continue;
    let when=Math.max(at,Number(decisions[alarmKey(t)])||0);
    if(t.id===state.focus?.taskId) {
      if(state.focus.paused)continue;
      when=Math.max(when,state.focus.endsAt);
    }
    if(when<=now)due.push(t);
    else pending.add(when);
  }
  const schedule=[...pending].sort((a,b)=>a-b);
  return {due:due.sort((a,b)=>dueAt(b)-dueAt(a)),next:schedule[0]||0,schedule};
}
