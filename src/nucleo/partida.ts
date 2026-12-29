import { Chess, type Square } from "chess.js";
import type { Cor, EstadoPartida, Jogador, LanceJogado, Resultado, Ritmo } from "./tipos.ts";
import { outra } from "./tipos.ts";
import { criarRelogio, parar, passarVez, tempoDe } from "./relogio.ts";

export const FEN_INICIAL = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const deUci = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

export function novaPartida(o: {
  modo: "bot" | "local"; w: Jogador; b: Jogador; ritmo: Ritmo; humano?: Cor; mesa?: boolean; perfil?: string; agora?: number;
}): EstadoPartida {
  const agora = o.agora ?? Date.now();
  return {
    id: `${agora.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    modo: o.modo, criadaEm: agora, jogadores: { w: o.w, b: o.b }, ritmo: o.ritmo,
    fenInicial: FEN_INICIAL, lances: [], relogio: criarRelogio(o.ritmo), resultado: null,
    humano: o.humano, mesa: o.mesa, perfil: o.perfil, salvoEm: agora,
  };
}

/** Material com que ainda dá para dar mate com colaboração mínima (critério usado na queda de seta). */
export function podeDarMate(chess: Chess, cor: Cor): boolean {
  let leves = 0;
  for (const linha of chess.board()) for (const p of linha) {
    if (!p || p.color !== cor || p.type === "k") continue;
    if (p.type === "p" || p.type === "r" || p.type === "q") return true;
    leves++;
  }
  return leves >= 2;
}

/** Regras aplicadas sobre um EstadoPartida serializável. O histórico completo garante a tripla repetição. */
export class Partida {
  estado: EstadoPartida;
  readonly chess: Chess;

  constructor(estado: EstadoPartida) {
    this.estado = estado;
    this.chess = new Chess(estado.fenInicial);
    for (const l of estado.lances) this.chess.move(deUci(l.uci));
  }

  get vez(): Cor { return this.chess.turn(); }
  get fen(): string { return this.chess.fen(); }
  get acabou(): boolean { return this.estado.resultado != null; }

  destinos(casa: string): string[] {
    if (this.acabou) return [];
    return [...new Set(this.chess.moves({ square: casa as Square, verbose: true }).map((m) => m.to as string))];
  }

  ehPromocao(de: string, para: string): boolean {
    return this.chess.moves({ square: de as Square, verbose: true }).some((m) => m.to === para && m.promotion);
  }

  jogar(uci: string, agora = Date.now()): LanceJogado | null {
    if (this.acabou || this.verificarTempo(agora)) return null;
    const cor = this.vez;
    let m;
    try { m = this.chess.move(deUci(uci)); } catch { return null; }
    const rel = this.estado.relogio;
    // O primeiro lance de cada lado é livre: o relógio começa no segundo lance das brancas.
    const relogio = rel && passarVez(rel, cor, this.estado.ritmo.incremento, agora, this.estado.lances.length >= 1);
    const lance: LanceJogado = { uci: m.lan, san: m.san, cor, fen: this.chess.fen(), restante: relogio?.restante[cor] };
    this.estado = { ...this.estado, relogio, lances: [...this.estado.lances, lance] };
    const fim = this.resultadoNoTabuleiro();
    if (fim) this.encerrar(fim, agora);
    return lance;
  }

  private resultadoNoTabuleiro(): Resultado | null {
    const c = this.chess;
    if (c.isCheckmate()) return { vencedor: outra(this.vez), motivo: "mate" };
    if (c.isStalemate()) return { vencedor: null, motivo: "afogamento" };
    if (c.isInsufficientMaterial()) return { vencedor: null, motivo: "material" };
    if (c.isThreefoldRepetition()) return { vencedor: null, motivo: "repeticao" };
    if (c.isDrawByFiftyMoves()) return { vencedor: null, motivo: "50lances" };
    return null;
  }

  /** Encerra por tempo se a seta caiu. */
  verificarTempo(agora = Date.now()): boolean {
    const rel = this.estado.relogio;
    if (this.acabou || !rel?.ativo || tempoDe(rel, rel.ativo, agora) > 0) return false;
    const venceria = outra(rel.ativo);
    this.encerrar(podeDarMate(this.chess, venceria)
      ? { vencedor: venceria, motivo: "tempo" } : { vencedor: null, motivo: "tempo-material" }, agora);
    return true;
  }

  desistir(cor: Cor, agora = Date.now()) { this.encerrar({ vencedor: outra(cor), motivo: "desistencia" }, agora); }
  empatar(agora = Date.now()) { this.encerrar({ vencedor: null, motivo: "acordo" }, agora); }

  private encerrar(resultado: Resultado, agora: number) {
    if (this.acabou) return;
    const rel = this.estado.relogio;
    this.estado = { ...this.estado, resultado, relogio: rel && parar(rel, agora) };
  }

  /** Depois de fechar o app: desconta só até o último instante em que ele esteve vivo e deixa pausado. */
  pausarEm(instante: number) {
    const rel = this.estado.relogio;
    if (!rel?.ativo || rel.desde == null) return;
    this.estado = { ...this.estado, relogio: parar(rel, Math.max(rel.desde, instante)) };
  }

  retomar(agora = Date.now()) {
    const rel = this.estado.relogio;
    if (this.acabou || !rel || rel.ativo || this.estado.lances.length < 2) return;
    this.estado = { ...this.estado, relogio: { ...rel, ativo: this.vez, desde: agora } };
  }
}

const NOMES_MOTIVO: Record<Resultado["motivo"], string> = {
  mate: "xeque-mate", afogamento: "afogamento", repeticao: "tripla repetição", "50lances": "regra dos 50 lances",
  material: "material insuficiente", tempo: "tempo esgotado", "tempo-material": "tempo esgotado sem material para mate",
  desistencia: "desistência", acordo: "comum acordo",
};
export const motivoPorExtenso = (r: Resultado) => NOMES_MOTIVO[r.motivo];
export const placar = (r: Resultado | null) => !r ? "*" : r.vencedor === "w" ? "1-0" : r.vencedor === "b" ? "0-1" : "1/2-1/2";

export function ritmoPorExtenso(r: Ritmo): string {
  return r.base == null ? "Sem tempo" : `${r.base / 60000}+${r.incremento / 1000}`;
}

export function exportarPgn(e: EstadoPartida): string {
  const c = new Chess(e.fenInicial);
  const d = new Date(e.criadaEm);
  const data = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  const limpar = (s: string) => s.replace(/[\\"]/g, "");
  c.setHeader("Event", e.modo === "bot" ? "Partida contra bot" : "Partida local");
  c.setHeader("Site", "Roque");
  c.setHeader("Date", data);
  c.setHeader("Round", "-");
  c.setHeader("White", limpar(e.jogadores.w.nome));
  c.setHeader("Black", limpar(e.jogadores.b.nome));
  c.setHeader("Result", placar(e.resultado));
  if (e.jogadores.w.rating) c.setHeader("WhiteElo", String(e.jogadores.w.rating));
  if (e.jogadores.b.rating) c.setHeader("BlackElo", String(e.jogadores.b.rating));
  c.setHeader("TimeControl", e.ritmo.base == null ? "-" : `${e.ritmo.base / 1000}+${e.ritmo.incremento / 1000}`);
  if (e.resultado) c.setHeader("Termination", motivoPorExtenso(e.resultado));
  for (const l of e.lances) {
    c.move(deUci(l.uci));
    if (l.restante != null) {
      const s = Math.floor(l.restante / 1000);
      c.setComment(`[%clk ${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}]`);
    }
  }
  return (c.pgn({ maxWidth: 80 })).replace(/\}(?=[^\s])/g, "} ");
}

const INICIAIS: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const VALOR: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/** Peças que cada lado perdeu e a vantagem de material (positiva = brancas). */
export function capturadas(fen: string): { w: string[]; b: string[]; saldo: number } {
  const n: Record<string, number> = {};
  let saldo = 0;
  for (const ch of fen.split(" ")[0]) if (/[a-z]/i.test(ch)) {
    n[ch] = (n[ch] ?? 0) + 1;
    saldo += (VALOR[ch.toLowerCase()] ?? 0) * (ch === ch.toLowerCase() ? -1 : 1);
  }
  const faltam = (cor: Cor) => {
    const tem = (t: string) => n[cor === "w" ? t.toUpperCase() : t] ?? 0;
    const promovidas = "nbrq".split("").reduce((s, t) => s + Math.max(0, tem(t) - INICIAIS[t]), 0);
    return "pnbrq".split("").flatMap((t) =>
      Array(Math.max(0, INICIAIS[t] - tem(t) - (t === "p" ? promovidas : 0))).fill(t) as string[]);
  };
  return { w: faltam("w"), b: faltam("b"), saldo };
}

export const contarLances = (e: EstadoPartida) => { const n = Math.ceil(e.lances.length / 2); return `${n} ${n === 1 ? "lance" : "lances"}`; };
