import { randomUUID } from "node:crypto";
import { AppError, applyAction, dayKey, createInitialState, exposeAdmin, exposeState, finishNoteArchive, pendingNote, upgradeWorkspace } from "./domain.mjs";
import { meterCall } from "./context.mjs";
import { balancePlan, balanceResult } from "./model-services.mjs";
import { assistantCatalog, labelBillOnce, checkChatModel, prepareAssistant, requestAgentReply, readAssistantResult, recordInterruptedTurn, runAssistant } from "./assistant.mjs";
import { newAgentTurn, agentTurnStatus, checkAgentTurn } from "./agent-tools.mjs";

const legacyKey = "rixu-preview-01";
const storeName = "workspace";
const workspaceKey = "snapshot";
const previewModels = { selected: { id: "local", label: "日序本地助手", model: "规则模式" }, catalog: [] };
const offlineModels = { models: {...previewModels, offline:true, standalone:true}, connectionId: "" };
const unavailableModels = { ...offlineModels, models: { ...previewModels, error: "暂时无法读取模型连接，请重试或在设置中检查 AI 服务。" } };
const previewModelActions = new Map([
  ["/api/model/discover", "discover"],
  ["/api/model/test", "test"],
  ["/api/model/activate", "activate"],
  ["/api/model/balance-config", "configureBalance"],
  ["/api/model/disconnect", "disconnect"],
]);

class PreviewStorageError extends AppError {}

function storageFailure(writing) {
  const error = new PreviewStorageError(writing ? "保存失败，工作区未写入。请重试。" : "无法读取此浏览器的工作区，请检查网站存储权限。", 503);
  error.retryable = writing;
  return error;
}

function openDatabase(indexedDB, databaseName) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    let blocked = false;
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(storageFailure(false));
    request.onblocked = () => {
      blocked = true;
      reject(storageFailure(false));
    };
  });
}

function loadLegacy(storage, day) {
  const text = storage().getItem(legacyKey);
  if (text === null) return { state: createInitialState(day), receipts: [] };
  const legacy = JSON.parse(text);
  if (!legacy?.state || (legacy.receipts != null && !Array.isArray(legacy.receipts))) throw storageFailure(false);
  return { state: upgradeWorkspace(legacy.state), receipts: legacy.receipts ?? [] };
}

function migratedReceipt(source) {
  const { id, fingerprint, result } = source;
  const legacyAssistant = typeof result?.reply === "string" && Array.isArray(result.proposals);
  return { id, fingerprint, result: legacyAssistant ? { legacyAssistant: true } : result };
}

function checkPreviewReceipt(existing, receipts, id, path, fingerprint) {
  const legacy = receipts.find((receipt) => receipt.id === id);
  const receipt = existing ?? (legacy && migratedReceipt(legacy));
  if (receipt && ((receipt.fingerprint && receipt.fingerprint !== fingerprint) || (receipt.path && receipt.path !== path))) {
    throw new AppError("这次请求与原操作不一致。", 409);
  }
  return receipt;
}

async function previewFingerprint(input) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function transactPreview(db, writing, useStore) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, writing ? "readwrite" : "readonly",
      writing ? { durability: "strict" } : undefined);
    const store = transaction.objectStore(storeName);
    let reply;
    let failure;
    const read = (key, useValue) => {
      const request = store.get(key);
      request.onsuccess = () => {
        try {
          useValue(request.result);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    };
    transaction.oncomplete = () => resolve(reply);
    transaction.onabort = () => reject(failure ?? storageFailure(writing));
    const respond = (value) => { reply = value; };
    read(workspaceKey, (stored) => useStore(stored, store, read, respond));
  });
}

