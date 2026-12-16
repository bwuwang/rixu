// rixu-native-visual-preview: 2026-12-13
import { bundleExperience } from "./build-experience.mjs";
import { mkdir,writeFile,copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname,resolve } from "node:path";
const dest=resolve(process.argv[2]||"tmp/native/index.html");
const code=(await bundleExperience("../mobile/main.mjs",{plugins:[{name:"uuid",setup(b){
 b.onResolve({filter:/^node:crypto$/},()=>({path:"crypto",namespace:"mobile"}));
 b.onLoad({filter:/.*/,namespace:"mobile"},()=>({contents:"export const randomUUID=()=>globalThis.crypto.randomUUID()"}));
}}]})).replace(/<\/script/gi,"<\\/script").replace(/\r\n?/g,"\n");
const digest=createHash("sha256").update(code).digest("base64");
await mkdir(dirname(dest),{recursive:true});
// The origin and IndexedDB name stay unchanged. This document is a private
// script host only. No visual HTML, network access, page routes or frames.
await writeFile(dest,`<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}' 'wasm-unsafe-eval'; worker-src blob:; img-src blob: data:; form-action 'none'; base-uri 'none'"><script>${code}</script>`);
for(const name of ["coast.webp","cat.webp"])await copyFile(new URL("../public/assets/"+name,import.meta.url),resolve(dirname(dest),name));
