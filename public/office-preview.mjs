// Value-only Office reader. Never follows external relationships or evaluates
// formulas. Only the XML parts required for the visible document are inflated.
import { unzipSync, zipSync, strToU8 } from "fflate";
import { SaxesParser } from "saxes";

export const previewLimit=8*1024*1024;
const decoder=new TextDecoder("utf-8",{fatal:true});
const bad=()=>{throw Error("文件损坏、受密码保护或包含不支持的内容。请使用未加密的 .docx 或 .xlsx。");};
const large=()=>{throw Error("文档内容过多，请拆分后再预览。");};
const esc=value=>String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,"").replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[s]));
const tagName=name=>name.split(":").at(-1);

function parts(bytes,kind) {
  if(!bytes.length||bytes.length>previewLimit)large();
  let total=0, count=0, oversized=false;
  const seen=new Set();
  let files;
  try {
    files=unzipSync(bytes,{filter:entry=>{
      const {name,originalSize}=entry;
      if(++count>1800 || /vbaProject|activeX\/|embeddings\//i.test(name))bad();
      if(kind==="docx"?name!=="word/document.xml":
        !/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/sheet\d+\.xml)$/.test(name))return false;
      if(!originalSize || seen.has(name))bad();
      seen.add(name);
      if((total+=originalSize)>20*1024*1024 || seen.size>40){oversized=true;large();}
      return true;
    }});
  } catch {if(oversized)large();bad();}
  return files;
}
function xml(bytes,open,chars=()=>{},close=()=>{}) {
  if(!bytes)bad();
  let depth=0,nodes=0;
  const parser=new SaxesParser();
  parser.on("doctype",bad);
  parser.on("error",bad);
  parser.on("opentag",tag=>{
    if(++depth>72||++nodes>600000)large();
    open(tagName(tag.name),tag.attributes);
  });
  parser.on("text",chars);
  parser.on("cdata",chars);
  parser.on("closetag",tag=>{close(tagName(tag.name));depth--;});
  let text;
  try { text=decoder.decode(bytes); } catch {bad();}
  parser.write(text).close();
}

function wordDocument(files) {
  let paragraphs=0,depth=0,inText=false,style="",run={},content="",html="",hidden=0;
  const ignore=new Set(["del","moveFrom","drawing","pict","object","txbxContent"]);
  xml(files["word/document.xml"],(tag,a)=>{
    if (ignore.has(tag))hidden++;
    if(hidden)return;
    const val=a["w:val"]??a.val;
    if(tag==="tbl"){if(++depth>4)large();html+="<table><tbody>";}
    if(tag==="tr")html+="<tr>";
    if(tag==="tc")html+="<td>";
    if(tag==="p"){if(++paragraphs>12000)large();style="p";content="";}
    if(tag==="pStyle") {
      const m=/^(?:heading|标题)\s*([1-6])/i.exec(val);
      if(m)style="h"+m[1];
      else if(/^(title|标题)$/i.test(val))style="h1";
    }
    if(tag==="r")run={};
    if(["b","i","strike","u","vanish"].includes(tag))run[tag]=!["0","none","false"].includes(val);
    if(tag==="t")inText=true;
    if(tag==="tab")content+="\t";
    if(tag==="br"||tag==="cr")content+="<br>";
  },text=>{
    if(!inText || run.vanish)return;
    let s=esc(text);
    for(const [k,t] of [["b","strong"],["i","em"],["strike","del"],["u","u"]])if(run[k])s="<"+t+">"+s+"</"+t+">";
    content+=s;
  },tag=>{
    if(ignore.has(tag)){hidden--;return;}
    if(hidden)return;
    if(tag==="t")inText=false;
    if(tag==="p")html+="<"+style+">"+(content||"<br>")+"</"+style+">";
    if(tag==="tc")html+="</td>";
    if(tag==="tr")html+="</tr>";
    if(tag==="tbl"){depth--;html+="</tbody></table>";}
  });
  if(!paragraphs)bad();
  return {kind:"docx",html};
}

