/// <reference lib="webworker" />
import { Maia3 } from "maia3-js/web";
import { env } from "onnxruntime-web";
import type { PedidoMaia } from "./maia.ts";

let maia: Maia3 | null = null;
let carga: Promise<void> | null = null;

async function carregar(base: string) {
  const pegar = async (u: string) => {
    const r = await fetch(base + u);
    if (!r.ok) throw new Error(`não foi possível abrir ${u} (${r.status})`);
    return r.arrayBuffer();
  };
  const [wasm, modelo] = await Promise.all([pegar("motores/ort.wasm"), pegar("motores/maia3-5m.onnx")]);
  env.wasm.wasmBinary = wasm;
  // Uma linha só: threads exigiriam cabeçalhos que o GitHub Pages não envia, e aqueceriam mais o aparelho.
  maia = new Maia3({ modelBytes: modelo, numThreads: 1, topK: 0 });
  await maia.load();
  env.wasm.wasmBinary = undefined; // 15 MB que não servem mais depois de aberto
}

self.onmessage = async (ev: MessageEvent<{ id: number; tipo: "carregar" | "prever"; base: string; pedido?: PedidoMaia }>) => {
  const { id, tipo, base, pedido } = ev.data;
  try {
    await (carga ??= carregar(base));
    if (tipo === "carregar") return self.postMessage({ id, ok: true });
    const p = pedido!;
    const r = await maia!.predict({ fen: p.fen, priorFens: p.anteriores.slice(-7), selfElo: p.elo, oppoElo: p.eloAdversario });
    self.postMessage({ id, ok: { lances: [...r.moves], esperado: r.winProbability } });
  } catch (e) {
    if (!maia) carga = null;
    self.postMessage({ id, erro: e instanceof Error ? e.message : String(e) });
  }
};
