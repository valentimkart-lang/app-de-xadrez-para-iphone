import { MATE } from "../motores/uci.ts";

/**
 * Pontos esperados (0 a 1) para quem joga, dada a avaliação e o rating.
 *
 * O chess.com diz que usa avaliação e rating, mas não publica a fórmula. Aqui a curva
 * é logística, com inclinação ajustada por rating a partir das previsões de resultado
 * da Maia-3 (scripts/ajustar-curva.ts): a mesma vantagem vale menos entre iniciantes.
 */
export const INCLINACAO: [rating: number, k: number][] = [
  [250, 0.0016], [600, 0.0019], [1000, 0.0023], [1500, 0.0028], [2000, 0.0033], [2600, 0.0039],
];

export function interpolar(tabela: [number, number][], x: number): number {
  if (x <= tabela[0][0]) return tabela[0][1];
  for (let i = 1; i < tabela.length; i++) {
    const [x1, y1] = tabela[i], [x0, y0] = tabela[i - 1];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return tabela[tabela.length - 1][1];
}

export function pontosEsperados(cp: number, rating: number): number {
  if (cp >= MATE - 1000) return 1;
  if (cp <= -MATE + 1000) return 0;
  return 1 / (1 + Math.exp(-interpolar(INCLINACAO, rating) * cp));
}
