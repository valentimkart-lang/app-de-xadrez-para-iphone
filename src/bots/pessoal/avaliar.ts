import { Chess } from "chess.js";
import type { Motores } from "../tipos.ts";
import { type Dado, type Desistencia, ELO, NOS } from "./aprender.ts";
import { corDe, type Lance, type PartidaCrua } from "./partidas.ts";

/** Pergunta aos motores sobre todos os lances possíveis numa posição em que a pessoa jogou. */
export async function avaliarLance(p: Lance, m: Motores, sinal?: AbortSignal, elo = ELO): Promise<Dado> {
  const lances = new Chess(p.fen).moves({ verbose: true }).map((x) => x.lan);
  const [previsto, analise] = await Promise.all([m.maia().prever({ fen: p.fen, anteriores: p.anteriores, elo, eloAdversario: elo }), m.stockfish().analisar({ fen: p.fen, nos: NOS, multipv: lances.length, sinal })]);
  const maia = new Map(previsto.lances), cp = new Map(analise.linhas.map((l) => [l.pv[0], l.cp])), pior = Math.min(...cp.values());
  return { ...p, lances, cp: lances.map((u) => cp.get(u) ?? pior), maia: lances.map((u) => Number((maia.get(u) ?? 0).toPrecision(4))) };
}
export const largou = (x: PartidaCrua, usuario: string) => (corDe(x, usuario) === "w" ? x.white : x.black).result === "resigned";
/** Avaliação, para a pessoa, da posição em que ela largou a partida. */
export async function avaliarFinal(x: PartidaCrua, usuario: string, m: Motores, sinal?: AbortSignal): Promise<Desistencia> {
  const c = new Chess(); c.loadPgn(x.pgn);
  const { linhas } = await m.stockfish().analisar({ fen: c.fen(), nos: NOS, sinal });
  return { jogo: x.url, cp: linhas[0].cp * (c.turn() === corDe(x, usuario) ? 1 : -1) };
}
