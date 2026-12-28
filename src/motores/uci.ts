/** Cliente UCI independente do ambiente: no navegador fala com um Worker; nos testes, com um processo. */
export interface Transporte {
  enviar(linha: string): void;
  aoReceber(f: (linha: string) => void): void;
  aoFalhar?(f: (e: Error) => void): void;
  encerrar(): void;
}

export interface Linha {
  /** centipawns do ponto de vista de quem joga; mate vira ±(100000 − n) */
  cp: number;
  /** mate em n lances (positivo = quem joga dá mate) */
  mate: number | null;
  pv: string[];
  profundidade: number;
}
export interface Analise { linhas: Linha[]; melhor: string }

export interface Pedido {
  fen: string;
  /** lances desde `fen`, para o motor enxergar repetições */
  lances?: string[];
  nos?: number;
  profundidade?: number;
  tempo?: number;
  multipv?: number;
  somente?: string[];
  /** força limitada (usada só na calibração) */
  elo?: number;
  sinal?: AbortSignal;
}

export const MATE = 100_000;
export class Cancelado extends Error { constructor() { super("cancelado"); this.name = "Cancelado"; } }

export class MotorUci {
  private fila: Promise<unknown> = Promise.resolve();
  private ouvir: ((l: string) => void) | null = null;
  private falha: ((e: Error) => void) | null = null;
  private pronto: Promise<void>;
  private erro: Error | null = null;
  private opcoes = new Map<string, string>();

  private t: Transporte;

  constructor(t: Transporte, hash = 16) {
    this.t = t;
    t.aoReceber((l) => this.ouvir?.(l));
    t.aoFalhar?.((e) => { this.erro = e; this.falha?.(e); });
    this.pronto = this.esperar(() => t.enviar("uci"), (l) => l === "uciok").then(() => this.opcao("Hash", String(hash)));
    this.pronto.catch(() => {});
  }

  private opcao(nome: string, valor: string) {
    if (this.opcoes.get(nome) === valor) return;
    this.opcoes.set(nome, valor);
    this.t.enviar(`setoption name ${nome} value ${valor}`);
  }

  private esperar(comecar: () => void, fim: (l: string) => boolean): Promise<string> {
    return new Promise((ok, nao) => {
      if (this.erro) return nao(this.erro);
      this.falha = nao;
      this.ouvir = (l) => { if (fim(l)) { this.ouvir = null; this.falha = null; ok(l); } };
      comecar();
    });
  }

  analisar(p: Pedido): Promise<Analise> {
    const r = this.fila.then(() => this.executar(p));
    this.fila = r.catch(() => {});
    return r;
  }

  private async executar(p: Pedido): Promise<Analise> {
    await this.pronto;
    if (p.sinal?.aborted) throw new Cancelado();
    this.opcao("MultiPV", String(p.multipv ?? 1));
    this.opcao("UCI_LimitStrength", String(p.elo != null));
    if (p.elo != null) this.opcao("UCI_Elo", String(p.elo));
    const linhas: Linha[] = [];
    const parar = () => this.t.enviar("stop");
    p.sinal?.addEventListener("abort", parar, { once: true });
    try {
      const fim = await this.esperar(() => {
        this.t.enviar(`position fen ${p.fen}${p.lances?.length ? ` moves ${p.lances.join(" ")}` : ""}`);
        const limites = [p.profundidade && `depth ${p.profundidade}`, p.nos && `nodes ${p.nos}`, p.tempo && `movetime ${p.tempo}`].filter(Boolean);
        this.t.enviar(`go ${limites.join(" ") || "depth 12"}${p.somente?.length ? ` searchmoves ${p.somente.join(" ")}` : ""}`);
      }, (l) => {
        const m = /^info .*?\bdepth (\d+) .*?\bmultipv (\d+) .*?\bscore (cp|mate) (-?\d+)( (?:lower|upper)bound)?.*? pv (.+)$/.exec(l);
        if (m && !m[5]) {
          const n = Number(m[4]), mate = m[3] === "mate" ? n : null;
          linhas[Number(m[2]) - 1] = { cp: mate == null ? n : mate > 0 ? MATE - mate : -MATE - mate, mate, pv: m[6].trim().split(/\s+/), profundidade: Number(m[1]) };
        }
        return l.startsWith("bestmove");
      });
      if (p.sinal?.aborted) throw new Cancelado();
      return { linhas: linhas.filter(Boolean), melhor: fim.split(" ")[1] };
    } finally { p.sinal?.removeEventListener("abort", parar); }
  }

  encerrar() { this.t.encerrar(); this.falha?.(new Cancelado()); }
}
