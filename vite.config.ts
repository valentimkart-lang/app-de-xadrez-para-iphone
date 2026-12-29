import preact from "@preact/preset-vite";
import { defineConfig } from "vite";
import { pluginOffline } from "./scripts/plugin-offline.ts";
import { pluginTeste } from "./scripts/plugin-teste.ts";

export default defineConfig({
  base: process.env.BASE ?? "./",
  plugins: [preact(), pluginTeste(), pluginOffline()],
  // A entrada "wasm" do onnxruntime é bem menor que a padrão, que traz também a de GPU.
  resolve: { alias: [{ find: /^onnxruntime-web$/, replacement: "onnxruntime-web/wasm" }] },
  worker: { format: "es" },
  build: { target: "safari16", assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  test: { include: ["testes/**/*.test.ts"], exclude: ["testes/e2e/**"] },
} as Parameters<typeof defineConfig>[0]);
