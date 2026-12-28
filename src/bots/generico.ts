import { Chess } from "chess.js";
import { interpolar, pontosEsperados } from "../revisao/curva.ts";
import { chavePosicao } from "./posicao.ts";
import type { Bot, Contexto, Motores, PerfilBot } from "./tipos.ts";

/** Rating do chess.com -> escala do Lichess, em que a Maia foi treinada. Conversão aproximada. */
export const PARA_LICHESS: [number, number][] = [
  [250, 560], [500, 790], [1000, 1240], [1500, 1700], [2000, 2130], [2600, 2650],
];
/** Dispersão ao sortear o lance previsto pela Maia (1 = exatamente como os humanos do nível). */
const TEMPERATURA: [number, number][] = [[250, 1], [1000, 0.9], [2000, 0.7]];
/** Maior perda de pontos esperados tolerada quando quase ninguém do nível jogaria o lance. */
const TETO_ABSURDO: [number, number][] = [[250, 0.34], [600, 0.26], [1000, 0.18], [1500, 0.12], [2000, 0.07]];
/** Acima disso a Maia sozinha não alcança o nível: ela sugere e o Stockfish escolhe. */
export const INICIO_GUIADO = 2000;
const TOLERANCIA_CP: [number, number][] = [[2000, 190], [2300, 130], [2600, 62]];
const PESO_HUMANO: [number, number][] = [[2000, 1.1], [2300, 1.0], [2600, 0.8]];
const NOS_GUIADO: [number, number][] = [[2000, 15_000], [2300, 20_000], [2600, 45_000]];

export function sortear(pares: [string, number][], aleatorio: () => number): string {
  let r = aleatorio() * pares.reduce((s, [, p]) => s + p, 0);
  for (const [u, p] of pares) if ((r -= p) <= 0) return u;
  return pares[pares.length - 1][0];
}

export class BotGenerico implements Bot {
  /** perdas dos últimos lances: evita uma sequência de entregas seguidas */
  private perdas: number[] = [];
  readonly perfil: PerfilBot;
  private m: Motores;
  constructor(perfil: PerfilBot, m: Motores) { this.perfil = perfil; this.m = m; }

  private get rnd() { return this.m.aleatorio ?? Math.random; }

  async preparar() { await this.m.maia().carregar(); this.m.stockfish(); }

  async escolherLance(c: Contexto): Promise<string> {
    const legais = new Chess(c.fen).moves({ verbose: true }).map((m) => m.lan);
    if (legais.length === 1) return legais[0];
    const livro = this.doRepertorio(c.fen, legais);
    if (livro) return livro;
    const elo = interpolar(PARA_LICHESS, this.perfil.rating);
    const { lances } = await this.m.maia().prever({ fen: c.fen, anteriores: c.anteriores, elo, eloAdversario: elo });
    c.sinal?.throwIfAborted();
    return this.perfil.rating > INICIO_GUIADO ? this.guiado(c, lances) : this.humano(c, lances);
  }

  private doRepertorio(fen: string, legais: string[]): string | null {
    const jogados = Object.entries(this.perfil.repertorio?.[chavePosicao(fen)] ?? {}).filter(([u]) => legais.includes(u));
    return jogados.length ? sortear(jogados, this.rnd) : null;
  }

  /**
   * Níveis até 2000. A Maia dá a chance de cada lance ser jogado por gente daquele rating,
   * erros incluídos, e o lance sai de um sorteio com esses pesos. O Stockfish só confere o
   * sorteado: se for uma entrega que quase ninguém do nível faria, sorteia outro.
   */
  private async humano(c: Contexto, prev: [string, number][]): Promise<string> {
    const r = this.perfil.rating, t = interpolar(TEMPERATURA, r);
    let acum = 0;
    let pares = prev.filter(([, p], i) => { const ok = i === 0 || (acum < 0.97 && p > 0.004); acum += p; return ok; })
      .map(([u, p]) => [u, p ** (1 / t)] as [string, number]);
    const cru = new Map(prev);
    const sf = this.m.stockfish(), nos = 12_000;
    const melhor = (await sf.analisar({ fen: c.fen, nos, sinal: c.sinal })).linhas[0];
    const antes = pontosEsperados(melhor.cp, 1500);
    const errouHaPouco = this.perdas.slice(-3).some((p) => p > 0.15);
    const teto = interpolar(TETO_ABSURDO, r) * (errouHaPouco ? 0.6 : 1);
    let menosPior: [string, number] | null = null;
    for (let i = 0; i < 5 && pares.length; i++) {
      const u = sortear(pares, this.rnd);
      let perda = 0;
      if (u !== melhor.pv[0]) {
        const l = (await sf.analisar({ fen: c.fen, nos, somente: [u], sinal: c.sinal })).linhas[0];
        perda = Math.max(0, antes - pontosEsperados(l.cp, 1500));
      }
      // Um erro muito comum no nível passa mesmo quando custa caro: é o que gente de verdade joga.
      const folga = 1 + 2.5 * Math.min(1, (cru.get(u) ?? 0) / 0.35);
      if (perda <= teto * folga) return this.anotar(u, perda);
      if (!menosPior || perda < menosPior[1]) menosPior = [u, perda];
      pares = pares.filter(([x]) => x !== u);
    }
    return menosPior ? this.anotar(...menosPior) : melhor.pv[0];
  }

  private anotar(u: string, perda: number) { this.perdas.push(perda); return u; }

  /** Acima de 2000: a Maia propõe lances com cara de gente e o Stockfish decide entre eles. */
  private async guiado(c: Contexto, prev: [string, number][]): Promise<string> {
    const r = this.perfil.rating, sf = this.m.stockfish(), nos = Math.round(interpolar(NOS_GUIADO, r));
    const p = new Map(prev);
    const candidatos = prev.filter(([, q], i) => i < 2 || q > 0.02).slice(0, 7).map(([u]) => u);
    const { linhas } = await sf.analisar({ fen: c.fen, nos, multipv: candidatos.length, somente: candidatos, sinal: c.sinal });
    // Confere se todos os candidatos humanos deixam passar algo muito melhor.
    const livre = (await sf.analisar({ fen: c.fen, nos: nos / 2, sinal: c.sinal })).linhas[0];
    if (!linhas.some((l) => l.pv[0] === livre.pv[0])) linhas.push(livre);
    const topo = Math.max(...linhas.map((l) => l.cp)), tol = interpolar(TOLERANCIA_CP, r), peso = interpolar(PESO_HUMANO, r);
    return sortear(linhas.map((l) => [l.pv[0], Math.max(p.get(l.pv[0]) ?? 0, 0.01) ** peso * Math.exp(-(topo - l.cp) / tol)]), this.rnd);
  }

  async aceitaEmpate(c: Contexto): Promise<boolean> {
    const cp = (await this.m.stockfish().analisar({ fen: c.fen, nos: 60_000, sinal: c.sinal })).linhas[0]?.cp ?? 0;
    const meu = pontosEsperados(c.fen.split(" ")[1] === c.cor ? cp : -cp, this.perfil.rating);
    return meu < 0.4 || (c.partida.lances.length >= 40 && meu <= 0.53);
  }
}
