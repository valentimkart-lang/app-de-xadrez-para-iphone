import { Chess, type Square } from "chess.js";
import type { Cor } from "./tipos.ts";

const xy = (c: string): [number, number] => [c.charCodeAt(0) - 97, Number(c[1]) - 1];
const casa = (x: number, y: number) => String.fromCharCode(97 + x) + (y + 1);

/**
 * Destinos possíveis para um pré-lance: movimento geométrico da peça, sem considerar
 * bloqueios nem xeque, porque a posição ainda vai mudar. A legalidade é conferida na hora.
 */
export function destinosPrelance(chess: Chess, de: string, cor: Cor): string[] {
  const p = chess.get(de as Square);
  if (!p || p.color !== cor) return [];
  const [x, y] = xy(de), sinal = cor === "w" ? 1 : -1, s: string[] = [];
  const roques = chess.getCastlingRights(cor);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const dx = i - x, dy = j - y, ax = Math.abs(dx), ay = Math.abs(dy);
    if (!dx && !dy) continue;
    const ok =
      p.type === "n" ? (ax === 1 && ay === 2) || (ax === 2 && ay === 1)
      : p.type === "b" ? ax === ay
      : p.type === "r" ? !dx || !dy
      : p.type === "q" ? ax === ay || !dx || !dy
      : p.type === "k" ? (ax <= 1 && ay <= 1) || (!dy && x === 4 && ((dx === 2 && roques.k) || (dx === -2 && roques.q)))
      : (dy === sinal && ax <= 1) || (!dx && dy === 2 * sinal && y === (cor === "w" ? 1 : 6));
    if (ok) s.push(casa(i, j));
  }
  return s;
}

/** O pré-lance de peão que chega à última fila promove a dama. */
export function completarPrelance(chess: Chess, de: string, para: string): string {
  const p = chess.get(de as Square);
  return de + para + (p?.type === "p" && /[18]$/.test(para) ? "q" : "");
}
