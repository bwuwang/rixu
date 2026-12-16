import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

export async function bundleExperience(entry="../public/experience.mjs",extra={}) {
  const packages = ["motion", "framer-motion", "motion-dom", "motion-utils"];
  const licenses = await Promise.all(packages.map((name) =>
    readFile(new URL(`../node_modules/${name}/LICENSE.md`, import.meta.url), "utf8")));
  const notices = await Promise.all(["marked","dompurify","fflate","xmlchars"].map(async name =>
    name + "\n" + await readFile(new URL(`../node_modules/${name}/LICENSE`, import.meta.url), "utf8")));
  const dep=(name,encoding)=>readFile(new URL("../node_modules/"+name,import.meta.url),encoding);
  const [engine,language,license]=await Promise.all([
    dep("tesseract.js-core/tesseract-core-lstm.wasm.js","utf8"),
    dep("@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz","base64"),
    dep("tesseract.js-core/LICENSE","utf8")
  ]);
  const attribution = ["Motion (MIT)", ...new Set(licenses.map(text => text.trim())), ...notices,
    "Tesseract.js Core and Chinese Simplified tessdata (Apache 2.0)",license]
    .join("\n\n").replace(/\*\//g,"* /").replace(/<\/script/gi,"<\\/script");
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(entry, import.meta.url))],
    ...extra,
    bundle: true,
    format: "iife",
    target: "chrome100",
    define:{__RIXU_OCR_ENGINE__:JSON.stringify(engine),__RIXU_OCR_MODEL__:JSON.stringify(language)},
    minify: true,
    write: false,
    banner: { js: `/*! ${attribution}\n*/` },
  });
  return outputFiles[0].text;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const output = new URL("../public/build/", import.meta.url);
  await mkdir(output, { recursive: true });
  await writeFile(new URL("experience.js", output), await bundleExperience(), "utf8");
}
