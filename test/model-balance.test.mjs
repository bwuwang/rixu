import test from "node:test";
import assert from "node:assert/strict";
import { createGateway } from "../src/providers.mjs";
import { balancePlan, balanceResult, parseBalanceConfig, projectBalance, readServiceImport, servicePresets } from "../src/model-services.mjs";
import { createAndroidModelGateway } from "../src/android-models.mjs";
import { createPreviewApi } from "../src/preview.mjs";
import { customBase } from "../src/model-endpoint.mjs";

const base="https://gateway.example.org/v1";
const key="synthetic-key";
const model="deepseek-chat";
const mapping={path:"/wallet",field:"data.0.credit",currency:"USD",kind:"field"};
const connection={provider:"custom",base,key,model};
const ok=()=>Response.json({choices:[{message:{content:"OK"}}]});

test("预设域名可连接，JSON 导入规范化聊天端点和同源余额地址",()=>{
  assert.ok(servicePresets.length>=20);
  assert.equal(new Set(servicePresets.map(x=>x.base)).size,servicePresets.length);
  for(const preset of servicePresets) assert.equal(customBase(preset.base),preset.base);
  const config=readServiceImport(JSON.stringify({
    base_url:base+"/chat/completions/",api_key:key,model,balance:{
      url:"https://gateway.example.org/wallet",field:"data[0].credit",currency:"usd"
    }
  }));
  assert.deepEqual(config,{base,key,model,balance:mapping});
  assert.equal(readServiceImport('{"provider":"DeepSeek"}').base,"https://api.deepseek.com");
  assert.throws(()=>readServiceImport('{"baseUrl":"http://example.org/"}'),/HTTPS/);
  assert.throws(()=>readServiceImport("wrong-"+key),e=>!e.message.includes(key));
  for(const path of ["https://elsewhere.example.org/wallet","https://gateway.example.org:8080/credit",
      "https://user@gateway.example.org/wallet","//example.org/credit","/../x","/x?token=x","/%2Fsecret","/a\\b","/x#y"]) {
    assert.throws(()=>parseBalanceConfig({...mapping,path},base),/同源/);
  }
  assert.throws(()=>parseBalanceConfig({...mapping,field:"data.__proto__.amount"},base),/字段/);
});

test("DeepSeek 余额区分零元、赠金及多种币种，服务商的无关字段不会返回", async()=>{
  const calls=[];
  const gateway=createGateway(async(url,options)=>{
    if(options.method==="POST")return ok();
    calls.push({url,options});
    return Response.json({is_available:true,secret:key,balance_infos:[
      {currency:"CNY",total_balance:"0",granted_balance:"0.00",topped_up_balance:"0"},
      {currency:"USD",total_balance:"3.14159",granted_balance:"1.00001",topped_up_balance:"2.14158"}]});
  });
  await gateway.activate(await gateway.test({provider:"deepseek",key,model}));
  await assert.rejects(gateway.balance({connectionId:"old"}),/更换/);
  const result=await gateway.balance({connectionId:gateway.connectionId(),path:"//other.example.org/"});
  assert.deepEqual(result,{kind:"account",available:true,items:[
    {currency:"CNY",total:0,gift:0,paid:0},{currency:"USD",total:3.14159,gift:1.00001,paid:2.14158}]});
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,"https://api.deepseek.com/user/balance");
  assert.equal(calls[0].options.method,"GET");
  assert.equal(calls[0].options.redirect,"error");
  assert.equal(calls[0].options.headers.authorization,"Bearer "+key);
  assert.equal(calls[0].options.body,undefined);
});

test("Kimi 区分区域，OpenRouter 区分密钥无上限、余额为零和响应缺失",()=>{
  const wallet=balancePlan({id:"custom",base:"https://api.302.ai/v1"});
  assert.equal(wallet.path,"/dashboard/balance");
  assert.deepEqual(balanceResult(wallet,projectBalance(wallet,{data:{balance:"1.01"}})).items,[{currency:"PTC",total:1.01}]);
  for (const region of ["cn","ai"]) {
    const plan=balancePlan({id:"custom",base:"https://api.moonshot."+region+"/v1"});
    assert.equal(plan.path,"/v1/users/me/balance");
    assert.deepEqual(balanceResult(plan,projectBalance(plan,{data:{available_balance:3,cash_balance:2,voucher_balance:1}})),
      {kind:"account",available:true,items:[{currency:region==="cn"?"CNY":"USD",total:3,paid:2,gift:1}]});
  }
  const plan=balancePlan({id:"custom",base:"https://openrouter.ai/api/v1"});
  assert.equal(plan.path,"/api/v1/key");
  const parse=data=>balanceResult(plan,projectBalance(plan,{data}));
  assert.deepEqual(parse({limit_remaining:null}),{kind:"key",unlimited:true,items:[]});
  assert.deepEqual(parse({limit_remaining:0}),{kind:"key",available:false,items:[{currency:"USD",total:0}]});
  assert.throws(()=>parse({}));
  for(const bad of ["",NaN,Infinity,"invalid",false,null,[],{}]) {
    assert.throws(()=>balanceResult(mapping,{items:[{total:bad}]}));
  }
});

