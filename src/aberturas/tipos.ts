import type { Cor } from "../nucleo/tipos.ts";

export interface LanceAula {
  u: string; s: string;
  /** ideia do lance, em até duas frases */
  c: string;
  setas?: [string, string][]; casas?: string[];
  /** lances que não são os da linha, mas são bons (Stockfish, na montagem) */
  bons?: string[];
}
export interface Linha {
  id: string; nome: string;
  tipo: "principal" | "resposta" | "erro";
  /** o que muda no plano em relação à linha de onde esta sai */
  muda?: string;
  /** linha de onde esta sai e índice do primeiro lance diferente */
  de?: string; desvio: number;
  /** de cada 100 partidas nesse ponto, quantas seguem por aqui */
  freq?: { pct: number; n: number };
  lances: LanceAula[];
}
export interface Abertura {
  id: string; nome: string; lado: Cor; lances: string; fen: string;
  resumo: { ideia: string; brancas: string; pretas: string; combina: string };
  linhas: Linha[];
}
/** O que a trilha precisa para mostrar os cartões sem abrir cada abertura. */
export interface ItemTrilha { id: string; nome: string; lances: string; fen: string; frase: string; linhas: string[]; puzzles: number }
export type Indice = Record<Cor, ItemTrilha[]>;

export interface Exercicio {
  id: string; fen: string; lances: string[]; bons: string[][]; lado: Cor;
  comentarios?: string[]; rating?: number; temas?: string[];
}
