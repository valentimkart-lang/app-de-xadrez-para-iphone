import { Chess } from "chess.js";

const LETRA: Record<string, string> = { N: "C", B: "B", R: "T", Q: "D", K: "R" };
/** Notação brasileira: C cavalo, B bispo, T torre, D dama, R rei. */
export const sanPt = (san: string) => san.replace(/^[NBRQK]/, (l) => LETRA[l]).replace(/=([NBRQ])/, (_, l) => `=${LETRA[l]}`);

export function sanDe(fen: string, uci: string): string {
  try { return sanPt(new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san); } catch { return uci; }
}

export const PECA: Record<string, { nome: string; artigo: string; um: string }> = {
  p: { nome: "peão", artigo: "o", um: "um" }, n: { nome: "cavalo", artigo: "o", um: "um" }, b: { nome: "bispo", artigo: "o", um: "um" },
  r: { nome: "torre", artigo: "a", um: "uma" }, q: { nome: "dama", artigo: "a", um: "a" }, k: { nome: "rei", artigo: "o", um: "o" },
};
