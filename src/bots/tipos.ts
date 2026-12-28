import type { Cor, EstadoPartida } from "../nucleo/tipos.ts";
import type { MotorUci } from "../motores/uci.ts";
import type { Maia } from "../motores/maia.ts";
import type { Falas } from "./falas.ts";
import type { ModeloTempo } from "./pessoal/tempo.ts";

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
  /** texto e imagem da tela de escolha; a foto é um caminho dentro do app */
  descricao?: string;
  foto?: string;
  falas?: Falas;
  /** treinado com as partidas da pessoa (tipo "pessoal") */
  modelo?: { elo: number; k: number; nos: number;
    /** abaixo de 1 concentra o sorteio; regulada pela força em partidas inteiras (scripts/pessoal/estilo.ts) */
    temperatura?: number; pesos: Record<string, number>; tempo: ModeloTempo; feitoCom?: { partidas: number; de: string; ate: string } };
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
  /** quanto a pessoa pensaria neste lance, em ms; sem isto, o app usa o tempo padrão */
  tempoDoLance?(c: Contexto, lance: string): number;
}

export interface Motores { stockfish(): MotorUci; maia(): Maia; aleatorio?: () => number }
export type FabricaBot = (perfil: PerfilBot, m: Motores) => Bot;
