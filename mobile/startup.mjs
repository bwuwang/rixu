export const startupQuotes = [
  "不必一步到位，只管日日向前。",
  "把今天的小事，做成明天的底气。",
  "心有所向，行有所往。",
  "慢慢来，每一步都算数。",
  "今日勤勉一分，明日从容一分。",
  "先做好眼前的一件事。"
];
export function startupCycle(now, at="06:00") {
  const day=new Date(now);
  const [hour, minute]=at.split(":").map(Number);
  if(day.getHours()*60+day.getMinutes()<hour*60+minute)day.setDate(day.getDate()-1);
  const pad=v=>String(v).padStart(2,"0");
  return day.getFullYear()+"-"+pad(day.getMonth()+1)+"-"+pad(day.getDate());
}
export function openingSettings(state, now=new Date()) {
  const s=state.settings;
  const enabled=s.startupEnabled!==false;
  const words=enabled && s.startupWords!==false;
  const agent=words && s.startupAgent!==false && state.flags.assistant;
  return {enabled,words,agent,day:startupCycle(now,s.startupAt),duration:s.startupMs??3600};
}
function savedQuote(storage) {
  try{return JSON.parse(storage.getItem("rixu-startup-quotes")||"null")}catch{return null}
}
export function cleanStartupQuote(text) {
  if (typeof text !== "string") return "";
  const value = text.trim().replace(/^[“”"'「」]+|[“”"'「」]+$/gu, "");
  return value.length >= 6 && value.length <= 32 && !/[\n\r<>]/u.test(value) ? value : "";
}
export function chooseStartupQuote(storage, random = Math.random, prefs) {
  if(prefs && !prefs.words)return "";
  const saved=savedQuote(storage);
  const quote=cleanStartupQuote(saved?.text);
  if(quote && (!prefs || (prefs.agent && saved.day===prefs.day)))return quote;
  // Stay consistent for a whole local cycle, even with no active model.
  if(prefs)return startupQuotes[Math.floor(Date.parse(prefs.day)/86400000)%startupQuotes.length];
  return startupQuotes[Math.floor(random() * startupQuotes.length) % startupQuotes.length];
}
export async function refreshStartupQuote(request, storage, day, valid=()=>true) {
  try {
    const cached=savedQuote(storage);
    if (cached?.day === day && cleanStartupQuote(cached.text)) return;
    const result = await request("/api/startup/quote");
    const text = cleanStartupQuote(result?.text);
    if (text && valid()) storage.setItem("rixu-startup-quotes", JSON.stringify({day,text}));
  } catch {}
}
