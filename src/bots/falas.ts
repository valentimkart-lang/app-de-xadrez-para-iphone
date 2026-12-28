import { Chess, type Square } from "chess.js";
import type { Cor, EstadoPartida, Resultado } from "../nucleo/tipos.ts";
import { pontosEsperados } from "../revisao/curva.ts";
import type { Motores } from "./tipos.ts";

export type Momento = "inicio" | "captura" | "perda" | "xeque" | "boa" | "tempo" | "vitoria" | "derrota" | "empate";
export type Falas = Partial<Record<Momento, string[]>>;
/** Durante a partida, no máximo uma fala a cada tantos lances (a do início conta). */
export const INTERVALO = 8;

interface Memoria { partida: string; lance: number; ditas: Falas1; antes: Falas1 }
type Falas1 = Partial<Record<Momento, string>>;
export interface Guarda { ler(): string | null; gravar(s: string): void }

/** Escolhe as falas. Cada momento fala no máximo uma vez por partida, então a próxima sempre tem outra para dizer. */
export class Falador {
  private m: Memoria; private falas: Falas; private guarda: Guarda; private rnd: () => number;
  constructor(falas: Falas, partida: string, guarda: Guarda, rnd: () => number = Math.random) {
    this.falas = falas; this.guarda = guarda; this.rnd = rnd;
    let v: Memoria | null = null; try { v = JSON.parse(guarda.ler() ?? "null"); } catch { /* memória estragada: começa outra */ }
    this.m = v?.partida === partida ? v : { partida, lance: 0, ditas: {}, antes: v?.ditas ?? {} };
  }
  pode(q: Momento, lance: number): boolean {
    if (!this.falas[q]?.length || this.m.ditas[q]) return false;
    return q === "inicio" ? lance === 0 : ["vitoria", "derrota", "empate"].includes(q) || lance - this.m.lance >= INTERVALO;
  }
  falar(q: Momento, lance: number): string | null {
    if (!this.pode(q, lance)) return null;
    const todas = this.falas[q]!, novas = todas.filter((x) => x !== this.m.antes[q]), de = novas.length ? novas : todas, f = de[Math.min(de.length - 1, Math.floor(this.rnd() * de.length))];
    this.m = { ...this.m, lance, ditas: { ...this.m.ditas, [q]: f } }; this.guarda.gravar(JSON.stringify(this.m));
    return f;
  }
}

const VALOR: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
/** O que o último lance representa para o bot. Troca equilibrada não conta como peça ganha nem perdida. */
export function momentoDoLance(e: EstadoPartida, bot: Cor): "captura" | "perda" | "xeque" | null {
  const u = e.lances.at(-1); if (!u) return null;
  const m = new Chess(e.lances.at(-2)?.fen ?? e.fenInicial).move(u.san), depois = new Chess(u.fen);
  const antes = e.lances.length > 1 ? new Chess(e.lances.at(-3)?.fen ?? e.fenInicial).move(e.lances.at(-2)!.san) : null;
  if (m.captured && VALOR[m.captured] >= 3) {
    const devolve = depois.isAttacked(m.to as Square, depois.turn()) ? VALOR[m.piece] ?? 99 : 0;
    if (VALOR[m.captured] - (antes?.captured ? VALOR[antes.captured] : 0) - devolve >= 2) return u.cor === bot ? "captura" : "perda";
  }
  return u.cor === bot && depois.isCheck() && !depois.isCheckmate() ? "xeque" : null;
}
export const semTempo = (e: EstadoPartida, resta: number) => e.ritmo.base != null && resta < e.ritmo.base * 0.1;
export const momentoDoFim = (r: Resultado, bot: Cor): Momento => (!r.vencedor ? "empate" : r.vencedor === bot ? "vitoria" : "derrota");

/** Lance muito bom: era o melhor, bem à frente do segundo, e pouca gente do nível acharia. */
export async function foiMuitoBom(e: EstadoPartida, elo: number, m: Motores, sinal?: AbortSignal): Promise<boolean> {
  const u = e.lances.at(-1), fen = e.lances.at(-2)?.fen ?? e.fenInicial, veio = e.lances.at(-2)?.uci;
  if (!u || new Chess(fen).moves().length < 3 || veio?.slice(2, 4) === u.uci.slice(2, 4)) return false;
  const { linhas: [a, b] } = await m.stockfish().analisar({ fen, nos: 30_000, multipv: 2, sinal });
  if (!b || a.pv[0] !== u.uci || pontosEsperados(a.cp, 1500) - pontosEsperados(b.cp, 1500) < 0.12) return false;
  const p = new Map((await m.maia().prever({ fen, anteriores: [e.fenInicial, ...e.lances.map((l) => l.fen)].slice(-9, -2), elo, eloAdversario: elo })).lances).get(u.uci) ?? 0;
  return p < 0.3;
}
