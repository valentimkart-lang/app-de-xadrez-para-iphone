import { Chess } from "chess.js";
import { FEN_INICIAL } from "../../nucleo/partida.ts";
import type { Cor } from "../../nucleo/tipos.ts";

/** Uma partida como a API pública do chess.com devolve. */
export interface PartidaCrua {
  url: string; pgn: string; end_time: number; time_class: string; rules: string; time_control: string;
  white: { username: string; rating: number; result: string }; black: { username: string; rating: number; result: string };
}
/** Um lance da pessoa, com o que ela via e quanto pensou. */
export interface Lance {
  /** endereço e fim da partida (segundos) */
  jogo: string; quando: number;
  /** meio-lance, contado do zero */
  i: number; fen: string; anteriores: string[]; lance: string;
  /** último lance do adversário e o anterior da própria pessoa */
  veio: string | null; meu: string | null;
  /** ms no relógio antes de pensar, quanto gastou e com quanto a partida começou */
  resta: number; gastou: number; base: number;
}
export const corDe = (x: PartidaCrua, usuario: string): Cor | null => {
  const u = usuario.trim().toLowerCase();
  return x.white.username.toLowerCase() === u ? "w" : x.black.username.toLowerCase() === u ? "b" : null;
};
/** Ritmos com que o bot aprende: um tipo ("rapid") ou um tempo exato ("300"). Cada perfil pode ter os seus. */
export const RITMOS = ["rapid"];
/** O bot é treinado no xadrez normal, desde a posição inicial. */
export const serve = (x: PartidaCrua, ritmos: string[] = RITMOS) => (ritmos.includes(x.time_class) || ritmos.includes(x.time_control)) && x.rules === "chess" && !!x.pgn && !/\[(SetUp|FEN) "/.test(x.pgn);

const ms = (s: string) => s.split(":").reduce((a, x) => a * 60 + Number(x), 0) * 1000;
export function lancesDe(x: PartidaCrua, usuario: string): Lance[] {
  const cor = corDe(x, usuario), c = new Chess(); c.loadPgn(x.pgn);
  const h = c.history({ verbose: true }), relogio = c.getComments().map((m) => /\[%clk ([\d:.]+)\]/.exec(m.comment ?? "")?.[1]).map((t) => (t ? ms(t) : NaN));
  const [base, inc = 0] = x.time_control.split("+").map((v) => Number(v) * 1000), fens = [h[0]?.before ?? FEN_INICIAL, ...h.map((m) => m.after)], r: Lance[] = [];
  h.forEach((m, i) => {
    if (m.color !== cor) return;
    const resta = i >= 2 ? relogio[i - 2] : base;
    r.push({ jogo: x.url, quando: x.end_time, i, fen: m.before, anteriores: fens.slice(Math.max(0, i - 7), i), lance: m.lan, veio: h[i - 1]?.lan ?? null, meu: h[i - 2]?.lan ?? null, resta, gastou: Math.max(0, resta + inc - relogio[i]), base });
  });
  return r;
}
