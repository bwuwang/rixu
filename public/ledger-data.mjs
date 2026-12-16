// All arithmetic until final rounding is rational. No script execution or floating-point amounts.
export function calculateAmount(input) {
  const s=String(input).replace(/\.$/,"");
  if (s.length>72 || !/^\d{1,7}(\.\d{1,2})?([+−×÷]\d{1,7}(\.\d{1,2})?)*$/.test(s)) throw Error("请补全金额，每项最多两位小数。");
  let term=0n, divisor=1n, sum=0n, common=1n;
  for (const [,op,n,f] of ("+"+s).matchAll(/([+−×÷])(\d+)(?:\.(\d+))?/gu)) {
    const cents=100n*BigInt(n)+BigInt((f||"").padEnd(2,"0"));
    if (op==="×") { term*=cents; divisor*=100n; }
    else if (op==="÷") { if (!cents) throw Error("除数不能为零。"); term*=100n; divisor*=cents; }
    else {
      sum=sum*divisor+term*common; common*=divisor;
      term=op==="+"?cents:-cents; divisor=1n;
    }
  }
  const result=((sum*divisor+term*common)*2n+common*divisor)/(common*divisor*2n);
  if (result<=0n || result>999999999n) throw Error("金额需在 0.01 到 9,999,999.99 元之间。");
  return Number(result);
}
export function keyInput(expression,key) {
  if (key==="erase") return expression.slice(0,-1);
  if (key==="C") return "";
  if (expression.length>=72) return expression;
  const last=expression.split(/[+−×÷]/).at(-1);
  if ("+−×÷".includes(key)) return expression ? expression.replace(/[+−×÷.]$/,"")+key : "";
  if (key===".") return last.includes(".")?expression:expression+(last?".":"0.");
  if (!/^\d$/.test(key) || /\.\d\d$/.test(last) || /^\d{7}$/.test(last)) return expression;
  return (last==="0"?expression.slice(0,-1):expression)+key;
}
const typeName={income:"收入",expense:"支出",transfer:"转账"};
export function tableData(rows,book) {
  const name = id => book.accounts.find(a=>a.id===id)?.name || "";
  return [["日期","时间","收支","分类","金额","账户","转入账户","名称","备注","标签","不计收支"],
    ...rows.map(e=>[e.date,e.time||"",typeName[e.direction],e.category,(e.cents/100).toFixed(2),name(e.accountId||"cash"),name(e.toId),e.title,e.note||"",(e.tags||[]).join(" "),e.excluded?"是":"否"])];
}
export function toCSV(table) {
  const cell = v => '"' + String(v).replace(/^(\s*[=+\-@\t\r])/,"'$1").replaceAll('"','""') + '"';
  return "\uFEFF"+table.map(row=>row.map(cell).join(",")).join("\r\n");
}
export function csvGrid(source) {
  if (!source || source.length>3000000) throw Error("请选择 3 MB 以内的 CSV 文件。");
  const grid=[];
  let q=false,cell="",row=[];
  const raw=source.replace(/^\uFEFF/,"").replace(/\r\n?/gu,"\n")+"\n";
  for (let i=0;i<raw.length;i++) {
    const c=raw[i];
    if (c==='"') {
      if (q && raw[i+1]==='"') {cell+='"'; i++;} else q=!q;
    } else if (!q && (c==="," || c==="\n")) {
      if(row.length>=64||grid.length>=5200||cell.length>4096) throw Error("表格行列或文本超出安全上限。");
      row.push(cell.trim().replace(/^'(?=\s*[=+\-@\t\r])/,""));cell="";
      if(c==="\n"){if(row.some(Boolean)) grid.push(row);row=[];}
    } else cell+=c;
  }
  if(q) throw Error("CSV 的引号没有闭合，请检查文件。");
  return grid;
}
export function fromCSV(source,book) {
  const grid=csvGrid(source);
  const start=grid.findIndex(r=>r.some(s=>/^(日期|交易时间|时间)$/.test(s)) && r.some(s=>s.includes("金额")));
  if(start===-1) throw Error("需要含有日期、收支、金额三列的 CSV。");
  const columns=grid[start];
  const result=[], invalid=[];
  for (const [i,r] of grid.slice(start+1).entries()) {
    const get=pattern=>r[columns.findIndex(k=>pattern.test(k))]?.trim() || "";
    const stamp=get(/^(日期|交易时间)$/)||get(/^时间$/);
    const dt=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(stamp);
    const date=dt?[dt[1],dt[2].padStart(2,"0"),dt[3].padStart(2,"0")].join("-"):"";
    const direction=({支出:"expense",收入:"income",转账:"transfer"})[get(/^(类型|收支|收\/支)$/)];
    const amount=get(/金额/).replace(/[¥￥,\s]/gu,"");
    const category=get(/^分类$/)||"其他";
    const acc = pattern => book.accounts.find(a=>a.name===get(pattern))?.id;
    const accountId=acc(/^账户$/),toId=acc(/^转入账户$/);
    const valid=direction && date && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date &&
      /^\d{1,7}(\.\d{1,2})?$/.test(amount) && +amount>0 && (!get(/^账户$/)||accountId) &&
      (direction!=="transfer" || (toId && toId!==accountId)) && !/关闭|失败|退款成功|已全额退款/.test(get(/状态/));
    if (!valid) {invalid.push(i+start+2);continue;}
    result.push({title:get(/^(名称|标题|商品|商品说明)$/)||get(/交易对方/)||category,date,
      time:(get(/^时间$/)||stamp).match(/\d{2}:\d{2}/)?.[0]||"",amount,category,direction,
      accountId:accountId||"cash",toId:toId||"",note:get(/^备注$/),tags:get(/^标签$/),excluded:get(/^不计收支$/)==="是"});
  }
  if(!result.length) throw Error("未找到可入账的记录，请核对收支方向、金额和账户。");
  return {rows:result,invalid};
}

// Minimal single-sheet XLSX, with inline strings so notes cannot run as spreadsheet formulas.
export function workbook(table) {
  const encoder=new TextEncoder();
  const safe=s=>String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const link=(type,path)=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${path}"/></Relationships>`;
  const files={
    "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":link("officeDocument","xl/workbook.xml"),
    "xl/workbook.xml":`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="收支明细" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels":link("worksheet","worksheets/sheet1.xml"),
    "xl/worksheets/sheet1.xml":`<worksheet xmlns="${ns}"><cols><col min="1" max="7" width="16" customWidth="1"/><col min="8" max="11" width="28" customWidth="1"/></cols><sheetData>${table.map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>i && j===4?`<c t="n"><v>${v}</v></c>`:`<c t="inlineStr"><is><t>${safe(v)}</t></is></c>`).join("")}</row>`).join("")}</sheetData><autoFilter ref="A1:K${table.length}"/></worksheet>`
  };
  const word=n=>[n&255,n>>>8&255],dword=n=>[...word(n),...word(n>>>16)];
  const payload=[], index=[];
  let offset=0;
  for(const [key,xml] of Object.entries(files)){
    const name=encoder.encode(key),body=encoder.encode(xml);
    let crc=-1;
    for(const byte of body) {
      crc^=byte;
      for(let b=0;b<8;b++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const header=[20,0,0,0,0,0,0,0,33,0,...dword(~crc),...dword(body.length),...dword(body.length),...word(name.length),0,0];
    const prefix=new Uint8Array([80,75,3,4,...header,...name]);
    payload.push(prefix,body);
    index.push(80,75,1,2,20,0,...header,...Array(10).fill(0),...dword(offset),...name);
    offset+=prefix.length+body.length;
  }
  const count=Object.keys(files).length;
  return new Blob([...payload,new Uint8Array([...index,80,75,5,6,0,0,0,0,...word(count),...word(count),...dword(index.length),...dword(offset),0,0])],
    {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}

// .rixu v1 contains only the selected book. Keep the passphrase out of the workspace and request history.
const magic=new TextEncoder().encode("RIXU-1\n");
async function deriveBackupKey(passphrase,salt) {
  const secret=await crypto.subtle.importKey("raw",new TextEncoder().encode(passphrase),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",iterations:600000,salt},secret,
    {name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function sealBook(book,rows,passphrase) {
  if (passphrase.trim().length<8) throw Error("备份密码至少需要 8 个字符。");
  const data=new TextEncoder().encode(JSON.stringify({book,rows}));
  if(data.byteLength+magic.length+44>3000000) throw Error("备份超过 3 MB，请导出 CSV 保存流水。");
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await deriveBackupKey(passphrase,salt);
  const content=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:magic},key,data);
  return new Blob([magic,salt,iv,content],{type:"application/octet-stream"});
}
export async function unsealBook(bytes,passphrase) {
  const n=magic.length;
  if(bytes.length<n+44 || bytes.length>3000000 || !magic.every((v,i)=>bytes[i]===v)) throw Error("请选择日序导出的 .rixu 备份。");
  const salt=bytes.slice(n,n+16),iv=bytes.slice(n+16,n+28);
  const key=await deriveBackupKey(passphrase,salt);
  try {
    const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:magic},key,bytes.slice(n+28));
    const value=JSON.parse(new TextDecoder().decode(raw));
    if(typeof value?.book?.name!=="string" || !Array.isArray(value.rows)) throw Error();
    return value;
  } catch {throw Error("无法打开备份，请核对密码与文件是否完整。");}
}
