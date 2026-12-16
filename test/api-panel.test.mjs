import assert from "node:assert/strict";
import test from "node:test";
import { customBase, isPublicAddress, publicLookup } from "../src/model-endpoint.mjs";
import { createGateway } from "../src/providers.mjs";

const base = "https://gateway.example.org/proxy/v1";
const key = "fixture-secret";
const model = "vendor/chat:small";
const custom = { provider:"custom", base };
const ok = () => Response.json({choices:[{message:{content:"OK"}}]});

test("自定义接口只接受公网 HTTPS，支持基础地址和完整端点", async () => {
  for (const tail of ["", "/", "/models", "/chat/completions/"]) {
    assert.equal(customBase(base + tail), base);
  }
  assert.equal(customBase("HTTPS://API.EXAMPLE.ORG:443/v1"), "https://api.example.org/v1");
  assert.equal(customBase("https://api.example.org:8443/"), "https://api.example.org:8443");
  for (const bad of ["", "http://example.org", "https://name:pwd@example.org", base+"?key=secret", base+"#foo",
    "https://localhost", "https://data.internal", "https://x.local", "https://127.0.0.1", "https://0x7f000001/",
    "https://192.168.0.12/v1", "https://[::ffff:127.0.0.1]", "https://[::1]", "https://[fd00::1]", "https://[fe80::1]"]) {
    assert.throws(() => customBase(bad), /公网 HTTPS/);
  }
  for (const address of ["0.0.0.0","127.0.0.1","10.1.2.3","169.254.169.254","100.64.1.2","172.31.0.2",
    "192.0.2.1","203.0.113.1","198.19.0.2","224.0.0.1","::1","fd00::3","2001:db8::1","2002:7f00::1","::ffff:10.1.2.3"]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress("1.1.1.1"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
  await assert.rejects(new Promise((resolve,reject) => publicLookup("127.0.0.1",{all:true},
    (err,result) => err ? reject(err) : resolve(result))), /公网 HTTPS/);
});

test("模型列表、测试、保存分别执行，验证后启用不再计一次测试", async () => {
  const calls = [];
  let saved;
  const credentials = { read:()=>saved, save:value=>{saved=value;}, clear:()=>{saved=null;} };
  const request = async (url,options) => {
    calls.push(url);
    assert.equal(options.headers.authorization, "Bearer "+key);
    assert.equal(options.redirect, "error");
    if (url===base+"/models") {
      return Response.json({data:[{id:model},{id:"invalid id"},{id:model},{id:key}]});
    }
    assert.equal(url,base+"/chat/completions");
    assert.equal(JSON.parse(options.body).model, model);
    return ok();
  };
  const api = createGateway(request, { credentials });
  const list = await api.discover({provider:"custom", base:base+"/chat/completions", key});
  assert.deepEqual(list.models,[model]);
  const result = await api.test({...custom, model, token:list.token});
  assert.equal(api.current().id,"local");
  assert.equal(saved,undefined);
  assert.equal(calls.length,2);
  await assert.rejects(api.activate({...result, model:"different"}),/模型/);
  await api.activate(result);
  assert.equal(calls.length,2);
  assert.equal(saved.base,base);
  assert.deepEqual(api.current(),{id:"custom",label:"自定义",model,base});
  assert.ok(!JSON.stringify([list,result,api.current()]).includes(key));
  const reloaded = createGateway(request, { credentials });
  assert.deepEqual(reloaded.current(),api.current());
  await reloaded.test({...custom, useSaved:true, model});
  assert.equal(calls.length,3);
  reloaded.disconnect();
  assert.equal(saved,null);
  assert.equal(reloaded.current().id,"local");
});

test("服务未提供列表可继续手填，失败时不替换原模型", async () => {
  let called = 0;
  const api = createGateway(async (url,options) => {
    called++;
    if (url.endsWith("/models")) return new Response(null,{status:404});
    if (options.headers.authorization==="Bearer bad") return new Response(null,{status:401});
    return ok();
  });
  const list = await api.discover({...custom,key});
  assert.deepEqual(list.models,[]);
  await assert.rejects(api.activate({...list, model}), /模型/);
  const tested = await api.test({...custom,token:list.token,model});
  await api.activate(tested);
  const connection = api.connectionId();
  await assert.rejects(api.test({...custom,model,key:"bad"}),/密钥无效/);
  assert.equal(api.connectionId(),connection);
  assert.equal(called,3);
});

test("切换主机、路径或服务商时不能沿用临时票据或已存密钥", async () => {
  const urls=[];
  const api = createGateway(async url => {urls.push(url); return ok();});
  const tested = await api.test({...custom,key,model});
  const others = [{...custom,base:"https://other.example.org/v1"},{...custom,base:base+"/other"}, {provider:"openai"}];
  for(const other of others) {
    await assert.rejects(api.test({...other,model,token:tested.token}),/过期/);
  }
  await api.activate(tested);
  for(const other of others) {
    await assert.rejects(api.test({...other,model,useSaved:true}),/重新填写/);
  }
  assert.deepEqual(urls,[base+"/chat/completions"]);
  const preset = await api.test({provider:"openai", key, base, model:"gpt-demo"});
  assert.equal(urls[1],"https://api.openai.com/v1/chat/completions");
  api.disconnect();
  await assert.rejects(api.activate(preset),/过期/);
});
