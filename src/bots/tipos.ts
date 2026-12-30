import type { Cor, EstadoPartida } from "../nucleo/tipos.ts";
import type { MotorUci } from "../motores/uci.ts";
import type { Maia } from "../motores/maia.ts";
import type { Falas } from "./falas.ts";
import type { Memoria } from "./pessoal/aprender.ts";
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

export interface VersaoBot { id: string; nome: string; nota: string; /** caminho dentro do app; sem ele, é a que já vem no perfil */ arquivo?: string }

/** Um bot é só dado: dá para salvar, exportar e importar sem tocar no resto do app. */
export interface PerfilBot {
  id: string;
  /** qual implementação joga por este perfil (ver registro.ts) */
  tipo: string;
  nome: string;
  /** escala do chess.com */
  rating: number;
  /** seção da tela de bots (ver categorias.json) */
  categoria?: string;
  /** "em treino" só aparece na versão de teste; sem o campo, vale publicado */
  status?: "em treino" | "publicado";
  /** aviso curto ao lado do nome, como "Em teste"; apague o campo para tirar */
  etiqueta?: string;
  /** quem joga escolhe o rating, entre estes dois */
  niveis?: [min: number, max: number];
  /** ritmos com que ele aprende (ver partidas.ts); sem o campo, só rapid */
  ritmos?: string[];
  repertorio?: Repertorio;
  estilo?: Estilo;
  origem?: string;
  /** versões guardadas dentro do app, da mais nova para a mais antiga; a primeira é a que vem ligada */
  versoes?: VersaoBot[];
  /** arquivo com o aprendizado completo, usado para somar partidas novas */
  aprendizado?: string;
  /** texto e imagem da tela de escolha; sem descrição, o espaço some. A foto é um caminho dentro do app (scripts/trocar-foto.ts) */
  descricao?: string;
  foto?: string;
  falas?: Falas;
  /** treinado com as partidas da pessoa (tipo "pessoal") */
  modelo?: { elo: number; k: number; nos: number;
    /** abaixo de 1 concentra o sorteio; regulada pela força em partidas inteiras (scripts/pessoal/estilo.ts) */
    temperatura?: number;
    /** devolve ao sorteio os erros que a pessoa comete, por fase (ver tracos.ts) */
    inclina?: Record<string, number>;
    /** lances que ela joga mais (acima de 0) ou menos do que gente do mesmo nível, em qualquer posição */
    habitos?: Record<string, number>;
    pesos: Record<string, number>; tempo: ModeloTempo;
    /** em quantos dias uma partida passa a valer metade */
    meia?: { lances: number; abertura: number };
    /** chance de desistir em cada lance, pela avaliação: até tantos centipeões, tanto por cento (de 0 a 1) */
    desiste?: [ate: number, chance: number][];
    feitoCom?: { partidas: number; de: string; ate: string };
    /** o que é preciso guardar para somar partidas novas sem ter as antigas (ver aprender.ts) */
    memoria?: Memoria };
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
  /** larga a partida nesta posição? sem isto, joga até o fim */
  desiste?(c: Contexto): Promise<boolean>;
  /** quanto a pessoa pensaria neste lance, em ms; sem isto, o app usa o tempo padrão */
  tempoDoLance?(c: Contexto, lance: string): number;
}

export interface Motores { stockfish(): MotorUci; maia(): Maia; aleatorio?: () => number }
export type FabricaBot = (perfil: PerfilBot, m: Motores) => Bot;
