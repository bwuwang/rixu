import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { createApp } from "../server.mjs";
import { createGateway } from "../src/providers.mjs";

test("API connection stays encrypted across restarts and can be erased after ciphertext damage", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "rixu-credential-test-"));
  if (process.platform !== "win32") {
    const previous = process.env.XDG_DATA_HOME;
    process.env.XDG_DATA_HOME = directory;
    t.after(() => {
      if (previous === undefined) delete process.env.XDG_DATA_HOME;
      else process.env.XDG_DATA_HOME = previous;
    });
  }

  const database = join(directory, "workspace.sqlite");
  const apiKey = "rixu-synthetic-credential-fixture";
  const rejectedKey = "rixu-synthetic-replacement-fixture";
  const requests = [];
  const providerFetch = async (url, options) => {
    assert.ok(url.startsWith("https://api.openai.com/v1/"));
    if (url.endsWith("/models")) return Response.json({ data: [{ id: "gpt-4o-mini" }] });
    if (options.headers.authorization === `Bearer ${rejectedKey}`) return new Response(null, { status: 401 });
    assert.equal(options.headers.authorization, `Bearer ${apiKey}`);
    requests.push(JSON.parse(options.body).messages);
    return Response.json({ choices: [{ message: { content: "收到。" } }] });
  };

  let service;
  async function close() {
    const current = service;
    service = undefined;
    if (current) await new Promise((resolve, reject) => current.close((error) => error ? reject(error) : resolve()));
  }
  t.after(async () => {
    await close();
    assert.equal(dirname(directory), tmpdir());
    assert.ok(basename(directory).startsWith("rixu-credential-test-"));
    await rm(directory, { recursive: true, force: true });
  });

  async function open() {
    service = createApp({ database, providerFetch });
    service.listen(0, "127.0.0.1");
    await once(service, "listening");
  }

  async function api(path, body) {
    const address = `http://127.0.0.1:${service.address().port}`;
    const response = await fetch(address + path, body ? {
      method: "POST", headers: { "content-type": "application/json", "x-rixu": "workspace" }, body: JSON.stringify(body),
    } : {});
    const text = await response.text();
    assert.ok(!text.includes(apiKey) && !text.includes(rejectedKey));
    return { status: response.status, data: JSON.parse(text) };
  }

  function credentialRow() {
    const db = new DatabaseSync(database);
    try {
      return db.prepare("SELECT ciphertext, typeof(ciphertext) AS type FROM model_credential").get();
    } finally {
      db.close();
    }
  }

  const discover = (key) => api("/api/model/discover", { provider: "openai", key });
  const activate = (token) => api("/api/model/activate", { token, model: "gpt-4o-mini" });
  const chat = (text) => api("/api/assistant", { text, requestId: randomUUID() });

  await open();
  const { data: stage } = await discover(apiKey);
  assert.equal(credentialRow(), undefined);
  const activation = await activate(stage.token);
  assert.equal(activation.status, 200);
  assert.equal(activation.data.models.selected.model, "gpt-4o-mini");
  const { ciphertext, type } = credentialRow();
  assert.equal(type, "blob");
  assert.ok(!Buffer.from(ciphertext).includes(apiKey));
  assert.ok(!Object.hasOwn((await api("/api/admin")).data, "models"));
  assert.equal((await chat("你好")).status, 200);
  const replacement = await discover(rejectedKey);
  assert.equal((await activate(replacement.data.token)).status, 422);
  assert.deepEqual(credentialRow().ciphertext, ciphertext);
  await close();
  assert.ok(!(await readFile(database)).includes(apiKey));

  await open();
  assert.equal((await api("/api/state")).data.models.selected.id, "openai");
  assert.equal((await chat("早上好")).status, 200);
  assert.ok(requests.at(-1).some((message) => message.content === "你好"));
  await close();

  const damaged = Buffer.from(ciphertext);
  damaged[Math.floor(damaged.length / 2)] ^= 0xff;
  const db = new DatabaseSync(database);
  try {
    db.prepare("UPDATE model_credential SET ciphertext = ?").run(damaged);
  } finally {
    db.close();
  }

  await open();
  const { data: locked } = await api("/api/state");
  assert.equal(locked.models.selected.id, "local");
  assert.match(locked.models.error, /无法解锁/);
  assert.equal((await api("/api/model/disconnect", {})).status, 200);
  assert.equal(credentialRow(), undefined);
  await close();

  await open();
  const { data: cleared } = await api("/api/state");
  assert.equal(cleared.models.selected.id, "local");
  assert.equal(cleared.models.error, undefined);
  await close();
});

test("storage failure preserves the active model and cancelled validation cannot restore it", async () => {
  let saved = { id: "saved-connection", provider: "openai", model: "gpt-4o-mini", key: "synthetic-old-key" };
  let allowWrites = false;
  let validation;
  const gateway = createGateway(async (url) => {
    if (url.endsWith("/models")) return Response.json({ data: [{ id: "gpt-4o-mini" }] });
    if (validation) await validation.promise;
    return Response.json({ choices: [{ message: { content: "OK" } }] });
  }, { credentials: {
    read: () => saved,
    save(connection) {
      if (!allowWrites) throw new Error("synthetic write failure");
      saved = connection;
    },
    clear() { saved = null; },
  } });
  const { token } = await gateway.discover({ provider: "openai", key: "synthetic-new-key" });
  await assert.rejects(gateway.activate({ model: "gpt-4o-mini", token }), /无法加密保存/);
  assert.equal(gateway.connectionId(), "saved-connection");
  assert.equal(saved.id, "saved-connection");

  allowWrites = true;
  validation = Promise.withResolvers();
  const activation = gateway.activate({ model: "gpt-4o-mini", token });
  gateway.disconnect();
  validation.resolve();
  await assert.rejects(activation, /连接状态已变化/);
  assert.equal(gateway.current().id, "local");
  assert.equal(saved, null);
});
