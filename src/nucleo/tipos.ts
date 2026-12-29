export type Cor = "w" | "b";
export const outra = (c: Cor): Cor => (c === "w" ? "b" : "w");

/** base em ms; null = sem tempo */
export interface Ritmo { base: number | null; incremento: number }

export interface LanceJogado {
  uci: string;
  san: string;
  cor: Cor;
  /** posição depois do lance */
  fen: string;
  /** tempo que restou para quem jogou, em ms */
  restante?: number;
}

export type Motivo =
  | "mate" | "afogamento" | "repeticao" | "50lances" | "material"
  | "tempo" | "tempo-material" | "desistencia" | "acordo";

export interface Resultado { vencedor: Cor | null; motivo: Motivo }

export interface Jogador { nome: string; rating?: number; bot?: string }

export interface EstadoRelogio {
  restante: { w: number; b: number };
  ativo: Cor | null;
  /** Date.now() de quando o relógio ativo começou a contar */
  desde: number | null;
}

export interface EstadoPartida {
  id: string;
  modo: "bot" | "local";
  criadaEm: number;
  jogadores: { w: Jogador; b: Jogador };
  ritmo: Ritmo;
  fenInicial: string;
  lances: LanceJogado[];
  relogio: EstadoRelogio | null;
  resultado: Resultado | null;
  /** modo mesa: aparelho entre os dois jogadores */
  mesa?: boolean;
  /** cor do humano no jogo contra bot */
  humano?: Cor;
  /** perfil de quem jogou contra o bot */
  perfil?: string;
  /** último instante em que o app esteve vivo; usado para pausar após fechar */
  salvoEm?: number;
}
