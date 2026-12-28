/** Identifica a posição sem os contadores de lances. */
export const chavePosicao = (fen: string) => fen.split(" ").slice(0, 4).join(" ");
