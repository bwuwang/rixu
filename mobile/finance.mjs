import {choice} from "./ui.mjs";
import {M,uid,txt,btn,row,card,pair,field,page,register,go,replace,draw,back,act,request,date,clock,plus,idOf,confirm,pick,toast,head,front,post} from "./ui.mjs";
import {activeBook,inBook,categoryList,periodFor,reportRange,financeMonth,bookTotals,bookBalances} from "../src/finance.mjs";
import {tableData,toCSV,workbook,sealBook,unsealBook,calculateAmount} from "../public/ledger-data.mjs";
import {patternDigest} from "../public/ledger-lock.mjs";
import {readBill,prepareImport,receiptBatch,confirmedRows} from "../public/bill-import.mjs";
import {readReceipt} from "../public/bill-ocr.mjs";
import {toCents} from "../src/domain.mjs";
const book=()=>activeBook(M.s);
const rows=()=>M.s.ledger.filter(e=>inBook(e,book()));
const money=n=>M.s.settings.hideBalances?"••••":(n/100).toFixed(2);
const kind={income:"收入",expense:"支出",transfer:"转账"};
const key="rixu-book-gesture-workspace";
const credential=()=>JSON.parse(localStorage.getItem(key));
let failures=0,retryAt=0;
const save=async(type,v)=>{await act("ledger."+type,{...v,bookId:book().id});back();};
const menu=(title,options,callback,current)=>pick(title,options.map(x=>[x.id,x.name]),callback,current);
M.lockBook=()=>{
  if(!M.bookOpen||!credential())return;
  while(M.bookOpen&&M.screen)back();
};
M.enterBook=(next,cancel)=>{
  const enter=()=>{
    if(!M.bookOpen){
      M.bookOpen=true;go("ledger",{dispose:()=>M.bookOpen=false});
    }
    next?.();
  };
  if(credential()&&!M.bookOpen)go("ledgerLock",{enter,dispose:cancel});
  else enter();
};
function guard(d){
  const saved=credential();
  d.digits??="";
  const proceed=async()=>{
    const digits=d.digits;d.digits="";
    if(Date.now()<retryAt){toast("请稍后再试");return;}
    if(digits.length<4){toast("请依次选择至少四个点");return;}
    if(saved){
      if(await patternDigest(digits,saved.salt)!==saved.digest){
        if(++failures>=5){failures=0;retryAt=Date.now()+30000;}
        return toast("手势不匹配");
      }
      failures=0;
      if(d.setup)localStorage.removeItem(key);
    }else{
      if(!d.first){d.first=digits;return;}
      if(digits!==d.first){d.first="";return toast("两次输入不一致，请重设");}
      const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)));
      localStorage.setItem(key,JSON.stringify({salt,digest:await patternDigest(digits,salt)}));
    }
    d.dispose=null;back();d.enter?.();
  };
  return page("账本手势",[txt(d.first?"再次确认手势":saved?"按顺序点击解锁":"依次选择至少四个点","heading"),
    ...[0,3,6].map(i=>row(...[0,1,2].map(j=>{
      const n=String(i+j);
      return btn(d.digits.includes(n)?"●":"○",()=>{if(!d.digits.includes(n))d.digits+=n;},d.digits.includes(n)?"selected":"surface",{height:74,label:"第 "+(i+j+1)+" 个点",size:23});
    }))),txt("手势保护账本入口。导出文件和会话历史单独管理。","quiet")],
    [row(btn("重填",()=>d.digits="","soft"),btn(saved&&d.setup?"验证并停用":"确认",proceed,"primary"))],{secure:true});
}
M.importBill=(name,bytes)=>{
  const discard=()=>bytes.fill(0);
  const start=()=>{
    const requestId=uid(),controller=new AbortController(),account=book();
    const state={dispose:()=>{controller.abort();discard();void request("assistant/turn",{requestId,stop:true}).catch(()=>{});}};
    go("ledgerImport",state);
    const {signal}=controller;
    void (async()=>{
      try{
        const {id,model,base}=M.models.selected;
        const r=await request("assistant",{text:"导入账单",temporary:true,requestId,tool:"bills.prepare",
          chatModel:{id,model,base,connectionId:M.models.connectionId}});
        if(signal.aborted)return;
        if(!r.result.trace?.some(t=>t.id==="bills.prepare"&&t.status==="clarify"))throw Error(r.result.reply||"请先调用账单工具");
        const image=/\.(png|jpe?g|webp)$/i.test(name);
        const batch=image?receiptBatch(await readReceipt(new Blob([bytes]),signal),account):readBill(bytes,account);
        if(signal.aborted)return;
        state.batch=prepareImport(batch,account,M.s.ledger);
      }catch(e){state.error=e.message;}
      finally{discard();if(!signal.aborted&&M.screen?.data===state)draw();}
    })();
  };
  M.enterBook(start,discard);
};
function importPage(d){
  const b=d.batch;
  if(!b)return page("导入账单",[{k:"libraryEmpty",t:d.error?"暂时无法导入":"正在本机识别账单",hint:d.error||"原件不会发送给模型",loading:!d.error}],[btn("返回",back,"soft")],{secure:true});
  const chunk=b.rows.slice(b.page*16,b.page*16+16),count=b.rows.filter(r=>r.selected).length;
  return page("核对账单",[
    card(txt(book().name+"  ·  "+b.rows.length+" 条候选  ·  已选 "+count,"brand"),
    txt("疑似重复 "+b.rows.filter(r=>r.duplicate).length+" 条，跳过 "+(b.invalidRows+b.neutral)+" 条。"+(b.image?"请逐笔核对截图识别结果。":""),"quiet")),
    ...chunk.map(r=>({...card(row(btn(r.selected?"✓":"",()=>{r.selected=!r.selected;},r.selected?"checkDone":"checkOpen",{w:40,icon:r.selected?"check":"circle",label:r.selected?"取消选择":"选择流水"}),pair((r.duplicate?"疑似重复   ":"")+(r.category||"待分类")+"  "+(kind[r.direction]||"待核对")+" "+money(r.cents||0),[r.date,r.time].join(" "),()=>go("ledgerEntry",{entry:r,batch:b}),"编辑"))),pad:6})),
    row(b.page>0&&btn("上一页",()=>b.page--),b.page*16+16<b.rows.length&&btn("下一页",()=>b.page++))
  ],[btn("核对并导入 "+count+" 笔",()=>{
    const items=confirmedRows(b,book()),duplicates=b.rows.filter(r=>r.selected&&r.duplicate).length;
    confirm("确认入账","向「"+book().name+"」写入 "+items.length+" 笔。"+(duplicates?"包含 "+duplicates+" 笔疑似重复，请再次确认。":""),()=>save("import",{rows:items,acceptDuplicate:duplicates>0}));
  },"primary")],{key:"import"+b.page,secure:true});
}
function ledger(d){
  const b=book(),all=rows(),unit=d.unit||"month",when=d.when||date();
  const [from,to]=reportRange(when,unit,b.start,M.s.settings.mondayFirst!==false);
  const view=all.filter(e=>e.date>=from&&e.date<=to&&!!e.voided===!!d.voided).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
  const sum=bookTotals(view);
  const month=periodFor(when,b.start);
  const budget=b.budgets.find(x=>!x.category&&x.month===month)||b.budgets.find(x=>!x.category&&x.month==="*");
  const change=n=>{d.when=n<0?plus(from,-1):plus(to,1);d.limit=70;};
  const chart={};
  for(const e of view)if(!e.excluded&&e.direction==="expense")chart[e.category]=(chart[e.category]||0)+e.cents;
  const report=Object.entries(chart).sort((a,b)=>b[1]-a[1]);
  return page(b.name,[
    row(...[["week","周"],["month","月"],["year","年"]].map(([id,t])=>btn(t,()=>d.unit=id,unit===id?"selected":"surface"))),
    row(btn("‹",()=>change(-1),"link",{w:35}),txt(from+"   —   "+to,"quiet",{center:true}),btn("›",()=>change(1),"link",{w:35})),
    card(txt("结余","quiet"),txt(money(sum.net),"title"),row(txt("收入  "+money(sum.income)),txt("支出  "+money(sum.expense))),
      unit==="month"&&budget&&txt("剩余预算  "+money(budget.cents-sum.expense),"brand"),
      row(btn("资产",()=>go("ledgerAccounts")),btn("预算",()=>go("ledgerBudget",{month})),btn("统计",()=>{d.chart=!d.chart;}))),
    d.chart&&card(txt("支出分类","heading"),...report.map(([k,n])=>row(txt(k),txt(money(n)),txt(Math.round(n/sum.expense*100)+"%","quiet")))),
    row(btn("流水",()=>d.voided=false,!d.voided?"selected":"quiet"),btn("已撤销",()=>d.voided=true,d.voided?"selected":"quiet"),btn("模板",()=>go("ledgerTemplates"))),
    field("q","搜索本期名称、标签、金额",d.fields?.q,"",{search:true}),
    ...view.slice(0,d.limit||70).map(e=>({...card(pair(e.title,e.date+"  "+(e.time||"")+"   "+e.category,()=>e.voided?confirm("恢复流水",e.title,async()=>{await act("ledger.restore",{id:e.id});draw();}):go("ledgerEntry",{entry:e}),(e.direction==="expense"?"−":e.direction==="income"?"+":"⇄")+money(e.cents))),match:[e.title,e.category,e.note,e.tags,money(e.cents)].join(" ")})),
    !view.length&&txt("这段时间没有流水","quiet"),view.length>(d.limit||70)&&btn("加载更多",()=>d.limit=(d.limit||70)+70)
  ],[row(btn("导入",()=>M.chooseFile(true),"soft",{webIcon:"layers"}),btn("＋ 记一笔",()=>go("ledgerEntry"),"primary",{grow:2}))],
  {secure:true,filter:"q",top:head(b.name,btn("切换",()=>go("ledgerBooks"),"link",{w:52}),btn("管理",()=>go("ledgerOptions"),"link",{w:52}))});
}

