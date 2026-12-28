import { signal } from "@preact/signals";
import { BASE } from "../motores/navegador.ts";

/** Lista gerada no build: caminho -> [hash, bytes, grupo]. Ver scripts/plugin-offline.ts. */
type Lista = Record<string, [hash: string, bytes: number, grupo: "nucleo" | "pesado"]>;
export type EstadoOffline = { fase: "verificando" | "baixando" | "pronto" | "erro" | "sem-suporte"; feito: number; total: number };
export const offline = signal<EstadoOffline>({ fase: "verificando", feito: 0, total: 0 });
export const versaoNova = signal<ServiceWorker | null>(null);

export const instalado = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
export const ehIphone = () => /iPhone|iPod/.test(navigator.userAgent);

export async function registrarServico() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) { offline.value = { fase: "sem-suporte", feito: 0, total: 0 }; return; }
  const tinhaControle = !!navigator.serviceWorker.controller;
  let recarregou = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (tinhaControle && !recarregou) { recarregou = true; location.reload(); } });
  try {
    const reg = await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE });
    const vigiar = () => { const w = reg.waiting; if (w && navigator.serviceWorker.controller) versaoNova.value = w; };
    vigiar();
    reg.addEventListener("updatefound", () => reg.installing?.addEventListener("statechange", vigiar));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
    await navigator.serviceWorker.ready;
    await conferir();
  } catch (e) { console.warn("serviço offline", e); offline.value = { ...offline.value, fase: "erro" }; }
}
export const atualizar = () => versaoNova.value?.postMessage("assumir");

const abrirCache = () => caches.open("roque");
const chave = (c: string, hash: string) => `${BASE}${c}?h=${hash}`;
async function pendentes(): Promise<{ faltam: [string, Lista[string]][]; total: number; tem: number }> {
  const lista: Lista = await (await fetch(`${BASE}arquivos.json`)).json(), cache = await abrirCache();
  const pesados = Object.entries(lista).filter(([, v]) => v[2] === "pesado"), faltam: typeof pesados = [];
  for (const x of pesados) if (!(await cache.match(chave(x[0], x[1][0])))) faltam.push(x);
  const soma = (l: typeof pesados) => l.reduce((s, [, v]) => s + v[1], 0);
  return { faltam, total: soma(pesados), tem: soma(pesados) - soma(faltam) };
}
export async function conferir() {
  const { faltam, total, tem } = await pendentes();
  offline.value = { fase: faltam.length ? "verificando" : "pronto", feito: tem, total };
}

let emCurso: Promise<void> | null = null;
/** Baixa a rede neural e o motor de execução. Se cair no meio, os arquivos prontos não são baixados de novo. */
export function baixarPesados(): Promise<void> {
  return (emCurso ??= (async () => {
    try {
      navigator.storage?.persist?.().catch(() => {});
      const { faltam, total, tem } = await pendentes(); let feito = tem;
      offline.value = { fase: "baixando", feito, total };
      const cache = await abrirCache();
      for (const [c, [hash, bytes]] of faltam) {
        const r = await fetch(`${BASE}${c}?baixar=${hash}`);
        if (!r.ok || !r.body) throw new Error(`${c}: ${r.status}`);
        const partes: BlobPart[] = [], leitor = r.body.getReader(); let n = 0, quadro = 0;
        for (;;) {
          const { done, value } = await leitor.read(); if (done) break;
          partes.push(value as BlobPart); n += value.length;
          if (performance.now() - quadro > 150) { quadro = performance.now(); offline.value = { fase: "baixando", feito: feito + n, total }; }
        }
        if (n !== bytes) throw new Error(`${c}: ${n} de ${bytes} bytes`);
        await cache.put(chave(c, hash), new Response(new Blob(partes), { headers: { "Content-Type": c.endsWith(".wasm") ? "application/wasm" : "application/octet-stream" } }));
        feito += bytes;
      }
      offline.value = { fase: "pronto", feito: total, total };
    } catch (e) { console.warn("download", e); offline.value = { ...offline.value, fase: "erro" }; } finally { emCurso = null; }
  })());
}
