import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { randomUUID } from "node:crypto";
import { meterCall } from "./src/context.mjs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import packageInfo from "./package.json" with { type: "json" };
import {
  AppError, applyAction, dayKey, exposeAdmin, exposeState, finishNoteArchive, pendingNote,
} from "./src/domain.mjs";
import {
  assistantCatalog, labelBillOnce, checkChatModel, prepareAssistant, requestAgentReply, readAssistantResult, recordInterruptedTurn, runAssistant,
} from "./src/assistant.mjs";
import { newAgentTurn, agentTurnStatus, checkAgentTurn } from "./src/agent-tools.mjs";
import { createGateway, catalog } from "./src/providers.mjs";
import { hashRequest, openStore } from "./src/store.mjs";
import { createCredentialStore } from "./src/credentials.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const staticFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/admin", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/scenes.css", ["scenes.css", "text/css; charset=utf-8"]],
  ["/refine.css", ["refine.css", "text/css; charset=utf-8"]],
  ["/chat.css", ["chat.css", "text/css; charset=utf-8"]],
  ["/document-viewer.css", ["document-viewer.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/build/experience.js", ["build/experience.js", "text/javascript; charset=utf-8"]],
  ["/assets/rixu-icon.svg", ["assets/rixu-icon.svg", "image/svg+xml"]],
  ["/assets/daily-still-life.png", ["assets/daily-still-life.png", "image/png"]],
  ["/assets/coast.webp", ["assets/coast.webp", "image/webp"]],
  ["/assets/cat.webp", ["assets/cat.webp", "image/webp"]],
  ["/assets/rixu-journal-medium.woff2", ["assets/rixu-journal-medium.woff2", "font/woff2"]],
  ["/assets/rixu-journal-OFL.txt", ["assets/rixu-journal-OFL.txt", "text/plain; charset=utf-8"]],
]);

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(body);
}

async function readBody(req) {
  const maxSize = req.url.split("?")[0] === "/api/action" ? 3 * 1024 * 1024 : 48 * 1024;
  if (Number(req.headers["content-length"] || 0) > maxSize) throw new AppError("请求内容过大。", 413);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxSize) throw new AppError("请求内容过大。", 413);
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
    return data;
  } catch {
    throw new AppError("请求格式无效。", 400);
  }
}

function requestIdentity(input) {
  if (typeof input.requestId !== "string" || !/^[a-zA-Z0-9_-]{16,80}$/.test(input.requestId)) {
    throw new AppError("操作编号无效。", 400);
  }
  return input.requestId;
}

function noActiveNetwork() {
  try {
    return !Object.values(networkInterfaces()).flat().some(address=>!address.internal &&
      !/^(?:169\.254\.|fe80:)/i.test(address.address));
  } catch { return false; }
}