test("余额配置随加密连接保存，恢复和更换时只使用已验证的配置，失败不影响聊天",async()=>{
  let record,calls=0,fail=false;
  const options={credentials:{read:()=>structuredClone(record),save:x=>{record=structuredClone(x);}}};
  const fetch=async(url,opts)=>{
    if(opts.method==="POST")return ok();
    assert.equal(url,"https://gateway.example.org/wallet");
    calls++;
    return fail?new Response(key,{status:403}):Response.json({data:[{credit:"20.04",secret:key}]});
  };
  const first=createGateway(fetch,options);
  const ticket=await first.test(connection);
  await assert.rejects(first.activate({...ticket,balance:{...mapping,path:"//evil.example.org/a"}}),/同源/);
  await first.activate({...ticket,balance:mapping});
  const restored=createGateway(fetch,options);
  const input={connectionId:restored.connectionId()};
  assert.deepEqual(restored.current().balance,mapping);
  assert.ok(!JSON.stringify(restored.current()).includes(key));
  assert.deepEqual((await restored.balance(input)).items,[{total:20.04,currency:"USD"}]);
  fail=true;
  await assert.rejects(restored.balance(input),/无权查询/);
  assert.equal(restored.connectionId(),input.connectionId);
  assert.throws(()=>restored.configureBalance({connectionId:"old",balance:"off"}),/更换/);
  restored.configureBalance({...input,balance:"off"});
  assert.equal(restored.connectionId(),input.connectionId);
  assert.equal(record.key,key);
  assert.equal(record.balance.kind,"off");
  await assert.rejects(restored.balance(input),/未启用/);
  restored.configureBalance({...input,balance:mapping});
  assert.deepEqual(record.balance,mapping);
  await restored.activate({...await restored.test(connection),balance:"off"});
  await assert.rejects(restored.balance({connectionId:restored.connectionId()}),/未启用/);
  await restored.activate(await restored.test(connection));
  await assert.rejects(restored.balance({connectionId:restored.connectionId()}),/未启用/);
  assert.equal(calls,2);
});

test("换连接后丢弃延迟的余额响应",async()=>{
  let finish;
  const gateway=createGateway(async(url,opts)=>opts.method==="POST"?ok():new Promise(resolve=>{finish=resolve;}));
  await gateway.activate({...await gateway.test(connection),balance:mapping});
  const reading=gateway.balance({connectionId:gateway.connectionId()});
  await gateway.activate({...await gateway.test({...connection,key:"another-key"}),balance:mapping});
  finish(Response.json({data:[{credit:3}]}));
  await assert.rejects(reading,/更换/);
});

test("Android 查询只传连接 ID，禁止覆盖路径与金额字段",async()=>{
  const id="active-test";
  const calls=[];
  const channel={postMessage(msg){
    const req=JSON.parse(msg);
    calls.push(req);
    const result=req.action==="info"?{connectionId:id,models:{selected:{id:"custom",base,balance:mapping}}}:
      {items:[{total:"0.0049"}]};
    queueMicrotask(()=>channel.onmessage({data:JSON.stringify({id:req.id,result})}));
  }};
  const preview=createPreviewApi({modelGateway:createAndroidModelGateway(channel)});
  await assert.rejects(preview("/api/model/balance",{connectionId:"old"}),/更换/);
  const reading=await preview("/api/model/balance",{connectionId:id,url:"https://other.example.org/wallet",field:"ignored"});
  assert.deepEqual(reading.items,[{total:.0049,currency:"USD"}]);
  assert.deepEqual(calls.map(x=>x.action),["info","balance"]);
  assert.deepEqual(calls[1].input,{connectionId:id});
});
