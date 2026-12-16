import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { bundleExperience } from "./build-experience.mjs";

const read = (path, encoding) => readFile(new URL(path, import.meta.url), encoding);
const android = process.argv[2] === "--android";
const [html, stylesheet, browser, domain, notes, assistant, preview, nativeModels, image, brand, font, fontLicense, experience, scenes, coast, cat] = await Promise.all([
  read("../public/index.html", "utf8"),
  read("../public/styles.css", "utf8"),
  read("../public/app.js", "utf8"),
  read("../src/domain.mjs", "utf8"),
  read("../src/notes.mjs", "utf8"),
  read("../src/assistant.mjs", "utf8"),
  read("../src/preview.mjs", "utf8"),
  android ? read("../src/android-models.mjs", "utf8") : "",
  read("../public/assets/daily-still-life.png"),
  read("../public/assets/rixu-icon.svg"),
  read("../public/assets/rixu-journal-medium.woff2"),
  read("../public/assets/rixu-journal-OFL.txt", "utf8"),
  bundleExperience(),
  read("../public/scenes.css", "utf8"),
  read("../public/assets/coast.webp"),
  read("../public/assets/cat.webp"),
]);

const brandUrl = `data:image/svg+xml;base64,${brand.toString("base64")}`;
const css = `/*! ${fontLicense} */\n` + (stylesheet + "\n" + scenes + "\n" + await read("../public/refine.css", "utf8") + "\n" + await read("../public/chat.css", "utf8") + "\n" + await read("../public/document-viewer.css", "utf8"))
  .replace("/assets/coast.webp", `data:image/webp;base64,${coast.toString("base64")}`)
  .replace("/assets/cat.webp", `data:image/webp;base64,${cat.toString("base64")}`)
  .replace("/assets/daily-still-life.png", `data:image/png;base64,${image.toString("base64")}`)
  .replace("/assets/rixu-icon.svg", brandUrl)
  .replace("/assets/rixu-journal-medium.woff2", `data:font/woff2;base64,${font.toString("base64")}`);
const business = [notes, await read("../src/focus.mjs","utf8"), await read("../src/bill-labels.mjs","utf8"), await read("../src/context.mjs","utf8"), await read("../src/agent-tools.mjs","utf8"), await read("../src/schedule-query.mjs","utf8"), await read("../src/finance.mjs","utf8"), domain, assistant, nativeModels, await read("../src/model-services.mjs","utf8"), preview].map((source) => source
  .replace(/^import\s+[\s\S]+?;\r?\n/gm, "").replace(/^export /gm, "")).join("\n");
const offline = `(() => {
  "use strict";
  const randomUUID = () => globalThis.crypto.randomUUID?.() ||
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
  ${business}
  ${android ? "window.rixuPreview = createPreviewApi({ modelGateway: createAndroidModelGateway(window.rixuNative) || {info:async()=>unavailableModels} });" : `
  const sample = new URLSearchParams(location.search).get("demo");
  window.rixuDemo = ["coast", "pulse", "paper"].includes(sample) ? sample : "";
  window.rixuPreview = createPreviewApi({ demo: window.rixuDemo });`}
})();`;

const output = android && process.argv[3] ? pathToFileURL(resolve(process.argv[3]))
  : new URL(android ? "../android/app/build/generated/rixuAssets/index.html" : "../preview/index.html", import.meta.url);
const scripts = [offline, experience, browser].map((source) => `\n${source.replace(/\r\n?/g, "\n")}\n`);
const hashes = scripts.map((source) => `'sha256-${createHash("sha256").update(source).digest("base64")}'`).join(" ");
const policy = `default-src 'none'; frame-src 'self'${android?"":" https:"}; img-src data: blob:; worker-src blob:; font-src data:; style-src 'unsafe-inline'; script-src 'wasm-unsafe-eval' ${hashes}; base-uri 'none'; form-action 'none'`;
const content = html
  .replace("/assets/rixu-icon.svg", brandUrl)
  .replace('<html lang="zh-CN">', android ? '<html lang="zh-CN" data-platform="android">' : '<html lang="zh-CN">')
  .replace('  <meta charset="utf-8">', `  <meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${policy}">`)
  .replace('<link rel="stylesheet" href="/styles.css">', () => `<style>\n${css}\n</style>`)
  .replace('  <link rel="stylesheet" href="/scenes.css">', "")
  .replace('  <link rel="stylesheet" href="/refine.css">', "")
  .replace('  <link rel="stylesheet" href="/chat.css">', "")
  .replace('  <link rel="stylesheet" href="/document-viewer.css">', "")
  .replace(/^\s*<script src="\/(?:build\/experience|app)\.js" defer><\/script>/gm, "")
  .replace("</body>", () => scripts.map((source) => `<script>${source}</script>\n`).join("") + "</body>");
await mkdir(new URL("./", output), { recursive: true });
await writeFile(output, content, "utf8");
console.log(`${android ? "安卓离线资源" : "独立体验版"} ${fileURLToPath(output)}`);
