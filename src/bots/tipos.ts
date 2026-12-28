import type { Cor, EstadoPartida } from "../nucleo/tipos.ts";
import type { MotorUci } from "../motores/uci.ts";
import type { Maia } from "../motores/maia.ts";

/** Lances já jogados por alguém em cada posição: chave da posição -> lance uci -> vezes. */
export type Repertorio = Record<string, Record<string, number>>;

export interface Estilo {
  /** 0 a 1: fração dos lances que são capturas, em comparação com o total */
  capturas?: number;
  /** meio-lance médio em que roca */
  roque?: number;
  /** quantas partidas entraram no cálculo */
  partidas?: number;
}

/** Um bot é só dado: dá para salvar, exportar e importar sem tocar no resto do app. */
export interface PerfilBot {
  id: string;
  /** qual implementação joga por este perfil (ver registro.ts) */
  tipo: string;
  nome: string;
  /** escala do chess.com */
  rating: number;
  repertorio?: Repertorio;
  estilo?: Estilo;
  origem?: string;
}

export interface Contexto {
  partida: EstadoPartida;
  fen: string;
  cor: Cor;
  /** FENs anteriores, da mais antiga para a mais recente */
  anteriores: string[];
  sinal?: AbortSignal;
}

export interface Bot {
  readonly perfil: PerfilBot;
  /** carrega o que precisar (rede neural, motor) */
  preparar(): Promise<void>;
  escolherLance(c: Contexto): Promise<string>;
  aceitaEmpate(c: Contexto): Promise<boolean>;
}

export interface Motores { stockfish(): MotorUci; maia(): Maia; aleatorio?: () => number }
export type FabricaBot = (perfil: PerfilBot, m: Motores) => Bot;
