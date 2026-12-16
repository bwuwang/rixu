import {gunzipSync} from "fflate";

// The worker has only the embedded Chinese model and one normalized grayscale
// image. It is terminated and its memory released after every recognition.
async function recognize({data:{pixels,width,height,language}}) {
  try {
    const core=await TesseractCore({print:()=>{},printErr:()=>{}});
    core.FS.writeFile("/chi_sim.traineddata",language);
    const api=new core.TessBaseAPI();
    if(api.Init("/","chi_sim",core.OEM_LSTM_ONLY)!==0)throw Error();
    api.SetPageSegMode(core.PSM_SINGLE_BLOCK);
    const pos=core._malloc(pixels.length);
    core.HEAPU8.set(pixels,pos);
    api.SetImage(pos,width,height,1,width);
    api.SetSourceResolution(240);
    const text=api.GetUTF8Text();
    const confidence=api.MeanTextConf();
    api.End();
    core._free(pos);
    postMessage({text,confidence});
  } catch {postMessage({error:true});}
}

async function grayscale(file,signal){
  const image=await createImageBitmap(file);
  const canvas=document.createElement("canvas");
  try {
    signal.throwIfAborted();
    const scale=Math.min(2,1500/image.width,2450/image.height);
    const width=canvas.width=Math.round(image.width*scale),height=canvas.height=Math.round(image.height*scale);
    if(width<80||height<60)throw Error();
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.fillStyle="white";
    ctx.fillRect(0,0,width,height);
    ctx.drawImage(image,0,0,width,height);
    const {data}=ctx.getImageData(0,0,width,height);
    let sum=0;
    const pixels=new Uint8Array(width*height);
    for(let i=0;i<pixels.length;i++){
      const k=i*4;
      pixels[i]=(data[k]*3+data[k+1]*6+data[k+2])/10;
      sum+=pixels[i];
    }
    if(sum/pixels.length<112)for(let i=0;i<pixels.length;i++)pixels[i]=255-pixels[i];
    return {pixels,width,height};
  } finally {image.close();canvas.width=canvas.height=0;}
}

export async function readReceipt(file,signal){
  let raw;
  try {raw=await grayscale(file,signal);}
  catch {throw Error("图片无法读取，请选择清晰的 PNG、JPG 或 WebP 账单截图。");}
  const program=new Blob([__RIXU_OCR_ENGINE__,"\nself.onmessage=",recognize.toString(),";"],{type:"application/javascript"});
  const url=URL.createObjectURL(program);
  let worker,timeout,stop;
  try {
    signal.throwIfAborted();
    worker=new Worker(url);
    const source=atob(__RIXU_OCR_MODEL__),compressed=new Uint8Array(source.length);
    for(let i=0;i<source.length;i++)compressed[i]=source.charCodeAt(i);
    const language=gunzipSync(compressed);
    return await new Promise((resolve,reject)=>{
      stop=()=>reject(Error("已停止识别。"));
      const fail=()=>reject(Error("本机无法完成识别，请换一张清晰的账单截图或导入表格。"));
      timeout=setTimeout(fail,60000);
      signal.addEventListener("abort",stop,{once:true});
      worker.onerror=fail;
      worker.onmessage=({data})=>data.error?fail():resolve(data);
      worker.postMessage({...raw,language},[raw.pixels.buffer,language.buffer]);
    });
  } finally {
    clearTimeout(timeout);
    if(stop)signal.removeEventListener("abort",stop);
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}
