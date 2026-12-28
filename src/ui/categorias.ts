import type { Categoria } from "../revisao/tipos.ts";

export const SELO: Record<Categoria, { nome: string; frase: string; sinal: string; cor: string }> = {
  brilhante: { nome: "Brilhante", frase: "é brilhante", sinal: "!!", cor: "#12a594" },
  otimo: { nome: "Ótimo", frase: "é um ótimo lance", sinal: "!", cor: "#4a82d9" },
  melhor: { nome: "Melhor", frase: "é o melhor lance", sinal: "★", cor: "#4f9d55" },
  excelente: { nome: "Excelente", frase: "é excelente", sinal: "✓", cor: "#6cab5f" },
  bom: { nome: "Bom", frase: "é um bom lance", sinal: "•", cor: "#8aa07b" },
  livro: { nome: "Livro", frase: "é lance de livro", sinal: "≡", cor: "#a98467" },
  imprecisao: { nome: "Imprecisão", frase: "é uma imprecisão", sinal: "?!", cor: "#d9a514" },
  erro: { nome: "Erro", frase: "é um erro", sinal: "?", cor: "#e07b24" },
  chance: { nome: "Chance perdida", frase: "deixou passar a chance", sinal: "×", cor: "#d9536f" },
  capivarada: { nome: "Capivarada", frase: "é uma capivarada", sinal: "??", cor: "#cf2f2f" },
};
