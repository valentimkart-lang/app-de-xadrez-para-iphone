/** Atualização de um bot do app no próprio iPhone: guarda o que já aprendeu, as versões e a análise pela metade. */
import { apagar, guardar, ler, listar } from "../../dados/banco.ts";
import type { Motores, PerfilBot, VersaoBot } from "../tipos.ts";
import type { Dado, Desistencia, Diferenca, Escolha, Jogador } from "./aprender.ts";
import { avaliarFinal, avaliarLance, largou } from "./avaliar.ts";
import { lancesDe, type PartidaCrua } from "./partidas.ts";

export interface EmUso { id: string; versao: string; jogador: Jogador }
interface Aprendizado { id: string; /** fim da última partida conhecida */ visto: number; /** partidas novas já recebidas neste aparelho */ contador: number; jogador: Jogador; prova: Dado[] }
interface Analise { id: string; feitas: Record<string, { dados: Dado[]; fim: Desistencia | null }> }
export interface VersaoLocal extends VersaoBot { jogador: Jogador }
export interface Resultado extends Escolha { usadas: number; reservadas: number; diferencas: Diferenca[] }

/** Mais do que isto de uma vez esquenta o aparelho; o resto fica para o próximo toque. */
export const LOTE = 30;
const LOCAIS = 5;
const json = async <T,>(caminho: string): Promise<T> => { const r = await fetch(`./${caminho}`); if (!r.ok) throw new Error("O arquivo do bot não carregou. Abra o app com internet uma vez."); return r.json() as Promise<T>; };

/** O que o bot já sabe: o que veio no app ou, se for mais novo, o que este aparelho somou. */
export async function aprendizadoDe(b: PerfilBot): Promise<Aprendizado> {
  const meu = await ler<Aprendizado>("bots", `aprendizado:${b.id}`), { visto, ...jogador } = await json<Jogador & { visto: number }>(b.aprendizado!);
  return meu && meu.visto > visto ? meu : { id: `aprendizado:${b.id}`, visto, contador: 0, jogador, prova: [] };
}
export const versoesLocais = async (b: PerfilBot) => (await listar<VersaoLocal>("bots")).filter((v) => v.id.startsWith(`versao:${b.id}:`)).sort((x, y) => (x.id < y.id ? 1 : -1));
/** Liga uma versão. `null` volta para a que veio no app. */
export async function usarVersao(b: PerfilBot, v: VersaoBot | VersaoLocal | null): Promise<EmUso | null> {
  const id = `uso:${b.id}`;
  if (!v || (!("jogador" in v) && !v.arquivo)) { await apagar("bots", id); return null; }
  const uso: EmUso = { id, versao: v.id, jogador: "jogador" in v ? v.jogador : await json<Jogador>(v.arquivo!) };
  await guardar("bots", uso); return uso;
}

/** Analisa as partidas uma a uma e guarda cada uma pronta: se o app fechar, continua dali. */
export async function analisarNovas(b: PerfilBot, xs: PartidaCrua[], usuario: string, m: Motores, aoAndar: (feitos: number, total: number) => void, sinal: AbortSignal) {
  const id = `analise:${b.id}`, a = (await ler<Analise>("bots", id)) ?? { id, feitas: {} }, por = xs.map((x) => lancesDe(x, usuario)), total = por.reduce((n, v) => n + v.length, 0); let feitos = 0;
  await m.maia().carregar();
  for (const [i, x] of xs.entries()) {
    if (!a.feitas[x.url]) {
      const dados: Dado[] = [];
      for (const p of por[i]) {
        sinal.throwIfAborted(); const t = performance.now(); dados.push(await avaliarLance(p, m, sinal, b.modelo!.elo)); aoAndar(feitos + dados.length, total);
        await new Promise((ok) => setTimeout(ok, Math.min(150, (performance.now() - t) * 0.25))); // folga para não esquentar
      }
      a.feitas[x.url] = { dados, fim: largou(x, usuario) ? await avaliarFinal(x, usuario, m, sinal) : null };
      sinal.throwIfAborted(); await guardar("bots", a);
    }
    feitos += por[i].length; aoAndar(feitos, total);
  }
  return xs.map((x) => a.feitas[x.url]);
}

export interface Pedido { sabe: Jogador; atual: Jogador; ajuste: Dado[]; fins: Desistencia[]; prova: Dado[]; novos: Dado[] }
export interface Resposta { aprendeu: Jogador; escolha: Escolha; diferencas: Diferenca[] }
/** A conta pesada roda fora da tela. */
const calcular = (p: Pedido) => new Promise<Resposta>((ok, nao) => {
  const w = new Worker(new URL("./aprender.worker.ts", import.meta.url), { type: "module" });
  w.onmessage = ({ data }) => { w.terminate(); if (data.erro) nao(new Error(data.erro)); else ok(data.ok); };
  w.onerror = (e) => { e.preventDefault(); w.terminate(); nao(new Error(e.message || "o cálculo falhou")); };
  w.postMessage(p);
});

/** Soma as partidas, prova a versão nova nas reservadas e só troca se for melhor. `b` já vem com a versão em uso. */
export async function atualizarBot(b: PerfilBot, xs: PartidaCrua[], prontas: { dados: Dado[]; fim: Desistencia | null }[]): Promise<Resultado> {
  const a = await aprendizadoDe(b), reservada = (i: number) => (a.contador + i) % 3 === 1, ajuste = prontas.filter((_, i) => !reservada(i)), prova = [...a.prova, ...prontas.filter((_, i) => reservada(i)).flatMap((x) => x.dados)];
  const r = await calcular({ sabe: a.jogador, atual: { modelo: b.modelo!, repertorio: b.repertorio! }, ajuste: ajuste.flatMap((x) => x.dados), fins: ajuste.flatMap((x) => (x.fim ? [x.fim] : [])), prova, novos: prontas.flatMap((x) => x.dados) });
  if (r.escolha.muda !== "nada") {
    const agora = new Date(), n = r.aprendeu.modelo.memoria!.partidas, v: VersaoLocal = { id: `versao:${b.id}:${agora.toISOString()}`, nome: `Atualizada em ${agora.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`, nota: `Neste iPhone. ${r.escolha.muda === "tudo" ? `Aprendeu com ${n} partidas` : `Tempo e desistências de ${n} partidas`}`, jogador: r.escolha.jogador };
    await guardar("bots", v); await usarVersao(b, v);
    for (const velha of (await versoesLocais(b)).slice(LOCAIS)) await apagar("bots", velha.id);
  }
  // Por último: se algo falhar antes, as partidas continuam contando como novas.
  const sabe: Aprendizado = { ...a, visto: Math.max(...xs.map((x) => x.end_time)), contador: a.contador + xs.length, jogador: r.aprendeu, prova };
  await guardar("bots", sabe);
  await apagar("bots", `analise:${b.id}`);
  return { ...r.escolha, usadas: ajuste.length, reservadas: xs.length - ajuste.length, diferencas: r.diferencas };
}
