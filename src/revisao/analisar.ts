import { Chess } from "chess.js";
import { MATE, type MotorUci } from "../motores/uci.ts";
import type { EstadoPartida } from "../nucleo/tipos.ts";
import type { AnalisePosicao } from "./tipos.ts";

export interface OpcoesAnalise {
  nos: number;
  aoProgredir?(feitas: number, total: number): void;
  sinal?: AbortSignal;
  /** espera entre posições: folga para o aparelho não esquentar */
  folga?(ms: number): Promise<void>;
  /** posições já analisadas numa tentativa anterior */
  prontas?: AnalisePosicao[];
}

export async function analisarPosicao(motor: MotorUci, fen: string, nos: number, sinal?: AbortSignal): Promise<AnalisePosicao> {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { cp: -MATE, mate: null, melhor: null, pv: [], segundo: null };
  if (c.isStalemate() || c.isInsufficientMaterial()) return { cp: 0, mate: null, melhor: null, pv: [], segundo: null };
  const { linhas } = await motor.analisar({ fen, nos, multipv: 2, sinal });
  const [a, b] = linhas;
  return { cp: a.cp, mate: a.mate, melhor: a.pv[0], pv: a.pv.slice(0, 8), segundo: b?.cp ?? null };
}

export async function analisarPartida(p: EstadoPartida, motor: MotorUci, o: OpcoesAnalise): Promise<AnalisePosicao[]> {
  const fens = [p.fenInicial, ...p.lances.map((l) => l.fen)], r = o.prontas ?? [];
  const empate = p.resultado && p.resultado.vencedor == null && ["repeticao", "50lances", "material", "afogamento"].includes(p.resultado.motivo);
  for (let i = r.length; i < fens.length; i++) {
    o.sinal?.throwIfAborted();
    const t = performance.now();
    r.push(empate && i === fens.length - 1 ? { cp: 0, mate: null, melhor: null, pv: [], segundo: null } : await analisarPosicao(motor, fens[i], o.nos, o.sinal));
    o.aoProgredir?.(i + 1, fens.length);
    await o.folga?.(performance.now() - t);
  }
  return r;
}
