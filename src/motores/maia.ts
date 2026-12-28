export interface PedidoMaia {
  fen: string;
  /** posições anteriores, da mais antiga para a mais recente (até 7) */
  anteriores: string[];
  /** rating na escala do Lichess, a mesma em que a Maia foi treinada */
  elo: number;
  eloAdversario: number;
}
export interface PrevisaoMaia { lances: [uci: string, prob: number][]; esperado: number }

export interface Maia {
  carregar(): Promise<void>;
  prever(p: PedidoMaia): Promise<PrevisaoMaia>;
  encerrar(): void;
}
