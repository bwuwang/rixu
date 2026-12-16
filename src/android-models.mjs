import { AppError } from "./domain.mjs";

export function createAndroidModelGateway(channel) {
  if (typeof channel?.postMessage !== "function") return undefined;
  const outstanding = new Map();
  let status;
  let recordUsage;

  channel.onmessage = async ({ data }) => {
    let response;
    try { response = JSON.parse(data); } catch { return; }
    const request = outstanding.get(response?.id);
    if (!request) return;
    if(typeof response.delta==="string"){request.onDelta?.(response.delta);return;}
    outstanding.delete(response.id);
    clearTimeout(request.timer);
    request.cleanup();
    if (response.meter && recordUsage) {
      try { await recordUsage({...response.meter,id:response.id}); }
      catch { return request.reject(new AppError("本机无法保存模型用量，请检查存储空间。",503)); }
    }
    if (typeof response.error === "string") {
      const code = Number.isInteger(response.status) ? response.status : 503;
      const error = new AppError(response.error, code===599 ? 503 : code);
      if(code===599) error.offline=true;
      error.retryable = code >= 500 || code === 429;
      request.reject(error);
    } else {
      request.resolve(response.result);
    }
  };

  function call(action, input = {}, signal, onDelta) {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const cleanup=()=>signal?.removeEventListener("abort",abort);
      const abort=()=>{
        clearTimeout(timer);
        outstanding.delete(id);
        try { channel.postMessage(JSON.stringify({type:"model",id,action:"cancelReply"})); } catch {}
        reject(new AppError("已停止，输入内容已保留。",499));
      };
      const unavailable = () => {
        cleanup();
        outstanding.delete(id);
        const error = new AppError("Android 模型连接暂未响应，请重试。", 503);
        error.retryable = true;
        reject(error);
      };
      const timer = setTimeout(unavailable, action === "info" ? 8_000 : action === "balance" ? 20_000 : 90_000);
      if (signal?.aborted) return abort();
      signal?.addEventListener("abort",abort,{once:true});
      outstanding.set(id, { resolve, reject, timer, cleanup,onDelta });
      try {
        channel.postMessage(JSON.stringify({ type: "model", id, action, input }));
      } catch {
        clearTimeout(timer);
        unavailable();
      }
    });
  }

  return {
    onUsage(listener) { recordUsage = listener; },
    info(fresh = false) {
      if (!status || fresh) {
        const pending = call("info").catch((error) => {
          if (status === pending) status = undefined;
          throw error;
        });
        status = pending;
      }
      return status;
    },
    async configure(action, input) {
      const result = await call(action, input);
      if (action === "activate" || action === "disconnect" || action === "configureBalance") status = Promise.resolve(result);
      return result;
    },
    reply: ({onDelta,...input},signal) => call("reply", input,signal,onDelta),
    balance: (input) => call("balance", input),
    archive: (input) => call("archive", input),
  };
}
