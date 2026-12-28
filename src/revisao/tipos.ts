import type { Cor } from "../nucleo/tipos.ts";

export type Categoria =
  | "brilhante" | "otimo" | "melhor" | "excelente" | "bom" | "livro"
  | "imprecisao" | "erro" | "chance" | "capivarada";

export interface AnalisePosicao {
  /** ponto de vista de quem joga nesta posição */
  cp: number;
  mate: number | null;
  melhor: string | null;
  pv: string[];
  /** segunda melhor opção, para saber se o melhor lance era o único bom */
  segundo: number | null;
}

export interface LanceRevisado {
  indice: number;
  cor: Cor;
  uci: string;
  san: string;
  categoria: Categoria;
  /** perda de pontos esperados (0 a 1) */
  perda: number;
  melhor: string | null;
  /** avaliação depois do lance, em centipawns das brancas */
  cpBrancas: number;
  mateBrancas: number | null;
  texto: string | null;
  /** resposta que castiga o erro */
  castigo: string | null;
}

export interface ResumoLado {
  precisao: number;
  rating: number;
  contagem: Record<Categoria, number>;
}

export interface Revisao {
  partidaId: string;
  versao: number;
  abertura: { eco: string; nome: string } | null;
  lances: LanceRevisado[];
  w: ResumoLado;
  b: ResumoLado;
}
