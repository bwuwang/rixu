import { AppError } from "./domain.mjs";

const MAX_INPUT=2*1024*1024, MAX_TEXT=4000;
const invalid=()=>new AppError("供应商的流式回复不完整或格式有误，请重试。",502);
export async function readCompletionStream(body, onDelta) {
  if(!body?.getReader) throw invalid();
  const reader=body.getReader(), decoder=new TextDecoder();
  let buffer="", chunks=[], bytes=0, text="", usage, terminal=false, finished=false;
  const flush=()=>{
    if(!chunks.length||terminal){chunks=[];return;}
    const data=chunks.join("\n");chunks=[];
    if(data.trim()==="[DONE]"){terminal=true;return;}
    let result;
    try { result=JSON.parse(data); } catch { throw invalid(); }
    if(!result||result.error) throw invalid();
    if(result.usage&&typeof result.usage==="object")usage=result.usage;
    const choice=result.choices?.find?.(v=>(v.index??0)===0);
    if(!choice)return;
    if(choice.finish_reason==="content_filter"||choice.finish_reason==="tool_calls"||choice.delta?.tool_calls?.length||choice.delta?.function_call)throw invalid();
    const word=choice.delta?.content;
    if(typeof word==="string"&&word&&text.length<MAX_TEXT){
      const part=word.slice(0,MAX_TEXT-text.length);text+=part;onDelta?.(part);
    }
    if(typeof choice.finish_reason==="string"&&choice.finish_reason)finished=true;
  };
  const scan=final=>{
    let pos=0;
    for(let i=0;i<buffer.length;i++){
      if(buffer[i]!=="\n"&&buffer[i]!=="\r")continue;
      if(buffer[i]==="\r"&&i===buffer.length-1&&!final)break;
      const line=buffer.slice(pos,i);
      if(buffer[i]==="\r"&&buffer[i+1]==="\n")i++;
      pos=i+1;
      if(!line)flush();
      else if(line.startsWith("data:"))chunks.push(line.slice(5).replace(/^ /,""));
      if(terminal)break;
    }
    buffer=buffer.slice(pos);
  };
  try {
    while(!terminal){
      const data=await reader.read();
      if(data.done){
        buffer+=decoder.decode();scan(true);
        break;
      }
      bytes+=data.value.byteLength;
      if(bytes>MAX_INPUT)throw invalid();
      buffer+=decoder.decode(data.value,{stream:true});scan(false);
    }
    if((!terminal&&!finished)||!text.trim())throw invalid();
    return {choices:[{message:{content:text}}],usage};
  } finally {
    void reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