export function createApp({ database = ":memory:", providerFetch, noteTimeoutMs, turnTimeoutMs, offline = noActiveNetwork } = {}) {
  const store = openStore(database);
  const credentials = database === ":memory:" ? undefined : createCredentialStore(store);
  const gateway = createGateway(providerFetch, { noteTimeoutMs, credentials,
    onUsage(item) {
      const day=dayKey();
      store.mutate(day,null,"",state=>{meterCall(state,{...item,day,id:randomUUID()});return {};});
    }
  });
  const inflight = new Map();
  const noteJobs = new Map();
  const modelInfo = () => ({ selected: gateway.current(), catalog, error: gateway.credentialError(), connectionId: gateway.connectionId(), offline:offline() });
  const workspaceReply = (state, day) => ({
    state: exposeState(state, day), models: modelInfo(), admin: exposeAdmin(state), tools: assistantCatalog,
  });

  async function sortSavedNote(input, day) {
    const state = store.snapshot(day);
    const note = pendingNote(state, input);
    if (!note) return { ...workspaceReply(state, day), result: { updated: false } };
    const key = note.id;
    let job = noteJobs.get(key);
    if (!job) {
      job = (async () => {
        const authorized = state.settings.noteModelArchive && state.flags.assistant && note.archiveConnectionId;
        let modelResult = null;
        if (authorized) {
          const connectionId = note.archiveConnectionId;
          const topics = state.noteTopics.map(({ name }) => name);
          const disconnected=offline();
          const value = disconnected ? null : await gateway.archiveNote(note.text, topics, connectionId).catch(() => null);
          modelResult = { connectionId: connectionId===gateway.connectionId()?connectionId:null, value, offline:disconnected };
        }
        if (!pendingNote(store.snapshot(day), input)) return { updated: false };
        return store.mutate(day, null, "", (latest) => finishNoteArchive(latest, input, modelResult)).result;
      })();
      noteJobs.set(key, job);
      const clear = () => { if (noteJobs.get(key) === job) noteJobs.delete(key); };
      job.then(clear, clear);
    }
    const result = await job;
    return { ...workspaceReply(store.snapshot(day), day), result };
  }

  async function askAssistant(input, day) {
    delete input.device;
    const temporary=input.temporary===true;
    const id = temporary && !input.requestId ? randomUUID() : requestIdentity(input);
    const fingerprint = hashRequest(input);
    const stored = store.receipt(id, fingerprint);
    if (stored) {
      const state = store.snapshot(day);
      return { state, result: readAssistantResult(state, stored) };
    }
    if (inflight.has(id)) {
      const job = inflight.get(id);
      if (job.fingerprint !== fingerprint) throw new AppError("这次请求与原操作不一致。", 409);
      return job.promise;
    }
    const snapshot = store.snapshot(day);
    const connectionId = gateway.connectionId();
    const status=modelInfo();
    if(!status.offline) checkChatModel(input,status,connectionId);
    const context = prepareAssistant(snapshot, input, !status.offline);
    const prepared = { ...input, roleId: context.role.id, threadId: context.thread?.id || "", newThread: !context.thread };
    const turn=newAgentTurn({timeoutMs:turnTimeoutMs});
    const promise = (async () => {
      let reply = null;
      if (context.useModel) {
        try {
          reply = await requestAgentReply(snapshot, context, status.selected, connectionId,
            pack => gateway.reply(pack.text, context.role, pack.history, {...pack,signal:turn.controller.signal}),turn);
          checkAgentTurn(turn);
          if (reply?.connectionId !== connectionId || gateway.connectionId() !== connectionId) {
            throw new AppError("模型连接已变更，请重新发送。", 409);
          }
        } catch (error) {
          if(error.transport && !turn.meters.length && !turn.controller.signal.aborted && offline()) {
            reply=null;
          } else {
            store.mutate(day, null, "", state=>recordInterruptedTurn(state,turn,day));
            throw error;
          }
        }
      }
      if(temporary) {
        const run=workspace=>runAssistant(workspace,prepared,reply);
        return reply ? store.mutate(day,null,"",run) : {state:snapshot,result:run(snapshot)};
      }
      const { state, result } = store.mutate(day, id, fingerprint, (workspace) => {
        const run = runAssistant(workspace, prepared, reply);
        return { messageId: run.messageId };
      });
      return { state, result: readAssistantResult(state, result) };
    })();
    inflight.set(id, { fingerprint, promise, turn, temporary });
    try {
      return await promise;
    } finally {
      inflight.delete(id);
    }
  }

  const server = createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'self'; frame-src 'self' https:; script-src 'self' 'wasm-unsafe-eval'; worker-src blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      const host = req.headers.host || "";
      const address = server.address();
      const port = address && typeof address === "object" ? address.port : 4173;
      if (![`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`].includes(host)) {
        throw new AppError("这个工作区仅在本机开放。", 403);
      }
      const url = new URL(req.url, `http://${host}`);
      const route = url.pathname;
      const day = url.searchParams.has("day") ? dayKey(url.searchParams.get("day")) : dayKey();
      if (req.method === "GET") {
        if (route === "/api/state") return json(res, 200, {
          state: exposeState(store.snapshot(day), day), models: modelInfo(), tools: assistantCatalog,
        });
        if (route === "/api/admin") return json(res, 200, { admin: exposeAdmin(store.snapshot(day)) });
        if (route === "/api/health") return json(res, 200, { ok: true, version: packageInfo.version });
        const file = staticFiles.get(route);
        if (file) {
          const [name, mime] = file;
          const bytes = await readFile(resolve(root, "public", name)).catch((error) => {
            if (error.code === "ENOENT") throw new AppError("页面资源未找到。", 404);
            throw error;
          });
          res.writeHead(200, { "content-type": mime, "cache-control": "no-cache" });
          return res.end(bytes);
        }
      }

      if (req.method === "POST" && route.startsWith("/api/")) {
        if ((req.headers.origin && req.headers.origin !== `http://${host}`) || req.headers["x-rixu"] !== "workspace") {
          throw new AppError("请从日序页面提交操作。", 403);
        }
        if (!/^application\/json\b/.test(req.headers["content-type"] || "")) throw new AppError("请求格式无效。", 415);
        const input = await readBody(req);
        if (route==="/api/assistant/turn") {
          const id=requestIdentity(input),job=inflight.get(id);
          if(input.recover===true){
            return json(res,200,{recovery:job&&!job.temporary?"running":store.hasAssistantReceipt(id)?"committed":"not_found"});
          }
          return json(res,200,agentTurnStatus(job?.turn,input.stop===true));
        }
        if (route === "/api/ledger/labels") {
          const {labels,meter}=await labelBillOnce(store.snapshot(day),input,modelInfo(),
            pack=>gateway.reply(pack.text,{style:""},[],pack));
          let usage;
          const {state}=store.mutate(day,null,"",latest=>{usage=meterCall(latest,{...meter,day});return {};});
          const valid=gateway.connectionId()===input.connectionId && state.flags.assistant && state.finance.selected===input.bookId;
          return json(res,200,{usage,labels:valid?labels:[]});
        }
        if (route === "/api/notes/archive") return json(res, 200, await sortSavedNote(input, day));
        if (route === "/api/action" || route === "/api/assistant") {
          const model = modelInfo().selected;
          const noteConnectionId = input.type === "note.create" && input.archiveModel?.provider === model.id &&
            input.archiveModel.model === model.model ? gateway.connectionId() : "";
          const mutation = route === "/api/action" ?
            store.mutate(day, requestIdentity(input), hashRequest(input), (state) => applyAction(state, input, { day, noteConnectionId })) :
            await askAssistant({ ...input, day }, day);
          return json(res, 200, {
            ...workspaceReply(mutation.state, day), result: mutation.result,
          });
        }
        if (route === "/api/model/balance") return json(res, 200, await gateway.balance(input));
        if (route === "/api/model/balance-config") {
          gateway.configureBalance(input);
          return json(res, 200, { models: modelInfo() });
        }
        if (route === "/api/model/discover") return json(res, 200, await gateway.discover(input));
        if (route === "/api/model/test") return json(res, 200, await gateway.test(input));
        if (route === "/api/model/activate") {
          await gateway.activate(input);
          return json(res, 200, { models: modelInfo() });
        }
        if (route === "/api/model/disconnect") {
          gateway.disconnect();
          return json(res, 200, { models: modelInfo() });
        }
      }
      throw new AppError("页面或操作未找到。", 404);
    } catch (error) {
      if (res.destroyed) return;
      if (!(error instanceof AppError)) console.error("Workspace request failed", error.name);
      json(res, error instanceof AppError ? error.status : 500, {
        error: error instanceof AppError ? error.message : "这次操作没有完成，请刷新状态后重试。",
      });
    }
  });
  server.on("close", () => store.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number(process.env.RIXU_PORT || "4173");
  const app = createApp({ database: process.env.RIXU_DATABASE || resolve(root, "data", "rixu.sqlite") });
  app.listen(port, "127.0.0.1", () => console.log(`日序已启动 http://127.0.0.1:${port}`));
}