export function columnName(index) {
  let name="";
  for(let n=index+1;n>0;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;
  return name;
}
function cellValue(value,style,date1904) {
  if(!value||!style||!Number.isFinite(Number(value)))return value;
  const n=Number(value);
  if(style.includes("%"))return String(Number((n*100).toFixed(5)))+"%";
  if(n<0||n>2957000)return value;
  const hasDate=/[yd]/i.test(style),hasTime=/[hs]/i.test(style);
  if(!hasTime&&!hasDate)return value;
  const base=(date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,n<60?31:30));
  const stamp=new Date(base+Math.round(n*86400)*1000).toISOString();
  return [hasDate?stamp.slice(0,10):"",hasTime?stamp.slice(11,19):""].filter(Boolean).join(" ");
}
function excelDocument(files) {
  const links=new Map(), sheets=[],strings=[],styles=[],formats=new Map();
  let date1904=false;
  if(files["xl/_rels/workbook.xml.rels"])xml(files["xl/_rels/workbook.xml.rels"],(tag,a)=>{
    if(tag!=="Relationship"||a.TargetMode==="External"||!/^\/?(?:xl\/)?worksheets\/sheet\d+\.xml$/.test(a.Target||""))return;
    links.set(a.Id,"xl/"+a.Target.replace(/^\/?(?:xl\/)?/,""));
  });
  xml(files["xl/workbook.xml"],(tag,a)=>{
    if(tag==="workbookPr")date1904=["1","true"].includes(a.date1904);
    if(tag!=="sheet"||a.state&&a.state!=="visible")return;
    const path=links.get(a["r:id"]);
    if(path && files[path])sheets.push({name:(a.name||"工作表").slice(0,80),path});
  });
  if(!sheets.length)bad();
  if(files["xl/sharedStrings.xml"]){
    let text="",capture=false,phonetic=false;
    xml(files["xl/sharedStrings.xml"],tag=>{
      if(tag==="si")text="";
      if(tag==="rPh")phonetic=true;
      if(tag==="t"&&!phonetic)capture=true;
    },s=>{if(capture){text+=s;if(text.length>65536)large();}},tag=>{
      if(tag==="rPh")phonetic=false;
      if(tag==="t")capture=false;
      if(tag==="si"){strings.push(text);if(strings.length>120000)large();}
    });
  }
  if(files["xl/styles.xml"]){
    let inStyles=false;
    xml(files["xl/styles.xml"],(tag,a)=>{
      if(tag==="numFmt")formats.set(Number(a.numFmtId),(a.formatCode||"").replace(/"[^"]*"|\\.|\[[^\]]*\]/g,""));
      if(tag==="cellXfs")inStyles=true;
      if(inStyles && tag==="xf"){
        const id=Number(a.numFmtId);
        styles.push(formats.get(id)||(id===9||id===10?"%":id>=14&&id<=17||id>=27&&id<=36?"ymd":
          id>=18&&id<=21||id>=45&&id<=47?"hs":id===22?"ymd hs":""));
      }
    },undefined,tag=>{if(tag==="cellXfs")inStyles=false;});
  }
  let cells=0,characters=0;
  const data=sheets.map(({name,path})=>{
    const rows=[],numbers=[],hidden=new Set();
    let row=null,col=0,number=0,value="",capture=false,type,style,formula=false,width=0;
    xml(files[path],(tag,a)=>{
      if(tag==="col"&&["1","true"].includes(a.hidden)){
        for(let i=+a.min-1;i>=0&&i<Math.min(+a.max,256);i++)hidden.add(i);
      }
      if(tag==="row"){
        number=a.r==null?number+1:Number(a.r);
        if(!Number.isSafeInteger(number)||number<1||number>1048576)bad();
        row=["1","true"].includes(a.hidden)?null:[];
        col=0;
      }
      if(tag==="c"&&row){
        const ref=/^([A-Z]{1,3})\d+$/.exec(a.r||"");
        if(a.r&&!ref)bad();
        if(ref)col=[...ref[1]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
        value="";type=a.t;style=styles[a.s];formula=false;
      }
      if(tag==="f")formula=true;
      capture=tag==="v"||tag==="t";
    },s=>{if(capture&&row){value+=s;if(value.length>65536)large();}},tag=>{
      if(tag==="t"||tag==="v")capture=false;
      if(tag==="c"&&row){
        if(++cells>150000)large();
        if(!hidden.has(col)&&(value||formula)) {
          if(col<0||col>=256)large();
          if(type==="s")value=/^\d+$/.test(value)?strings[Number(value)]??"":"";
          else if(type==="b")value=value==="1"?"TRUE":"FALSE";
          else if(!type||type==="n")value=cellValue(value,style,date1904);
          if((characters+=value.length)>4_000_000)large();
          row[col]=value||(formula?"（未缓存结果）":"");
          width=Math.max(width,col+1);
        }
        col++;
      }
      if(tag==="row"&&row?.length){
        if(rows.length>=20000)large();
        rows.push(row);
        numbers.push(number);
        row=null;
      }
    });
    return {name,rows,numbers,width};
  });
  return {kind:"xlsx",sheets:data};
}

export function readOffice(bytes,kind) {
  const files=parts(bytes,kind);
  return kind==="docx"?wordDocument(files):excelDocument(files);
}

const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const word="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const sheet="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const xmlHeader='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function officeZip(root,format,parts) {
  const types=['<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'];
  const links=(kind,target)=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+target+'"/></Relationships>';
  const zip={"_rels/.rels":strToU8(xmlHeader+links("officeDocument",root))};
  for(const [name,type,content] of parts) {
    types.push('<Override PartName="/'+name+'" ContentType="application/vnd.openxmlformats-officedocument.'+format+'.'+type+'+xml"/>');
    zip[name]=strToU8(xmlHeader+content);
  }
  zip["[Content_Types].xml"]=strToU8(xmlHeader+types.join("")+"</Types>");
  if(format==="spreadsheetml")zip["xl/_rels/workbook.xml.rels"]=strToU8(xmlHeader+
    links("worksheet","worksheets/sheet1.xml").replace("</Relationships>",
      `<Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`));
  return zipSync(zip,{level:4});
}

export function makeExcel(rows) {
  const widths=[];
  const body=rows.map((row,i)=>`<row r="${i+1}" ht="${i?21:27}" customHeight="1">${row.map((value,j)=>{
    const ref=columnName(j)+(i+1),s=String(value);
    const units=s.slice(0,48).replace(/[^\x00-\x7f]/g,"xx").length;
    widths[j]=Math.max(widths[j]||11,Math.min(46,units+(i?3:6)));
    // No expressions, hyperlinks or external data sources are serialized.
    const numeric=/^-?(?:0|[1-9]\d{0,12})(?:\.\d+)?$/.test(s)&&s.length<=15;
    const attrs=`r="${ref}" s="${!i?1:i%2?0:2}"`;
    return numeric?`<c ${attrs} t="n"><v>${s}</v></c>`:`<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${esc(s)}</t></is></c>`;
  }).join("")}</row>`).join("");
  const cols=widths.map((width,j)=>`<col min="${j+1}" max="${j+1}" width="${width}" customWidth="1"/>`).join("");
  const range="A1:"+columnName(widths.length-1)+rows.length;
  const styles=`<styleSheet xmlns="${sheet}">
    <fonts count="2"><font><sz val="11"/><color rgb="FF20334A"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
    <fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1D6456"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF0F7F4"/><bgColor indexed="64"/></patternFill></fill></fills>
    <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="3">${[0,2,3].map(fill=>`<xf numFmtId="0" fontId="${fill===2?1:0}" fillId="${fill}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>`).join("")}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>`;
  return officeZip("xl/workbook.xml","spreadsheetml",[
    ["xl/workbook.xml","sheet.main",`<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="数据" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/styles.xml","styles",styles],
    ["xl/worksheets/sheet1.xml","worksheet",`<worksheet xmlns="${sheet}"><dimension ref="${range}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData><autoFilter ref="${range}"/></worksheet>`]
  ]);
}

export function makeWord(blocks) {
  function paragraph(text,depth=0,bold=false){
    const size=depth?[0,38,32,28,26,24,23][depth]:22;
    const style=depth?`<w:pStyle w:val="Heading${depth}"/>`:"";
    return `<w:p><w:pPr>${style}<w:spacing w:after="140" w:line="340" w:lineRule="auto"/></w:pPr><w:r><w:rPr>${depth||bold?"<w:b/>":""}<w:sz w:val="${size}"/></w:rPr>${String(text).split("\n").map(s=>`<w:t xml:space="preserve">${esc(s)}</w:t>`).join("<w:br/>")}</w:r></w:p>`;
  }
  const body=blocks.map(block=>{
    if(!block.rows)return paragraph(block.text,block.depth);
    const borders=["top","left","bottom","right","insideH","insideV"].map(edge=>`<w:${edge} w:val="single" w:sz="5" w:color="B7C9CD"/>`).join("");
    const cols=block.rows[0].map(()=>`<w:gridCol w:w="${Math.floor(9000/block.rows[0].length)}"/>`).join("");
    const rows=block.rows.map((row,i)=>`<w:tr>${row.map(c=>`<w:tc><w:tcPr>${i?"":'<w:shd w:fill="E6F3F0"/>'}</w:tcPr>${paragraph(c,0,!i)}</w:tc>`).join("")}</w:tr>`).join("");
    return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr><w:tblGrid>${cols}</w:tblGrid>${rows}</w:tbl><w:p/>`;
  }).join("");
  return officeZip("word/document.xml","wordprocessingml",[
    ["word/document.xml","document.main",`<w:document xmlns:w="${word}"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1276" w:bottom="1134" w:left="1276"/></w:sectPr></w:body></w:document>`]
  ]);
}