export function createPreviewApi({
  database = () => globalThis.indexedDB,
  storage = () => globalThis.localStorage,
  modelGateway,
  demo = "",
  turnTimeoutMs,
} = {}) {
  const databaseName = demo ? `rixu-design-demo-${demo}` : "rixu-preview";
  let connection;
  const modelJobs = new Map();
  const modelStatus = (fresh = false) => modelGateway ? modelGateway.info(fresh).catch(() => unavailableModels) : offlineModels;
  const readWorkspace = (stored, day) => stored ? { state: upgradeWorkspace(stored), receipts: [] }
    : demo ? { state: createInitialState(day), receipts: [] } : loadLegacy(storage, day);

  function getDatabase() {
    connection ??= openDatabase(database(), databaseName).then((db) => {
      db.onversionchange = () => { db.close(); connection = undefined; };
      db.onclose = () => { connection = undefined; };
      return db;
    }).catch((error) => { connection = undefined; throw error; });
    return connection;
  }

  modelGateway?.onUsage?.(async item => {
    const day=dayKey();
    await transactPreview(await getDatabase(),true,(stored,store)=>{
      const {state,receipts}=readWorkspace(stored,day);
      meterCall(state,{...item,day});
      writeWorkspace(state,receipts,store);
    });
  });

  return async (path, input, day) => {
    if(path==="/api/startup/quote") {
      const status=await modelStatus();
      if(!status.connectionId || !modelGateway || status.models?.offline) return {text:""};
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),8000);
      try {
        const result=await modelGateway.reply({
          connectionId:status.connectionId,
          instruction:"你是日序的自律陪伴者。仅输出一句中文原创自律寄语，分为两个短分句，每句四至八个汉字，中间用中文逗号，句末用句号。温和、具体、不羞辱、不制造焦虑。不要署名、解释、引号或换行。",
          text:"今天是"+(day||dayKey())+"。写一句让人愿意开始行动的新短句。"
        },controller.signal);
        await transactPreview(await getDatabase(),true,(stored,store)=>{
          const {state,receipts}=readWorkspace(stored,day||dayKey());
          meterCall(state,{id:randomUUID(),day:day||dayKey(),model:status.models.selected,usage:result.usage,purpose:"启动寄语"});
          writeWorkspace(state,receipts,store);
        });
        return {text:result.text};
      } finally {clearTimeout(timeout);}
    }
    if(path==="/api/assistant/turn") {
      const id=input?.requestId;
      const job=modelJobs.get(id);
      if(input?.recover===true) {
        if(typeof id!=="string"||!/^[a-zA-Z0-9_-]{16,80}$/.test(id))throw new AppError("操作编号无效。",400);
        if(job&&!job.temporary)return {recovery:"running"};
        const db=await getDatabase();
        return transactPreview(db,false,(stored,store,read,respond)=>{
          read("receipt:"+id,record=>{
            const candidate=record||readWorkspace(stored,day).receipts.find(x=>x.id===id);
            const result=candidate?.result;
            const saved=(!candidate?.path||candidate.path==="/api/assistant")&&
              (typeof result?.messageId==="string"||result?.legacyAssistant===true);
            respond({recovery:saved?"committed":"not_found"});
          });
        });
      }
      return agentTurnStatus(job?.turn,input?.stop===true);
    }
    if (path === "/api/ledger/labels") {
      const status=await modelStatus(true);
      const db=await getDatabase();
      const snapshot=await transactPreview(db,false,(stored,store,read,respond)=>respond(readWorkspace(stored,day).state));
      const {labels,meter}=await labelBillOnce(snapshot,input,status.models,pack=>modelGateway.reply(pack));
      const current=await modelStatus(true);
      return transactPreview(db,true,(stored,store,read,respond)=>{
        const {state,receipts}=readWorkspace(stored,day);
        const usage=meterCall(state,{...meter,day});
        writeWorkspace(state,receipts,store);
        const valid=current.connectionId===input.connectionId && state.flags.assistant && state.finance.selected===input.bookId;
        respond({usage,labels:valid?labels:[]});
      });
    }
    if (path === "/api/model/balance") {
      const status = await modelStatus();
      if (!status.connectionId || status.connectionId !== input?.connectionId) throw new AppError("连接已更换，请重新打开设置。",409);
      const plan = balancePlan(status.models.selected);
      if (!plan) throw new AppError("当前连接未启用余额查询。",422);
      const projection = await modelGateway.balance({connectionId:status.connectionId});
      if ((await modelStatus()).connectionId !== status.connectionId) throw new AppError("连接已更换，请重新打开设置。",409);
      try { return balanceResult(plan,projection); }
      catch { throw new AppError("未读到余额，请核对接口和金额字段。",502); }
    }
    const configuration = previewModelActions.get(path);
    if (configuration) {
      if (!modelGateway) throw new AppError("请在 Android App 或桌面服务版连接模型。");
      const result = await modelGateway.configure(configuration, input);
      return configuration === "discover" || configuration === "test" ? result : { models: result.models };
    }
    const chat = path === "/api/assistant";
    const temporary = chat && input?.temporary === true;
    const archive = path === "/api/notes/archive";
    const writing = (chat && !temporary) || path === "/api/action" || archive;
    if (!writing && !temporary && !["/api/state", "/api/admin"].includes(path)) {
      throw new AppError("这个入口在此工作区不可用。", 404);
    }
    const id = input?.requestId ?? (temporary ? randomUUID() : undefined);
    if ((writing || temporary) && !archive && (typeof id !== "string" || !/^[a-zA-Z0-9_-]{16,80}$/.test(id))) {
      throw new AppError("操作编号无效。", 400);
    }
    try {
      const fingerprint = (writing || temporary) && !archive ? await previewFingerprint(input) : "";
      const db = await getDatabase();
      const jobKey = modelGateway && (archive ? `note:${input.id}:${input.version}` : chat ? id : null);
      const running = jobKey && modelJobs.get(jobKey);
      if (running) {
        if (running.fingerprint !== fingerprint) throw new AppError("这次请求与原操作不一致。", 409);
        return await running.promise;
      }
      const turn=jobKey && chat ? newAgentTurn({timeoutMs:turnTimeoutMs}) : null;
      const execute = async () => {
        const key = `receipt:${id}`;
        let status = path === "/api/admin" ? offlineModels : await modelStatus(chat || archive || path==="/api/state");
        let chatInput = { ...input, day, device:status.models.device };
        let reply = null;
        let modelResult = null;
        if ((chat || archive) && modelGateway) {
          // IndexedDB transactions cannot stay open while waiting for a provider.
          const snapshot = await transactPreview(db, false, (stored, store, read, respond) => {
            const { state, receipts } = readWorkspace(stored, day);
            if (archive) return respond({ state });
            read(key, (existing) => respond({ state, receipt: checkPreviewReceipt(existing, receipts, id, path, fingerprint) }));
          });
          const { state } = snapshot;
          if (archive) {
            const note = pendingNote(state, input);
            if (note?.archiveConnectionId && state.flags.assistant && state.settings.noteModelArchive) {
              const connectionId = note.archiveConnectionId;
              const offline=status.models.offline===true;
              const value = !offline && connectionId === status.connectionId ?
                await modelGateway.archive({ text: note.text, themes: state.noteTopics.map(({ name }) => name), connectionId }).catch(() => null) : null;
              status = await modelStatus();
              modelResult = { connectionId: connectionId === status.connectionId ? connectionId : null, value, offline };
            }
          } else if (!snapshot.receipt && status.models.offline!==true) {
            checkChatModel(input, status.models, status.connectionId);
            const context = prepareAssistant(state, chatInput, !!status.connectionId);
            if (context.useModel) {
              const { connectionId } = status;
              chatInput = { ...chatInput, roleId: context.role.id, threadId: context.thread?.id || "", newThread: !context.thread };
              try {
                reply = await requestAgentReply(state, context, status.models.selected, connectionId,
                  pack => modelGateway.reply(pack,turn.controller.signal),turn);
                status = await modelStatus();
                checkAgentTurn(turn);
                turn.closed=true;
                if (reply?.connectionId !== connectionId || status.connectionId !== connectionId) {
                  throw new AppError("模型连接已变更，请重新发送。", 409);
                }
              } catch (error) {
                if(error.offline && !turn.controller.signal.aborted && !turn.meters.length) status=await modelStatus(true);
                turn.closed=true;
                if(error.offline && status.models.offline===true && !turn.meters.length) {
                  checkAgentTurn(turn);
                  reply=null;
                } else {
                  await transactPreview(db, true, (stored, store) => {
                    const { state: latest, receipts } = readWorkspace(stored, day);
                    recordInterruptedTurn(latest,turn,day);
                    writeWorkspace(latest, receipts, store);
                  }).catch(() => {});
                  throw error;
                }
              }
            }
          }
        }

        return transactPreview(db, writing || (temporary && !!reply), (stored, store, read, respond) => {
          const { state, receipts } = readWorkspace(stored, day);
          const workspace = () => ({ state: exposeState(state, day), models: status.models, tools: assistantCatalog });
          if (path === "/api/state") return respond(workspace());
          if (path === "/api/admin") return respond({ admin: exposeAdmin(state) });
          if (temporary) {
            const result=runAssistant(state,chatInput,reply);
            if(reply) writeWorkspace(state,receipts,store);
            return respond({result,models:status.models,tools:assistantCatalog});
          }
          const response = (result) => ({ ...workspace(), admin: exposeAdmin(state), result });
          if (archive) {
            const result = finishNoteArchive(state, input, modelResult);
            if (result.updated) writeWorkspace(state, receipts, store);
            return respond(response(result));
          }
          read(key, (existing) => {
            const receipt = checkPreviewReceipt(existing, receipts, id, path, fingerprint);
            if (receipt) return respond(response(chat ? readAssistantResult(state, receipt.result) : receipt.result));
            const model = status.models.selected;
            const noteConnectionId = input.type === "note.create" && input.archiveModel?.provider === model.id &&
              input.archiveModel.model === model.model ? status.connectionId : "";
            const result = chat ? runAssistant(state, chatInput, reply) : applyAction(state, input, { day, noteConnectionId });
            writeWorkspace(state, receipts, store);
            store.add({ id, path, day, fingerprint, result: chat ? { messageId: result.messageId } : result }, key);
            respond(response(result));
          });
        });
      };
      if (!jobKey) return await execute();
      const promise = execute();
      modelJobs.set(jobKey, { fingerprint, promise,turn,temporary });
      try {
        return await promise;
      } finally {
        modelJobs.delete(jobKey);
      }
    } catch (error) {
      if (error instanceof AppError && !(error instanceof PreviewStorageError)) throw error;
      throw storageFailure(writing);
    }
  };
}

function writeWorkspace(state, receipts, store) {
  state.version += 1;
  for (const previous of receipts) store.put(migratedReceipt(previous), `receipt:${previous.id}`);
  store.put(state, workspaceKey);
}
