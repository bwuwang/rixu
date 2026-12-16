import { activeBook, inBook, financeMonth, reportRange, periodFor, bookTotals, bookBalances, categoryList, categoryLinks, expenseKinds } from "../src/finance.mjs";
import { monthDates } from "./pickers.mjs";
import { ledgerLock } from "./ledger-lock.mjs";
import { ledgerIcon as art } from "./ledger-art.mjs";
import { calculateAmount, keyInput, toCSV, tableData, workbook, sealBook, unsealBook } from "./ledger-data.mjs";
import { readBill, hasBillHeader, confirmedRows, receiptBatch, prepareImport, imageAmount } from "./bill-import.mjs";
import { readReceipt } from "./bill-ocr.mjs";
import { labelInputs, labelPrompt } from "../src/bill-labels.mjs";

const signs = {expense:"−",income:"+",transfer:""};
const directions = {expense:"支出",income:"收入",transfer:"转账"};
const parts = [["list","明细"],["report","图表"],["calendar","日历"],["budget","预算"],["assets","资产"]];
const graphColors = ["var(--accent)","#2ca48c","#eb9954","#957ce4","#d76886","#40abc5","#798697"];
const fixed = n=>(n/100).toFixed(2);
const sum = rows=>rows.reduce((v,r)=>v+r.cents,0);
const listOptions = names=>names.map(n=>[n,n]);
const md = s=>s.slice(5).replace("-"," / ");
const ymText = s=>`${s.slice(0,4)} 年 ${+s.slice(5,7)} 月`;
const recent = (a,b)=>(b.date+(b.time||"")).localeCompare(a.date+(a.time||""));
const daily = date=> "周"+"日一二三四五六"[new Date(date+"T12:00:00Z").getUTCDay()];
function grouped(rows,key) {
  const groups=new Map();
  for(const r of rows) {
    const label=key(r);
    if (!groups.has(label)) groups.set(label,[]);
    groups.get(label).push(r);
  }
  return groups;
}
function limits(book,month) {
  const selected=new Map();
  for(const b of book.budgets) if (b.month==="*") selected.set(b.category,b);
  for(const b of book.budgets) if (b.month===month) selected.set(b.category,b);
  return [...selected.values()].sort((a,b)=>Number(!!a.category)-Number(!!b.category));
}
export function createLedger(env) {
  const privacy=ledgerLock({...env,verifyImport:()=>{
    if(ui.dialog!=="cash"||ui.dialogData?.view!=="import-locked"||!intake)return false;
    void inspect(intake);
    return true;
  }});
  const {ui,h,icon,button,dialog,show,closeDialog,render,action,notify,sheet,form,inputField,selectField,checkField,chooser,experience,plusDays}=env;
  const state=()=>ui.state;
  const book=()=>activeBook(state());
  const today=()=>state().day;
  const ledger=()=>state().ledger.filter(r=>inBook(r,book()));
  const actual=()=>ledger().filter(r=>!r.voided).sort(recent);
  const cats=direction=>categoryList(book(),direction);
  const accounts=()=>book().accounts.map(a=>[a.id,a.name]);
  const accountName=id=>book().accounts.find(a=>a.id===(id||"cash"))?.name||"";
  const price=c=>state().settings.hideBalances?"••••":`${c<0?"−":""}¥${fixed(Math.abs(c))}`;
  const a=(op,body,cls="",value="",label="")=>`<button type="button" class="cash-btn ${cls}" data-action="cash-${op}" data-value="${h(value)}" ${label?`aria-label="${h(label)}"`:""}>${body}</button>`;
  const tool=(op,glyph,title,value="")=>a(op,glyph,"cash-tool",value,title);
  const textAction=(op,name,value="")=>a(op,name,"cash-text",value);
  const seg=(op,items,active)=>`<div class="segments cash-seg" role="group">${items.map(([id,title])=>`<button type="button" data-action="cash-${op}" data-value="${h(id)}" aria-pressed="${active===id}">${h(title)}</button>`).join("")}</div>`;
  const line=(op,symbol,title,value="",detail="")=>a(op,`${symbol}<span>${h(title)}${detail?`<small>${h(detail)}</small>`:""}</span>${icon("arrow")}`,"cash-line",value);
  const command=(op,title,cls="button-primary")=>a(op,title,"button "+cls);
  const labelFor=(name,direction)=>cats(direction).find(c=>c.name===name)?.symbol||name;
  const badge=(name,dir)=>`<i class="cash-badge ${dir}">${art(labelFor(name,dir))}</i>`;
  const bareEmpty=(label,op="",title="")=>`<div class="cash-empty">${icon("ledger")}<p>${label}</p>${op?textAction(op,title):""}</div>`;
  let tab="list", date="", filter=null, report="month", dimension="category", flow="expense", drill="", draft, managing="expense", importBatch, categoryReturn=false;
  const cursor=()=>date||today();
  let backupBytes, recovery, fileMode="",intake,imageUrl="";
  function clearFiles() {
    intake?.controller.abort();
    intake?.bytes?.fill(0);
    intake=null;
    if(imageUrl)URL.revokeObjectURL(imageUrl);
    imageUrl="";
    backupBytes=recovery=importBatch=null;
    fileMode="";
    dialog.querySelectorAll("input[type=password]").forEach(input=>input.value="");
  }
  const ym=()=>periodFor(cursor(),book().start);
  const range=(unit="month")=>reportRange(cursor(),unit,book().start,state().settings.mondayFirst!==false);
  const between=([from,to],rows=actual())=>rows.filter(r=>r.date>=from && r.date<=to);
  const open=(view,data={})=>show("cash",{view,...data});
  const refresh=()=>{render();};
  const quickNew=()=>button("记一笔","ledger-new","add","button button-primary contextual");
  function statement(year) {
    const start=book().start;
    const first=financeMonth(year+"-01",0,start);
    const entries=between(reportRange(first,"year",start));
    const amounts=({income,expense,net})=>[income,expense,net].map(v=>`<span>${price(v)}</span>`).join("");
    const periods=Array.from({length:12},(_,i)=>{
      const when=financeMonth(year+"-01",i,start);
      const total=bookTotals(between(reportRange(when,"month",start),entries));
      return a("statement-month",`<b>${i+1}月</b>${amounts(total)}`,"bill-line"+(when.slice(0,7)===ym()?" selected":""),when);
    });
    return sheet("年度账单","",`<div class="cash-panel bill">
      <div class="bill-nav">${tool("statement",icon("arrow"),"上一年",year-1)}<strong>${year} 年</strong>${tool("statement",icon("arrow"),"下一年",year+1)}</div>
      <div class="bill-line bill-head"><span>账期</span><span>收入</span><span>支出</span><span>结余</span></div>
      <div class="bill-line bill-sum"><b>全年</b>${amounts(bookTotals(entries))}</div>${periods.reverse().join("")}
      <p class="cash-caption">每月 ${start} 日起算，点击月份查看明细。</p></div>`);
  }
  function periodStrip() {
    const u=tab==="calendar"?"calendar":tab==="report"?report:"month";
    const [from,to]=range(u);
    const title=u==="week"?md(from)+" – "+md(to):u==="year"?from.slice(0,4)+" 年":ymText(u==="calendar"?cursor():from);
    return `<div class="cash-period">${tool("prev",icon("arrow"),"上一期")}
      ${a("period",h(title)+icon("down"),"period-label")}
      ${tool("next",icon("arrow"),"下一期")}
      ${date && (u==="calendar" ? cursor().slice(0,7)!==today().slice(0,7) : !(today()>=from && today()<=to)) ? textAction("now","今天") : ""}
    </div>`;
  }
  function titleBar() {
    return `<header class="cash-title"><h1>${a("books",`<span>${h(book().name)}</span>${icon("down")}`,"book-name")}</h1>
      <div>${tool("search",art("search"),"搜索账单")}
      <button type="button" class="cash-btn cash-tool" data-action="ledger-ai" aria-label="一句话记账">${icon("assistant")}</button>
      ${tool("tools",art("more"),"账本工具")}${quickNew()}</div></header>`;
  }
  function summary(rows) {
    const total=bookTotals(rows);
    const limit=limits(book(),ym()).find(x=>!x.category);
    return `<section class="cash-summary">
      <div>${periodStrip()}${tool("mask",art(state().settings.hideBalances?"hidden":"eye"),"显示或隐藏金额")}</div>
      <div class="cash-totals ${[total.income,total.expense,total.net].some(v=>price(v).length>8)?"wide-totals":""}">
        <div><span>支出</span><strong data-total="${total.expense}">${price(total.expense)}</strong></div>
        <div><span>收入</span><strong>${price(total.income)}</strong></div>
        <div><span>结余</span><strong>${price(total.net)}</strong></div>
      </div>
      ${limit? a("tab",`<span>${total.expense>limit.cents?"已超预算":"剩余预算"}</span><span class="cash-meter"><i style="--p:${Math.min(100,total.expense/limit.cents*100)}%"></i></span><b>${price(Math.abs(limit.cents-total.expense))}</b>${icon("arrow")}`,"budget-mini","budget"):""}
    </section>`;
  }
  function rowsView(rows,empty="这段时间还没有流水") {
    if (!rows.length) return bareEmpty(empty,filter?"reset":"add",filter?"清除筛选":"记一笔");
    const groups=grouped(rows,r=>r.date);
    return [...groups].map(([day,items])=>{
      const totals=bookTotals(items);
      const dayName=day===today()?"今天":day===plusDays(today(),-1)?"昨天":daily(day);
      return `<section class="cash-group"><h3><span>${dayName}　${day.slice(0,4)===today().slice(0,4)?md(day):day}</span>
          <small>${totals.income?"收 "+price(totals.income):""}　${totals.expense?"支 "+price(totals.expense):""}</small></h3>
          <div class="cash-list">${items.map(row=>{
            const transfer=row.direction==="transfer";
            const detail=[row.time,transfer?accountName(row.accountId)+" → "+accountName(row.toId):[row.title!==row.category?row.category:"",accountName(row.accountId)].filter(Boolean).join(" · "),
              row.note,row.tags?.length?"#"+row.tags.join(" #"):"",row.excluded?"不计收支":""].filter(Boolean).join(" · ");
            return `<button class="cash-row ${row.direction}" data-row-key="${h(row.id)}" type="button" data-action="ledger-edit" data-id="${h(row.id)}">
              ${badge(row.category,row.direction)}<span><strong>${h(row.title)}</strong><small>${h(detail)}</small></span><b>${signs[row.direction]}${price(row.cents)}</b>
            </button>`;
          }).join("")}</div></section>`;
    }).join("");
  }
  function listPage() {
    if (filter) {
      const {query,direction,category,accountId,start,end,min,max,tag}=filter;
      const matches=actual().filter(r=>(!filter.statsOnly || !r.excluded) && (!direction||direction===r.direction) && (!category||category===r.category) &&
        (!accountId||accountId===(r.accountId||"cash")||accountId===r.toId) && (!start||r.date>=start) && (!end||r.date<=end) &&
        (!min || r.cents>=Math.round(+min*100)) && (!max||r.cents<=Math.round(+max*100)) &&
        (!tag||r.tags?.includes(tag)||tag==="无标签" && !r.tags?.length) && (!query||[r.title,r.note,r.category,accountName(r.accountId),fixed(r.cents),...(r.tags||[])].join(" ").toLowerCase().includes(query.toLowerCase())));
      const t=bookTotals(matches);
      return `<div class="cash-section"><h2>${matches.length} 笔结果</h2>${textAction("search","更改条件")}${textAction("reset","清除")}</div>
        <p class="cash-caption">收入 ${price(t.income)}　支出 ${price(t.expense)}</p>${rowsView(matches,"没有找到符合条件的账目")}`;
    }
    const rows=between(range());
    const limitsNow=limits(book(),ym());
    const warns=limitsNow.map(b=>({b,total:bookTotals(rows.filter(r=>!b.category||b.category===r.category)).expense})).filter(x=>x.total>x.b.cents);
    const streak=new Set(actual().map(r=>r.date));
    let n=0;
    for(let next=today();streak.has(next);next=plusDays(next,-1))n++;
    return `${summary(rows)}
      ${warns.map(({b,total})=>a("tab",`${icon("info")}${h(b.category||"本月")}已超预算 ${price(total-b.cents)}${icon("arrow")}`,"cash-warning","budget")).join("")}
      <div class="cash-quick">${a("recent",icon("clock")+"常用账目")}${a("files",art("import")+"导入表格")}${a("search",icon("filter")+"筛选")}</div>
      ${rowsView(rows)}<p class="cash-footnote">连续记录 ${n} 天　·　累计 ${streak.size} 天　·　共 ${actual().length} 笔</p>`;
  }
  function reportPage() {
    const all=between(range(report)).filter(r=>!r.excluded && r.direction!=="transfer");
    const rows=all.filter(r=>r.direction===flow);
    const total=sum(rows);
    const groups=new Map();
    for(const r of rows) {
      const labels=dimension==="category"?[r.category]:dimension==="account"?[accountName(r.accountId)]:r.tags?.length?r.tags:["无标签"];
      for(const label of labels) {
        if (!groups.has(label)) groups.set(label,[]);
        groups.get(label).push(r);
      }
    }
    const stats=[...groups].map(([name,items])=>({name,items,cents:sum(items)})).sort((x,y)=>y.cents-x.cents);
    const denominator=sum(stats)||1;
    let acc=0;
    const donut=stats.map(({cents},i)=>{
      const prev=acc;
      acc+=cents/denominator*100;
      return `${graphColors[i%graphColors.length]} ${prev}% ${acc}%`;
    }).join(",");
    const [first,last]=range(report);
    const series=[];
    for(let d=first; d<=last; d=report==="year"?financeMonth(d.slice(0,7),1,book().start):plusDays(d,1)){
      const end=report==="year"?reportRange(d,"month",book().start)[1]:d;
      series.push({date:d,value:sum(between([d,end],rows))});
    }
    const peak=Math.max(1,...series.map(s=>s.value));
    const picked=series.find(s=>s.date===drill);
    return `<div class="cash-section">${periodStrip()}${seg("range",[["week","周"],["month","月"],["year","年"]],report)}</div>
      <section class="cash-card chart-card">
        <div class="cash-section"><h2>${directions[flow]}趋势</h2>${seg("flow",[["expense","支出"],["income","收入"]],flow)}</div>
        <strong class="cash-headline">${price(picked?picked.value:total)}</strong>
        <p class="cash-caption">${picked?(report==="year"?ymText(picked.date):picked.date):`${rows.length} 笔　·　${report==="year"?"月":"日"}均 ${price(Math.round(total/series.length))}`}</p>
        <div class="cash-bars">${series.map((s,i)=>a("point",`<i style="--p:${s.value/peak*100}%"></i>`,"chart-bar"+(s.date===drill?" chosen":""),s.date,`${s.date} ${price(s.value)}`)).join("")}</div>
        <div class="axis"><span>${md(first)}</span><span>${md(last)}</span></div>
      </section>
      <section class="cash-card">
        <div class="cash-section"><h2>${directions[flow]}构成</h2>${seg("dimension",[["category","分类"],["tag","标签"],["account","账户"]],dimension)}</div>
        ${stats.length?`<div class="cash-pie-wrap">
          <div class="cash-pie" style="background:conic-gradient(${donut})"><i>${stats.length} 项</i></div>
          <div><span class="cash-caption">占比最高</span><strong>${h(stats[0].name)}</strong><b>${(stats[0].cents/denominator*100).toFixed(1)}%</b></div>
        </div>
        ${dimension==="tag"?'<p class="cash-caption">多标签账目在每个标签下分别汇总。</p>':""}
        ${stats.map(({name,cents,items},i)=>a("detail",`<i style="background:${graphColors[i%graphColors.length]}"></i><span>${h(name)} · ${items.length} 笔</span><small>${(cents/denominator*100).toFixed(1)}%</small><b>${price(cents)}</b>${icon("arrow")}`,"stat-line",name)).join("")}`:bareEmpty("该时段暂无"+directions[flow])}
      </section>
      <div class="cash-section"><h2>${directions[flow]}排行</h2></div>${rows.slice().sort((x,y)=>y.cents-x.cents).slice(0,10).map((r,i)=>a("row",`<small>${i+1}</small><span>${h(r.title)}</span><b>${price(r.cents)}</b>${icon("arrow")}`,"stat-line",r.id)).join("")}`;
  }
  function calendarPage() {
    const month=cursor().slice(0,7);
    const days=grouped(actual().filter(r=>r.date.startsWith(month)),r=>r.date);
    const mon=state().settings.mondayFirst!==false;
    const compact=n=>state().settings.hideBalances?"••":n>=1000000?(n/1000000).toFixed(1)+"万":(n/100).toFixed(n%100 && n<10000?2:0);
    return `<div class="cash-section">${periodStrip()}${textAction("add",icon("add")+"记当日")}</div>
      <section class="cash-calendar">
        ${[...(mon?"一二三四五六日":"日一二三四五六")].map(d=>`<small>${d}</small>`).join("")}
        ${monthDates(month,mon).map(d=>{
          const entries=days.get(d)||[];
          const {income,expense}=bookTotals(entries);
          return `<button data-action="cash-day" data-value="${d}" class="${d.startsWith(month)?"":"faint"}" aria-pressed="${d===cursor()}" aria-label="${d} 收入 ${price(income)} 支出 ${price(expense)}">
            <span>${+d.slice(-2)}</span><small>${expense?"−"+compact(expense):""}</small><small>${income?"+"+compact(income):""}</small></button>`;
        }).join("")}
      </section>${rowsView(days.get(cursor())||[],md(cursor())+" 还没有记录")}`;
  }
  function budgetPage() {
    const entries=between(range()).filter(r=>r.direction==="expense"&&!r.excluded);
    const budgets=limits(book(),ym());
    const [first,last]=range();
    return `<div class="cash-section">${periodStrip()}${textAction("budget",icon("add")+"设置预算")}</div>
      <p class="cash-caption">${first} 至 ${last}</p>
      ${budgets.map(b=>{
        const actual=sum(entries.filter(r=>!b.category||r.category===b.category));
        const pc=actual/b.cents*100;
        const left=b.cents-actual;
        const days=Math.max(1,1+(Date.parse(last)-Date.parse(today()<first?first:today()))/86400000);
        return `<section class="cash-card budget-card ${left<0?"over":""}">
          <div class="cash-section"><h2>${h(b.category||"总预算")}</h2>${textAction("budget",icon("pencil")+"编辑",b.category||"*")}</div>
          <p>${left<0?"超支":"剩余"} <strong>${price(Math.abs(left))}</strong></p>
          <div class="cash-meter"><i style="--p:${Math.min(pc,100)}%"></i></div>
          <div class="axis"><span>已用 ${price(actual)} / ${price(b.cents)}</span><b>${pc.toFixed(1)}%</b></div>
          <small>${b.month==="*"?"每月生效":"仅本月"}${left>0 && last>=today()?"　·　日均可用 "+price(Math.floor(left/days)):""}</small>
        </section>`;
      }).join("") || bareEmpty("可设整月总额，也可以单独给餐饮、交通等分类设限。","budget","设置预算")}`;
  }
  function assetsPage() {
    const balances=bookBalances(book(),ledger());
    const total=balances.reduce((n,r)=>n+r.balance,0);
    const positive=balances.reduce((n,r)=>n+Math.max(0,r.balance),0);
    return `<div class="cash-section"><h2>账户资产</h2>${textAction("transfer",art("转账")+"转账")}${textAction("account",icon("add")+"新账户")}</div>
      <section class="cash-card asset-totals"><p class="cash-caption">净资产</p><strong class="cash-headline">${price(total)}</strong>
      <p>资产 ${price(positive)}　·　负债 ${price(positive-total)}</p></section>
      <div class="cash-list">${balances.map(x=>a("account-view",`${badge("工资",x.kind)}<span>${h(x.name)}<small>${x.kind==="debt"?"负债账户":"资金账户"}</small></span><b>${price(x.balance)}</b>${icon("arrow")}`,"cash-line",x.id)).join("")}</div>`;
  }
  function view() {
    if (privacy.locked()) return privacy.panel();
    return `<section class="book-view">${titleBar()}${seg("tab",parts,tab)}
      <div class="cash-content">${({list:listPage,calendar:calendarPage,report:reportPage,budget:budgetPage,assets:assetsPage})[tab]()}</div></section>`;
  }

  const get = id=>ledger().find(e=>e.id===id);
  const blank = (source={},mode="save") => ({
    direction:"expense",accountId:"cash",date:tab==="calendar" ? cursor() : today(),category:"",
    title:"",note:"",tags:[],excluded:false,time:"",...source,
    expression:source.cents?fixed(source.cents):"",replaceAmount:!!source.cents,mode
  });
  function start(source,mode) {
    if (privacy.locked()) return notify("请先验证手势，再打开账本。");
    draft=blank(source,mode);
    open("editor");
  }
  function storeFields(){
    const f=dialog.querySelector('[data-form=cash-editor]');
    if (!f) return;
    const data=Object.fromEntries(new FormData(f));
    Object.assign(draft,data,{excluded:!!data.excluded,more:f.querySelector("details")?.open});
  }
  function editor() {
    const d=draft, transfer=d.direction==="transfer";
    const selected=transfer||!!d.category && !d.reselect;
    const initial=d.id?"编辑流水":d.mode==="template"?"常用模板":"记一笔";
    const items=transfer?[]:cats(d.direction).filter(x=>!x.hidden || x.name===d.category);
    const grid=`<div class="bucket-grid" aria-label="${directions[d.direction]}分类">${items.map((c,i)=>`<button type="button" data-action="cash-bucket" data-value="${h(c.name)}" aria-pressed="${c.name===d.category}">
        <i class="hue-${i%5}">${art(c.symbol||c.name)}</i><span>${h(c.name)}</span></button>`).join("")}
        ${a("manage",`<i>${icon("settings")}</i><span>分类设置</span>`)}</div>`;
    const tags=Array.isArray(d.tags)?d.tags.join(" "):d.tags;
    const suggestions=[...new Set(actual().filter(r=>r.direction===d.direction && r.category===d.category).map(e=>e.title).filter(v=>v!==d.category))].slice(0,6);
    const tagHints=[...new Set(actual().flatMap(r=>r.tags||[]))].slice(0,8);
    const noteHints=[...new Set(actual().filter(r=>r.direction===d.direction && r.category===d.category && r.note).map(r=>r.note))].slice(0,5);
    const value=key=>h(d[key]||"");
    const accountOptions=accounts();
    const quickDate = `<input type="date" name="date" aria-label="记账日期" value="${d.date}" required>`;
    const more=`<details class="cash-details" ${d.more?"open":""}>
      <summary>${art("tag")}备注、标签与时间${icon("down")}</summary>
      <div>${inputField("备注","note",d.note,{attributes:"maxlength=160",placeholder:"补充说明"})}
      ${noteHints.length?`<div class="quick-tags note-hints" aria-label="最近使用的备注">${noteHints.map(t=>textAction("note",h(t),t)).join("")}</div>`:""}
      ${inputField("标签","tags",tags,{attributes:"maxlength=140",placeholder:"用空格分隔，如 旅行 家庭"})}
      ${tagHints.length?`<div class="quick-tags">${tagHints.map(t=>textAction("tag","#"+h(t),t)).join("")}</div>`:""}
      ${inputField("时间","time",d.time,{type:"time"})}
      ${transfer?"":checkField("不计入收支、报表和预算","excluded",d.excluded)}
      </div></details>`;
    const keys=["7","8","9","÷","erase","4","5","6","×","C","1","2","3","−","=","0",".","+"]; 
    return sheet(initial,"",`<form class="cash-editor ${selected?"has-keypad":""}" data-form="cash-editor">
      ${seg("direction",Object.entries(directions),d.direction)}
      ${transfer?"":grid}
      ${selected?`<div class="cash-edit-panel">
        <div class="cash-readout">${transfer ? badge("转账",d.direction) : a("expand",badge(d.category,d.direction),"cash-expand","","展开全部分类")}
          <input aria-label="名称" name="title" placeholder="${h(transfer?"转账":d.category)}" value="${value("title")}" maxlength="80" autocomplete="off">
          <span class="cash-expression">¥ <output aria-label="记账金额" aria-live="polite">${value("expression")||"0.00"}</output></span>
        </div>
        ${suggestions.length?`<div class="quick-tags">${suggestions.map(n=>textAction("suggest",h(n),n)).join("")}</div>`:""}
        <div class="cash-fields ${transfer?"transfer-fields":""}">
          ${selectField(transfer?"转出账户":"账户","accountId",accountOptions,d.accountId)}
          ${transfer?selectField("转入账户","toId",accountOptions,d.toId || accountOptions.find(x=>x[0]!==d.accountId)?.[0]):""}
          <label class="field"><span>日期</span>${quickDate}</label>
        </div>
        ${more}
        <div class="form-error" role="alert" hidden></div>
        <div class="cash-keys">${keys.map(key=>a("key",key==="erase"?art("erase"):key,/[0-9.]/.test(key)?"number":"operator",key,key==="erase"?"退格":key==="C"?"清空金额":key)).join("")}
          <button class="button button-primary" type="submit">${d.mode==="template"?"存模板":d.id?"保存":"记一笔"}</button></div>
        <footer class="cash-edit-foot">
          ${d.id?`${textAction("void","撤销流水")}${textAction("copy","复制一笔")}${textAction("as-template","存为常用")}`:
            d.mode==="save"?`${textAction("as-template","存为常用")}<button type="submit" class="cash-btn cash-text" data-again>再记一笔</button>`:""}
        </footer>
      </div>`:`<footer class="bucket-foot">${textAction("recent",icon("clock")+"常用账目")}${textAction("manage",icon("settings")+"管理分类")}</footer>`}
    </form>`);
  }
  function searchSheet() {
    const f=filter||{};
    const categories=[...new Set([...cats("expense"),...cats("income")].map(c=>c.name))];
    return sheet("搜索账单","",form("cash-search",`
      ${inputField("关键词","query",f.query,{placeholder:"名称、备注、标签或金额",attributes:"maxlength=100"})}
      <div class="form-grid">${selectField("收支","direction",[["","全部"],...Object.entries(directions)],f.direction||"")}
      ${selectField("分类","category",[["","全部分类"],...listOptions(categories)],f.category||"")}</div>
      <div class="form-grid">${selectField("账户","accountId",[["","全部账户"],...accounts()],f.accountId||"")}
      ${selectField("标签","tag",[["","全部标签"],...listOptions([...new Set(actual().flatMap(r=>r.tags||[]))])],f.tag||"")}</div>
      <div class="form-grid">${inputField("开始日期","start",f.start,{type:"date"})}${inputField("结束日期","end",f.end,{type:"date"})}</div>
      <div class="form-grid">${amountField("最少（元）","min",f.min)}${amountField("最多（元）","max",f.max)}</div>
    `,"查看结果",textAction("reset","重置")));
  }
  const amountField=(label,name,value,required=false)=>inputField(label,name,value||"",{attributes:`inputmode="decimal" maxlength="10" ${required?"required":""}`,placeholder:"0.00"});
  function dialogView(data) {
    const b=book(), v=data.view, id=data.value;
    const panel=(title,body,desc="")=>sheet(h(title),h(desc),`<div class="cash-panel">${body}</div>`);
    const named=(title,formName,label)=>sheet(title,"",form("cash-"+formName,inputField(label,"name","",{attributes:"required maxlength=18"}),"保存"));
    const history=ledger().filter(e=>e.voided);
    if(v==="editor") return editor();
    if(v==="import-locked")return sheet("验证账本手势","仅解锁这次导入。",privacy.panel());
    if(v==="import-agent")return panel("导入账单",`<div class="bill-progress" role="status"><i>${art("import")}</i><strong>Agent 正在调用导入工具</strong><p>原文件和收支明细留在本机</p></div>${button("取消","close","","button button-soft")}`);
    if(v==="import-retry")return panel("暂未开始导入",`<p>${h(data.message)}</p>${button("重试","cash-import-retry","retry","button button-primary")}${button("取消","close","","button button-soft")}`);
    if(v==="import-busy")return panel("识别账单",`<div class="bill-progress" role="status"><i>${art("import")}</i><strong>${intake.image?"正在本机识别图片":"正在读取表格"}</strong><p>解析收支 · 匹配分类 · 核对重复</p></div>${button("取消","close","","button button-soft")}`);
    if(v==="import-error")return panel("未导入账单",`<p>${h(data.message)}</p><button type="button" class="button button-primary" data-doc="bill">重新选择文件</button>`);
    if(v==="statement")return statement(id?Number(id):Number(ym().slice(0,4)));
    if(v==="gesture")return sheet(privacy.enabled()?"停用手势锁":"启用手势锁","",privacy.panel(true));
    if(v==="search") return searchSheet();
    if(v==="books") return panel("切换账本",state().finance.books.map(x=>line("switch",icon(x.id===b.id?"check":"book"),x.name,x.id)).join("")+command("newbook","新建账本"));
    if(v==="newbook")return named("新建账本","newbook","账本名称");
    if(v==="tools")return panel("账本工具",[
      line("books",icon("book"),"账本管理","",b.name),
      line("statement",art("ring"),"年度账单"),
      line("manage",icon("grid"),"分类管理"),
      line("recent",icon("clock"),"常用账目"),
      line("prefs",art("bell"),"提醒与账期","",`每月 ${b.start} 日起 · ${state().finance.reminder||"提醒未开启"}`),
      line("files",art("export"),"导入与导出"),
      line("gesture",icon("lock"),"账本手势锁","",privacy.enabled()?"已开启":"未开启"),
      line("bin",icon("return"),"已撤销流水","",history.length+" 笔"),
      line("mask",art("eye"),state().settings.hideBalances?"显示金额":"隐藏金额")
    ].join(""));
    if(v==="prefs")return sheet("提醒与账期","",form("cash-prefs",`
      ${selectField("每月起始日","start",Array.from({length:31},(_,i)=>[i+1,`每月 ${i+1} 日`]),b.start)}
      <p class="note">遇到短月，起始日自动取当月最后一天。收支日历按自然月显示。</p>
      ${inputField("每日记账提醒","reminder",state().finance.reminder,{type:"time"})}
      <p class="note">${window.rixuNative?"开启后会请求通知权限。实际提醒时间受系统省电设置影响。":"网页在日序打开时提醒。"} 清除时间可停用。</p>`,"保存"));
    if(v==="account") {
      const x=b.accounts.find(a=>a.id===id);
      return sheet(x?"编辑账户":"新账户","",form("cash-account",`
        ${inputField("名称","name",x?.name,{attributes:"required maxlength=18",placeholder:"如 工资卡"})}
        ${selectField("类型","kind",[["asset","资金账户"],["debt","负债账户"]],x?.kind||"asset")}
        ${amountField("初始金额（负债填正数）","initial",x?fixed(Math.abs(x.initial)):"0",true)}`,"保存账户"));
    }
    if(v==="account-view")return panel(accountName(id),line("account",icon("pencil"),"编辑账户",id)+
      line("account-filter",icon("tasks"),"查看全部流水",id)+line("transfer",art("转账"),"转出到其他账户",id));
    if(v==="budget") {
      const item=limits(b,ym()).find(x=>(x.category||"*")===id);
      return sheet("设置预算",ymText(ym()),form("cash-budget",`
        ${selectField("预算范围","category",[["","整月总预算"],...listOptions(cats("expense").map(c=>c.name))],item?.category||"")}
        ${amountField("预算金额（元）","amount",item?fixed(item.cents):"",true)}
        ${selectField("适用账期","month",[[ym(),"仅本月"],["*","每月重复"]],item?.month||ym())}
      `,"保存预算",item?textAction("remove-budget","取消这项预算",id):""));
    }
    if(v==="manage")return panel("管理分类",`${seg("manage-flow",[["expense","支出"],["income","收入"]],managing)}
      <div class="cash-section">${textAction("leave-cats",icon("return")+"返回")}${textAction("newcat",icon("add")+"新增分类")}</div>
      <div class="form-error" role="alert" hidden></div>
      ${cats(managing).map(c=>`<div class="cash-line cash-category">${badge(c.name,managing)}<span>${h(c.name)}</span>
        ${textAction("pin",c.pinned?"取消置顶":"置顶",c.name)}${textAction("hide",c.hidden?"显示":"隐藏",c.name)}
        ${a("cat-delete",icon("chatTrash"),"category-trash",c.name,"删除分类「"+c.name+"」")}</div>`).join("")}`);
    if(v==="cat-delete") {
      const {rows,templates,repeats,budgets}=categoryLinks(state(),b,managing,id);
      const counts=[rows.length && `${rows.length} 笔流水${rows.some(r=>r.voided)?"（含已撤销）":""}`, templates.length && `${templates.length} 个模板`,
        repeats.length && `${repeats.length} 条定时规则`, budgets.length && `${budgets.length} 项预算`].filter(Boolean);
      const options=cats(managing).filter(c=>!c.hidden && c.name!==id).map(c=>c.name);
      const desc=counts.length ? `${counts.join("、")}将移到所选分类。${budgets.length?"同一账期的分类预算会相加。":""}` :
        `仅从当前账本的${directions[managing]}分类中移除。`;
      return sheet(`删除「${h(id)}」？`,desc,form("cash-cat-delete",
        counts.length ? selectField("移至","target",options.includes("其他") ? listOptions(options) :
          [["","请选择接收分类"],...listOptions(options)],options.includes("其他")?"其他":"") : "",
        "确认删除","","cash-cat-return"));
    }
    if(v==="newcat")return sheet("新增"+directions[managing]+"分类","",form("cash-newcat",`
      ${inputField("名称","name","",{attributes:"required maxlength=16"})}
      <div class="symbol-set">${expenseKinds.slice(0,30).map((name,i)=>`<label title="${name}"><input type="radio" name="symbol" value="${name}" aria-label="${name}" ${i===0?"checked":""}>${art(name)}</label>`).join("")}</div>`,"添加分类"));
    if(v==="recent") {
      const unique=[...new Map(actual().slice(0,40).reverse().map(x=>[x.title+x.direction,x])).values()].reverse().slice(0,8);
      return panel("常用账目",command("new-template","新建模板")+
        b.templates.map(x=>`<div class="saved-cash">${line("from-template",badge(x.data.category,x.data.direction),x.data.title,x.id,price(x.data.cents))}
          ${textAction("del-template","移除",x.id)}</div>`).join("")+
        `<h3>最近用过</h3>${unique.map(x=>line("reuse",badge(x.category,x.direction),x.title,x.id,price(x.cents))).join("")}`,
        "选择一笔后可修改金额和日期。");
    }
    if(v==="bin")return panel("已撤销流水",history.map(r=>line("restore",icon("return"),r.title,r.id,r.date+" · "+price(r.cents))).join("")||bareEmpty("暂无已撤销的流水"),"点击一条记录可恢复到明细。");
    if(v==="del-template" || v==="void")return sheet(v==="void"?"撤销这笔流水？":"移除这条模板？",
      v==="void"?"可从账本工具中的「已撤销流水」恢复。":"已记入的流水会保留。",form("cash-remove","","确认"));
    if(v==="files")return panel("导入与导出",`
      ${line("backup",icon("lock"),"加密备份","","含账目、账户、分类、预算、模板")}
      ${line("read-backup",icon("return"),"从备份恢复","","创建新账本，保留现有记录")}
      ${line("xlsx",art("export"),"导出 Excel","",b.name+" · 全部有效流水")}
      ${line("csv",art("export"),"导出 CSV","",b.name+" · 可回导")}
      ${line("import",art("import"),"导入微信账单或其他表格","","Excel (.xlsx) / CSV · 本机预览后确认")}
      <button type="button" class="cash-btn cash-line" data-doc="bill">${icon("ledger")}<span>识别账单截图<small>本机离线识别 · 支持 PNG、JPG、WebP</small></span>${icon("arrow")}</button>
      <input type="file" id="ledger-file" accept=".xlsx,.csv,text/csv" hidden>
      <p class="note">只在本机临时读取，不保存原文件。导入时跳过姓名、商户、支付方式、单号与备注。导出表格含明文金额与备注，请妥善保管。</p>
      <div class="form-error" hidden role="alert"></div>`);
    if(v==="backup" || v==="unlock") {
      const create=v==="backup";
      const pass=(label,name)=>inputField(label,name,"",{type:"password",attributes:"required maxlength=128 autocomplete=new-password"});
      return sheet(create?"加密备份":"打开备份",create?`${h(b.name)} · 含已撤销记录`:"仅在此设备上解密",form("cash-"+v,`
        ${pass("备份密码","passphrase")}
        ${create?pass("再次输入密码","confirmation"):""}
        <p class="note">${create?"请设至少 8 个字符。密码由你保管，忘记后无法找回。文件不包含手势锁和每日提醒。":"选择新账本名称并确认后才会恢复数据。"}</p>`,create?"保存备份":"解锁"));
    }
    if(v==="recover") {
      const name=recovery.book.name;
      const proposed=state().finance.books.some(b=>b.name===name)?Array.from(name).slice(0,15).join("")+" 副本":name;
      return sheet("恢复到新账本",`${h(name)} · 共 ${recovery.rows.length} 笔，含已撤销记录`,
        form("cash-recover",inputField("账本名称","name",proposed,{attributes:"required maxlength=18"})+
          '<p class="note">将恢复这份备份的账户、预算和模板，仅恢复备份中已有的流水。其他账本保持原样。</p>',"确认恢复"));
    }
    if(v==="import-check") return importPreview();
    if(v==="import-consent"){
      const {items,recipient}=importBatch.labelRequest;
      return sheet("允许本次云端分类？",`将本页 ${items.length} 笔的类别线索发送到 ${recipient}，可能产生调用费用。`,
        form("cash-labels",`<p class="note">只发送下方文字和类别编码。不会发送姓名、金额、时间、商户、原文件或聊天记录。返回的建议需你采纳。</p>
          <div class="meter-block">${h(labelPrompt)}<br>${h(JSON.stringify(items))}</div>`,"同意并发送本批",textAction("labels-back","手动标注")));
    }
    throw Error("找不到账本功能");
  }

  function edit(source) {start(source);}
  function tabTo(next,search=null) {
    tab=next; filter=search; drill="";
    if(dialog.open) closeDialog();
    refresh();
    experience.effects.animate(document.querySelector(".cash-content"),{opacity:[.4,1],transform:["translateY(9px)","none"]},285);
  }
  const dispatch=(op,values={})=>action("ledger."+op,{bookId:book().id,...values});
  function error(message) {
    const area=dialog.querySelector(".form-error");
    if (!area) return notify(message,true);
    area.hidden=false;
    area.textContent=message;
    area.scrollIntoView({block:"nearest"});
  }
  function updateExpression(key) {
    const errorArea=dialog.querySelector(".form-error");
    if(errorArea)errorArea.hidden=true;
    try {
      const current=draft.replaceAmount && /^[0-9.]$/.test(key)?"":draft.expression;
      draft.expression=key==="="?fixed(calculateAmount(current)):keyInput(current,key);
      draft.replaceAmount=key==="=";
      const out=dialog.querySelector("output");
      out.textContent=draft.expression||"0.00";
      out.scrollLeft=out.scrollWidth;
      experience.effects.animate(out,{opacity:[.56,1],transform:["translateY(2px)","none"]},110);
    } catch(e) { error(e.message); }
  }
  function redrawEditor() {
    open("editor");
    dialog.querySelector(".bucket-grid [aria-pressed=true]")?.scrollIntoView({block:"nearest"});
  }
  function pickCategory(name) {
    storeFields();
    const previous=draft.category;
    draft.category=name;
    draft.reselect=false;
    if(draft.title===previous)draft.title="";
    redrawEditor();
    if (!previous) experience.effects.animate(dialog.querySelector(".cash-edit-panel"),{transform:["translateY(36px)","none"],opacity:[0,1]},260);
    experience.effects.animate(dialog.querySelector(".cash-readout .cash-badge"),{transform:["scale(.76) rotate(-8deg)","scale(1.1)","none"]},300);
  }
  const pageSize=10;
  // Only a file chosen by the user enters this tool. The assistant can
  // request a picker, never supply a path, ledger rows or a write grant.
  function receiveBill(name,bytes,explicit=false){
    const image=/\.(?:jpe?g|png|webp)$/i.test(name);
    const table=/\.(?:xlsx|xlxs|csv)$/i.test(name);
    if(!image&&!table){
      if(explicit)throw Error("请选择 Excel、CSV 或账单截图。");
      return false;
    }
    if(table&&!explicit&&!hasBillHeader(bytes))return false;
    clearFiles();
    ui.shareSchedule=false;
    intake={image,bookId:book().id,controller:new AbortController(),bytes:bytes.slice()};
    if(privacy.locked())open("import-locked");
    else void inspect(intake);
    return true;
  }
  async function inspect(job){
    if (env.chatBlock?.()) return inspectManually(job);
    const {signal}=job.controller;
    const requestId=env.requestId();
    const stop=()=>env.request("/api/assistant/turn",{requestId,stop:true}).catch(()=>{});
    signal.addEventListener("abort",stop,{once:true});
    try {
      open("import-agent");
      const {id,model,base}=ui.models.selected;
      const reply=await env.request("/api/assistant",{requestId,temporary:true,tool:"bills.prepare",
        text:"导入账单",chatModel:{id,model,base},roleId:state().settings.roleId});
      if(signal.aborted || intake!==job || ui.dialogData?.view!=="import-agent")return;
      env.assign(reply);
      if(!reply.result?.trace?.some(t=>t.id==="bills.prepare" && t.status==="clarify"))throw Error("Agent 没有调用账单导入工具，请重试。");
    }catch(error){
      if(!signal.aborted && intake===job)open("import-retry",{message:error.message});
      return;
    }finally{signal.removeEventListener("abort",stop);}
    return inspectManually(job);
  }
  async function inspectManually(job){
    const {signal}=job.controller;
    try {
      open("import-busy");
      await new Promise(resolve=>setTimeout(resolve,110));
      if(signal.aborted)return;
      if(job.bookId!==book().id)throw Error("当前账本已变更，请重新选择文件。");
      let batch;
      if(job.image){
        const a=job.bytes;
        const mime=a[0]===255&&a[1]===216?"image/jpeg":a[0]===137&&a[1]===80?"image/png":
          String.fromCharCode(...a.subarray(0,4))==="RIFF"&&String.fromCharCode(...a.subarray(8,12))==="WEBP"?"image/webp":"";
        if(!mime)throw Error("图片格式与内容不符，请选择 PNG、JPG 或 WebP。");
        const blob=new Blob([a],{type:mime});
        job.bytes.fill(0);
        const result=await readReceipt(blob,signal);
        if(signal.aborted)return;
        batch=receiptBatch(result,book());
        imageUrl=URL.createObjectURL(blob);
      }else batch=readBill(job.bytes,book());
      if(signal.aborted||intake!==job||ui.dialogData?.view!=="import-busy")return;
      if(book().id!==job.bookId)throw Error("账本已切换，请重新选择文件。");
      importBatch=prepareImport(batch,book(),state().ledger);
      open("import-check");
      experience.haptic();
    }catch(e){
      if(!signal.aborted&&intake===job){
        clearFiles();
        open("import-error",{message:e.message});
      }
    }finally{job.bytes.fill(0);}
  }
  function batchStatus(rows){
    const selected=rows.filter(r=>r.selected);
    const missing=selected.filter(r=>!r.category||!r.date||!r.direction||!r.cents).length;
    return `已选 ${selected.length} / ${rows.length} 笔${missing?" · 待补全 "+missing+" 笔":""}`;
  }
  function importPreview() {
    const batch=importBatch, {rows,page,wx,neutral,invalidRows}=batch;
    const start=page*pageSize, pages=Math.ceil(rows.length/pageSize);
    const duplicates=rows.filter(r=>r.duplicate).length;
    const content=rows.slice(start,start+pageSize).map((r,index)=>{
      const n=start+index;
      const options=(r.direction?cats(r.direction):[]).filter(c=>!c.hidden).map(c=>[c.name,c.name]);
      return `<div class="import-row">
        <label><input type="checkbox" name="include-${n}" ${r.selected?"checked":""}>
          ${batch.image?`核对第 ${n+1} 笔并选中`:`${r.date} ${r.time} · ${directions[r.direction]} ¥${fixed(r.cents)}`}
          ${r.duplicate?'<em class="bill-repeat">疑似重复</em>':""}</label>
        ${batch.image?`<div class="meter-pair">
          ${inputField("金额（元）","money-"+n,r.editedAmount??fixed(r.cents),{attributes:'inputmode="decimal" maxlength="10" autocomplete="off"'})}
          ${selectField("收支","flow-"+n,[["","待核实"],["expense","支出"],["income","收入"]],r.direction)}</div>
          <div class="meter-pair">${inputField("日期","date-"+n,r.date,{type:"date"})}${inputField("时间","time-"+n,r.time,{type:"time"})}</div>`:
          r.review?`<small>请核实${h(r.kind||"状态或账户")}后再勾选</small>`:""}
        ${r.suggestion&&!r.category?`<small>Agent 建议 · ${h(r.suggestion)} ${textAction("accept-label","采纳",n)}</small>`:""}
        <div class="meter-pair">${r.direction==="transfer"?`<span>转账至 ${h(accountName(r.toId))}</span>`:
          selectField("类别","kind-"+n,[["","待分类"],...options],r.category)}
          ${selectField("账户","account-"+n,accounts(),r.accountId)}</div></div>`;
    }).join("");
    const nav=`<div class="import-pager">${page?textAction("import-page","上一页",page-1):"<span></span>"}
      ${page+1} / ${pages} ${page+1<pages?textAction("import-page","下一页",page+1):"<span></span>"}</div>`;
    const title=batch.image?"核对图片账单":wx?"核对微信账单":batch.ali?"核对支付宝账单":"核对表格";
    const needsCategory=rows.some(r=>!r.category);
    const canSuggest=!env.chatBlock?.()&&!batch.image&&needsCategory&&ui.models?.connectionId&&ui.models.selected.id!=="local"&&
      rows.slice(start,start+pageSize).some(r=>!r.category&&r.kind);
    return sheet(title,`${h(book().name)} · 仅在本机处理`,
      form("cash-import",`<div class="bill-check">
        <div>${icon("check")}<strong id="batch-count" aria-live="polite">${batchStatus(rows)}</strong></div>
        <small>${[duplicates?"疑似重复 "+duplicates+" 笔，默认跳过":"",invalidRows+neutral?"已跳过 "+(invalidRows+neutral)+" 行":"",
          batch.image?(batch.uncertain?"识别清晰度较低，请逐笔检查":"请对照原图核实金额、日期与方向"):""].filter(Boolean).join(" · ")||"已检查账本和文件中的重复记录"}</small></div>
        ${batch.image?`<details class="bill-source" open><summary>查看原图</summary><div><img src="${imageUrl}" alt="本次选择的账单图片"></div></details>`:""}
        ${batch.status?`<p class="note" role="status">${h(batch.status)}</p>`:""}
        ${rows.length===1&&!needsCategory?"":`<div class="bill-actions">
          ${rows.length>1?textAction("import-unselect","取消全选"):""}
          ${needsCategory?textAction("import-other","未分类归入其他"):""}
          ${canSuggest?textAction("labels-preview","请求分类建议"):""}
          ${rows.some(r=>r.suggestion)?textAction("accept-labels","采纳所选建议")+textAction("drop-labels","放弃全部建议"):""}</div>`}
        ${pages>1?nav:""}${content}${pages>1?nav:""}
        ${duplicates?checkField("也导入已勾选的重复记录","acceptDuplicate",batch.acceptDuplicate):""}`,"确认导入"));
  }
  document.addEventListener("input",event=>{
    const field=event.target;
    if(!importBatch?.image||!field.closest?.('[data-form="cash-import"]')||!field.name.startsWith("money-"))return;
    const row=importBatch.rows[field.name.split("-")[1]];
    row.editedAmount=field.value;
    row.cents=imageAmount(field.value);
    dialog.querySelector("#batch-count").textContent=batchStatus(importBatch.rows);
  });
  document.addEventListener("change",event=>{
    const target=event.target;
    if(!importBatch || !target.closest?.('[data-form="cash-import"]'))return;
    const [action,index]=target.name.split("-");
    const row=importBatch.rows[index];
    if(action==="acceptDuplicate")importBatch.acceptDuplicate=target.checked;
    if(action==="include"&&row)row.selected=target.checked;
    if(importBatch.image&&row){
      if(action==="date"||action==="time")row[action]=target.value;
      if(action==="flow"){
        const top=dialog.scrollTop;
        row.direction=target.value;row.category="";
        open("import-check");dialog.scrollTop=top;
        return;
      }
    }
    if(action==="kind"&&row){
      row.category=target.value;
      delete row.suggestion;
      target.closest(".import-row")?.querySelector('[data-action="cash-accept-label"]')?.parentElement?.remove();
    }
    if(action==="account"&&row)row.accountId=target.value;
    dialog.querySelector("#batch-count").textContent=batchStatus(importBatch.rows);
  });
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden && (importBatch||intake) && ui.dialog==="cash")closeDialog();
  });
  function handleImport(bytes) {
    if(!dialog.open || ui.dialogData?.view!=="files")return;
    try {
      if(fileMode==="rixu"){backupBytes=bytes;return open("unlock");}
      if(fileMode!=="csv"){bytes.fill(0);return;}
      fileMode="";
      try { importBatch=prepareImport(readBill(bytes,book()),book(),state().ledger); }
      finally { bytes.fill(0); }
      open("import-check");
    } catch(e) {error(e.message);}
  }
  document.addEventListener("change", async e=>{
    if (e.target.id!=="ledger-file")return;
    const file=e.target.files?.[0];
    if (!file)return;
    e.target.value="";
    if (file.size>3000000) return error("请选择 3 MB 以内的文件。");
    try{handleImport(new Uint8Array(await file.arrayBuffer()));}catch{error("未能读取文件，请重新选择。");}
  });
  window.rixuReceiveLedgerFile=(base64,message)=>{
    if(message)return error(message);
    handleImport(Uint8Array.from(atob(base64),ch=>ch.charCodeAt(0)));
  };
  function native(payload){ window.rixuNative?.postMessage(JSON.stringify(payload)); }
  async function exportRows(format) {
    const table=tableData(actual(),book());
    const file=format==="xlsx"?workbook(table):new Blob([toCSV(table)],{type:"text/csv;charset=utf-8"});
    return saveFile(file,format);
  }
  async function saveFile(file,format) {
    const name=`日序-${today()}.${format}`;
    if(window.rixuNative) {
      const bytes=new Uint8Array(await file.arrayBuffer());
      native({type:"ledgerExport",format});
      for(let i=0;i<bytes.length;i+=9216) native({type:"ledgerChunk",data:btoa(String.fromCharCode(...bytes.subarray(i,i+9216)))});
      native({type:"ledgerWrite"});
    } else {
      const url=URL.createObjectURL(file);
      const link=document.createElement("a");
      link.href=url;link.download=name;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),10000);
    }
  }
  function reminder(){
    if (!ui.state?.finance) return;
    const time=state().finance.reminder;
    if (!time || document.hidden || window.rixuNative || window.rixuDemo) return;
    const n=new Date();
    const hhmm=[n.getHours(),n.getMinutes()].map(v=>String(v).padStart(2,"0")).join(":");
    if (hhmm<time) return;
    try{
      const key="rixu-reminder";
      if(localStorage.getItem(key)===today()+time) return;
      localStorage.setItem(key,today()+time);
      notify("记账时间到了，看看今天还有没有漏记的收支。");
    }catch{}
  }
  setInterval(reminder,30000);
  document.addEventListener("visibilitychange",reminder);
  window.rixuLedgerNotice=message=>notify(message);
  document.addEventListener("keydown",e=>{
    if (!dialog.open || ui.dialogData?.view!=="editor" || !dialog.querySelector("output") || e.target.closest("input,textarea,button,select,#chooser") || e.ctrlKey || e.metaKey || e.altKey || ui.busy) return;
    if (e.key==="Enter") {e.preventDefault();dialog.querySelector("form").requestSubmit();return;}
    const key=({"-":"−","*":"×","/":"÷",Backspace:"erase",Delete:"C"})[e.key]||e.key;
    if (/^([0-9+=.−×÷C]|erase)$/.test(key)) {e.preventDefault(); updateExpression(key);}
  });
  async function handle(node) {
    const op=node.dataset.action.slice(5),value=node.dataset.value;
    const b=book();
    if (op!=="key") experience.haptic();
    switch(op) {
      case "import-retry": if(intake && ui.dialogData?.view==="import-retry")void inspect(intake);return;
      case "key": return updateExpression(value);
      case "add": return start();
      case "row": return start(get(value));
      case "tab": return tabTo(value);
      case "reset": return tabTo("list");
      case "statement-month": date=value;return tabTo("list");
      case "prev":case "next": {
        const step=op==="prev"?-1:1;
        const unit=tab==="report"?report:tab==="calendar"?"calendar":"month";
        date=unit==="week"?plusDays(cursor(),step*7):unit==="calendar"?financeMonth(cursor().slice(0,7),step):financeMonth(ym(),unit==="year"?step*12:step,b.start);
        drill="";refresh();
        experience.effects.animate(document.querySelector(".cash-calendar,.cash-list,.chart-card,.budget-card"),{opacity:[.3,1],transform:[`translateX(${18*step}px)`,"none"]},275);
        return;
      }
      case "now": date="";drill="";return refresh();
      case "period": return chooser.datePicker(node,cursor(),d=>{date=d;drill="";refresh();});
      case "day": {
        const prev=document.querySelector(".cash-calendar [aria-pressed=true]")?.getBoundingClientRect();
        date=value;refresh();
        const selected=document.querySelector(".cash-calendar [aria-pressed=true]");
        const rect=selected.getBoundingClientRect();
        if(prev) experience.effects.animate(selected,{transform:[`translate(${prev.x-rect.x}px,${prev.y-rect.y}px) scale(.88)`,"none"]},245);
        return;
      }
      case "range": report=value;drill="";return refresh();
      case "flow": flow=value;drill="";return refresh();
      case "dimension": dimension=value;return refresh();
      case "point": drill=drill===value?"":value;return refresh();
      case "detail": {
        const [start,end]=range(report);
        const key=dimension==="account"?"accountId":dimension;
        return tabTo("list",{start,end,direction:flow,statsOnly:true,[key]:dimension==="account"?b.accounts.find(x=>x.name===value)?.id:value});
      }
      case "mask": await action("settings.update",{hideBalances:!state().settings.hideBalances});if(dialog.open)closeDialog();return refresh();
      case "switch": await dispatch("book",{id:value});date="";return tabTo("list");
      case "transfer": return start({direction:"transfer",accountId:value||"cash",category:"转账"});
      case "account-filter":return tabTo("list",{accountId:value});
      case "direction": {
        storeFields();
        if(value===draft.direction)return;
        const marker=dialog.querySelector(".segments [aria-pressed=true]").getBoundingClientRect();
        if(draft.title===draft.category)draft.title="";
        draft.direction=value;
        draft.reselect=false;
        draft.category=value==="transfer"?"转账":"";
        redrawEditor();
        experience.effects.slideMarker(dialog.querySelector(".segments [aria-pressed=true]"),marker);
        experience.effects.animate(dialog.querySelector(".bucket-grid,.cash-edit-panel"),{opacity:[.32,1],transform:["translateY(7px)","none"]},220);
        return;
      }
      case "expand":storeFields();draft.reselect=true;return redrawEditor();
      case "bucket":return pickCategory(value);
      case "note":dialog.querySelector("[name=note]").value=value;return;
      case "tag":case "suggest":{
        const f=dialog.querySelector(op==="tag"?"[name=tags]":"[name=title]");
        f.value=op==="tag"?[...new Set([...f.value.split(/\s+/),value])].join(" ").trim():value;
        return;
      }
      case "copy": storeFields();delete draft.id;draft.date=today();return redrawEditor();
      case "as-template":
        storeFields(); delete draft.id; draft.mode="template";
        return redrawEditor();
      case "new-template":return start({date:today()},"template");
      case "from-template":return start({...b.templates.find(x=>x.id===value).data,date:today()});
      case "reuse":return start({...get(value),date:today(),id:""});
      case "manage": categoryReturn=ui.dialogData?.view==="editor";
        if (categoryReturn) {storeFields();managing=draft.direction;}
        return open("manage");
      case "manage-flow":managing=value;return open("manage");
      case "leave-cats":return categoryReturn?redrawEditor():open("tools");
      case "cat-delete":
        if (!cats(managing).some(c=>!c.hidden && c.name!==value)) return error("至少保留一个可用分类，请先新增或显示其他分类。");
        return open("cat-delete",{value,scroll:dialog.scrollTop,bookId:b.id});
      case "cat-return": {
        const {scroll}=ui.dialogData;
        open("manage");dialog.scrollTop=scroll;return;
      }
      case "pin":case "hide":{
        const scroll=dialog.scrollTop;
        await dispatch("category",{direction:managing,name:value,mode:op==="hide"?"hidden":"pinned"});
        open("manage");dialog.scrollTop=scroll;return;
      }
      case "remove-budget": {
        const item=limits(b,ym()).find(x=>(x.category||"*")===value);
        await dispatch("budget",{...item,remove:true});closeDialog();return refresh();
      }
      case "restore":await dispatch("restore",{id:value});return tabTo("list");
      case "labels-preview": {
        const selected=ui.models.selected;
        if(env.chatBlock?.()||!ui.models.connectionId||selected.id==="local"||!state().flags.assistant)return error("当前未连接模型，请手动标注。");
        const {items,links}=labelInputs(importBatch.rows,importBatch.page,(d,c)=>cats(d).some(x=>!x.hidden&&x.name===c));
        if(!items.length)return error("本页所选未分类流水缺少可靠的交易类型线索，请手动标注。");
        importBatch.labelRequest={items,links,connectionId:ui.models.connectionId,
          recipient:[selected.label,selected.model,selected.base].filter(Boolean).join(" · ")};
        return open("import-consent");
      }
      case "labels-back":
        delete importBatch.labelRequest;
        return open("import-check");
      case "accept-label":case "accept-labels":case "drop-labels":
        for(const [i,r] of importBatch.rows.entries()){
          if(op==="accept-label"&&i!==Number(value))continue;
          if(op!=="drop-labels" && r.suggestion && r.selected && !r.category)r.category=r.suggestion;
          delete r.suggestion;
        }
        importBatch.status="";
        return open("import-check");
      case "import-page": importBatch.page=Number(value);return open("import-check");
      case "import-unselect": for(const row of importBatch.rows)row.selected=false;return open("import-check");
      case "import-other":
        for(const row of importBatch.rows)if(row.selected&&row.direction&&!row.category && cats(row.direction).some(c=>c.name==="其他"&&!c.hidden))row.category="其他";
        return open("import-check");
      case "read-backup":case "import":{
        fileMode=op==="import"?"csv":"rixu";
        if(window.rixuNative)native({type:"ledgerRead",format:fileMode});
        else {
          const input=dialog.querySelector("#ledger-file");
          input.accept=fileMode==="csv"?".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":".rixu,application/octet-stream";
          input.click();
        }
        return;
      }
      case "csv":case "xlsx":return exportRows(op);
      default:return open(op,{value});
    }
  }
  async function submit(name,values,again) {
    const {value,view}=ui.dialogData;
    switch(name) {
      case "editor": {
        storeFields();
        const amount=fixed(calculateAmount(draft.expression));
        const {direction,accountId,toId,category,time,excluded,title,tags,note,id,cycle,end}=draft;
        const params={direction,accountId,toId,category,time,excluded,title:title.trim()||category,tags,note,id,cycle,end,date:draft.date,amount,
          acceptDuplicate:!!values.acceptDuplicate};
        try {await dispatch(draft.mode,params);}
        catch(e) {
          const f=dialog.querySelector(".form-error");
          if (e.message.includes("重复") && !dialog.querySelector("[name=acceptDuplicate]")) {
            f.insertAdjacentHTML("beforebegin",checkField("确认为另一笔收支，仍然记入","acceptDuplicate"));
          }
          throw e;
        }
        if(draft.mode!=="save") experience.haptic("confirm");
        if(draft.mode==="save") {
          date=draft.date;filter=null;
          if (again) {refresh();return start({date,accountId:accountId||"cash",direction:direction==="transfer"?"expense":direction});}
        }
        if(draft.mode==="template") {refresh();return open("recent");}
        break;
      }
      case "newbook":await dispatch("book",values);date="";return tabTo("list");
      case "account":await dispatch("account",{...values,id:value});return tabTo("assets");
      case "budget":await dispatch("budget",values);break;
      case "prefs":await dispatch("preferences",{...values});
        if(window.rixuNative)native({type:"ledgerReminder",time:values.reminder});
        break;
      case "newcat":await dispatch("category",{...values,mode:"create",direction:managing});
        if(categoryReturn && managing===draft.direction) { draft.category=values.name.trim();draft.reselect=false;return redrawEditor(); }
        return open("manage");
      case "cat-delete": {
        const {scroll,bookId}=ui.dialogData;
        await dispatch("category",{bookId,direction:managing,name:value,mode:"delete",target:values.target});
        if (categoryReturn && draft.direction===managing && draft.category===value) {
          draft.category=values.target||"";
          if (draft.title===value) draft.title="";
        }
        if (filter?.category===value && (!filter.direction || filter.direction===managing)) filter.category="";
        refresh();
        open("manage");dialog.scrollTop=scroll;
        experience.haptic("confirm");
        return;
      }
      case "search":
        if (values.start && values.end && values.end<values.start) throw Error("结束日期应晚于或等于开始日期。");
        if ((values.min||values.max) && ([values.min,values.max].some(t=>t && !/^\d+(\.\d{1,2})?$/.test(t)) || values.max && +values.min>+values.max)) throw Error("请检查金额区间。");
        return tabTo("list",values);
      case "remove":
        if(view==="void")await dispatch("void",{id:draft.id});
        else {await dispatch("remove",{id:value,kind:"template"}); return open("recent");}
        break;
      case "backup":{
        if(values.passphrase!==values.confirmation)throw Error("两次输入的密码不一致。");
        const file=await sealBook(book(),ledger(),values.passphrase);
        if(!dialog.open || ui.dialogData?.view!=="backup")return;
        await saveFile(file,"rixu");
        return open("files");
      }
      case "unlock":{
        const result=await unsealBook(backupBytes,values.passphrase);
        if(!dialog.open || ui.dialogData?.view!=="unlock")return;
        recovery=result;backupBytes=null;
        return open("recover");
      }
      case "recover":await dispatch("recover",{archive:recovery,name:values.name});date="";return tabTo("list");
      case "labels": {
        const batch=importBatch, pending=batch?.labelRequest;
        if(!pending || ui.dialogData.view!=="import-consent" || batch.bookId!==book().id)throw Error("请重新核对本次标注范围。");
        delete batch.labelRequest;
        try {
          const {labels,usage}=await env.request("/api/ledger/labels",{consent:"label-once",bookId:batch.bookId,
            items:pending.items,connectionId:pending.connectionId});
          if(usage && !ui.state.modelUsage?.some(x=>x.id===usage.id))(ui.state.modelUsage??=[]).push(usage);
          if(batch!==importBatch || book().id!==batch.bookId || ui.models.connectionId!==pending.connectionId)return;
          for(const [id,category] of labels) {
            const entry=pending.links.get(id);
            if(entry && !entry.row.category && entry.row.selected && entry.values[3].includes(category))entry.row.suggestion=category;
          }
          batch.status=labels.length?`收到 ${labels.length} 条建议。未标注的流水请手动分类。`:"模型未给出可靠建议，请手动标注。";
        } catch {batch.status="本次分类未完成，已保留预览，请手动标注。";}
        if(batch===importBatch && ui.dialogData?.view==="import-consent")return open("import-check");
        return;
      }
      case "import": {
        if(importBatch.rows.some(r=>r.selected&&r.duplicate)&&!values.acceptDuplicate)
          throw Error("已选中疑似重复的流水，请取消勾选或明确允许重复导入。");
        const rows=confirmedRows(importBatch,book());
        const unchecked=importBatch.rows.length-rows.length;
        const result=await dispatch("import",{rows,acceptDuplicate:!!values.acceptDuplicate});
        const log=document.querySelector("#chat-log");
        if(log&&result?.notice)ui.billReceipt={thread:log.dataset.thread,notice:result.notice.replace("，跳过 0 笔。",""),unchecked};
        experience.haptic("confirm");
        importBatch=null; date=""; return tabTo("list");
      }
    }
    closeDialog();refresh();
  }
  function choices(){
    return [...new Set(["expense","income"].flatMap(dir=>cats(dir).filter(c=>!c.hidden).map(c=>c.name)))];
  }
  return {view,dialogView,start,edit,submit,handle,reminder,choices,clearFiles,receiveBill};
}



