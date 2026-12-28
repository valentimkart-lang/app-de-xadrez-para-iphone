import type { Maia, PedidoMaia, PrevisaoMaia } from "./maia.ts";
import { Cancelado, MotorUci } from "./uci.ts";

export const BASE = new URL(import.meta.env.BASE_URL, location.href).href;

function criarStockfish(): MotorUci {
  const w = new Worker(`${BASE}motores/stockfish-19-lite-single.js`);
  return new MotorUci({
    enviar: (l) => w.postMessage(l),
    aoReceber: (f) => { w.onmessage = (e) => String(e.data).split("\n").forEach((l) => l && f(l)); },
    aoFalhar: (f) => { w.onerror = (e) => { e.preventDefault(); stockfish.descartar(); f(new Error(`Stockfish: ${e.message || "falhou ao abrir"}`)); }; },
    encerrar: () => w.terminate(),
  });
}

function criarMaia(): Maia {
  const w = new Worker(new URL("./maia.worker.ts", import.meta.url), { type: "module" });
  const espera = new Map<number, { ok(v: unknown): void; nao(e: Error): void }>();
  let n = 0;
  const falhar = (e: Error) => { espera.forEach((x) => x.nao(e)); espera.clear(); };
  w.onmessage = ({ data }) => { const x = espera.get(data.id); espera.delete(data.id); if (data.erro) x?.nao(new Error(data.erro)); else x?.ok(data.ok); };
  w.onerror = (e) => { e.preventDefault(); maia.descartar(); falhar(new Error(`Maia: ${e.message || "falhou ao abrir"}`)); };
  const pedir = <T,>(tipo: string, pedido?: PedidoMaia) => new Promise<T>((ok, nao) => { espera.set(++n, { ok: ok as (v: unknown) => void, nao }); w.postMessage({ id: n, tipo, base: BASE, pedido }); });
  return { carregar: () => pedir<void>("carregar"), prever: (p) => pedir<PrevisaoMaia>("prever", p), encerrar: () => { w.terminate(); falhar(new Cancelado()); } };
}

/** Um motor por vez, compartilhado; some da memória quando ninguém usa. */
function compartilhado<T extends { encerrar(): void }>(criar: () => T) {
  let atual: T | null = null, timer = 0;
  return {
    pegar(): T { clearTimeout(timer); return (atual ??= criar()); },
    descartar() { clearTimeout(timer); const a = atual; atual = null; a?.encerrar(); },
    liberar(ms = 45_000) { clearTimeout(timer); timer = window.setTimeout(() => { atual?.encerrar(); atual = null; }, ms); },
  };
}
export const stockfish = compartilhado(criarStockfish);
export const maia = compartilhado(criarMaia);
export const motores = { stockfish: () => stockfish.pegar(), maia: () => maia.pegar() };
