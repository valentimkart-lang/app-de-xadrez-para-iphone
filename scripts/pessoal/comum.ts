import { mkdirSync, readFileSync } from "node:fs";
import { Chess } from "chess.js";

/** Tudo que sai do chess.com fica aqui, fora do git: partidas, nome de usuário e análises. */
export const pasta = (id: string) => { const d = new URL(`../../.bots-cache/${id}/`, import.meta.url); mkdirSync(d, { recursive: true }); return d; };

export interface PartidaCrua { url: string; pgn: string; end_time: number; time_class: string; rules: string; time_control: string; white: { username: string; rating: number; result: string }; black: { username: string; rating: number; result: string } }
export interface Posicao {
  /** índice da partida, por data; as de índice 4, 9, 14... ficam só para a prova */
  g: number; i: number; fen: string; anteriores: string[]; lance: string;
  /** último lance de quem ele enfrenta e o anterior dele mesmo */
  veio: string | null; meu: string | null;
  /** ms no relógio antes de pensar e quanto gastou */
  resta: number; gastou: number; base: number;
}
export interface Avaliada extends Posicao { lances: string[]; cp: number[]; maia: number[][] }
export const deProva = (g: number) => g % 5 === 4;
/** Ratings da Maia (escala do Lichess) calculados para escolher o que melhor explica a pessoa. */
export const ELOS = [600, 800, 960, 1120];
export const NOS = 40_000;

const ms = (s: string) => s.split(":").reduce((a, x) => a * 60 + Number(x), 0) * 1000;
export function posicoes(partidas: PartidaCrua[], usuario: string): Posicao[] {
  const r: Posicao[] = [];
  [...partidas].sort((a, b) => a.end_time - b.end_time).forEach((x, g) => {
    const cor = x.white.username.toLowerCase() === usuario.toLowerCase() ? "w" : "b", c = new Chess(); c.loadPgn(x.pgn);
    const h = c.history({ verbose: true }), rel = c.getComments().map((m) => /\[%clk ([\d:.]+)\]/.exec(m.comment ?? "")?.[1]).map((t) => (t ? ms(t) : NaN));
    const [b, inc = 0] = x.time_control.split("+").map((v) => Number(v) * 1000), fens = [h[0]?.before, ...h.map((m) => m.after)];
    h.forEach((m, i) => {
      if (m.color !== cor) return;
      const resta = i >= 2 ? rel[i - 2] : b;
      r.push({ g, i, fen: m.before, anteriores: fens.slice(Math.max(0, i - 7), i), lance: m.lan, veio: h[i - 1]?.lan ?? null, meu: h[i - 2]?.lan ?? null, resta, gastou: Math.max(0, resta + inc - rel[i]), base: b });
    });
  });
  return r;
}
export const lerJson = <T,>(id: string, n: string): T => JSON.parse(readFileSync(new URL(n, pasta(id)), "utf8"));
