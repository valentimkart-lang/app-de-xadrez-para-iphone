// Copia para public/motores os binários que vêm dos pacotes npm. Roda antes de dev e build.
import { copyFileSync, mkdirSync } from "node:fs";
const n = (p) => new URL(`../node_modules/${p}`, import.meta.url), d = new URL("../public/motores/", import.meta.url);
mkdirSync(d, { recursive: true });
for (const [de, para] of [
  ["stockfish/bin/stockfish-19-lite-single.js", "stockfish-19-lite-single.js"],
  ["stockfish/bin/stockfish-19-lite-single.wasm", "stockfish-19-lite-single.wasm"],
  ["maia3-js/models/maia3_5m.onnx", "maia3-5m.onnx"],
  ["onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", "ort.wasm"],
]) copyFileSync(n(de), new URL(para, d));
