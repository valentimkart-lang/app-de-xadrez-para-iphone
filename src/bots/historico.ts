import type { EstadoPartida } from "../nucleo/tipos.ts";
import { outra } from "../nucleo/tipos.ts";

export interface Quem { id: string; nome: string; /** só existe um perfil no aparelho: tudo que foi jogado aqui é dele */ unico: boolean }
/** Partidas antigas não guardavam o perfil; nelas vale o nome. */
const minha = (p: EstadoPartida, q: Quem) => p.modo === "bot" && !!p.humano && (p.perfil ? p.perfil === q.id : q.unico || p.jogadores[p.humano].nome === q.nome);
const rival = (p: EstadoPartida) => p.jogadores[outra(p.humano!)];
const idDo = (p: EstadoPartida) => rival(p).bot ?? "generico";

export function placar(ps: EstadoPartida[], bot: string, q: Quem): { vitorias: number; empates: number; derrotas: number } {
  const r = { vitorias: 0, empates: 0, derrotas: 0 };
  for (const p of ps) if (p.resultado && minha(p, q) && idDo(p) === bot) r[!p.resultado.vencedor ? "empates" : p.resultado.vencedor === p.humano ? "vitorias" : "derrotas"]++;
  return r;
}
/** O adversário mais recente que ainda existe no app, com o rating daquela partida. */
export function ultimoAdversario(ps: EstadoPartida[], q: Quem, existe: (id: string) => boolean): { id: string; rating?: number } | null {
  const p = ps.filter((x) => minha(x, q) && x.lances.length && existe(idDo(x))).sort((a, b) => b.criadaEm - a.criadaEm)[0];
  return p ? { id: idDo(p), rating: rival(p).rating } : null;
}
