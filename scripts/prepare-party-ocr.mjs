import { copyFile, mkdir } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const target = new URL("public/party-ocr/", root);
await mkdir(target, { recursive: true });
const files = {
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  "worker.min.js.LICENSE.txt": "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract-core-lstm.wasm.js":
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js":
    "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "core.LICENSE.txt": "tesseract.js-core/LICENSE",
  "eng.traineddata.gz":
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
};
await Promise.all(
  Object.entries(files).map(([name, source]) =>
    copyFile(new URL("node_modules/" + source, root), new URL(name, target)),
  ),
);
