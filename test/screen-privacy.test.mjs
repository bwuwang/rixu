import test from "node:test";
import assert from "node:assert/strict";
import { blockScreenshots,createScreenPrivacy } from "../public/screen-privacy.mjs";
import { applyAction,createInitialState,upgradeWorkspace } from "../src/domain.mjs";

const regular=["today","tasks","goals","habits","assistant","notes","settings","admin"];
test("标准模式允许普通页面截图，所有模式保护账本、流水、导入及明文凭据",()=>{
  for (const page of regular) assert.equal(blockScreenshots({page}),false);
  for (const captureMode of ["standard","custom","strict"]) {
    const settings={captureMode,protectedPages:[],hideBalances:true};
    for (const screen of [{page:"ledger"},{page:"today",sheet:"cash"},{page:"assistant",sheet:"ledgerAi"},
        {page:"assistant",ledgerContent:true},{page:"today",proposalType:"ledger"},
        {page:"settings",credential:true}]) {
      assert.equal(blockScreenshots({settings,...screen}),true);
    }
  }
  assert.equal(blockScreenshots({page:"settings",sheet:"model",credential:false}),false);
  assert.equal(blockScreenshots({}),true);
});

test("升级默认标准，严格全关，自定义保留选择且不能取消账本保护",()=>{
  const s=createInitialState("2026-12-13");
  delete s.settings.captureMode;
  delete s.settings.protectedPages;
  upgradeWorkspace(s);
  assert.equal(s.settings.captureMode,"standard");
  const write=values=>applyAction(s,{type:"settings.update",...values});
  write({captureMode:"custom"});
  write({capturePage:"assistant",blockCapture:true});
  write({capturePage:"notes",blockCapture:true});
  assert.throws(()=>write({capturePage:"ledger",blockCapture:false}));
  assert.throws(()=>write({captureMode:"off"}));
  write({captureMode:"strict"});
  for(const page of regular)assert.ok(blockScreenshots({settings:s.settings,page}));
  write({captureMode:"custom"});
  const settings=upgradeWorkspace(JSON.parse(JSON.stringify(s))).settings;
  assert.equal(blockScreenshots({settings,page:"today"}),false);
  assert.ok(blockScreenshots({settings,page:"today",sheet:"noteDetail"}));
  assert.ok(blockScreenshots({settings,page:"assistant"}));
  assert.equal(blockScreenshots({settings,page:"goals"}),false);
  write({capturePage:"assistant",blockCapture:false});
  assert.equal(blockScreenshots({settings:s.settings,page:"assistant"}),false);
});

test("快速切换页面时旧回执不会提前解除遮罩，桥接只传策略和序号",()=>{
  let mask=false,credential=false,ledgerCard=false;
  const messages=[];
  const host={rixuNative:{postMessage:text=>messages.push(JSON.parse(text))}};
  const ui={state:{settings:{},messages:[]},dialog:"",dialogData:null};
  const app={dataset:{page:"today"},querySelector:()=>ledgerCard};
  const dialog={open:false,querySelector:()=>credential};
  const root={setAttribute:()=>{mask=true;},removeAttribute:()=>{mask=false;}};
  const {sync}=createScreenPrivacy({host,root,dialog,app,ui});
  const page=name=>{app.dataset.page=name;sync();};
  sync();sync();
  assert.deepEqual(messages,[{type:"screenPrivacy",blocked:false,token:1}]);
  page("ledger");
  assert.equal(mask,true);
  page("tasks");page("ledger");
  host.rixuPrivacyReady(2);
  assert.equal(mask,true);
  host.rixuPrivacyReady(4);
  assert.equal(mask,false);
  assert.equal(messages.at(-1).blocked,true);
  page("settings");ui.dialog="model";dialog.open=true;
  credential=true;sync();
  assert.equal(messages.at(-1).blocked,true);
  credential=false;sync();
  assert.equal(messages.at(-1).blocked,false);
  dialog.open=false;page("assistant");
  ledgerCard=true;sync();
  assert.equal(messages.at(-1).blocked,true);
  ledgerCard=false;sync();
  assert.equal(messages.at(-1).blocked,false);
  ui.toolId="ledger.capture";sync();
  assert.equal(messages.at(-1).blocked,true);
  assert.ok(messages.every(m=>Object.keys(m).sort().join()==="blocked,token,type"));
});
