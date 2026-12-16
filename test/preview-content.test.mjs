import {test} from "node:test";
import assert from "node:assert/strict";
import {strToU8, strFromU8, unzipSync, zipSync} from "fflate";
import {documentFromFile,documentFromReply,fileReferences,fileSummary,replyDocuments,safeAddress,tableText} from "../public/preview-content.mjs";
import {makeExcel,makeWord,previewLimit} from "../public/office-preview.mjs";
import {excerptText} from "../src/context.mjs";
import {formatReply} from "../public/chat.mjs";

const escape=text=>text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const fence=(file,content)=>"```"+file+"\n"+content+"\n```";

test("同一条回复可产生多份命名文件，保留说明和普通示例代码",()=>{
  const text=["下面是计划。",fence('html filename="晚上.html"','<title>晚间</title><h1>关灯</h1>'),
    fence("markdown 清单.md","# 清单\n\n- 洗漱"),fence("word 早睡.docx","## 晚安\n按时休息"),
    fence("excel 记录.xlsx","时间,任务\n22:45,看书"),fence("js","alert(1)"),"明天继续。"].join("\n\n");
  const docs=replyDocuments(text);
  assert.deepEqual(docs.map(d=>[d.kind,d.title]),[["html","晚上"],["md","清单"],["docx","早睡"],["xlsx","记录"]]);
  assert.deepEqual(fileSummary(docs[3]).rows,[["时间","任务"],["22:45","看书"]]);
  const rendered=formatReply(text,escape,docs);
  assert.equal(rendered.match(/class="doc-block"/g).length,4);
  assert.ok(rendered.includes("<p>下面是计划。</p>")&&rendered.endsWith("<p>明天继续。</p>"));
  assert.ok(rendered.includes("<pre><code>alert(1)</code></pre>"));
  assert.doesNotMatch(rendered,/<h1>/);
  assert.equal(rendered.replaceAll(' class="doc-block"',''),formatReply(text,escape));
});

test("引用文件按原文精确定位，同名内容、换行和粗体不会导致引用到别的产物",()=>{
  const item={who:"assistant",id:"message-1",text:["先做 **今天** 的任务。",fence("md 今晚.md","**早睡**"),
    "再来看明天。",fence("docx 明晚.docx","**早睡**"),"参见 [链接](https://example.com)"].join("\n\n").replaceAll("\n","\r\n")};
  const files=replyDocuments(item.text),refs=fileReferences(item,files),src=excerptText(item);
  assert.equal(refs.length,3);
  assert.ok(refs[1].start>refs[0].end);
  for(const ref of refs.slice(0,2))assert.equal(src.slice(ref.start,ref.end),"**早睡**");
  assert.equal(refs[2],undefined);
  const big={...item,text:fence("md 周报.md","甲".repeat(6001))};
  assert.equal(fileReferences(big,replyDocuments(big.text))[0],undefined);
});

test("回复里的表格可读可保存，标题行与说明保持可见",()=>{
  const input="## 计划\n\n| 事项 | 分钟 |\n| --- | ---: |\n| 读书 | 15 |\n| 散步 | 30 |\n\n可以调整。";
  const [doc]=replyDocuments(input);
  assert.equal(doc.title,"计划");
  assert.equal(doc.format,"table");
  const result=documentFromReply(doc);
  assert.deepEqual(result.sheets[0].rows,[["事项","分钟"],["读书","15"],["散步","30"]]);
  const ui=formatReply(input,escape,[doc]);
  assert.match(ui,/<h3>计划<\/h3>/);
  assert.match(ui,/<p>可以调整。<\/p>/);
  assert.equal(ui.match(/doc-block/g).length,4);
  assert.equal(replyDocuments("# 每周回顾\n\n今天完成了。")[0].format,"message");
  assert.equal(replyDocuments("今天可以早点休息。").length,0);
});

test("网页地址显式打开，去除中文标点，拒绝凭证、外部协议及工作区地址",()=>{
  for (const address of ["file:///x","javascript:alert(1)","data:text/html,1","http://example.org","https://name:pwd@example.org","https://appassets.androidplatform.net/assets/index.html","https://a\\b"])assert.equal(safeAddress(address),"");
  const text="[文档](https://example.org/guide) 和 https://example.org/guide，稍后阅读。";
  const docs=replyDocuments(text);
  assert.equal(docs.length,1);
  assert.equal(docs[0].source,"https://example.org/guide");
  assert.match(formatReply(text,escape,[{...docs[0],index:1}]),/data-doc="result" data-index="1">文档/);
  assert.equal(replyDocuments("https://example.org。")[0].source,"https://example.org/");
  assert.equal(replyDocuments("<!doctype html><title>晚间</title>")[0].title,"晚间");
  assert.equal(replyDocuments(fence("browser","<main>计划</main>"))[0].kind,"html");
});

test("Word 生成后可作为本机文件再次打开，包含标题、表格和转义正文",()=>{
  const source="# 两周练习\n\n晚上阅读。\n\n| 日期 | 时间 |\n| --- | --- |\n| 今天 | 20:00 |";
  const result=documentFromReply({kind:"docx",source,title:"练习"});
  const local=documentFromFile("练习.DOCX",result.bytes);
  assert.ok(local.local);
  assert.match(local.html,/<h1>.*两周练习/);
  assert.match(local.html,/<table>.*今天.*20:00/);
  assert.doesNotMatch(documentFromFile("a.docx",makeWord([{text:'<img src="a">'}])).html,/<img/);
});

test("Excel 保留文本编号和公式字面量，导出包含筛选范围与冻结首行",()=>{
  for(const source of ['编号,数值\n001,22','编号\t数值\n001\t22','[["编号","数值"],["001",22]]'])
    assert.deepEqual(tableText(source),[["编号","数值"],["001","22"]]);
  const rows=[["编号","表达式","数值"],["001","=1+1","0.23"]];
  const bytes=makeExcel(rows),xml=unzipSync(bytes);
  assert.ok(xml["xl/styles.xml"]);
  const page=strFromU8(xml["xl/worksheets/sheet1.xml"]);
  assert.match(page,/<autoFilter ref="A1:C2"/);
  assert.match(page,/state="frozen"/);
  assert.doesNotMatch(page,/<f>/);
  assert.deepEqual(documentFromFile("记录.xlsx",bytes).sheets[0].rows,rows);
  xml["xl/worksheets/sheet1.xml"]=strToU8(page.replace('<row r="2"','<row r="2" hidden="1"'));
  assert.deepEqual(documentFromFile("记录.xlsx",zipSync(xml)).sheets[0].rows,rows.slice(0,1));
});

test("分离本地账单、损坏的文件、带宏的包与过大输入",()=>{
  const bill=[["交易时间","交易对方","金额"],["12:00","测试","1"]];
  assert.throws(()=>tableText(JSON.stringify(bill)),/账单/);
  assert.throws(()=>documentFromFile("流水.xlsx",makeExcel(bill)),/账单/);
  assert.throws(()=>documentFromFile("bad.xlsx",strToU8("no")),/损坏/);
  const files=unzipSync(makeWord([{text:"test"}]));
  files["word/vbaProject.bin"]=strToU8("unsupported");
  assert.throws(()=>documentFromFile("macro.docx",zipSync(files)),/损坏/);
  assert.throws(()=>documentFromFile("a.doc",strToU8("old")),/旧版/);
  assert.throws(()=>documentFromFile("a.md",new Uint8Array(previewLimit+1)),/8 MB/);
});