function entry(d){
  const e=d.entry||{},b=book(),v=d.fields||{};
  d.direction??=e.direction||"expense";d.category??=e.category||"";
  d.accountId??=e.accountId||"cash";d.toId??=e.toId||"wx";d.excluded??=!!e.excluded;
  const transfer=d.direction==="transfer";
  const account=(k,label)=>choice(label,idOf(b.accounts,d[k])?.name,()=>menu(label,b.accounts,id=>d[k]=id,d[k]),"ledger");
  const categories=categoryList(b,d.direction).filter(c=>!c.hidden);
  const fields=x=>({title:x.title,date:x.date,time:x.time,cents:calculateAmount(x.amount.replace(/-/g,"−").replace(/\*/g,"×").replace(/\//g,"÷")),
    tags:x.tags,note:x.note,direction:d.direction,accountId:d.accountId,toId:transfer?d.toId:"",excluded:d.excluded,category:transfer?"转账":d.category||"其他"});
  return page(d.batch?"核对流水":e.id?"编辑流水":"记一笔",[
    row(...Object.entries(kind).map(([k,t])=>btn(t,()=>{d.direction=k;d.category="";},k===d.direction?"selected":"surface"))),
    field("amount","金额，可用 + − × ÷",v.amount??(e.cents?(e.cents/100).toFixed(2):"")),
    !transfer&&choice("分类",d.category||"其他",()=>pick("选择分类",categories.map(c=>[c.name,c.name]),v=>d.category=v,d.category||"其他","category")),
    account("accountId",transfer?"转出账户":"账户"),transfer&&account("toId","转入账户"),
    row(field("date","YYYY-MM-DD",v.date??e.date??date()),field("time","HH:mm",v.time??e.time??clock(new Date()))),
    !d.batch&&field("title","名称",v.title??e.title),!d.batch&&field("note","备注",v.note??e.note),
    !d.batch&&field("tags","标签",v.tags??e.tags?.join(" ")),
    !d.batch&&pair("不计入收支",null,()=>{d.excluded=!d.excluded;},d.excluded?"✓":"○"),
    !d.batch&&btn("保存为模板",x=>act("ledger.template",fields(x)),"soft"),
    e.id&&btn("撤销流水",()=>confirm("撤销流水",e.title,()=>save("void",{id:e.id})),"danger")
  ],[btn(d.batch?"核对并选中":"保存",async x=>{
    const data=fields(x);
    if(d.batch){
      Object.assign(e,data,{selected:true});
      prepareImport(d.batch,b,M.s.ledger);back();return;
    }
    try{await save("save",{...data,id:e.id});}
    catch(err){if(!/可能重复/.test(err.message))throw err;
      confirm("确认重复记账",err.message,()=>save("save",{...data,id:e.id,acceptDuplicate:true}));}
  },"primary")]);
}
async function exportData(format,password){
  const b=book(),entries=rows(),table=tableData(entries.filter(r=>!r.voided),b);
  const blob=format==="csv"?new Blob([toCSV(table)]):format==="xlsx"?workbook(table):await sealBook(b,entries,password);
  const bytes=new Uint8Array(await blob.arrayBuffer());
  post({type:"ledgerExport",format});
  for(let p=0;p<bytes.length;p+=9000)post({type:"ledgerChunk",data:btoa(String.fromCharCode(...bytes.subarray(p,p+9000)))});
  post({type:"ledgerWrite"});
}
window.rixuReceiveLedgerFile=encoded=>{
  const bytes=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0));
  M.enterBook(()=>go("ledgerRecover",{bytes,dispose:()=>bytes.fill(0)}),()=>bytes.fill(0));
};
register({
  ledger,ledgerLock:guard,ledgerEntry:entry,ledgerImport:importPage,
  ledgerRecover:d=>page("恢复为新账本",[field("name","新账本名称"),field("password","备份密码","","password")],
    [btn("解密并恢复",async v=>save("recover",{name:v.name,archive:await unsealBook(d.bytes,v.password)}),"primary")]),
  ledgerBooks:()=>page("切换账本",[...M.s.finance.books.map(b=>btn(b.name,()=>save("book",{id:b.id}),book().id===b.id?"selected":"surface")),field("name","新账本名称")],
    [btn("新建账本",v=>save("book",v),"primary")]),
  ledgerAccounts:()=>{
    const balances=bookBalances(book(),rows());
    return page("资产",[txt("净资产","quiet"),txt(money(balances.reduce((a,r)=>a+r.balance,0)),"title"),
      ...balances.map(a=>pair(a.name,(a.kind==="debt"?"负债":"资产")+"    "+money(a.balance),()=>go("ledgerAccount",{a})))],[btn("添加账户",()=>go("ledgerAccount"),"primary")]);
  },
  ledgerAccount:d=>{
    d.kind??=d.a?.kind||"asset";
    return page("账户",[field("name","账户名称",d.a?.name),txt("期初金额","quiet"),field("initial","初始余额",Math.abs(d.a?.initial||0)/100,"number"),
      row(...["asset","debt"].map(k=>btn(k==="asset"?"资产":"负债",()=>d.kind=k,d.kind===k?"selected":"surface")))],
      [btn("保存账户",v=>save("account",{...v,id:d.a?.id,kind:d.kind}),"primary")]);
  },
  ledgerBudget:d=>page("预算",[
    ...book().budgets.map(b=>pair((b.category||"总预算")+"    "+money(b.cents),b.month==="*"?"每月":b.month,()=>confirm("删除预算",b.category||"总预算",async()=>{await act("ledger.budget",{...b,remove:true});draw();}),"删除")),
    pair("分类",d.category||"总预算",()=>pick("预算分类",[["","总预算"],...categoryList(book(),"expense").map(c=>[c.name,c.name])],v=>d.category=v,d.category,"category")),
    field("amount","金额","","number"),pair("每月重复",null,()=>{d.all=!d.all;},d.all?"每月":d.month)
  ],[btn("保存预算",v=>save("budget",{...v,month:d.all?"*":d.month,category:d.category||""}),"primary")]),
  ledgerTemplates:()=>page("模板",book().templates.map(t=>row(btn(t.data.title+"  "+money(t.data.cents),()=>go("ledgerEntry",{entry:{...t.data,date:date(),time:clock(new Date())}}),"surface"),
    btn("移除",()=>act("ledger.remove",{id:t.id,kind:"template"}),"danger",{w:58})))),
  ledgerOptions:()=>page("账本管理",[
    pair("分类管理","新增、置顶或隐藏分类",()=>go("ledgerCategories")),
    pair("手势锁",credential()?"验证并停用":"设置手势",()=>go("ledgerLock",{setup:true})),
    txt("每月起始日与每日提醒","brand"),row(field("start","1 到 31",book().start,"number"),field("reminder","HH:mm 留空关闭",M.s.finance.reminder)),
    btn("保存偏好",async v=>{await act("ledger.preferences",{start:Number(v.start),reminder:v.reminder});post({type:"ledgerReminder",time:v.reminder});},"soft"),
    txt("导出当前账本的全部有效流水","quiet"),
    row(btn("CSV",()=>exportData("csv"),"surface"),btn("Excel",()=>exportData("xlsx"),"surface")),
    field("password","备份密码，至少八个字符","","password"),
    btn("创建加密备份",v=>exportData("rixu",v.password),"soft"),
    btn("从 .rixu 恢复",()=>post({type:"ledgerRead"}))
  ]),
  ledgerCategories:d=>{
    const direction=d.direction||"expense";
    return page("分类管理",[row(...["expense","income"].map(k=>btn(kind[k],()=>d.direction=k,k===direction?"selected":"surface"))),
      row(field("name","新分类"),btn("添加",v=>act("ledger.category",{direction,mode:"create",name:v.name,symbol:v.name.slice(0,1)}),"link",{w:54})),
      ...categoryList(book(),direction).map(c=>row(txt(c.name),...["pinned","hidden"].map((mode,i)=>btn(i?(c.hidden?"显示":"隐藏"):(c.pinned?"取消置顶":"置顶"),()=>act("ledger.category",{direction,name:c.name,mode}),"quiet",{w:73}))))
    ]);
  }
});
