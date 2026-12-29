import { diferencas, escolher, somar } from "./aprender.ts";
import type { Pedido, Resposta } from "./noAparelho.ts";

onmessage = ({ data }: MessageEvent<Pedido>) => {
  try {
    const aprendeu = data.ajuste.length ? somar(data.sabe, data.ajuste, data.fins) : data.sabe;
    postMessage({ ok: { aprendeu, escolha: escolher(data.atual, aprendeu, data.prova), diferencas: diferencas(data.atual, data.novos) } satisfies Resposta });
  } catch (e) { postMessage({ erro: (e as Error).message }); }
};
