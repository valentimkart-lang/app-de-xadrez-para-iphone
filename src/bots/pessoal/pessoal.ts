import { Chess } from "chess.js";
import { tempoDe } from "../../nucleo/relogio.ts";
import { BotGenerico, sortear } from "../generico.ts";
import { chavePosicao } from "../posicao.ts";
import type { Bot, Contexto, Motores, PerfilBot } from "../tipos.ts";
import { clarezaDe, CONHECIDA, situacaoDoTempo, tempoPessoal } from "./tempo.ts";
import { chances, comHistorico, type Entrada, faseDe, nomesDeHabito, tracos } from "./tracos.ts";

/** Chance de cada lance, na ordem de `e.lances`, já com o histórico da pessoa nesta posição. */
export function preverLances(p: Pick<PerfilBot, "modelo" | "repertorio">, e: Entrada, t = tracos(e)): number[] {
  const m = p.modelo!;
  return comHistorico(chances(t, m.pesos, m.temperatura, m.inclina, m.habitos && nomesDeHabito(e.fen, e.lances).map((n) => m.habitos![n] ?? 0)), e.lances, p.repertorio?.[chavePosicao(e.fen)], m.k);
}
export const clarezaDaPosicao = (p: Pick<PerfilBot, "repertorio">, fen: string, maia: number[]) =>
  clarezaDe(Math.max(...maia), faseDe(fen) === "abertura" && Object.values(p.repertorio?.[chavePosicao(fen)] ?? {}).reduce((a, x) => a + x, 0) >= CONHECIDA);
export function chanceDeDesistir(tabela: [number, number][] | undefined, cp: number): number {
  return tabela?.find(([ate]) => cp <= ate)?.[1] ?? 0;
}
/** Antes disto ninguém larga a partida, por pior que esteja. */
const LANCE_MINIMO = 6;

interface Vista { fen: string; pares: [string, number][]; cp: number; clareza: string }
/**
 * Joga como uma pessoa específica. A Maia dá a chance de cada lance para gente do nível dela, o
 * Stockfish diz quanto cada um custa, e os pesos treinados com as partidas dela corrigem o sorteio.
 */
export class BotPessoal implements Bot {
  readonly perfil: PerfilBot;
  private m: Motores; private base: BotGenerico; private vista: Vista | null = null;
  constructor(perfil: PerfilBot, m: Motores) {
    if (!perfil.modelo) throw new Error(`o bot ${perfil.nome} veio sem modelo`);
    this.perfil = perfil; this.m = m; this.base = new BotGenerico(perfil, m);
  }
  private get rnd() { return this.m.aleatorio ?? Math.random; }
  preparar() { return this.base.preparar(); }
  aceitaEmpate(c: Contexto) { return this.base.aceitaEmpate(c); }

  private async ver(c: Contexto): Promise<Vista> {
    if (this.vista?.fen === c.fen) return this.vista;
    const { elo, nos } = this.perfil.modelo!, lances = new Chess(c.fen).moves({ verbose: true }).map((m) => m.lan), feitos = c.partida.lances;
    const resta = c.partida.relogio ? tempoDe(c.partida.relogio, c.cor, Date.now()) : Infinity;
    const [{ lances: previstos }, { linhas }] = await Promise.all([
      this.m.maia().prever({ fen: c.fen, anteriores: c.anteriores, elo, eloAdversario: elo }),
      this.m.stockfish().analisar({ fen: c.fen, nos: resta < 10_000 ? nos / 4 : nos, multipv: lances.length, sinal: c.sinal }),
    ]);
    c.sinal?.throwIfAborted();
    const maia = new Map(previstos), cp = new Map(linhas.map((l) => [l.pv[0], l.cp])), pior = Math.min(...cp.values());
    const e: Entrada = { fen: c.fen, lances, maia: lances.map((u) => maia.get(u) ?? 0), cp: lances.map((u) => cp.get(u) ?? pior), veio: feitos.at(-1)?.uci ?? null, meu: feitos.at(-2)?.uci ?? null };
    const p = lances.length === 1 ? [1] : preverLances(this.perfil, e);
    return (this.vista = { fen: c.fen, pares: lances.map((u, i) => [u, p[i]]), cp: Math.max(...e.cp), clareza: clarezaDaPosicao(this.perfil, c.fen, e.maia) });
  }
  async prever(c: Contexto): Promise<[string, number][]> { return (await this.ver(c)).pares; }
  async escolherLance(c: Contexto): Promise<string> { return sortear(await this.prever(c), this.rnd); }

  async desiste(c: Contexto): Promise<boolean> {
    if (!this.perfil.modelo!.desiste || Number(c.fen.split(" ")[5]) < LANCE_MINIMO) return false;
    return this.rnd() < chanceDeDesistir(this.perfil.modelo!.desiste, (await this.ver(c)).cp);
  }

  tempoDoLance(c: Contexto, lance: string): number {
    const r = c.partida.relogio, legais = new Chess(c.fen).moves().length;
    return tempoPessoal(this.perfil.modelo!.tempo, {
      fase: faseDe(c.fen), situacao: situacaoDoTempo(c.partida.lances.at(-1)?.uci ?? null, lance, legais), clareza: this.vista?.fen === c.fen ? this.vista.clareza : undefined,
      numero: Number(c.fen.split(" ")[5]), ritmo: c.partida.ritmo, resta: r && tempoDe(r, c.cor, Date.now()), aleatorio: this.rnd,
    });
  }
}
