import {createPreviewApi} from "../src/preview.mjs";
import {createAndroidModelGateway} from "../src/android-models.mjs";
import {M,load,date,draw,home,go,front,post,toast} from "./ui.mjs";
import "./tasks.mjs";
import "./chat.mjs";
import "./life.mjs";
import "./settings.mjs";
import "./finance.mjs";
import {initFiles} from "./files.mjs";
import {chooseStartupQuote,refreshStartupQuote,openingSettings} from "./startup.mjs";

// All application calls are direct, in-process dispatch. Only the Android
// gateway can initiate a model request.
const gateway=createAndroidModelGateway(window.rixuNative);
window.rixuPreview=createPreviewApi({modelGateway:gateway});
let networkTimer;
window.rixuNetworkChanged=()=>{
  clearTimeout(networkTimer);
  networkTimer=setTimeout(async()=>{
    if(!ready||paused)return;
    const before=M.models;
    const status=await gateway.info(true).catch(()=>null);
    if(!status?.models||M.models!==before||paused)return;
    M.models=status.models;
    if((before.offline!==M.models.offline||before.connectionId!==M.models.connectionId)&&
        ["assistant","model","more","settings"].includes(front()))draw();
  },300);
};
let today=date(),ready=false,expired="",paused=false;
let refreshing=false,lastTry="",lastTryAt=0;
M.updateOpening=()=>{
  const prefs=openingSettings(M.s);
  M.startupQuote=chooseStartupQuote(localStorage,Math.random,prefs);
  const connection=M.models?.connectionId;
  if(!ready||paused||!prefs.agent||!connection||M.models.offline||refreshing)return;
  const ticket=prefs.day+"|"+connection;
  if(ticket===lastTry && Date.now()-lastTryAt<30*60*1000)return;
  lastTry=ticket;lastTryAt=Date.now();refreshing=true;
  void refreshStartupQuote(window.rixuPreview,localStorage,prefs.day,()=>{
    const current=openingSettings(M.s);
    return current.agent && current.day===prefs.day && M.models?.connectionId===connection;
  }).finally(()=>{refreshing=false;});
};
M.skipOpening=location.hash==="#ledger"||location.hash==="#due";
async function resume(){
  paused=false;
  if(!ready)return;
  try{
    await load();M.indexDocuments();M.syncReminders();M.updateOpening();draw();void M.recoverAgent?.();
  }catch(e){toast(e.message);}
}
window.nativeWake=()=>{if(!ready)return;M.syncReminders();if(M.due.length)go("due");else home("today");};
window.nativeNavigate=name=>{if(ready&&name==="ledger")M.enterBook();};
window.nativePause=()=>{paused=true;M.lockBook?.();};
window.addEventListener("rixu-resume",resume);
async function init(){
  try{
    await load();
    await initFiles().catch(()=>toast("本机资料暂时无法打开"));
    M.indexDocuments();M.syncReminders();ready=true;void M.recoverAgent?.();
    M.updateOpening();
    if(location.hash==="#ledger")M.enterBook();
    else if(location.hash==="#due")window.nativeWake();
    else draw();
  }catch(e){
    ready=false;
    toast(e.message||"本机数据暂时无法读取");
    setTimeout(init,4000);
  }
}
void init();
setInterval(()=>{if(ready&&!paused)M.updateOpening();},60000);
setInterval(()=>{
  if(paused||!ready)return;
  if(today!==date()){today=date();M.day=today;void resume();return;}
  const f=M.s.focus;
  const ended=f&&!f.paused&&f.endsAt<=Date.now()?String(f.endsAt):"";
  const key=()=>M.due.map(t=>t.id).join();
  const old=key();M.syncReminders();
  if(old!==key()||expired!==ended){
    expired=ended;
    if(["today","tasks","due"].includes(front()))draw();
    else if(M.due.length)toast("有待办已超时，回到今日可更改时间");
  }
},1000);
