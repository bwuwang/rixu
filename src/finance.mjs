// Shared between the offline build, the local service and the reporting views.
// Currency is represented in integer fen. Dates are local civil days.
export const expenseKinds = "餐饮 购物 日用 交通 蔬菜 水果 零食 运动 娱乐 通讯 服饰 美容 住房 居家 孩子 长辈 社交 旅行 烟酒 数码 汽车 医疗 书籍 学习 宠物 礼金 礼物 办公 维修 捐赠 彩票 亲友 快递 手续费 其他".split(" ");
export const incomeKinds = "工资 兼职 理财 礼金 奖金 报销 退款 红包 其他".split(" ");
export function makeBook(id = "main", name = "日常账本") {
  return { id, name, start:1, budgets:[], repeats:[], categories:[], templates:[],
    accounts:["现金","微信","支付宝","储蓄卡","信用卡"].map((title,i)=>({
      id:["cash","wx","ali","debit","credit"][i], name:title, initial:0, kind:i===4?"debt":"asset"
    })) };
}
export const activeBook = state => state.finance.books.find(b=>b.id===state.finance.selected);
export const inBook = (entry, book) => (entry.bookId || "main") === book.id;
export function categoryList(book, direction) {
  const base = direction === "income" ? incomeKinds : expenseKinds;
  const own = book.categories.filter(x => x.direction === direction);
  const items = [...new Set([...base,...own.map(c=>c.name)])];
  return items.map(name=>own.find(x=>x.name===name) || {name, direction})
    .filter(c=>!c.deleted)
    .sort((x,y)=>(y.pinned || 0)-(x.pinned || 0));
}
export function categoryLinks(state,book,direction,name) {
  const matches = row => row.direction===direction && row.category===name;
  return {
    rows:state.ledger.filter(row=>inBook(row,book) && matches(row)),
    templates:book.templates.filter(x=>matches(x.data)),
    repeats:book.repeats.filter(x=>matches(x.data)),
    budgets:direction==="expense" ? book.budgets.filter(x=>x.category===name) : [],
  };
}
const fDate = d => d.toISOString().slice(0,10);
const fDay = day => new Date(day + "T12:00:00Z");
const fShift = (date,n) => { const dt=fDay(date); dt.setUTCDate(dt.getUTCDate()+n); return fDate(dt); };
export function financeMonth(ym,n=0,day=1) {
  const d=fDay(ym+"-01");
  d.setUTCMonth(d.getUTCMonth()+n+1,0);
  d.setUTCDate(Math.min(day,d.getUTCDate()));
  return fDate(d);
}
export function periodFor(day, start=1) {
  const ym=day.slice(0,7);
  return financeMonth(ym, day<financeMonth(ym,0,start)?-1:0).slice(0,7);
}
export function reportRange(date, unit="month", start=1, monday=true) {
  if (unit==="week") {
    const first=fShift(date,-((fDay(date).getUTCDay()+(monday?6:0))%7));
    return [first,fShift(first,6)];
  }
  const month=periodFor(date,start);
  const key=unit==="year"?month.slice(0,4)+"-01":month;
  return [financeMonth(key,0,start), fShift(financeMonth(key,unit==="year"?12:1,start),-1)];
}
export function bookTotals(rows) {
  let income=0,expense=0;
  for (const r of rows) if(!r.voided && !r.excluded) {
    if (r.direction==="income") income+=r.cents;
    if (r.direction==="expense") expense+=r.cents;
  }
  return {income,expense,net:income-expense};
}
export function bookBalances(book, rows) {
  const sums = new Map(book.accounts.map(a=>[a.id,a.initial]));
  const add=(id,amount)=>sums.set(id,(sums.get(id)||0)+amount);
  for (const r of rows) if (!r.voided && inBook(r,book)) {
    add(r.accountId||"cash", r.direction==="income"?r.cents:-r.cents);
    if (r.direction==="transfer") add(r.toId,r.cents);
  }
  return book.accounts.map(a=>({...a,balance:sums.get(a.id)}));
}
export function advanceRule(rule) {
  const days={daily:1, weekly:7, biweekly:14}[rule.cycle];
  if (days) return fShift(rule.next,days);
  return financeMonth(rule.next.slice(0,7), rule.cycle==="yearly"?12:1,+rule.first.slice(-2));
}
export function financeService({ AppError, clean, find, toCents, dayKey, timeKey, whole, randomUUID }) {
  const must=(ok,message)=>{if(!ok) throw new AppError(message);};
  const directions=["income","expense"];
  const checkMonth = s => {must(typeof s==="string" && s.length===7,"请选择账期。"); dayKey(s+"-01"); return s;};
  function fields(input,book) {
    const direction=input.direction;
    must([...directions,"transfer"].includes(direction),"请确认收支方向。");
    const accountId=input.accountId||"cash";
    if (book) find(book.accounts,accountId,"账户");
    const toId = direction==="transfer"?input.toId:"";
    if (direction==="transfer") {
      must(book && toId && toId!==accountId,"请选择不同的转出和转入账户。");
      find(book.accounts,toId,"转入账户");
    }
    const category=direction==="transfer"?"转账":clean(input.category||"其他","分类",16);
    if (book && direction!=="transfer") {
      must(!book.categories.some(c=>c.direction===direction && c.name===category && c.deleted),"该分类已删除，请重新选择。");
      must(categoryList(book,direction).some(c=>c.name===category) || [...expenseKinds,...incomeKinds].includes(category),"请选择账本中的分类。");
    }
    const tags = Array.isArray(input.tags) ? input.tags : String(input.tags||"").split(/[\s,，、#]+/u);
    const list = [...new Set(tags.map(s=>clean(s,"标签",16,true)).filter(Boolean))];
    must(list.length<=8,"每笔最多添加 8 个标签。");
    return {
      bookId:book?.id || "main", title:clean(input.title||category,"名称",80), direction, category, accountId,toId,
      cents: input.cents==null ? toCents(input.amount) : whole(input.cents,1,999999999,"金额"),
      date:dayKey(input.date), time:timeKey(input.time||""), tags:list,
      note:clean(input.note,"备注",160,true), excluded:input.excluded===true || input.excluded==="on",
    };
  }
  function duplicate(state,data,exclude="") {
    return state.ledger.find(e=> !e.voided && e.id!==exclude && (e.bookId||"main")===data.bookId &&
      e.date===data.date && (!e.time || !data.time || e.time===data.time) && e.cents===data.cents && e.direction===data.direction && e.category===data.category &&
      (e.accountId||"cash")===data.accountId && (e.toId||"")===data.toId);
  }
  function save(state,data,allow,entry) {
    const match=duplicate(state,data,entry?.id);
    if (match && !allow) throw new AppError(`可能重复，已有「${match.title}」。请核对后再保存。`,409);
    if (entry) {Object.assign(entry,data);return entry;}
    const row={...data,id:randomUUID(),voided:false};
    state.ledger.unshift(row);
    return row;
  }
  // Rebuild the copy from validated fields and new identities before touching live data.
  function recover(state,input,day) {
    const name=clean(input.name,"账本名称",18);
    must(!state.finance.books.some(b=>b.name===name),"已有同名账本，请换个名称。");
    const {book:old,rows}=input.archive||{};
    const valid=x=>x && typeof x==="object" && !Array.isArray(x);
    const list=x=>Array.isArray(x) && x.every(valid);
    must(valid(old) && [rows,old.categories,old.budgets,old.accounts,old.repeats,old.templates].every(list),"账本内容不完整。");
    const book=makeBook(randomUUID(),name);
    book.start=whole(old.start,1,31,"账期起始日");
    const accountIds=new Map();
    book.accounts=old.accounts.map(a=>{
      must(typeof a.id==="string" && !accountIds.has(a.id) && ["debt","asset"].includes(a.kind),"账户信息有误。");
      const id=a.id==="cash"?"cash":randomUUID();
      accountIds.set(a.id,id);
      return {id,name:clean(a.name,"账户",18),initial:whole(a.initial,-999999999,999999999,"初始金额"),kind:a.kind};
    });
    must(accountIds.has("cash"),"缺少默认账户。");
    book.categories=old.categories.map(c=>{
      must(directions.includes(c.direction),"分类方向有误。");
      return {name:clean(c.name,"分类",16),direction:c.direction,symbol:clean(c.symbol,"图标",16,true),
        hidden:c.hidden===true,pinned:c.pinned===true,...(c.deleted===true?{deleted:true}:{})};
    });
    book.budgets=old.budgets.map(b=>({month:b.month==="*"?"*":checkMonth(b.month),
      category:clean(b.category,"分类",16,true),cents:whole(b.cents,1,999999999,"预算金额")}));
    function item(r){
      must(valid(r) && typeof r.date==="string" && typeof (r.time||"")==="string","流水信息有误。");
      const accountId=accountIds.get(r.accountId||"cash");
      must(accountId,"备份中的账户信息有误。");
      return fields({...r,accountId,toId:accountIds.get(r.toId)},book);
    }
    book.templates=old.templates.map(t=>({id:randomUUID(),data:item(t.data)}));
    book.repeats=old.repeats.map(t=>{
      must(["daily","weekly","biweekly","monthly","yearly"].includes(t.cycle),"重复周期有误。");
      const first=dayKey(clean(t.first,"首次日期",10));
      const next=t.next?dayKey(clean(t.next,"下次日期",10)):"";
      const end=t.end?dayKey(clean(t.end,"结束日期",10)):"";
      must(!next || (next>=first && (!end || end>=next)),"定时账目日期有误。");
      return {id:randomUUID(),data:item(t.data),cycle:t.cycle,first,next,end};
    });
    const copy=rows.map(r=>({...item(r),id:randomUUID(),voided:r.voided===true}));
    const restored={ledger:copy,finance:{books:[book]}};
    // Restoring historical data must never create additional transactions.
    for (const rule of book.repeats) rule.next="";
    state.finance.books.push(book);
    state.finance.selected=book.id;
    state.ledger=restored.ledger.concat(state.ledger);
    return {notice:"已恢复为新账本，原账本已保留。"};
  }
  function deleteCategory(state,book,direction,name,target) {
    const choices=categoryList(book,direction).filter(c=>c.name!==name && !c.hidden);
    must(choices.length,"至少保留一个可用分类，请先新增或显示其他分类。");
    const links=categoryLinks(state,book,direction,name);
    if (Object.values(links).some(list=>list.length)) {
      must(choices.some(c=>c.name===target),"请选择接收现有记录的分类。");
    }
    if (links.budgets.length) {
      // An explicit month's amount overrides the recurring budget on each side before merging.
      const limits = category => new Map(book.budgets.filter(x=>x.category===category).map(x=>[x.month,x.cents]));
      const from=limits(name), to=limits(target);
      const effective=(map,month)=>map.get(month) ?? map.get("*") ?? 0;
      const merged=[...new Set([...from.keys(),...to.keys()])].map(month=>({
        month, category:target, cents:effective(from,month)+effective(to,month)
      }));
      must(merged.every(x=>x.cents<=999999999),"合并后的预算超出上限，请调整预算或选择其他分类。");
      book.budgets=book.budgets.filter(b=>b.category!==name && b.category!==target).concat(merged);
    }
    for (const row of links.rows) row.category=target;
    for (const item of [...links.templates,...links.repeats]) item.data.category=target;
    book.categories=book.categories.filter(c=>c.name!==name || c.direction!==direction);
    // Built-ins are generated on read. Remember their removal in this book only.
    if ((direction==="income"?incomeKinds:expenseKinds).includes(name)) book.categories.push({name,direction,deleted:true});
    return {notice:"分类已删除。"};
  }
  function apply(state,input,day) {
    const book=activeBook(state);
    const text=clean;
    const success = notice=>({notice});
    if (input.bookId && input.bookId!==book.id) throw new AppError("账本已切换，请返回后再试。",409);
    switch(input.type) {
      case "ledger.save": {
        const entry=input.id ? find(state.ledger,input.id,"账目"):null;
        must(!entry || (!entry.voided && inBook(entry,book)),"这条流水已撤销或不在当前账本中。");
        const data=fields(input,book);
        const saved=save(state,data,input.acceptDuplicate===true,entry);
        return {notice:"已保存到账本。",id:saved.id};
      }
      case "ledger.void":
      case "ledger.restore": {
        const item=find(state.ledger,input.id,"账目");
        must(inBook(item,book),"流水不在当前账本。");
        item.voided=input.type==="ledger.void";
        return success(item.voided?"已撤销，账本汇总已更新。":"流水已恢复。");
      }
      case "ledger.book": {
        if (input.id) state.finance.selected=find(state.finance.books,input.id,"账本").id;
        else {
          const name=text(input.name,"账本名称",18);
          must(!state.finance.books.some(b=>b.name===name),"已经有同名账本。");
          const next=makeBook(randomUUID(),name);
          state.finance.books.push(next);state.finance.selected=next.id;
        }
        return success("当前账本 · "+activeBook(state).name);
      }
      case "ledger.account": {
        const name=text(input.name,"账户名称",18);
        must(!book.accounts.some(a=>a.name===name && a.id!==input.id),"账户名称已存在。");
        const kind=input.kind==="debt"?"debt":"asset";
        const initial=(Number(input.initial)===0?0:toCents(input.initial))*(kind==="debt"?-1:1);
        if (input.id) Object.assign(find(book.accounts,input.id,"账户"),{name,kind,initial});
        else book.accounts.push({id:randomUUID(),name,kind,initial});
        return success("账户已保存。");
      }
      case "ledger.category": {
        const direction=input.direction;
        must(directions.includes(direction),"请选择收入或支出。");
        const name=text(input.name,"分类名称",16);
        const existing=categoryList(book,direction).find(c=>c.name===name);
        if (input.mode==="delete") {
          must(!!existing,"该分类已删除，请刷新。");
          return deleteCategory(state,book,direction,name,input.target);
        }
        if (input.mode==="create") {
          must(!existing,"这个分类已经存在。");
          const symbol=text(input.symbol,"分类图标",16);
          must([...expenseKinds,...incomeKinds].includes(symbol),"请选择分类图标。");
          book.categories=book.categories.filter(c=>c.name!==name || c.direction!==direction);
          book.categories.push({name,direction,symbol});
        } else {
          must(!!existing && ["pinned","hidden"].includes(input.mode),"请选择要修改的分类。");
          const updated={...existing,[input.mode]:!existing[input.mode]};
          book.categories=book.categories.filter(c=>c.name!==name || c.direction!==direction);
          book.categories.unshift(updated);
          must(categoryList(book,direction).some(c=>!c.hidden),"至少保留一个分类。");
        }
        return success("分类已更新。");
      }
      case "ledger.budget": {
        const month=input.month==="*"?"*":checkMonth(input.month);
        const category=text(input.category,"分类",16,true);
        must(!book.categories.some(c=>c.direction==="expense" && c.name===category && c.deleted),"该分类已删除，请重新选择。");
        const cents=input.remove?0:toCents(input.amount);
        book.budgets=book.budgets.filter(b=>b.month!==month || b.category!==category);
        if (cents) book.budgets.push({month,category,cents});
        return success(cents?"预算已保存。":"预算已移除。");
      }
      case "ledger.preferences": {
        if (input.start != null) book.start=whole(input.start,1,31,"每月起始日");
        if (input.reminder!=null) state.finance.reminder=timeKey(input.reminder);
        return success("记账偏好已保存。");
      }
      case "ledger.template": {
        const data=fields(input,book);
        book.templates.unshift({id:randomUUID(),data});
        return success("已保存为常用账目。");
      }
      case "ledger.repeat":
      case "ledger.accrue": throw new AppError("自动入账已停用，请手动添加或导入。");
      case "ledger.remove": {
        const list=input.kind==="repeat"?book.repeats:book.templates;
        list.splice(list.indexOf(find(list,input.id,"记录")),1);
        return success(input.kind==="repeat"?"已停止定时记账，历史流水保留。":"已移除模板。");
      }
      case "ledger.recover": return recover(state,input,day);
      case "ledger.import": {
        must(Array.isArray(input.rows) && input.rows.length>0 && input.rows.length<=5000,"每次可导入 1 到 5000 条记录。");
        const pending=input.rows.map(x=>fields(x,book));
        let count=0;
        for (const row of pending) {
          if (!input.acceptDuplicate && duplicate(state,row)) continue;
          save(state,row,true); count++;
        }
        return success(`已导入 ${count} 笔，跳过 ${pending.length-count} 笔。`);
      }
    }
    throw new AppError("不支持的账本操作。");
  }
  return {apply,fields,duplicate,save};
}
