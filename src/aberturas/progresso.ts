/** Regras de desbloqueio e conclusão. Nada aqui toca na pontuação da aba Puzzles. */
import type { PerfilJogador } from "../puzzles/puzzles.ts";
import type { ItemTrilha } from "./tipos.ts";

export const POR_RODADA = 10, MINIMO = 8;
export interface Rodada {
  ids: string[];
  /** quantos já tiveram a primeira tentativa */
  n: number;
  acertos: number;
  /** errados na primeira tentativa, que voltam no fim */
  voltam: string[];
}
export interface Progresso {
  /** onde a aula parou; null = no começo */
  aula: { linha: string; passo: number } | null;
  vistas: string[];
  fila: string[] | null; feitas: string[];
  rodada: Rodada | null; usados: string[]; melhor: number; aprovado: boolean;
  concluidaEm?: number;
}
export interface Estudo { pontos: number; por: Record<string, Progresso> }
export const ZERO: Progresso = { aula: null, vistas: [], fila: null, feitas: [], rodada: null, usados: [], melhor: 0, aprovado: false };

export const estudo = (p: PerfilJogador): Estudo => p.aberturas ?? { pontos: 0, por: {} };
export const progresso = (p: PerfilJogador, id: string): Progresso => ({ ...ZERO, ...estudo(p).por[id] });

export interface Falta { aula: number; memoria: number; tatica: boolean }
export const falta = (g: Progresso, linhas: string[]): Falta => ({
  aula: linhas.filter((l) => !g.vistas.includes(l)).length, memoria: linhas.filter((l) => !g.feitas.includes(l)).length, tatica: !g.aprovado,
});
export const completa = (g: Progresso, linhas: string[]) => { const f = falta(g, linhas); return !f.aula && !f.memoria && !f.tatica; };
export const liberada = (p: PerfilJogador, trilha: ItemTrilha[], i: number) => i === 0 || !!progresso(p, trilha[i].id).concluidaEm || !!progresso(p, trilha[i - 1].id).concluidaEm;

const lista = (v: string[]) => v.length < 2 ? v.join("") : `${v.slice(0, -1).join(", ")} e ${v.at(-1)}`;
export function faltaPorExtenso(g: Progresso, linhas: string[]): string {
  const f = falta(g, linhas), l = (n: number) => `${n} ${n === 1 ? "linha" : "linhas"}`;
  return lista([f.aula && `ver ${l(f.aula)} na aula`, f.memoria && `jogar ${l(f.memoria)} de memória`, f.tatica && `acertar ${MINIMO} de ${POR_RODADA} puzzles`].filter((x): x is string => !!x));
}

/** Aplica a mudança e marca a conclusão, se for a hora. Uma abertura concluída nunca volta a ser bloqueada. */
export function mudar(p: PerfilJogador, id: string, linhas: string[], m: Partial<Progresso>, pontos = 0): PerfilJogador {
  const e = estudo(p), g = { ...progresso(p, id), ...m };
  if (!g.concluidaEm && completa(g, linhas)) g.concluidaEm = Date.now();
  return { ...p, aberturas: { pontos: e.pontos + pontos, por: { ...e.por, [id]: g } } };
}
export const refazer = (p: PerfilJogador, id: string, linhas: string[]) => { const { concluidaEm, melhor, usados } = progresso(p, id); return mudar(p, id, linhas, { ...ZERO, concluidaEm, melhor, usados }); };

export const PONTOS_LINHA = 20, PONTOS_PUZZLE = 10;
/** Linha com erro ou dica vai para o fim da fila; sem nenhum dos dois, está feita. */
export function terminarLinha(p: PerfilJogador, id: string, linhas: string[], linha: string, limpo: boolean): PerfilJogador {
  const g = progresso(p, id), fila = (g.fila ?? linhas).filter((x) => x !== linha), nova = limpo && !g.feitas.includes(linha);
  return mudar(p, id, linhas, { fila: limpo ? fila : [...fila, linha], feitas: nova ? [...g.feitas, linha] : g.feitas }, nova ? PONTOS_LINHA : 0);
}

/** Um puzzle de cada faixa de dificuldade, do mais fácil ao mais difícil, evitando os já usados. `base` vem em ordem de rating. */
export function sortearRodada<T extends { id: string }>(base: T[], usados: string[], rnd = Math.random): { ids: string[]; usados: string[] } {
  const ids: string[] = []; let u = usados;
  for (let k = 0; k < POR_RODADA; k++) {
    const faixa = base.slice(Math.floor(k * base.length / POR_RODADA), Math.floor((k + 1) * base.length / POR_RODADA)); let livres = faixa.filter((z) => !u.includes(z.id));
    if (!livres.length) { u = u.filter((x) => !faixa.some((z) => z.id === x)); livres = faixa; }
    ids.push(livres[Math.floor(rnd() * livres.length)].id);
  }
  return { ids, usados: [...u, ...ids] };
}
export const abrirRodada = (p: PerfilJogador, id: string, linhas: string[], base: { id: string }[]) => {
  const s = sortearRodada(base, progresso(p, id).usados); return mudar(p, id, linhas, { rodada: { ids: s.ids, n: 0, acertos: 0, voltam: [] }, usados: s.usados });
};
/** Só a primeira tentativa conta. O errado volta no fim até sair sem erro. */
export function terminarPuzzle(p: PerfilJogador, id: string, linhas: string[], limpo: boolean): PerfilJogador {
  const g = progresso(p, id), r = g.rodada!;
  if (r.n < r.ids.length) return mudar(p, id, linhas, { rodada: { ...r, n: r.n + 1, acertos: r.acertos + (limpo ? 1 : 0), voltam: limpo ? r.voltam : [...r.voltam, r.ids[r.n]] } }, limpo ? PONTOS_PUZZLE : 0);
  const [z, ...resto] = r.voltam; return mudar(p, id, linhas, { rodada: { ...r, voltam: limpo ? resto : [...resto, z] } });
}
export const daVez = (r: Rodada): string | null => r.n < r.ids.length ? r.ids[r.n] : r.voltam[0] ?? null;
export const fecharRodada = (p: PerfilJogador, id: string, linhas: string[]) => {
  const g = progresso(p, id), a = g.rodada!.acertos; return mudar(p, id, linhas, { rodada: null, melhor: Math.max(g.melhor, a), aprovado: g.aprovado || a >= MINIMO });
};
