/** Plugin do Vite: lista os arquivos do build com hash e escreve o service worker. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { Plugin } from "vite";

export function pluginOffline(): Plugin {
  let dir = "dist";
  return {
    name: "roque-offline", apply: "build",
    configResolved(c) { dir = c.build.outDir; },
    // O onnxruntime aponta para o próprio .wasm; o app usa a cópia de motores/, então a segunda sai do pacote.
    generateBundle(_, pacote) { for (const n of Object.keys(pacote)) if (/ort-wasm.*\.wasm$/.test(n)) delete pacote[n]; },
    closeBundle: { sequential: true, order: "post", handler() {
      const todos = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? todos(p) : [p]; });
      const lista: Record<string, [string, number, string]> = {};
      for (const p of todos(dir).sort()) {
        const c = relative(dir, p);
        if (["sw.js", "arquivos.json", ".nojekyll"].includes(c) || c.endsWith(".map")) continue;
        const b = readFileSync(p);
        lista[c] = [createHash("sha256").update(b).digest("hex").slice(0, 12), b.length, /\.onnx$|ort\.wasm$/.test(c) ? "pesado" : "nucleo"];
      }
      lista["arquivos.json"] = [createHash("sha256").update(JSON.stringify(lista)).digest("hex").slice(0, 12), 0, "nucleo"];
      writeFileSync(join(dir, "arquivos.json"), JSON.stringify(lista));
      writeFileSync(join(dir, ".nojekyll"), "");
      writeFileSync(join(dir, "sw.js"), readFileSync(new URL("./sw.js", import.meta.url), "utf8").replace("__LISTA__", JSON.stringify(lista)).replace("__CASA__", process.env.VITE_TESTE === "1" ? "roque-teste" : "roque"));
    } },
  };
}
