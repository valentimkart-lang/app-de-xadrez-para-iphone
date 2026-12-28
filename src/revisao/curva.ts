import { MATE } from "../motores/uci.ts";

/**
 * Pontos esperados (0 a 1) para quem joga, dada a avaliação e o rating.
 *
 * O chess.com diz que usa avaliação e rating, mas não publica a fórmula. Aqui a curva
 * é logística, com inclinação ajustada por rating a partir das previsões de resultado
 * da Maia-3 (scripts/ajustar-curva.ts): a mesma vantagem vale menos entre iniciantes.
 * O ajuste puro daria 0,00075 em 250 e 0,00165 em 1000. O piso de 0,0017 é escolha nossa:
 * sem ele, entregar uma torre entre iniciantes não chegaria a ser capivarada.
 */
export const INCLINACAO: [rating: number, k: number][] = [
  [250, 0.0017], [1000, 0.0018], [1500, 0.0021], [2000, 0.0026], [2600, 0.0031],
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
