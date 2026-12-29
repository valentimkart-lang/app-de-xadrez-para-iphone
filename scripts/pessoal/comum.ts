import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Dado, Desistencia } from "../../src/bots/pessoal/aprender.ts";
import type { PartidaCrua } from "../../src/bots/pessoal/partidas.ts";

/** Tudo que sai do chess.com fica aqui, fora do git: partidas, nome de usuário e análises. */
export const pasta = (id: string) => { const d = new URL(`../../.bots-cache/${id}/`, import.meta.url); mkdirSync(d, { recursive: true }); return d; };
export const lerJson = <T,>(id: string, n: string): T => JSON.parse(readFileSync(new URL(n, pasta(id)), "utf8"));
export const tem = (id: string, n: string) => existsSync(new URL(n, pasta(id)));
export const gravar = (id: string, n: string, v: unknown) => writeFileSync(new URL(n, pasta(id)), JSON.stringify(v));
export const linhas = (id: string, n: string): any[] => { const r: any[] = []; for (let k = 0; k < 16; k++) { const f = new URL(`${n}-${k}.jsonl`, pasta(id)); if (existsSync(f)) for (const l of readFileSync(f, "utf8").split("\n")) if (l) r.push(JSON.parse(l)); } return r; };

export const partidas = (id: string) => lerJson<PartidaCrua[]>(id, "partidas.json").sort((a, b) => a.end_time - b.end_time);
/** Partidas que só servem para a prova. A escolha é feita ao baixar, antes de qualquer análise, e não muda mais. */
export const reserva = (id: string) => new Set(lerJson<string[]>(id, "reserva.json"));

/** Lances já analisados, com o endereço e a data da partida. A análise antiga guardava quatro níveis da Maia; vale o de 960. */
export function dados(id: string): Dado[] {
  const quando = new Map(partidas(id).map((x) => [x.url, x.end_time])), r = new Map<string, Dado>();
  for (const p of linhas(id, "avaliadas")) { const jogo = p.chave.split("#")[0]; if (quando.has(jogo)) r.set(p.chave, { ...p, jogo, quando: quando.get(jogo)!, maia: Array.isArray(p.maia[0]) ? p.maia[2] : p.maia }); }
  return [...r.values()].sort((a, b) => a.quando - b.quando || a.i - b.i);
}
export const desistencias = (id: string): Desistencia[] => { const urls = new Set(partidas(id).map((x) => x.url)); return linhas(id, "finais").filter((x) => urls.has(x.jogo)); };
