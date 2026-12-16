import { addDays, dayKey, mondayOf } from "./domain.mjs";

const relativeDays = new Map([
  ["大前天",-3],["前天",-2],["前日",-2],["昨天",-1],["昨日",-1],["今天",0],["今日",0],
  ["明天",1],["明日",1],["后天",2],["后日",2],["大后天",3],
]);
const agendaDateToken = /大前天|大后天|前天|前日|昨天|昨日|今天|今日|明天|明日|后天|后日|(?:上|下|本|这)?(?:周|星期|礼拜)[一二三四五六日天]|(?:\d{4}年)?\d{1,2}月\d{1,2}[日号]?|\d{4}[-/]\d{1,2}[-/]\d{1,2}/u;

export function agendaDate(text,day) {
  const token=text.match(agendaDateToken)?.[0];
  if(!token) return null;
  if(relativeDays.has(token)) return addDays(day,relativeDays.get(token));
  if(/周|星期|礼拜/.test(token)) {
    const index="一二三四五六日".indexOf(token.at(-1).replace("天","日"));
    return addDays(mondayOf(day),index+(token.startsWith("上")?-7:token.startsWith("下")?7:0));
  }
  const numbers=token.match(/\d+/g);
  if(numbers.length===2)numbers.unshift(day.slice(0,4));
  return dayKey(numbers.map(n=>n.padStart(2,"0")).join("-"));
}

export function agendaWhen(date,day) {
  const relative=["前天","昨天","今天","明天","后天"].find((name,i)=>addDays(day,i-2)===date);
  const label=(date.slice(0,4)===day.slice(0,4)?"":date.slice(0,4)+"年")+
    Number(date.slice(5,7))+"月"+Number(date.slice(8))+"日";
  return relative ? `${relative}（${label}）` : label;
}

// Match complete, single-day requests. A date in a quote, a writing prompt,
// a general question or a request to change a plan must not trigger a lookup.
export function agendaQuestion(text, followup=false) {
  const input=text.replace(/[\s，,。？?！!、：:]/gu,"");
  if(input.length>68)return false;
  const token=input.match(agendaDateToken)?.[0];
  if(!token)return false;
  let rest=input.replace(token,"");
  if(agendaDateToken.test(rest))return false;
  if(followup && /^(?:那|那么|换成|再看|再查)?(?:的呢|呢|的|吧)?$/.test(rest))return true;
  rest=rest.replace(/^(?:能不能|可不可以|能否|可以|麻烦|请问|请|能)?(?:再)?(?:帮我|给我|为我|替我|你帮我)?/,"")
    .replace(/^(?:查一下|查一查|查询|查看|查查|查|看看|看一下|看下|看|列一下|列出|说说|告诉我|我想知道|我想看|我想查|把|显示|回顾一下)/,"")
    .replace(/^(?:我自己|本人|我)?的?/,"").replace(/(?:一下|下)?(?:呢|吗|吧|呀|啊)?$/,"");
  const subject="(?:日程安排|日程|安排|行程|计划|待办事项|待办清单|待办|任务清单|任务|清单|事项)";
  const status="(?:(?:还没完成|没完成|未完成|待完成|已完成|完成)的?)?";
  const question="(?:都|一共|还|分别)?(?:有|是|做了|安排了|计划了)?(?:什么|哪些|啥|几个|多少|几项)(?:事|事情)?";
  return new RegExp("^(?:"+status+subject+"(?:都)?(?:有吗|是什么内容|列出来|发给我|"+question+")?|"+
    question+status+subject+"|(?:都)?(?:安排|计划)了(?:什么|哪些|啥)(?:事|事情)?|(?:要|需要|该)做什么)$").test(rest);
}

export function agendaFilter(text) {
  if(/未完成|待完成|没完成|待做/.test(text)) return "pending";
  if(/已完成|完成的/.test(text)) return "done";
  return "all";
}

