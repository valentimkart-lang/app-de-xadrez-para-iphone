import { Chess } from "chess.js";
import { tempoDe } from "../../nucleo/relogio.ts";
import { BotGenerico, sortear } from "../generico.ts";
import { chavePosicao } from "../posicao.ts";
import type { Bot, Contexto, Motores, PerfilBot } from "../tipos.ts";
import { situacaoDoTempo, tempoPessoal } from "./tempo.ts";
import { chances, comHistorico, faseDe, tracos } from "./tracos.ts";

/**
 * Joga como uma pessoa específica. A Maia dá a chance de cada lance para gente do nível dela, o
 * Stockfish diz quanto cada um custa, e os pesos treinados com as partidas dela corrigem o sorteio.
 */
export class BotPessoal implements Bot {
  readonly perfil: PerfilBot;
  private m: Motores; private base: BotGenerico;
  constructor(perfil: PerfilBot, m: Motores) {
    if (!perfil.modelo) throw new Error(`o bot ${perfil.nome} veio sem modelo`);
    this.perfil = perfil; this.m = m; this.base = new BotGenerico(perfil, m);
  }
  private get rnd() { return this.m.aleatorio ?? Math.random; }
  preparar() { return this.base.preparar(); }
  aceitaEmpate(c: Contexto) { return this.base.aceitaEmpate(c); }

  /** Chance de cada lance legal, já com o histórico da pessoa nesta posição. */
  async prever(c: Contexto): Promise<[string, number][]> {
    const { elo, k, pesos, nos, temperatura } = this.perfil.modelo!, lances = new Chess(c.fen).moves({ verbose: true }).map((m) => m.lan), feitos = c.partida.lances;
    if (lances.length === 1) return [[lances[0], 1]];
    const resta = c.partida.relogio ? tempoDe(c.partida.relogio, c.cor, Date.now()) : Infinity;
    const [{ lances: previstos }, { linhas }] = await Promise.all([
      this.m.maia().prever({ fen: c.fen, anteriores: c.anteriores, elo, eloAdversario: elo }),
      this.m.stockfish().analisar({ fen: c.fen, nos: resta < 10_000 ? nos / 4 : nos, multipv: lances.length, sinal: c.sinal }),
    ]);
    c.sinal?.throwIfAborted();
    const maia = new Map(previstos), cp = new Map(linhas.map((l) => [l.pv[0], l.cp])), pior = Math.min(...cp.values());
    const t = tracos({ fen: c.fen, lances, maia: lances.map((u) => maia.get(u) ?? 0), cp: lances.map((u) => cp.get(u) ?? pior), veio: feitos.at(-1)?.uci ?? null, meu: feitos.at(-2)?.uci ?? null });
    const p = comHistorico(chances(t, pesos, temperatura), lances, this.perfil.repertorio?.[chavePosicao(c.fen)], k);
    return lances.map((u, i) => [u, p[i]]);
  }

  async escolherLance(c: Contexto): Promise<string> { return sortear(await this.prever(c), this.rnd); }

  tempoDoLance(c: Contexto, lance: string): number {
    const r = c.partida.relogio, legais = new Chess(c.fen).moves().length;
    return tempoPessoal(this.perfil.modelo!.tempo, {
      fase: faseDe(c.fen), situacao: situacaoDoTempo(c.partida.lances.at(-1)?.uci ?? null, lance, legais), numero: Number(c.fen.split(" ")[5]),
      ritmo: c.partida.ritmo, resta: r && tempoDe(r, c.cor, Date.now()), aleatorio: this.rnd,
    });
  }
}
